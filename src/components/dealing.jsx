/**
 * The start of a round, as at a real table: three, two, one, then one card at a time to each player in turn.
 * The server already dealt everything and says when the round opens; this only shows it. Joining halfway through works,
 * because every step is worked out from the time that is left.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { playSound } from '../client/audio.js';
import { arriveFrom, sendBacks } from '../client/motion.js';

const MIN_STEP_MS = 60;
const find = (kind, id) => document.querySelector(`[data-${kind}="${CSS.escape(id)}"]`);

/** Returns null when play is open, { count } during the countdown, or { dealt, cardsOf(id), isLast } while dealing. */
export function useDealing({ intro, players, game, hand, me }) {
  const [now, setNow] = useState(0);
  const shown = useRef(0);

  useLayoutEffect(() => {
    if (!intro) return undefined;
    let timer;
    const step = () => {
      const at = performance.now();
      setNow(at);
      const left = intro.endsAt - at;
      if (left <= 0) return;
      const untilDeal = left - intro.dealMs;
      const wait = untilDeal > 0 ? untilDeal % 1000 || 1000 : Math.max(MIN_STEP_MS, intro.perCard);
      timer = setTimeout(step, Math.min(wait, left) + 1);
    };
    shown.current = 0;
    step();
    return () => clearTimeout(timer);
  }, [intro]);

  const left = intro ? intro.endsAt - now : 0;
  const isOpen = !intro || !game || left <= 0;
  const holders = isOpen ? [] : players.filter((p) => p.cards !== null);
  const first = Math.max(0, holders.findIndex((p) => p.id === game?.turn));
  const order = [...holders.slice(first), ...holders.slice(0, first)].map((p) => p.id);
  const total = holders.reduce((sum, p) => sum + p.cards, 0);
  const count = isOpen ? 0 : Math.min(3, Math.ceil((left - intro.dealMs) / 1000));
  const dealt = isOpen || count > 0 ? 0 : Math.min(total, 1 + Math.floor((intro.dealMs - left) / intro.perCard));

  useEffect(() => {
    if (count > 0) playSound('tick');
  }, [count]);
  useEffect(() => {
    if (!dealt || dealt <= shown.current) return;
    const from = shown.current;
    shown.current = dealt;
    playSound('deal');
    const pile = find('spot', 'pile');
    // Coming back halfway through: cards already on the table don't fly again.
    for (let i = Math.max(from, dealt - order.length); i < dealt; i += 1) {
      const id = order[i % order.length];
      if (id !== me) sendBacks(pile, find('player', id), 1);
      else {
        const card = hand[Math.floor(i / order.length)];
        if (card) arriveFrom(find('card', card.id), pile?.getBoundingClientRect(), { duration: 200 });
      }
    }
  });

  if (isOpen) return null;
  if (count > 0) return { count, dealt: 0, total, cardsOf: () => 0 };
  return { count: 0, dealt, total, cardsOf: (id) => Math.max(0, Math.floor((dealt - order.indexOf(id) + order.length - 1) / order.length)) };
}

/** The status line says the same in words. */
export function Countdown({ count }) {
  return count > 0 ? <div className="countdown" aria-hidden="true"><b key={count}>{count}</b></div> : null;
}
