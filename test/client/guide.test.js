/** Card explanations follow the room's own rules, and sound and vibration follow the kind of card. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { cardClass, cardsInPlay, explainCard, rulesInWords } from '../../src/client/guide.js';
import { BUZZ, feelOf } from '../../src/client/table-effects.js';
import { DECKS } from '../../src/engine/cards.js';
import { PRESETS, presetRules } from '../../src/engine/presets.js';
import { DEFAULT_RULES } from '../../src/engine/rules.js';

const room = (rules = {}, mode = 'rules') => ({ mode, rules: { ...DEFAULT_RULES, ...rules }, removedKinds: [] });
const words = (card, rules, mode) => explainCard(card, room(rules, mode)).join(' ');

test('explanations change with the rules', () => {
  const seven = { c: 'teal', k: 'num', n: 7 };
  assert.match(words(seven), /No special effect/);
  assert.match(words(seven, { sevenSwap: true }), /Swap your whole hand/);
  const two = { c: 'teal', k: 'draw', n: 2 };
  assert.match(words(two), /draws 2 cards and misses a turn/);
  assert.doesNotMatch(words(two), /pass it on/);
  assert.match(words(two, { stacking: 'any' }), /any draw card/);
  assert.match(words(two, { penaltySkips: false }), /then plays/);
  assert.match(words(two, {}, 'free'), /your group decides/);
});

test('every card in every deck has a class, an explanation and a place in the guide', () => {
  for (const preset of PRESETS) {
    const here = { mode: preset.mode, rules: presetRules(preset), removedKinds: [] };
    const listed = cardsInPlay(here).flatMap(([, cards]) => cards.map((c) => `${c.k}${c.k === 'num' ? '' : (c.n ?? '')}`));
    const deck = DECKS[here.rules.deck];
    for (const card of [...deck.light(), ...(deck.dark?.() ?? [])]) {
      assert.ok(['number', 'action', 'power'].includes(cardClass(card)));
      assert.ok(explainCard(card, here).length >= 2, card.k);
      assert.ok(listed.includes(`${card.k}${card.k === 'num' ? '' : (card.n ?? '')}`), `${card.k} is listed`);
    }
  }
});

test('the rule list leaves out rules that change nothing', () => {
  const labels = (rules) => rulesInWords(room(rules)).map(([label]) => label);
  assert.ok(labels().includes('Out of time'));
  assert.ok(!labels({ turnSeconds: 0 }).includes('Out of time'));
  assert.ok(!labels().includes('Biggest penalty'));
});

test('number, action and power cards sound and feel different', () => {
  const played = (card, player = 'a', moment = null) => feelOf({ events: [{ type: 'play', player, cards: [card] }], me: 'a', moment, isMyTurnNow: false });
  const five = { c: 'teal', k: 'num', n: 5 };
  const skip = { c: 'teal', k: 'skip' };
  const wild = { c: null, k: 'wild' };
  assert.deepEqual([five, skip, wild].map((card) => played(card).sounds[0][0]), ['number', 'action', 'power']);
  assert.deepEqual([five, skip, wild].map((card) => played(card).buzz), [BUZZ.number, BUZZ.action, BUZZ.power]);
  assert.equal(played(five, 'b').buzz, null, 'other people’s number cards stay quiet');
  assert.deepEqual(played(skip, 'b', { kind: 'skip', hit: ['a'] }).buzz, [70, 40], 'being hit is felt instead');
});
