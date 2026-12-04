import { Injectable } from '@nestjs/common';
import { ConstraintViolation, Database } from '../database/index.js';
import { AppError } from '../platform/app-error.js';
import { readRows } from '../platform/row-reader.js';
import type { RowReader } from '../platform/row-reader.js';
import { categoryErrors } from './errors.js';
import type { Category, CategoryInput } from './types.js';

const columns = 'id, name, colour';

function toCategory(row: RowReader): Category {
  return { id: row.integer('id'), name: row.text('name'), colour: row.text('colour') };
}

@Injectable()
export class CategoriesRepository {
  readonly #database: Database;

  constructor(database: Database) {
    this.#database = database;
  }

  async list(): Promise<Category[]> {
    const rows = await this.#database.query(
      `SELECT ${columns} FROM categories ORDER BY name COLLATE NOCASE, id`,
    );
    return readRows(rows).map(toCategory);
  }

  async insert({ name, colour }: CategoryInput): Promise<Category> {
    try {
      const rows = await this.#database.query(
        `INSERT INTO categories (name, colour) VALUES (?, ?) RETURNING ${columns}`,
        [name, colour],
      );
      return this.#only(rows);
    } catch (error) {
      throw this.#translate(error);
    }
  }

  async update({ id, input }: { id: number; input: CategoryInput }): Promise<Category | null> {
    try {
      const rows = await this.#database.query(
        `UPDATE categories SET name = ?, colour = ? WHERE id = ? RETURNING ${columns}`,
        [input.name, input.colour, id],
      );
      return readRows(rows).map(toCategory)[0] ?? null;
    } catch (error) {
      throw this.#translate(error);
    }
  }

  async delete(id: number): Promise<boolean> {
    try {
      const rows = await this.#database.query('DELETE FROM categories WHERE id = ? RETURNING id', [
        id,
      ]);
      return readRows(rows).length === 1;
    } catch (error) {
      if (error instanceof ConstraintViolation && error.kind === 'foreign-key') {
        throw new AppError(categoryErrors.inUse);
      }
      throw error;
    }
  }

  #only(rows: unknown): Category {
    const [row] = readRows(rows).map(toCategory);
    if (row === undefined) {
      throw new Error('The insert returned no row');
    }
    return row;
  }

  #translate(error: unknown): unknown {
    if (error instanceof ConstraintViolation && error.kind === 'unique') {
      return new AppError(categoryErrors.nameTaken);
    }
    return error;
  }
}
