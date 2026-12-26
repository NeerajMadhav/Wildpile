/** Turns game events into movement, sound, vibration and first-time hints. Changes nothing in the game. */
import { buzz, playSound } from './audio.js';
import { cardClass } from './guide.js';
import { arriveFrom, glideHand, landingDelay, putDown, sendBacks, shake, takeIn, turnOver } from './motion.js';
import { getPrefs, setPrefs } from './prefs.js';
import { HINTS } from './words.js';

const find = (kind, id) => document.querySelector(`[data-${kind}="${CSS.escape(id)}"]`);
const MAX_MOVING = 12;

/** How a played card feels in the hand: a tick for numbers, a double tap for actions, a long rumble for power cards. */
export const BUZZ = { number: [12], action: [25, 40, 25], power: [40, 30, 110] };

/**
 * Which sounds and vibration a group of events gets, as { sounds: [[name, wait]], buzz }. Pure, so it can be tested.
 * Being hit is felt strongest; other people's number cards aren't felt at all.
 */
export function feelOf({ events, me, moment, isMyTurnNow }) {
  const has = (type) => events.some((e) => e.type === type);
  const play = events.findLast((e) => e.type === 'play');
  const landed = play && cardClass(play.cards.at(-1));
  const sounds = [];
  if (has('end')) sounds.push(['win', 0]);
  else if (moment) {
    // The card lands first, then its own signature follows.
    if (landed) sounds.push([landed, 0]);
    sounds.push([['draw', 'haul'].includes(moment.kind) ? `${moment.kind}${moment.tier}` : moment.kind, landed ? 0.08 : 0]);
  } else if (landed) sounds.push([landed, 0]);
  else if (has('draw') || has('penalty') || has('dealtIn')) sounds.push(['draw', 0]);
  if (isMyTurnNow) sounds.push(['turn', moment ? 0.5 : sounds.length ? 0.14 : 0]);

  let buzz = null;
  if (moment?.hit.includes(me)) buzz = Array(moment.tier ?? 1).fill([70, 40]).flat();
  else if (landed && (landed !== 'number' || play.player === me)) buzz = BUZZ[landed];
  else if (isMyTurnNow) buzz = [40];
  return { sounds, buzz };
}

function showHint(events, toast) {
  const { hints, seenKinds } = getPrefs();
  const kind = events.find((e) => e.type === 'play')?.cards.at(-1).k;
  if (!hints || !HINTS[kind] || seenKinds.includes(kind)) return;
  setPrefs({ seenKinds: [...seenKinds, kind] });
  toast(HINTS[kind]);
}

/** What follows a played card waits until it has landed. */
export const waitFor = (events) => (events.some((e) => e.type === 'play') ? landingDelay() : 0);

/** Called before React redraws, so the old positions can still be measured. */
export function runEffects({ events, before, after }, toast, moment) {
  if (!after.game || events[0]?.type === 'react') return;
  const { me } = after;
  // A new round has its own opening; see components/dealing.jsx.
  if (after.intro && events.some((e) => e.type === 'deal')) return;
  const isPlaying = after.room.phase === 'playing';
  const isMyTurnNow = isPlaying && after.game.turn === me && (before.game?.turn !== me || events.some((e) => e.type === 'deal'));
  const feel = feelOf({ events, me, moment, isMyTurnNow });
  const landing = waitFor(events);
  feel.sounds.forEach(([name, wait]) => playSound(name, wait + landing / 1000));
  if (feel.buzz) setTimeout(buzz, landing, feel.buzz);
  if (events.some((e) => e.type === 'freshDeck')) toast('The draw pile ran out, so a fresh deck joined.');
  showHint(events, toast);
  if (document.hidden) return;

  // Only the last card played is animated; when moves pile up, the table simply catches up.
  const play = events.findLast((e) => e.type === 'play');
  const from = play && (find('card', play.cards.at(-1).id) ?? find('player', play.player))?.getBoundingClientRect();
  const pile = find('spot', 'pile');
  const held = new Set(before.hand.map((card) => card.id));
  const swap = events.find((e) => e.type === 'swap' && [e.player, e.target].includes(me));
  const glide = glideHand();
  const rival = swap && find('player', swap.player === me ? swap.target : swap.player);

  requestAnimationFrame(() => {
    if (moment?.kind !== 'flip') glide();
    if (moment?.kind === 'flip') document.querySelectorAll('.middle, .hand-track').forEach(turnOver);
    else if (moment?.tier >= 2) setTimeout(shake, landing, document.querySelector('.middle'), moment.tier);
    if (from) putDown(find('spot', 'discard')?.lastElementChild, from, { tilt: play.player === me ? 0 : -25 });
    for (const event of events) {
      const drawers = event.type === 'rain' ? event.targets : event.type === 'aimed' ? [event.target] : [];
      drawers.filter((id) => id !== me).forEach((id) => sendBacks(pile, find('player', id), event.count, landing));
      if (['draw', 'penalty', 'caught', 'late', 'dealtIn'].includes(event.type) && event.player !== me) sendBacks(pile, find('player', event.player), event.count, landing);
    }
    const source = (rival ?? pile)?.getBoundingClientRect();
    after.hand.filter((card) => !held.has(card.id)).slice(0, MAX_MOVING).forEach((card, i) => {
      if (rival) arriveFrom(find('card', card.id), source, { duration: 260 + i * 40 });
      else takeIn(find('card', card.id), source, landing + i * 110);
    });
  });
}
