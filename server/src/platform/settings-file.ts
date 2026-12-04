import { existsSync, readFileSync, statSync } from 'node:fs';

export const settingKeys = ['REDBARK_API_KEY'] as const;

export type SettingKey = (typeof settingKeys)[number];

export class SettingsError extends Error {
  override readonly name = 'SettingsError';
}

const assignment = /^([A-Za-z_][A-Za-z0-9_]*)\s*=(.*)$/;

function isSettingKey(key: string): key is SettingKey {
  return settingKeys.some((known) => known === key);
}

function unquote(value: string): string {
  const first = value.at(0);
  if (value.length >= 2 && (first === '"' || first === "'") && value.at(-1) === first) {
    return value.slice(1, -1);
  }
  return value;
}

function checkPermissions(path: string): void {
  if (process.platform === 'win32') {
    return;
  }
  if ((statSync(path).mode & 0o077) !== 0) {
    throw new SettingsError(
      `settings.env can be read or changed by other users. Fix it with: chmod 600 '${path}'`,
    );
  }
}

function parse(text: string): ReadonlyMap<SettingKey, string> {
  const values = new Map<SettingKey, string>();
  const seenOn = new Map<SettingKey, number>();
  for (const [index, raw] of text.split(/\r?\n/).entries()) {
    const lineNumber = index + 1;
    const line = raw.trim();
    if (line === '' || line.startsWith('#')) {
      continue;
    }
    const match = assignment.exec(line);
    const key = match?.[1];
    const rawValue = match?.[2];
    if (key === undefined || rawValue === undefined) {
      throw new SettingsError(`settings.env line ${lineNumber} is not KEY=value`);
    }
    if (!isSettingKey(key)) {
      throw new SettingsError(`settings.env line ${lineNumber} has an unknown key: ${key}`);
    }
    const earlier = seenOn.get(key);
    if (earlier !== undefined) {
      throw new SettingsError(
        `settings.env sets ${key} on line ${earlier} and again on line ${lineNumber}`,
      );
    }
    seenOn.set(key, lineNumber);
    const value = unquote(rawValue.trim());
    if (value !== '') {
      values.set(key, value);
    }
  }
  return values;
}

export function readSettingsFile(path: string): ReadonlyMap<SettingKey, string> {
  if (!existsSync(path)) {
    return new Map();
  }
  checkPermissions(path);
  return parse(readFileSync(path, 'utf8'));
}
