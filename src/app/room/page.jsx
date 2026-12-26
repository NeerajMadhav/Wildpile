import { Suspense } from 'react';
import { RoomScreen } from '../../components/screens/room.jsx';

export const metadata = { title: 'Your table - Wildpile' };

export default function Page() {
  return (
    // The code in the address is only known on the phone, so the prepared page shows this first.
    <Suspense fallback={<main className="page"><p>Finding your seat…</p></main>}>
      <RoomScreen />
    </Suspense>
  );
}
