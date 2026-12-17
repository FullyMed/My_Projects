import React, { useState, useEffect } from 'react';
import { Plus, Target, Check, Trash2, TrendingUp, RotateCcw, Unlock, Lock, Loader2 } from 'lucide-react';
import { Goal, GoalStatus } from '../types';
import { useAuth } from '../hooks/useAuth';
import { useCompactMode } from '../hooks/useCompactMode';
import { getGoals, createGoal, updateGoal, deleteGoal } from '../api/goalsApi';
import ErrorBanner from './ErrorBanner';
import ConfirmDialog from './ConfirmDialog';
import OfflineNotice from './OfflineNotice';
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

  const statusConfig: Record<GoalStatus, { label: string; classes: string }> = {
    'Completed': { label: 'Completed', classes: 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/50' },
    'In Progress': { label: 'In progress', classes: 'text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/40 border-indigo-200 dark:border-indigo-800/50' },
    'Not Started': { label: 'Not started', classes: 'text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700' },
  };

  const inputClass =
    'w-full px-3.5 py-3 text-base sm:text-sm border border-slate-200 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 transition-colors min-h-[48px]';

  return (
    <div className={isCompact ? 'space-y-4' : 'space-y-6'}>
      {/* Stats: 3 equal columns that shrink on small screens */}
      {goals.length > 0 && (
        <div className={`grid grid-cols-3 ${isCompact ? 'gap-2 xs:gap-3' : 'gap-3 xs:gap-4'}`}>
          {[
            { label: 'Total', value: goals.length, color: 'text-slate-900 dark:text-white' },
            { label: 'Completed', value: completedCount, color: 'text-emerald-600 dark:text-emerald-400' },
            { label: 'Progress', value: `${completionPct}%`, color: 'text-indigo-600 dark:text-indigo-400' },
          ].map(stat => (
            <div key={stat.label} className="bg-white dark:bg-slate-900 rounded-2xl px-2 xs:px-4 py-3 xs:py-4 shadow-card border border-slate-200 dark:border-slate-800 text-center">
              <p className={`text-xl xs:text-2xl font-bold tabular-nums ${stat.color}`}>{stat.value}</p>
              <p className="text-[10px] xs:text-xs text-slate-500 dark:text-slate-400 mt-0.5 xs:mt-1 font-medium">{stat.label}</p>
            </div>
          ))}
        </div>
      )}

      <ErrorBanner message={error} onDismiss={() => setError(null)} />
      {fromCache && <OfflineNotice what="goals" empty={goals.length === 0} onRetry={reload} />}

      {/* Add Goal Form */}
      <div className={`bg-white dark:bg-slate-900 rounded-2xl shadow-card border border-slate-200 dark:border-slate-800 ${isCompact ? 'p-4' : 'p-5'}`}>
        <h3 className={`font-semibold text-slate-900 dark:text-white ${isCompact ? 'text-sm mb-3' : 'text-sm mb-4'}`}>New goal</h3>
        <div className={`grid gap-3 ${isCompact ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2'}`}>
          <input
            type="text"
            value={newGoal.title}
            onChange={e => setNewGoal({ ...newGoal, title: e.target.value })}
            placeholder="Goal (e.g. Run, Read books)"
            aria-label="Goal"
            className={inputClass}
          />
          <input
            type="text"
            value={newGoal.description}
            onChange={e => setNewGoal({ ...newGoal, description: e.target.value })}
            placeholder="Description (optional)"
            aria-label="Description (optional)"
            className={inputClass}
          />
          <div className="flex gap-2">
            <input
              type="number"
              value={newGoal.target}
              onChange={e => setNewGoal({ ...newGoal, target: e.target.value })}
              placeholder="Target"
              aria-label="Target"
              min="0"
              step="any"
              aria-invalid={newGoal.target !== '' && !targetValid}
              className={`${inputClass} flex-1`}
            />
            <select
              value={newGoal.unit}
              onChange={e => setNewGoal({ ...newGoal, unit: e.target.value })}
              aria-label="Unit"
              className="px-3 py-2.5 text-base sm:text-sm border border-slate-200 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent bg-white dark:bg-slate-800 text-slate-900 dark:text-white transition-colors"
            >
              {units.map(unit => (
                <option key={unit.value} value={unit.value}>{unit.label}</option>
              ))}
            </select>
          </div>
          <div className="flex items-center justify-between gap-3">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={newGoal.allowExceedTarget}
                onChange={e => setNewGoal({ ...newGoal, allowExceedTarget: e.target.checked })}
                className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span className="text-sm text-slate-700 dark:text-slate-300">Can go past the target</span>
            </label>
            <button
              onClick={addGoal}
              disabled={!newGoal.title.trim() || !targetValid || adding}
              className="inline-flex items-center gap-2 px-4 min-h-[44px] bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 disabled:opacity-50 text-on-accent rounded-lg text-sm font-medium transition duration-200 cursor-pointer shadow-sm shadow-indigo-500/20"
            >
              {adding ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              Add goal
            </button>
          </div>
        </div>
      </div>

      {/* Goals Grid */}
      {goalsLoading ? (
        <div className="flex flex-col items-center justify-center py-16 gap-3">
          <Loader2 className="h-8 w-8 text-indigo-500 animate-spin" />
          <p className="text-sm text-slate-500 dark:text-slate-400">Loading goals…</p>
        </div>
      ) : goals.length > 0 ? (
        <div className={`grid ${isCompact ? 'gap-4 grid-cols-1 sm:grid-cols-2' : 'gap-5 grid-cols-1 md:grid-cols-2 lg:grid-cols-3'}`}>
          {goals.map(goal => {
            const progressPercentage = getProgressPercentage(goal.currentValue, goal.targetValue, goal.allowExceedTarget);
            const status = getGoalStatus(goal);
            const isComplete = goal.currentValue >= goal.targetValue;
            const isPending = pendingIds.has(goal.id);

            return (
              <div
                key={goal.id}
                className={`flex flex-col bg-white dark:bg-slate-900 rounded-2xl border transition duration-200 ${
                  isComplete
                    ? 'border-emerald-300 dark:border-emerald-800/60 shadow-[0_2px_12px_rgba(16,185,129,0.10)]'
                    : 'border-slate-200 dark:border-slate-800 shadow-card'
                } ${isCompact ? 'p-4' : 'p-5'}`}
              >
                {/* Card header */}
                <div className="flex items-start justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2.5 flex-1 min-w-0">
                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${
                      isComplete ? 'bg-emerald-100 dark:bg-emerald-950/50' : 'bg-indigo-100 dark:bg-indigo-950/50'
                    }`}>
                      <Target className={`h-4 w-4 ${isComplete ? 'text-emerald-600 dark:text-emerald-400' : 'text-indigo-600 dark:text-indigo-400'}`} />
                    </div>
                    <h3 className="font-semibold text-sm text-slate-900 dark:text-white line-clamp-2 break-words">{goal.title}</h3>
                  </div>
                  <div className="flex flex-shrink-0 -mr-1.5">
                    <button
                      onClick={() => setResetConfirmId(goal.id)}
                      aria-label="Reset progress"
                      className="inline-flex h-9 w-9 -my-1.5 [@media(pointer:fine)]:h-7 [@media(pointer:fine)]:w-7 [@media(pointer:fine)]:-my-0.5 items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer hover:text-amber-600 dark:hover:text-amber-400"
                      title="Reset progress"
                    >
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      onClick={() => setDeletingGoal(goal)}
                      disabled={isPending}
                      aria-label="Delete goal"
                      className="inline-flex h-9 w-9 -my-1.5 [@media(pointer:fine)]:h-7 [@media(pointer:fine)]:w-7 [@media(pointer:fine)]:-my-0.5 items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer hover:text-rose-600 dark:hover:text-rose-400"
                      title="Delete"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {goal.description && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 mb-3 leading-relaxed break-words">{goal.description}</p>
                )}

                {/* Status badge */}
                <span className={`self-start inline-block text-[11px] font-semibold px-2 py-0.5 rounded-full border mb-3 ${statusConfig[status].classes}`}>
                  {statusConfig[status].label}
                </span>

                {/* Progress */}
                <div className="mb-4">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs tabular-nums text-slate-500 dark:text-slate-400">
                      {goal.currentValue} / {goal.targetValue} {goal.unit}
                    </span>
                    <span className="text-xs font-semibold tabular-nums text-slate-700 dark:text-slate-300">
                      {Math.round(progressPercentage)}%
                    </span>
                  </div>
                  <div
                    className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-2 overflow-hidden"
                    role="progressbar"
                    aria-label={`${goal.title} progress`}
                    aria-valuemin={0}
                    aria-valuemax={goal.targetValue}
                    aria-valuenow={goal.currentValue}
                    aria-valuetext={`${goal.currentValue} of ${goal.targetValue} ${goal.unit}`}
                  >
                    <div
                      className={`h-2 rounded-full transition-[width] duration-300 ease-out ${
                        isComplete
                          ? 'bg-gradient-to-r from-emerald-500 to-emerald-400'
                          : 'bg-gradient-to-r from-indigo-600 to-violet-500'
                      }`}
                      style={{ width: `${Math.min(progressPercentage, 100)}%` }}
                    />
                  </div>
                </div>

                {/* Controls: mt-auto pins them to the bottom so they line up across cards */}
                <div className="flex items-center justify-between mb-3 mt-auto">
                  <div className="flex gap-2">
                    <button
                      onClick={() => updateGoalProgress(goal, -1)}
                      disabled={goal.currentValue <= 0 || isPending}
                      aria-label="Decrease progress by 1"
                      className="min-h-[40px] min-w-[44px] px-3.5 text-sm font-medium tabular-nums bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40 text-slate-700 dark:text-slate-300 rounded-lg transition-colors cursor-pointer"
                    >
                      −1
                    </button>
                    <button
                      onClick={() => updateGoalProgress(goal, 1)}
                      disabled={isPending || (!goal.allowExceedTarget && goal.currentValue >= goal.targetValue)}
                      aria-label="Increase progress by 1"
                      className="disabled:opacity-40 min-h-[40px] min-w-[44px] px-3.5 text-sm font-medium tabular-nums bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 rounded-lg transition-colors cursor-pointer"
                    >
                      +1
                    </button>
                  </div>
                  {isComplete && (
                    <div className="flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                      <Check className="h-3.5 w-3.5" />
                      <span className="text-xs font-semibold">Done</span>
                    </div>
                  )}
                </div>

                {/* Allow exceed toggle */}
                <button
                  onClick={() => toggleAllowExceed(goal)}
                  disabled={isPending}
                  aria-pressed={goal.allowExceedTarget}
                  className={`w-full inline-flex items-center justify-center gap-1.5 px-3 min-h-[40px] rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    goal.allowExceedTarget
                      ? 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/50'
                      : 'bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700 hover:border-indigo-200 dark:hover:border-indigo-800/50'
                  }`}
                >
                  {goal.allowExceedTarget ? <Unlock className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
                  {goal.allowExceedTarget ? 'Can go past target' : 'Stops at target'}
                </button>

                {/* Reset confirmation */}
                {resetConfirmId === goal.id && (
                  <div className="mt-3 p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 rounded-xl">
                    <p className="text-xs text-amber-700 dark:text-amber-300 mb-2 font-medium">Reset progress to 0?</p>
                    <div className="flex gap-2">
                      <button
                        onClick={() => resetProgress(goal.id)}
                        disabled={isPending}
                        className="flex-1 px-2 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-medium transition-colors cursor-pointer"
                      >
                        Reset
                      </button>
                      <button
                        onClick={() => setResetConfirmId(null)}
                        className="flex-1 px-2 py-1.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-lg text-xs font-medium transition-colors cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : fromCache ? null : (
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-16 shadow-card border border-slate-200 dark:border-slate-800 text-center">
          <div className="w-14 h-14 bg-slate-100 dark:bg-slate-800 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <TrendingUp className="h-7 w-7 text-slate-400" />
          </div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-white mb-2">No goals yet</h3>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Add a goal above, then press +1 each time you make progress.
          </p>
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
