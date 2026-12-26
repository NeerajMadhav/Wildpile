/**
 * Loads a screen part only when it is first needed. Used instead of next/dynamic because React holds back
 * parts loaded that way for 300 ms, which makes a tap feel slow. `Part.preload()` fetches it early.
 */
import { useEffect, useState } from 'react';

export function onDemand(load, placeholder = null) {
  let Loaded = null;
  let loading = null;
  const start = () => {
    loading ??= load().then(
      (component) => (Loaded = component),
      (error) => {
        loading = null; // Lets the next try start again.
        throw error;
      },
    );
    return loading;
  };

  function Part(props) {
    const [, setState] = useState(null);
    useEffect(() => {
      if (Loaded) return;
      start().then(
        () => setState('ready'),
        // Thrown while drawing, so the crash screen can offer a reload.
        (error) => setState(() => { throw error; }),
      );
    }, []);
    return Loaded ? <Loaded {...props} /> : placeholder;
  }
  Part.preload = () => start().catch(() => {});
  return Part;
}
