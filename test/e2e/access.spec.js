/** S-123 to S-126: screen readers, keyboard, large text and reduced motion. */
import AxeBuilder from '@axe-core/playwright';
import { expect } from '@playwright/test';
import { deal, host, join, newPhone, playUntilOver, test } from './helpers.js';

// It reads the corner and middle of a card as one text ("66"). The real label, "Coral 6", does contain the 6.
const NOT_USEFUL = ['label-content-name-mismatch'];

async function check(page, where) {
  await page.waitForTimeout(700); // Fades change contrast while they run.
  const { violations } = await new AxeBuilder({ page }).disableRules(NOT_USEFUL).analyze();
  expect.soft(violations.map((v) => `${where}: ${v.id} ${v.nodes.map((n) => `${n.target} ${n.any[0]?.message ?? ''}`).slice(0, 3)}`)).toEqual([]);
}

for (const colorScheme of ['light', 'dark']) {
  test(`S-125 every screen passes the automatic accessibility check (${colorScheme})`, async ({ browser }) => {
    const pages = [await newPhone(browser, { colorScheme }), await newPhone(browser, { colorScheme })];
    await pages[0].goto('/how-to-play');
    await check(pages[0], 'how to play');
    await pages[0].goto('/');
    await check(pages[0], 'home');
    const code = await host(pages[0]);
    await pages[1].goto(`/room?code=${code}`);
    await check(pages[1], 'join');
    await join(pages[1], code, 'Ben');
    await check(pages[0], 'lobby');
    await pages[0].getByRole('button', { name: 'Change rules' }).click();
    await pages[0].getByText('Customize every rule').click();
    await check(pages[0], 'rules');
    await pages[0].getByRole('button', { name: 'Close' }).click();
    await deal(pages);
    for (const page of pages) await check(page, 'table');
    await playUntilOver(pages);
    await pages[0].waitForTimeout(3500);
    await check(pages[0], 'results');
  });
}

test('S-125 a turn can be played with only the keyboard', async ({ browser }) => {
  const pages = [await newPhone(browser), await newPhone(browser)];
  const code = await host(pages[0]);
  await join(pages[1], code, 'Ben');
  await deal(pages);
  const current = (await pages[0].locator('.table[data-my-turn]').count()) ? pages[0] : pages[1];
  await expect(current.getByRole('status').filter({ hasText: 'Your turn' })).toBeVisible();
  const before = await current.locator('.last-move').textContent();
  for (let i = 0; i < 30; i += 1) {
    await current.keyboard.press('Tab');
    if (await current.evaluate(() => document.activeElement.matches('.can-play, .actions .button'))) break;
  }
  await current.keyboard.press('Enter');
  await expect(current.locator('.last-move')).not.toHaveText(before);
});

test('S-123 S-126 large text and reduced motion keep every main action usable', async ({ browser }) => {
  const options = { viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' };
  const pages = [await newPhone(browser, options), await newPhone(browser, options)];
  const code = await host(pages[0]);
  await join(pages[1], code, 'Ben');
  await deal(pages);
  for (const page of pages) await page.addStyleTag({ content: 'html { font-size: 150% }' });
  await playUntilOver(pages);
  await expect(pages[0].getByRole('button', { name: 'Play again' })).toBeVisible();
  for (const page of pages) expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});
