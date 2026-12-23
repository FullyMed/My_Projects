import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Loader2 } from 'lucide-react';
import { useModalFocus } from '../hooks/useModalFocus';
import { useBackdropClose } from '../hooks/useBackdropClose';

interface ConfirmDialogProps {
  title: string;
  message: React.ReactNode;
  confirmLabel?: string;
  /** Resolves to an error message, or to null when it worked. The dialog closes only then. */
  onConfirm: () => Promise<string | null>;
  onClose: () => void;
}

/**
 * Small confirmation for anything that can't be undone. Portalled to <body> at
 * a higher layer, so it can open on top of the event dialog.
 */
const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  title,
  message,
  confirmLabel = 'Delete',
  onConfirm,
  onClose,
}) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const closeUnlessBusy = () => {
    if (!busy) onClose();
  };
  const { modalRef } = useModalFocus(true, closeUnlessBusy);
  const backdrop = useBackdropClose(closeUnlessBusy);

  const handleConfirm = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    const problem = await onConfirm();
    if (problem === null) {
      onClose();
      return;
    }
    setError(problem);
    setBusy(false);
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
        <div id="confirm-dialog-message" className="text-[0.9375rem] leading-relaxed break-words">
          {message}
        </div>
        {error && (
          <p role="alert" className="mt-4 text-sm font-semibold text-danger">{error}</p>
        )}
        <div className="flex gap-2 mt-6">
          <button type="button" onClick={onClose} disabled={busy} data-autofocus className="btn btn-soft flex-1">
            Cancel
          </button>
          <button type="button" onClick={handleConfirm} aria-disabled={busy} className="btn btn-danger flex-1">
            {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default ConfirmDialog;
