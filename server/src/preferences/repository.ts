import { Injectable } from '@nestjs/common';
import { Database } from '../database/index.js';
import { readRows } from '../platform/row-reader.js';
import type { RowReader } from '../platform/row-reader.js';
import type { Preferences } from './types.js';

const columns = 'redbark_categories AS redbarkCategories';

function toPreferences(row: RowReader): Preferences {
  return { redbarkCategories: row.boolean('redbarkCategories') };
}

@Injectable()
export class PreferencesRepository {
  readonly #database: Database;

  constructor(database: Database) {
    this.#database = database;
  }

  async read(): Promise<Preferences> {
    return this.#only(
      await this.#database.query(`SELECT ${columns} FROM preferences WHERE id = 1`),
    );
  }

  async write(preferences: Preferences): Promise<Preferences> {
    return this.#only(
      await this.#database.query(
        `UPDATE preferences SET redbark_categories = ? WHERE id = 1 RETURNING ${columns}`,
        [preferences.redbarkCategories ? 1 : 0],
      ),
    );
  }

  #only(rows: unknown): Preferences {
    const [row] = readRows(rows).map(toPreferences);
    if (row === undefined) {
      throw new Error('The preferences row is missing');
    }
    return row;
  }
}
