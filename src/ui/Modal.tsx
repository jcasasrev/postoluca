import { useEffect, type ReactNode } from 'react';
import { Icon } from './Icon';

interface ModalProps {
  open: boolean;
  onClose(): void;
  title: string;
  sub?: string;
  className?: string;
  children: ReactNode;
  footer?: ReactNode;
}

export function Modal({ open, onClose, title, sub, className = '', children, footer }: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <div className={'modal-layer' + (open ? ' is-open' : '')} aria-hidden={!open}>
      <div className="modal-backdrop" onClick={onClose} />
      {open && (
        <div className={'modal ' + className} role="dialog" aria-modal="true" aria-label={title}>
          <header className="modal-head">
            <div>
              <h3>{title}</h3>
              {sub && <p className="modal-sub">{sub}</p>}
            </div>
            <button className="icon-btn" onClick={onClose} aria-label="Cerrar">
              <Icon name="i-x" />
            </button>
          </header>
          {children}
          {footer && <footer className="modal-actions">{footer}</footer>}
        </div>
      )}
    </div>
  );
}
