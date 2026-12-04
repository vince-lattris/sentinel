import 'reflect-metadata';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../../src/app.module.js';
import { BrokerageService } from '../../src/brokerage/index.js';
import { CategoriesService } from '../../src/categories/index.js';
import { IngestService } from '../../src/ingest/index.js';
import { describeConfig } from '../../src/platform/config.js';
import { ManualValuesService } from '../../src/manual-values/index.js';
import { Logger } from '../../src/platform/logger.js';
import { PortfolioService } from '../../src/portfolio/index.js';
import { PreferencesService } from '../../src/preferences/index.js';
import { RecordsService } from '../../src/records/index.js';
import { RulesService } from '../../src/rules/index.js';
import { SyncService } from '../../src/sync/service.js';

class QuietLogger extends Logger {
  override info(): void {
    return;
  }

  override warn(): void {
    return;
  }

  override error(): void {
    return;
  }

  override debug(): void {
    return;
  }
}

export interface Services {
  readonly categories: CategoriesService;
  readonly records: RecordsService;
  readonly rules: RulesService;
  readonly ingest: IngestService;
  readonly preferences: PreferencesService;
  readonly manualValues: ManualValuesService;
  readonly portfolio: PortfolioService;
  readonly brokerage: BrokerageService;
  readonly sync: SyncService;
}

export interface ServiceOptions {
  readonly databasePath?: string;
  readonly migrationsDirectory?: string;
}

export async function withServices<T>(
  work: (services: Services) => Promise<T>,
  options: ServiceOptions = {},
): Promise<T> {
  const directory = mkdtempSync(join(tmpdir(), 'sentinel-property-'));
  const settingsPath = join(directory, 'settings.env');
  writeFileSync(settingsPath, 'REDBARK_API_KEY=test-key\n', { mode: 0o600 });
  const defaults = describeConfig();
  const config = {
    ...defaults,
    databasePath: options.databasePath ?? join(directory, 'sentinel.sqlite'),
    migrationsDirectory: options.migrationsDirectory ?? defaults.migrationsDirectory,
    settingsPath,
  };
  const app = await NestFactory.createApplicationContext(
    AppModule.register({ config, logger: new QuietLogger() }),
    { logger: false },
  );
  try {
    return await work({
      categories: app.get(CategoriesService),
      records: app.get(RecordsService),
      rules: app.get(RulesService),
      ingest: app.get(IngestService),
      preferences: app.get(PreferencesService),
      manualValues: app.get(ManualValuesService),
      portfolio: app.get(PortfolioService),
      brokerage: app.get(BrokerageService),
      sync: app.get(SyncService),
    });
  } finally {
    await app.close();
    rmSync(directory, { recursive: true, force: true });
  }
}
