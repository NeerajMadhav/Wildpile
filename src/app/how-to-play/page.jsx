import Link from 'next/link';
import { Card } from '../../components/card.jsx';

export const metadata = { title: 'How to play - Wildpile' };

const CARDS = [
  [{ c: 'coral', k: 'num', n: 7 }, 'Number', 'Goes on the same colour or the same number.'],
  [{ c: 'teal', k: 'skip' }, 'Skip', 'The next player misses a turn.'],
  [{ c: 'violet', k: 'reverse' }, 'Reverse', 'Turns go the other way round.'],
  [{ c: 'amber', k: 'draw', n: 2 }, 'Draw cards', 'The next player draws that many and misses a turn.'],
  [{ c: null, k: 'wild' }, 'Wild', 'Goes on anything. You choose the colour.'],
  [{ c: null, k: 'wilddraw', n: 4 }, 'Wild draw', 'You choose the colour and the next player draws.'],
  [{ c: 'coral', k: 'skipall' }, 'Skip everyone', 'You go again. Brutal and Two-Sided decks only.'],
  [{ c: 'teal', k: 'flip' }, 'Flip', 'Every card on the table turns over. Two-Sided deck only.'],
];

export default function Page() {
  return (
    <main className="page">
      <h1>How to play</h1>
      <p><strong>Be the first to get rid of your cards.</strong> On your turn, put down one card that matches the top card by colour, number or symbol. Nothing fits? Draw one.</p>
      <p>Down to one card? Tap <strong>Last card!</strong> before someone catches you.</p>
      <ul className="guide">
        {CARDS.map(([card, title, text]) => (
          <li key={title}><Card card={card} style={{ '--w': '52px' }} /><div><h2>{title}</h2><p>{text}</p></div></li>
        ))}
      </ul>
      <p>Your group decides the rest. Stacking, jumping in, swapping hands and more are in the room’s rules. With <strong>Just Cards</strong>, the app only deals; you agree the rules out loud.</p>
      <Link className="button cta" href="/">Back</Link>
    </main>
  );
}
