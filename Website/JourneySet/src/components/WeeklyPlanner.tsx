import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Plus, Check, Trash2, Pencil, Copy, ChevronLeft, ChevronRight, Repeat, Loader2 } from 'lucide-react';
import { PlannerTask } from '../types';
import { useAuth } from '../hooks/useAuth';
import { format, startOfWeek, addDays, isSameDay, subWeeks, addWeeks } from 'date-fns';
import EditTaskModal from './EditTaskModal';
import ErrorBanner from './ErrorBanner';
import ConfirmDialog from './ConfirmDialog';
import OfflineNotice from './OfflineNotice';
import { useItems } from '../hooks/useItems';
import { useToday } from '../hooks/useToday';
import { dateToWeekKey, weekLabel } from '../utils/weekKey';
import { DAYS, byTime } from '../utils/sorting';
import { createLatestSave } from '../utils/latestSave';
import { newId } from '../utils/newId';
import { MAX_TITLE, NOT_BLANK } from '../constants/limits';
import { DELETE_ERROR, SAVE_ERROR } from '../constants/messages';
import { getPlannerTasks, carryWeeklyTasks, createPlannerTask, updatePlannerTask, deletePlannerTask } from '../api/plannerApi';

const CARRY_ERROR = "We couldn't copy your weekly tasks into this week. Check your connection, then reload the page.";

/** How long "Added to Friday" stays next to the week. */
const NOTE_MS = 4000;

interface WeeklyPlannerProps {
  onWeekChange?: (weekKey: string) => void;
}

const WeeklyPlanner: React.FC<WeeklyPlannerProps> = ({ onWeekChange }) => {
  const { user } = useAuth();
  const userId = user?.id;
  const today = useToday();
  const [currentWeek, setCurrentWeek] = useState(() => startOfWeek(new Date(), { weekStartsOn: 1 }));
  const currentWeekKey = dateToWeekKey(currentWeek);

  const {
    items: tasks,
    setItems: setTasks,
    loading: tasksLoading,
    fromCache,
    warning,
    setWarning,
    reload,
  } = useItems<PlannerTask>(userId ? `${userId}/${currentWeekKey}` : null, async () => {
    // Weekly tasks are copied into this week and later ones, never into the
    // past. The copying has to finish first, or the copies wouldn't show.
    const isPastWeek = currentWeekKey < dateToWeekKey(new Date());
    const carried = isPastWeek || (await carryWeeklyTasks(userId!, currentWeekKey));
    const loaded = await getPlannerTasks(userId!, currentWeekKey);
    // When the week itself didn't load, OfflineNotice already says so.
    return carried || loaded.fromCache ? loaded : { ...loaded, warning: CARRY_ERROR };
  });

  const [newTask, setNewTask] = useState('');
  const [selectedDay, setSelectedDay] = useState('');
  const [selectedTime, setSelectedTime] = useState('');
  const [selectedRecurring, setSelectedRecurring] = useState<PlannerTask['recurring']>('none');
  const [editingTask, setEditingTask] = useState<PlannerTask | null>(null);
  const [deletingTask, setDeletingTask] = useState<PlannerTask | null>(null);
  const [filter, setFilter] = useState<'all' | 'completed' | 'incomplete'>('all');
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** The last change, in words, next to the week. On a phone the day itself can be far down the page. */
  const [note, setNote] = useState<string | null>(null);
  /** The task that was just added, so only that one moves in. */
  const [newestId, setNewestId] = useState<string | null>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);
  // Trying again after a failed save sends the same id, so it can't make a second task.
  const draftId = useRef(newId());
  const copyIds = useRef(new Map<string, string>());

  useEffect(() => {
    if (!note) return;
    const timer = setTimeout(() => setNote(null), NOTE_MS);
    return () => clearTimeout(timer);
  }, [note]);

  const thisWeek = startOfWeek(today, { weekStartsOn: 1 });
  const isThisWeek = currentWeekKey === dateToWeekKey(thisWeek);
  // Most tasks are for today, so that's where a new one goes until another day is picked.
  const day = selectedDay || (isThisWeek ? format(today, 'EEEE') : '');

  /** Puts a new task on screen, unless its week is no longer the one that's open. */
  const showNewTask = (task: PlannerTask) => {
    setTasks(prev => [...prev.filter(t => t.id !== task.id), task]);
    setNewestId(task.id);
    setError(null);
  };

  const addTask = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = newTask.trim();
    if (!title || !day || !userId || adding) return;

    setAdding(true);
    const task = await createPlannerTask(userId, {
      id: draftId.current,
      title,
      dayKey: day,
      weekKey: currentWeekKey,
      time: selectedTime || undefined,
      completed: false,
      recurring: selectedRecurring,
    });
    setAdding(false);

    if (!task) {
      setError(SAVE_ERROR);
      return;
    }
    showNewTask(task);
    setNote(`Added to ${task.dayKey}`);
    draftId.current = newId();
    // The day stays, so several tasks for the same day are quick to add.
    setNewTask('');
    setSelectedTime('');
    setSelectedRecurring('none');
  };

  const setCompleted = useMemo(
    () => (id: string, completed: boolean) =>
      setTasks(prev => prev.map(t => (t.id === id ? { ...t, completed } : t))),
    [setTasks]
  );
  const saveCompleted = useMemo(
    () =>
      createLatestSave<boolean>(
        async (id, completed) => userId !== undefined && (await updatePlannerTask(userId, id, { completed })) !== null,
        setCompleted
      ),
    [userId, setCompleted]
  );

  /** The tick shows at once. If it can't be saved, it goes back and the page says so. */
  const toggleTask = async (task: PlannerTask) => {
    setCompleted(task.id, !task.completed);
    const saved = await saveCompleted(task.id, task.completed, !task.completed);
    setError(saved ? null : SAVE_ERROR);
  };

  const deleteTask = async (taskId: string): Promise<string | null> => {
    if (!userId || !(await deletePlannerTask(userId, taskId))) return DELETE_ERROR;
    setTasks(prev => prev.filter(task => task.id !== taskId));
    setError(null);
    return null;
  };

  const duplicateTask = async (task: PlannerTask) => {
    // One copy at a time: a double click means one copy, not two.
    if (!userId || copyIds.current.get(task.id) === 'saving') return;
    const id = copyIds.current.get(task.id) ?? newId();
    copyIds.current.set(task.id, 'saving');
    const copy = await createPlannerTask(userId, {
      id,
      title: task.title,
      dayKey: task.dayKey,
      weekKey: task.weekKey,
      time: task.time,
      completed: false,
      recurring: 'none',
    });
    if (copy) {
      copyIds.current.delete(task.id);
      showNewTask(copy);
    } else {
      copyIds.current.set(task.id, id);
      setError(SAVE_ERROR);
    }
  };

  const updateTask = async (task: PlannerTask, updates: Partial<PlannerTask>): Promise<string | null> => {
    const updated = userId ? await updatePlannerTask(userId, task.id, updates) : null;
    if (!updated) return "We couldn't save your changes. Check your connection and try again.";
    setTasks(prev => prev.map(t => (t.id === task.id ? updated : t)));
    if (updated.weekKey !== task.weekKey) setNote('Moved to next week');
    setError(null);
    return null;
  };

  const weekTasks = tasks.filter(task => task.weekKey === currentWeekKey);
  const matchesFilter = (task: PlannerTask) => filter === 'all' || task.completed === (filter === 'completed');

  // Opening a week loads it and copies weekly tasks into it (see useItems above).
  const goToWeek = (week: Date) => {
    setError(null);
    setNote(null);
    setSelectedDay('');
    setCurrentWeek(week);
    onWeekChange?.(dateToWeekKey(week));
  };

  /** The + in a day's pane: fills in the day and goes to the title. */
  const startTaskOn = (dayName: string) => {
    setSelectedDay(dayName);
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
            <h2 className="text-lg font-bold leading-tight">{weekLabel(currentWeekKey)}</h2>
            <p className="text-sm text-fg/80 tabular-nums" role="status">
              {tasksLoading
                ? 'Loading…'
                : `${note ?? currentWeekKey} · ${weekTasks.length} task${weekTasks.length !== 1 ? 's' : ''}`}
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

      <ErrorBanner
        message={error ?? warning}
        onDismiss={() => {
          setError(null);
          setWarning(null);
        }}
      />
      {fromCache && <OfflineNotice what="tasks" empty={weekTasks.length === 0} onRetry={reload} />}

      {/* Add a task */}
      <form onSubmit={addTask} aria-label="Add a task" className="pane p-3 grid grid-cols-2 md:grid-cols-[1fr_1fr_1fr_auto] xl:grid-cols-[minmax(0,1fr)_9rem_8rem_8.5rem_auto] gap-2">
        <input
          ref={titleInputRef}
          type="text"
          value={newTask}
          onChange={e => setNewTask(e.target.value)}
          placeholder="Add a task…"
          aria-label="Task title"
          maxLength={MAX_TITLE}
          pattern={NOT_BLANK}
          required
          enterKeyHint="done"
          className="field col-span-2 md:col-span-4 xl:col-span-1 scroll-mt-24"
        />
        <select value={day} onChange={e => setSelectedDay(e.target.value)} aria-label="Day" required className="field">
          {!day && <option value="">Pick a day</option>}
          {DAYS.map(name => (
            <option key={name} value={name}>{name}</option>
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
          onChange={e => setSelectedRecurring(e.target.value as PlannerTask['recurring'])}
          aria-label="Repeat"
          className="field"
        >
          <option value="none">No repeat</option>
          <option value="weekly">Weekly</option>
        </select>
        <button type="submit" aria-disabled={adding} className="btn btn-solid">
          {adding ? (
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
          ) : (
            <Plus className="h-5 w-5" aria-hidden="true" />
          )}
          Add task
        </button>
      </form>

      {/* The week */}
      <div className="week-room" aria-busy={tasksLoading}>
        <div className="week">
          {DAYS.map((day, index) => {
            const all = tasksLoading ? [] : weekTasks.filter(t => t.dayKey === day);
            const dayTasks = all.filter(matchesFilter).sort(byTime);
            const done = all.filter(t => t.completed).length;
            const dayDate = addDays(currentWeek, index);
            const isCurrentDay = isSameDay(dayDate, today);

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
                      <li key={task.id} className={`task ${task.id === newestId ? 'item-enter' : ''}`}>
                        {/* 36px to press around a 20px bead */}
                        <button
                          onClick={() => toggleTask(task)}
                          aria-label={`Mark "${task.title}" as ${task.completed ? 'not completed' : 'completed'}`}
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
                          <button onClick={() => setEditingTask(task)} className="icon-btn icon-btn-sm" title="Edit" aria-label={`Edit "${task.title}"`}>
                            <Pencil className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <button onClick={() => duplicateTask(task)} className="icon-btn icon-btn-sm" title="Duplicate" aria-label={`Duplicate "${task.title}"`}>
                            <Copy className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <button onClick={() => setDeletingTask(task)} className="icon-btn icon-btn-sm" title="Delete" aria-label={`Delete "${task.title}"`}>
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
          onConfirm={() => deleteTask(deletingTask.id)}
          onClose={() => setDeletingTask(null)}
        />
      )}

      {editingTask && (
        <EditTaskModal
          task={editingTask}
          onSave={updates => updateTask(editingTask, updates)}
          onClose={() => setEditingTask(null)}
        />
      )}
    </div>
  );
};

export default WeeklyPlanner;
