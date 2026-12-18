import React, { useEffect, useRef, useSyncExternalStore } from 'react';
import { Link } from 'react-router-dom';
import { chooseCookies, getChoice, isBannerOpen, isSettingsOpen, subscribe } from '../utils/analytics';

const buttonClass =
  'flex-1 sm:flex-none inline-flex items-center justify-center px-5 min-h-[44px] text-sm font-semibold rounded-lg border transition-colors cursor-pointer';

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
      className="backdrop-enter sticky bottom-0 z-40 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 shadow-[0_-4px_16px_rgba(15,23,42,0.08)] pb-safe print:hidden"
    >
      <div className="max-w-7xl mx-auto px-4 xs:px-6 py-4 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-8">
        <div className="flex-1">
          <h2 id="cookie-banner-title" className="text-sm font-semibold text-slate-900 dark:text-white">
            Can we count your visit?
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            If you accept, Google Analytics uses cookies to count visits to our public pages and new
            sign-ups. It never sees your tasks, goals or events.{' '}
            <Link to="/privacy" className="text-indigo-600 dark:text-indigo-400 underline underline-offset-2">
              Read the Privacy Policy
            </Link>
          </p>
          {choice && (
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Your choice now: <strong className="font-semibold">{choice === 'granted' ? 'Accept' : 'No thanks'}</strong>
            </p>
          )}
        </div>
        <div className="flex gap-3">
          <button
            type="button"
            onClick={() => chooseCookies('denied')}
            className={`${buttonClass} bg-white dark:bg-slate-900 text-slate-900 dark:text-white border-slate-300 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-800`}
          >
            No thanks
          </button>
          <button
            type="button"
            onClick={() => chooseCookies('granted')}
            className={`${buttonClass} bg-indigo-600 text-on-accent border-transparent hover:bg-indigo-700`}
          >
            Accept
          </button>
        </div>
      </div>
    </section>
  );
};

export default CookieBanner;
