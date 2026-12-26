/**
 * House Rules games: turns, matching, penalties, special actions and round end.
 * Entry points: createGame, applyAction, timeOut, startFinalLap, joinGame, leaveGame, legalMoves.
 * Nothing here knows about networks or screens. Every function returns a new state and leaves the
 * old one untouched, so a rejected move can never leave a half-finished change behind.
 * Expected results for tricky cases: docs/plans/2026-12-25-wildpile-scenarios.md, sections A-C.
 */
import { CLAIMS, COLORS, isDraw, isWild, matches, sameFace } from './cards.js';
import {
  buildTable, cardsAvailable, drawCards, faceOf, returnToPile, topCard, turnFirstCard,
} from './deck.js';
import { ensure } from './errors.js';
import { pickPrompt } from './prompts.js';
import { pick, shuffle } from './random.js';
import { handPoints, roundPoints } from './scoring.js';
import { lightestTeams, mateAfter, minPlayers, teamOf, teamStandings } from './teams.js';

const newStats = () => ({ played: 0, drawn: 0, maxHand: 0, biggestPenalty: 0, stacked: 0, caught: 0, catches: 0, reverses: 0, dares: 0, lies: 0 });

// ---------- Reading the state ----------

const playerOf = (state, id) => state.players.find((p) => p.id === id);
const activePlayers = (state) => state.players.filter((p) => p.status === 'active');
const topFace = (state) => faceOf(state.table, topCard(state.table));

function activeOrThrow(state, id) {
  const player = playerOf(state, id);
  ensure(state.phase.kind !== 'over', 'ROUND_OVER', 'This round has finished.');
  ensure(player?.status === 'active', 'NOT_PLAYING', 'You are watching this round.');
  return player;
}

function ensureTurn(state, player, ...kinds) {
  ensure(state.turn === player.id, 'NOT_YOUR_TURN', 'It isn’t your turn yet.');
  ensure(kinds.includes(state.phase.kind), 'NOT_NOW', 'Finish the current choice first.');
}

function canStack(state, face) {
  const { penalty, rules } = state;
  if (rules.stacking === 'off' || penalty.untilColor || !isDraw(face)) return false;
  if (rules.stacking === 'same') return face.n === penalty.value;
  if (rules.stacking === 'higher') return face.n >= penalty.value;
  return true;
}

/** Would this face be allowed right now, as `count` cards from this player's hand, ignoring whose turn it is? */
function fits(state, player, face, count = 1) {
  const isFinal = player.hand.length === count;
  if (isFinal && !state.rules.finishOnAction && face.k !== 'num') return false;
  return state.penalty ? canStack(state, face) : matches(face, topFace(state), state.color);
}

/** Everything a masked card may be called right now. */
const claimsFor = (state, player) => CLAIMS.filter((face) => fits(state, player, face));

/** A masked card is judged by what it could be called, any other card by what it is. */
function isPlayable(state, player, id, count = 1) {
  const face = faceOf(state.table, id);
  return face.m ? count === 1 && claimsFor(state, player).length > 0 : fits(state, player, face, count);
}

/** Can this card be played with the power charge? It then also matches its second colour, and actions hit harder. */
function canPower(state, player, id) {
  const face = faceOf(state.table, id);
  if (!face.x || !player.power || state.penalty) return false;
  const isFinal = player.hand.length === 1;
  if (isFinal && (face.k === 'wilddraw' || (!state.rules.finishOnAction && face.k !== 'num'))) return false;
  const isNormal = matches(face, topFace(state), state.color);
  // For a number, the charge only helps with the colour, so it is never spent on one that fits anyway.
  return face.k === 'num' ? !isNormal && face.x === state.color : isNormal || face.x === state.color;
}

const canUse = (state, player, id) => isPlayable(state, player, id) || canPower(state, player, id);

const canJumpWith = (state, player, id) => {
  const face = faceOf(state.table, id);
  return !isWild(face) && !face.m && sameFace(face, topFace(state)) && isPlayable(state, player, id);
};

/** The active player `steps` places after `fromId`, who may already have finished or left. */
function playerAfter(state, fromId, steps) {
  const { players, direction } = state;
  let index = players.findIndex((p) => p.id === fromId);
  let left = steps;
  while (left > 0) {
    index = (index + direction + players.length) % players.length;
    if (players[index].status === 'active') left -= 1;
  }
  return players[index].id;
}

// ---------- Changing the state (only ever on a private copy) ----------

function giveCards(state, player, count, rng) {
  const cards = drawCards(state.table, count, rng);
  player.hand.push(...cards);
  if (cards.length) player.called = false;
  const stats = state.stats[player.id];
  stats.drawn += cards.length;
  stats.maxHand = Math.max(stats.maxHand, player.hand.length);
  return cards;
}

/** Out of this round, for too many cards or too many missed turns. Their cards go back into the pile. */
function takeOut(state, player, rng, events, details = {}) {
  player.outPoints = handPoints(state, player);
  returnToPile(state.table, player.hand, rng);
  player.hand = [];
  player.status = 'out';
  state.out.push(player.id);
  if (state.catchable?.player === player.id) state.catchable = null;
  events.push({ type: 'out', player: player.id, ...details });
}

function removeIfKnockedOut(state, player, rng, events) {
  const limit = state.rules.knockout;
  if (!limit || player.hand.length < limit) return false;
  takeOut(state, player, rng, events);
  return true;
}

/** A card that is still face down goes back to its player. */
function takeBackClaim(state) {
  if (!state.claim) return;
  playerOf(state, state.claim.player).hand.push(state.claim.card);
  state.claim = null;
}

function endRound(state, reason, events) {
  takeBackClaim(state);
  const active = activePlayers(state);
  let winners = state.finished.slice(0, 1);
  if (state.rules.teams) {
    const { done, members } = teamStandings(state);
    winners = (done !== null ? [done] : lightestTeams(state)).flatMap(members);
  } else if (!winners.length && active.length) {
    const smallest = Math.min(...active.map((p) => p.hand.length));
    winners = active.filter((p) => p.hand.length === smallest).map((p) => p.id);
  }
  const rest = [...active].sort((a, b) => a.hand.length - b.hand.length).map((p) => p.id);
  state.result = {
    reason,
    winners,
    order: [...state.finished, ...rest, ...[...state.out].reverse()],
    points: roundPoints(state, winners),
  };
  state.phase = { kind: 'over' };
  state.penalty = null;
  state.catchable = null;
  events.push({ type: 'end', reason, winners });
}

function endIfDecided(state, events) {
  const active = activePlayers(state);
  if (state.rules.teams) {
    const teams = teamStandings(state);
    if (teams.done === null && teams.active.length > 1) return false;
    if (teams.done !== null && state.penalty && active.length) return false;
    endRound(state, teams.done === null ? 'last-standing' : 'finished', events);
    return true;
  }
  const hasWinner = state.finished.length > 0;
  const playsOn = state.rules.ending === 'last';
  if (hasWinner && !playsOn) {
    // A final draw card still has to land on someone before points are counted.
    if (state.penalty && active.length) return false;
    endRound(state, 'finished', events);
    return true;
  }
  if (active.length > 1) return false;
  endRound(state, hasWinner ? 'finished' : 'last-standing', events);
  return true;
}

function startTurn(state, playerId, rng, events) {
  if (endIfDecided(state, events)) return;
  state.turn = playerId;
  if (state.dare) {
    state.phase = { kind: 'dare', ...state.dare };
    state.dare = null;
    return;
  }
  state.phase = { kind: 'play' };
  const { penalty, rules } = state;
  // With nothing to decide, take the penalty straight away instead of making the player tap.
  if (penalty && (penalty.untilColor || (rules.stacking === 'off' && !penalty.challenge))) {
    takePenalty(state, playerOf(state, playerId), rng, events);
  }
}

/** A full lap in which nobody could draw anything ends the round. */
function endIfStuck(state, count, events) {
  state.stall = count === 0 ? state.stall + 1 : 0;
  if (state.stall < activePlayers(state).length || count > 0) return false;
  endRound(state, 'stalemate', events);
  return true;
}

/** Moves on after `fromId`: `skips` players miss a turn, the same player goes again, or their partner is next (`mate`). */
function passTurn(state, fromId, { skips = 0, again = false, mate = false }, rng, events) {
  if (endIfDecided(state, events)) return;
  if (state.lapLeft != null) {
    // A penalty that is still on its way has to land first.
    if (state.lapLeft === 0 && !state.penalty) {
      endRound(state, 'time', events);
      return;
    }
    state.lapLeft = Math.max(0, state.lapLeft - 1);
  }
  const stays = again && playerOf(state, fromId).status === 'active';
  const partner = mate && mateAfter(state, playerOf(state, fromId));
  startTurn(state, stays ? fromId : partner ? partner.id : playerAfter(state, fromId, 1 + skips), rng, events);
}

function drawUntil(state, player, fits, rng) {
  const limit = state.rules.knockout || Infinity;
  let count = 0;
  let last;
  while (player.hand.length < limit) {
    [last] = giveCards(state, player, 1, rng);
    if (last === undefined) break;
    count += 1;
    if (fits(last)) break;
  }
  return { count, last };
}

function takePenalty(state, player, rng, events) {
  const { penalty } = state;
  const count = penalty.untilColor
    ? drawUntil(state, player, (id) => faceOf(state.table, id).c === state.color, rng).count
    : giveCards(state, player, penalty.total, rng).length;
  const stats = state.stats[player.id];
  stats.biggestPenalty = Math.max(stats.biggestPenalty, count);
  state.penalty = null;
  state.stall = 0;
  events.push({ type: 'penalty', player: player.id, count });
  const isOut = removeIfKnockedOut(state, player, rng, events);
  if (isOut || state.rules.penaltySkips) passTurn(state, player.id, {}, rng, events);
  else startTurn(state, player.id, rng, events);
}

function closeCatchWindow(state, moverId) {
  if (!state.catchable) return;
  if (state.rules.catchUntil === 'next' || state.catchable.player === moverId) state.catchable = null;
}

function flipTable(state, events) {
  state.table.side = state.table.side === 'light' ? 'dark' : 'light';
  events.push({ type: 'flip', side: state.table.side });
}

function swapHands(state, a, b, events) {
  [a.hand, b.hand] = [b.hand, a.hand];
  a.called = false;
  b.called = false;
  state.catchable = null;
  events.push({ type: 'swap', player: a.id, target: b.id });
}

function passAllHands(state, events) {
  const active = activePlayers(state);
  const hands = active.map((p) => p.hand);
  active.forEach((p, i) => {
    p.hand = hands[(i - state.direction + active.length) % active.length];
    p.called = false;
  });
  state.catchable = null;
  events.push({ type: 'rotate', direction: state.direction });
}

function addPenalty(state, player, face, count, priorColor) {
  const before = state.penalty;
  const cap = state.rules.maxPenalty || Infinity;
  const added = face.n * count;
  if (before) state.stats[player.id].stacked += 1;
  state.penalty = {
    total: Math.min(cap, (before?.total ?? 0) + added),
    value: face.n,
    challenge:
      face.k === 'wilddraw' && state.rules.wildDraw === 'challenge'
        ? {
            player: player.id,
            wasBluff: player.hand.some((id) => faceOf(state.table, id).c === priorColor),
            added,
            before: before ? { ...before, challenge: null } : null,
          }
        : null,
  };
}

/** A player who runs out takes half of their partner's cards. Returns false when there is nothing to share, so they are done. */
function shareHand(state, player, rng, events) {
  const mates = state.players.filter((p) => p !== player && p.status === 'active' && p.team === player.team);
  const richest = mates.reduce((best, p) => (p.hand.length > (best?.hand.length ?? 1) ? p : best), null);
  if (!state.rules.teams || !richest) return false;
  player.hand = shuffle(richest.hand, rng).splice(0, Math.floor(richest.hand.length / 2));
  if (state.catchable?.player === richest.id) state.catchable = null;
  // Nobody could have called a last card that was handed to them.
  for (const p of [player, richest]) p.called = p.hand.length === 1;
  events.push({ type: 'share', player: richest.id, target: player.id, count: player.hand.length });
  return true;
}

/** Once nobody has power left, everyone gets it back. Checked after every change, because the last one with power can also leave or finish. */
function refillPower(state, events) {
  const active = activePlayers(state);
  if (state.rules.deck !== 'power' || state.phase.kind === 'over' || active.some((p) => p.power)) return;
  active.forEach((p) => (p.power = true));
  events.push({ type: 'recharge' });
}

/** Everyone else draws. */
function rainOn(state, player, count, rng, events) {
  const targets = activePlayers(state).filter((p) => p !== player);
  for (const target of targets) giveCards(state, target, count, rng);
  events.push({ type: 'rain', player: player.id, targets: targets.map((p) => p.id), count });
  targets.forEach((target) => removeIfKnockedOut(state, target, rng, events));
}

/** After playing, and choosing a colour if needed: pick a target first, or move on. */
function moveOn(state, player, { aim, ...after }, rng, events) {
  if (!aim) return passTurn(state, player.id, after, rng, events);
  const others = activePlayers(state).filter((p) => p !== player);
  if (others.length === 1) return hitTarget(state, player, others[0], aim, after, rng, events);
  state.turn = player.id;
  state.phase = { kind: 'aim', count: aim, after };
  return undefined;
}

function hitTarget(state, player, target, count, after, rng, events) {
  events.push({ type: 'aimed', player: player.id, target: target.id, count: giveCards(state, target, count, rng).length });
  removeIfKnockedOut(state, target, rng, events);
  passTurn(state, player.id, after, rng, events);
}

function putDown(state, player, ids, rng, events, { jumped = false, powered = false } = {}) {
  const face = faceOf(state.table, ids[0]);
  const priorColor = state.color;
  closeCatchWindow(state, player.id);
  player.hand = player.hand.filter((id) => !ids.includes(id));
  state.table.discard.push(...ids);
  state.color = face.c;
  state.stall = 0;
  state.stats[player.id].played += ids.length;
  events.push({ type: 'play', player: player.id, cards: ids.map((id) => ({ id, ...faceOf(state.table, id) })), jumped, ...(powered && { powered }) });

  const isShared = player.hand.length === 0 && shareHand(state, player, rng, events);
  const isFinished = player.hand.length === 0;
  if (isShared) state.catchable = null;
  else if (isFinished) {
    player.status = 'finished';
    state.finished.push(player.id);
    events.push({ type: 'finish', player: player.id });
  } else if (player.hand.length === 1) {
    if (state.rules.lastCardPenalty && !player.called) state.catchable = { player: player.id };
  } else {
    player.called = false;
  }

  if (powered) player.power = false;
  else if (face.r && !player.power) {
    player.power = true;
    events.push({ type: 'recharge', player: player.id });
  }
  if (face.k === 'wildpower') {
    state.players.forEach((p) => (p.power = p === player));
    events.push({ type: 'recharge', player: player.id, drains: true });
  }

  let skips = 0;
  let again = false;
  let aim = 0;
  const mate = face.k === 'wildmate';
  if (face.k === 'skip') {
    skips = powered ? 0 : ids.length;
    again = powered;
  }
  if (face.k === 'skipall') again = true;
  if (face.k === 'reverse') {
    state.stats[player.id].reverses += ids.length;
    if (ids.length % 2) state.direction *= -1;
    // With two players there is nobody to reverse to, so it works as a skip.
    if (powered || (!isFinished && activePlayers(state).length === 2)) skips = ids.length;
    events.push({ type: 'reverse', direction: state.direction });
  }
  if (powered && face.k === 'wilddraw') aim = face.n;
  else if (powered && face.k === 'draw') rainOn(state, player, 1, rng, events);
  else if (powered && face.k === 'wild') rainOn(state, player, 2, rng, events);
  else if (isDraw(face)) addPenalty(state, player, face, ids.length, priorColor);
  if (face.k === 'dare' || face.k === 'wilddare') state.dare = { by: player.id, count: face.n * ids.length };
  if (face.k === 'wildcolor') state.penalty = { untilColor: true, total: 0, value: 0, challenge: null };
  if (face.k === 'flip' && !isFinished && ids.length % 2) {
    flipTable(state, events);
    state.color = topFace(state).c;
  }

  const after = { skips, again, mate, aim };
  if (state.color === null) {
    if (isFinished) {
      state.color = pick(COLORS, rng);
      events.push({ type: 'color', color: state.color });
    } else {
      state.turn = player.id;
      state.phase = { kind: 'color', after };
      return;
    }
  }
  if (!isFinished && face.k === 'num' && face.n === 7 && state.rules.sevenSwap) {
    const others = activePlayers(state).filter((p) => p !== player);
    if (others.length === 1) swapHands(state, player, others[0], events);
    else {
      state.turn = player.id;
      state.phase = { kind: 'swap', after };
      return;
    }
  }
  if (!isFinished && face.k === 'num' && face.n === 0 && state.rules.zeroPass) passAllHands(state, events);
  if (face.k === 'trade' && !isFinished && mateAfter(state, player)) {
    state.turn = player.id;
    state.phase = { kind: 'trade', after };
    return;
  }
  moveOn(state, player, after, rng, events);
}

/** Nobody doubted the card, or it was true: it now counts as what its player said. */
function settleClaim(state, rng, events) {
  const { player: id, card, face } = state.claim;
  const player = playerOf(state, id);
  if (!sameFace(state.table.cards[card].light, face)) state.stats[id].lies += 1;
  takeBackClaim(state);
  state.table.claims = { ...state.table.claims, [card]: face };
  putDown(state, player, [card], rng, events);
}

/** Draws instead of doing the dare. */
function takeDare(state, player, rng, events, extra = 0) {
  const count = giveCards(state, player, state.phase.count + extra, rng).length;
  const stats = state.stats[player.id];
  stats.biggestPenalty = Math.max(stats.biggestPenalty, count);
  state.phase = { kind: 'play' };
  events.push({ type: 'penalty', player: player.id, count });
  const isOut = removeIfKnockedOut(state, player, rng, events);
  if (isOut || state.rules.penaltySkips) passTurn(state, player.id, {}, rng, events);
  else startTurn(state, player.id, rng, events);
}

/** Whoever played the dare card decides whether it was done. If they are gone, anyone else may. */
function canJudge(state, player, away) {
  if (state.phase.kind !== 'doing' || player.id === state.turn) return false;
  const { by } = state.phase;
  return player.id === by || playerOf(state, by)?.status !== 'active' || by === state.turn || Boolean(away?.has(by));
}

// ---------- What players can do ----------

const isPartner = (state, player, otherId) => player.team !== undefined && playerOf(state, otherId)?.team === player.team;
const isOpenAndFits = (state, player, id) => !faceOf(state.table, id).m && isPlayable(state, player, id);

function choosePrompt(kind, state, player, action, rng, events) {
  ensureTurn(state, player, 'dare');
  ensure(['both', kind].includes(state.rules.dares), 'NOT_NOW', 'That isn’t on offer in this room.');
  closeCatchWindow(state, player.id);
  const text = pickPrompt(state, kind, player.id, rng);
  state.phase = { ...state.phase, kind: 'doing', prompt: { kind, text } };
  events.push({ type: 'prompt', player: player.id, prompt: kind, text });
}

/** Being brave saves the cards and the turn. */
function finishDare(state, rng, events) {
  state.stats[state.turn].dares += 1;
  events.push({ type: 'dareDone', player: state.turn });
  startTurn(state, state.turn, rng, events);
}

function chosenCards(player, action) {
  const ids = action.cards;
  ensure(ids.length > 0 && new Set(ids).size === ids.length, 'BAD_CARDS', 'Choose a card to play.');
  ensure(ids.every((id) => player.hand.includes(id)), 'NOT_YOUR_CARD', 'You don’t have that card.');
  return ids;
}

const ACTIONS = {
  play(state, player, action, rng, events) {
    const ids = chosenCards(player, action);
    ensureTurn(state, player, 'play', 'drawn');
    const faces = ids.map((id) => faceOf(state.table, id));
    if (state.phase.kind === 'drawn') {
      ensure(ids.length === 1 && ids[0] === state.phase.card, 'ONLY_DRAWN', 'You can only play the card you just drew.');
    }
    if (ids.length > 1) {
      ensure(state.rules.multiPlay, 'ONE_CARD', 'Play one card at a time in this room.');
      ensure(faces.every((f) => sameFace(f, faces[0])), 'NOT_IDENTICAL', 'Those cards aren’t identical.');
    }
    ensure(faces.every((f) => !f.m), 'SAY_WHAT', 'Masked cards are played face down. Say what it is.');
    if (action.power) {
      ensure(player.power, 'NO_POWER', 'Your power is used up. Recharge it first.');
      ensure(ids.length === 1 && canPower(state, player, ids[0]), 'NO_MATCH', 'Your power can’t be used on that card now.');
      putDown(state, player, ids, rng, events, { powered: true });
      return;
    }
    const isFinal = player.hand.length === ids.length;
    ensure(
      !isFinal || state.rules.finishOnAction || faces[0].k === 'num',
      'CANT_FINISH', 'In this room, your last card must be a number.',
    );
    ensure(
      isPlayable(state, player, ids[0], ids.length),
      state.penalty ? 'MUST_ANSWER' : 'NO_MATCH',
      state.penalty ? 'That can’t go on this penalty. Stack a draw card or take the cards.' : 'That card doesn’t match the colour or symbol.',
    );
    putDown(state, player, ids, rng, events);
  },

  /** Plays a masked card face down and says what it is, true or not. It counts once nobody doubts it. */
  bluff(state, player, action, rng, events) {
    const [id, ...more] = chosenCards(player, action);
    ensureTurn(state, player, 'play', 'drawn');
    ensure(!more.length && faceOf(state.table, id).m, 'NOT_MASKED', 'Only a masked card can be played face down.');
    ensure(state.phase.kind !== 'drawn' || id === state.phase.card, 'ONLY_DRAWN', 'You can only play the card you just drew.');
    const face = action.claim && claimsFor(state, player).find((f) => sameFace(f, action.claim));
    ensure(face, 'NO_MATCH', 'Say something that could be played now.');
    closeCatchWindow(state, player.id);
    player.hand = player.hand.filter((card) => card !== id);
    state.claim = { player: player.id, card: id, face };
    state.phase = { kind: 'doubt' };
    events.push({ type: 'claim', player: player.id, face });
  },

  believe(state, player, action, rng, events) {
    ensure(state.phase.kind === 'doubt', 'TOO_LATE', 'Too late, that card has been settled.');
    ensure(player.id === playerAfter(state, state.turn, 1), 'NOT_YOURS', 'The next player decides that.');
    settleClaim(state, rng, events);
  },

  accuse(state, player, action, rng, events) {
    ensure(state.phase.kind === 'doubt', 'TOO_LATE', 'Too late, that card has been settled.');
    const { player: claimer, card, face } = state.claim;
    ensure(player.id !== claimer && !isPartner(state, player, claimer), 'BAD_TARGET', 'You can’t doubt your own side.');
    const suspect = playerOf(state, claimer);
    const isLie = !sameFace(state.table.cards[card].light, face);
    const loser = isLie ? suspect : player;
    if (isLie) {
      takeBackClaim(state);
      state.phase = { kind: 'play' };
    }
    const count = giveCards(state, loser, state.rules.liePenalty, rng).length;
    state.stats[player.id].catches += isLie ? 1 : 0;
    events.push({ type: 'accuse', player: player.id, target: claimer, won: isLie, face, count });
    const isOut = removeIfKnockedOut(state, loser, rng, events);
    if (!isLie) {
      if (!isOut || !endIfDecided(state, events)) settleClaim(state, rng, events);
      return;
    }
    // A lie doesn't get anyone out of a penalty that was waiting for them.
    if (!isOut && state.penalty) takePenalty(state, suspect, rng, events);
    else {
      if (isOut) state.penalty = null;
      passTurn(state, claimer, {}, rng, events);
    }
  },

  truth: (...all) => choosePrompt('truth', ...all),
  dare: (...all) => choosePrompt('dare', ...all),

  done(state, player, action, rng, events, context) {
    ensure(canJudge(state, player, context.away), 'NOT_YOURS', 'Whoever played the card decides that.');
    finishDare(state, rng, events);
  },

  fail(state, player, action, rng, events, context) {
    ensure(canJudge(state, player, context.away), 'NOT_YOURS', 'Whoever played the card decides that.');
    events.push({ type: 'dareFailed', player: state.turn });
    takeDare(state, playerOf(state, state.turn), rng, events);
  },

  aim(state, player, action, rng, events) {
    ensureTurn(state, player, 'aim');
    const target = playerOf(state, action.target);
    ensure(target?.status === 'active' && target !== player, 'BAD_TARGET', 'Choose someone who is still playing.');
    hitTarget(state, player, target, state.phase.count, state.phase.after, rng, events);
  },

  /** You choose the card you give; the one you get back is drawn blindly from your partner's hand. */
  trade(state, player, action, rng, events) {
    const [id, ...more] = chosenCards(player, action);
    ensureTurn(state, player, 'trade');
    ensure(!more.length, 'ONE_CARD', 'Give one card.');
    const { after } = state.phase;
    const mate = mateAfter(state, player);
    if (mate) {
      const back = pick(mate.hand, rng);
      mate.hand = [...mate.hand.filter((card) => card !== back), id];
      player.hand = [...player.hand.filter((card) => card !== id), back];
      events.push({ type: 'trade', player: player.id, target: mate.id });
    }
    passTurn(state, player.id, after, rng, events);
  },

  jump(state, player, action, rng, events) {
    const [id, ...more] = chosenCards(player, action);
    ensure(state.rules.jumpIn && !more.length, 'NO_JUMPING', 'Jumping in is off in this room.');
    ensure(['play', 'drawn'].includes(state.phase.kind), 'NOT_NOW', 'Wait for the current choice.');
    // The phone names the card it saw, so a jump that arrives late can't land on a different one.
    ensure(action.onto === topCard(state.table) && canJumpWith(state, player, id), 'TOO_LATE', 'Too late, the top card has changed.');
    putDown(state, player, [id], rng, events, { jumped: true });
  },

  draw(state, player, action, rng, events) {
    ensureTurn(state, player, 'play');
    ensure(!state.penalty, 'MUST_ANSWER', 'Take the penalty or stack on it.');
    // Nobody has to lie or spend their power, so only an ordinary card that fits can stop someone from drawing.
    const canPlay = player.hand.some((id) => isOpenAndFits(state, player, id));
    const isEmpty = cardsAvailable(state.table) === 0;
    ensure(!canPlay || (state.rules.drawWhenPlayable && !isEmpty), 'CAN_PLAY', 'You have a card that fits, so play it.');
    closeCatchWindow(state, player.id);

    const isUseful = (id) => canUse(state, player, id);
    const { count, last } = state.rules.drawMode === 'until'
      ? drawUntil(state, player, isUseful, rng)
      : (([card]) => ({ count: card === undefined ? 0 : 1, last: card }))(giveCards(state, player, 1, rng));
    events.push({ type: 'draw', player: player.id, count });

    if (endIfStuck(state, count, events)) return;
    const isOut = removeIfKnockedOut(state, player, rng, events);
    if (!isOut && last !== undefined && state.rules.playDrawn && isUseful(last)) {
      state.phase = { kind: 'drawn', card: last };
      return;
    }
    passTurn(state, player.id, {}, rng, events);
  },

  pass(state, player, action, rng, events) {
    ensure(state.phase.kind === 'drawn' && state.turn === player.id, 'DRAW_FIRST', 'Draw a card before passing.');
    passTurn(state, player.id, {}, rng, events);
  },

  take(state, player, action, rng, events) {
    ensureTurn(state, player, 'play', 'dare', 'doing');
    closeCatchWindow(state, player.id);
    if (state.phase.kind !== 'play') {
      takeDare(state, player, rng, events);
      return;
    }
    ensure(state.penalty, 'NO_PENALTY', 'There is no penalty to take.');
    takePenalty(state, player, rng, events);
  },

  color(state, player, action, rng, events) {
    ensureTurn(state, player, 'color');
    ensure(COLORS.includes(action.color), 'BAD_COLOR', 'Choose one of the four colours.');
    state.color = action.color;
    events.push({ type: 'color', player: player.id, color: action.color });
    moveOn(state, player, state.phase.after, rng, events);
  },

  swap(state, player, action, rng, events) {
    ensureTurn(state, player, 'swap');
    const target = playerOf(state, action.target);
    ensure(target?.status === 'active' && target !== player, 'BAD_TARGET', 'Choose someone who is still playing.');
    swapHands(state, player, target, events);
    passTurn(state, player.id, state.phase.after, rng, events);
  },

  challenge(state, player, action, rng, events) {
    ensureTurn(state, player, 'play');
    const challenge = state.penalty?.challenge;
    ensure(challenge, 'NO_CHALLENGE', 'There is nothing to challenge.');
    const rival = playerOf(state, challenge.player);
    if (!challenge.wasBluff) {
      state.penalty = { ...state.penalty, total: state.penalty.total + 2, challenge: null };
      events.push({ type: 'challenge', player: player.id, target: rival.id, won: false });
      takePenalty(state, player, rng, events);
      return;
    }
    if (rival.status === 'finished') {
      rival.status = 'active';
      state.finished = state.finished.filter((id) => id !== rival.id);
    }
    const count = giveCards(state, rival, challenge.added, rng).length;
    state.penalty = challenge.before;
    events.push({ type: 'challenge', player: player.id, target: rival.id, won: true, count });
    removeIfKnockedOut(state, rival, rng, events);
    startTurn(state, player.id, rng, events);
  },

  call(state, player, action, rng, events) {
    ensure(state.rules.lastCardPenalty > 0, 'NO_CALLS', 'Nobody needs to call in this room.');
    const isAboutToPlay = state.turn === player.id && (player.hand.length === 2 || state.rules.multiPlay);
    ensure(player.hand.length === 1 || isAboutToPlay, 'TOO_EARLY', 'Call it when you are down to your last card.');
    ensure(!player.called, 'ALREADY_CALLED', 'You already called it.');
    player.called = true;
    if (state.catchable?.player === player.id) state.catchable = null;
    events.push({ type: 'call', player: player.id });
  },

  catch(state, player, action, rng, events, context) {
    ensure(state.catchable && state.catchable.player === action.target, 'NOTHING_TO_CATCH', 'Too late to catch that.');
    ensure(action.target !== player.id && !isPartner(state, player, action.target), 'BAD_TARGET', 'You can’t catch your own side.');
    ensure(!context.away?.has(action.target), 'AWAY', 'They lost their connection, so they can’t be caught.');
    const target = playerOf(state, action.target);
    const count = giveCards(state, target, state.rules.lastCardPenalty, rng).length;
    state.catchable = null;
    state.stats[target.id].caught += 1;
    state.stats[player.id].catches += 1;
    events.push({ type: 'caught', player: target.id, by: player.id, count });
    if (removeIfKnockedOut(state, target, rng, events)) continueWithout(state, target, rng, events);
  },
};

export const ACTION_TYPES = Object.keys(ACTIONS);

/** Keeps the game moving when someone drops out of the round at any moment. */
function continueWithout(state, player, rng, events) {
  if (state.penalty?.challenge?.player === player.id) state.penalty.challenge = null;
  if (state.turn !== player.id) {
    if (endIfDecided(state, events)) return;
    // The dropped challenge may have been the only thing left to decide.
    if (state.phase.kind === 'play' && state.penalty) startTurn(state, state.turn, rng, events);
    return;
  }
  const { aim, ...after } = state.phase.after ?? {};
  if (state.phase.kind === 'color') {
    state.color = pick(COLORS, rng);
    events.push({ type: 'color', color: state.color });
  } else {
    state.penalty = null;
  }
  passTurn(state, player.id, after, rng, events);
}

// ---------- Entry points ----------

/** Copies everything that can change. Card faces never change, so they are shared. */
function copyOf(state) {
  const { cards, ...table } = state.table;
  const copy = structuredClone({ ...state, table });
  copy.table.cards = cards;
  return copy;
}

function change(state, work) {
  const next = copyOf(state);
  const events = [];
  work(next, events);
  refillPower(next, events);
  if (next.table.decks > state.table.decks) events.push({ type: 'freshDeck', count: next.table.draw.length });
  next.moves += 1;
  return { state: next, events };
}

/** `prompts`: the players' own { truth: [{ text, by }], dare: [...] }. `usedPrompts`: what came up in earlier rounds. */
export function createGame({ playerIds, rules, rng, starterId, prompts = null, usedPrompts = [] }) {
  ensure(playerIds.length >= minPlayers(rules), 'NEED_TEAMS', 'Teams need at least four players.');
  const table = buildTable({ deck: rules.deck, players: playerIds.length, startingCards: rules.startingCards, emptyPile: rules.emptyPile, rng });
  const players = playerIds.map((id, seat) => ({
    id, hand: [], status: 'active', called: false, missed: 0, ...(rules.teams && { team: teamOf(seat, playerIds.length) }), ...(rules.deck === 'power' && { power: true }),
  }));
  for (let i = 0; i < rules.startingCards; i += 1) players.forEach((p) => p.hand.push(table.draw.pop()));
  const first = turnFirstCard(table, rng);
  const stats = Object.fromEntries(playerIds.map((id) => [id, { ...newStats(), maxHand: rules.startingCards }]));
  return {
    mode: 'rules',
    rules,
    table,
    players,
    color: first.c,
    direction: 1,
    turn: playerIds.includes(starterId) ? starterId : pick(playerIds, rng),
    phase: { kind: 'play' },
    penalty: null,
    claim: null, // Bluff: the card lying face down, and what its player says it is.
    dare: null, // Truth or Dare: waiting for the next player.
    prompts,
    usedPrompts: [...usedPrompts],
    catchable: null,
    stall: 0,
    lapLeft: null, // Turns left once the final lap has started.
    finished: [],
    out: [],
    stats,
    result: null,
    moves: 0,
  };
}

/** `context.away` is a Set of players who are disconnected. `context.isAutomatic`: the game moves for them, so it doesn't show they are there. */
export function applyAction(state, playerId, action, rng, context = {}) {
  ensure(Object.hasOwn(ACTIONS, action.type), 'UNKNOWN_ACTION', 'That move doesn’t exist.');
  return change(state, (next, events) => {
    const player = activeOrThrow(next, playerId);
    if (!context.isAutomatic) player.missed = 0;
    ACTIONS[action.type](next, player, action, rng, events, context);
  });
}

/** Not playing or drawing in time costs extra cards, on top of any penalty that was waiting. */
function punishDelay(state, player, extra, rng, events) {
  closeCatchWindow(state, player.id);
  if (state.penalty) {
    state.penalty = { ...state.penalty, total: state.penalty.total + extra, challenge: null };
    takePenalty(state, player, rng, events);
    return;
  }
  const count = giveCards(state, player, extra, rng).length;
  events.push({ type: 'late', player: player.id, count });
  if (endIfStuck(state, count, events)) return;
  removeIfKnockedOut(state, player, rng, events);
  passTurn(state, player.id, {}, rng, events);
}

/** The current player has no card that fits and nothing to decide, so drawing is the only move left. */
export function mustDraw(state) {
  const player = playerOf(state, state.turn);
  return state.phase.kind === 'play' && !state.penalty?.challenge && !player.hand.some((id) => canUse(state, player, id));
}

/** The round has gone on long enough: two more turns for each player, then the smallest hand wins. */
export function startFinalLap(state) {
  if (state.phase.kind === 'over' || state.lapLeft != null) return { state, events: [] };
  return change(state, (next, events) => {
    next.lapLeft = activePlayers(next).length * 2;
    events.push({ type: 'finalLap', count: next.lapLeft });
  });
}

/**
 * What happens when a player's time runs out. `isAbsent`: they lost connection, so nobody is to blame and nothing extra is due.
 * `drawsForThem`: nothing fitted, so this is only a helping hand. They still get to play the drawn card if it fits.
 * `isMissed`: their own time ran out, rather than the leader skipping them. Too many in a row and the others play on without them.
 */
export function timeOut(state, rng, { isAbsent = true, drawsForThem = false, isMissed = false } = {}) {
  if (state.phase.kind === 'over') return { state, events: [] };
  if (drawsForThem && !isAbsent && mustDraw(state)) return applyAction(state, state.turn, { type: state.penalty ? 'take' : 'draw' }, rng, { isAutomatic: true });
  return change(state, (next, events) => {
    const player = playerOf(next, next.turn);
    const act = (type, extra) => ACTIONS[type](next, player, { type, ...extra }, rng, events, {});
    // Here the clock isn't about being slow: nobody doubted the card, or nobody said the dare went wrong.
    if (next.phase.kind === 'doubt') return settleClaim(next, rng, events);
    if (next.phase.kind === 'doing' && !isAbsent) return finishDare(next, rng, events);
    if (isMissed) {
      player.missed = (player.missed ?? 0) + 1; // Rounds saved before this rule have no count.
      if (next.rules.missedTurns && player.missed >= next.rules.missedTurns) {
        takeOut(next, player, rng, events, { missed: player.missed });
        continueWithout(next, player, rng, events);
        return undefined;
      }
    }
    events.push({ type: 'timeout', player: player.id });
    if (next.phase.kind === 'color') act('color', { color: pick(COLORS, rng) });
    else if (next.phase.kind === 'swap') {
      act('swap', { target: pick(activePlayers(next).filter((p) => p !== player), rng).id });
    } else if (next.phase.kind === 'aim') act('aim', { target: pick(activePlayers(next).filter((p) => p !== player), rng).id });
    else if (next.phase.kind === 'trade') act('trade', { cards: [pick(player.hand, rng)] });
    else if (['dare', 'doing'].includes(next.phase.kind)) act('take');
    else if (next.phase.kind === 'drawn') act('pass');
    else if (!isAbsent && next.rules.timeoutPenalty > 0) punishDelay(next, player, next.rules.timeoutPenalty, rng, events);
    else if (next.penalty) act('take');
    else {
      const playable = player.hand.find((id) => isOpenAndFits(next, player, id));
      const mayDraw = !playable || (next.rules.drawWhenPlayable && cardsAvailable(next.table) > 0);
      if (!mayDraw) return act('play', { cards: [playable] });
      act('draw');
      if (next.phase.kind === 'drawn') act('pass');
    }
    return undefined;
  });
}

/** Cards for someone who joins a running round: the average hand plus one, but never enough to be knocked out. */
export function cardsForNewcomer(state) {
  const hands = activePlayers(state).map((p) => p.hand.length);
  const count = Math.round(hands.reduce((sum, n) => sum + n, 0) / Math.max(1, hands.length)) + 1;
  return state.rules.knockout ? Math.min(count, state.rules.knockout - 1) : count;
}

/** Deals a newcomer into a running round. They sit last, so nobody's place changes. */
export function joinGame(state, playerId, rng) {
  // Teams are fixed when the cards are dealt, so a newcomer waits for the next round.
  if (state.phase.kind === 'over' || state.rules.teams || playerOf(state, playerId)) return { state, events: [] };
  return change(state, (next, events) => {
    const player = { id: playerId, hand: [], status: 'active', called: false, missed: 0, ...(next.rules.deck === 'power' && { power: true }) };
    const count = cardsForNewcomer(next);
    next.players.push(player);
    next.stats[playerId] = newStats();
    events.push({ type: 'dealtIn', player: playerId, count: giveCards(next, player, count, rng).length });
  });
}

/** A player leaves for good: their cards are shuffled back in and play continues. */
export function leaveGame(state, playerId, rng) {
  const leaving = playerOf(state, playerId);
  if (state.phase.kind === 'over' || leaving?.status !== 'active') return { state, events: [] };
  return change(state, (next, events) => {
    if (next.claim?.player === playerId) takeBackClaim(next);
    const player = playerOf(next, playerId);
    returnToPile(next.table, player.hand, rng);
    player.hand = [];
    player.status = 'left';
    if (next.catchable?.player === playerId) next.catchable = null;
    events.push({ type: 'left', player: playerId });
    continueWithout(next, player, rng, events);
  });
}

/** Everything this player may do now. Phones only show these; the server still checks every move. */
export function legalMoves(state, playerId, context = {}) {
  const none = { cards: [], jumps: [], actions: [], targets: [], power: [], claims: [], catch: null };
  const player = playerOf(state, playerId);
  if (player?.status !== 'active' || state.phase.kind === 'over') return none;
  const { phase, rules, penalty } = state;
  const isTurn = state.turn === playerId;
  const moves = { ...none, actions: [] };

  if (isTurn && phase.kind === 'play') {
    moves.cards = player.hand.filter((id) => isPlayable(state, player, id));
    moves.power = player.hand.filter((id) => canPower(state, player, id));
    if (penalty) moves.actions.push('take', ...(penalty.challenge ? ['challenge'] : []));
    else if (!moves.cards.some((id) => !faceOf(state.table, id).m) || (rules.drawWhenPlayable && cardsAvailable(state.table) > 0)) moves.actions.push('draw');
  }
  if (isTurn && phase.kind === 'drawn') {
    moves.cards = [phase.card].filter((id) => isPlayable(state, player, id));
    moves.power = [phase.card].filter((id) => canPower(state, player, id));
    moves.actions.push('pass');
  }
  if (moves.cards.some((id) => faceOf(state.table, id).m)) moves.claims = claimsFor(state, player);
  if (isTurn && phase.kind === 'trade') moves.actions.push('trade');
  if (isTurn && phase.kind === 'dare') moves.actions.push(...(rules.dares === 'both' ? ['truth', 'dare'] : [rules.dares]), 'take');
  if (isTurn && phase.kind === 'doing') moves.actions.push('take');
  if (canJudge(state, player, context.away)) moves.actions.push('done', 'fail');
  if (!isTurn && phase.kind === 'doubt') {
    if (!isPartner(state, player, state.turn)) moves.actions.push('accuse');
    if (player.id === playerAfter(state, state.turn, 1)) moves.actions.push('believe');
  }
  if (isTurn && phase.kind === 'color') moves.actions.push('color');
  if (isTurn && ['swap', 'aim'].includes(phase.kind)) {
    moves.actions.push(phase.kind);
    moves.targets = activePlayers(state).filter((p) => p !== player).map((p) => p.id);
  }
  if (!isTurn && rules.jumpIn && ['play', 'drawn'].includes(phase.kind)) {
    moves.jumps = player.hand.filter((id) => canJumpWith(state, player, id));
  }
  if (rules.lastCardPenalty > 0 && !player.called) {
    if (player.hand.length === 1 || (isTurn && player.hand.length === 2 && moves.cards.length)) moves.actions.push('call');
  }
  const target = state.catchable?.player;
  if (target && target !== playerId && !isPartner(state, player, target) && !context.away?.has(target)) moves.catch = target;
  return moves;
}
