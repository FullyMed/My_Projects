import React from 'react';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

interface FlatPane {
  label: string;
  /** 0 to 1 */
  fill: number;
  lit?: boolean;
}

/** Plain CSS panes, in the same place as the 3D ones, for browsers without 3D. */
export const FlatPanes: React.FC<{ panes: FlatPane[] }> = ({ panes }) => (
  <div aria-hidden="true" className="land-still flex h-full items-end justify-around gap-[2%] pointer-events-none">
    {panes.map(({ label, fill, lit }) => (
      <div
        key={label}
        className={`relative flex-1 max-w-[8rem] h-[92%] overflow-hidden rounded-2xl text-center text-xs xs:text-sm font-extrabold pt-3 ${
          lit ? 'bg-land-glow text-land-lit' : 'bg-land-glow/40'
        }`}
      >
        <span className="relative z-10">{label}</span>
        <div
          className={`absolute inset-x-0 bottom-0 h-3/4 origin-bottom transition-transform duration-300 ${lit ? 'bg-land-goal' : 'bg-land-task/60'}`}
          style={{ transform: `scaleY(${fill})` }}
        />
      </div>
    ))}
  </div>
);

export const FlatWeek: React.FC<{ today: number; fill: number }> = ({ today, fill }) => (
  <FlatPanes
    panes={DAYS.map((label, i) => ({
      label,
      lit: i === today,
      fill: i === today ? fill : [0.4, 0.6, 0.3, 0.7, 0.5, 0.2, 0.35][i],
    }))}
  />
);

export const FlatMonth: React.FC<{ date: Date }> = ({ date }) => {
  const offset = (new Date(date.getFullYear(), date.getMonth(), 1).getDay() + 6) % 7;
  const days = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  return (
    <div aria-hidden="true" className="land-still grid h-full grid-cols-7 gap-1.5 text-xs xs:text-sm font-extrabold pointer-events-none">
      {DAYS.map(day => (
        <span key={day} className="self-end text-center">{day}</span>
      ))}
      {Array.from({ length: offset }, (_, i) => <span key={`empty-${i}`} />)}
      {Array.from({ length: days }, (_, i) => (
        <span
          key={i}
          className={`flex items-center justify-center rounded-lg ${i + 1 === date.getDate() ? 'bg-land-glow text-land-lit' : 'bg-land-glow/40'}`}
        >
          {i + 1}
        </span>
      ))}
    </div>
  );
};
