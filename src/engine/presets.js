/**
 * Ready-made styles, plus checking of presets that players saved or shared.
 * Must stay free of Node-only code because phones load it too.
 */
import { checkRules, DEFAULT_RULES } from './rules.js';

export const PRESETS = [
  { key: 'classic', mode: 'rules', label: 'Classic', tagline: 'The one everybody knows', rules: {} },
  {
    key: 'twosided', mode: 'rules', label: 'Two-Sided', tagline: 'One card flips the whole table',
    rules: { deck: 'twosided' },
  },
  {
    key: 'brutal', mode: 'rules', label: 'Brutal', tagline: 'Big stacks. No survivors.',
    rules: { deck: 'brutal', stacking: 'higher', drawMode: 'until', knockout: 25, sevenSwap: true, zeroPass: true },
  },
  { key: 'teams', mode: 'rules', label: 'Team Up', tagline: 'Two by two. Win together.', rules: { deck: 'teams', teams: true, startingCards: 5 } },
  { key: 'dare', mode: 'rules', label: 'Truth or Dare', tagline: 'Draw cards, or be brave', rules: { deck: 'dare' } },
  { key: 'bluff', mode: 'rules', label: 'Bluff', tagline: 'Play it face down. Lie if you like.', rules: { deck: 'bluff' } },
  { key: 'power', mode: 'rules', label: 'Power Up', tagline: 'One charge. Double trouble.', rules: { deck: 'power' } },
  { key: 'free', mode: 'free', label: 'Just Cards', tagline: 'A real deck. You make the rules.', rules: {} },
];

export const presetRules = (preset) => ({ ...DEFAULT_RULES, ...preset.rules });

/** Accepts a saved preset only if every part is valid today. Returns null for damaged or outdated ones. */
export function readPreset(raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.label !== 'string') return null;
  const label = raw.label.trim().slice(0, 30);
  if (!label || !['rules', 'free'].includes(raw.mode)) return null;
  const { rules, problems } = checkRules(raw.rules ?? {});
  return problems.length ? null : { key: String(raw.key ?? label), mode: raw.mode, label, rules };
}

/** Optional twist chosen before a round. Only ones that change something and don't clash are offered. */
const SURPRISES = [
  { label: 'Sevens swap hands', rules: { sevenSwap: true } },
  { label: 'Zeros pass every hand', rules: { zeroPass: true } },
  { label: 'Jump in with identical cards', rules: { jumpIn: true } },
  { label: 'Stack any draw card on any other', rules: { stacking: 'any' } },
  { label: 'Play identical cards together', rules: { multiPlay: true } },
  { label: 'Draw until you can play', rules: { drawMode: 'until' } },
  { label: 'The last card must be a number', rules: { finishOnAction: false } },
  { label: 'Forgetting “Last card!” costs 4', rules: { lastCardPenalty: 4 } },
];

export function surprisesFor(rules) {
  return SURPRISES.filter(
    (surprise) =>
      Object.entries(surprise.rules).some(([key, value]) => rules[key] !== value) &&
      checkRules({ ...rules, ...surprise.rules }).problems.length === 0,
  );
}
