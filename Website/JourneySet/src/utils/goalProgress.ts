import { MAX_GOAL_VALUE } from '../constants/limits';
import type { Goal, GoalStatus } from '../types';

type Progress = Pick<Goal, 'currentValue' | 'targetValue' | 'allowExceedTarget'>;

/** Without this, 0.1 + 0.2 would show as 0.30000000000000004. */
const tidy = (n: number) => Math.round(n * 1000) / 1000;

/** The goal's progress after adding `amount` (which can be negative). */
export const addProgress = (goal: Progress, amount: number): number => {
  const next = Math.min(MAX_GOAL_VALUE, Math.max(0, tidy(goal.currentValue + amount)));
  if (goal.allowExceedTarget) return next;
  // A goal switched back to "stops at target" can already be past it; -1 should still take off only 1.
  return Math.min(next, Math.max(goal.targetValue, goal.currentValue));
};

export const isGoalDone = (goal: Progress): boolean => goal.currentValue >= goal.targetValue;

export const goalStatus = (goal: Progress): GoalStatus => {
  if (isGoalDone(goal)) return 'Completed';
  return goal.currentValue === 0 ? 'Not started' : 'In progress';
};

/** Whole percent. 199 of 200 is 99%, not 100%: only a finished goal gets that. */
export const percent = (part: number, whole: number): number => {
  if (whole <= 0) return 0;
  const rounded = Math.round((part / whole) * 100);
  return part < whole ? Math.min(rounded, 99) : rounded;
};

export const goalPercent = (goal: Progress): number => {
  const value = percent(goal.currentValue, goal.targetValue);
  return goal.allowExceedTarget ? value : Math.min(value, 100);
};
