import type { RecordDefinition } from '../engine/definition.js';

export const accountDefinition: RecordDefinition = {
  name: 'account',
  table: 'accounts',
  identity: 'id',
  sourceKey: 'sourceId',
  fields: {
    id: { column: 'id', kind: 'id', origin: 'identity', nullable: false },
    sourceId: { column: 'source_id', kind: 'text', origin: 'source', nullable: false },
    name: { column: 'name', kind: 'text', origin: 'source', nullable: false },
    institution: { column: 'institution', kind: 'text', origin: 'source', nullable: false },
    currency: { column: 'currency', kind: 'text', origin: 'source', nullable: false },
    type: { column: 'type', kind: 'text', origin: 'source', nullable: true },
    accountNumber: { column: 'account_number', kind: 'text', origin: 'source', nullable: true },
    nickname: { column: 'nickname', kind: 'text', origin: 'source', nullable: true },
    balanceCents: { column: 'balance_cents', kind: 'cents', origin: 'source', nullable: true },
    syncedFrom: { column: 'synced_from', kind: 'date', origin: 'source', nullable: true },
    syncedTo: { column: 'synced_to', kind: 'date', origin: 'source', nullable: true },
    lastSyncedAt: { column: 'last_synced_at', kind: 'instant', origin: 'source', nullable: true },
  },
  order: {
    default: { sort: 'name', direction: 'asc' },
    sortable: { name: 'name' },
  },
  filters: {},
  limits: { defaultPageSize: 100, maxPageSize: 500 },
  rules: [],
};
