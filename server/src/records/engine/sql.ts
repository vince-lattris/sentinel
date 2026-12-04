import { AppError } from '../../platform/app-error.js';
import { isDecimal } from '../../platform/decimal.js';
import { recordErrors } from '../errors.js';
import type {
  FieldDefinition,
  FieldValue,
  FilterValues,
  ListQuery,
  RecordDefinition,
  Values,
} from './definition.js';

export type SqlValue = string | number | null;

export interface Statement {
  readonly sql: string;
  readonly parameters: readonly SqlValue[];
}

export class DefinitionUseError extends Error {
  override readonly name = 'DefinitionUseError';
}

function sqlValue(value: FieldValue): SqlValue {
  if (typeof value === 'boolean') {
    return value ? 1 : 0;
  }
  return value;
}

function fieldOf(definition: RecordDefinition, name: string): FieldDefinition {
  const field = definition.fields[name];
  if (field === undefined) {
    throw new DefinitionUseError(`${definition.name} has no field ${name}`);
  }
  return field;
}

function sourceKeyOf(definition: RecordDefinition): string {
  if (definition.sourceKey === undefined) {
    throw new DefinitionUseError(`${definition.name} has no source key`);
  }
  return definition.sourceKey;
}

function placeholders(count: number): string {
  if (count < 1) {
    throw new DefinitionUseError('A list of values needs at least one value');
  }
  return Array.from({ length: count }, () => '?').join(', ');
}

function columnList(definition: RecordDefinition): string {
  return Object.entries(definition.fields)
    .map(([name, field]) => `${field.column} AS "${name}"`)
    .join(', ');
}

function whereClause(
  definition: RecordDefinition,
  filters: FilterValues,
): { sql: string; parameters: SqlValue[] } {
  const conditions: string[] = [];
  const parameters: SqlValue[] = [];
  for (const [name, value] of Object.entries(filters)) {
    if (value === undefined) {
      continue;
    }
    const filter = definition.filters[name];
    if (filter === undefined) {
      throw new DefinitionUseError(`${definition.name} has no filter ${name}`);
    }
    const column = fieldOf(definition, filter.field).column;
    switch (filter.operator) {
      case 'eq':
        conditions.push(`${column} = ?`);
        parameters.push(sqlValue(value));
        break;
      case 'gte':
        conditions.push(`${column} >= ?`);
        parameters.push(sqlValue(value));
        break;
      case 'lte':
        conditions.push(`${column} <= ?`);
        parameters.push(sqlValue(value));
        break;
      case 'contains':
        conditions.push(`instr(lower(${column}), lower(?)) > 0`);
        parameters.push(sqlValue(value));
        break;
      case 'present':
        conditions.push(value === true ? `${column} IS NOT NULL` : `${column} IS NULL`);
        break;
    }
  }
  return {
    sql: conditions.length === 0 ? '' : ` WHERE ${conditions.join(' AND ')}`,
    parameters,
  };
}

function orderClause(definition: RecordDefinition, query: ListQuery): string {
  const field = definition.order.sortable[query.sort];
  if (field === undefined) {
    throw new DefinitionUseError(`${definition.name} cannot sort by ${query.sort}`);
  }
  const direction = query.direction === 'asc' ? 'ASC' : 'DESC';
  const identity = fieldOf(definition, definition.identity).column;
  return ` ORDER BY ${fieldOf(definition, field).column} ${direction}, ${identity} ${direction}`;
}

export function selectPage({
  definition,
  query,
  page,
  pageSize,
}: {
  definition: RecordDefinition;
  query: ListQuery;
  page: number;
  pageSize: number;
}): { rows: Statement; count: Statement } {
  const where = whereClause(definition, query.filters);
  return {
    rows: {
      sql: `SELECT ${columnList(definition)} FROM ${definition.table}${where.sql}${orderClause(definition, query)} LIMIT ? OFFSET ?`,
      parameters: [...where.parameters, pageSize, (page - 1) * pageSize],
    },
    count: {
      sql: `SELECT COUNT(*) AS total FROM ${definition.table}${where.sql}`,
      parameters: where.parameters,
    },
  };
}

export function selectAll(definition: RecordDefinition, query: ListQuery): Statement {
  const where = whereClause(definition, query.filters);
  return {
    sql: `SELECT ${columnList(definition)} FROM ${definition.table}${where.sql}${orderClause(definition, query)}`,
    parameters: where.parameters,
  };
}

export function selectByIds(definition: RecordDefinition, ids: readonly number[]): Statement {
  const identity = fieldOf(definition, definition.identity).column;
  return {
    sql: `SELECT ${columnList(definition)} FROM ${definition.table} WHERE ${identity} IN (${placeholders(ids.length)})`,
    parameters: ids,
  };
}

export function selectBySourceKeys(
  definition: RecordDefinition,
  keys: readonly string[],
): Statement {
  const source = fieldOf(definition, sourceKeyOf(definition)).column;
  return {
    sql: `SELECT ${columnList(definition)} FROM ${definition.table} WHERE ${source} IN (${placeholders(keys.length)})`,
    parameters: keys,
  };
}

export function checkRules(definition: RecordDefinition, values: Values): void {
  for (const rule of definition.rules) {
    const problem = rule(values);
    if (problem !== null) {
      throw new AppError(recordErrors.ruleBroken, { record: definition.name, problem });
    }
  }
}

function writable(
  definition: RecordDefinition,
  values: Values,
): [string, FieldDefinition, SqlValue][] {
  return Object.entries(values).map(([name, value]) => {
    const field = fieldOf(definition, name);
    if (field.origin === 'identity') {
      throw new DefinitionUseError(
        `${definition.name}.${name} is the identity and is never written`,
      );
    }
    if (field.kind === 'decimal' && !isDecimal(value) && !(field.nullable && value === null)) {
      throw new DefinitionUseError(
        `${definition.name}.${name} needs decimal text with up to eight places`,
      );
    }
    return [name, field, sqlValue(value)];
  });
}

function insertStatement(
  definition: RecordDefinition,
  values: Values,
  conflict: string,
): Statement {
  checkRules(definition, values);
  const entries = writable(definition, values);
  const identity = fieldOf(definition, definition.identity).column;
  return {
    sql: `INSERT INTO ${definition.table} (${entries.map(([, field]) => field.column).join(', ')}) VALUES (${placeholders(entries.length)})${conflict} RETURNING ${identity} AS "id"`,
    parameters: entries.map(([, , value]) => value),
  };
}

export function insertRecord(definition: RecordDefinition, values: Values): Statement {
  if (definition.sourceKey !== undefined) {
    throw new DefinitionUseError(`${definition.name} needs an upsert by source key`);
  }
  return insertStatement(definition, values, '');
}

export function insertIfNew(definition: RecordDefinition, values: Values): Statement {
  const key = sourceKeyOf(definition);
  const source = fieldOf(definition, key).column;
  if (!(key in values)) {
    throw new DefinitionUseError(`${definition.name} needs its source key to insert`);
  }
  return insertStatement(definition, values, ` ON CONFLICT (${source}) DO NOTHING`);
}

export function updateBySource(definition: RecordDefinition, values: Values): Statement {
  const key = sourceKeyOf(definition);
  const source = fieldOf(definition, key).column;
  const sourceValue = values[key];
  if (sourceValue === undefined) {
    throw new DefinitionUseError(`${definition.name} needs its source key to update`);
  }
  const identity = fieldOf(definition, definition.identity).column;
  const entries = writable(definition, values).filter(
    ([name, field]) => field.origin === 'source' && name !== key,
  );
  return {
    sql: `UPDATE ${definition.table} SET ${entries.map(([, field]) => `${field.column} = ?`).join(', ')} WHERE ${source} = ? RETURNING ${identity} AS "id"`,
    parameters: [...entries.map(([, , value]) => value), sqlValue(sourceValue)],
  };
}

export function deleteById(definition: RecordDefinition, id: number): Statement {
  const identity = fieldOf(definition, definition.identity).column;
  return {
    sql: `DELETE FROM ${definition.table} WHERE ${identity} = ? RETURNING ${identity} AS "id"`,
    parameters: [id],
  };
}

export function updateByIds({
  definition,
  ids,
  patch,
}: {
  definition: RecordDefinition;
  ids: readonly number[];
  patch: Values;
}): Statement {
  checkRules(definition, patch);
  const entries = writable(definition, patch);
  if (entries.length === 0 || entries.some(([, field]) => field.origin !== 'user')) {
    throw new DefinitionUseError(`${definition.name}: only user-set fields are edited by id`);
  }
  const identity = fieldOf(definition, definition.identity).column;
  return {
    sql: `UPDATE ${definition.table} SET ${entries.map(([, field]) => `${field.column} = ?`).join(', ')} WHERE ${identity} IN (${placeholders(ids.length)}) RETURNING ${identity} AS "id"`,
    parameters: [...entries.map(([, , value]) => value), ...ids],
  };
}

export function referenceFieldsIn(definition: RecordDefinition, values: Values): string[] {
  return Object.keys(values).filter((name) => fieldOf(definition, name).reference !== undefined);
}
