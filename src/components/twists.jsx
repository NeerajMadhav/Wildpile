/**
 * The parts only some styles need: the claim for a masked card (Bluff), the truth or dare everyone sees,
 * writing your own truths and dares in the lobby, and the small team and power badges.
 */
import { useState } from 'react';
import { sameFace } from '../engine/cards.js';
import { ask } from '../client/connection.js';
import { useLive } from '../client/hooks.js';
import { plainName } from '../client/words.js';
import { Card } from './card.jsx';
import { Icon } from './icons.jsx';
import { Sheet } from './sheet.jsx';
import { useToast } from './shell.jsx';

const MAX_OWN = 3; // The same limit the host checks.
const MAX_LENGTH = 120;

export const teamName = (team) => `Team ${String.fromCharCode(65 + team)}`;

export function TeamBadge({ team, isMate }) {
  if (team === null || team === undefined) return null;
  return <span className="team-badge" data-team={team % 4} data-mate={isMate || undefined}><span className="hidden">{teamName(team)}{isMate && ', your partner'}</span><span aria-hidden="true">{String.fromCharCode(65 + team)}</span></span>;
}

export function PowerBadge({ power }) {
  if (power === null || power === undefined) return null;
  return <span className={`power-badge ${power ? 'is-full' : ''}`}><Icon name="power" width={3} /><span className="hidden">{power ? 'Power ready' : 'Power used'}</span></span>;
}

/** What is this card? The truth comes first when it would fit; everything else is a lie. One tap plays it. */
export function ClaimSheet({ card, claims, onSay, onClose }) {
  const truth = claims.find((face) => sameFace(face, card));
  const lies = claims.filter((face) => face !== truth);
  return (
    <Sheet title="What do you say it is?" onClose={onClose}>
      <div className="claim-real"><Card card={card} style={{ '--w': '64px' }} /><p>It’s really a <strong>{plainName(card)}</strong>. Only you can see this.</p></div>
      {truth ? <button type="button" className="button big" onClick={() => onSay(truth)}>Tell the truth: {plainName(truth)}</button> : <p className="hint">The truth doesn’t fit here, so it takes a lie. Or close this and play something else.</p>}
      <h3>{truth ? 'Or say it’s a…' : 'Say it’s a…'}</h3>
      <div className="claims">
        {lies.map((face) => <Card key={`${face.c}${face.k}${face.n}`} card={face} onClick={() => onSay(face)} label={`Say it’s a ${plainName(face)}`} />)}
      </div>
    </Sheet>
  );
}

/** The truth or dare itself, big enough to read out. */
export function PromptPanel({ game, me, nameOf }) {
  const prompt = game.dare?.prompt;
  if (!prompt) return null;
  const isMine = game.turn === me;
  const canJudge = game.legal?.actions.includes('done');
  const lasts = /until your next turn|rest of the round|until tomorrow|for ten minutes/.test(prompt.text);
  return (
    <div className="table-request prompt" role="status" data-kind={prompt.kind}>
      <small>{prompt.kind === 'truth' ? 'Truth' : 'Dare'} for {nameOf(game.turn, true)}</small>
      <strong>{prompt.text}</strong>
      <span className="hint">
        {canJudge ? (lasts ? 'Tap “Did it” once they have started.' : 'Did they do it? You decide.')
          : isMine ? `${nameOf(game.dare.by)} decides if you did it.` : `${nameOf(game.dare.by)} decides.`}
      </span>
    </div>
  );
}

function OwnList({ kind, label, example, lines, onChange }) {
  const [text, setText] = useState(null); // null: the box is closed.
  const add = async () => {
    const line = text.trim();
    if (line && (await onChange([...lines, line]))) setText(null);
  };
  return (
    <div className="stack own-list">
      {lines.map((line) => (
        <div key={line} className="row own-line"><span className="grow">{line}</span>
          <button type="button" className="icon-button" onClick={() => onChange(lines.filter((other) => other !== line))} aria-label={`Remove: ${line}`}><Icon name="close" /></button></div>
      ))}
      {text !== null && (
        <form className="stack" onSubmit={(event) => { event.preventDefault(); add(); }}>
          <label className="field">Your {kind}<input autoFocus value={text} maxLength={MAX_LENGTH} placeholder={example} onChange={(event) => setText(event.target.value)} /></label>
          <div className="row"><button type="submit" className="button grow" disabled={!text.trim()}>Save</button><button type="button" className="button quiet" onClick={() => setText(null)}>Cancel</button></div>
        </form>
      )}
      {text === null && <button type="button" className="button quiet" disabled={lines.length >= MAX_OWN} onClick={() => setText('')}>+ Add a {label}{lines.length > 0 && ` (${lines.length} of ${MAX_OWN})`}</button>}
    </div>
  );
}

/** In the lobby of a Truth or Dare game: up to three of each, mixed in with the built-in ones. */
export function OwnPrompts() {
  const { prompts, room } = useLive();
  const toast = useToast();
  const save = (change) => toast.tryTo(ask('prompts', { ...prompts, ...change }));
  const total = room.prompts.truth + room.prompts.dare;
  return (
    <section className="panel">
      <h2>Your own truths and dares</h2>
      <p className="hint">Add up to {MAX_OWN} of each if you like. They stay secret until they come up, and you never get your own.</p>
      {room.rules.dares !== 'dare' && <OwnList kind="truth" label="truth" example="What is your worst habit?" lines={prompts.truths} onChange={(truths) => save({ truths })} />}
      {room.rules.dares !== 'truth' && <OwnList kind="dare" label="dare" example="Sing the next thing you say" lines={prompts.dares} onChange={(dares) => save({ dares })} />}
      {total > 0 && <p className="hint">The table has added {total} so far.</p>}
    </section>
  );
}
