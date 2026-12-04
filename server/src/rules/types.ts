import type { Category } from '../categories/index.js';
import type { ImpactTag } from '../records/index.js';

export const matchModes = ['begins-with', 'contains'] as const;
export type MatchMode = (typeof matchModes)[number];

export interface Pattern {
  readonly pattern: string;
  readonly match: MatchMode;
}

export interface RuleInput extends Pattern {
  readonly categoryId: number;
  readonly impactTag: ImpactTag;
  readonly taxRelated: boolean;
  readonly note: string | null;
}

export interface Rule extends RuleInput {
  readonly id: number;
}

export type RuleView = Omit<Rule, 'categoryId'> & { readonly category: Category };

export interface RuleApplication {
  readonly ruleId: number;
  readonly appliedCount: number;
}
