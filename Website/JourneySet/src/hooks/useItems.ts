import { useEffect, useRef, useState } from 'react';
import type { Loaded } from '../api/fetchRows';
import { useReload } from './useReload';

/**
 * Loads a list and keeps it fresh. `key` says what the list is (the user, and
 * for the planner the week); a new key loads the new list, and null loads
 * nothing. A slow answer for an old key is ignored.
 */
export const useItems = <T>(key: string | null, load: () => Promise<Loaded<T>>) => {
  const [items, setItems] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [fromCache, setFromCache] = useState(false);
  const [warning, setWarning] = useState<string | null>(null);
  const { request, reload } = useReload();
  const shownKey = useRef<string | null>(null);
  const loadRef = useRef(load);
  loadRef.current = load;

  useEffect(() => {
    if (key === null) return;
    let cancelled = false;
    const quiet = request.quiet && shownKey.current === key;
    if (!quiet) setLoading(true);
    loadRef.current().then(loaded => {
      if (cancelled) return;
      // A quiet reload that fails leaves the list that's already on screen.
      if (!(quiet && loaded.fromCache)) setItems(loaded.items);
      setFromCache(loaded.fromCache);
      setWarning(loaded.warning ?? null);
      setLoading(false);
      shownKey.current = key;
    });
    return () => {
      cancelled = true;
    };
  }, [key, request]);

  return { items, setItems, loading, fromCache, warning, setWarning, reload };
};
