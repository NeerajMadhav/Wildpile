/** How cards move: played ones hover before they drop, drawn ones turn over first, and the rest glide aside. */
import { expect } from '@playwright/test';
import { deal, expectNoProblems, host, join, newPhone, test } from './helpers.js';

async function table(browser, options) {
  const pages = [await newPhone(browser, { viewport: { width: 390, height: 844 }, ...options }), await newPhone(browser)];
  await join(pages[1], await host(pages[0], 'Asha'), 'Ben');
  await deal(pages);
  return pages;
}

/** Records, frame by frame, how far above its place the watched card is. */
const film = (page, selector) => page.evaluate((what) => {
  window.film = [];
  const start = performance.now();
  const frame = () => {
    const card = document.querySelector(what);
    const moving = card?.getAnimations().find((a) => a.playState === 'running' && a.id !== 'glide' && !a.transitionProperty);
    if (moving) window.film.push(new DOMMatrix(getComputedStyle(card).transform).f);
    if (performance.now() - start < 2500) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}, selector);

test('drawing and playing both have a short, natural pause, and the hand glides', async ({ browser }) => {
  const pages = await table(browser);
  const mover = (await pages[0].locator('.table[data-my-turn]').count()) ? pages[0] : pages[1];
  const before = await mover.locator('.hand .card').evaluateAll((all) => all.map((c) => c.dataset.card));

  await mover.evaluate(() => {
    window.glides = 0;
    const { animate } = Element.prototype;
    Element.prototype.animate = function count(frames, options) {
      if (options.id === 'glide') window.glides += 1;
      return animate.call(this, frames, options);
    };
  });
  const canPlay = mover.locator('.hand .can-play').first();
  if (await canPlay.count()) {
    await film(mover, '.discard .card:last-child');
    await canPlay.click({ position: { x: 14, y: 24 } }); // Its corner always shows, even when others overlap it.
    await mover.waitForTimeout(1200);
    const heights = await mover.evaluate(() => window.film);
    const hovering = heights.filter((y) => y < -14 && y > -20).length;
    expect(heights.length, 'the card travels').toBeGreaterThan(10);
    expect(hovering, 'it waits above the pile before it drops').toBeGreaterThan(2);
  } else {
    await mover.getByRole('button', { name: 'Draw', exact: true }).click();
    await expect.poll(() => mover.locator('.hand .card').evaluateAll((all, old) => all.filter((c) => !old.includes(c.dataset.card)).length, before)).toBeGreaterThan(0);
  }
  expect(await mover.evaluate(() => window.glides), 'the other cards move over').toBeGreaterThan(0);
  await mover.waitForTimeout(1500);
  expect(await mover.locator('.ghost').count(), 'nothing is left behind').toBe(0);
  await expectNoProblems(pages);
});

test('without motion, everything still happens at once', async ({ browser }) => {
  const pages = await table(browser, { reducedMotion: 'reduce' });
  await pages[0].getByRole('button', { name: /^Sort my cards/ }).click();
  expect(await pages[0].evaluate(() => document.getAnimations().length)).toBe(0);
});
