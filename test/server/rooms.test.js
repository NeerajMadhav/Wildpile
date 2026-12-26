/** Scenario sections D and E over real connections. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { openPhone, openRoom, settle, startRound, startServer } from '../helpers/phone.js';

const nameOf = (phone) => phone.view.players.find((p) => p.id === phone.me).name;
const withServer = (title, work, options) => test(title, async (t) => {
  const server = await startServer(options?.());
  t.after(() => server.stop());
  await work(server, t);
});

withServer('S-068 S-069 S-070 names are made unique and safe', async (server) => {
  const [sam, sam2] = await openRoom(server, ['Sam', 'sam']);
  assert.deepEqual([nameOf(sam), nameOf(sam2)], ['Sam', 'sam 2']);
  const join = async (name) => {
    const phone = await openPhone(server.port);
    await phone.ask('join', { name, avatar: 0, device: phone.device, code: sam.code });
    return nameOf(phone);
  };
  await assert.rejects(join('  \u200B '), { code: 'BAD_MESSAGE' });
  assert.equal(await join('<img src=x onerror=alert(1)>'), '<img src=x onerr', 'kept as plain text');
  assert.equal(await join('👨‍👩‍👧‍👦'.repeat(18)), '👨‍👩‍👧‍👦'.repeat(16));
  assert.equal(await join('\u202Eevil'), 'evil');
});

withServer('S-071 S-072 S-073 fifteen seats, then watching; late arrivals wait for the next round', async (server) => {
  const phones = await openRoom(server, Array.from({ length: 14 }, (_, i) => `P${i}`));
  const [x, y] = await Promise.all([openPhone(server.port), openPhone(server.port)]);
  await Promise.all([x, y].map((p, i) => p.ask('join', { name: `L${i}`, avatar: 0, device: p.device, code: phones[0].code })));
  const seats = [x, y].map((p) => p.view.players.find((q) => q.id === p.me).watching);
  assert.deepEqual(seats.sort(), ['choice', false].sort());
  await phones[0].ask('start');
  assert.equal(phones[0].view.players.filter((p) => p.cards === 7).length, 15);
  const late = await openPhone(server.port);
  await late.ask('join', { name: 'Late', avatar: 0, device: late.device, code: phones[0].code });
  assert.equal(late.view.players.at(-1).watching, 'next');
  assert.deepEqual(late.view.hand, []);
  await assert.rejects(late.act('draw'), { code: 'NOT_PLAYING' });
});

withServer('S-075 codes work in lower case and wrong ones are refused', async (server) => {
  const [host] = await openRoom(server, ['Host']);
  const phone = await openPhone(server.port);
  await phone.ask('join', { name: 'A', avatar: 0, device: phone.device, code: ` ${host.code.toLowerCase()} ` });
  const lost = await openPhone(server.port);
  await assert.rejects(lost.ask('join', { name: 'B', avatar: 0, device: lost.device, code: 'ZZZZ' }), { code: 'NO_ROOM' });
});

withServer('S-087 only the leader controls the room, and start needs two players', async (server) => {
  const [solo] = await openRoom(server, ['Solo']);
  await assert.rejects(solo.ask('start'), { code: 'NEED_PLAYERS' });
  const [host, guest] = await openRoom(server, ['Host', 'Guest']);
  for (const [type, fields] of [['start'], ['setup', { note: 'x' }], ['remove', { player: host.me }], ['leader', { player: guest.me }], ['endRound'], ['toLobby'], ['skip', { player: host.me }], ['seat', { order: [guest.me, host.me] }], ['admit', { request: 'x', yes: true }]]) {
    await assert.rejects(guest.ask(type, fields), { code: 'LEADER_ONLY' }, type);
  }
  await host.ask('seat', { order: [guest.me, host.me] });
  assert.equal(host.view.players[0].id, guest.me);
  await host.ask('leader', { player: guest.me });
  await assert.rejects(host.ask('start'), { code: 'LEADER_ONLY' });
});

withServer('bad, oversized and outdated messages never harm the server', async (server) => {
  const [host] = await openRoom(server, ['Host', 'Guest']);
  const bad = ['', 'null', '[]', '{}', '5', '{"v":3}', '{"v":3,"id":"a","type":"constructor"}', '{"v":3,"id":"a","type":"__proto__"}', '{"v":3,"id":"a b","type":"start"}',
    '{"v":3,"id":"a","type":"action","action":{"type":"play","cards":"c1"}}', '{"v":3,"id":"a","type":"action","action":{"type":"play","cards":[{}]}}',
    '{"v":3,"id":"a","type":"action","action":{"type":"toString"}}', '{"v":3,"id":"a","type":"setup","rules":[]}'];
  for (const text of bad) {
    const answer = host.until((m) => m.type === 'error', `refusal of ${text}`);
    host.raw(text);
    assert.equal((await answer).code, text === '{}' ? 'OLD_PAGE' : 'BAD_MESSAGE', text);
  }
  const old = host.until((m) => m.type === 'error');
  host.raw('{"v":0,"id":"a","type":"start"}');
  assert.equal((await old).code, 'OLD_PAGE');
  await assert.rejects(host.ask('setup', { rules: { startingCards: 1e9 } }), { code: 'BAD_RULES' });
  await assert.rejects(host.ask('setup', { rules: { startingCards: 25, knockout: 10 } }), { code: 'BAD_RULES' });

  const big = await openPhone(server.port);
  const closed = new Promise((resolve) => big.socket.once('close', resolve));
  big.raw('x'.repeat(20_000));
  await closed;
  await host.ask('start');
});

withServer('a flood of messages is slowed without touching others', async (server) => {
  const [host, guest] = await openRoom(server, ['Host', 'Guest']);
  const slowed = guest.until((m) => m.type === 'error' && m.code === 'SLOW_DOWN');
  for (let i = 0; i < 100; i += 1) guest.raw(JSON.stringify({ v: 3, id: `f${i}`, type: 'sync' }));
  assert.match((await slowed).id, /^f\d+$/, 'the refusal names its message, so the phone stops waiting for it');
  await host.ask('start');
  const closed = new Promise((resolve) => guest.socket.once('close', resolve));
  for (let i = 0; i < 400; i += 1) guest.raw(JSON.stringify({ v: 3, id: `g${i}`, type: 'sync' }));
  await closed;
});

withServer('S-089 S-092 a repeated message counts once', async (server) => {
  const phones = await openRoom(server, ['A', 'B']);
  await startRound(phones);
  const current = phones.find((p) => p.me === p.view.game.turn);
  await Promise.all([current.act('draw', {}, 'same'), current.act('draw', {}, 'same')]);
  await settle();
  assert.equal(current.view.hand.length, 12); // 11 for two players, plus one.
});

withServer('S-091 S-099 rejoining gives the same seat and hand; the newest tab wins', async (server) => {
  const [host, guest] = await openRoom(server, ['Host', 'Guest']);
  await startRound([host, guest]);
  const before = guest.view.hand;
  await guest.close();
  await host.until((m) => m.changed?.players?.some((p) => !p.connected), 'away mark').catch(() => {});
  const back = await openPhone(server.port);
  await back.ask('resume', { code: host.code, key: guest.key });
  assert.equal(back.me, guest.me);
  assert.deepEqual(back.view.hand, before);
  const second = await openPhone(server.port);
  const bye = back.until((m) => m.type === 'bye');
  await second.ask('resume', { code: host.code, key: guest.key });
  assert.equal((await bye).reason, 'replaced');
  await back.close();
  await settle();
  assert.equal(host.view.players.find((p) => p.id === guest.me).connected, true, 'closing the old tab changes nothing');
  const thief = await openPhone(server.port);
  await assert.rejects(thief.ask('resume', { code: host.code, key: 'guess' }), { code: 'NO_SEAT' });
});

withServer('S-101 S-102 without a seat key, the leader approves the return', async (server) => {
  const [host, guest] = await openRoom(server, ['Host', 'Guest']);
  await startRound([host, guest]);
  const { hand } = guest.view;
  await guest.close();
  await settle();
  const other = await openPhone(server.port);
  const waits = other.until((m) => m.type === 'waiting');
  await other.ask('join', { name: 'guest', avatar: 0, device: other.device, code: host.code });
  assert.equal((await waits).kind, 'return');
  const welcome = other.until((m) => m.type === 'welcome');
  await host.ask('admit', { request: host.view.room.requests[0].id, yes: true });
  await welcome;
  await settle();
  assert.equal(other.me, guest.me);
  assert.deepEqual(other.view.hand, hand);
  const old = await openPhone(server.port);
  await assert.rejects(old.ask('resume', { code: host.code, key: guest.key }), { code: 'NO_SEAT' }, 'the old key stops working');
});

withServer('S-085 a removed player needs approval to come back', async (server) => {
  const [host, guest] = await openRoom(server, ['Host', 'Guest', 'Third']);
  const bye = guest.until((m) => m.type === 'bye');
  await host.ask('remove', { player: guest.me });
  assert.equal((await bye).reason, 'removed');
  const waits = guest.until((m) => m.type === 'waiting');
  await guest.ask('join', { name: 'Totally New', avatar: 0, device: guest.device, code: host.code });
  await waits;
  const refused = guest.until((m) => m.type === 'bye');
  await host.ask('admit', { request: host.view.room.requests[0].id, yes: false });
  assert.equal((await refused).reason, 'refused');
});

withServer('S-077 S-079 S-086 leaving mid-round, then coming back to watch with the same score', async (server) => {
  const phones = await openRoom(server, ['A', 'B', 'C']);
  await startRound(phones);
  const leaver = phones.find((p) => p.me === p.view.game.turn);
  const rest = phones.filter((p) => p !== leaver);
  await leaver.ask('leave');
  await settle();
  assert.ok(rest.some((p) => p.me === rest[0].view.game.turn));
  await leaver.ask('join', { name: 'Back', avatar: 0, device: leaver.device, code: phones[0].code });
  assert.equal(leaver.view.players.find((p) => p.id === leaver.me).watching, 'next');
  await rest[0].ask('leave');
  await settle();
  assert.equal(rest[1].view.room.phase, 'results');
  assert.deepEqual(rest[1].view.game.result.winners, [rest[1].me]);
});

withServer('S-084 S-052 the leader can prepare rules mid-round; they apply to the next one', async (server) => {
  const [host] = await openRoom(server, ['Host', 'Guest']);
  await host.ask('start');
  await host.ask('setup', { rules: { startingCards: 3 }, label: 'Tiny' });
  assert.equal(host.view.room.rules.startingCards, 7);
  assert.equal(host.view.room.nextRules, 'changed');
  await host.ask('endRound');
  await host.ask('start');
  assert.equal(host.view.players[0].cards, 3);
});

withServer('two rooms run side by side without mixing', async (server) => {
  const one = await openRoom(server, ['A', 'B']);
  const two = await openRoom(server, ['C', 'D']);
  await one[0].ask('start');
  await settle();
  assert.equal(two[0].view.room.phase, 'lobby');
  assert.deepEqual(two[1].view.players.map((p) => p.name), ['C', 'D']);
});

withServer('S-130 reactions reach everyone, extras are dropped quietly, and the leader can turn them off', async (server) => {
  const [host, guest] = await openRoom(server, ['Host', 'Guest']);
  for (let i = 0; i < 12; i += 1) await guest.ask('react', { reaction: 'laugh' });
  await settle();
  const seen = host.inbox.filter((m) => m.type === 'react').length;
  assert.ok(seen >= 1 && seen <= 5, `${seen} reactions arrived`);
  await host.ask('setup', { reactions: false });
  await host.ask('react', { reaction: 'wow' });
  await settle();
  assert.equal(guest.inbox.filter((m) => m.reaction === 'wow').length, 0);
});

test('S-140 connections from other websites are refused', async (t) => {
  const server = await startServer();
  t.after(() => server.stop());
  for (const origin of ['https://evil.example', 'null', '']) await assert.rejects(openPhone(server.port, { origin }), /403/);
  // A website that points its own name at this computer (DNS rebinding).
  await assert.rejects(openPhone(server.port, { origin: 'http://evil.example', headers: { Host: 'evil.example' } }), /403/);
});

test('S-139 online: guessing room codes is slowed down', async (t) => {
  const origin = 'https://play.example.com';
  const server = await startServer({ env: { WILDPILE_ONLINE: '1', WILDPILE_ORIGIN: origin } });
  t.after(() => server.stop());
  await assert.rejects(openPhone(server.port), /403/);
  const phone = await openPhone(server.port, { origin });
  const codes = [];
  for (let i = 0; i < 15; i += 1) {
    await phone.ask('join', { name: 'X', avatar: 0, device: phone.device, code: `AAAA${i}` }).catch((e) => codes.push(e.code));
  }
  assert.equal(codes.filter((c) => c === 'NO_ROOM').length, 12);
  assert.ok(codes.includes('SLOW_DOWN'));
});

test('S-143 a full server refuses new rooms but keeps the current ones', async (t) => {
  const server = await startServer({ env: { WILDPILE_MAX_ROOMS: '1' } });
  t.after(() => server.stop());
  const [host] = await openRoom(server, ['A', 'B']);
  await assert.rejects(openRoom(server, ['C']), { code: 'SERVER_FULL' });
  await host.ask('start');
});

withServer('S-060 returning after a flip shows only the new side', async (server) => {
  const [host, guest] = await openRoom(server, ['Host', 'Guest'], { mode: 'free', rules: { deck: 'twosided' } });
  await startRound([host, guest]);
  const light = guest.view.hand;
  await guest.close();
  await host.act('flip');
  const back = await openPhone(server.port);
  await back.ask('resume', { code: host.code, key: guest.key });
  await settle();
  const room = server.live.rooms.find(host.code);
  assert.equal(back.view.game.side, 'dark');
  assert.deepEqual(back.view.hand.map((c) => c.id), light.map((c) => c.id));
  for (const card of back.view.hand) {
    const { id, ...shown } = card;
    assert.deepEqual(shown, room.game.table.cards[id].dark);
  }
});

withServer('S-103 a phone that stops reading does not slow the others, and catches up', async (server) => {
  const phones = await openRoom(server, ['A', 'B', 'Slow'], { mode: 'free' });
  await startRound(phones);
  const [a, b, slow] = phones;
  slow.socket.pause();
  const start = performance.now();
  for (let i = 0; i < 20; i += 1) {
    await a.act('draw');
    await b.act('reverse');
  }
  assert.ok(performance.now() - start < 2000);
  slow.socket.resume();
  await settle(100);
  assert.equal(slow.view.game.moves, a.view.game.moves);
});

withServer('S-141 a room that breaks leaves other rooms running', async (server, t) => {
  t.mock.method(console, 'error', () => {});
  const one = await openRoom(server, ['A', 'B']);
  const two = await openRoom(server, ['C', 'D']);
  await startRound(one);
  server.live.rooms.find(one[0].code).game.table = null;
  await assert.rejects(one[0].act('draw'), { code: 'SERVER_ERROR', message: /went wrong/ });
  await startRound(two);
  assert.equal(two[0].view.room.phase, 'playing');
});

test('S-143 a full server closes the oldest abandoned lobby, but never a paused game', async (t) => {
  const server = await startServer({ env: { WILDPILE_MAX_ROOMS: '2' } });
  t.after(() => server.stop());
  const paused = await openRoom(server, ['A', 'B']);
  await startRound(paused);
  const [lobby] = await openRoom(server, ['C']);
  await Promise.all([...paused, lobby].map((p) => p.close()));
  await settle();
  const [next] = await openRoom(server, ['D']);
  assert.throws(() => server.live.rooms.find(lobby.code), { code: 'NO_ROOM' });
  assert.equal(server.live.rooms.find(paused[0].code).phase, 'playing');
  await assert.rejects(openRoom(server, ['E']), { code: 'SERVER_FULL' });
  assert.ok(next.code);
});

const ONLINE = { WILDPILE_ONLINE: '1', WILDPILE_ORIGIN: 'https://play.example.com' };
const origin = ONLINE.WILDPILE_ORIGIN;

test('online: a full party behind one home address can join and all reconnect at once', async (t) => {
  const server = await startServer({ env: ONLINE });
  t.after(() => server.stop());
  const phones = await Promise.all(Array.from({ length: 15 }, () => openPhone(server.port, { origin })));
  await phones[0].ask('create', { name: 'P0', avatar: 0, device: phones[0].device });
  for (const [i, phone] of phones.slice(1).entries()) await phone.ask('join', { name: `P${i + 1}`, avatar: 0, device: phone.device, code: phones[0].code });
  await Promise.all(phones.map((p) => p.close()));
  await Promise.all(phones.map(async (old) => {
    const back = await openPhone(server.port, { origin });
    await back.ask('resume', { code: old.code, key: old.key });
    assert.equal(back.me, old.me);
  }));
});

test('online: after too many wrong codes even a right one has to wait a minute', async (t) => {
  let time = 1_000_000;
  const server = await startServer({ env: ONLINE, now: () => time });
  t.after(() => server.stop());
  const [host, guest] = [await openPhone(server.port, { origin }), await openPhone(server.port, { origin })];
  await host.ask('create', { name: 'A', avatar: 0, device: host.device });
  for (let i = 0; i < 12; i += 1) await assert.rejects(guest.ask('resume', { code: host.code, key: `wrong${i}` }), { code: 'NO_SEAT' });
  const join = () => guest.ask('join', { name: 'B', avatar: 0, device: guest.device, code: host.code });
  await assert.rejects(join(), { code: 'SLOW_DOWN' });
  time += 60_000;
  await join();
});

test('online: one address can’t open endless connections, and closing them makes room again', async (t) => {
  let time = 1_000_000;
  const server = await startServer({ env: ONLINE, now: () => time });
  t.after(() => server.stop());
  const open = await Promise.all(Array.from({ length: 100 }, () => openPhone(server.port, { origin })));
  time += 60_000;
  await assert.rejects(openPhone(server.port, { origin }), /429/);
  await Promise.all(open.map((p) => p.close()));
  await settle();
  await openPhone(server.port, { origin });
});

withServer('a room that breaks while someone disconnects doesn’t stop the server', async (server, t) => {
  t.mock.method(console, 'error', () => {});
  const [a] = await openRoom(server, ['A', 'B']);
  server.live.rooms.find(a.code).disconnect = () => { throw new Error('broken'); };
  await a.close();
  await settle();
  await openRoom(server, ['C']);
});
