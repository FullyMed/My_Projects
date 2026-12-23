import { supabase } from '../utils/supabaseClient';
import type { Goal, New } from '../types';
import { fetchAllRows, write, type Loaded } from './fetchRows';
import { offlineCopy } from './offlineCopy';
import { recordSync } from './plannerApi';

const copy = offlineCopy<Goal>('goals');

interface GoalRow {
  id: string;
  title: string;
  description: string | null;
  target_value: number | string;
  current_value: number | string | null;
  unit: string;
  allow_exceed_target: boolean | null;
  created_at: string;
  updated_at: string;
}

// Postgres `numeric` columns come back from PostgREST as numbers or strings
// depending on magnitude, so normalise both.
const toGoal = (row: GoalRow): Goal => ({
  id: row.id,
  title: row.title,
  description: row.description ?? undefined,
  targetValue: Number(row.target_value),
  currentValue: Number(row.current_value ?? 0),
  unit: row.unit,
  allowExceedTarget: Boolean(row.allow_exceed_target),
  createdAt: row.created_at,
  updatedAt: row.updated_at
});

export const getGoals = async (userId: string): Promise<Loaded<Goal>> => {
  try {
    const rows = await fetchAllRows<GoalRow>((from, to) =>
      supabase
        .from('goals')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: true })
        .order('id', { ascending: true })
        .range(from, to)
    );

    const goals = rows.map(toGoal);
    copy.replace(userId, goals);
    return { items: goals, fromCache: false };
  } catch (err) {
    console.error('Error fetching goals:', err);
    return { items: copy.read(userId), fromCache: true };
  }
};

/** Safe to repeat with the same id: a second try updates the row that the first one may have made. */
export const createGoal = async (userId: string, goal: New<Goal>): Promise<Goal | null> => {
  try {
    const row = await write<GoalRow>(signal =>
      supabase
        .from('goals')
        .upsert({
          id: goal.id,
          user_id: userId,
          title: goal.title,
          description: goal.description || null,
          target_value: goal.targetValue,
          current_value: goal.currentValue,
          unit: goal.unit,
          allow_exceed_target: goal.allowExceedTarget
        })
        .select()
        .abortSignal(signal)
        .single()
    );

    const newGoal = toGoal(row);
    copy.put(userId, newGoal);
    recordSync();
    return newGoal;
  } catch (err) {
    console.error('Error creating goal:', err);
    return null;
  }
};

/** `description` is only touched when the key is present; an empty value clears it. */
export const updateGoal = async (userId: string, goalId: string, updates: Partial<Goal>): Promise<Goal | null> => {
  try {
    const updateData: { title?: string; description?: string | null; target_value?: number; current_value?: number; unit?: string; allow_exceed_target?: boolean } = {};
    if (updates.title !== undefined) updateData.title = updates.title;
    if ('description' in updates) updateData.description = updates.description || null;
    if (updates.targetValue !== undefined) updateData.target_value = updates.targetValue;
    if (updates.currentValue !== undefined) updateData.current_value = updates.currentValue;
    if (updates.unit !== undefined) updateData.unit = updates.unit;
    if (updates.allowExceedTarget !== undefined) updateData.allow_exceed_target = updates.allowExceedTarget;

    const row = await write<GoalRow>(signal =>
      supabase
        .from('goals')
        .update(updateData)
        .eq('id', goalId)
        .eq('user_id', userId)
        .select()
        .abortSignal(signal)
        .single()
    );

    const updated = toGoal(row);
    copy.put(userId, updated);
    recordSync();
    return updated;
  } catch (err) {
    console.error('Error updating goal:', err);
    return null;
  }
};

export const deleteGoal = async (userId: string, goalId: string): Promise<boolean> => {
  try {
    await write(signal =>
      supabase
        .from('goals')
        .delete()
        .eq('id', goalId)
        .eq('user_id', userId)
        .abortSignal(signal)
    );

    copy.remove(userId, goalId);
    recordSync();
    return true;
  } catch (err) {
    console.error('Error deleting goal:', err);
    return false;
  }
};
