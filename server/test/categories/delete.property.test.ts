import * as gs from '@hegeldev/hegel/generators';
import { expect, test } from 'vitest';
import { AppError } from '../../src/platform/app-error.js';
import { bankData } from '../support/generators.js';
import { propertyAsync } from '../support/property.js';
import type { Services } from '../support/services.js';
import { withServices } from '../support/services.js';

const kinds = [
  'create category',
  'create rule',
  'delete rule',
  'categorise transaction',
  'delete category',
] as const;

const step = gs.record({
  kind: gs.sampledFrom(kinds),
  first: gs.integers({ minValue: 0, maxValue: 20 }),
  second: gs.integers({ minValue: 0, maxValue: 20 }),
});

interface Model {
  readonly categories: number[];
  readonly ruleCategory: Map<number, number>;
  readonly transactionCategory: Map<number, number>;
}

function pick<T>(items: readonly T[], index: number): T | undefined {
  return items[index % items.length];
}

async function failureOf(work: Promise<unknown>): Promise<unknown> {
  try {
    await work;
    return null;
  } catch (error) {
    return error;
  }
}

async function deleteCategory({
  services,
  model,
  id,
}: {
  services: Services;
  model: Model;
  id: number;
}): Promise<void> {
  const used =
    [...model.ruleCategory.values()].includes(id) ||
    [...model.transactionCategory.values()].includes(id);
  const failure = await failureOf(services.categories.remove(id));
  const stillThere = (await services.categories.list()).some((category) => category.id === id);
  if (used) {
    expect(failure).toBeInstanceOf(AppError);
    expect(failure instanceof AppError ? failure.definition.code : null).toBe('category:in-use');
    expect(stillThere).toBe(true);
  } else {
    expect(failure).toBeNull();
    expect(stillThere).toBe(false);
    model.categories.splice(model.categories.indexOf(id), 1);
  }
}

test('[R21] a category is deleted only when no transaction or rule uses it', () =>
  propertyAsync(async (tc) => {
    const data = bankData({ tc, maxTransactions: 4 });
    const steps = tc.draw(gs.arrays(step, { maxSize: 25 }), 'steps');
    await withServices(async (services) => {
      await services.ingest.ingest(data);
      const transactionIds = (
        await services.records.listAllTransactions({
          filter: {},
          order: { sort: undefined, direction: undefined },
        })
      ).map((row) => row.id);
      const model: Model = {
        categories: [],
        ruleCategory: new Map(),
        transactionCategory: new Map(),
      };
      let counter = 0;
      for (const { kind, first, second } of steps) {
        counter += 1;
        const categoryId = pick(model.categories, first);
        if (kind === 'create category') {
          const created = await services.categories.create({
            name: `Category ${counter}`,
            colour: '#abcdef',
          });
          model.categories.push(created.id);
        } else if (kind === 'create rule' && categoryId !== undefined) {
          const rule = await services.rules.create({
            categoryId,
            pattern: `pattern ${counter}`,
            match: 'contains',
            impactTag: 'neutral',
            taxRelated: false,
            note: null,
          });
          model.ruleCategory.set(rule.id, categoryId);
        } else if (kind === 'delete rule') {
          const ruleId = pick([...model.ruleCategory.keys()], first);
          if (ruleId !== undefined) {
            await services.rules.remove(ruleId);
            model.ruleCategory.delete(ruleId);
          }
        } else if (kind === 'categorise transaction') {
          const transactionId = pick(transactionIds, second);
          const chosen = pick(model.categories, second);
          if (transactionId !== undefined && chosen !== undefined) {
            await services.records.categorise({
              ids: [transactionId],
              categorisation: { categoryId: chosen, impactTag: 'real-out', taxRelated: false },
            });
            model.transactionCategory.set(transactionId, chosen);
          }
        } else if (kind === 'delete category' && categoryId !== undefined) {
          await deleteCategory({ services, model, id: categoryId });
        }
      }
      const remaining = (await services.categories.list()).map((category) => category.id);
      expect(remaining.toSorted((a, b) => a - b)).toEqual(
        model.categories.toSorted((a, b) => a - b),
      );
      const rules = await services.rules.list();
      expect(rules.map((rule) => rule.category.id).every((id) => remaining.includes(id))).toBe(
        true,
      );
    });
  }));
