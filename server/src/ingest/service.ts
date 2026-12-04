import { Inject, Injectable } from '@nestjs/common';
import { AppError } from '../platform/app-error.js';
import type { Clock } from '../ports/clock.js';
import { clockToken } from '../ports/clock.js';
import type {
  IngestOutcome,
  IngestTransaction,
  IngestTransactionCounts,
} from '../records/index.js';
import { RecordsService } from '../records/index.js';
import { RulesService } from '../rules/index.js';
import { ingestErrors } from './errors.js';
import { findProblems, normaliseTransaction } from './rules.js';
import type { BankData } from './types.js';

function prepareTransactions(data: BankData): IngestTransaction[] {
  const problems = findProblems(data);
  if (problems.length > 0) {
    throw new AppError(ingestErrors.invalidBankData, { problems });
  }
  return data.transactions.map(normaliseTransaction);
}

@Injectable()
export class IngestService {
  readonly #records: RecordsService;
  readonly #rules: RulesService;
  readonly #clock: Clock;

  constructor(records: RecordsService, rules: RulesService, @Inject(clockToken) clock: Clock) {
    this.#records = records;
    this.#rules = rules;
    this.#clock = clock;
  }

  async ingest(data: BankData): Promise<IngestOutcome> {
    const transactions = prepareTransactions(data);
    return this.#records.ingest({
      syncedAt: this.#clock.now(),
      accounts: data.accounts,
      transactions,
      classify: await this.#rules.classifier(),
    });
  }

  async preview(data: BankData): Promise<IngestTransactionCounts> {
    const transactions = prepareTransactions(data);
    return this.#records.previewIngest({ transactions, classify: await this.#rules.classifier() });
  }
}
