import { Modal } from './Modal';

interface ConfirmProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm(): void;
  onClose(): void;
}

export function Confirm({ open, title, message, confirmLabel, onConfirm, onClose }: ConfirmProps) {
  return (
    <Modal
      open={open} onClose={onClose} title={title} sub={message} className="confirm-modal"
      footer={<>
        <button className="btn btn-outline" onClick={onClose}>Cancelar</button>
        <button className="btn btn-primary" onClick={() => { onConfirm(); onClose(); }}>{confirmLabel}</button>
      </>}
    >
      <span />
    </Modal>
  );
}
