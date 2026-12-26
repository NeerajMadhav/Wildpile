/** Every style and special action through the real buttons, with each phone's screen compared to the others. */
import { expect } from '@playwright/test';
import { deal, expectNoProblems, host, join, newPhone, pickRules, playUntilOver, takeTurn, test } from './helpers.js';

async function table(browser, names = ['Asha', 'Ben', 'Chloe'], options = {}) {
  const pages = [];
  for (const [i, name] of names.entries()) {
    pages.push(await newPhone(browser, options));
    if (i) await join(pages[i], pages.code, name);
    else pages.code = await host(pages[0], name);
  }
  return pages;
}

/** Opens Customize and changes rules by their visible names: true/false, a number, or an option's text. */
async function customize(page, changes) {
  await page.getByRole('button', { name: 'Change rules' }).click();
  const sheet = page.getByRole('dialog');
  await sheet.getByText('Customize every rule').click();
  for (const [name, value] of Object.entries(changes)) {
    if (typeof value === 'boolean') await sheet.getByRole('checkbox', { name: new RegExp(`^${name}`) }).setChecked(value);
    else if (typeof value === 'number') await sheet.getByRole('textbox', { name, exact: true }).fill(String(value));
    else await sheet.getByRole('combobox', { name: new RegExp(`^${name}`) }).selectOption({ label: value });
  }
  await sheet.getByRole('button', { name: 'Use these rules' }).click();
  await expect(sheet).toBeHidden();
}

/** What a phone shows that must be the same for everyone. */
const shared = (page) => page.evaluate(() => ({
  top: document.querySelector('.discard .card:last-child')?.getAttribute('aria-label'),
  pile: document.querySelector('.pile b').textContent,
  color: document.querySelector('.now-color')?.textContent ?? null,
  side: document.querySelector('.table').dataset.side,
}));
async function expectSameTable(pages) {
  await expect(async () => {
    const [first, ...rest] = await Promise.all(pages.map(shared));
    for (const other of rest) expect(other).toEqual(first);
  }).toPass({ timeout: 3000 });
}

for (const style of ['Two-Sided', 'Brutal']) {
  test(`AC-9 ${style}: a whole round, with every phone showing the same table`, async ({ browser }) => {
    test.setTimeout(180_000);
    const pages = await table(browser);
    await pickRules(pages[0], style, { cards: 4 }); // Below 5, so the round isn't made longer for a small table.
    await deal(pages);
    for (let i = 0; i < 15 && !(await pages[0].locator('.results').count()); i += 1) {
      for (const page of pages) await takeTurn(page);
      await expectSameTable(pages);
    }
    await playUntilOver(pages);
    for (const page of pages) await expect(page.locator('.results h1')).toBeVisible();
    await expectNoProblems(pages);
  });
}

test('AC-7 all special rules together: swaps, jump-in, bluffs, identical cards, points', async ({ browser }) => {
  test.setTimeout(240_000);
  const pages = await table(browser);
  await customize(pages[0], {
    'Stack draw cards': 'Any draw card on any other', 'Jump in': true, '7 swaps hands': true, '0 passes hands': true,
    'Play identical cards together': true, 'Wild draw cards': 'Can be challenged', 'The round ends when': 'Someone finishes, and points count', 'Points to win the match': 50, 'Longer rounds for': false,
  });
  await expect(pages[1].getByText('Jump in: yes')).toBeVisible();
  const seen = new Set();
  // Plays rounds until every special button has been offered and used on a real screen.
  const wanted = ['swap', 'color', 'bluff', 'catch', 'several', 'jump'];
  let matchWon = false;
  for (let round = 0; round < 12 && (seen.size < wanted.length || !matchWon); round += 1) {
    await deal(pages);
    for (let i = 0; i < 1200 && !(await pages[0].locator('.results').count()); i += 1) {
      for (const page of pages) {
        const used = await page.evaluate(() => {
          if (document.querySelector('.results')) return null;
          const buttons = [...document.querySelectorAll('.actions button')];
          const press = (pattern, name) => { const b = buttons.find((x) => pattern.test(x.textContent)); b?.click(); return b ? name : null; };
          const isMine = document.querySelector('.table[data-my-turn]');
          const jump = !isMine && document.querySelector('.hand .can-play');
          if (jump) { jump.click(); return 'jump'; }
          const swap = document.querySelector('[aria-label="Swap hands with"] button');
          if (swap) { swap.click(); return 'swap'; }
          const color = document.querySelector('.color-choice');
          if (color) { color.click(); return 'color'; }
          return press(/^Catch/, 'catch') ?? press(/^Call the bluff/, 'bluff') ?? press(/^Play [2-9]/, 'several');
        });
        if (used) seen.add(used);
        else await page.evaluate(() => {
          // Never calls "Last card!", so others get a chance to catch.
          if (!document.querySelector('.table[data-my-turn]') || document.querySelector('.results')) return;
          (document.querySelector('.hand .can-play') ?? [...document.querySelectorAll('.actions button')].find((b) => /^(Take|Draw|Keep)/.test(b.textContent)))?.click();
        });
      }
      await pages[0].waitForTimeout(90);
    }
    await expect(pages[0].locator('.results')).toBeVisible();
    matchWon ||= /won the match/.test(await pages[0].locator('.results h1').textContent());
  }
  expect([...seen].sort()).toEqual([...wanted].sort());
  expect(matchWon).toBe(true);
  await expectNoProblems(pages);
});

test('the turn timer runs out by itself and plays on for someone who does nothing', async ({ browser }) => {
  const pages = await table(browser, ['Asha', 'Ben']);
  await customize(pages[0], { 'Turn timer': '15 seconds', 'Draw for me when nothing fits': 'Off', 'Longer rounds for': false });
  await deal(pages);
  await expect(pages[0].locator('.timer')).toBeVisible();
  const current = (await pages[0].locator('.table[data-my-turn]').count()) ? 0 : 1;
  await expect(pages[1 - current].locator('.table[data-my-turn]')).toBeVisible({ timeout: 17_000 });
  await expect(pages[current].getByText(/You ran out of time: 2 cards/)).toBeVisible();
  await expect(pages[current].locator('.hand .card')).toHaveCount(9);
});

test('a saved preset, surprise rule and our own note work and reach everyone', async ({ browser }) => {
  const pages = await table(browser, ['Asha', 'Ben']);
  await pages[0].getByRole('button', { name: 'Change rules' }).click();
  const sheet = pages[0].getByRole('dialog');
  await sheet.getByRole('textbox', { name: 'Starting cards' }).fill('11');
  await sheet.getByLabel(/^Our own rules/).fill('Loser makes tea');
  await sheet.getByLabel('Save these rules as').fill('Family night');
  await sheet.getByRole('button', { name: 'Save', exact: true }).click();
  await sheet.getByRole('checkbox', { name: /^Surprise rule/ }).check();
  await sheet.getByRole('button', { name: 'Use these rules' }).click();
  await expect(pages[1].getByText('Family night')).toBeVisible();
  await expect(pages[1].getByText('Loser makes tea')).toBeVisible();
  await expect(pages[1].getByText(/^Surprise rule:/)).toBeVisible();
  await deal(pages);
  for (const page of pages) await expect(page.locator('.hand .card')).toHaveCount(15); // 11, and four extra for a table of two.
  await pages[0].goto('/');
  await host(pages[0], 'Asha');
  await pages[0].getByRole('button', { name: 'Change rules' }).click();
  await pages[0].getByRole('radio', { name: /^Family night/ }).click();
  await expect(pages[0].getByRole('textbox', { name: 'Starting cards' })).toHaveValue('11');
});

test('a player joins mid-round, watches, then plays the next round; the leader hands over', async ({ browser }) => {
  const pages = await table(browser, ['Asha', 'Ben']);
  await customize(pages[0], { 'When someone joins mid-game': 'They wait for the next round' });
  await deal(pages);
  const late = await newPhone(browser);
  await late.goto(`/room?code=${pages.code}`);
  await late.getByRole('button', { name: 'Take a seat' }).click();
  await expect(late.getByText('You’ll get cards when the next round starts.')).toBeVisible();
  await playUntilOver(pages);
  await pages[0].getByRole('button', { name: 'Change rules or players' }).click();
  await pages[0].getByRole('button', { name: 'Options for Ben' }).click();
  await pages[0].getByRole('button', { name: 'Make leader' }).click();
  await pages[1].getByRole('button', { name: 'Deal the cards' }).click();
  await expect(late.locator('.hand .card')).toHaveCount(9);
});

test('someone who keeps missing turns is warned, then the others play on without them', async ({ browser }) => {
  test.setTimeout(150_000);
  const pages = await table(browser, ['Asha', 'Ben', 'Chloe']);
  await customize(pages[0], { 'Turn timer': '15 seconds', 'Draw for me when nothing fits': 'Off', 'Longer rounds for': false, 'Stop after missed turns': 3 });
  await deal(pages);
  const [asha, ben, chloe] = pages;
  const isOut = ben.getByText('You missed 3 turns, so you’re out this round');
  let wasWarned = false;
  while (!(await isOut.count())) {
    for (const page of [asha, chloe]) if (await page.locator('.table[data-my-turn]').count()) await takeTurn(page);
    if (!wasWarned && (await ben.getByText(/You missed 2 turns in a row. Miss one more/).count())) {
      wasWarned = true;
      await ben.screenshot({ path: 'test-results/look/missed-warning.png' });
    }
    await ben.waitForTimeout(150);
  }
  expect(wasWarned).toBe(true);
  await ben.waitForTimeout(300);
  await ben.screenshot({ path: 'test-results/look/missed-out.png' });
  await asha.screenshot({ path: 'test-results/look/missed-others.png' });
  await expect(asha.locator('.results')).toBeHidden();
  await expect.poll(async () => (await asha.locator('.table[data-my-turn]').count()) + (await chloe.locator('.table[data-my-turn]').count())).toBe(1);
  await expectNoProblems(pages);
});
