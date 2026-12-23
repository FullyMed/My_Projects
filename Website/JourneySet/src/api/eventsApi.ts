import { supabase } from '../utils/supabaseClient';
import type { CalendarEvent, New } from '../types';
import { fetchAllRows, write, type Loaded } from './fetchRows';
import { offlineCopy } from './offlineCopy';
import { recordSync } from './plannerApi';

const copy = offlineCopy<CalendarEvent>('events');

interface EventRow {
  id: string;
  date_iso: string;
  time: string | null;
  title: string;
  description: string | null;
  category: CalendarEvent['category'] | null;
  created_at: string;
  updated_at: string;
}

const toEvent = (row: EventRow): CalendarEvent => ({
  id: row.id,
  dateISO: row.date_iso,
  time: row.time ?? undefined,
  title: row.title,
  description: row.description ?? undefined,
  category: row.category ?? 'other',
  createdAt: row.created_at,
  updatedAt: row.updated_at
});

export const getEvents = async (userId: string): Promise<Loaded<CalendarEvent>> => {
  try {
    const rows = await fetchAllRows<EventRow>((from, to) =>
      supabase
        .from('events')
        .select('*')
        .eq('user_id', userId)
        .order('date_iso', { ascending: true })
        .order('id', { ascending: true })
        .range(from, to)
    );

    const events = rows.map(toEvent);
    copy.replace(userId, events);
    return { items: events, fromCache: false };
  } catch (err) {
    console.error('Error fetching events:', err);
    return { items: copy.read(userId), fromCache: true };
  }
};

/** Safe to repeat with the same id: a second try updates the row that the first one may have made. */
export const createEvent = async (userId: string, event: New<CalendarEvent>): Promise<CalendarEvent | null> => {
  try {
    const row = await write<EventRow>(signal =>
      supabase
        .from('events')
        .upsert({
          id: event.id,
          user_id: userId,
          date_iso: event.dateISO,
          time: event.time || null,
          title: event.title,
          description: event.description || null,
          category: event.category
        })
        .select()
        .abortSignal(signal)
        .single()
    );

    const newEvent = toEvent(row);
    copy.put(userId, newEvent);
    recordSync();
    return newEvent;
  } catch (err) {
    console.error('Error creating event:', err);
    return null;
  }
};

/**
 * `time` and `description` are only touched when their key is present in
 * `updates`; an empty value clears them.
 */
export const updateEvent = async (userId: string, eventId: string, updates: Partial<CalendarEvent>): Promise<CalendarEvent | null> => {
  try {
    const updateData: { title?: string; date_iso?: string; time?: string | null; description?: string | null; category?: string } = {};
    if (updates.title !== undefined) updateData.title = updates.title;
    if (updates.dateISO !== undefined) updateData.date_iso = updates.dateISO;
    if ('time' in updates) updateData.time = updates.time || null;
    if ('description' in updates) updateData.description = updates.description || null;
    if (updates.category !== undefined) updateData.category = updates.category;

    const row = await write<EventRow>(signal =>
      supabase
        .from('events')
        .update(updateData)
        .eq('id', eventId)
        .eq('user_id', userId)
        .select()
        .abortSignal(signal)
        .single()
    );

    const updated = toEvent(row);
    copy.put(userId, updated);
    recordSync();
    return updated;
  } catch (err) {
    console.error('Error updating event:', err);
    return null;
  }
};

export const deleteEvent = async (userId: string, eventId: string): Promise<boolean> => {
  try {
    await write(signal =>
      supabase
        .from('events')
        .delete()
        .eq('id', eventId)
        .eq('user_id', userId)
        .abortSignal(signal)
    );

    copy.remove(userId, eventId);
    recordSync();
    return true;
  } catch (err) {
    console.error('Error deleting event:', err);
    return false;
  }
};
