/** Every small drawing in the app, as shared vector shapes. `Shape` also tells the four colours apart without colour. */
const PATHS = {
  menu: 'M4 7h16M4 12h16M4 17h16', close: 'M6 6l12 12M18 6L6 18', share: 'M12 15V4m0 0L8 8m4-4l4 4M5 13v6h14v-6',
  smile: 'M12 21a9 9 0 100-18 9 9 0 000 18zM8.5 14a4 4 0 007 0M9 9.5v.5M15 9.5v.5', crown: 'M4 18h16M4 15l-1-8 5 4 4-6 4 6 5-4-1 8z',
  rules: 'M7 4h10v16H7zM10 8h4M10 12h4M10 16h2', eye: 'M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12zM12 14a2 2 0 100-4 2 2 0 000 4z',
  clock: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3.5 2.5', info: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 11v5.5M12 7.5v.1', sort: 'M4 7h11M4 12h8M4 17h5M18 6v12m0 0l-3-3m3 3l3-3', edit: 'M5 19l1-4L16.5 4.5l3 3L9 18zM14 7l3 3',
  up: 'M12 19V6m0 0l-5 5m5-5l5 5', down: 'M12 5v13m0 0l-5-5m5 5l5-5', remove: 'M5 12h14', wifi: 'M3 9a13 13 0 0118 0M6 13a8 8 0 0112 0M9.5 16.5a3 3 0 015 0M12 20v.1',
  skip: 'M5 5l14 14M12 21a9 9 0 100-18 9 9 0 000 18z', skipall: 'M8.5 15.5a6.5 6.5 0 110-13 6.5 6.5 0 010 13zM4 4.5l9 9M12 20.5a6.5 6.5 0 006-11M10.5 18l9-1.5',
  reverse: 'M8 20V5m0 0L4 9m4-4l4 4M16 4v15m0 0l4-4m-4 4l-4-4', flip: 'M3 12h18M12 9V3m0 0L8.5 6.5M12 3l3.5 3.5M12 15v6m0 0l-3.5-3.5M12 21l3.5-3.5', direction: 'M4 12a8 8 0 0114-5l2 2m0-5v5h-5M20 12a8 8 0 01-14 5l-2-2m0 5v-5h5',
  power: 'M13 3L5 14h6l-1 7 9-12h-6z', mask: 'M3 8c5-3 13-3 18 0 0 6-3 9-6 9-2 0-2-2-3-2s-1 2-3 2c-3 0-6-3-6-9zM7.5 11h2.5M14 11h2.5', trade: 'M4 8h14m0 0l-4-4m4 4l-4 4M20 16H6m0 0l4-4m-4 4l4 4',
  dare: 'M12 3c1 4 6 6 6 11a6 6 0 01-12 0c0-2 1-3.500 2-5 1 1 1.500 2 2 2.500C11.500 9 12 6 12 3z', wildmate: 'M8 11a3 3 0 100-6 3 3 0 000 6zM16 11a3 3 0 100-6 3 3 0 000 6zM3 19c0-3 2-5 5-5s4 2 4 2 1-2 4-2 5 2 5 5', wildpower: 'M13 3L5 14h6l-1 7 9-12h-6z',
  wild: 'M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6L5.6 18.4', wildcolor: 'M12 3s7 7 7 12a7 7 0 01-14 0c0-5 7-12 7-12z',
};

export function Icon({ name, width = 2.4 }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}

export const SHAPES = {
  coral: 'M50 4a46 46 0 110 92 46 46 0 010-92z',
  teal: 'M18 8h64a10 10 0 0110 10v64a10 10 0 01-10 10H18A10 10 0 018 82V18A10 10 0 0118 8z',
  violet: 'M43 5a10 10 0 0114 0l38 38a10 10 0 010 14L57 95a10 10 0 01-14 0L5 57a10 10 0 010-14z',
  amber: 'M31 7h38a8 8 0 017 4l19 35a8 8 0 010 8L76 89a8 8 0 01-7 4H31a8 8 0 01-7-4L5 54a8 8 0 010-8l19-35a8 8 0 017-4z',
  wild: 'M50 4a46 46 0 110 92 46 46 0 010-92z',
};
export const Shape = ({ of = 'wild', className }) => (
  <svg viewBox="0 0 100 100" className={className} aria-hidden="true"><path d={SHAPES[of ?? 'wild']} /></svg>
);

export const REACTIONS = [
  ['laugh', '😂', 'Laugh'], ['wow', '😮', 'Wow'], ['fire', '🔥', 'Fire'], ['cry', '😭', 'Cry'], ['clap', '👏', 'Clap'], ['cool', '😎', 'Cool'],
  ['oops', 'Oops!', 'Oops!'], ['nice', 'Nice one!', 'Nice one!'], ['revenge', 'Revenge soon…', 'Revenge soon'], ['hurry', 'Tick tock!', 'Tick tock'],
];
