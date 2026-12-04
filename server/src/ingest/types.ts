import type { IngestAccount, IngestTransaction } from '../records/index.js';

export interface BankData {
  readonly accounts: readonly IngestAccount[];
  readonly transactions: readonly IngestTransaction[];
}
