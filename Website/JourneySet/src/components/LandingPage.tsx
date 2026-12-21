import React, { useMemo, useState } from 'react';
import { Compass } from 'lucide-react';
import { usePageMeta } from '../hooks/usePageMeta';
import type { SceneState } from '../three/weekScene';
import CalendarChapter from './landing/CalendarChapter';
import { RUNS, startingGoals } from './landing/exampleGoals';
import Finale from './landing/Finale';
import GoalsChapter from './landing/GoalsChapter';
import GoodToKnow from './landing/GoodToKnow';
import Hero from './landing/Hero';
import PlannerChapter from './landing/PlannerChapter';
import ThemesChapter from './landing/ThemesChapter';
import ThemeSwatches from './landing/ThemeSwatches';
import WeekCanvas from './landing/WeekCanvas';
import LegalLinks from './LegalLinks';

interface LandingPageProps {
  onShowAuth: (mode: 'login' | 'register') => void;
}

const SECTIONS = [
  ['planner', 'Planner'],
  ['goals', 'Goals'],
  ['calendar', 'Calendar'],
  ['themes', 'Themes'],
];
const DENTIST_TIME = '14:00';

const LandingPage: React.FC<LandingPageProps> = ({ onShowAuth }) => {
  usePageMeta(
    'JourneySet | Free weekly planner',
    'Plan your week, track goals and keep a calendar of events. JourneySet is free and works in your browser.',
    '/'
  );

  const [date] = useState(() => new Date());
  const today = (date.getDay() + 6) % 7;
  // The examples people can try. The 3D week shows the same numbers.
  const [goals, setGoals] = useState(() => startingGoals(today));
  const [weekly, setWeekly] = useState([true, false, false, false]);
  const [coffeeTime, setCoffeeTime] = useState(DENTIST_TIME);
  const [flat, setFlat] = useState(false);
  const runs = goals.find(g => g.id === RUNS.id) ?? RUNS;
  const scene = useMemo<SceneState>(
    () => ({ goals, weekly, clash: coffeeTime === DENTIST_TIME }),
    [goals, weekly, coffeeTime]
  );
  const changeGoal = (id: string, value: number) =>
    setGoals(prev => prev.map(g => (g.id === id ? { ...g, value: Math.min(g.target, Math.max(0, value)) } : g)));

  return (
    <div className="landing relative isolate min-h-dvh bg-land-bg text-land-ink">
      {!flat && <WeekCanvas date={date} state={scene} onFail={() => setFlat(true)} />}

      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[70] focus:px-5 focus:py-3 focus:rounded-full focus:bg-land-ink focus:text-land-bg focus:font-semibold"
      >
        Skip to content
      </a>
      <nav aria-label="Main" className="land-nav sticky top-0 z-50 pt-safe">
        <div className="pl-safe pr-safe">
          <div className="land-gutter flex items-center justify-between gap-3 h-16 lg:h-[72px]">
            <div className="flex items-center gap-2 min-w-0">
              <Compass className="h-7 w-7 flex-shrink-0" aria-hidden="true" />
              <span className="font-display text-xl xs:text-2xl font-extrabold tracking-tight truncate">JourneySet</span>
            </div>
            <div className="hidden xl:flex items-center gap-1 text-base font-semibold">
              {SECTIONS.map(([id, label]) => (
                <a
                  key={id}
                  href={`#${id}`}
                  className="inline-flex items-center px-4 min-h-[44px] rounded-full hover:bg-land-ink/10 transition-colors duration-200"
                >
                  {label}
                </a>
              ))}
            </div>
            <div className="flex items-center gap-2 lg:gap-4 flex-shrink-0">
              <ThemeSwatches className="hidden lg:flex" />
              <button
                onClick={() => onShowAuth('login')}
                className="hidden xs:inline-flex items-center px-3 min-h-[44px] text-base font-semibold hover:underline underline-offset-4 cursor-pointer"
              >
                Sign in
              </button>
              <button
                onClick={() => onShowAuth('register')}
                className="inline-flex items-center justify-center whitespace-nowrap px-4 xs:px-5 min-h-[44px] rounded-full bg-land-ink text-land-bg text-base font-semibold hover:opacity-90 transition duration-200 cursor-pointer"
              >
                Get started
              </button>
            </div>
          </div>
        </div>
      </nav>

      <main id="main" tabIndex={-1} className="focus:outline-none">
        <Hero
          today={today}
          goal={runs}
          onGoalChange={value => changeGoal(RUNS.id, value)}
          onShowAuth={onShowAuth}
          flat={flat}
        />
        <PlannerChapter
          weekly={weekly}
          onToggle={index => setWeekly(prev => prev.map((on, i) => (i === index ? !on : on)))}
          flat={flat}
        />
        <GoalsChapter goals={goals} onChange={changeGoal} flat={flat} />
        <CalendarChapter
          date={date}
          dentistTime={DENTIST_TIME}
          coffeeTime={coffeeTime}
          onCoffeeTime={setCoffeeTime}
          flat={flat}
        />
        <ThemesChapter today={today} fill={runs.value / runs.target} flat={flat} />
        <GoodToKnow />
        <Finale today={today} onShowAuth={onShowAuth} flat={flat} />
      </main>

      <footer className="land-solid overflow-hidden pb-safe">
        <div className="land-gutter pt-10 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="text-base">A free planner for your week.</p>
          <LegalLinks />
        </div>
        <p aria-hidden="true" className="land-wordmark font-display font-extrabold">JourneySet</p>
      </footer>
    </div>
  );
};

export default LandingPage;
