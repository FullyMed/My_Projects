import React from 'react';
import { Minus, Plus } from 'lucide-react';
import type { ExampleGoalData } from './exampleGoals';

const stepClass =
  'flex-shrink-0 inline-flex items-center justify-center rounded-full transition duration-200 cursor-pointer disabled:opacity-40';

interface GoalStepsProps {
  goal: ExampleGoalData;
  onChange: (value: number) => void;
  size?: string;
}

/** The minus and plus buttons of an example goal. */
const GoalSteps: React.FC<GoalStepsProps> = ({ goal, onChange, size = 'w-12 h-12' }) => (
  <>
    <button
      type="button"
      onClick={() => onChange(goal.value - 1)}
      disabled={goal.value <= 0}
      aria-label={`Take one ${goal.unit[0]} off`}
      className={`${stepClass} ${size} bg-land-ink/15 hover:bg-land-ink/25`}
    >
      <Minus className="h-5 w-5" aria-hidden="true" />
    </button>
    <button
      type="button"
      onClick={() => onChange(goal.value + 1)}
      disabled={goal.value >= goal.target}
      aria-label={`Add one ${goal.unit[0]}`}
      className={`${stepClass} ${size} bg-land-ink text-land-bg hover:opacity-90`}
    >
      <Plus className="h-5 w-5" aria-hidden="true" />
    </button>
  </>
);

export default GoalSteps;
