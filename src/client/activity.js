/**
 * Turns game events into rows for "What just happened", each with its own kind and picture, so moves are easy to tell apart.
 * Pure: how a row looks is in components/activity.jsx, the sentences come from words.js.
 */
import { describe } from './words.js';

/** Icons for events that aren't about a card or a number of cards. */
const ICONS = {
  claim: ['special', 'mask'], accuse: ['special', 'eye'], prompt: ['special', 'dare'], dareDone: ['special', 'up'], dareFailed: ['hit', 'close'], trade: ['special', 'trade'], recharge: ['special', 'power'],
  flip: ['special', 'flip'], swap: ['special', 'reverse'], rotate: ['special', 'direction'], challenge: ['special', 'eye'], call: ['special', 'up'], finish: ['special', 'crown'],
  out: ['hit', 'close'], timeout: ['hit', 'clock'], finalLap: ['table', 'clock'],
};
const TAKEN = { rain: 'hit', aimed: 'hit', share: 'draw', draw: 'draw', dealtIn: 'draw', penalty: 'hit', caught: 'hit', late: 'hit' };

/** Returns { kind, text, player } plus one picture: `card`, `count`, `color` or `icon`. Null when there is nothing to tell. */
export function rowOf(event, who) {
  if (event.type === 'deal') return { kind: 'round', text: 'New cards for everyone', player: null, icon: 'rules' };
  const text = describe(event, who);
  if (!text) return null;
  const row = { text, player: event.player ?? null };
  if (event.type === 'play') return { ...row, kind: 'play', card: event.cards.at(-1) };
  if (event.type === 'color') return { ...row, kind: 'special', color: event.color };
  if (event.type === 'freshDeck') return { ...row, kind: 'table', icon: 'rules' };
  if (TAKEN[event.type] && event.count) return { ...row, kind: TAKEN[event.type], count: event.count };
  if (event.type === 'out' && event.missed) return { ...row, kind: 'hit', icon: 'clock' };
  const [kind, icon] = ICONS[event.type] ?? ['table', 'info'];
  return { ...row, kind, icon };
}
