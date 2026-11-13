import { useEffect, useRef } from 'react';
import '../cardWorkspace.css';

function OpenCardModal({ title, id, onClose, children }) {
  const dialog = useRef(null);
  const close = useRef(onClose); close.current = onClose;
  useEffect(() => {
    const node = dialog.current, previous = document.activeElement, overflow = document.body.style.overflow;
    node.showModal(); document.body.style.overflow = 'hidden';
    return () => { node.close(); document.body.style.overflow = overflow; if (previous?.isConnected) previous.focus(); };
  }, []);
  function keepFocusInDialog(event) {
    if (event.key !== 'Tab') return;
    const node = dialog.current;
    const controls = [...node.querySelectorAll('a[href], button, input, select, textarea, summary, [tabindex], [contenteditable="true"]')]
      .filter(control => control.tabIndex >= 0 && !control.matches(':disabled') && !control.closest('[inert]')
        && control.getClientRects().length > 0 && getComputedStyle(control).visibility !== 'hidden');
    const first = controls[0], last = controls[controls.length - 1];
    if (!first) { event.preventDefault(); node.focus(); return; }
    const focused = document.activeElement;
    if (focused === node || !node.contains(focused) || (event.shiftKey ? focused === first : focused === last)) {
      event.preventDefault(); (event.shiftKey ? last : first).focus();
    }
  }
  return <dialog ref={dialog} className="card-workspace-modal" aria-labelledby={`${id}-title`} id={id}
    onKeyDown={keepFocusInDialog} onCancel={event => { event.preventDefault(); close.current(); }}>
    <header className="card-workspace-modal-header"><h2 id={`${id}-title`}>{title}</h2><button type="button" className="secondary-button" aria-label="Detayları kapat" onClick={onClose}>Kapat ×</button></header>
    <div className="card-workspace-modal-body">{children}</div>
  </dialog>;
}

// Closed dialogs have no mounted children, so hidden details cannot issue reads.
export default function CardWorkspaceModal({ open, ...props }) {
  return open ? <OpenCardModal {...props} /> : null;
}
