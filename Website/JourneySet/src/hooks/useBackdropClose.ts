import { useRef } from 'react';
import type React from 'react';

/**
 * Closes a dialog on a click that both starts and ends on its backdrop. A plain
 * `onClick` also fires when text is selected inside the dialog and the mouse is
 * let go outside it, which closed the dialog and lost what was typed.
 */
export const useBackdropClose = (onClose: () => void) => {
  const startedOnBackdrop = useRef(false);
  return {
    onMouseDown: (e: React.MouseEvent) => {
      startedOnBackdrop.current = e.target === e.currentTarget;
    },
    onClick: (e: React.MouseEvent) => {
      if (startedOnBackdrop.current && e.target === e.currentTarget) onClose();
    },
  };
};
