import React from 'react';
import type { ExampleGoalData } from './exampleGoals';
import GoalSteps from './GoalSteps';

interface ExampleGoalProps {
  goal: ExampleGoalData;
  onChange: (value: number) => void;
}

/** A goal to try. Each press drops beads into today's pane in the 3D week. */
const ExampleGoal: React.FC<ExampleGoalProps> = ({ goal, onChange }) => {
  const { value, target, unit } = goal;
  return (
    <section aria-label="Example goal" className="land-glass rounded-3xl p-4 xs:p-5">
      <div className="flex items-center gap-3">
        <div className="flex-1 min-w-0">
          <h2 className="text-base font-bold leading-snug">{goal.title}</h2>
          <p className="text-sm" aria-live="polite">
            {value >= target ? `${value} of ${target}. Goal reached!` : `${value} of ${target} ${unit[1]}`}
          </p>
        </div>
        <GoalSteps goal={goal} onChange={onChange} />
      </div>
      <div
        role="progressbar"
        aria-label={`${goal.label} done`}
        aria-valuemin={0}
        aria-valuemax={target}
        aria-valuenow={value}
        className="mt-3 h-2 rounded-full bg-land-ink/15 overflow-hidden"
      >
        <div
          className="h-full rounded-full bg-land-ink origin-left transition-transform duration-300"
          style={{ transform: `scaleX(${value / target})` }}
        />
      </div>
      <p className="mt-3 text-sm">An example goal. Press + and watch today fill up.</p>
    </section>
  );
};

export default ExampleGoal;
