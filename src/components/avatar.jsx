/** The little characters: 8 colours, 6 bodies, 6 faces and 6 extras. `mood` changes the face for a moment: shock or happy. */
import { readAvatar } from '../engine/avatars.js';
import { SHAPES } from './icons.jsx';

export const FACE_COLORS = ['#e2503a', '#0b8577', '#6a48cf', '#f0ac1c', '#cf3f7f', '#2766c8', '#3a7d2c', '#4a3a63'];
export const PART_NAMES = {
  color: ['Coral', 'Teal', 'Violet', 'Amber', 'Pink', 'Blue', 'Green', 'Plum'],
  body: ['Round', 'Square', 'Diamond', 'Hexagon', 'Cat', 'Ghost'],
  face: ['Smile', 'Happy', 'Wink', 'Sleepy', 'Cool', 'Cheeky'],
  extra: ['Nothing', 'Party hat', 'Crown', 'Headphones', 'Bow', 'Sprout'],
};

const BODIES = [
  SHAPES.coral, SHAPES.teal, SHAPES.violet, SHAPES.amber,
  'M9 1q1-6 6-2l22 20q13-3 26 0L85-1q5-4 6 2v53a41 41 0 01-82 0z',
  'M10 50a40 44 0 0180 0v40q0 8-7 3l-9-7-12 9-12-9-12 9-12-9-9 7q-7 5-7-3z',
];
const LINE = { fill: 'none', strokeWidth: 6, strokeLinecap: 'round' };
const DOTS = <><circle cx="37" cy="46" r="6" /><circle cx="63" cy="46" r="6" /></>;
const SMILE = <path d="M38 65q12 11 24 0" {...LINE} />;
const FACES = [
  <>{DOTS}{SMILE}</>,
  <><path d="M29 48q8-11 16 0M55 48q8-11 16 0" {...LINE} />{SMILE}</>,
  <><circle cx="37" cy="46" r="6" /><path d="M55 47h16" {...LINE} />{SMILE}</>,
  <><path d="M29 46q8 7 16 0M55 46q8 7 16 0" {...LINE} /><circle cx="50" cy="67" r="5" /></>,
  <><path d="M25 38h50l-3 12q-3 7-10 7t-9-10h-6q-2 10-9 10t-10-7z" /><path d="M42 69q9 5 17-3" {...LINE} /></>,
  <>{DOTS}<path d="M36 61h28" {...LINE} /><path d="M50 62h12v7a6 6 0 01-12 0z" /></>,
];
const SHOCK = <><circle cx="35" cy="42" r="9" /><circle cx="65" cy="42" r="9" /><ellipse cx="50" cy="70" rx="9" ry="11" /></>;
const HAPPY = <><path d="M29 48q8-11 16 0M55 48q8-11 16 0" {...LINE} /><path d="M33 60h34q-3 20-17 20T33 60z" /></>;
const EDGE = { stroke: '#2a1a3e', strokeWidth: 3, strokeLinejoin: 'round' };
const EXTRAS = [
  null,
  <><path d="M50-20L68 16q-18 7-36 0z" fill="#f0ac1c" {...EDGE} /><circle cx="50" cy="-20" r="6" fill="#fff" {...EDGE} /></>,
  <path d="M28 16l-4-26 14 11L50-16l12 15 14-11-4 26q-22 6-44 0z" fill="#ffd166" {...EDGE} />,
  <><path d="M6 46a44 44 0 0188 0" fill="none" stroke="#2a1a3e" strokeWidth="8" /><rect x="-4" y="40" width="18" height="28" rx="7" fill="#fff" {...EDGE} /><rect x="86" y="40" width="18" height="28" rx="7" fill="#fff" {...EDGE} /></>,
  <path d="M70 12L52 0v24zM70 12L88 0v24z" fill="#ff8fb8" {...EDGE} />,
  <path d="M50 12V-4M50-2q-2-14-20-14 0 14 20 14zM50-6q2-12 18-12 0 13-18 12z" fill="#7bc96f" {...EDGE} />,
];

export function Avatar({ index = 0, size = 40, mood }) {
  const { color, body, face, extra } = readAvatar(index);
  const ink = color === 3 ? '#2a1a3e' : '#fff';
  return (
    <svg className="avatar" viewBox="0 0 100 100" width={size} height={size} aria-hidden="true" fill={ink} stroke={ink} strokeWidth="0">
      <path d={BODIES[body]} fill={FACE_COLORS[color]} />
      {mood === 'shock' ? SHOCK : mood === 'happy' ? HAPPY : FACES[face]}
      {EXTRAS[extra]}
    </svg>
  );
}
