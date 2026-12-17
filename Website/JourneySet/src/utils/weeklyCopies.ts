import { storage } from './storage';

/*
 * Remembers which weekly tasks this browser has already copied into which week,
 * so a copy the user then deleted or renamed isn't made again when they go back
 * a week and forward. Holds task ids only. It's per browser, and signing out
 * clears it.
 */
type CopiedByWeek = Record<string, string[]>;

const MAX_WEEKS = 20;

const load = (userId: string): CopiedByWeek => {
  const saved = storage.load<CopiedByWeek | null>(storage.getUserKey('weekly_copies', userId), null);
  return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
};

export const getCopiedIds = (userId: string, weekKey: string): Set<string> => new Set(load(userId)[weekKey] ?? []);

export const addCopiedIds = (userId: string, weekKey: string, ids: string[]) => {
  if (ids.length === 0) return;
  const all = load(userId);
  all[weekKey] = [...new Set([...(all[weekKey] ?? []), ...ids])];
  // Week keys (YYYY-Www) sort by date, so this keeps the latest weeks.
  const kept = Object.entries(all).sort(([a], [b]) => a.localeCompare(b)).slice(-MAX_WEEKS);
  storage.save(storage.getUserKey('weekly_copies', userId), Object.fromEntries(kept));
};
