import React from 'react';
import {
  Database,
  Download,
  FolderOpen,
  FolderSync,
  RotateCcw,
  Upload,
  X,
} from 'lucide-react';

export default function DatabaseModal({
  settings,
  onRevealInExplorer,
  onReplaceDb,
  onExportDb,
  onPickCustomPath,
  onResetDefaultPath,
  onClose,
}) {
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
            <Database size={18} />
            Data Settings
          </h2>
          <button type="button" className="icon-btn small" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="dialog-body">
          <div className="db-actions-grid">
            <button type="button" className="db-action-card" onClick={onReplaceDb}>
              <div className="db-action-title">
                <Upload size={16} />
                Replace Data
              </div>
              <div className="db-action-desc">Load notes from another file</div>
            </button>

            <button type="button" className="db-action-card" onClick={onExportDb}>
              <div className="db-action-title">
                <Download size={16} />
                Export Backup
              </div>
              <div className="db-action-desc">Save a backup copy</div>
            </button>

            <button type="button" className="db-action-card" onClick={onRevealInExplorer}>
              <div className="db-action-title">
                <FolderOpen size={16} />
                Open Folder
              </div>
              <div className="db-action-desc">Show file in Explorer</div>
            </button>

            <button type="button" className="db-action-card" onClick={onPickCustomPath}>
              <div className="db-action-title">
                <FolderSync size={16} />
                Change Location
              </div>
              <div className="db-action-desc">Use a file in another folder</div>
            </button>

            {settings?.customDbPath && (
              <button
                type="button"
                className="db-action-card db-action-card-full"
                onClick={onResetDefaultPath}
              >
                <div className="db-action-title">
                  <RotateCcw size={16} />
                  Reset Location
                </div>
                <div className="db-action-desc">Switch back to default location</div>
              </button>
            )}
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
