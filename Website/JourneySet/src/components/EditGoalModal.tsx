import React, { useState } from 'react';
import { Goal } from '../types';
import FormSheet from './FormSheet';
import { GOAL_UNITS } from '../constants/units';
import { MAX_DESCRIPTION, MAX_GOAL_VALUE, MAX_TITLE, NOT_BLANK } from '../constants/limits';

interface EditGoalModalProps {
  goal: Goal;
  /** Resolves to an error message, or to null when the change was saved. */
  onSave: (updates: Partial<Goal>) => Promise<string | null>;
  onClose: () => void;
}

const EditGoalModal: React.FC<EditGoalModalProps> = ({ goal, onSave, onClose }) => {
  const initial = {
    title: goal.title,
    description: goal.description ?? '',
    current: String(goal.currentValue),
    target: String(goal.targetValue),
    unit: goal.unit,
    allowExceedTarget: goal.allowExceedTarget,
  };
  const [form, setForm] = useState(initial);
  const change = (fields: Partial<typeof initial>) => setForm(prev => ({ ...prev, ...fields }));
  const changed = JSON.stringify(form) !== JSON.stringify(initial);

  const save = async (): Promise<string | null> => {
    const targetValue = Number(form.target);
    const currentValue = Number(form.current);
    if (!(targetValue > 0)) return 'The target needs to be more than 0.';
    if (!form.allowExceedTarget && currentValue > targetValue && form.current !== initial.current) {
      return `This goal stops at ${targetValue}. Tick "Can go past the target" to save more than that.`;
    }
    return onSave({
      title: form.title.trim(),
      description: form.description.trim() || undefined,
      targetValue,
      currentValue,
      unit: form.unit,
      allowExceedTarget: form.allowExceedTarget,
    });
  };

  return (
    <FormSheet title="Edit goal" submitLabel="Save changes" changed={changed} onClose={onClose} onSubmit={save}>
      <div>
        <label htmlFor="goal-title" className="field-label">Goal</label>
        <input
          id="goal-title"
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

      <div>
        <label htmlFor="goal-description" className="field-label">
          Description <span className="font-medium text-fg/80">(optional)</span>
        </label>
        <textarea
          id="goal-description"
          value={form.description}
          onChange={e => change({ description: e.target.value })}
          maxLength={MAX_DESCRIPTION}
          rows={2}
          className="field"
        />
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div>
          <label htmlFor="goal-current" className="field-label">So far</label>
          <input
            id="goal-current"
            type="number"
            inputMode="decimal"
            value={form.current}
            onChange={e => change({ current: e.target.value })}
            min="0"
            max={MAX_GOAL_VALUE}
            step="any"
            required
            className="field"
          />
        </div>
        <div>
          <label htmlFor="goal-target" className="field-label">Target</label>
          <input
            id="goal-target"
            type="number"
            inputMode="decimal"
            value={form.target}
            onChange={e => change({ target: e.target.value })}
            min="0"
            max={MAX_GOAL_VALUE}
            step="any"
            required
            className="field"
          />
        </div>
        <div>
          <label htmlFor="goal-unit" className="field-label">Unit</label>
          <select id="goal-unit" value={form.unit} onChange={e => change({ unit: e.target.value })} className="field">
            {GOAL_UNITS.map(unit => (
              <option key={unit} value={unit}>{unit}</option>
            ))}
          </select>
        </div>
      </div>

      <label className="flex items-center gap-3 cursor-pointer min-h-[44px] text-[0.9375rem] font-semibold">
        <input
          type="checkbox"
          checked={form.allowExceedTarget}
          onChange={e => change({ allowExceedTarget: e.target.checked })}
          className="check"
        />
        Can go past the target
      </label>
    </FormSheet>
  );
};

export default EditGoalModal;
