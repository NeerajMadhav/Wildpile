'use client';
/** Shown if a screen crashes. The seat is safe on the host, so reloading returns to the same hand. */
import { useEffect } from 'react';

export default function ErrorScreen({ error }) {
  useEffect(() => {
    // After an update an old page can miss a file. One refresh fixes that, so do it once by itself.
    if (!/chunk|import/i.test(`${error?.name} ${error?.message}`)) return;
    try {
      if (sessionStorage.getItem('wildpile.reloaded')) return;
      sessionStorage.setItem('wildpile.reloaded', '1');
      location.reload();
    } catch {
      // The button below still works.
    }
  }, [error]);
  return (
    <main className="page">
      <h1>Something slipped</h1>
      <p>Your seat and cards are safe. Reload to carry on.</p>
      <button type="button" className="button" onClick={() => location.reload()}>Reload and return</button>
    </main>
  );
}
