import { Inject, Injectable } from '@nestjs/common';
import { parse } from 'lossless-json';
import { AppError } from '../../platform/app-error.js';
import type { Clock } from '../../ports/clock.js';
import { clockToken } from '../../ports/clock.js';
import type {
  MarketPrice,
  MarketQuote,
  PriceInstrument,
  PriceSource,
  TickerMatch,
} from '../../ports/prices.js';
import { yahooErrors } from './errors.js';
import { yahooSymbol } from './market.js';
import { readHistory, readQuote, readSearch } from './response.js';

const baseUrl = 'https://query1.finance.yahoo.com/';
const timeout = 10_000;
const cacheTime = 15 * 60_000;
const minute = 60_000;
const requestsPerMinute = 30;
const day = 86_400;

interface QuoteRequest {
  readonly symbol: string;
  readonly market?: string;
  readonly refresh: boolean;
}

function statusError(status: number): AppError {
  if (status === 404) {
    return new AppError(yahooErrors.notFound);
  }
  if (status === 429) {
    return new AppError(yahooErrors.rateLimited);
  }
  return new AppError(
    status === 401 || status === 403 || status >= 500
      ? yahooErrors.unavailable
      : yahooErrors.invalidResponse,
  );
}

@Injectable()
export class YahooClient implements PriceSource {
  readonly #clock: Clock;
  readonly #requests: number[] = [];
  readonly #cache = new Map<string, { quote: MarketQuote | null; expires: number }>();
  #pending: Promise<unknown> = Promise.resolve();

  constructor(@Inject(clockToken) clock: Clock) {
    this.#clock = clock;
  }

  current(instrument: PriceInstrument, refresh: boolean): Promise<MarketQuote> {
    return this.#quote({ symbol: yahooSymbol(instrument), market: instrument.market, refresh });
  }

  async forex(from: string, to: string, refresh: boolean): Promise<MarketPrice> {
    const quote = await this.#quote({ symbol: `${from}${to}=X`, refresh });
    if (quote.currency !== to || quote.amount.zero || quote.amount.negative) {
      throw new AppError(yahooErrors.invalidResponse);
    }
    return quote;
  }

  async search(query: string, market: string): Promise<TickerMatch[]> {
    const url = new URL('v1/finance/search', baseUrl);
    url.search = new URLSearchParams({ q: query, quotesCount: '50', newsCount: '0' }).toString();
    return readSearch(await this.#schedule(() => this.#request(url)), market);
  }

  async history(
    instrument: PriceInstrument,
    { from, to }: { from: string; to: string },
  ): Promise<MarketPrice[]> {
    const symbol = yahooSymbol(instrument);
    const period1 = this.#clock.utcMidnightSeconds(from) - day;
    const period2 = this.#clock.utcMidnightSeconds(to) + 2 * day;
    const url = this.#chart(symbol, { period1: String(period1), period2: String(period2) });
    const data = await this.#schedule(() => this.#request(url));
    return readHistory(data, {
      symbol,
      market: instrument.market,
      now: this.#clock.unixSeconds(),
    }).filter(({ date }) => date >= from && date <= to);
  }

  #quote({ symbol, market, refresh }: QuoteRequest): Promise<MarketQuote> {
    const key = `${market ?? ''}:${symbol}`;
    return this.#schedule(async () => {
      const cached = this.#cache.get(key);
      if (
        !refresh &&
        cached !== undefined &&
        cached.expires > this.#clock.monotonicMilliseconds()
      ) {
        if (cached.quote === null) {
          throw new AppError(yahooErrors.notFound);
        }
        return cached.quote;
      }
      this.#cache.delete(key);
      const url = this.#chart(symbol, { range: market === undefined ? '1d' : '5d' });
      try {
        const data = await this.#request(url);
        const quote = readQuote(data, { symbol, market, now: this.#clock.unixSeconds() });
        this.#remember(key, quote);
        return quote;
      } catch (error) {
        if (error instanceof AppError && error.definition.code === yahooErrors.notFound.code) {
          this.#remember(key, null);
        }
        throw error;
      }
    });
  }

  #remember(key: string, quote: MarketQuote | null): void {
    this.#cache.set(key, { quote, expires: this.#clock.monotonicMilliseconds() + cacheTime });
  }

  #chart(symbol: string, query: Record<string, string>): URL {
    const url = new URL(`v8/finance/chart/${encodeURIComponent(symbol)}`, baseUrl);
    url.search = new URLSearchParams({ ...query, interval: '1d' }).toString();
    return url;
  }

  #schedule<T>(work: () => Promise<T>): Promise<T> {
    const result = this.#pending.then(work);
    this.#pending = result.catch(() => undefined);
    return result;
  }

  async #request(url: URL): Promise<unknown> {
    await this.#takeSlot();
    const response = await fetch(url, {
      headers: { Accept: 'application/json', 'User-Agent': 'Sentinel' },
      redirect: 'error',
      signal: AbortSignal.timeout(timeout),
    }).catch(() => {
      throw new AppError(yahooErrors.unavailable);
    });
    if (!response.ok) {
      await response.body?.cancel().catch(() => undefined);
      throw statusError(response.status);
    }
    const body = await response.text().catch(() => {
      throw new AppError(yahooErrors.unavailable);
    });
    try {
      return parse(body);
    } catch {
      throw new AppError(yahooErrors.invalidResponse);
    }
  }

  async #takeSlot(): Promise<void> {
    const oldest = this.#requests[0];
    if (this.#requests.length >= requestsPerMinute && oldest !== undefined) {
      const ready = oldest + minute;
      let wait = ready - this.#clock.monotonicMilliseconds();
      while (wait > 0) {
        await this.#clock.sleep(Math.ceil(wait));
        wait = ready - this.#clock.monotonicMilliseconds();
      }
      this.#requests.shift();
    }
    this.#requests.push(this.#clock.monotonicMilliseconds());
  }
}
