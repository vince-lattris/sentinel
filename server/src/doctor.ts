import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { describeConfig, repositoryRoot } from './platform/config.js';
import { readSettingsFile } from './platform/settings-file.js';

interface Check {
  ok: boolean;
  message: string;
}

function parseVersion(version: string): number[] {
  return version
    .replace(/^v/, '')
    .split('.')
    .map((part) => Number.parseInt(part, 10));
}

function checkNode(): Check {
  const wanted = readFileSync(join(repositoryRoot, '.nvmrc'), 'utf8').trim();
  const [wantMajor = 0, wantMinor = 0, wantPatch = 0] = parseVersion(wanted);
  const [major = 0, minor = 0, patch = 0] = parseVersion(process.versions.node);
  const ok =
    major === wantMajor && (minor > wantMinor || (minor === wantMinor && patch >= wantPatch));
  return {
    ok,
    message: ok
      ? `Node ${process.versions.node} (needs ${wanted} or a later ${wantMajor}.x)`
      : `Node ${process.versions.node} is installed; Sentinel needs ${wanted} or a later ${wantMajor}.x`,
  };
}

function checkPort(host: string, port: number): Promise<Check> {
  return new Promise((resolvePromise) => {
    const server = createServer();
    server.once('error', () => {
      resolvePromise({
        ok: false,
        message: `Port ${port} on ${host} is in use. Is Sentinel already running?`,
      });
    });
    server.listen(port, host, () => {
      server.close(() => {
        resolvePromise({ ok: true, message: `Port ${port} on ${host} is free` });
      });
    });
  });
}

function checkSettings(path: string): Check {
  if (!existsSync(path)) {
    return {
      ok: true,
      message: 'settings.env is not there yet; it is needed only to sync bank data from Redbark',
    };
  }
  try {
    const count = readSettingsFile(path).size;
    return { ok: true, message: `settings.env is private and sets ${count} value(s)` };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : String(error) };
  }
}

async function main(): Promise<void> {
  const config = describeConfig();
  const checks = [
    checkNode(),
    await checkPort(config.host, config.port),
    checkSettings(config.settingsPath),
  ];
  for (const check of checks) {
    process.stdout.write(`${check.ok ? 'ok  ' : 'FAIL'}  ${check.message}\n`);
  }
  process.exitCode = checks.every((check) => check.ok) ? 0 : 1;
}

await main();
