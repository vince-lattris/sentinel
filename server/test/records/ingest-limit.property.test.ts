import type { TestCase } from '@hegeldev/hegel';
import * as gs from '@hegeldev/hegel/generators';
import { expect, test } from 'vitest';
import type { BankData } from '../../src/ingest/index.js';
import { AppError } from '../../src/platform/app-error.js';
import { acceptedCents, bankData, maxAmountCents } from '../support/generators.js';
import { propertyAsync } from '../support/property.js';
import { withServices } from '../support/services.js';

const beyondTheCap = gs.oneOf(
  gs.integers({ minValue: maxAmountCents + 1, maxValue: Number.MAX_SAFE_INTEGER }),
  gs.integers({ minValue: -Number.MAX_SAFE_INTEGER, maxValue: -maxAmountCents - 1 }),
);

function withAmountBeyondTheCap({ tc, data }: { tc: TestCase; data: BankData }): BankData {
  const amount = tc.draw(beyondTheCap, 'amount beyond the cap');
  const onTransaction = data.transactions.length > 0 && tc.draw(gs.booleans(), 'on a transaction');
  if (onTransaction) {
    const at = tc.draw(gs.integers({ minValue: 0, maxValue: data.transactions.length - 1 }), 'at');
    return {
      accounts: data.accounts,
      transactions: data.transactions.map((transaction, index) =>
        index === at ? { ...transaction, amountCents: amount } : transaction,
      ),
    };
  }
  const at = tc.draw(gs.integers({ minValue: 0, maxValue: data.accounts.length - 1 }), 'at');
  return {
    accounts: data.accounts.map((account, index) =>
      index === at ? { ...account, balanceCents: amount } : account,
    ),
    transactions: data.transactions,
  };
}

async function failureOf(work: Promise<unknown>): Promise<unknown> {
  try {
    await work;
    return null;
  } catch (error) {
    return error;
  }
}

test('[R10] [R11] an amount or a balance beyond $1 billion is refused and nothing is saved', () =>
  propertyAsync(async (tc) => {
    const data = bankData({ tc, maxTransactions: 4, amounts: acceptedCents });
    const poisoned = withAmountBeyondTheCap({ tc, data });
    await withServices(async (services) => {
      const failure = await failureOf(services.ingest.ingest(poisoned));
      expect(failure).toBeInstanceOf(AppError);
      expect(failure instanceof AppError ? failure.definition.code : null).toBe(
        'ingest:invalid-bank-data',
      );
      expect(await services.records.allAccounts()).toEqual([]);
      const rows = await services.records.listAllTransactions({
        filter: {},
        order: { sort: undefined, direction: undefined },
      });
      expect(rows).toEqual([]);
    });
  }));
