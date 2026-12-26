/** Just Cards: the buttons for playing by your own spoken rules. The server only keeps the cards honest. */
import { useState } from 'react';
import { COLORS } from '../../engine/cards.js';
import { act } from '../../client/connection.js';
import { useLive } from '../../client/hooks.js';
import { COLOR_NAMES } from '../../client/words.js';
import { Shape } from '../icons.jsx';
import { Sheet } from '../sheet.jsx';
import { useToast } from '../shell.jsx';

/** Questions other players are waiting for you to answer. */
export function TableRequests({ nameOf }) {
  const { game } = useLive();
  const toast = useToast();
  return game.requests.map((request) => {
    const text = request.kind === 'swap'
      ? `${nameOf(request.from)} asked to swap hands with ${nameOf(request.to, true)}`
      : `${nameOf(request.from)} asked to undo: ${nameOf(request.to, true)} ${request.label}`;
    const answer = (yes) => toast.tryTo(act('answer', { request: request.id, yes }));
    return (
      <div key={request.id} className="table-request" role="alert">
        <p>{text}{!request.asksYou && '. Waiting for the answer…'}</p>
        {request.asksYou && <div className="row"><button type="button" className="button" onClick={() => answer(true)}>Agree</button><button type="button" className="button quiet" onClick={() => answer(false)}>No</button></div>}
      </div>
    );
  });
}

function ChoosePlayer({ title, players, onChoose, onClose }) {
  return (
    <Sheet title={title} onClose={onClose}>
      <div className="stack">{players.map((p) => <button key={p.id} type="button" className="button quiet" onClick={() => onChoose(p.id)}>{p.name} ({p.cards})</button>)}</div>
    </Sheet>
  );
}

export function FreeActions({ chosen, send, others }) {
  const { game, me, players } = useLive();
  const [open, setOpen] = useState(null);
  const [count, setCount] = useState(2);
  const isDone = players.find((p) => p.id === me)?.status === 'finished';
  const cards = [...chosen];
  const close = () => setOpen(null);

  const go = (type, fields) => {
    close();
    send(type, fields);
  };

  if (isDone) return <button type="button" className="button quiet" onClick={() => go('done')}>I’m back in</button>;
  return (
    <>
      {cards.length > 0 ? (
        <>
          <button type="button" className="button" onClick={() => go('play', { cards })}>Play {cards.length > 1 ? cards.length : ''}</button>
          {cards.length === 1 && others.length > 0 && <button type="button" className="button quiet" onClick={() => setOpen('give')}>Give</button>}
          <button type="button" className="button quiet" onClick={() => go('reveal', { cards })}>Show</button>
        </>
      ) : (
        <>
          <button type="button" className="button" onClick={() => go('draw')}>Draw</button>
          {game.marker && <button type="button" className="button quiet" onClick={() => go('pass')}>Next turn</button>}
          {game.canTakeBack && <button type="button" className="button quiet" onClick={() => go('takeBack')}>Take back</button>}
        </>
      )}
      <button type="button" className="button quiet" onClick={() => setOpen('more')}>More</button>

      {open === 'give' && <ChoosePlayer title="Give this card to" players={others} onClose={close} onChoose={(target) => go('give', { cards, target })} />}
      {open === 'swap' && <ChoosePlayer title="Ask to swap hands with" players={others} onClose={close} onChoose={(target) => go('swap', { target })} />}
      {open === 'more' && (
        <Sheet title="Table actions" onClose={close}>
          <div className="row">
            <div className="stepper">
              <button type="button" aria-label="Fewer cards" disabled={count <= 1} onClick={() => setCount(count - 1)}>−</button>
              <input aria-label="Cards to draw" value={count} readOnly />
              <button type="button" aria-label="More cards" disabled={count >= 30} onClick={() => setCount(count + 1)}>+</button>
            </div>
            <button type="button" className="button grow" onClick={() => go('draw', { count })}>Draw {count}</button>
          </div>
          <div className="color-row" role="group" aria-label="Set the colour">
            {COLORS.map((c) => <button key={c} type="button" className="color-choice" data-c={c} onClick={() => go('color', { color: c })}><Shape of={c} />{COLOR_NAMES[c]}</button>)}
          </div>
          <div className="action-grid">
            <button type="button" className="button quiet" disabled={!game.canUndo} onClick={() => go('undo')}>Undo{game.canUndo && game.canUndo.player !== me ? ' (ask)' : ''}</button>
            <button type="button" className="button quiet" disabled={!others.length} onClick={() => setOpen('swap')}>Swap hands</button>
            <button type="button" className="button quiet" onClick={() => go('reverse')}>Change direction</button>
            <button type="button" className="button quiet" disabled={game.discards < 2} onClick={() => go('reshuffle')}>Shuffle discards in</button>
            {game.canFlip && <button type="button" className="button quiet" onClick={() => go('flip')}>Flip the table</button>}
            <button type="button" className="button quiet" onClick={() => go('marker')}>Turn marker {game.marker ? 'off' : 'on'}</button>
            <button type="button" className="button quiet" onClick={() => go('done')}>I’m finished</button>
          </div>
        </Sheet>
      )}
    </>
  );
}
