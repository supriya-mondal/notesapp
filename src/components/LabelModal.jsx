import React, { useState } from 'react';
import { Check, Plus, Tag, Trash2, X } from 'lucide-react';

export default function LabelModal({
  labels,
  onCreateLabel,
  onRenameLabel,
  onDeleteLabel,
  onClose,
}) {
  const [newName, setNewName] = useState('');
  const [draftNames, setDraftNames] = useState(() =>
    Object.fromEntries(labels.map((l) => [l.id, l.name]))
  );
  const [error, setError] = useState('');

  const handleCreate = async () => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    try {
      setError('');
      const created = await onCreateLabel(trimmed);
      setNewName('');
      if (created) {
        setDraftNames((prev) => ({ ...prev, [created.id]: created.name }));
      }
    } catch (err) {
      setError(err.message || 'Could not create label');
    }
  };

  const handleRename = async (label) => {
    const next = (draftNames[label.id] ?? label.name).trim();
    if (!next || next === label.name) return;
    try {
      setError('');
      await onRenameLabel(label.id, next);
    } catch (err) {
      setError(err.message || 'Could not rename label');
      setDraftNames((prev) => ({ ...prev, [label.id]: label.name }));
    }
  };

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="dialog-card">
        <div className="dialog-header">
          <h2 className="dialog-title">Edit labels</h2>
          <button type="button" className="icon-btn small" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="dialog-body">
          <div className="label-manage-row">
            <Plus size={18} style={{ color: 'var(--text-secondary)' }} />
            <input
              type="text"
              className="label-manage-input"
              placeholder="Create new label"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleCreate();
                }
              }}
              autoFocus
            />
            <button
              type="button"
              className="icon-btn small"
              title="Create label"
              onClick={handleCreate}
            >
              <Check size={17} />
            </button>
          </div>

          {error && <div style={{ color: 'var(--danger)', fontSize: 12.5 }}>{error}</div>}

          {labels.map((label) => (
            <div key={label.id} className="label-manage-row">
              <Tag size={17} style={{ color: 'var(--text-secondary)' }} />
              <input
                type="text"
                className="label-manage-input"
                value={draftNames[label.id] ?? label.name}
                onChange={(e) =>
                  setDraftNames((prev) => ({ ...prev, [label.id]: e.target.value }))
                }
                onBlur={() => handleRename(label)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleRename(label);
                  }
                }}
              />
              <button
                type="button"
                className="icon-btn small"
                title="Delete label"
                onClick={() => onDeleteLabel(label.id)}
              >
                <Trash2 size={16} />
              </button>
            </div>
          ))}
        </div>

        <div className="dialog-footer">
          <button type="button" className="text-btn" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
