import type { DynamicModule } from '@nestjs/common';
import { Module } from '@nestjs/common';
import { credentialsToken } from '../../ports/credentials.js';
import { SettingsFileCredentials } from './credentials.js';

@Module({})
export class SettingsFileModule {
  static forRoot({ path }: { path: string }): DynamicModule {
    return {
      module: SettingsFileModule,
      global: true,
      providers: [{ provide: credentialsToken, useValue: new SettingsFileCredentials({ path }) }],
      exports: [credentialsToken],
    };
  }
}
