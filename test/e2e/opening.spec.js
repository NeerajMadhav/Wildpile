/** The real start of a round: a countdown, then cards dealt one at a time. Runs on a server with the opening switched on. */
import { expect } from '@playwright/test';
import { expectNoProblems, host, join, newPhone, test } from './helpers.js';

const cards = (page) => page.locator('.hand .card').count();

test('three, two, one, then one card each in turn, and only then can anyone play', async ({ browser }) => {
  const pages = [await newPhone(browser, { viewport: { width: 390, height: 844 } }), await newPhone(browser), await newPhone(browser)];
  const code = await host(pages[0], 'Asha');
  await join(pages[1], code, 'Ben');
  await join(pages[2], code, 'Chloe');
  await pages[0].getByRole('button', { name: 'Deal the cards' }).click();
  await expect(pages[0].locator('.countdown')).toHaveText('3');
  expect(await cards(pages[0])).toBe(0);
  await expect(pages[0].locator('.table[data-my-turn]')).toHaveCount(0);
  await pages[0].screenshot({ path: 'test-results/look/countdown.png' });
  await expect(pages[0].locator('.countdown')).toHaveText('1', { timeout: 3000 });
  await expect(pages[0].getByText('Dealing the cards…')).toBeVisible();

  const seen = new Set();
  let isLevel = true;
  for (let i = 0; i < 200 && (await pages[0].getByText('Dealing the cards…').count()); i += 1) {
    const now = await pages[0].evaluate(() => [document.querySelectorAll('.hand .card').length, ...[...document.querySelectorAll('.player .count')].map((c) => Number(c.textContent))]);
    seen.add(now[0]);
    isLevel &&= Math.max(...now) - Math.min(...now) <= 1;
    if (i === 12) await pages[0].screenshot({ path: 'test-results/look/dealing.png' });
    await pages[0].waitForTimeout(40);
  }
  expect(isLevel, 'nobody is ever more than one card ahead').toBe(true);
  expect(seen.size, 'cards arrive one by one').toBeGreaterThanOrEqual(6);
  for (const page of pages) {
    await expect(page.locator('.hand .card')).toHaveCount(9);
    await expect(page.locator('.discard .card').last()).toBeVisible();
    await expect(page.getByRole('timer')).toBeVisible();
  }
  await expectNoProblems(pages);
});

test('refreshing in the middle of the deal joins it where it is', async ({ browser }) => {
  const pages = [await newPhone(browser), await newPhone(browser)];
  const code = await host(pages[0], 'Asha');
  await join(pages[1], code, 'Ben');
  await pages[0].getByRole('button', { name: 'Deal the cards' }).click();
  await expect(pages[1].locator('.countdown')).toHaveText('2', { timeout: 3000 });
  await pages[1].reload();
  for (const page of pages) await expect(page.locator('.hand .card')).toHaveCount(11, { timeout: 8000 });
  await expect(pages[1].getByRole('timer')).toBeVisible();
  await expectNoProblems(pages);
});

test('with motion switched off, the same steps appear without movement', async ({ browser }) => {
  const pages = [await newPhone(browser, { reducedMotion: 'reduce' }), await newPhone(browser)];
  const code = await host(pages[0], 'Asha');
  await join(pages[1], code, 'Ben');
  await pages[0].getByRole('button', { name: 'Deal the cards' }).click();
  await expect(pages[0].locator('.countdown')).toBeVisible();
  await expect(pages[0].locator('.hand .card')).toHaveCount(11, { timeout: 8000 });
  expect(await pages[0].locator('.ghost').count()).toBe(0);
});
