import { isCalendarDate } from '../platform/calendar-date.js';
import type { IngestAccount, IngestTransaction } from '../records/index.js';
import type { BankData } from './types.js';

const currencyCode = /^[A-Z]{3}$/;
const maxProblems = 20;
const maxAmountCents = 100_000_000_000;

function isBlank(text: string): boolean {
  return text.trim() === '';
}

function isAcceptedCents(cents: number): boolean {
  return Number.isSafeInteger(cents) && Math.abs(cents) <= maxAmountCents;
}

function accountProblems(account: IngestAccount, where: string): string[] {
  const problems: string[] = [];
  if (isBlank(account.sourceId)) {
    problems.push(`${where}.sourceId is empty`);
  }
  if (isBlank(account.name)) {
    problems.push(`${where}.name is empty`);
  }
  if (isBlank(account.institution)) {
    problems.push(`${where}.institution is empty`);
  }
  if (!currencyCode.test(account.currency)) {
    problems.push(`${where}.currency is not a three-letter code in capitals`);
  }
  if (isBlank(account.type)) {
    problems.push(`${where}.type is empty`);
  }
  if (account.balanceCents !== null && !isAcceptedCents(account.balanceCents)) {
    problems.push(
      `${where}.balanceCents is not a whole number of cents within ${maxAmountCents} either way`,
    );
  }
  if (!isCalendarDate(account.synced.from) || !isCalendarDate(account.synced.to)) {
    problems.push(`${where}.synced needs two calendar dates written YYYY-MM-DD`);
  } else if (account.synced.from > account.synced.to) {
    problems.push(`${where}.synced starts after it ends`);
  }
  return problems;
}

function transactionProblems(transaction: IngestTransaction, where: string): string[] {
  const problems: string[] = [];
  if (isBlank(transaction.sourceId)) {
    problems.push(`${where}.sourceId is empty`);
  }
  if (isBlank(transaction.accountSourceId)) {
    problems.push(`${where}.accountSourceId is empty`);
  }
  if (!isCalendarDate(transaction.date)) {
    problems.push(`${where}.date is not a calendar date written YYYY-MM-DD`);
  }
  if (!isAcceptedCents(transaction.amountCents)) {
    problems.push(
      `${where}.amountCents is not a whole number of cents within ${maxAmountCents} either way`,
    );
  }
  if (!currencyCode.test(transaction.currency)) {
    problems.push(`${where}.currency is not a three-letter code in capitals`);
  }
  return problems;
}

export function findProblems(data: BankData): string[] {
  return [
    ...data.accounts.flatMap((account, index) => accountProblems(account, `accounts[${index}]`)),
    ...data.transactions.flatMap((transaction, index) =>
      transactionProblems(transaction, `transactions[${index}]`),
    ),
  ].slice(0, maxProblems);
}

function trimmedOrNull(text: string | null): string | null {
  const trimmed = text === null ? '' : text.trim();
  return trimmed === '' ? null : trimmed;
}

export function normaliseTransaction(transaction: IngestTransaction): IngestTransaction {
  return {
    ...transaction,
    merchantName: trimmedOrNull(transaction.merchantName),
    redbarkCategory: trimmedOrNull(transaction.redbarkCategory),
  };
}
