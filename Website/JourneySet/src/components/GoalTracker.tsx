import React, { useMemo, useRef, useState } from 'react';
import { Plus, Minus, Trash2, Pencil, RotateCcw, Unlock, Lock, Loader2 } from 'lucide-react';
import { Goal } from '../types';
import { useAuth } from '../hooks/useAuth';
import { useCompactMode } from '../hooks/useCompactMode';
import { useItems } from '../hooks/useItems';
import { getGoals, createGoal, updateGoal, deleteGoal } from '../api/goalsApi';
import ErrorBanner from './ErrorBanner';
import ConfirmDialog from './ConfirmDialog';
import EditGoalModal from './EditGoalModal';
import OfflineNotice from './OfflineNotice';
import GoalBeads from './GoalBeads';
import { createLatestSave } from '../utils/latestSave';
import { newId } from '../utils/newId';
import { addProgress, goalPercent, goalStatus, isGoalDone, percent } from '../utils/goalProgress';
import { GOAL_UNITS } from '../constants/units';
import { MAX_DESCRIPTION, MAX_GOAL_VALUE, MAX_TITLE, NOT_BLANK } from '../constants/limits';
import { DELETE_ERROR, SAVE_ERROR } from '../constants/messages';

const EMPTY_GOAL = { title: '', description: '', target: '', unit: 'times', allowExceedTarget: false };

/** Goals with a bigger target also get a +10, so 300 minutes isn't 300 presses. */
const BIG_TARGET = 30;

const GoalTracker: React.FC = () => {
  const { isCompact } = useCompactMode();
  const { user } = useAuth();
  const userId = user?.id;
  const { items: goals, setItems: setGoals, loading, fromCache, reload } = useItems<Goal>(userId ?? null, () => getGoals(userId!));
  const [newGoal, setNewGoal] = useState(EMPTY_GOAL);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);
  const [resettingGoal, setResettingGoal] = useState<Goal | null>(null);
  const [deletingGoal, setDeletingGoal] = useState<Goal | null>(null);
  /** The goal that was just added, so only that one moves in. */
  const [newestId, setNewestId] = useState<string | null>(null);
  /** The goal that was just reached, so its beads can celebrate. */
  const [reachedId, setReachedId] = useState<string | null>(null);
  // Trying again after a failed save sends the same id, so it can't make a second goal.
  const draftId = useRef(newId());

  const change = (fields: Partial<typeof EMPTY_GOAL>) => setNewGoal(prev => ({ ...prev, ...fields }));

  const addGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId || adding) return;
    const targetValue = Number(newGoal.target);
    if (!(targetValue > 0)) {
      setError('The target needs to be more than 0.');
      return;
    }

    setAdding(true);
    const goal = await createGoal(userId, {
      id: draftId.current,
      title: newGoal.title.trim(),
      description: newGoal.description.trim() || undefined,
      targetValue,
      currentValue: 0,
      unit: newGoal.unit,
      allowExceedTarget: newGoal.allowExceedTarget,
    });
    setAdding(false);

    if (!goal) {
      setError(SAVE_ERROR);
      return;
    }
    setGoals(prev => [...prev.filter(g => g.id !== goal.id), goal]);
    setNewestId(goal.id);
    draftId.current = newId();
    setNewGoal(EMPTY_GOAL);
    setError(null);
  };

  const setProgress = useMemo(
    () => (id: string, currentValue: number) =>
      setGoals(prev => prev.map(g => (g.id === id ? { ...g, currentValue } : g))),
    [setGoals]
  );
  const saveProgress = useMemo(
    () =>
      createLatestSave<number>(
        async (id, currentValue) => userId !== undefined && (await updateGoal(userId, id, { currentValue })) !== null,
        setProgress
      ),
    [userId, setProgress]
  );

  /** The beads fill at once. If it can't be saved, they go back and the page says so. */
  const changeProgress = async (goal: Goal, amount: number) => {
    const next = addProgress(goal, amount);
    if (next === goal.currentValue) return;
    setProgress(goal.id, next);
    if (!isGoalDone(goal) && next >= goal.targetValue) setReachedId(goal.id);
    else if (goal.id === reachedId && next < goal.targetValue) setReachedId(null);
    const saved = await saveProgress(goal.id, goal.currentValue, next);
    setError(saved ? null : SAVE_ERROR);
  };

  /** Saves a change from a dialog. Resolves to an error message, or to null when it worked. */
  const saveGoal = async (goal: Goal, updates: Partial<Goal>): Promise<string | null> => {
    const updated = userId ? await updateGoal(userId, goal.id, updates) : null;
    if (!updated) return SAVE_ERROR;
    setGoals(prev => prev.map(g => (g.id === goal.id ? updated : g)));
    setError(null);
    return null;
  };

  const removeGoal = async (goal: Goal): Promise<string | null> => {
    if (!userId || !(await deleteGoal(userId, goal.id))) return DELETE_ERROR;
    setGoals(prev => prev.filter(g => g.id !== goal.id));
    setError(null);
    return null;
  };

  const doneCount = goals.filter(isGoalDone).length;

  return (
    <div className="space-y-4">
      {goals.length > 0 && (
        <p className="text-lg font-bold tabular-nums">
          {doneCount} of {goals.length} goal{goals.length !== 1 ? 's' : ''} completed ({percent(doneCount, goals.length)}%)
        </p>
      )}

      <ErrorBanner message={error} onDismiss={() => setError(null)} />
      {fromCache && <OfflineNotice what="goals" empty={goals.length === 0} onRetry={reload} />}

      {/* New goal */}
      <form
        onSubmit={addGoal}
        aria-label="New goal"
        className="pane p-3 grid grid-cols-2 gap-2 2xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_7rem_7.5rem_auto]"
      >
        <input
          type="text"
          value={newGoal.title}
          onChange={e => change({ title: e.target.value })}
          placeholder="Goal (e.g. Run, Read books)"
          aria-label="Goal"
          maxLength={MAX_TITLE}
          pattern={NOT_BLANK}
          required
          className="field col-span-2 md:col-span-1"
        />
        <input
          type="text"
          value={newGoal.description}
          onChange={e => change({ description: e.target.value })}
          placeholder="Description (optional)"
          aria-label="Description (optional)"
          maxLength={MAX_DESCRIPTION}
          className="field col-span-2 md:col-span-1"
        />
        <input
          type="number"
          inputMode="decimal"
          value={newGoal.target}
          onChange={e => change({ target: e.target.value })}
          placeholder="Target"
          aria-label="Target"
          min="0"
          max={MAX_GOAL_VALUE}
          step="any"
          required
          className="field"
        />
        <select value={newGoal.unit} onChange={e => change({ unit: e.target.value })} aria-label="Unit" className="field">
          {GOAL_UNITS.map(unit => (
            <option key={unit} value={unit}>{unit}</option>
          ))}
        </select>
        <div className="col-span-2 2xl:col-span-1 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <label className="flex items-center gap-2.5 min-h-[44px] pl-1.5 cursor-pointer text-[0.9375rem] font-semibold">
            <input
              type="checkbox"
              checked={newGoal.allowExceedTarget}
              onChange={e => change({ allowExceedTarget: e.target.checked })}
              className="check"
            />
            Can go past the target
          </label>
          <button type="submit" aria-disabled={adding} className="btn btn-solid max-sm:flex-1">
            {adding ? (
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
            ) : (
              <Plus className="h-5 w-5" aria-hidden="true" />
            )}
            Add goal
          </button>
        </div>
      </form>

      {/* The goals: each one is a glass that fills with beads */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-16 gap-3" role="status">
          <Loader2 className="h-8 w-8 animate-spin" aria-hidden="true" />
          <p className="text-base font-medium">Loading goals…</p>
        </div>
      ) : goals.length > 0 ? (
        <ul className={`grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 ${isCompact ? 'gap-2.5' : 'gap-3 sm:gap-4'}`}>
          {goals.map(goal => {
            const done = isGoalDone(goal);
            const full = done && !goal.allowExceedTarget;

            return (
              <li
                key={goal.id}
                className={`pane flex flex-col ${done ? 'pane-lit' : ''} ${isCompact ? 'p-4' : 'p-5'} ${
                  goal.id === newestId ? 'item-enter' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <h2 className="font-display text-2xl leading-[1.15] pb-1 -mb-1 font-extrabold tracking-tight line-clamp-2 break-words min-w-0">{goal.title}</h2>
                  <div className="flex flex-shrink-0 -mr-2 -mt-1">
                    <button onClick={() => setEditingGoal(goal)} aria-label={`Edit "${goal.title}"`} className="icon-btn icon-btn-sm" title="Edit">
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      onClick={() => setResettingGoal(goal)}
                      disabled={goal.currentValue === 0}
                      aria-label={`Reset the progress of "${goal.title}"`}
                      className="icon-btn icon-btn-sm"
                      title="Reset progress"
                    >
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button onClick={() => setDeletingGoal(goal)} aria-label={`Delete "${goal.title}"`} className="icon-btn icon-btn-sm" title="Delete">
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {goal.description && (
                  <p className="mt-1.5 text-[0.9375rem] leading-snug break-words whitespace-pre-line">{goal.description}</p>
                )}

                {/* mt-auto lines the beads and buttons up across a row */}
                <div className="mt-auto pt-5">
                  <GoalBeads
                    title={goal.title}
                    current={goal.currentValue}
                    target={goal.targetValue}
                    unit={goal.unit}
                    celebrate={goal.id === reachedId}
                  />
                  <div className="flex flex-wrap items-end justify-between gap-3 mt-4">
                    <div className="min-w-0">
                      <p className="text-lg font-bold tabular-nums leading-tight break-words">
                        {goal.currentValue} / {goal.targetValue} {goal.unit}
                      </p>
                      <p className="text-sm tabular-nums text-fg/80">
                        {goalStatus(goal)}, {goalPercent(goal)}%
                      </p>
                    </div>
                    <div className="flex gap-1.5 flex-shrink-0 ml-auto">
                      <button
                        onClick={() => changeProgress(goal, -1)}
                        disabled={goal.currentValue <= 0}
                        aria-label={`Take 1 off "${goal.title}"`}
                        className="btn btn-soft w-12 px-0"
                      >
                        <Minus className="h-5 w-5" aria-hidden="true" />
                      </button>
                      {goal.targetValue > BIG_TARGET && (
                        <button
                          onClick={() => changeProgress(goal, 10)}
                          disabled={full}
                          aria-label={`Add 10 to "${goal.title}"`}
                          className="btn btn-soft tabular-nums px-3.5"
                        >
                          +10
                        </button>
                      )}
                      <button
                        onClick={() => changeProgress(goal, 1)}
                        disabled={full}
                        aria-label={`Add 1 to "${goal.title}"`}
                        className="btn btn-solid tabular-nums"
                      >
                        +1
                      </button>
                    </div>
                  </div>
                </div>

                <button
                  onClick={async () => setError(await saveGoal(goal, { allowExceedTarget: !goal.allowExceedTarget }))}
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

      {editingGoal && (
        <EditGoalModal
          goal={editingGoal}
          onSave={updates => saveGoal(editingGoal, updates)}
          onClose={() => setEditingGoal(null)}
        />
      )}

      {resettingGoal && (
        <ConfirmDialog
          title="Reset progress?"
          message={<>&quot;{resettingGoal.title}&quot; will go back to 0 {resettingGoal.unit}. You can't undo this.</>}
          confirmLabel="Reset"
          onConfirm={() => saveGoal(resettingGoal, { currentValue: 0 })}
          onClose={() => setResettingGoal(null)}
        />
      )}

      {deletingGoal && (
        <ConfirmDialog
          title="Delete goal?"
          message={<>&quot;{deletingGoal.title}&quot; and its progress will be deleted. You can't undo this.</>}
          onConfirm={() => removeGoal(deletingGoal)}
          onClose={() => setDeletingGoal(null)}
        />
      )}
    </div>
  );
};

export default GoalTracker;
