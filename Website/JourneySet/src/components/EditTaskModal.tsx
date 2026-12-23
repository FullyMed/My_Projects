import React, { useState } from 'react';
import { addWeeks } from 'date-fns';
import { PlannerTask } from '../types';
import FormSheet from './FormSheet';
import { DAYS } from '../utils/sorting';
import { dateToWeekKey, weekKeyToMonday, weekLabel } from '../utils/weekKey';
import { MAX_TITLE, NOT_BLANK } from '../constants/limits';

interface EditTaskModalProps {
  task: PlannerTask;
  /** Resolves to an error message, or to null when the change was saved. */
  onSave: (updates: Partial<PlannerTask>) => Promise<string | null>;
  onClose: () => void;
}

const EditTaskModal: React.FC<EditTaskModalProps> = ({ task, onSave, onClose }) => {
  const initial = {
    title: task.title,
    weekKey: task.weekKey,
    dayKey: task.dayKey,
    time: task.time ?? '',
    completed: task.completed,
    recurring: task.recurring,
  };
  const [form, setForm] = useState(initial);
  const change = (fields: Partial<typeof initial>) => setForm(prev => ({ ...prev, ...fields }));
  const changed = JSON.stringify(form) !== JSON.stringify(initial);

  const nextWeekKey = dateToWeekKey(addWeeks(weekKeyToMonday(task.weekKey), 1));
  // A weekly task gets its own copy in the next week, so moving it there would make two.
  const canMove = form.recurring === 'none' && task.recurring === 'none';

  return (
    <FormSheet
      title="Edit task"
      submitLabel="Save changes"
      changed={changed}
      onClose={onClose}
      onSubmit={() =>
        onSave({
          title: form.title.trim(),
          weekKey: canMove ? form.weekKey : task.weekKey,
          dayKey: form.dayKey,
          time: form.time || undefined,
          completed: form.completed,
          recurring: form.recurring,
        })
      }
    >
      <div>
        <label htmlFor="task-title" className="field-label">Title</label>
        <input
          id="task-title"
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

      <div className="grid grid-cols-2 gap-x-3 gap-y-4">
        <div>
          <label htmlFor="task-day" className="field-label">Day</label>
          <select id="task-day" value={form.dayKey} onChange={e => change({ dayKey: e.target.value })} className="field">
            {DAYS.map(day => (
              <option key={day} value={day}>{day}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="task-time" className="field-label">
            Time <span className="font-medium text-fg/80">(optional)</span>
          </label>
          <input id="task-time" type="time" value={form.time} onChange={e => change({ time: e.target.value })} className="field" />
        </div>
      </div>

      {canMove && (
        <div>
          <label htmlFor="task-week" className="field-label">Week</label>
          <select id="task-week" value={form.weekKey} onChange={e => change({ weekKey: e.target.value })} className="field">
            <option value={task.weekKey}>{weekLabel(task.weekKey)}</option>
            <option value={nextWeekKey}>Next: {weekLabel(nextWeekKey)}</option>
          </select>
        </div>
      )}

      <div>
        <label htmlFor="task-recurring" className="field-label">Repeat</label>
        <select
          id="task-recurring"
          value={form.recurring}
          onChange={e => change({ recurring: e.target.value as PlannerTask['recurring'] })}
          className="field"
        >
          <option value="none">No repeat</option>
          <option value="weekly">Weekly</option>
        </select>
      </div>

      <label className="flex items-center gap-3 cursor-pointer min-h-[44px] text-[0.9375rem] font-semibold">
        <input type="checkbox" checked={form.completed} onChange={e => change({ completed: e.target.checked })} className="check" />
        Mark as completed
      </label>
    </FormSheet>
  );
};

export default EditTaskModal;
