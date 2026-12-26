/**
 * Just Cards: a real deck on a table. The app deals, shuffles and hides hands; the group decides
 * what is legal. Entry points: createTable, applyTableAction, expireRequests, leaveTable.
 * Swapping hands, and undoing someone else's move, only happen after the others agree.
 */
import { COLORS } from './cards.js';
import {
  buildTable, drawCards, faceOf, reshuffleDiscards, returnToPile, topCard, turnFirstCard,
} from './deck.js';
import { ensure } from './errors.js';
import { pick, shuffle } from './random.js';

export const REQUEST_MS = 30_000;
const MAX_DRAW = 30;

const playerOf = (state, id) => state.players.find((p) => p.id === id);
const seated = (state) => state.players.filter((p) => p.status !== 'left');
const active = (state) => state.players.filter((p) => p.status === 'active');

function ensureCard(player, id) {
  ensure(player.hand.includes(id), 'NOT_YOUR_CARD', 'You don’t have that card.');
}

function nextTurn(state) {
  const { players, direction } = state;
  if (!active(state).length) return;
  let index = players.findIndex((p) => p.id === state.turn);
  do index = (index + direction + players.length) % players.length;
  while (players[index].status !== 'active');
  state.turn = players[index].id;
}

/** A waiting request is about hands as they were, so it ends when either hand changes. */
function dropRequestsAbout(state, ...ids) {
  state.requests = state.requests.filter(
    (request) => request.kind !== 'swap' || !(ids.includes(request.from) || ids.includes(request.to)),
  );
}

function swap(state, a, b, events) {
  [a.hand, b.hand] = [b.hand, a.hand];
  events.push({ type: 'swap', player: a.id, target: b.id });
}

const ACTIONS = {
  draw(state, player, { count = 1 }, rng, events) {
    ensure(Number.isInteger(count) && count >= 1 && count <= MAX_DRAW, 'BAD_COUNT', `Draw between 1 and ${MAX_DRAW} cards.`);
    const cards = drawCards(state.table, count, rng);
    ensure(cards.length, 'EMPTY', 'There are no cards left to draw.');
    player.hand.push(...cards);
    events.push({ type: 'draw', player: player.id, count: cards.length });
    return { label: 'drew cards', touched: [player.id], drew: true };
  },
  play(state, player, { cards }, rng, events) {
    ensure(cards.length > 0 && new Set(cards).size === cards.length, 'BAD_CARDS', 'Choose a card to play.');
    cards.forEach((id) => ensureCard(player, id));
    player.hand = player.hand.filter((id) => !cards.includes(id));
    state.table.discard.push(...cards);
    const faces = cards.map((id) => ({ id, ...faceOf(state.table, id) }));
    state.color = faces.at(-1).c;
    state.lastPlay = { player: player.id, card: cards.at(-1) };
    events.push({ type: 'play', player: player.id, cards: faces });
    return { label: 'played a card', touched: [player.id] };
  },
  takeBack(state, player, action, rng, events) {
    const top = topCard(state.table);
    ensure(state.lastPlay?.player === player.id && state.lastPlay.card === top, 'NOT_YOURS', 'You can only take back your own card while it is on top.');
    player.hand.push(state.table.discard.pop());
    state.lastPlay = null;
    const under = topCard(state.table);
    state.color = under ? faceOf(state.table, under).c : null;
    events.push({ type: 'takeBack', player: player.id });
    return { label: 'took a card back', touched: [player.id] };
  },
  give(state, player, { cards, target }, rng, events) {
    const receiver = playerOf(state, target);
    ensure(cards.length === 1, 'BAD_CARDS', 'Choose one card to give.');
    ensureCard(player, cards[0]);
    ensure(receiver && receiver.status === 'active' && receiver !== player, 'BAD_TARGET', 'Choose someone who is still playing.');
    player.hand = player.hand.filter((id) => id !== cards[0]);
    receiver.hand.push(cards[0]);
    events.push({ type: 'give', player: player.id, target, count: 1 });
    return { label: 'gave a card', touched: [player.id, target] };
  },
  reveal(state, player, { cards }, rng, events) {
    ensure(cards.length > 0, 'BAD_CARDS', 'Choose the cards to show.');
    cards.forEach((id) => ensureCard(player, id));
    events.push({ type: 'reveal', player: player.id, cards: cards.map((id) => ({ id, ...faceOf(state.table, id) })) });
    return null;
  },
  reshuffle(state, player, action, rng, events) {
    ensure(state.table.discard.length > 1, 'EMPTY', 'There is nothing to shuffle back in yet.');
    reshuffleDiscards(state.table, rng);
    events.push({ type: 'reshuffle', player: player.id });
    return { label: 'shuffled the pile', touched: [] };
  },
  color(state, player, { color }, rng, events) {
    ensure(COLORS.includes(color), 'BAD_COLOR', 'Choose one of the four colours.');
    state.color = color;
    events.push({ type: 'color', player: player.id, color });
    return { label: 'changed the colour', touched: [] };
  },
  flip(state, player, action, rng, events) {
    ensure(state.deck === 'twosided', 'ONE_SIDED', 'These cards only have one side.');
    state.table.side = state.table.side === 'light' ? 'dark' : 'light';
    const top = topCard(state.table);
    state.color = top ? faceOf(state.table, top).c : null;
    events.push({ type: 'flip', player: player.id, side: state.table.side });
    return { label: 'flipped the table', touched: [] };
  },
  pass(state, player, action, rng, events) {
    ensure(state.marker, 'NO_MARKER', 'The turn marker is off.');
    nextTurn(state);
    events.push({ type: 'turn', player: state.turn });
    return null;
  },
  reverse(state, player, action, rng, events) {
    state.direction *= -1;
    events.push({ type: 'reverse', player: player.id, direction: state.direction });
    return null;
  },
  marker(state, player, action, rng, events) {
    state.marker = !state.marker;
    events.push({ type: 'marker', player: player.id, on: state.marker });
    return null;
  },
  done(state, player, action, rng, events) {
    const isActive = player.status === 'active';
    player.status = isActive ? 'finished' : 'active';
    state.finished = state.finished.filter((id) => id !== player.id);
    if (isActive) state.finished.push(player.id);
    if (isActive && state.turn === player.id) nextTurn(state);
    events.push({ type: isActive ? 'finish' : 'unfinish', player: player.id });
    return null;
  },
  swap(state, player, { target }, rng, events, now) {
    const other = playerOf(state, target);
    ensure(other?.status === 'active' && other !== player, 'BAD_TARGET', 'Choose someone who is still playing.');
    ensure(!state.requests.some((r) => r.from === player.id), 'WAITING', 'You already asked for something. Wait for the answer.');
    addRequest(state, { kind: 'swap', from: player.id, to: target, needs: [target], enough: 1 }, now, events);
    return null;
  },
  undo(state, player, action, rng, events, now) {
    const { undo } = state;
    ensure(undo, 'NOTHING_TO_UNDO', 'There is nothing to undo.');
    if (undo.player === player.id) return void restore(state, rng, events, player.id);
    ensure(!state.requests.some((r) => r.from === player.id), 'WAITING', 'You already asked for something. Wait for the answer.');
    const needs = seated(state).filter((p) => p !== player).map((p) => p.id);
    // More than half the table must agree, counting the person who asked.
    const enough = Math.max(1, Math.floor((needs.length + 1) / 2));
    addRequest(state, { kind: 'undo', from: player.id, to: undo.player, label: undo.label, move: undo.move, needs, enough }, now, events);
    return null;
  },
  answer(state, player, { request: id, yes }, rng, events) {
    const request = state.requests.find((r) => r.id === id);
    ensure(request?.needs.includes(player.id), 'GONE', 'That request has ended.');
    request.needs = request.needs.filter((p) => p !== player.id);
    if (yes) request.agreed += 1;
    const isAgreed = request.agreed >= request.enough;
    if (!isAgreed && request.agreed + request.needs.length >= request.enough) return null;
    state.requests = state.requests.filter((r) => r !== request);
    events.push({ type: 'answered', kind: request.kind, player: request.from, yes: isAgreed });
    if (!isAgreed) return null;
    if (request.kind === 'undo') return void restore(state, rng, events, request.from);
    swap(state, playerOf(state, request.from), playerOf(state, request.to), events);
    return { label: 'swapped hands', touched: [request.from, request.to] };
  },
};

export const TABLE_ACTION_TYPES = Object.keys(ACTIONS);

function addRequest(state, request, now, events) {
  state.requestCount += 1;
  state.requests.push({ ...request, id: `r${state.requestCount}`, agreed: 0, expires: now + REQUEST_MS });
  events.push({ type: 'request', kind: request.kind, player: request.from, target: request.to });
}

/** Only the parts of the table a move can change; undo puts these back. */
const snapshotOf = ({ table, players, color, direction, turn, finished, lastPlay }) => {
  const { cards, ...piles } = table;
  return structuredClone({ piles, players, color, direction, turn, finished, lastPlay });
};

function restore(state, rng, events, by) {
  const { snapshot, player, drew, label } = state.undo;
  const { piles, ...rest } = snapshot;
  Object.assign(state, rest);
  state.table = { ...piles, cards: state.table.cards };
  // Whoever drew has seen those cards, so shuffle: nobody may know what comes next.
  if (drew) shuffle(state.table.draw, rng);
  state.undo = null;
  state.requests = [];
  events.push({ type: 'undo', player: by, target: player, label });
}

function change(state, work) {
  const { cards, ...piles } = state.table;
  const next = structuredClone({ ...state, table: piles });
  next.table.cards = cards;
  const events = [];
  work(next, events);
  // Undo can't bring back played cards that were put away.
  if (next.table.decks > state.table.decks) next.undo = null;
  if (next.table.decks > state.table.decks) events.push({ type: 'freshDeck', count: next.table.draw.length });
  next.moves += 1;
  return { state: next, events };
}

export function createTable({ playerIds, rules, removedKinds = [], rng }) {
  const { deck, startingCards } = rules;
  const table = buildTable({ deck, players: playerIds.length, startingCards, removedKinds, emptyPile: rules.emptyPile, rng });
  const players = playerIds.map((id) => ({ id, hand: [], status: 'active' }));
  for (let i = 0; i < startingCards; i += 1) players.forEach((p) => p.hand.push(table.draw.pop()));
  const first = turnFirstCard(table, rng);
  return {
    mode: 'free', deck, rules, table, players, color: first.c, direction: 1, turn: pick(playerIds, rng),
    marker: true, finished: [], lastPlay: null, undo: null, requests: [], requestCount: 0, result: null, moves: 0,
  };
}

export function applyTableAction(state, playerId, action, rng, { now = Date.now() } = {}) {
  ensure(Object.hasOwn(ACTIONS, action.type), 'UNKNOWN_ACTION', 'That move doesn’t exist.');
  return change(state, (next, events) => {
    const player = playerOf(next, playerId);
    ensure(!next.result, 'ROUND_OVER', 'This round has finished.');
    ensure(player && player.status !== 'left', 'NOT_PLAYING', 'You are watching this round.');
    ensure(player.status === 'active' || ['done', 'answer', 'undo'].includes(action.type), 'FINISHED', 'You marked yourself as finished. Tap “I’m back in” to play on.');
    const before = snapshotOf(next);
    const done = ACTIONS[action.type](next, player, action, rng, events, now);
    if (!done) return;
    dropRequestsAbout(next, ...done.touched);
    next.undo = { snapshot: before, player: playerId, label: done.label, drew: Boolean(done.drew), move: next.moves };
    // An undo request is about one move; a newer move makes it out of date.
    next.requests = next.requests.filter((r) => r.kind !== 'undo');
  });
}

export function expireRequests(state, now) {
  if (!state.requests.some((r) => r.expires <= now)) return { state, events: [] };
  return change(state, (next, events) => {
    next.requests.filter((r) => r.expires <= now).forEach((r) => events.push({ type: 'answered', kind: r.kind, player: r.from, yes: false }));
    next.requests = next.requests.filter((r) => r.expires > now);
  });
}

/** Deals a newcomer in with the average hand plus one. */
export function joinTable(state, playerId, rng) {
  if (state.result || playerOf(state, playerId)) return { state, events: [] };
  return change(state, (next, events) => {
    const hands = active(next).map((p) => p.hand.length);
    const count = Math.round(hands.reduce((sum, n) => sum + n, 0) / Math.max(1, hands.length)) + 1;
    const hand = drawCards(next.table, count, rng);
    next.players.push({ id: playerId, hand, status: 'active' });
    // An older snapshot doesn't know them, so it can no longer be restored safely.
    next.undo = null;
    events.push({ type: 'dealtIn', player: playerId, count: hand.length });
  });
}

export function leaveTable(state, playerId, rng) {
  if (state.result || !playerOf(state, playerId) || playerOf(state, playerId).status === 'left') return { state, events: [] };
  return change(state, (next, events) => {
    const player = playerOf(next, playerId);
    returnToPile(next.table, player.hand, rng);
    player.hand = [];
    if (next.turn === playerId && active(next).length > 1) nextTurn(next);
    player.status = 'left';
    next.finished = next.finished.filter((id) => id !== playerId);
    // An older snapshot still holds their cards, so it can no longer be restored safely.
    next.undo = null;
    next.requests = [];
    events.push({ type: 'left', player: playerId });
    if (seated(next).length <= 1) finishTable(next, events);
  });
}

function finishTable(state, events) {
  const stillIn = seated(state).filter((p) => !state.finished.includes(p.id));
  const order = [...state.finished, ...stillIn.sort((a, b) => a.hand.length - b.hand.length).map((p) => p.id)];
  const smallest = Math.min(...stillIn.map((p) => p.hand.length));
  const winners = state.finished.length ? state.finished.slice(0, 1) : stillIn.filter((p) => p.hand.length === smallest).map((p) => p.id);
  state.result = { reason: 'ended', winners, order, points: {} };
  state.requests = [];
  state.undo = null;
  events.push({ type: 'end', reason: 'ended', winners });
}

/** The room leader ends the round. */
export function endTable(state) {
  if (state.result) return { state, events: [] };
  return change(state, finishTable);
}
