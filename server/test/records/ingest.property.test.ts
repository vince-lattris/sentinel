import type { TestCase } from '@hegeldev/hegel';
import * as gs from '@hegeldev/hegel/generators';
import { expect, test } from 'vitest';
import type { BankData } from '../../src/ingest/index.js';
import type { TransactionView } from '../../src/records/index.js';
import { impactTags, recurringFrequencies } from '../../src/records/index.js';
import {
  acceptedCents,
  accountNumbers,
  accountTypes,
  bankData,
  dates,
  descriptions,
  words,
} from '../support/generators.js';
import { propertyAsync } from '../support/property.js';
import type { Services } from '../support/services.js';
import { withServices } from '../support/services.js';

const noOrder = { sort: undefined, direction: undefined };

const patterns = gs.text({ alphabet: 'aAbB', minSize: 1, maxSize: 2 });

async function seedRules(tc: TestCase, services: Services): Promise<void> {
  const chosen = tc.draw(
    gs.arrays(patterns, { maxSize: 3, uniqueBy: (pattern) => pattern.toLowerCase() }),
    'rule patterns',
  );
  if (chosen.length === 0) {
    return;
  }
  const category = await services.categories.create({ name: 'Seeded', colour: '#336699' });
  for (const pattern of chosen) {
    await services.rules.create({
      categoryId: category.id,
      pattern,
      match: tc.draw(gs.sampledFrom(['begins-with', 'contains'] as const), 'match'),
      impactTag: tc.draw(gs.sampledFrom(impactTags), 'rule impact'),
      taxRelated: tc.draw(gs.booleans(), 'rule tax'),
      note: tc.draw(gs.optional(words), 'rule note'),
    });
  }
}

function listing(services: Services): Promise<TransactionView[]> {
  return services.records.listAllTransactions({ filter: {}, order: noOrder });
}

async function snapshot(services: Services): Promise<object> {
  const accounts = await services.records.allAccounts();
  return {
    accounts: accounts.map((account) => ({
      id: account.id,
      sourceId: account.sourceId,
      name: account.name,
      institution: account.institution,
      currency: account.currency,
      type: account.type,
      accountNumber: account.accountNumber,
      nickname: account.nickname,
      balanceCents: account.balanceCents,
      syncedRange: account.syncedRange,
    })),
    transactions: await listing(services),
  };
}

function byId(views: readonly TransactionView[]): TransactionView[] {
  return views.toSorted((a, b) => a.id - b.id);
}

function userFields(transaction: TransactionView): object {
  return {
    category: transaction.category,
    impactTag: transaction.impactTag,
    taxRelated: transaction.taxRelated,
    note: transaction.note,
    recurringFrequency: transaction.recurringFrequency,
  };
}

function bankFields(transaction: TransactionView): object {
  return {
    accountId: transaction.accountId,
    date: transaction.date,
    description: transaction.description,
    merchantName: transaction.merchantName,
    amountCents: transaction.amountCents,
    currency: transaction.currency,
  };
}

function trimmedOrNull(text: string | null): string | null {
  const trimmed = text === null ? '' : text.trim();
  return trimmed === '' ? null : trimmed;
}

async function editAsUser({
  tc,
  services,
  views,
}: {
  tc: TestCase;
  services: Services;
  views: readonly TransactionView[];
}): Promise<void> {
  const category = await services.categories.create({ name: 'Chosen', colour: '#aa5500' });
  for (const view of views) {
    const edit = tc.draw(gs.integers({ minValue: 0, maxValue: 3 }), 'edit');
    if (edit === 1) {
      await services.records.categorise({
        ids: [view.id],
        categorisation: {
          categoryId: category.id,
          impactTag: tc.draw(gs.sampledFrom(impactTags), 'impact'),
          taxRelated: tc.draw(gs.booleans(), 'tax'),
        },
      });
    } else if (edit === 2) {
      await services.records.setNote({ id: view.id, note: tc.draw(words, 'note') });
    } else if (edit === 3) {
      await services.records.setRecurring({
        id: view.id,
        frequency: tc.draw(gs.sampledFrom(recurringFrequencies), 'frequency'),
      });
    }
  }
}

function revised(tc: TestCase, data: BankData): BankData {
  return {
    accounts: data.accounts,
    transactions: data.transactions.map((transaction) => ({
      ...transaction,
      date: tc.draw(dates, 'new date'),
      description: tc.draw(descriptions, 'new description'),
      merchantName: tc.draw(gs.optional(descriptions), 'new merchant'),
      amountCents: tc.draw(acceptedCents, 'new amount'),
    })),
  };
}

test('[R11] ingesting a batch twice leaves the same state as ingesting it once', () =>
  propertyAsync(async (tc) => {
    const data = bankData({ tc, maxTransactions: 8, amounts: acceptedCents });
    await withServices(async (services) => {
      await seedRules(tc, services);
      const first = await services.ingest.ingest(data);
      const afterOnce = await snapshot(services);
      const second = await services.ingest.ingest(data);
      expect(await snapshot(services)).toEqual(afterOnce);
      expect(first.accountsAdded).toBe(data.accounts.length);
      expect(first.transactionsAdded).toBe(data.transactions.length);
      expect(second).toEqual({
        accountsAdded: 0,
        accountsUpdated: data.accounts.length,
        transactionsAdded: 0,
        transactionsUpdated: data.transactions.length,
        transactionsCategorised: 0,
      });
    });
  }));

test('[R11] a re-ingest keeps what the user set and refreshes what the bank said', () =>
  propertyAsync(async (tc) => {
    const data = bankData({ tc, maxTransactions: 8, amounts: acceptedCents });
    await withServices(async (services) => {
      await seedRules(tc, services);
      await services.ingest.ingest(data);
      await editAsUser({ tc, services, views: await listing(services) });
      const before = byId(await listing(services));
      const next = revised(tc, data);
      await services.ingest.ingest(next);
      const after = byId(await listing(services));
      expect(after.map(userFields)).toEqual(before.map(userFields));
      expect(after.map(bankFields)).toEqual(
        next.transactions.map((transaction, index) => ({
          accountId: before[index]?.accountId,
          date: transaction.date,
          description: transaction.description,
          merchantName: trimmedOrNull(transaction.merchantName),
          amountCents: transaction.amountCents,
          currency: transaction.currency,
        })),
      );
    });
  }));

interface AccountIdentity {
  readonly sourceId: string;
  readonly type: string | null;
  readonly accountNumber: string | null;
  readonly nickname: string | null;
}

function identity(account: AccountIdentity): AccountIdentity {
  return {
    sourceId: account.sourceId,
    type: account.type,
    accountNumber: account.accountNumber,
    nickname: account.nickname,
  };
}

function bySource(a: AccountIdentity, b: AccountIdentity): number {
  return a.sourceId.localeCompare(b.sourceId);
}

test('[R85] [R86] an account keeps the type, masked number and nickname the bank last sent', () =>
  propertyAsync(async (tc) => {
    const data = bankData({ tc, maxTransactions: 2 });
    await withServices(async (services) => {
      await services.ingest.ingest(data);
      const next: BankData = {
        accounts: data.accounts.map((account) => ({
          ...account,
          type: tc.draw(gs.sampledFrom(accountTypes), 'new type'),
          accountNumber: tc.draw(gs.optional(accountNumbers), 'new number'),
          nickname: tc.draw(gs.optional(words), 'new nickname'),
        })),
        transactions: data.transactions,
      };
      await services.ingest.ingest(next);
      const stored = await services.records.allAccounts();
      expect(stored.map(identity).toSorted(bySource)).toEqual(
        next.accounts.map(identity).toSorted(bySource),
      );
    });
  }));
