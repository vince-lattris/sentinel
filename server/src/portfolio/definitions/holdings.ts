import type { RecordDefinition } from '../../records/index.js';
import { portfolios } from '../types.js';

export const holdingDefinition: RecordDefinition = {
  name: 'holding',
  table: 'holdings',
  identity: 'id',
  fields: {
    id: { column: 'id', kind: 'id', origin: 'identity', nullable: false },
    ticker: { column: 'ticker', kind: 'text', origin: 'user', nullable: false },
    market: { column: 'market', kind: 'text', origin: 'user', nullable: false },
    portfolio: {
      column: 'portfolio',
      kind: 'enum',
      origin: 'user',
      nullable: false,
      values: portfolios,
    },
    currency: { column: 'currency', kind: 'text', origin: 'user', nullable: true },
    quantity: { column: 'quantity', kind: 'decimal', origin: 'user', nullable: false },
    averageCost: { column: 'average_cost', kind: 'decimal', origin: 'user', nullable: true },
    manualPrice: { column: 'manual_price', kind: 'decimal', origin: 'user', nullable: true },
    manualCurrency: { column: 'manual_currency', kind: 'text', origin: 'user', nullable: true },
    heldAt: { column: 'held_at', kind: 'text', origin: 'user', nullable: true },
    note: { column: 'note', kind: 'text', origin: 'user', nullable: true },
    brokerageAccountId: {
      column: 'brokerage_account_id',
      kind: 'integer',
      origin: 'source',
      nullable: true,
    },
    redbarkExchange: {
      column: 'redbark_exchange',
      kind: 'text',
      origin: 'source',
      nullable: true,
    },
  },
  order: { default: { sort: 'ticker', direction: 'asc' }, sortable: { ticker: 'ticker' } },
  filters: { brokerageAccountId: { field: 'brokerageAccountId', operator: 'eq' } },
  limits: { defaultPageSize: 100, maxPageSize: 500 },
  rules: [],
};
