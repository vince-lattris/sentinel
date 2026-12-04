import { Inject, Injectable } from '@nestjs/common';
import { BrokerageService } from '../brokerage/index.js';
import { IngestService } from '../ingest/index.js';
import { AppError } from '../platform/app-error.js';
import type { BankDataSource } from '../ports/bank-data.js';
import { bankDataToken } from '../ports/bank-data.js';
import type { Clock } from '../ports/clock.js';
import { clockToken } from '../ports/clock.js';
import type { IngestTransaction } from '../records/index.js';
import { RecordsService } from '../records/index.js';
import { syncErrors } from './errors.js';
import { transactionWindows } from './rules.js';
import type { BackfillResult, SyncResult } from './types.js';

interface SyncRequest {
  readonly days: number;
  readonly dryRun: boolean;
  readonly accountId?: number;
}

@Injectable()
export class SyncService {
  readonly #bank: BankDataSource;
  readonly #clock: Clock;
  readonly #records: RecordsService;
  readonly #ingest: IngestService;
  readonly #brokerage: BrokerageService;
  #pending: Promise<unknown> = Promise.resolve();

  constructor(
    @Inject(bankDataToken) bank: BankDataSource,
    @Inject(clockToken) clock: Clock,
    records: RecordsService,
    ingest: IngestService,
    brokerage: BrokerageService,
  ) {
    this.#bank = bank;
    this.#clock = clock;
    this.#records = records;
    this.#ingest = ingest;
    this.#brokerage = brokerage;
  }

  sync(days: number): Promise<SyncResult> {
    return this.#run(async () => {
      const banking = await this.#pull({ days, dryRun: false });
      const brokerage = await this.#brokerage.sync();
      return {
        accounts: banking.accounts,
        skippedAccounts: [...banking.skippedAccounts, ...brokerage.skippedAccounts],
        transactionsAdded: banking.transactionsAdded,
        transactionsUpdated: banking.transactionsUpdated,
        transactionsCategorised: banking.transactionsCategorised,
        holdingsSynced: brokerage.holdingsSynced,
        skippedHoldings: brokerage.skippedHoldings,
        unknownMarkets: brokerage.unknownMarkets,
      };
    });
  }

  backfill(input: Required<SyncRequest>): Promise<BackfillResult> {
    return this.#run(() => this.#pull(input));
  }

  #run<T>(work: () => Promise<T>): Promise<T> {
    const run = this.#pending.then(work);
    this.#pending = run.catch(() => undefined);
    return run;
  }

  async #pull({ days, dryRun, accountId }: SyncRequest): Promise<BackfillResult> {
    const sourceId =
      accountId === undefined ? undefined : (await this.#records.getAccount(accountId)).sourceId;
    const range = this.#clock.localDateRange(days);
    const { accounts, skippedAccounts } = await this.#bank.accounts(sourceId);
    if (sourceId !== undefined && accounts.length === 0 && skippedAccounts.length === 0) {
      throw new AppError(syncErrors.accountUnavailable);
    }
    const windows = transactionWindows(range);
    const transactions: IngestTransaction[] = [];
    for (const account of accounts) {
      const accountTransactions = new Map<string, IngestTransaction>();
      for (const window of windows) {
        for (const transaction of await this.#bank.transactions(account.sourceId, window)) {
          accountTransactions.set(transaction.sourceId, transaction);
        }
      }
      for (const transaction of accountTransactions.values()) {
        transactions.push(transaction);
      }
    }
    const data = {
      accounts: accounts.map((account) => ({ ...account, synced: range })),
      transactions,
    };
    const { transactionsAdded, transactionsUpdated, transactionsCategorised } = dryRun
      ? await this.#ingest.preview(data)
      : await this.#ingest.ingest(data);
    return {
      accounts: accounts.length,
      skippedAccounts,
      transactionsAdded,
      transactionsUpdated,
      transactionsCategorised,
      holdingsSynced: 0,
      skippedHoldings: [],
      unknownMarkets: [],
      range,
    };
  }
}
