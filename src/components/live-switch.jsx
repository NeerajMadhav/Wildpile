/** A switch for a room setting. Moves at once when tapped, and moves back only if the host refuses. */
import { useState } from 'react';
import { ask } from '../client/connection.js';
import { useToast } from './shell.jsx';

export function LiveSwitch({ children, checked, type, field }) {
  const [pending, setPending] = useState(null);
  const toast = useToast();
  const change = async (event) => {
    const value = event.target.checked;
    setPending(value);
    await toast.tryTo(ask(type, { [field]: value }));
    setPending(null);
  };
  return <label className="switch"><span>{children}</span><input type="checkbox" checked={pending ?? checked} onChange={change} /></label>;
}
