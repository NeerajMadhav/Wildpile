/** S-124: the small corner text on every card must be readable (contrast 4.5 or more), on both sides. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { COLORS } from '../../src/engine/cards.js';

const css = readFileSync('src/styles/cards.css', 'utf8');
const light = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [high, low] = [light(a), light(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
};

test('S-124 card text is readable on every colour and side', () => {
  for (const color of COLORS) {
    const rule = css.match(new RegExp(`^\\.card\\[data-c='${color}'\\] \\{(.*)\\}`, 'm'))[1];
    const background = rule.match(/--c: (#\w{6})/)[1];
    const middle = rule.match(/--deep: (#\w{6})/)[1];
    const corner = rule.match(/; color: (#\w{6})/)?.[1] ?? '#ffffff';
    assert.ok(contrast(corner, background) >= 4.5, `${color} corner: ${contrast(corner, background).toFixed(2)}`);
    assert.ok(contrast(middle, '#ffffff') >= 4.5, `${color} middle`);
    const dark = css.match(new RegExp(`data-side='dark'\\]\\[data-c='${color}'\\] \\{ --c: (#\\w{6})`))?.[1] ?? background;
    assert.ok(contrast('#170b28', dark) >= 4.5, `${color} dark side: ${contrast('#170b28', dark).toFixed(2)}`);
  }
});
