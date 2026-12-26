/** Choices kept on this phone only: name, look, sound and saved presets. Works even if storage is blocked. */
import { AVATARS } from '../engine/avatars.js';

const KEY = 'wildpile.prefs';
const FALLBACK = {
  name: '', avatar: null, sound: true, vibrate: true, hints: true, reactions: true, lite: false, liteAsked: false, theme: 'auto', sort: 'color', confirm: false,
  presets: [], seenKinds: [], sleepTip: false,
};

function read(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return value ?? fallback;
  } catch {
    return fallback;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private browsing or a full phone: the choice still works until the page closes.
  }
}

/** Drops saved choices of the wrong kind, so a damaged value falls back to the default instead of breaking a screen. */
export function onlyValid(saved) {
  return Object.fromEntries(Object.entries(saved ?? {}).filter(([key, value]) => {
    if (!Object.hasOwn(FALLBACK, key)) return false;
    if (key === 'avatar') return Number.isInteger(value) && value >= 0 && value < AVATARS;
    return typeof value === typeof FALLBACK[key] && Array.isArray(value) === Array.isArray(FALLBACK[key]);
  }));
}

let prefs = null;
const listeners = new Set();

export function getPrefs() {
  prefs ??= { ...FALLBACK, ...onlyValid(read(KEY, {})) };
  return prefs;
}
export const serverPrefs = () => FALLBACK;

export function setPrefs(change) {
  prefs = { ...getPrefs(), ...change };
  write(KEY, prefs);
  listeners.forEach((listener) => listener());
}

export function onPrefs(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(18)), (n) => n.toString(36).padStart(2, '0')).join('');

let device = null;
export function deviceId() {
  device ??= read('wildpile.device', null);
  if (typeof device !== 'string') {
    device = randomId();
    write('wildpile.device', device);
  }
  return device;
}

let seat;
export function getSeat() {
  if (seat === undefined) seat = read('wildpile.seat', null);
  return seat;
}
export function setSeat(next) {
  seat = next;
  write('wildpile.seat', next);
}

export function clearEverything() {
  try {
    Object.keys(localStorage).filter((key) => key.startsWith('wildpile.')).forEach((key) => localStorage.removeItem(key));
  } catch {
    // Nothing was stored.
  }
  prefs = { ...FALLBACK };
  seat = null;
  device = null;
  listeners.forEach((listener) => listener());
}

const FIRST = ['Lucky', 'Sneaky', 'Jolly', 'Turbo', 'Cosmic', 'Sleepy', 'Brave', 'Cheeky', 'Mighty', 'Fuzzy'];
const SECOND = ['Fox', 'Panda', 'Mango', 'Otter', 'Rocket', 'Gecko', 'Muffin', 'Tiger', 'Noodle', 'Pickle'];
const any = (list) => list[Math.floor(Math.random() * list.length)];
/** Only a friendly suggestion for the name box; it has nothing to do with the cards. */
export const suggestName = () => `${any(FIRST)} ${any(SECOND)}`;
export const suggestAvatar = () => Math.floor(Math.random() * AVATARS);
