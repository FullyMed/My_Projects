import React, { useState, useEffect, useRef } from 'react';
import ErrorBanner from './ErrorBanner';
import ConfirmDialog from './ConfirmDialog';
import EventModal from './EventModal';
import OfflineNotice from './OfflineNotice';
import { useItems } from '../hooks/useItems';
import { useToday } from '../hooks/useToday';
import { ChevronLeft, ChevronRight, Plus, Pencil, Trash2, Search, X, Loader2 } from 'lucide-react';
import { Event, New } from '../types';
import { useAuth } from '../hooks/useAuth';
import { useCompactMode } from '../hooks/useCompactMode';
import {
  format,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  isSameDay,
  isSameMonth,
  addMonths,
  subMonths,
  parseISO,
} from 'date-fns';
import { getCategoryColor, getCategoryLabel } from '../constants/categories';
import { DELETE_ERROR } from '../constants/messages';
import { byDateThenTime } from '../utils/sorting';
import { getEvents, createEvent, updateEvent, deleteEvent } from '../api/eventsApi';

const toISO = (date: Date) => format(date, 'yyyy-MM-dd');

interface EventCalendarProps {
  /** Called with the first day of the visible month whenever it changes (used by Export). */
  onMonthChange?: (month: Date) => void;
}

const EventCalendar: React.FC<EventCalendarProps> = ({ onMonthChange }) => {
  const { user } = useAuth();
  const userId = user?.id;
  const { isCompact } = useCompactMode();
  const today = useToday();
  const { items: events, setItems: setEvents, loading, fromCache, reload } = useItems<Event>(userId ?? null, () => getEvents(userId!));
  const [currentDate, setCurrentDate] = useState(today);
  // The day whose events the side panel shows.
  const [selectedDate, setSelectedDate] = useState(today);
  /** The open dialog: an event to edit, or null for a new one on the selected day. */
  const [dialog, setDialog] = useState<{ event: Event | null } | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [deletingEvent, setDeletingEvent] = useState<Event | null>(null);
  const panelRef = useRef<HTMLElement>(null);

  useEffect(() => {
    onMonthChange?.(startOfMonth(currentDate));
  }, [currentDate, onMonthChange]);

  const eventsByDay = new Map<string, Event[]>();
  [...events].sort(byDateThenTime).forEach(event => {
    const sameDay = eventsByDay.get(event.dateISO);
    if (sameDay) sameDay.push(event);
    else eventsByDay.set(event.dateISO, [event]);
  });
  const getEventsForDate = (date: Date) => eventsByDay.get(toISO(date)) ?? [];

  const addEventOn = (date: Date) => {
    setSelectedDate(date);
    setDialog({ event: null });
  };

  /** A day with events shows them in the panel; an empty day goes straight to a new event. */
  const handleDateClick = (date: Date) => {
    if (getEventsForDate(date).length === 0) {
      addEventOn(date);
      return;
    }
    setSelectedDate(date);
    setSearchQuery('');
    // Below `xl` the panel is under the month, so it can be off the screen.
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    requestAnimationFrame(() => panelRef.current?.scrollIntoView({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' }));
  };

  const editEvent = (event: Event) => {
    // parseISO treats a bare YYYY-MM-DD as local midnight; `new Date()` would
    // read it as UTC and land on the previous day west of Greenwich.
    setSelectedDate(parseISO(event.dateISO));
    setDialog({ event });
  };

  const saveEvent = async (event: New<Event>): Promise<string | null> => {
    const isNew = !dialog?.event;
    const saved = userId ? await (isNew ? createEvent(userId, event) : updateEvent(userId, event.id, event)) : null;
    if (!saved) return "We couldn't save this event. Check your connection and try again.";
    setEvents(prev => [...prev.filter(e => e.id !== saved.id), saved]);
    setError(null);
    // If the date was changed, show the day the event is on now.
    const savedDate = parseISO(saved.dateISO);
    if (!isSameDay(savedDate, selectedDate)) {
      setSelectedDate(savedDate);
      setCurrentDate(savedDate);
    }
    return null;
  };

  const removeEvent = async (event: Event): Promise<string | null> => {
    if (!userId || !(await deleteEvent(userId, event.id))) return DELETE_ERROR;
    setEvents(prev => prev.filter(e => e.id !== event.id));
    setDialog(null);
    setError(null);
    return null;
  };

  const calendarDays = eachDayOfInterval({
    start: startOfWeek(startOfMonth(currentDate), { weekStartsOn: 1 }),
    end: endOfWeek(endOfMonth(currentDate), { weekStartsOn: 1 }),
  });
  const weekDays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  const query = searchQuery.trim().toLowerCase();
  const isSearching = query !== '';
  const listed = isSearching
    ? events
        .filter(event => event.title.toLowerCase().includes(query) || event.description?.toLowerCase().includes(query))
        .sort(byDateThenTime)
    : getEventsForDate(selectedDate);

  return (
    <div className="space-y-4">
      {/* Which month, and search */}
      <div className="flex items-center justify-between gap-x-6 gap-y-3 flex-wrap">
        <div className="flex items-center gap-1 -ml-2.5">
          <button onClick={() => setCurrentDate(subMonths(currentDate, 1))} aria-label="Previous month" className="icon-btn">
            <ChevronLeft className="h-6 w-6" aria-hidden="true" />
          </button>
          <button onClick={() => setCurrentDate(addMonths(currentDate, 1))} aria-label="Next month" className="icon-btn">
            <ChevronRight className="h-6 w-6" aria-hidden="true" />
          </button>
          <h2 className="pl-1.5 text-lg font-bold" aria-live="polite">{format(currentDate, 'MMMM yyyy')}</h2>
          {!isSameMonth(currentDate, today) && (
            <button
              onClick={() => {
                setCurrentDate(today);
                setSelectedDate(today);
              }}
               className="btn btn-soft ml-2"
            >
              This month
            </button>
          )}
        </div>

        <div className="relative w-full sm:w-80">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4" aria-hidden="true" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search events…"
            aria-label="Search events"
            className="field rounded-full pl-11 pr-11"
          />
          {searchQuery && (
            <button onClick={() => setSearchQuery('')} aria-label="Clear search" className="icon-btn absolute right-0.5 top-1/2 -mt-[1.375rem]">
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <ErrorBanner message={error} onDismiss={() => setError(null)} />
      {fromCache && <OfflineNotice what="events" empty={events.length === 0} onRetry={reload} />}

      {/* The side panel sits below the month until xl, so day cells stay wide enough to read */}
      <div className="flex flex-col xl:flex-row gap-4">
        <div className="flex-1 min-w-0">
          {loading ? (
            <div className="pane flex flex-col items-center justify-center min-h-[360px] gap-3" role="status">
              <Loader2 className="h-8 w-8 animate-spin" aria-hidden="true" />
              <p className="text-base font-medium">Loading events…</p>
            </div>
          ) : (
          <>
          <div className="month mb-1.5">
            {weekDays.map(day => (
              <p key={day} className="text-[0.8125rem] sm:text-sm font-bold text-center sm:text-left sm:pl-3">
                {day}
              </p>
            ))}
          </div>

          <div className="month" style={{ '--weeks': calendarDays.length / 7 } as React.CSSProperties}>
            {calendarDays.map(day => {
              const dayEvents = getEventsForDate(day);
              const isCurrentMonth = isSameMonth(day, currentDate);
              const isCurrentDay = isSameDay(day, today);
              const isSelected = isSameDay(day, selectedDate);
              const shown = isCompact ? 1 : 2;

              return (
                // The whole cell is clickable for mouse and touch; the date number
                // is the real button for keyboard and screen-reader users, so
                // the event buttons inside aren't nested in another button.
                <div
                  key={toISO(day)}
                  onClick={() => handleDateClick(day)}
                  className={`month-day pane ${isCurrentDay ? 'pane-lit' : isCurrentMonth ? '' : 'is-outside'} ${
                    isSelected ? 'is-chosen' : ''
                  } p-1 sm:p-1.5`}
                >
                  <button
                    type="button"
                    onClick={e => {
                      e.stopPropagation();
                      handleDateClick(day);
                    }}
                    aria-label={`${format(day, 'EEEE, MMMM d')}. ${
                      dayEvents.length ? `Show ${dayEvents.length} event${dayEvents.length !== 1 ? 's' : ''}` : 'Add an event'
                    }`}
                    aria-current={isCurrentDay ? 'date' : undefined}
                    className={`block mx-auto sm:mx-0 min-w-[1.875rem] h-[1.875rem] px-1 rounded-full tabular-nums text-center cursor-pointer ${
                      isCurrentDay
                        ? 'font-display text-xl font-extrabold leading-none'
                        : isCurrentMonth
                        ? 'text-[0.9375rem] font-bold'
                        : 'text-[0.9375rem] font-medium text-fg/80'
                    }`}
                  >
                    {format(day, 'd')}
                  </button>
                  {/* Phones: one coloured dot per event (labels wouldn't fit) */}
                  {dayEvents.length > 0 && (
                    <div className="flex flex-wrap justify-center gap-1 sm:hidden" aria-hidden="true">
                      {dayEvents.slice(0, 4).map(event => (
                        <span key={event.id} className={`cat-dot ${getCategoryColor(event.category)}`} />
                      ))}
                    </div>
                  )}
                  <div className="hidden sm:block space-y-1 mt-0.5">
                    {dayEvents.slice(0, shown).map(event => (
                      <button
                        type="button"
                        key={event.id}
                        onClick={e => {
                          e.stopPropagation();
                          editEvent(event);
                        }}
                        className="sheet flex items-center gap-1.5 w-full text-left rounded-lg px-1.5 min-h-[1.625rem] text-xs font-semibold cursor-pointer hover:opacity-85 transition-opacity"
                        title={event.time ? `${event.time} ${event.title}` : event.title}
                      >
                        <span className={`cat-dot ${getCategoryColor(event.category)}`} aria-hidden="true" />
                        {/* Titles matter more than times in a narrow cell; the time shows on hover and in the side panel */}
                        {event.time && <span className="hidden 2xl:inline tabular-nums">{event.time}</span>}
                        <span className="truncate">{event.title}</span>
                      </button>
                    ))}
                    {dayEvents.length > shown && (
                      <p className="text-xs font-bold px-1.5">+{dayEvents.length - shown} more</p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          </>
          )}
        </div>

        {/* Side panel: the chosen day, or the search results */}
        <section
          ref={panelRef}
          aria-labelledby="day-panel-title"
          className={`xl:w-80 xl:flex-shrink-0 pane flex flex-col scroll-mb-4 xl:mt-[1.625rem] ${isCompact ? 'p-4' : 'p-5'}`}
        >
          <h3 id="day-panel-title" aria-live="polite" className="font-display text-2xl leading-tight font-extrabold tracking-tight mb-3">
            {isSearching ? `Results (${listed.length})` : format(selectedDate, 'EEEE, MMM d')}
          </h3>

          {listed.length > 0 ? (
            <ul className="flex-1 space-y-4">
              {listed.map(event => (
                <li key={event.id} className="flex items-start gap-2.5">
                  <span className={`cat-dot mt-[0.4375rem] ${getCategoryColor(event.category)}`} aria-hidden="true" />
                  <div className="flex-1 min-w-0">
                    <h4 className="text-[0.9375rem] leading-snug font-bold break-words">{event.title}</h4>
                    <p className="text-sm text-fg/80 tabular-nums">
                      {isSearching && `${format(parseISO(event.dateISO), 'EEE, MMM d, yyyy')} · `}
                      {event.time && `${event.time} · `}
                      {getCategoryLabel(event.category)}
                    </p>
                    {event.description && <p className="text-sm mt-1 break-words whitespace-pre-line">{event.description}</p>}
                  </div>
                  <div className="flex flex-shrink-0 -mr-2 -my-1.5 [@media(pointer:fine)]:-my-1">
                    <button onClick={() => editEvent(event)} aria-label={`Edit "${event.title}"`} className="icon-btn icon-btn-sm" title="Edit">
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button onClick={() => setDeletingEvent(event)} aria-label={`Delete "${event.title}"`} className="icon-btn icon-btn-sm" title="Delete">
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="flex-1 text-[0.9375rem]">
              {isSearching ? 'Nothing matches. Try another word.' : loading ? 'Loading…' : 'No events'}
            </p>
          )}
          {!isSearching && (
            <button onClick={() => addEventOn(selectedDate)} className="btn btn-solid mt-5 w-full">
              <Plus className="h-5 w-5" aria-hidden="true" />
              Add event
            </button>
          )}
        </section>
      </div>

      {dialog && (
        <EventModal
          event={dialog.event}
          dateISO={toISO(selectedDate)}
          events={events}
          onSave={saveEvent}
          onDelete={setDeletingEvent}
          onClose={() => setDialog(null)}
        />
      )}

      {deletingEvent && (
        <ConfirmDialog
          title="Delete event?"
          message={<>&quot;{deletingEvent.title}&quot; will be deleted. You can't undo this.</>}
          onConfirm={() => removeEvent(deletingEvent)}
          onClose={() => setDeletingEvent(null)}
        />
      )}
    </div>
  );
};

export default EventCalendar;
