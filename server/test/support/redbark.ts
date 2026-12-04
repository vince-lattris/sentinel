import { vi } from 'vitest';

export const brokerName = 'Example Broker';
export const brokerId = 'acct_broker';

export interface RedbarkPosition {
  readonly symbol: string | null;
  readonly exchange: string | null;
  readonly currency: string;
  readonly quantity: string;
  readonly cost: number | null;
  readonly account?: string;
}

export type HoldingsAnswer =
  | readonly RedbarkPosition[]
  | { readonly refusal: object }
  | { readonly status: number; readonly body: unknown };

export interface FakeRedbark {
  banking: boolean;
  brokerListed: boolean;
  brokerName: string;
  brokerageListingFails: boolean;
  positions: HoldingsAnswer;
}

const bankingAccount = {
  id: 'acct_bank',
  object: 'account',
  category: 'banking',
  status: 'available',
  name: 'Everyday',
  nickname: null,
  type: 'transaction',
  institution: { name: 'Example Bank' },
  account_number: null,
  currency: 'aud',
};

function brokerageAccount(name: string): object {
  return {
    id: brokerId,
    object: 'account',
    category: 'brokerage',
    status: 'available',
    name,
    nickname: null,
    type: 'investment',
    institution: { name: 'Example Broker' },
    account_number: null,
    currency: 'usd',
    provider: 'snaptrade',
  };
}

function list(data: readonly unknown[]): Response {
  return Response.json({ object: 'list', data, next_page_url: null, previous_page_url: null });
}

function holding(position: RedbarkPosition, index: number): object {
  return {
    id: `hold_${index}`,
    object: 'holding',
    ...(position.account === undefined ? {} : { account: position.account }),
    symbol: position.symbol,
    name: position.symbol,
    exchange: position.exchange,
    currency: position.currency,
    quantity: position.quantity,
    average_price:
      position.cost === null ? null : { amount: position.cost, currency: position.currency },
    current_price: null,
    market_value: null,
    unrealized_pnl: null,
    positions: [],
  };
}

function holdings(answer: HoldingsAnswer): Response {
  if ('refusal' in answer) {
    return Response.json(answer.refusal, { status: 403 });
  }
  if ('status' in answer) {
    return Response.json(answer.body, { status: answer.status });
  }
  return list(answer.map(holding));
}

function accounts(fake: FakeRedbark, listing: number): Response {
  if (fake.brokerageListingFails && listing > 1) {
    return new Response('{}', { status: 500 });
  }
  return list([
    ...(fake.banking ? [bankingAccount] : []),
    ...(fake.brokerListed ? [brokerageAccount(fake.brokerName)] : []),
  ]);
}

export function fakeRedbark(): FakeRedbark {
  const fake: FakeRedbark = {
    banking: false,
    brokerListed: true,
    brokerName,
    brokerageListingFails: false,
    positions: [],
  };
  let listings = 0;
  const answer = (url: URL): Response => {
    if (url.hostname !== 'api.redbark.com') {
      return new Response('{}', { status: 404 });
    }
    switch (url.pathname) {
      case '/v2/accounts':
        listings += 1;
        return accounts(fake, listings % 2 === 0 ? 2 : 1);
      case '/v2/balances':
        return list([{ account: bankingAccount.id, current: { amount: 12_500, currency: 'aud' } }]);
      case '/v2/provider_categories':
        return list([]);
      case '/v2/transactions':
        return list([
          {
            id: 'txn_1',
            account: bankingAccount.id,
            status: 'posted',
            date: '2026-12-01',
            description: 'Example',
            merchant_name: null,
            amount: { amount: -1250, currency: 'aud' },
            provider_category: null,
          },
        ]);
      case '/v2/holdings':
        return holdings(fake.positions);
      default:
        return new Response('{}', { status: 404 });
    }
  };
  vi.stubGlobal('fetch', (input: URL) => Promise.resolve(answer(input)));
  return fake;
}
