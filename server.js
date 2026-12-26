/**
 * Starts Wildpile: Next.js screens and live game connections in one process.
 * Flags: --dev (development), --static (exported screens, no Next.js needed), --open (show the page in the browser),
 * --share (friends can join over the internet, through a temporary Cloudflare address).
 */
import { spawn } from 'node:child_process';
import { createApp, listen } from './src/server/app.js';
import { readConfig } from './src/server/config.js';
import { attachLive } from './src/server/live.js';
import { log } from './src/server/log.js';
import { nearbyMessage } from './src/server/network.js';
import { findCloudflared, openTunnelPatiently, waitUntilReachable } from './src/server/tunnel.js';

const args = process.argv.slice(2);
const wantsPage = args.includes('--open');
const wantsShare = args.includes('--share');

function openPage(url) {
  const [command, args] = { win32: ['explorer.exe', [url]], darwin: ['open', [url]], android: ['termux-open-url', [url]] }[process.platform] ?? ['xdg-open', [url]];
  // If no browser opens, the address is still printed above.
  spawn(command, args, { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
}

/** True when the program already using the port is Wildpile itself. */
async function isAlreadyRunning(port) {
  try {
    const answer = await fetch(`http://localhost:${port}/healthz`, { signal: AbortSignal.timeout(2000) });
    return (await answer.json()).app === 'wildpile';
  } catch {
    return false;
  }
}

/** Opens the tunnel first, because the server only accepts players from the address it was given. */
async function openShare() {
  const { port, dev } = readConfig(args, process.env);
  if (dev) throw new Error('Online play needs the finished version. Leave out --dev.');
  if (await isAlreadyRunning(port)) throw new Error('Wildpile is already running in another window. Close that window, then start again.');
  const program = findCloudflared();
  if (!program) throw new Error('Online play needs the free "cloudflared" program. On Windows: winget install --id Cloudflare.cloudflared. On Android: pkg install cloudflared');
  console.log('\n  Getting an internet address…');
  return openTunnelPatiently(port, program, { onRetry: () => console.log('  Cloudflare is slow to answer. Trying again…') });
}

// A stray failure is logged instead of ending every running game.
process.on('unhandledRejection', (reason) => log.error('unexpected failure', { reason: reason?.stack ?? String(reason) }));

let share = null;
try {
  if (wantsShare) share = await openShare();
  const config = readConfig(args, share ? { ...process.env, WILDPILE_ONLINE: '1', WILDPILE_TRUST_PROXY: '1', WILDPILE_ORIGIN: share.url } : process.env);
  const app = await createApp(config, { attachLive });
  const port = await listen(app.server, config.port).catch(async (error) => {
    if (error.code !== 'EADDRINUSE' || !(await isAlreadyRunning(config.port))) throw error;
    console.log(`\n  Wildpile is already running at http://localhost:${config.port}\n`);
    if (wantsPage) openPage(`http://localhost:${config.port}`);
    process.exit(0);
  });
  const stop = async () => {
    share?.stop();
    await app.close();
    process.exit(0);
  };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);

  const address = config.publicOrigin ?? `http://localhost:${port}`;
  if (share) {
    share.closed.then(() => {
      console.error('\n  The internet link closed. Close this window and start again to get a new address.\n');
    });
    if (!(await waitUntilReachable(share.url))) console.log('  The address is slow to start. If the page doesn’t load, wait a minute and refresh.');
    console.log('\n  Everyone, including you, plays at this address. Anyone who has it can join in, so share it only with friends.');
  }
  console.log(config.online ? `\n  Wildpile is running. Open ${address}\n` : `\n${nearbyMessage(port)}\n`);
  if (wantsPage) openPage(address);
} catch (error) {
  share?.stop();
  console.error(`\n  Wildpile could not start: ${error.message}\n`);
  process.exit(1);
}
