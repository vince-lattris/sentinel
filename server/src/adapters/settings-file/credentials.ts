import type { SettingKey } from '../../platform/settings-file.js';
import { readSettingsFile } from '../../platform/settings-file.js';
import type { CredentialName, Credentials } from '../../ports/credentials.js';
import { Secret } from '../../ports/credentials.js';

const settingFor: Readonly<Record<CredentialName, SettingKey>> = {
  redbarkApiKey: 'REDBARK_API_KEY',
};

export class SettingsFileCredentials implements Credentials {
  readonly #path: string;

  constructor({ path }: { path: string }) {
    this.#path = path;
  }

  read(name: CredentialName): Promise<Secret | undefined> {
    const value = readSettingsFile(this.#path).get(settingFor[name]);
    return Promise.resolve(value === undefined ? undefined : new Secret(value));
  }
}
