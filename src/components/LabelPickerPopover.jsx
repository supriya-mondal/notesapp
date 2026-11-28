import React, { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';

export default function LabelPickerPopover({
  labels,
  selectedLabelIds,
  onToggleLabel,
  onCreateLabel,
}) {
  const [query, setQuery] = useState('');
  const trimmed = query.trim();

  const filteredLabels = useMemo(() => {
    if (!trimmed) return labels;
    const lower = trimmed.toLowerCase();
    return labels.filter((l) => l.name.toLowerCase().includes(lower));
  }, [labels, trimmed]);

  const exactExists = useMemo(
    () => labels.some((l) => l.name.toLowerCase() === trimmed.toLowerCase()),
    [labels, trimmed]
  );

  const handleCreate = async () => {
    if (!trimmed || exactExists) return;
    await onCreateLabel(trimmed);
    setQuery('');
  };

  return (
    <div
      className="popover-panel label-picker-panel"
      onClick={(e) => e.stopPropagation()}
      role="dialog"
      aria-label="Label note"
    >
      <div className="label-picker-title">Label note</div>
      <input
        type="text"
        className="label-picker-search"
        placeholder="Enter label name"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && trimmed && !exactExists) {
            e.preventDefault();
            handleCreate();
          }
        }}
        autoFocus
      />
      <div className="label-picker-list">
        {filteredLabels.map((label) => {
          const checked = selectedLabelIds.includes(label.id);
          return (
            <label key={label.id} className="label-picker-item">
              <input
                type="checkbox"
                checked={checked}
                onChange={() => onToggleLabel(label.id)}
              />
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {label.name}
              </span>
            </label>
          );
        })}
        {filteredLabels.length === 0 && !trimmed && (
          <div style={{ fontSize: 12, color: 'var(--text-secondary)', padding: '6px 4px' }}>
            No labels yet
          </div>
        )}
      </div>
      {trimmed && !exactExists && (
        <button
          type="button"
          className="checklist-add-btn"
          onClick={handleCreate}
          style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 8 }}
        >
          <Plus size={15} />
          <span>Create "{trimmed}"</span>
        </button>
      )}
    </div>
  );
}
