import React from 'react';

/** Up to this many steps, each bead is one step. Past it, 20 beads share the target. */
const MAX_BEADS = 30;
const SHARED_BEADS = 20;

interface GoalBeadsProps {
  title: string;
  current: number;
  target: number;
  unit: string;
  /** Sends one small wave through the beads, for the moment the goal is reached. */
  celebrate?: boolean;
}

/** A goal's progress as beads that fill up. */
const GoalBeads: React.FC<GoalBeadsProps> = ({ title, current, target, unit, celebrate = false }) => {
  const onePerStep = Number.isInteger(target) && target <= MAX_BEADS;
  const count = onePerStep ? target : SHARED_BEADS;
  const share = target > 0 ? Math.min(current / target, 1) : 0;
  let filled = onePerStep ? Math.min(Math.floor(current), target) : Math.floor(share * count);
  // A start always shows, even when it's less than one bead's worth.
  if (!onePerStep && current > 0) filled = Math.max(filled, 1);

  return (
    <div
      className={`goal-beads ${celebrate ? 'is-reached' : ''}`}
      role="progressbar"
      aria-label={`${title} progress`}
      aria-valuemin={0}
      aria-valuemax={target}
      aria-valuenow={current}
      aria-valuetext={`${current} of ${target} ${unit}`}
    >
      {Array.from({ length: count }, (_, i) => (
        <span key={i} className={`bead ${i < filled ? 'is-full' : ''}`} style={{ '--i': i } as React.CSSProperties} />
      ))}
    </div>
  );
};

export default GoalBeads;
