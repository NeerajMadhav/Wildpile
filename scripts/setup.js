/**
 * Gets Wildpile ready to start: installs and builds only what is missing or out of date, so later starts are instant.
 * Used by `Start Wildpile.cmd`, `npm run play` and `npm run play:online`.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';

const BUILT_FROM = ['src', 'public', 'next.config.js', 'package-lock.json'];
const timeOf = (file) => (existsSync(file) ? statSync(file).mtimeMs : 0);

/** When anything inside was last changed. */
export function newest(item) {
  if (!existsSync(item)) return 0;
  if (!statSync(item).isDirectory()) return timeOf(item);
  return Math.max(0, ...readdirSync(item).map((name) => newest(path.join(item, name))));
}

export function whatIsNeeded(root = '.') {
  const at = (name) => path.join(root, name);
  const installed = timeOf(at('node_modules/.package-lock.json'));
  const built = timeOf(at('.next-server/BUILD_ID'));
  return { install: !installed || timeOf(at('package-lock.json')) > installed, build: !built || BUILT_FROM.some((name) => newest(at(name)) > built) };
}

function run(message, command) {
  console.log(`  ${message}`);
  const { status, stdout, stderr } = spawnSync(command, { shell: true, encoding: 'utf8' });
  if (status === 0) return;
  console.error(`${stdout}\n${stderr}\n  That didn’t work. The first start needs the internet. Check it and try again.`);
  process.exit(1);
}

if (import.meta.main) {
  const needed = whatIsNeeded();
  if (needed.install) run('Getting Wildpile ready. This takes a minute, only the first time…', 'npm install --no-fund --no-audit');
  if (needed.build || needed.install) run('Preparing the table…', 'npm run build');
}
