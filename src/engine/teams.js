/**
 * Teams of two, sitting across from each other. Entry points: teamOf, minPlayers, mateAfter, teamStandings.
 * With an odd number of players, one team has three. Must stay free of Node-only code because phones load it too.
 */
export const MIN_FOR_TEAMS = 4;

/** Seats 0..n-1 go round the teams in order, so partners are never next to each other. */
export const teamOf = (seat, count) => seat % Math.floor(count / 2);

export const minPlayers = (rules, mode = 'rules') => (rules.teams && mode === 'rules' ? MIN_FOR_TEAMS : 2);

const isActive = (p) => p.status === 'active';

/** The next partner after this player in the direction of play who still holds cards, or null. */
export function mateAfter({ players, direction }, player) {
  if (player.team === undefined) return null;
  const from = players.indexOf(player);
  for (let i = 1; i < players.length; i += 1) {
    const other = players[(((from + i * direction) % players.length) + players.length) % players.length];
    if (other.team === player.team && isActive(other)) return other;
  }
  return null;
}

/**
 * `active`: teams that still hold cards. `done`: the first team in which nobody does, or null.
 * `members(team)`: everyone who shares its win.
 */
export function teamStandings({ players, finished }) {
  const members = (team) => players.filter((p) => p.team === team && p.status !== 'left').map((p) => p.id);
  const active = [...new Set(players.filter(isActive).map((p) => p.team))];
  const winner = players.find((p) => finished.includes(p.id) && !active.includes(p.team));
  return { active, done: winner ? winner.team : null, members };
}

/** The teams holding the fewest cards per player, so a team of three isn't punished for its size. */
export function lightestTeams({ players }) {
  const held = new Map();
  for (const p of players) if (isActive(p)) held.set(p.team, (held.get(p.team) ?? 0) + p.hand.length);
  const size = (team) => players.filter((p) => p.team === team && p.status !== 'left').length;
  const average = [...held].map(([team, cards]) => [team, cards / size(team)]);
  const least = Math.min(...average.map(([, cards]) => cards));
  return average.filter(([, cards]) => cards === least).map(([team]) => team);
}
