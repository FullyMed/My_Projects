import { useEffect, useRef } from 'react';

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

interface OpenModal {
  element: HTMLElement;
  close: () => void;
}

/** Every open dialog, the newest last. Only the newest one gets the keys. */
const openModals: OpenModal[] = [];

const focusableIn = (element: HTMLElement) =>
  [...element.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(el => el.getClientRects().length > 0);

/*
 * One listener on the document, not one per dialog. A listener on the dialog
 * itself went quiet as soon as the focus left it, which a click on blank space
 * does. With one listener a key can't close two stacked dialogs either.
 */
const onKeyDown = (e: KeyboardEvent) => {
  const top = openModals[openModals.length - 1];
  // While someone is typing Chinese or Japanese, Escape and Tab belong to the input method.
  if (!top || e.isComposing || e.defaultPrevented) return;

  if (e.key === 'Escape') {
    e.preventDefault();
    top.close();
  } else if (e.key === 'Tab') {
    const items = focusableIn(top.element);
    if (items.length === 0) {
      e.preventDefault();
      return;
    }
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    const outside = !top.element.contains(active);
    if (e.shiftKey ? outside || active === first : outside || active === last) {
      e.preventDefault();
      (e.shiftKey ? last : first).focus();
    }
  }
};

const open = (modal: OpenModal) => {
  if (openModals.length === 0) {
    // The page behind stays still. The padding makes up for the scrollbar that goes away.
    const root = document.documentElement;
    root.style.setProperty('--scrollbar', `${window.innerWidth - root.clientWidth}px`);
    root.classList.add('dialog-open');
    document.addEventListener('keydown', onKeyDown);
  }
  openModals.push(modal);
};

const close = (modal: OpenModal) => {
  openModals.splice(openModals.indexOf(modal), 1);
  if (openModals.length === 0) {
    document.documentElement.classList.remove('dialog-open');
    document.removeEventListener('keydown', onKeyDown);
  }
};

/**
 * For anything that covers the page: moves the focus in, keeps Tab inside,
 * closes on Escape, holds the page behind still, and gives the focus back.
 */
export const useModalFocus = <E extends HTMLElement = HTMLDivElement>(isOpen: boolean, onClose: () => void) => {
  const modalRef = useRef<E>(null);
  // Held in a ref so an inline `onClose` (new function every parent render)
  // doesn't re-run the effect and steal focus back to the first field.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const element = modalRef.current;
    if (!isOpen || !element) return;

    const opener = document.activeElement as HTMLElement | null;
    const modal: OpenModal = { element, close: () => onCloseRef.current() };
    open(modal);

    // Prefer an element marked `data-autofocus`, else the first focusable one.
    (element.querySelector<HTMLElement>('[data-autofocus]') ?? focusableIn(element)[0])?.focus();

    return () => {
      close(modal);
      if (opener?.isConnected && opener !== document.body) {
        opener.focus();
      } else if (document.activeElement === document.body) {
        // The button that opened it is gone, for example with the task that was deleted.
        document.getElementById('main')?.focus({ preventScroll: true });
      }
    };
  }, [isOpen]);

  return { modalRef };
};
