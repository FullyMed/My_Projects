import React, { useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import FormSheet from './FormSheet';
import { MAX_NAME } from '../constants/limits';
import { SAVE_ERROR } from '../constants/messages';

interface ChangeNameModalProps {
  onClose: () => void;
}

const ChangeNameModal: React.FC<ChangeNameModalProps> = ({ onClose }) => {
  const { user, updateName } = useAuth();
  const [name, setName] = useState(user?.name ?? '');

  const save = async (): Promise<string | null> => {
    const next = name.trim();
    if (next.length < 2) return 'Your name needs at least 2 characters.';
    return next === user?.name || (await updateName(next)) ? null : SAVE_ERROR;
  };

  return (
    <FormSheet title="Change your name" submitLabel="Save" onSubmit={save} onClose={onClose} changed={name !== user?.name}>
      <div>
        <label htmlFor="your-name" className="field-label">Your name</label>
        <input
          id="your-name"
          type="text"
          value={name}
          onChange={e => setName(e.target.value)}
          maxLength={MAX_NAME}
          autoComplete="name"
          required
          data-autofocus
          className="field"
        />
      </div>
    </FormSheet>
  );
};

export default ChangeNameModal;
