/** Shows every signature moment on a real table and saves a picture of each (test-results/look/moment-*.png). */
import { expect } from '@playwright/test';
import { deal, host, join, newPhone, test } from './helpers.js';

const play = (card) => ({ type: 'play', cards: [{ id: 'none', c: 'coral', ...card }] });
/** [name, events, changes to the game, kind of moment]. `me`, `ben` and `chloe` are filled in on the page. */
const MOMENTS = [
  ['draw2', [play({ k: 'draw', n: 2 })], { penalty: { total: 2 }, turn: 'ben' }, 'draw'],
  ['draw4', [play({ k: 'wilddraw', n: 4, c: 'teal' })], { penalty: { total: 4 }, turn: 'me' }, 'draw'],
  ['draw12', [play({ k: 'draw', n: 2 })], { penalty: { total: 12 }, turn: 'ben' }, 'draw'],
  ['skip', [play({ k: 'skip', c: 'teal' })], { turn: 'chloe', direction: 1 }, 'skip'],
  ['skipall', [play({ k: 'skipall', c: 'amber' })], { turn: 'me' }, 'skipall'],
  ['reverse', [play({ k: 'reverse', c: 'violet' })], { turn: 'chloe' }, 'reverse'],
  ['wild', [play({ k: 'wild', c: null })], { turn: 'me', phase: 'color' }, 'wild'],
  ['wildcolor', [play({ k: 'wildcolor', c: null })], { turn: 'me', phase: 'color' }, 'wildcolor'],
  ['color', [{ type: 'color', player: 'me', color: 'amber' }], { turn: 'ben', penalty: null }, 'color'],
  ['flip', [{ type: 'flip', side: 'dark' }], {}, 'flip'],
  ['swap', [{ type: 'swap', player: 'ben', target: 'me' }], {}, 'swap'],
  ['rotate', [{ type: 'rotate' }], {}, 'rotate'],
  ['take3', [{ type: 'penalty', player: 'ben', count: 3 }], {}, 'haul'],
  ['take10', [{ type: 'penalty', player: 'me', count: 10 }], {}, 'haul'],
  ['call', [{ type: 'call', player: 'ben' }], {}, 'call'],
  ['caught', [{ type: 'caught', player: 'ben', by: 'me', count: 2 }], {}, 'caught'],
  ['bluff', [{ type: 'challenge', player: 'me', target: 'ben', won: true, count: 4 }], {}, 'bluff'],
  ['out', [{ type: 'out', player: 'chloe' }], {}, 'out'],
];

test('every action card has its own moment, which ends by itself and never blocks a tap', async ({ browser }) => {
  test.setTimeout(150_000); // Eighteen scenes, one after another.
  const pages = [await newPhone(browser, { viewport: { width: 390, height: 844 } }), await newPhone(browser), await newPhone(browser)];
  let toPage = null;
  let last = null;
  await pages[0].routeWebSocket(/\/ws$/, (route) => {
    const server = route.connectToServer();
    toPage = route;
    server.onMessage((data) => {
      const message = JSON.parse(data);
      if (message.type === 'welcome') last = { me: message.you };
      if (message.type === 'state') Object.assign(last, message.changed, { sequence: message.sequence });
      route.send(data);
    });
  });
  const code = await host(pages[0], 'Asha');
  await join(pages[1], code, 'Ben');
  await join(pages[2], code, 'Chloe');
  await deal(pages);
  const ids = { me: last.me, ben: last.players[1].id, chloe: last.players[2].id };
  const real = (value) => JSON.parse(JSON.stringify(value).replace(/"(me|ben|chloe)"/g, (_, name) => `"${ids[name]}"`));
  const layer = pages[0].locator('.moment');
  for (const [name, events, game, kind] of MOMENTS) {
    last.sequence += 1;
    const filled = real(events).map((e) => ({ player: ids.me, ...e }));
    toPage.send(JSON.stringify({ type: 'state', sequence: last.sequence, changed: { game: { ...last.game, ...real(game) } }, events: filled }));
    // It waits for the played card to land, then only stays a second, so look for it on every frame.
    await pages[0].waitForFunction((k) => document.querySelector('.moment')?.dataset.kind === k, kind);
    await pages[0].waitForTimeout(520);
    await pages[0].screenshot({ path: `test-results/look/moment-${name}.png` });
    const box = await layer.boundingBox();
    expect(box.x, `${name} fits`).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width, `${name} fits`).toBeLessThanOrEqual(390);
    const isBlocked = await pages[0].evaluate(() => Boolean(document.elementFromPoint(195, 340)?.closest('.moment-layer')));
    expect(isBlocked, `${name} lets taps through`).toBe(false);
    await expect(layer).toHaveCount(0, { timeout: 2500 });
  }

  // Two moves right after each other: the first stamp still stays up for a full second.
  const kinds = pages[0].evaluate(() => new Promise((resolve) => {
    const seen = {};
    const start = performance.now();
    const look = () => {
      const kind = document.querySelector('.moment')?.dataset.kind;
      const now = performance.now();
      if (kind) seen[kind] = [seen[kind]?.[0] ?? now, now];
      if (now - start < 5000) requestAnimationFrame(look);
      else resolve(Object.fromEntries(Object.entries(seen).map(([k, [from, to]]) => [k, to - from])));
    };
    look();
  }));
  for (const [events, wait] of [[[play({ k: 'draw', n: 2 })], 600], [[{ type: 'flip', side: 'dark' }], 0]]) {
    last.sequence += 1;
    toPage.send(JSON.stringify({ type: 'state', sequence: last.sequence, changed: { game: { ...last.game, turn: ids.ben } }, events: events.map((e) => ({ player: ids.me, ...e })) }));
    await pages[0].waitForTimeout(wait);
  }
  const shown = await kinds;
  expect(shown.draw).toBeGreaterThan(1000);
  expect(shown.flip).toBeGreaterThan(1000);
});
