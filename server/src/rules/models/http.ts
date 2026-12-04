import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { CategoryResponse } from '../../categories/index.js';
import { PageQuery } from '../../platform/page.js';
import { PositiveId, PositiveIdFromText } from '../../platform/validators.js';
import type { ImpactTag } from '../../records/index.js';
import { impactTags } from '../../records/index.js';
import type { MatchMode, Pattern, RuleApplication, RuleInput, RuleView } from '../types.js';
import { matchModes } from '../types.js';

export class RuleParams {
  @PositiveIdFromText()
  readonly id!: number;
}

export class PreviewRuleQuery extends PageQuery {
  @IsString()
  @Matches(/\S/)
  @MaxLength(200)
  readonly pattern!: string;

  @IsIn(matchModes)
  readonly match!: MatchMode;

  toPattern(): Pattern {
    return { pattern: this.pattern, match: this.match };
  }
}

export class SaveRuleBody {
  @PositiveId()
  readonly categoryId!: number;

  @IsString()
  @Matches(/\S/)
  @MaxLength(200)
  readonly pattern!: string;

  @IsIn(matchModes)
  readonly match!: MatchMode;

  @IsIn(impactTags)
  readonly impactTag!: ImpactTag;

  @IsBoolean()
  readonly taxRelated!: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  readonly note?: string | null;

  toInput(): RuleInput {
    return {
      categoryId: this.categoryId,
      pattern: this.pattern,
      match: this.match,
      impactTag: this.impactTag,
      taxRelated: this.taxRelated,
      note: this.note ?? null,
    };
  }
}

export class ApplyRuleBody {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10000)
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(Number.MAX_SAFE_INTEGER, { each: true })
  readonly excludeTransactionIds?: number[];

  excluded(): number[] {
    return this.excludeTransactionIds ?? [];
  }
}

export class RuleResponse {
  readonly id: number;
  readonly category: CategoryResponse;
  readonly pattern: string;
  readonly match: MatchMode;
  readonly impactTag: ImpactTag;
  readonly taxRelated: boolean;
  readonly note: string | null;

  constructor(rule: RuleView) {
    this.id = rule.id;
    this.category = new CategoryResponse(rule.category);
    this.pattern = rule.pattern;
    this.match = rule.match;
    this.impactTag = rule.impactTag;
    this.taxRelated = rule.taxRelated;
    this.note = rule.note;
  }
}

export class RuleApplicationResponse {
  readonly ruleId: number;
  readonly appliedCount: number;

  constructor(application: RuleApplication) {
    this.ruleId = application.ruleId;
    this.appliedCount = application.appliedCount;
  }
}
