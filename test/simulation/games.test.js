/**
 * Plays thousands of complete random games and checks the "always true" rules after every move.
 * SIM_GAMES sets how many (default 10,000), split across four worker processes by SIM_PART.
 * A failure prints its seed; run it alone with SIM_SEED=<number>.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { applyAction, createGame, joinGame, leaveGame, legalMoves, startFinalLap, timeOut } from '../../src/engine/game.js';
import { checkRules, RULES } from '../../src/engine/rules.js';
import { PRESETS } from '../../src/engine/presets.js';
import { seededRng } from '../helpers/seeded.js';
import { checkInvariants, hand } from '../helpers/setup.js';

const GAMES = Number(process.env.SIM_GAMES ?? 10_000);
const MAX_MOVES = 60_000;

function randomRules(rng) {
  const rules = {};
  for (const rule of RULES) {
    if (rng(2)) continue;
    if (rule.type === 'toggle') rules[rule.key] = Boolean(rng(2));
    else if (rule.type === 'choice') rules[rule.key] = rule.options[rng(rule.options.length)][0];
  }
  rules.startingCards = [1, 2, 7, 11, 24, 25][rng(6)];
  if (rng(3) === 0) rules.knockout = rules.startingCards + 1 + rng(20);
  if (rng(2) === 0) rules.missedTurns = rng(4);
  if (rng(4) === 0) rules.maxPenalty = 1 + rng(20);
  if (rng(3) === 0) rules.lastCardPenalty = rng(11);
  if (rules.deck === 'teams') rules.teams = true;
  if (rules.teams && rules.ending === 'last') delete rules.ending;
  return rules;
}

/** Picks something legal. Plays whenever possible, so games come to an end. */
function chooseMove(state, id, rng) {
  const moves = legalMoves(state, id);
  const has = (action) => moves.actions.includes(action);
  if (moves.catch && rng(2)) return { type: 'catch', target: moves.catch };
  if (has('call') && rng(3)) return { type: 'call' };
  if (moves.jumps.length && rng(2)) return { type: 'jump', cards: [moves.jumps[0]], onto: state.table.discard.at(-1) };
  if (has('color')) return { type: 'color', color: ['coral', 'teal', 'violet', 'amber'][rng(4)] };
  for (const type of ['swap', 'aim']) if (has(type)) return { type, target: moves.targets[rng(moves.targets.length)] };
  if (has('challenge') && rng(3) === 0) return { type: 'challenge' };
  if (has('trade')) return { type: 'trade', cards: [hand(state, id)[rng(hand(state, id).length)]] };
  if (has('truth') && rng(3)) return { type: 'truth' };
  if (has('dare') && rng(3)) return { type: 'dare' };
  if (has('done')) return rng(20) ? { type: rng(4) ? 'done' : 'fail' } : null;
  if (has('accuse') && rng(state.players.length * 2) === 0) return { type: 'accuse' };
  if (has('believe')) return { type: 'believe' };
  if (moves.power.length && rng(2)) return { type: 'play', cards: [moves.power[rng(moves.power.length)]], power: true };
  const masked = moves.cards.filter((card) => state.table.cards[card].light.m);
  if (masked.length && (rng(2) || masked.length === moves.cards.length)) {
    const card = masked[rng(masked.length)];
    const { m, ...truth } = state.table.cards[card].light;
    const honest = moves.claims.find((claim) => claim.c === truth.c && claim.k === truth.k && claim.n === truth.n);
    return { type: 'bluff', cards: [card], claim: honest ?? moves.claims[rng(moves.claims.length)] };
  }
  if (moves.cards.length) return { type: 'play', cards: [moves.cards.filter((card) => !masked.includes(card))[rng(moves.cards.length - masked.length)]] };
  if (has('take')) return { type: 'take' };
  if (has('draw')) return { type: 'draw' };
  return has('pass') ? { type: 'pass' } : null;
}

const canMove = (state, id) => {
  const moves = legalMoves(state, id);
  return ['cards', 'power', 'actions'].some((key) => moves[key].length);
};

function playGame(seed, fixedRules) {
  const rng = seededRng(seed);
  const { rules, problems } = checkRules(fixedRules ?? randomRules(rng));
  assert.deepEqual(problems, []);
  const playerIds = Array.from({ length: [2, 3, 5, 10, 14, 15][rng(6)] }, (_, i) => `p${i}`);
  while (rules.teams && playerIds.length < 4) playerIds.push(`p${playerIds.length}`);
  let state = createGame({ playerIds, rules, rng });
  const everyone = () => [state.turn, ...playerIds.filter((id) => id !== state.turn && rng(3) === 0)];

  while (!state.result) {
    assert.ok(state.moves < MAX_MOVES, 'the game must come to an end');
    let step;
    const roll = rng(1000);
    if (roll < 2) step = leaveGame(state, playerIds[rng(playerIds.length)], rng);
    else if (roll < 12) step = timeOut(state, rng, { isAbsent: rng(2) === 0, drawsForThem: rng(2) === 0, isMissed: rng(2) === 0 });
    // Only in some games, so long ones are still played to the end.
    else if (roll === 999 && seed % 3 === 0 && state.lapLeft == null) step = startFinalLap(state);
    else if (roll < 14 && playerIds.length < 18) {
      playerIds.push(`p${playerIds.length}`);
      step = joinGame(state, playerIds.at(-1), rng);
    }
    else {
      assert.ok(playerIds.some((id) => canMove(state, id)), `someone can always act (${state.phase.kind})`);
      for (const id of everyone().reverse()) {
        const move = chooseMove(state, id, rng);
        if (move) {
          step = applyAction(state, id, move, rng);
          break;
        }
      }
    }
    if (step) state = step.state;
    checkInvariants(state, Object.keys(state.table.cards).length);
  }
  assert.ok(state.result.winners.length >= 1);
  assert.equal(new Set(state.result.order).size, state.result.order.length);
  for (const id of state.finished) assert.equal(hand(state, id).length, 0);
  return state.moves;
}

function playMany(count, firstSeed, rules) {
  let longest = 0;
  for (let seed = firstSeed; seed < firstSeed + count; seed += 1) {
    try {
      longest = Math.max(longest, playGame(seed, rules));
    } catch (error) {
      error.message = `seed ${seed}: ${error.message}`;
      throw error;
    }
  }
  return longest;
}

if (process.env.SIM_SEED) {
  test(`seed ${process.env.SIM_SEED}`, () => playMany(1, Number(process.env.SIM_SEED)));
} else {
  test(`${GAMES} games with random rules, players and hand sizes all finish correctly`, (t) => {
    t.diagnostic(`longest game: ${playMany(GAMES, 1 + Number(process.env.SIM_PART ?? 0) * 1_000_000)} moves`);
  });
  for (const preset of PRESETS.filter((p) => p.mode === 'rules')) {
    test(`${GAMES / 10} ${preset.label} games finish correctly`, (t) => {
      t.diagnostic(`longest game: ${playMany(GAMES / 10, 5_000_000 + Number(process.env.SIM_PART ?? 0) * 100_000, preset.rules)} moves`);
    });
  }
}
