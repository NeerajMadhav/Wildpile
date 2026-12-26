import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { DECKS } from '../../src/engine/cards.js';
import { buildTable, drawCards, faceOf, reserveFor, returnToPile, turnFirstCard } from '../../src/engine/deck.js';
import { secureRng, shuffle } from '../../src/engine/random.js';
import { seededRng } from '../helpers/seeded.js';

test('deck sizes match the plan: 108, 132 and 112', () => {
  assert.equal(DECKS.classic.light().length, 108);
  assert.equal(DECKS.brutal.light().length, 132);
  assert.equal(DECKS.twosided.light().length, 112);
  assert.equal(DECKS.twosided.dark().length, 112);
});

test('AC-6 enough whole decks are added for every group and hand size', () => {
  for (const deck of Object.keys(DECKS)) {
    for (const players of [2, 3, 5, 10, 14, 15]) {
      for (const startingCards of [1, 2, 7, 11, 24, 25]) {
        const table = buildTable({ deck, players, startingCards, rng: seededRng(players) });
        assert.ok(table.draw.length >= players * startingCards + reserveFor(players));
        assert.equal(table.draw.length, table.decks * DECKS[deck].light().length);
        assert.equal(new Set(table.draw).size, table.draw.length, 'S-017 every card has its own identity');
      }
    }
  }
  assert.equal(buildTable({ deck: 'classic', players: 15, startingCards: 11, rng: secureRng }).decks, 2);
});

test('S-006 a round always starts on a number card', () => {
  for (let seed = 0; seed < 300; seed += 1) {
    const rng = seededRng(seed);
    const table = buildTable({ deck: 'brutal', players: 2, startingCards: 7, rng });
    const total = table.draw.length;
    assert.equal(turnFirstCard(table, rng).k, 'num');
    assert.equal(table.draw.length + table.discard.length, total);
  }
});

test('S-009 the discards are reshuffled when the pile runs out, keeping the top card', () => {
  const table = { cards: {}, draw: ['a'], discard: ['b', 'c', 'top'] };
  assert.deepEqual(drawCards(table, 3, seededRng(1)).sort(), ['a', 'b', 'c']);
  assert.deepEqual(table.discard, ['top']);
});

test('S-010 drawing gives only what exists', () => {
  const table = { cards: {}, draw: ['a'], discard: ['top'] };
  assert.deepEqual(drawCards(table, 5, seededRng(1)), ['a']);
  assert.deepEqual(drawCards(table, 5, seededRng(1)), []);
});

test('S-066 removing card types adds decks, and removing everything is refused', () => {
  const options = { deck: 'classic', players: 4, startingCards: 7, rng: seededRng(1) };
  const table = buildTable({ ...options, removedKinds: ['num'] });
  assert.ok(table.draw.length >= 48 && table.draw.every((id) => faceOf(table, id).k !== 'num'));
  const all = ['num', 'skip', 'reverse', 'draw', 'wild', 'wilddraw'];
  assert.throws(() => buildTable({ ...options, removedKinds: all }), { code: 'NO_CARDS' });
});

test('two-sided cards are paired differently every game', () => {
  const backs = (seed) => {
    const table = buildTable({ deck: 'twosided', players: 2, startingCards: 7, rng: seededRng(seed) });
    return Object.values(table.cards).filter((c) => c.light.k === 'num' && c.light.c === 'teal' && c.light.n === 0).map((c) => c.dark);
  };
  assert.notDeepEqual(backs(1), backs(2));
});

test('AC-14 fairness: over 100,000 secure shuffles every card reaches every position equally often', () => {
  const size = 10;
  const rounds = 100_000;
  const counts = Array.from({ length: size }, () => new Array(size).fill(0));
  for (let r = 0; r < rounds; r += 1) {
    shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8, 9], secureRng).forEach((card, position) => (counts[card][position] += 1));
  }
  const expected = rounds / size;
  const chi = counts.flat().reduce((sum, seen) => sum + (seen - expected) ** 2 / expected, 0);
  // 81 degrees of freedom: a fair shuffle exceeds 170 less than once in a million runs.
  assert.ok(chi < 170, `chi-square was ${chi.toFixed(1)}`);
});

test('AC-14 returned cards are reshuffled, so their position is not predictable', () => {
  const positions = new Set();
  for (let i = 0; i < 200; i += 1) {
    const table = { draw: ['a', 'b', 'c', 'd'] };
    returnToPile(table, ['x'], secureRng);
    positions.add(table.draw.indexOf('x'));
  }
  assert.equal(positions.size, 5);
});

test('AC-14 no weak or repeatable randomness exists in the game or server code', () => {
  for (const dir of ['src/engine', 'src/server']) {
    for (const file of readdirSync(dir)) {
      assert.doesNotMatch(readFileSync(`${dir}/${file}`, 'utf8'), /Math\.random|seededRng/, file);
    }
  }
});
