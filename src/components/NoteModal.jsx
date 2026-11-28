import React, { useEffect, useRef, useState } from 'react';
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
  Type,
  X,
} from 'lucide-react';
import { getNoteColorStyle } from '../constants/colors';
import { fileToImagePayload, formatEditedTime, makeTempId } from '../utils/fileHelpers';
import { htmlToPlainText, plainLinesToHtml } from '../utils/richText';
import ChecklistEditor from './ChecklistEditor';
import ColorPopover from './ColorPopover';
import LabelPickerPopover from './LabelPickerPopover';
import RichTextEditor from './RichTextEditor';
import FormattingBar from './FormattingBar';

const EMPTY_FMT = { h1: false, h2: false, bold: false, italic: false, underline: false };

export default function NoteModal({
  note,
  labels,
  theme,
  onSaveNote,
  onAddNoteImage,
  onDeleteNoteImage,
  onCreateLabel,
  onDuplicateNote,
  onTrashNote,
  onRestoreNote,
  onDeleteForever,
  onPickImages,
  onClose,
}) {
  const [draft, setDraft] = useState(note);
  const [openPopover, setOpenPopover] = useState(null);
  const [showFormatting, setShowFormatting] = useState(false);
  const [formatState, setFormatState] = useState(EMPTY_FMT);
  const saveTimerRef = useRef(null);
  const latestDraftRef = useRef(note);
  const dirtyRef = useRef(false);
  const editorRef = useRef(null);

  useEffect(() => {
    setDraft((prev) => ({
      ...prev,
      images: note.images,
      updatedAt: note.updatedAt,
    }));
  }, [note.images, note.updatedAt]);

  const persistNow = async (nextDraft) => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    dirtyRef.current = false;
    return onSaveNote({
      id: nextDraft.id,
      title: nextDraft.title,
      content: nextDraft.content,
      isChecklist: nextDraft.isChecklist,
      checklistItems: nextDraft.checklistItems.map((item, idx) => ({
        ...item,
        position: idx,
      })),
      color: nextDraft.color,
      pinned: nextDraft.pinned,
      archived: nextDraft.archived,
      labelIds: nextDraft.labelIds,
    });
  };

  const updateDraft = (updater, immediate = false) => {
    setDraft((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : { ...prev, ...updater };
      latestDraftRef.current = next;
      dirtyRef.current = true;
      if (immediate) {
        persistNow(next);
      } else {
        if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
        saveTimerRef.current = setTimeout(() => {
          persistNow(latestDraftRef.current);
        }, 280);
      }
      return next;
    });
  };

  const handleClose = async () => {
    if (dirtyRef.current) {
      await persistNow(latestDraftRef.current);
    }
    onClose();
  };

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        handleClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  });

  const handleToggleChecklist = () => {
    if (!draft.isChecklist) {
      const plain = htmlToPlainText(draft.content);
      const lines = plain ? plain.split(/\r?\n/) : [''];
      setShowFormatting(false);
      updateDraft(
        {
          isChecklist: true,
          content: '',
          checklistItems: lines.map((text) => ({
            id: makeTempId(),
            text,
            checked: false,
          })),
        },
        true
      );
    } else {
      updateDraft(
        {
          isChecklist: false,
          content: plainLinesToHtml(draft.checklistItems.map((i) => i.text)),
          checklistItems: [],
        },
        true
      );
    }
  };

  const handlePickAndAttach = async () => {
    if (dirtyRef.current) await persistNow(latestDraftRef.current);
    const picked = await onPickImages();
    if (!picked?.length) return;
    for (const img of picked) {
      await onAddNoteImage(draft.id, img);
    }
  };

  const handlePasteOrDropFiles = async (fileList) => {
    const imageFiles = Array.from(fileList || []).filter((f) => f.type.startsWith('image/'));
    if (imageFiles.length === 0) return;
    if (dirtyRef.current) await persistNow(latestDraftRef.current);
    for (const f of imageFiles) {
      const payload = await fileToImagePayload(f);
      await onAddNoteImage(draft.id, payload);
    }
  };

  const colorStyle = getNoteColorStyle(draft.color, theme);

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div
        className="note-modal"
        style={colorStyle}
        onClick={() => setOpenPopover(null)}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          if (e.dataTransfer?.files?.length) {
            e.preventDefault();
            handlePasteOrDropFiles(e.dataTransfer.files);
          }
        }}
        onPaste={(e) => {
          if (e.clipboardData?.files?.length) {
            handlePasteOrDropFiles(e.clipboardData.files);
          }
        }}
      >
        <div className="note-modal-scroll">
          {draft.images.length > 0 && (
            <div className="editor-images-grid">
              {draft.images.map((img) => (
                <div key={img.id} className="editor-image-box">
                  <img src={img.dataUrl} alt={img.filename || 'Attachment'} />
                  {!draft.trashed && (
                    <button
                      type="button"
                      className="editor-image-remove"
                      title="Remove image"
                      onClick={() => onDeleteNoteImage(img.id)}
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          <div className="composer-header-row">
            <input
              type="text"
              className="note-title-input"
              placeholder="Title"
              disabled={draft.trashed}
              value={draft.title}
              onChange={(e) => updateDraft({ title: e.target.value })}
            />
            {!draft.trashed && (
              <button
                type="button"
                className={`icon-btn ${draft.pinned ? 'active' : ''}`}
                title={draft.pinned ? 'Unpin note' : 'Pin note'}
                onClick={() => updateDraft({ pinned: !draft.pinned, archived: false }, true)}
              >
                <Pin size={18} fill={draft.pinned ? 'currentColor' : 'none'} />
              </button>
            )}
          </div>

          {draft.isChecklist ? (
            <ChecklistEditor
              items={draft.checklistItems}
              onChange={(items) => updateDraft({ checklistItems: items })}
            />
          ) : (
            <RichTextEditor
              ref={editorRef}
              value={draft.content}
              onChange={(html) => updateDraft({ content: html })}
              placeholder="Note"
              disabled={draft.trashed}
              minHeight={150}
              onFormatStateChange={setFormatState}
            />
          )}

          {draft.labelIds.length > 0 && (
            <div className="note-labels-row">
              {draft.labelIds.map((lid) => {
                const lbl = labels.find((l) => l.id === lid);
                if (!lbl) return null;
                return (
                  <span key={lid} className="label-chip">
                    {lbl.name}
                    {!draft.trashed && (
                      <X
                        size={12}
                        onClick={() =>
                          updateDraft(
                            { labelIds: draft.labelIds.filter((id) => id !== lid) },
                            true
                          )
                        }
                      />
                    )}
                  </span>
                );
              })}
            </div>
          )}

          <div className="note-modal-meta">Edited {formatEditedTime(draft.updatedAt)}</div>
        </div>

        {!draft.trashed && !draft.isChecklist && showFormatting && (
          <FormattingBar
            formatState={formatState}
            onCommand={(cmd) => editorRef.current?.applyCommand(cmd)}
          />
        )}

        <div className="composer-footer" onClick={(e) => e.stopPropagation()}>
          {draft.trashed ? (
            <div className="toolbar-actions">
              <button
                type="button"
                className="icon-btn small"
                title="Delete forever"
                onClick={async () => {
                  await onDeleteForever(draft.id);
                  onClose();
                }}
              >
                <Trash2 size={17} />
              </button>
              <button
                type="button"
                className="icon-btn small"
                title="Restore note"
                onClick={async () => {
                  await onRestoreNote(draft.id);
                  onClose();
                }}
              >
                <RotateCcw size={17} />
              </button>
            </div>
          ) : (
            <div className="toolbar-actions">
              {!draft.isChecklist && (
                <button
                  type="button"
                  className={`icon-btn small ${showFormatting ? 'active' : ''}`}
                  title="Formatting options"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    setShowFormatting((s) => !s);
                    editorRef.current?.focus();
                  }}
                >
                  <Type size={17} />
                </button>
              )}
              <button
                type="button"
                className="icon-btn small"
                title="Background options"
                onClick={() => setOpenPopover((p) => (p === 'color' ? null : 'color'))}
              >
                <Palette size={17} />
              </button>
              <button
                type="button"
                className="icon-btn small"
                title="Add image"
                onClick={handlePickAndAttach}
              >
                <ImageIcon size={17} />
              </button>
              <button
                type="button"
                className="icon-btn small"
                title={draft.archived ? 'Unarchive' : 'Archive'}
                onClick={async () => {
                  await persistNow({
                    ...latestDraftRef.current,
                    archived: !draft.archived,
                    pinned: !draft.archived ? false : draft.pinned,
                  });
                  onClose();
                }}
              >
                {draft.archived ? <ArchiveRestore size={17} /> : <Archive size={17} />}
              </button>
              <button
                type="button"
                className="icon-btn small"
                title="Change labels"
                onClick={() => setOpenPopover((p) => (p === 'label' ? null : 'label'))}
              >
                <Tag size={17} />
              </button>
              <button
                type="button"
                className="icon-btn small"
                title={draft.isChecklist ? 'Hide checkboxes' : 'Show checkboxes'}
                onClick={handleToggleChecklist}
              >
                <CheckSquare size={17} />
              </button>
              <button
                type="button"
                className="icon-btn small"
                title="Make a copy"
                onClick={async () => {
                  if (dirtyRef.current) await persistNow(latestDraftRef.current);
                  await onDuplicateNote(draft.id);
                  onClose();
                }}
              >
                <Copy size={17} />
              </button>
              <button
                type="button"
                className="icon-btn small"
                title="Delete note"
                onClick={async () => {
                  if (dirtyRef.current) await persistNow(latestDraftRef.current);
                  await onTrashNote(draft.id);
                  onClose();
                }}
              >
                <Trash2 size={17} />
              </button>

              {openPopover === 'color' && (
                <ColorPopover
                  selectedColor={draft.color}
                  theme={theme}
                  onSelect={(c) => updateDraft({ color: c }, true)}
                  onClose={() => setOpenPopover(null)}
                />
              )}

              {openPopover === 'label' && (
                <LabelPickerPopover
                  labels={labels}
                  selectedLabelIds={draft.labelIds}
                  onToggleLabel={(lid) => {
                    const next = draft.labelIds.includes(lid)
                      ? draft.labelIds.filter((id) => id !== lid)
                      : [...draft.labelIds, lid];
                    updateDraft({ labelIds: next }, true);
                  }}
                  onCreateLabel={async (name) => {
                    const created = await onCreateLabel(name);
                    if (created) {
                      updateDraft({ labelIds: [...draft.labelIds, created.id] }, true);
                    }
                  }}
                />
              )}
            </div>
          )}

          <button type="button" className="text-btn" onClick={handleClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
