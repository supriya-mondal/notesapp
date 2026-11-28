import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { isRichTextEmpty, sanitizeNoteHtml } from '../utils/richText';

const EMPTY_FORMAT_STATE = {
  h1: false,
  h2: false,
  bold: false,
  italic: false,
  underline: false,
};

const RichTextEditor = forwardRef(function RichTextEditor(
  {
    value,
    onChange,
    placeholder = 'Take a note...',
    disabled = false,
    autoFocus = false,
    minHeight = 68,
    onFormatStateChange,
  },
  ref
) {
  const editorRef = useRef(null);
  const focusedRef = useRef(false);
  const [empty, setEmpty] = useState(() => isRichTextEmpty(value));

  const readSelectionFormatState = () => {
    const el = editorRef.current;
    if (!el) return EMPTY_FORMAT_STATE;
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || !el.contains(sel.anchorNode)) {
      return EMPTY_FORMAT_STATE;
    }

    let node = sel.anchorNode;
    let blockTag = '';
    while (node && node !== el) {
      if (node.nodeType === Node.ELEMENT_NODE) {
        const tag = node.tagName.toUpperCase();
        if (tag === 'H1' || tag === 'H2' || tag === 'DIV' || tag === 'P') {
          blockTag = tag;
          break;
        }
      }
      node = node.parentNode;
    }

    const nextState = {
      h1: blockTag === 'H1',
      h2: blockTag === 'H2',
      bold: document.queryCommandState('bold'),
      italic: document.queryCommandState('italic'),
      underline: document.queryCommandState('underline'),
    };
    onFormatStateChange?.(nextState);
    return nextState;
  };

  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    const sanitized = sanitizeNoteHtml(value);
    if (!focusedRef.current && el.innerHTML !== sanitized) {
      el.innerHTML = sanitized;
      setEmpty(isRichTextEmpty(sanitized));
    }
  }, [value]);

  useEffect(() => {
    if (autoFocus && !disabled && editorRef.current) {
      editorRef.current.focus();
    }
  }, [autoFocus, disabled]);

  const emitChange = () => {
    const el = editorRef.current;
    if (!el) return;
    const sanitized = sanitizeNoteHtml(el.innerHTML);
    setEmpty(isRichTextEmpty(sanitized));
    onChange(sanitized);
    readSelectionFormatState();
  };

  useImperativeHandle(ref, () => ({
    applyCommand(cmd) {
      const el = editorRef.current;
      if (!el || disabled) return;
      el.focus();

      const current = readSelectionFormatState();
      if (cmd === 'h1') {
        document.execCommand('formatBlock', false, current.h1 ? 'DIV' : 'H1');
      } else if (cmd === 'h2') {
        document.execCommand('formatBlock', false, current.h2 ? 'DIV' : 'H2');
      } else if (cmd === 'bold') {
        document.execCommand('bold', false, null);
      } else if (cmd === 'italic') {
        document.execCommand('italic', false, null);
      } else if (cmd === 'underline') {
        document.execCommand('underline', false, null);
      } else if (cmd === 'clear') {
        document.execCommand('removeFormat', false, null);
        document.execCommand('formatBlock', false, 'DIV');
      }

      emitChange();
    },
    focus() {
      editorRef.current?.focus();
    },
  }));

  const handlePaste = (e) => {
    if (e.clipboardData?.files?.length) {
      return;
    }
    e.preventDefault();
    const html = e.clipboardData?.getData('text/html');
    const text = e.clipboardData?.getData('text/plain') || '';
    const clean = sanitizeNoteHtml(html || text);
    document.execCommand('insertHTML', false, clean);
    emitChange();
  };

  const handleKeyDown = (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.altKey) {
      const k = e.key.toLowerCase();
      if (k === 'b') {
        e.preventDefault();
        document.execCommand('bold', false, null);
        emitChange();
      } else if (k === 'i') {
        e.preventDefault();
        document.execCommand('italic', false, null);
        emitChange();
      } else if (k === 'u') {
        e.preventDefault();
        document.execCommand('underline', false, null);
        emitChange();
      }
    }
  };

  return (
    <div className="rich-editor-wrap" style={{ minHeight }}>
      {empty && <div className="rich-editor-placeholder">{placeholder}</div>}
      <div
        ref={editorRef}
        className="rich-editor note-rich-content"
        contentEditable={!disabled}
        suppressContentEditableWarning
        role="textbox"
        aria-multiline="true"
        style={{ minHeight }}
        onFocus={() => {
          focusedRef.current = true;
          readSelectionFormatState();
        }}
        onBlur={() => {
          focusedRef.current = false;
          emitChange();
          onFormatStateChange?.(EMPTY_FORMAT_STATE);
        }}
        onInput={emitChange}
        onKeyUp={readSelectionFormatState}
        onMouseUp={readSelectionFormatState}
        onKeyDown={handleKeyDown}
        onPaste={handlePaste}
      />
    </div>
  );
});

export default RichTextEditor;
