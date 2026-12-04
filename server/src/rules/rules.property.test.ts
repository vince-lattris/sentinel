import type { TestCase } from '@hegeldev/hegel';
import * as gs from '@hegeldev/hegel/generators';
import { expect, test } from 'vitest';
import { property } from '../../test/support/property.js';
import { longestMatchingRule, normalisePattern, patternMatches } from './rules.js';
import type { MatchMode, Rule } from './types.js';

const letters = 'aAbBéÉ';
const matchModes = ['begins-with', 'contains'] as const;

interface Drawn {
  readonly rule: Rule;
  readonly padding: string;
}

function drawRules(tc: TestCase): Drawn[] {
  const ids = tc.draw(
    gs.arrays(gs.integers({ minValue: 1, maxValue: 30 }), { unique: true, maxSize: 6 }),
    'ids',
  );
  return ids.map((id) => {
    const padding = tc.draw(gs.text({ alphabet: ' ', maxSize: 2 }), 'padding');
    const core = tc.draw(gs.text({ alphabet: letters, minSize: 1, maxSize: 3 }), 'pattern');
    const match = tc.draw(gs.sampledFrom(matchModes), 'match');
    const pattern = normalisePattern({ pattern: `${padding}${core}${padding}`, match }).pattern;
    return {
      padding,
      rule: {
        id,
        categoryId: 1,
        pattern,
        match,
        impactTag: 'neutral',
        taxRelated: false,
        note: null,
      },
    };
  });
}

function drawDescription(tc: TestCase): string {
  return tc.draw(gs.text({ alphabet: `${letters} `, maxSize: 8 }), 'description');
}

function recased(text: string): string[] {
  return [text, text.toLowerCase(), text.toUpperCase()];
}

function mode(match: MatchMode, pattern: string): { pattern: string; match: MatchMode } {
  return { pattern, match };
}

function matchesByDefinition(rule: Rule, description: string): boolean {
  const at = description.trim().toLowerCase().indexOf(rule.pattern.toLowerCase());
  return rule.match === 'begins-with' ? at === 0 : at !== -1;
}

test('[R24] the longest matching rule wins and a tie goes to the lowest id', () =>
  property((tc) => {
    const rules = drawRules(tc).map((drawn) => drawn.rule);
    const description = drawDescription(tc);
    const chosen = longestMatchingRule(rules, description);
    const matching = rules.filter((rule) => matchesByDefinition(rule, description));
    if (matching.length === 0) {
      expect(chosen).toBeNull();
      return;
    }
    const longest = Math.max(...matching.map((rule) => rule.pattern.length));
    const lowestId = Math.min(
      ...matching.filter((rule) => rule.pattern.length === longest).map((rule) => rule.id),
    );
    expect(chosen?.id).toBe(lowestId);
  }));

test('[R24] matching ignores capitals and the spaces around a pattern and a description', () =>
  property((tc) => {
    const drawn = drawRules(tc);
    const description = drawDescription(tc);
    const around = tc.draw(gs.text({ alphabet: ' ', maxSize: 3 }), 'spaces around description');
    for (const { rule, padding } of drawn) {
      for (const spelling of recased(rule.pattern)) {
        for (const written of recased(description)) {
          const variant = normalisePattern({
            pattern: `${padding}${spelling}${padding}`,
            match: rule.match,
          });
          expect(patternMatches(variant, `${around}${written}${around}`)).toBe(
            patternMatches(rule, description),
          );
        }
      }
    }
    const rules = drawn.map((entry) => entry.rule);
    const shouting = rules.map((rule) => ({ ...rule, pattern: rule.pattern.toUpperCase() }));
    expect(longestMatchingRule(shouting, description.toLowerCase())?.id).toBe(
      longestMatchingRule(rules, description)?.id,
    );
  }));

test('[R24] a begins-with match is always a contains match', () =>
  property((tc) => {
    const prefix = tc.draw(gs.text({ alphabet: letters, minSize: 1, maxSize: 3 }), 'prefix');
    const tail = drawDescription(tc);
    const unrelated = tc.draw(gs.text({ alphabet: letters, minSize: 1, maxSize: 3 }), 'pattern');
    const spaces = tc.draw(gs.text({ alphabet: ' ', minSize: 1, maxSize: 3 }), 'leading spaces');
    for (const [pattern, description] of [
      [prefix, `${prefix}${tail}`],
      [prefix.toUpperCase(), `${prefix.toLowerCase()}${tail}`],
      [unrelated, tail],
    ] as const) {
      if (patternMatches(mode('begins-with', pattern), description)) {
        expect(patternMatches(mode('contains', pattern), description)).toBe(true);
      }
    }
    expect(patternMatches(mode('begins-with', prefix), `${prefix}${tail}`)).toBe(true);
    expect(patternMatches(mode('begins-with', prefix), `${spaces}${prefix}${tail}`)).toBe(true);
  }));
