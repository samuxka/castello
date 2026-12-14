import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { MoreVertical } from 'lucide-react';
import './directoryActions.css';

type Action = { label: string; icon: ReactNode; onSelect: () => void; danger?: boolean };

export function DirectoryActions({ label, actions, disabled }: { label: string; actions: Action[]; disabled?: boolean }) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  useLayoutEffect(() => {
    const anchor = trigger.current;
    const menu = popup.current;
    if (!open || !anchor || !menu) return;
    const rect = anchor.getBoundingClientRect();
    const top = rect.bottom + menu.offsetHeight + 8 < window.innerHeight
      ? rect.bottom + 5 : Math.max(8, rect.top - menu.offsetHeight - 5);
    menu.style.top = top + 'px';
    menu.style.left = Math.max(8, Math.min(rect.right - menu.offsetWidth, window.innerWidth - menu.offsetWidth - 8)) + 'px';
    menu.querySelector('button')?.focus({ preventScroll: true });

    function closeOutside(event: PointerEvent) {
      if (event.target instanceof Node && !anchor?.contains(event.target) && !menu?.contains(event.target)) setOpen(false);
    }
    const close = () => setOpen(false);
    document.addEventListener('pointerdown', closeOutside);
    window.addEventListener('resize', close);
    window.addEventListener('scroll', close, true);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      window.removeEventListener('resize', close);
      window.removeEventListener('scroll', close, true);
    };
  }, [open]);

  function run(action: () => void) {
    trigger.current?.focus({ preventScroll: true });
    setOpen(false);
    action();
  }

  return <>
    <button ref={trigger} className="directory-actions-trigger" type="button" disabled={disabled} aria-expanded={open}
      aria-controls={open ? id : undefined} aria-label={label} onClick={() => setOpen(!open)}>
      <MoreVertical size={18} aria-hidden="true" />
    </button>
    {open && createPortal(
      <div id={id} ref={popup} className="directory-actions-menu" role="group" aria-label={label}
        onBlur={event => {
          if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget) && event.relatedTarget !== trigger.current) setOpen(false);
        }} onKeyDown={event => {
          if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); trigger.current?.focus({ preventScroll: true }); setOpen(false); }
        }}>
        {actions.map(action => <button key={action.label} type="button"
          className={action.danger ? 'directory-actions-danger' : undefined}
          onClick={() => run(action.onSelect)}>{action.icon}{action.label}</button>)}
      </div>, document.body)}
  </>;
}
