// The product photo moves from the card you tapped into the product page, using the browser's
// View Transitions API. Browsers without it, and people who ask for reduced motion, just get the
// normal page change. No library: the browser takes the two snapshots and animates between them.

const NAME = "product-photo";

type ViewTransitionDocument = Document & {
  startViewTransition?: (update: () => Promise<void> | void) => Record<"ready" | "finished" | "updateCallbackDone", Promise<void>>;
};

/** Resolves once the product page's photo is on screen and loaded, or after a short wait. */
function heroReady(timeoutMs = 450): Promise<void> {
  return new Promise((resolve) => {
    const start = performance.now();
    const check = () => {
      const hero = document.querySelector<HTMLElement>("[data-hero-photo]");
      // ProductImage marks its <img> once it has faded in; an image that failed shows an icon.
      const loaded = hero?.querySelector('img[data-loaded="true"]') || (hero && !hero.querySelector("img"));
      if (loaded || performance.now() - start > timeoutMs) resolve();
      // Not requestAnimationFrame: the browser draws no frames while a view transition waits for
      // this promise, so it never ran, and every tap on a product froze the page for 4 seconds.
      else setTimeout(check, 16);
    };
    // Not checked right away: React hasn't drawn the new page yet, and the old one may have a photo too.
    setTimeout(check, 16);
  });
}

export function canMovePhoto(): boolean {
  const doc = document as ViewTransitionDocument;
  return (
    typeof doc.startViewTransition === "function" &&
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * Navigates to a product page with the photo moving from `photo` (the card's image well).
 * Returns false when it can't, so the caller lets the link work normally.
 */
export function navigateWithPhoto(photo: HTMLElement | null, navigate: () => void): boolean {
  const doc = document as ViewTransitionDocument;
  if (!photo || !canMovePhoto() || !doc.startViewTransition) return false;

  // Only one element may carry the name in each snapshot: the page we're leaving may be a
  // product page whose own photo has it too.
  document.querySelectorAll<HTMLElement>("[data-hero-photo]").forEach((el) => {
    el.style.viewTransitionName = "none";
  });
  photo.style.viewTransitionName = NAME;

  const transition = doc.startViewTransition(async () => {
    photo.style.viewTransitionName = "";
    navigate();
    await heroReady();
    const hero = document.querySelector<HTMLElement>("[data-hero-photo]");
    if (hero) hero.style.viewTransitionName = NAME;
  });
  // The browser may skip the animation (a second tap, a hidden tab). The page still changes, so
  // that isn't an error to report.
  const ignore = () => {};
  transition.ready.catch(ignore);
  transition.updateCallbackDone.catch(ignore);
  transition.finished.catch(ignore);
  return true;
}
