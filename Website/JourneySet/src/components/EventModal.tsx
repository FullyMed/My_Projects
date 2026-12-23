import React, { useRef, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { AlertCircle, Trash2 } from 'lucide-react';
import { Event, New } from '../types';
import FormSheet from './FormSheet';
import { EVENT_CATEGORIES } from '../constants/categories';
import { MAX_DESCRIPTION, MAX_TITLE, NOT_BLANK } from '../constants/limits';
import { newId } from '../utils/newId';

/** Dates outside this range are typos or half-typed years ("0002"). */
const MIN_DATE = '1900-01-01';
const MAX_DATE = '2100-12-31';

interface EventModalProps {
  /** The event to edit, or null for a new one. */
  event: Event | null;
  /** The day a new event starts on (YYYY-MM-DD). */
  dateISO: string;
  /** Every event, to point out two at the same time. */
  events: Event[];
  /** Resolves to an error message, or to null when it was saved. */
  onSave: (event: New<Event>) => Promise<string | null>;
  onDelete: (event: Event) => void;
  onClose: () => void;
}

const EventModal: React.FC<EventModalProps> = ({ event, dateISO, events, onSave, onDelete, onClose }) => {
  // Trying again after a failed save sends the same id, so it can't make a second event.
  const id = useRef(event?.id ?? newId()).current;
  const initial = {
    title: event?.title ?? '',
    dateISO: event?.dateISO ?? dateISO,
    time: event?.time ?? '',
    category: event?.category ?? ('personal' as Event['category']),
    description: event?.description ?? '',
  };
  const [form, setForm] = useState(initial);
  const change = (fields: Partial<typeof initial>) => setForm(prev => ({ ...prev, ...fields }));
  const changed = JSON.stringify(form) !== JSON.stringify(initial);

  const dateValid = form.dateISO >= MIN_DATE && form.dateISO <= MAX_DATE;
  const sameTime = form.time
    ? events.find(e => e.dateISO === form.dateISO && e.time === form.time && e.id !== id)
    : undefined;

  return (
    <FormSheet
      title={event ? 'Edit event' : 'New event'}
      submitLabel={event ? 'Save changes' : 'Add event'}
      changed={changed}
      onClose={onClose}
      onSubmit={() =>
        onSave({
          id,
          title: form.title.trim(),
          description: form.description.trim() || undefined,
          category: form.category,
          time: form.time || undefined,
          dateISO: form.dateISO,
        })
      }
      extra={
        event && (
          <button type="button" onClick={() => onDelete(event)} className="btn px-3 -ml-3 text-danger hover:bg-danger/10">
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Delete
          </button>
        )
      }
    >
      <div>
        <label htmlFor="event-title" className="field-label">Title</label>
        <input
          id="event-title"
          type="text"
          value={form.title}
          onChange={e => change({ title: e.target.value })}
          maxLength={MAX_TITLE}
          pattern={NOT_BLANK}
          required
          data-autofocus
          className="field"
        />
      </div>

      <div className="grid grid-cols-1 xs:grid-cols-2 gap-x-3 gap-y-4">
        <div>
          <label htmlFor="event-date" className="field-label">Date</label>
          <input
            id="event-date"
            type="date"
            value={form.dateISO}
            min={MIN_DATE}
            max={MAX_DATE}
            onChange={e => change({ dateISO: e.target.value })}
            required
            aria-describedby="event-date-hint"
            className="field"
          />
        </div>
        <div>
          <label htmlFor="event-time" className="field-label">
            Time <span className="font-medium text-fg/80">(optional)</span>
          </label>
          <input id="event-time" type="time" value={form.time} onChange={e => change({ time: e.target.value })} className="field" />
        </div>
        {/* The field shows numbers in the browser's own order; this spells the day out */}
        <p id="event-date-hint" className="xs:col-span-2 -mt-2.5 text-sm text-fg/80">
          {dateValid ? format(parseISO(form.dateISO), 'EEEE, MMMM d, yyyy') : 'Pick a date for this event.'}
        </p>
      </div>

      {sameTime && (
        <div className="flex items-start gap-2.5 p-3.5 bg-fg/10 rounded-[0.875rem]">
          <AlertCircle className="h-5 w-5 flex-shrink-0" aria-hidden="true" />
          <p className="text-sm font-medium min-w-0 break-words">
            You already have <span className="font-bold">&quot;{sameTime.title}&quot;</span> at this time.
          </p>
        </div>
      )}

      <div>
        <label htmlFor="event-category" className="field-label">Category</label>
        <select
          id="event-category"
          value={form.category}
          onChange={e => change({ category: e.target.value as Event['category'] })}
          className="field"
        >
          {EVENT_CATEGORIES.map(category => (
            <option key={category.value} value={category.value}>{category.label}</option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="event-description" className="field-label">
          Description <span className="font-medium text-fg/80">(optional)</span>
        </label>
        <textarea
          id="event-description"
          value={form.description}
          onChange={e => change({ description: e.target.value })}
          maxLength={MAX_DESCRIPTION}
          rows={3}
          className="field"
        />
      </div>
    </FormSheet>
  );
};

export default EventModal;
