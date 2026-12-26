/** "What just happened" and the labels that appear over icon buttons. */
import { expect } from '@playwright/test';
import { deal, expectNoProblems, host, join, newPhone, takeTurn, test } from './helpers.js';

const WIDE = { viewport: { width: 1100, height: 800 } };

test('the newest move is on top, ten at a time, with a picture for each kind', async ({ browser }) => {
  const pages = [await newPhone(browser, { viewport: { width: 390, height: 844 } }), await newPhone(browser)];
  await join(pages[1], await host(pages[0], 'Asha'), 'Ben');
  await deal(pages);
  const [page] = pages;
  const rows = page.locator('.activity li');
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByText('What just happened').click();
  for (let i = 0; i < 80 && !(await page.getByRole('button', { name: /^See \d+ more/ }).count()); i += 1) {
    for (const p of pages) await takeTurn(p);
    await page.waitForTimeout(100);
  }
  await expect(rows).toHaveCount(10);
  await expect(rows.first().getByText('Latest')).toBeVisible();
  await expect(page.getByText('Latest')).toHaveCount(1);
  await page.locator('details').evaluate((el) => el.scrollIntoView());
  await page.screenshot({ path: 'test-results/look/activity.png' });
  const newest = await page.locator('.last-move').textContent();
  expect(newest.endsWith(await rows.first().locator('.grow').textContent()), 'the top row is the last move').toBe(true);
  await page.getByRole('button', { name: /^See \d+ more/ }).click();
  expect(await rows.count()).toBeGreaterThan(10);
  await expectNoProblems(pages);
});

test('resting the mouse on an icon says what it does, also inside a panel', async ({ browser }) => {
  const pages = [await newPhone(browser, WIDE), await newPhone(browser)];
  await join(pages[1], await host(pages[0], 'Asha'), 'Ben');
  const [page] = pages;
  const tip = page.locator('.tip');
  await expect(tip).toBeHidden();
  for (const [button, text] of [['Change my name or character', 'Edit my name and character'], ['Move Ben up', 'Reorder: move up'], ['Options for Ben', 'Make leader or remove'], ['Cards and rules', 'Cards and rules']]) {
    await page.getByRole('button', { name: button }).hover();
    await expect(tip).toHaveText(text);
    await expect(tip).toBeVisible();
    if (button.startsWith('Move')) await page.screenshot({ path: 'test-results/look/tip.png' });
  }
  await page.mouse.move(2, 400);
  await expect(tip).toBeHidden();
  await page.getByRole('button', { name: 'Change my name or character' }).click();
  await page.getByRole('button', { name: 'Close' }).hover();
  await expect(tip).toHaveText('Close');
  await expect(tip).toBeVisible();
  await page.screenshot({ path: 'test-results/look/tip-panel.png' });
  await expectNoProblems(pages);
});
