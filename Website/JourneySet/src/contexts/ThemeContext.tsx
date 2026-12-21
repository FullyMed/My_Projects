import React, { createContext, useState, useEffect, ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { storage } from '../utils/storage';
import { THEMES, isThemeName, type ThemeName, type ThemeMeta } from '../constants/themes';

interface ThemeContextType {
  theme: ThemeName;
  setTheme: (theme: ThemeName) => void;
  /** quick light <-> dark switch, used by the single-icon toggles */
  toggleTheme: () => void;
  /** true for dark-based themes (dark, forest) */
  isDark: boolean;
  themes: ThemeMeta[];
}

export const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

interface ThemeProviderProps {
  children: ReactNode;
}

/** The theme someone picked, on this visit or an earlier one. */
const loadChosenTheme = (): ThemeName | null => {
  const stored = storage.load<string>('journeyset:v1:theme', '');
  return isThemeName(stored) ? stored : null;
};

/**
 * Until someone picks a theme, the public pages are Gold and the planner
 * follows the system's light or dark mode. public/theme-init.js applies the
 * same rule before the first paint, so the page doesn't flash.
 */
const defaultTheme = (pathname: string): ThemeName => {
  if (!pathname.startsWith('/app')) return 'gold';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
};

export const ThemeProvider: React.FC<ThemeProviderProps> = ({ children }) => {
  const { pathname } = useLocation();
  const [chosen, setChosen] = useState<ThemeName | null>(loadChosenTheme);
  const theme = chosen ?? defaultTheme(pathname);
  const isPublic = !pathname.startsWith('/app');
  const isDark = (THEMES.find(t => t.id === theme) ?? THEMES[0]).dark;

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', isDark);
    root.setAttribute('data-theme', theme);
    // The browser's own bar takes the page colour, and the brand's in the planner.
    const land = getComputedStyle(root).getPropertyValue('--land-bg').trim().split(/\s+/).join(', ');
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', isPublic && land ? `rgb(${land})` : '#4f46e5');
  }, [theme, isDark, isPublic]);

  const setTheme = (next: ThemeName) => {
    setChosen(next);
    storage.save('journeyset:v1:theme', next);
  };
  const toggleTheme = () => setTheme(isDark ? 'light' : 'dark');

  return (
    <ThemeContext.Provider value={{ theme, setTheme, toggleTheme, isDark, themes: THEMES }}>
      {children}
    </ThemeContext.Provider>
  );
};
