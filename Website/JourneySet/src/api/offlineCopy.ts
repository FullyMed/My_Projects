import { getStoredAuthUser } from '../utils/supabaseClient';
import { storage } from '../utils/storage';

/**
 * One user's offline copy of their tasks, goals or events, in localStorage.
 * Successful reads replace it and successful changes patch it.
 */
export const offlineCopy = <T extends { id: string }>(feature: 'planner' | 'goals' | 'events') => {
  const read = (userId: string): T[] => {
    const saved = storage.load<T[]>(storage.getUserKey(feature, userId), []);
    return Array.isArray(saved) ? saved : [];
  };

  const replace = (userId: string, items: T[]) => {
    // An answer that arrives after signing out must not put the data back on a shared computer.
    if (getStoredAuthUser()?.id !== userId) return;
    storage.save(storage.getUserKey(feature, userId), items);
  };

  /** Adds an item, or replaces the one with the same id. */
  const put = (userId: string, item: T) => {
    const items = read(userId);
    const exists = items.some(i => i.id === item.id);
    replace(userId, exists ? items.map(i => (i.id === item.id ? item : i)) : [...items, item]);
  };

  const remove = (userId: string, id: string) => {
    replace(userId, read(userId).filter(i => i.id !== id));
  };

  return { read, replace, put, remove };
};
