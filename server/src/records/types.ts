import type { Category } from '../categories/index.js';

export const impactTags = ['real-in', 'real-out', 'neutral'] as const;
export type ImpactTag = (typeof impactTags)[number];

export const recurringFrequencies = [
  'weekly',
  'fortnightly',
  'monthly',
  'quarterly',
  'yearly',
] as const;
export type RecurringFrequency = (typeof recurringFrequencies)[number];

export const transactionSorts = ['date', 'amount'] as const;
export type TransactionSort = (typeof transactionSorts)[number];

export type SortDirection = 'asc' | 'desc';

export interface SyncedRange {
  readonly from: string;
  readonly to: string;
}

export interface Account {
  readonly id: number;
  readonly sourceId: string;
  readonly name: string;
  readonly institution: string;
  readonly currency: string;
  readonly type: string | null;
  readonly accountNumber: string | null;
  readonly nickname: string | null;
  readonly balanceCents: number | null;
  readonly syncedRange: SyncedRange | null;
  readonly lastSyncedAt: string | null;
}

export interface Transaction {
  readonly id: number;
  readonly sourceId: string;
  readonly accountId: number;
  readonly date: string;
  readonly description: string;
  readonly merchantName: string | null;
  readonly amountCents: number;
  readonly currency: string;
  readonly redbarkCategory: string | null;
  readonly categoryId: number | null;
  readonly impactTag: ImpactTag | null;
  readonly taxRelated: boolean;
  readonly note: string | null;
  readonly recurringFrequency: RecurringFrequency | null;
}

export type TransactionView = Omit<Transaction, 'categoryId' | 'sourceId'> & {
  readonly category: Category | null;
};

export interface Categorisation {
  readonly categoryId: number;
  readonly impactTag: ImpactTag;
  readonly taxRelated: boolean;
  readonly note: string | null;
}

export type TransactionFilter = {
  readonly from?: string | undefined;
  readonly to?: string | undefined;
  readonly accountId?: number | undefined;
  readonly search?: string | undefined;
  readonly impactTag?: ImpactTag | undefined;
  readonly categorised?: boolean | undefined;
  readonly categoryId?: number | undefined;
  readonly taxRelated?: boolean | undefined;
};

export interface TransactionOrder {
  readonly sort: TransactionSort | undefined;
  readonly direction: SortDirection | undefined;
}

export interface MatchCandidate {
  readonly id: number;
  readonly description: string;
}

export type MerchantSort = 'count' | 'spend';

export interface MerchantGroup {
  readonly merchantName: string | null;
  readonly currency: string;
  readonly count: number;
  readonly spendCents: number;
}

export interface IngestAccount {
  readonly sourceId: string;
  readonly name: string;
  readonly institution: string;
  readonly currency: string;
  readonly type: string;
  readonly accountNumber: string | null;
  readonly nickname: string | null;
  readonly balanceCents: number | null;
  readonly synced: SyncedRange;
}

export interface IngestTransaction {
  readonly sourceId: string;
  readonly accountSourceId: string;
  readonly date: string;
  readonly description: string;
  readonly merchantName: string | null;
  readonly amountCents: number;
  readonly currency: string;
  readonly redbarkCategory: string | null;
}

export type Classifier = (transaction: IngestTransaction) => Categorisation | null;

export interface IngestInput {
  readonly syncedAt: string;
  readonly accounts: readonly IngestAccount[];
  readonly transactions: readonly IngestTransaction[];
  readonly classify: Classifier;
}

export interface IngestTransactionCounts {
  readonly transactionsAdded: number;
  readonly transactionsUpdated: number;
  readonly transactionsCategorised: number;
}

export interface IngestOutcome extends IngestTransactionCounts {
  readonly accountsAdded: number;
  readonly accountsUpdated: number;
}
