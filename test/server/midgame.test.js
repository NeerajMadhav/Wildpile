/** The start of a round, joining in the middle of one, and dropping out and back. Uses a pretend clock. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { secureRng } from '../../src/engine/random.js';
import { Room } from '../../src/server/room.js';
import { viewFor } from '../../src/server/views.js';

function playing(names, rules = {}, options = {}) {
  const events = [];
  const room = new Room({ code: 'TEST', online: false, rng: secureRng, now: 0, save: () => true, onUpdate: (e) => events.push(...e), onRemoved() {}, ...options });
  const players = names.map((name) => room.join({ name, avatar: 0, device: name }, 0).player);
  // Exact card counts and times are easier to follow without the help for small tables and for hands where nothing fits.
  room.setup(players[0].id, { rules: { smallTable: false, autoDraw: 0, ...rules } });
  room.start(players[0].id, 0);
  const add = (name, now = 100) => room.join({ name, avatar: 0, device: name }, now).player;
  const cards = (p) => room.game.players.find((g) => g.id === p.id)?.hand.length;
  return { room, players, events, add, cards, types: () => events.map((e) => e.type) };
}

test('a round opens after the countdown and the deal, and the turn timer waits for it', () => {
  const { room } = playing(['A', 'B'], { turnSeconds: 37 }, { hasIntro: true });
  const opensAt = 3000 + 14 * 150 + 500;
  assert.equal(room.intro.opensAt, opensAt);
  assert.equal(room.deadline, opensAt + 37_000);
  const { turn } = room.game;
  assert.equal(viewFor(room, turn, 1000).intro.remaining, opensAt - 1000);
  assert.throws(() => room.act(turn, { type: 'draw' }, opensAt - 1), { code: 'DEALING' });
  room.act(turn, { type: 'draw' }, opensAt);
  assert.equal(viewFor(room, turn, opensAt).intro, null);
});

test('dealing never takes longer than five seconds, even for fifteen players', () => {
  const { room } = playing(Array.from({ length: 15 }, (_, i) => `P${i}`), { startingCards: 25 }, { hasIntro: true });
  assert.ok(room.intro.opensAt <= 3000 + 5000 + 501);
});

test('continue: most of the table agrees, and the newcomer gets the average plus one', () => {
  const { room, players: [a, b, c], add, cards } = playing(['A', 'B', 'C']);
  const d = add('D');
  assert.deepEqual(viewFor(room, a.id, 100).room.vote, { players: [d.id], voted: 0, total: 3, mine: null, asksYou: true });
  assert.equal(viewFor(room, d.id, 100).room.vote.asksYou, false);
  assert.throws(() => room.castVote(d.id, 'restart', 100), { code: 'NOT_PLAYING' });
  const { turn } = room.game;
  room.castVote(a.id, 'continue', 200);
  assert.ok(room.vote, 'one of three is not a majority');
  room.castVote(b.id, 'continue', 200);
  assert.equal(room.vote, null);
  assert.equal(cards(d), 8);
  assert.equal(room.game.turn, turn);
  assert.equal(cards(c), 7);
});

test('restart: everyone gets new cards in the same round, with the newcomer', () => {
  const { room, players: [a, b], add, cards } = playing(['A', 'B', 'C']);
  const d = add('D');
  room.castVote(a.id, 'restart', 200);
  room.castVote(b.id, 'restart', 200);
  assert.equal(room.round, 1);
  assert.equal(cards(d), 7);
  assert.equal(room.game.players.length, 4);
});

test('a tie, or nobody answering in 20 seconds, plays on', () => {
  const tie = playing(['A', 'B']);
  const c = tie.add('C');
  tie.room.castVote(tie.players[0].id, 'restart', 200);
  tie.room.castVote(tie.players[1].id, 'continue', 200);
  assert.equal(tie.cards(c), 8);

  const silent = playing(['A', 'B']);
  const d = silent.add('D', 100);
  assert.ok(silent.room.nextWake(1e9) <= 20_100);
  silent.room.tick(20_099);
  assert.equal(silent.cards(d), undefined);
  silent.room.tick(20_100);
  assert.equal(silent.cards(d), 8);
});

test('two newcomers share one vote, and people who drop out no longer count', () => {
  const { room, players: [a, b, c], add, cards } = playing(['A', 'B', 'C']);
  const d = add('D');
  const e = add('E');
  assert.equal(room.vote.players.length, 2);
  room.castVote(a.id, 'continue', 200);
  room.disconnect(b.id, 300);
  assert.ok(room.vote);
  room.disconnect(c.id, 300);
  assert.equal(cards(d), 8);
  assert.equal(cards(e), 8);
});

test('the newcomer leaving ends the vote', () => {
  const { room, add } = playing(['A', 'B']);
  room.leave(add('C').id, 200);
  assert.equal(room.vote, null);
});

test('the room can deal newcomers in without asking, or make them wait', () => {
  const open = playing(['A', 'B'], { midJoin: 'deal' });
  assert.equal(open.cards(open.add('C')), 8);
  const closed = playing(['A', 'B'], { midJoin: 'wait' });
  const c = closed.add('C');
  assert.equal(closed.cards(c), undefined);
  assert.equal(closed.room.vote, null);
  assert.equal(c.watching, 'next');
});

test('leaving to swap a bad hand for a new one always needs the table to agree', () => {
  const { room, players: [, b], add, cards } = playing(['A', 'B', 'C'], { midJoin: 'deal' });
  room.leave(b.id, 100);
  const again = add('B', 200);
  assert.equal(cards(again), undefined);
  assert.ok(room.vote);
});

test('an absent player holds the table up for 15 seconds, and pays nothing extra', () => {
  const { room, players, cards } = playing(['A', 'B', 'C'], { turnSeconds: 60 });
  const mover = players.find((p) => p.id === room.game.turn);
  room.disconnect(mover.id, 10_000);
  assert.equal(room.deadline, 25_000);
  room.tick(25_000);
  assert.equal(cards(mover), 8);
  assert.notEqual(room.game.turn, mover.id);
});

test('coming back gives time to look, but only once per turn', () => {
  const { room, players } = playing(['A', 'B', 'C'], { turnSeconds: 15 });
  const mover = players.find((p) => p.id === room.game.turn);
  room.disconnect(mover.id, 14_000);
  room.connect(mover, 20_000);
  assert.equal(room.deadline, 30_000);
  room.disconnect(mover.id, 29_000);
  room.connect(mover, 29_500);
  assert.equal(room.deadline, 30_000);
});

test('with the timer off, an absent player still can’t stop the game', () => {
  const { room, players } = playing(['A', 'B', 'C'], { turnSeconds: 0 });
  const mover = players.find((p) => p.id === room.game.turn);
  assert.equal(room.deadline, null);
  room.disconnect(mover.id, 0);
  assert.equal(room.deadline, 30_000);
  room.connect(mover, 1000);
  assert.equal(room.deadline, null);
});

test('a room saved before these rules existed still loads and plays', () => {
  const { room } = playing(['A', 'B']);
  const saved = structuredClone(room.toSaved());
  for (const rules of [saved.rules, saved.game.rules]) for (const key of ['timeoutPenalty', 'midJoin', 'emptyPile', 'missedTurns']) delete rules[key];
  saved.game.players.forEach((p) => delete p.missed);
  delete saved.roundDevices;
  delete saved.game.table.refill;
  const back = Room.restore(saved, { online: false, rng: secureRng, now: 0, save: () => true, onUpdate() {}, onRemoved() {} });
  back.players.forEach((p) => back.connect(p, 0));
  back.act(back.game.turn, { type: 'draw' }, 1);
  assert.equal(back.rules.midJoin, 'vote');
});

test('name and character can change at the table, and stay different from others', () => {
  const { room, players: [a, b] } = playing(['A', 'B']);
  room.setProfile(b.id, { name: 'A', avatar: a.avatar });
  assert.notEqual(b.name, 'A');
  assert.notEqual(b.avatar, a.avatar);
});

/** Gives the player whose turn it is a hand in which nothing fits, or everything does. */
function handOver(room, fits) {
  const { game } = room;
  const player = game.players.find((p) => p.id === game.turn);
  const top = game.table.cards[game.table.discard.at(-1)][game.table.side];
  const color = fits ? game.color : ['coral', 'teal', 'violet', 'amber'].find((c) => c !== game.color);
  const n = top.k === 'num' && top.n === 1 ? 2 : 1;
  for (const id of player.hand) game.table.cards[id] = { ...game.table.cards[id], [game.table.side]: { c: color, k: 'num', n } };
  room.restartTimer(0);
  return player.id;
}

test('after 17 seconds with nothing to play, a card is drawn without a penalty', () => {
  const { room, cards } = playing(['A', 'B', 'C'], { autoDraw: 17 });
  const id = handOver(room, false);
  assert.equal(room.deadline, 17_000);
  room.tick(16_999);
  assert.equal(cards({ id }), 7);
  room.tick(17_000);
  assert.equal(cards({ id }), 8);
});

test('only the player themself can see that nothing fits', () => {
  const { room, players } = playing(['A', 'B', 'C'], { autoDraw: 17 });
  const id = handOver(room, false);
  const other = players.find((p) => p.id !== id).id;
  assert.deepEqual(viewFor(room, id, 1000).timer, { remaining: 16_000, total: 17_000, turn: room.turnNumber, drawsForMe: true });
  assert.deepEqual(viewFor(room, other, 1000).timer, { remaining: 46_000, total: 47_000, turn: room.turnNumber, drawsForMe: false });
  room.game.rules = { ...room.game.rules, turnSeconds: 0 };
  room.restartTimer(0);
  assert.equal(viewFor(room, other, 1000).timer, null);
});

test('with a card that fits, the full time counts and wasting it costs 2 cards', () => {
  const { room, cards } = playing(['A', 'B', 'C'], { autoDraw: 17 });
  const id = handOver(room, true);
  assert.equal(room.deadline, 47_000);
  room.tick(47_000);
  assert.equal(cards({ id }), 9);
});

test('the final lap starts after 15 minutes, and the clock stops while everyone is away', () => {
  const { room, players: [a, b], types } = playing(['A', 'B'], { turnSeconds: 0 });
  assert.equal(room.roundEndsAt, 900_000);
  room.disconnect(a.id, 100_000);
  room.disconnect(b.id, 100_000);
  assert.equal(room.nextWake(1e9), 100_000 + 1e9);
  room.connect(a, 700_000);
  room.connect(b, 700_000);
  assert.equal(room.roundEndsAt, 1_500_000);
  room.tick(1_499_999);
  assert.ok(!types().includes('finalLap'));
  room.tick(1_500_000);
  assert.ok(types().includes('finalLap'));
  assert.equal(room.roundEndsAt, null);
  assert.equal(viewFor(room, a.id, 1_500_000).game.lapLeft, 4);
});

test('two players get 11 cards, and everyone sees the real numbers', () => {
  const { room, players: [a], cards } = playing(['A', 'B'], { smallTable: true });
  assert.equal(cards(a), 11);
  assert.deepEqual(viewFor(room, a.id, 0).game.limits, { startingCards: 11, knockout: 0 });
  assert.equal(room.rules.startingCards, 7);
});

test('the clock counts missed turns: the player is out for this round and back in the next one', () => {
  const { room, players: [a], types } = playing(['A', 'B', 'C'], { turnSeconds: 15, playDrawn: false, roundMinutes: 0 });
  let now = 0;
  for (let i = 0; i < 40 && room.game.players[0].status === 'active'; i += 1) {
    if (room.game.turn === a.id) room.tick(now = room.deadline);
    else room.act(room.game.turn, { type: 'draw' }, now += 1000);
    if (room.game.players[0].missed === 2) assert.equal(viewFor(room, a.id, now).game.missed, 2);
  }
  assert.equal(types().filter((t) => t === 'timeout').length, 4, 'the fifth miss says they are out instead');
  assert.equal(room.game.players[0].status, 'out');
  assert.equal(room.phase, 'playing');
  assert.notEqual(room.game.turn, a.id);
  assert.ok(room.deadline > now, 'the next player has a running timer');
  room.endRound(a.id, now);
  room.start(a.id, now);
  assert.equal(room.game.players.find((p) => p.id === a.id).status, 'active');
});
