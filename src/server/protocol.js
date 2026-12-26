/**
 * The message contract between phones and the server, and the check every message must pass.
 * This is the trust boundary: nothing from a phone is used until readMessage() has accepted it.
 *
 * Phone -> server: { v, id, type, ...fields } (types listed in SHAPES).
 * Server -> phone: hello, welcome, state, ack, error, waiting, react, bye.
 */
import { ACTION_TYPES } from '../engine/game.js';
import { TABLE_ACTION_TYPES } from '../engine/table.js';
import { COLORS, KINDS } from '../engine/cards.js';
import { MAX_OWN_PROMPTS, PROMPT_LENGTH } from '../engine/prompts.js';
import { AVATARS } from '../engine/avatars.js';
import { cleanLine, cleanName, cleanNote } from './text.js';

export const PROTOCOL_VERSION = 3;
export const MAX_MESSAGE_BYTES = 16 * 1024;
export const REACTIONS = ['laugh', 'wow', 'fire', 'cry', 'clap', 'cool', 'oops', 'nice', 'revenge', 'hurry'];

export class MessageError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

// Each checker returns the cleaned value, or undefined to refuse it.
const text = (max, pattern) => (value) =>
  typeof value === 'string' && value.length > 0 && value.length <= max && (!pattern || pattern.test(value)) ? value : undefined;
const whole = (min, max) => (value) => (Number.isInteger(value) && value >= min && value <= max ? value : undefined);
const yesNo = (value) => (typeof value === 'boolean' ? value : undefined);
const oneOf = (...values) => (value) => (values.includes(value) ? value : undefined);
const listOf = (check, max) => (value) =>
  Array.isArray(value) && value.length <= max && value.every((item) => check(item) !== undefined) ? value : undefined;
const optional = (check) => Object.assign((value) => check(value), { optional: true });
const plainRules = (value) =>
  value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length <= 40 ? { ...value } : undefined;

const id = text(24, /^[\w-]+$/);
const token = text(64, /^[\w-]+$/);
const name = (value) => (typeof value === 'string' && value.length <= 200 ? cleanName(value) || undefined : undefined);

/** What a masked card is said to be. Whether it could be played is for the engine to decide. */
const claim = (value) => {
  if (!value || typeof value !== 'object' || !(value.c === null || COLORS.includes(value.c)) || !KINDS.includes(value.k)) return undefined;
  if (value.n !== undefined && whole(0, 20)(value.n) === undefined) return undefined;
  return { c: value.c, k: value.k, ...(value.n !== undefined && { n: value.n }) };
};
/** A player's own truths or dares: empty lines and doubles are dropped. */
const prompts = (value) =>
  Array.isArray(value) && value.length <= MAX_OWN_PROMPTS && value.every((line) => typeof line === 'string' && line.length <= 500)
    ? [...new Set(value.map((line) => cleanLine(line, PROMPT_LENGTH)).filter(Boolean))] : undefined;

const ACTION_SHAPE = {
  type: oneOf(...new Set([...ACTION_TYPES, ...TABLE_ACTION_TYPES])),
  cards: optional(listOf(id, 100)),
  onto: optional(id),
  color: optional(text(12, /^[a-z]+$/)),
  target: optional(id),
  count: optional(whole(1, 30)),
  request: optional(id),
  yes: optional(yesNo),
  power: optional(yesNo),
  claim: optional(claim),
};

const SHAPES = {
  create: { name, avatar: whole(0, AVATARS - 1), device: token },
  join: { code: text(12), name, avatar: whole(0, AVATARS - 1), device: token, fresh: optional(yesNo) },
  resume: { code: text(12), key: token },
  sync: {},
  start: {},
  setup: {
    rules: optional(plainRules),
    mode: optional(oneOf('rules', 'free')),
    label: optional((value) => (typeof value === 'string' && value.length <= 200 ? cleanName(value) : undefined)),
    note: optional((value) => (typeof value === 'string' && value.length <= 2000 ? cleanNote(value) : undefined)),
    removedKinds: optional(listOf(oneOf(...KINDS), KINDS.length)),
    reactions: optional(yesNo),
    surprise: optional(yesNo),
  },
  action: { action: (value) => (value && typeof value === 'object' ? readFields(value, ACTION_SHAPE) : undefined) },
  react: { reaction: oneOf(...REACTIONS) },
  seat: { order: listOf(id, 40) },
  watch: { on: yesNo },
  prompts: { truths: prompts, dares: prompts },
  vote: { choice: oneOf('continue', 'restart') },
  profile: { name, avatar: whole(0, AVATARS - 1) },
  remove: { player: id },
  leader: { player: id },
  skip: { player: id },
  admit: { request: id, yes: yesNo },
  endRound: {},
  toLobby: {},
  leave: {},
};

function readFields(raw, shape) {
  const clean = {};
  for (const [key, check] of Object.entries(shape)) {
    const isMissing = !Object.hasOwn(raw, key) || raw[key] === null;
    if (isMissing && check.optional) continue;
    const value = isMissing ? undefined : check(raw[key]);
    if (value === undefined) throw new MessageError('BAD_MESSAGE', `That request was not understood (${key}).`);
    clean[key] = value;
  }
  // Card moves always work with a list, so the engine never has to guess.
  if (shape === ACTION_SHAPE && ['play', 'jump', 'give', 'reveal', 'bluff', 'trade'].includes(clean.type)) clean.cards ??= [];
  return clean;
}

/** `onId` is told the message ID first, so even a refused message can be answered. */
export function readMessage(data, onId = () => {}) {
  let raw;
  try {
    raw = JSON.parse(data);
  } catch {
    throw new MessageError('BAD_MESSAGE', 'That request was not understood.');
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new MessageError('BAD_MESSAGE', 'That request was not understood.');
  const messageId = token(raw.id);
  if (messageId) onId(messageId);
  if (raw.v !== PROTOCOL_VERSION) throw new MessageError('OLD_PAGE', 'Wildpile was updated. Refresh the page.');
  if (!Object.hasOwn(SHAPES, raw.type)) throw new MessageError('BAD_MESSAGE', 'That request was not understood.');
  if (!messageId) throw new MessageError('BAD_MESSAGE', 'That request was not understood (id).');
  return { id: messageId, type: raw.type, ...readFields(raw, SHAPES[raw.type]) };
}
