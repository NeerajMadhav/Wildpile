/**
 * Live connections: turns WebSocket messages into room actions and sends each phone its own view.
 * Entry point: attachLive(server, config), used by app.js. Path: /ws.
 */
import { isIP } from 'node:net';
import { hostname } from 'node:os';
import { WebSocketServer } from 'ws';
import { GameError } from '../engine/errors.js';
import { createLimiter } from './limits.js';
import { log } from './log.js';
import { addressOf, isHostComputer, listAddresses } from './network.js';
import { MAX_MESSAGE_BYTES, MessageError, PROTOCOL_VERSION, readMessage } from './protocol.js';
import { createRooms } from './rooms.js';
import { createStore } from './store.js';
import { viewFor } from './views.js';

const HEARTBEAT_MS = 20_000;
const MAX_REFUSED = 200;
const MAX_WAITING_BYTES = 1024 * 1024;
const MAX_CONNECTIONS = 3000;

/** A website can point its own name at a local address, so in local play names other than ours are refused. */
function isOwnHost(host) {
  let url;
  try {
    url = new URL(`http://${host}`);
  } catch {
    return false;
  }
  const name = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  const own = hostname().toLowerCase();
  return isIP(name) > 0 || name === 'localhost' || name === own || name === `${own}.local`;
}

/** Only our own page may connect, and in local play only through an address of this computer. */
export function isAllowedOrigin(req, config) {
  const { origin, host } = req.headers;
  if (config.online) return origin === config.publicOrigin;
  return (origin === `http://${host}` || origin === `https://${host}`) && isOwnHost(host);
}

export function attachLive(server, config, { now = Date.now } = {}) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_MESSAGE_BYTES });
  const people = new Map(); // `${room code}/${player id}` -> connection
  const waiting = new Map(); // join request ID -> connection
  const messageLimit = createLimiter({ perMinute: 600, burst: 60, now });
  // A whole party can share one home address, so joining is generous and only wrong codes are counted strictly.
  const joinLimit = createLimiter(config.online ? { perMinute: 120, burst: 60, now } : { perMinute: 600, burst: 200, now });
  const guessLimit = createLimiter(config.online ? { perMinute: 12, burst: 12, now } : { perMinute: 600, burst: 200, now });
  const connectLimit = createLimiter(config.online ? { perMinute: 300, burst: 100, now } : { perMinute: 3000, burst: 1000, now });
  const maxPerAddress = config.online ? 100 : 500;
  const openPerAddress = new Map();
  const createLimit = createLimiter(config.online ? { perMinute: 4, burst: 4, now } : { perMinute: 60, burst: 60, now });
  let connectionCount = 0;

  const send = (connection, message) => {
    const { socket } = connection;
    if (socket.readyState !== socket.OPEN) return;
    // A phone that can't keep up is dropped; it gets the full table when it returns.
    if (socket.bufferedAmount > MAX_WAITING_BYTES) return void socket.terminate();
    socket.send(JSON.stringify(message));
  };

  /** Sends only the sections that changed since the last update to this phone. */
  function sendView(connection, events = []) {
    const { room, playerId } = connection;
    const view = viewFor(room, playerId, now());
    const changed = {};
    for (const [section, value] of Object.entries(view)) {
      const mark = section === 'timer' ? String(value?.turn) : section === 'intro' ? String(value?.round) : JSON.stringify(value);
      if (connection.sent[section] === mark) continue;
      connection.sent[section] = mark;
      changed[section] = value;
    }
    if (!Object.keys(changed).length && !events.length) return;
    connection.sequence += 1;
    send(connection, { type: 'state', sequence: connection.sequence, changed, events });
  }

  function sendEverything(connection) {
    connection.sent = {};
    connection.sequence = 0;
    sendView(connection);
  }

  const connectionsIn = (room) => room.players.map((p) => people.get(`${room.code}/${p.id}`)).filter(Boolean);

  const rooms = createRooms({
    config,
    now,
    store: createStore(config.dataDir),
    onUpdate: (room, events) => connectionsIn(room).forEach((connection) => sendView(connection, events)),
    onRemoved(room, playerId, reason) {
      const connection = people.get(`${room.code}/${playerId}`);
      if (connection) release(connection, reason);
    },
    onSettled: answerRequest,
  });

  /** Ends a phone's place in a room without closing the connection itself. */
  function release(connection, reason) {
    people.delete(`${connection.room.code}/${connection.playerId}`);
    connection.room = null;
    connection.playerId = null;
    send(connection, { type: 'bye', reason });
  }

  function place(connection, room, player) {
    const seat = `${room.code}/${player.id}`;
    const older = people.get(seat);
    if (older && older !== connection) release(older, 'replaced');
    Object.assign(connection, { room, playerId: player.id, request: null });
    people.set(seat, connection);
    send(connection, { type: 'welcome', you: player.id, code: room.code, key: player.key });
    sendEverything(connection);
  }

  function answerRequest(room, request) {
    const connection = waiting.get(request.id);
    waiting.delete(request.id);
    if (connection && request.player) place(connection, room, request.player);
    else if (connection) {
      connection.request = null;
      send(connection, { type: 'bye', reason: 'refused' });
    } else if (request.player) room.disconnect(request.player.id, now());
  }

  function dropRequest(connection) {
    if (!connection.request) return;
    const { room, id } = connection.request;
    connection.request = null;
    waiting.delete(id);
    room.dropRequest(id);
  }

  /** Looks for a room or seat, and remembers wrong tries so codes can't be guessed. */
  function lookUp({ address }, find) {
    if (!joinLimit(address) || !guessLimit(address, 0)) throw new MessageError('SLOW_DOWN', 'Too many tries. Wait a minute.');
    try {
      return find();
    } catch (error) {
      if (['NO_ROOM', 'NO_SEAT'].includes(error.code)) guessLimit(address);
      throw error;
    }
  }

  const ENTER = {
    create(connection, message) {
      if (!createLimit(connection.address)) throw new MessageError('SLOW_DOWN', 'Too many new rooms. Wait a minute.');
      const room = rooms.create();
      place(connection, room, room.join(message, now()).player);
    },
    join(connection, message) {
      const room = lookUp(connection, () => rooms.find(message.code));
      dropRequest(connection);
      const { player, request } = room.join(message, now());
      if (player) return place(connection, room, player);
      connection.request = { room, id: request.id };
      waiting.set(request.id, connection);
      return send(connection, { type: 'waiting', kind: request.kind, name: request.name });
    },
    resume(connection, message) {
      const { room, player } = lookUp(connection, () => {
        const found = rooms.find(message.code);
        const seated = found.players.find((p) => p.key === message.key);
        if (!seated) throw new MessageError('NO_SEAT', 'Your seat in this room is gone. Join again.');
        return { room: found, player: seated };
      });
      place(connection, room, player);
      room.connect(player, now());
    },
  };

  const INSIDE = {
    start: (room, id) => room.start(id, now()),
    setup: (room, id, { id: _, type, ...change }) => room.setup(id, change),
    action: (room, id, { action }) => room.act(id, action, now()),
    seat: (room, id, { order }) => room.reorder(id, order),
    watch: (room, id, { on }) => room.setWatching(id, on, now()),
    prompts: (room, id, { truths, dares }) => room.setPrompts(id, { truths, dares }),
    vote: (room, id, { choice }) => room.castVote(id, choice, now()),
    profile: (room, id, { name, avatar }) => room.setProfile(id, { name, avatar }),
    remove: (room, id, { player }) => room.remove(id, player, now()),
    leader: (room, id, { player }) => room.giveLead(id, player),
    skip: (room, id, { player }) => room.skip(id, player, now()),
    admit: (room, id, { request, yes }) => answerRequest(room, room.admit(id, request, yes, now())),
    endRound: (room, id) => room.endRound(id, now()),
    toLobby: (room, id) => room.toLobby(id, now()),
    leave: (room, id) => room.leave(id, now()),
  };

  function react(connection, { reaction }) {
    const { room, playerId } = connection;
    // Extra reactions are dropped quietly: it's not worth interrupting play with an error.
    if (!room.reactions || !connection.reactionLimit('me')) return;
    connectionsIn(room).forEach((other) => send(other, { type: 'react', player: playerId, reaction }));
  }

  function handle(connection, data, isTooFast) {
    // Read first, so a refusal can name the message it answers. Size is already capped by maxPayload.
    const message = readMessage(data, (id) => (connection.lastId = id));
    if (isTooFast) throw new MessageError('SLOW_DOWN', 'That was too fast. Try again.');
    if (Object.hasOwn(ENTER, message.type)) {
      if (connection.room) throw new MessageError('ALREADY_IN', 'Leave this room first.');
      ENTER[message.type](connection, message);
    } else {
      const { room, playerId } = connection;
      if (!room) throw new MessageError('NO_SEAT', 'Join a room first.');
      if (message.type === 'sync') sendEverything(connection);
      else if (message.type === 'react') react(connection, message);
      else if (!room.isRepeat(playerId, message.id)) INSIDE[message.type](room, playerId, message);
    }
    send(connection, { type: 'ack', id: message.id });
  }

  function onMessage(connection, data) {
    connection.lastId = null;
    const isTooFast = !messageLimit(connection.key);
    if (isTooFast) connection.refused += 1;
    // No real phone gets here: this is a flood, so stop spending time on it.
    if (connection.refused > MAX_REFUSED) return void connection.socket.terminate();
    try {
      handle(connection, data, isTooFast);
    } catch (error) {
      const isExpected = error instanceof GameError || error instanceof MessageError;
      if (!isExpected) log.error('message failed', { reason: error.stack });
      send(connection, {
        type: 'error',
        id: connection.lastId,
        code: isExpected ? error.code : 'SERVER_ERROR',
        message: isExpected ? error.message : 'Something went wrong on the host. Try again.',
      });
    }
  }

  wss.on('connection', (socket, req) => {
    connectionCount += 1;
    const connection = {
      socket, key: connectionCount, address: addressOf(req, config), room: null, playerId: null, request: null, sent: {}, sequence: 0, isAlive: true, refused: 0,
      lastId: null, reactionLimit: createLimiter({ perMinute: 30, burst: 4, now }),
    };
    socket.on('message', (data) => onMessage(connection, data));
    socket.on('pong', () => (connection.isAlive = true));
    socket.on('error', () => socket.terminate());
    openPerAddress.set(connection.address, (openPerAddress.get(connection.address) ?? 0) + 1);
    socket.on('close', () => {
      clearInterval(connection.heartbeat);
      const left = openPerAddress.get(connection.address) - 1;
      if (left) openPerAddress.set(connection.address, left);
      else openPerAddress.delete(connection.address);
      try {
        dropRequest(connection);
        const { room, playerId } = connection;
        if (!room) return;
        people.delete(`${room.code}/${playerId}`);
        room.disconnect(playerId, now());
      } catch (error) {
        // One broken room must not stop the others.
        log.error('disconnect failed', { reason: error.stack });
      }
    });
    connection.heartbeat = setInterval(() => {
      if (!connection.isAlive) return void socket.terminate();
      connection.isAlive = false;
      return void socket.ping();
    }, HEARTBEAT_MS);
    connection.heartbeat.unref();
    send(connection, { type: 'hello', v: PROTOCOL_VERSION });
  });

  return {
    rooms,
    handleUpgrade(req, socket, head) {
      if (req.url.split('?')[0] !== '/ws') return false;
      socket.on('error', () => socket.destroy());
      if (!isAllowedOrigin(req, config)) {
        socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
        return true;
      }
      const address = addressOf(req, config);
      const isTooMany = wss.clients.size >= MAX_CONNECTIONS || (openPerAddress.get(address) ?? 0) >= maxPerAddress;
      if (isTooMany || !connectLimit(address)) {
        socket.end('HTTP/1.1 429 Too Many Requests\r\nRetry-After: 10\r\nConnection: close\r\n\r\n');
        return true;
      }
      wss.handleUpgrade(req, socket, head, (client) => wss.emit('connection', client, req));
      return true;
    },
    handleRequest(req, res) {
      if (req.url !== '/api/host') return false;
      const isHost = !config.online && isHostComputer(req) && isOwnHost(req.headers.host);
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(isHost ? { nearby: true, port: server.address().port, addresses: listAddresses() } : { nearby: !config.online }));
      return true;
    },
    close() {
      for (const client of wss.clients) client.terminate();
      rooms.stop();
    },
  };
}
