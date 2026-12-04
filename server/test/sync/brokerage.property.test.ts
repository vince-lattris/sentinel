import * as gs from '@hegeldev/hegel/generators';
import { afterEach, expect, test, vi } from 'vitest';
import { portfolios } from '../../src/portfolio/index.js';
import type { Portfolio } from '../../src/portfolio/index.js';
import { propertyAsync } from '../support/property.js';
import type { RedbarkPosition } from '../support/redbark.js';
import { brokerId, brokerName, fakeRedbark } from '../support/redbark.js';
import type { Services } from '../support/services.js';
import { withServices } from '../support/services.js';

interface Instrument {
  readonly symbol: string;
  readonly exchange: string;
  readonly currency: string;
  readonly ticker: string;
  readonly market: string;
  readonly known: boolean;
}

const apple: Instrument = {
  symbol: 'AAPL',
  exchange: 'XNAS',
  currency: 'usd',
  ticker: 'AAPL',
  market: 'NASDAQ',
  known: true,
};

const instruments: readonly Instrument[] = [
  apple,
  {
    symbol: 'MSFT',
    exchange: 'XNAS',
    currency: 'usd',
    ticker: 'MSFT',
    market: 'NASDAQ',
    known: true,
  },
  { symbol: 'IBM', exchange: 'XNYS', currency: 'usd', ticker: 'IBM', market: 'NYSE', known: true },
  { symbol: 'IBM', exchange: 'BATS', currency: 'usd', ticker: 'IBM', market: 'BATS', known: false },
  {
    symbol: 'BHP.AX',
    exchange: 'XASX',
    currency: 'aud',
    ticker: 'BHP.AX',
    market: 'ASX',
    known: true,
  },
  {
    symbol: 'CBA',
    exchange: 'XASX',
    currency: 'aud',
    ticker: 'CBA.AX',
    market: 'ASX',
    known: true,
  },
];

interface Drawn {
  readonly instrument: Instrument;
  readonly quantity: string;
  readonly cost: number | null;
  readonly withAccount?: boolean;
}

const quantities = gs.sampledFrom(['1', '150', '0.33333333', '17.12345678']);
const costs = gs.optional(gs.integers({ minValue: 0, maxValue: 10_000_000 }));

function positions(minSize: number) {
  return gs.arrays(
    gs
      .tuples(gs.sampledFrom(instruments), quantities, costs, gs.booleans())
      .map(([instrument, quantity, cost, withAccount]): Drawn => ({
        instrument,
        quantity,
        cost,
        withAccount,
      })),
    {
      minSize,
      maxSize: instruments.length,
      uniqueBy: ({ instrument }) => `${instrument.symbol} ${instrument.exchange}`,
    },
  );
}

function sent(drawn: readonly Drawn[]): RedbarkPosition[] {
  return drawn.map(({ instrument, quantity, cost, withAccount }) => ({
    symbol: instrument.symbol,
    exchange: instrument.exchange,
    currency: instrument.currency,
    quantity,
    cost,
    ...(withAccount === true ? { account: brokerId } : {}),
  }));
}

function centsText(cents: number): string {
  const whole = Math.floor(cents / 100);
  const fraction = String(cents % 100)
    .padStart(2, '0')
    .replace(/0+$/, '');
  return fraction === '' ? String(whole) : `${whole}.${fraction}`;
}

function key({ ticker, market }: { ticker: string; market: string }): string {
  return `${ticker} ${market}`;
}

interface Kept {
  readonly ticker: string;
  readonly market: string;
  readonly portfolio: Portfolio;
  readonly currency: string | null;
  readonly quantity: string;
  readonly averageCost: string | null;
  readonly heldAt: string | null;
  readonly note: string | null;
  readonly synced: boolean;
  readonly redbarkExchange: string | null;
}

function order(holdings: readonly Kept[]): Kept[] {
  return holdings.toSorted((a, b) =>
    `${key(a)} ${a.synced}`.localeCompare(`${key(b)} ${b.synced}`),
  );
}

async function kept(services: Services): Promise<Kept[]> {
  return order(
    (await services.portfolio.holdings()).map((holding) => ({
      ticker: holding.ticker,
      market: holding.market,
      portfolio: holding.portfolio,
      currency: holding.currency,
      quantity: holding.quantity,
      averageCost: holding.averageCost,
      heldAt: holding.heldAt,
      note: holding.note,
      synced: holding.brokerageAccountId !== null,
      redbarkExchange: holding.redbarkExchange,
    })),
  );
}

function expected(drawn: readonly Drawn[], portfolio: Portfolio, place = brokerName): Kept[] {
  return order(
    drawn.map(({ instrument, quantity, cost }) => ({
      ticker: instrument.ticker,
      market: instrument.market,
      portfolio,
      currency: instrument.currency.toUpperCase(),
      quantity,
      averageCost: cost === null ? null : centsText(cost),
      heldAt: place,
      note: null,
      synced: true,
      redbarkExchange: instrument.known ? null : instrument.market,
    })),
  );
}

async function markedBroker(services: Services, portfolio: Portfolio): Promise<number> {
  await services.sync.sync(30);
  const [account] = await services.brokerage.list();
  if (account === undefined) {
    throw new Error('The sync recorded no brokerage account');
  }
  await services.brokerage.mark(account.id, portfolio);
  return account.id;
}

async function onlySyncedHolding(services: Services) {
  const holding = (await services.portfolio.holdings()).find(
    ({ brokerageAccountId }) => brokerageAccountId !== null,
  );
  if (holding === undefined) {
    throw new Error('The sync brought in no holding');
  }
  return holding;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

const accountNames = gs.sampledFrom([
  [brokerName, brokerName],
  [`${brokerName} ${'A'.repeat(70)}`, `${brokerName} ${'A'.repeat(65)}`],
  [`${'B'.repeat(79)} ${'C'.repeat(5)}`, 'B'.repeat(79)],
] as const);

test('[R89] an unmarked brokerage account is skipped as portfolio-unset until the user marks it, and its holdings are held at its name cut to 80 characters', () =>
  propertyAsync(async (tc) => {
    const drawn = tc.draw(positions(1), 'positions');
    const portfolio = tc.draw(gs.sampledFrom(portfolios), 'portfolio');
    const [name, place] = tc.draw(accountNames, 'account name');
    await withServices(async (services) => {
      const redbark = fakeRedbark();
      redbark.brokerName = name;
      redbark.positions = sent(drawn);
      const first = await services.sync.sync(30);
      expect(first).toMatchObject({
        skippedAccounts: [{ name, reason: 'portfolio-unset' }],
        holdingsSynced: 0,
        skippedHoldings: [],
        unknownMarkets: [],
      });
      expect(await kept(services)).toEqual([]);
      expect(await services.brokerage.list()).toMatchObject([{ name, portfolio: null }]);
      const [account] = await services.brokerage.list();
      await services.brokerage.mark(account?.id ?? 0, portfolio);
      const second = await services.sync.sync(30);
      expect(second).toMatchObject({ skippedAccounts: [], holdingsSynced: drawn.length });
      expect(second.unknownMarkets).toEqual(
        drawn
          .filter(({ instrument }) => !instrument.known)
          .map(({ instrument }) => ({
            account: name,
            ticker: instrument.ticker,
            market: instrument.market,
          })),
      );
      expect(await kept(services)).toEqual(expected(drawn, portfolio, place));
    });
  }));

test('[R89] a sync updates each position, zeroes one Redbark stops returning, and leaves a hand-entered holding alone', () =>
  propertyAsync(async (tc) => {
    const before = tc.draw(positions(0), 'positions before');
    const after = tc.draw(positions(0), 'positions after');
    const bought = tc.draw(gs.sampledFrom(['3', '0.5']), 'hand-entered quantity');
    await withServices(async (services) => {
      const redbark = fakeRedbark();
      const own = await services.portfolio.addHolding({
        ticker: 'AAPL',
        market: 'NASDAQ',
        portfolio: 'personal',
        currency: 'USD',
        heldAt: null,
        note: 'bought by hand',
      });
      await services.portfolio.addTrade(own.id, {
        date: '2026-11-02',
        kind: 'buy',
        quantity: bought,
        price: '200',
        amount: null,
        ratio: null,
        averageCost: null,
      });
      await markedBroker(services, 'personal');
      redbark.positions = sent(before);
      await services.sync.sync(30);
      redbark.positions = sent(after);
      const result = await services.sync.sync(30);
      expect(result.holdingsSynced).toBe(after.length);
      const listed = new Set(after.map(({ instrument }) => key(instrument)));
      const vanished = before
        .filter(({ instrument }) => !listed.has(key(instrument)))
        .map(({ instrument }) => ({ instrument, quantity: '0', cost: 0 }));
      const handEntered: Kept = {
        ticker: 'AAPL',
        market: 'NASDAQ',
        portfolio: 'personal',
        currency: 'USD',
        quantity: bought,
        averageCost: '200',
        heldAt: null,
        note: 'bought by hand',
        synced: false,
        redbarkExchange: null,
      };
      expect(await kept(services)).toEqual(
        order([...expected([...after, ...vanished], 'personal'), handEntered]),
      );
      expect(await services.portfolio.trades(own.id)).toHaveLength(1);
    });
  }));

const changes = gs.sampledFrom([
  'add trade',
  'change trade',
  'delete trade',
  'ticker',
  'currency',
  'portfolio',
  'market',
  'held at',
] as const);

test('[R89] a synced holding refuses trades and a new ticker, currency or portfolio, keeps its market and place through a change, and takes a note, a manual price and deletion', () =>
  propertyAsync(async (tc) => {
    const change = tc.draw(changes, 'change');
    await withServices(async (services) => {
      const redbark = fakeRedbark();
      await markedBroker(services, 'superannuation');
      redbark.positions = sent([{ instrument: apple, quantity: '5', cost: 15_000 }]);
      await services.sync.sync(30);
      const { id } = await onlySyncedHolding(services);
      const trade = {
        date: '2026-11-02',
        kind: 'buy',
        quantity: '1',
        price: '1',
        amount: null,
        ratio: null,
        averageCost: null,
      } as const;
      const same = {
        ticker: 'AAPL',
        market: 'NASDAQ',
        portfolio: 'superannuation',
        currency: 'USD',
        heldAt: brokerName,
        note: null,
      } as const;
      const attempts = {
        'add trade': () => services.portfolio.addTrade(id, trade),
        'change trade': () => services.portfolio.changeTrade(id, 1, trade),
        'delete trade': () => services.portfolio.deleteTrade(id, 1),
        ticker: () => services.portfolio.changeHolding(id, { ...same, ticker: 'MSFT' }),
        currency: () => services.portfolio.changeHolding(id, { ...same, currency: 'AUD' }),
        portfolio: () => services.portfolio.changeHolding(id, { ...same, portfolio: 'personal' }),
        market: () => services.portfolio.changeHolding(id, { ...same, market: 'NYSE' }),
        'held at': () => services.portfolio.changeHolding(id, { ...same, heldAt: 'Elsewhere' }),
      };
      if (change === 'market' || change === 'held at') {
        await expect(attempts[change]()).resolves.toMatchObject({
          market: 'NASDAQ',
          heldAt: brokerName,
        });
      } else {
        await expect(attempts[change]()).rejects.toMatchObject({
          definition: { code: 'holding:synced', statusCode: 409 },
        });
      }
      const noted = await services.portfolio.changeHolding(id, { ...same, note: ' long term ' });
      expect(noted).toMatchObject({ quantity: '5', averageCost: '150', note: 'long term' });
      await expect(
        services.portfolio.setManualPrice(id, { amount: '190', currency: 'USD' }),
      ).resolves.toMatchObject({ manualPrice: '190', manualCurrency: 'USD' });
      await services.portfolio.deleteHolding(id);
      expect(await kept(services)).toEqual([]);
    });
  }));

test('[R89] on an exchange Sentinel does not recognise, the user sets the market and later syncs keep it', () =>
  propertyAsync(async (tc) => {
    const exchange = tc.draw(gs.sampledFrom(['BATS', null]), 'exchange');
    const market = tc.draw(gs.sampledFrom(['NYSE', 'AMEX']), 'market the user sets');
    const unmapped = exchange ?? 'UNKNOWN';
    await withServices(async (services) => {
      const redbark = fakeRedbark();
      await markedBroker(services, 'personal');
      const position = { symbol: 'IBM', exchange, currency: 'usd', cost: null };
      redbark.positions = [{ ...position, quantity: '2' }];
      const first = await services.sync.sync(30);
      expect(first.unknownMarkets).toEqual([
        { account: brokerName, ticker: 'IBM', market: unmapped },
      ]);
      const synced = await onlySyncedHolding(services);
      expect(synced).toMatchObject({ market: unmapped, redbarkExchange: unmapped });
      await services.portfolio.changeHolding(synced.id, {
        ticker: 'IBM',
        market,
        portfolio: 'personal',
        currency: 'USD',
        heldAt: null,
        note: null,
      });
      redbark.positions = [{ ...position, quantity: '3' }];
      const second = await services.sync.sync(30);
      expect(second.unknownMarkets).toEqual([]);
      const holdings = await services.portfolio.holdings();
      expect(holdings).toHaveLength(1);
      expect(holdings[0]).toMatchObject({
        id: synced.id,
        market,
        quantity: '3',
        averageCost: null,
        heldAt: brokerName,
        redbarkExchange: unmapped,
      });
    });
  }));

test('[R89] marking an account again moves its synced holdings to the new portfolio at once, and only those', () =>
  propertyAsync(async (tc) => {
    const drawn = tc.draw(positions(1), 'positions');
    const [from, to] = tc.draw(
      gs.sampledFrom([
        ['personal', 'superannuation'],
        ['superannuation', 'personal'],
        ['personal', 'personal'],
      ] as const),
      'marks',
    );
    await withServices(async (services) => {
      const redbark = fakeRedbark();
      await services.portfolio.addHolding({
        ticker: 'CBA.AX',
        market: 'ASX',
        portfolio: from,
        currency: 'AUD',
        heldAt: null,
        note: null,
      });
      const accountId = await markedBroker(services, from);
      redbark.positions = sent(drawn);
      await services.sync.sync(30);
      expect(await services.brokerage.mark(accountId, to)).toMatchObject({
        id: accountId,
        name: brokerName,
        portfolio: to,
      });
      const holdings = await kept(services);
      expect(holdings.filter(({ synced }) => synced).map(({ portfolio }) => portfolio)).toEqual(
        drawn.map(() => to),
      );
      expect(holdings.filter(({ synced }) => !synced)).toMatchObject([{ portfolio: from }]);
      await expect(services.brokerage.mark(accountId + 1, to)).rejects.toMatchObject({
        definition: { code: 'brokerage-account:not-found' },
      });
    });
  }));

test('[R89] without the Professional plan a sync still brings in banking and lists the brokerage account as plan-required', () =>
  propertyAsync(async (tc) => {
    const refusal = tc.draw(
      gs.sampledFrom([
        { code: 'professional_required' },
        { error: { code: 'professional_required' } },
      ]),
      'refusal',
    );
    const portfolio = tc.draw(gs.sampledFrom(portfolios), 'portfolio');
    await withServices(async (services) => {
      const redbark = fakeRedbark();
      redbark.banking = true;
      redbark.positions = { refusal };
      await markedBroker(services, portfolio);
      const result = await services.sync.sync(30);
      expect(result).toMatchObject({
        accounts: 1,
        skippedAccounts: [{ name: brokerName, reason: 'plan-required' }],
        holdingsSynced: 0,
      });
      expect(await services.records.allAccounts()).toMatchObject([
        { name: 'Everyday', balanceCents: 12_500 },
      ]);
      expect(await kept(services)).toEqual([]);
    });
  }));

const failures = gs.sampledFrom([
  { status: 500, body: {} },
  { status: 503, body: {} },
  { status: 404, body: {} },
  { status: 200, body: { object: 'thing' } },
  'account list',
] as const);

test('[R89] a brokerage failure never fails the sync: banking still comes in and the account is skipped as brokerage-error with its holdings kept', () =>
  propertyAsync(async (tc) => {
    const failure = tc.draw(failures, 'failure');
    await withServices(async (services) => {
      const redbark = fakeRedbark();
      redbark.banking = true;
      await markedBroker(services, 'personal');
      redbark.positions = sent([{ instrument: apple, quantity: '4', cost: 100 }]);
      await services.sync.sync(30);
      if (failure === 'account list') {
        redbark.brokerageListingFails = true;
      } else {
        redbark.positions = failure;
      }
      const result = await services.sync.sync(30);
      expect(result).toMatchObject({
        accounts: 1,
        skippedAccounts: [{ name: brokerName, reason: 'brokerage-error' }],
        holdingsSynced: 0,
      });
      expect(await kept(services)).toEqual(
        expected([{ instrument: apple, quantity: '4', cost: 100 }], 'personal'),
      );
    });
  }));

const badRows = gs.sampledFrom<RedbarkPosition>([
  { symbol: null, exchange: 'XNAS', currency: 'usd', quantity: '1', cost: null },
  { symbol: null, exchange: null, currency: 'usd', quantity: '250.5', cost: null },
  { symbol: 'IBM', exchange: 'XNAS', currency: 'usd', quantity: 'lots', cost: null },
  { symbol: 'AAPL', exchange: 'XNYS', currency: 'u$d', quantity: '1', cost: null },
  {
    symbol: 'AAPL',
    exchange: 'XNYS',
    currency: 'usd',
    quantity: '1',
    cost: 100,
    account: 'acct_other',
  },
]);

test('[R89] a holding row Sentinel cannot read is skipped and counted, and the rest of the account still syncs', () =>
  propertyAsync(async (tc) => {
    const good = tc.draw(positions(0), 'readable rows');
    const bad = tc.draw(gs.arrays(badRows, { maxSize: 4 }), 'unreadable rows');
    await withServices(async (services) => {
      const redbark = fakeRedbark();
      await markedBroker(services, 'personal');
      redbark.positions = [...sent(good), ...bad];
      const result = await services.sync.sync(30);
      expect(result).toMatchObject({
        skippedAccounts: [],
        holdingsSynced: good.length,
        skippedHoldings: bad.length === 0 ? [] : [{ account: brokerName, count: bad.length }],
      });
      expect(await kept(services)).toEqual(expected(good, 'personal'));
    });
  }));

test('[R89] a brokerage account Redbark no longer lists is skipped as not-listed and its holdings stay as they were', () =>
  propertyAsync(async (tc) => {
    const drawn = tc.draw(positions(1), 'positions');
    await withServices(async (services) => {
      const redbark = fakeRedbark();
      await markedBroker(services, 'personal');
      redbark.positions = sent(drawn);
      await services.sync.sync(30);
      redbark.brokerListed = false;
      redbark.positions = [];
      const result = await services.sync.sync(30);
      expect(result).toMatchObject({
        skippedAccounts: [{ name: brokerName, reason: 'not-listed' }],
        holdingsSynced: 0,
      });
      expect(await kept(services)).toEqual(expected(drawn, 'personal'));
    });
  }));
