/** Scenario section C, S-061 to S-067: Just Cards. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { applyTableAction, createTable, endTable, expireRequests, leaveTable, REQUEST_MS } from '../../src/engine/table.js';
import { DEFAULT_RULES } from '../../src/engine/rules.js';
import { seededRng } from '../helpers/seeded.js';
import { checkInvariants, hand } from '../helpers/setup.js';

const start = (rules = {}, ids = ['a', 'b', 'c']) => createTable({ playerIds: ids, rules: { ...DEFAULT_RULES, ...rules }, rng: seededRng(3) });
const act = (state, player, type, extra = {}) => {
  const step = applyTableAction(state, player, { type, ...extra }, seededRng(5), { now: 0 });
  checkInvariants(step.state, Object.keys(state.table.cards).length);
  return step.state;
};
const play = (state, player, index = 0) => act(state, player, 'play', { cards: [hand(state, player)[index]] });

test('AC-8 S-061 any card goes on any card, by anyone, in the order received', () => {
  let s = start();
  const [first, second] = [hand(s, 'c')[0], hand(s, 'a')[0]];
  s = play(play(s, 'c'), 'a');
  assert.deepEqual(s.table.discard.slice(-2), [first, second]);
  assert.throws(() => act(s, 'b', 'play', { cards: [hand(s, 'a')[0]] }), { code: 'NOT_YOUR_CARD' });
});

test('S-062 an undone draw is shuffled away, so nobody knows the next card', () => {
  const s = start();
  const tops = new Set();
  for (let seed = 0; seed < 60; seed += 1) {
    const drawn = applyTableAction(s, 'a', { type: 'draw', count: 1 }, seededRng(seed)).state;
    const seen = hand(drawn, 'a').at(-1);
    const undone = applyTableAction(drawn, 'a', { type: 'undo' }, seededRng(seed)).state;
    assert.equal(hand(undone, 'a').length, 7);
    tops.add(undone.table.draw.at(-1) === seen);
  }
  assert.ok(tops.has(false));
});

test('S-063 undoing someone else’s move needs more than half the table', () => {
  let s = play(start(), 'a');
  s = act(s, 'b', 'undo');
  assert.equal(hand(s, 'a').length, 6, 'nothing happens until others agree');
  assert.equal(hand(act(s, 'c', 'answer', { request: s.requests[0].id, yes: true }), 'a').length, 7);
  const moved = play(s, 'c');
  assert.equal(moved.requests.length, 0, 'a newer move cancels the request');
  assert.throws(() => act(start(), 'a', 'undo'), { code: 'NOTHING_TO_UNDO' });
});

test('S-064 S-065 swaps need a yes, expire, and are cancelled when a hand changes', () => {
  const s = act(start(), 'a', 'swap', { target: 'b' });
  const [{ id }] = s.requests;
  const mine = hand(s, 'a');
  assert.throws(() => act(s, 'c', 'answer', { request: id, yes: true }), { code: 'GONE' });
  assert.deepEqual(hand(act(s, 'b', 'answer', { request: id, yes: false }), 'a'), mine);
  assert.deepEqual(hand(act(s, 'b', 'answer', { request: id, yes: true }), 'b'), mine);
  assert.equal(play(s, 'b').requests.length, 0);
  assert.equal(expireRequests(s, REQUEST_MS - 1).state.requests.length, 1);
  assert.equal(expireRequests(s, REQUEST_MS).state.requests.length, 0);
});

test('S-067 the table stays open until the leader ends it', () => {
  let s = start({ startingCards: 1 });
  s = play(s, 'b');
  assert.equal(s.result, null);
  s = act(s, 'b', 'done');
  const { state } = endTable(s);
  assert.deepEqual(state.result.winners, ['b']);
  assert.throws(() => act(state, 'a', 'draw'), { code: 'ROUND_OVER' });
});

test('give, reveal, take back, colour, marker, reshuffle and flip', () => {
  let s = start({ deck: 'twosided' });
  const given = hand(s, 'a')[0];
  s = act(s, 'a', 'give', { cards: [given], target: 'b' });
  assert.ok(hand(s, 'b').includes(given));
  const shown = applyTableAction(s, 'b', { type: 'reveal', cards: [given] }, seededRng(1)).events[0];
  assert.equal(shown.cards[0].id, given);
  assert.equal(shown.cards[0].dark, undefined, 'the back is never shown');
  s = play(s, 'a');
  assert.throws(() => act(s, 'b', 'takeBack'), { code: 'NOT_YOURS' });
  s = act(s, 'a', 'takeBack');
  assert.equal(hand(s, 'a').length, 6);
  assert.equal(act(s, 'c', 'color', { color: 'amber' }).color, 'amber');
  assert.equal(act(s, 'c', 'flip').table.side, 'dark');
  assert.throws(() => act(start(), 'a', 'flip'), { code: 'ONE_SIDED' });
  assert.equal(act(play(s, 'a'), 'a', 'reshuffle').table.discard.length, 1);
  assert.notEqual(act(s, 'a', 'pass').turn, s.turn);
  assert.throws(() => act(act(s, 'a', 'marker'), 'a', 'pass'), { code: 'NO_MARKER' });
});

test('leaving shuffles the hand back in and ends the round when one player remains', () => {
  let s = start();
  const total = Object.keys(s.table.cards).length;
  s = leaveTable(play(s, 'a'), 'a', seededRng(1)).state;
  checkInvariants(s, total);
  assert.equal(s.undo, null);
  s = leaveTable(s, 'b', seededRng(1)).state;
  checkInvariants(s, total);
  assert.deepEqual(s.result.winners, ['c']);
});
