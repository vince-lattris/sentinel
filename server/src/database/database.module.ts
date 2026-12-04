import { chmodSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { DynamicModule, OnApplicationShutdown } from '@nestjs/common';
import { Inject, Module } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { Logger } from '../platform/logger.js';
import { Database } from './database.js';
import { applyMigrations } from './migrations.js';

const dataSourceToken = Symbol('DataSource');

export interface DatabaseOptions {
  databasePath: string;
  migrationsDirectory: string;
  logger: Logger;
}

function prepareDatabaseFile(databasePath: string): void {
  const directory = dirname(databasePath);
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  if (!existsSync(databasePath)) {
    writeFileSync(databasePath, '', { mode: 0o600, flag: 'wx' });
  }
  if (process.platform !== 'win32') {
    chmodSync(directory, 0o700);
    chmodSync(databasePath, 0o600);
  }
}

async function openDataSource({
  databasePath,
  migrationsDirectory,
  logger,
}: DatabaseOptions): Promise<DataSource> {
  prepareDatabaseFile(databasePath);
  applyMigrations({ databasePath, directory: migrationsDirectory, logger });
  const dataSource = new DataSource({
    type: 'better-sqlite3',
    database: databasePath,
    synchronize: false,
    migrationsRun: false,
    entities: [],
  });
  return dataSource.initialize();
}

@Module({})
export class DatabaseModule implements OnApplicationShutdown {
  readonly #dataSource: DataSource;

  constructor(@Inject(dataSourceToken) dataSource: DataSource) {
    this.#dataSource = dataSource;
  }

  static forRoot(options: DatabaseOptions): DynamicModule {
    return {
      module: DatabaseModule,
      global: true,
      providers: [
        { provide: dataSourceToken, useFactory: () => openDataSource(options) },
        {
          provide: Database,
          inject: [dataSourceToken],
          useFactory: (dataSource: DataSource) => new Database({ manager: dataSource.manager }),
        },
      ],
      exports: [Database],
    };
  }

  async onApplicationShutdown(): Promise<void> {
    await this.#dataSource.destroy();
  }
}
