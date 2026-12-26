/** Before a round: who is here, what we're playing, and Start. */
import { useState } from 'react';
import { describeRules, rulesForTable } from '../../engine/rules.js';
import { minPlayers } from '../../engine/teams.js';
import { howItWorks } from '../../client/guide.js';
import { ask } from '../../client/connection.js';
import { useIsWide, useLive } from '../../client/hooks.js';
import { Icon } from '../icons.jsx';
import { LiveSwitch } from '../live-switch.jsx';
import { onDemand } from '../on-demand.jsx';
import { JoinRequests, People } from '../people.jsx';
import { useToast } from '../shell.jsx';
import { OwnPrompts } from '../twists.jsx';
import { Settings } from './settings.jsx';

// Loaded only when opened, so joining stays quick.
const RulePicker = onDemand(() => import('./rules.jsx').then((file) => file.RulePicker));
const Guide = onDemand(() => import('./guide.jsx').then((file) => file.Guide));
const Invite = onDemand(() => import('../room-qr.jsx').then((file) => file.Invite));
const InviteSheet = onDemand(() => import('../room-qr.jsx').then((file) => file.InviteSheet));

/** `seats`: how many will play, because a small table gets a longer round. */
export function RulesSummary({ room, seats = 0 }) {
  const isFree = room.mode === 'free';
  const rules = isFree ? room.rules : rulesForTable(room.rules, seats);
  const extra = rules.startingCards - room.rules.startingCards;
  const about = howItWorks(room);
  const lines = isFree ? [] : describeRules({ ...rules, startingCards: 7 });
  return (
    <div className="stack summary">
      <p><strong>{rules.startingCards} cards each</strong>{extra > 0 && ` (${extra} extra for just ${seats} players)`}{isFree && '. The app deals, you decide what’s allowed.'}</p>
      {about.map((line) => <p key={line}>{line}</p>)}
      {lines.length > 0 && <ul>{lines.map((line) => <li key={line}>{line}</li>)}</ul>}
      {room.surpriseLabel && room.phase !== 'playing' && <p className="surprise">Surprise rule: {room.surpriseLabel}</p>}
      {room.note && <div className="note"><strong>Our own rules</strong><p>{room.note}</p></div>}
    </div>
  );
}

export function Lobby({ onLeave }) {
  const { room, players, me, status } = useLive();
  const [open, setOpen] = useState(null);
  const toast = useToast();
  const isWide = useIsWide();
  const isLeader = room.leader === me;
  const mine = players.find((p) => p.id === me);
  const ready = players.filter((p) => p.connected && p.watching !== 'choice').length;
  const missing = minPlayers({ ...room.rules, ...room.surpriseRules }, room.mode) - ready;
  const leaderName = players.find((p) => p.id === room.leader)?.name;
  const close = () => setOpen(null);

  return (
    <main className={`page lobby ${isWide ? 'has-invite' : ''}`}>
      <header className="row">
        <div className="grow"><h1>Table <span className="code">{room.code}</span></h1></div>
        <button type="button" className="icon-button" onClick={() => setOpen('guide')} aria-label="Cards and rules"><Icon name="info" /></button>
        <button type="button" className="icon-button" onClick={() => setOpen('settings')} aria-label="Settings"><Icon name="menu" /></button>
      </header>
      {status !== 'online' && <p className="error" role="status">Reconnecting…</p>}
      <JoinRequests />
      {!isWide && <button type="button" className="button" onClick={() => setOpen('invite')}>Invite friends</button>}

      <div className="lobby-main">
        <section className="panel">
          <div className="row"><h2 className="grow">{room.label}</h2>{isLeader && <button type="button" className="link" onClick={() => setOpen('rules')}>Change rules</button>}</div>
          <RulesSummary room={room} seats={ready} />
        </section>
        <section className="panel">
          <h2>{players.length} {players.length === 1 ? 'player' : 'players'}</h2>
          <People />
          <LiveSwitch type="watch" field="on" checked={mine?.watching === 'choice'}>Just watch</LiveSwitch>
        </section>
        {room.mode === 'rules' && room.rules.deck === 'dare' && <OwnPrompts />}
      </div>
      {isWide && <section className="panel lobby-invite"><h2>Scan to join</h2><Invite code={room.code} /></section>}

      <footer className="start-bar">
        {isLeader
          ? <button type="button" className="button big" disabled={missing > 0} onClick={() => toast.tryTo(ask('start'))}>{missing > 0 ? `Waiting for ${missing === 1 ? 'one more player' : `${missing} more players`}` : 'Deal the cards'}</button>
          : <p className="center"><strong>Waiting for {leaderName} to deal</strong></p>}
        <button type="button" className="link" onClick={onLeave}>Leave table</button>
      </footer>
      {open === 'invite' && <InviteSheet code={room.code} onClose={close} />}
      {open === 'guide' && <Guide room={{ ...room, rules: { ...room.rules, ...room.surpriseRules } }} onClose={close} />}
      {open === 'rules' && <RulePicker onClose={close} />}
      {open === 'settings' && <Settings onClose={close} />}
    </main>
  );
}
