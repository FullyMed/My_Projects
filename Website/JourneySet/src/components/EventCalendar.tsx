import React, { useState, useEffect } from 'react';
import { useModalFocus } from '../hooks/useModalFocus';
import ErrorBanner from './ErrorBanner';
import ConfirmDialog from './ConfirmDialog';
import OfflineNotice from './OfflineNotice';
import { useReload } from '../hooks/useReload';
import { useBackdropClose } from '../hooks/useBackdropClose';
import { SAVE_ERROR } from '../constants/messages';
import { ChevronLeft, ChevronRight, Plus, Pencil, Trash2, Search, AlertCircle, X, Loader2 } from 'lucide-react';
import { Event } from '../types';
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
  isToday,
  parseISO,
} from 'date-fns';
import { EVENT_CATEGORIES, getCategoryColor, getCategoryLabel } from '../constants/categories';
import { getEvents, createEvent, updateEvent, deleteEvent } from '../api/eventsApi';

/** Dates outside this range are typos or half-typed years ("0002"). */
const MIN_DATE = '1900-01-01';
const MAX_DATE = '2100-12-31';

interface EventCalendarProps {
  /** Called with the first day of the visible month whenever it changes (used by Export). */
  onMonthChange?: (month: Date) => void;
}

const EventCalendar: React.FC<EventCalendarProps> = ({ onMonthChange }) => {
  const [events, setEvents] = useState<Event[]>([]);
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [showEventModal, setShowEventModal] = useState(false);
  const [editingEvent, setEditingEvent] = useState<Event | null>(null);
  const [newEvent, setNewEvent] = useState({
    title: '',
    description: '',
    category: 'personal' as Event['category'],
    time: '',
    dateISO: '',
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [eventsLoading, setEventsLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [deletingEvent, setDeletingEvent] = useState<Event | null>(null);
  const [fromCache, setFromCache] = useState(false);
  const { reloadKey, reload } = useReload();
  const { user } = useAuth();
  const userId = user?.id;
  const { isCompact } = useCompactMode();

  const closeModal = () => {
    setShowEventModal(false);
    setEditingEvent(null);
    setModalError('');
  };
  const { modalRef } = useModalFocus(showEventModal, closeModal);
  const backdrop = useBackdropClose(closeModal);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    setEventsLoading(true);
    getEvents(userId).then(loaded => {
      if (cancelled) return;
      setEvents(loaded.items);
      setFromCache(loaded.fromCache);
      setEventsLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [userId, reloadKey]);

  useEffect(() => {
    onMonthChange?.(startOfMonth(currentDate));
  }, [currentDate, onMonthChange]);

  const handleDateClick = (date: Date) => {
    setSelectedDate(date);
    setShowEventModal(true);
    setEditingEvent(null);
    setModalError('');
    setNewEvent({ title: '', description: '', category: 'personal', time: '', dateISO: format(date, 'yyyy-MM-dd') });
  };

  const handleEventClick = (event: Event, e?: React.MouseEvent | React.KeyboardEvent) => {
    e?.stopPropagation();
    setEditingEvent(event);
    setModalError('');
    setNewEvent({
      title: event.title,
      description: event.description || '',
      category: event.category,
      time: event.time || '',
      dateISO: event.dateISO,
    });
    // parseISO treats a bare YYYY-MM-DD as local midnight; `new Date()` would
    // read it as UTC and land on the previous day west of Greenwich.
    setSelectedDate(parseISO(event.dateISO));
    setShowEventModal(true);
  };

  const checkConflicts = (dateISO: string, time: string, excludeId?: string): Event[] => {
    if (!time) return [];
    return events.filter(
      event => event.dateISO === dateISO && event.time === time && (!excludeId || event.id !== excludeId)
    );
  };

  const saveEvent = async () => {
    if (!newEvent.title.trim() || !dateValid || !userId || saving) return;

    const fields = {
      title: newEvent.title.trim(),
      description: newEvent.description.trim() || undefined,
      category: newEvent.category,
      time: newEvent.time || undefined,
      dateISO: newEvent.dateISO,
    };

    setSaving(true);
    const saved = editingEvent
      ? await updateEvent(userId, editingEvent.id, fields)
      : await createEvent(userId, fields);
    setSaving(false);

    if (!saved) {
      setModalError("We couldn't save this event. Check your connection and try again.");
      return;
    }
    setEvents(prev =>
      editingEvent ? prev.map(e => (e.id === editingEvent.id ? saved : e)) : [...prev, saved]
    );
    // If the date was changed, show the day the event is on now.
    const savedDate = parseISO(saved.dateISO);
    if (!selectedDate || !isSameDay(savedDate, selectedDate)) {
      setSelectedDate(savedDate);
      setCurrentDate(savedDate);
    }
    closeModal();
  };

  const deleteEventHandler = async (eventId: string) => {
    if (!userId) return;
    const success = await deleteEvent(userId, eventId);
    if (success) {
      setEvents(prev => prev.filter(event => event.id !== eventId));
      if (editingEvent?.id === eventId) closeModal();
    } else if (showEventModal) {
      setModalError("We couldn't delete this event. Check your connection and try again.");
    } else {
      setError(SAVE_ERROR);
    }
  };

  const byDateThenTime = (a: Event, b: Event) => {
    if (a.dateISO !== b.dateISO) return a.dateISO.localeCompare(b.dateISO);
    if (!a.time && !b.time) return 0;
    if (!a.time) return 1;
    if (!b.time) return -1;
    return a.time.localeCompare(b.time);
  };

  const getEventsForDate = (date: Date) => {
    const dateStr = format(date, 'yyyy-MM-dd');
    return events.filter(event => event.dateISO === dateStr).sort(byDateThenTime);
  };

  const getSelectedDateEvents = () => (selectedDate ? getEventsForDate(selectedDate) : []);

  const getFilteredEvents = () => {
    if (!searchQuery.trim()) return events;
    const query = searchQuery.trim().toLowerCase();
    return events
      .filter(
        event =>
          event.title.toLowerCase().includes(query) ||
          event.description?.toLowerCase().includes(query)
      )
      .sort(byDateThenTime);
  };

  const monthStart = startOfMonth(currentDate);
  const monthEnd = endOfMonth(currentDate);
  const calendarStart = startOfWeek(monthStart, { weekStartsOn: 1 });
  const calendarEnd = endOfWeek(monthEnd, { weekStartsOn: 1 });
  const calendarDays = eachDayOfInterval({ start: calendarStart, end: calendarEnd });
  const weekDays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  const isSearching = searchQuery.trim() !== '';
  const filteredEvents = getFilteredEvents();
  const selectedDateEvents = isSearching ? filteredEvents : getSelectedDateEvents();
  const dateValid = newEvent.dateISO >= MIN_DATE && newEvent.dateISO <= MAX_DATE;
  const timeConflicts = newEvent.time ? checkConflicts(newEvent.dateISO, newEvent.time, editingEvent?.id) : [];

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
          {!isSameMonth(currentDate, new Date()) && (
            <button onClick={() => setCurrentDate(new Date())} className="btn btn-soft ml-2">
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
            className="field rounded-full pl-11"
          />
        </div>
      </div>

      <ErrorBanner message={error} onDismiss={() => setError(null)} />
      {fromCache && <OfflineNotice what="events" empty={events.length === 0} onRetry={reload} />}

      {/* The side panel sits below the month until xl, so day cells stay wide enough to read */}
      <div className="flex flex-col xl:flex-row gap-4">
        <div className="flex-1 min-w-0">
          {eventsLoading ? (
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
              const isCurrentDay = isToday(day);
              const isSelected = selectedDate && isSameDay(day, selectedDate);
              const shown = isCompact ? 1 : 2;

              return (
                // The whole cell is clickable for mouse and touch; the date number
                // is the real button for keyboard and screen-reader users, so
                // the event buttons inside aren't nested in another button.
                <div
                  key={day.toISOString()}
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
                    aria-label={`${format(day, 'EEEE, MMMM d')}${dayEvents.length ? `, ${dayEvents.length} event${dayEvents.length !== 1 ? 's' : ''}` : ''}. Add an event`}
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
                        onClick={e => handleEventClick(event, e)}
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

        {/* Side panel */}
        <section
          aria-labelledby="day-panel-title"
          className={`xl:w-80 xl:flex-shrink-0 pane flex flex-col xl:mt-[1.625rem] ${isCompact ? 'p-4' : 'p-5'}`}
        >
          <h3 id="day-panel-title" className="font-display text-2xl leading-tight font-extrabold tracking-tight mb-3">
            {isSearching
              ? `Results (${filteredEvents.length})`
              : selectedDate
              ? format(selectedDate, 'EEEE, MMM d')
              : 'Select a day'}
          </h3>

          {!selectedDate && !isSearching && (
            <p className="text-[0.9375rem] leading-relaxed">
              Pick a day to see its events or add one. You can also search above.
            </p>
          )}

          {(selectedDate || isSearching) && (
            <>
              {selectedDateEvents.length > 0 ? (
                <ul className="flex-1 space-y-4">
                  {selectedDateEvents.map(event => (
                    <li key={event.id} className="flex items-start gap-2.5">
                      <span className={`cat-dot mt-[0.4375rem] ${getCategoryColor(event.category)}`} aria-hidden="true" />
                      <div className="flex-1 min-w-0">
                        <h4 className="text-[0.9375rem] leading-snug font-bold break-words">{event.title}</h4>
                        <p className="text-sm text-fg/80 tabular-nums">
                          {isSearching && `${format(parseISO(event.dateISO), 'EEE, MMM d, yyyy')} · `}
                          {event.time && `${event.time} · `}
                          {getCategoryLabel(event.category)}
                        </p>
                        {event.description && <p className="text-sm mt-1 break-words">{event.description}</p>}
                      </div>
                      <div className="flex flex-shrink-0 -mr-2 -my-1.5 [@media(pointer:fine)]:-my-1">
                        <button onClick={() => handleEventClick(event)} aria-label="Edit event" className="icon-btn icon-btn-sm" title="Edit">
                          <Pencil className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button onClick={() => setDeletingEvent(event)} aria-label="Delete event" className="icon-btn icon-btn-sm" title="Delete">
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="flex-1 text-[0.9375rem]">No events</p>
              )}
              <button onClick={() => handleDateClick(selectedDate ?? new Date())} className="btn btn-solid mt-5 w-full">
                <Plus className="h-5 w-5" aria-hidden="true" />
                Add event
              </button>
            </>
          )}
        </section>
      </div>

      {/* Event modal: bottom sheet on mobile, centred on sm+ */}
      {showEventModal && (
        <div
          className="!mt-0 backdrop-enter fixed inset-0 bg-black/50 flex items-end xs:items-center justify-center xs:p-4 z-50 pb-safe"
          role="presentation"
          {...backdrop}
        >
          <div
            ref={modalRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="event-modal-title"
            className="sheet rounded-t-[1.75rem] xs:rounded-[1.75rem] w-full xs:max-w-md max-h-[92dvh] overflow-y-auto shadow-2xl sheet-enter"
          >
            {/* Mobile drag handle */}
            <div className="flex justify-center pt-3 pb-1 xs:hidden">
              <div className="w-10 h-1 rounded-full bg-fg/30" />
            </div>
            <div className="p-5 xs:p-6">
              <div className="flex items-center justify-between mb-4 xs:mb-5">
                <h3 id="event-modal-title" className="font-display text-2xl font-extrabold tracking-tight">
                  {editingEvent ? 'Edit event' : 'New event'}
                </h3>
                <button
                  onClick={closeModal}
                  aria-label="Close"
                  className="icon-btn -mr-2"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>

              <div className="space-y-4">
                <div>
                  <label htmlFor="event-title" className="field-label">
                    Title
                  </label>
                  <input
                    id="event-title"
                    type="text"
                    value={newEvent.title}
                    onChange={e => setNewEvent({ ...newEvent, title: e.target.value })}
                    onKeyDown={e => e.key === 'Enter' && saveEvent()}
                    placeholder="Event title"
                    className="field"
                    data-autofocus
                  />
                </div>

                <div>
                  <label htmlFor="event-date" className="field-label">
                    Date
                  </label>
                  <input
                    id="event-date"
                    type="date"
                    value={newEvent.dateISO}
                    min={MIN_DATE}
                    max={MAX_DATE}
                    onChange={e => setNewEvent({ ...newEvent, dateISO: e.target.value })}
                    aria-describedby="event-date-hint"
                    className="field"
                  />
                  {/* The field shows numbers in the browser's own order; this spells the day out */}
                  <p id="event-date-hint" className="mt-1.5 text-sm text-fg/80">
                    {dateValid ? format(parseISO(newEvent.dateISO), 'EEEE, MMMM d, yyyy') : 'Pick a date for this event.'}
                  </p>
                </div>

                <div>
                  <label htmlFor="event-time" className="field-label">
                    Time <span className="font-medium text-fg/80">(optional)</span>
                  </label>
                  <input
                    id="event-time"
                    type="time"
                    value={newEvent.time}
                    onChange={e => setNewEvent({ ...newEvent, time: e.target.value })}
                    className="field"
                  />
                </div>

                {timeConflicts.length > 0 && (
                  <div className="flex items-start gap-2.5 p-3.5 bg-fg/10 rounded-[0.875rem]">
                    <AlertCircle className="h-5 w-5 flex-shrink-0" aria-hidden="true" />
                    <p className="text-sm font-medium">
                      You already have <span className="font-bold">&quot;{timeConflicts[0].title}&quot;</span> at this time.
                    </p>
                  </div>
                )}

                <div>
                  <label htmlFor="event-category" className="field-label">
                    Category
                  </label>
                  <select
                    id="event-category"
                    value={newEvent.category}
                    onChange={e => setNewEvent({ ...newEvent, category: e.target.value as Event['category'] })}
                    className="field"
                  >
                    {EVENT_CATEGORIES.map(category => (
                      <option key={category.value} value={category.value}>
                        {category.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="event-description" className="field-label">
                    Description <span className="font-medium text-fg/80">(optional)</span>
                  </label>
                  <textarea
                    id="event-description"
                    value={newEvent.description}
                    onChange={e => setNewEvent({ ...newEvent, description: e.target.value })}
                    placeholder="Add a note…"
                    rows={3}
                    className="field"
                  />
                </div>
              </div>

              {modalError && (
                <p role="alert" className="mt-4 text-sm font-semibold text-danger">{modalError}</p>
              )}

              <div className="flex flex-wrap justify-between gap-2 mt-6">
                {editingEvent ? (
                  <button
                    onClick={() => setDeletingEvent(editingEvent)}
                    className="btn px-3 -ml-3 text-danger hover:bg-danger/10"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    Delete
                  </button>
                ) : (
                  <div />
                )}
                <div className="flex gap-2">
                  <button
                    onClick={closeModal}
                    className="btn btn-soft"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={saveEvent}
                    disabled={!newEvent.title.trim() || !dateValid || saving}
                    className="btn btn-solid"
                  >
                    {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                    {editingEvent ? 'Save changes' : 'Add event'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {deletingEvent && (
        <ConfirmDialog
          title="Delete event?"
          message={<>&quot;{deletingEvent.title}&quot; will be deleted. You can't undo this.</>}
          onConfirm={async () => {
            await deleteEventHandler(deletingEvent.id);
            setDeletingEvent(null);
          }}
          onCancel={() => setDeletingEvent(null)}
        />
      )}
    </div>
  );
};

export default EventCalendar;
