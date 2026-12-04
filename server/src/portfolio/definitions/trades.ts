import type { RecordDefinition } from '../../records/index.js';
import { tradeKinds } from '../types.js';

export const tradeDefinition: RecordDefinition = {
  name: 'trade',
  table: 'trades',
  identity: 'id',
  fields: {
    id: { column: 'id', kind: 'id', origin: 'identity', nullable: false },
    holdingId: {
      column: 'holding_id',
      kind: 'integer',
      origin: 'user',
      nullable: false,
      reference: 'holding',
    },
    date: { column: 'date', kind: 'date', origin: 'user', nullable: false },
    kind: { column: 'kind', kind: 'enum', origin: 'user', nullable: false, values: tradeKinds },
    quantity: { column: 'quantity', kind: 'decimal', origin: 'user', nullable: true },
    price: { column: 'price', kind: 'decimal', origin: 'user', nullable: true },
    amount: { column: 'amount', kind: 'decimal', origin: 'user', nullable: true },
    ratio: { column: 'ratio', kind: 'decimal', origin: 'user', nullable: true },
    averageCost: { column: 'average_cost', kind: 'decimal', origin: 'user', nullable: true },
  },
  order: { default: { sort: 'date', direction: 'asc' }, sortable: { date: 'date' } },
  filters: { holdingId: { field: 'holdingId', operator: 'eq' } },
  limits: { defaultPageSize: 100, maxPageSize: 500 },
  rules: [],
};
