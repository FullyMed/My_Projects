import { useCallback, useEffect, useRef, useState } from 'react';

export interface LoadRequest {
  /** True when nobody asked for it, so the page shouldn't flash "Loading…". */
  quiet: boolean;
}

/** Coming back to the tab loads the data again when it's older than this. */
const STALE_AFTER_MS = 60_000;

/**
 * A new `request` each time data should be fetched again: when the user asks,
 * when the browser is back online, and when the user comes back to the tab
 * (they may have changed something on their phone). Put it in the fetch
 * effect's deps.
 */
export const useReload = () => {
  const [request, setRequest] = useState<LoadRequest>({ quiet: false });
  const askedAt = useRef(Date.now());

  const ask = useCallback((quiet: boolean) => {
    askedAt.current = Date.now();
    setRequest({ quiet });
  }, []);
  const reload = useCallback(() => ask(false), [ask]);

  useEffect(() => {
    const onOnline = () => ask(true);
    const onVisible = () => {
      if (!document.hidden && Date.now() - askedAt.current > STALE_AFTER_MS) ask(true);
    };
    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [ask]);

  return { request, reload };
};
