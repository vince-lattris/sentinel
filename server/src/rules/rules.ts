import type { Categorisation } from '../records/index.js';
import type { Pattern, Rule, RuleInput } from './types.js';

export function patternMatches({ pattern, match }: Pattern, description: string): boolean {
  const text = description.trim().toLowerCase();
  const wanted = pattern.toLowerCase();
  return match === 'begins-with' ? text.startsWith(wanted) : text.includes(wanted);
}

export function longestMatchingRule(rules: readonly Rule[], description: string): Rule | null {
  let best: Rule | null = null;
  for (const rule of rules) {
    if (!patternMatches(rule, description)) {
      continue;
    }
    if (
      best === null ||
      rule.pattern.length > best.pattern.length ||
      (rule.pattern.length === best.pattern.length && rule.id < best.id)
    ) {
      best = rule;
    }
  }
  return best;
}

export function toCategorisation(rule: Rule): Categorisation {
  return {
    categoryId: rule.categoryId,
    impactTag: rule.impactTag,
    taxRelated: rule.taxRelated,
    note: rule.note,
  };
}

export function normalisePattern({ pattern, match }: Pattern): Pattern {
  return { pattern: pattern.trim(), match };
}

export function normaliseRuleInput(input: RuleInput): RuleInput {
  const note = input.note === null ? null : input.note.trim();
  return { ...input, pattern: input.pattern.trim(), note: note === '' ? null : note };
}
