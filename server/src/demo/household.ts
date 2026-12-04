import type { CategoriesService } from '../categories/index.js';
import type { BankData, IngestService } from '../ingest/index.js';
import { AppError } from '../platform/app-error.js';
import { nextCalendarDate } from '../platform/calendar-date.js';
import { platformErrors } from '../platform/errors.js';
import type { PortfolioService } from '../portfolio/index.js';
import type { Clock } from '../ports/clock.js';
import type { IngestTransaction, RecordsService, SyncedRange } from '../records/index.js';
import type { RulesService } from '../rules/index.js';

const currency = 'AUD';
const everyday = 'demo-everyday';
const savings = 'demo-savings';
const rent = 'Greymoss Court rent';
const internet = 'Fablefern Fibre';
const groceries = 'Pebbleroot Grocer';
const pay = 'Bramblelight Workshop';
const transfer = 'Rainy day transfer';

const redbarkCategories: Readonly<Record<string, string>> = {
  'Pipmoss Cafe': 'Food and drink',
  'Cinderplum Cycle Repairs': 'Transportation',
  'Inkburrow Books': 'General merchandise',
};

const categoriesWithRules = [
  { name: 'Pay', colour: '#357a51', pattern: pay, impactTag: 'real-in' },
  { name: 'Rent', colour: '#914d5c', pattern: rent, impactTag: 'real-out' },
  { name: 'Groceries', colour: '#487d47', pattern: groceries, impactTag: 'real-out' },
  { name: 'Utilities', colour: '#255a89', pattern: internet, impactTag: 'real-out' },
  { name: 'Transfers', colour: '#77508d', pattern: transfer, impactTag: 'neutral' },
] as const;

function household(synced: SyncedRange): BankData {
  const institution = 'Wattlequill Demo Bank';
  const accounts = [
    { sourceId: everyday, name: 'Everyday', accountNumber: 'xxxx0412', balanceCents: 248_615 },
    { sourceId: savings, name: 'Rainy Day', accountNumber: 'xxxx0938', balanceCents: 1_435_082 },
  ].map((account) => ({
    ...account,
    type: 'transaction',
    nickname: null,
    institution,
    currency,
    synced,
  }));

  const transactions: IngestTransaction[] = [];
  let day = 0;
  for (let date = synced.from; date <= synced.to; date = nextCalendarDate(date)) {
    const add = (description: string, amountCents: number, accountSourceId = everyday) => {
      transactions.push({
        sourceId: `demo-transaction-${transactions.length + 1}`,
        accountSourceId,
        date,
        description,
        merchantName: description,
        amountCents,
        currency,
        redbarkCategory: redbarkCategories[description] ?? null,
      });
    };
    if (day % 14 === 2) {
      add(`${pay} payroll`, 292_540);
      add(transfer, -30_000);
      add(transfer, 30_000, savings);
    }
    if (day % 7 === 4) {
      add(groceries, -9_735 - ((day * 31) % 4_500));
    }
    if (day % 8 === 1) {
      add('Pipmoss Cafe', -550 - (day % 3) * 180);
    }
    if (date.endsWith('-01')) {
      add(rent, -183_000);
    }
    if (date.endsWith('-14')) {
      add(internet, -7_900);
    }
    if (day === 26) {
      add('Cinderplum Cycle Repairs', -8_450);
    }
    if (day === 61) {
      add('Inkburrow Books', -2_699);
    }
    day += 1;
  }
  return { accounts, transactions };
}

async function addInvestments(portfolio: PortfolioService, date: string): Promise<void> {
  const investments = [
    { ticker: 'PAPERFUND', portfolio: 'personal', quantity: '145', cost: '32.5', price: '35.2' },
    {
      ticker: 'QUILLFUND',
      portfolio: 'superannuation',
      quantity: '1240.5',
      cost: '41.6',
      price: '44.35',
    },
  ] as const;
  for (const investment of investments) {
    const holding = await portfolio.addHolding({
      ticker: investment.ticker,
      market: 'DEMO',
      portfolio: investment.portfolio,
      currency,
      heldAt: 'Wattlequill Demo Broker',
      note: null,
    });
    await portfolio.addTrade(holding.id, {
      date,
      kind: 'buy',
      quantity: investment.quantity,
      price: investment.cost,
      amount: null,
      ratio: null,
      averageCost: null,
    });
    await portfolio.setManualPrice(holding.id, { amount: investment.price, currency });
  }
}

export async function seedHousehold({
  categories,
  rules,
  ingest,
  records,
  portfolio,
  clock,
}: {
  categories: CategoriesService;
  rules: RulesService;
  ingest: IngestService;
  records: RecordsService;
  portfolio: PortfolioService;
  clock: Clock;
}): Promise<void> {
  const range = clock.localDateRange(90);
  for (const { name, colour, pattern, impactTag } of categoriesWithRules) {
    const { id } = await categories.create({ name, colour });
    await rules.create({
      categoryId: id,
      pattern,
      match: 'begins-with',
      impactTag,
      taxRelated: false,
      note: null,
    });
  }
  await ingest.ingest(household(range));
  for (const search of [rent, internet]) {
    const {
      items: [transaction],
    } = await records.listTransactions({
      filter: { search },
      order: { sort: 'date', direction: 'desc' },
      request: { page: 1, pageSize: 1 },
    });
    if (transaction === undefined) {
      throw new AppError(platformErrors.serverUnexpected, { search });
    }
    await records.setRecurring({ id: transaction.id, frequency: 'monthly' });
  }
  await addInvestments(portfolio, range.from);
}
