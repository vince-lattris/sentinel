import { AppError } from '../../platform/app-error.js';
import { ExactDecimal } from '../../platform/decimal.js';
import type { BankAccount, SkippedBankAccount } from '../../ports/bank-data.js';
import type { BrokerageAccountListing, BrokeragePosition } from '../../ports/brokerage-data.js';
import type { IngestTransaction } from '../../records/index.js';
import { redbarkErrors } from './errors.js';

function invalidResponse(): never {
  throw new AppError(redbarkErrors.invalidResponse);
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readObject(value: unknown): Record<string, unknown> {
  return isObject(value) ? value : invalidResponse();
}

function readText(value: unknown): string {
  return typeof value === 'string' ? value : invalidResponse();
}

function readOptionalText(value: unknown): string | null {
  const text = value === null || value === undefined ? '' : readText(value).trim();
  return text === '' ? null : text;
}

function readMaskedNumber(value: unknown): string | null {
  const digits = (readOptionalText(value) ?? '').replaceAll(/\D/g, '');
  return digits.length < 4 ? null : `xxxx${digits.slice(-4)}`;
}

function readMoney(value: unknown): { amountCents: number; currency: string } {
  const { amount, currency } = readObject(value);
  if (typeof amount !== 'number' || !Number.isSafeInteger(amount)) {
    invalidResponse();
  }
  return { amountCents: amount, currency: readText(currency).toUpperCase() };
}

export function readList(value: unknown): { data: readonly unknown[]; next: string | null } {
  const { object, data, next_page_url: next } = readObject(value);
  if (object !== 'list' || !Array.isArray(data)) {
    invalidResponse();
  }
  return { data, next: next === null ? null : readText(next) };
}

export type RedbarkAccount =
  | Omit<BankAccount, 'balanceCents'>
  | (SkippedBankAccount & { readonly sourceId: string });

export function readAccount(value: unknown): RedbarkAccount | null {
  const account = readObject(value);
  const sourceId = readText(account.id);
  const name = readText(account.name);
  const category = readText(account.category);
  if (category === 'brokerage') {
    return null;
  }
  if (category !== 'banking') {
    return { sourceId, name, reason: 'not-banking' };
  }
  if (readText(account.status) === 'unavailable') {
    return { sourceId, name, reason: 'unavailable' };
  }
  return {
    sourceId,
    name,
    institution: readText(readObject(account.institution).name),
    currency: readText(account.currency).toUpperCase(),
    type: readText(account.type),
    accountNumber: readMaskedNumber(account.account_number),
    nickname: readOptionalText(account.nickname),
  };
}

export function readBalance(value: unknown): {
  accountId: string;
  current: { amountCents: number; currency: string } | null;
} {
  const balance = readObject(value);
  return {
    accountId: readText(balance.account),
    current:
      balance.freshness === 'unavailable' || balance.current === null
        ? null
        : readMoney(balance.current),
  };
}

export type CategoryLabels = ReadonlyMap<string, string>;

const entities: Readonly<Record<string, string>> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
};

function unescapeHtml(text: string): string {
  return text.replaceAll(/&(?:amp|lt|gt|quot|#39);/g, (entity) => entities[entity] ?? entity);
}

export function readCategoryLabels(items: readonly unknown[]): CategoryLabels {
  const entries = items.map((item) => {
    const category = readObject(item);
    return {
      key: readText(category.key),
      label: unescapeHtml(readText(category.label)),
      parent: readOptionalText(category.parent),
    };
  });
  const labels = new Map(entries.map((entry) => [entry.key, entry.label]));
  const resolved = new Map<string, string>();
  const conflicting = new Set<string>();
  for (const entry of entries) {
    const label = (entry.parent === null ? undefined : labels.get(entry.parent)) ?? entry.label;
    const earlier = resolved.get(entry.key);
    if (earlier !== undefined && earlier !== label) {
      conflicting.add(entry.key);
    }
    resolved.set(entry.key, label);
  }
  for (const key of conflicting) {
    resolved.delete(key);
  }
  return resolved;
}

function readRedbarkCategory(value: unknown, labels: CategoryLabels): string | null {
  const code = typeof value === 'string' ? readOptionalText(value) : null;
  return code === null ? null : (labels.get(code) ?? null);
}

export function readTransaction(
  value: unknown,
  accountId: string,
  labels: CategoryLabels,
): IngestTransaction | null {
  const transaction = readObject(value);
  if (readText(transaction.status) !== 'posted') {
    return null;
  }
  if (transaction.account !== accountId) {
    invalidResponse();
  }
  return {
    sourceId: readText(transaction.id),
    accountSourceId: accountId,
    date: readText(transaction.date),
    description: readText(transaction.description),
    merchantName: transaction.merchant_name === null ? null : readText(transaction.merchant_name),
    ...readMoney(transaction.amount),
    redbarkCategory: readRedbarkCategory(transaction.provider_category, labels),
  };
}

export function readBrokerageAccount(value: unknown): BrokerageAccountListing | null {
  const account = readObject(value);
  if (readText(account.category) !== 'brokerage') {
    return null;
  }
  const name = readOptionalText(account.name) ?? invalidResponse();
  return {
    sourceId: readText(account.id),
    name,
    available: readText(account.status) !== 'unavailable',
  };
}

const markets: ReadonlyMap<string, string> = new Map([
  ['XNAS', 'NASDAQ'],
  ['XNYS', 'NYSE'],
  ['ARCX', 'PCX'],
  ['XASE', 'AMEX'],
  ['XASX', 'ASX'],
  ['XLON', 'LSE'],
  ['XTSE', 'TSX'],
  ['XNZE', 'NZX'],
]);

const suffixes: ReadonlyMap<string, string> = new Map([
  ['ASX', '.AX'],
  ['LSE', '.L'],
  ['TSX', '.TO'],
  ['NZX', '.NZ'],
]);

const unknownExchange = 'UNKNOWN';

function readCurrency(value: unknown): string {
  const currency = readText(value).trim().toUpperCase();
  return /^[A-Z]{3}$/.test(currency) ? currency : invalidResponse();
}

function minorDigits(currency: string): number {
  const { maximumFractionDigits } = new Intl.NumberFormat('en', {
    style: 'currency',
    currency,
  }).resolvedOptions();
  return maximumFractionDigits ?? invalidResponse();
}

function readAverageCost(value: unknown, currency: string): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  const { amountCents, currency: costCurrency } = readMoney(value);
  if (costCurrency !== currency) {
    invalidResponse();
  }
  const scale = ExactDecimal.from(`1e${minorDigits(currency)}`);
  return ExactDecimal.from(String(amountCents)).dividedBy(scale).toText();
}

function withSuffix(symbol: string, market: string | undefined): string {
  const suffix = market === undefined ? undefined : suffixes.get(market);
  return suffix === undefined || symbol.endsWith(suffix) ? symbol : symbol + suffix;
}

function readListedPosition(value: unknown, accountId: string): BrokeragePosition {
  const holding = readObject(value);
  if (holding.account !== undefined && holding.account !== null && holding.account !== accountId) {
    invalidResponse();
  }
  const currency = readCurrency(holding.currency);
  const exchange = readOptionalText(holding.exchange)?.toUpperCase() ?? unknownExchange;
  const market = markets.get(exchange);
  const symbol = readOptionalText(holding.symbol)?.toUpperCase() ?? invalidResponse();
  const quantity = ExactDecimal.parse(readText(holding.quantity).trim()) ?? invalidResponse();
  return {
    ticker: withSuffix(symbol, market),
    market: market ?? exchange,
    currency,
    quantity: quantity.toText(),
    averageCost: readAverageCost(holding.average_price, currency),
    knownMarket: market !== undefined,
  };
}

export function readPosition(value: unknown, accountId: string): BrokeragePosition | null {
  try {
    return readListedPosition(value, accountId);
  } catch (error) {
    if (error instanceof AppError) {
      return null;
    }
    throw error;
  }
}

export function readErrorCode(value: unknown): string | null {
  if (!isObject(value)) {
    return null;
  }
  const code = value.code ?? (isObject(value.error) ? value.error.code : undefined);
  return typeof code === 'string' ? code : null;
}
