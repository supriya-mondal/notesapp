import React from 'react';
import { Check } from 'lucide-react';
import { KEEP_COLORS } from '../constants/colors';

export default function ColorPopover({ selectedColor, theme, onSelect, onClose }) {
  return (
    <div
      className="popover-panel"
      onClick={(e) => e.stopPropagation()}
      role="dialog"
      aria-label="Note color palette"
    >
      <div className="color-palette-grid">
        {KEEP_COLORS.map((c) => {
          const isSelected = selectedColor === c.id;
          return (
            <button
              key={c.id}
              type="button"
              className={`color-swatch ${isSelected ? 'selected' : ''}`}
              title={c.label}
              aria-label={`Color ${c.label}`}
              style={{
                backgroundColor: theme === 'dark' ? c.dark : c.light,
                borderColor: theme === 'dark' ? c.darkBorder : c.lightBorder,
              }}
              onClick={() => {
                onSelect(c.id);
                onClose?.();
              }}
            >
              {isSelected && <Check size={14} />}
            </button>
          );
        })}
      </div>
    </div>
  );
}
