/** Saves pictures of every screen for people to review (test-results/look). Checks nothing spills off the side. */
import { expect } from '@playwright/test';
import { deal, host, join, newPhone, pickRules, playUntilOver, takeTurn, test } from './helpers.js';

const SIZES = { small: [320, 568], phone: [390, 844], sideways: [740, 360], tablet: [820, 1180], tabletside: [1180, 820], laptop: [1366, 768], short: [1280, 600], desktop: [1920, 1080] };
const NAMES = ['Asha', 'Ben', 'Chloe', 'Dev', 'Elif', 'Femi', 'Grace', 'Hiro', 'Ines', 'Jamal', 'Kim', 'Leo', 'Maya', 'Bartholomew Lee', 'Omar'];

async function shoot(page, name, sizes = Object.keys(SIZES)) {
  for (const size of sizes) {
    const [width, height] = SIZES[size];
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(350);
    await page.screenshot({ path: `test-results/look/${name}-${size}.png` });
    const spill = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(spill, `${name} at ${size} spills sideways`).toBeLessThanOrEqual(0);
    // On the table, nothing you need may be cut off or covered by something else.
    const hidden = await page.evaluate(() => (document.querySelector('.results, dialog[open], .reaction-menu') ? [] : [...document.querySelectorAll('.pile, .discard .card:last-child, .turn, .hand-row:first-child .card:first-child, .actions .button, .player.is-turn')])
      .filter((element) => {
        const box = element.getBoundingClientRect();
        // In a two-row hand, the second row covers the lower half of the first on purpose.
        const down = element.matches('.hand .card') ? 24 : box.height / 2;
        const top = document.elementFromPoint(box.left + Math.min(20, box.width / 2), box.top + down);
        return box.top < 0 || box.bottom > innerHeight + 1 || !(element.contains(top) || top?.contains(element));
      }).map((element) => element.className));
    expect(hidden, `${name} at ${size} hides`).toEqual([]);
  }
}

test('S-119 S-120 S-121 every screen at every size, with 15 players and large hands', async ({ browser }) => {
  test.setTimeout(180_000);
  const pages = [];
  for (let i = 0; i < 15; i += 1) pages.push(await newPhone(browser, { colorScheme: i === 1 ? 'dark' : 'light' }));
  await pages[0].goto('/');
  await shoot(pages[0], 'home', ['small', 'phone', 'laptop']);
  const code = await host(pages[0], NAMES[0]);
  await pages[1].goto(`/room?code=${code}`);
  await shoot(pages[1], 'join-dark', ['phone']);
  for (let i = 1; i < 4; i += 1) await join(pages[i], code, NAMES[i]);
  await shoot(pages[0], 'lobby', ['small', 'tablet', 'laptop', 'desktop', 'phone']);
  await pages[0].getByRole('button', { name: 'Invite friends' }).click();
  await pages[0].locator('img.qr').waitFor();
  await shoot(pages[0], 'invite', ['phone']);
  await pages[0].getByRole('button', { name: 'Close' }).click();
  await pages[0].getByRole('button', { name: 'Change rules' }).click();
  await shoot(pages[0], 'rules', ['laptop', 'phone']);
  await pages[0].getByRole('button', { name: 'Close' }).click();
  await deal(pages.slice(0, 4));
  await pages[1].waitForTimeout(600);
  await shoot(pages[1], 'four');
  for (let i = 0; i < 5; i += 1) for (const page of pages.slice(0, 4)) await takeTurn(page); // Too few moves for anyone to finish.
  const mover = async () => {
    for (;;) for (const page of pages.slice(0, 4)) if (await page.locator('.table[data-my-turn]').count()) return page;
  };
  await shoot(await mover(), 'my-turn');
  await playUntilOver(pages.slice(0, 4));
  await pages[0].waitForTimeout(2300);
  await shoot(pages[0], 'results', ['small', 'phone', 'sideways', 'desktop']);

  await pages[0].getByRole('button', { name: 'Change rules or players' }).click();
  for (let i = 4; i < 15; i += 1) await join(pages[i], code, NAMES[i]);
  await pickRules(pages[0], 'Two-Sided', { cards: 25 });
  await deal(pages);
  await shoot(pages[0], 'fifteen');
  for (const size of ['small', 'phone', 'sideways']) {
    await pages[0].setViewportSize({ width: SIZES[size][0], height: SIZES[size][1] });
    for (const part of ['.hand', '.turn', '.discard']) await expect(pages[0].locator(part)).toBeInViewport({ ratio: 0.95 });
    const last = pages[0].locator('.hand .card').last();
    await last.scrollIntoViewIfNeeded();
    await expect(last).toBeInViewport({ ratio: 0.9 });
  }
});

test('pictures of the menus, Just Cards and choosing a colour', async ({ browser }) => {
  const pages = [await newPhone(browser), await newPhone(browser)];
  const code = await host(pages[0], 'Asha');
  await join(pages[1], code, 'Ben');
  await pickRules(pages[0], 'Just Cards');
  await deal(pages);
  await pages[0].locator('.hand .card').nth(1).click();
  await shoot(pages[0], 'free', ['small', 'phone']);
  await pages[0].locator('.hand .card').nth(1).click();
  await pages[0].getByRole('button', { name: 'More' }).click();
  await shoot(pages[0], 'free-more', ['phone']);
  await pages[0].getByRole('button', { name: 'Close' }).click();
  await pages[0].getByRole('button', { name: 'Send a reaction' }).click();
  await shoot(pages[0], 'reactions', ['small']);
  await pages[0].getByRole('button', { name: 'Laugh' }).click();
  await pages[0].getByRole('button', { name: 'Menu' }).click();
  await shoot(pages[0], 'menu', ['phone', 'laptop']);
  await pages[0].goto('/how-to-play');
  await shoot(pages[0], 'how', ['phone']);
});
