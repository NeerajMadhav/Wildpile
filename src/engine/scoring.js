/** Points for cards left in hands. Only "points" rooms use them to win a match. */
import { faceOf } from './deck.js';

export function handPoints(state, player) {
  return player.hand.reduce((sum, id) => {
    const face = faceOf(state.table, id);
    if (face.c === null) return sum + state.rules.wildPoints;
    return sum + (face.k === 'num' ? face.n : state.rules.actionPoints);
  }, 0);
}

/** The winner scores what everyone else is left holding. Tied winners share it. */
export function roundPoints(state, winners) {
  if (!winners.length) return {};
  const total = state.players
    .filter((p) => !winners.includes(p.id))
    .reduce((sum, p) => sum + (p.outPoints ?? handPoints(state, p)), 0);
  return Object.fromEntries(winners.map((id) => [id, Math.floor(total / winners.length)]));
}

/** Everyone who shares the highest score, once someone has reached the target. Otherwise nobody. */
export function matchWinners(scores, target) {
  const best = Math.max(0, ...Object.values(scores));
  return best < target ? [] : Object.keys(scores).filter((id) => scores[id] === best);
}
