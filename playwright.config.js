/** Browser tests. Chromium also runs against the full Next.js server; the others use the exported screens. */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';

const EXPORT_PORT = 4401;
const FULL_PORT = 4402;
const OPENING_PORT = 4403;
const server = (port, flag, env = { WILDPILE_FAST_START: '1' }) => ({
  command: `node server.js ${flag}`,
  url: `http://localhost:${port}/healthz`,
  reuseExistingServer: false,
  // One server handles every test here, and unfinished games keep their rooms.
  env: { ...env, WILDPILE_MAX_ROOMS: '500', PORT: String(port), WILDPILE_DATA: mkdtempSync(path.join(tmpdir(), 'wildpile-e2e-')) },
});
const project = (name, device, port, extra = {}) => ({ name, use: { ...device, baseURL: `http://localhost:${port}` }, ...extra });

export default defineConfig({
  testDir: 'test/e2e',
  outputDir: 'test-results',
  timeout: 90_000,
  workers: 4,
  reporter: 'list',
  use: { trace: 'retain-on-failure' },
  webServer: [server(EXPORT_PORT, '--static'), server(FULL_PORT, ''), server(OPENING_PORT, '--static', {})],
  projects: [
    project('chromium', devices['Pixel 7'], EXPORT_PORT, { testIgnore: /opening/ }),
    // The countdown and dealing are switched off for all other tests, to save time.
    project('opening', devices['Pixel 7'], OPENING_PORT, { testMatch: /opening/ }),
    project('full-server', devices['Pixel 7'], FULL_PORT, { testMatch: /journey|rules/ }),
    project('webkit', devices['iPhone 13'], EXPORT_PORT, { testMatch: /journey|rules/ }),
    project('firefox', { viewport: { width: 1280, height: 800 } }, EXPORT_PORT, { testMatch: /journey|rules/ }),
  ],
});
