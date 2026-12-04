import { Inject, Injectable } from '@nestjs/common';
import { AppError } from '../../platform/app-error.js';
import type {
  BankAccount,
  BankAccounts,
  BankDataSource,
  SkippedBankAccount,
} from '../../ports/bank-data.js';
import type {
  BrokerageAccountListing,
  BrokerageDataSource,
  BrokeragePosition,
  BrokeragePositions,
} from '../../ports/brokerage-data.js';
import type { Clock } from '../../ports/clock.js';
import { clockToken } from '../../ports/clock.js';
import type { Credentials } from '../../ports/credentials.js';
import { credentialsToken } from '../../ports/credentials.js';
import type { IngestTransaction, SyncedRange } from '../../records/index.js';
import { redbarkErrors } from './errors.js';
import type { CategoryLabels, RedbarkAccount } from './response.js';
import {
  readAccount,
  readBalance,
  readBrokerageAccount,
  readCategoryLabels,
  readErrorCode,
  readList,
  readPosition,
  readTransaction,
} from './response.js';

const baseUrl = 'https://api.redbark.com/v2/';
const apiVersion = '2026-10-01.wattle';
const limit = 100;
const maxPages = 51;
const requestsPerMinute = 30;
const minute = 60_000;
const timeout = 30_000;
const maxRetryDelay = 120_000;

const planRequiredCode = 'professional_required';

type Endpoint = 'accounts' | 'balances' | 'transactions' | 'provider_categories' | 'holdings';
type PagedEndpoint = Exclude<Endpoint, 'balances'>;

class PlanRequired extends Error {
  override readonly name = 'PlanRequired';
}

function statusError(status: number): AppError {
  switch (status) {
    case 401:
      return new AppError(redbarkErrors.keyRefused);
    case 403:
      return new AppError(redbarkErrors.accessDenied);
    case 429:
      return new AppError(redbarkErrors.rateLimited);
    case 424:
    case 503:
      return new AppError(redbarkErrors.unavailable);
    default:
      return new AppError(redbarkErrors.invalidResponse);
  }
}

function nextPage(next: string): string {
  const token = URL.parse(next, baseUrl)?.searchParams.get('page');
  if (token === undefined || token === null || token === '') {
    throw new AppError(redbarkErrors.invalidResponse);
  }
  return token;
}

@Injectable()
export class RedbarkClient implements BankDataSource, BrokerageDataSource {
  readonly #credentials: Credentials;
  readonly #clock: Clock;
  readonly #requests: number[] = [];
  #pending: Promise<unknown> = Promise.resolve();
  #labels: Promise<CategoryLabels> | null = null;

  constructor(
    @Inject(credentialsToken) credentials: Credentials,
    @Inject(clockToken) clock: Clock,
  ) {
    this.#credentials = credentials;
    this.#clock = clock;
  }

  async accounts(accountId?: string): Promise<BankAccounts> {
    this.#labels = null;
    const listed = new Map<string, RedbarkAccount>();
    for await (const item of this.#pages('accounts', new URLSearchParams())) {
      const account = readAccount(item);
      if (account !== null && (accountId === undefined || accountId === account.sourceId)) {
        listed.set(account.sourceId, account);
      }
    }
    const eligible = new Map<string, Omit<BankAccount, 'balanceCents'>>();
    const skippedAccounts: SkippedBankAccount[] = [];
    for (const account of listed.values()) {
      if ('reason' in account) {
        skippedAccounts.push({ name: account.name, reason: account.reason });
      } else {
        eligible.set(account.sourceId, account);
      }
    }
    const accountIds = [...eligible.keys()];
    const accounts: BankAccount[] = [];
    for (let start = 0; start < accountIds.length; start += limit) {
      const batch = new Set(accountIds.slice(start, start + limit));
      const query = new URLSearchParams();
      for (const sourceId of batch) {
        query.append('account', sourceId);
      }
      const { data, next } = readList(await this.#get('balances', query));
      if (next !== null) {
        throw new AppError(redbarkErrors.invalidResponse);
      }
      for (const item of data) {
        const { accountId: sourceId, current } = readBalance(item);
        const account = eligible.get(sourceId);
        if (
          account === undefined ||
          !batch.delete(sourceId) ||
          (current !== null && current.currency !== account.currency)
        ) {
          throw new AppError(redbarkErrors.invalidResponse);
        }
        accounts.push({ ...account, balanceCents: current?.amountCents ?? null });
      }
      if (batch.size > 0) {
        throw new AppError(redbarkErrors.invalidResponse);
      }
    }
    return { accounts, skippedAccounts };
  }

  async transactions(accountId: string, range: SyncedRange): Promise<IngestTransaction[]> {
    const transactions = new Map<string, IngestTransaction>();
    const labels = await this.#categoryLabels();
    const query = new URLSearchParams({ account: accountId, ...range });
    for await (const item of this.#pages('transactions', query)) {
      const transaction = readTransaction(item, accountId, labels);
      if (transaction !== null) {
        transactions.set(transaction.sourceId, transaction);
      }
    }
    return [...transactions.values()];
  }

  async brokerageAccounts(): Promise<BrokerageAccountListing[]> {
    const listed = new Map<string, BrokerageAccountListing>();
    for await (const item of this.#pages('accounts', new URLSearchParams())) {
      const account = readBrokerageAccount(item);
      if (account !== null) {
        listed.set(account.sourceId, account);
      }
    }
    return [...listed.values()];
  }

  async positions(accountId: string): Promise<BrokeragePositions> {
    const positions = new Map<string, BrokeragePosition>();
    let skippedRows = 0;
    try {
      for await (const item of this.#pages(
        'holdings',
        new URLSearchParams({ account: accountId }),
      )) {
        const position = readPosition(item, accountId);
        const key = position === null ? null : JSON.stringify([position.ticker, position.market]);
        if (position === null || key === null || positions.has(key)) {
          skippedRows += 1;
        } else {
          positions.set(key, position);
        }
      }
    } catch (error) {
      if (error instanceof PlanRequired) {
        return { planRequired: true };
      }
      throw error;
    }
    return { planRequired: false, positions: [...positions.values()], skippedRows };
  }

  async #categoryLabels(): Promise<CategoryLabels> {
    this.#labels ??= this.#readCategoryLabels();
    return this.#labels;
  }

  async #readCategoryLabels(): Promise<CategoryLabels> {
    try {
      const items: unknown[] = [];
      for await (const item of this.#pages('provider_categories', new URLSearchParams())) {
        items.push(item);
      }
      return readCategoryLabels(items);
    } catch {
      return new Map();
    }
  }

  async *#pages(endpoint: PagedEndpoint, query: URLSearchParams) {
    query.set('limit', String(limit));
    const seen = new Set<string>();
    for (let page = 1; page <= maxPages; page += 1) {
      const { data, next } = readList(await this.#get(endpoint, query));
      yield* data;
      if (next === null) {
        return;
      }
      const token = nextPage(next);
      if (seen.has(token)) {
        throw new AppError(redbarkErrors.invalidResponse);
      }
      seen.add(token);
      query.set('page', token);
    }
    throw new AppError(redbarkErrors.invalidResponse);
  }

  #get(endpoint: Endpoint, query: URLSearchParams): Promise<unknown> {
    const url = new URL(endpoint, baseUrl);
    url.search = query.toString();
    const call = this.#pending.then(() => this.#request(url, endpoint));
    this.#pending = call.catch(() => undefined);
    return call;
  }

  async #request(url: URL, endpoint: Endpoint): Promise<unknown> {
    let retryAt = 0;
    for (let attempt = 0; ; attempt += 1) {
      const key = await this.#credentials.read('redbarkApiKey');
      if (key === undefined) {
        throw new AppError(redbarkErrors.keyMissing);
      }
      await this.#takeRequestSlot(retryAt);
      const response = await fetch(url, {
        headers: { Authorization: `Bearer ${key.reveal()}`, 'Redbark-Version': apiVersion },
        redirect: 'error',
        signal: AbortSignal.timeout(timeout),
      }).catch(() => {
        throw new AppError(redbarkErrors.unavailable);
      });
      if (response.ok && response.headers.get('X-Redbark-Truncated') !== 'true') {
        return response.json().catch(() => {
          throw new AppError(redbarkErrors.invalidResponse);
        });
      }
      if (
        response.status === 403 &&
        endpoint === 'holdings' &&
        readErrorCode(await response.json().catch(() => null)) === planRequiredCode
      ) {
        throw new PlanRequired();
      }
      await response.body?.cancel().catch(() => undefined);
      if (response.ok) {
        throw new AppError(redbarkErrors.truncated);
      }
      if (response.status !== 429 || attempt === 2) {
        throw statusError(response.status);
      }
      const retryAfter = response.headers.get('Retry-After');
      const wait =
        retryAfter === null
          ? Number.NaN
          : /^\d+$/.test(retryAfter)
            ? Number(retryAfter) * 1000
            : this.#clock.millisecondsUntil(retryAfter);
      if (!Number.isSafeInteger(wait) || wait > maxRetryDelay) {
        throw statusError(response.status);
      }
      retryAt = this.#clock.monotonicMilliseconds() + Math.max(0, wait);
    }
  }

  async #takeRequestSlot(retryAt: number): Promise<void> {
    const oldest = this.#requests[0];
    const rateLimitedUntil =
      this.#requests.length >= requestsPerMinute && oldest !== undefined ? oldest + minute : 0;
    const readyAt = Math.max(rateLimitedUntil, retryAt);
    let now = this.#clock.monotonicMilliseconds();
    while (now < readyAt) {
      await this.#clock.sleep(Math.min(maxRetryDelay, Math.ceil(readyAt - now)));
      now = this.#clock.monotonicMilliseconds();
    }
    if (this.#requests.length >= requestsPerMinute) {
      this.#requests.shift();
    }
    this.#requests.push(now);
  }
}
