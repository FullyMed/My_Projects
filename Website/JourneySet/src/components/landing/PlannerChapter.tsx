import React from 'react';
import { Repeat } from 'lucide-react';
import Chapter from './Chapter';
import { FlatPanes } from './FlatWeek';

/** The example day. `weekly` in LandingPage has one entry for each. */
const TASKS = [
  { title: 'Gym', time: '07:30' },
  { title: 'Call Mum', time: '' },
  { title: 'Grocery shop', time: '18:00' },
  { title: 'Water the plants', time: '' },
];

interface PlannerChapterProps {
  weekly: boolean[];
  onToggle: (index: number) => void;
  flat: boolean;
}

const PlannerChapter: React.FC<PlannerChapterProps> = ({ weekly, onToggle, flat }) => {
  const copied = weekly.filter(Boolean).length;
  return (
    <Chapter id="planner" layout="planner" headingId="planner-title">
      <div className="land-words">
        <h2 id="planner-title" className="land-title">Plan each day</h2>
        <p className="land-text">
          Add tasks to any day, with a time if you need one. Mark a task as weekly and it's copied into next week for you.
        </p>
      </div>
      <div data-stage className="land-stage">
        {flat && (
          <FlatPanes
            panes={[
              { label: 'This week', fill: 1, lit: true },
              { label: 'Next week', fill: copied / TASKS.length },
            ]}
          />
        )}
      </div>
      <section aria-label="Example day" className="land-example land-glass rounded-3xl p-4 xs:p-5">
        <h3 className="text-base font-bold">Example day</h3>
        <ul className="mt-2">
          {TASKS.map((task, i) => (
            <li key={task.title} className="flex items-center gap-3 min-h-[48px]">
              <span className="flex-1 min-w-0 text-base font-medium">
                {task.title}
                {task.time && <span className="ml-2 font-normal tabular-nums">{task.time}</span>}
              </span>
              <button
                type="button"
                onClick={() => onToggle(i)}
                aria-pressed={weekly[i]}
                aria-label={`Weekly: ${task.title}`}
                className={`inline-flex items-center gap-1.5 px-4 min-h-[44px] rounded-full text-sm font-semibold transition duration-200 cursor-pointer ${
                  weekly[i] ? 'bg-land-ink text-land-bg' : 'bg-land-ink/10 hover:bg-land-ink/20'
                }`}
              >
                <Repeat className="h-4 w-4" aria-hidden="true" />
                Weekly
              </button>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-sm" aria-live="polite">
          {copied === 0
            ? 'Press Weekly and watch a task cross into next week.'
            : `${copied === 1 ? '1 task is' : `${copied} tasks are`} copied into next week.`}
        </p>
      </section>
    </Chapter>
  );
};

export default PlannerChapter;
