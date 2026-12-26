/** A move the rules don't allow. `code` is for programs and tests; `message` is shown to the player. */
export class GameError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'GameError';
    this.code = code;
  }
}

export function ensure(condition, code, message) {
  if (!condition) throw new GameError(code, message);
}
