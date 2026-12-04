import type { TestCase } from '@hegeldev/hegel';
import * as gs from '@hegeldev/hegel/generators';
import type { BankData } from '../../src/ingest/index.js';
import type { IngestAccount, IngestTransaction } from '../../src/records/index.js';

export const textAlphabet = 'aAbBéÉ 1*%_\'",';

export const words = gs.text({ alphabet: 'abc', minSize: 1, maxSize: 3 });

export const descriptions = gs.oneOf(
  gs.text({ alphabet: 'aAbB ', minSize: 1, maxSize: 8 }),
  gs.text({ alphabet: textAlphabet, maxSize: 10 }),
);

export const smallCents = gs.integers({ minValue: -500, maxValue: 500 });

export const maxAmountCents = 100_000_000_000;

export const acceptedCents = gs.oneOf(
  smallCents,
  gs.integers({ minValue: -maxAmountCents, maxValue: maxAmountCents }),
  gs.sampledFrom([maxAmountCents, -maxAmountCents]),
);

const currencies = ['AUD', 'NZD', 'USD'] as const;

export const redbarkCategories = gs.sampledFrom([
  'Food and drink',
  'Transfer out',
  'Income',
  ' ',
] as const);

export const accountTypes = ['transaction', 'credit-card', 'loan'] as const;

export const accountNumbers = gs
  .integers({ minValue: 0, maxValue: 9999 })
  .map((digits) => `xxxx${String(digits).padStart(4, '0')}`);

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

export const dates = gs.composite((tc) => {
  const month = tc.draw(gs.integers({ minValue: 11, maxValue: 12 }), 'month');
  const day = tc.draw(gs.integers({ minValue: 1, maxValue: month === 11 ? 30 : 31 }), 'day');
  return `2026-${pad(month)}-${pad(day)}`;
});

function account({
  tc,
  index,
  amounts,
}: {
  tc: TestCase;
  index: number;
  amounts: gs.PrintableGenerator<number>;
}): IngestAccount {
  const first = tc.draw(dates, 'synced from');
  const second = tc.draw(dates, 'synced to');
  return {
    sourceId: `a${index}`,
    name: `Account ${index}`,
    institution: 'Example Bank',
    currency: tc.draw(gs.sampledFrom(currencies), 'account currency'),
    type: tc.draw(gs.sampledFrom(accountTypes), 'account type'),
    accountNumber: tc.draw(gs.optional(accountNumbers), 'account number'),
    nickname: tc.draw(gs.optional(words), 'nickname'),
    balanceCents: tc.draw(gs.optional(amounts), 'balance'),
    synced: first <= second ? { from: first, to: second } : { from: second, to: first },
  };
}

function transaction({
  tc,
  index,
  accounts,
  amounts,
}: {
  tc: TestCase;
  index: number;
  accounts: readonly IngestAccount[];
  amounts: gs.PrintableGenerator<number>;
}): IngestTransaction {
  const owner = tc.draw(gs.integers({ minValue: 0, maxValue: accounts.length - 1 }), 'account');
  return {
    sourceId: `t${index}`,
    accountSourceId: `a${owner}`,
    date: tc.draw(dates, 'date'),
    description: tc.draw(descriptions, 'description'),
    merchantName: tc.draw(gs.optional(descriptions), 'merchant'),
    amountCents: tc.draw(amounts, 'amount'),
    currency: tc.draw(gs.sampledFrom(currencies), 'currency'),
    redbarkCategory: tc.draw(gs.optional(redbarkCategories), 'redbark category'),
  };
}

export function bankData({
  tc,
  maxTransactions,
  amounts = smallCents,
}: {
  tc: TestCase;
  maxTransactions: number;
  amounts?: gs.PrintableGenerator<number>;
}): BankData {
  const accountCount = tc.draw(gs.integers({ minValue: 1, maxValue: 3 }), 'accounts');
  const accounts = Array.from({ length: accountCount }, (_, index) =>
    account({ tc, index, amounts }),
  );
  const count = tc.draw(gs.integers({ minValue: 0, maxValue: maxTransactions }), 'transactions');
  return {
    accounts,
    transactions: Array.from({ length: count }, (_, index) =>
      transaction({ tc, index, accounts, amounts }),
    ),
  };
}
