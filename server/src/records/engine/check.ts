import { pageSizeCap } from '../../platform/page.js';
import type { FieldDefinition, FilterDefinition, RecordDefinition } from './definition.js';

export class DefinitionError extends Error {
  override readonly name = 'DefinitionError';
}

const recordName = /^[a-z][a-z-]*$/;
const tableName = /^[a-z][a-z_]*$/;
const fieldName = /^[a-z][A-Za-z0-9]*$/;
const columnName = /^[a-z][a-z0-9_]*$/;

const comparableKinds: ReadonlySet<string> = new Set(['date', 'instant', 'integer', 'cents']);

function fieldProblems({
  record,
  name,
  field,
}: {
  record: string;
  name: string;
  field: FieldDefinition;
}): string[] {
  const where = `${record}.${name}`;
  const problems: string[] = [];
  if (!fieldName.test(name)) {
    problems.push(`${where}: a field name is camelCase letters and digits`);
  }
  if (!columnName.test(field.column)) {
    problems.push(`${where}: the column ${field.column} is not lowercase snake_case`);
  }
  if (field.kind === 'enum' && (field.values === undefined || field.values.length === 0)) {
    problems.push(`${where}: an enum field lists its values`);
  }
  if (field.kind !== 'enum' && field.values !== undefined) {
    problems.push(`${where}: only an enum field lists values`);
  }
  if ((field.kind === 'id') !== (field.origin === 'identity')) {
    problems.push(`${where}: the identity field is the one field of kind id, and no other is`);
  }
  if (field.origin === 'identity' && field.nullable) {
    problems.push(`${where}: the identity cannot be null`);
  }
  return problems;
}

function filterProblems({
  definition,
  name,
  filter,
}: {
  definition: RecordDefinition;
  name: string;
  filter: FilterDefinition;
}): string[] {
  const where = `${definition.name} filter ${name}`;
  const field = definition.fields[filter.field];
  if (field === undefined) {
    return [`${where}: ${filter.field} is not a field`];
  }
  if (
    (filter.operator === 'gte' || filter.operator === 'lte') &&
    !comparableKinds.has(field.kind)
  ) {
    return [`${where}: ${filter.operator} needs a date, instant, integer or cents field`];
  }
  if (filter.operator === 'contains' && field.kind !== 'text') {
    return [`${where}: contains needs a text field`];
  }
  if (filter.operator === 'present' && !field.nullable) {
    return [`${where}: present needs a field that can be null`];
  }
  return [];
}

function orderProblems(definition: RecordDefinition): string[] {
  const problems: string[] = [];
  for (const [key, field] of Object.entries(definition.order.sortable)) {
    if (definition.fields[field] === undefined) {
      problems.push(`${definition.name} sort ${key}: ${field} is not a field`);
    } else if (definition.fields[field]?.kind === 'decimal') {
      problems.push(`${definition.name} sort ${key}: decimal text has no numeric SQL order`);
    }
  }
  if (definition.order.sortable[definition.order.default.sort] === undefined) {
    problems.push(`${definition.name}: the default sort is not one of its sort keys`);
  }
  return problems;
}

function limitProblems(definition: RecordDefinition): string[] {
  const { defaultPageSize, maxPageSize } = definition.limits;
  const valid =
    Number.isInteger(defaultPageSize) &&
    Number.isInteger(maxPageSize) &&
    defaultPageSize >= 1 &&
    defaultPageSize <= maxPageSize &&
    maxPageSize <= pageSizeCap;
  return valid ? [] : [`${definition.name}: page sizes run 1 <= default <= max <= ${pageSizeCap}`];
}

function identityProblems(definition: RecordDefinition): string[] {
  const identity = definition.fields[definition.identity];
  const source =
    definition.sourceKey === undefined ? undefined : definition.fields[definition.sourceKey];
  const problems: string[] = [];
  if (identity === undefined || identity.kind !== 'id') {
    problems.push(`${definition.name}: the identity is not a field of kind id`);
  }
  if (
    definition.sourceKey !== undefined &&
    (source === undefined ||
      source.kind !== 'text' ||
      source.nullable ||
      source.origin !== 'source')
  ) {
    problems.push(
      `${definition.name}: the source key is not a required text field from the source`,
    );
  }
  return problems;
}

function definitionProblems(definition: RecordDefinition): string[] {
  const columns = Object.values(definition.fields).map((field) => field.column);
  return [
    ...(recordName.test(definition.name) ? [] : [`${definition.name}: not a lowercase name`]),
    ...(tableName.test(definition.table) ? [] : [`${definition.name}: bad table name`]),
    ...(new Set(columns).size === columns.length
      ? []
      : [`${definition.name}: two fields share a column`]),
    ...Object.entries(definition.fields).flatMap(([name, field]) =>
      fieldProblems({ record: definition.name, name, field }),
    ),
    ...identityProblems(definition),
    ...orderProblems(definition),
    ...limitProblems(definition),
    ...Object.entries(definition.filters).flatMap(([name, filter]) =>
      filterProblems({ definition, name, filter }),
    ),
  ];
}

export function checkDefinitions(definitions: readonly RecordDefinition[]): void {
  const names = definitions.map((definition) => definition.name);
  const tables = definitions.map((definition) => definition.table);
  const problems = [
    ...(new Set(names).size === names.length ? [] : ['two definitions share a name']),
    ...(new Set(tables).size === tables.length ? [] : ['two definitions share a table']),
    ...definitions.flatMap(definitionProblems),
  ];
  if (problems.length > 0) {
    throw new DefinitionError(`Record definitions are broken:\n${problems.join('\n')}`);
  }
}
