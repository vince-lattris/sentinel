import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import BetterSqlite3 from 'better-sqlite3';
import { LogEvent } from '../platform/log-events.js';
import type { Logger } from '../platform/logger.js';
import { safe } from '../platform/logger.js';

const migrationName = /^\d{14}_[a-z0-9_]+\.sql$/;

interface Migration {
  name: string;
  sql: string;
  checksum: string;
}

export class MigrationError extends Error {
  override readonly name = 'MigrationError';
}

function readMigrations(directory: string): Migration[] {
  return readdirSync(directory)
    .toSorted()
    .map((name) => {
      if (!migrationName.test(name)) {
        throw new MigrationError(
          `${name}: every file in ${directory} must be named <14-digit timestamp>_<lowercase_name>.sql`,
        );
      }
      const sql = readFileSync(join(directory, name), 'utf8');
      return { name, sql, checksum: createHash('sha256').update(sql).digest('hex') };
    });
}

function readApplied(connection: BetterSqlite3.Database): Map<string, string> {
  const table = connection
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'schema_migrations'")
    .get();
  if (table === undefined) {
    return new Map();
  }
  const applied = new Map<string, string>();
  for (const row of connection.prepare('SELECT name, checksum FROM schema_migrations').all()) {
    if (
      typeof row !== 'object' ||
      row === null ||
      !('name' in row) ||
      !('checksum' in row) ||
      typeof row.name !== 'string' ||
      typeof row.checksum !== 'string'
    ) {
      throw new MigrationError('schema_migrations holds a row that is not a name and checksum');
    }
    applied.set(row.name, row.checksum);
  }
  return applied;
}

function checkHistory(migrations: Migration[], applied: Map<string, string>): void {
  const known = new Map(migrations.map((migration) => [migration.name, migration]));
  for (const [name, checksum] of applied) {
    const migration = known.get(name);
    if (migration === undefined) {
      throw new MigrationError(`${name}: has run on this database but its file is missing`);
    }
    if (migration.checksum !== checksum) {
      throw new MigrationError(`${name}: has changed since it ran`);
    }
  }
  const latestApplied = [...applied.keys()].toSorted().at(-1);
  for (const migration of migrations) {
    if (
      !applied.has(migration.name) &&
      latestApplied !== undefined &&
      migration.name < latestApplied
    ) {
      throw new MigrationError(
        `${migration.name}: is older than ${latestApplied}, which has already run. Give it a later timestamp.`,
      );
    }
  }
}

function textColumns(rows: readonly unknown[], column: string): string[] {
  return rows.map((row) => {
    const value: unknown =
      typeof row === 'object' && row !== null
        ? Object.getOwnPropertyDescriptor(row, column)?.value
        : undefined;
    if (typeof value !== 'string') {
      throw new MigrationError(`the schema returned a row without ${column}`);
    }
    return value;
  });
}

function checkForeignKeyParents(connection: BetterSqlite3.Database): void {
  const tables = textColumns(
    connection.prepare("SELECT name FROM sqlite_schema WHERE type = 'table'").all(),
    'name',
  );
  const known = new Set(tables.map((table) => table.toLowerCase()));
  const parents = connection.prepare(
    'SELECT DISTINCT "table" AS parent FROM pragma_foreign_key_list(?)',
  );
  for (const table of tables) {
    for (const parent of textColumns(parents.all(table), 'parent')) {
      if (!known.has(parent.toLowerCase())) {
        throw new MigrationError(`leaves ${table} referencing ${parent}, which does not exist`);
      }
    }
  }
}

function apply(connection: BetterSqlite3.Database, migration: Migration): void {
  try {
    connection.transaction(() => {
      connection.exec(migration.sql);
      const violations = connection.prepare('PRAGMA foreign_key_check').all();
      if (violations.length > 0) {
        throw new MigrationError(`leaves ${violations.length} foreign key violation(s)`);
      }
      checkForeignKeyParents(connection);
      connection
        .prepare('INSERT INTO schema_migrations (name, checksum) VALUES (?, ?)')
        .run(migration.name, migration.checksum);
    })();
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new MigrationError(`${migration.name}: ${reason}`, { cause: error });
  }
}

export function applyMigrations({
  databasePath,
  directory,
  logger,
}: {
  databasePath: string;
  directory: string;
  logger: Logger;
}): void {
  const migrations = readMigrations(directory);
  const connection = new BetterSqlite3(databasePath);
  try {
    connection.pragma('foreign_keys = OFF');
    const applied = readApplied(connection);
    checkHistory(migrations, applied);
    for (const migration of migrations) {
      if (!applied.has(migration.name)) {
        apply(connection, migration);
        logger.info(LogEvent.MigrationApplied, { name: safe(migration.name) });
      }
    }
  } finally {
    connection.close();
  }
}
