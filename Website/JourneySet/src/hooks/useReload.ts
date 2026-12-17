import { useCallback, useEffect, useState } from 'react';

/**
 * A number that goes up when data should be fetched again: when the user asks,
 * and when the browser comes back online. Put it in the fetch effect's deps.
 */
export const useReload = () => {
  const [reloadKey, setReloadKey] = useState(0);
  const reload = useCallback(() => setReloadKey(key => key + 1), []);

  useEffect(() => {
    window.addEventListener('online', reload);
    return () => window.removeEventListener('online', reload);
  }, [reload]);

  return { reloadKey, reload };
};
