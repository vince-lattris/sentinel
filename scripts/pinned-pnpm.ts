import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { constants } from 'node:os';
import { join } from 'node:path';

export const root = join(import.meta.dirname, '..');
const toolDirectory = join(root, 'tools', 'pnpm');
const isWindows = process.platform === 'win32';
const stopSignals: ReadonlySet<NodeJS.Signals> = new Set(['SIGINT', 'SIGTERM', 'SIGHUP']);

function readJson(path: string): unknown {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function field(value: unknown, key: string): unknown {
  return typeof value === 'object' && value !== null && key in value
    ? Object.getOwnPropertyDescriptor(value, key)?.value
    : undefined;
}

function pinnedPnpm(): { version: string; integrity: string } {
  const pin = field(readJson(join(root, 'package.json')), 'packageManager');
  const match =
    typeof pin === 'string' ? /^pnpm@([^+]+)\+sha512\.([0-9a-f]{128})$/.exec(pin) : null;
  const version = match?.[1];
  const hex = match?.[2];
  if (version === undefined || hex === undefined) {
    throw new Error('package.json packageManager must be pnpm@<version>+sha512.<hex>');
  }
  return { version, integrity: `sha512-${Buffer.from(hex, 'hex').toString('base64')}` };
}

function checkLockMatches(pinned: { version: string; integrity: string }): void {
  const locked = field(
    field(readJson(join(toolDirectory, 'package-lock.json')), 'packages'),
    'node_modules/pnpm',
  );
  if (
    field(locked, 'version') !== pinned.version ||
    field(locked, 'integrity') !== pinned.integrity
  ) {
    throw new Error('tools/pnpm/package-lock.json does not lock the pnpm that packageManager pins');
  }
}

function installedVersion(): unknown {
  const manifest = join(toolDirectory, 'node_modules', 'pnpm', 'package.json');
  return existsSync(manifest) ? field(readJson(manifest), 'version') : undefined;
}

function pnpmBinary(): string {
  const scope = join(toolDirectory, 'node_modules', '@pnpm');
  const platforms = readdirSync(scope).filter((name) => name.startsWith('exe.'));
  const platform = platforms[0];
  if (platforms.length !== 1 || platform === undefined) {
    throw new Error(
      `Expected one pnpm binary for this platform in ${scope}, found ${platforms.length}`,
    );
  }
  return join(scope, platform, isWindows ? 'pnpm.exe' : 'pnpm');
}

function exitCodeFor(signal: NodeJS.Signals): number {
  return stopSignals.has(signal) ? 0 : 128 + constants.signals[signal];
}

export function run(command: string, args: string[]): void {
  const result = spawnSync(command, args, { stdio: 'inherit', shell: isWindows, cwd: root });
  if (result.signal !== null) {
    process.exit(exitCodeFor(result.signal));
  }
  if (result.status !== 0) {
    process.exit(result.status === null ? 1 : result.status);
  }
}

function ignore(): void {
  return undefined;
}

export function serve(command: string, args: string[]): void {
  const child = spawn(command, args, { stdio: 'inherit', cwd: root });
  process.on('SIGINT', ignore);
  process.on('SIGHUP', ignore);
  process.on('SIGTERM', () => {
    child.kill('SIGTERM');
  });
  child.on('error', (error) => {
    process.stderr.write(`${error.message}\n`);
    process.exit(1);
  });
  child.on('close', (status, signal) => {
    process.exit(signal === null ? (status ?? 1) : exitCodeFor(signal));
  });
}

export function ensurePnpm(): string {
  const pinned = pinnedPnpm();
  checkLockMatches(pinned);
  if (installedVersion() !== pinned.version) {
    run('npm', ['ci', '--prefix', toolDirectory, '--ignore-scripts', '--no-audit', '--no-fund']);
  }
  return pnpmBinary();
}
