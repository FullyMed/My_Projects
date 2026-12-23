import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { format, startOfMonth, endOfMonth, addDays, parseISO } from 'date-fns';
import { dateToWeekKey, weekKeyToMonday } from '../utils/weekKey';
import { Printer, X, Loader2 } from 'lucide-react';
import { PlannerTask, Goal, Event } from '../types';
import { useAuth } from '../hooks/useAuth';
import { getCategoryLabel } from '../constants/categories';
import { useModalFocus } from '../hooks/useModalFocus';
import { useItems } from '../hooks/useItems';
import OfflineNotice from './OfflineNotice';
import { DAYS, byDateThenTime, byTime } from '../utils/sorting';
import { goalPercent, goalStatus, isGoalDone, percent } from '../utils/goalProgress';
import { getPlannerTasks } from '../api/plannerApi';
import { getGoals } from '../api/goalsApi';
import { getEvents } from '../api/eventsApi';

interface PrintViewProps {
  view: 'planner' | 'goals' | 'calendar';
  onClose: () => void;
  /** ISO week key (YYYY-Www) of the week currently shown in WeeklyPlanner */
  weekKey?: string;
  /** Any date inside the month currently shown in EventCalendar (defaults to today) */
  month?: Date;
}

const PrintView: React.FC<PrintViewProps> = ({ view, onClose, weekKey, month }) => {
  const { user } = useAuth();
  const [today] = useState(new Date());
  const { modalRef } = useModalFocus(true, onClose);
  const currentDate = month ?? today;
  const activeWeekKey = weekKey ?? dateToWeekKey(today);

  // From Supabase when it can be reached, not from the offline copy, which may be old.
  const { items, loading: isLoading, fromCache, reload } = useItems<PlannerTask | Goal | Event>(
    user ? `${user.id}/${view}/${activeWeekKey}` : null,
    () => (view === 'planner' ? getPlannerTasks(user!.id, activeWeekKey) : view === 'goals' ? getGoals(user!.id) : getEvents(user!.id))
  );
  const tasks = view === 'planner' ? (items as PlannerTask[]) : [];
  const goals = view === 'goals' ? (items as Goal[]) : [];
  const events = view === 'calendar' ? (items as Event[]) : [];

  // The preview is portalled to <body>; this class lets the print stylesheet
  // hide the app (#root) so only the report is printed.
  useEffect(() => {
    document.body.classList.add('print-view-open');
    return () => document.body.classList.remove('print-view-open');
  }, []);

  /* ── Planner ──────────────────────────────────────────── */
  const renderPlannerView = () => {
    const weekStart = weekKeyToMonday(activeWeekKey);
    const completedCount = tasks.filter(t => t.completed).length;

    return (
      <div className="print-content">
        <div className="print-header">
          <h1 className="print-title">Weekly planner</h1>
          <p className="print-subtitle">Week of {format(weekStart, 'MMMM d, yyyy')} · {activeWeekKey}</p>
        </div>

        {tasks.length === 0 ? (
          <p className="no-content">No tasks scheduled for this week.</p>
        ) : (
          <table className="print-table">
            <thead>
              <tr>
                <th>Day</th>
                <th>Tasks</th>
              </tr>
            </thead>
            <tbody>
              {DAYS.map((dayKey, i) => {
                const day = addDays(weekStart, i);
                const dayTasks = tasks.filter(t => t.dayKey === dayKey).sort(byTime);
                return (
                  <tr key={dayKey}>
                    <td className="day-cell">
                      <strong>{format(day, 'EEE')}</strong>
                      <div>{format(day, 'MMM d')}</div>
                    </td>
                    <td>
                      {dayTasks.length === 0 ? (
                        <span className="no-content">No tasks</span>
                      ) : (
                        <ul className="task-list">
                          {dayTasks.map(task => (
                            <li key={task.id} className={task.completed ? 'completed' : ''}>
                              <span className="task-check">{task.completed ? '✓' : '○'}</span>
                              {task.time && <span className="task-time">{task.time}</span>}
                              <span className="task-title">{task.title}</span>
                              {task.recurring === 'weekly' && (
                                <span className="task-badge">↻ weekly</span>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}

        <p className="print-summary">
          {completedCount} / {tasks.length} task{tasks.length !== 1 ? 's' : ''} completed
        </p>
      </div>
    );
  };

  /* ── Goals ────────────────────────────────────────────── */
  const renderGoalsView = () => {
    const completedCount = goals.filter(isGoalDone).length;

    return (
      <div className="print-content">
        <div className="print-header">
          <h1 className="print-title">Goal tracker</h1>
          <p className="print-subtitle">{format(currentDate, 'MMMM d, yyyy')}</p>
        </div>

        {goals.length === 0 ? (
          <p className="no-content">No goals yet.</p>
        ) : (
          <>
            <p className="print-summary" style={{ marginBottom: '20px' }}>
              {completedCount} of {goals.length} goal{goals.length !== 1 ? 's' : ''} completed ({percent(completedCount, goals.length)}%)
            </p>
            <div className="goals-list">
              {goals.map(goal => {
                return (
                  <div key={goal.id} className="goal-item">
                    <div className="goal-header">
                      <h3>{goal.title}</h3>
                      <span className={`goal-status ${isGoalDone(goal) ? 'status-complete' : ''}`}>
                        {goalStatus(goal)}
                      </span>
                    </div>
                    {goal.description && (
                      <p className="goal-description">{goal.description}</p>
                    )}
                    <div className="progress-section">
                      <div className="progress-info">
                        <span>
                          {goal.currentValue} / {goal.targetValue} {goal.unit}
                        </span>
                        <span className="progress-percent">
                          {goalPercent(goal)}%
                        </span>
                      </div>
                      <div className="progress-bar-container">
                        <div
                          className="progress-bar"
                          style={{ width: `${Math.min(goalPercent(goal), 100)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    );
  };

  /* ── Calendar ─────────────────────────────────────────── */
  const renderCalendarView = () => {
    // Use string comparison to avoid timezone pitfalls with new Date(isoString)
    const startStr = format(startOfMonth(currentDate), 'yyyy-MM-dd');
    const endStr = format(endOfMonth(currentDate), 'yyyy-MM-dd');

    const monthEvents = events
      .filter(e => e.dateISO >= startStr && e.dateISO <= endStr)
      .sort(byDateThenTime);

    return (
      <div className="print-content">
        <div className="print-header">
          <h1 className="print-title">Event calendar</h1>
          <p className="print-subtitle">{format(currentDate, 'MMMM yyyy')}</p>
        </div>

        {monthEvents.length === 0 ? (
          <p className="no-content">No events this month.</p>
        ) : (
          <div className="events-list">
            {monthEvents.map(event => (
              <div key={event.id} className="event-item">
                <div className="event-date">
                  <strong>{format(parseISO(event.dateISO), 'EEE, MMM d')}</strong>
                  {event.time && <span className="event-time">{event.time}</span>}
                </div>
                <div className="event-details">
                  <h4>{event.title}</h4>
                  <span className="event-category">{getCategoryLabel(event.category)}</span>
                  {event.description && <p>{event.description}</p>}
                </div>
              </div>
            ))}
          </div>
        )}

        {monthEvents.length > 0 && (
          <p className="print-summary">
            {monthEvents.length} event{monthEvents.length !== 1 ? 's' : ''} this month
          </p>
        )}
      </div>
    );
  };

  const titles: Record<typeof view, string> = {
    planner: 'Weekly planner',
    goals: 'Goal tracker',
    calendar: 'Event calendar',
  };

  return createPortal(
    <div
      ref={modalRef}
      role="dialog"
      aria-modal="true"
      aria-label={`${titles[view]} print preview`}
      className="fixed inset-0 bg-land-bg text-fg z-50 overflow-y-auto print:static print:overflow-visible print:bg-white"
    >
      {/* ── Toolbar (hidden on print) ── */}
      <div className="print:hidden land-nav sticky top-0 z-10 pt-safe">
        <div className="px-4 xs:px-6 py-3 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <h1 className="font-display text-lg xs:text-2xl font-extrabold tracking-tight truncate">
            {titles[view]}<span className="hidden xs:inline">: print preview</span>
          </h1>
          {isLoading && <Loader2 className="h-4 w-4 animate-spin flex-shrink-0" />}
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <button
            onClick={() => window.print()}
            aria-label="Print"
            disabled={isLoading}
            className="btn btn-solid"
          >
            <Printer className="h-4 w-4" />
            <span className="hidden xs:inline">Print</span>
          </button>
          <button
            onClick={onClose}
            aria-label="Close"
            data-autofocus
            className="btn btn-soft"
          >
            <X className="h-4 w-4" />
            <span className="hidden xs:inline">Close</span>
          </button>
        </div>
        </div>
      </div>

      {/* ── Preview body ── */}
      <div className="print:p-0 p-4 xs:p-8 max-w-4xl mx-auto pb-16 print:pb-0">
        {fromCache && !isLoading && (
          <div className="print:hidden mb-4">
            <OfflineNotice
              what={view === 'planner' ? 'tasks' : view === 'goals' ? 'goals' : 'events'}
              empty={items.length === 0}
              onRetry={reload}
            />
          </div>
        )}
        {isLoading ? (
          <div className="print:hidden flex flex-col items-center justify-center py-24 gap-4">
            <Loader2 className="h-8 w-8 animate-spin" />
            <p className="text-base font-medium">Loading data…</p>
          </div>
        ) : (
          <div className="print:contents bg-white text-black rounded-[1.25rem] p-6 xs:p-10">
            {view === 'planner' && renderPlannerView()}
            {view === 'goals' && renderGoalsView()}
            {view === 'calendar' && renderCalendarView()}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};

export default PrintView;
