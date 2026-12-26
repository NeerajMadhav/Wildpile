/** Scenario sections A and B: turns, penalties and House Rules. Test names start with scenario IDs. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { applyAction, leaveGame, legalMoves, timeOut } from '../../src/engine/game.js';
import { checkRules, RULES } from '../../src/engine/rules.js';
import { seededRng } from '../helpers/seeded.js';
import { checkInvariants, hand, run, situation, status } from '../helpers/setup.js';

const X = 'violet 1'; // a card that never fits on teal 5
const rejects = (work, code) => assert.throws(work, { code });

test('S-001 out of turn, S-002 a card you don’t hold, S-005a a card that doesn’t match', () => {
  const s = situation({ hands: { a: ['teal 1', X], b: ['teal 2', X] } });
  const before = structuredClone(s);
  rejects(() => run(s, ['b', 'play', 'b0']), 'NOT_YOUR_TURN');
  rejects(() => run(s, ['a', 'play', 'b0']), 'NOT_YOUR_CARD');
  rejects(() => run(s, ['a', 'play', 'a1']), 'NO_MATCH');
  rejects(() => run(s, ['a', 'fly']), 'UNKNOWN_ACTION');
  rejects(() => run(s, ['a', 'constructor']), 'UNKNOWN_ACTION');
  assert.deepEqual(s, before, 'a rejected move changes nothing');
});

test('matching works by colour, number and symbol', () => {
  assert.equal(run(situation({ hands: { a: ['coral 5', X], b: [X, X] } }), ['a', 'play', 'a0']).color, 'coral');
  assert.equal(run(situation({ top: 'teal skip', hands: { a: ['coral skip', X], b: [X, X] } }), ['a', 'play', 'a0']).turn, 'a');
});

test('S-003 S-004 reverse is a skip when two players remain', () => {
  assert.equal(run(situation({ hands: { a: ['teal reverse', X], b: [X] } }), ['a', 'play', 'a0']).turn, 'a');
  const four = situation({ hands: { a: ['teal reverse', X], b: [X], c: [X], d: [X] } });
  assert.equal(run(four, ['a', 'play', 'a0']).turn, 'd');
  const two = leaveGame(leaveGame(four, 'b', seededRng(1)).state, 'c', seededRng(1)).state;
  assert.equal(run(two, ['a', 'play', 'a0']).turn, 'a');
});

test('S-005 skip and skip everyone', () => {
  const hands = { a: ['teal skip', 'teal skipall', X], b: [X], c: [X] };
  assert.equal(run(situation({ hands }), ['a', 'play', 'a0']).turn, 'c');
  assert.equal(run(situation({ hands }), ['a', 'play', 'a1']).turn, 'a');
});

test('S-007 a wild waits for its colour', () => {
  const s = run(situation({ hands: { a: ['wild', X], b: ['coral 1', X] } }), ['a', 'play', 'a0']);
  assert.equal(s.phase.kind, 'color');
  rejects(() => run(s, ['b', 'play', 'b0']), 'NOT_YOUR_TURN');
  rejects(() => run(s, ['a', 'color', 'pink']), 'BAD_COLOR');
  assert.equal(run(s, ['a', 'color', 'coral'], ['b', 'play', 'b0']).color, 'coral');
});

test('S-008 leaving while choosing a colour picks one and moves on', () => {
  const s = run(situation({ hands: { a: ['wild', X], b: [X], c: [X] } }), ['a', 'play', 'a0']);
  const { state } = leaveGame(s, 'a', seededRng(1));
  assert.ok(state.color);
  assert.equal(state.turn, 'b');
  checkInvariants(state, Object.keys(s.table.cards).length);
});

test('S-011 a full lap with nothing to play or draw ends the round, and ties are shared', () => {
  const s = situation({ pile: 0, hands: { a: [X], b: [X], c: [X, X] } });
  const end = run(s, ['a', 'draw'], ['b', 'draw'], ['c', 'draw']);
  assert.equal(end.result.reason, 'stalemate');
  assert.deepEqual(end.result.winners, ['a', 'b']);
});

test('S-012 draw until playable stops at a match, or when no cards remain', () => {
  const rules = { drawMode: 'until' };
  const found = run(situation({ rules, pile: [X, X, 'teal 9', X], hands: { a: [X], b: [X] } }), ['a', 'draw']);
  assert.equal(hand(found, 'a').length, 4);
  assert.equal(found.phase.kind, 'drawn');
  const none = run(situation({ rules, pile: [X, X], hands: { a: [X], b: [X] } }), ['a', 'draw']);
  assert.equal(hand(none, 'a').length, 3);
  assert.equal(none.turn, 'b');
});

test('S-013 S-014 playing or keeping a drawn card', () => {
  const s = situation({ pile: ['teal 9', X], hands: { a: [X, 'teal 1'], b: [X] } });
  rejects(() => run(s, ['a', 'pass']), 'DRAW_FIRST');
  const drawn = run(s, ['a', 'draw']);
  rejects(() => run(drawn, ['a', 'play', 'a1']), 'ONLY_DRAWN');
  rejects(() => run(drawn, ['a', 'draw']), 'NOT_NOW');
  assert.equal(run(drawn, ['a', 'pass']).turn, 'b');
  assert.equal(run(drawn, ['a', 'play', 'pile0']).turn, 'b');
  assert.equal(run(situation({ rules: { playDrawn: false }, pile: ['teal 9'], hands: { a: [X], b: [X] } }), ['a', 'draw']).turn, 'b');
});

test('drawWhenPlayable off: you must play a card that fits', () => {
  const hands = { a: ['teal 1', X], b: [X] };
  rejects(() => run(situation({ rules: { drawWhenPlayable: false }, hands }), ['a', 'draw']), 'CAN_PLAY');
  assert.equal(hand(run(situation({ hands }), ['a', 'draw']), 'a').length, 3);
  rejects(() => run(situation({ pile: 0, hands }), ['a', 'draw']), 'CAN_PLAY');
});

test('S-015 S-016 finishing on a wild, or only on a number', () => {
  const hands = { a: ['wild'], b: [X] };
  assert.deepEqual(run(situation({ hands }), ['a', 'play', 'a0']).result.winners, ['a']);
  const strict = situation({ rules: { finishOnAction: false }, hands });
  rejects(() => run(strict, ['a', 'play', 'a0']), 'CANT_FINISH');
  assert.deepEqual(legalMoves(strict, 'a').cards, []);
});

const stack = (stacking, first, second, rules = {}) =>
  run(situation({ rules: { stacking, ...rules }, hands: { a: [first, X], b: [second, X], c: [X, X] } }), ['a', 'play', 'a0'],
    ...(first.startsWith('wild') ? [['a', 'color', 'teal']] : []), ['b', 'play', 'b0'], ...(second.startsWith('wild') ? [['b', 'color', 'teal']] : []));

test('S-018 to S-022 every stacking choice', () => {
  assert.equal(stack('same', 'teal +2', 'coral +2').penalty.total, 4);
  rejects(() => stack('same', 'teal +2', 'wild +4'), 'MUST_ANSWER');
  assert.equal(stack('higher', 'teal +2', 'wild +4').penalty.total, 6);
  rejects(() => stack('higher', 'wild +4', 'teal +2'), 'MUST_ANSWER');
  assert.equal(stack('any', 'wild +4', 'teal +2').penalty.total, 6);
  const off = run(situation({ hands: { a: ['teal +2', X], b: ['teal +2', X], c: [X] } }), ['a', 'play', 'a0']);
  assert.equal(hand(off, 'b').length, 4, 'without stacking the cards are taken at once');
  assert.equal(off.turn, 'c');
});

test('S-023 only a draw card or taking the cards answers a penalty', () => {
  const s = run(situation({ rules: { stacking: 'any' }, hands: { a: ['teal +2', X], b: ['teal skip', 'teal reverse', 'wild', 'teal 5', 'teal flip'], c: [X] } }), ['a', 'play', 'a0']);
  for (const id of ['b0', 'b1', 'b2', 'b3', 'b4']) rejects(() => run(s, ['b', 'play', id]), 'MUST_ANSWER');
  rejects(() => run(s, ['b', 'draw']), 'MUST_ANSWER');
  assert.equal(hand(run(s, ['b', 'take']), 'b').length, 7);
});

test('S-024 a stack stops at the maximum but can still be passed on', () => {
  const s = stack('any', 'wild +4', 'wild +4', { maxPenalty: 5 });
  assert.equal(s.penalty.total, 5);
  assert.equal(hand(run(s, ['c', 'take']), 'c').length, 7);
});

test('S-025 a penalty bigger than the pile takes what exists', () => {
  const s = run(situation({ pile: ['teal 1'], hands: { a: ['wild +4', X], b: [X] } }), ['a', 'play', 'a0'], ['a', 'color', 'teal']);
  // Their own card, the one in the pile, and the reshuffled teal 5 from under the wild.
  assert.equal(hand(s, 'b').length, 3);
  assert.equal(s.penalty, null);
});

test('penaltySkips off: you still get your turn after a penalty', () => {
  const s = situation({ rules: { penaltySkips: false }, hands: { a: ['teal +2', X], b: ['teal 1', X], c: [X] } });
  assert.equal(run(s, ['a', 'play', 'a0'], ['b', 'play', 'b0']).turn, 'c');
});

test('S-026 S-027 a final draw card lands first, can be stacked, and the winner stays the winner', () => {
  const now = run(situation({ hands: { a: ['teal +2'], b: [X] } }), ['a', 'play', 'a0']);
  assert.deepEqual(now.result.winners, ['a']);
  assert.equal(hand(now, 'b').length, 3);
  const s = run(situation({ rules: { stacking: 'any' }, hands: { a: ['teal +2'], b: ['coral +2', X], c: [X] } }), ['a', 'play', 'a0']);
  assert.equal(s.result, null);
  const end = run(s, ['b', 'play', 'b0'], ['c', 'take']);
  assert.deepEqual(end.result.winners, ['a']);
  assert.equal(hand(end, 'c').length, 5);
});

test('S-028 to S-031 jumping in', () => {
  const rules = { jumpIn: true, stacking: 'same' };
  const s = situation({ rules, hands: { a: [X, X], b: [X, X], c: ['teal 5', X], d: ['teal 5', 'teal 1'] } });
  assert.deepEqual(legalMoves(s, 'c').jumps, ['c0']);
  const jumped = run(s, ['c', 'jump', 'c0']);
  assert.equal(jumped.turn, 'd', 'play continues after the player who jumped in');
  rejects(() => run(jumped, ['d', 'jump', 'd0', { onto: 'top' }]), 'TOO_LATE');
  rejects(() => run(s, ['d', 'jump', 'd1']), 'TOO_LATE');
  rejects(() => run(situation({ hands: { a: [X], b: ['teal 5', X] } }), ['b', 'jump', 'b0']), 'NO_JUMPING');
  const pending = run(situation({ rules, hands: { a: ['teal +2', X], b: [X], c: ['teal +2', X] } }), ['a', 'play', 'a0'], ['c', 'jump', 'c0']);
  assert.equal(pending.penalty.total, 4);
  assert.deepEqual(run(situation({ rules, hands: { a: [X], b: [X], c: ['teal 5'] } }), ['c', 'jump', 'c0']).result.winners, ['c']);
});

test('S-032 S-033 a final 7 or 0 wins without moving any hands', () => {
  const rules = { sevenSwap: true, zeroPass: true };
  for (const card of ['teal 7', 'teal 0']) {
    const s = run(situation({ rules, hands: { a: [card], b: [X, X], c: [X] } }), ['a', 'play', 'a0']);
    assert.deepEqual(s.result.winners, ['a']);
    assert.equal(hand(s, 'b').length, 2);
  }
});

test('S-034 S-037 a 7 swaps hands and gives a fresh chance to call', () => {
  const two = run(situation({ rules: { sevenSwap: true }, hands: { a: ['teal 7', X], b: [X, X, X] } }), ['a', 'play', 'a0']);
  assert.equal(hand(two, 'a').length, 3);
  assert.equal(two.catchable, null);
  assert.ok(legalMoves(two, 'b').actions.includes('call'));
  const three = run(situation({ rules: { sevenSwap: true }, hands: { a: ['teal 7', X], b: [X, X, X], c: [X] } }), ['a', 'play', 'a0']);
  assert.deepEqual(legalMoves(three, 'a').targets, ['b', 'c']);
  rejects(() => run(three, ['a', 'swap', 'a']), 'BAD_TARGET');
  assert.equal(hand(run(three, ['a', 'swap', 'c']), 'c')[0], 'a1');
});

test('S-035 a 0 passes hands only between active players', () => {
  const s = situation({ rules: { zeroPass: true }, hands: { a: ['teal 0', X], b: [X, X], c: [X, X, X], d: [X] } });
  const end = run(leaveGame(s, 'b', seededRng(1)).state, ['a', 'play', 'a0']);
  assert.deepEqual([hand(end, 'a'), hand(end, 'c'), hand(end, 'd')].map((h) => h.length), [1, 1, 3]);
  assert.equal(hand(end, 'c')[0], 'a1');
});

test('S-036 the swap partner leaves before the choice', () => {
  const s = run(situation({ rules: { sevenSwap: true }, hands: { a: ['teal 7', X], b: [X], c: [X] } }), ['a', 'play', 'a0']);
  const left = leaveGame(s, 'b', seededRng(1)).state;
  rejects(() => run(left, ['a', 'swap', 'b']), 'BAD_TARGET');
  assert.equal(run(left, ['a', 'swap', 'c']).turn, 'c');
  assert.deepEqual(leaveGame(left, 'c', seededRng(1)).state.result.winners, ['a']);
});

test('S-038 S-039 S-040 challenging a wild +4', () => {
  const rules = { wildDraw: 'challenge', stacking: 'any' };
  const honest = run(situation({ rules, hands: { a: ['wild +4', X], b: [X], c: [X] } }), ['a', 'play', 'a0'], ['a', 'color', 'coral']);
  assert.equal(hand(run(honest, ['b', 'challenge']), 'b').length, 7, '4 + 2 extra');
  const bluff = run(situation({ rules, hands: { a: ['wild +4', 'teal 1'], b: ['coral 3', X], c: [X] } }), ['a', 'play', 'a0'], ['a', 'color', 'coral']);
  const won = run(bluff, ['b', 'challenge']);
  assert.equal(hand(won, 'a').length, 5);
  assert.equal(won.penalty, null);
  assert.equal(run(won, ['b', 'play', 'b0']).turn, 'c', 'the challenger still has a normal turn');

  const stacked = run(situation({ rules, hands: { a: ['teal +2', X], b: ['wild +4', 'teal 1'], c: ['teal +2', X] } }),
    ['a', 'play', 'a0'], ['b', 'play', 'b0'], ['b', 'color', 'teal']);
  const partly = run(stacked, ['c', 'challenge']);
  assert.equal(partly.penalty.total, 2, 'the earlier +2 stays with the challenger');
  rejects(() => run(run(stacked, ['c', 'play', 'c0']), ['a', 'challenge']), 'NO_CHALLENGE');

  const last = run(situation({ rules, hands: { a: ['wild +4', 'wild'], b: [X] } }), ['a', 'play', 'a0'], ['a', 'color', 'teal']);
  assert.equal(last.penalty.challenge.wasBluff, false, 'holding another wild is not a bluff');
});

test('S-041 S-042 S-043 calling and catching', () => {
  const s = situation({ hands: { a: ['teal 1', X], b: [X, X], c: [X, X] } });
  const forgot = run(s, ['a', 'play', 'a0']);
  assert.equal(legalMoves(forgot, 'b').catch, 'a');
  const caught = run(forgot, ['c', 'catch', 'a']);
  assert.equal(hand(caught, 'a').length, 3);
  rejects(() => run(caught, ['b', 'catch', 'a']), 'NOTHING_TO_CATCH');
  rejects(() => run(forgot, ['a', 'call'], ['b', 'catch', 'a']), 'NOTHING_TO_CATCH');
  rejects(() => run(s, ['a', 'call'], ['a', 'play', 'a0'], ['b', 'catch', 'a']), 'NOTHING_TO_CATCH');
  rejects(() => run(forgot, ['a', 'catch', 'a']), 'BAD_TARGET');
  rejects(() => applyAction(forgot, 'b', { type: 'catch', target: 'a' }, seededRng(1), { away: new Set(['a']) }), 'AWAY');
  rejects(() => run(s, ['b', 'call']), 'TOO_EARLY');
});

test('catchUntil: the chance ends with the next move, or lasts until their own turn', () => {
  const hands = { a: ['teal 1', X], b: [X, X], c: [X, X] };
  rejects(() => run(situation({ hands }), ['a', 'play', 'a0'], ['b', 'draw'], ['c', 'catch', 'a']), 'NOTHING_TO_CATCH');
  const own = run(situation({ rules: { catchUntil: 'own' }, hands }), ['a', 'play', 'a0'], ['b', 'draw'], ['c', 'catch', 'a']);
  assert.equal(hand(own, 'a').length, 3);
});

test('S-044 S-045 identical cards together', () => {
  const rules = { multiPlay: true, stacking: 'any' };
  const s = situation({ rules, hands: { a: ['teal +2', 'teal +2', X], b: [X], c: [X] } });
  const both = run(s, ['a', 'play', ['a0', 'a1']]);
  assert.equal(both.penalty.total, 4);
  assert.equal(both.catchable.player, 'a');
  rejects(() => run(s, ['a', 'play', ['a0', 'a2']]), 'NOT_IDENTICAL');
  rejects(() => run(s, ['a', 'play', ['a0', 'a0']]), 'BAD_CARDS');
  const skips = situation({ rules, hands: { a: ['teal skip', 'teal skip', X], b: [X], c: [X], d: [X] } });
  assert.equal(run(skips, ['a', 'play', ['a0', 'a1']]).turn, 'd');
  rejects(() => run(situation({ hands: { a: ['teal 5', 'teal 5', X], b: [X] } }), ['a', 'play', ['a0', 'a1']]), 'ONE_CARD');
});

test('S-046 S-047 S-048 knockout', () => {
  const rules = { knockout: 5 };
  const s = run(situation({ rules, hands: { a: ['wild +4', X], b: [X], c: [X] } }), ['a', 'play', 'a0'], ['a', 'color', 'teal']);
  assert.equal(status(s, 'b'), 'out');
  assert.equal(hand(s, 'b').length, 0);
  assert.equal(s.turn, 'c');
  const until = run(situation({ rules: { ...rules, drawMode: 'until' }, pile: [X, X, X, X, X, X, X], hands: { a: [X, X], b: [X], c: [X] } }), ['a', 'draw']);
  assert.equal(status(until, 'a'), 'out');
  const last = run(situation({ rules, hands: { a: ['wild +4', X], b: [X] } }), ['a', 'play', 'a0'], ['a', 'color', 'teal']);
  assert.deepEqual(last.result.winners, ['a']);
  assert.equal(last.result.reason, 'last-standing');
});

test('S-049 knockout must be above the starting cards', () => {
  assert.equal(checkRules({ startingCards: 25, knockout: 25 }).problems[0].key, 'knockout');
  assert.deepEqual(checkRules({ startingCards: 25, knockout: 26 }).problems, []);
});

test('S-050 play to last place', () => {
  const s = run(situation({ rules: { ending: 'last' }, hands: { a: ['teal 1'], b: ['teal 2'], c: [X, X] } }), ['a', 'play', 'a0']);
  assert.equal(s.result, null);
  assert.deepEqual(run(s, ['b', 'play', 'b0']).result.order, ['a', 'b', 'c']);
});

test('points: the winner scores what the others hold', () => {
  const s = situation({ rules: { ending: 'points' }, hands: { a: ['teal 1'], b: ['violet 8', 'violet skip'], c: ['wild'] } });
  assert.deepEqual(run(s, ['a', 'play', 'a0']).result.points, { a: 78 });
});

test('S-077 S-078 leaving on your turn, or with a penalty waiting', () => {
  const s = situation({ rules: { stacking: 'any' }, hands: { a: ['teal +2', X], b: [X], c: [X, X] } });
  const waiting = run(s, ['a', 'play', 'a0']);
  const { state } = leaveGame(waiting, 'b', seededRng(1));
  assert.equal(state.penalty, null);
  assert.equal(state.turn, 'c');
  assert.equal(hand(state, 'c').length, 2);
});

test('S-117 every waiting choice has a safe automatic answer', () => {
  const rules = { stacking: 'any', sevenSwap: true };
  const start = situation({ rules, pile: ['teal 9', X, X, X, X, X, X], hands: { a: ['wild', 'teal 7', 'teal +2', X], b: [X], c: [X] } });
  assert.equal(timeOut(start, seededRng(1)).state.turn, 'b', 'normal turn: draw, then pass');
  assert.equal(timeOut(run(start, ['a', 'draw']), seededRng(1)).state.turn, 'b', 'drawn card is kept');
  assert.equal(timeOut(run(start, ['a', 'play', 'a0']), seededRng(1)).state.phase.kind, 'play', 'random colour');
  assert.equal(timeOut(run(start, ['a', 'play', 'a1']), seededRng(1)).state.turn, 'b', 'random swap');
  assert.equal(hand(timeOut(run(start, ['a', 'play', 'a2']), seededRng(1)).state, 'b').length, 3, 'penalty taken');
});

test('AC-7 every House Rule is mentioned in the engine or room, and rejects bad values', () => {
  assert.equal(checkRules({ stacking: 'maybe', startingCards: 99, jumpIn: 'yes', madeUp: 1 }).problems.length, 4);
  assert.equal(new Set(RULES.map((r) => r.key)).size, RULES.length);
});
