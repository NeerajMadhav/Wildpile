/**
 * Randomness for the whole game.
 * An `rng` is a function: rng(n) gives a whole number from 0 to n - 1, all equally likely.
 * Real games always use secureRng. Tests pass their own repeatable one from test/helpers.
 */
import { randomInt } from 'node:crypto';

export const secureRng = (n) => randomInt(n);

/** Fisher-Yates shuffle, in place. Every order is equally likely. */
export function shuffle(list, rng) {
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = rng(i + 1);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

export const pick = (list, rng) => list[rng(list.length)];
