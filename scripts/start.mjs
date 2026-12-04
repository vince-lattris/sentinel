import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const wanted = readFileSync(fileURLToPath(new URL('../.nvmrc', import.meta.url)), 'utf8').trim();
const [wantMajor = 0, wantMinor = 0, wantPatch = 0] = wanted.split('.').map(Number);
const [major = 0, minor = 0, patch = 0] = process.versions.node.split('.').map(Number);
const supported =
  major === wantMajor && (minor > wantMinor || (minor === wantMinor && patch >= wantPatch));

if (!supported) {
  process.stderr.write(
    `Install Node ${wanted} or a later ${wantMajor}.x from https://nodejs.org.\n`,
  );
  process.exit(1);
}

await import('./start.ts');
