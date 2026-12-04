import * as gs from '@hegeldev/hegel/generators';
import { expect, test } from 'vitest';
import { propertyAsync } from '../../test/support/property.js';
import { createValidationPipe } from '../platform/validation.js';
import { HoldingBody } from './models/http.js';
import { syncedPlace } from './rules.js';

const fragments = gs.sampledFrom([
  'a',
  'Z',
  ' ',
  '\t',
  ' ',
  '\r\n',
  'é',
  ' ́',
  '👍',
  '👍🏽',
  '🇦🇺',
  '👨‍👩‍👧‍👦',
  '⚠️',
]);

const names = gs.oneOf(
  gs.arrays(fragments, { maxSize: 20 }).map((parts) => parts.join('')),
  gs.arrays(fragments, { minSize: 40, maxSize: 120 }).map((parts) => parts.join('')),
  gs.text({ minSize: 70, maxSize: 200 }),
);

function graphemes(text: string): string[] {
  return Array.from(
    new Intl.Segmenter('en', { granularity: 'grapheme' }).segment(text),
    ({ segment }) => segment,
  );
}

test('[R89] a synced place is a whole-grapheme prefix of the account name, at most 80 UTF-16 units, that a holding change accepts', () =>
  propertyAsync(async (tc) => {
    const name = tc.draw(names, 'account name');
    const place = syncedPlace(name);
    const source = name.trimStart();
    if (place !== null) {
      expect(place.length).toBeGreaterThan(0);
      expect(place.length).toBeLessThanOrEqual(80);
      expect(source.startsWith(place)).toBe(true);
      const kept = graphemes(place);
      expect(graphemes(source).slice(0, kept.length)).toEqual(kept);
      expect(place).toBe(place.trim());
    }
    await expect(
      createValidationPipe().transform(
        {
          ticker: 'AAPL',
          market: 'NASDAQ',
          portfolio: 'personal',
          currency: 'USD',
          heldAt: place,
          note: null,
        },
        { type: 'body', metatype: HoldingBody },
      ),
    ).resolves.toMatchObject({ heldAt: place });
  }));
