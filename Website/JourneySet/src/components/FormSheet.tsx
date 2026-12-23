import React, { useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Loader2 } from 'lucide-react';
import { useModalFocus } from '../hooks/useModalFocus';
import { useBackdropClose } from '../hooks/useBackdropClose';

interface FormSheetProps {
  title: string;
  submitLabel: string;
  /** Resolves to an error message, or to null when it was saved. The dialog closes only then. */
  onSubmit: () => Promise<string | null>;
  onClose: () => void;
  /** Something was typed or changed: a stray tap beside the dialog doesn't throw it away. */
  changed: boolean;
  /** An extra button on the left, such as Delete. */
  extra?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * The dialog for adding or editing something: a bottom sheet on phones, a
 * centred card from `xs` up. It can't be closed while it's saving, so an answer
 * never arrives after the form is gone.
 */
const FormSheet: React.FC<FormSheetProps> = ({ title, submitLabel, onSubmit, onClose, changed, extra, children }) => {
  const titleId = useId();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const closeUnlessSaving = () => {
    if (!saving) onClose();
  };
  const { modalRef } = useModalFocus(true, closeUnlessSaving);
  const backdrop = useBackdropClose(() => {
    if (!changed) closeUnlessSaving();
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setError(null);
    const problem = await onSubmit();
    if (problem === null) {
      onClose();
      return;
    }
    setError(problem);
    setSaving(false);
  };

  return createPortal(
    <div
      className="backdrop-enter fixed inset-0 bg-black/50 flex items-end xs:items-center justify-center xs:p-4 z-50"
      role="presentation"
      {...backdrop}
    >
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="sheet rounded-t-[1.75rem] xs:rounded-[1.75rem] w-full xs:max-w-md max-h-[92dvh] overflow-y-auto overscroll-contain shadow-2xl sheet-enter pb-safe"
      >
        <div className="p-5 xs:p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 id={titleId} className="font-display text-2xl font-extrabold tracking-tight">
              {title}
            </h3>
            <button type="button" onClick={onClose} disabled={saving} aria-label="Close" className="icon-btn -mr-2">
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <form onSubmit={handleSubmit}>
            <div className="space-y-4">{children}</div>

            {error && (
              <p role="alert" className="mt-4 text-sm font-semibold text-danger">{error}</p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 mt-6">
              {extra ?? <span />}
              <div className="flex gap-2">
                <button type="button" onClick={onClose} disabled={saving} className="btn btn-soft">
                  Cancel
                </button>
                <button type="submit" aria-disabled={saving} className="btn btn-solid">
                  {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  {submitLabel}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default FormSheet;
