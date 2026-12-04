import { Injectable } from '@nestjs/common';
import type { Category } from '../categories/index.js';
import { CategoriesService } from '../categories/index.js';
import { AppError } from '../platform/app-error.js';
import type { Page, PageRequest } from '../platform/page.js';
import { resolvePage } from '../platform/page.js';
import type { Classifier, TransactionView } from '../records/index.js';
import { RecordsService } from '../records/index.js';
import { ruleErrors } from './errors.js';
import { RulesRepository } from './repository.js';
import {
  longestMatchingRule,
  normalisePattern,
  normaliseRuleInput,
  patternMatches,
  toCategorisation,
} from './rules.js';
import type { Pattern, Rule, RuleApplication, RuleInput, RuleView } from './types.js';

const previewLimits = { defaultPageSize: 50, maxPageSize: 500 };

function toView(rule: Rule, categories: ReadonlyMap<number, Category>): RuleView {
  const category = categories.get(rule.categoryId);
  if (category === undefined) {
    throw new Error(`Rule ${rule.id} points at category ${rule.categoryId}, which does not exist`);
  }
  return {
    id: rule.id,
    category,
    pattern: rule.pattern,
    match: rule.match,
    impactTag: rule.impactTag,
    taxRelated: rule.taxRelated,
    note: rule.note,
  };
}

@Injectable()
export class RulesService {
  readonly #repository: RulesRepository;
  readonly #records: RecordsService;
  readonly #categories: CategoriesService;

  constructor(repository: RulesRepository, records: RecordsService, categories: CategoriesService) {
    this.#repository = repository;
    this.#records = records;
    this.#categories = categories;
  }

  async list(): Promise<RuleView[]> {
    return this.#views(await this.#repository.list());
  }

  async create(input: RuleInput): Promise<RuleView> {
    const [view] = await this.#views([await this.#repository.insert(normaliseRuleInput(input))]);
    return this.#only(view);
  }

  async update({ id, input }: { id: number; input: RuleInput }): Promise<RuleView> {
    const rule = await this.#repository.update({ id, input: normaliseRuleInput(input) });
    if (rule === null) {
      throw new AppError(ruleErrors.notFound, { id });
    }
    const [view] = await this.#views([rule]);
    return this.#only(view);
  }

  async remove(id: number): Promise<void> {
    if (!(await this.#repository.delete(id))) {
      throw new AppError(ruleErrors.notFound, { id });
    }
  }

  async classifier(): Promise<Classifier> {
    const rules = await this.#repository.list();
    return (transaction) => {
      const rule = longestMatchingRule(rules, transaction.description);
      return rule === null ? null : toCategorisation(rule);
    };
  }

  async preview({
    pattern,
    request,
  }: {
    pattern: Pattern;
    request: PageRequest;
  }): Promise<Page<TransactionView>> {
    const { page, pageSize } = resolvePage({ request, limits: previewLimits });
    const matched = await this.#matching(normalisePattern(pattern));
    const start = (page - 1) * pageSize;
    const items = await this.#records.getTransactions(
      matched.slice(start, start + pageSize).map((candidate) => candidate.id),
    );
    return { items, total: matched.length, page, pageSize };
  }

  async apply({
    id,
    excludedIds,
  }: {
    id: number;
    excludedIds: readonly number[];
  }): Promise<RuleApplication> {
    const rule = await this.#repository.find(id);
    if (rule === null) {
      throw new AppError(ruleErrors.notFound, { id });
    }
    const excluded = new Set(excludedIds);
    const ids = (await this.#matching(rule))
      .map((candidate) => candidate.id)
      .filter((candidateId) => !excluded.has(candidateId));
    const appliedCount = await this.#records.applyCategorisation({
      ids,
      categorisation: toCategorisation(rule),
    });
    return { ruleId: id, appliedCount };
  }

  async #matching(pattern: Pattern): Promise<{ id: number }[]> {
    const candidates = await this.#records.matchCandidates();
    return candidates.filter((candidate) => patternMatches(pattern, candidate.description));
  }

  async #views(rules: readonly Rule[]): Promise<RuleView[]> {
    const categories = new Map(
      (await this.#categories.list()).map((category) => [category.id, category]),
    );
    return rules.map((rule) => toView(rule, categories));
  }

  #only(view: RuleView | undefined): RuleView {
    if (view === undefined) {
      throw new Error('A rule that was just written is gone');
    }
    return view;
  }
}
