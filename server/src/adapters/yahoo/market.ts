import type { PriceInstrument } from '../../ports/prices.js';

const marketCodes: ReadonlyMap<string, readonly string[]> = new Map([
  ['NASDAQ', ['NMS', 'NGM', 'NCM', 'NAS']],
  ['NYSE', ['NYQ']],
  ['AMEX', ['ASE']],
  ['LSE', ['LSE']],
  ['TSX', ['TOR']],
  ['NZX', ['NZE']],
]);

const suffixes: ReadonlyMap<string, string> = new Map([
  ['ASX', '.AX'],
  ['LSE', '.L'],
  ['TOR', '.TO'],
  ['NZE', '.NZ'],
]);

export function matchesMarket(requested: string, exchange: string): boolean {
  return requested === exchange || (marketCodes.get(requested)?.includes(exchange) ?? false);
}

export function yahooSymbol({ ticker, market }: PriceInstrument): string {
  const exchange = marketCodes.get(market)?.[0] ?? market;
  const suffix = suffixes.get(exchange);
  return suffix !== undefined && !ticker.endsWith(suffix) ? ticker + suffix : ticker;
}
