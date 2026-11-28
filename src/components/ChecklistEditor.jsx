import React, { useRef } from 'react';
import { Plus, X } from 'lucide-react';
import { makeTempId } from '../utils/fileHelpers';

export default function ChecklistEditor({ items, onChange }) {
  const inputRefs = useRef({});

  const updateItem = (id, patch) => {
    onChange(items.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const removeItem = (id, focusPrevIndex = -1) => {
    const next = items.filter((item) => item.id !== id);
    onChange(next.length > 0 ? next : [{ id: makeTempId(), text: '', checked: false }]);
    if (focusPrevIndex >= 0 && next[focusPrevIndex]) {
      setTimeout(() => inputRefs.current[next[focusPrevIndex].id]?.focus(), 0);
    }
  };

  const insertAfter = (index) => {
    const newItem = { id: makeTempId(), text: '', checked: false };
    const next = [...items.slice(0, index + 1), newItem, ...items.slice(index + 1)];
    onChange(next);
    setTimeout(() => inputRefs.current[newItem.id]?.focus(), 0);
  };

  const addItem = () => {
    const newItem = { id: makeTempId(), text: '', checked: false };
    onChange([...items, newItem]);
    setTimeout(() => inputRefs.current[newItem.id]?.focus(), 0);
  };

  const unchecked = items.filter((i) => !i.checked);
  const checked = items.filter((i) => i.checked);

  const renderRow = (item, idxInFull) => (
    <div key={item.id} className="checklist-edit-row">
      <input
        type="checkbox"
        checked={Boolean(item.checked)}
        onChange={(e) => updateItem(item.id, { checked: e.target.checked })}
      />
      <input
        ref={(el) => {
          if (el) inputRefs.current[item.id] = el;
          else delete inputRefs.current[item.id];
        }}
        type="text"
        className={`checklist-edit-input ${item.checked ? 'checked' : ''}`}
        placeholder="List item"
        value={item.text}
        onChange={(e) => updateItem(item.id, { text: e.target.value })}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            insertAfter(idxInFull);
          } else if (e.key === 'Backspace' && item.text === '' && items.length > 1) {
            e.preventDefault();
            removeItem(item.id, Math.max(0, idxInFull - 1));
          }
        }}
      />
      <button
        type="button"
        className="icon-btn small"
        title="Remove item"
        onClick={() => removeItem(item.id)}
      >
        <X size={14} />
      </button>
    </div>
  );

  return (
    <div className="checklist-editor">
      {unchecked.map((item) => renderRow(item, items.findIndex((x) => x.id === item.id)))}
      <button type="button" className="checklist-add-btn" onClick={addItem}>
        <Plus size={15} />
        <span>List item</span>
      </button>
      {checked.length > 0 && (
        <div className="card-completed-divider">
          <div style={{ marginBottom: 4, paddingLeft: 4 }}>
            {checked.length} Completed {checked.length === 1 ? 'item' : 'items'}
          </div>
          {checked.map((item) => renderRow(item, items.findIndex((x) => x.id === item.id)))}
        </div>
      )}
    </div>
  );
}
