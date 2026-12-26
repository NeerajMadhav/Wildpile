/**
 * Makes `dist/Wildpile/`: a folder that runs on any Windows PC with a double click, without installing anything.
 * It holds the exported screens, the game server, `ws` and this computer's Node. Run `npm run build:export` first.
 */
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

if (process.platform !== 'win32') throw new Error('Run this on Windows, because it copies Windows Node.');
if (!existsSync('.next-export/index.html')) throw new Error('Run "npm run build:export" first.');

const target = path.join('dist', 'Wildpile');
rmSync(target, { recursive: true, force: true });
mkdirSync(target, { recursive: true });
for (const item of ['server.js', 'package.json', '.next-export', 'src/server', 'src/engine', 'node_modules/ws']) {
  cpSync(item, path.join(target, item), { recursive: true });
}
cpSync(process.execPath, path.join(target, 'node.exe'));
// The project's own launcher, without the part that installs and builds, and with the folder's own Node.
const [head, rest] = readFileSync('Start Wildpile.cmd', 'utf8').split(/where node [^]*node scripts\\setup\.js[^\n]*\n/);
const launcher = rest.replace(/^:nonode[^]*?(?=^:failed)/m, '').replaceAll('node server.js', '"%~dp0node.exe" server.js --static');
writeFileSync(path.join(target, 'Start Wildpile.cmd'), head + launcher);
console.log(`Ready: ${target}. Copy the whole folder to another PC and double-click "Start Wildpile".`);
