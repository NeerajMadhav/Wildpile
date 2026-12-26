/** Online play, with a stand-in for the Cloudflare program so tests never open a real address. */
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { openTunnel, openTunnelPatiently } from '../../src/server/tunnel.js';

function fake(code) {
  const file = path.join(mkdtempSync(path.join(tmpdir(), 'wildpile-')), 'fake.mjs');
  writeFileSync(file, code);
  return [process.execPath, file];
}

test('the address is found among the program’s messages, even in pieces', async () => {
  const tunnel = await openTunnel(4321, fake(`
    if (process.argv.at(-1) !== 'http://localhost:4321') process.exit(1);
    console.error('INF Requesting new quick Tunnel on trycloudflare.com... https://api.trycloudflare.com/tunnel');
    process.stderr.write('INF |  https://some-');
    setTimeout(() => console.error('four-random-words.trycloudflare.com  |'), 100);
    setInterval(() => {}, 1000);`));
  assert.equal(tunnel.url, 'https://some-four-random-words.trycloudflare.com');
  tunnel.stop();
  await tunnel.closed;
});

test('no internet, a crash and a missing program all give a clear message', async () => {
  await assert.rejects(openTunnel(1, fake('process.exit(1)')), /closed before it was ready/);
  await assert.rejects(openTunnel(1, fake('setInterval(() => {}, 1000)'), { timeoutMs: 300 }), /did not answer/);
  await assert.rejects(openTunnel(1, ['no-such-program-here']), /could not start/);
});

test('one failed try is repeated, and a lasting failure shows Cloudflare’s reason', async () => {
  const command = fake(`
    import { existsSync, writeFileSync } from 'node:fs';
    const mark = import.meta.filename + '.tried';
    if (!existsSync(mark)) { writeFileSync(mark, ''); process.exit(1); }
    console.error('INF | https://second-try-works.trycloudflare.com |');
    setInterval(() => {}, 1000);`);
  let retries = 0;
  const tunnel = await openTunnelPatiently(1, command, { onRetry: () => (retries += 1) });
  assert.equal(tunnel.url, 'https://second-try-works.trycloudflare.com');
  assert.equal(retries, 1);
  tunnel.stop();
  await tunnel.closed;
  const broken = fake(`console.error('2026 ERR status_code="429 Too Many Requests"'); setTimeout(() => process.exit(1), 50);`);
  await assert.rejects(openTunnelPatiently(1, broken, { tries: 2 }), /429 Too Many Requests/);
});
