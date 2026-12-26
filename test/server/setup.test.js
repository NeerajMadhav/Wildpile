import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { whatIsNeeded } from '../../scripts/setup.js';

test('setup only installs or builds what is missing or out of date', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'wildpile-'));
  const write = (name, seconds) => {
    const file = path.join(root, name);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, '');
    utimesSync(file, seconds, seconds);
  };
  write('package-lock.json', 100);
  write('src/client/a.js', 100);
  assert.deepEqual(whatIsNeeded(root), { install: true, build: true });
  write('node_modules/.package-lock.json', 200);
  write('.next-server/BUILD_ID', 300);
  assert.deepEqual(whatIsNeeded(root), { install: false, build: false });
  write('src/client/a.js', 400);
  assert.deepEqual(whatIsNeeded(root), { install: false, build: true });
  write('package-lock.json', 250);
  assert.deepEqual(whatIsNeeded(root), { install: true, build: true });
});
