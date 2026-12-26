'use client';
/** /room?code=ABCD. Decides what to show: joining, waiting for approval, the lobby, the table or the results. */
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { clearEnded, joinRoom, leaveRoom, resume } from '../../client/connection.js';
import { useIsPhone, useLive } from '../../client/hooks.js';
import { getSeat } from '../../client/prefs.js';
import { onDemand } from '../on-demand.jsx';
import { ProfileFields, useProfile } from '../profile.jsx';
import { useToast } from '../shell.jsx';
import { Lobby } from './lobby.jsx';

const Table = onDemand(() => import('./table.jsx').then((file) => file.Table), <main className="table" />);

const ENDED = {
  closed: ['This table has closed', 'Start a new one, or ask your friends for their code.'],
  removed: ['You were removed from the table', 'The room leader can let you back in.'],
  replaced: ['You’re playing in another tab', 'This tab stopped so your cards only show in one place.'],
  refused: ['The leader said no', 'Ask them to let you in, then try again.'],
  'no-seat': ['Your seat is gone', 'Join again and the leader can give it back.'],
};

function JoinForm({ code }) {
  const profile = useProfile();
  const toast = useToast();
  const [isBusy, setIsBusy] = useState(false);
  const join = async (event) => {
    event.preventDefault();
    setIsBusy(true);
    await toast.tryTo(joinRoom(code, profile.save()));
    setIsBusy(false);
  };
  return (
    <main className="page">
      <h1>Join table {code}</h1>
      <form className="panel" onSubmit={join}>
        <ProfileFields profile={profile} />
        <button className="button big" disabled={isBusy || !profile.isReady}>{isBusy ? 'Joining…' : 'Take a seat'}</button>
      </form>
      <Link className="link" href="/">Not this table?</Link>
    </main>
  );
}

function Waiting({ waiting, code }) {
  const toast = useToast();
  const profile = useProfile();
  const isReturn = waiting.kind === 'return';
  return (
    <main className="page">
      <h1>Waiting for the leader</h1>
      <p>{isReturn ? `“${waiting.name}” already has a seat here. The leader can confirm it’s you.` : 'The leader needs to let you in.'}</p>
      {isReturn && <button type="button" className="button quiet" onClick={() => toast.tryTo(joinRoom(code, profile.save(), true))}>I’m someone else</button>}
      <Link className="link" href="/">Cancel</Link>
    </main>
  );
}

function Ended({ reason, code }) {
  const [title, text] = ENDED[reason] ?? ENDED.closed;
  return (
    <main className="page">
      <h1>{title}</h1>
      <p>{text}</p>
      {reason === 'replaced'
        ? <button type="button" className="button" onClick={() => location.reload()}>Play here instead</button>
        : reason !== 'closed' && <button type="button" className="button" onClick={clearEnded}>Join table {code}</button>}
      <Link className="link" href="/">Go to the start</Link>
    </main>
  );
}

export function RoomScreen() {
  const isPhone = useIsPhone();
  const live = useLive();
  const router = useRouter();
  // Not `location`: while Next.js changes pages, the address bar still shows the old page.
  const code = (useSearchParams().get('code') ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
  const hasSeat = isPhone && getSeat()?.code === code;

  useEffect(() => {
    if (!isPhone) return;
    if (!code) router.replace('/');
    else if (getSeat()?.code === code) resume();
  }, [isPhone, code, router]);

  // Fetched while people wait in the lobby, so the first deal appears at once.
  const isSeated = Boolean(live.me);
  useEffect(() => {
    if (isSeated) Table.preload();
  }, [isSeated]);

  const leave = async () => {
    await leaveRoom();
    router.push('/');
  };

  if (live.me && live.room) return live.room.phase === 'lobby' ? <Lobby onLeave={leave} /> : <Table onLeave={leave} />;
  if (live.ended) return <Ended reason={live.ended} code={code} />;
  if (live.waiting) return <Waiting waiting={live.waiting} code={code} />;
  if (!isPhone || !code || hasSeat || live.me) {
    return <main className="page"><p role="status">{live.status === 'offline' ? 'Looking for the host… Check you’re on the same Wi-Fi.' : 'Finding your seat…'}</p></main>;
  }
  return <JoinForm code={code} />;
}
