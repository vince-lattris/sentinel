import type { TestCase } from '@hegeldev/hegel';
import * as gs from '@hegeldev/hegel/generators';
import { expect, test } from 'vitest';
import type { TransactionView } from '../../src/records/index.js';
import { impactTags } from '../../src/records/index.js';
import { bankData } from '../support/generators.js';
import { propertyAsync } from '../support/property.js';
import type { Services } from '../support/services.js';
import { withServices } from '../support/services.js';

const noOrder = { sort: undefined, direction: undefined };
const noteText = gs.text({ alphabet: 'ab ', maxSize: 3 });
const patterns = gs.text({ alphabet: 'aAbB', minSize: 1, maxSize: 2 });

async function listing(services: Services): Promise<TransactionView[]> {
  const views = await services.records.listAllTransactions({ filter: {}, order: noOrder });
  return views.toSorted((a, b) => a.id - b.id);
}

async function givenUserState({
  tc,
  services,
  earlier,
}: {
  tc: TestCase;
  services: Services;
  earlier: number;
}): Promise<void> {
  for (const view of await listing(services)) {
    if (tc.draw(gs.booleans(), 'already categorised')) {
      await services.records.categorise({
        ids: [view.id],
        categorisation: {
          categoryId: earlier,
          impactTag: tc.draw(gs.sampledFrom(impactTags), 'earlier impact'),
          taxRelated: tc.draw(gs.booleans(), 'earlier tax'),
        },
      });
    }
    const note = tc.draw(gs.optional(noteText), 'existing note');
    if (note !== null) {
      await services.records.setNote({ id: view.id, note });
    }
  }
}

function matchesByDefinition(
  rule: { pattern: string; match: 'begins-with' | 'contains' },
  description: string,
): boolean {
  const at = description.trim().toLowerCase().indexOf(rule.pattern.toLowerCase());
  return rule.match === 'begins-with' ? at === 0 : at !== -1;
}

test('[R22] applying a rule never changes an excluded transaction or replaces a note', () =>
  propertyAsync(async (tc) => {
    const data = bankData({ tc, maxTransactions: 8 });
    await withServices(async (services) => {
      await services.ingest.ingest(data);
      const target = await services.categories.create({ name: 'Target', colour: '#112233' });
      const earlier = await services.categories.create({ name: 'Earlier', colour: '#445566' });
      await givenUserState({ tc, services, earlier: earlier.id });
      const rule = await services.rules.create({
        categoryId: target.id,
        pattern: tc.draw(patterns, 'pattern'),
        match: tc.draw(gs.sampledFrom(['begins-with', 'contains'] as const), 'match'),
        impactTag: tc.draw(gs.sampledFrom(impactTags), 'rule impact'),
        taxRelated: tc.draw(gs.booleans(), 'rule tax'),
        note: tc.draw(gs.optional(noteText), 'rule note'),
      });
      const before = await listing(services);
      const excluded = new Set(
        before.filter(() => tc.draw(gs.booleans(), 'excluded')).map((view) => view.id),
      );
      const applied = await services.rules.apply({ id: rule.id, excludedIds: [...excluded] });
      const after = await listing(services);

      const changed = before.filter(
        (view) => !excluded.has(view.id) && matchesByDefinition(rule, view.description),
      );
      expect(applied.appliedCount).toBe(changed.length);
      expect(after).toHaveLength(before.length);
      before.forEach((view, index) => {
        const expected = changed.includes(view)
          ? {
              ...view,
              category: rule.category,
              redbarkCategory: null,
              impactTag: rule.impactTag,
              taxRelated: rule.taxRelated,
              note: view.note === null ? rule.note : view.note,
            }
          : view;
        expect(after[index]).toEqual(expected);
      });
    });
  }));
