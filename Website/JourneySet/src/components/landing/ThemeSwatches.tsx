import React from 'react';
import { useTheme } from '../../hooks/useTheme';

/** The five themes as small round buttons. The same choice carries into the app. */
const ThemeSwatches: React.FC<{ className?: string }> = ({ className = '' }) => {
  const { theme, setTheme, themes } = useTheme();

  return (
    <div role="group" aria-label="Colour theme" className={`flex items-center ${className}`}>
      {themes.map(t => (
        <button
          key={t.id}
          type="button"
          onClick={() => setTheme(t.id)}
          aria-pressed={theme === t.id}
          aria-label={t.label}
          title={t.label}
          className="group/swatch w-11 h-11 lg:w-9 flex items-center justify-center rounded-full cursor-pointer"
        >
          <span
            className={`block w-6 h-6 rounded-full ring-2 ring-offset-2 ring-offset-transparent transition duration-200 ${
              theme === t.id ? 'ring-land-ink' : 'ring-land-ink/25 group-hover/swatch:ring-land-ink/60'
            }`}
            style={{ background: `linear-gradient(135deg, ${t.base} 50%, ${t.swatch} 50%)` }}
          />
        </button>
      ))}
    </div>
  );
};

export default ThemeSwatches;
