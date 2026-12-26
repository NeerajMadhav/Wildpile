/**
 * Builds the HTTP server: security headers, health check, screens and live connections.
 * Entry point: createApp(config) -> { server, close }. `server.js` only starts it.
 */
import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { createLimiter } from './limits.js';
import { log } from './log.js';
import { addressOf } from './network.js';
import { createStaticHandler } from './static.js';

function setSecurityHeaders(res, config) {
  // Next.js places small inline scripts in its pages, so 'unsafe-inline' is needed for scripts.
  // Player text is only ever rendered as text by React, never as HTML.
  const script = config.dev ? "'self' 'unsafe-inline' 'unsafe-eval'" : "'self' 'unsafe-inline'";
  res.setHeader(
    'Content-Security-Policy',
    `default-src 'self'; script-src ${script}; style-src 'self' 'unsafe-inline'; img-src 'self' data:; ` +
      "connect-src 'self' ws: wss:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  );
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (config.online) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
}

async function createScreens(config, server) {
  if (config.staticFiles) {
    const dir = path.join(config.root, '.next-export');
    if (!existsSync(path.join(dir, 'index.html'))) {
      throw new Error('The exported screens are missing. Run "npm run build:export" first.');
    }
    return { handle: createStaticHandler(dir), upgrade: null, close: async () => {} };
  }
  if (!config.dev && !existsSync(path.join(config.root, '.next-server', 'BUILD_ID'))) {
    throw new Error('Wildpile has not been built yet. Run "npm run build" first.');
  }
  process.env.NEXT_TELEMETRY_DISABLED = '1';
  const { default: next } = await import('next');
  const app = next({ dev: config.dev, dir: config.root, httpServer: server, quiet: !config.dev });
  await app.prepare();
  return {
    handle: app.getRequestHandler(),
    upgrade: config.dev ? app.getUpgradeHandler() : null,
    close: () => app.close(),
  };
}

export async function createApp(config, { attachLive } = {}) {
  const server = createServer();
  const screens = await createScreens(config, server);
  const live = attachLive?.(server, config);

  // One visit loads about 30 files, and a whole party can share one address. At home there is nobody to limit.
  const pageLimit = config.online ? createLimiter({ perMinute: 1200, burst: 900 }) : () => true;

  async function answer(req, res) {
    setSecurityHeaders(res, config);
    if (req.url === '/healthz') {
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ ok: true, app: 'wildpile' }));
      return;
    }
    if (!pageLimit(addressOf(req, config))) {
      res.writeHead(429, { 'Content-Type': 'text/plain; charset=utf-8', 'Retry-After': '30' }).end('Too many requests. Wait a moment, then reload the page.');
      return;
    }
    if (live?.handleRequest(req, res)) return;
    await screens.handle(req, res);
  }

  server.on('request', (req, res) => {
    // A page that fails must not stop the games of everyone else.
    answer(req, res).catch((error) => {
      log.error('request failed', { reason: error.stack });
      if (res.headersSent) res.destroy();
      else res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Something went wrong on the host. Reload the page.');
    });
  });
  server.on('upgrade', (req, socket, head) => {
    if (live?.handleUpgrade(req, socket, head)) return;
    if (screens.upgrade) screens.upgrade(req, socket, head);
    else socket.destroy();
  });

  return {
    server,
    live,
    async close() {
      live?.close();
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
      await screens.close();
    },
  };
}

export function listen(server, port) {
  return new Promise((resolve, reject) => {
    server.once('error', (error) => {
      if (error.code === 'EADDRINUSE') {
        error.message = `Port ${port} is already in use. Wildpile may already be running at http://localhost:${port}. To use another port, set PORT.`;
      }
      reject(error);
    });
    server.listen(port, () => resolve(server.address().port));
  });
}
