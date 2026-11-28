import React from 'react';
import { Bold, Italic, RemoveFormatting, Underline } from 'lucide-react';

export default function FormattingBar({ formatState, onCommand }) {
  const preventFocusLoss = (e) => e.preventDefault();

  return (
    <div className="formatting-bar" role="toolbar" aria-label="Text formatting">
      <button
        type="button"
        className={`fmt-btn fmt-heading-btn ${formatState.h1 ? 'active' : ''}`}
        title="Heading 1"
        onMouseDown={preventFocusLoss}
        onClick={() => onCommand('h1')}
      >
        H1
      </button>
      <button
        type="button"
        className={`fmt-btn fmt-heading-btn ${formatState.h2 ? 'active' : ''}`}
        title="Heading 2"
        onMouseDown={preventFocusLoss}
        onClick={() => onCommand('h2')}
      >
        H2
      </button>
      <div className="fmt-divider" />
      <button
        type="button"
        className={`fmt-btn ${formatState.bold ? 'active' : ''}`}
        title="Bold (Ctrl+B)"
        onMouseDown={preventFocusLoss}
        onClick={() => onCommand('bold')}
      >
        <Bold size={15} />
      </button>
      <button
        type="button"
        className={`fmt-btn ${formatState.italic ? 'active' : ''}`}
        title="Italic (Ctrl+I)"
        onMouseDown={preventFocusLoss}
        onClick={() => onCommand('italic')}
      >
        <Italic size={15} />
      </button>
      <button
        type="button"
        className={`fmt-btn ${formatState.underline ? 'active' : ''}`}
        title="Underline (Ctrl+U)"
        onMouseDown={preventFocusLoss}
        onClick={() => onCommand('underline')}
      >
        <Underline size={15} />
      </button>
      <div className="fmt-divider" />
      <button
        type="button"
        className="fmt-btn"
        title="Clear formatting"
        onMouseDown={preventFocusLoss}
        onClick={() => onCommand('clear')}
      >
        <RemoveFormatting size={15} />
      </button>
    </div>
  );
}
