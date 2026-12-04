import { spawnSync } from 'node:child_process';

const hooksPath = '.githooks';

function git(args: string[]): { status: number | null; output: string } {
  const result = spawnSync('git', args, { encoding: 'utf8' });
  return { status: result.status, output: result.stdout.trim() };
}

if (git(['rev-parse', '--is-inside-work-tree']).output !== 'true') {
  process.stderr.write('Not a git checkout, so there is nowhere to install hooks.\n');
  process.exit(1);
}

const current = git(['config', '--get', 'core.hooksPath']);
if (current.status === 0 && current.output !== hooksPath) {
  process.stderr.write(
    `core.hooksPath is already ${current.output}. Left unchanged; set it to ${hooksPath} yourself if you want these hooks.\n`,
  );
  process.exit(1);
}

if (current.status !== 0) {
  git(['config', 'core.hooksPath', hooksPath]);
}
process.stdout.write(`Git hooks run from ${hooksPath}.\n`);
