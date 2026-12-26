/** Choosing how to play: a style first, two quick choices, and everything else behind Customize. */
import { useMemo, useState } from 'react';
import { DECKS } from '../../engine/cards.js';
import { PRESETS, presetRules, readPreset } from '../../engine/presets.js';
import { checkRules, RULE_GROUPS, RULES } from '../../engine/rules.js';
import { ask } from '../../client/connection.js';
import { setPrefs } from '../../client/prefs.js';
import { useLive, usePrefs } from '../../client/hooks.js';
import { Icon } from '../icons.jsx';
import { LiveSwitch } from '../live-switch.jsx';
import { Sheet } from '../sheet.jsx';
import { useToast } from '../shell.jsx';

const BY_KEY = Object.fromEntries(RULES.map((rule) => [rule.key, rule]));
const UP_FRONT = ['startingCards', 'stacking', 'turnSeconds', 'roundMinutes', 'midJoin'];
const REMOVABLE = [['num', 'Numbers'], ['skip', 'Skip'], ['skipall', 'Skip everyone'], ['reverse', 'Reverse'], ['draw', 'Draw cards'], ['trade', 'Trade'], ['dare', 'Dare'], ['flip', 'Flip'], ['wild', 'Wild'], ['wilddraw', 'Wild draw'], ['wildcolor', 'Draw until colour'], ['wildmate', 'Wild partner'], ['wilddare', 'Wild dare'], ['wildpower', 'Wild power']];

function Stepper({ rule, value, onChange }) {
  const clamp = (n) => Math.min(rule.max, Math.max(rule.min, n));
  return (
    <div className="stepper">
      <button type="button" disabled={value <= rule.min} onClick={() => onChange(clamp(value - 1))} aria-label={`Less: ${rule.label}`}>−</button>
      <input inputMode="numeric" aria-label={rule.label} value={value} onChange={(event) => onChange(clamp(Number.parseInt(event.target.value, 10) || rule.min))} />
      <button type="button" disabled={value >= rule.max} onClick={() => onChange(clamp(value + 1))} aria-label={`More: ${rule.label}`}>+</button>
    </div>
  );
}

function RuleControl({ rule, value, problem, onChange }) {
  const help = <small className="hint">{rule.help}{value === 0 && rule.zeroLabel ? ` Now: ${rule.zeroLabel.toLowerCase()}.` : ''}</small>;
  const error = problem && <p className="error" role="alert">{problem}</p>;
  if (rule.type === 'toggle') {
    return <div><label className="switch"><span>{rule.label}{help}</span><input type="checkbox" checked={value} onChange={(event) => onChange(event.target.checked)} /></label>{error}</div>;
  }
  if (rule.type === 'choice') {
    return (
      <div><label className="field">{rule.label}
        <select value={String(value)} onChange={(event) => onChange(rule.options.find(([option]) => String(option) === event.target.value)[0])}>
          {rule.options.map(([option, label]) => <option key={option} value={String(option)}>{label}</option>)}
        </select>{help}
      </label>{error}</div>
    );
  }
  return <div><div className="row"><div className="grow"><strong>{rule.label}</strong><br />{help}</div><Stepper rule={rule} value={value} onChange={onChange} /></div>{error}</div>;
}

export function RulePicker({ onClose }) {
  const { room } = useLive();
  const { presets } = usePrefs();
  const toast = useToast();
  const [draft, setDraft] = useState({ mode: room.mode, label: room.label, rules: room.rules, note: room.note, removedKinds: room.removedKinds });
  const [presetName, setPresetName] = useState('');
  const { problems } = useMemo(() => checkRules(draft.rules), [draft.rules]);
  const problemFor = (key) => problems.find((p) => p.key === key)?.message;
  const isFree = draft.mode === 'free';
  // Presets saved by an older version may no longer fit, so only sound ones are offered.
  const saved = presets.map(readPreset).filter(Boolean);
  const styles = [...PRESETS.map((p) => ({ ...p, rules: presetRules(p) })), ...saved.map((p) => ({ ...p, tagline: 'Saved on this phone', isMine: true }))];

  const change = (key, value) => setDraft((d) => ({ ...d, label: d.label.endsWith('*') || d.mode === 'free' ? d.label : `${d.label}*`, rules: { ...d.rules, [key]: value } }));
  const control = (key) => <RuleControl key={key} rule={BY_KEY[key]} value={draft.rules[key]} problem={problemFor(key)} onChange={(value) => change(key, value)} />;
  const kindsInDeck = new Set([...DECKS[draft.rules.deck].light(), ...(DECKS[draft.rules.deck].dark?.() ?? [])].map((face) => face.k));

  const save = async () => {
    const isSaved = await toast.tryTo(ask('setup', { ...draft, removedKinds: draft.removedKinds.filter((k) => kindsInDeck.has(k)) }));
    if (isSaved) onClose();
  };
  const savePreset = () => {
    const label = presetName.trim().slice(0, 30);
    setPrefs({ presets: [...presets.filter((p) => p.label !== label), { key: `mine-${label}`, mode: draft.mode, label, rules: draft.rules }].slice(-20) });
    setDraft((d) => ({ ...d, label }));
    setPresetName('');
    toast(`Saved “${label}” on this phone`);
  };

  return (
    <Sheet title="How are we playing?" onClose={onClose}>
      <div className="styles" role="radiogroup" aria-label="Style">
        {styles.map((style) => {
          const isChosen = draft.label.replace(/\*$/, '') === style.label;
          return (
            <div key={style.key} className="style-option">
              <button type="button" role="radio" aria-checked={isChosen} onClick={() => setDraft((d) => ({ ...d, mode: style.mode, label: style.label, rules: { ...style.rules } }))}>
                <strong>{style.label}{isChosen && draft.label.endsWith('*') && ' (changed)'}</strong><small>{style.tagline}</small>
              </button>
              {style.isMine && <button type="button" className="icon-button" aria-label={`Delete ${style.label}`} onClick={() => setPrefs({ presets: presets.filter((p) => p.label !== style.label) })}><Icon name="close" /></button>}
            </div>
          );
        })}
      </div>

      {control('startingCards')}
      {isFree ? control('deck') : control('stacking')}
      {!isFree && control('turnSeconds')}
      {!isFree && control('roundMinutes')}
      {control('midJoin')}
      {isFree && control('emptyPile')}
      {isFree && (
        <fieldset className="kinds"><legend>Cards to play with</legend>
          {REMOVABLE.filter(([kind]) => kindsInDeck.has(kind)).map(([kind, label]) => (
            <label key={kind} className="chip"><input type="checkbox" checked={!draft.removedKinds.includes(kind)}
              onChange={(event) => setDraft((d) => ({ ...d, removedKinds: event.target.checked ? d.removedKinds.filter((k) => k !== kind) : [...d.removedKinds, kind] }))} />{label}</label>
          ))}
        </fieldset>
      )}
      {!isFree && (
        <details className="customize">
          <summary>Customize every rule</summary>
          {RULE_GROUPS.map((group) => (
            <section key={group.key} className="stack">
              <h3>{group.label}</h3>
              {RULES.filter((rule) => rule.group === group.key && !UP_FRONT.includes(rule.key)).map((rule) => control(rule.key))}
            </section>
          ))}
        </details>
      )}
      {!isFree && (
        <LiveSwitch type="setup" field="surprise" checked={room.surprise}>Surprise rule each round<small className="hint">{room.surpriseLabel ? `Next: ${room.surpriseLabel}. ` : ''}A random twist everyone sees before the deal.</small></LiveSwitch>
      )}
      {room.surpriseLabel && !isFree && <button type="button" className="button quiet" onClick={() => toast.tryTo(ask('setup', { surprise: true }))}>Pick another surprise</button>}
      <LiveSwitch type="setup" field="reactions" checked={room.reactions}>Reactions</LiveSwitch>
      <label className="field">Our own rules
        <textarea rows={3} maxLength={500} value={draft.note} onChange={(event) => setDraft((d) => ({ ...d, note: event.target.value }))} />
        <small>Everyone can read this. The app shows it but can’t enforce it. For very different rules, use Just Cards.</small>
      </label>
      <div className="row">
        <label className="field grow">Save these rules as<input value={presetName} maxLength={30} onChange={(event) => setPresetName(event.target.value)} /></label>
        <button type="button" className="button quiet save-preset" disabled={!presetName.trim() || problems.length > 0} onClick={savePreset}>Save</button>
      </div>
      <div className="sheet-actions"><button type="button" className="button big" disabled={problems.length > 0} onClick={save}>{room.phase === 'playing' ? 'Use from the next round' : 'Use these rules'}</button></div>
    </Sheet>
  );
}
