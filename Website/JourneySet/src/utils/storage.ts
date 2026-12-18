type StorageKey =
  | 'journeyset:v1:planner'
  | 'journeyset:v1:goals'
  | 'journeyset:v1:events'
  | 'journeyset:v1:user'
  | 'journeyset:v1:users'
  | 'journeyset:v1:theme'
  | 'journeyset:v1:lastQuoteDate'
  | 'journeyset:v1:last_sync'
  | 'journeyset:v1:analytics_consent';

type CacheFeature = 'planner' | 'goals' | 'events' | 'weekly_copies';

export const storage = {
  load<T>(key: StorageKey, fallback: T): T {
    try {
      const item = localStorage.getItem(key);
      if (item === null) {
        return fallback;
      }
      return JSON.parse(item) as T;
    } catch (error) {
      console.error(`Error loading ${key} from storage:`, error);
      return fallback;
    }
  },

  save<T>(key: StorageKey, value: T): void {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (error) {
      console.error(`Error saving ${key} to storage:`, error);
    }
  },

  remove(key: StorageKey): void {
    try {
      localStorage.removeItem(key);
    } catch (error) {
      console.error(`Error removing ${key} from storage:`, error);
    }
  },

  clearAll(): void {
    try {
      const keys: StorageKey[] = [
        'journeyset:v1:planner',
        'journeyset:v1:goals',
        'journeyset:v1:events',
        'journeyset:v1:user',
        'journeyset:v1:users',
        'journeyset:v1:theme',
        'journeyset:v1:lastQuoteDate',
        'journeyset:v1:last_sync'
      ];
      keys.forEach(key => localStorage.removeItem(key));
    } catch (error) {
      console.error('Error clearing storage:', error);
    }
  },

  getUserKey(baseKey: CacheFeature, userId: string): StorageKey {
    return `journeyset:v1:${baseKey}:${userId}` as StorageKey;
  },

  /** Removes one user's cached planner/goals/events data (Settings → Clear offline copy). */
  clearUserCache(userId: string): void {
    (['planner', 'goals', 'events'] as const).forEach(feature => {
      storage.remove(storage.getUserKey(feature, userId));
    });
  },

  /** Removes everything this browser keeps about one user (sign-out and account deletion). */
  clearUserData(userId: string): void {
    storage.clearUserCache(userId);
    storage.remove(storage.getUserKey('weekly_copies', userId));
  }
};
