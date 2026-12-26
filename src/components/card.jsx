/** One face-up card. A button when `onClick` is given, otherwise just a picture. */
import { memo } from 'react';
import { cardClass } from '../client/guide.js';
import { cardName } from '../client/words.js';
import { Icon, Shape } from './icons.jsx';

const ICONS = new Set(['skip', 'skipall', 'reverse', 'flip', 'wild', 'wildcolor', 'trade', 'wildmate', 'wildpower', 'dare', 'wilddare']);

function valueOf(card) {
  if (ICONS.has(card.k)) return <Icon name={card.k === 'wilddare' ? 'dare' : card.k} width={3} />;
  return card.k === 'num' ? card.n : `+${card.n}`;
}

/** A word on every special card, so nobody has to learn the symbols first. */
const WORDS = { skip: 'Skip', skipall: 'Skip all', reverse: 'Reverse', flip: 'Flip', draw: 'Draw', wild: 'Wild', wilddraw: 'Wild', wildcolor: 'Hunt', dare: 'Dare', wilddare: 'Dare', trade: 'Trade', wildmate: 'Partner', wildpower: 'Power' };

export const Card = memo(function Card({ card, side = 'light', onClick, className = '', label, elementRef, ...rest }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      ref={elementRef}
      type={onClick ? 'button' : undefined}
      role={onClick ? undefined : 'img'}
      className={`card ${className}`}
      data-c={card.c ?? 'wild'}
      data-side={side}
      data-class={cardClass(card)}
      data-x={card.x === true ? 'wild' : card.x}
      data-masked={card.m || undefined}
      aria-label={label ?? cardName(card)}
      onClick={onClick}
      {...rest}
    >
      <span className="corner" aria-hidden="true">{valueOf(card)}<Shape of={card.c} /></span>
      <Shape of={card.c} className="shape" />
      <span className={`value ${card.k === 'num' && (card.n === 6 || card.n === 9) ? 'is-marked' : ''}`} aria-hidden="true">{valueOf(card)}</span>
      {card.x && <span className="second" data-c={card.x === true ? 'wild' : card.x} aria-hidden="true"><Icon name="power" width={3} /></span>}
      {card.r && <span className="charge" aria-hidden="true"><Icon name="power" width={3} /></span>}
      {card.m && <span className="mask" aria-hidden="true"><Icon name="mask" width={2.6} /></span>}
      {WORDS[card.k] && <span className="word" aria-hidden="true">{WORDS[card.k]}</span>}
    </Tag>
  );
});
