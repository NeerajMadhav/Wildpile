import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createApp, listen } from '../../src/server/app.js';
import { readConfig } from '../../src/server/config.js';

function fakeProject() {
  const root = mkdtempSync(path.join(tmpdir(), 'wildpile-'));
  mkdirSync(path.join(root, '.next-export/_next/static'), { recursive: true });
  writeFileSync(path.join(root, '.next-export/index.html'), '<h1>Wildpile</h1>');
  writeFileSync(path.join(root, '.next-export/room.html'), 'room page');
  writeFileSync(path.join(root, '.next-export/404.html'), 'lost');
  writeFileSync(path.join(root, '.next-export/_next/static/a.js'), 'let a');
  writeFileSync(path.join(root, 'secret.txt'), 'top secret');
  return root;
}

// http.request sends the path untouched; fetch() would tidy "../" away and hide the problem.
const get = (port, url) =>
  new Promise((resolve, reject) => {
    request({ port, path: url }, (res) => {
      let body = '';
      res.on('data', (part) => (body += part)).on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
    }).on('error', reject).end();
  });

test('exported screens: pages load, unknown pages are 404, private files stay private', async (t) => {
  const app = await createApp(readConfig(['--static'], { PORT: '0' }, fakeProject()));
  const port = await listen(app.server, 0);
  t.after(() => app.close());

  assert.match((await get(port, '/')).body, /Wildpile/);
  assert.equal((await get(port, '/room?code=ABC')).body, 'room page');
  assert.match((await get(port, '/_next/static/a.js')).headers['cache-control'], /immutable/);
  assert.equal((await get(port, '/healthz')).status, 200);
  for (const bad of ['/nope', '/../secret.txt', '/..%2fsecret.txt', '/%2e%2e/secret.txt', '/..%5csecret.txt', '/%', '//secret.txt']) {
    const res = await get(port, bad);
    assert.equal(res.status, 404, bad);
    assert.doesNotMatch(res.body, /top secret/);
  }
});

test('S-111 a busy port gives a clear message', async (t) => {
  const app = await createApp(readConfig(['--static'], {}, fakeProject()));
  const other = await createApp(readConfig(['--static'], {}, fakeProject()));
  const port = await listen(app.server, 0);
  t.after(() => app.close());
  await assert.rejects(listen(other.server, port), /already in use/);
});

test('S-138 starting without a build explains what to do', async () => {
  const root = mkdtempSync(path.join(tmpdir(), 'wildpile-'));
  await assert.rejects(createApp(readConfig([], {}, root)), /npm run build/);
  await assert.rejects(createApp(readConfig(['--static'], {}, root)), /build:export/);
});

test('settings are checked before starting', () => {
  assert.throws(() => readConfig([], { PORT: 'abc' }), /PORT/);
  const onRender = readConfig([], { RENDER_EXTERNAL_URL: 'https://wildpile.onrender.com', PORT: '10000' });
  assert.deepEqual([onRender.online, onRender.publicOrigin, onRender.trustProxy], [true, 'https://wildpile.onrender.com', true]);
  assert.throws(() => readConfig([], { WILDPILE_ONLINE: '1' }), /WILDPILE_ORIGIN/);
});

test('the full Next.js server serves the home page', { skip: !existsSync('.next-server/BUILD_ID') && 'needs npm run build' }, async (t) => {
  const app = await createApp(readConfig([], { PORT: '0' }));
  const port = await listen(app.server, 0);
  t.after(() => app.close());
  const home = await get(port, '/');
  assert.equal(home.status, 200);
  assert.match(home.body, /Wildpile/);
  assert.equal((await get(port, '/nope')).status, 404);
  assert.match(home.headers['content-security-policy'], /frame-ancestors 'none'/);
});

test('S-112 starting twice points to the game that is already running', async (t) => {
  const app = await createApp(readConfig(['--static'], {}, fakeProject()));
  const port = await listen(app.server, 0);
  t.after(() => app.close());
  const root = fakeProject();
  const second = spawn(process.execPath, [path.resolve('server.js'), '--static'], { cwd: root, env: { ...process.env, PORT: String(port) } });
  let output = '';
  second.stdout.on('data', (data) => (output += data));
  const exitCode = await new Promise((resolve) => second.once('exit', resolve));
  assert.equal(exitCode, 0);
  assert.match(output, new RegExp(`already running at http://localhost:${port}`));
});

test('online: a flood of page requests is slowed down, but the health check still answers', async (t) => {
  const app = await createApp(readConfig(['--static'], { WILDPILE_ONLINE: '1', WILDPILE_ORIGIN: 'https://play.example.com' }, fakeProject()));
  const port = await listen(app.server, 0);
  t.after(() => app.close());
  const answers = [];
  for (let i = 0; i < 10; i += 1) answers.push(...await Promise.all(Array.from({ length: 100 }, () => get(port, '/api/none'))));
  assert.ok(answers.slice(0, 900).every((a) => a.status === 404));
  assert.equal(answers.at(-1).status, 429);
  assert.equal((await get(port, '/healthz')).status, 200);
});

test('a page that fails gives an error, and the server keeps running', async (t) => {
  t.mock.method(console, 'error', () => {});
  let isBroken = true;
  const attachLive = () => ({ close() {}, handleUpgrade: () => false, handleRequest() { if (isBroken) throw new Error('broken'); return false; } });
  const app = await createApp(readConfig(['--static'], {}, fakeProject()), { attachLive });
  const port = await listen(app.server, 0);
  t.after(() => app.close());
  const failed = await get(port, '/');
  assert.equal(failed.status, 500);
  assert.doesNotMatch(failed.body, /broken/);
  isBroken = false;
  assert.equal((await get(port, '/')).status, 200);
});
