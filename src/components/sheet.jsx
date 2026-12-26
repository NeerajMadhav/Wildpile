/** A panel over the page. Uses the browser's own dialog, so Escape, focus and screen readers just work. */
import { useEffect, useRef } from 'react';
import { Icon } from './icons.jsx';

export function Sheet({ title, onClose, children, mustChoose = false }) {
  const dialog = useRef(null);
  useEffect(() => {
    const element = dialog.current;
    if (!element.open) element.showModal();
    return () => element.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      className="sheet"
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        if (!mustChoose) onClose();
      }}
      onClick={(event) => event.target === dialog.current && !mustChoose && onClose()}
    >
      <header>
        <h2>{title}</h2>
        {!mustChoose && (
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close"><Icon name="close" /></button>
        )}
      </header>
      <div className="content">{children}</div>
    </dialog>
  );
}
