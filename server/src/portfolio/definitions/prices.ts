import type { RecordDefinition } from '../../records/index.js';

export const priceDefinition: RecordDefinition = {
  name: 'price',
  table: 'prices',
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
    close: { column: 'close', kind: 'decimal', origin: 'user', nullable: false },
    currency: { column: 'currency', kind: 'text', origin: 'user', nullable: false },
  },
  order: { default: { sort: 'date', direction: 'asc' }, sortable: { date: 'date' } },
  filters: {
    holdingId: { field: 'holdingId', operator: 'eq' },
    from: { field: 'date', operator: 'gte' },
    to: { field: 'date', operator: 'lte' },
  },
  limits: { defaultPageSize: 100, maxPageSize: 500 },
  rules: [],
};
