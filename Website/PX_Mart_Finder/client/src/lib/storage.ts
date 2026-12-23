import { useState, useEffect, useContext, createContext } from "react";

export type FavoritesContextValue = {
  favorites: string[];
  toggleFavorite: (id: string) => void;
  isFavorite: (id: string) => boolean;
};

export const FavoritesContext = createContext<FavoritesContextValue | null>(null);

// Corrupt/hand-edited localStorage (or storage blocked by the browser) must never crash the app.
export function readStored(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function readStoredList(key: string): string[] {
  try {
    const parsed: unknown = JSON.parse(readStored(key) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === "string") : [];
  } catch {
    return [];
  }
}

export function writeStored(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage is full or blocked, so preferences won't persist this session.
  }
}

// A list kept in localStorage that several tabs can change. Each change starts from what's stored
// now, not from this tab's copy; otherwise the last tab to save would wipe the other tabs' changes.
// It's written right away, not in an effect, because a search on Home leaves the page before an
// effect would run.
function useStoredList(key: string) {
  const [list, setList] = useState<string[]>(() => readStoredList(key));

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      // e.key is null when the site's data was cleared.
      if (e.key === key || e.key === null) setList(readStoredList(key));
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [key]);

  const update = (change: (current: string[]) => string[]) => {
    // Nothing stored means either a first change or blocked storage; this tab's copy fits both.
    const next = change(readStored(key) === null ? list : readStoredList(key));
    writeStored(key, JSON.stringify(next));
    setList(next);
  };

  return [list, update] as const;
}

export function useFavoritesState(): FavoritesContextValue {
  const [favorites, updateFavorites] = useStoredList("px-favorites");

  const toggleFavorite = (id: string) => {
    // Decide from what the button shows, so a heart another tab already filled isn't emptied again.
    const remove = favorites.includes(id);
    updateFavorites(current => {
      const others = current.filter(f => f !== id);
      return remove ? others : [...others, id];
    });
  };

  const isFavorite = (id: string) => favorites.includes(id);

  return { favorites, toggleFavorite, isFavorite };
}

export function useFavorites(): FavoritesContextValue {
  const ctx = useContext(FavoritesContext);
  if (!ctx) throw new Error("useFavorites must be used within FavoritesProvider");
  return ctx;
}

export function useRecentSearches() {
  const [recent, updateRecent] = useStoredList("px-recent-searches");

  const addSearch = (query: string) => {
    if (!query.trim()) return;
    updateRecent(current => {
      const filtered = current.filter(q => q.toLowerCase() !== query.toLowerCase());
      return [query, ...filtered].slice(0, 10);
    });
  };

  const clearSearches = () => updateRecent(() => []);

  return { recent, addSearch, clearSearches };
}
