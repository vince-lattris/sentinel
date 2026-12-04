import * as gs from '@hegeldev/hegel/generators';
import { expect, test } from 'vitest';
import { propertyAsync } from '../support/property.js';
import { withServices } from '../support/services.js';

const places = gs.sampledFrom([
  [null, null],
  ['', null],
  ['  ', null],
  [' Stake ', 'Stake'],
  ['Hardware wallet', 'Hardware wallet'],
] as const);

const notes = gs.sampledFrom([
  [null, null],
  [' ', null],
  [' from the 5 Nov statement ', 'from the 5 Nov statement'],
] as const);

test('[R91] a holding keeps where it is held and its note, trimmed, with blanks as none, and a change replaces both', () =>
  propertyAsync(async (tc) => {
    const [heldAt, keptPlace] = tc.draw(places, 'held at');
    const [note, keptNote] = tc.draw(notes, 'note');
    const [nextPlace, nextKeptPlace] = tc.draw(places, 'next held at');
    const [nextNote, nextKeptNote] = tc.draw(notes, 'next note');
    await withServices(async (services) => {
      const base = {
        ticker: 'VAS',
        market: 'ASX',
        portfolio: 'personal',
        currency: 'AUD',
      } as const;
      const added = await services.portfolio.addHolding({ ...base, heldAt, note });
      expect({ heldAt: added.heldAt, note: added.note }).toEqual({
        heldAt: keptPlace,
        note: keptNote,
      });
      const changed = await services.portfolio.changeHolding(added.id, {
        ...base,
        heldAt: nextPlace,
        note: nextNote,
      });
      expect({ heldAt: changed.heldAt, note: changed.note }).toEqual({
        heldAt: nextKeptPlace,
        note: nextKeptNote,
      });
      expect(changed).toMatchObject({ ticker: 'VAS', market: 'ASX', portfolio: 'personal' });
    });
  }));
