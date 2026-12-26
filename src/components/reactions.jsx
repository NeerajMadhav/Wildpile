/** Emoji and short teases. Bubbles appear by the sender and disappear by themselves. */
import { useEffect, useRef, useState } from 'react';
import { ask } from '../client/connection.js';
import { useEvents, usePrefs } from '../client/hooks.js';
import { Icon, REACTIONS } from './icons.jsx';

const TEXT = Object.fromEntries(REACTIONS.map(([key, text]) => [key, text]));
const SHOWN_MS = 2400;

export function useBubbles() {
  const { reactions } = usePrefs();
  const [bubbles, setBubbles] = useState({});
  const timers = useRef({});
  const count = useRef(0);
  useEvents(({ events }) => {
    const event = events.find((e) => e.type === 'react');
    if (!event || !reactions) return;
    count.current += 1;
    setBubbles((all) => ({ ...all, [event.player]: { key: count.current, text: TEXT[event.reaction] } }));
    clearTimeout(timers.current[event.player]);
    timers.current[event.player] = setTimeout(() => setBubbles(({ [event.player]: _, ...rest }) => rest), SHOWN_MS);
  });
  useEffect(() => () => Object.values(timers.current).forEach(clearTimeout), []);
  return bubbles;
}

export function ReactionButton() {
  const [isOpen, setIsOpen] = useState(false);
  const send = (reaction) => {
    setIsOpen(false);
    ask('react', { reaction }).catch(() => {});
  };
  return (
    <div className="reactions">
      <button type="button" className="icon-button" aria-expanded={isOpen} aria-label="Send a reaction" onClick={() => setIsOpen(!isOpen)}><Icon name="smile" /></button>
      {isOpen && (
        <div className="reaction-menu" role="group" aria-label="Reactions" onKeyDown={(event) => event.key === 'Escape' && setIsOpen(false)}>
          {REACTIONS.map(([key, text, label]) => <button key={key} type="button" aria-label={label} onClick={() => send(key)}>{text}</button>)}
        </div>
      )}
    </div>
  );
}
