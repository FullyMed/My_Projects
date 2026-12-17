import React, { useState, useEffect } from 'react';
import { Plus, Clock, Check, Trash2, Pencil, Copy, ChevronLeft, ChevronRight, Filter, Loader2 } from 'lucide-react';
import { PlannerTask } from '../types';
import { useAuth } from '../hooks/useAuth';
import { useCompactMode } from '../hooks/useCompactMode';
import { format, startOfWeek, addDays, isToday, subWeeks, addWeeks, getISOWeek, getISOWeekYear } from 'date-fns';
import EditTaskModal from './EditTaskModal';
import ErrorBanner from './ErrorBanner';
import ConfirmDialog from './ConfirmDialog';
import OfflineNotice from './OfflineNotice';
import { useReload } from '../hooks/useReload';
import { getCopiedIds, addCopiedIds } from '../utils/weeklyCopies';
import { SAVE_ERROR } from '../constants/messages';
import { getPlannerTasks, createPlannerTask, updatePlannerTask, deletePlannerTask } from '../api/plannerApi';

interface WeeklyPlannerProps {
  onWeekChange?: (weekKey: string) => void;
}

const WeeklyPlanner: React.FC<WeeklyPlannerProps> = ({ onWeekChange }) => {
  const [tasks, setTasks] = useState<PlannerTask[]>([]);
  const [newTask, setNewTask] = useState('');
  const [selectedDay, setSelectedDay] = useState('');
  const [selectedTime, setSelectedTime] = useState('');
  const [selectedRecurring, setSelectedRecurring] = useState<'none' | 'weekly'>('none');
  const [editingTaskData, setEditingTaskData] = useState<PlannerTask | null>(null);
  const [currentWeek, setCurrentWeek] = useState(startOfWeek(new Date(), { weekStartsOn: 1 }));
  const [filter, setFilter] = useState<'all' | 'completed' | 'incomplete'>('all');
  const [tasksLoading, setTasksLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [navigating, setNavigating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deletingTask, setDeletingTask] = useState<PlannerTask | null>(null);
  const [fromCache, setFromCache] = useState(false);
  const { reloadKey, reload } = useReload();
  const { user } = useAuth();
  const userId = user?.id;
  const { isCompact } = useCompactMode();

  const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

  const getWeekKey = (date: Date): string => {
    const year = getISOWeekYear(date);
    const week = getISOWeek(date);
    return `${year}-W${String(week).padStart(2, '0')}`;
  };

  const currentWeekKey = getWeekKey(currentWeek);

  useEffect(() => {
    if (!userId) return;
    // Ignore a response that arrives after the user has already moved to
    // another week, so a slow request can't overwrite the visible week.
    let cancelled = false;
    setTasksLoading(true);
    getPlannerTasks(userId, currentWeekKey).then(loaded => {
      if (cancelled) return;
      setTasks(loaded.items);
      setFromCache(loaded.fromCache);
      setTasksLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [userId, currentWeekKey, reloadKey]);

  const addTask = async () => {
    const title = newTask.trim();
    if (!title || !selectedDay || !userId || adding) return;

    setAdding(true);
    const task = await createPlannerTask(userId, {
      title,
      dayKey: selectedDay,
      weekKey: currentWeekKey,
      time: selectedTime || undefined,
      completed: false,
      recurring: selectedRecurring,
    });
    setAdding(false);

    if (task) {
      setTasks(prev => [...prev, task]);
      setNewTask('');
      setSelectedDay('');
      setSelectedTime('');
      setSelectedRecurring('none');
      setError(null);
    } else {
      setError(SAVE_ERROR);
    }
  };

  const toggleTask = async (task: PlannerTask) => {
    if (!userId) return;
    const updated = await updatePlannerTask(userId, task.id, { completed: !task.completed });
    if (updated) {
      setTasks(prev => prev.map(t => (t.id === task.id ? updated : t)));
    } else {
      setError(SAVE_ERROR);
    }
  };

  const deleteTask = async (taskId: string) => {
    if (!userId) return;
    const success = await deletePlannerTask(userId, taskId);
    if (success) {
      setTasks(prev => prev.filter(task => task.id !== taskId));
    } else {
      setError(SAVE_ERROR);
    }
  };

  const duplicateTask = async (task: PlannerTask) => {
    if (!userId) return;
    const dup = await createPlannerTask(userId, {
      title: task.title,
      dayKey: task.dayKey,
      weekKey: task.weekKey,
      time: task.time,
      completed: false,
      recurring: 'none',
    });
    if (dup) {
      setTasks(prev => [...prev, dup]);
    } else {
      setError(SAVE_ERROR);
    }
  };

  /** Resolves to true on success so the edit modal knows whether to close. */
  const updateTask = async (taskId: string, updates: Partial<PlannerTask>): Promise<boolean> => {
    if (!userId) return false;
    const updated = await updatePlannerTask(userId, taskId, updates);
    if (!updated) return false;
    setTasks(prev => prev.map(t => (t.id === taskId ? updated : t)));
    setEditingTaskData(null);
    return true;
  };

  const getTasksForDay = (day: string) =>
    tasks
      .filter(task => {
        if (task.dayKey !== day || task.weekKey !== currentWeekKey) return false;
        if (filter === 'completed') return task.completed;
        if (filter === 'incomplete') return !task.completed;
        return true;
      })
      .sort((a, b) => {
        if (a.time && b.time) return a.time.localeCompare(b.time);
        if (a.time) return -1;
        if (b.time) return 1;
        return 0;
      });

  const handlePreviousWeek = () => {
    if (navigating) return;
    const prevWeek = subWeeks(currentWeek, 1);
    setCurrentWeek(prevWeek);
    onWeekChange?.(getWeekKey(prevWeek));
  };

  const handleNextWeek = async () => {
    // Recurring tasks are copied from the loaded week, so it must be loaded
    // (and not already mid-navigation) or they'd be silently skipped.
    if (navigating || tasksLoading) return;
    const nextWeek = addWeeks(currentWeek, 1);
    const nextWeekKey = getWeekKey(nextWeek);

    setNavigating(true);
    try {
      if (userId) {
        const recurringTasks = tasks.filter(
          task => task.recurring === 'weekly' && task.weekKey === currentWeekKey
        );

        if (recurringTasks.length > 0) {
          const target = await getPlannerTasks(userId, nextWeekKey);
          if (target.fromCache) {
            // Without the real list we can't tell what's already there.
            setError("We couldn't check next week, so your weekly tasks weren't copied. Check your connection, then go back a week and forward again.");
          } else {
            // Skip any weekly task that's already in the target week, or that
            // was copied there before and then deleted or renamed, so going
            // forward → back → forward doesn't bring it back or double it.
            const slot = (t: PlannerTask) => `${t.dayKey}|${t.time ?? ''}|${t.title}`;
            const seen = new Set(target.items.map(slot));
            const copied = getCopiedIds(userId, nextWeekKey);

            const results = await Promise.all(
              recurringTasks.map(async task => {
                if (copied.has(task.id) || seen.has(slot(task))) return true;
                const copy = await createPlannerTask(userId, {
                  title: task.title,
                  dayKey: task.dayKey,
                  weekKey: nextWeekKey,
                  time: task.time,
                  completed: false,
                  recurring: 'weekly',
                });
                return copy !== null;
              })
            );
            addCopiedIds(userId, nextWeekKey, recurringTasks.filter((_, i) => results[i]).map(t => t.id));
            if (results.includes(false)) {
              setError("We couldn't copy some weekly tasks into next week. Check your connection, then go back a week and forward again.");
            }
          }
        }
      }

      setCurrentWeek(nextWeek);
      onWeekChange?.(nextWeekKey);
    } finally {
      setNavigating(false);
    }
  };

  const getDayDate = (dayIndex: number) => addDays(currentWeek, dayIndex);
  const weekTaskCount = tasks.filter(task => task.weekKey === currentWeekKey).length;

  const inputClass =
    'w-full px-3.5 py-2.5 text-base sm:text-sm border border-slate-200 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 transition-colors';

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1 xs:gap-2 min-w-0">
          <button
            onClick={handlePreviousWeek}
            disabled={navigating}
            className="disabled:opacity-40 min-w-[44px] min-h-[44px] flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors text-slate-500 dark:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer flex-shrink-0"
            aria-label="Previous week"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <div className="min-w-0">
            <h2 className="text-base xs:text-lg font-bold text-slate-900 dark:text-white truncate">
              {format(currentWeek, 'MMM d')}
              <span className="hidden xs:inline">{format(currentWeek, ', yyyy')}</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {tasksLoading || navigating ? 'Loading…' : `${currentWeekKey} · ${weekTaskCount} task${weekTaskCount !== 1 ? 's' : ''}`}
            </p>
          </div>
          <button
            onClick={handleNextWeek}
            disabled={navigating || tasksLoading}
            className="disabled:opacity-40 min-w-[44px] min-h-[44px] flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors text-slate-500 dark:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer flex-shrink-0"
            aria-label="Next week"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>
      </div>

      <ErrorBanner message={error} onDismiss={() => setError(null)} />
      {fromCache && <OfflineNotice what="tasks" empty={weekTaskCount === 0} onRetry={reload} />}

      {/* Filter buttons: horizontal scroll on small screens */}
      <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1 scrollbar-hide">
        {(['all', 'completed', 'incomplete'] as const).map(filterOption => (
          <button
            key={filterOption}
            onClick={() => setFilter(filterOption)}
            aria-pressed={filter === filterOption}
            className={`inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-lg text-xs font-medium transition-colors capitalize cursor-pointer whitespace-nowrap flex-shrink-0 ${
              filter === filterOption
                ? 'bg-indigo-600 text-on-accent'
                : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700 hover:border-indigo-300 dark:hover:border-indigo-700'
            }`}
          >
            <Filter className="h-3 w-3" />
            {filterOption}
          </button>
        ))}
      </div>

      {/* Add Task Form */}
      <div className={`bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-card ${isCompact ? 'p-4' : 'p-5'}`}>
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">Add a task</h3>
        {/* Mobile: stacked single column; md+: 5-column grid */}
        <div className="grid grid-cols-1 xs:grid-cols-2 md:grid-cols-6 gap-3">
          <input
            type="text"
            value={newTask}
            onChange={e => setNewTask(e.target.value)}
            placeholder="Task title…"
            aria-label="Task title"
            className={`${inputClass} xs:col-span-2 md:col-span-2`}
            onKeyDown={e => e.key === 'Enter' && addTask()}
          />
          <select
            value={selectedDay}
            onChange={e => setSelectedDay(e.target.value)}
            aria-label="Day"
            className={inputClass}
          >
            <option value="">Pick a day</option>
            {days.map(day => (
              <option key={day} value={day}>{day}</option>
            ))}
          </select>
          <input
            type="time"
            value={selectedTime}
            onChange={e => setSelectedTime(e.target.value)}
            aria-label="Time (optional)"
            className={inputClass}
          />
          <div className="flex gap-2 xs:col-span-2 md:col-span-2">
            <select
              value={selectedRecurring}
              onChange={e => setSelectedRecurring(e.target.value as 'none' | 'weekly')}
              aria-label="Repeat"
              className={`${inputClass} flex-1`}
            >
              <option value="none">No repeat</option>
              <option value="weekly">Weekly</option>
            </select>
            <button
              onClick={addTask}
              disabled={!newTask.trim() || !selectedDay || adding}
              aria-label="Add task"
              className="inline-flex items-center justify-center w-[48px] flex-shrink-0 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 disabled:opacity-50 text-on-accent rounded-lg transition duration-200 cursor-pointer shadow-sm shadow-indigo-500/20"
            >
              {adding ? <Loader2 className="h-5 w-5 animate-spin" /> : <Plus className="h-5 w-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Weekly Grid */}
      {tasksLoading ? (
        <div className="flex flex-col items-center justify-center py-16 gap-3">
          <Loader2 className="h-8 w-8 text-indigo-500 animate-spin" />
          <p className="text-sm text-slate-500 dark:text-slate-400">Loading tasks…</p>
        </div>
      ) : (
      <div className={`grid gap-4 ${isCompact ? 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3' : 'grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4'}`}>
        {days.map((day, index) => {
          const dayTasks = getTasksForDay(day);
          const dayDate = getDayDate(index);
          const isCurrentDay = isToday(dayDate);

          return (
            <div
              key={day}
              className={`bg-white dark:bg-slate-900 rounded-2xl border transition duration-200 ${
                isCurrentDay
                  ? 'border-indigo-300 dark:border-indigo-700 shadow-card'
                  : 'border-slate-200 dark:border-slate-800'
              } ${isCompact ? 'p-4' : 'p-5'}`}
            >
              <div className={`flex items-center justify-between ${isCompact ? 'mb-3' : 'mb-4'}`}>
                <div>
                  <h3 className={`font-semibold text-sm ${isCurrentDay ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-900 dark:text-white'}`}>
                    {day}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {format(dayDate, 'MMM d')}
                  </p>
                </div>
                <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                  isCurrentDay
                    ? 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                }`}>
                  {dayTasks.length}
                </span>
              </div>

              <div className="space-y-2">
                {dayTasks.map(task => (
                  <div
                    key={task.id}
                    className={`p-3 rounded-xl border transition duration-150 ${
                      task.completed
                        ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/50'
                        : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700/60 hover:border-indigo-200 dark:hover:border-indigo-800/50'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      {/* 36px hit area around a 20px circle; -m-2 keeps the card layout unchanged */}
                      <button
                        onClick={() => toggleTask(task)}
                        aria-label={task.completed ? 'Mark as not completed' : 'Mark as completed'}
                        className="group -m-2 h-9 w-9 flex-shrink-0 flex items-center justify-center rounded-full cursor-pointer"
                      >
                        <span
                          className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition-colors duration-150 ${
                            task.completed
                              ? 'bg-emerald-500 border-emerald-500'
                              : 'border-slate-400 dark:border-slate-500 group-hover:border-indigo-500 dark:group-hover:border-indigo-400'
                          }`}
                        >
                          {task.completed && <Check className="h-3 w-3 text-white" aria-hidden="true" />}
                        </span>
                      </button>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p className={`text-sm leading-snug break-words min-w-0 ${
                            task.completed
                              ? 'text-slate-500 dark:text-slate-400 line-through'
                              : 'text-slate-800 dark:text-slate-200'
                          }`}>
                            {task.title}
                          </p>
                          {task.recurring === 'weekly' && (
                            <span className="text-[10px] px-1.5 py-0.5 bg-indigo-100 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 rounded font-medium">
                              weekly
                            </span>
                          )}
                        </div>
                        {task.time && (
                          <div className="flex items-center gap-1 mt-1">
                            <Clock className="h-3 w-3 text-slate-400" />
                            <span className="text-[11px] tabular-nums text-slate-500 dark:text-slate-400">{task.time}</span>
                          </div>
                        )}
                      </div>
                      <div className="flex flex-shrink-0 -mr-1.5">
                        <button
                          onClick={() => setEditingTaskData(task)}
                          className="inline-flex h-9 w-9 -my-2 [@media(pointer:fine)]:h-7 [@media(pointer:fine)]:w-7 [@media(pointer:fine)]:-my-1 items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-700/70 transition-colors cursor-pointer hover:text-indigo-600 dark:hover:text-indigo-400"
                          title="Edit"
                          aria-label="Edit task"
                        >
                          <Pencil className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button
                          onClick={() => duplicateTask(task)}
                          className="inline-flex h-9 w-9 -my-2 [@media(pointer:fine)]:h-7 [@media(pointer:fine)]:w-7 [@media(pointer:fine)]:-my-1 items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-700/70 transition-colors cursor-pointer hover:text-sky-600 dark:hover:text-sky-400"
                          title="Duplicate"
                          aria-label="Duplicate task"
                        >
                          <Copy className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button
                          onClick={() => setDeletingTask(task)}
                          className="inline-flex h-9 w-9 -my-2 [@media(pointer:fine)]:h-7 [@media(pointer:fine)]:w-7 [@media(pointer:fine)]:-my-1 items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-700/70 transition-colors cursor-pointer hover:text-rose-600 dark:hover:text-rose-400"
                          title="Delete"
                          aria-label="Delete task"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
                {dayTasks.length === 0 && (
                  <p className="text-center text-slate-500 dark:text-slate-400 text-xs py-6">
                    No tasks
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>
      )}

      {deletingTask && (
        <ConfirmDialog
          title="Delete task?"
          message={<>&quot;{deletingTask.title}&quot; will be deleted. You can't undo this.</>}
          onConfirm={async () => {
            await deleteTask(deletingTask.id);
            setDeletingTask(null);
          }}
          onCancel={() => setDeletingTask(null)}
        />
      )}

      {editingTaskData && (
        <EditTaskModal
          task={editingTaskData}
          days={days}
          onSave={updates => updateTask(editingTaskData.id, updates)}
          onClose={() => setEditingTaskData(null)}
        />
      )}
    </div>
  );
};

export default WeeklyPlanner;
