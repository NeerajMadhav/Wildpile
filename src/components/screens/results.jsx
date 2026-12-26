/** After a round: who won, what was funny, the scores, and one tap to go again. */
import { minPlayers } from '../../engine/teams.js';
import { ask } from '../../client/connection.js';
import { useLive } from '../../client/hooks.js';
import { Avatar } from '../avatar.jsx';
import { Shape } from '../icons.jsx';
import { JoinRequests } from '../people.jsx';
import { useToast } from '../shell.jsx';

const COLORS = ['coral', 'teal', 'violet', 'amber'];
const joinNames = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

function headline(result, me, nameOf, matchWinners, teams) {
  if (matchWinners.length) return `${joinNames(matchWinners.map((id) => nameOf(id)))} won the match!`;
  if (!result.winners.length) return 'Nobody won this one';
  if (teams.length === 1) return result.winners.includes(me) ? 'Your team won!' : `${joinNames(result.winners.map((id) => nameOf(id)))} won!`;
  if (result.winners.length > 1) return `A tie: ${joinNames(result.winners.map((id) => nameOf(id)))}`;
  return result.winners[0] === me ? 'You won!' : `${nameOf(result.winners[0])} won!`;
}

export function Results({ nameOf, onLeave }) {
  const { room, players, game, me } = useLive();
  const toast = useToast();
  const isLeader = room.leader === me;
  const { result } = game;
  const hasPoints = room.rules.ending === 'points' && game.mode === 'rules';
  const score = (p) => (hasPoints ? p.score : p.wins);
  const board = [...players].sort((a, b) => score(b) - score(a));
  const winningTeams = [...new Set(players.filter((p) => result.winners.includes(p.id) && p.team !== null).map((p) => p.team))];
  const missing = (count) => minPlayers({ ...room.rules, ...room.surpriseRules }, room.mode) - count;
  const ready = players.filter((p) => p.connected && p.watching !== 'choice').length;

  return (
    <div className="results">
      <div className="confetti" aria-hidden="true">{Array.from({ length: 14 }, (_, i) => <span key={i} data-c={COLORS[i % 4]} style={{ '--i': i }}><Shape of={COLORS[i % 4]} /></span>)}</div>
      <div className="page">
        <div role="status"><h1>{headline(result, me, nameOf, room.matchWinners, winningTeams)}</h1></div>
        {result.reason === 'time' && <p>The final lap is over, so the smallest hand wins.</p>}
        {result.reason === 'stalemate' && <p>Nobody could play or draw, so the smallest hand wins.</p>}
        <JoinRequests />
        {room.awards.length > 0 && (
          <ul className="awards">{room.awards.map((award) => <li key={award.title}><Avatar index={players.find((p) => p.id === award.player)?.avatar} size={36} /><div><strong>{award.title}: {nameOf(award.player)}</strong><small className="hint">{award.detail}</small></div></li>)}</ul>
        )}
        <section className="panel">
          <h2>Tonight</h2>
          <ol className="scores">
            {board.map((p) => (
              <li key={p.id} className="row"><Avatar index={p.avatar} size={32} /><span className="grow">{p.name}{p.id === me && ' (you)'}</span>
                {result.points[p.id] > 0 && hasPoints && <span className="hint">+{result.points[p.id]}</span>}
                <strong>{score(p)} {hasPoints ? 'pts' : score(p) === 1 ? 'win' : 'wins'}</strong></li>
            ))}
          </ol>
        </section>
        {room.surpriseLabel && <p className="surprise">Next round’s surprise: {room.surpriseLabel}</p>}
        {isLeader ? (
          <div className="stack">
            <button type="button" className="button big" disabled={missing(ready) > 0} onClick={() => toast.tryTo(ask('start'))}>{missing(ready) > 0 ? `Waiting for ${missing(ready) === 1 ? 'one more player' : `${missing(ready)} more players`}` : 'Play again'}</button>
            <button type="button" className="button quiet" onClick={() => toast.tryTo(ask('toLobby'))}>Change rules or players</button>
          </div>
        ) : <p className="center"><strong>Waiting for {nameOf(room.leader, true)} to deal again</strong></p>}
        <button type="button" className="link" onClick={onLeave}>Leave table</button>
      </div>
    </div>
  );
}
