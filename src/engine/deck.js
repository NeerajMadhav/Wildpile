/**
 * Builds, shuffles, deals and draws cards. Used by both House Rules and Just Cards.
 * A table is { cards: { id: { light, dark? } }, side, draw: [ids], discard: [ids] }; the last item is the top.
 * Card IDs are handed out after a shuffle, so an ID never hints at what the card is.
 */
import { DECKS } from './cards.js';
import { ensure } from './errors.js';
import { shuffle } from './random.js';

export const MAX_PLAYERS = 15;
const MAX_DECKS = 40;
const KEPT_DISCARDS = 3; // As many as the screens show.

export const reserveFor = (players) => Math.max(20, players * 3);

/** One whole deck, without the removed card types. Sides are paired randomly, so nobody can learn what is on the back. */
function oneDeck({ deck, removedKinds }, rng) {
  const { light, dark } = DECKS[deck];
  const darkFaces = dark ? shuffle(dark(), rng) : [];
  return light().map((face, i) => (dark ? { light: face, dark: darkFaces[i] } : { light: face })).filter((pair) => !removedKinds.includes(pair.light.k));
}

/** Gives shuffled cards new IDs, starting at `from`. */
const withIds = (pairs, from, rng) => Object.fromEntries(shuffle(pairs, rng).map((pair, i) => [`c${from + i}`, pair]));

/** Adds whole decks until every hand plus a reserve fits. */
export function buildTable({ deck, players, startingCards, removedKinds = [], emptyPile = 'shuffle', rng }) {
  const recipe = { deck, removedKinds };
  const needed = players * startingCards + reserveFor(players);
  const pairs = [];
  let decks = 0;
  while (pairs.length < needed && decks < MAX_DECKS) {
    pairs.push(...oneDeck(recipe, rng));
    decks += 1;
    ensure(pairs.length > 0, 'NO_CARDS', 'There are no cards left to play with. Add some card types back.');
  }
  ensure(pairs.length >= needed, 'NOT_ENOUGH_CARDS', 'There are not enough cards. Add some card types back.');

  const cards = withIds(pairs, 0, rng);
  return { cards, decks, refill: emptyPile === 'fresh' ? recipe : null, side: 'light', draw: shuffle(Object.keys(cards), rng), discard: [] };
}

/** What a card counts as now. A masked card nobody doubted stays what its player said it was, for as long as it lies there. */
export const faceOf = (table, id) => table.claims?.[id] ?? table.cards[id][table.side];
export const topCard = (table) => table.discard.at(-1);

export function reshuffleDiscards(table, rng) {
  const top = table.discard.pop();
  table.draw = shuffle([...table.draw, ...table.discard], rng);
  table.discard = top === undefined ? [] : [top];
  // Back in the pile, a masked card is itself again.
  if (table.claims) table.claims = Object.fromEntries(Object.entries(table.claims).filter(([id]) => id === top));
}

const canRefill = (table) => Boolean(table.refill) && table.decks < MAX_DECKS;

/**
 * A new deck joins and the old played cards are put away, so a long game never gets heavier.
 * `cards` is shared between old and new states, so it is replaced, never changed. IDs are never used twice.
 */
function addFreshDeck(table, rng) {
  const from = table.nextId ?? Object.keys(table.cards).length;
  const fresh = withIds(oneDeck(table.refill, rng), from, rng);
  const away = new Set(table.discard.splice(0, Math.max(0, table.discard.length - KEPT_DISCARDS)));
  table.cards = { ...Object.fromEntries(Object.entries(table.cards).filter(([id]) => !away.has(id))), ...fresh };
  if (table.claims) table.claims = Object.fromEntries(Object.entries(table.claims).filter(([id]) => table.discard.includes(id)));
  table.nextId = from + Object.keys(fresh).length;
  table.draw = shuffle(Object.keys(fresh), rng);
  table.decks += 1;
}

/** Takes up to `count` cards from the pile. When it runs out, a fresh deck joins, or the discards are reshuffled. */
export function drawCards(table, count, rng) {
  const taken = [];
  while (taken.length < count) {
    if (table.draw.length === 0) {
      if (canRefill(table)) addFreshDeck(table, rng);
      else if (table.discard.length > 1) reshuffleDiscards(table, rng);
      else break;
    }
    taken.push(table.draw.pop());
  }
  return taken;
}

export const cardsAvailable = (table) => (canRefill(table) ? Infinity : 0) + table.draw.length + Math.max(0, table.discard.length - 1);

export function returnToPile(table, ids, rng) {
  table.draw = shuffle([...table.draw, ...ids], rng);
}

/** Turns over the first card. Only a number card may start a round, if the deck has any. */
export function turnFirstCard(table, rng) {
  const hasNumber = table.draw.some((id) => faceOf(table, id).k === 'num');
  let id = table.draw.pop();
  while (hasNumber && faceOf(table, id).k !== 'num') {
    returnToPile(table, [id], rng);
    id = table.draw.pop();
  }
  table.discard.push(id);
  return faceOf(table, id);
}
