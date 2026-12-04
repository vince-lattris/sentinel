import * as gs from '@hegeldev/hegel/generators';
import { expect, test } from 'vitest';
import type { TransactionView } from '../../src/records/index.js';
import { bankData } from '../support/generators.js';
import { propertyAsync } from '../support/property.js';
import type { Services } from '../support/services.js';
import { withServices } from '../support/services.js';

const noOrder = { sort: undefined, direction: undefined };

function listing(services: Services, categorised?: boolean): Promise<TransactionView[]> {
  return services.records.listAllTransactions({ filter: { categorised }, order: noOrder });
}

function storedLabel(label: string | null): string | null {
  const trimmed = label === null ? '' : label.trim();
  return trimmed === '' ? null : trimmed;
}

async function categoriseSome(services: Services, chosen: readonly number[]): Promise<void> {
  if (chosen.length === 0) {
    return;
  }
  const category = await services.categories.create({ name: 'Mine', colour: '#336699' });
  await services.records.categorise({
    ids: chosen,
    categorisation: { categoryId: category.id, impactTag: 'real-out', taxRelated: false },
  });
}

test('[R87] an uncategorised transaction shows the Redbark category it was synced with, and a user category replaces it', () =>
  propertyAsync(async (tc) => {
    const data = bankData({ tc, maxTransactions: 6 });
    await withServices(async (services) => {
      await services.ingest.ingest(data);
      const chosen = (await listing(services))
        .filter(() => tc.draw(gs.booleans(), 'categorise by hand'))
        .map((view) => view.id);
      await categoriseSome(services, chosen);
      const views = (await listing(services)).toSorted((a, b) => a.id - b.id);
      expect(views.map((view) => view.redbarkCategory)).toEqual(
        data.transactions.map((transaction, index) =>
          views[index]?.category === null ? storedLabel(transaction.redbarkCategory) : null,
        ),
      );
    });
  }));

test('[R88] turning Redbark categories off hides every one, and turning them back on shows them again at once', () =>
  propertyAsync(async (tc) => {
    const data = bankData({ tc, maxTransactions: 6 });
    await withServices(async (services) => {
      await services.ingest.ingest(data);
      const before = await listing(services);
      expect(await services.preferences.read()).toEqual({ redbarkCategories: true });
      await services.preferences.write({ redbarkCategories: false });
      const off = await listing(services);
      expect(off.map((view) => view.redbarkCategory)).toEqual(off.map(() => null));
      expect(off.map((view) => ({ ...view, redbarkCategory: null }))).toEqual(
        before.map((view) => ({ ...view, redbarkCategory: null })),
      );
      await services.preferences.write({ redbarkCategories: true });
      expect(await listing(services)).toEqual(before);
    });
  }));

test('[R24] [R87] a transaction with only a Redbark category still counts as uncategorised', () =>
  propertyAsync(async (tc) => {
    const data = bankData({ tc, maxTransactions: 6 });
    await withServices(async (services) => {
      await services.ingest.ingest(data);
      const all = await listing(services);
      const chosen = all
        .filter(() => tc.draw(gs.booleans(), 'categorise by hand'))
        .map((view) => view.id);
      await categoriseSome(services, chosen);
      const uncategorised = await listing(services, false);
      expect(uncategorised.map((view) => view.id).toSorted((a, b) => a - b)).toEqual(
        all
          .map((view) => view.id)
          .filter((id) => !chosen.includes(id))
          .toSorted((a, b) => a - b),
      );
      expect(uncategorised.every((view) => view.category === null)).toBe(true);
    });
  }));
