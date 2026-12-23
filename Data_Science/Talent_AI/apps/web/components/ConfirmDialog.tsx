"use client";

import { useEffect, useRef } from "react";
import { Button } from "@/components/ui";

/** Asks before something is deleted. A native <dialog>, so Escape closes it,
 * the page behind can't be reached, and focus goes back to the button that
 * opened it. "Keep it" comes first, so Enter by accident deletes nothing. */
export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  body: string;
  confirmLabel: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="confirm-title"
      aria-describedby="confirm-body"
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-sheet bg-surface p-6 text-foreground shadow-sheet"
    >
      <h2 id="confirm-title" className="text-lg font-bold">
        {title}
      </h2>
      <p id="confirm-body" className="mt-2 text-sm text-muted">
        {body}
      </p>
      <div className="mt-6 flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          Keep it
        </Button>
        <Button
          variant="danger"
          onClick={() => {
            onClose();
            onConfirm();
          }}
        >
          {confirmLabel}
        </Button>
      </div>
    </dialog>
  );
}
