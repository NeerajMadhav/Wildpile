/** Everyone in the room, with the leader's controls. Used in the lobby and from the table menu. */
import { useState } from 'react';
import { minPlayers, teamOf } from '../engine/teams.js';
import { ask } from '../client/connection.js';
import { useLive } from '../client/hooks.js';
import { Avatar } from './avatar.jsx';
import { Icon } from './icons.jsx';
import { ProfileSheet } from './profile.jsx';
import { useToast } from './shell.jsx';
import { TeamBadge } from './twists.jsx';

/** Who would play with whom if the cards were dealt now. */
function teamsNow(players, room) {
  if (!room.rules.teams || room.mode !== 'rules' || room.phase === 'playing') return new Map(players.map((p) => [p.id, p.team]));
  const ready = players.filter((p) => p.connected && p.watching !== 'choice');
  return new Map(ready.length < minPlayers(room.rules) ? [] : ready.map((p, seat) => [p.id, teamOf(seat, ready.length)]));
}

function noteFor(player, room, game) {
  if (!player.connected) return 'Away';
  if (room.vote?.players.includes(player.id)) return 'Waiting for the vote';
  if (player.watching === 'next') return 'Joins the next round';
  if (player.watching) return 'Watching';
  if (game && room.phase === 'playing' && game.turn === player.id) return 'Playing now';
  return null;
}

export function People() {
  const { players, room, me, game } = useLive();
  const [open, setOpen] = useState(null);
  const toast = useToast();
  const isLeader = room.leader === me;
  const canReorder = isLeader && room.phase !== 'playing';
  const teams = teamsNow(players, room);
  const hasScores = room.round > 0;

  const move = (index, step) => {
    const order = players.map((p) => p.id);
    [order[index], order[index + step]] = [order[index + step], order[index]];
    toast.tryTo(ask('seat', { order }));
  };

  return (
    <ul className="people">
      {players.map((player, index) => (
        <li key={player.id} className={player.connected ? '' : 'is-away'}>
          <div className="row">
            <Avatar index={player.avatar} />
            <TeamBadge team={teams.get(player.id)} isMate={player.id !== me && teams.get(player.id) !== undefined && teams.get(player.id) === teams.get(me)} />
            <div className="grow">
              <strong>{player.name}{player.id === me && ' (you)'}</strong>
              {room.leader === player.id && <span className="crown" title="Room leader"><Icon name="crown" /><span className="hidden">Room leader</span></span>}
              <small className="hint">{noteFor(player, room, game)}</small>
            </div>
            {player.id === me && <button type="button" className="icon-button" onClick={() => setOpen(me)} data-tip="Edit my name and character" aria-label="Change my name or character"><Icon name="edit" /></button>}
            {hasScores && <span className="hint">{room.rules.ending === 'points' ? `${player.score} pts` : `${player.wins} ${player.wins === 1 ? 'win' : 'wins'}`}</span>}
            {canReorder && players.length > 1 && (
              <button type="button" className="icon-button" disabled={index === 0} onClick={() => move(index, -1)} data-tip="Reorder: move up" aria-label={`Move ${player.name} up`}><Icon name="up" /></button>
            )}
            {isLeader && player.id !== me && (
              <button type="button" className="icon-button" aria-expanded={open === player.id} onClick={() => setOpen(open === player.id ? null : player.id)} data-tip="Make leader or remove" aria-label={`Options for ${player.name}`}><Icon name="menu" /></button>
            )}
          </div>
          {open === me && player.id === me && <ProfileSheet onClose={() => setOpen(null)} />}
          {open === player.id && player.id !== me && (
            <div className="row wrap">
              {room.phase === 'playing' && game?.turn === player.id && <button type="button" className="button quiet" onClick={() => toast.tryTo(ask('skip', { player: player.id }))}>Skip their turn</button>}
              {player.connected && <button type="button" className="button quiet" onClick={() => toast.tryTo(ask('leader', { player: player.id }))}>Make leader</button>}
              <button type="button" className="button quiet danger" onClick={() => toast.tryTo(ask('remove', { player: player.id }))}>Remove</button>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

/** People the leader has to let in. */
export function JoinRequests() {
  const { room } = useLive();
  const toast = useToast();
  return room.requests.map((request) => (
    <div key={request.id} className="panel request" role="alert">
      <strong>{request.kind === 'return' ? `Someone says they are ${request.name}` : `${request.name} wants to come back`}</strong>
      <div className="row">
        <button type="button" className="button" onClick={() => toast.tryTo(ask('admit', { request: request.id, yes: true }))}>Let in</button>
        <button type="button" className="button quiet" onClick={() => toast.tryTo(ask('admit', { request: request.id, yes: false }))}>No</button>
      </div>
    </div>
  ));
}
