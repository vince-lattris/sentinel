import { isLosslessNumber } from 'lossless-json';
import { AppError } from '../../platform/app-error.js';
import { ExactDecimal } from '../../platform/decimal.js';
import type { MarketPrice, MarketQuote, TickerMatch } from '../../ports/prices.js';
import { yahooErrors } from './errors.js';
import { matchesMarket } from './market.js';

const minorCurrencies: ReadonlyMap<string, string> = new Map([
  ['GBp', 'GBP'],
  ['GBX', 'GBP'],
  ['ZAc', 'ZAR'],
  ['ILA', 'ILS'],
]);
const hundred = ExactDecimal.from('100');

function invalidResponse(): never {
  throw new AppError(yahooErrors.invalidResponse);
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function object(value: unknown): Record<string, unknown> {
  return isObject(value) ? value : invalidResponse();
}

function list(value: unknown): readonly unknown[] {
  return Array.isArray(value) ? value : invalidResponse();
}

function first(value: unknown): unknown {
  return list(value)[0];
}

function text(value: unknown): string {
  return typeof value === 'string' && value !== '' ? value : invalidResponse();
}

function timestamp(value: unknown): number {
  const token = isLosslessNumber(value) ? value.value : '';
  const integer = /^-?\d+$/.test(token) ? Number(token) : Number.NaN;
  return Number.isSafeInteger(integer) && Math.abs(integer) <= 253_402_300_799
    ? integer
    : invalidResponse();
}

function formatter(zone: unknown): Intl.DateTimeFormat {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: text(zone),
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
  } catch {
    return invalidResponse();
  }
}

function dateAt(seconds: number, format: Intl.DateTimeFormat): string {
  return format.format(seconds * 1000);
}

function price(value: unknown, rawCurrency: unknown, date: string): MarketPrice {
  const amount = isLosslessNumber(value) ? ExactDecimal.parse(value.value) : null;
  const code = text(rawCurrency);
  const major = minorCurrencies.get(code);
  const currency = major ?? code;
  if (amount === null || amount.negative || !/^[A-Z]{3}$/.test(currency)) {
    return invalidResponse();
  }
  return { amount: major === undefined ? amount : amount.dividedBy(hundred), currency, date };
}

function chartResult(value: unknown): Record<string, unknown> {
  const { error, result } = object(object(value).chart);
  if (error !== null) {
    const { code } = object(error);
    if (code === 'Not Found') {
      throw new AppError(yahooErrors.notFound);
    }
    if (code === 'Unauthorized' || code === 'Forbidden') {
      throw new AppError(yahooErrors.unavailable);
    }
    return invalidResponse();
  }
  const row = first(result);
  if (row === undefined) {
    throw new AppError(yahooErrors.notFound);
  }
  return object(row);
}

const usdPair = /^USD([A-Z]{3})=X$/;

export function sameSymbol(requested: string, reported: string): boolean {
  const quoted = usdPair.exec(requested)?.[1];
  return reported === requested || (quoted !== undefined && reported === `${quoted}=X`);
}

function instrumentMeta({
  result,
  symbol,
  market,
}: {
  result: Record<string, unknown>;
  symbol: string;
  market: string | undefined;
}): Record<string, unknown> {
  const meta = object(result.meta);
  if (
    !sameSymbol(symbol, text(meta.symbol)) ||
    (market !== undefined && !matchesMarket(market, text(meta.exchangeName)))
  ) {
    throw new AppError(yahooErrors.notFound);
  }
  return meta;
}

function readCloses({
  result,
  meta,
  now,
}: {
  result: Record<string, unknown>;
  meta: Record<string, unknown>;
  now: number;
}): MarketPrice[] {
  if (result.timestamp === undefined || result.timestamp === null) {
    return [];
  }
  const dates = list(result.timestamp);
  const closes = list(object(first(object(result.indicators).quote)).close);
  if (dates.length !== closes.length) {
    return invalidResponse();
  }
  const format = formatter(meta.exchangeTimezoneName);
  const today = dateAt(now, format);
  const period = meta.currentTradingPeriod;
  const end =
    period === undefined || period === null ? null : timestamp(object(object(period).regular).end);
  const closedToday = end !== null && dateAt(end, format) === today && end <= now;
  const prices = new Map<string, MarketPrice>();
  for (const [index, rawDate] of dates.entries()) {
    const date = dateAt(timestamp(rawDate), format);
    const close = closes[index];
    if (close !== null && (date < today || (date === today && closedToday))) {
      prices.set(date, price(close, meta.currency, date));
    }
  }
  return [...prices.values()].toSorted((a, b) => a.date.localeCompare(b.date));
}

interface ChartContext {
  readonly symbol: string;
  readonly market?: string | undefined;
  readonly now: number;
}

export function readQuote(value: unknown, { symbol, market, now }: ChartContext): MarketQuote {
  const result = chartResult(value);
  const meta = instrumentMeta({ result, symbol, market });
  if (meta.regularMarketPrice === undefined || meta.regularMarketPrice === null) {
    throw new AppError(yahooErrors.notFound);
  }
  const current = price(
    meta.regularMarketPrice,
    meta.currency,
    dateAt(timestamp(meta.regularMarketTime), formatter(meta.exchangeTimezoneName)),
  );
  const latestClose =
    market === undefined ? null : (readCloses({ result, meta, now }).at(-1) ?? null);
  return { ...current, latestClose };
}

export function readHistory(value: unknown, { symbol, market, now }: ChartContext): MarketPrice[] {
  const result = chartResult(value);
  const meta = instrumentMeta({ result, symbol, market });
  return readCloses({ result, meta, now });
}

export function readSearch(value: unknown, market: string): TickerMatch[] {
  const matches = new Map<string, TickerMatch>();
  for (const quote of list(object(value).quotes)) {
    const { symbol, exchange, shortname, longname, isYahooFinance } = object(quote);
    if (
      isYahooFinance === false ||
      typeof symbol !== 'string' ||
      typeof exchange !== 'string' ||
      !matchesMarket(market, exchange)
    ) {
      continue;
    }
    const name =
      typeof longname === 'string' && longname.length > 0
        ? longname
        : typeof shortname === 'string' && shortname.length > 0
          ? shortname
          : symbol;
    matches.set(symbol, { ticker: symbol, market, name });
  }
  return [...matches.values()];
}
