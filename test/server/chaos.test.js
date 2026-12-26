/**
 * AC-5 AC-16 S-089 S-090 S-093: fifteen phones on a bad network. Phones drop out at random, resend moves, and tap
 * when it isn't their turn. At the end every phone must show exactly what the server holds.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { legalMoves } from '../../src/engine/game.js';
import { checkInvariants } from '../helpers/setup.js';
import { openPhone, openRoom, settle, startRound, startServer } from '../helpers/phone.js';
import { seededRng } from '../helpers/seeded.js';

test('fifteen players, random disconnects, repeats and stray taps', { timeout: 110_000 }, async (t) => {
  const server = await startServer({ now: () => Date.now() * 100 });
  t.after(() => server.stop());
  const random = seededRng(15);
  const phones = await openRoom(server, Array.from({ length: 15 }, (_, i) => `P${i}`), { rules: { deck: 'brutal', stacking: 'any', jumpIn: true, sevenSwap: true, zeroPass: true } });
  await startRound(phones);
  const room = server.live.rooms.find(phones[0].code);
  const delays = [];
  let drops = 0;
  let accepted = 0;
  for (let step = 0; step < 6000 && room.phase === 'playing'; step += 1) {
    if (random(12) === 0) {
      const i = random(phones.length);
      const old = phones[i];
      await old.close();
      phones[i] = await openPhone(server.port);
      await phones[i].ask('resume', { code: old.code, key: old.key });
      drops += 1;
    }
    const stray = phones[random(phones.length)];
    if (stray.me !== room.game.turn) await assert.rejects(stray.act('draw'), (error) => ['NOT_YOUR_TURN', 'NOT_PLAYING'].includes(error.code));
    const id = room.game.turn;
    const phone = phones.find((p) => p.me === id);
    const legal = legalMoves(room.game, id);
    const type = ['color', 'swap', 'take', 'draw', 'pass'].find((a) => legal.actions.includes(a));
    const [action, fields] = legal.cards.length ? ['play', { cards: [legal.cards[random(legal.cards.length)]] }]
      : [type, { ...(type === 'color' && { color: 'amber' }), ...(type === 'swap' && { target: legal.targets[0] }) }];
    const { moves } = room.game;
    const start = performance.now();
    // The same message sent twice, as a phone does when it never saw the answer.
    await Promise.all([phone.act(action, fields, `s${step}`), phone.act(action, fields, `s${step}`)]);
    delays.push(performance.now() - start);
    accepted += 1;
    assert.equal(room.game.moves, moves + 1, 'counted exactly once');
    checkInvariants(room.game, Object.keys(room.game.table.cards).length);
  }
  await settle(150);
  assert.equal(room.phase, 'results');
  for (const phone of phones) {
    assert.deepEqual(phone.view.hand.map((c) => c.id), room.game.players.find((p) => p.id === phone.me).hand);
    assert.equal(phone.view.game.moves, room.game.moves);
    assert.deepEqual(phone.view.players.map((p) => p.cards), room.players.map((p) => room.game.players.find((g) => g.id === p.id).hand.length));
  }
  const p95 = delays.sort((a, b) => a - b)[Math.floor(delays.length * 0.95)];
  t.diagnostic(`${accepted} moves, ${drops} reconnects, 95% of moves answered within ${p95.toFixed(0)} ms`);
  assert.ok(p95 < 200);
});
