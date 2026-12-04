export class RowShapeError extends Error {
  override readonly name = 'RowShapeError';
}

function readColumn(row: object, name: string): unknown {
  return Object.getOwnPropertyDescriptor(row, name)?.value;
}

function isOneOf<T extends string>(values: readonly T[], value: unknown): value is T {
  return typeof value === 'string' && values.some((allowed) => allowed === value);
}

export class RowReader {
  readonly #row: object;

  constructor(row: object) {
    this.#row = row;
  }

  text(name: string): string {
    const value = readColumn(this.#row, name);
    if (typeof value !== 'string') {
      throw new RowShapeError(`${name} is not text`);
    }
    return value;
  }

  textOrNull(name: string): string | null {
    return readColumn(this.#row, name) === null ? null : this.text(name);
  }

  integer(name: string): number {
    const value = readColumn(this.#row, name);
    if (typeof value !== 'number' || !Number.isSafeInteger(value)) {
      throw new RowShapeError(`${name} is not a whole number`);
    }
    return value;
  }

  integerOrNull(name: string): number | null {
    return readColumn(this.#row, name) === null ? null : this.integer(name);
  }

  boolean(name: string): boolean {
    const value = readColumn(this.#row, name);
    if (value !== 0 && value !== 1) {
      throw new RowShapeError(`${name} is not 0 or 1`);
    }
    return value === 1;
  }

  oneOf<T extends string>(name: string, values: readonly T[]): T {
    const value = readColumn(this.#row, name);
    if (!isOneOf(values, value)) {
      throw new RowShapeError(`${name} is not one of ${values.join(', ')}`);
    }
    return value;
  }

  oneOfOrNull<T extends string>(name: string, values: readonly T[]): T | null {
    return readColumn(this.#row, name) === null ? null : this.oneOf(name, values);
  }
}

export function readRows(result: unknown): RowReader[] {
  if (!Array.isArray(result)) {
    throw new RowShapeError('the database did not return rows');
  }
  return result.map((item: unknown) => {
    if (typeof item !== 'object' || item === null) {
      throw new RowShapeError('the database returned a row that is not an object');
    }
    return new RowReader(item);
  });
}
