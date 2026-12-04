import * as gs from '@hegeldev/hegel/generators';
import { afterEach, expect, test, vi } from 'vitest';
import { propertyAsync } from '../support/property.js';
import { fakeRedbark } from '../support/redbark.js';
import { withServices } from '../support/services.js';

const tickers = ['AAPL', 'MSFT', 'IBM'] as const;

function sorted(ids: readonly number[]): number[] {
  return ids.toSorted((a, b) => a - b);
}

afterEach(() => {
  vi.unstubAllGlobals();
});

test('[R39] a holding with no quantity never blocks or joins a snapshot, even with no price', () =>
  propertyAsync(async (tc) => {
    const held = tc.draw(
      gs.arrays(gs.booleans(), { minSize: 1, maxSize: tickers.length }),
      'which holdings have a quantity',
    );
    await withServices(async (services) => {
      fakeRedbark();
      const ids: number[] = [];
      for (const [index, hasQuantity] of held.entries()) {
        const holding = await services.portfolio.addHolding({
          ticker: tickers[index] ?? 'AAPL',
          market: 'NASDAQ',
          portfolio: 'personal',
          currency: 'USD',
          heldAt: null,
          note: null,
        });
        if (hasQuantity) {
          await services.portfolio.addTrade(holding.id, {
            date: '2026-11-02',
            kind: 'buy',
            quantity: '2',
            price: '10',
            amount: null,
            ratio: null,
            averageCost: null,
          });
          ids.push(holding.id);
        }
      }
      const refresh = await services.portfolio.refresh();
      expect(sorted(refresh.unpriceable.map(({ holdingId }) => holdingId))).toEqual(ids);
      expect(refresh.snapshotSkipped).toBe(ids.length > 0 ? 'price:missing' : null);
      expect(refresh.snapshot === null).toBe(ids.length > 0);
      const snapshot = await services.portfolio.snapshot();
      expect(sorted(snapshot.holdings.map(({ holdingId }) => holdingId))).toEqual(ids);
    });
  }));
