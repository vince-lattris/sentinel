import type { DynamicModule } from '@nestjs/common';
import { Module } from '@nestjs/common';
import { RedbarkModule } from './adapters/redbark/module.js';
import { SettingsFileModule } from './adapters/settings-file/module.js';
import { SystemClockModule } from './adapters/system-clock/module.js';
import { YahooModule } from './adapters/yahoo/module.js';
import { BrokerageModule } from './brokerage/index.js';
import { CategoriesModule } from './categories/index.js';
import { DatabaseModule } from './database/index.js';
import { DemoSourcesModule } from './demo/sources.module.js';
import { ExportModule } from './export/index.js';
import type { Config } from './platform/config.js';
import type { Logger } from './platform/logger.js';
import { ManualValuesModule } from './manual-values/index.js';
import { PortfolioModule } from './portfolio/index.js';
import { PreferencesModule } from './preferences/index.js';
import { RecordsModule } from './records/index.js';
import { RulesModule } from './rules/index.js';
import { SyncModule } from './sync/index.js';

@Module({})
export class AppModule {
  static register({ config, logger }: { config: Config; logger: Logger }): DynamicModule {
    return {
      module: AppModule,
      imports: [
        DatabaseModule.forRoot({
          databasePath: config.databasePath,
          migrationsDirectory: config.migrationsDirectory,
          logger,
        }),
        ...(config.demo
          ? [DemoSourcesModule]
          : [
              SettingsFileModule.forRoot({ path: config.settingsPath }),
              RedbarkModule,
              YahooModule,
            ]),
        SystemClockModule,
        CategoriesModule,
        PreferencesModule,
        RecordsModule,
        PortfolioModule,
        BrokerageModule,
        RulesModule,
        ManualValuesModule,
        SyncModule,
        ExportModule,
      ],
    };
  }
}
