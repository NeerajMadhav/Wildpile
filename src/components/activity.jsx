/** "What just happened": the newest move on top, ten at a time. What each row says is decided in client/activity.js. */
import { useState } from 'react';
import { Avatar } from './avatar.jsx';
import { Card } from './card.jsx';
import { Icon, Shape } from './icons.jsx';

const STEP = 10;

function Mark({ row }) {
  if (row.card) return <Card card={row.card} side={row.side} aria-hidden />;
  return (
    <span className="mark" data-c={row.color} aria-hidden="true">
      {row.color ? <Shape of={row.color} /> : row.count ? `+${row.count}` : <Icon name={row.icon} />}
    </span>
  );
}

/** `rows` is oldest first, the way it was written down. */
export function Activity({ rows, me }) {
  const [shown, setShown] = useState(STEP);
  if (!rows.length) return <p className="hint">Nothing yet. Moves appear here.</p>;
  const newest = rows.slice(-shown).reverse();
  const hidden = rows.length - newest.length;
  return (
    <>
      <ol className="activity">
        {newest.map((row, i) => (
          <li key={row.id} data-kind={row.kind} data-mine={row.player === me || undefined}>
            <Mark row={row} />
            <span className="grow">{row.text}</span>
            {i === 0 && <span className="latest">Latest</span>}
            {row.avatar !== undefined && <Avatar index={row.avatar} size={26} />}
          </li>
        ))}
      </ol>
      {hidden > 0 && <button type="button" className="button quiet" onClick={() => setShown(shown + STEP)}>See {Math.min(STEP, hidden)} more</button>}
    </>
  );
}
