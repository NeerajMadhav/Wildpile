/** The game itself: other players on top, the piles in the middle, your cards within thumb reach. */
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { COLORS, sameFace } from '../../engine/cards.js';
import { buzz, playSound } from '../../client/audio.js';
import { rowOf } from '../../client/activity.js';
import { act, ask } from '../../client/connection.js';
import { useEvents, useLive, usePrefs } from '../../client/hooks.js';
import { setPrefs } from '../../client/prefs.js';
import { momentOf } from '../../client/moments.js';
import { glideHand } from '../../client/motion.js';
import { runEffects, waitFor } from '../../client/table-effects.js';
import { COLOR_NAMES, plainName } from '../../client/words.js';
import { Activity } from '../activity.jsx';
import { Avatar } from '../avatar.jsx';
import { Countdown, useDealing } from '../dealing.jsx';
import { Hand, SORTS } from '../hand.jsx';
import { Icon, Shape } from '../icons.jsx';
import { Middle } from '../middle.jsx';
import { Moment, useMoment } from '../moments.jsx';
import { onDemand } from '../on-demand.jsx';
import { JoinRequests, People } from '../people.jsx';
import { Player } from '../player.jsx';
import { ReactionButton, useBubbles } from '../reactions.jsx';
import { Sheet } from '../sheet.jsx';
import { useToast } from '../shell.jsx';
import { TurnTimer } from '../turn-timer.jsx';
import { ClaimSheet, PowerBadge, PromptPanel, TeamBadge } from '../twists.jsx';
import { JoinVote } from '../vote.jsx';
import { FreeActions, TableRequests } from './free-table.jsx';
import { RulesSummary } from './lobby.jsx';
import { Settings } from './settings.jsx';

const Results = onDemand(() => import('./results.jsx').then((file) => file.Results));
const RulePicker = onDemand(() => import('./rules.jsx').then((file) => file.RulePicker));
const Guide = onDemand(() => import('./guide.jsx').then((file) => file.Guide));
const CardInfo = onDemand(() => import('./guide.jsx').then((file) => file.CardInfo));
const InviteSheet = onDemand(() => import('../room-qr.jsx').then((file) => file.InviteSheet));

const NOTHING = { cards: [], jumps: [], actions: [], targets: [], power: [], claims: [], catch: null };
/** What the power charge does for each kind of card, short enough for a button. */
const POWER_WORDS = { draw: 'everyone draws 1', skip: 'skip everyone', reverse: 'reverse and skip', wild: 'everyone draws 2', wilddraw: 'pick who draws 4', num: 'second colour' };
const MAX_ACTIVITY = 200; // Rows are tiny, and this covers a long round.

/** Asks before the Back button leaves the table. */
function useBackGuard(onBack) {
  useEffect(() => {
    if (!history.state?.wildpileGuard) history.pushState({ ...history.state, wildpileGuard: true }, '');
    const back = () => {
      history.pushState({ ...history.state, wildpileGuard: true }, '');
      onBack();
    };
    window.addEventListener('popstate', back);
    return () => window.removeEventListener('popstate', back);
  }, [onBack]);
}

/** Keeps the screen on where the browser allows it. That needs HTTPS, so on a local address give one tip instead. */
function useScreenAwake(toast) {
  const { sleepTip } = usePrefs();
  useEffect(() => {
    if (!navigator.wakeLock) {
      if (!sleepTip && matchMedia('(pointer: coarse)').matches) {
        setPrefs({ sleepTip: true });
        toast('Tip: a longer screen timeout keeps the table in view.');
      }
      return undefined;
    }
    let lock = null;
    let isOver = false;
    const request = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        lock = await navigator.wakeLock.request('screen');
        if (isOver) lock.release();
      } catch {
        // Low battery or not allowed. The seat is kept anyway.
      }
    };
    request();
    document.addEventListener('visibilitychange', request);
    return () => {
      isOver = true;
      document.removeEventListener('visibilitychange', request);
      lock?.release().catch(() => {});
    };
  }, [sleepTip, toast]);
}

function RuleActions({ game, legal, nameOf, send }) {
  const can = (action) => legal.actions.includes(action);
  if (can('color')) {
    return (
      <div className="color-row" role="group" aria-label="Choose a colour">
        {COLORS.map((c) => <button key={c} type="button" className="color-choice" data-c={c} onClick={() => send('color', { color: c })}><Shape of={c} />{COLOR_NAMES[c]}</button>)}
      </div>
    );
  }
  if (can('swap') || can('aim')) {
    const type = can('swap') ? 'swap' : 'aim';
    return <div className="row wrap center-row" role="group" aria-label={type === 'swap' ? 'Swap hands with' : 'Who draws the cards'}>{legal.targets.map((id) => <button key={id} type="button" className="button quiet" onClick={() => send(type, { target: id })}>{nameOf(id)}</button>)}</div>;
  }
  return (
    <>
      {can('call') && <button type="button" className="button call" onClick={() => send('call')}>Last card!</button>}
      {legal.catch && <button type="button" className="button call" onClick={() => send('catch', { target: legal.catch })}>Catch {nameOf(legal.catch)}!</button>}
      {can('accuse') && <button type="button" className="button call" onClick={() => send('accuse')}>Liar!</button>}
      {can('believe') && <button type="button" className="button" onClick={() => send('believe')}>I believe it</button>}
      {can('truth') && <button type="button" className="button" onClick={() => send('truth')}>Truth</button>}
      {can('dare') && <button type="button" className="button" onClick={() => send('dare')}>Dare</button>}
      {can('done') && <button type="button" className="button" onClick={() => send('done')}>Did it</button>}
      {can('fail') && <button type="button" className="button quiet" onClick={() => send('fail')}>Didn’t do it</button>}
      {can('take') && game.dare && <button type="button" className="button quiet" onClick={() => send('take')}>Draw {game.dare.count} instead</button>}
      {can('take') && !game.dare && <button type="button" className="button" onClick={() => send('take')}>{game.penalty.untilColor ? 'Start drawing' : `Take ${game.penalty.total}`}</button>}
      {can('challenge') && <button type="button" className="button quiet" onClick={() => send('challenge')}>Call the bluff</button>}
      {can('draw') && <button type="button" className={`button ${legal.cards.length ? 'quiet' : ''}`} onClick={() => send('draw')}>Draw</button>}
      {can('pass') && <button type="button" className="button quiet" onClick={() => send('pass')}>Keep it</button>}
    </>
  );
}

function turnText({ dealing, game, room, mine, me, status, nameOf, legal }) {
  if (status !== 'online') return 'Reconnecting to the host…';
  if (room.phase !== 'playing') return 'Round over';
  if (dealing) return dealing.count ? 'Get ready…' : 'Dealing the cards…';
  if (!mine || mine.cards === null) return `Watching. ${nameOf(game.turn)} to play`;
  if (mine.status === 'out') return room.rules.missedTurns && game.missed >= room.rules.missedTurns ? `You missed ${game.missed} turns, so you’re out this round` : 'You’re out this round';
  if (mine.status === 'finished') return 'You finished!';
  if (game.mode === 'free' && !game.marker) return 'Free table';
  if (game.phase === 'doubt') return game.turn === me ? 'Will they buy it?' : `${nameOf(game.turn)} ${nameOf(game.turn) === 'You' ? 'say' : 'says'}: “${plainName(game.claim.face)}”`;
  if (game.phase === 'doing') return game.turn === me ? 'Go on, do it!' : legal.actions.includes('done') ? `Did ${nameOf(game.turn)} do it?` : `${nameOf(game.turn)} is on the spot`;
  if (game.phase === 'dare') return game.turn === me ? 'How brave are you?' : `${nameOf(game.turn)} is choosing`;
  if (game.turn !== me) return legal.jumps.length ? 'You can jump in!' : `${nameOf(game.turn)}’s turn`;
  if (game.phase === 'color') return 'Pick a colour';
  if (game.phase === 'swap') return 'Swap hands with…';
  if (game.phase === 'aim') return `Who draws ${game.aim}?`;
  if (game.phase === 'trade') return 'Pick a card for your partner';
  if (game.phase === 'drawn') return 'It fits! Play it or keep it';
  if (game.penalty) return legal.cards.length ? 'Stack on it, or take the cards' : 'Take the cards';
  return legal.cards.length ? 'Your turn' : legal.power.length ? 'Use your power, or draw' : 'Nothing fits!';
}

export function Table({ onLeave }) {
  const live = useLive();
  const { game, hand, players, room, me, timer, status } = live;
  const { sort, confirm } = usePrefs();
  const router = useRouter();
  const toast = useToast();
  const bubbles = useBubbles();
  const { moment, moods, show } = useMoment();
  const [open, setOpen] = useState(null);
  const [chosen, setChosen] = useState(() => new Set());
  const [info, setInfo] = useState(null);
  const [several, setSeveral] = useState(null);
  const [powering, setPowering] = useState(null); // A card that can be played with or without power.
  const [claiming, setClaiming] = useState(null); // A masked card waiting for what it is said to be.
  const [activity, setActivity] = useState([]);
  const [lastMove, setLastMove] = useState(null);
  const rowCount = useRef(0);
  const isSending = useRef(false);
  const close = () => setOpen(null);

  const nameOf = useCallback((id, isInside) => (id === me ? (isInside ? 'you' : 'You') : (players.find((p) => p.id === id)?.name ?? 'Someone')), [players, me]);
  useBackGuard(useCallback(() => setOpen('leave'), []));
  useScreenAwake(toast);

  useEvents((batch) => {
    const everyone = [...batch.after.players, ...batch.before.players];
    const who = (id, isInside) => (id === batch.after.me ? (isInside ? 'you' : 'You') : (everyone.find((p) => p.id === id)?.name ?? 'Someone'));
    const found = momentOf(batch, who);
    show(found, waitFor(batch.events));
    runEffects(batch, toast, found);
    const hasDrawnForMe = batch.before.timer?.drawsForMe && !isSending.current && batch.before.game.turn === batch.after.me
      && batch.events.some((e) => ['draw', 'penalty'].includes(e.type) && e.player === batch.after.me) && !batch.events.some((e) => e.type === 'timeout');
    if (hasDrawnForMe) toast('Nothing fitted, so you drew.');
    const rows = batch.events.map((event) => rowOf(event, who)).filter(Boolean).map((row) => ({
      ...row, id: (rowCount.current += 1), side: batch.before.game?.side, avatar: everyone.find((p) => p.id === row.player)?.avatar,
    }));
    if (!rows.length) return;
    setActivity((all) => [...all, ...rows].slice(-MAX_ACTIVITY));
    const lines = rows.filter((row) => row.kind !== 'round').map((row) => row.text);
    setLastMove(lines.join('. ') || null);
  });

  // What this round is really played with, including its surprise rule.
  const playing = useMemo(() => ({ ...room, rules: { ...room.rules, ...room.surpriseRules, ...game?.limits } }), [room, game?.limits]);
  const dealing = useDealing(live);
  const isDealing = Boolean(dealing);
  const wasDealing = useRef(false);
  const startsWithMe = room.phase === 'playing' && game?.turn === me;
  useEffect(() => {
    if (wasDealing.current && !isDealing && startsWithMe) {
      playSound('turn');
      buzz([40]);
    }
    wasDealing.current = isDealing;
  }, [isDealing, startsWithMe]);
  // Fetched early, so pressing and holding a card answers at once.
  useEffect(() => void CardInfo.preload(), []);

  const legal = (!isDealing && game?.legal) || NOTHING;
  const isFree = game?.mode === 'free';
  const isTrading = legal.actions.includes('trade');
  const playable = useMemo(() => new Set([...legal.cards, ...legal.jumps, ...legal.power, ...(isTrading ? hand.map((card) => card.id) : [])]), [legal, isTrading, hand]);
  // Cards that have left the hand can't stay chosen.
  const stillChosen = useMemo(() => new Set(hand.filter((c) => chosen.has(c.id)).map((c) => c.id)), [hand, chosen]);

  // The next round's deal replaces everything; until it arrives there is nothing to draw.
  if (!game) return <main className="table" />;

  const mine = players.find((p) => p.id === me);
  const myIndex = players.findIndex((p) => p.id === me);
  const others = [...players.slice(myIndex + 1), ...players.slice(0, myIndex)].filter((p) => p.cards !== null || p.connected);
  const activeOthers = others.filter((p) => p.status === 'active');

  const send = async (type, fields) => {
    if (isDealing) return;
    // One move at a time, so a double tap can't send the same move twice.
    if (isSending.current) return;
    isSending.current = true;
    setSeveral(null);
    setPowering(null);
    setClaiming(null);
    const isDone = await toast.tryTo(act(type, fields));
    isSending.current = false;
    if (!isDone) playSound('no');
    setChosen(new Set());
  };
  const playCards = (cards) => {
    if (isSending.current) return;
    playSound('lift');
    setChosen(new Set(cards)); // Lifts the card straight away, while the host checks the move.
    const isJump = game.turn !== me && legal.jumps.includes(cards[0]);
    send(isJump ? 'jump' : 'play', { cards, ...(isJump && { onto: game.top.id }) });
  };
  /** Plays a card the way its deck needs: with a claim, as a trade, with power, or simply down. */
  const playIt = (card) => {
    if (isTrading) {
      setChosen(new Set([card.id]));
      send('trade', { cards: [card.id] });
    } else if (card.m && legal.cards.includes(card.id)) setClaiming(card);
    else if (legal.power.includes(card.id)) {
      setChosen(new Set([card.id]));
      if (legal.cards.includes(card.id)) setPowering(card);
      else send('play', { cards: [card.id], power: true });
    } else playCards([card.id]);
  };
  const tap = (card) => {
    setPowering(null);
    if (isFree) {
      setChosen((all) => (all.has(card.id) ? new Set([...all].filter((id) => id !== card.id)) : new Set([...all, card.id])));
      return;
    }
    const twins = hand.filter((c) => sameFace(c, card) && !c.m && !card.m).map((c) => c.id);
    if (playing.rules.multiPlay && twins.length > 1 && legal.cards.includes(card.id) && game.phase === 'play') {
      setChosen(new Set([card.id]));
      setSeveral([card.id, ...twins.filter((id) => id !== card.id)]);
      return;
    }
    if (confirm && playable.has(card.id) && !stillChosen.has(card.id)) setChosen(new Set([card.id]));
    else playIt(card);
  };

  const isMyTurn = game.turn === me && room.phase === 'playing' && !isDealing;
  const dealtHand = isDealing ? hand.slice(0, dealing.cardsOf(me)) : hand;
  const nextSort = SORTS[(SORTS.findIndex(([key]) => key === sort) + 1) % SORTS.length];
  const infoCard = info && (hand.find((c) => c.id === info.id) ?? info);
  const isLeader = room.leader === me;
  // Saying it from the second miss leaves time to come back, without nagging about a single slow turn.
  const missesLeft = room.phase === 'playing' && mine?.status === 'active' && !isFree && playing.rules.missedTurns ? playing.rules.missedTurns - game.missed : 0;
  const powerCard = powering && legal.power.includes(powering.id) ? powering : null;
  const claimCard = claiming && legal.cards.includes(claiming.id) ? claiming : null;
  const showHand = mine?.cards !== null && mine?.cards !== undefined;

  return (
    <main className="table" data-side={game.side} data-my-turn={isMyTurn || undefined} data-free={isFree || undefined}>
      <h1 className="hidden">Table {room.code}</h1>
      <header className="table-top">
        <button type="button" className="icon-button" onClick={() => setOpen('menu')} aria-label="Menu"><Icon name="menu" /></button>
        <div className="grow" aria-live="polite"><p className="last-move">{lastMove ?? `Round ${room.round}`}</p></div>
        <button type="button" className="icon-button" onClick={() => setOpen('guide')} aria-label="Cards and rules"><Icon name="info" /></button>
        <button type="button" className="code" data-tip="Invite friends" onClick={() => setOpen('invite')} aria-label={`Table ${room.code}. Show the QR code`}>{room.code}</button>
      </header>
      {isLeader && !room.isSaved && <p className="warning" role="alert">This game can’t be saved right now. If the host stops, it’s lost.</p>}
      <ul className={`players ${others.length > 8 ? 'is-crowded' : ''}`} aria-label="Players">
        {others.map((p) => <Player key={p.id} player={p} isMate={p.team !== null && p.team === mine?.team} isTurn={game.turn === p.id && room.phase === 'playing' && !isDealing && (!isFree || game.marker)} shownCards={isDealing ? dealing.cardsOf(p.id) : undefined} bubble={bubbles[p.id]} mood={moods[p.id]} />)}
      </ul>
      <Middle game={game} dealing={dealing} onInfo={setInfo} canDraw={!isDealing && (isFree || legal.actions.includes('draw'))} onDraw={() => send(!isFree && legal.actions.includes('take') ? 'take' : 'draw')} />

      <div className="notices">
        <JoinRequests />
        <JoinVote nameOf={nameOf} />
        {isFree && <TableRequests nameOf={nameOf} />}
        {room.phase === 'playing' && !isFree && <PromptPanel game={game} me={me} nameOf={nameOf} />}
        {missesLeft > 0 && game.missed > 1 && <p className="warning" role="alert">You missed {game.missed} turns in a row. {missesLeft === 1 ? 'Miss one more' : `Miss ${missesLeft} more`} and you’re out this round. Any move resets it.</p>}
      </div>

      <div className="my-side">
        {timer && !isDealing && <TurnTimer key={timer.turn} timer={timer} isMine={isMyTurn} />}
        <div className={`turn-line ${moods[me] === 'shock' ? 'is-hit' : ''}`} data-player={me}>
          <Avatar index={mine?.avatar} size={36} mood={moods[me]} />
          {mine?.team !== null && mine?.team !== undefined && <TeamBadge team={mine.team} />}
          {showHand && <PowerBadge power={mine.power} />}
          <strong className="turn" role="status">{turnText({ dealing, game, room, mine, me, status, nameOf, legal })}</strong>
          {bubbles[me] && <span key={bubbles[me].key} className="bubble">{bubbles[me].text}</span>}
          {showHand && hand.length > 1 && <button type="button" className="icon-button" data-tip={`Sort my cards: ${nextSort[1].toLowerCase()}`} aria-label={`Sort my cards. Next: ${nextSort[1]}`} onClick={() => { const glide = glideHand(); setPrefs({ sort: nextSort[0] }); requestAnimationFrame(glide); toast(`Cards: ${nextSort[1].toLowerCase()}`); }}><Icon name="sort" /></button>}
          {room.reactions && <ReactionButton />}
        </div>
        <div className="actions">
          {several && several.map((_, i) => <button key={i} type="button" className={`button ${i ? 'quiet' : ''}`} onClick={() => playCards(several.slice(0, several.length - i))}>Play {several.length - i}</button>)}
          {powerCard && !several && <><button type="button" className="button call" onClick={() => send('play', { cards: [powerCard.id], power: true })}>Use power: {POWER_WORDS[powerCard.k]}</button><button type="button" className="button" onClick={() => playCards([powerCard.id])}>Just play it</button></>}
          {!several && !powerCard && !isFree && <RuleActions game={game} legal={legal} nameOf={nameOf} send={send} />}
          {isFree && !isDealing && showHand && room.phase === 'playing' && <FreeActions chosen={stillChosen} send={send} others={activeOthers} />}
        </div>
      </div>
      {showHand ? <Hand cards={dealtHand} side={game.side} sort={sort} playable={playable} chosen={stillChosen} onTap={tap} onInfo={setInfo} /> : <div className="hand"><p className="center">{room.vote?.players.includes(me) ? 'You’re next! The table is voting on how you join.' : mine?.watching === 'next' ? 'You’ll get cards when the next round starts.' : 'You’re watching.'}</p></div>}

      {dealing && <Countdown count={dealing.count} />}
      <Moment moment={moment} />
      {room.phase === 'results' && game.result && <Results nameOf={nameOf} onLeave={() => setOpen('leave')} />}

      {open === 'menu' && (
        <Sheet title={`Table ${room.code}`} onClose={close}>
          <section className="stack"><h3>{room.label}</h3><RulesSummary room={room.phase === 'playing' ? playing : room} />{room.phase === 'playing' && room.surpriseLabel && <p className="surprise">Surprise rule: {room.surpriseLabel}</p>}{room.nextRules && <p className="hint">New rules are ready for the next round.</p>}</section>
          <People />
          <details><summary>What just happened</summary><Activity rows={activity} me={me} /></details>
          <div className="action-grid">
            <button type="button" className="button quiet" onClick={() => setOpen('invite')}>Invite friends</button>
            <button type="button" className="button quiet" onClick={() => setOpen('settings')}>Settings</button>
            {isLeader && <button type="button" className="button quiet" onClick={() => setOpen('rules')}>Change rules</button>}
            {mine?.watching && <button type="button" className="button quiet" onClick={() => { close(); toast.tryTo(ask('watch', { on: mine.watching !== 'choice' })); }}>{mine.watching === 'choice' ? 'Join the game' : 'Just watch'}</button>}
            {isLeader && room.phase === 'playing' && <button type="button" className="button quiet danger" onClick={() => setOpen('end')}>End round</button>}
            <button type="button" className="button quiet danger" onClick={() => setOpen('leave')}>Leave table</button>
          </div>
        </Sheet>
      )}
      {open === 'end' && (
        <Sheet title="End this round for everyone?" onClose={close}>
          <p>{isFree ? 'The round ends now and the results are shown.' : 'Nobody wins, and everyone goes back to the lobby.'}</p>
          <button type="button" className="button" onClick={() => { close(); toast.tryTo(ask('endRound')); }}>End the round</button>
          <button type="button" className="button quiet" onClick={close}>Keep playing</button>
        </Sheet>
      )}
      {open === 'leave' && (
        <Sheet title="Leave the table?" onClose={close}>
          <button type="button" className="button" onClick={close}>Stay</button>
          <button type="button" className="button quiet" onClick={() => router.push('/')}>Go to the start, keep my seat</button>
          <button type="button" className="button quiet danger" onClick={onLeave}>Leave and give back my cards</button>
        </Sheet>
      )}
      {open === 'guide' && <Guide room={playing} onClose={close} />}
      {infoCard && <CardInfo card={infoCard} side={game.side} room={playing} onClose={() => setInfo(null)} onPlay={!isFree && playable.has(infoCard.id) ? () => { setInfo(null); playIt(infoCard); } : null} />}
      {claimCard && <ClaimSheet card={claimCard} claims={legal.claims} onClose={() => setClaiming(null)} onSay={(claim) => send('bluff', { cards: [claimCard.id], claim })} />}
      {open === 'settings' && <Settings onClose={close} />}
      {open === 'rules' && <RulePicker onClose={close} />}
      {open === 'invite' && <InviteSheet code={room.code} onClose={close} />}
    </main>
  );
}
