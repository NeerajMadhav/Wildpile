/** The frame around every page. Uses fonts already on the phone, so nothing is downloaded for text. */
import { Shell } from '../components/shell.jsx';
import '../styles/base.css';
import '../styles/cards.css';
import '../styles/lobby.css';
import '../styles/table.css';
import '../styles/moments.css';

export const metadata = {
  title: 'Wildpile',
  description: 'Your friends, your rules, one wild pile. A card game for 2 to 15 friends, with or without internet.',
  manifest: '/manifest.webmanifest',
  icons: { icon: '/icon.svg' },
};
export const viewport = {
  width: 'device-width', initialScale: 1, viewportFit: 'cover',
  themeColor: [{ media: '(prefers-color-scheme: light)', color: '#f5f1fb' }, { media: '(prefers-color-scheme: dark)', color: '#1e1230' }],
};

export default function Layout({ children }) {
  return (
    // The saved look is applied to <html> on the phone, so it can differ from the prepared page.
    <html lang="en" suppressHydrationWarning>
      <body>
        <noscript>Wildpile needs JavaScript and a recent browser.</noscript>
        <Shell>{children}</Shell>
        <script src="/old-browser.js" defer />
      </body>
    </html>
  );
}
