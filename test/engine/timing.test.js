/** Running out of time, fresh decks, and joining a running round. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { DECKS } from '../../src/engine/cards.js';
import { AVATARS, avatarVariant, makeAvatar, readAvatar } from '../../src/engine/avatars.js';
import { buildTable, drawCards } from '../../src/engine/deck.js';
import { cardsForNewcomer, joinGame, mustDraw, startFinalLap, timeOut } from '../../src/engine/game.js';
import { applyTableAction, createTable, joinTable } from '../../src/engine/table.js';
import { DEFAULT_RULES, rulesForTable } from '../../src/engine/rules.js';
import { seededRng } from '../helpers/seeded.js';
import { checkInvariants, hand, run, situation } from '../helpers/setup.js';

const X = 'violet 3';
const late = (state) => timeOut(state, seededRng(1), { isAbsent: false }).state;

test('not playing or drawing in time costs two cards and the turn', () => {
  const s = late(situation({ hands: { a: ['teal 1', X], b: [X] } }));
  assert.equal(hand(s, 'a').length, 4);
  assert.equal(s.turn, 'b');
});

test('someone who lost connection only draws one', () => {
  assert.equal(hand(timeOut(situation({ hands: { a: ['teal 1', X], b: [X] } }), seededRng(1)).state, 'a').length, 3);
});

test('the late cards come on top of a waiting penalty', () => {
  const s = run(situation({ rules: { stacking: 'any' }, hands: { a: ['teal +2', X], b: [X], c: [X] } }), ['a', 'play', 'a0']);
  assert.equal(hand(late(s), 'b').length, 1 + 2 + 2);
});

test('no late cards after already drawing, while choosing, or when the rule is 0', () => {
  const start = situation({ pile: ['teal 9', X, X], hands: { a: ['wild', X, X], b: [X] } });
  assert.equal(hand(late(run(start, ['a', 'draw'])), 'a').length, 4);
  assert.equal(hand(late(run(start, ['a', 'play', 'a0'])), 'a').length, 2);
  assert.equal(hand(late(situation({ rules: { timeoutPenalty: 0 }, hands: { a: [X, X], b: [X] } })), 'a').length, 3);
});

test('late cards can knock someone out, and the round goes on', () => {
  const s = late(situation({ rules: { knockout: 4 }, hands: { a: [X, X], b: [X], c: [X] } }));
  assert.equal(s.players[0].status, 'out');
  assert.equal(s.turn, 'b');
});

test('an empty pile brings a whole fresh deck with new card IDs, and old states stay untouched', () => {
  for (const deck of Object.keys(DECKS)) {
    const rng = seededRng(3);
    const table = buildTable({ deck, players: 2, startingCards: 7, emptyPile: 'fresh', rng });
    const size = DECKS[deck].light().length;
    const before = table.cards;
    const all = drawCards(table, size + 5, rng);
    assert.equal(new Set(all).size, size + 5);
    assert.equal(table.decks, 2);
    assert.equal(table.draw.length, size - 5);
    assert.equal(Object.keys(before).length, size, 'the shared list was not changed');
    assert.ok(all.every((id) => table.cards[id]));
  }
});

test('played cards are put away when a fresh deck joins, and undo never reaches for them', () => {
  const rng = seededRng(2);
  let s = createTable({ playerIds: ['a', 'b'], rules: { ...DEFAULT_RULES, startingCards: 7 }, rng });
  for (let i = 0; i < 6; i += 1) s = applyTableAction(s, 'a', { type: 'play', cards: [s.players[0].hand[0]] }, rng).state;
  while (s.table.decks === 1) s = applyTableAction(s, 'b', { type: 'draw', count: 30 }, rng).state;
  assert.equal(s.table.discard.length, 3);
  assert.equal(s.undo, null);
  checkInvariants(s, Object.keys(s.table.cards).length);
});

test('a fresh deck keeps removed card types out and is announced once', () => {
  const rng = seededRng(5);
  const table = buildTable({ deck: 'classic', players: 2, startingCards: 1, removedKinds: ['skip'], emptyPile: 'fresh', rng });
  drawCards(table, table.draw.length + 1, rng);
  assert.ok(Object.values(table.cards).every((card) => card.light.k !== 'skip'));
  const s = situation({ pile: [X], hands: { a: [X, X], b: [X] } });
  s.table.refill = { deck: 'classic', removedKinds: [] };
  const step = timeOut(s, rng, { isAbsent: false });
  assert.deepEqual(step.events.filter((e) => e.type === 'freshDeck').map((e) => e.count), [107]);
  checkInvariants(step.state, Object.keys(step.state.table.cards).length);
});

test('a newcomer gets the average plus one, without disturbing the turn', () => {
  const s = situation({ hands: { a: [X, X, X, X], b: [X, X], c: [X, X, X] } });
  const { state, events } = joinGame(s, 'd', seededRng(1));
  assert.equal(hand(state, 'd').length, 4);
  assert.equal(state.turn, s.turn);
  assert.equal(events[0].type, 'dealtIn');
  assert.equal(joinGame(state, 'd', seededRng(1)).state, state, 'joining twice changes nothing');
  checkInvariants(state, Object.keys(state.table.cards).length);
});

test('a newcomer is never knocked out by their first cards', () => {
  assert.equal(cardsForNewcomer(situation({ rules: { knockout: 5 }, hands: { a: [X, X, X, X], b: [X, X, X, X] } })), 4);
});

test('Just Cards: a newcomer is dealt in too', () => {
  const s = createTable({ playerIds: ['a', 'b'], rules: { ...DEFAULT_RULES, startingCards: 5 }, rng: seededRng(1) });
  assert.equal(joinTable(s, 'c', seededRng(1)).state.players[2].hand.length, 6);
});

test('every character number reads back to itself, and changing colour keeps the rest', () => {
  for (let n = 0; n < AVATARS; n += 1) assert.equal(makeAvatar(readAvatar(n)), n);
  assert.equal(new Set(Array.from({ length: 8 }, (_, i) => avatarVariant(100, i))).size, 8);
  assert.equal(readAvatar(avatarVariant(100, 3)).face, readAvatar(100).face);
});

test('nothing fits: drawing for someone costs nothing extra, and they may still play the card', () => {
  const s = situation({ hands: { a: ['coral 1', 'coral 2'], b: ['teal 1', 'teal 2'] }, pile: ['teal 9', ...Array(20).fill('amber 9')] });
  assert.equal(mustDraw(s), true);
  const { state, events } = timeOut(s, seededRng(1), { isAbsent: false, drawsForThem: true });
  assert.deepEqual(events.map((e) => e.type), ['draw']);
  assert.equal(events[0].count, 1);
  assert.equal(state.phase.kind, 'drawn');
  assert.equal(state.turn, 'a');
  assert.equal(mustDraw(state), false);
});

test('nothing to stack: the waiting cards are taken, without a fine', () => {
  let s = situation({ hands: { a: ['teal +2', 'teal 1', 'teal 2'], b: ['coral 1', 'coral 2'], c: ['teal 1', 'teal 2'] }, rules: { stacking: 'same' } });
  s = run(s, ['a', 'play', 'a0']);
  assert.equal(mustDraw(s), true);
  const { state } = timeOut(s, seededRng(1), { isAbsent: false, drawsForThem: true });
  assert.equal(hand(state, 'b').length, 4);
});

test('someone who could play is never drawn for', () => {
  const s = situation({ hands: { a: ['teal 1', 'coral 2'], b: ['teal 1', 'teal 2'] } });
  assert.equal(mustDraw(s), false);
  assert.equal(hand(timeOut(s, seededRng(1), { isAbsent: false, drawsForThem: true }).state, 'a').length, 4);
});

test('final lap: two more turns each, then the smallest hand wins', () => {
  const X = 'coral 1';
  let s = situation({ hands: { a: [X, X, X], b: [X, X], c: [X, X, X, X] }, rules: { playDrawn: false } });
  const lap = startFinalLap(s);
  assert.deepEqual(lap.events, [{ type: 'finalLap', count: 6 }]);
  assert.equal(startFinalLap(lap.state).state, lap.state, 'it only starts once');
  s = lap.state;
  let turns = 0;
  while (!s.result) {
    s = run(s, [s.turn, 'draw']);
    turns += 1;
  }
  assert.equal(turns, 7, 'the running turn, then two each');
  assert.equal(s.result.reason, 'time');
  assert.deepEqual(s.result.winners, ['b']);
});

test('final lap: finishing still wins, and a last draw card still lands', () => {
  const s = startFinalLap(situation({ hands: { a: ['teal +2', 'coral 1', 'coral 1'], b: ['coral 1'], c: ['coral 1', 'coral 1'] } })).state;
  s.lapLeft = 0;
  const end = run(s, ['a', 'play', 'a0']);
  assert.equal(end.result.reason, 'time');
  assert.equal(hand(end, 'b').length, 3);
});

test('small tables play longer, but chosen quick rounds and other sizes stay as they are', () => {
  const cards = (count, rules) => rulesForTable({ ...DEFAULT_RULES, ...rules }, count);
  assert.deepEqual([2, 3, 4, 15].map((n) => cards(n).startingCards), [11, 9, 7, 7]);
  assert.equal(cards(2, { startingCards: 3 }).startingCards, 3);
  assert.equal(cards(2, { startingCards: 24 }).startingCards, 25);
  assert.equal(cards(2, { smallTable: false }).startingCards, 7);
  const brutal = cards(2, { knockout: 25 });
  assert.deepEqual([brutal.startingCards, brutal.knockout], [7, 40]);
});

const miss = (state, options) => timeOut(state, seededRng(1), { isAbsent: false, isMissed: true, ...options });
/** `count` turns in a row in which only `a` lets the time run out. */
function missInARow(state, count) {
  let current = state;
  let events = [];
  for (let i = 0; i < count; i += 1) {
    ({ state: current, events } = miss(current));
    while (!current.result && current.turn !== 'a') current = run(current, [current.turn, 'draw']);
  }
  return { state: current, events };
}
const three = (rules) => situation({ rules: { playDrawn: false, ...rules }, hands: { a: ['teal 1', X], b: [X, X], c: [X, X] } });

test('five missed turns in a row end the round for that player, and the others play on', () => {
  const four = missInARow(three(), 4).state;
  assert.equal(four.players[0].status, 'active');
  assert.equal(four.players[0].missed, 4);
  const { state, events } = miss(four);
  assert.equal(state.players[0].status, 'out');
  assert.equal(hand(state, 'a').length, 0);
  assert.equal(state.turn, 'b');
  assert.equal(state.result, null);
  assert.deepEqual(events.find((e) => e.type === 'out'), { type: 'out', player: 'a', missed: 5 });
  checkInvariants(state, Object.keys(state.table.cards).length);
});

test('any move of their own starts the count again', () => {
  for (const missed of [2, 4]) {
    const back = run(missInARow(three(), missed).state, ['a', 'draw'], ['b', 'draw'], ['c', 'draw']);
    assert.equal(back.players[0].missed, 0);
    assert.equal(missInARow(back, 4).state.players[0].status, 'active');
  }
});

test('a drawn card because nothing fits, or the leader skipping, neither counts nor resets', () => {
  const s = situation({ hands: { a: [X, X], b: [X] } });
  s.players[0].missed = 3;
  assert.equal(miss(s, { drawsForThem: true }).state.players[0].missed, 3);
  assert.equal(timeOut(s, seededRng(1)).state.players[0].missed, 3);
});

test('with two players the other one wins, a waiting penalty goes too, and 0 turns the rule off', () => {
  const two = situation({ rules: { stacking: 'any' }, hands: { a: ['teal +2', X], b: ['teal +2', X], c: [X] } });
  const hit = run(two, ['a', 'play', 'a0']);
  hit.players[1].missed = 4;
  const gone = miss(hit).state;
  assert.equal(gone.penalty, null);
  assert.equal(gone.turn, 'c');
  const last = situation({ hands: { a: ['teal 1', X], b: [X] } });
  last.players[0].missed = 4;
  assert.deepEqual(miss(last).state.result.winners, ['b']);
  assert.equal(missInARow(three({ missedTurns: 0 }), 8).state.players[0].status, 'active');
});

test('missing the fifth turn while choosing a colour still leaves a colour to play on', () => {
  const s = run(situation({ hands: { a: ['wild', X, X], b: [X], c: [X] } }), ['a', 'play', 'a0']);
  s.players[0].missed = 4;
  const { state } = miss(s);
  assert.ok(state.color);
  assert.equal(state.turn, 'b');
});
