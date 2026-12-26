/** The four newer styles, played on real screens: teams, truths and dares, masked cards and power. */
import { deal, expectNoProblems, host, join, newPhone, pickRules, playUntilOver, test } from './helpers.js';
import { expect } from '@playwright/test';

test.describe.configure({ mode: 'parallel' }); // Four independent tables.

async function table(browser, names, style, options) {
  const pages = [];
  for (const name of names) pages.push(await newPhone(browser));
  const code = await host(pages[0], names[0]);
  for (let i = 1; i < names.length; i += 1) await join(pages[i], code, names[i]);
  await pickRules(pages[0], style, options);
  return pages;
}

test('Team Up needs four players, shows the teams, and a whole round finishes', async ({ browser }) => {
  test.setTimeout(150_000);
  const pages = await table(browser, ['Ana', 'Ben', 'Cy'], 'Team Up', { cards: 3 });
  await expect(pages[0].getByRole('button', { name: 'Waiting for one more player' })).toBeDisabled();
  const code = new URL(pages[0].url()).searchParams.get('code');
  pages.push(await newPhone(browser));
  await join(pages[3], code, 'Dee');
  await expect(pages[0].locator('.team-badge')).toHaveCount(4);
  await deal(pages);
  await expect(pages[0].locator('.player', { hasText: 'Cy' })).toContainText('Partner');
  await playUntilOver(pages);
  await expect(pages[0].locator('.results h1')).toContainText(/team won|won!/);
  await expectNoProblems(pages);
});

test('Truth or Dare: everyone can add up to three of each, and a round finishes', async ({ browser }) => {
  test.setTimeout(150_000);
  const [ana, ben] = await table(browser, ['Ana', 'Ben'], 'Truth or Dare', { cards: 3 });
  for (const [i, text] of ['Best trip ever?', 'Worst haircut?', 'Secret talent?'].entries()) {
    await ana.getByRole('button', { name: /Add a truth/ }).click();
    await ana.getByLabel('Your truth').fill(text);
    await ana.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(ana.locator('.own-line')).toHaveCount(i + 1);
  }
  await expect(ana.getByRole('button', { name: /Add a truth/ })).toBeDisabled();
  await ana.getByRole('button', { name: /Add a dare/ }).click();
  await ana.getByLabel('Your dare').fill('Hum a song');
  await ana.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(ben.getByText('The table has added 4 so far.')).toBeVisible();
  await expect(ben.getByText('Hum a song')).toHaveCount(0);
  await ana.getByRole('button', { name: 'Remove: Worst haircut?' }).click();
  await expect(ben.getByText('The table has added 3 so far.')).toBeVisible();
  await deal([ana, ben]);
  await playUntilOver([ana, ben]);
  await expectNoProblems([ana, ben]);
});

for (const style of ['Bluff', 'Power Up']) {
  test(`${style}: a whole round finishes`, async ({ browser }) => {
    test.setTimeout(150_000);
    const pages = await table(browser, ['Ana', 'Ben', 'Cy'], style, { cards: 5 });
    await deal(pages);
    await playUntilOver(pages);
    await expectNoProblems(pages);
  });
}
