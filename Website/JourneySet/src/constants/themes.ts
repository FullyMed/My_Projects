export type ThemeName = 'light' | 'dark' | 'sky' | 'gold' | 'forest';

export interface ThemeMeta {
  id: ThemeName;
  label: string;
  /** whether this theme is dark (light text, native controls in dark mode) */
  dark: boolean;
  /** page colour (--land-bg in src/index.css), for the swatch */
  base: string;
  /** a second colour from the same theme, for the swatch */
  swatch: string;
}

/**
 * The five fixed themes. `data-theme` on <html> selects the colours (see
 * src/index.css); `dark` here drives the `.dark` class.
 */
export const THEMES: ThemeMeta[] = [
  { id: 'light', label: 'Light', dark: false, base: '#e6e8fc', swatch: '#4f46e5' },
  { id: 'dark', label: 'Dark', dark: true, base: '#0d0e26', swatch: '#a5b4fc' },
  { id: 'sky', label: 'Sky', dark: false, base: '#8dd4ff', swatch: '#ffffff' },
  { id: 'gold', label: 'Gold', dark: false, base: '#ffcd29', swatch: '#fffadc' },
  { id: 'forest', label: 'Forest', dark: true, base: '#033629', swatch: '#34d399' },
];

export const isThemeName = (v: string): v is ThemeName =>
  THEMES.some(t => t.id === v);
