/**
 * Gives this computer a temporary internet address through Cloudflare's free quick tunnel, for `--share`.
 * Entry points: findCloudflared(), openTunnelPatiently(port, command), waitUntilReachable(url). Needs the `cloudflared` program.
 */
import { spawn, spawnSync } from 'node:child_process';
import { Resolver } from 'node:dns/promises';
import { existsSync } from 'node:fs';

const ADDRESS = /https:\/\/(?!api\.)[a-z0-9-]+\.trycloudflare\.com/;
const INSTALLED_AT = ['C:/Program Files (x86)/cloudflared/cloudflared.exe', 'C:/Program Files/cloudflared/cloudflared.exe', '/opt/homebrew/bin/cloudflared', '/usr/local/bin/cloudflared'];

/** Also looks where installers put it, because an open window doesn't notice a program installed a moment ago. */
export function findCloudflared() {
  if (!spawnSync('cloudflared', ['--version'], { stdio: 'ignore' }).error) return ['cloudflared'];
  const place = INSTALLED_AT.find(existsSync);
  return place ? [place] : null;
}

/** Resolves to { url, stop, closed } once Cloudflare has given an address. `closed` resolves if the tunnel ends by itself. */
export function openTunnel(port, [program, ...args], { timeoutMs = 30_000 } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(program, [...args, 'tunnel', '--no-autoupdate', '--url', `http://localhost:${port}`], { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
    const stop = () => child.kill();
    const closed = new Promise((done) => child.once('exit', done));
    let output = '';
    let isDone = false;
    const fail = (message) => {
      if (isDone) return;
      isDone = true;
      clearTimeout(timer);
      stop();
      // Cloudflare's own reason, such as too many requests, says more than ours can.
      const reason = output.match(/ ERR (.+)/)?.[1].trim().slice(0, 200);
      reject(new Error(reason ? `${message} Cloudflare said: ${reason}` : message));
    };
    const timer = setTimeout(() => fail('Cloudflare did not answer. Check the internet connection and try again.'), timeoutMs);
    child.once('error', () => fail('The tunnel program could not start.'));
    child.once('exit', () => fail('The tunnel closed before it was ready. Check the internet connection and try again in a minute.'));
    // Keeps reading after the address arrives, or the program would stall on a full pipe.
    child.stderr.on('data', (data) => {
      if (isDone) return;
      output += data;
      const url = output.match(ADDRESS)?.[0];
      if (!url) return;
      isDone = true;
      clearTimeout(timer);
      resolve({ url, stop, closed });
    });
  });
}

/** Cloudflare sometimes doesn't answer the first time, so ask again before giving up. */
export async function openTunnelPatiently(port, command, { tries = 3, onRetry = () => {}, ...options } = {}) {
  for (let left = tries - 1; ; left -= 1) {
    try {
      return await openTunnel(port, command, options);
    } catch (error) {
      if (!left) throw error;
      onRetry();
    }
  }
}

/**
 * A new address takes a few seconds to work everywhere. Asks a public name server first, because this computer
 * would remember a "not found" answer and keep failing after the address works. Returns false if it gives up.
 */
export async function waitUntilReachable(url, { timeoutMs = 25_000 } = {}) {
  const resolver = new Resolver({ timeout: 2000, tries: 1 });
  resolver.setServers(['1.1.1.1', '1.0.0.1']);
  const end = Date.now() + timeoutMs;
  let isKnown = false;
  while (Date.now() < end) {
    try {
      if (!isKnown) isKnown = (await resolver.resolve4(new URL(url).hostname)).length > 0;
      if ((await fetch(`${url}/healthz`, { signal: AbortSignal.timeout(4000) })).ok) return true;
    } catch {
      // Not ready yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  return false;
}
