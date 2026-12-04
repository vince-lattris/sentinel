import { spawnSync } from 'node:child_process';
import { ensurePnpm, root } from './pinned-pnpm.ts';

const isWindows = process.platform === 'win32';

interface Step {
  name: string;
  command: string;
  args: string[];
}

function pnpmSteps(pnpm: string): Step[] {
  return [
    { name: 'format', command: pnpm, args: ['run', 'format:check'] },
    { name: 'lint', command: pnpm, args: ['run', 'lint'] },
    { name: 'typecheck', command: pnpm, args: ['run', 'typecheck'] },
    { name: 'test', command: pnpm, args: ['run', 'test'] },
    { name: 'build', command: pnpm, args: ['run', 'build'] },
    { name: 'secrets', command: pnpm, args: ['run', 'secrets'] },
    { name: 'audit', command: pnpm, args: ['audit', '--audit-level', 'high'] },
  ];
}

function passes(step: Step): boolean {
  process.stdout.write(`\n==> ${step.name}\n`);
  const result = spawnSync(step.command, step.args, {
    stdio: 'inherit',
    shell: isWindows,
    cwd: root,
  });
  if (result.error !== undefined) {
    process.stderr.write(`${step.name} could not run ${step.command}: ${result.error.message}\n`);
    return false;
  }
  return result.status === 0;
}

const pnpm = ensurePnpm();
const install: Step = { name: 'install', command: pnpm, args: ['install', '--frozen-lockfile'] };

if (!passes(install)) {
  process.stderr.write('\ncheck failed: install\n');
  process.exit(1);
}

const failed = pnpmSteps(pnpm).filter((step) => !passes(step));

if (failed.length > 0) {
  process.stderr.write(`\ncheck failed: ${failed.map((step) => step.name).join(', ')}\n`);
  process.exit(1);
}
process.stdout.write('\ncheck passed\n');
