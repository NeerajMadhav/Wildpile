/** AC-15: the limits in plan section 1.5 that a computer can measure. Battery and heat need real phones. */
import { expect } from '@playwright/test';
import { deal, host, join, newPhone, pickRules, playUntilOver, test } from './helpers.js';

const KB = 1024;
const heapOf = async (client) => {
  await client.send('HeapProfiler.collectGarbage');
  const { metrics } = await client.send('Performance.getMetrics');
  return metrics.find((m) => m.name === 'JSHeapUsedSize').value / KB / KB;
};
const busyTime = async (client) => (await client.send('Performance.getMetrics')).metrics.find((m) => m.name === 'TaskDuration').value;

test('download, storage, memory over 10 rounds, tap response and idle work stay within limits', async ({ browser }) => {
  test.setTimeout(150_000);
  const pages = [await newPhone(browser), await newPhone(browser)];
  const client = await pages[1].context().newCDPSession(pages[1]);
  await client.send('Performance.enable');
  await client.send('Network.enable');
  let bytes = 0;
  client.on('Network.loadingFinished', (event) => (bytes += event.encodedDataLength));

  const code = await host(pages[0]);
  await join(pages[1], code, 'Ben');
  await pickRules(pages[0], 'Classic', { cards: 3 });
  await deal(pages);
  await playUntilOver(pages);
  await pages[1].waitForTimeout(2500);
  const afterOne = await heapOf(client);
  for (let round = 0; round < 9; round += 1) {
    await deal(pages);
    await playUntilOver(pages);
  }
  await pages[1].waitForTimeout(2500);
  const afterTen = await heapOf(client);

  await deal(pages);
  await pages[1].waitForTimeout(2500);
  const running = await pages[1].evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length);
  const before = await busyTime(client);
  await pages[1].waitForTimeout(5000);
  const idle = ((await busyTime(client)) - before) / 5;
  const stored = await pages[1].evaluate(() => Object.entries(localStorage).reduce((sum, [k, v]) => sum + (k.length + v.length) * 2, 0));

  // From the tap to the moment the host's answer is on the screen.
  const response = await pages[1].evaluate(async () => {
    const start = performance.now();
    document.querySelector('.table-top button').click();
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    return document.querySelector('dialog[open]') ? performance.now() - start : Infinity;
  });

  console.log({ downloadKB: Math.round(bytes / KB), storageKB: Math.round(stored / KB), memoryMB: [afterOne.toFixed(1), afterTen.toFixed(1)], idlePercent: (idle * 100).toFixed(2), running, responseMs: Math.round(response) });
  expect(bytes / KB).toBeLessThan(500);
  expect(stored / KB).toBeLessThan(1024);
  expect(afterTen).toBeLessThan(30);
  expect(afterTen - afterOne, 'memory growth over 10 rounds, in MB').toBeLessThan(2);
  expect(running, 'animations while waiting').toBe(0);
  expect(idle, 'share of time busy while waiting').toBeLessThan(0.01);
  expect(response).toBeLessThan(100);
});

test('a panel that loads when first opened is on screen within 200 ms', async ({ browser }) => {
  const page = await newPhone(browser);
  await host(page);
  const shown = await page.evaluate(async () => {
    const start = performance.now();
    [...document.querySelectorAll('button')].find((b) => b.textContent === 'Change rules').click();
    while (!document.querySelector('dialog[open]') && performance.now() - start < 3000) await new Promise(requestAnimationFrame);
    return performance.now() - start;
  });
  console.log({ panelMs: Math.round(shown) });
  expect(shown).toBeLessThan(200);
});
