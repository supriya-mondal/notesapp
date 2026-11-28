import React from 'react';
import { Archive, Edit3, Lightbulb, Tag, Trash2 } from 'lucide-react';

export default function Sidebar({
  collapsed,
  activeView,
  onSelectView,
  labels,
  onOpenLabelModal,
}) {
  return (
    <aside className={`sidebar ${collapsed ? 'collapsed' : ''}`}>
      <nav className="sidebar-nav">
        <button
          type="button"
          className={`nav-item ${activeView.type === 'notes' ? 'active' : ''}`}
          title="Notes"
          onClick={() => onSelectView({ type: 'notes' })}
        >
          <Lightbulb size={20} />
          <span className="nav-item-text">Notes</span>
        </button>

        {labels.length > 0 && <div className="sidebar-divider" />}

        {labels.map((label) => (
          <button
            key={label.id}
            type="button"
            className={`nav-item ${
              activeView.type === 'label' && activeView.labelId === label.id ? 'active' : ''
            }`}
            title={label.name}
            onClick={() => onSelectView({ type: 'label', labelId: label.id })}
          >
            <Tag size={20} />
            <span className="nav-item-text">{label.name}</span>
          </button>
        ))}

        <button
          type="button"
          className="nav-item"
          title="Edit labels"
          onClick={onOpenLabelModal}
        >
          <Edit3 size={20} />
          <span className="nav-item-text">Edit labels</span>
        </button>

        <div className="sidebar-divider" />

        <button
          type="button"
          className={`nav-item ${activeView.type === 'archive' ? 'active' : ''}`}
          title="Archive"
          onClick={() => onSelectView({ type: 'archive' })}
        >
          <Archive size={20} />
          <span className="nav-item-text">Archive</span>
        </button>

        <button
          type="button"
          className={`nav-item ${activeView.type === 'trash' ? 'active' : ''}`}
          title="Trash"
          onClick={() => onSelectView({ type: 'trash' })}
        >
          <Trash2 size={20} />
          <span className="nav-item-text">Trash</span>
        </button>
      </nav>
    </aside>
  );
}
