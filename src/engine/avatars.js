/**
 * Characters are one whole number, so phones and server agree with a single small check:
 * colour + 8 x (body + 6 x (face + 6 x extra)). The drawings are in components/icons.jsx.
 * Must stay free of Node-only code because phones load it too.
 */
export const AVATAR_PARTS = { color: 8, body: 6, face: 6, extra: 6 };
export const AVATAR_COLORS = AVATAR_PARTS.color;
const KEYS = Object.keys(AVATAR_PARTS);
export const AVATARS = KEYS.reduce((total, key) => total * AVATAR_PARTS[key], 1);

export function readAvatar(number) {
  let rest = Number.isInteger(number) ? number : 0;
  return Object.fromEntries(KEYS.map((key) => {
    const value = rest % AVATAR_PARTS[key];
    rest = Math.floor(rest / AVATAR_PARTS[key]);
    return [key, value];
  }));
}

export const makeAvatar = (parts) => KEYS.reduceRight((number, key) => number * AVATAR_PARTS[key] + parts[key], 0);

/** The same character, `steps` colours further. */
export function avatarVariant(number, steps) {
  const parts = readAvatar(number);
  return makeAvatar({ ...parts, color: (parts.color + steps) % AVATAR_COLORS });
}
