/** Scenario section C, S-054 to S-058: flipping the table. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { faceOf } from '../../src/engine/deck.js';
import { hand, run, situation } from '../helpers/setup.js';

const X = 'violet 1';
const flip = (back, rest = {}) =>
  situation({ hands: { a: ['teal flip', X], b: ['violet 2', X], c: [X] }, dark: { a: [back, 'violet 3'], b: ['amber 4', 'amber 6'] }, ...rest });

test('S-054 a flip turns every card over together', () => {
  const s = run(flip('amber 9'), ['a', 'play', 'a0']);
  assert.equal(s.table.side, 'dark');
  assert.equal(s.color, 'amber');
  assert.deepEqual(faceOf(s.table, 'b0'), { c: 'amber', k: 'num', n: 4 });
  assert.equal(run(s, ['b', 'play', 'b0']).turn, 'c');
});

test('S-055 S-056 the new top card: a wild needs a colour, an action does nothing', () => {
  const wild = run(flip('wild'), ['a', 'play', 'a0']);
  assert.deepEqual([wild.phase.kind, wild.turn], ['color', 'a']);
  assert.equal(run(wild, ['a', 'color', 'amber'], ['b', 'play', 'b0']).color, 'amber');
  const action = run(flip('amber +5'), ['a', 'play', 'a0']);
  assert.equal(action.penalty, null);
  assert.equal(action.turn, 'b');
});

test('S-057 a final flip wins without flipping', () => {
  const s = run(situation({ hands: { a: ['teal flip'], b: [X] } }), ['a', 'play', 'a0']);
  assert.deepEqual(s.result.winners, ['a']);
  assert.equal(s.table.side, 'light');
});

test('S-058 draw until colour stops at the colour, or when the pile is empty', () => {
  const hands = { a: ['wild color', X], b: [X], c: [X] };
  const found = run(situation({ hands, pile: [X, X, 'amber 2', X] }), ['a', 'play', 'a0'], ['a', 'color', 'amber']);
  assert.equal(hand(found, 'b').length, 4);
  assert.equal(found.turn, 'c');
  const none = run(situation({ hands, pile: [X, X] }), ['a', 'play', 'a0'], ['a', 'color', 'amber']);
  assert.equal(hand(none, 'b').length, 4, 'own card, two in the pile, and the reshuffled teal 5');
});
