import React, { useState, useEffect } from 'react';
import { Plus, Minus, Trash2, RotateCcw, Unlock, Lock, Loader2 } from 'lucide-react';
import { Goal, GoalStatus } from '../types';
import { useAuth } from '../hooks/useAuth';
import { useCompactMode } from '../hooks/useCompactMode';
import { getGoals, createGoal, updateGoal, deleteGoal } from '../api/goalsApi';
import ErrorBanner from './ErrorBanner';
import ConfirmDialog from './ConfirmDialog';
import OfflineNotice from './OfflineNotice';
import GoalBeads from './GoalBeads';
import { useReload } from '../hooks/useReload';
import { SAVE_ERROR } from '../constants/messages';

const GoalTracker: React.FC = () => {
  const { isCompact } = useCompactMode();
  const [goals, setGoals] = useState<Goal[]>([]);
  const [newGoal, setNewGoal] = useState({
    title: '',
    description: '',
    target: '',
    unit: 'times',
    allowExceedTarget: false,
  });
  const [resetConfirmId, setResetConfirmId] = useState<string | null>(null);
  const [goalsLoading, setGoalsLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  // Goals with an update in flight. Their controls are disabled so rapid
  // clicks can't send two writes computed from the same stale value.
  const [pendingIds, setPendingIds] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [deletingGoal, setDeletingGoal] = useState<Goal | null>(null);
  const [fromCache, setFromCache] = useState(false);
  const { reloadKey, reload } = useReload();
  const { user } = useAuth();
  const userId = user?.id;

  const units = [
    { value: 'times', label: 'times' },
    { value: 'hours', label: 'hours' },
    { value: 'minutes', label: 'minutes' },
    { value: 'days', label: 'days' },
    { value: 'pages', label: 'pages' },
    { value: 'miles', label: 'miles' },
    { value: 'kg', label: 'kg' },
  ];

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    setGoalsLoading(true);
    getGoals(userId).then(loaded => {
      if (cancelled) return;
      setGoals(loaded.items);
      setFromCache(loaded.fromCache);
      setGoalsLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [userId, reloadKey]);

  const parsedTarget = Number(newGoal.target);
  const targetValid = newGoal.target.trim() !== '' && Number.isFinite(parsedTarget) && parsedTarget > 0;

  const addGoal = async () => {
    if (!newGoal.title.trim() || !targetValid || !userId || adding) return;

    setAdding(true);
    const goal = await createGoal(userId, {
      title: newGoal.title.trim(),
      description: newGoal.description.trim() || undefined,
      targetValue: parsedTarget,
      currentValue: 0,
      unit: newGoal.unit,
      allowExceedTarget: newGoal.allowExceedTarget,
    });
    setAdding(false);

    if (goal) {
      setGoals(prev => [...prev, goal]);
      setNewGoal({ title: '', description: '', target: '', unit: 'times', allowExceedTarget: false });
      setError(null);
    } else {
      setError(SAVE_ERROR);
    }
  };

  const setPending = (goalId: string, pending: boolean) =>
    setPendingIds(prev => {
      const next = new Set(prev);
      if (pending) next.add(goalId);
      else next.delete(goalId);
      return next;
    });

  /** Runs one update for a goal, locking its controls until it settles. */
  const runGoalUpdate = async (goalId: string, updates: Partial<Goal>): Promise<boolean> => {
    if (!userId || pendingIds.has(goalId)) return false;
    setPending(goalId, true);
    const updated = await updateGoal(userId, goalId, updates);
    setPending(goalId, false);
    if (updated) {
      setGoals(prev => prev.map(g => (g.id === goalId ? updated : g)));
      return true;
    }
    setError(SAVE_ERROR);
    return false;
  };

  const updateGoalProgress = (goal: Goal, increment: number) => {
    let newCurrentValue = goal.currentValue + increment;
    if (!goal.allowExceedTarget) {
      // A goal switched back to "stops at target" can already be past it; -1 should still take off only 1.
      newCurrentValue = Math.max(0, Math.min(newCurrentValue, Math.max(goal.targetValue, goal.currentValue)));
    } else {
      newCurrentValue = Math.max(0, newCurrentValue);
    }
    if (newCurrentValue === goal.currentValue) return;
    runGoalUpdate(goal.id, { currentValue: newCurrentValue });
  };

  const toggleAllowExceed = (goal: Goal) => {
    runGoalUpdate(goal.id, { allowExceedTarget: !goal.allowExceedTarget });
  };

  const resetProgress = async (goalId: string) => {
    if (await runGoalUpdate(goalId, { currentValue: 0 })) {
      setResetConfirmId(null);
    }
  };

  const deleteGoalHandler = async (goalId: string) => {
    if (!userId || pendingIds.has(goalId)) return;
    setPending(goalId, true);
    const success = await deleteGoal(userId, goalId);
    setPending(goalId, false);
    if (success) {
      setGoals(prev => prev.filter(goal => goal.id !== goalId));
    } else {
      setError(SAVE_ERROR);
    }
  };

  const getProgressPercentage = (current: number, target: number, allowExceed: boolean) => {
    if (target <= 0) return 0;
    if (allowExceed) return (current / target) * 100;
    return Math.min((current / target) * 100, 100);
  };

  const getGoalStatus = (goal: Goal): GoalStatus => {
    if (goal.currentValue === 0) return 'Not Started';
    if (goal.currentValue >= goal.targetValue) return 'Completed';
    return 'In Progress';
  };

  const completedCount = goals.filter(g => g.currentValue >= g.targetValue).length;
  const completionPct = goals.length > 0 ? Math.round((completedCount / goals.length) * 100) : 0;

  const statusLabels: Record<GoalStatus, string> = {
    'Completed': 'Completed',
    'In Progress': 'In progress',
    'Not Started': 'Not started',
  };

  return (
    <div className="space-y-4">
      {goals.length > 0 && (
        <p className="text-lg font-bold tabular-nums">
          {completedCount} of {goals.length} goal{goals.length !== 1 ? 's' : ''} completed ({completionPct}%)
        </p>
      )}

      <ErrorBanner message={error} onDismiss={() => setError(null)} />
      {fromCache && <OfflineNotice what="goals" empty={goals.length === 0} onRetry={reload} />}

      {/* New goal */}
      <section aria-label="New goal" className="pane p-3 grid grid-cols-2 gap-2 2xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_7rem_7.5rem_auto]">
        <input
          type="text"
          value={newGoal.title}
          onChange={e => setNewGoal({ ...newGoal, title: e.target.value })}
          placeholder="Goal (e.g. Run, Read books)"
          aria-label="Goal"
          className="field col-span-2 md:col-span-1"
        />
        <input
          type="text"
          value={newGoal.description}
          onChange={e => setNewGoal({ ...newGoal, description: e.target.value })}
          placeholder="Description (optional)"
          aria-label="Description (optional)"
          className="field col-span-2 md:col-span-1"
        />
        <input
          type="number"
          value={newGoal.target}
          onChange={e => setNewGoal({ ...newGoal, target: e.target.value })}
          placeholder="Target"
          aria-label="Target"
          min="0"
          step="any"
          aria-invalid={newGoal.target !== '' && !targetValid}
          className="field"
        />
        <select
          value={newGoal.unit}
          onChange={e => setNewGoal({ ...newGoal, unit: e.target.value })}
          aria-label="Unit"
          className="field"
        >
          {units.map(unit => (
            <option key={unit.value} value={unit.value}>{unit.label}</option>
          ))}
        </select>
        <div className="col-span-2 2xl:col-span-1 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <label className="flex items-center gap-2.5 min-h-[44px] pl-1.5 cursor-pointer text-[0.9375rem] font-semibold">
            <input
              type="checkbox"
              checked={newGoal.allowExceedTarget}
              onChange={e => setNewGoal({ ...newGoal, allowExceedTarget: e.target.checked })}
              className="check"
            />
            Can go past the target
          </label>
          <button onClick={addGoal} disabled={!newGoal.title.trim() || !targetValid || adding} className="btn btn-solid">
            {adding ? (
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
            ) : (
              <Plus className="h-5 w-5" aria-hidden="true" />
            )}
            Add goal
          </button>
        </div>
      </section>

      {/* The goals: each one is a glass that fills with beads */}
      {goalsLoading ? (
        <div className="flex flex-col items-center justify-center py-16 gap-3" role="status">
          <Loader2 className="h-8 w-8 animate-spin" aria-hidden="true" />
          <p className="text-base font-medium">Loading goals…</p>
        </div>
      ) : goals.length > 0 ? (
        <ul className={`grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 ${isCompact ? 'gap-2.5' : 'gap-3 sm:gap-4'}`}>
          {goals.map(goal => {
            const progressPercentage = getProgressPercentage(goal.currentValue, goal.targetValue, goal.allowExceedTarget);
            const isComplete = goal.currentValue >= goal.targetValue;
            const isPending = pendingIds.has(goal.id);

            return (
              <li key={goal.id} className={`pane flex flex-col ${isComplete ? 'pane-lit' : ''} ${isCompact ? 'p-4' : 'p-5'}`}>
                <div className="flex items-start justify-between gap-2">
                  <h2 className="font-display text-2xl leading-[1.15] pb-1 -mb-1 font-extrabold tracking-tight line-clamp-2 break-words min-w-0">{goal.title}</h2>
                  <div className="flex flex-shrink-0 -mr-2 -mt-1">
                    <button
                      onClick={() => setResetConfirmId(goal.id)}
                      aria-label="Reset progress"
                      className="icon-btn icon-btn-sm"
                      title="Reset progress"
                    >
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      onClick={() => setDeletingGoal(goal)}
                      disabled={isPending}
                      aria-label="Delete goal"
                      className="icon-btn icon-btn-sm"
                      title="Delete"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {goal.description && (
                  <p className="mt-1.5 text-[0.9375rem] leading-snug break-words">{goal.description}</p>
                )}

                {/* mt-auto lines the beads and buttons up across a row */}
                <div className="mt-auto pt-5">
                  <GoalBeads title={goal.title} current={goal.currentValue} target={goal.targetValue} unit={goal.unit} />
                  <div className="flex items-end justify-between gap-3 mt-4">
                    <div className="min-w-0">
                      <p className="text-lg font-bold tabular-nums leading-tight break-words">
                        {goal.currentValue} / {goal.targetValue} {goal.unit}
                      </p>
                      <p className="text-sm tabular-nums text-fg/80">
                        {statusLabels[getGoalStatus(goal)]}, {Math.round(progressPercentage)}%
                      </p>
                    </div>
                    <div className="flex gap-1.5 flex-shrink-0">
                      <button
                        onClick={() => updateGoalProgress(goal, -1)}
                        disabled={goal.currentValue <= 0 || isPending}
                        aria-label="Decrease progress by 1"
                        className="btn btn-soft w-12 px-0"
                      >
                        <Minus className="h-5 w-5" aria-hidden="true" />
                      </button>
                      <button
                        onClick={() => updateGoalProgress(goal, 1)}
                        disabled={isPending || (!goal.allowExceedTarget && goal.currentValue >= goal.targetValue)}
                        aria-label="Increase progress by 1"
                        className="btn btn-solid tabular-nums"
                      >
                        +1
                      </button>
                    </div>
                  </div>
                </div>

                {resetConfirmId === goal.id ? (
                  <div className="mt-4 flex flex-wrap items-center gap-1.5">
                    <p className="flex-1 text-[0.9375rem] font-semibold">Reset progress to 0?</p>
                    <button onClick={() => setResetConfirmId(null)} className="btn btn-soft">
                      Cancel
                    </button>
                    <button onClick={() => resetProgress(goal.id)} disabled={isPending} className="btn btn-solid">
                      Reset
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => toggleAllowExceed(goal)}
                    disabled={isPending}
                    aria-pressed={goal.allowExceedTarget}
                    className="btn mt-2 -ml-2.5 -mb-2 px-2.5 self-start font-semibold hover:bg-fg/10"
                  >
                    {goal.allowExceedTarget ? (
                      <Unlock className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Lock className="h-4 w-4" aria-hidden="true" />
                    )}
                    {goal.allowExceedTarget ? 'Can go past target' : 'Stops at target'}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      ) : fromCache ? null : (
        <div className="pane px-6 py-14 sm:py-20 text-center">
          <div className="goal-beads max-w-[15rem] mx-auto mb-6" aria-hidden="true">
            {Array.from({ length: 5 }, (_, i) => (
              <span key={i} className="bead" />
            ))}
          </div>
          <h2 className="font-display text-2xl font-extrabold tracking-tight">No goals yet</h2>
          <p className="mt-1.5 text-base text-balance">Add a goal above, then press +1 each time you make progress.</p>
        </div>
      )}

      {deletingGoal && (
        <ConfirmDialog
          title="Delete goal?"
          message={<>&quot;{deletingGoal.title}&quot; and its progress will be deleted. You can't undo this.</>}
          onConfirm={async () => {
            await deleteGoalHandler(deletingGoal.id);
            setDeletingGoal(null);
          }}
          onCancel={() => setDeletingGoal(null)}
        />
      )}
    </div>
  );
};

export default GoalTracker;
