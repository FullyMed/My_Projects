import React, { Suspense, lazy, useState } from 'react';
import { getISOWeek, getISOWeekYear } from 'date-fns';
import WeeklyPlanner from '../components/WeeklyPlanner';
import ExportButton from '../components/ExportButton';
import { usePageMeta } from '../hooks/usePageMeta';
import { useAuth } from '../hooks/useAuth';
import { getPlannerTasks } from '../api/plannerApi';
import { downloadWeekAsText } from '../utils/exportWeekText';

// Only needed on Export, so it's split into its own chunk.
const PrintView = lazy(() => import('../components/PrintView'));

const getWeekKey = (date: Date) => {
  const year = getISOWeekYear(date);
  const week = getISOWeek(date);
  return `${year}-W${String(week).padStart(2, '0')}`;
};

const PlannerPage: React.FC = () => {
  usePageMeta(
    'Weekly planner | JourneySet',
    'Plan each day of your week with tasks, times and weekly repeats.'
  );
  const { user } = useAuth();
  const [printView, setPrintView] = useState(false);
  // Initialise to the current ISO week so PrintView is correct even before
  // the user navigates to a different week.
  const [currentWeekKey, setCurrentWeekKey] = useState(() => getWeekKey(new Date()));

  return (
    <>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl xs:text-3xl font-bold text-slate-900 dark:text-white">Weekly planner</h1>
        <ExportButton
          onPrint={() => setPrintView(true)}
          onDownloadText={async () => {
            if (!user) return;
            // Same source as the print view: Supabase, or the offline copy.
            const { items } = await getPlannerTasks(user.id, currentWeekKey);
            downloadWeekAsText(items, currentWeekKey);
          }}
          label="Export"
        />
      </div>
      <WeeklyPlanner onWeekChange={setCurrentWeekKey} />
      {printView && (
        <Suspense fallback={null}>
          <PrintView
            view="planner"
            weekKey={currentWeekKey}
            onClose={() => setPrintView(false)}
          />
        </Suspense>
      )}
    </>
  );
};

export default PlannerPage;
