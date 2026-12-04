import type { ExactDecimal } from '../platform/decimal.js';

export interface PriceInstrument {
  readonly ticker: string;
  readonly market: string;
}

export interface MarketPrice {
  readonly amount: ExactDecimal;
  readonly currency: string;
  readonly date: string;
}

export interface MarketQuote extends MarketPrice {
  readonly latestClose: MarketPrice | null;
}

export interface TickerMatch extends PriceInstrument {
  readonly name: string;
}

export interface PriceSource {
  current(instrument: PriceInstrument, refresh: boolean): Promise<MarketQuote>;
  forex(from: string, to: string, refresh: boolean): Promise<MarketPrice>;
  search(query: string, market: string): Promise<TickerMatch[]>;
  history(instrument: PriceInstrument, range: { from: string; to: string }): Promise<MarketPrice[]>;
}

export const priceSourceToken = Symbol('PriceSource');
