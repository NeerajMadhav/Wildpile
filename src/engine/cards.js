/**
 * What cards exist and what is in each deck (plan section 1.6).
 * A face is { c: colour or null for wild, k: kind, n?: number shown or cards to draw }, plus for some decks:
 * m: masked, played face down with a claim (Bluff). x: second colour or true, a stronger way to play it (Power Up).
 * r: recharges your power (Power Up).
 * Find it by: deck contents, card kinds, matching, identical cards.
 */
export const COLORS = ['coral', 'teal', 'violet', 'amber'];

const face = (c, k, n) => (n === undefined ? { c, k } : { c, k, n });
const repeat = (count, make) => Array.from({ length: count }, make);

/** One 0, two each of 1-9, then the extras, for each of the four colours. */
function coloured(extras) {
  return COLORS.flatMap((c) => [
    face(c, 'num', 0),
    ...repeat(9, (_, i) => [face(c, 'num', i + 1), face(c, 'num', i + 1)]).flat(),
    ...extras.flatMap(([count, k, n]) => repeat(count, () => face(c, k, n))),
  ]);
}
const wilds = (...groups) => groups.flatMap(([count, k, n]) => repeat(count, () => face(null, k, n)));

const classic = () => [
  ...coloured([[2, 'skip'], [2, 'reverse'], [2, 'draw', 2]]),
  ...wilds([4, 'wild'], [4, 'wilddraw', 4]),
];

/** Power Up: one plain and one two-coloured card of each number, and of each action. Odd numbers up to 7 recharge. */
const otherColour = (c, n) => COLORS[(COLORS.indexOf(c) + 1 + (n % 3)) % 4];
const power = () => [
  ...COLORS.flatMap((c) => [
    face(c, 'num', 0),
    ...repeat(9, (_, i) => [{ ...face(c, 'num', i + 1), ...([1, 3, 5, 7].includes(i + 1) && { r: true }) }, { ...face(c, 'num', i + 1), x: otherColour(c, i) }]).flat(),
    ...[['skip'], ['reverse'], ['draw', 2]].flatMap(([k, n], i) => [face(c, k, n), { ...face(c, k, n), x: otherColour(c, i) }]),
  ]),
  ...repeat(4, () => ({ ...face(null, 'wild'), x: true })),
  ...repeat(4, () => ({ ...face(null, 'wilddraw', 4), x: true })),
  ...wilds([2, 'wildpower']),
];

/** Bluff: every number once open and once masked. All action cards are masked, only the plain wild is open. */
const masked = (f) => ({ ...f, m: true });
const bluff = () => [
  ...COLORS.flatMap((c) => repeat(10, (_, n) => [face(c, 'num', n), masked(face(c, 'num', n))]).flat()),
  ...COLORS.flatMap((c) => [['skip'], ['reverse'], ['draw', 2]].flatMap(([k, n]) => repeat(2, () => masked(face(c, k, n))))),
  ...wilds([4, 'wild']),
  ...repeat(4, () => masked(face(null, 'wilddraw', 4))),
];

/** Each deck gives its light faces, and dark faces if it is two-sided. */
export const DECKS = {
  classic: { label: 'Classic', light: classic },
  brutal: {
    label: 'Brutal',
    light: () => [
      ...coloured([[2, 'skip'], [2, 'reverse'], [2, 'draw', 2], [2, 'draw', 4], [2, 'skipall']]),
      ...wilds([4, 'wild'], [4, 'wilddraw', 4], [4, 'wilddraw', 6], [4, 'wilddraw', 10]),
    ],
  },
  teams: {
    label: 'Team Up',
    light: () => [...coloured([[2, 'skip'], [2, 'reverse'], [2, 'draw', 2], [2, 'trade']]), ...wilds([4, 'wild'], [4, 'wilddraw', 4], [4, 'wildmate'])],
  },
  dare: {
    label: 'Truth or Dare',
    light: () => [...coloured([[2, 'skip'], [2, 'reverse'], [2, 'dare', 2]]), ...wilds([4, 'wild'], [4, 'wilddare', 4])],
  },
  bluff: { label: 'Bluff', light: bluff },
  power: { label: 'Power Up', light: power },
  twosided: {
    label: 'Two-Sided',
    light: () => [
      ...coloured([[2, 'draw', 1], [2, 'skip'], [2, 'reverse'], [1, 'flip']]),
      ...wilds([4, 'wild'], [4, 'wilddraw', 2]),
    ],
    dark: () => [
      ...coloured([[2, 'draw', 5], [2, 'skipall'], [2, 'reverse'], [1, 'flip']]),
      ...wilds([4, 'wild'], [4, 'wildcolor']),
    ],
  },
};

export const KINDS = ['num', 'skip', 'skipall', 'reverse', 'trade', 'draw', 'dare', 'flip', 'wild', 'wildmate', 'wildpower', 'wilddraw', 'wilddare', 'wildcolor'];

export const isWild = (f) => f.c === null;
export const isDraw = (f) => f.k === 'draw' || f.k === 'wilddraw';
export const sameFace = (a, b) => a.c === b.c && a.k === b.k && a.n === b.n;

/** Everything a masked card may be passed off as: one of each masked card in the deck. */
export const CLAIMS = bluff().filter((f) => f.m).map(({ m, ...f }) => f).filter((f, i, all) => all.findIndex((other) => sameFace(other, f)) === i);

/** Can `f` go on `top` when `color` is the active colour? */
export const matches = (f, top, color) => isWild(f) || f.c === color || (!isWild(top) && f.k === top.k && f.n === top.n);
