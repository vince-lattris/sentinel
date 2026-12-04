import type { IngestAccount, IngestTransaction, SyncedRange } from '../records/index.js';

export type BankAccount = Omit<IngestAccount, 'synced'>;

export interface SkippedBankAccount {
  readonly name: string;
  readonly reason: 'not-banking' | 'unavailable';
}

export interface BankAccounts {
  readonly accounts: readonly BankAccount[];
  readonly skippedAccounts: readonly SkippedBankAccount[];
}

export interface BankDataSource {
  accounts(accountId?: string): Promise<BankAccounts>;
  transactions(accountId: string, range: SyncedRange): Promise<IngestTransaction[]>;
}

export const bankDataToken = Symbol('BankDataSource');
