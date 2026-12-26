/**
 * Reads and checks every server setting in one place.
 * Entry point: readConfig(argv, env). Bad values stop the start with a clear message.
 */
import path from 'node:path';

function wholeNumber(name, raw, fallback, min, max) {
  if (raw === undefined || raw === '') return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${name} must be a whole number from ${min} to ${max}, but it is "${raw}".`);
  }
  return value;
}

export function readConfig(argv = [], env = {}, root = process.cwd()) {
  // On Render the address is known by itself, so putting the game online needs no settings.
  const isOnRender = Boolean(env.RENDER_EXTERNAL_URL);
  const online = env.WILDPILE_ONLINE === '1' || isOnRender;
  const publicOrigin = env.WILDPILE_ORIGIN || env.RENDER_EXTERNAL_URL || null;
  if (online && !/^https:\/\/[^/]+$/.test(publicOrigin ?? '')) {
    throw new Error('Online mode needs WILDPILE_ORIGIN, for example https://play.example.com');
  }
  return {
    root,
    dev: argv.includes('--dev'),
    staticFiles: argv.includes('--static'),
    port: wholeNumber('PORT', env.PORT, 4321, 0, 65535),
    dataDir: path.resolve(root, env.WILDPILE_DATA || '.data'),
    online,
    // A countdown and one-by-one dealing before each round. Tests switch it off to save time.
    hasIntro: env.WILDPILE_FAST_START !== '1',
    publicOrigin,
    trustProxy: env.WILDPILE_TRUST_PROXY === '1' || isOnRender,
    maxRooms: wholeNumber('WILDPILE_MAX_ROOMS', env.WILDPILE_MAX_ROOMS, online ? 200 : 20, 1, 5000),
    roomLifeMs: (online ? 2 : 24) * 60 * 60 * 1000,
  };
}
