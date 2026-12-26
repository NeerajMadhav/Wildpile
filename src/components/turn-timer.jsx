/**
 * Time left for the current player: a bar, and a token with the seconds that travels along it.
 * It takes one short step a second instead of moving all the time, so waiting costs almost no battery.
 */
import { useEffect, useState } from 'react';
import { buzz, playSound } from '../client/audio.js';

const LOW = 10;
const LAST = 5;
const secondsLeft = (timer) => Math.max(0, Math.ceil((timer.endsAt - performance.now()) / 1000));

export function TurnTimer({ timer, isMine }) {
  const [seconds, setSeconds] = useState(() => secondsLeft(timer));
  useEffect(() => {
    let wait;
    const step = () => {
      const left = timer.endsAt - performance.now();
      setSeconds(secondsLeft(timer));
      if (left > 0) wait = setTimeout(step, (left % 1000 || 1000) + 5);
    };
    step();
    return () => clearTimeout(wait);
  }, [timer]);
  useEffect(() => {
    if (!isMine || timer.drawsForMe || seconds > LAST || seconds === 0) return;
    playSound('tick');
    buzz(15);
  }, [isMine, seconds, timer]);
  const left = Math.min(1, (seconds * 1000) / timer.total);
  return (
    <div className="timer" role="timer" aria-label={timer.drawsForMe ? `Draws for you in ${seconds} seconds` : `${seconds} seconds left`} data-mine={isMine || undefined} data-low={seconds <= LOW || undefined} data-last={seconds <= LAST || undefined}>
      {timer.drawsForMe && <span>Draws for you</span>}
      <span className="timer-bar">
        <span className="timer-track"><i style={{ transform: `translateX(${(left - 1) * 100}%)` }} /></span>
        {/* A new key each second in the last few restarts the little jump. */}
        <span className="timer-rail" style={{ transform: `translateX(${left * 100}%)` }}><b key={seconds <= LAST ? seconds : 'calm'}>{seconds}</b></span>
      </span>
    </div>
  );
}
