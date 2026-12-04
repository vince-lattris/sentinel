import { Injectable } from '@nestjs/common';
import { ConstraintViolation, Database } from '../database/index.js';
import { AppError } from '../platform/app-error.js';
import type { RowReader } from '../platform/row-reader.js';
import { readRows } from '../platform/row-reader.js';
import { accountDefinition, transactionDefinition } from './definitions/index.js';
import type { ListQuery, RecordDefinition, Values } from './engine/definition.js';
import type { Statement } from './engine/sql.js';
import {
  referenceFieldsIn,
  selectAll,
  selectByIds,
  selectBySourceKeys,
  selectPage,
  updateByIds,
  insertIfNew,
  updateBySource,
} from './engine/sql.js';
import { recordErrors } from './errors.js';
import type {
  Account,
  Categorisation,
  MatchCandidate,
  MerchantGroup,
  MerchantSort,
  Transaction,
} from './types.js';
import { impactTags, recurringFrequencies } from './types.js';

const idChunkSize = 500;

function toAccount(row: RowReader): Account {
  const from = row.textOrNull('syncedFrom');
  const to = row.textOrNull('syncedTo');
  return {
    id: row.integer('id'),
    sourceId: row.text('sourceId'),
    name: row.text('name'),
    institution: row.text('institution'),
    currency: row.text('currency'),
    type: row.textOrNull('type'),
    accountNumber: row.textOrNull('accountNumber'),
    nickname: row.textOrNull('nickname'),
    balanceCents: row.integerOrNull('balanceCents'),
    syncedRange: from === null || to === null ? null : { from, to },
    lastSyncedAt: row.textOrNull('lastSyncedAt'),
  };
}

function toTransaction(row: RowReader): Transaction {
  return {
    id: row.integer('id'),
    sourceId: row.text('sourceId'),
    accountId: row.integer('accountId'),
    date: row.text('date'),
    description: row.text('description'),
    merchantName: row.textOrNull('merchantName'),
    amountCents: row.integer('amountCents'),
    currency: row.text('currency'),
    redbarkCategory: row.textOrNull('redbarkCategory'),
    categoryId: row.integerOrNull('categoryId'),
    impactTag: row.oneOfOrNull('impactTag', impactTags),
    taxRelated: row.boolean('taxRelated'),
    note: row.textOrNull('note'),
    recurringFrequency: row.oneOfOrNull('recurringFrequency', recurringFrequencies),
  };
}

function toMerchantGroup(row: RowReader): MerchantGroup {
  return {
    merchantName: row.textOrNull('merchantName'),
    currency: row.text('currency'),
    count: row.integer('count'),
    spendCents: row.integer('spendCents'),
  };
}

function chunks<T>(items: readonly T[]): T[][] {
  const result: T[][] = [];
  for (let start = 0; start < items.length; start += idChunkSize) {
    result.push(items.slice(start, start + idChunkSize));
  }
  return result;
}

const merchantOrder: Readonly<Record<MerchantSort, string>> = {
  count: 'count DESC, spendCents DESC',
  spend: 'spendCents DESC, count DESC',
};

@Injectable()
export class RecordsRepository {
  readonly #database: Database;

  constructor(database: Database) {
    this.#database = database;
  }

  transaction<T>(work: (repository: RecordsRepository) => Promise<T>): Promise<T> {
    return this.#database.transaction((database) => work(new RecordsRepository(database)));
  }

  async listAccounts({
    query,
    page,
    pageSize,
  }: {
    query: ListQuery;
    page: number;
    pageSize: number;
  }): Promise<{ items: Account[]; total: number }> {
    return this.#page({ definition: accountDefinition, query, page, pageSize, map: toAccount });
  }

  async allAccounts(query: ListQuery): Promise<Account[]> {
    return this.#read(selectAll(accountDefinition, query), toAccount);
  }

  async accountsByIds(ids: readonly number[]): Promise<Account[]> {
    return this.#read(selectByIds(accountDefinition, ids), toAccount);
  }

  async accountsBySourceKeys(keys: readonly string[]): Promise<Account[]> {
    return keys.length === 0
      ? []
      : this.#read(selectBySourceKeys(accountDefinition, keys), toAccount);
  }

  async listTransactions({
    query,
    page,
    pageSize,
  }: {
    query: ListQuery;
    page: number;
    pageSize: number;
  }): Promise<{ items: Transaction[]; total: number }> {
    return this.#page({
      definition: transactionDefinition,
      query,
      page,
      pageSize,
      map: toTransaction,
    });
  }

  async allTransactions(query: ListQuery): Promise<Transaction[]> {
    return this.#read(selectAll(transactionDefinition, query), toTransaction);
  }

  async transactionsByIds(ids: readonly number[]): Promise<Transaction[]> {
    const found: Transaction[] = [];
    for (const chunk of chunks(ids)) {
      found.push(...(await this.#read(selectByIds(transactionDefinition, chunk), toTransaction)));
    }
    return found;
  }

  async transactionSourceKeys(keys: readonly string[]): Promise<Set<string>> {
    const found = new Set<string>();
    for (const chunk of chunks(keys)) {
      const rows = await this.#read(selectBySourceKeys(transactionDefinition, chunk), (row) =>
        row.text('sourceId'),
      );
      for (const key of rows) {
        found.add(key);
      }
    }
    return found;
  }

  async patchTransactions({
    ids,
    patch,
  }: {
    ids: readonly number[];
    patch: Values;
  }): Promise<number[]> {
    const updated: number[] = [];
    try {
      for (const chunk of chunks(ids)) {
        const statement = updateByIds({ definition: transactionDefinition, ids: chunk, patch });
        updated.push(...(await this.#ids(statement)));
      }
    } catch (error) {
      throw this.#translateReference({ error, definition: transactionDefinition, patch });
    }
    return updated;
  }

  async applyCategorisation({
    ids,
    categorisation,
  }: {
    ids: readonly number[];
    categorisation: Categorisation;
  }): Promise<number> {
    let applied = 0;
    for (const chunk of chunks(ids)) {
      const rows = await this.#database.query(
        `UPDATE transactions SET category_id = ?, impact_tag = ?, tax_related = ?, note = COALESCE(note, ?) WHERE id IN (${chunk.map(() => '?').join(', ')}) RETURNING id`,
        [
          categorisation.categoryId,
          categorisation.impactTag,
          categorisation.taxRelated ? 1 : 0,
          categorisation.note,
          ...chunk,
        ],
      );
      applied += readRows(rows).length;
    }
    return applied;
  }

  async upsert({
    definition,
    values,
  }: {
    definition: RecordDefinition;
    values: Values;
  }): Promise<{ id: number; created: boolean }> {
    const inserted = await this.#ids(insertIfNew(definition, values));
    const [insertedId] = inserted;
    if (insertedId !== undefined) {
      return { id: insertedId, created: true };
    }
    const [updatedId] = await this.#ids(updateBySource(definition, values));
    if (updatedId === undefined) {
      throw new Error(`${definition.name} neither inserted nor updated`);
    }
    return { id: updatedId, created: false };
  }

  async matchCandidates(): Promise<MatchCandidate[]> {
    const rows = await this.#database.query(
      'SELECT id, description FROM transactions ORDER BY date DESC, id DESC',
    );
    return readRows(rows).map((row) => ({
      id: row.integer('id'),
      description: row.text('description'),
    }));
  }

  async uncategorisedMerchants({
    sort,
    page,
    pageSize,
  }: {
    sort: MerchantSort;
    page: number;
    pageSize: number;
  }): Promise<{ items: MerchantGroup[]; total: number }> {
    const grouped = 'FROM transactions WHERE category_id IS NULL GROUP BY merchant_name, currency';
    const rows = await this.#database.query(
      `SELECT merchant_name AS merchantName, currency, COUNT(*) AS count, SUM(CASE WHEN amount_cents < 0 THEN -amount_cents ELSE 0 END) AS spendCents ${grouped} ORDER BY ${merchantOrder[sort]}, merchant_name COLLATE NOCASE, currency LIMIT ? OFFSET ?`,
      [pageSize, (page - 1) * pageSize],
    );
    const counted = await this.#database.query(
      `SELECT COUNT(*) AS total FROM (SELECT 1 ${grouped})`,
    );
    const [total] = readRows(counted).map((row) => row.integer('total'));
    if (total === undefined) {
      throw new Error('The count returned no row');
    }
    return { items: readRows(rows).map(toMerchantGroup), total };
  }

  async #page<T>({
    definition,
    query,
    page,
    pageSize,
    map,
  }: {
    definition: RecordDefinition;
    query: ListQuery;
    page: number;
    pageSize: number;
    map: (row: RowReader) => T;
  }): Promise<{ items: T[]; total: number }> {
    const statements = selectPage({ definition, query, page, pageSize });
    const items = await this.#read(statements.rows, map);
    const counted = await this.#database.query(statements.count.sql, statements.count.parameters);
    const [total] = readRows(counted).map((row) => row.integer('total'));
    if (total === undefined) {
      throw new Error('The count returned no row');
    }
    return { items, total };
  }

  async #read<T>(statement: Statement, map: (row: RowReader) => T): Promise<T[]> {
    const rows = await this.#database.query(statement.sql, statement.parameters);
    return readRows(rows).map(map);
  }

  async #ids(statement: Statement): Promise<number[]> {
    const rows = await this.#database.query(statement.sql, statement.parameters);
    return readRows(rows).map((row) => row.integer('id'));
  }

  #translateReference({
    error,
    definition,
    patch,
  }: {
    error: unknown;
    definition: RecordDefinition;
    patch: Values;
  }): unknown {
    if (error instanceof ConstraintViolation && error.kind === 'foreign-key') {
      const fields = referenceFieldsIn(definition, patch);
      return new AppError(recordErrors.referenceUnknown, { fields });
    }
    return error;
  }
}
