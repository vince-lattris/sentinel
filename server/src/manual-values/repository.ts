import { Injectable } from '@nestjs/common';
import { Database } from '../database/index.js';
import { readRows } from '../platform/row-reader.js';
import type { RowReader } from '../platform/row-reader.js';
import type { ManualValue, ManualValueInput } from './types.js';
import { manualValueKinds } from './types.js';

const columns = 'id, name, kind, value, currency, valued_on AS valuedOn, note';

function toManualValue(row: RowReader): ManualValue {
  return {
    id: row.integer('id'),
    name: row.text('name'),
    kind: row.oneOf('kind', manualValueKinds),
    value: row.text('value'),
    currency: row.text('currency'),
    valuedOn: row.text('valuedOn'),
    note: row.textOrNull('note'),
  };
}

function parameters(input: ManualValueInput): (string | null)[] {
  return [input.name, input.kind, input.value, input.currency, input.valuedOn, input.note];
}

@Injectable()
export class ManualValuesRepository {
  readonly #database: Database;

  constructor(database: Database) {
    this.#database = database;
  }

  async list(): Promise<ManualValue[]> {
    const rows = await this.#database.query(
      `SELECT ${columns} FROM manual_values ORDER BY kind, name COLLATE NOCASE, id`,
    );
    return readRows(rows).map(toManualValue);
  }

  async find(id: number): Promise<ManualValue | null> {
    const rows = await this.#database.query(`SELECT ${columns} FROM manual_values WHERE id = ?`, [
      id,
    ]);
    return readRows(rows).map(toManualValue)[0] ?? null;
  }

  async insert(input: ManualValueInput): Promise<ManualValue> {
    const rows = await this.#database.query(
      `INSERT INTO manual_values (name, kind, value, currency, valued_on, note) VALUES (?, ?, ?, ?, ?, ?) RETURNING ${columns}`,
      parameters(input),
    );
    const [row] = readRows(rows).map(toManualValue);
    if (row === undefined) {
      throw new Error('The insert returned no row');
    }
    return row;
  }

  async update({
    id,
    input,
  }: {
    id: number;
    input: ManualValueInput;
  }): Promise<ManualValue | null> {
    const rows = await this.#database.query(
      `UPDATE manual_values SET name = ?, kind = ?, value = ?, currency = ?, valued_on = ?, note = ? WHERE id = ? RETURNING ${columns}`,
      [...parameters(input), id],
    );
    return readRows(rows).map(toManualValue)[0] ?? null;
  }

  async delete(id: number): Promise<boolean> {
    const rows = await this.#database.query('DELETE FROM manual_values WHERE id = ? RETURNING id', [
      id,
    ]);
    return readRows(rows).length === 1;
  }
}
