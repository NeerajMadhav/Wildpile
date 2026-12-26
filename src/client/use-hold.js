/**
 * Press and hold (or right-click, or the menu key) on something with a `data-card`.
 * Returns the handlers for its container. A hold never also counts as a tap, and scrolling cancels it.
 */
import { useEffect, useRef } from 'react';
import { buzz } from './audio.js';

const HOLD_MS = 450;
const MOVED_PX = 10;

export function useHold(onHold) {
  const press = useRef({ timer: null, wasHeld: false, heldAt: -Infinity, x: 0, y: 0 });
  const cancel = () => clearTimeout(press.current.timer);
  useEffect(() => () => clearTimeout(press.current.timer), []);
  const hold = (element) => {
    cancel();
    if (press.current.wasHeld || !element) return;
    Object.assign(press.current, { wasHeld: true, heldAt: performance.now() });
    buzz(20);
    onHold(element.dataset.card);
  };
  return {
    onPointerDown(event) {
      const element = event.target.closest('[data-card]');
      cancel();
      Object.assign(press.current, { wasHeld: false, x: event.clientX, y: event.clientY });
      if (element && event.button === 0) press.current.timer = setTimeout(() => hold(element), HOLD_MS);
    },
    onPointerMove(event) {
      if (Math.hypot(event.clientX - press.current.x, event.clientY - press.current.y) > MOVED_PX) cancel();
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onPointerLeave: cancel,
    onContextMenu(event) {
      event.preventDefault();
      // Phones send this in the middle of a hold too, and that one already counted.
      if (event.timeStamp - press.current.heldAt > HOLD_MS * 3) press.current.wasHeld = false;
      hold(event.target.closest('[data-card]'));
    },
    onClickCapture(event) {
      // `detail` is 0 for a keyboard press, which is never the end of a hold.
      if (!press.current.wasHeld || event.detail === 0) return;
      press.current.wasHeld = false;
      event.stopPropagation();
      event.preventDefault();
    },
  };
}
