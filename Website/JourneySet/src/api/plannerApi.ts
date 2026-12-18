import { supabase } from '../utils/supabaseClient';
import { PlannerTask } from '../types';
import { storage } from '../utils/storage';
import { fetchAllRows, requireSession, withTimeout, type Loaded } from './fetchRows';

const SYNC_KEY = 'journeyset:v1:last_sync';

/** The planner waits for the copying before it shows the week, so don't wait long. */
const CARRY_TIMEOUT_MS = 5000;

interface PlannerTaskRow {
  id: string;
  title: string;
  day_key: string;
  week_key: string;
  time: string | null;
  completed: boolean;
  recurring: PlannerTask['recurring'];
  created_at: string;
  updated_at: string;
}

const toTask = (row: PlannerTaskRow): PlannerTask => ({
  id: row.id,
  title: row.title,
  dayKey: row.day_key,
  weekKey: row.week_key,
  time: row.time ?? undefined,
  completed: row.completed,
  recurring: row.recurring,
  createdAt: row.created_at,
  updatedAt: row.updated_at
});

export const getPlannerTasks = async (userId: string, weekKey: string): Promise<Loaded<PlannerTask>> => {
  try {
    const rows = await fetchAllRows<PlannerTaskRow>((from, to) =>
      supabase
        .from('planner_tasks')
        .select('*')
        .eq('user_id', userId)
        .eq('week_key', weekKey)
        .order('created_at', { ascending: true })
        .order('id', { ascending: true })
        .range(from, to)
    );

    const tasks = rows.map(toTask);
    replaceCachedWeek(userId, weekKey, tasks);
    return { items: tasks, fromCache: false };
  } catch (err) {
    console.error('Error fetching planner tasks:', err);
    return { items: getLocalCache(userId).filter(t => t.weekKey === weekKey), fromCache: true };
  }
};

/**
 * Copies weekly tasks from earlier weeks into `weekKey`. The database remembers
 * what it has copied (migration 20261218...), so calling this again is safe and
 * never brings back a copy the user deleted. Returns false when it failed.
 */
export const carryWeeklyTasks = async (userId: string, weekKey: string): Promise<boolean> => {
  if (navigator.onLine === false) return false;
  try {
    const carry = async () => {
      await requireSession();
      const { data, error } = await supabase.rpc('carry_weekly_tasks', { target_week: weekKey });
      if (error) throw error;
      return data as number;
    };
    if ((await withTimeout(carry(), CARRY_TIMEOUT_MS)) > 0) recordSync();
    // Until 2026-12-18 each browser kept its own list of what it had copied.
    storage.remove(storage.getUserKey('weekly_copies', userId));
    return true;
  } catch (err) {
    console.error('Error copying weekly tasks:', err);
    return false;
  }
};

export const createPlannerTask = async (userId: string, task: Omit<PlannerTask, 'id' | 'createdAt' | 'updatedAt'>): Promise<PlannerTask | null> => {
  try {
    const { data, error } = await supabase
      .from('planner_tasks')
      .insert({
        user_id: userId,
        title: task.title,
        day_key: task.dayKey,
        week_key: task.weekKey,
        time: task.time || null,
        completed: task.completed,
        recurring: task.recurring
      })
      .select()
      .single();

    if (error) throw error;

    const newTask = toTask(data);
    upsertCachedTask(userId, newTask);
    recordSync();
    return newTask;
  } catch (err) {
    console.error('Error creating planner task:', err);
    return null;
  }
};

/**
 * `time` is only touched when the key is present in `updates`; passing
 * `time: undefined` (or an empty string) clears it.
 */
export const updatePlannerTask = async (userId: string, taskId: string, updates: Partial<PlannerTask>): Promise<PlannerTask | null> => {
  try {
    const updateData: { title?: string; day_key?: string; time?: string | null; completed?: boolean; recurring?: string } = {};
    if (updates.title !== undefined) updateData.title = updates.title;
    if (updates.dayKey !== undefined) updateData.day_key = updates.dayKey;
    if ('time' in updates) updateData.time = updates.time || null;
    if (updates.completed !== undefined) updateData.completed = updates.completed;
    if (updates.recurring !== undefined) updateData.recurring = updates.recurring;

    const { data, error } = await supabase
      .from('planner_tasks')
      .update(updateData)
      .eq('id', taskId)
      .eq('user_id', userId)
      .select()
      .single();

    if (error) throw error;

    const updated = toTask(data);
    upsertCachedTask(userId, updated);
    recordSync();
    return updated;
  } catch (err) {
    console.error('Error updating planner task:', err);
    return null;
  }
};

export const deletePlannerTask = async (userId: string, taskId: string): Promise<boolean> => {
  try {
    await requireSession();
    const { error } = await supabase
      .from('planner_tasks')
      .delete()
      .eq('id', taskId)
      .eq('user_id', userId);

    if (error) throw error;

    saveLocalCache(userId, getLocalCache(userId).filter(t => t.id !== taskId));
    recordSync();
    return true;
  } catch (err) {
    console.error('Error deleting planner task:', err);
    return false;
  }
};

/*
 * The planner cache holds tasks from every week that has been fetched, so the
 * offline fallback can return the right week instead of whichever week was
 * loaded last. Each successful fetch replaces only that week's slice.
 */
const getLocalCache = (userId: string): PlannerTask[] => {
  const cached = storage.load<PlannerTask[]>(storage.getUserKey('planner', userId), []);
  return Array.isArray(cached) ? cached : [];
};

const saveLocalCache = (userId: string, tasks: PlannerTask[]) => {
  storage.save(storage.getUserKey('planner', userId), tasks);
};

const replaceCachedWeek = (userId: string, weekKey: string, tasks: PlannerTask[]) => {
  saveLocalCache(userId, [...getLocalCache(userId).filter(t => t.weekKey !== weekKey), ...tasks]);
};

const upsertCachedTask = (userId: string, task: PlannerTask) => {
  const cached = getLocalCache(userId);
  const exists = cached.some(t => t.id === task.id);
  saveLocalCache(userId, exists ? cached.map(t => (t.id === task.id ? task : t)) : [...cached, task]);
};

export const recordSync = () => {
  storage.save(SYNC_KEY, new Date().toISOString());
};

export const getLastSync = (): string | null => {
  return storage.load<string | null>(SYNC_KEY, null);
};

export const clearLastSync = () => {
  storage.remove(SYNC_KEY);
};
