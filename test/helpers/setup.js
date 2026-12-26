/** Builds small, exact situations for engine tests, and checks the "always true" rules. */
import assert from 'node:assert/strict';
import { applyAction, createGame } from '../../src/engine/game.js';
import { checkRules } from '../../src/engine/rules.js';
import { seededRng } from './seeded.js';

/**
 * "teal 5", "teal skip", "teal +2", "wild", "wild +4", "wild color" -> a face.
 * Extras go in front or at the end: "masked teal 5", "teal 5 ~coral" (second colour), "wild ~" (stronger wild), "teal 5 !" (recharges).
 */
export function face(words) {
  if (words.startsWith('masked ')) return { ...face(words.slice(7)), m: true };
  if (words.endsWith(' !')) return { ...face(words.slice(0, -2)), r: true };
  const [text, second] = words.split(' ~');
  if (second !== undefined) return { ...face(text), x: second || true };
  if (text.endsWith(' dare')) return text === 'wild dare' ? { c: null, k: 'wilddare', n: 4 } : { c: text.split(' ')[0], k: 'dare', n: 2 };
  if (text === 'wild mate' || text === 'wild power') return { c: null, k: `wild${text.slice(5)}` };
  const [c, k] = text.split(' ');
  if (c === 'wild') {
    if (!k) return { c: null, k: 'wild' };
    return k === 'color' ? { c: null, k: 'wildcolor' } : { c: null, k: 'wilddraw', n: Number(k) };
  }
  if (/^\d$/.test(k)) return { c, k: 'num', n: Number(k) };
  if (k[0] === '+') return { c, k: 'draw', n: Number(k) };
  return { c, k };
}

/**
 * A game with exact hands. Card IDs are "<player><index>", e.g. "a0"; the pile is "pile0"...
 * `dark` optionally gives the back of the same cards, in the same shape as hands.
 */
export function situation({ hands, top = 'teal 5', pile = 40, turn = 'a', rules = {}, dark = {}, seed = 1 }) {
  const checked = checkRules({ startingCards: 1, ...rules });
  assert.deepEqual(checked.problems, []);
  const ids = Object.keys(hands);
  const state = createGame({ playerIds: ids, rules: checked.rules, rng: seededRng(seed), starterId: turn });
  const cards = {};
  const add = (id, text, back) => {
    cards[id] = { light: face(text), dark: face(back ?? 'coral 1') };
    return id;
  };
  state.players.forEach((p) => {
    p.hand = hands[p.id].map((text, i) => add(`${p.id}${i}`, text, dark[p.id]?.[i]));
    state.stats[p.id].maxHand = p.hand.length;
  });
  const pileCards = Array.isArray(pile) ? pile : Array.from({ length: pile }, () => 'amber 9');
  state.table = {
    cards, decks: 1, side: 'light',
    draw: pileCards.map((text, i) => add(`pile${i}`, text)).reverse(),
    discard: [add('top', top, dark.top)],
  };
  state.color = face(top).c;
  return state;
}

/** Runs moves like ["a", "play", "a0"] or ["b", "take"], checking the invariants each time. */
export function run(state, ...moves) {
  const rng = seededRng(7);
  const events = [];
  let current = state;
  for (const [player, type, value, extra] of moves) {
    const action = { type, ...extra };
    if (type === 'play') action.cards = [value].flat();
    if (type === 'jump') Object.assign(action, { cards: [value], onto: extra?.onto ?? current.table.discard.at(-1) });
    if (type === 'color') action.color = value;
    if (type === 'swap' || type === 'catch') action.target = value;
    const total = Object.keys(current.table.cards).length;
    const step = applyAction(current, player, action, rng);
    checkInvariants(step.state, total);
    events.push(...step.events);
    current = step.state;
  }
  return Object.assign(current, { log: events });
}

export const hand = (state, id) => state.players.find((p) => p.id === id).hand;
export const status = (state, id) => state.players.find((p) => p.id === id).status;

export function checkInvariants(state, total) {
  const everywhere = [...(state.claim ? [state.claim.card] : []), ...state.table.draw, ...state.table.discard, ...state.players.flatMap((p) => p.hand)];
  assert.equal(everywhere.length, total, 'no card is lost or added');
  assert.equal(new Set(everywhere).size, total, 'every card is in one place');
  if (state.mode === 'rules' && state.phase.kind !== 'over') {
    assert.equal(status(state, state.turn), 'active', 'the turn belongs to someone who is playing');
    assert.ok(state.color !== null || state.phase.kind === 'color', 'there is an active colour');
    assert.equal(Boolean(state.claim), state.phase.kind === 'doubt', 'a card lies face down only while it can be doubted');
    if (state.rules.deck === 'power') assert.ok(state.players.some((p) => p.status === 'active' && p.power), 'someone always has power');
  }
}
