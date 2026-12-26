/** Cleans text typed by players. React also shows it as plain text, never as HTML. */
const NAME_LENGTH = 16;
const NOTE_LENGTH = 500;

// Control characters, and invisible marks that could hide text or flip the direction of the screen.
const UNSAFE = /[\p{Cc}\p{Cs}\u200B\u200E\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/gu;
const graphemes = new Intl.Segmenter('en', { granularity: 'grapheme' });

/** Cuts by what people see as one character, so an emoji is never split in half. */
const shorten = (value, max) => Array.from(graphemes.segment(value), (part) => part.segment).slice(0, max).join('');

export function cleanName(value) {
  // Stops letters with dozens of stacked accents from covering the rest of the screen.
  const calm = value.normalize('NFC').replace(/(\p{M}{2})\p{M}+/gu, '$1');
  return shorten(calm.replace(UNSAFE, '').replace(/\s+/g, ' ').trim(), NAME_LENGTH).trim();
}

export function cleanNote(value) {
  const lines = value.split(/\r?\n/).map((line) => line.replace(UNSAFE, '').trimEnd());
  return shorten(lines.join('\n').trim(), NOTE_LENGTH);
}

/** One line of typed text, such as a truth or a dare. */
export function cleanLine(value, max) {
  const calm = value.normalize('NFC').replace(/(\p{M}{2})\p{M}+/gu, '$1');
  return shorten(calm.replace(UNSAFE, ' ').replace(/\s+/g, ' ').trim(), max).trim();
}

/** Gives a second "Sam" the name "Sam 2" so the table can tell them apart. */
export function uniqueName(name, taken) {
  const lower = new Set(taken.map((other) => other.toLowerCase()));
  if (!lower.has(name.toLowerCase())) return name;
  let n = 2;
  while (lower.has(`${name} ${n}`.toLowerCase())) n += 1;
  return `${name} ${n}`;
}
