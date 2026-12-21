import React, { useState, useEffect, useRef } from 'react';
import { Plus, Check, Trash2, Pencil, Copy, ChevronLeft, ChevronRight, Repeat, Loader2 } from 'lucide-react';
import { PlannerTask } from '../types';
import { useAuth } from '../hooks/useAuth';
import { format, startOfWeek, addDays, isToday, isSameMonth, subWeeks, addWeeks } from 'date-fns';
import EditTaskModal from './EditTaskModal';
import ErrorBanner from './ErrorBanner';
import ConfirmDialog from './ConfirmDialog';
import OfflineNotice from './OfflineNotice';
import { useReload } from '../hooks/useReload';
import { dateToWeekKey } from '../utils/weekKey';
import { SAVE_ERROR } from '../constants/messages';
import { getPlannerTasks, carryWeeklyTasks, createPlannerTask, updatePlannerTask, deletePlannerTask } from '../api/plannerApi';

const CARRY_ERROR = "We couldn't copy your weekly tasks into this week. Check your connection, then reload the page.";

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
  const [error, setError] = useState<string | null>(null);
  const [deletingTask, setDeletingTask] = useState<PlannerTask | null>(null);
  const [fromCache, setFromCache] = useState(false);
  const { reloadKey, reload } = useReload();
  const { user } = useAuth();
  const userId = user?.id;
  const titleInputRef = useRef<HTMLInputElement>(null);

  const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

  const currentWeekKey = dateToWeekKey(currentWeek);

  useEffect(() => {
    if (!userId) return;
    // Ignore a response that arrives after the user has already moved to
    // another week, so a slow request can't overwrite the visible week.
    let cancelled = false;
    setTasksLoading(true);
    const load = async () => {
      // Weekly tasks are copied into this week and later ones, never into the
      // past. The copying has to finish first, or the copies wouldn't show.
      const isPastWeek = currentWeekKey < dateToWeekKey(new Date());
      const carried = isPastWeek || (await carryWeeklyTasks(userId, currentWeekKey));
      const loaded = await getPlannerTasks(userId, currentWeekKey);
      if (cancelled) return;
      setTasks(loaded.items);
      setFromCache(loaded.fromCache);
      setTasksLoading(false);
      // When the week itself didn't load, OfflineNotice already says so.
      if (!carried && !loaded.fromCache) setError(CARRY_ERROR);
    };
    load();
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

  // Opening a week loads it and copies weekly tasks into it (see the effect above).
  const goToWeek = (week: Date) => {
    setError(null);
    setCurrentWeek(week);
    onWeekChange?.(dateToWeekKey(week));
  };

  const getDayDate = (dayIndex: number) => addDays(currentWeek, dayIndex);
  const weekTaskCount = tasks.filter(task => task.weekKey === currentWeekKey).length;

  const thisWeek = startOfWeek(new Date(), { weekStartsOn: 1 });
  const isThisWeek = currentWeekKey === dateToWeekKey(thisWeek);
  const lastDay = getDayDate(6);
  const weekLabel = `${format(currentWeek, 'MMM d')} to ${format(lastDay, isSameMonth(currentWeek, lastDay) ? 'd, yyyy' : 'MMM d, yyyy')}`;

  /** The + in a day's pane: fills in the day and goes to the title. */
  const startTaskOn = (day: string) => {
    setSelectedDay(day);
    titleInputRef.current?.focus();
  };

  return (
    <div className="space-y-4">
      {/* Which week, and what to show of it */}
      <div className="flex items-center justify-between gap-x-6 gap-y-3 flex-wrap">
        <div className="flex items-center gap-1 min-w-0 -ml-2.5">
          <button onClick={() => goToWeek(subWeeks(currentWeek, 1))} className="icon-btn" aria-label="Previous week">
            <ChevronLeft className="h-6 w-6" aria-hidden="true" />
          </button>
          <button
            onClick={() => goToWeek(addWeeks(currentWeek, 1))}
            // Weekly tasks move on from week to week, so don't skip one mid-copy.
            disabled={tasksLoading}
            className="icon-btn"
            aria-label="Next week"
          >
            <ChevronRight className="h-6 w-6" aria-hidden="true" />
          </button>
          <div className="min-w-0 pl-1.5">
            <h2 className="text-lg font-bold leading-tight">{weekLabel}</h2>
            <p className="text-sm text-fg/80 tabular-nums" role="status">
              {tasksLoading ? 'Loading…' : `${currentWeekKey} · ${weekTaskCount} task${weekTaskCount !== 1 ? 's' : ''}`}
            </p>
          </div>
          {!isThisWeek && (
            <button onClick={() => goToWeek(thisWeek)} className="btn btn-soft ml-2">
              This week
            </button>
          )}
        </div>

        <div className="flex p-1 -mx-1 sm:mx-0 rounded-full bg-fg/10" role="group" aria-label="Show">
          {(['all', 'completed', 'incomplete'] as const).map(filterOption => (
            <button
              key={filterOption}
              onClick={() => setFilter(filterOption)}
              aria-pressed={filter === filterOption}
              className={`px-3.5 min-h-[40px] rounded-full text-sm font-semibold transition capitalize cursor-pointer ${
                filter === filterOption ? 'bg-fg text-on-fg' : 'hover:bg-fg/10'
              }`}
            >
              {filterOption}
            </button>
          ))}
        </div>
      </div>

      <ErrorBanner message={error} onDismiss={() => setError(null)} />
      {fromCache && <OfflineNotice what="tasks" empty={weekTaskCount === 0} onRetry={reload} />}

      {/* Add a task */}
      <section aria-label="Add a task" className="pane p-3 grid grid-cols-2 md:grid-cols-[1fr_1fr_1fr_auto] xl:grid-cols-[minmax(0,1fr)_9rem_8rem_8.5rem_auto] gap-2">
        <input
          ref={titleInputRef}
          type="text"
          value={newTask}
          onChange={e => setNewTask(e.target.value)}
          placeholder="Add a task…"
          aria-label="Task title"
          className="field col-span-2 md:col-span-4 xl:col-span-1 scroll-mt-24"
          onKeyDown={e => e.key === 'Enter' && addTask()}
        />
        <select value={selectedDay} onChange={e => setSelectedDay(e.target.value)} aria-label="Day" className="field">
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
          className="field"
        />
        <select
          value={selectedRecurring}
          onChange={e => setSelectedRecurring(e.target.value as 'none' | 'weekly')}
          aria-label="Repeat"
          className="field"
        >
          <option value="none">No repeat</option>
          <option value="weekly">Weekly</option>
        </select>
        <button onClick={addTask} disabled={!newTask.trim() || !selectedDay || adding} className="btn btn-solid">
          {adding ? (
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
          ) : (
            <Plus className="h-5 w-5" aria-hidden="true" />
          )}
          Add task
        </button>
      </section>

      {/* The week */}
      <div className="week-room" aria-busy={tasksLoading}>
        <div className="week">
          {days.map((day, index) => {
            const dayTasks = tasksLoading ? [] : getTasksForDay(day);
            const all = tasksLoading ? [] : tasks.filter(t => t.dayKey === day && t.weekKey === currentWeekKey);
            const done = all.filter(t => t.completed).length;
            const dayDate = getDayDate(index);
            const isCurrentDay = isToday(dayDate);

            return (
              <section
                key={day}
                aria-labelledby={`day-${day}`}
                aria-current={isCurrentDay ? 'date' : undefined}
                className={`day pane ${isCurrentDay ? 'pane-lit' : ''}`}
                style={{ '--done': all.length ? done / all.length : 0 } as React.CSSProperties}
              >
                <div className="day-head">
                  <p className="day-number">
                    <span className="sr-only">{format(dayDate, 'MMMM')} </span>
                    {format(dayDate, 'd')}
                  </p>
                  <div className="day-name">
                    <h3 id={`day-${day}`} className="text-[0.9375rem] font-bold leading-tight">{day}</h3>
                    <p className="text-[0.8125rem] text-fg/80 tabular-nums">
                      {tasksLoading ? '\u00a0' : all.length ? `${done} of ${all.length} done` : 'No tasks'}
                    </p>
                  </div>
                  <button
                    onClick={() => startTaskOn(day)}
                    className="day-add icon-btn icon-btn-sm -mr-1"
                    aria-label={`Add a task on ${day}`}
                    title={`Add a task on ${day}`}
                  >
                    <Plus className="h-[1.125rem] w-[1.125rem]" aria-hidden="true" />
                  </button>
                </div>

                {dayTasks.length > 0 && (
                  <ul className="day-tasks">
                    {dayTasks.map(task => (
                      <li key={task.id} className="task">
                        {/* 36px to press around a 20px bead */}
                        <button
                          onClick={() => toggleTask(task)}
                          aria-label={task.completed ? 'Mark as not completed' : 'Mark as completed'}
                          className="task-bead h-9 w-9 flex items-center justify-center rounded-full cursor-pointer"
                        >
                          <span className={`bead h-5 w-5 ${task.completed ? 'is-full' : ''}`}>
                            {task.completed && <Check className="h-3 w-3" strokeWidth={3.5} aria-hidden="true" />}
                          </span>
                        </button>
                        <p className={`task-title ${task.completed ? 'line-through decoration-1 text-fg/80' : ''}`}>
                          {task.title}
                        </p>
                        {(task.time || task.recurring === 'weekly') && (
                          <p className="task-meta">
                            {task.time}
                            {task.recurring === 'weekly' && (
                              <span title="Repeats weekly">
                                <Repeat className="h-3.5 w-3.5" aria-hidden="true" />
                                <span className="sr-only">weekly</span>
                              </span>
                            )}
                          </p>
                        )}
                        <div className="task-actions">
                          <button onClick={() => setEditingTaskData(task)} className="icon-btn icon-btn-sm" title="Edit" aria-label="Edit task">
                            <Pencil className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <button onClick={() => duplicateTask(task)} className="icon-btn icon-btn-sm" title="Duplicate" aria-label="Duplicate task">
                            <Copy className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <button onClick={() => setDeletingTask(task)} className="icon-btn icon-btn-sm" title="Delete" aria-label="Delete task">
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      </div>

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
