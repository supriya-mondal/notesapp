import React, { useState } from 'react';
import {
  Database,
  Eye,
  EyeOff,
  FolderOpen,
  KeyRound,
  Lock,
  Moon,
  Sun,
} from 'lucide-react';
import SlabLogo from './SlabLogo';

export default function AuthScreen({
  authState,
  theme,
  onToggleTheme,
  onSetupPassword,
  onUnlock,
  onRecoverWithKey,
  onReplaceDb,
  onPickCustomPath,
}) {
  const isSetup = authState?.status === 'needs_setup';
  const [mode, setMode] = useState('password');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [recoveryKey, setRecoveryKey] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleSetupSubmit = async (e) => {
    e.preventDefault();
    if (password.length < 4) {
      setError('Password must be at least 4 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    try {
      setBusy(true);
      setError('');
      await onSetupPassword(password);
    } catch (err) {
      setError(err.message || 'Could not save password.');
    } finally {
      setBusy(false);
    }
  };

  const handleUnlockSubmit = async (e) => {
    e.preventDefault();
    if (!password) {
      setError('Enter your password.');
      return;
    }
    try {
      setBusy(true);
      setError('');
      await onUnlock(password);
    } catch (err) {
      setError(err.message || 'Incorrect password.');
    } finally {
      setBusy(false);
    }
  };

  const handleRecoverSubmit = async (e) => {
    e.preventDefault();
    if (!recoveryKey.trim()) {
      setError('Enter your recovery key.');
      return;
    }
    if (password.length < 4) {
      setError('Password must be at least 4 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    try {
      setBusy(true);
      setError('');
      await onRecoverWithKey(recoveryKey.trim(), password);
    } catch (err) {
      setError(err.message || 'Invalid recovery key.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-screen">
      <button
        type="button"
        className="icon-btn auth-theme-btn"
        title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
        onClick={onToggleTheme}
      >
        {theme === 'dark' ? <Sun size={19} /> : <Moon size={19} />}
      </button>

      <div className="auth-card">
        <div className="auth-brand">
          <SlabLogo size={44} />
          <div>
            <h1 className="auth-title">SlabNotes</h1>
            <div className="auth-subtitle">
              {isSetup
                ? 'Create a password'
                : mode === 'recover'
                  ? 'Reset your password'
                  : 'Enter your password'}
            </div>
          </div>
        </div>

        {isSetup && authState?.noteCount > 0 && (
          <div className="auth-notice">
            Existing notes will be protected with this password.
          </div>
        )}

        {isSetup ? (
          <form className="auth-form" onSubmit={handleSetupSubmit}>
            <div className="auth-field">
              <label>Password</label>
              <div className="auth-input-wrap">
                <input
                  type={showPwd ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 4 characters"
                  autoFocus
                />
                <button
                  type="button"
                  className="icon-btn small"
                  onClick={() => setShowPwd((s) => !s)}
                  tabIndex={-1}
                >
                  {showPwd ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <div className="auth-field">
              <label>Confirm password</label>
              <div className="auth-input-wrap">
                <input
                  type={showPwd ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Confirm password"
                />
              </div>
            </div>

            {error && <div className="auth-error">{error}</div>}

            <button type="submit" className="primary-btn auth-submit" disabled={busy}>
              <Lock size={15} />
              <span>{busy ? 'Saving...' : 'Set Password'}</span>
            </button>
          </form>
        ) : mode === 'password' ? (
          <form className="auth-form" onSubmit={handleUnlockSubmit}>
            <div className="auth-field">
              <label>Password</label>
              <div className="auth-input-wrap">
                <input
                  type={showPwd ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password"
                  autoFocus
                />
                <button
                  type="button"
                  className="icon-btn small"
                  onClick={() => setShowPwd((s) => !s)}
                  tabIndex={-1}
                >
                  {showPwd ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {error && <div className="auth-error">{error}</div>}

            <button type="submit" className="primary-btn auth-submit" disabled={busy}>
              <Lock size={15} />
              <span>{busy ? 'Unlocking...' : 'Unlock'}</span>
            </button>

            <button
              type="button"
              className="text-btn auth-link-btn"
              onClick={() => {
                setMode('recover');
                setPassword('');
                setConfirmPassword('');
                setError('');
              }}
            >
              Forgot password?
            </button>
          </form>
        ) : (
          <form className="auth-form" onSubmit={handleRecoverSubmit}>
            <div className="auth-field">
              <label>Recovery key</label>
              <div className="auth-input-wrap">
                <input
                  type="text"
                  value={recoveryKey}
                  onChange={(e) => setRecoveryKey(e.target.value)}
                  placeholder="SLAB-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX"
                  style={{ fontFamily: 'Consolas, monospace', fontSize: 13 }}
                  autoFocus
                />
              </div>
            </div>

            <div className="auth-field">
              <label>New password</label>
              <div className="auth-input-wrap">
                <input
                  type={showPwd ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 4 characters"
                />
                <button
                  type="button"
                  className="icon-btn small"
                  onClick={() => setShowPwd((s) => !s)}
                  tabIndex={-1}
                >
                  {showPwd ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <div className="auth-field">
              <label>Confirm password</label>
              <div className="auth-input-wrap">
                <input
                  type={showPwd ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Confirm password"
                />
              </div>
            </div>

            {error && <div className="auth-error">{error}</div>}

            <button type="submit" className="primary-btn auth-submit" disabled={busy}>
              <KeyRound size={15} />
              <span>{busy ? 'Resetting...' : 'Reset Password'}</span>
            </button>

            <button
              type="button"
              className="text-btn auth-link-btn"
              onClick={() => {
                setMode('password');
                setError('');
              }}
            >
              Back to login
            </button>
          </form>
        )}

        <div className="auth-db-footer">
          <button type="button" className="secondary-btn" onClick={onReplaceDb}>
            <Database size={14} />
            Replace Data
          </button>
          <button type="button" className="secondary-btn" onClick={onPickCustomPath}>
            <FolderOpen size={14} />
            Open File
          </button>
        </div>
      </div>
    </div>
  );
}
