/**
 * Decides which big moment a group of game events deserves, who it hits, and how strong it is.
 * Entry point: momentOf(batch, who). Pure, so every card's moment can be tested without a screen.
 * How each `kind` looks is in components/moments.jsx, how it sounds in audio.js.
 */
import { COLOR_NAMES, plainName } from './words.js';

const LINES = {
  haul: [['Ouch!', 'Come to me!'], ['So many cards!', 'Down it all comes!'], ['Card avalanche!', 'Need a bigger hand!']],
  dig: ['Still digging…', 'Not that one either'],
  skip: ['Skipped!', 'Not today!', 'Next!'],
  reverse: ['Reverse!', 'Back it goes!', 'U-turn!'],
  wild: ['Wild!', 'Anything goes!'],
  out: ['Knocked out!', 'Gone but not forgotten'],
  gone: ['Fell asleep!', 'Anybody there?'],
  caught: ['Caught!', 'Nice try!', 'Forgot something?'],
  bluff: ['Bluff called!', 'Busted!'],
  honest: ['Not a bluff!', 'Brave, but wrong'],
  flip: ['Flip!', 'Other side!'],
  swap: ['Hands swapped!', 'Yoink!'],
  claim: ['Trust me!', 'Would I lie?', 'Honest!'],
  liar: ['Liar!', 'Busted!', 'Nice try!'],
  truthful: ['It was true!', 'Honest all along!'],
  dared: ['Dare you!', 'Feeling brave?', 'Truth or dare?'],
  brave: ['Respect!', 'Legend!', 'Nailed it!'],
  chicken: ['Not quite!', 'So close!'],
  late: ['Too slow!', 'Time’s up!', 'Wakey wakey!'],
};
/** 1 is a nudge, 2 is a hit, 3 shakes the table. */
const strength = (count) => (count >= 8 ? 3 : count >= 4 ? 2 : 1);
const cards = (n) => `${n} ${n === 1 ? 'card' : 'cards'}`;

/** Players between the one who played and the one whose turn it is now. */
function passedOver(mover, { players, game }) {
  const seats = players.filter((p) => p.status === 'active' || p.id === mover);
  const start = seats.findIndex((p) => p.id === mover);
  const found = [];
  for (let i = 1; i <= seats.length; i += 1) {
    const { id } = seats[(((start + i * game.direction) % seats.length) + seats.length) % seats.length];
    if (id === game.turn) break;
    if (id !== mover) found.push(id);
  }
  return found;
}

function momentOfPlay(event, { before, after }, who, line) {
  const face = event.cards.at(-1);
  const { game } = after;
  const tone = face.c ?? 'wild';
  const by = event.player;
  const isChoosing = game.phase === 'color';
  const next = isChoosing || game.turn === by ? [] : [game.turn];
  if (event.powered && (face.k === 'draw' || face.k.startsWith('wild'))) return null; // What the power did gets the moment.
  switch (face.k) {
    case 'dare':
    case 'wilddare': return { kind: 'dare', tone, title: line(LINES.dared), line: next.length ? `${who(next[0])} ${who(next[0]) === 'You' ? 'choose' : 'chooses'}` : null, tier: face.n > 2 ? 2 : 1, by, hit: next };
    case 'trade': return { kind: 'swap', tone, title: 'Trade!', line: 'Partners swap a card', by, hit: [] };
    case 'wildmate': return { kind: 'jump', tone, title: 'Over to you, partner!', line: null, by, hit: [] };
    case 'draw':
    case 'wilddraw': {
      const total = game.penalty?.total || face.n * event.cards.length;
      const isStacked = Boolean(before.game?.penalty);
      const aim = next.length && game.penalty ? `${isStacked ? 'Stacked on' : 'Coming for'} ${who(next[0], true)}!` : isStacked ? 'Stacked!' : null;
      return { kind: 'draw', tone, title: `+${total}`, line: event.jumped ? 'Jumped in!' : aim, count: total, tier: strength(total), by, hit: game.penalty ? next : [] };
    }
    case 'skip': {
      const hit = isChoosing ? [] : passedOver(by, after);
      return { kind: 'skip', tone, title: line(LINES.skip), line: hit.length ? `${hit.map((id, i) => who(id, i > 0)).join(' and ')} ${hit.length === 1 && who(hit[0]) !== 'You' ? 'misses' : 'miss'} a turn` : null, by, hit };
    }
    case 'skipall': return { kind: 'skipall', tone, title: 'Everyone skipped!', line: `${who(by)} ${who(by) === 'You' ? 'go' : 'goes'} again`, by, hit: after.players.filter((p) => p.status === 'active' && p.id !== by).map((p) => p.id) };
    case 'reverse': return { kind: 'reverse', tone, title: line(LINES.reverse), line: null, by, hit: [] };
    case 'wild': return { kind: 'wild', tone, title: line(LINES.wild), line: null, by, hit: [] };
    case 'wildcolor': return { kind: 'wildcolor', tone, title: 'Colour hunt!', line: 'Draw until it matches', tier: 2, by, hit: next };
    default: return event.jumped ? { kind: 'jump', tone, title: 'Jumped in!', line: `${who(by)} ${who(by) === 'You' ? 'were' : 'was'} quicker`, by, hit: [] } : null;
  }
}

function momentOfEvent(event, batch, who) {
  const { after } = batch;
  const line = (list) => list[(after.game.moves ?? 0) % list.length];
  const name = event.player && who(event.player);
  switch (event.type) {
    case 'play': return momentOfPlay(event, batch, who, line);
    case 'color': {
      const { penalty, turn } = after.game;
      const threat = penalty && (penalty.untilColor ? `${who(turn)} must find it` : `+${penalty.total} for ${who(turn, true)}!`);
      return { kind: 'color', tone: event.color, title: `${COLOR_NAMES[event.color]}!`, line: threat || null, tier: penalty ? 2 : 1, by: event.player, hit: penalty ? [turn] : [] };
    }
    case 'penalty':
      if (event.count < 2) return null;
      return { kind: 'haul', tone: 'coral', title: line(LINES.haul[strength(event.count) - 1]), line: `${name} took ${cards(event.count)}`, count: event.count, tier: strength(event.count), hit: [event.player] };
    case 'draw':
      if (event.count < 3) return null;
      return { kind: 'haul', tone: 'teal', title: line(LINES.dig), line: `${name} drew ${cards(event.count)}`, count: event.count, tier: strength(event.count), hit: [event.player] };
    case 'flip': return { kind: 'flip', tone: 'violet', title: line(LINES.flip), line: null, tier: 2, hit: [] };
    case 'swap': return { kind: 'swap', tone: 'teal', title: line(LINES.swap), line: `${name} and ${who(event.target, true)}`, by: event.player, hit: event.target ? [event.target] : [] };
    case 'rotate': return { kind: 'rotate', tone: 'teal', title: 'Pass it on!', line: 'Every hand moves along', hit: [] };
    case 'call': return { kind: 'call', tone: 'amber', title: 'Last card!', line: `Stop ${who(event.player, true) === 'you' ? 'me if you can' : who(event.player, true)}!`, by: event.player, hit: [] };
    case 'caught': return { kind: 'caught', tone: 'coral', title: line(LINES.caught), line: `${name} forgot to call it`, by: event.by, hit: [event.player] };
    case 'challenge': return { kind: 'bluff', tone: 'violet', title: line(event.won ? LINES.bluff : LINES.honest), line: null, by: event.won ? event.player : event.target, hit: [event.won ? event.target : event.player] };
    case 'late': return { kind: 'late', tone: 'amber', title: line(LINES.late), line: `${name} ${name === 'You' ? 'take' : 'takes'} ${cards(event.count)}`, hit: [event.player] };
    case 'claim': return { kind: 'claim', tone: event.face.c ?? 'wild', title: line(LINES.claim), line: `${name} ${name === 'You' ? 'say' : 'says'} “${plainName(event.face)}”`, by: event.player, hit: [] };
    case 'accuse': return { kind: 'bluff', tone: event.won ? 'coral' : 'teal', title: line(event.won ? LINES.liar : LINES.truthful), line: event.won ? `${who(event.target)} got caught by ${who(event.player, true)}` : `${name} ${name === 'You' ? 'draw' : 'draws'} ${cards(event.count)}`, tier: 2, by: event.won ? event.player : event.target, hit: [event.won ? event.target : event.player] };
    case 'dareDone': return { kind: 'brave', tone: 'teal', title: line(LINES.brave), line: `${name} did it`, by: event.player, hit: [] };
    case 'dareFailed': return { kind: 'late', tone: 'coral', title: line(LINES.chicken), line: `${name} ${name === 'You' ? 'draw' : 'draws'} instead`, hit: [event.player] };
    case 'share': return { kind: 'share', tone: 'teal', title: 'Partner to the rescue!', line: `${name} gave ${who(event.target, true)} ${cards(event.count)}`, by: event.player, hit: [] };
    case 'rain': return { kind: 'haul', tone: 'violet', title: 'Cards for everyone!', line: `All but ${who(event.player, true)} drew ${cards(event.count)}`, count: event.count * event.targets.length, tier: 2, by: event.player, hit: event.targets };
    case 'aimed': return { kind: 'haul', tone: 'coral', title: 'Direct hit!', line: `${who(event.target)} took ${cards(event.count)}`, count: event.count, tier: 2, by: event.player, hit: [event.target] };
    case 'recharge': return event.drains || !event.player ? { kind: 'power', tone: 'amber', title: event.drains ? 'Power grab!' : 'All charged up!', line: event.drains ? `Only ${who(event.player, true)} can use it now` : 'Everyone’s power is back', tier: event.drains ? 2 : 1, by: event.player, hit: [] } : null;
    case 'finalLap': return { kind: 'finalLap', tone: 'amber', title: 'Final lap!', line: `${event.count} turns left. Smallest hand wins`, tier: 2, hit: [] };
    case 'freshDeck': return { kind: 'fresh', tone: 'teal', title: 'Fresh deck!', line: 'The draw pile is full again', hit: [] };
    case 'out': return { kind: 'out', tone: 'coral', title: line(event.missed ? LINES.gone : LINES.out), line: event.missed ? `${name} missed ${event.missed} turns in a row` : name, tier: event.missed ? 2 : 3, hit: [event.player] };
    default: return null;
  }
}

/** When several things happen at once, the later of these wins, so a knock-out is never hidden by its penalty. */
const RANK = ['jump', 'claim', 'late', 'power', 'brave', 'fresh', 'color', 'reverse', 'skip', 'wild', 'haul', 'skipall', 'wildcolor', 'draw', 'dare', 'share', 'rotate', 'swap', 'flip', 'call', 'bluff', 'caught', 'out', 'finalLap'];

/** `who(id, isInside)` gives a name or "You". Returns null when nothing deserves a big moment. */
export function momentOf(batch, who) {
  if (!batch.after.game || batch.after.room?.phase !== 'playing') return null;
  return batch.events
    .map((event) => momentOfEvent(event, batch, who))
    .filter(Boolean)
    .reduce((best, moment) => (best && RANK.indexOf(best.kind) > RANK.indexOf(moment.kind) ? best : moment), null);
}
