import * as gs from '@hegeldev/hegel/generators';
import { afterEach, expect, test, vi } from 'vitest';
import { propertyAsync } from '../../../test/support/property.js';
import type { Clock } from '../../ports/clock.js';
import { Secret } from '../../ports/credentials.js';
import { RedbarkClient } from './client.js';

const clock: Clock = {
  now: () => '2026-12-04T00:00:00.000Z',
  unixSeconds: () => 0,
  utcMidnightSeconds: () => 0,
  localDateRange: () => ({ from: '2026-11-05', to: '2026-12-04' }),
  monotonicMilliseconds: () => 0,
  millisecondsUntil: () => 0,
  sleep: () => Promise.resolve(),
};

const credentials = { read: () => Promise.resolve(new Secret('test-key')) };

const listFailures = [
  'status 403',
  'status 500',
  'not json',
  'not a list',
  'item without a label',
] as const;

function list(data: unknown[]): Response {
  return Response.json({ object: 'list', data, next_page_url: null, previous_page_url: null });
}

function categoryList(failure: (typeof listFailures)[number] | 'none'): Response {
  switch (failure) {
    case 'status 403':
      return new Response('{}', { status: 403 });
    case 'status 500':
      return new Response('{}', { status: 500 });
    case 'not json':
      return new Response('<html>', { status: 200 });
    case 'not a list':
      return Response.json({ object: 'thing' });
    case 'item without a label':
      return list([{ key: 'FOOD_AND_DRINK', provider: 'cdr' }]);
    default:
      return list([{ key: 'FOOD_AND_DRINK', label: 'Food &amp; Drink', provider: 'cdr' }]);
  }
}

function transaction(id: string): object {
  return {
    id,
    account: 'acct_1',
    status: 'posted',
    date: '2026-12-01',
    description: 'Example',
    merchant_name: null,
    amount: { amount: -1250, currency: 'aud' },
    provider_category: 'FOOD_AND_DRINK',
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

test('[R87] a category list Redbark cannot serve never blocks a sync, and is asked for once per sync', () =>
  propertyAsync(async (tc) => {
    const failure = tc.draw(gs.sampledFrom([...listFailures, 'none'] as const), 'category list');
    const calls: string[] = [];
    vi.stubGlobal('fetch', (input: URL) => {
      const path = input.pathname.replace('/v2/', '');
      calls.push(path);
      if (path === 'provider_categories') {
        return Promise.resolve(categoryList(failure));
      }
      if (path === 'accounts') {
        return Promise.resolve(list([]));
      }
      return Promise.resolve(list([transaction(`txn_${calls.length}`)]));
    });
    const client = new RedbarkClient(credentials, clock);
    await client.accounts();
    const range = { from: '2026-11-05', to: '2026-12-04' };
    const first = await client.transactions('acct_1', range);
    const second = await client.transactions('acct_1', range);
    const label = failure === 'none' ? 'Food & Drink' : null;
    expect([...first, ...second].map((item) => item.redbarkCategory)).toEqual([label, label]);
    expect(calls.filter((path) => path === 'provider_categories')).toHaveLength(1);
  }));

const refusals = gs.sampledFrom([
  ['code', { code: 'professional_required' }],
  ['nested code', { error: { code: 'professional_required', message: 'Upgrade' } }],
  ['other code', { error: { code: 'insufficient_scope' } }],
  ['not json', null],
] as const);

test('[R89] holdings refused for want of the Professional plan come back as plan-required, and any other refusal fails', () =>
  propertyAsync(async (tc) => {
    const [kind, body] = tc.draw(refusals, 'refusal');
    vi.stubGlobal('fetch', () =>
      Promise.resolve(
        body === null
          ? new Response('<html>', { status: 403 })
          : Response.json(body, { status: 403 }),
      ),
    );
    const listed = new RedbarkClient(credentials, clock).positions('acct_9');
    if (kind === 'code' || kind === 'nested code') {
      await expect(listed).resolves.toEqual({ planRequired: true });
    } else {
      await expect(listed).rejects.toMatchObject({
        definition: { code: 'redbark:access-denied' },
      });
    }
  }));

test('[R89] the bank listing leaves brokerage accounts out, and the brokerage listing holds only them', () =>
  propertyAsync(async (tc) => {
    const status = tc.draw(gs.sampledFrom(['available', 'syncing', 'unavailable']), 'status');
    const accounts = [
      {
        id: 'acct_1',
        category: 'banking',
        status: 'available',
        name: 'Everyday',
        institution: { name: 'Example Bank' },
        currency: 'aud',
        type: 'transaction',
        account_number: null,
        nickname: null,
      },
      {
        id: 'acct_9',
        category: 'brokerage',
        status,
        name: 'Example Broker',
        institution: { name: 'Example Broker' },
        currency: 'usd',
        type: 'investment',
        provider: 'snaptrade',
      },
    ];
    vi.stubGlobal('fetch', (input: URL) =>
      Promise.resolve(
        input.pathname === '/v2/balances'
          ? list([{ account: 'acct_1', current: { amount: 500, currency: 'aud' } }])
          : list(accounts),
      ),
    );
    const client = new RedbarkClient(credentials, clock);
    const bank = await client.accounts();
    expect(bank.accounts.map((account) => account.sourceId)).toEqual(['acct_1']);
    expect(bank.skippedAccounts).toEqual([]);
    expect(await client.brokerageAccounts()).toEqual([
      { sourceId: 'acct_9', name: 'Example Broker', available: status !== 'unavailable' },
    ]);
  }));

test('[R89] holding rows Sentinel cannot read, or that repeat a ticker and market, are counted and skipped', () =>
  propertyAsync(async (tc) => {
    const readable = tc.draw(gs.integers({ minValue: 0, maxValue: 3 }), 'readable rows');
    const unreadable = tc.draw(gs.integers({ minValue: 0, maxValue: 3 }), 'unreadable rows');
    const repeated = tc.draw(gs.booleans(), 'repeated row');
    const symbols = ['AAPL', 'MSFT', 'IBM'].slice(0, readable);
    const rows = [
      ...symbols.map((symbol) => ({ symbol, exchange: 'XNAS', currency: 'usd', quantity: '1' })),
      ...Array.from({ length: unreadable }, () => ({
        symbol: null,
        exchange: null,
        currency: 'usd',
        quantity: '10',
      })),
      ...(repeated && readable > 0
        ? [{ symbol: 'AAPL', exchange: 'XNAS', currency: 'usd', quantity: '2' }]
        : []),
    ];
    vi.stubGlobal('fetch', () => Promise.resolve(list(rows)));
    const listed = await new RedbarkClient(credentials, clock).positions('acct_9');
    expect(listed).toMatchObject({
      planRequired: false,
      skippedRows: unreadable + (repeated && readable > 0 ? 1 : 0),
    });
    expect('positions' in listed ? listed.positions.map(({ ticker }) => ticker) : []).toEqual(
      symbols,
    );
  }));
