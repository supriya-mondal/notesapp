import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Archive, Lightbulb, Tag, Trash2, X } from 'lucide-react';
import Header from './components/Header';
import Sidebar from './components/Sidebar';
import NoteComposer from './components/NoteComposer';
import NoteCard from './components/NoteCard';
import NoteModal from './components/NoteModal';
import LabelModal from './components/LabelModal';
import DatabaseModal from './components/DatabaseModal';
import AuthScreen from './components/AuthScreen';
import RecoveryKeyModal from './components/RecoveryKeyModal';
import SecurityModal from './components/SecurityModal';
import { htmlToPlainText } from './utils/richText';

export default function App() {
  const [authState, setAuthState] = useState(null);
  const [notes, setNotes] = useState([]);
  const [labels, setLabels] = useState([]);
  const [dbInfo, setDbInfo] = useState(null);
  const [settings, setSettings] = useState({ theme: 'light', viewMode: 'grid', customDbPath: null });
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [activeView, setActiveView] = useState({ type: 'notes' });
  const [searchQuery, setSearchQuery] = useState('');
  const [filters, setFilters] = useState({
    onlyChecklists: false,
    onlyImages: false,
    color: null,
    labelId: null,
  });
  const [editingNoteId, setEditingNoteId] = useState(null);
  const [labelModalOpen, setLabelModalOpen] = useState(false);
  const [dbModalOpen, setDbModalOpen] = useState(false);
  const [securityModalOpen, setSecurityModalOpen] = useState(false);
  const [pendingRecoveryKey, setPendingRecoveryKey] = useState(null);
  const [toast, setToast] = useState(null);

  const showToast = useCallback((message, undoAction = null) => {
    setToast({ id: Date.now(), message, undoAction });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(t);
  }, [toast]);

  const applyPayload = useCallback((payload) => {
    if (!payload) return;
    if (payload.authState) setAuthState(payload.authState);
    if (Array.isArray(payload.notes)) setNotes(payload.notes);
    if (Array.isArray(payload.labels)) setLabels(payload.labels);
    if (payload.dbInfo) setDbInfo(payload.dbInfo);
    if (payload.settings) setSettings(payload.settings);
  }, []);

  const clearUnlockedMemory = useCallback(() => {
    setNotes([]);
    setLabels([]);
    setEditingNoteId(null);
    setLabelModalOpen(false);
    setDbModalOpen(false);
    setSecurityModalOpen(false);
  }, []);

  const bootstrapApp = useCallback(async () => {
    const [currentAuth, currentSettings] = await Promise.all([
      window.slabApi.getAuthState(),
      window.slabApi.getSettings(),
    ]);
    setAuthState(currentAuth);
    if (currentSettings) {
      setSettings(currentSettings);
    }
    if (currentAuth?.status === 'unlocked') {
      const data = await window.slabApi.getAllData();
      applyPayload(data);
    } else {
      const info = await window.slabApi.getDbInfo();
      setDbInfo(info);
      clearUnlockedMemory();
    }
  }, [applyPayload, clearUnlockedMemory]);

  useEffect(() => {
    bootstrapApp();
  }, [bootstrapApp]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.theme === 'dark' ? 'dark' : 'light');
  }, [settings.theme]);

  useEffect(() => {
    const unsubscribe = window.slabApi.onExternalDbChange((payload) => {
      if (payload.authState && payload.authState.status !== 'unlocked') {
        setAuthState(payload.authState);
        setDbInfo(payload.dbInfo || null);
        clearUnlockedMemory();
        showToast('Data changed — please unlock');
        return;
      }
      applyPayload(payload);
      setEditingNoteId(null);
      showToast('Notes updated');
    });
    return unsubscribe;
  }, [applyPayload, clearUnlockedMemory, showToast]);

  const handleLockApp = useCallback(async () => {
    const nextAuth = await window.slabApi.lockApp();
    setAuthState(nextAuth);
    clearUnlockedMemory();
  }, [clearUnlockedMemory]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'l' && authState?.status === 'unlocked') {
        e.preventDefault();
        handleLockApp();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [authState?.status, handleLockApp]);

  const refreshDbInfo = async () => {
    const info = await window.slabApi.getDbInfo();
    setDbInfo(info);
  };

  const upsertNoteInState = (updatedNote) => {
    if (!updatedNote) return;
    setNotes((prev) => {
      const exists = prev.some((n) => n.id === updatedNote.id);
      const next = exists
        ? prev.map((n) => (n.id === updatedNote.id ? updatedNote : n))
        : [updatedNote, ...prev];
      return [...next].sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        if (a.position !== b.position) return b.position - a.position;
        return b.updatedAt.localeCompare(a.updatedAt);
      });
    });
  };

  const handleSetupPassword = async (password) => {
    const res = await window.slabApi.setupPassword(password);
    applyPayload(res);
    if (res.recoveryKey) {
      setPendingRecoveryKey({
        key: res.recoveryKey,
        title: 'Recovery Key',
      });
    }
  };

  const handleUnlock = async (password) => {
    const res = await window.slabApi.unlockWithPassword(password);
    applyPayload(res);
  };

  const handleRecoverWithKey = async (recoveryKey, newPassword) => {
    const res = await window.slabApi.resetPasswordWithRecoveryKey(recoveryKey, newPassword);
    applyPayload(res);
    if (res.recoveryKey) {
      setPendingRecoveryKey({
        key: res.recoveryKey,
        title: 'New Recovery Key',
      });
    }
    showToast('Password reset');
  };

  const handleChangePassword = async (currentPassword, newPassword) => {
    await window.slabApi.changePassword(currentPassword, newPassword);
    showToast('Password updated');
  };

  const handleRegenerateRecoveryKey = async (currentPassword) => {
    const res = await window.slabApi.regenerateRecoveryKey(currentPassword);
    if (res?.recoveryKey) {
      setPendingRecoveryKey({
        key: res.recoveryKey,
        title: 'New Recovery Key',
      });
    }
  };

  const handleSaveNote = async (noteInput) => {
    const saved = await window.slabApi.saveNote(noteInput);
    upsertNoteInState(saved);
    refreshDbInfo();
    return saved;
  };

  const handlePatchNote = async (id, patch) => {
    const prev = notes.find((n) => n.id === id);
    const updated = await window.slabApi.patchNote(id, patch);
    upsertNoteInState(updated);
    refreshDbInfo();

    if ('archived' in patch && prev) {
      showToast(
        patch.archived ? 'Note archived' : 'Note unarchived',
        async () => {
          const reverted = await window.slabApi.patchNote(id, {
            archived: prev.archived,
            pinned: prev.pinned,
          });
          upsertNoteInState(reverted);
          refreshDbInfo();
        }
      );
    }
    return updated;
  };

  const handleToggleChecklistItem = async (noteId, itemId, checked) => {
    const updated = await window.slabApi.toggleChecklistItem(noteId, itemId, checked);
    upsertNoteInState(updated);
  };

  const handleDuplicateNote = async (id) => {
    const copy = await window.slabApi.duplicateNote(id);
    upsertNoteInState(copy);
    refreshDbInfo();
    showToast('Note copied');
  };

  const handleTrashNote = async (id) => {
    const updated = await window.slabApi.trashNote(id);
    upsertNoteInState(updated);
    refreshDbInfo();
    showToast('Moved to trash', async () => {
      const restored = await window.slabApi.restoreNote(id);
      upsertNoteInState(restored);
      refreshDbInfo();
    });
  };

  const handleRestoreNote = async (id) => {
    const restored = await window.slabApi.restoreNote(id);
    upsertNoteInState(restored);
    refreshDbInfo();
    showToast('Note restored');
  };

  const handleDeleteForever = async (id) => {
    const deleted = await window.slabApi.deleteNoteForever(id);
    if (deleted) {
      setNotes((prev) => prev.filter((n) => n.id !== id));
      refreshDbInfo();
      showToast('Note deleted');
    }
  };

  const handleEmptyTrash = async () => {
    await window.slabApi.emptyTrash();
    setNotes((prev) => prev.filter((n) => !n.trashed));
    refreshDbInfo();
    showToast('Trash emptied');
  };

  const handleAddNoteImage = async (noteId, imagePayload) => {
    const updated = await window.slabApi.addNoteImage(noteId, imagePayload);
    upsertNoteInState(updated);
    refreshDbInfo();
  };

  const handlePickAndAddImageToNote = async (noteId) => {
    const picked = await window.slabApi.pickImages();
    if (!picked?.length) return;
    for (const img of picked) {
      await handleAddNoteImage(noteId, img);
    }
  };

  const handleDeleteNoteImage = async (imageId) => {
    const updated = await window.slabApi.deleteNoteImage(imageId);
    upsertNoteInState(updated);
    refreshDbInfo();
  };

  const handleCreateLabel = async (name) => {
    const created = await window.slabApi.createLabel(name);
    setLabels((prev) => {
      if (prev.some((l) => l.id === created.id)) return prev;
      return [...prev, created].sort((a, b) => a.name.localeCompare(b.name));
    });
    refreshDbInfo();
    return created;
  };

  const handleRenameLabel = async (id, name) => {
    const updated = await window.slabApi.renameLabel(id, name);
    if (updated) {
      setLabels((prev) =>
        prev.map((l) => (l.id === id ? updated : l)).sort((a, b) => a.name.localeCompare(b.name))
      );
    }
  };

  const handleDeleteLabel = async (id) => {
    await window.slabApi.deleteLabel(id);
    setLabels((prev) => prev.filter((l) => l.id !== id));
    setNotes((prev) =>
      prev.map((n) => ({ ...n, labelIds: n.labelIds.filter((lid) => lid !== id) }))
    );
    if (activeView.type === 'label' && activeView.labelId === id) {
      setActiveView({ type: 'notes' });
    }
    refreshDbInfo();
  };

  const handleSetNoteLabels = async (noteId, labelIds) => {
    const updated = await window.slabApi.setNoteLabels(noteId, labelIds);
    upsertNoteInState(updated);
  };

  const handleToggleTheme = async () => {
    const nextTheme = settings.theme === 'dark' ? 'light' : 'dark';
    const updated = await window.slabApi.updateSettings({ theme: nextTheme });
    setSettings(updated);
  };

  const handleToggleViewMode = async () => {
    const nextMode = settings.viewMode === 'grid' ? 'list' : 'grid';
    const updated = await window.slabApi.updateSettings({ viewMode: nextMode });
    setSettings(updated);
  };

  const handleRefreshFromDisk = async () => {
    await bootstrapApp();
    showToast('Refreshed');
  };

  const handleReplaceDb = async () => {
    try {
      const res = await window.slabApi.pickAndReplaceDb();
      if (res.canceled) return;
      if (res.authState?.status !== 'unlocked') {
        setAuthState(res.authState);
        setDbInfo(res.dbInfo || null);
        clearUnlockedMemory();
        showToast(
          res.authState?.status === 'needs_setup'
            ? 'Set a password to continue'
            : 'Data replaced — please unlock'
        );
        return;
      }
      applyPayload(res);
      setEditingNoteId(null);
      setDbModalOpen(false);
      showToast('Data replaced');
    } catch (err) {
      showToast(err.message || 'Could not replace data');
    }
  };

  const handleExportDb = async () => {
    try {
      const res = await window.slabApi.pickAndExportDb();
      if (res.canceled) return;
      showToast('Backup saved');
    } catch (err) {
      showToast(err.message || 'Backup failed');
    }
  };

  const handlePickCustomPath = async () => {
    try {
      const res = await window.slabApi.pickCustomDbPath();
      if (res.canceled) return;
      if (res.settings) setSettings(res.settings);
      if (res.authState?.status !== 'unlocked') {
        setAuthState(res.authState);
        setDbInfo(res.dbInfo || null);
        clearUnlockedMemory();
        showToast('Enter password to unlock');
        return;
      }
      applyPayload(res);
      setEditingNoteId(null);
      showToast('Location updated');
    } catch (err) {
      showToast(err.message || 'Could not open file');
    }
  };

  const handleResetDefaultPath = async () => {
    const res = await window.slabApi.resetDefaultDbPath();
    if (res.settings) setSettings(res.settings);
    if (res.authState?.status !== 'unlocked') {
      setAuthState(res.authState);
      setDbInfo(res.dbInfo || null);
      clearUnlockedMemory();
      return;
    }
    applyPayload(res);
    setEditingNoteId(null);
    showToast('Restored default location');
  };

  const viewTitle = useMemo(() => {
    if (activeView.type === 'archive') return 'Archive';
    if (activeView.type === 'trash') return 'Trash';
    if (activeView.type === 'label') {
      return labels.find((l) => l.id === activeView.labelId)?.name || 'Label';
    }
    return 'SlabNotes';
  }, [activeView, labels]);

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const labelMap = new Map(labels.map((l) => [l.id, l.name.toLowerCase()]));

    return notes.filter((note) => {
      if (activeView.type === 'trash') {
        if (!note.trashed) return false;
      } else {
        if (note.trashed) return false;
        if (activeView.type === 'archive' && !note.archived) return false;
        if (activeView.type === 'notes' && note.archived) return false;
        if (activeView.type === 'label') {
          if (!note.labelIds.includes(activeView.labelId)) return false;
        }
      }

      if (filters.onlyChecklists && !note.isChecklist) return false;
      if (filters.onlyImages && note.images.length === 0) return false;
      if (filters.color && note.color !== filters.color) return false;
      if (filters.labelId && !note.labelIds.includes(filters.labelId)) return false;

      if (q) {
        const inTitle = note.title.toLowerCase().includes(q);
        const inContent = htmlToPlainText(note.content).toLowerCase().includes(q);
        const inChecklist = note.checklistItems.some((item) =>
          item.text.toLowerCase().includes(q)
        );
        const inLabels = note.labelIds.some((lid) => (labelMap.get(lid) || '').includes(q));
        if (!inTitle && !inContent && !inChecklist && !inLabels) return false;
      }

      return true;
    });
  }, [notes, labels, activeView, filters, searchQuery]);

  const pinnedNotes = useMemo(
    () => (activeView.type === 'notes' ? filteredNotes.filter((n) => n.pinned) : []),
    [filteredNotes, activeView.type]
  );

  const otherNotes = useMemo(
    () => (activeView.type === 'notes' ? filteredNotes.filter((n) => !n.pinned) : filteredNotes),
    [filteredNotes, activeView.type]
  );

  const editingNote = useMemo(
    () => notes.find((n) => n.id === editingNoteId) || null,
    [notes, editingNoteId]
  );

  const isListMode = settings.viewMode === 'list';

  const renderCard = (note) => (
    <NoteCard
      key={note.id}
      note={note}
      labels={labels}
      theme={settings.theme}
      onOpenNote={(n) => setEditingNoteId(n.id)}
      onPatchNote={handlePatchNote}
      onToggleChecklistItem={handleToggleChecklistItem}
      onSetNoteLabels={handleSetNoteLabels}
      onCreateLabel={handleCreateLabel}
      onAddImage={handlePickAndAddImageToNote}
      onDuplicateNote={handleDuplicateNote}
      onTrashNote={handleTrashNote}
      onRestoreNote={handleRestoreNote}
      onDeleteForever={handleDeleteForever}
      onClickLabel={(labelId) => setActiveView({ type: 'label', labelId })}
    />
  );

  if (!authState) {
    return <div className="auth-screen" />;
  }

  return (
    <>
      {authState.status !== 'unlocked' ? (
        <AuthScreen
          authState={authState}
          theme={settings.theme}
          onToggleTheme={handleToggleTheme}
          onSetupPassword={handleSetupPassword}
          onUnlock={handleUnlock}
          onRecoverWithKey={handleRecoverWithKey}
          onReplaceDb={handleReplaceDb}
          onPickCustomPath={handlePickCustomPath}
        />
      ) : (
        <div className="app-shell">
          <Header
            viewTitle={viewTitle}
            sidebarCollapsed={sidebarCollapsed}
            onToggleSidebar={() => setSidebarCollapsed((c) => !c)}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            filters={filters}
            onFiltersChange={setFilters}
            labels={labels}
            viewMode={settings.viewMode}
            onToggleViewMode={handleToggleViewMode}
            theme={settings.theme}
            onToggleTheme={handleToggleTheme}
            onRefreshFromDisk={handleRefreshFromDisk}
            onOpenSecurityModal={() => setSecurityModalOpen(true)}
            onLockApp={handleLockApp}
            onOpenDbModal={() => setDbModalOpen(true)}
            dbInfo={dbInfo}
          />

          <div className="app-body">
            <Sidebar
              collapsed={sidebarCollapsed}
              activeView={activeView}
              onSelectView={setActiveView}
              labels={labels}
              onOpenLabelModal={() => setLabelModalOpen(true)}
            />

            <main className="main-content">
              {(activeView.type === 'notes' || activeView.type === 'label') && (
                <NoteComposer
                  theme={settings.theme}
                  labels={labels}
                  defaultLabelId={activeView.type === 'label' ? activeView.labelId : null}
                  onSaveNote={handleSaveNote}
                  onCreateLabel={handleCreateLabel}
                  onPickImages={() => window.slabApi.pickImages()}
                />
              )}

              {activeView.type === 'trash' && (
                <div className="view-banner">
                  <span>Notes in trash</span>
                  {filteredNotes.length > 0 && (
                    <button
                      type="button"
                      className="text-btn"
                      style={{ color: 'var(--accent-blue)' }}
                      onClick={handleEmptyTrash}
                    >
                      Empty trash
                    </button>
                  )}
                </div>
              )}

              {pinnedNotes.length > 0 && (
                <section className={`notes-section ${isListMode ? 'list-mode' : ''}`}>
                  <h2 className="section-heading">Pinned</h2>
                  <div className={isListMode ? 'notes-list' : 'notes-masonry'}>
                    {pinnedNotes.map(renderCard)}
                  </div>
                </section>
              )}

              {otherNotes.length > 0 && (
                <section className={`notes-section ${isListMode ? 'list-mode' : ''}`}>
                  {pinnedNotes.length > 0 && <h2 className="section-heading">Others</h2>}
                  <div className={isListMode ? 'notes-list' : 'notes-masonry'}>
                    {otherNotes.map(renderCard)}
                  </div>
                </section>
              )}

              {filteredNotes.length === 0 && (
                <div className="empty-state">
                  <div className="empty-state-icon">
                    {activeView.type === 'archive' ? (
                      <Archive size={72} />
                    ) : activeView.type === 'trash' ? (
                      <Trash2 size={72} />
                    ) : activeView.type === 'label' ? (
                      <Tag size={72} />
                    ) : (
                      <Lightbulb size={72} />
                    )}
                  </div>
                  <div className="empty-state-title">
                    {searchQuery || filters.onlyChecklists || filters.onlyImages || filters.color || filters.labelId
                      ? 'No matching notes'
                      : activeView.type === 'archive'
                        ? 'Your archived notes appear here'
                        : activeView.type === 'trash'
                          ? 'No notes in Trash'
                          : activeView.type === 'label'
                            ? 'No notes with this label yet'
                            : 'Notes you add appear here'}
                  </div>
                </div>
              )}
            </main>
          </div>

          {editingNote && (
            <NoteModal
              note={editingNote}
              labels={labels}
              theme={settings.theme}
              onSaveNote={handleSaveNote}
              onAddNoteImage={handleAddNoteImage}
              onDeleteNoteImage={handleDeleteNoteImage}
              onCreateLabel={handleCreateLabel}
              onDuplicateNote={handleDuplicateNote}
              onTrashNote={handleTrashNote}
              onRestoreNote={handleRestoreNote}
              onDeleteForever={handleDeleteForever}
              onPickImages={() => window.slabApi.pickImages()}
              onClose={() => setEditingNoteId(null)}
            />
          )}

          {labelModalOpen && (
            <LabelModal
              labels={labels}
              onCreateLabel={handleCreateLabel}
              onRenameLabel={handleRenameLabel}
              onDeleteLabel={handleDeleteLabel}
              onClose={() => setLabelModalOpen(false)}
            />
          )}

          {dbModalOpen && (
            <DatabaseModal
              dbInfo={dbInfo}
              settings={settings}
              onRevealInExplorer={() => window.slabApi.revealDbInExplorer()}
              onReplaceDb={handleReplaceDb}
              onExportDb={handleExportDb}
              onPickCustomPath={handlePickCustomPath}
              onResetDefaultPath={handleResetDefaultPath}
              onClose={() => setDbModalOpen(false)}
            />
          )}

          {securityModalOpen && (
            <SecurityModal
              onChangePassword={handleChangePassword}
              onRegenerateRecoveryKey={handleRegenerateRecoveryKey}
              onLockNow={handleLockApp}
              onClose={() => setSecurityModalOpen(false)}
            />
          )}
        </div>
      )}

      {pendingRecoveryKey && (
        <RecoveryKeyModal
          recoveryKey={pendingRecoveryKey.key}
          title={pendingRecoveryKey.title}
          onClose={() => setPendingRecoveryKey(null)}
        />
      )}

      {toast && (
        <div className="toast-banner" role="status">
          <span>{toast.message}</span>
          {toast.undoAction && (
            <button
              type="button"
              className="toast-undo-btn"
              onClick={async () => {
                const action = toast.undoAction;
                setToast(null);
                await action();
              }}
            >
              Undo
            </button>
          )}
          <button
            type="button"
            className="toast-close-btn"
            aria-label="Dismiss"
            onClick={() => setToast(null)}
          >
            <X size={15} />
          </button>
        </div>
      )}
    </>
  );
}
