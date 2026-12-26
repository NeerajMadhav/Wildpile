/** Someone arrived during a round: the people playing choose between carrying on and starting over. */
import { ask } from '../client/connection.js';
import { useLive } from '../client/hooks.js';
import { useToast } from './shell.jsx';

const CHOICES = [['continue', 'Keep playing'], ['restart', 'Start over']];

export function JoinVote({ nameOf }) {
  const { room, me } = useLive();
  const toast = useToast();
  const { vote } = room;
  if (!vote) return null;
  const names = vote.players.map((id) => nameOf(id));
  const count = `${vote.voted} of ${vote.total} voted`;
  if (!vote.asksYou) {
    return <div className="table-request" role="status"><p><strong>{vote.players.includes(me) ? 'The table is deciding how you join.' : 'The table is voting.'}</strong> {count}</p></div>;
  }
  return (
    <div className="table-request" role="alert">
      <p><strong>{names.join(' and ')} {names.length > 1 ? 'want' : 'wants'} to join!</strong> Keep playing gives them the average number of cards, plus one.</p>
      <div className="row">
        {CHOICES.map(([choice, label]) => (
          <button key={choice} type="button" className={`button grow ${vote.mine && vote.mine !== choice ? 'quiet' : ''}`} aria-pressed={vote.mine === choice} onClick={() => toast.tryTo(ask('vote', { choice }))}>{label}</button>
        ))}
      </div>
      <small className="hint">{count}. Most votes wins; a tie keeps playing.</small>
    </div>
  );
}
