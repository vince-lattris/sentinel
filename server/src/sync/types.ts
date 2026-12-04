import type {
  SkippedBrokerageAccount,
  SkippedHoldings,
  UnknownMarket,
} from '../brokerage/index.js';
import type { SkippedBankAccount } from '../ports/bank-data.js';
import type { IngestTransactionCounts, SyncedRange } from '../records/index.js';

export type SkippedAccount = SkippedBankAccount | SkippedBrokerageAccount;

export interface SyncResult extends IngestTransactionCounts {
  readonly accounts: number;
  readonly skippedAccounts: readonly SkippedAccount[];
  readonly holdingsSynced: number;
  readonly skippedHoldings: readonly SkippedHoldings[];
  readonly unknownMarkets: readonly UnknownMarket[];
}

export interface BackfillResult extends SyncResult {
  readonly range: SyncedRange;
}
