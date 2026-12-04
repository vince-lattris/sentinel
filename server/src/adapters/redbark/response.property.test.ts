import * as gs from '@hegeldev/hegel/generators';
import { expect, test } from 'vitest';
import { property } from '../../../test/support/property.js';
import {
  readAccount,
  readBrokerageAccount,
  readCategoryLabels,
  readPosition,
  readTransaction,
} from './response.js';

const providerCategories = [
  { key: 'FOOD_AND_DRINK', label: 'Food &amp; Drink', parent: null },
  { key: 'FOOD_AND_DRINK_GROCERIES', label: 'Groceries', parent: 'FOOD_AND_DRINK' },
  { key: 'TRANSFER_OUT', label: 'Transfer out' },
].map((category) => ({ object: 'provider_category', provider: 'cdr', ...category }));

test('[R87] a code two providers name differently gets no label', () =>
  property((tc) => {
    const other = tc.draw(gs.sampledFrom(['Transfer out', 'Payments out']), 'other name');
    const labels = readCategoryLabels([
      ...providerCategories,
      { object: 'provider_category', provider: 'plaid', key: 'TRANSFER_OUT', label: other },
    ]);
    expect(labels.get('TRANSFER_OUT')).toBe(other === 'Transfer out' ? 'Transfer out' : undefined);
    expect(labels.get('FOOD_AND_DRINK')).toBe('Food & Drink');
  }));

const labelled = {
  listed: {
    FOOD_AND_DRINK: 'Food & Drink',
    FOOD_AND_DRINK_GROCERIES: 'Food & Drink',
    TRANSFER_OUT: 'Transfer out',
    UNLISTED_CODE: null,
  },
  unreadable: {
    FOOD_AND_DRINK: null,
    FOOD_AND_DRINK_GROCERIES: null,
    TRANSFER_OUT: null,
    UNLISTED_CODE: null,
  },
} as const;

const codes = gs.sampledFrom([
  'FOOD_AND_DRINK',
  'FOOD_AND_DRINK_GROCERIES',
  'TRANSFER_OUT',
  'UNLISTED_CODE',
] as const);

test('[R87] a transaction takes the top-level Redbark category name for its code, unescaped, and no label when Redbark gives no name', () =>
  property((tc) => {
    const code = tc.draw(gs.optional(codes), 'provider category');
    const list = tc.draw(gs.sampledFrom(['listed', 'unreadable'] as const), 'category list');
    const labels = list === 'listed' ? readCategoryLabels(providerCategories) : new Map();
    const transaction = readTransaction(
      {
        id: 'txn_1',
        account: 'acct_1',
        status: 'posted',
        date: '2026-12-01',
        description: 'Example',
        merchant_name: null,
        amount: { amount: -1250, currency: 'aud' },
        provider_category: code,
      },
      'acct_1',
      labels,
    );
    expect(transaction?.redbarkCategory).toBe(code === null ? null : labelled[list][code]);
  }));

const types = gs.sampledFrom(['transaction', 'credit-card', 'loan']);
const nicknames = gs.optional(gs.text({ alphabet: 'ab1 ', maxSize: 6 }));
const accountNumbers = gs.oneOf(
  gs.text({ alphabet: '0123456789', maxSize: 20 }),
  gs.text({ alphabet: '0123456789 -x', maxSize: 24 }),
  gs.integers({ minValue: 0, maxValue: 9999 }).map((n) => `xxxx${String(n).padStart(4, '0')}`),
);
const absent = gs.sampledFrom(['null', 'omitted'] as const);

function trimmedOrNull(text: string | null): string | null {
  const trimmed = text === null ? '' : text.trim();
  return trimmed === '' ? null : trimmed;
}

function redbarkAccount(fields: Record<string, unknown>): Record<string, unknown> {
  return {
    id: 'acct_1',
    category: 'banking',
    status: 'available',
    name: 'Everyday',
    institution: { id: 'inst_1', name: 'Example Bank', logo: null },
    currency: 'aud',
    ...fields,
  };
}

test('[R85] [R86] a banking account keeps its type and nickname from Redbark', () =>
  property((tc) => {
    const type = tc.draw(types, 'type');
    const nickname = tc.draw(nicknames, 'nickname');
    const account = readAccount(redbarkAccount({ type, nickname, account_number: null }));
    expect(account).toEqual({
      sourceId: 'acct_1',
      name: 'Everyday',
      institution: 'Example Bank',
      currency: 'AUD',
      type,
      accountNumber: null,
      nickname: trimmedOrNull(nickname),
    });
  }));

test('[R86] only the last four digits of an account number are kept', () =>
  property((tc) => {
    const sent = tc.draw(accountNumbers, 'account number');
    const account = readAccount(
      redbarkAccount({ type: 'transaction', nickname: null, account_number: sent }),
    );
    const digits = sent.replaceAll(/\D/g, '');
    expect(account).toMatchObject({
      accountNumber: digits.length < 4 ? null : `xxxx${digits.slice(-4)}`,
    });
  }));

test('[R86] a nickname or account number that Redbark leaves out is null', () =>
  property((tc) => {
    const fields: Record<string, unknown> = { type: 'loan' };
    if (tc.draw(absent, 'nickname') === 'null') {
      fields['nickname'] = null;
    }
    if (tc.draw(absent, 'account number') === 'null') {
      fields['account_number'] = null;
    }
    expect(readAccount(redbarkAccount(fields))).toMatchObject({
      accountNumber: null,
      nickname: null,
    });
  }));

const knownMarkets: Readonly<Record<string, string>> = {
  XNAS: 'NASDAQ',
  XNYS: 'NYSE',
  ARCX: 'PCX',
  XASE: 'AMEX',
  XASX: 'ASX',
  XLON: 'LSE',
  XTSE: 'TSX',
  XNZE: 'NZX',
};

const exchanges = gs.sampledFrom([...Object.keys(knownMarkets), 'XHKG', 'BATS', null]);
const symbols = gs.sampledFrom(['AAPL', 'MSFT', 'IBM', 'BHP.AX', 'CBA.AX', 'CBA']);
const suffixes: Readonly<Record<string, string>> = {
  ASX: '.AX',
  LSE: '.L',
  TSX: '.TO',
  NZX: '.NZ',
};
const accountFields = gs.sampledFrom([{ account: 'acct_9' }, { account: null }, {}]);
const minorUnits = gs.sampledFrom([
  ['usd', 2],
  ['aud', 2],
  ['jpy', 0],
  ['kwd', 3],
] as const);
const roundingTails = gs.sampledFrom(['', '5', '50', '500', '51', '4', '49999', '50001']);

function decimalText(digits: bigint, places: number): string {
  const text = digits.toString().padStart(places + 1, '0');
  const whole = text.slice(0, text.length - places);
  const fraction = text.slice(text.length - places).replace(/0+$/, '');
  return fraction === '' ? whole : `${whole}.${fraction}`;
}

function roundedHalfEven(eightPlaces: bigint, tail: string): bigint {
  if (tail === '') {
    return eightPlaces;
  }
  const half = `5${'0'.repeat(tail.length - 1)}`;
  const above = tail > half;
  const exactlyHalf = tail === half;
  return above || (exactlyHalf && eightPlaces % 2n === 1n) ? eightPlaces + 1n : eightPlaces;
}

function redbarkHolding(fields: Record<string, unknown>): Record<string, unknown> {
  return {
    id: 'hold_1',
    object: 'holding',
    name: 'Example',
    current_price: null,
    market_value: null,
    unrealized_pnl: null,
    positions: [],
    ...fields,
  };
}

test('[R89] a Redbark holding becomes the ticker and market Yahoo uses, with its exact quantity and average cost, and no cost when Redbark gives none', () =>
  property((tc) => {
    const accountField = tc.draw(accountFields, 'account field');
    const exchange = tc.draw(exchanges, 'exchange');
    const symbol = tc.draw(symbols, 'symbol');
    const [currency, digits] = tc.draw(minorUnits, 'currency');
    const whole = tc.draw(gs.bigIntegers({ minValue: 0n, maxValue: 10n ** 9n }), 'whole units');
    const fraction = tc.draw(
      gs.bigIntegers({ minValue: 0n, maxValue: 10n ** 8n - 1n }),
      'fraction',
    );
    const tail = tc.draw(roundingTails, 'digits past eight places');
    const cost = tc.draw(gs.optional(gs.integers({ minValue: 0, maxValue: 10 ** 12 })), 'cost');
    const eightPlaces = whole * 10n ** 8n + fraction;
    const sent = `${whole}.${fraction.toString().padStart(8, '0')}${tail}`;
    const position = readPosition(
      redbarkHolding({
        ...accountField,
        symbol,
        exchange,
        currency,
        quantity: sent,
        average_price: cost === null ? null : { amount: cost, currency },
      }),
      'acct_9',
    );
    const market = exchange === null ? undefined : knownMarkets[exchange];
    const suffix = market === undefined ? '' : (suffixes[market] ?? '');
    expect(position).toEqual({
      ticker: symbol.endsWith(suffix) ? symbol : `${symbol}${suffix}`,
      market: market ?? exchange ?? 'UNKNOWN',
      currency: currency.toUpperCase(),
      quantity: decimalText(roundedHalfEven(eightPlaces, tail), 8),
      averageCost: cost === null ? null : decimalText(BigInt(cost), digits),
      knownMarket: market !== undefined,
    });
  }));

const unreadable = gs.sampledFrom([
  { account: 'acct_other' },
  { average_price: { amount: 100, currency: 'aud' } },
  { symbol: null },
  { symbol: '  ' },
  { quantity: 'lots' },
  { quantity: 12 },
  { currency: 'u$d' },
  { average_price: { amount: 1.5, currency: 'usd' } },
]);

test('[R89] a holding row Sentinel cannot read gives no position', () =>
  property((tc) => {
    const problem = tc.draw(unreadable, 'problem');
    const holding = redbarkHolding({
      account: 'acct_9',
      symbol: 'AAPL',
      exchange: 'XNAS',
      currency: 'usd',
      quantity: '1',
      average_price: { amount: 100, currency: 'usd' },
      ...problem,
    });
    expect(readPosition(holding, 'acct_9')).toBeNull();
    expect(readPosition('not a holding', 'acct_9')).toBeNull();
  }));

test('[R89] a brokerage account is never a banking account, and a banking account is never a brokerage account', () =>
  property((tc) => {
    const category = tc.draw(
      gs.sampledFrom(['banking', 'brokerage', 'other'] as const),
      'category',
    );
    const status = tc.draw(gs.sampledFrom(['available', 'syncing', 'unavailable']), 'status');
    const sent = redbarkAccount({ category, status, name: ' Example Broker ', type: 'investment' });
    const banking = readAccount(sent);
    const brokerage = readBrokerageAccount(sent);
    expect(banking === null).toBe(category === 'brokerage');
    expect(brokerage).toEqual(
      category === 'brokerage'
        ? { sourceId: 'acct_1', name: 'Example Broker', available: status !== 'unavailable' }
        : null,
    );
    if (category === 'other') {
      expect(banking).toEqual({
        sourceId: 'acct_1',
        name: ' Example Broker ',
        reason: 'not-banking',
      });
    }
  }));
