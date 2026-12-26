/** Every kind of move gets its own picture in "What just happened". */
import assert from 'node:assert/strict';
import test from 'node:test';
import { rowOf } from '../../src/client/activity.js';

const who = (id, isInside) => ({ a: isInside ? 'you' : 'You', b: 'Ben' })[id];

test('moves are told apart by kind and picture', () => {
  const card = { id: 'x', c: 'teal', k: 'num', n: 5 };
  assert.deepEqual(rowOf({ type: 'play', player: 'a', cards: [card] }, who), { text: 'You played Teal 5', player: 'a', kind: 'play', card });
  assert.deepEqual(rowOf({ type: 'draw', player: 'b', count: 1 }, who), { text: 'Ben drew 1 card', player: 'b', kind: 'draw', count: 1 });
  assert.deepEqual(rowOf({ type: 'penalty', player: 'b', count: 4 }, who), { text: 'Ben took 4 cards', player: 'b', kind: 'hit', count: 4 });
  assert.equal(rowOf({ type: 'color', player: 'a', color: 'amber' }, who).color, 'amber');
  assert.equal(rowOf({ type: 'flip', side: 'dark' }, who).icon, 'flip');
  assert.equal(rowOf({ type: 'joined', player: 'b' }, who).kind, 'table');
  assert.equal(rowOf({ type: 'deal' }, who).kind, 'round');
  assert.equal(rowOf({ type: 'end' }, who), null);
});

test('being out for missed turns says why', () => {
  assert.deepEqual(rowOf({ type: 'out', player: 'b', missed: 5 }, who), { text: 'Ben missed 5 turns in a row and is out this round', player: 'b', kind: 'hit', icon: 'clock' });
  assert.equal(rowOf({ type: 'out', player: 'a', missed: 5 }, who).text, 'You missed 5 turns in a row and are out this round');
  assert.equal(rowOf({ type: 'out', player: 'b' }, who).text, 'Ben got knocked out');
});
