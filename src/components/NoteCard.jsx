import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  CheckSquare,
  Copy,
  Image as ImageIcon,
  Palette,
  Pin,
  RotateCcw,
  Tag,
  Trash2,
} from 'lucide-react';
import { getNoteColorStyle } from '../constants/colors';
import { sanitizeNoteHtml } from '../utils/richText';
import ColorPopover from './ColorPopover';
import LabelPickerPopover from './LabelPickerPopover';

export default function NoteCard({
  note,
  labels,
  theme,
  onOpenNote,
  onPatchNote,
  onToggleChecklistItem,
  onSetNoteLabels,
  onCreateLabel,
  onAddImage,
  onDuplicateNote,
  onTrashNote,
  onRestoreNote,
  onDeleteForever,
  onClickLabel,
}) {
  const [openPopover, setOpenPopover] = useState(null);
  const [showCompleted, setShowCompleted] = useState(false);
  const cardRef = useRef(null);

  useEffect(() => {
    if (!openPopover) return;
    const onDocDown = (e) => {
      if (cardRef.current && !cardRef.current.contains(e.target)) {
        setOpenPopover(null);
      }
    };
    document.addEventListener('mousedown', onDocDown);
    return () => document.removeEventListener('mousedown', onDocDown);
  }, [openPopover]);

  const colorStyle = getNoteColorStyle(note.color, theme);
  const uncheckedItems = note.checklistItems.filter((i) => !i.checked);
  const checkedItems = note.checklistItems.filter((i) => i.checked);
  const visibleUnchecked = uncheckedItems.slice(0, 8);
  const hiddenCount = uncheckedItems.length - visibleUnchecked.length;
  const noteLabels = note.labelIds
    .map((id) => labels.find((l) => l.id === id))
    .filter(Boolean);

  const safeBodyHtml = useMemo(() => sanitizeNoteHtml(note.content), [note.content]);

  return (
    <article
      ref={cardRef}
      className={`note-card ${openPopover ? 'popover-open' : ''}`}
      style={colorStyle}
      onClick={() => {
        if (openPopover) {
          setOpenPopover(null);
          return;
        }
        onOpenNote(note);
      }}
    >
      {!note.trashed && (
        <button
          type="button"
          className={`icon-btn small note-pin-btn ${note.pinned ? 'pinned active' : ''}`}
          title={note.pinned ? 'Unpin note' : 'Pin note'}
          onClick={(e) => {
            e.stopPropagation();
            onPatchNote(note.id, { pinned: !note.pinned });
          }}
        >
          <Pin size={16} fill={note.pinned ? 'currentColor' : 'none'} />
        </button>
      )}

      {note.images.length > 0 && (
        <div className={`note-card-images ${note.images.length > 1 ? 'cols-2' : ''}`}>
          {note.images.slice(0, 4).map((img) => (
            <img
              key={img.id}
              src={img.dataUrl}
              alt={img.filename || 'Note attachment'}
              className="note-card-img"
            />
          ))}
        </div>
      )}

      <div className={`note-card-body ${!note.title && note.images.length === 0 ? 'no-title' : ''}`}>
        {note.title && <h3 className="note-card-title">{note.title}</h3>}

        {note.isChecklist ? (
          <div className="note-card-checklist" onClick={(e) => e.stopPropagation()}>
            {visibleUnchecked.map((item) => (
              <label key={item.id} className="card-check-row">
                <input
                  type="checkbox"
                  checked={false}
                  disabled={note.trashed}
                  onChange={(e) => onToggleChecklistItem(note.id, item.id, e.target.checked)}
                />
                <span>{item.text || <em style={{ opacity: 0.5 }}>(empty)</em>}</span>
              </label>
            ))}
            {hiddenCount > 0 && (
              <div className="card-more-items">+{hiddenCount} more items</div>
            )}
            {checkedItems.length > 0 && (
              <div className="card-completed-divider">
                <button
                  type="button"
                  className="text-btn"
                  style={{ padding: '2px 4px', fontSize: 12, color: 'var(--text-secondary)' }}
                  onClick={() => setShowCompleted((s) => !s)}
                >
                  {showCompleted ? '▾' : '▸'} {checkedItems.length} completed{' '}
                  {checkedItems.length === 1 ? 'item' : 'items'}
                </button>
                {showCompleted &&
                  checkedItems.slice(0, 6).map((item) => (
                    <label key={item.id} className="card-check-row checked" style={{ marginTop: 4 }}>
                      <input
                        type="checkbox"
                        checked={true}
                        disabled={note.trashed}
                        onChange={(e) => onToggleChecklistItem(note.id, item.id, e.target.checked)}
                      />
                      <span>{item.text}</span>
                    </label>
                  ))}
              </div>
            )}
          </div>
        ) : (
          safeBodyHtml && (
            <div
              className="note-card-text note-rich-content"
              dangerouslySetInnerHTML={{ __html: safeBodyHtml }}
            />
          )
        )}
      </div>

      {noteLabels.length > 0 && (
        <div className="note-labels-row" onClick={(e) => e.stopPropagation()}>
          {noteLabels.map((lbl) => (
            <span
              key={lbl.id}
              className="label-chip"
              onClick={() => onClickLabel(lbl.id)}
              title={`Filter by ${lbl.name}`}
            >
              {lbl.name}
            </span>
          ))}
        </div>
      )}

      <div className="note-card-footer" onClick={(e) => e.stopPropagation()}>
        {note.trashed ? (
          <div className="toolbar-actions">
            <button
              type="button"
              className="icon-btn small"
              title="Delete forever"
              onClick={() => onDeleteForever(note.id)}
            >
              <Trash2 size={16} />
            </button>
            <button
              type="button"
              className="icon-btn small"
              title="Restore note"
              onClick={() => onRestoreNote(note.id)}
            >
              <RotateCcw size={16} />
            </button>
          </div>
        ) : (
          <div className="toolbar-actions">
            <button
              type="button"
              className="icon-btn small"
              title="Background options"
              onClick={() => setOpenPopover((p) => (p === 'color' ? null : 'color'))}
            >
              <Palette size={16} />
            </button>
            <button
              type="button"
              className="icon-btn small"
              title="Add image"
              onClick={() => onAddImage(note.id)}
            >
              <ImageIcon size={16} />
            </button>
            <button
              type="button"
              className="icon-btn small"
              title={note.archived ? 'Unarchive' : 'Archive'}
              onClick={() => onPatchNote(note.id, { archived: !note.archived })}
            >
              {note.archived ? <ArchiveRestore size={16} /> : <Archive size={16} />}
            </button>
            <button
              type="button"
              className="icon-btn small"
              title="Change labels"
              onClick={() => setOpenPopover((p) => (p === 'label' ? null : 'label'))}
            >
              <Tag size={16} />
            </button>
            <button
              type="button"
              className="icon-btn small"
              title={note.isChecklist ? 'Hide checkboxes' : 'Show checkboxes'}
              onClick={() => onPatchNote(note.id, { isChecklist: !note.isChecklist })}
            >
              <CheckSquare size={16} />
            </button>
            <button
              type="button"
              className="icon-btn small"
              title="Make a copy"
              onClick={() => onDuplicateNote(note.id)}
            >
              <Copy size={16} />
            </button>
            <button
              type="button"
              className="icon-btn small"
              title="Delete note"
              onClick={() => onTrashNote(note.id)}
            >
              <Trash2 size={16} />
            </button>

            {openPopover === 'color' && (
              <ColorPopover
                selectedColor={note.color}
                theme={theme}
                onSelect={(c) => onPatchNote(note.id, { color: c })}
                onClose={() => setOpenPopover(null)}
              />
            )}

            {openPopover === 'label' && (
              <LabelPickerPopover
                labels={labels}
                selectedLabelIds={note.labelIds}
                onToggleLabel={(lid) => {
                  const next = note.labelIds.includes(lid)
                    ? note.labelIds.filter((id) => id !== lid)
                    : [...note.labelIds, lid];
                  onSetNoteLabels(note.id, next);
                }}
                onCreateLabel={async (name) => {
                  const created = await onCreateLabel(name);
                  if (created) {
                    onSetNoteLabels(note.id, [...note.labelIds, created.id]);
                  }
                }}
              />
            )}
          </div>
        )}
      </div>
    </article>
  );
}
