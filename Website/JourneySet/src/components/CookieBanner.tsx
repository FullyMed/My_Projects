import React, { useEffect, useRef, useSyncExternalStore } from 'react';
import { Link } from 'react-router-dom';
import { chooseCookies, getChoice, isBannerOpen, isSettingsOpen, subscribe } from '../utils/analytics';

const buttonClass =
  'flex-1 sm:flex-none inline-flex items-center justify-center px-5 min-h-[44px] text-base font-bold rounded-full border-2 border-land-ink transition-colors cursor-pointer';

/**
 * Asks before Google Analytics loads. It sticks to the bottom of the window but
 * sits after the page's content, so it never covers the footer.
 */
const CookieBanner: React.FC = () => {
  const open = useSyncExternalStore(subscribe, isBannerOpen);
  const reopened = useSyncExternalStore(subscribe, isSettingsOpen);
  const choice = useSyncExternalStore(subscribe, getChoice);
  const bannerRef = useRef<HTMLElement>(null);

  // Opened from "Cookie settings": move the focus here, and back when it closes.
  useEffect(() => {
    if (!open || !reopened) return;
    const opener = document.activeElement as HTMLElement | null;
    bannerRef.current?.focus();
    return () => opener?.focus({ preventScroll: true });
  }, [open, reopened]);

  if (!open) return null;

  return (
    <section
      ref={bannerRef}
      tabIndex={-1}
      aria-labelledby="cookie-banner-title"
      className="landing land-panel backdrop-enter sticky bottom-0 z-40 shadow-[0_-4px_24px_rgba(0,0,0,0.16)] pb-safe print:hidden"
    >
      <div className="land-gutter py-4 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-8">
        <div className="flex-1">
          <h2 id="cookie-banner-title" className="text-base font-bold">
            Can we count your visit?
          </h2>
          <p className="mt-1 text-sm leading-relaxed max-w-[46rem]">
            If you accept, Google Analytics uses cookies to count visits to our public pages and new
            sign-ups. It never sees your tasks, goals or events.{' '}
            <Link to="/privacy" className="land-link">
              Read the Privacy Policy
            </Link>
          </p>
          {choice && (
            <p className="mt-1 text-sm">
              Your choice now: <strong className="font-semibold">{choice === 'granted' ? 'Accept' : 'No thanks'}</strong>
            </p>
          )}
        </div>
        <div className="flex gap-3">
          <button
            type="button"
            onClick={() => chooseCookies('denied')}
            className={`${buttonClass} hover:bg-land-ink/10`}
          >
            No thanks
          </button>
          <button
            type="button"
            onClick={() => chooseCookies('granted')}
            className={`${buttonClass} bg-land-ink text-land-bg hover:opacity-90`}
          >
            Accept
          </button>
        </div>
      </div>
    </section>
  );
};

export default CookieBanner;
