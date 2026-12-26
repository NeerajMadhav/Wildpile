/** Timers, leader handover, saving and restarting. A pretend clock and room are used where waiting would be slow. */
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { secureRng } from '../../src/engine/random.js';
import { Room } from '../../src/server/room.js';
import { createStore, replaceFile } from '../../src/server/store.js';
import { openPhone, openRoom, settle, startRound, startServer } from '../helpers/phone.js';

function quietRoom(names, setup = {}, options = {}) {
  const events = [];
  const room = new Room({ code: 'TEST', online: false, rng: secureRng, now: 0, save: () => true, onUpdate: (e) => events.push(...e), onRemoved() {}, ...options });
  const players = names.map((name) => room.join({ name, avatar: 0, device: name }, 0).player);
  room.setup(players[0].id, setup);
  return { room, players, events };
}

test('S-081 S-082 S-083 the lead moves after a minute, and not back again', () => {
  const { room, players: [a, b] } = quietRoom(['A', 'B', 'C']);
  room.disconnect(a.id, 1000);
  room.tick(60_999);
  assert.equal(room.leader, a.id);
  assert.equal(room.nextWake(1e9), 61_000);
  room.tick(61_000);
  assert.equal(room.leader, b.id);
  room.connect(a, 62_000);
  assert.equal(room.leader, b.id);
  room.disconnect(b.id, 70_000);
  room.connect(b, 80_000);
  room.tick(200_000);
  assert.equal(room.leader, b.id, 'a short absence changes nothing');
});

test('S-094 S-095 the timer plays the safe choice once, and calling gives no extra time', () => {
  const { room, players } = quietRoom(['A', 'B'], { rules: { turnSeconds: 15 } });
  room.start(players[0].id, 0);
  assert.equal(room.deadline, 15_000);
  const { turn } = room.game;
  room.tick(14_999);
  assert.equal(room.game.turn, turn);
  room.tick(15_000);
  assert.notEqual(room.game.turn, turn);
  assert.equal(room.deadline, 30_000);
  assert.throws(() => room.act(turn, { type: 'draw' }, 15_001), { code: 'NOT_YOUR_TURN' });
});

test('S-080 everyone leaving the table pauses the timer', () => {
  const { room, players: [a, b] } = quietRoom(['A', 'B'], { rules: { turnSeconds: 15 } });
  room.start(a.id, 0);
  room.disconnect(a.id, 1000);
  assert.equal(room.deadline, 15_000, 'one absent player does not stop the clock');
  room.disconnect(b.id, 2000);
  assert.equal(room.deadline, null);
  room.connect(b, 50_000);
  assert.equal(room.deadline, 65_000);
});

test('an absent player can be skipped by the leader', () => {
  const { room, players } = quietRoom(['A', 'B']);
  room.start(players[0].id, 0);
  const { turn } = room.game;
  room.skip(players[0].id, turn, 1);
  assert.notEqual(room.game.turn, turn);
  assert.throws(() => room.skip(players[0].id, turn, 1), { code: 'NOT_NOW' });
});

test('S-088 a rematch leaves out missing players and lets them back in next time', () => {
  const { room, players: [a, b, c] } = quietRoom(['A', 'B', 'C']);
  room.disconnect(c.id, 0);
  room.start(a.id, 0);
  assert.equal(room.game.players.length, 2);
  assert.equal(c.watching, 'next');
  room.endRound(a.id, 0);
  room.connect(c, 0);
  room.start(a.id, 0);
  assert.equal(room.game.players.length, 3);
  room.endRound(a.id, 0);
  room.disconnect(b.id, 0);
  room.disconnect(c.id, 0);
  assert.throws(() => room.start(a.id, 0), { code: 'NEED_PLAYERS' });
});

test('S-106 when everyone lost their seat key, friends nearby take their seats back by name', () => {
  const nearby = quietRoom(['A', 'B']);
  nearby.players.forEach((p) => nearby.room.disconnect(p.id, 0));
  assert.equal(nearby.room.join({ name: 'b', avatar: 0, device: 'new' }, 1).player.id, nearby.players[1].id);
  const online = quietRoom(['A', 'B'], {}, { online: true });
  online.players.forEach((p) => online.room.disconnect(p.id, 0));
  assert.ok(online.room.join({ name: 'b', avatar: 0, device: 'new' }, 1).request);
  assert.deepEqual(online.room.tick(59_999), []);
  assert.equal(online.room.tick(60_000)[0].player.id, online.players[1].id);
});

test('S-053 a surprise rule never clashes, is shown before the round, and applies to that round', () => {
  const { room, players } = quietRoom(['A', 'B'], { surprise: true });
  assert.ok(room.surpriseLabel);
  const [[key, value]] = Object.entries(room.surpriseRules);
  room.start(players[0].id, 0);
  assert.equal(room.game.rules[key], value);
  assert.notEqual(room.rules[key], value, 'the room’s own rules stay as they were');
});

test('S-051 points decide the match and start again afterwards', () => {
  const { room, players: [a, b] } = quietRoom(['A', 'B'], { rules: { ending: 'points', targetScore: 50 } });
  room.start(a.id, 0);
  room.game.result = { reason: 'finished', winners: [a.id], order: [a.id, b.id], points: { [a.id]: 60 } };
  room.finishRound();
  assert.deepEqual(room.matchWinners, [a.id]);
  room.start(a.id, 0);
  assert.equal(a.score, 0);
});

test('a room that can’t deal stays exactly as it was', () => {
  const { room, players: [a] } = quietRoom(['A', 'B'], { mode: 'free', removedKinds: ['num', 'skip', 'reverse', 'draw', 'wild', 'wilddraw'] });
  assert.throws(() => room.start(a.id, 0), { code: 'NO_CARDS' });
  assert.deepEqual([room.phase, room.round, room.game], ['lobby', 0, null]);
});

test('AC-11 S-114 S-117 the server stops mid-game and everyone returns to the same hand', async (t) => {
  const first = await startServer();
  const phones = await openRoom(first, ['A', 'B', 'C'], { rules: { turnSeconds: 60 } });
  await startRound(phones);
  const current = phones.find((p) => p.me === p.view.game.turn);
  await current.act('draw', {}, 'move-1');
  await settle();
  const before = phones.map((p) => p.view.hand);
  await first.stop();

  const second = await startServer({ dataDir: first.dataDir });
  t.after(() => second.stop());
  const back = [];
  for (const old of phones) {
    const phone = await openPhone(second.port);
    await phone.ask('resume', { code: old.code, key: old.key });
    back.push(phone);
  }
  await settle();
  assert.deepEqual(back.map((p) => p.view.hand), before);
  assert.equal(back[0].view.players.every((p) => p.connected), true);
  assert.ok(back[0].view.timer.remaining > 0);
  const again = back[phones.indexOf(current)];
  await again.act('draw', {}, 'move-1');
  await settle();
  assert.deepEqual(again.view.hand, before[phones.indexOf(current)], 'S-092 a resend after a restart still counts once');
});

test('S-115 when saving fails the game goes on and the host is told', async (t) => {
  const dataDir = mkdtempSync(path.join(tmpdir(), 'wildpile-'));
  writeFileSync(path.join(dataDir, 'rooms'), 'a file where the folder should be');
  const store = createStore(dataDir);
  assert.equal(store.save('X', {}), false);
  const { room, players } = quietRoom(['A', 'B'], {}, { save: () => false });
  room.start(players[0].id, 0);
  assert.equal(room.isSaved, false);
  assert.equal(room.phase, 'playing');
});

test('S-115 a file held for a moment by a virus scanner is tried again, other errors are not', () => {
  const failing = (times, code) => {
    let calls = 0;
    const rename = () => {
      calls += 1;
      if (calls <= times) throw Object.assign(new Error(code), { code });
    };
    return { rename, count: () => calls };
  };
  const brief = failing(3, 'EPERM');
  replaceFile('a', 'b', brief.rename);
  assert.equal(brief.count(), 4);
  const lasting = failing(99, 'EPERM');
  assert.throws(() => replaceFile('a', 'b', lasting.rename), { code: 'EPERM' });
  assert.equal(lasting.count(), 5);
  const full = failing(99, 'ENOSPC');
  assert.throws(() => replaceFile('a', 'b', full.rename), { code: 'ENOSPC' });
  assert.equal(full.count(), 1);
});

test('S-116 damaged and outdated saves are skipped, good ones load', () => {
  const dataDir = mkdtempSync(path.join(tmpdir(), 'wildpile-'));
  mkdirSync(path.join(dataDir, 'rooms'));
  const store = createStore(dataDir);
  store.save('GOOD', { code: 'GOOD' });
  store.save('EDIT', { code: 'EDIT' });
  const edited = path.join(dataDir, 'rooms/EDIT.json');
  writeFileSync(edited, readFileSync(edited, 'utf8').replace('EDIT', 'HACK'));
  writeFileSync(path.join(dataDir, 'rooms/HALF.json'), '{"version":1,"sum":"');
  writeFileSync(path.join(dataDir, 'rooms/OLD.json'), '{"version":0,"sum":"x","body":"{}"}');
  assert.deepEqual(store.loadAll(), [{ code: 'GOOD' }]);
  assert.equal(readdirSync(path.join(dataDir, 'rooms')).some((n) => n.endsWith('.tmp')), false);
});

test('old rooms are deleted', async (t) => {
  let time = 1_000_000;
  const server = await startServer({ now: () => time });
  const [host] = await openRoom(server, ['A', 'B']);
  await server.stop();
  time += 25 * 60 * 60 * 1000;
  const later = await startServer({ dataDir: server.dataDir, now: () => time });
  t.after(() => later.stop());
  assert.throws(() => later.live.rooms.find(host.code), { code: 'NO_ROOM' });
  assert.deepEqual(readdirSync(path.join(server.dataDir, 'rooms')), []);
});

test('S-104 fifteen players rejoin at the same moment', async (t) => {
  const server = await startServer();
  t.after(() => server.stop());
  const phones = await openRoom(server, Array.from({ length: 15 }, (_, i) => `P${i}`));
  await startRound(phones);
  await Promise.all(phones.map((p) => p.close()));
  await settle();
  const back = await Promise.all(phones.map(async (old) => {
    const phone = await openPhone(server.port);
    await phone.ask('resume', { code: old.code, key: old.key });
    return phone;
  }));
  assert.deepEqual(back.map((p) => p.view.hand), phones.map((p) => p.view.hand));
});

test('S-086 scores of people who left are remembered, but not without end', () => {
  const { room, players: [, b] } = quietRoom(['A', 'B']);
  b.wins = 3;
  room.leave(b.id, 0);
  assert.equal(room.join({ name: 'B', avatar: 0, device: 'B' }, 0).player.wins, 3);
  for (let i = 0; i < 80; i += 1) room.leave(room.join({ name: 'X', avatar: 0, device: `d${i}` }, 0).player.id, 0);
  assert.equal(room.past.length, 50);
});

test('a saved table that can’t be opened doesn’t stop the others from starting', async (t) => {
  t.mock.method(console, 'error', () => {});
  const dataDir = mkdtempSync(path.join(tmpdir(), 'wildpile-'));
  const first = await startServer({ dataDir });
  const [host] = await openRoom(first, ['A', 'B']);
  await first.stop();
  createStore(dataDir).save('BADD', { code: 'BADD', lastActive: Date.now(), players: null });
  const second = await startServer({ dataDir });
  t.after(() => second.stop());
  assert.equal(second.live.rooms.find(host.code).code, host.code);
  assert.throws(() => second.live.rooms.find('BADD'), { code: 'NO_ROOM' });
});
