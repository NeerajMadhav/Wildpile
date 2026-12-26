import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="page">
      <h1>That page isn’t in the deck</h1>
      <p>The link may be old or mistyped.</p>
      <Link className="button cta" href="/">Go to Wildpile</Link>
    </main>
  );
}
