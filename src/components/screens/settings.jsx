/** Choices for this phone only. */
import { useState } from 'react';
import { clearEverything, setPrefs } from '../../client/prefs.js';
import { usePrefs } from '../../client/hooks.js';
import { SORTS } from '../hand.jsx';
import { Sheet } from '../sheet.jsx';

function Switch({ name, label, help }) {
  const prefs = usePrefs();
  return (
    <label className="switch">
      <span>{label}{help && <small className="hint">{help}</small>}</span>
      <input type="checkbox" checked={prefs[name]} onChange={(event) => setPrefs({ [name]: event.target.checked })} />
    </label>
  );
}

export function Settings({ onClose, canClear = false }) {
  const { theme, sort } = usePrefs();
  const [isSure, setIsSure] = useState(false);
  return (
    <Sheet title="Settings" onClose={onClose}>
      <div className="stack">
        <Switch name="sound" label="Sound" />
        <Switch name="vibrate" label="Vibration" help="On phones that support it" />
        <Switch name="hints" label="Hints for new cards" />
        <Switch name="reactions" label="Show friends’ reactions" />
        <Switch name="confirm" label="Tap twice to play" help="Avoids playing a card by accident" />
        <Switch name="lite" label="Lighter mode" help="Fewer effects, less battery" />
      </div>
      <label className="field">Sort my cards
        <select value={sort} onChange={(event) => setPrefs({ sort: event.target.value })}>
          {SORTS.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </label>
      <label className="field">Look
        <select value={theme} onChange={(event) => setPrefs({ theme: event.target.value })}>
          <option value="auto">Same as my phone</option><option value="light">Light</option><option value="dark">Dark</option>
        </select>
      </label>
      {canClear && (
        <button type="button" className="button quiet danger" onClick={() => (isSure ? (clearEverything(), onClose()) : setIsSure(true))}>
          {isSure ? 'Tap again to clear name, presets and seat' : 'Clear Wildpile data'}
        </button>
      )}
    </Sheet>
  );
}
