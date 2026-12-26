/** AC-12: a full game over real connections, checking every message each phone receives for cards it must not see. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { openRoom, settle, startRound, startServer } from '../helpers/phone.js';

/** Every { id, c, k } object anywhere inside a message. */
function cardsIn(value, found = []) {
  if (Array.isArray(value)) value.forEach((item) => cardsIn(item, found));
  else if (value && typeof value === 'object') {
    if ('k' in value && 'id' in value) found.push(value.id);
    Object.values(value).forEach((item) => cardsIn(item, found));
  }
  return found;
}

for (const deck of ['classic', 'twosided']) {
  test(`S-059 no hidden card, back side or seat key is ever sent (${deck})`, { timeout: 60_000 }, async (t) => {
    // A fast clock, so the message limit doesn't slow this very quick game down.
    const server = await startServer({ now: () => Date.now() * 100 });
    t.after(() => server.stop());
    const phones = await openRoom(server, ['A', 'B', 'C'], { rules: { deck, stacking: 'any', sevenSwap: true, zeroPass: true, startingCards: 5 } });
    const watcher = phones[2];
    await watcher.ask('watch', { on: true });
    await startRound(phones);
    const room = server.live.rooms.find(phones[0].code);
    const allowed = new Map(phones.map((p) => [p, new Set()]));
    const note = () => {
      for (const phone of phones) {
        const seen = allowed.get(phone);
        room.game?.table.discard.forEach((id) => seen.add(id));
        room.game?.players.find((p) => p.id === phone.me)?.hand.forEach((id) => seen.add(id));
      }
    };
    note();
    for (let move = 0; move < 3000 && room.phase === 'playing'; move += 1) {
      const phone = phones.find((p) => p.me === room.game.turn);
      while (phone.view.game.moves !== room.game.moves) await settle(1);
      const { legal } = phone.view.game;
      const type = ['color', 'swap', 'take', 'draw', 'pass'].find((a) => legal.actions.includes(a));
      if (legal.cards.length) await phone.act('play', { cards: [legal.cards[0]] });
      else await phone.act(type, { ...(type === 'color' && { color: 'teal' }), ...(type === 'swap' && { target: legal.targets[0] }) });
      note();
      if (move % 40 === 0) await settle(5);
    }
    await settle();
    assert.equal(room.phase, 'results');
    for (const phone of phones) {
      const text = JSON.stringify(phone.inbox);
      for (const id of cardsIn(phone.inbox)) assert.ok(allowed.get(phone).has(id), `card ${id} was leaked`);
      assert.doesNotMatch(text, /"(dark|draw|device|undo|snapshot)":[[{"]/);
      for (const other of phones) {
        assert.equal(text.includes(other.key), other === phone, 'only your own seat key');
        assert.ok(!text.includes(other.device));
      }
    }
    assert.ok(cardsIn(watcher.inbox).length > 0 && watcher.view.hand.length === 0);
  });
}
