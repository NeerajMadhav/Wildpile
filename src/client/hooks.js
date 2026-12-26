/** Connects React to the live connection and to the choices saved on this phone. */
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { getServerState, getState, onEvents, subscribe } from './connection.js';
import { getPrefs, onPrefs, serverPrefs } from './prefs.js';

export const useLive = () => useSyncExternalStore(subscribe, getState, getServerState);
export const usePrefs = () => useSyncExternalStore(onPrefs, getPrefs, serverPrefs);

/** False while the page is being prepared, true once it runs on the phone. Avoids flicker and mismatches. */
const never = () => () => {};
export const useIsPhone = () => useSyncExternalStore(never, () => true, () => false);

/** True on tablets on their side, laptops and bigger, where panels fit next to each other. */
const WIDE = '(min-width: 960px)';
const onWide = (listener) => {
  const query = matchMedia(WIDE);
  query.addEventListener('change', listener);
  return () => query.removeEventListener('change', listener);
};
export const useIsWide = () => useSyncExternalStore(onWide, () => matchMedia(WIDE).matches, () => false);

/** Runs the newest `listener` for every group of game events. */
export function useEvents(listener) {
  const latest = useRef(listener);
  useEffect(() => {
    latest.current = listener;
  });
  useEffect(() => onEvents((batch) => latest.current(batch)), []);
}
