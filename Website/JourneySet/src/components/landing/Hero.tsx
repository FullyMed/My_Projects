import React from 'react';
import { ArrowRight } from 'lucide-react';
import ExampleGoal from './ExampleGoal';
import type { ExampleGoalData } from './exampleGoals';
import { FlatWeek } from './FlatWeek';
import Magnetic from './Magnetic';
import ScrambleText from './ScrambleText';
import ThemeSwatches from './ThemeSwatches';

interface HeroProps {
  today: number;
  goal: ExampleGoalData;
  onGoalChange: (value: number) => void;
  onShowAuth: (mode: 'login' | 'register') => void;
  flat: boolean;
}

/**
 * The first screen: a week of seven glass panes. Today's is lit, and the
 * example goal fills it. The words and buttons don't wait for the 3D.
 */
const Hero: React.FC<HeroProps> = ({ today, goal, onGoalChange, onShowAuth, flat }) => (
  <section data-chapter className="land-hero">
    <div className="land-hero-grid">
      <h1 className="land-headline">
        <ScrambleText text="See your whole week" />
      </h1>

      <div className="land-hero-text">
        <p className="text-lg lg:text-2xl font-medium leading-snug max-w-[27rem]">
          Plan your tasks, count towards your goals and keep your events in one free planner.
        </p>
        <div className="mt-5 lg:mt-7 flex flex-wrap items-center gap-3">
          <Magnetic>
            <button
              onClick={() => onShowAuth('register')}
              className="group inline-flex items-center justify-center gap-2 px-5 xs:px-7 min-h-[56px] rounded-full bg-land-ink text-land-bg font-bold text-base transition duration-200 cursor-pointer"
            >
              Start for free
              <ArrowRight className="h-5 w-5 group-hover:translate-x-1 transition-transform duration-200" aria-hidden="true" />
            </button>
          </Magnetic>
          <Magnetic>
            <button
              onClick={() => onShowAuth('login')}
              className="land-glass inline-flex items-center justify-center px-5 xs:px-7 min-h-[56px] rounded-full font-bold text-base transition duration-200 cursor-pointer"
            >
              Sign in
            </button>
          </Magnetic>
        </div>
      </div>

      {/* Kept empty: the 3D week shows through here. */}
      <div data-stage className="land-stage">{flat && <FlatWeek today={today} fill={goal.value / goal.target} />}</div>

      <div className="land-hero-goal">
        <ExampleGoal goal={goal} onChange={onGoalChange} />
        <ThemeSwatches className="lg:hidden justify-center mt-3" />
      </div>
    </div>
  </section>
);

export default Hero;
