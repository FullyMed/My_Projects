import React from 'react';
import { useTheme } from '../../hooks/useTheme';
import Chapter from './Chapter';
import { FlatWeek } from './FlatWeek';

interface ThemesChapterProps {
  today: number;
  fill: number;
  flat: boolean;
}

/** Choosing a theme changes the page, the glass and the light behind it. */
const ThemesChapter: React.FC<ThemesChapterProps> = ({ today, fill, flat }) => {
  const { theme, setTheme, themes } = useTheme();
  return (
    <Chapter id="themes" layout="themes" headingId="themes-title">
      <div className="land-words">
        <h2 id="themes-title" className="land-title">Pick your colours</h2>
        <p className="land-text">The planner uses the theme you choose here, and this browser remembers it.</p>
      </div>
      <div data-stage className="land-stage">{flat && <FlatWeek today={today} fill={fill} />}</div>
      <div role="group" aria-label="Theme" className="land-example land-theme-names">
        {themes.map(t => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTheme(t.id)}
            aria-pressed={theme === t.id}
            className={`land-theme-name font-display font-extrabold cursor-pointer transition duration-200 ${
              theme === t.id ? 'bg-land-ink text-land-bg' : 'hover:bg-land-ink/10'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
    </Chapter>
  );
};

export default ThemesChapter;
