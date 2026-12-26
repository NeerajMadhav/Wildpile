/** Name and character: asked once when joining, and changeable at the table. */
import { useState } from 'react';
import { AVATAR_PARTS, makeAvatar, readAvatar } from '../engine/avatars.js';
import { ask } from '../client/connection.js';
import { useLive, usePrefs } from '../client/hooks.js';
import { setPrefs, suggestAvatar, suggestName } from '../client/prefs.js';
import { Avatar, FACE_COLORS, PART_NAMES } from './avatar.jsx';
import { Sheet } from './sheet.jsx';
import { useToast } from './shell.jsx';

export function useProfile(current) {
  const prefs = usePrefs();
  const [name, setName] = useState(() => current?.name ?? (prefs.name || suggestName()));
  const [avatar, setAvatar] = useState(() => current?.avatar ?? prefs.avatar ?? suggestAvatar());
  const save = () => {
    const who = { name: name.trim(), avatar };
    setPrefs(who);
    return who;
  };
  return { name, setName, avatar, setAvatar, save, isReady: name.trim().length > 0 };
}

const ROWS = { color: 'Colour', body: 'Shape', face: 'Face', extra: 'Extra' };

function CharacterPicker({ value, onChange }) {
  const parts = readAvatar(value);
  return (
    <div className="character">
      {Object.entries(ROWS).map(([key, title]) => (
        <div key={key} role="radiogroup" aria-label={title} className="character-row">
          <span aria-hidden="true">{title}</span>
          <div>
            {Array.from({ length: AVATAR_PARTS[key] }, (_, i) => (
              <button key={i} type="button" role="radio" aria-checked={parts[key] === i} aria-label={PART_NAMES[key][i]} onClick={() => onChange(makeAvatar({ ...parts, [key]: i }))}>
                {key === 'color' ? <i style={{ background: FACE_COLORS[i] }} /> : <Avatar index={makeAvatar({ ...parts, [key]: i })} size={34} />}
              </button>
            ))}
          </div>
        </div>
      ))}
      <button type="button" className="button quiet" onClick={() => onChange(suggestAvatar())}>Surprise me</button>
    </div>
  );
}

export function ProfileFields({ profile, startsOpen = false }) {
  const [isOpen, setIsOpen] = useState(startsOpen);
  return (
    <>
      <div className="row profile">
        <button type="button" className="avatar-pick" onClick={() => setIsOpen(!isOpen)} aria-expanded={isOpen} aria-label="Change character">
          <Avatar index={profile.avatar} size={56} />
        </button>
        <label className="field grow">Your name
          <input value={profile.name} onChange={(event) => profile.setName(event.target.value)} onFocus={(event) => event.target.select()} maxLength={40} autoComplete="nickname" enterKeyHint="go" />
        </label>
      </div>
      {isOpen && <CharacterPicker value={profile.avatar} onChange={profile.setAvatar} />}
    </>
  );
}

/** Changing your name or character while sitting at a table. */
export function ProfileSheet({ onClose }) {
  const { players, me } = useLive();
  const profile = useProfile(players.find((p) => p.id === me));
  const toast = useToast();
  const save = async (event) => {
    event.preventDefault();
    if (await toast.tryTo(ask('profile', profile.save()))) onClose();
  };
  return (
    <Sheet title="You at the table" onClose={onClose}>
      <form className="stack" onSubmit={save}>
        <ProfileFields profile={profile} startsOpen />
        <button className="button big" disabled={!profile.isReady}>Save</button>
      </form>
    </Sheet>
  );
}
