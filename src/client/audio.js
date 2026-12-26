/** Short sounds made by the phone itself, so there is nothing to download and nothing to license. */
import { getPrefs } from './prefs.js';

let context = null;
let delay = 0;

/** Phones only allow sound after a tap, so this is called from the first one. */
export function unlockSound() {
  if (!getPrefs().sound) return;
  const Audio = window.AudioContext ?? window.webkitAudioContext;
  if (!Audio) return;
  context ??= new Audio();
  if (context.state === 'suspended') context.resume().catch(() => {});
}

function note(frequency, start, length, { type = 'triangle', volume = 0.12, slideTo } = {}) {
  const at = context.currentTime + delay + start;
  const tone = context.createOscillator();
  const gain = context.createGain();
  tone.type = type;
  tone.frequency.setValueAtTime(frequency, at);
  if (slideTo) tone.frequency.exponentialRampToValueAtTime(slideTo, at + length);
  gain.gain.setValueAtTime(volume, at);
  gain.gain.exponentialRampToValueAtTime(0.001, at + length);
  tone.connect(gain).connect(context.destination);
  tone.start(at);
  tone.stop(at + length);
}

/** Cards landing one after another. */
const run = (count, frequency) => Array.from({ length: count }, (_, i) => note(frequency + i * 18, i * 0.055, 0.07, { volume: 0.08, slideTo: frequency * 0.7 }));

const SOUNDS = {
  // A card landing: a soft tap for numbers, a double knock for action cards, a chord for power cards.
  number: () => note(320, 0, 0.09, { slideTo: 180 }),
  action: () => [420, 300].forEach((f, i) => note(f, i * 0.07, 0.09, { volume: 0.1, slideTo: f * 0.6 })),
  power: () => [262, 392, 523].forEach((f) => note(f, 0, 0.28, { volume: 0.06, slideTo: f * 1.5 })),
  lift: () => note(260, 0, 0.05, { volume: 0.04, slideTo: 380 }),
  finalLap: () => [523, 523, 784].forEach((f, i) => note(f, i * 0.16, 0.2)),
  tick: () => note(880, 0, 0.05, { type: 'sine', volume: 0.07 }),
  deal: () => note(240, 0, 0.05, { volume: 0.05, slideTo: 170 }),
  late: () => [440, 415, 220].forEach((f, i) => note(f, i * 0.13, 0.16, { type: 'square', volume: 0.04 })),
  fresh: () => run(12, 180),
  draw: () => note(210, 0, 0.08, { volume: 0.07, slideTo: 260 }),
  turn: () => [523, 784].forEach((f, i) => note(f, i * 0.09, 0.16)),
  // One signature for each action card. Draw cards and pick-ups get heavier with the number of cards.
  draw1: () => [300, 220].forEach((f, i) => note(f, i * 0.09, 0.12, { slideTo: f * 0.7 })),
  draw2: () => [330, 262, 196].forEach((f, i) => note(f, i * 0.09, 0.18, { type: 'sawtooth', volume: 0.05, slideTo: f * 0.6 })),
  draw3: () => [392, 311, 233, 110].forEach((f, i) => note(f, i * 0.1, 0.26, { type: 'sawtooth', volume: 0.06, slideTo: f * 0.5 })),
  haul1: () => run(2, 260),
  haul2: () => run(5, 240),
  haul3: () => run(9, 220),
  skip: () => [440, 220].forEach((f, i) => note(f, i * 0.08, 0.07, { type: 'square', volume: 0.04 })),
  skipall: () => [330, 440, 587].forEach((f, i) => note(f, i * 0.06, 0.08, { type: 'square', volume: 0.04 })),
  reverse: () => [[300, 700, 0], [700, 300, 0.17]].forEach(([from, to, at]) => note(from, at, 0.17, { type: 'sine', slideTo: to })),
  wild: () => [523, 659, 784, 988].forEach((f, i) => note(f, i * 0.05, 0.12)),
  color: () => note(494, 0, 0.3, { type: 'sine', slideTo: 740 }),
  wildcolor: () => [740, 554, 415].forEach((f, i) => note(f, i * 0.1, 0.14, { type: 'sine', slideTo: f * 0.7 })),
  flip: () => note(180, 0, 0.35, { type: 'sine', slideTo: 900 }),
  swap: () => [[260, 620], [620, 260]].forEach(([from, to]) => note(from, 0, 0.3, { type: 'sine', volume: 0.08, slideTo: to })),
  rotate: () => [330, 392, 494, 587].forEach((f, i) => note(f, i * 0.08, 0.1, { type: 'sine' })),
  jump: () => note(350, 0, 0.16, { slideTo: 1050 }),
  caught: () => [587, 370].forEach((f, i) => note(f, i * 0.12, 0.2, { type: 'square', volume: 0.04 })),
  bluff: () => [370, 466, 370].forEach((f, i) => note(f, i * 0.1, 0.14)),
  claim: () => [294, 330].forEach((f, i) => note(f, i * 0.14, 0.16, { type: 'sine' })),
  dare: () => [392, 392, 523, 392].forEach((f, i) => note(f, i * 0.09, 0.12)),
  brave: () => [523, 659, 880].forEach((f, i) => note(f, i * 0.08, 0.2)),
  share: () => run(4, 300),
  power: () => note(200, 0, 0.3, { type: 'sawtooth', volume: 0.05, slideTo: 1200 }),
  out: () => note(220, 0, 0.6, { type: 'sawtooth', volume: 0.06, slideTo: 50 }),
  call: () => [659, 880, 1175].forEach((f, i) => note(f, i * 0.07, 0.14)),
  win: () => [523, 659, 784, 1047].forEach((f, i) => note(f, i * 0.11, 0.3)),
  no: () => note(160, 0, 0.12, { type: 'square', volume: 0.04 }),
};

/** `wait` is in seconds. */
export function playSound(name, wait = 0) {
  if (!context || context.state !== 'running' || !getPrefs().sound || document.hidden) return;
  delay = wait;
  SOUNDS[name]();
}

/** Lets the phone's sound hardware sleep while the page is hidden. */
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (!context) return;
    (document.hidden ? context.suspend() : context.resume()).catch(() => {});
  });
}

export function buzz(pattern) {
  if (getPrefs().vibrate && !document.hidden) navigator.vibrate?.(pattern);
}
