import { ensurePnpm, run } from './pinned-pnpm.ts';

run(ensurePnpm(), process.argv.slice(2));
