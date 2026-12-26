/** Turns cards and game events into plain words, for the status line and screen readers. Big moments are in moments.js. */
export const COLOR_NAMES = { coral: 'Coral', teal: 'Teal', violet: 'Violet', amber: 'Amber' };

const KIND_NAMES = {
  skip: 'skip', skipall: 'skip everyone', reverse: 'reverse', flip: 'flip', wild: 'Wild', wildcolor: 'Wild, draw until colour',
  trade: 'trade', wildmate: 'Wild, partner plays next', wildpower: 'Wild, power for me',
};

export function cardName(card) {
  const extra = [card.x && (card.c ? `with a ${COLOR_NAMES[card.x]?.toLowerCase()} power side` : 'with a power side'), card.r && 'recharges your power', card.m && 'masked'].filter(Boolean).join(', ');
  return extra ? `${plainName(card)}, ${extra}` : plainName(card);
}

/** The name without what a deck adds to it. */
export function plainName(card) {
  const color = card.c ? `${COLOR_NAMES[card.c]} ` : '';
  if (card.k === 'num') return `${color}${card.n}`;
  if (card.k === 'draw') return `${color}+${card.n}`;
  if (card.k === 'wilddraw') return `Wild +${card.n}`;
  if (card.k === 'dare') return `${color}dare`;
  if (card.k === 'wilddare') return 'Wild dare';
  return `${color}${KIND_NAMES[card.k]}`;
}

const cards = (n) => `${n} ${n === 1 ? 'card' : 'cards'}`;

/** `who(id)` gives a name, or "You". Returns null for events that need no words. */
export function describe(event, who) {
  const name = event.player && who(event.player);
  const target = event.target && who(event.target, true);
  switch (event.type) {
    case 'play': return `${name} ${event.jumped ? 'jumped in with' : 'played'} ${event.cards.map(plainName).join(' and ')}${event.powered ? ' with power' : ''}`;
    case 'claim': return `${name} played a card face down: “${plainName(event.face)}”`;
    case 'accuse': return event.won ? `${name} caught ${target} lying: ${cards(event.count)}` : `${name} doubted ${target}, but it was true: ${cards(event.count)}`;
    case 'prompt': return `${name} chose a ${event.prompt}: ${event.text}`;
    case 'dareDone': return `${name} did it`;
    case 'dareFailed': return `${name} didn’t do it`;
    case 'share': return `${name} gave ${target} ${cards(event.count)} to keep going`;
    case 'trade': return `${name} traded a card with ${target}`;
    case 'rain': return `Everyone but ${who(event.player, true)} drew ${cards(event.count)}`;
    case 'aimed': return `${name} aimed at ${target}: ${cards(event.count)}`;
    case 'recharge': return event.drains ? `${name} took all the power` : name ? `${name} recharged` : 'Everyone’s power is back';
    case 'draw': return event.count ? `${name} drew ${cards(event.count)}` : `${name} passed, no cards left`;
    case 'penalty': return `${name} took ${cards(event.count)}`;
    case 'color': return name ? `${name} chose ${COLOR_NAMES[event.color]}` : `The colour is now ${COLOR_NAMES[event.color]}`;
    case 'flip': return 'The table flipped';
    case 'swap': return `${name} swapped hands with ${target}`;
    case 'rotate': return 'Everyone passed their hand along';
    case 'call': return `${name} called “Last card!”`;
    case 'caught': return `${who(event.by)} caught ${who(event.player, true)}: ${cards(event.count)}`;
    case 'challenge': return event.won ? `${name} called the bluff. ${who(event.target)} drew ${cards(event.count)}` : `${name} challenged and lost`;
    case 'out': return event.missed ? `${name} missed ${event.missed} turns in a row and ${name === 'You' ? 'are' : 'is'} out this round` : `${name} got knocked out`;
    case 'finish': return `${name} finished`;
    case 'late': return `${name} ran out of time: ${cards(event.count)}`;
    case 'dealtIn': return `${name} joined with ${cards(event.count)}`;
    case 'finalLap': return `Final lap: ${event.count} turns left, then the smallest hand wins`;
    case 'freshDeck': return 'The draw pile ran out, so a fresh deck joined';
    case 'voteStarted': return `${name} ${name === 'You' ? 'want' : 'wants'} to join`;
    case 'voteEnded': return event.choice === 'restart' ? 'The table voted to start over' : 'The table plays on';
    case 'left': return `${name} left the round`;
    case 'timeout': return `Time ran out for ${who(event.player, true)}`;
    case 'joined': return `${name} joined`;
    case 'returned': return `${name} came back`;
    case 'away': return `${name} lost connection`;
    case 'leader': return `${name} now ${name === 'You' ? 'lead' : 'leads'} the room`;
    case 'rulesNext': return 'New rules are ready for the next round';
    case 'takeBack': return `${name} took a card back`;
    case 'give': return `${name} gave ${target} a card`;
    case 'reveal': return `${name} showed ${event.cards.map(cardName).join(', ')}`;
    case 'reshuffle': return `${name} shuffled the discards back in`;
    case 'undo': return `${name} undid a move`;
    case 'request': return event.kind === 'swap' ? `${name} asked to swap hands with ${target}` : `${name} asked to undo the last move`;
    case 'answered': return event.yes ? 'The table agreed' : 'The request was turned down';
    case 'marker': return event.on ? 'The turn marker is on' : 'The turn marker is off';
    case 'stopped': return 'The round was stopped';
    default: return null;
  }
}

/** Shown once per card type, the first time it is played in front of this player. */
export const HINTS = {
  skip: 'Skip: the next player misses a turn.', skipall: 'Skip everyone: whoever played it goes again.', reverse: 'Reverse: turns now go the other way.',
  draw: 'Draw card: the next player takes that many cards.', wild: 'Wild: goes on anything, and its player picks the colour.',
  wilddraw: 'Wild draw: pick a colour, and the next player takes the cards.', flip: 'Flip: every card turns over to its other side.',
  wildcolor: 'The next player draws until they find the chosen colour.',
  // Dare cards need none: the choice appears on the table right away, and a hint would cover it.
  trade: 'Trade: partners swap one card.', wildmate: 'Wild partner: pick a colour, and their partner plays next.', wildpower: 'Wild power: its player recharges and everyone else runs out.',
};
