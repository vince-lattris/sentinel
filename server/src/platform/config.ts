import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import type { AllowedAddresses } from '@sentinel/shared';
import { allowedAddresses } from '@sentinel/shared';
import { readSettingsFile } from './settings-file.js';

export interface Config {
  readonly demo: boolean;
  readonly host: string;
  readonly port: number;
  readonly allowed: AllowedAddresses;
  readonly databasePath: string;
  readonly migrationsDirectory: string;
  readonly settingsPath: string;
  readonly webDirectory: string;
}

const host = '127.0.0.1';
const defaultPort = 4310;

export const repositoryRoot = resolve(import.meta.dirname, '../../..');

export function describeConfig({ demo = false, port = defaultPort } = {}): Config {
  const serverRoot = resolve(import.meta.dirname, '../..');
  return {
    demo,
    host,
    port,
    allowed: allowedAddresses({ host, port }),
    databasePath: resolve(repositoryRoot, 'data', demo ? 'demo.sqlite' : 'sentinel.sqlite'),
    migrationsDirectory: resolve(serverRoot, 'migrations'),
    settingsPath: resolve(repositoryRoot, 'settings.env'),
    webDirectory: resolve(repositoryRoot, 'web/dist'),
  };
}

export function loadConfig(): Config {
  const { values } = parseArgs({
    options: { demo: { type: 'boolean' }, port: { type: 'string' } },
  });
  const port = values.port === undefined ? defaultPort : Number(values.port);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('The port must be an integer from 1 to 65535.');
  }
  const config = describeConfig({ demo: values.demo ?? false, port });
  if (!config.demo) {
    readSettingsFile(config.settingsPath);
  }
  return config;
}
