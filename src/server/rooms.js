/** All rooms on this server: creating, finding, restoring, waking and deleting them. */
import { secureRng } from '../engine/random.js';
import { ensure } from '../engine/errors.js';
import { log } from './log.js';
import { Room } from './room.js';

// No I, L, O, 0 or 1: they are easy to mix up when reading a code aloud.
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const MAX_TIMEOUT = 2 ** 31 - 1;

export function createRooms({ config, store, onUpdate, onRemoved, onSettled, now = Date.now }) {
  const rooms = new Map();
  const timers = new Map();
  const codeLength = config.online ? 6 : 4;

  const optionsFor = (code) => ({
    code, online: config.online, hasIntro: config.hasIntro, rng: secureRng, now: now(), save: store.save,
    onUpdate: (events) => {
      const room = rooms.get(code);
      if (!room) return;
      onUpdate(room, events);
      schedule(room);
    },
    onRemoved: (playerId, reason) => {
      onRemoved(rooms.get(code), playerId, reason);
      if (!rooms.get(code)?.players.length) close(code);
    },
  });

  function close(code) {
    clearTimeout(timers.get(code));
    timers.delete(code);
    rooms.delete(code);
    store.remove(code);
  }

  /** Makes space by closing the room that was left longest ago. Never one with people in it or a game to return to. */
  function closeAbandoned() {
    const [oldest] = [...rooms.values()]
      .filter((room) => !room.connected.length && !room.requests.length && room.phase !== 'playing')
      .sort((a, b) => a.lastActive - b.lastActive);
    if (oldest) close(oldest.code);
  }

  function wake(room) {
    const isExpired = !room.connected.length && now() - room.lastActive >= config.roomLifeMs;
    if (isExpired) return close(room.code);
    try {
      room.tick(now()).forEach((request) => onSettled(room, request));
    } catch (error) {
      // One broken room must not stop the others.
      log.error('room timer failed', { reason: error.stack });
      room.deadline = null;
    }
    schedule(room);
  }

  function schedule(room) {
    clearTimeout(timers.get(room.code));
    timers.delete(room.code);
    if (!rooms.has(room.code)) return;
    const at = room.nextWake(config.roomLifeMs);
    if (at === null) return;
    const timer = setTimeout(() => wake(room), Math.min(MAX_TIMEOUT, Math.max(5, at - now())));
    timer.unref();
    timers.set(room.code, timer);
  }

  for (const saved of store.loadAll()) {
    if (now() - saved.lastActive >= config.roomLifeMs) {
      store.remove(saved.code);
      continue;
    }
    try {
      const room = Room.restore(saved, optionsFor(saved.code));
      schedule(room);
      rooms.set(room.code, room);
    } catch (error) {
      // The file is kept, and every other game still starts.
      log.error('saved room could not be opened', { reason: error.message });
    }
  }

  return {
    create() {
      if (rooms.size >= config.maxRooms) closeAbandoned();
      ensure(rooms.size < config.maxRooms, 'SERVER_FULL', 'Wildpile is very busy. Please try again in a few minutes.');
      let code;
      do code = Array.from({ length: codeLength }, () => LETTERS[secureRng(LETTERS.length)]).join('');
      while (rooms.has(code));
      const room = new Room(optionsFor(code));
      rooms.set(code, room);
      return room;
    },
    find(code) {
      const room = rooms.get(code.toUpperCase().replace(/[^A-Z0-9]/g, ''));
      ensure(room, 'NO_ROOM', 'That room doesn’t exist or has ended. Check the code.');
      return room;
    },
    get size() {
      return rooms.size;
    },
    stop() {
      timers.forEach(clearTimeout);
      timers.clear();
      rooms.clear();
    },
  };
}
