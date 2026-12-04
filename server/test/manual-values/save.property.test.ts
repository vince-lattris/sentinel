import type { TestCase } from '@hegeldev/hegel';
import * as gs from '@hegeldev/hegel/generators';
import { expect, test } from 'vitest';
import type { ManualValueInput } from '../../src/manual-values/index.js';
import { manualValueKinds } from '../../src/manual-values/index.js';
import { dates } from '../support/generators.js';
import { propertyAsync } from '../support/property.js';
import { withServices } from '../support/services.js';

interface Case {
  readonly input: ManualValueInput;
  readonly expected: Omit<ManualValueInput, 'kind' | 'valuedOn'>;
}

const padding = gs.sampledFrom(['', ' ', '  ']);

const currencies = gs.sampledFrom([
  ['AUD', 'AUD'],
  [' usd ', 'USD'],
  ['nzd', 'NZD'],
] as const);

const notes = gs.sampledFrom([
  [null, null],
  ['', null],
  ['   ', null],
  [' paid off soon ', 'paid off soon'],
] as const);

function drawCase(tc: TestCase, label: string): Case {
  const name = tc.draw(gs.sampledFrom(['Home', 'Car loan', 'Ute']), `${label} name`);
  const whole = tc.draw(gs.integers({ minValue: 0, maxValue: 5_000_000 }), `${label} whole`);
  const cents = tc.draw(gs.integers({ minValue: 0, maxValue: 99 }), `${label} cents`);
  const zeros = tc.draw(gs.integers({ minValue: 0, maxValue: 3 }), `${label} leading zeros`);
  const places = tc.draw(gs.sampledFrom(['short', 'padded'] as const), `${label} places`);
  const fraction = String(cents).padStart(2, '0');
  const written =
    places === 'short' && cents === 0
      ? `${'0'.repeat(zeros)}${whole}`
      : `${'0'.repeat(zeros)}${whole}.${places === 'padded' ? fraction.padEnd(8, '0') : fraction}`;
  const canonical = cents === 0 ? String(whole) : `${whole}.${fraction.replace(/0$/, '')}`;
  const [currency, upper] = tc.draw(currencies, `${label} currency`);
  const [note, keptNote] = tc.draw(notes, `${label} note`);
  const pad = tc.draw(padding, `${label} padding`);
  return {
    input: {
      name: `${pad}${name}${pad}`,
      kind: tc.draw(gs.sampledFrom(manualValueKinds), `${label} kind`),
      value: written,
      currency,
      valuedOn: tc.draw(dates, `${label} valued on`),
      note,
    },
    expected: { name, value: canonical, currency: upper, note: keptNote },
  };
}

test('[R90] an asset or debt is stored trimmed, uppercased and in its shortest decimal form; update replaces it; delete removes it', () =>
  propertyAsync(async (tc) => {
    const first = drawCase(tc, 'first');
    const second = drawCase(tc, 'second');
    await withServices(async (services) => {
      const created = await services.manualValues.create(first.input);
      expect(created).toEqual({
        id: created.id,
        kind: first.input.kind,
        valuedOn: first.input.valuedOn,
        ...first.expected,
      });
      expect(await services.manualValues.list()).toEqual([created]);
      const updated = await services.manualValues.update({ id: created.id, input: second.input });
      expect(updated).toEqual({
        id: created.id,
        kind: second.input.kind,
        valuedOn: second.input.valuedOn,
        ...second.expected,
      });
      expect(await services.manualValues.get(created.id)).toEqual(updated);
      await services.manualValues.remove(created.id);
      expect(await services.manualValues.list()).toEqual([]);
      await expect(services.manualValues.get(created.id)).rejects.toMatchObject({
        definition: { code: 'manual-value:not-found' },
      });
    });
  }));

test('[R90] a negative value is refused and nothing is stored', () =>
  propertyAsync(async (tc) => {
    const whole = tc.draw(gs.integers({ minValue: 1, maxValue: 5_000_000 }), 'whole');
    await withServices(async (services) => {
      await expect(
        services.manualValues.create({
          name: 'Car loan',
          kind: 'debt',
          value: `-${whole}`,
          currency: 'AUD',
          valuedOn: '2026-12-04',
          note: null,
        }),
      ).rejects.toMatchObject({ definition: { code: 'request:invalid' } });
      expect(await services.manualValues.list()).toEqual([]);
    });
  }));
