import { useEffect, type ReactNode } from 'react';
import { Icon } from './Icon';

interface SidePanelProps {
  open: boolean;
  onClose(): void;
  title: string;
  sub?: string;
  children: ReactNode;
  footer?: ReactNode;
  /** Tamaño del panel: normal (430px), wide (640px) o xl (980px). */
  size?: 'wide' | 'xl';
}

/** Panel lateral deslizable usado por cortes y guías de traslado (clases `.side-panel` del mockup). */
export function SidePanel({ open, onClose, title, sub, children, footer, size }: SidePanelProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <div className={'modal-layer' + (open ? ' is-open' : '')} aria-hidden={!open}>
      <div className="modal-backdrop" onClick={onClose} />
      {open && (
        <aside className={'side-panel' + (size ? ' side-panel-' + size : '')} role="dialog" aria-modal="true" aria-label={title}>
          <header className="side-head">
            <div><h3>{title}</h3>{sub && <p className="modal-sub">{sub}</p>}</div>
            <button className="icon-btn" onClick={onClose} aria-label="Cerrar"><Icon name="i-x" /></button>
          </header>
          <div className="side-body">{children}</div>
          {footer && <footer className="side-foot">{footer}</footer>}
        </aside>
      )}
    </div>
  );
}
