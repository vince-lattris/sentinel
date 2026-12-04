import { Injectable } from '@nestjs/common';
import { ConstraintViolation, Database } from '../database/index.js';
import { AppError } from '../platform/app-error.js';
import type { RowReader } from '../platform/row-reader.js';
import { readRows } from '../platform/row-reader.js';
import { impactTags } from '../records/index.js';
import { ruleErrors } from './errors.js';
import type { Rule, RuleInput } from './types.js';
import { matchModes } from './types.js';

const columns =
  'id, category_id AS categoryId, pattern, match_mode AS matchMode, impact_tag AS impactTag, tax_related AS taxRelated, note';

function toRule(row: RowReader): Rule {
  return {
    id: row.integer('id'),
    categoryId: row.integer('categoryId'),
    pattern: row.text('pattern'),
    match: row.oneOf('matchMode', matchModes),
    impactTag: row.oneOf('impactTag', impactTags),
    taxRelated: row.boolean('taxRelated'),
    note: row.textOrNull('note'),
  };
}

function values(input: RuleInput): (string | number | null)[] {
  return [
    input.categoryId,
    input.pattern,
    input.match,
    input.impactTag,
    input.taxRelated ? 1 : 0,
    input.note,
  ];
}

@Injectable()
export class RulesRepository {
  readonly #database: Database;

  constructor(database: Database) {
    this.#database = database;
  }

  async list(): Promise<Rule[]> {
    const rows = await this.#database.query(`SELECT ${columns} FROM rules ORDER BY id`);
    return readRows(rows).map(toRule);
  }

  async find(id: number): Promise<Rule | null> {
    const rows = await this.#database.query(`SELECT ${columns} FROM rules WHERE id = ?`, [id]);
    return readRows(rows).map(toRule)[0] ?? null;
  }

  async insert(input: RuleInput): Promise<Rule> {
    try {
      const rows = await this.#database.query(
        `INSERT INTO rules (category_id, pattern, match_mode, impact_tag, tax_related, note) VALUES (?, ?, ?, ?, ?, ?) RETURNING ${columns}`,
        values(input),
      );
      const [rule] = readRows(rows).map(toRule);
      if (rule === undefined) {
        throw new Error('The insert returned no row');
      }
      return rule;
    } catch (error) {
      throw this.#translate(error);
    }
  }

  async update({ id, input }: { id: number; input: RuleInput }): Promise<Rule | null> {
    try {
      const rows = await this.#database.query(
        `UPDATE rules SET category_id = ?, pattern = ?, match_mode = ?, impact_tag = ?, tax_related = ?, note = ? WHERE id = ? RETURNING ${columns}`,
        [...values(input), id],
      );
      return readRows(rows).map(toRule)[0] ?? null;
    } catch (error) {
      throw this.#translate(error);
    }
  }

  async delete(id: number): Promise<boolean> {
    const rows = await this.#database.query('DELETE FROM rules WHERE id = ? RETURNING id', [id]);
    return readRows(rows).length === 1;
  }

  #translate(error: unknown): unknown {
    if (error instanceof ConstraintViolation && error.kind === 'foreign-key') {
      return new AppError(ruleErrors.categoryUnknown);
    }
    if (error instanceof ConstraintViolation && error.kind === 'unique') {
      return new AppError(ruleErrors.patternTaken);
    }
    return error;
  }
}
