import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useModalFocus } from '../hooks/useModalFocus';
import { useBackdropClose } from '../hooks/useBackdropClose';

interface DeleteAccountDialogProps {
  onClose: () => void;
}

/**
 * Permanent account deletion. The user must type their email to enable the
 * button, so it can't be triggered by a stray click.
 */
const DeleteAccountDialog: React.FC<DeleteAccountDialogProps> = ({ onClose }) => {
  const { user, deleteAccount } = useAuth();
  const navigate = useNavigate();
  const [typed, setTyped] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');
  const closeUnlessBusy = () => {
    if (!deleting) onClose();
  };
  const { modalRef } = useModalFocus(true, closeUnlessBusy);
  const backdrop = useBackdropClose(closeUnlessBusy);

  const email = user?.email ?? '';
  const matches = typed.trim().toLowerCase() === email.toLowerCase() && email !== '';

  const handleDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!matches || deleting) return;
    setDeleting(true);
    setError('');
    const result = await deleteAccount();
    if (!result.success) {
      setDeleting(false);
      setError(result.error || "We couldn't delete your account. Try again in a moment.");
      return;
    }
    navigate('/', { replace: true });
  };

  return createPortal(
    <div
      className="backdrop-enter fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50"
      role="presentation"
      {...backdrop}
    >
      <div
        ref={modalRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="delete-account-title"
        aria-describedby="delete-account-desc"
        className="modal-pop sheet rounded-[1.75rem] p-6 w-full max-w-sm max-h-full overflow-y-auto shadow-2xl"
      >
        <h3 id="delete-account-title" className="font-display text-2xl leading-tight font-extrabold tracking-tight mb-2">
          Delete your account?
        </h3>
        <p id="delete-account-desc" className="text-[0.9375rem] leading-relaxed mb-5">
          This deletes your account and <strong>all</strong> your tasks, goals and events for good. You can't undo it. If
          you want to keep a copy, close this and choose <strong>Download my data</strong> first.
        </p>

        <form onSubmit={handleDelete}>
          <label htmlFor="delete-confirm-email" className="field-label">
            Type <span className="font-bold break-all">{email}</span> to confirm
          </label>
          <input
            id="delete-confirm-email"
            type="email"
            value={typed}
            onChange={e => setTyped(e.target.value)}
            autoComplete="off"
            data-autofocus
            readOnly={deleting}
            className="field mb-4"
          />

          {error && (
            <p role="alert" className="mb-4 text-sm font-semibold text-danger">{error}</p>
          )}

          <div className="flex gap-2">
            <button type="button" onClick={onClose} disabled={deleting} className="btn btn-soft flex-1">
              Cancel
            </button>
            <button type="submit" disabled={!matches || deleting} className="btn btn-danger flex-1">
              {deleting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              Delete account
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};

export default DeleteAccountDialog;
