/** The "i" button: every card and rule in this game. And one card explained, for when a card is pressed and held. */
import { cardsInPlay, cardClass, CLASS_NAMES, explainCard, howItWorks, rulesInWords } from '../../client/guide.js';
import { cardName, COLOR_NAMES, plainName } from '../../client/words.js';
import { Card } from '../card.jsx';
import { Shape } from '../icons.jsx';
import { Sheet } from '../sheet.jsx';

const TITLES = { number: 'Number cards', action: 'Action cards', power: 'Power cards' };
/** In the list, a card stands for all four colours, so its name leaves the colour out. */
const kindName = (card) => {
  const name = plainName({ ...card, c: null });
  const kind = [card.x && 'with power', card.r && 'that recharge', card.m && 'masked'].filter(Boolean).join(', ');
  if (kind) return `${card.k === 'num' ? 'Numbers' : name.charAt(0).toUpperCase() + name.slice(1)}, ${kind}`;
  if (card.k === 'num') return card.n === 7 || card.n === 0 ? `Number ${card.n}` : 'Numbers';
  return name.charAt(0).toUpperCase() + name.slice(1);
};
const inList = (card, room) => (card.c ? [...explainCard(card, room).slice(0, -1), card.k === 'num' ? 'Goes on the same colour or number.' : 'Goes on the same colour or symbol.'] : explainCard(card, room));

export function Guide({ room, onClose }) {
  const isFree = room.mode === 'free';
  return (
    <Sheet title="Cards and rules" onClose={onClose}>
      <p>{isFree ? 'The app deals and keeps hands secret. Your group decides what is allowed.' : 'Match the top card by colour, number or symbol. First to run out of cards wins. Press and hold any card to see what it does.'}</p>
      {howItWorks(room).map((line) => <p key={line}>{line}</p>)}
      <ul className="color-key" aria-label="The four colours">{Object.entries(COLOR_NAMES).map(([c, name]) => <li key={c} data-c={c}><Shape of={c} />{name}</li>)}</ul>
      {cardsInPlay(room).map(([name, cards]) => (
        <section key={name} className="stack">
          <h3>{TITLES[name]}</h3>
          <ul className="guide">
            {cards.map((card) => (
              <li key={`${card.side}${card.k}${card.n}${Boolean(card.x)}${card.r}${card.m}`}><Card card={card} side={card.side} style={{ '--w': '56px' }} /><div><h4>{kindName(card)}{card.side === 'dark' && ' (dark side)'}</h4><p>{(isFree ? explainCard(card, room).slice(0, 1) : inList(card, room)).join(' ')}</p></div></li>
            ))}
          </ul>
        </section>
      ))}
      <section className="stack">
        <h3>Rules in this game: {room.label}</h3>
        {room.surpriseLabel && <p className="surprise">Surprise rule: {room.surpriseLabel}</p>}
        <dl className="rule-list">{rulesInWords(room).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        {room.note && <div className="note"><strong>Our own rules</strong><p>{room.note}</p></div>}
      </section>
    </Sheet>
  );
}

/** `onPlay` is given only when this card can be played right now. */
export function CardInfo({ card, side, room, onPlay, onClose }) {
  const name = cardName(card);
  return (
    <Sheet title={name.charAt(0).toUpperCase() + name.slice(1)} onClose={onClose}>
      <div className="card-info">
        <Card card={card} side={side} style={{ '--w': '104px' }} />
        <div className="stack"><strong className="card-class" data-class={cardClass(card)}>{CLASS_NAMES[cardClass(card)]}</strong>{explainCard(card, room).map((line) => <p key={line}>{line}</p>)}</div>
      </div>
      {onPlay && <button type="button" className="button big" onClick={onPlay}>Play it now</button>}
    </Sheet>
  );
}
