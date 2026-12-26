/**
 * The one live connection of this tab, kept outside React so changing screens can't open a second one.
 * It reconnects by itself, takes the same seat again, and resends anything that got no answer.
 * The server ignores repeats, so a resend can never play a card twice.
 */
import { deviceId, getSeat, setSeat } from './prefs.js';

const VERSION = 3;
const ANSWER_MS = 8000;
const PROBE_MS = 3000;
const RETRY_MS = [300, 800, 1500, 3000, 5000];

const EMPTY = { status: 'idle', me: null, code: null, room: null, players: [], game: null, hand: [], timer: null, intro: null, prompts: { truths: [], dares: [] }, waiting: null, ended: null };
let state = EMPTY;
let socket = null;
let sequence = 0;
let attempts = 0;
let retryTimer = null;
let counter = 0;
let wantsConnection = false;
let isReady = false;
const pending = new Map(); // message ID -> { message, resolve, reject, timer }
const listeners = new Set();
const eventListeners = new Set();

export const getState = () => state;
export const getServerState = () => EMPTY;
export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
/** `listener({ events, before, after })` runs right after the new state is in place. */
export function onEvents(listener) {
  eventListeners.add(listener);
  return () => eventListeners.delete(listener);
}

function update(change) {
  state = { ...state, ...change };
  listeners.forEach((listener) => listener());
}

const newId = () => `${Date.now().toString(36)}-${(counter += 1)}`;
const transmit = (message) => socket?.readyState === WebSocket.OPEN && socket.send(JSON.stringify(message));

function connect() {
  clearTimeout(retryTimer);
  if (socket && socket.readyState <= WebSocket.OPEN) return;
  isReady = false;
  if (state.status !== 'online') update({ status: attempts ? 'offline' : 'connecting' });
  const current = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
  socket = current;
  current.onmessage = ({ data }) => current === socket && receive(JSON.parse(data));
  current.onclose = () => current === socket && lost();
}

function lost() {
  socket = null;
  isReady = false;
  if (!wantsConnection) return update({ status: 'idle' });
  const wait = RETRY_MS[Math.min(attempts, RETRY_MS.length - 1)];
  attempts += 1;
  update({ status: 'offline' });
  clearTimeout(retryTimer);
  // Hidden pages stop trying, to save battery; they reconnect the moment they are looked at again.
  if (document.visibilityState === 'visible') retryTimer = setTimeout(connect, wait);
  return undefined;
}

function ready() {
  isReady = true;
  attempts = 0;
  try {
    sessionStorage.removeItem('wildpile.reloaded');
  } catch {
    // Storage is blocked; the reload guard isn't needed any more anyway.
  }
  update({ status: 'online' });
  pending.forEach(({ message }) => transmit(message));
}

function forget(ended) {
  setSeat(null);
  update({ ...EMPTY, status: state.status, ended });
}

/** Another tab took this seat. Keep the shared seat key for it, and stop connecting so the tabs don't fight. */
function stepAside() {
  wantsConnection = false;
  update({ ...EMPTY, ended: 'replaced' });
  socket?.close();
}

function receive(message) {
  if (message.type === 'hello') {
    if (message.v !== VERSION) return reloadOnce();
    const seat = getSeat();
    if (!seat) return ready();
    return transmit({ v: VERSION, id: 'resume', type: 'resume', code: seat.code, key: seat.key });
  }
  if (message.type === 'welcome') {
    setSeat({ code: message.code, key: message.key });
    sequence = 0;
    return update({ me: message.you, code: message.code, waiting: null, ended: null });
  }
  if (message.type === 'state') return applyState(message);
  if (message.type === 'waiting') return update({ waiting: { kind: message.kind, name: message.name } });
  if (message.type === 'react') return eventListeners.forEach((listener) => listener({ events: [message], before: state, after: state }));
  if (message.type === 'bye') return message.reason === 'replaced' ? stepAside() : forget(message.reason === 'left' ? null : message.reason);
  if (message.id === 'resume') {
    if (message.type === 'error' && message.code === 'SLOW_DOWN') return socket.close();
    if (message.type === 'error') forget(message.code === 'NO_ROOM' ? 'closed' : 'no-seat');
    return ready();
  }
  return settle(message);
}

function settle(message) {
  if (message.code === 'OLD_PAGE') return reloadOnce();
  const request = pending.get(message.id);
  if (!request) return undefined;
  pending.delete(message.id);
  clearTimeout(request.timer);
  if (message.type === 'ack') return request.resolve();
  return request.reject(Object.assign(new Error(message.message), { code: message.code }));
}

function applyState({ sequence: number, changed, events }) {
  // A gap means an update was missed, so ask for the whole table instead of guessing.
  if (number !== 1 && number !== sequence + 1) return transmit({ v: VERSION, id: newId(), type: 'sync' });
  sequence = number;
  const before = state;
  // Clocks differ between devices, so the host sends the time left and this phone counts from now.
  const clocks = ['timer', 'intro'].filter((key) => changed[key]).map((key) => [key, { ...changed[key], endsAt: performance.now() + changed[key].remaining }]);
  update({ ...changed, ...Object.fromEntries(clocks) });
  if (events.length) eventListeners.forEach((listener) => listener({ events, before, after: state }));
  return undefined;
}

function reloadOnce() {
  try {
    if (sessionStorage.getItem('wildpile.reloaded')) return;
    sessionStorage.setItem('wildpile.reloaded', '1');
  } catch {
    return;
  }
  location.reload();
}

/** Sends a request. Resolves when the server accepted it; rejects with a friendly message if not. */
export function ask(type, fields = {}) {
  wantsConnection = true;
  return new Promise((resolve, reject) => {
    const message = { v: VERSION, id: newId(), type, ...fields };
    const request = { message, resolve, reject };
    const watch = () => {
      request.timer = setTimeout(() => {
        // No answer: the connection is probably dead even if it looks open.
        if (socket?.readyState === WebSocket.OPEN && isReady) dropSocket();
        watch();
      }, ANSWER_MS);
    };
    pending.set(message.id, request);
    watch();
    if (isReady) transmit(message);
    else connect();
  });
}

function dropSocket() {
  const old = socket;
  lost();
  old?.close();
}

export const act = (type, fields = {}) => ask('action', { action: { type, ...fields } });

/** Entering a room gives up any seat somewhere else, so the old one can't be resumed by mistake. */
async function enter(type, fields) {
  if (state.me) await leaveRoom();
  setSeat(null);
  await ask(type, { ...fields, device: deviceId() });
}
export const createRoom = (who) => enter('create', who);
export const joinRoom = (code, who, fresh = false) => enter('join', { code, ...who, fresh });

/** Takes the saved seat again, if there is one. */
export function resume() {
  wantsConnection = true;
  connect();
}

export async function leaveRoom() {
  await ask('leave').catch(() => {});
  forget(null);
}

export const clearEnded = () => update({ ended: null });

/** Phones often keep a dead connection after waking up, so check it straight away. */
function wake() {
  if (!wantsConnection || document.visibilityState !== 'visible') return;
  if (!socket) {
    attempts = 0;
    connect();
    return;
  }
  const checked = socket;
  if (!isReady || !state.me) return;
  const timer = setTimeout(() => checked === socket && dropSocket(), PROBE_MS);
  const id = newId();
  pending.set(id, { message: { v: VERSION, id, type: 'sync' }, timer, resolve() {}, reject() {} });
  transmit({ v: VERSION, id, type: 'sync' });
}

if (typeof window !== 'undefined') {
  document.addEventListener('visibilitychange', wake);
  window.addEventListener('online', wake);
  window.addEventListener('pageshow', (event) => event.persisted && wake());
}
