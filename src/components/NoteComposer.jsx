import React, { useEffect, useRef, useState } from 'react';
import {
  Archive,
  CheckSquare,
  Image as ImageIcon,
  Palette,
  Pin,
  Tag,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import { getNoteColorStyle } from '../constants/colors';
import { fileToImagePayload, makeTempId } from '../utils/fileHelpers';
import { htmlToPlainText, isRichTextEmpty, plainLinesToHtml } from '../utils/richText';
import ColorPopover from './ColorPopover';
import LabelPickerPopover from './LabelPickerPopover';
import ChecklistEditor from './ChecklistEditor';
import RichTextEditor from './RichTextEditor';
import FormattingBar from './FormattingBar';

const EMPTY_FMT = { h1: false, h2: false, bold: false, italic: false, underline: false };

export default function NoteComposer({
  theme,
  labels,
  defaultLabelId,
  onSaveNote,
  onCreateLabel,
  onPickImages,
}) {
  const [expanded, setExpanded] = useState(false);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [isChecklist, setIsChecklist] = useState(false);
  const [checklistItems, setChecklistItems] = useState([]);
  const [color, setColor] = useState('default');
  const [pinned, setPinned] = useState(false);
  const [labelIds, setLabelIds] = useState(defaultLabelId ? [defaultLabelId] : []);
  const [newImages, setNewImages] = useState([]);
  const [openPopover, setOpenPopover] = useState(null);
  const [showFormatting, setShowFormatting] = useState(false);
  const [formatState, setFormatState] = useState(EMPTY_FMT);

  const containerRef = useRef(null);
  const editorRef = useRef(null);

  useEffect(() => {
    if (!expanded) {
      setLabelIds(defaultLabelId ? [defaultLabelId] : []);
    }
  }, [defaultLabelId, expanded]);

  const resetForm = () => {
    setTitle('');
    setContent('');
    setIsChecklist(false);
    setChecklistItems([]);
    setColor('default');
    setPinned(false);
    setLabelIds(defaultLabelId ? [defaultLabelId] : []);
    setNewImages([]);
    setOpenPopover(null);
    setShowFormatting(false);
    setFormatState(EMPTY_FMT);
    setExpanded(false);
  };

  const hasContent = () => {
    if (title.trim() || !isRichTextEmpty(content) || newImages.length > 0) return true;
    if (isChecklist && checklistItems.some((i) => i.text.trim() !== '')) return true;
    return false;
  };

  const handleCommit = async (archived = false) => {
    if (!hasContent()) {
      resetForm();
      return;
    }
    const cleanChecklist = isChecklist
      ? checklistItems
          .filter((i) => i.text.trim() !== '' || checklistItems.length === 1)
          .map((item, idx) => ({ ...item, position: idx }))
      : [];

    await onSaveNote({
      title: title.trim(),
      content,
      isChecklist,
      checklistItems: cleanChecklist,
      color,
      pinned: archived ? false : pinned,
      archived,
      labelIds,
      newImages,
    });
    resetForm();
  };

  useEffect(() => {
    if (!expanded) return;
    const onDocMouseDown = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        handleCommit(false);
      }
    };
    document.addEventListener('mousedown', onDocMouseDown);
    return () => document.removeEventListener('mousedown', onDocMouseDown);
  });

  const handleToggleChecklistMode = () => {
    if (!isChecklist) {
      const plain = htmlToPlainText(content);
      const lines = plain ? plain.split(/\r?\n/) : [''];
      setChecklistItems(lines.map((t) => ({ id: makeTempId(), text: t, checked: false })));
      setContent('');
      setShowFormatting(false);
      setIsChecklist(true);
    } else {
      setContent(plainLinesToHtml(checklistItems.map((i) => i.text)));
      setChecklistItems([]);
      setIsChecklist(false);
    }
  };

  const handleAttachImages = async () => {
    const picked = await onPickImages();
    if (picked?.length) {
      setExpanded(true);
      setNewImages((prev) => [
        ...prev,
        ...picked.map((img) => ({ ...img, id: makeTempId() })),
      ]);
    }
  };

  const handlePasteOrDropFiles = async (fileList) => {
    const imageFiles = Array.from(fileList || []).filter((f) => f.type.startsWith('image/'));
    if (imageFiles.length === 0) return;
    const payloads = await Promise.all(imageFiles.map(fileToImagePayload));
    setExpanded(true);
    setNewImages((prev) => [
      ...prev,
      ...payloads.map((img) => ({ ...img, id: makeTempId() })),
    ]);
  };

  const colorStyle = getNoteColorStyle(color, theme);

  return (
    <div
      className="composer-wrap"
      ref={containerRef}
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
      {!expanded ? (
        <div
          className="composer-collapsed"
          onClick={() => setExpanded(true)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setExpanded(true);
            }
          }}
        >
          <span className="composer-placeholder">Take a note...</span>
          <div className="toolbar-actions" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="icon-btn"
              title="New list"
              onClick={() => {
                setIsChecklist(true);
                setChecklistItems([{ id: makeTempId(), text: '', checked: false }]);
                setExpanded(true);
              }}
            >
              <CheckSquare size={19} />
            </button>
            <button
              type="button"
              className="icon-btn"
              title="New note with image"
              onClick={handleAttachImages}
            >
              <ImageIcon size={19} />
            </button>
          </div>
        </div>
      ) : (
        <div className="composer-expanded" style={colorStyle}>
          {newImages.length > 0 && (
            <div className="editor-images-grid">
              {newImages.map((img) => (
                <div key={img.id} className="editor-image-box">
                  <img
                    src={`data:${img.mimeType};base64,${img.base64Data}`}
                    alt={img.filename || 'Attachment'}
                  />
                  <button
                    type="button"
                    className="editor-image-remove"
                    title="Remove image"
                    onClick={() => setNewImages((prev) => prev.filter((x) => x.id !== img.id))}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="composer-header-row">
            <input
              type="text"
              className="note-title-input"
              placeholder="Title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
            <button
              type="button"
              className={`icon-btn ${pinned ? 'active' : ''}`}
              title={pinned ? 'Unpin note' : 'Pin note'}
              onClick={() => setPinned((p) => !p)}
            >
              <Pin size={18} fill={pinned ? 'currentColor' : 'none'} />
            </button>
          </div>

          {isChecklist ? (
            <ChecklistEditor items={checklistItems} onChange={setChecklistItems} />
          ) : (
            <RichTextEditor
              ref={editorRef}
              value={content}
              onChange={setContent}
              placeholder="Take a note..."
              autoFocus
              minHeight={68}
              onFormatStateChange={setFormatState}
            />
          )}

          {labelIds.length > 0 && (
            <div className="note-labels-row">
              {labelIds.map((lid) => {
                const lbl = labels.find((l) => l.id === lid);
                if (!lbl) return null;
                return (
                  <span key={lid} className="label-chip">
                    {lbl.name}
                    <X
                      size={12}
                      onClick={() => setLabelIds((prev) => prev.filter((id) => id !== lid))}
                    />
                  </span>
                );
              })}
            </div>
          )}

          {!isChecklist && showFormatting && (
            <FormattingBar
              formatState={formatState}
              onCommand={(cmd) => editorRef.current?.applyCommand(cmd)}
            />
          )}

          <div className="composer-footer">
            <div className="toolbar-actions">
              {!isChecklist && (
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
                onClick={handleAttachImages}
              >
                <ImageIcon size={17} />
              </button>
              <button
                type="button"
                className="icon-btn small"
                title="Add label"
                onClick={() => setOpenPopover((p) => (p === 'label' ? null : 'label'))}
              >
                <Tag size={17} />
              </button>
              <button
                type="button"
                className="icon-btn small"
                title={isChecklist ? 'Hide checkboxes' : 'Show checkboxes'}
                onClick={handleToggleChecklistMode}
              >
                <CheckSquare size={17} />
              </button>
              <button
                type="button"
                className="icon-btn small"
                title="Archive"
                onClick={() => handleCommit(true)}
              >
                <Archive size={17} />
              </button>

              {openPopover === 'color' && (
                <ColorPopover
                  selectedColor={color}
                  theme={theme}
                  onSelect={setColor}
                  onClose={() => setOpenPopover(null)}
                />
              )}

              {openPopover === 'label' && (
                <LabelPickerPopover
                  labels={labels}
                  selectedLabelIds={labelIds}
                  onToggleLabel={(lid) =>
                    setLabelIds((prev) =>
                      prev.includes(lid) ? prev.filter((id) => id !== lid) : [...prev, lid]
                    )
                  }
                  onCreateLabel={async (name) => {
                    const created = await onCreateLabel(name);
                    if (created) setLabelIds((prev) => [...prev, created.id]);
                  }}
                />
              )}
            </div>

            <button type="button" className="text-btn" onClick={() => handleCommit(false)}>
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
