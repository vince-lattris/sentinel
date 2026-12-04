import * as gs from '@hegeldev/hegel/generators';
import { parse } from 'lossless-json';
import { expect, test } from 'vitest';
import { property } from '../../../test/support/property.js';
import { readQuote, sameSymbol } from './response.js';

const currencies = gs.sampledFrom(['AUD', 'NZD', 'GBP', 'JPY', 'HKD', 'EUR']);

function chart(symbol: string, currency: string): unknown {
  return parse(
    JSON.stringify({
      chart: {
        result: [
          {
            meta: {
              symbol,
              currency,
              exchangeName: 'CCY',
              exchangeTimezoneName: 'Europe/London',
              regularMarketPrice: 1.5,
              regularMarketTime: 1_796_363_614,
            },
            timestamp: [1_796_363_614],
            indicators: { quote: [{ close: [1.5] }] },
          },
        ],
        error: null,
      },
    }),
  );
}

test('[R36] a US dollar rate is read whether Yahoo names it USDXXX=X or XXX=X', () =>
  property((tc) => {
    const to = tc.draw(currencies, 'to');
    const requested = `USD${to}=X`;
    const reported = tc.draw(gs.sampledFrom([requested, `${to}=X`]), 'reported');
    const quote = readQuote(chart(reported, to), { symbol: requested, now: 1_796_363_700 });
    expect({ amount: quote.amount.toText(), currency: quote.currency }).toEqual({
      amount: '1.5',
      currency: to,
    });
  }));

test('[R36] any other renamed symbol is still not found', () =>
  property((tc) => {
    const to = tc.draw(currencies, 'to');
    const from = tc.draw(gs.sampledFrom(['HKD', 'JPY', 'EUR']), 'from');
    const requested = `${from}${to}=X`;
    expect(sameSymbol(requested, `${to}=X`)).toBe(false);
    expect(sameSymbol('AAPL', 'MSFT')).toBe(false);
    expect(sameSymbol(`USD${to}=X`, `USD${to}=X`)).toBe(true);
    expect(() =>
      readQuote(chart(`${to}=X`, to), { symbol: requested, now: 1_796_363_700 }),
    ).toThrow();
  }));
