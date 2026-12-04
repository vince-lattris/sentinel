import type { TestCase } from '@hegeldev/hegel';
import * as gs from '@hegeldev/hegel/generators';
import { expect, test } from 'vitest';
import { parseCsv } from '../../test/support/csv.js';
import { property } from '../../test/support/property.js';
import type { ImpactTag, TransactionView } from '../records/index.js';
import { impactTags } from '../records/index.js';
import { csvColumns, csvRow, formatCents, toCsv } from './rules.js';

const hostile = '=+-@\t\r\n"\', ab1';
const text = gs.text({ alphabet: hostile, maxSize: 6 });
const filledText = gs.text({ alphabet: hostile, minSize: 1, maxSize: 6 });
const cents = gs.oneOf(gs.integers({ minValue: -500, maxValue: 500 }), gs.integers());
const column = (name: (typeof csvColumns)[number]): number => csvColumns.indexOf(name);
const alwaysFilled = [
  'Date',
  'Account',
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

function readCents(formatted: string): number {
  const parts = /^(-?)(\d+)\.(\d{2})$/.exec(formatted);
  const [, sign, whole, fraction] = parts ?? [];
  if (sign === undefined || whole === undefined || fraction === undefined) {
    throw new Error(`${formatted} is not a two-decimal amount`);
  }
  const total = BigInt(whole) * 100n + BigInt(fraction);
  return Number(sign === '-' ? -total : total);
}

function escaped(value: string): string {
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

function drawView(tc: TestCase, id: number): TransactionView {
  const hasCategory = tc.draw(gs.booleans(), 'has category');
  return {
    id,
    accountId: 1,
    date: `2026-11-0${1 + (id % 9)}`,
    description: tc.draw(text, 'description'),
    merchantName: tc.draw(gs.optional(text), 'merchant'),
    amountCents: tc.draw(cents, 'amount') + 0,
    currency: tc.draw(gs.sampledFrom(['AUD', 'NZD'] as const), 'currency'),
    redbarkCategory: null,
    category: hasCategory
      ? { id: 1, name: tc.draw(filledText, 'category'), colour: '#000000' }
      : null,
    impactTag: hasCategory ? tc.draw(gs.sampledFrom(impactTags), 'impact') : null,
    taxRelated: tc.draw(gs.booleans(), 'tax'),
    note: null,
    recurringFrequency: null,
  };
}

function drawExport(tc: TestCase, minimum: number): { views: TransactionView[]; rows: string[][] } {
  const accountName = tc.draw(filledText, 'account');
  const count = tc.draw(gs.integers({ minValue: minimum, maxValue: 5 }), 'count');
  const views = Array.from({ length: count }, (_, index) => drawView(tc, index + 1));
  const lines = views.map((transaction) => csvRow({ transaction, accountName }));
  return { views, rows: parseCsv(toCsv(lines)).slice(1) };
}

function expectedCells(view: TransactionView, accountName: string): string[] {
  return [
    view.date,
    escaped(accountName),
    escaped(view.description),
    escaped(view.merchantName ?? ''),
    String(view.amountCents),
    view.currency,
    view.category === null ? 'Uncategorised' : escaped(view.category.name),
    view.impactTag === null ? 'Untagged' : impactLabels[view.impactTag],
    view.taxRelated ? 'Yes' : 'No',
  ];
}

test('[R10] [R27] cents format as two-decimal strings that read back to the same cents', () =>
  property((tc) => {
    const value = tc.draw(cents, 'cents') + 0;
    const formatted = formatCents(value);
    expect(formatted).toMatch(/^-?\d+\.\d{2}$/);
    expect(formatted.startsWith('-')).toBe(value < 0);
    expect(readCents(formatted) === value).toBe(true);
  }));

test('[R27] every cell is filled and no cell opens a spreadsheet formula', () =>
  property((tc) => {
    const { views, rows } = drawExport(tc, 1);
    expect(rows).toHaveLength(views.length);
    rows.forEach((row, index) => {
      const view = views[index];
      expect(row).toHaveLength(csvColumns.length);
      for (const name of alwaysFilled) {
        expect(row[column(name)]).not.toBe('');
      }
      expect(row[column('Description')] === '').toBe(view?.description === '');
      expect(row[column('Merchant')] === '').toBe((view?.merchantName ?? '') === '');
      row.forEach((cell, position) => {
        if (position !== column('Amount')) {
          expect(cell).not.toMatch(/^[=+\-@\t\r]/);
        }
      });
    });
  }));

test('[R27] parsing the CSV gives back the transactions that went in', () =>
  property((tc) => {
    const accountName = tc.draw(filledText, 'account');
    const count = tc.draw(gs.integers({ minValue: 0, maxValue: 5 }), 'count');
    const views = Array.from({ length: count }, (_, index) => drawView(tc, index + 1));
    const parsed = parseCsv(
      toCsv(views.map((transaction) => csvRow({ transaction, accountName }))),
    );
    expect(parsed[0]).toEqual([...csvColumns]);
    const roundTripped = parsed
      .slice(1)
      .map((row) =>
        row.map((cell, position) =>
          position === column('Amount') ? String(readCents(cell)) : cell,
        ),
      );
    expect(roundTripped).toEqual(views.map((view) => expectedCells(view, accountName)));
  }));
