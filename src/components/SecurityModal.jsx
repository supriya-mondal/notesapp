import React, { useState } from 'react';
import { KeyRound, Lock, Shield, X } from 'lucide-react';

export default function SecurityModal({
  onChangePassword,
  onRegenerateRecoveryKey,
  onLockNow,
  onClose,
}) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [regenPassword, setRegenPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleChangeSubmit = async (e) => {
    e.preventDefault();
    if (newPassword.length < 4) {
      setError('Password must be at least 4 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    try {
      setBusy(true);
      setError('');
      await onChangePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      onClose();
    } catch (err) {
      setError(err.message || 'Could not change password.');
    } finally {
      setBusy(false);
    }
  };

  const handleRegenSubmit = async (e) => {
    e.preventDefault();
    if (!regenPassword) {
      setError('Enter your current password.');
      return;
    }
    try {
      setBusy(true);
      setError('');
      await onRegenerateRecoveryKey(regenPassword);
      setRegenPassword('');
      onClose();
    } catch (err) {
      setError(err.message || 'Could not generate recovery key.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="dialog-card">
        <div className="dialog-header">
          <h2 className="dialog-title">
            <Shield size={18} />
            Security
          </h2>
          <button type="button" className="icon-btn small" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="dialog-body">
          {error && <div className="auth-error">{error}</div>}

          <form className="security-section" onSubmit={handleChangeSubmit}>
            <div className="security-section-title">Change Password</div>
            <input
              type="password"
              className="security-input"
              placeholder="Current password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
            <input
              type="password"
              className="security-input"
              placeholder="New password (min 4 characters)"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
            <input
              type="password"
              className="security-input"
              placeholder="Confirm new password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 2 }}>
              <button type="submit" className="primary-btn" disabled={busy}>
                Update
              </button>
            </div>
          </form>

          <form className="security-section" onSubmit={handleRegenSubmit}>
            <div className="security-section-title">Recovery Key</div>
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
              Generate a new recovery key.
            </div>
            <div className="security-inline-row">
              <input
                type="password"
                className="security-input"
                style={{ flex: 1 }}
                placeholder="Current password"
                value={regenPassword}
                onChange={(e) => setRegenPassword(e.target.value)}
              />
              <button type="submit" className="secondary-btn" disabled={busy}>
                <KeyRound size={14} />
                Generate
              </button>
            </div>
          </form>
        </div>

        <div className="dialog-footer dialog-footer-split">
          <button
            type="button"
            className="secondary-btn"
            onClick={async () => {
              await onLockNow();
              onClose();
            }}
          >
            <Lock size={14} />
            Lock App
          </button>
          <button type="button" className="text-btn" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
