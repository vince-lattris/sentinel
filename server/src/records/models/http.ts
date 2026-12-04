import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { CategoryResponse } from '../../categories/index.js';
import { PageNumber, PageQuery, PageSizeNumber } from '../../platform/page.js';
import type { PageRequest } from '../../platform/page.js';
import {
  BooleanFromText,
  IsCalendarDate,
  PositiveId,
  PositiveIdFromText,
} from '../../platform/validators.js';
import type {
  Account,
  ImpactTag,
  MerchantGroup,
  MerchantSort,
  RecurringFrequency,
  SortDirection,
  TransactionFilter,
  TransactionOrder,
  TransactionSort,
  TransactionView,
} from '../types.js';
import { impactTags, recurringFrequencies, transactionSorts } from '../types.js';

export class RecordParams {
  @PositiveIdFromText()
  readonly id!: number;
}

export class TransactionFilterQuery {
  @IsOptional()
  @IsCalendarDate()
  readonly from?: string;

  @IsOptional()
  @IsCalendarDate()
  readonly to?: string;

  @IsOptional()
  @PositiveIdFromText()
  readonly accountId?: number;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  readonly search?: string;

  @IsOptional()
  @IsIn(impactTags)
  readonly impactTag?: ImpactTag;

  @IsOptional()
  @BooleanFromText()
  readonly categorised?: boolean;

  @IsOptional()
  @PositiveIdFromText()
  readonly categoryId?: number;

  @IsOptional()
  @BooleanFromText()
  readonly taxRelated?: boolean;

  toFilter(): TransactionFilter {
    return {
      from: this.from,
      to: this.to,
      accountId: this.accountId,
      search: this.search,
      impactTag: this.impactTag,
      categorised: this.categorised,
      categoryId: this.categoryId,
      taxRelated: this.taxRelated,
    };
  }
}

export class OrderedTransactionQuery extends TransactionFilterQuery {
  @IsOptional()
  @IsIn(transactionSorts)
  readonly sort?: TransactionSort;

  @IsOptional()
  @IsIn(['asc', 'desc'])
  readonly direction?: SortDirection;

  toOrder(): TransactionOrder {
    return { sort: this.sort, direction: this.direction };
  }
}

export class ListTransactionsQuery extends OrderedTransactionQuery {
  @PageNumber()
  readonly page?: number;

  @PageSizeNumber()
  readonly pageSize?: number;

  toPageRequest(): PageRequest {
    return { page: this.page, pageSize: this.pageSize };
  }
}

export class UncategorisedMerchantsQuery extends PageQuery {
  @IsOptional()
  @IsIn(['count', 'spend'])
  readonly sort?: MerchantSort;
}

export class CategoriseBody {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(1000)
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(Number.MAX_SAFE_INTEGER, { each: true })
  readonly transactionIds!: number[];

  @PositiveId()
  readonly categoryId!: number;

  @IsIn(impactTags)
  readonly impactTag!: ImpactTag;

  @IsBoolean()
  readonly taxRelated!: boolean;
}

export class NoteBody {
  @IsString()
  @MaxLength(2000)
  readonly note!: string;
}

export class RecurringBody {
  @IsIn(recurringFrequencies)
  readonly frequency!: RecurringFrequency;
}

export class SyncedRangeResponse {
  readonly from: string;
  readonly to: string;

  constructor(range: NonNullable<Account['syncedRange']>) {
    this.from = range.from;
    this.to = range.to;
  }
}

export class AccountResponse {
  readonly id: number;
  readonly name: string;
  readonly institution: string;
  readonly currency: string;
  readonly type: string | null;
  readonly accountNumber: string | null;
  readonly nickname: string | null;
  readonly balanceCents: number | null;
  readonly syncedRange: SyncedRangeResponse | null;
  readonly lastSyncedAt: string | null;

  constructor(account: Account) {
    this.id = account.id;
    this.name = account.name;
    this.institution = account.institution;
    this.currency = account.currency;
    this.type = account.type;
    this.accountNumber = account.accountNumber;
    this.nickname = account.nickname;
    this.balanceCents = account.balanceCents;
    this.syncedRange =
      account.syncedRange === null ? null : new SyncedRangeResponse(account.syncedRange);
    this.lastSyncedAt = account.lastSyncedAt;
  }
}

export class TransactionResponse {
  readonly id: number;
  readonly accountId: number;
  readonly date: string;
  readonly description: string;
  readonly merchantName: string | null;
  readonly amountCents: number;
  readonly currency: string;
  readonly category: CategoryResponse | null;
  readonly redbarkCategory: string | null;
  readonly impactTag: ImpactTag | null;
  readonly taxRelated: boolean;
  readonly note: string | null;
  readonly recurringFrequency: RecurringFrequency | null;

  constructor(transaction: TransactionView) {
    this.id = transaction.id;
    this.accountId = transaction.accountId;
    this.date = transaction.date;
    this.description = transaction.description;
    this.merchantName = transaction.merchantName;
    this.amountCents = transaction.amountCents;
    this.currency = transaction.currency;
    this.category =
      transaction.category === null ? null : new CategoryResponse(transaction.category);
    this.redbarkCategory = transaction.redbarkCategory;
    this.impactTag = transaction.impactTag;
    this.taxRelated = transaction.taxRelated;
    this.note = transaction.note;
    this.recurringFrequency = transaction.recurringFrequency;
  }
}

export class MerchantGroupResponse {
  readonly merchantName: string | null;
  readonly currency: string;
  readonly count: number;
  readonly spendCents: number;

  constructor(group: MerchantGroup) {
    this.merchantName = group.merchantName;
    this.currency = group.currency;
    this.count = group.count;
    this.spendCents = group.spendCents;
  }
}
