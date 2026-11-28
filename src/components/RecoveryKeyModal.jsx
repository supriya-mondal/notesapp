import React, { useState } from 'react';
import { Check, Copy, Download, KeyRound } from 'lucide-react';

export default function RecoveryKeyModal({ recoveryKey, title, onClose }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(recoveryKey);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadTxt = () => {
    const content = [
      'SlabNotes Recovery Key',
      '======================',
      '',
      recoveryKey,
      '',
      'Save this key somewhere safe. You will need it if you forget your password.',
    ].join('\r\n');
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'slabnotes-recovery-key.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="modal-backdrop">
      <div className="dialog-card">
        <div className="dialog-header">
          <h2 className="dialog-title">
            <KeyRound size={18} />
            {title || 'Recovery Key'}
          </h2>
        </div>

        <div className="dialog-body">
          <div className="auth-notice">
            Save this key somewhere safe. You will need it if you forget your password.
          </div>

          <div className="recovery-key-box">{recoveryKey}</div>

          <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
            <button type="button" className="secondary-btn" onClick={handleCopy}>
              {copied ? <Check size={15} /> : <Copy size={15} />}
              {copied ? 'Copied' : 'Copy'}
            </button>
            <button type="button" className="secondary-btn" onClick={handleDownloadTxt}>
              <Download size={15} />
              Save .txt
            </button>
          </div>
        </div>

        <div className="dialog-footer">
          <button type="button" className="primary-btn" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
