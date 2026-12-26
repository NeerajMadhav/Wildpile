/**
 * Adds up what a phone downloads for a page (compressed), from the exported build.
 * Usage: node scripts/measure-download.js. Fails above the 500 KB limit in plan section 1.5.
 */
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';

const LIMIT_KB = 500;
const dir = '.next-export';
const kb = (bytes) => Math.round(bytes / 102.4) / 10;
const size = (file) => gzipSync(readFileSync(path.join(dir, file))).length;

for (const page of readdirSync(dir).filter((name) => /^[a-z].*\.html$/.test(name))) {
  const html = readFileSync(path.join(dir, page), 'utf8');
  // Old browsers only: modern phones skip scripts marked noModule.
  const modern = html.replace(/<script[^>]*noModule[^>]*>/gi, '');
  const assets = new Set([...modern.matchAll(/(?:src|href)="(\/_next\/static\/[^"?]+)/g)].map((m) => m[1]));
  console.log(`${page}: ${kb(size(page) + [...assets].reduce((sum, a) => sum + size(a), 0))} KB in ${assets.size + 1} files`);
}
const all = readdirSync(path.join(dir, '_next/static'), { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .reduce((sum, entry) => sum + gzipSync(readFileSync(path.join(entry.parentPath, entry.name))).length, 0);
console.log(`everything, if a player opened every screen: ${kb(all)} KB (limit ${LIMIT_KB} KB)`);
if (kb(all) > LIMIT_KB) process.exit(1);
