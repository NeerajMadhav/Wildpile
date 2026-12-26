/** Small line logger. Never pass seat keys, cards, names or passwords to it. */
const write = (level, message, details) =>
  console[level === 'error' ? 'error' : 'log'](
    JSON.stringify({ time: new Date().toISOString(), level, message, ...details }),
  );

export const log = {
  info: (message, details) => write('info', message, details),
  error: (message, details) => write('error', message, details),
};
