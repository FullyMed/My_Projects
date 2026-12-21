import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Loader2 } from 'lucide-react';
import { useModalFocus } from '../hooks/useModalFocus';
import { useBackdropClose } from '../hooks/useBackdropClose';

interface ConfirmDialogProps {
  title: string;
  message: React.ReactNode;
  confirmLabel?: string;
  /** Resolves when the action settles; the dialog shows a spinner meanwhile. */
  onConfirm: () => Promise<unknown> | void;
  onCancel: () => void;
}

/**
 * Small destructive-action confirmation. Portalled to <body> so it can sit on
 * top of another modal (e.g. the event modal) without either modal's
 * Escape/Tab handling seeing the other's key events.
 */
const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  title,
  message,
  confirmLabel = 'Delete',
  onConfirm,
  onCancel,
}) => {
  const [busy, setBusy] = useState(false);
  const closeUnlessBusy = () => {
    if (!busy) onCancel();
  };
  const { modalRef } = useModalFocus(true, closeUnlessBusy);
  const backdrop = useBackdropClose(closeUnlessBusy);

  const handleConfirm = async () => {
    setBusy(true);
    try {
      await onConfirm();
    } finally {
      setBusy(false);
    }
  };

  return createPortal(
    <div
      className="backdrop-enter fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-[60]"
      role="presentation"
      {...backdrop}
    >
      <div
        ref={modalRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby="confirm-dialog-message"
        className="modal-pop sheet rounded-[1.75rem] p-6 w-full max-w-sm shadow-2xl"
      >
        <h3 id="confirm-dialog-title" className="font-display text-2xl leading-tight font-extrabold tracking-tight mb-2">
          {title}
        </h3>
        <div id="confirm-dialog-message" className="text-[0.9375rem] leading-relaxed mb-6 break-words">
          {message}
        </div>
        <div className="flex gap-2">
          <button
            onClick={onCancel}
            disabled={busy}
            data-autofocus
            className="btn btn-soft flex-1"
          >
            Cancel
          </button>
          <button
            onClick={handleConfirm}
            disabled={busy}
            className="btn btn-danger flex-1"
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default ConfirmDialog;
