/**
 * Card movement. Only moves and fades, which phones draw cheaply, and always outside React.
 * The real table is already correct before anything moves, so skipping an animation is always safe.
 */
import { getPrefs, setPrefs } from './prefs.js';

const MAX_FLYING = 5;
const SLOW_FRAME_MS = 34;
let flying = 0;
let slowRuns = 0;

export const isCalm = () => getPrefs().lite || matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Turns on the lighter mode after several slow animations in a row, once. The player can undo it. */
function watchSpeed(duration) {
  if (getPrefs().liteAsked) return;
  const start = performance.now();
  let frames = 0;
  const count = () => {
    frames += 1;
    const passed = performance.now() - start;
    if (passed < duration) return void requestAnimationFrame(count);
    slowRuns = !document.hidden && passed / frames > SLOW_FRAME_MS ? slowRuns + 1 : 0;
    if (slowRuns >= 5) setPrefs({ lite: true, liteAsked: true });
    return undefined;
  };
  requestAnimationFrame(count);
}

const middle = (rect) => ({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });

/** How long a played card takes to reach the pile. Its sound, its moment and the next turn all wait for this. */
export const LAND_MS = 430;
export const landingDelay = () => (isCalm() || document.hidden ? 0 : LAND_MS);

/**
 * Puts a card down the way a hand does: pick it up, carry it over, hold it there for half a beat, then let it drop.
 * The element is already in its final place.
 */
export function putDown(element, from, { tilt = 0 } = {}) {
  if (!element || !from || isCalm() || document.hidden) return;
  const start = middle(from);
  const end = middle(element.getBoundingClientRect());
  const x = start.x - end.x;
  const y = start.y - end.y;
  const scale = Math.min(1.2, Math.max(0.35, from.width / element.offsetWidth));
  const duration = LAND_MS + 90;
  watchSpeed(duration);
  element.animate(
    [
      { transform: `translate(${x}px, ${y}px) rotate(${tilt}deg) scale(${scale})`, easing: 'cubic-bezier(.3, 0, .2, 1)' },
      { transform: 'translate(0, -16px) rotate(-3deg) scale(1.13)', offset: 0.56, easing: 'ease-in-out' },
      { transform: 'translate(0, -18px) rotate(-2deg) scale(1.14)', offset: 0.72, easing: 'cubic-bezier(.6, 0, .9, .5)' },
      { transform: 'translate(0, 0) scale(.97)', offset: LAND_MS / duration, easing: 'ease-out' },
      { transform: 'none' },
    ],
    { duration },
  );
}

/** Takes a card from the pile into your hand: its back travels over, it turns to face you, waits half a beat, and slots in. */
export function takeIn(element, from, delay = 0) {
  if (!element || !from || isCalm() || document.hidden) return;
  const travel = 260;
  const to = element.getBoundingClientRect();
  if (flying < MAX_FLYING) flyBack(from, { left: to.left, top: to.top - 9, width: to.width, height: to.height }, { delay, duration: travel, scale: 1.15, fade: 1 });
  element.animate(
    [
      { transform: 'translateY(-9px) perspective(600px) rotateY(90deg)', easing: 'ease-out' },
      { transform: 'translateY(-9px) perspective(600px) rotateY(0)', offset: 0.4 },
      { transform: 'translateY(-9px) perspective(600px) rotateY(0)', offset: 0.65, easing: 'cubic-bezier(.4, 0, .3, 1)' },
      { transform: 'none' },
    ],
    { duration: 380, delay: delay + travel, fill: 'backwards' },
  );
}

/** Notes where your cards are now. Call the result once they have moved, and they glide there instead of jumping. */
export function glideHand() {
  if (isCalm() || document.hidden) return () => {};
  const cards = () => [...document.querySelectorAll('.hand [data-card]')];
  const old = new Map(cards().map((card) => [card.dataset.card, card.getBoundingClientRect()]));
  return () => {
    // Measure all of them first and move them afterwards, so the browser lays the page out only once.
    const moves = cards().flatMap((card) => {
      const was = old.get(card.dataset.card);
      if (!was) return [];
      card.getAnimations().filter((a) => a.id === 'glide').forEach((a) => a.cancel());
      const is = card.getBoundingClientRect();
      const x = was.left - is.left;
      const up = was.top - is.top;
      const y = Math.abs(up) > 24 ? Math.max(up, -18) : 0; // Less is a card standing up or down; higher would be cut off.
      return Math.abs(x) + Math.abs(y) > 2 ? [[card, x, y]] : [];
    });
    for (const [card, x, y] of moves) {
      card.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: 'none' }], { id: 'glide', duration: 280, easing: 'cubic-bezier(.3, 0, .2, 1)' });
    }
  };
}

/** Slides an element that is already in its final place in from where it came from. */
export function arriveFrom(element, from, { duration = 240, tilt = 0 } = {}) {
  if (!element || !from || isCalm() || document.hidden) return;
  const start = middle(from);
  const end = middle(element.getBoundingClientRect());
  const scale = Math.min(1.2, Math.max(0.35, from.width / element.offsetWidth));
  watchSpeed(duration);
  element.animate(
    [
      { transform: `translate(${start.x - end.x}px, ${start.y - end.y}px) rotate(${tilt}deg) scale(${scale})`, opacity: 0.6 },
      { transform: 'none', opacity: 1 },
    ],
    { duration, easing: 'cubic-bezier(.2,.9,.3,1.1)' },
  );
}

/** One card back travelling from one place to another. Removed when it lands. */
function flyBack(from, to, { delay = 0, duration = 340, scale = 0.4, fade = 0.4 } = {}) {
  const start = middle(from);
  const end = middle(to);
  const ghost = document.createElement('div');
  ghost.className = 'ghost';
  ghost.style.left = `${start.x}px`;
  ghost.style.top = `${start.y}px`;
  document.body.append(ghost);
  flying += 1;
  const done = () => {
    ghost.remove();
    flying -= 1;
  };
  ghost.animate(
    [
      { transform: 'translate(-50%, -50%)', opacity: 1, easing: 'ease-out' },
      // Lifted off the pile first, then carried away.
      { transform: 'translate(-50%, calc(-50% - 12px)) scale(1.08)', opacity: 1, offset: 0.28, easing: 'cubic-bezier(.4, 0, .2, 1)' },
      { transform: `translate(calc(${end.x - start.x}px - 50%), calc(${end.y - start.y}px - 50%)) scale(${scale})`, opacity: fade },
    ],
    { duration, delay, fill: 'backwards' },
  ).finished.then(done, done);
}

/** Sends a few card backs from the pile to a player. Purely for show, removed when they land. */
export function sendBacks(from, to, count, delay = 0) {
  if (!from || !to || isCalm() || document.hidden) return;
  const amount = Math.min(count, 4, MAX_FLYING - flying);
  for (let i = 0; i < amount; i += 1) flyBack(from.getBoundingClientRect(), to.getBoundingClientRect(), { delay: delay + i * 80 });
}

/** A short jolt for heavy hits. `strength` 2 or 3. */
export function shake(element, strength) {
  if (!element || isCalm() || document.hidden) return;
  const far = strength * 3;
  element.animate([0, -far, far, -far / 2, far / 2, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 320 });
}

/** Turns part of the table over, the way the cards themselves do. */
export function turnOver(element) {
  if (isCalm() || document.hidden) return;
  element.animate([{ transform: 'perspective(900px) rotateY(88deg)' }, { transform: 'perspective(900px) rotateY(0)' }], { duration: 420, easing: 'cubic-bezier(.2,.9,.3,1.1)' });
}
