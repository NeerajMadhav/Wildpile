/** The main journeys, in every browser and on both builds. */
import { expect } from '@playwright/test';
import { deal, expectNoProblems, host, join, newPhone, pickRules, playUntilOver, test } from './helpers.js';

test('AC-1 AC-9 S-137 host, join, change stacking, play a whole round and go again', async ({ browser }) => {
  test.setTimeout(180_000); // Some rounds are simply long.
  const pages = [await newPhone(browser), await newPhone(browser), await newPhone(browser)];
  const code = await host(pages[0], 'Asha');
  await expect(pages[0].getByRole('button', { name: 'Waiting for one more player' })).toBeDisabled();
  await join(pages[1], code, 'Ben');
  await join(pages[2], code.toLowerCase(), 'Chloe');
  await pickRules(pages[0], 'Classic', { cards: 4, stacking: 'higher' });
  await expect(pages[1].getByText('Stack draw cards: Same or higher: +4 on +2')).toBeVisible();
  await expect(pages[2].getByText('4 cards each')).toBeVisible();
  await deal(pages);
  for (const page of pages) await expect(page.locator('.hand .card')).toHaveCount(4);
  await playUntilOver(pages);
  for (const page of pages) await expect(page.getByRole('heading', { name: /won/ })).toBeVisible();
  await deal(pages);
  for (const page of pages) await expect(page.locator('.hand .card')).toHaveCount(4);
  await expectNoProblems(pages);
});

test('AC-11 S-091 S-122 S-133 S-134 refresh, Back and Home all keep the same hand', async ({ browser }) => {
  const pages = [await newPhone(browser), await newPhone(browser)];
  const code = await host(pages[0]);
  await join(pages[1], code, 'Ben');
  await deal(pages);
  const cards = () => pages[1].locator('.hand .card').evaluateAll((all) => all.map((c) => c.dataset.card));
  const before = await cards();
  await pages[1].reload();
  await expect(pages[1].locator('.hand .card')).toHaveCount(11);
  expect(await cards()).toEqual(before);

  await pages[1].locator('.table-top').click({ position: { x: 120, y: 20 } }); // Browsers only honour the guard after a tap.
  await pages[1].goBack();
  await expect(pages[1].getByRole('heading', { name: 'Leave the table?' })).toBeVisible();
  await pages[1].getByRole('button', { name: 'Go to the start, keep my seat' }).click();
  await pages[1].getByRole('link', { name: `Return to table ${code}` }).click();
  await expect(pages[1].locator('.hand .card')).toHaveCount(11);
  expect(await cards()).toEqual(before);
  await expectNoProblems(pages);
});

test('AC-8 Just Cards: play anything, take back, give, show, and undo', async ({ browser }) => {
  const pages = [await newPhone(browser), await newPhone(browser)];
  const code = await host(pages[0]);
  await join(pages[1], code, 'Ben');
  await pickRules(pages[0], 'Just Cards', { cards: 5 });
  await deal(pages);
  const hand = pages[0].locator('.hand .card');
  await hand.first().click();
  await pages[0].getByRole('button', { name: 'Play', exact: true }).click();
  await expect(hand).toHaveCount(4);
  await pages[0].getByRole('button', { name: 'Take back' }).click();
  await expect(hand).toHaveCount(5);
  await hand.first().click();
  await pages[0].getByRole('button', { name: 'Give' }).click();
  await pages[0].getByRole('button', { name: /^Ben/ }).click();
  await expect(pages[1].locator('.hand .card')).toHaveCount(6);
  await pages[1].getByRole('button', { name: 'More' }).click();
  await pages[1].getByRole('button', { name: 'Undo (ask)' }).click();
  await pages[0].getByRole('button', { name: 'Agree' }).click();
  await expect(hand).toHaveCount(5);
  await pages[0].getByRole('button', { name: 'Menu' }).click();
  await pages[0].getByRole('button', { name: 'End round' }).click();
  await pages[0].getByRole('button', { name: 'End the round' }).click();
  await expect(pages[1].getByRole('heading', { name: 'A tie' })).toBeVisible();
  await expectNoProblems(pages);
});
