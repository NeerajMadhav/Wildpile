/** The middle of the table: the draw pile, the played cards, and what counts right now (colour, direction, penalty). */
import { cardName, COLOR_NAMES, plainName } from '../client/words.js';
import { useHold } from '../client/use-hold.js';
import { Card } from './card.jsx';
import { Icon, Shape } from './icons.jsx';

const LOW_PILE = 10;

/** While dealing, `dealing` says how many cards have left the pile; the top card turns over last. */
export function Middle({ game, onDraw, canDraw, dealing, onInfo }) {
  const hold = useHold(() => onInfo(game.top));
  const isDealing = Boolean(dealing);
  const cards = isDealing ? [] : [...game.under, ...(game.top ? [game.top] : [])];
  const left = game.pile + (isDealing ? dealing.total - dealing.dealt + 1 : 0);
  return (
    <section className="middle" aria-label="Table">
      <button
        type="button" className={`pile back ${canDraw ? 'can-draw' : ''}`} data-spot="pile" data-depth={Math.min(3, Math.ceil(left / 25))} onClick={onDraw}
        aria-label={`Draw a card. ${left} left in the pile`}
      >
        <span className="pile-name" aria-hidden="true">Draw</span><b className={left <= LOW_PILE ? 'is-low' : ''}>{left}</b>
      </button>
      <div className="discard" data-spot="discard" {...hold}>
        {cards.map((card) => (card === game.top
          ? <Card key={card.id} card={card} side={game.side} data-card={card.id} label={`Top card: ${cardName(card)}`} onClick={() => onInfo(card)} />
          : <Card key={card.id} card={card} side={game.side} aria-hidden />))}
        {game.claim && <div className="claimed back"><span className="says">“{plainName(game.claim.face)}”</span></div>}
      </div>
      <div className="facts">
        {!isDealing && game.color && <span key={game.color} className="now-color" data-c={game.color}><Shape of={game.color} />{COLOR_NAMES[game.color]}</span>}
        <span className={`direction ${game.direction < 0 ? 'is-back' : ''}`}><Icon name="direction" /><span className="hidden">{game.direction > 0 ? 'Turns go down the list' : 'Turns go up the list'}</span></span>
        {game.lapLeft !== null && game.lapLeft !== undefined && <strong className="laps">{game.lapLeft === 0 ? 'Last turn' : `${game.lapLeft} left`}</strong>}
        {game.penalty && <strong key={game.penalty.total} className="penalty">{game.penalty.untilColor ? 'Draw until colour' : `+${game.penalty.total}`}</strong>}
      </div>
    </section>
  );
}
