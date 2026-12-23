import type { CalendarEvent } from '../types';

export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** Earliest first; anything without a time comes last. */
export const byTime = (a: { time?: string }, b: { time?: string }): number => {
  if (a.time && b.time) return a.time.localeCompare(b.time);
  if (a.time) return -1;
  if (b.time) return 1;
  return 0;
};

export const byDateThenTime = (a: CalendarEvent, b: CalendarEvent): number =>
  a.dateISO === b.dateISO ? byTime(a, b) : a.dateISO.localeCompare(b.dateISO);
