/**
 * What every card does and which rules apply, in simple words, for the rules THIS room plays with.
 * Entry points: cardClass, explainCard, cardsInPlay, rulesInWords. Pure, so the words can be tested against the rules.
 */
import { DECKS } from '../engine/cards.js';
import { RULES } from '../engine/rules.js';
import { COLOR_NAMES } from './words.js';

/** Number cards are calm, action cards change turns, power cards go on anything. Also drives sound, vibration and looks. */
export const cardClass = (card) => (card.k === 'num' ? 'number' : card.c === null || card.k.startsWith('wild') ? 'power' : 'action');
export const CLASS_NAMES = { number: 'Number card', action: 'Action card', power: 'Power card' };

const plural = (n) => `${n} ${n === 1 ? 'card' : 'cards'}`;
const STACKING = {
  same: (n) => `They can pass it on with another +${n}.`,
  higher: (n) => `They can pass it on with a +${n} or bigger.`,
  any: () => 'They can pass it on with any draw card.',
};

/** What playing it with the power charge does instead. */
const POWERED = { draw: 'everyone else draws 1 card and nobody is skipped', skip: 'everyone is skipped and you go again', reverse: 'turns go back and the first player that way is skipped', wild: 'everyone else draws 2 cards', wilddraw: 'you choose who draws the 4 cards' };

function extras(card) {
  return [
    card.x && (card.k === 'num' ? `With power, it also goes on ${COLOR_NAMES[card.x].toLowerCase()}.` : `With power, ${POWERED[card.k]}.${card.c ? ` It also goes on ${COLOR_NAMES[card.x].toLowerCase()} then.` : ''}`),
    card.r && 'Playing it recharges your power.',
    card.m && 'Masked: you play it face down and say what it is. You may lie, so it can go on anything until someone doubts you.',
  ].filter(Boolean);
}

function whatItDoes(card, rules) {
  const after = rules.penaltySkips ? ' and misses a turn' : ', then plays';
  const stack = STACKING[rules.stacking]?.(card.n);
  switch (card.k) {
    case 'num':
      if (card.n === 7 && rules.sevenSwap) return ['Swap your whole hand with a player you choose.'];
      if (card.n === 0 && rules.zeroPass) return ['Everyone passes their hand to the next player.'];
      return ['No special effect.'];
    case 'skip': return ['The next player misses a turn.'];
    case 'skipall': return ['Everyone else misses a turn, so you play again.'];
    case 'reverse': return ['Turns go the other way round.', 'With two players, it works like a skip.'];
    case 'draw': return [`The next player draws ${plural(card.n)}${after}.`, stack];
    case 'flip': return ['Every card in the game turns over to its other side.'];
    case 'wild': return ['You choose the colour that comes next.'];
    case 'wilddraw': return [`You choose the colour. The next player draws ${plural(card.n)}${after}.`, stack, rules.wildDraw === 'challenge' && 'Playing it while you hold the current colour is a bluff. Get caught and you draw instead.'];
    case 'dare': return [`The next player chooses: a truth or dare, or ${plural(card.n)}. Doing it costs nothing and they still play.`];
    case 'wilddare': return [`You choose the colour. The next player does a truth or dare, or draws ${plural(card.n)}.`];
    case 'trade': return ['You give your partner a card you choose, and get a random one back.'];
    case 'wildmate': return ['You choose the colour, and your partner plays next.'];
    case 'wildpower': return ['You choose the colour. Your power comes back, and everyone else loses theirs.'];
    case 'wildcolor': return ['You choose a colour. The next player draws until they find it.'];
    default: return [];
  }
}

const SYMBOLS = { skip: 'skip', skipall: 'skip everyone', reverse: 'reverse', flip: 'flip', dare: 'dare', trade: 'trade' };
export function whereItGoes(card) {
  if (card.c === null || card.k.startsWith('wild')) return 'Goes on any card.';
  const same = card.k === 'num' ? card.n : card.k === 'draw' ? `+${card.n}` : SYMBOLS[card.k];
  return `Goes on ${COLOR_NAMES[card.c].toLowerCase()}, or on any ${same}.`;
}

/** Sentences for one card: what it does first, then where it goes. */
export function explainCard(card, { rules, mode }) {
  if (mode === 'free') return [...whatItDoes(card, rules).slice(0, 1), 'That’s the usual meaning. In Just Cards, your group decides.'];
  return [...whatItDoes(card, rules), ...extras(card), whereItGoes(card)].filter(Boolean);
}

/** How this style differs from the game everybody knows, in a few short lines. Empty for Classic. */
export function howItWorks({ rules, mode }) {
  if (mode === 'free') return [];
  const offer = { both: 'a truth or a dare', truth: 'a truth', dare: 'a dare' }[rules.dares];
  return [
    ...(rules.teams ? ['Your partner sits across from you. You win together, once you are both out of cards.', 'Run out first and you take half of your partner’s cards, so help each other.'] : []),
    ...({
      dare: [`Hit by a dare card? Do ${offer}, or draw the cards.`, 'Whoever played the card says if you did it. Do it, and you still get your turn.'],
      bluff: ['Masked cards are played face down. Say what it is, true or not.', `Anyone can call “Liar!”. Whoever is wrong draws ${plural(rules.liePenalty)}, and a liar takes the card back.`],
      power: ['Everyone has one power charge. Spend it to play a card’s second colour or a stronger action.', 'Get it back with a card that shows a lightning bolt, or once everyone has used theirs.'],
      twosided: ['Every card has two sides. A flip card turns the whole table over.'],
    }[rules.deck] ?? []),
  ];
}

/** One example of every kind in the deck, grouped by class: [[class, cards]]. */
export function cardsInPlay({ rules, mode, removedKinds = [] }) {
  const deck = DECKS[rules.deck];
  const seen = new Map();
  for (const [side, faces] of [['light', deck.light()], ['dark', deck.dark?.() ?? []]]) {
    for (const face of faces) {
      if (mode === 'free' && removedKinds.includes(face.k)) continue;
      // Ordinary numbers share one entry; a 7 or 0 with its own effect gets another.
      const isSpecial = face.k === 'num' && ((face.n === 7 && rules.sevenSwap) || (face.n === 0 && rules.zeroPass));
      const look = `${face.x ? 'x' : ''}${face.r ? 'r' : ''}${face.m ? 'm' : ''}`;
      const key = `${face.k === 'num' ? `num${isSpecial ? face.n : ''}` : `${face.k}${face.n ?? ''}`}${look}`;
      if (!seen.has(key)) seen.set(key, { ...face, n: face.k === 'num' && !isSpecial ? 5 : face.n, side });
    }
  }
  // Different colours next to each other are easier to tell apart than ten coral cards.
  const colors = Object.keys(COLOR_NAMES);
  const cards = [...seen.values()].map((card, i) => (card.c ? { ...card, c: colors[i % 4], ...(card.x && { x: colors[(i + 1) % 4] }) } : card));
  return ['number', 'action', 'power'].map((name) => [name, cards.filter((card) => cardClass(card) === name)]).filter(([, list]) => list.length);
}

/** Every rule of this room as [label, value], without the ones that change nothing here. */
export function rulesInWords({ rules, mode }) {
  if (mode === 'free') return [['Starting cards', String(rules.startingCards)]];
  const isPointless = {
    timeoutPenalty: rules.turnSeconds === 0, maxPenalty: rules.stacking === 'off', targetScore: rules.ending !== 'points', actionPoints: rules.ending !== 'points',
    dares: rules.deck !== 'dare', liePenalty: rules.deck !== 'bluff', wildPoints: rules.ending !== 'points', catchUntil: rules.lastCardPenalty === 0,
  };
  return RULES.filter((rule) => !isPointless[rule.key]).map((rule) => {
    const value = rules[rule.key];
    if (rule.type === 'toggle') return [rule.label, value ? 'Yes' : 'No'];
    if (rule.type === 'choice') return [rule.label, rule.options.find(([option]) => option === value)?.[1] ?? String(value)];
    return [rule.label, value === 0 && rule.zeroLabel ? rule.zeroLabel : String(value)];
  });
}
