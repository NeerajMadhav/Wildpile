/** Joining during a round, reading cards, sorting, and changing your character, all through the real screen. */
import { expect } from '@playwright/test';
import { deal, expectNoProblems, host, join, newPhone, pickRules, test } from './helpers.js';

async function lateJoin(browser, pages, name = 'Late') {
  const late = await newPhone(browser, { viewport: { width: 390, height: 844 } });
  await late.goto(`/room?code=${pages.code}`);
  await late.getByLabel('Your name').fill(name);
  await late.getByRole('button', { name: 'Take a seat' }).click();
  return late;
}
async function table(browser, names) {
  const pages = [];
  for (const [i, name] of names.entries()) {
    pages.push(await newPhone(browser, { viewport: { width: 390, height: 844 } }));
    if (i) await join(pages[i], pages.code, name);
    else pages.code = await host(pages[0], name);
  }
  return pages;
}

test('the table votes to keep playing: the newcomer gets the average plus one', async ({ browser }) => {
  const pages = await table(browser, ['Asha', 'Ben', 'Chloe']);
  await deal(pages);
  const late = await lateJoin(browser, pages);
  await expect(late.getByText('The table is deciding how you join.')).toBeVisible();
  await expect(pages[0].getByText('Late wants to join!')).toBeVisible();
  await pages[0].screenshot({ path: 'test-results/look/vote.png' });
  await pages[0].getByRole('button', { name: 'Keep playing' }).click();
  await expect(pages[1].getByText('1 of 3 voted')).toBeVisible();
  await pages[1].getByRole('button', { name: 'Keep playing' }).click();
  await expect(late.locator('.hand .card')).toHaveCount(10);
  await expect(pages[2].getByText('Late wants to join!')).toBeHidden();
  await expect(pages[0].locator('.hand .card')).toHaveCount(9); // Three players start with two extra.
  await expectNoProblems([...pages, late]);
});

test('the table votes to start over: everyone gets new cards', async ({ browser }) => {
  const pages = await table(browser, ['Asha', 'Ben']);
  await deal(pages);
  const late = await lateJoin(browser, pages);
  for (const page of pages) await page.getByRole('button', { name: 'Start over' }).click();
  for (const page of [...pages, late]) await expect(page.locator('.hand .card')).toHaveCount(9);
  await expect(pages[0].locator('.player')).toHaveCount(2);
});

test('press and hold explains a card without playing it, and the i button explains the whole game', async ({ browser }) => {
  const pages = await table(browser, ['Asha', 'Ben']);
  await pickRules(pages[0], 'Brutal');
  await deal(pages);
  for (const page of pages) {
    const card = page.locator('.hand .card').last();
    const name = (await card.getAttribute('aria-label')).split(',')[0];
    const box = await card.boundingBox();
    await page.mouse.move(box.x + 12, box.y + 20);
    await page.mouse.down();
    await expect(page.getByRole('dialog', { name })).toBeVisible();
    await page.mouse.up();
    await page.waitForTimeout(150);
    await expect(page.getByRole('dialog', { name }), 'letting go keeps it open').toBeVisible();
    await expect(page.locator('.hand .card')).toHaveCount(7);
    await page.getByRole('button', { name: 'Close' }).click();
  }
  const [page] = pages;
  await page.locator('.discard .card').last().click();
  await expect(page.locator('.card-info')).toBeVisible();
  await page.screenshot({ path: 'test-results/look/card-info.png' });
  await page.getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: 'Cards and rules' }).click();
  const guide = page.getByRole('dialog', { name: 'Cards and rules' });
  for (const text of ['Number cards', 'Action cards', 'Power cards', 'Skip everyone', 'Swap your whole hand with a player you choose.', 'Turn timer']) await expect(guide.getByText(text).first()).toBeVisible();
  await page.screenshot({ path: 'test-results/look/guide.png' });
  await expectNoProblems(pages);
});

test('a tap still plays right after a hold was closed', async ({ browser }) => {
  const pages = await table(browser, ['Asha', 'Ben']);
  await pickRules(pages[0], 'Just Cards');
  await deal(pages);
  const card = pages[0].locator('.hand .card').first();
  const box = await card.boundingBox();
  await pages[0].mouse.move(box.x + 12, box.y + 30);
  await pages[0].mouse.down();
  await expect(pages[0].locator('.card-info')).toBeVisible();
  await pages[0].mouse.up();
  await pages[0].keyboard.press('Escape');
  await expect(pages[0].locator('.is-chosen')).toHaveCount(0);
  await card.click({ position: { x: 12, y: 30 } });
  await expect(pages[0].locator('.is-chosen')).toHaveCount(1);
});

test('the sort button goes through every order, and Random keeps its places', async ({ browser }) => {
  const pages = await table(browser, ['Asha', 'Ben']);
  await pickRules(pages[0], 'Classic', { cards: 20 });
  await deal(pages);
  const [page] = pages;
  const order = () => page.locator('.hand .card').evaluateAll((all) => all.map((c) => c.dataset.card).join());
  const seen = { color: await order() };
  for (const next of ['number', 'random', 'dealt']) {
    await page.getByRole('button', { name: /^Sort my cards/ }).click();
    await page.waitForTimeout(150);
    seen[next] = await order();
    await page.screenshot({ path: `test-results/look/sort-${next}.png` });
  }
  expect(new Set(Object.values(seen)).size).toBe(4);
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('combobox', { name: 'Sort my cards' }).selectOption({ label: 'Random' });
  await page.getByRole('button', { name: 'Close' }).click();
  const mixed = await order();
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: 'Close' }).click();
  expect(await order()).toBe(mixed);
});

test('a character can be built from colours, shapes, faces and extras, also at the table', async ({ browser }) => {
  const pages = await table(browser, ['Asha', 'Ben']);
  await pages[0].getByRole('button', { name: 'Change my name or character' }).click();
  for (const part of ['Blue', 'Cat', 'Cool', 'Crown']) await pages[0].getByRole('radio', { name: part }).click();
  await pages[0].screenshot({ path: 'test-results/look/character.png' });
  await pages[0].getByLabel('Your name').fill('Asha the Great');
  await pages[0].getByRole('button', { name: 'Save' }).click();
  await expect(pages[1].getByText('Asha the Great', { exact: true })).toBeVisible();
  await expect(pages[1].locator('.people .avatar').first().locator('path').first()).toHaveAttribute('fill', '#2766c8');
  await expectNoProblems(pages);
});

test('the leader can make newcomers wait for the next round', async ({ browser }) => {
  const pages = await table(browser, ['Asha', 'Ben']);
  await pages[0].getByRole('button', { name: 'Change rules' }).click();
  await pages[0].getByLabel(/^When someone joins mid-game/).selectOption('wait');
  await pages[0].getByRole('button', { name: 'Use these rules' }).click();
  await deal(pages);
  const late = await lateJoin(browser, pages);
  await expect(late.getByText('You’ll get cards when the next round starts.')).toBeVisible();
  await expect(pages[0].getByText('Late wants to join!')).toHaveCount(0);
});
