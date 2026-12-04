import type { ImpactTag, TransactionView } from '../records/index.js';

export const csvColumns = [
  'Date',
  'Account',
  'Description',
  'Merchant',
  'Amount',
  'Currency',
  'Category',
  'Impact tag',
  'Tax related',
] as const;

const impactLabels: Readonly<Record<ImpactTag, string>> = {
  'real-in': 'Real in',
  'real-out': 'Real out',
  neutral: 'Neutral',
};

const uncategorised = 'Uncategorised';
const untagged = 'Untagged';
const formulaStarts = ['=', '+', '-', '@', '\t', '\r'];

export function formatCents(cents: number): string {
  const absolute = Math.abs(cents);
  const whole = Math.trunc(absolute / 100);
  const fraction = String(absolute % 100).padStart(2, '0');
  return `${cents < 0 ? '-' : ''}${whole}.${fraction}`;
}

function guardFormula(text: string): string {
  return formulaStarts.some((start) => text.startsWith(start)) ? `'${text}` : text;
}

function quote(text: string): string {
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function textCell(text: string): string {
  return quote(guardFormula(text));
}

export function csvRow({
  transaction,
  accountName,
}: {
  transaction: TransactionView;
  accountName: string;
}): string {
  return [
    transaction.date,
    textCell(accountName),
    textCell(transaction.description),
    textCell(transaction.merchantName ?? ''),
    formatCents(transaction.amountCents),
    transaction.currency,
    textCell(transaction.category === null ? uncategorised : transaction.category.name),
    transaction.impactTag === null ? untagged : impactLabels[transaction.impactTag],
    transaction.taxRelated ? 'Yes' : 'No',
  ].join(',');
}

export function toCsv(lines: readonly string[]): string {
  return [csvColumns.join(','), ...lines].map((line) => `${line}\r\n`).join('');
}
