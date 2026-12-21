import React, { useState } from 'react';
import { X, Loader2 } from 'lucide-react';
import { PlannerTask } from '../types';
import { useModalFocus } from '../hooks/useModalFocus';

interface EditTaskModalProps {
  task: PlannerTask;
  days: string[];
  /** Resolves to true when the change was saved; the modal stays open otherwise. */
  onSave: (updatedTask: Partial<PlannerTask>) => Promise<boolean>;
  onClose: () => void;
}

const EditTaskModal: React.FC<EditTaskModalProps> = ({ task, days, onSave, onClose }) => {
  const { modalRef } = useModalFocus(true, onClose);
  const [formData, setFormData] = useState({
    title: task.title,
    dayKey: task.dayKey,
    time: task.time || '',
    completed: task.completed,
    recurring: task.recurring,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleChange = (field: string, value: string | boolean) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = formData.title.trim();
    if (!title) {
      setError('Give the task a title.');
      return;
    }
    setSaving(true);
    setError('');
    const ok = await onSave({
      title,
      dayKey: formData.dayKey,
      time: formData.time || undefined,
      completed: formData.completed,
      recurring: formData.recurring as 'none' | 'weekly',
    });
    if (ok) {
      onClose();
    } else {
      setSaving(false);
      setError("We couldn't save your changes. Check your connection and try again.");
    }
  };

  return (
    <div className="!mt-0 backdrop-enter fixed inset-0 bg-black/50 flex items-end xs:items-center justify-center xs:p-4 z-50 pb-safe" role="presentation">
      <div
        ref={modalRef}
        className="sheet rounded-t-[1.75rem] xs:rounded-[1.75rem] w-full xs:max-w-sm shadow-2xl sheet-enter max-h-[92dvh] overflow-y-auto"
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-task-title"
      >
        {/* Mobile handle */}
        <div className="flex justify-center pt-3 pb-1 xs:hidden">
          <div className="w-10 h-1 rounded-full bg-fg/30" />
        </div>

        <div className="flex items-center justify-between px-5 xs:px-6 pt-3 xs:pt-5">
          <h3 className="font-display text-2xl font-extrabold tracking-tight" id="edit-task-title">
            Edit task
          </h3>
          <button
            onClick={onClose}
            aria-label="Close"
            className="icon-btn -mr-2"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="px-5 xs:px-6 pt-3 pb-6 space-y-4">
          <div>
            <label htmlFor="task-title" className="field-label">
              Title
            </label>
            <input
              id="task-title"
              type="text"
              value={formData.title}
              onChange={e => handleChange('title', e.target.value)}
              className="field"
              required
            />
          </div>

          <div>
            <label htmlFor="task-day" className="field-label">
              Day
            </label>
            <select
              id="task-day"
              value={formData.dayKey}
              onChange={e => handleChange('dayKey', e.target.value)}
              className="field"
            >
              {days.map(day => (
                <option key={day} value={day}>{day}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="task-time" className="field-label">
              Time <span className="font-medium text-fg/80">(optional)</span>
            </label>
            <input
              id="task-time"
              type="time"
              value={formData.time}
              onChange={e => handleChange('time', e.target.value)}
              className="field"
            />
          </div>

          <div>
            <label htmlFor="task-recurring" className="field-label">
              Repeat
            </label>
            <select
              id="task-recurring"
              value={formData.recurring}
              onChange={e => handleChange('recurring', e.target.value)}
              className="field"
            >
              <option value="none">No repeat</option>
              <option value="weekly">Weekly</option>
            </select>
          </div>

          <label className="flex items-center gap-3 cursor-pointer min-h-[44px] text-[0.9375rem] font-semibold">
            <input
              type="checkbox"
              id="completed"
              checked={formData.completed}
              onChange={e => handleChange('completed', e.target.checked)}
              className="check"
            />
            Mark as completed
          </label>

          {error && (
            <p role="alert" className="text-sm font-semibold text-danger">{error}</p>
          )}

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="btn btn-soft flex-1"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="btn btn-solid flex-1"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              Save changes
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default EditTaskModal;
