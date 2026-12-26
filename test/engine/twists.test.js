/** Team Up, Truth or Dare, Bluff and Power Up: what makes each of them different from Classic. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { DECKS } from '../../src/engine/cards.js';
import { applyAction, createGame, leaveGame, legalMoves, startFinalLap, timeOut } from '../../src/engine/game.js';
import { DARES, pickPrompt, PROMPT_LENGTH, TRUTHS } from '../../src/engine/prompts.js';
import { checkRules, DEFAULT_RULES } from '../../src/engine/rules.js';
import { teamOf } from '../../src/engine/teams.js';
import { seededRng } from '../helpers/seeded.js';
import { hand, run, situation, status } from '../helpers/setup.js';

const refuses = (state, player, action, code) => assert.throws(() => applyAction(state, player, action, seededRng(1)), { code });
const types = (state) => state.log.map((e) => e.type);

// ---------- Team Up ----------

const TEAMS = { teams: true };
const four = (hands, more = {}) => situation({ hands: { a: hands[0], b: hands[1], c: hands[2], d: hands[3] }, ...more, rules: { ...TEAMS, ...more.rules } });

test('partners sit across from each other, and odd tables get one team of three', () => {
  assert.deepEqual([0, 1, 2, 3].map((seat) => teamOf(seat, 4)), [0, 1, 0, 1]);
  assert.deepEqual([0, 1, 2, 3, 4, 5].map((seat) => teamOf(seat, 6)), [0, 1, 2, 0, 1, 2]);
  assert.deepEqual([0, 1, 2, 3, 4].map((seat) => teamOf(seat, 5)), [0, 1, 0, 1, 0]);
  assert.throws(() => createGame({ playerIds: ['a', 'b', 'c'], rules: { ...DEFAULT_RULES, teams: true }, rng: seededRng(1) }), { code: 'NEED_TEAMS' });
  assert.equal(checkRules({ deck: 'teams' }).problems[0].key, 'deck');
  assert.equal(checkRules({ teams: true, ending: 'last' }).problems[0].key, 'ending');
});

test('running out takes half of your partner’s cards, and the team wins once both are out', () => {
  let state = run(four([['teal 1'], ['coral 2', 'coral 3'], ['amber 1', 'amber 2', 'amber 3', 'teal 9', 'teal 8'], ['coral 4', 'coral 5']]), ['a', 'play', 'a0']);
  assert.equal(state.result, null);
  assert.equal(hand(state, 'a').length, 2, 'half, rounded down');
  assert.equal(hand(state, 'c').length, 3);
  assert.equal(status(state, 'a'), 'active');

  state = run(four([['teal 1'], ['teal 2', 'coral 3'], ['teal 9'], ['coral 4', 'coral 5']]), ['a', 'play', 'a0']);
  assert.equal(status(state, 'a'), 'finished', 'a single card isn’t shared');
  assert.equal(state.result, null);
  state = run(state, ['b', 'play', 'b0'], ['c', 'play', 'c0']);
  assert.deepEqual(state.result.winners, ['c', 'a'].sort());
});

test('the partner card gives your partner the next turn', () => {
  const state = run(four([['wild mate', 'coral 1'], ['coral 2'], ['coral 3'], ['coral 4']]), ['a', 'play', 'a0'], ['a', 'color', 'coral']);
  assert.equal(state.turn, 'c');
});

test('trade: you choose what you give, and a random card comes back', () => {
  let state = run(four([['teal trade', 'coral 1', 'coral 2'], ['coral 9'], ['amber 3', 'amber 4'], ['coral 4']]), ['a', 'play', 'a0']);
  assert.equal(state.phase.kind, 'trade');
  assert.deepEqual(legalMoves(state, 'a').actions, ['trade']);
  refuses(state, 'a', { type: 'trade', cards: ['b0'] }, 'NOT_YOUR_CARD');
  state = run(state, ['a', 'trade', null, { cards: ['a1'] }]);
  assert.ok(hand(state, 'c').includes('a1'));
  assert.equal(hand(state, 'a').length, 2);
  assert.equal(hand(state, 'c').length, 2);
  assert.equal(state.turn, 'b');
});

test('partners can’t catch each other, and the final lap goes to the lighter team', () => {
  let state = run(four([['teal 1', 'teal 2'], ['teal 3', 'teal 4', 'teal 5'], ['coral 3', 'coral 1'], ['coral 4', 'coral 2']]), ['a', 'play', 'a0']);
  assert.equal(legalMoves(state, 'c').catch, null);
  assert.equal(legalMoves(state, 'b').catch, 'a');
  refuses(state, 'c', { type: 'catch', target: 'a' }, 'BAD_TARGET');
  state = startFinalLap(state).state;
  const rng = seededRng(4);
  while (!state.result) state = timeOut(state, rng).state;
  assert.equal(state.result.reason, 'time');
  assert.deepEqual(state.result.winners, ['a', 'c']);
});

test('a team that has left can’t hold up the round', () => {
  let state = four([['teal 1', 'teal 2'], ['teal 3'], ['coral 3'], ['coral 4']]);
  state = leaveGame(state, 'b', seededRng(1)).state;
  assert.equal(state.result, null);
  state = leaveGame(state, 'd', seededRng(1)).state;
  assert.deepEqual(state.result.winners, ['a', 'c']);
});

// ---------- Truth or Dare ----------

const dareTable = (rules = {}) => situation({ hands: { a: ['teal dare', 'coral 1', 'coral 2'], b: ['teal 3', 'coral 4'], c: ['coral 5', 'coral 6'] }, rules: { deck: 'dare', ...rules } });

test('a dare card offers a truth, a dare or the cards', () => {
  const state = run(dareTable(), ['a', 'play', 'a0']);
  assert.equal(state.turn, 'b');
  assert.deepEqual(legalMoves(state, 'b').actions, ['truth', 'dare', 'take']);
  const drew = run(state, ['b', 'take']);
  assert.equal(hand(drew, 'b').length, 4);
  assert.equal(drew.turn, 'c', 'drawing also costs the turn');
  assert.deepEqual(legalMoves(run(dareTable({ dares: 'truth' }), ['a', 'play', 'a0']), 'b').actions, ['truth', 'take']);
  refuses(run(dareTable({ dares: 'truth' }), ['a', 'play', 'a0']), 'b', { type: 'dare' }, 'NOT_NOW');
});

test('whoever played the card judges it: done means no cards and you still play', () => {
  const state = run(dareTable(), ['a', 'play', 'a0'], ['b', 'dare']);
  assert.ok(DARES.includes(state.phase.prompt.text));
  assert.deepEqual(legalMoves(state, 'a').actions, ['done', 'fail']);
  assert.deepEqual(legalMoves(state, 'c').actions, []);
  assert.deepEqual(legalMoves(state, 'c', { away: new Set(['a']) }).actions, ['done', 'fail'], 'someone else decides if they lost connection');
  refuses(state, 'c', { type: 'done' }, 'NOT_YOURS');
  refuses(state, 'b', { type: 'done' }, 'NOT_YOURS');
  const done = run(state, ['a', 'done']);
  assert.equal(done.turn, 'b');
  assert.equal(done.phase.kind, 'play');
  assert.equal(hand(done, 'b').length, 2);
  assert.equal(done.stats.b.dares, 1);
  const failed = run(state, ['a', 'fail']);
  assert.equal(hand(failed, 'b').length, 4);
  assert.equal(failed.turn, 'c');
  const gaveUp = run(state, ['b', 'take']);
  assert.equal(hand(gaveUp, 'b').length, 4);
});

test('a dare nobody judges counts as done; not choosing in time takes the cards', () => {
  const chosen = run(dareTable(), ['a', 'play', 'a0'], ['b', 'truth']);
  const settled = timeOut(chosen, seededRng(1), { isAbsent: false, isMissed: true }).state;
  assert.equal(settled.turn, 'b');
  assert.equal(settled.players[1].missed, 0, 'waiting for a judge isn’t a missed turn');
  assert.equal(hand(timeOut(chosen, seededRng(1), { isAbsent: true }).state, 'b').length, 4, 'someone who lost connection takes the cards');
  const undecided = timeOut(run(dareTable(), ['a', 'play', 'a0']), seededRng(1), { isAbsent: false, isMissed: true }).state;
  assert.equal(hand(undecided, 'b').length, 4);
});

test('the wild dare picks a colour first and is worth four cards', () => {
  const state = run(situation({ hands: { a: ['wild dare', 'coral 1'], b: ['teal 3'] }, rules: { deck: 'dare' } }), ['a', 'play', 'a0'], ['a', 'color', 'amber']);
  assert.equal(state.phase.kind, 'dare');
  assert.equal(state.phase.count, 4);
});

test('the lists are long, varied and tidy', () => {
  for (const list of [TRUTHS, DARES]) {
    assert.ok(list.length >= 75);
    assert.equal(new Set(list.map((text) => text.toLowerCase())).size, list.length, 'no doubles');
    for (const text of list) {
      assert.ok(text.length >= 15 && text.length <= PROMPT_LENGTH, text);
      assert.match(text, /[.?”]$/, text);
      // Works for everyone, whoever they are, and stays friendly.
      assert.doesNotMatch(text, /\b(he|she|him|her|his|hers|boy|girl|boys|girls|man|woman|boyfriend|girlfriend|kiss|naked|drink|drunk|sex\w*)\b/i, text);
    }
  }
});

test('your own truths and dares come up, never for their writer, and nothing repeats until all are used', () => {
  const rng = seededRng(5);
  const state = { prompts: { truth: [{ text: 'Mine?', by: 'a' }], dare: [] }, usedPrompts: [] };
  const forWriter = Array.from({ length: TRUTHS.length }, () => pickPrompt(state, 'truth', 'a', rng));
  assert.ok(!forWriter.includes('Mine?'));
  assert.equal(new Set(forWriter).size, TRUTHS.length);
  assert.equal(pickPrompt(state, 'truth', 'b', rng), 'Mine?', 'the only one left');
  assert.ok(pickPrompt(state, 'truth', 'b', rng), 'starts over when everything was used');
  const soon = Array.from({ length: 200 }, (_, seed) => {
    const fresh = { prompts: { truth: [{ text: 'Mine?', by: 'a' }], dare: [] }, usedPrompts: [] };
    const random = seededRng(seed);
    return [1, 2, 3].some(() => pickPrompt(fresh, 'truth', 'b', random) === 'Mine?');
  }).filter(Boolean).length;
  assert.ok(soon > 150, `own ones turn up early (${soon} of 200)`);
});

// ---------- Bluff ----------

const bluffTable = (first = 'masked coral 8', more = {}) => situation({ hands: { a: [first, 'coral 1', 'coral 2'], b: ['teal 3', 'coral 4'], c: ['teal 7', 'coral 6'] }, rules: { deck: 'bluff' }, ...more });
const TEAL_7 = { c: 'teal', k: 'num', n: 7 };
const lie = (state = bluffTable()) => run(state, ['a', 'bluff', null, { cards: ['a0'], claim: TEAL_7 }]);

test('a masked card must be played with a claim that could be true', () => {
  const state = bluffTable();
  refuses(state, 'a', { type: 'play', cards: ['a0'] }, 'SAY_WHAT');
  refuses(state, 'a', { type: 'bluff', cards: ['a0'], claim: { c: 'coral', k: 'num', n: 8 } }, 'NO_MATCH');
  refuses(state, 'a', { type: 'bluff', cards: ['a0'] }, 'NO_MATCH');
  refuses(state, 'a', { type: 'bluff', cards: ['a1'], claim: TEAL_7 }, 'NOT_MASKED');
  const { claims, cards } = legalMoves(state, 'a');
  assert.deepEqual(cards, ['a0']);
  assert.ok(claims.some((f) => f.c === 'teal' && f.k === 'skip') && claims.some((f) => f.k === 'wilddraw'));
  assert.ok(claims.every((f) => f.c === 'teal' || f.c === null || f.n === 5));
});

test('nobody doubts it: the card counts as what was said, until it is shuffled back', () => {
  const state = run(lie(), ['b', 'believe']);
  assert.deepEqual([state.color, state.turn, hand(state, 'a').length], ['teal', 'b', 2]);
  assert.equal(state.table.claims.a0.n, 7);
  assert.equal(state.stats.a.lies, 1);
  assert.equal(run(state, ['b', 'play', 'b0']).color, 'teal');
  const byClock = timeOut(lie(), seededRng(1), { isAbsent: false, isMissed: true }).state;
  assert.equal(byClock.turn, 'b');
  assert.equal(byClock.players[0].missed, 0);
});

test('a lie that is called out comes back with extra cards, and the turn is over', () => {
  const state = run(lie(), ['c', 'accuse']);
  assert.equal(hand(state, 'a').length, 4, 'the card back, plus one');
  assert.ok(hand(state, 'a').includes('a0'));
  assert.equal(state.turn, 'b');
  assert.equal(state.table.discard.length, 1);
  assert.ok(!JSON.stringify(state.log.at(-1)).includes('coral'), 'the real card stays secret');
});

test('doubting the truth costs the doubter, and the card still counts', () => {
  const state = run(lie(bluffTable('masked teal 7')), ['c', 'accuse']);
  assert.equal(hand(state, 'c').length, 3);
  assert.deepEqual([state.turn, state.color, state.stats.a.lies], ['b', 'teal', 0]);
});

test('only the next player waves it through, nobody doubts themselves, and a late doubt is refused', () => {
  const state = lie();
  refuses(state, 'c', { type: 'believe' }, 'NOT_YOURS');
  refuses(state, 'a', { type: 'accuse' }, 'BAD_TARGET');
  refuses(run(state, ['b', 'believe']), 'c', { type: 'accuse' }, 'TOO_LATE');
});

test('a claimed +2 only lands once it is believed', () => {
  const claim = { c: 'teal', k: 'draw', n: 2 };
  const state = run(bluffTable(), ['a', 'bluff', null, { cards: ['a0'], claim }]);
  assert.equal(hand(state, 'b').length, 2);
  assert.equal(hand(run(state, ['b', 'believe']), 'b').length, 4);
  assert.equal(hand(run(state, ['b', 'accuse']), 'b').length, 2);
});

test('you can win on a lie, unless someone calls it', () => {
  const last = () => lie(situation({ hands: { a: ['masked coral 8'], b: ['teal 3'], c: ['coral 6'] }, rules: { deck: 'bluff' } }));
  assert.deepEqual(run(last(), ['b', 'believe']).result.winners, ['a']);
  const caught = run(last(), ['b', 'accuse']);
  assert.equal(caught.result, null);
  assert.equal(hand(caught, 'a').length, 2);
});

test('a player who leaves while their card is doubted takes nothing out of the game', () => {
  const state = leaveGame(lie(), 'a', seededRng(1)).state;
  assert.equal(state.claim, null);
  assert.equal(state.turn, 'b');
  assert.equal(state.table.draw.length, 43);
});

// ---------- Power Up ----------

const powerTable = (first, rest = {}) => situation({ hands: { a: [first, 'coral 1', 'coral 2'], b: ['coral 3', 'coral 4'], c: ['coral 5', 'coral 6'] }, rules: { deck: 'power' }, ...rest });
const usePower = (state) => run(state, ['a', 'play', 'a0', { power: true }]);
const powerOf = (state) => state.players.map((p) => p.power);

test('power lets a number match its second colour, once', () => {
  const state = powerTable('amber 9 ~teal');
  assert.deepEqual([legalMoves(state, 'a').cards, legalMoves(state, 'a').power], [[], ['a0']]);
  refuses(state, 'a', { type: 'play', cards: ['a0'] }, 'NO_MATCH');
  const used = usePower(state);
  assert.equal(used.color, 'amber', 'play goes on with its main colour');
  assert.deepEqual(powerOf(used), [false, true, true]);
  assert.deepEqual(legalMoves(powerTable('teal 9 ~coral'), 'a').power, [], 'never wasted on a number that fits anyway');
});

test('powered action cards hit harder', () => {
  const all = usePower(powerTable('teal +2 ~coral'));
  assert.deepEqual([hand(all, 'b').length, hand(all, 'c').length, all.turn], [3, 3, 'b']);
  assert.equal(usePower(powerTable('teal skip ~coral')).turn, 'a');
  const turned = usePower(powerTable('teal reverse ~coral'));
  assert.deepEqual([turned.direction, turned.turn], [-1, 'b'], 'turns round and skips c');
  const rain = run(usePower(powerTable('wild ~')), ['a', 'color', 'coral']);
  assert.deepEqual([hand(rain, 'b').length, hand(rain, 'c').length, rain.turn], [4, 4, 'b']);
  const aiming = run(usePower(powerTable('wild +4 ~')), ['a', 'color', 'coral']);
  assert.equal(aiming.phase.kind, 'aim');
  const hit = run(aiming, ['a', 'aim', null, { target: 'c' }]);
  assert.deepEqual([hand(hit, 'b').length, hand(hit, 'c').length, hit.turn], [2, 6, 'b']);
});

test('power comes back with a recharge card, the power wild, or when everyone has used theirs', () => {
  const empty = usePower(powerTable('amber 9 ~teal'));
  refuses({ ...empty, turn: 'a' }, 'a', { type: 'play', cards: ['a1'], power: true }, 'NO_POWER');
  const state = powerTable('teal 7 !');
  state.players[0].power = false;
  assert.deepEqual(powerOf(run(state, ['a', 'play', 'a0'])), [true, true, true]);
  const wild = powerTable('wild power');
  wild.players[0].power = false;
  assert.deepEqual(powerOf(run(wild, ['a', 'play', 'a0'])), [true, false, false]);
  const last = powerTable('amber 9 ~teal');
  last.players[1].power = false;
  last.players[2].power = false;
  assert.deepEqual(powerOf(usePower(last)), [true, true, true]);
});

test('power also comes back when the only player who still had it leaves', () => {
  const state = powerTable('amber 9');
  state.players[0].power = false;
  state.players[1].power = false;
  assert.deepEqual(leaveGame(state, 'c', seededRng(1)).state.players.slice(0, 2).map((p) => p.power), [true, true]);
});

test('every new deck is balanced across the four colours', () => {
  for (const deck of ['teams', 'dare', 'bluff', 'power']) {
    const faces = DECKS[deck].light();
    const count = (c) => faces.filter((f) => f.c === c).length;
    assert.ok(faces.length >= 104 && faces.length <= 120, `${deck}: ${faces.length}`);
    assert.equal(new Set(['coral', 'teal', 'violet', 'amber'].map(count)).size, 1, deck);
    assert.ok(faces.every((f) => f.x !== f.c || f.c === null), 'the second colour is always another one');
  }
});
