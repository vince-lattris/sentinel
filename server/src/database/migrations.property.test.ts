import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as gs from '@hegeldev/hegel/generators';
import BetterSqlite3 from 'better-sqlite3';
import { expect, test } from 'vitest';
import { property } from '../../test/support/property.js';
import { describeConfig } from '../platform/config.js';
import { Logger } from '../platform/logger.js';
import { applyMigrations, MigrationError } from './migrations.js';

class QuietLogger extends Logger {
  override info(): void {
    return;
  }
}

const schemaMigrations = '20261203000000_schema_migrations.sql';

const changes = {
  'drop the parent': 'DROP TABLE parents;',
  'rename the parent aside and forget it': `
    PRAGMA legacy_alter_table = ON;
    ALTER TABLE parents RENAME TO parents_old;
    CREATE TABLE parents_new (id INTEGER CONSTRAINT parents_new_pkey PRIMARY KEY) STRICT;
    INSERT INTO parents_new (id) SELECT id FROM parents_old;
    DROP TABLE parents_old;
    PRAGMA legacy_alter_table = OFF;`,
  'rebuild the parent in place': `
    PRAGMA legacy_alter_table = ON;
    ALTER TABLE parents RENAME TO parents_old;
    CREATE TABLE parents (id INTEGER CONSTRAINT parents_pkey PRIMARY KEY, label TEXT) STRICT;
    INSERT INTO parents (id) SELECT id FROM parents_old;
    DROP TABLE parents_old;
    PRAGMA legacy_alter_table = OFF;`,
} as const;

const changeNames = [
  'drop the parent',
  'rename the parent aside and forget it',
  'rebuild the parent in place',
] as const satisfies readonly (keyof typeof changes)[];

function count(connection: BetterSqlite3.Database, sql: string): unknown {
  return connection.prepare(sql).pluck().get();
}

test('[R89] a migration that leaves a foreign key pointing at a missing table is refused and rolled back', () =>
  property((tc) => {
    const change = tc.draw(gs.sampledFrom(changeNames), 'change');
    const children = tc.draw(gs.integers({ minValue: 0, maxValue: 2 }), 'child rows');
    const directory = mkdtempSync(join(tmpdir(), 'sentinel-migrations-'));
    try {
      const migrations = join(directory, 'migrations');
      const databasePath = join(directory, 'test.sqlite');
      mkdirSync(migrations);
      copyFileSync(
        join(describeConfig().migrationsDirectory, schemaMigrations),
        join(migrations, schemaMigrations),
      );
      writeFileSync(
        join(migrations, '20270101000000_family.sql'),
        [
          'CREATE TABLE parents (id INTEGER CONSTRAINT parents_pkey PRIMARY KEY) STRICT;',
          'CREATE TABLE children (id INTEGER CONSTRAINT children_pkey PRIMARY KEY, parent_id INTEGER NOT NULL CONSTRAINT children_parent_id_fkey REFERENCES parents (id)) STRICT;',
          'INSERT INTO parents (id) VALUES (1);',
          ...Array.from(
            { length: children },
            (_, index) => `INSERT INTO children (id, parent_id) VALUES (${index + 1}, 1);`,
          ),
        ].join('\n'),
      );
      writeFileSync(join(migrations, '20270101010000_change.sql'), changes[change]);
      const run = () =>
        applyMigrations({ databasePath, directory: migrations, logger: new QuietLogger() });
      const refused = change !== 'rebuild the parent in place';
      if (refused) {
        expect(run).toThrow(MigrationError);
      } else {
        run();
      }
      const connection = new BetterSqlite3(databasePath);
      try {
        expect(count(connection, 'SELECT count(*) FROM schema_migrations')).toBe(refused ? 2 : 3);
        expect(count(connection, "SELECT count(*) FROM sqlite_schema WHERE name = 'parents'")).toBe(
          1,
        );
        expect(count(connection, 'SELECT count(*) FROM children')).toBe(children);
        expect(connection.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
      } finally {
        connection.close();
      }
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  }));
