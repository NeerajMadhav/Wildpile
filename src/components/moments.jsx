/**
 * Big moments: every action card has its own short scene. One at a time, readable for a full second, never in the way of a tap.
 * What deserves a moment is decided in client/moments.js. Scenes only move, turn, scale and fade, which phones draw cheaply.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { COLORS } from '../engine/cards.js';
import { Icon, Shape } from './icons.jsx';

/** By strength. Includes the quarter of a second it takes to slam down, so each one then stays put for at least a second. */
const SHOWN_MS = { 1: 1400, 2: 1700, 3: 2000 };
/** The next moment waits until the current one has been up this long, so a quick move can't wipe a stamp away unread. */
const HOLD_MS = 1250;
const MAX_FAN = 9;
const NOTHING = { moment: null, moods: {} };

/** Returns the moment on screen, how each player's face looks meanwhile, and `show(moment, wait)`. */
export function useMoment() {
  const [state, setState] = useState(NOTHING);
  const timer = useRef(null);
  const count = useRef(0);
  const shownAt = useRef(-Infinity);
  const show = useCallback((moment, wait = 0) => {
    if (!moment) return;
    count.current += 1;
    const moods = Object.fromEntries([[moment.by, 'happy'], ...moment.hit.map((id) => [id, 'shock'])]);
    const next = { moment: { ...moment, key: count.current }, moods };
    const start = () => {
      shownAt.current = performance.now();
      setState(next);
      timer.current = setTimeout(() => setState(NOTHING), SHOWN_MS[moment.tier ?? 1]);
    };
    clearTimeout(timer.current);
    const delay = Math.max(wait, shownAt.current + HOLD_MS - performance.now());
    if (delay > 0) timer.current = setTimeout(start, delay);
    else start();
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);
  return { ...state, show };
}

const Fan = ({ count }) => {
  const shown = Math.min(count, MAX_FAN);
  return <span className="fan" style={{ '--n': shown }}>{Array.from({ length: shown }, (_, i) => <i key={i} className="back" style={{ '--i': i }} />)}</span>;
};
const FourColors = () => COLORS.map((c, i) => <span key={c} className="petal" data-c={c} style={{ '--i': i }}><Shape of={c} /></span>);

const SCENES = {
  draw: ({ count }) => <Fan count={count} />,
  haul: ({ count }) => <Fan count={count} />,
  skip: () => <span className="stamp"><Icon name="skip" width={3} /></span>,
  skipall: () => [0, 1, 2].map((i) => <span key={i} className="dash" style={{ '--i': i }}><Icon name="skipall" width={3} /></span>),
  reverse: () => <span className="turnaround"><Icon name="reverse" width={3} /></span>,
  wild: FourColors,
  color: ({ tone }) => <span className="drop" data-c={tone}><Shape of={tone} /></span>,
  wildcolor: () => <span className="drop"><Icon name="wildcolor" width={3} /></span>,
  flip: () => <span className="coin"><i className="back" /></span>,
  swap: () => <><span className="cross"><Fan count={3} /></span><span className="cross is-back"><Fan count={3} /></span></>,
  rotate: () => <span className="orbit">{[0, 1, 2, 3].map((i) => <i key={i} className="back" style={{ '--i': i }} />)}</span>,
  call: () => <Fan count={1} />,
  jump: () => <span className="stamp"><Icon name="up" width={3} /></span>,
  caught: () => <span className="stamp"><Icon name="eye" width={3} /></span>,
  bluff: () => <span className="stamp"><Icon name="eye" width={3} /></span>,
  claim: () => <span className="stamp"><Icon name="mask" width={2.6} /></span>,
  dare: () => <span className="stamp"><Icon name="dare" width={3} /></span>,
  brave: () => FourColors(),
  share: () => <Fan count={3} />,
  power: () => <span className="stamp"><Icon name="power" width={3} /></span>,
  late: () => <span className="stamp"><Icon name="clock" width={3} /></span>,
  finalLap: () => <span className="stamp"><Icon name="clock" width={3} /></span>,
  fresh: () => <Fan count={MAX_FAN} />,
  out: () => <span className="stamp"><Icon name="close" width={3} /></span>,
};
/** These fill the table with their colour for a moment. */
const WASHES = new Set(['color', 'flip', 'out']);

export function Moment({ moment }) {
  if (!moment) return null;
  const Scene = SCENES[moment.kind];
  // The status line already says this in words, so screen readers skip it here.
  return (
    <div key={moment.key} className="moment-layer" aria-hidden="true">
      {(WASHES.has(moment.kind) || moment.tier === 3) && <span className="wash" data-tone={moment.tone} />}
      <div className="moment" data-kind={moment.kind} data-tone={moment.tone} data-tier={moment.tier ?? 1}>
        <div className="scene"><Scene {...moment} /></div>
        <div className="moment-text"><strong>{moment.title}</strong>{moment.line && <span>{moment.line}</span>}</div>
      </div>
    </div>
  );
}
