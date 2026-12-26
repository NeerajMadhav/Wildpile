/** What people see when something goes wrong: the host restarts, two tabs, removal, closed rooms. */
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect } from '@playwright/test';
import { deal, host, join, newPhone, pickRules, playUntilOver, takeTurn, test } from './helpers.js';

async function startHost(port, dataDir) {
  const child = spawn(process.execPath, ['server.js', '--static'], { env: { ...process.env, WILDPILE_FAST_START: '1', PORT: String(port), WILDPILE_DATA: dataDir }, stdio: 'ignore' });
  await expect.poll(() => fetch(`http://localhost:${port}/healthz`).then((r) => r.ok, () => false), { timeout: 15_000 }).toBe(true);
  return () => new Promise((resolve) => {
    child.once('exit', resolve);
    child.kill('SIGKILL'); // As abrupt as a power cut.
  });
}

test('AC-11 S-113 S-114 the host stops without warning and the game carries on after it returns', async ({ browser }) => {
  const port = 4420 + test.info().workerIndex;
  const dataDir = mkdtempSync(path.join(tmpdir(), 'wildpile-'));
  let stop = await startHost(port, dataDir);
  try {
    const options = { baseURL: `http://localhost:${port}` };
    const pages = [await newPhone(browser, options), await newPhone(browser, options)];
    const code = await host(pages[0]);
    await join(pages[1], code, 'Ben');
    await deal(pages);
    for (let i = 0; i < 6; i += 1) for (const page of pages) await takeTurn(page);
    await pages[0].waitForTimeout(500);
    const hands = () => Promise.all(pages.map((p) => p.locator('.hand .card').evaluateAll((all) => all.map((c) => c.dataset.card))));
    const before = await hands();
    await stop();
    for (const page of pages) await expect(page.getByText('Reconnecting to the host…')).toBeVisible();
    stop = await startHost(port, dataDir);
    for (const page of pages) await expect(page.getByText('Reconnecting to the host…')).toBeHidden({ timeout: 15_000 });
    expect(await hands()).toEqual(before);
    await playUntilOver(pages);
  } finally {
    await stop();
  }
});

test('S-099 the newest tab plays and the old one explains why it stopped', async ({ browser }) => {
  const page = await newPhone(browser);
  const code = await host(page);
  const second = await page.context().newPage();
  await second.goto(`/room?code=${code}`);
  await expect(second.getByRole('heading', { name: /^Table/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'You’re playing in another tab' })).toBeVisible();
  await page.getByRole('button', { name: 'Play here instead' }).click();
  await expect(page.getByRole('heading', { name: /^Table/ })).toBeVisible();
  await expect(second.getByRole('heading', { name: 'You’re playing in another tab' })).toBeVisible();
});

test('S-085 S-101 removed players and lost seats go through the leader', async ({ browser }) => {
  const pages = [await newPhone(browser), await newPhone(browser), await newPhone(browser)];
  const code = await host(pages[0]);
  await join(pages[1], code, 'Ben');
  await pages[0].getByRole('button', { name: 'Options for Ben' }).click();
  await pages[0].getByRole('button', { name: 'Remove' }).click();
  await expect(pages[1].getByRole('heading', { name: 'You were removed from the table' })).toBeVisible();
  await pages[1].getByRole('button', { name: `Join table ${code}` }).click();
  await pages[1].getByRole('button', { name: 'Take a seat' }).click();
  await expect(pages[1].getByRole('heading', { name: 'Waiting for the leader' })).toBeVisible();
  await pages[0].getByRole('button', { name: 'Let in' }).click();
  await expect(pages[1].getByRole('heading', { name: /^Table/ })).toBeVisible();

  await pages[1].context().close();
  await pages[2].goto(`/room?code=${code}`);
  await pages[2].getByLabel('Your name').fill('Ben');
  await pages[2].getByRole('button', { name: 'Take a seat' }).click();
  await expect(pages[2].getByText('already has a seat here')).toBeVisible();
  await pages[2].getByRole('button', { name: 'I’m someone else' }).click();
  await expect(pages[2].getByText('Ben 2 (you)')).toBeVisible();
});

test('S-074 S-075 S-076 an old, wrong or closed code gives a clear message', async ({ browser }) => {
  const page = await newPhone(browser);
  await page.goto('/room?code=ZZZZ');
  await page.getByRole('button', { name: 'Take a seat' }).click();
  await expect(page.getByText('That room doesn’t exist or has ended')).toBeVisible();
  await page.evaluate(() => localStorage.setItem('wildpile.seat', JSON.stringify({ code: 'YYYY', key: 'old' })));
  await page.goto('/room?code=YYYY');
  await expect(page.getByRole('heading', { name: 'This table has closed' })).toBeVisible();
});

test('S-101 the game works when the browser blocks storage', async ({ browser }) => {
  const pages = [await newPhone(browser), await newPhone(browser)];
  await pages[1].addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } }));
  const code = await host(pages[0]);
  await join(pages[1], code, 'Ben');
  await deal(pages);
  await playUntilOver(pages);
  expect(pages[1].problems).toEqual([]);
});

const cardsOf = (page) => page.locator('.hand .card').evaluateAll((all) => all.map((c) => c.dataset.card));

test('S-100 refreshing again and again keeps one seat and one connection', async ({ browser }) => {
  const pages = [await newPhone(browser), await newPhone(browser)];
  const code = await host(pages[0]);
  await join(pages[1], code, 'Ben');
  await deal(pages);
  const before = await cardsOf(pages[1]);
  for (let i = 0; i < 8; i += 1) await pages[1].goto(`/room?code=${code}`, { waitUntil: 'commit' });
  await expect(pages[1].locator('.hand .card')).toHaveCount(11);
  expect(await cardsOf(pages[1])).toEqual(before);
  await expect(pages[0].locator('.player')).toHaveCount(1);
  await expect(pages[0].getByText('Away')).toBeHidden();
});

test('S-096 a phone that was locked comes back to the same hand', async ({ browser }) => {
  const pages = [await newPhone(browser), await newPhone(browser)];
  const code = await host(pages[0]);
  await join(pages[1], code, 'Ben');
  await deal(pages);
  const before = await cardsOf(pages[1]);
  const phone = await pages[1].context().newCDPSession(pages[1]);
  await phone.send('Page.setWebLifecycleState', { state: 'frozen' });
  await pages[0].waitForTimeout(2000);
  await phone.send('Page.setWebLifecycleState', { state: 'active' });
  await expect(pages[1].locator('.hand .card')).toHaveCount(11);
  expect(await cardsOf(pages[1])).toEqual(before);
  await playUntilOver(pages);
});

test('S-124 every colour has its own shape and is named in words', async ({ browser }) => {
  const page = await newPhone(browser);
  await page.goto('/how-to-play');
  const looks = await page.locator('.card').evaluateAll((all) => all.map((c) => [c.dataset.c, c.querySelector('.shape path').getAttribute('d'), c.getAttribute('aria-label')]));
  const colours = ['coral', 'teal', 'violet', 'amber'];
  expect(new Set(colours.map((c) => looks.find(([name]) => name === c)[1])).size).toBe(4);
  for (const [c, , label] of looks) if (c !== 'wild') expect(label.toLowerCase()).toContain(c);
});

test('S-129 many effects at once stay few, and clean up after themselves', async ({ browser }) => {
  const pages = [await newPhone(browser), await newPhone(browser), await newPhone(browser)];
  const code = await host(pages[0]);
  await join(pages[1], code, 'Ben');
  await join(pages[2], code, 'Chloe');
  await pickRules(pages[0], 'Brutal', { cards: 5 });
  await deal(pages);
  await pages[0].evaluate(() => {
    window.most = { ghosts: 0, moments: 0 };
    new MutationObserver(() => {
      window.most.ghosts = Math.max(window.most.ghosts, document.querySelectorAll('.ghost').length);
      window.most.moments = Math.max(window.most.moments, document.querySelectorAll('.moment').length);
    }).observe(document.body, { childList: true, subtree: true });
  });
  for (let i = 0; i < 60; i += 1) {
    for (const page of pages) await takeTurn(page);
    await pages[0].waitForTimeout(100);
  }
  await pages[0].waitForTimeout(2000);
  const most = await pages[0].evaluate(() => window.most);
  expect(most.ghosts).toBeGreaterThan(0);
  expect(most.ghosts).toBeLessThanOrEqual(5);
  expect(most.moments).toBeLessThanOrEqual(1);
  await expect(pages[0].locator('.ghost')).toHaveCount(0);
});

test('S-131 after a crash, one tap returns to the same hand', async ({ browser }) => {
  const pages = [await newPhone(browser), await newPhone(browser)];
  const code = await host(pages[0]);
  await join(pages[1], code, 'Ben');
  await deal(pages);
  const page = pages[0];
  // Makes the next change of turn fail inside React.
  await page.evaluate(() => (Element.prototype.scrollIntoView = () => { throw new Error('test crash'); }));
  for (let i = 0; i < 40 && !(await page.getByText('Something slipped').count()); i += 1) {
    for (const p of pages) await takeTurn(p);
    await page.waitForTimeout(100);
  }
  await page.getByRole('button', { name: 'Reload and return' }).click();
  await expect(page.locator('.hand .card').first()).toBeVisible();
});

test('S-132 a browser that is too old gets a clear message', async ({ browser }) => {
  const page = await newPhone(browser);
  await page.addInitScript(() => delete window.HTMLDialogElement);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'This browser is too old for Wildpile' })).toBeVisible();
});

test('S-135 a saved name, theme and seat cause no mismatch when the page first appears', async ({ browser }) => {
  const page = await newPhone(browser);
  const code = await host(page, 'Zed');
  await page.evaluate(() => localStorage.setItem('wildpile.prefs', JSON.stringify({ ...JSON.parse(localStorage.getItem('wildpile.prefs')), theme: 'dark', lite: true })));
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByRole('link', { name: `Return to table ${code}` })).toBeVisible();
  await page.goto(`/room?code=${code}`);
  await expect(page.getByText('Zed (you)')).toBeVisible();
  expect(page.problems).toEqual([]);
});

test('S-136 after an update, an old page refreshes once and returns to its seat', async ({ browser }) => {
  const page = await newPhone(browser);
  const code = await host(page);
  let loads = 0;
  let isOld = true;
  page.on('load', () => (loads += 1));
  await page.routeWebSocket(/\/ws$/, (socket) => {
    const server = socket.connectToServer();
    server.onMessage((message) => {
      const isHello = isOld && String(message).includes('"hello"');
      if (isHello) isOld = false;
      socket.send(isHello ? '{"type":"hello","v":99}' : message);
    });
  });
  await page.goto(`/room?code=${code}`);
  await expect(page.getByRole('heading', { name: /^Table/ })).toBeVisible();
  expect(loads).toBe(2);
});
