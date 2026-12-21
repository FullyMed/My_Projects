import React from 'react';
import Chapter from './Chapter';
import type { ExampleGoalData } from './exampleGoals';
import { FlatPanes } from './FlatWeek';
import GoalSteps from './GoalSteps';

interface GoalsChapterProps {
  goals: ExampleGoalData[];
  onChange: (id: string, value: number) => void;
  flat: boolean;
}

/** Three example goals, each standing under the pane it fills. */
const GoalsChapter: React.FC<GoalsChapterProps> = ({ goals, onChange, flat }) => (
  <Chapter id="goals" layout="goals" headingId="goals-title">
    <div className="land-words">
      <h2 id="goals-title" className="land-title">Count towards a goal</h2>
      <p className="land-text">
        Set a target in any unit, like 10 runs or 200 pages. Press +1 as you go and see how close you are.
      </p>
    </div>
    <div data-stage className="land-stage">
      {flat && <FlatPanes panes={goals.map(g => ({ label: g.label, fill: g.value / g.target, lit: true }))} />}
    </div>
    <ul aria-label="Example goals" className="land-example grid grid-cols-3">
      {goals.map(goal => (
        <li key={goal.id} className="flex flex-col items-center text-center">
          <h3 className="text-base lg:text-lg font-bold leading-tight">{goal.title}</h3>
          <p className="mt-1 mb-3 text-sm lg:text-base tabular-nums" aria-live="polite">
            {goal.value >= goal.target ? 'Goal reached!' : `${goal.value} of ${goal.target} ${goal.unit[1]}`}
          </p>
          <div className="flex gap-1 xs:gap-2">
            <GoalSteps goal={goal} onChange={value => onChange(goal.id, value)} size="w-11 h-11 lg:w-14 lg:h-14" />
          </div>
        </li>
      ))}
    </ul>
  </Chapter>
);

export default GoalsChapter;
