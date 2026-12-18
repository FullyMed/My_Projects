import React, { useState, useEffect } from 'react';
import { useModalFocus } from '../hooks/useModalFocus';
import ErrorBanner from './ErrorBanner';
import ConfirmDialog from './ConfirmDialog';
import OfflineNotice from './OfflineNotice';
import { useReload } from '../hooks/useReload';
import { useBackdropClose } from '../hooks/useBackdropClose';
import { SAVE_ERROR } from '../constants/messages';
import { ChevronLeft, ChevronRight, Plus, Pencil, Trash2, Calendar as CalendarIcon, Search, AlertCircle, X, Loader2 } from 'lucide-react';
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

  const inputClass =
    'w-full px-3.5 py-2.5 text-base sm:text-sm border border-slate-200 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 transition-colors';

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setCurrentDate(subMonths(currentDate, 1))}
            aria-label="Previous month"
            className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors text-slate-500 cursor-pointer"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white min-w-[160px] text-center">
            {format(currentDate, 'MMMM yyyy')}
          </h2>
          <button
            onClick={() => setCurrentDate(addMonths(currentDate, 1))}
            aria-label="Next month"
            className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors text-slate-500 cursor-pointer"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>

        {/* Search */}
        <div className="relative w-full sm:max-w-xs">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500 dark:text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search events…"
            aria-label="Search events"
            className="w-full pl-9 pr-4 py-2 text-base sm:text-sm border border-slate-200 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder-slate-400 transition-colors"
          />
        </div>
      </div>

      <ErrorBanner message={error} onDismiss={() => setError(null)} />
      {fromCache && <OfflineNotice what="events" empty={events.length === 0} onRetry={reload} />}

      {/* The side panel sits below the grid until xl, so day cells stay wide enough to read */}
      <div className={`flex flex-col xl:flex-row ${isCompact ? 'gap-4' : 'gap-5'}`}>
        {/* Calendar grid */}
        <div className="flex-1 bg-white dark:bg-slate-900 rounded-2xl shadow-card border border-slate-200 dark:border-slate-800 overflow-hidden">
          {eventsLoading ? (
            <div className="flex flex-col items-center justify-center min-h-[360px] gap-3">
              <Loader2 className="h-8 w-8 text-indigo-500 animate-spin" />
              <p className="text-sm text-slate-500 dark:text-slate-400">Loading events…</p>
            </div>
          ) : (
          <>
          {/* Week header */}
          <div className="grid grid-cols-7 border-b border-slate-100 dark:border-slate-800">
            {weekDays.map(day => (
              <div key={day} className={`text-center ${isCompact ? 'py-2' : 'py-3'}`}>
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                  {isCompact ? day[0] : day}
                </span>
              </div>
            ))}
          </div>

          {/* Days */}
          <div className="grid grid-cols-7 auto-rows-min">
            {calendarDays.map(day => {
              const dayEvents = getEventsForDate(day);
              const isCurrentMonth = isSameMonth(day, currentDate);
              const isCurrentDay = isToday(day);
              const isSelected = selectedDate && isSameDay(day, selectedDate);

              return (
                // The whole cell is clickable for mouse and touch; the date number
                // is the real button for keyboard and screen-reader users, so
                // the event buttons inside aren't nested in another button.
                <div
                  key={day.toISOString()}
                  onClick={() => handleDateClick(day)}
                  className={`border-r border-b border-slate-100 dark:border-slate-800 cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-indigo-50 dark:bg-indigo-950/40 ring-1 ring-inset ring-indigo-300 dark:ring-indigo-700'
                      : isCurrentDay
                      ? 'bg-indigo-50/60 dark:bg-indigo-950/20'
                      : !isCurrentMonth
                      ? 'bg-slate-50/50 dark:bg-slate-900/50'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  } ${isCompact ? 'min-h-[56px] p-1' : 'min-h-[72px] sm:min-h-[90px] p-1.5 sm:p-2'}`}
                >
                  <div className="flex items-start justify-between mb-1">
                    <button
                      type="button"
                      onClick={e => {
                        e.stopPropagation();
                        handleDateClick(day);
                      }}
                      aria-label={`${format(day, 'EEEE, MMMM d')}${dayEvents.length ? `, ${dayEvents.length} event${dayEvents.length !== 1 ? 's' : ''}` : ''}. Add an event`}
                      aria-current={isCurrentDay ? 'date' : undefined}
                      className={`text-xs font-semibold tabular-nums inline-flex items-center justify-center ${isCompact ? 'w-5 h-5' : 'w-6 h-6'} rounded-full cursor-pointer ${
                        isCurrentDay
                          ? 'bg-indigo-600 text-on-accent'
                          : !isCurrentMonth
                          ? 'text-slate-500 dark:text-slate-400'
                          : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {format(day, 'd')}
                    </button>
                  </div>
                  {/* Phones: one coloured dot per event (labels wouldn't fit) */}
                  {dayEvents.length > 0 && (
                    <div className="flex flex-wrap gap-1 px-0.5 sm:hidden" aria-hidden="true">
                      {dayEvents.slice(0, 4).map(event => (
                        <span key={event.id} className={`h-1.5 w-1.5 rounded-full ${getCategoryColor(event.category)}`} />
                      ))}
                    </div>
                  )}
                  <div className="hidden sm:block space-y-0.5">
                    {dayEvents.slice(0, isCompact ? 1 : 2).map(event => (
                      <button
                        type="button"
                        key={event.id}
                        onClick={e => handleEventClick(event, e)}
                        className={`block w-full text-left rounded-md text-white cursor-pointer hover:opacity-85 transition-opacity truncate ${getCategoryColor(event.category)} ${isCompact ? 'px-1 py-0.5 text-[10px]' : 'px-1.5 py-0.5 text-[11px]'}`}
                        title={event.time ? `${event.time} ${event.title}` : event.title}
                      >
                        {/* Titles matter more than times in a narrow cell; the time shows on hover and in the side panel */}
                        {event.time && <span className="hidden 2xl:inline font-semibold tabular-nums mr-1">{event.time}</span>}
                        {event.title}
                      </button>
                    ))}
                    {dayEvents.length > (isCompact ? 1 : 2) && (
                      <div className="text-[10px] text-indigo-600 dark:text-indigo-400 font-medium px-1">
                        +{dayEvents.length - (isCompact ? 1 : 2)} more
                      </div>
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
        <div className={`xl:w-80 xl:flex-shrink-0 bg-white dark:bg-slate-900 rounded-2xl shadow-card border border-slate-200 dark:border-slate-800 flex flex-col ${isCompact ? 'p-4' : 'p-5'}`}>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">
            {searchQuery.trim()
              ? `Results (${filteredEvents.length})`
              : selectedDate
              ? format(selectedDate, 'EEEE, MMM d')
              : 'Select a day'}
          </h3>

          {!selectedDate && !searchQuery.trim() && (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Pick a day to see its events or add one. You can also search above.
            </p>
          )}

          {(selectedDate || searchQuery.trim()) && (
            <>
              {selectedDateEvents.length > 0 ? (
                <div className="flex-1 overflow-y-auto space-y-2">
                  {selectedDateEvents.map(event => (
                    <div
                      key={event.id}
                      className="p-3 border border-slate-100 dark:border-slate-800 rounded-xl hover:border-indigo-200 dark:hover:border-indigo-800/50 transition-colors"
                    >
                      <div className="flex items-start justify-between mb-1.5">
                        <div className="flex items-center gap-2 flex-1 min-w-0">
                          <div className={`w-2 h-2 rounded-full flex-shrink-0 ${getCategoryColor(event.category)}`} />
                          <h4 className="text-sm font-medium text-slate-900 dark:text-white break-words min-w-0">{event.title}</h4>
                        </div>
                        <div className="flex flex-shrink-0 ml-2 -mr-1.5">
                          <button
                            onClick={() => handleEventClick(event)}
                            aria-label="Edit event"
                            className="inline-flex h-9 w-9 -my-1.5 [@media(pointer:fine)]:h-7 [@media(pointer:fine)]:w-7 [@media(pointer:fine)]:-my-0.5 items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer hover:text-indigo-600 dark:hover:text-indigo-400"
                            title="Edit"
                          >
                            <Pencil className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <button
                            onClick={() => setDeletingEvent(event)}
                            aria-label="Delete event"
                            className="inline-flex h-9 w-9 -my-1.5 [@media(pointer:fine)]:h-7 [@media(pointer:fine)]:w-7 [@media(pointer:fine)]:-my-0.5 items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer hover:text-rose-600 dark:hover:text-rose-400"
                            title="Delete"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                      {(isSearching || event.time) && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 ml-4">
                          {isSearching && format(parseISO(event.dateISO), 'EEE, MMM d, yyyy')}
                          {isSearching && event.time && ' · '}
                          {event.time}
                        </p>
                      )}
                      {event.description && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 ml-4 mt-0.5 break-words">{event.description}</p>
                      )}
                      <span className="ml-4 mt-1.5 inline-block text-[10px] font-medium px-2 py-0.5 bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 rounded-full">
                        {getCategoryLabel(event.category)}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex-1 flex items-center justify-center">
                  <div className="text-center">
                    <CalendarIcon className="h-8 w-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                    <p className="text-sm text-slate-500 dark:text-slate-400">No events</p>
                  </div>
                </div>
              )}
              <button
                onClick={() => handleDateClick(selectedDate ?? new Date())}
                className="mt-4 w-full inline-flex items-center justify-center gap-2 px-4 min-h-[44px] bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-on-accent rounded-xl text-sm font-medium transition duration-200 cursor-pointer shadow-sm shadow-indigo-500/20"
              >
                <Plus className="h-4 w-4" />
                Add event
              </button>
            </>
          )}
        </div>
      </div>

      {/* Event modal: bottom sheet on mobile, centred on sm+ */}
      {showEventModal && (
        <div
          className="!mt-0 backdrop-enter fixed inset-0 bg-black/50 backdrop-blur-sm flex items-end xs:items-center justify-center xs:p-4 z-50 pb-safe"
          role="presentation"
          {...backdrop}
        >
          <div
            ref={modalRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="event-modal-title"
            className="bg-white dark:bg-slate-900 rounded-t-2xl xs:rounded-2xl w-full xs:max-w-md max-h-[92dvh] overflow-y-auto border border-slate-200 dark:border-slate-800 shadow-2xl shadow-black/20 sheet-enter">
            {/* Mobile drag handle */}
            <div className="flex justify-center pt-3 pb-1 xs:hidden">
              <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-600" />
            </div>
            <div className="hidden xs:block h-1 w-full bg-gradient-to-r from-indigo-500 to-violet-600 rounded-t-2xl" />
            <div className="p-5 xs:p-6">
              <div className="flex items-center justify-between mb-4 xs:mb-5">
                <h3 id="event-modal-title" className="text-base font-bold text-slate-900 dark:text-white">
                  {editingEvent ? 'Edit event' : 'New event'}
                </h3>
                <button
                  onClick={closeModal}
                  aria-label="Close"
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors text-slate-500 dark:text-slate-400 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-4">
                <div>
                  <label htmlFor="event-title" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 uppercase tracking-wide">
                    Title
                  </label>
                  <input
                    id="event-title"
                    type="text"
                    value={newEvent.title}
                    onChange={e => setNewEvent({ ...newEvent, title: e.target.value })}
                    onKeyDown={e => e.key === 'Enter' && saveEvent()}
                    placeholder="Event title"
                    className={inputClass}
                    data-autofocus
                  />
                </div>

                <div>
                  <label htmlFor="event-date" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 uppercase tracking-wide">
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
                    className={inputClass}
                  />
                  {/* The field shows numbers in the browser's own order; this spells the day out */}
                  <p id="event-date-hint" className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                    {dateValid ? format(parseISO(newEvent.dateISO), 'EEEE, MMMM d, yyyy') : 'Pick a date for this event.'}
                  </p>
                </div>

                <div>
                  <label htmlFor="event-time" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 uppercase tracking-wide">
                    Time <span className="font-normal text-slate-500 dark:text-slate-400 normal-case">(optional)</span>
                  </label>
                  <input
                    id="event-time"
                    type="time"
                    value={newEvent.time}
                    onChange={e => setNewEvent({ ...newEvent, time: e.target.value })}
                    className={inputClass}
                  />
                </div>

                {timeConflicts.length > 0 && (
                  <div className="flex items-start gap-2 p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 rounded-xl">
                    <AlertCircle className="h-4 w-4 text-amber-600 dark:text-amber-400 flex-shrink-0 mt-0.5" />
                    <p className="text-xs text-amber-700 dark:text-amber-300">
                      You already have <span className="font-semibold">&quot;{timeConflicts[0].title}&quot;</span> at this time.
                    </p>
                  </div>
                )}

                <div>
                  <label htmlFor="event-category" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 uppercase tracking-wide">
                    Category
                  </label>
                  <select
                    id="event-category"
                    value={newEvent.category}
                    onChange={e => setNewEvent({ ...newEvent, category: e.target.value as Event['category'] })}
                    className={inputClass}
                  >
                    {EVENT_CATEGORIES.map(category => (
                      <option key={category.value} value={category.value}>
                        {category.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="event-description" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 uppercase tracking-wide">
                    Description <span className="font-normal text-slate-500 dark:text-slate-400 normal-case">(optional)</span>
                  </label>
                  <textarea
                    id="event-description"
                    value={newEvent.description}
                    onChange={e => setNewEvent({ ...newEvent, description: e.target.value })}
                    placeholder="Add a note…"
                    rows={3}
                    className={inputClass}
                  />
                </div>
              </div>

              {modalError && (
                <p role="alert" className="mt-4 text-sm text-rose-600 dark:text-rose-400">{modalError}</p>
              )}

              <div className="flex justify-between mt-6 pt-4 border-t border-slate-100 dark:border-slate-800">
                {editingEvent ? (
                  <button
                    onClick={() => setDeletingEvent(editingEvent)}
                    className="inline-flex items-center gap-2 px-3 py-2 text-sm text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                    Delete
                  </button>
                ) : (
                  <div />
                )}
                <div className="flex gap-2">
                  <button
                    onClick={closeModal}
                    className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={saveEvent}
                    disabled={!newEvent.title.trim() || !dateValid || saving}
                    className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 disabled:opacity-50 text-on-accent rounded-lg transition duration-200 cursor-pointer shadow-sm shadow-indigo-500/20"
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
