import type { RecordDefinition, RecordRule } from '../engine/definition.js';
import { impactTags, recurringFrequencies } from '../types.js';

function isSet(value: string | number | boolean | null | undefined): boolean {
  return value !== undefined && value !== null;
}

const categorisedNeedsImpactTag: RecordRule = (values) =>
  isSet(values.categoryId) && !isSet(values.impactTag)
    ? 'A categorised transaction carries an impact tag.'
    : null;

export const transactionDefinition: RecordDefinition = {
  name: 'transaction',
  table: 'transactions',
  identity: 'id',
  sourceKey: 'sourceId',
  fields: {
    id: { column: 'id', kind: 'id', origin: 'identity', nullable: false },
    sourceId: { column: 'source_id', kind: 'text', origin: 'source', nullable: false },
    accountId: {
      column: 'account_id',
      kind: 'integer',
      origin: 'source',
      nullable: false,
      reference: 'account',
    },
    date: { column: 'date', kind: 'date', origin: 'source', nullable: false },
    description: { column: 'description', kind: 'text', origin: 'source', nullable: false },
    merchantName: { column: 'merchant_name', kind: 'text', origin: 'source', nullable: true },
    amountCents: { column: 'amount_cents', kind: 'cents', origin: 'source', nullable: false },
    currency: { column: 'currency', kind: 'text', origin: 'source', nullable: false },
    redbarkCategory: {
      column: 'redbark_category',
      kind: 'text',
      origin: 'source',
      nullable: true,
    },
    categoryId: {
      column: 'category_id',
      kind: 'integer',
      origin: 'user',
      nullable: true,
      reference: 'category',
    },
    impactTag: {
      column: 'impact_tag',
      kind: 'enum',
      origin: 'user',
      nullable: true,
      values: impactTags,
    },
    taxRelated: { column: 'tax_related', kind: 'boolean', origin: 'user', nullable: false },
    note: { column: 'note', kind: 'text', origin: 'user', nullable: true },
    recurringFrequency: {
      column: 'recurring_frequency',
      kind: 'enum',
      origin: 'user',
      nullable: true,
      values: recurringFrequencies,
    },
  },
  order: {
    default: { sort: 'date', direction: 'desc' },
    sortable: { date: 'date', amount: 'amountCents' },
  },
  filters: {
    from: { field: 'date', operator: 'gte' },
    to: { field: 'date', operator: 'lte' },
    accountId: { field: 'accountId', operator: 'eq' },
    search: { field: 'description', operator: 'contains' },
    impactTag: { field: 'impactTag', operator: 'eq' },
    categorised: { field: 'categoryId', operator: 'present' },
    categoryId: { field: 'categoryId', operator: 'eq' },
    taxRelated: { field: 'taxRelated', operator: 'eq' },
  },
  limits: { defaultPageSize: 50, maxPageSize: 500 },
  rules: [categorisedNeedsImpactTag],
};
