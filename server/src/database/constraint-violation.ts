import { QueryFailedError } from 'typeorm';

export type ConstraintKind = 'unique' | 'foreign-key' | 'check' | 'not-null';

const kindByCode: ReadonlyMap<string, ConstraintKind> = new Map<string, ConstraintKind>([
  ['SQLITE_CONSTRAINT_UNIQUE', 'unique'],
  ['SQLITE_CONSTRAINT_PRIMARYKEY', 'unique'],
  ['SQLITE_CONSTRAINT_FOREIGNKEY', 'foreign-key'],
  ['SQLITE_CONSTRAINT_CHECK', 'check'],
  ['SQLITE_CONSTRAINT_NOTNULL', 'not-null'],
]);

const restrictCode = 'SQLITE_CONSTRAINT_TRIGGER';
const foreignKeyMessage = 'FOREIGN KEY constraint failed';

export class ConstraintViolation extends Error {
  override readonly name = 'ConstraintViolation';
  readonly kind: ConstraintKind;
  readonly constraint: string | null;

  constructor({
    kind,
    constraint,
    cause,
  }: {
    kind: ConstraintKind;
    constraint: string | null;
    cause: unknown;
  }) {
    super(`${kind} constraint violated${constraint === null ? '' : `: ${constraint}`}`, { cause });
    this.kind = kind;
    this.constraint = constraint;
  }
}

function readField(value: unknown, key: string): unknown {
  return typeof value === 'object' && value !== null && key in value
    ? Object.getOwnPropertyDescriptor(value, key)?.value
    : undefined;
}

function constraintName(message: unknown): string | null {
  if (typeof message !== 'string') {
    return null;
  }
  const separator = message.indexOf(': ');
  return separator === -1 ? null : message.slice(separator + 2);
}

function kindOf({
  code,
  message,
}: {
  code: unknown;
  message: unknown;
}): ConstraintKind | undefined {
  if (typeof code !== 'string') {
    return undefined;
  }
  if (code === restrictCode) {
    return typeof message === 'string' && message.startsWith(foreignKeyMessage)
      ? 'foreign-key'
      : undefined;
  }
  return kindByCode.get(code);
}

export function translateDriverError(error: unknown): unknown {
  if (!(error instanceof QueryFailedError)) {
    return error;
  }
  const driverError: unknown = error.driverError;
  const message = readField(driverError, 'message');
  const kind = kindOf({ code: readField(driverError, 'code'), message });
  if (kind === undefined) {
    return error;
  }
  return new ConstraintViolation({ kind, constraint: constraintName(message), cause: error });
}
