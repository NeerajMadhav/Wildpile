'use client';
/** Wraps every page: applies the chosen look, unlocks sound on the first tap, and shows short messages. */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { unlockSound } from '../client/audio.js';
import { usePrefs } from '../client/hooks.js';
import { startTips } from '../client/tips.js';

const ToastContext = createContext(() => {});
export const useToast = () => useContext(ToastContext);

export function Shell({ children }) {
  const { theme, lite } = usePrefs();
  const [toast, setToast] = useState(null);
  const timer = useRef(null);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'auto') delete root.dataset.theme;
    else root.dataset.theme = theme;
    root.toggleAttribute('data-lite', lite);
  }, [theme, lite]);

  useEffect(() => {
    window.addEventListener('pointerup', unlockSound);
    window.addEventListener('keydown', unlockSound);
    return () => {
      window.removeEventListener('pointerup', unlockSound);
      window.removeEventListener('keydown', unlockSound);
      clearTimeout(timer.current);
    };
  }, []);

  useEffect(startTips, []);

  const show = useCallback((text) => {
    clearTimeout(timer.current);
    setToast(text);
    timer.current = setTimeout(() => setToast(null), 3200);
  }, []);
  // Sends a request and turns any refusal into a short, friendly message.
  const value = useMemo(() => Object.assign(show, { tryTo: (promise) => promise.then(() => true, (error) => (show(error.message), false)) }), [show]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div role="status" aria-live="polite">{toast && <p className="toast">{toast}</p>}</div>
    </ToastContext.Provider>
  );
}
