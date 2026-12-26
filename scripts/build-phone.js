/**
 * Makes `dist/wildpile-phone.tgz`: the finished game without Node.js, for `phone.sh` to unpack on an Android phone.
 * Run `npm run build:export` first. GitHub does both after every push (.github/workflows/phone.yml).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, statSync } from 'node:fs';

if (!existsSync('.next-export/index.html')) throw new Error('Run "npm run build:export" first.');
mkdirSync('dist', { recursive: true });
const items = ['server.js', 'package.json', '.next-export', 'src/server', 'src/engine', 'node_modules/ws'];
const { status } = spawnSync('tar', ['-czf', 'dist/wildpile-phone.tgz', ...items], { stdio: 'inherit' });
if (status !== 0) throw new Error('The package could not be made.');
console.log(`Ready: dist/wildpile-phone.tgz (${Math.round(statSync('dist/wildpile-phone.tgz').size / 1024)} KB)`);
