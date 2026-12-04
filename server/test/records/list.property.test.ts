import type { TestCase } from '@hegeldev/hegel';
import * as gs from '@hegeldev/hegel/generators';
import { expect, test } from 'vitest';
import type {
  TransactionFilter,
  TransactionOrder,
  TransactionView,
} from '../../src/records/index.js';
import { impactTags } from '../../src/records/index.js';
import { bankData, dates, textAlphabet } from '../support/generators.js';
import { propertyAsync } from '../support/property.js';
import type { Services } from '../support/services.js';
import { withServices } from '../support/services.js';

const noFilter = {};
const noOrder: TransactionOrder = { sort: undefined, direction: undefined };

async function everything(services: Services): Promise<TransactionView[]> {
  return services.records.listAllTransactions({ filter: noFilter, order: noOrder });
}

function asciiLower(value: string): string {
  return value.replace(/[A-Z]/g, (letter) => letter.toLowerCase());
}

function satisfies(filter: TransactionFilter, row: TransactionView): boolean {
  return (
    (filter.from === undefined || row.date >= filter.from) &&
    (filter.to === undefined || row.date <= filter.to) &&
    (filter.accountId === undefined || row.accountId === filter.accountId) &&
    (filter.search === undefined ||
      asciiLower(row.description).includes(asciiLower(filter.search))) &&
    (filter.impactTag === undefined || row.impactTag === filter.impactTag) &&
    (filter.categorised === undefined || (row.category !== null) === filter.categorised) &&
    (filter.categoryId === undefined || row.category?.id === filter.categoryId) &&
    (filter.taxRelated === undefined || row.taxRelated === filter.taxRelated)
  );
}

function inRequestedOrder(rows: readonly TransactionView[], order: TransactionOrder): number[] {
  const direction = order.direction === 'asc' ? 1 : -1;
  const key = (row: TransactionView): string | number =>
    order.sort === 'amount' ? row.amountCents : row.date;
  return rows
    .toSorted((a, b) => {
      const left = key(a);
      const right = key(b);
      const byKey = left < right ? -1 : left > right ? 1 : 0;
      return direction * (byKey === 0 ? a.id - b.id : byKey);
    })
    .map((row) => row.id);
}

async function categoriseSome({
  tc,
  services,
  categoryIds,
}: {
  tc: TestCase;
  services: Services;
  categoryIds: readonly number[];
}): Promise<void> {
  for (const row of await everything(services)) {
    const choice = tc.draw(
      gs.integers({ minValue: -1, maxValue: categoryIds.length - 1 }),
      'category',
    );
    const categoryId = categoryIds[choice];
    if (categoryId !== undefined) {
      await services.records.categorise({
        ids: [row.id],
        categorisation: {
          categoryId,
          impactTag: tc.draw(gs.sampledFrom(impactTags), 'impact'),
          taxRelated: tc.draw(gs.booleans(), 'tax'),
        },
      });
    }
  }
}

function drawSearch(tc: TestCase, rows: readonly TransactionView[]): string {
  const random = tc.draw(gs.text({ alphabet: textAlphabet, maxSize: 3 }), 'random search');
  const row =
    rows[tc.draw(gs.integers({ minValue: 0, maxValue: Math.max(rows.length - 1, 0) }), 'row')];
  const start = tc.draw(gs.integers({ minValue: 0, maxValue: 7 }), 'start');
  const length = tc.draw(gs.integers({ minValue: 1, maxValue: 3 }), 'length');
  const upper = tc.draw(gs.booleans(), 'upper case');
  if (row === undefined || !tc.draw(gs.booleans(), 'from a row')) {
    return random;
  }
  const piece = row.description.slice(start, start + length);
  return upper ? piece.toUpperCase() : piece.toLowerCase();
}

function drawFilter({
  tc,
  rows,
  accountIds,
  categoryIds,
}: {
  tc: TestCase;
  rows: readonly TransactionView[];
  accountIds: readonly number[];
  categoryIds: readonly number[];
}): TransactionFilter {
  const some = <T>(
    generator: gs.PrintableGenerator<T>,
    label: string,
    likelihood = 0.3,
  ): T | undefined =>
    tc.draw(gs.weightedBooleans(likelihood), `use ${label}`)
      ? tc.draw(generator, label)
      : undefined;
  const existing = rows.map((row) => row.date);
  const date = existing.length === 0 ? dates : gs.oneOf(dates, gs.sampledFrom(existing));
  return {
    from: some(date, 'from', 0.5),
    to: some(date, 'to', 0.5),
    accountId: some(gs.sampledFrom(accountIds), 'account'),
    search: tc.draw(gs.booleans(), 'use search') ? drawSearch(tc, rows) : undefined,
    impactTag: some(gs.sampledFrom(impactTags), 'impact tag'),
    categorised: some(gs.booleans(), 'categorised'),
    categoryId: some(gs.sampledFrom(categoryIds), 'category'),
    taxRelated: some(gs.booleans(), 'tax related'),
  };
}

test('[R15] [R16] a filtered list returns each matching transaction once, in order, across pages', () =>
  propertyAsync(async (tc) => {
    const data = bankData({
      tc,
      maxTransactions: 20,
      amounts: gs.integers({ minValue: -3, maxValue: 3 }),
    });
    await withServices(async (services) => {
      await services.ingest.ingest(data);
      const first = await services.categories.create({ name: 'First', colour: '#111111' });
      const second = await services.categories.create({ name: 'Second', colour: '#222222' });
      const categoryIds = [first.id, second.id];
      await categoriseSome({ tc, services, categoryIds });
      const all = await everything(services);
      const accountIds = (await services.records.allAccounts()).map((account) => account.id);
      const filter = drawFilter({ tc, rows: all, accountIds, categoryIds });
      const order: TransactionOrder = {
        sort:
          tc.draw(gs.optional(gs.sampledFrom(['date', 'amount'] as const)), 'sort') ?? undefined,
        direction:
          tc.draw(gs.optional(gs.sampledFrom(['asc', 'desc'] as const)), 'direction') ?? undefined,
      };
      const pageSize = tc.draw(gs.integers({ minValue: 1, maxValue: 7 }), 'page size');

      const matching = all.filter((row) => satisfies(filter, row));
      const expected = inRequestedOrder(matching, order);
      const seen: number[] = [];
      const pages = Math.ceil(expected.length / pageSize) + 1;
      for (let page = 1; page <= pages; page += 1) {
        const result = await services.records.listTransactions({
          filter,
          order,
          request: { page, pageSize },
        });
        expect(result.total).toBe(expected.length);
        expect(result.page).toBe(page);
        expect(result.pageSize).toBe(pageSize);
        expect(result.items.length).toBeLessThanOrEqual(pageSize);
        for (const row of result.items) {
          expect(satisfies(filter, row)).toBe(true);
          expect(row).toEqual(all.find((candidate) => candidate.id === row.id));
        }
        seen.push(...result.items.map((row) => row.id));
      }
      expect(seen).toEqual(expected);
    });
  }));
