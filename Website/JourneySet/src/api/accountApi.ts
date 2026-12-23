import { supabase } from '../utils/supabaseClient';
import { fetchAllRows, write } from './fetchRows';

/**
 * Everything the user has entered, straight from the server (never the offline
 * copy, which can be out of date). Throws when it can't be loaded.
 */
export const getAllMyData = async (userId: string) => {
  const readTable = (table: 'planner_tasks' | 'goals' | 'events', columns: string) =>
    fetchAllRows<unknown>((from, to) =>
      supabase
        .from(table)
        .select(columns)
        .eq('user_id', userId)
        .order('created_at', { ascending: true })
        .order('id', { ascending: true })
        .range(from, to)
    );

  const [tasks, goals, events] = await Promise.all([
    readTable('planner_tasks', 'title, week_key, day_key, time, completed, recurring, created_at, updated_at'),
    readTable('goals', 'title, description, target_value, current_value, unit, allow_exceed_target, created_at, updated_at'),
    readTable('events', 'title, description, date_iso, time, category, created_at, updated_at'),
  ]);
  return { tasks, goals, events };
};

export const saveProfileName = async (userId: string, email: string, name: string): Promise<boolean> => {
  try {
    await write(signal =>
      supabase
        .from('profiles')
        .upsert({ user_id: userId, email, name }, { onConflict: 'user_id' })
        .abortSignal(signal)
    );
    return true;
  } catch (err) {
    console.error('Error saving the name:', err);
    return false;
  }
};
