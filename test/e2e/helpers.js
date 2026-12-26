/** Plays Wildpile the way people do: through the buttons on the screen. */
import { expect, test as base } from '@playwright/test';

const opened = [];
/** Closes every phone after its test, so finished games don't slow the next one down. */
export const test = base.extend({
  closesPhones: [async ({}, use) => {
    await use();
    await Promise.all(opened.splice(0).map((context) => context.close()));
  }, { auto: true }],
});

/** Opens one phone (a separate browser profile) and records problems: page errors and outside requests. */
export async function newPhone(browser, options = {}) {
  const context = await browser.newContext(options);
  opened.push(context);
  const page = await context.newPage();
  page.problems = [];
  page.on('pageerror', (error) => page.problems.push(`error: ${error.message}`));
  page.on('console', (message) => message.type() === 'error' && page.problems.push(`console: ${message.text()}`));
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['localhost', '127.0.0.1', ''].includes(url.hostname)) page.problems.push(`outside request: ${url.origin}`);
  });
  return page;
}

export async function host(page, name = 'Host') {
  await page.goto('/');
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await page.getByLabel('Your name').fill(name);
  await page.getByRole('button', { name: 'Open the table' }).click();
  await page.waitForURL(/\/room\?code=/);
  await expect(page.getByRole('heading', { name: /^Table/ })).toBeVisible();
  return new URL(page.url()).searchParams.get('code');
}

export async function join(page, code, name) {
  await page.goto(`/room?code=${code}`);
  await page.getByLabel('Your name').fill(name);
  await page.getByRole('button', { name: 'Take a seat' }).click();
  await expect(page.getByRole('heading', { name: /^Table/ })).toBeVisible();
}

export async function pickRules(page, style, { cards, stacking } = {}) {
  await page.getByRole('button', { name: 'Change rules' }).click();
  const sheet = page.getByRole('dialog');
  await sheet.getByRole('radio', { name: new RegExp(`^${style}`) }).click();
  if (cards) await sheet.getByRole('textbox', { name: 'Starting cards' }).fill(String(cards));
  if (stacking) await sheet.getByLabel(/^Stack draw cards/).selectOption(stacking);
  await sheet.getByRole('button', { name: 'Use these rules' }).click();
  await expect(sheet).toBeHidden();
}

export async function deal(pages) {
  await pages[0].getByRole('button', { name: /Deal the cards|Play again/ }).click();
  await Promise.all(pages.map(async (page) => {
    await expect(page.locator('.results')).toBeHidden();
    await expect(page.locator('.hand .card').first()).toBeVisible();
  }));
}

/** Makes one sensible move if this phone can do something: its turn, a card to believe, or a dare to judge. Returns whether it did something. */
export async function takeTurn(page) {
  return page.evaluate(() => {
    const table = document.querySelector('.table[data-my-turn]');
    if (document.querySelector('.results')) return false;
    const claim = document.querySelector('.sheet .claims')?.closest('.sheet').querySelector('.button.big, .claims .card');
    if (claim) return claim.click() ?? true;
    const waiting = [...document.querySelectorAll('.actions button')].find((b) => /^(I believe it|Did it)/.test(b.textContent));
    if (waiting) return waiting.click() ?? true;
    if (!table) return false;
    const buttons = [...table.querySelectorAll('.actions button')];
    const named = (pattern) => buttons.find((b) => pattern.test(b.textContent));
    const target = table.querySelector('.color-choice') ?? named(/^Last card/) ?? named(/^(Play|Just play|Dare$|Truth$)/)
      ?? table.querySelector('.hand .can-play') ?? named(/^(Take|Start drawing|Draw|Keep it)/) ?? buttons.find((b) => !/^Catch/.test(b.textContent));
    target?.click();
    return Boolean(target);
  });
}

export async function playUntilOver(pages, limit = 1500) {
  for (let i = 0; i < limit; i += 1) {
    for (const page of pages) await takeTurn(page);
    if (await pages[0].locator('.results').count()) return;
    await pages[0].waitForTimeout(100); // Faster than people, but below the server's flood limit.
  }
  throw new Error('The round did not finish.');
}

export async function expectNoProblems(pages) {
  for (const page of pages) expect(page.problems).toEqual([]);
}
