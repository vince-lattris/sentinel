import { linkSync, lstatSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module.js';
import { CategoriesService } from '../categories/index.js';
import { IngestService } from '../ingest/index.js';
import type { Config } from '../platform/config.js';
import type { Logger } from '../platform/logger.js';
import { FrameworkLogger } from '../platform/logger.js';
import { PortfolioService } from '../portfolio/index.js';
import type { Clock } from '../ports/clock.js';
import { clockToken } from '../ports/clock.js';
import { RecordsService } from '../records/index.js';
import { RulesService } from '../rules/index.js';
import { seedHousehold } from './household.js';

async function buildDemo(config: Config, logger: Logger): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule.register({ config, logger }), {
    abortOnError: false,
    logger: new FrameworkLogger({ logger }),
  });
  try {
    await seedHousehold({
      categories: app.get(CategoriesService),
      rules: app.get(RulesService),
      ingest: app.get(IngestService),
      records: app.get(RecordsService),
      portfolio: app.get(PortfolioService),
      clock: app.get<Clock>(clockToken),
    });
  } finally {
    await app.close();
  }
}

function demoExists(path: string): boolean {
  const entry = lstatSync(path, { throwIfNoEntry: false });
  if (entry !== undefined && !entry.isFile()) {
    throw new Error('The demo database path must point to a regular file.');
  }
  return entry !== undefined;
}

export async function prepareDemo(config: Config, logger: Logger): Promise<void> {
  if (demoExists(config.databasePath)) {
    return;
  }
  const directory = dirname(config.databasePath);
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const staging = mkdtempSync(join(directory, '.demo-'));
  try {
    const databasePath = join(staging, 'demo.sqlite');
    await buildDemo({ ...config, databasePath }, logger);
    try {
      linkSync(databasePath, config.databasePath);
    } catch (error) {
      if (
        !(error instanceof Error && 'code' in error && error.code === 'EEXIST') ||
        !demoExists(config.databasePath)
      ) {
        throw error;
      }
    }
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}
