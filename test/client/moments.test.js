/** Every action card has its own moment, aimed at the right player. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { momentOf } from '../../src/client/moments.js';

const NAMES = { a: 'You', b: 'Ben', c: 'Chloe', d: 'Dev' };
const who = (id, isInside) => (id === 'a' && isInside ? 'you' : NAMES[id]);
const table = (ids, game) => ({ me: 'a', room: { phase: 'playing' }, players: ids.map((id) => ({ id, status: 'active' })), game: { direction: 1, moves: 0, phase: 'play', penalty: null, ...game } });
const play = (card, player = 'a', count = 1) => ({ type: 'play', player, cards: Array(count).fill({ id: 'x', c: 'coral', ...card }) });
const moment = (events, game, { ids = ['a', 'b', 'c', 'd'], before = {} } = {}) => momentOf({ events, before: table(ids, before), after: table(ids, game) }, who);

test('draw cards name their target and grow with the stack', () => {
  const small = moment([play({ k: 'draw', n: 2 })], { turn: 'b', penalty: { total: 2 } });
  assert.deepEqual([small.kind, small.title, small.line, small.tier, small.hit], ['draw', '+2', 'Coming for Ben!', 1, ['b']]);
  const stacked = moment([play({ k: 'wilddraw', n: 4, c: 'teal' }, 'd')], { turn: 'a', penalty: { total: 10 } }, { before: { penalty: { total: 6 } } });
  assert.deepEqual([stacked.title, stacked.line, stacked.tier, stacked.hit], ['+10', 'Stacked on you!', 3, ['a']]);
  const choosing = moment([play({ k: 'wilddraw', n: 4, c: null })], { turn: 'a', phase: 'color', penalty: { total: 4 } });
  assert.deepEqual([choosing.tone, choosing.line, choosing.hit], ['wild', null, []]);
});

test('a skip finds who was skipped, in both directions and with two players', () => {
  assert.deepEqual(moment([play({ k: 'skip' })], { turn: 'c' }).hit, ['b']);
  assert.equal(moment([play({ k: 'skip' })], { turn: 'c' }).line, 'Ben misses a turn');
  assert.deepEqual(moment([play({ k: 'skip' }, 'b')], { turn: 'd', direction: -1 }).hit, ['a']);
  assert.equal(moment([play({ k: 'skip' }, 'b')], { turn: 'd', direction: -1 }).line, 'You miss a turn');
  assert.deepEqual(moment([play({ k: 'skip' }, 'a', 2)], { turn: 'd' }).hit, ['b', 'c']);
  assert.deepEqual(moment([play({ k: 'skip' })], { turn: 'a' }, { ids: ['a', 'b'] }).hit, ['b']);
});

test('every action card has its own kind, and number cards have none', () => {
  const kinds = [['skipall', { turn: 'a' }], ['reverse', { turn: 'd', direction: -1 }], ['wild', { turn: 'a', phase: 'color' }], ['wildcolor', { turn: 'a', phase: 'color' }]];
  for (const [k, game] of kinds) assert.equal(moment([play({ k })], game).kind, k);
  assert.equal(moment([play({ k: 'flip' }), { type: 'flip', side: 'dark' }], { turn: 'b' }).kind, 'flip');
  assert.equal(moment([play({ k: 'num', n: 7 }), { type: 'swap', player: 'a', target: 'b' }], { turn: 'b' }).kind, 'swap');
  assert.equal(moment([play({ k: 'num', n: 0 }), { type: 'rotate' }], { turn: 'b' }).kind, 'rotate');
  assert.equal(moment([play({ k: 'num', n: 5 })], { turn: 'b' }), null);
});

test('taking many cards grows in three steps, and one card stays quiet', () => {
  const take = (count) => moment([{ type: 'penalty', player: 'b', count }], { turn: 'c' });
  assert.equal(take(1), null);
  assert.deepEqual([2, 4, 8].map((n) => take(n).tier), [1, 2, 3]);
  assert.equal(take(8).line, 'Ben took 8 cards');
  assert.equal(moment([{ type: 'draw', player: 'b', count: 1 }], { turn: 'c' }), null);
  assert.equal(moment([{ type: 'draw', player: 'a', count: 5 }], { turn: 'b' }).line, 'You drew 5 cards');
});

test('choosing a colour after a wild +4 still names the target', () => {
  assert.equal(moment([{ type: 'color', player: 'a', color: 'teal' }], { turn: 'b', penalty: { total: 4 } }).line, '+4 for Ben!');
});

test('a knock-out is never hidden by its penalty, and nothing plays after the round', () => {
  assert.equal(moment([{ type: 'penalty', player: 'b', count: 9 }, { type: 'out', player: 'b' }], { turn: 'c' }).kind, 'out');
  const over = table(['a', 'b'], { turn: 'b' });
  over.room.phase = 'results';
  assert.equal(momentOf({ events: [play({ k: 'skip' })], before: over, after: over }, who), null);
});
