/** One other player at the table: who they are, how many cards they hold and whether it's their turn. */
import { memo, useEffect, useRef } from 'react';
import { Avatar } from './avatar.jsx';
import { PowerBadge, TeamBadge } from './twists.jsx';

const STATUS = { finished: 'Done', out: 'Out', left: 'Left' };

export const Player = memo(function Player({ player, isTurn, isMate, bubble, mood, shownCards }) {
  const element = useRef(null);
  useEffect(() => {
    // Keeps the current player in sight when a big group doesn't fit.
    if (isTurn) element.current.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [isTurn]);
  const note = STATUS[player.status] ?? (player.cards !== null ? null : player.watching === 'choice' ? 'Watching' : 'Waiting');
  const held = shownCards ?? player.cards; // While dealing, only the cards that have landed.
  const cards = `${held} ${held === 1 ? 'card' : 'cards'}`;
  return (
    <li ref={element} data-player={player.id} className={`player ${isTurn ? 'is-turn' : ''} ${player.connected ? '' : 'is-away'} ${note ? 'is-done' : ''} ${mood === 'shock' ? 'is-hit' : ''}`} aria-current={isTurn || undefined}>
      <span className="player-face"><Avatar index={player.avatar} size={36} mood={mood} /><b className={`count ${!note && shownCards === undefined && held <= 2 ? 'is-low' : ''}`} aria-hidden="true">{note ? '–' : held}</b><TeamBadge team={player.team} isMate={isMate} />{!note && <PowerBadge power={player.power} />}</span>
      <span className="player-name">{player.name}</span>
      <span className="hidden">{note ?? cards}{isTurn && ', playing now'}</span>
      {!player.connected && <small>Away</small>}
      {player.connected && (note || player.called || isMate) && <small>{note ?? (player.called ? 'Last card!' : 'Partner')}</small>}
      {bubble && <span key={bubble.key} className="bubble">{bubble.text}</span>}
    </li>
  );
});
