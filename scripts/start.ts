import { join } from 'node:path';
import { ensurePnpm, root, run, serve } from './pinned-pnpm.ts';

const pnpm = ensurePnpm();
run(pnpm, ['install', '--frozen-lockfile']);
run(pnpm, ['--recursive', 'run', 'build']);
serve(process.execPath, [join(root, 'server', 'dist', 'main.js'), ...process.argv.slice(2)]);
