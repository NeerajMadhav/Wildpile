/** Builds the plain-file version of the screens into `.next-export/`. Works on every OS. */
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';

const nextCli = createRequire(import.meta.url).resolve('next/dist/bin/next');
const run = spawnSync(process.execPath, [nextCli, 'build'], {
  stdio: 'inherit',
  env: { ...process.env, WILDPILE_EXPORT: '1', NEXT_TELEMETRY_DISABLED: '1' },
});
process.exit(run.status ?? 1);
