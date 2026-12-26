'use client';
/** The first screen: Play or Join. */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { createRoom, getState } from '../../client/connection.js';
import { useIsPhone } from '../../client/hooks.js';
import { getSeat } from '../../client/prefs.js';
import { Card } from '../card.jsx';
import { ProfileFields, useProfile } from '../profile.jsx';
import { Sheet } from '../sheet.jsx';
import { useToast } from '../shell.jsx';
import { Settings } from './settings.jsx';

const roomLink = (code) => `/room?code=${encodeURIComponent(code)}`;

function PlaySheet({ onClose }) {
  const profile = useProfile();
  const router = useRouter();
  const toast = useToast();
  const [isBusy, setIsBusy] = useState(false);
  const play = async (event) => {
    event.preventDefault();
    setIsBusy(true);
    const isDone = await toast.tryTo(createRoom(profile.save()));
    if (isDone) router.push(roomLink(getState().code));
    else setIsBusy(false);
  };
  return (
    <Sheet title="Start a table" onClose={onClose}>
      <form className="stack" onSubmit={play}>
        <ProfileFields profile={profile} />
        <button className="button big" disabled={isBusy || !profile.isReady}>{isBusy ? 'Setting up…' : 'Open the table'}</button>
      </form>
    </Sheet>
  );
}

function JoinSheet({ onClose }) {
  const router = useRouter();
  const [code, setCode] = useState('');
  const join = (event) => {
    event.preventDefault();
    router.push(roomLink(code.trim().toUpperCase()));
  };
  return (
    <Sheet title="Join a table" onClose={onClose}>
      <form className="stack" onSubmit={join}>
        <label className="field">Room code
          <input className="code-input" value={code} onChange={(event) => setCode(event.target.value)} maxLength={12} autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="go" autoFocus />
          <small>Ask the person who started the table. Scanning their QR code skips this step.</small>
        </label>
        <button className="button big" disabled={code.trim().length < 4}>Continue</button>
      </form>
    </Sheet>
  );
}

export function Home() {
  const [open, setOpen] = useState(null);
  const isPhone = useIsPhone();
  const seat = isPhone ? getSeat() : null;
  const close = () => setOpen(null);
  return (
    <main className="page home">
      <div className="hero" aria-hidden="true">
        <Card card={{ c: 'violet', k: 'reverse' }} /><Card card={{ c: 'coral', k: 'num', n: 7 }} /><Card card={{ c: 'teal', k: 'draw', n: 2 }} /><Card card={{ c: null, k: 'wild' }} />
      </div>
      <div className="brand"><h1>Wildpile</h1><p>Your friends, your rules, one wild pile.</p></div>
      {seat && <Link className="button big cta" href={roomLink(seat.code)}>Return to table {seat.code}</Link>}
      <button type="button" className={`button big ${seat ? 'quiet' : ''}`} onClick={() => setOpen('play')}>Play</button>
      <button type="button" className="button big quiet" onClick={() => setOpen('join')}>Join</button>
      <nav className="row"><Link className="link" href="/how-to-play">How to play</Link><button type="button" className="link" onClick={() => setOpen('settings')}>Settings</button></nav>
      {open === 'play' && <PlaySheet onClose={close} />}
      {open === 'join' && <JoinSheet onClose={close} />}
      {open === 'settings' && <Settings onClose={close} canClear />}
    </main>
  );
}
