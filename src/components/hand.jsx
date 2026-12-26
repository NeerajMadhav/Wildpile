/**
 * Your cards. They overlap to fit, a big hand uses two rows, and only then does it scroll.
 * Playable cards stand higher; the chosen one lifts right out. Press and hold a card to read what it does.
 */
import { useMemo } from 'react';
import { COLORS, KINDS } from '../engine/cards.js';
import { useIsWide } from '../client/hooks.js';
import { useHold } from '../client/use-hold.js';
import { cardName } from '../client/words.js';
import { Card } from './card.jsx';

const colorRank = (card) => (card.c ? COLORS.indexOf(card.c) : COLORS.length);
const valueRank = (card) => KINDS.indexOf(card.k) * 100 + (card.n ?? 0);
const ORDERS = {
  color: (a, b) => colorRank(a) - colorRank(b) || valueRank(a) - valueRank(b),
  number: (a, b) => valueRank(a) - valueRank(b) || colorRank(a) - colorRank(b),
};
export const SORTS = [['color', 'By colour'], ['number', 'By number'], ['random', 'Random'], ['dealt', 'As dealt']];
const ONE_ROW = { phone: 8, wide: 20 };

/** Random keeps each card where it is while others come and go. Choosing Random again mixes them anew. */
function useSorted(cards, sort) {
  const places = useMemo(() => ({ sort, of: new Map() }), [sort]);
  return useMemo(() => {
    if (sort !== 'random') return ORDERS[sort] ? [...cards].sort(ORDERS[sort]) : cards;
    for (const { id } of cards) if (!places.of.has(id)) places.of.set(id, Math.random()); // Only for looks; the deal itself is secure.
    return [...cards].sort((a, b) => places.of.get(a.id) - places.of.get(b.id));
  }, [cards, sort, places]);
}

export function Hand({ cards, side, sort, playable, chosen, onTap, onInfo }) {
  const sorted = useSorted(cards, sort);
  const isWide = useIsWide();
  const hold = useHold((id) => onInfo(cards.find((card) => card.id === id)));
  const isTwoRows = cards.length > (isWide ? ONE_ROW.wide : ONE_ROW.phone);
  const middle = Math.ceil(sorted.length / 2);
  const rows = isTwoRows ? [sorted.slice(0, middle), sorted.slice(middle)] : [sorted];
  const startsGroup = (row, i) => sort === 'color' && i > 0 && row[i].c !== row[i - 1].c;
  // A mouse wheel only goes up and down, so let it move a wide hand sideways.
  const turnWheel = (event) => !event.deltaX && (event.currentTarget.scrollLeft += event.deltaY);
  return (
    <div className="hand" role="group" data-rows={rows.length} onWheel={turnWheel} aria-label={`Your hand, ${cards.length} ${cards.length === 1 ? 'card' : 'cards'}`} {...hold}>
      <div className="hand-track" style={{ '--all': cards.length }}>
        {rows.map((row, r) => (
          <div key={r} className="hand-row" style={{ '--n': row.length, '--groups': row.filter((_, i) => startsGroup(row, i)).length }}>
            {row.map((card, i) => {
              const canPlay = playable.has(card.id);
              const isChosen = chosen.has(card.id);
              return (
                <Card
                  key={card.id} card={card} side={side} data-card={card.id} onClick={() => onTap(card)}
                  className={`${canPlay ? 'can-play' : ''} ${isChosen ? 'is-chosen' : ''} ${startsGroup(row, i) ? 'starts-group' : ''}`}
                  label={`${cardName(card)}${canPlay ? ', can be played' : ''}${isChosen ? ', chosen' : ''}`}
                />
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
