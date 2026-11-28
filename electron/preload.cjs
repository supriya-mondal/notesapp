'use strict';

const { contextBridge, ipcRenderer } = require('electron');

const api = {
  getAuthState: () => ipcRenderer.invoke('auth:get-state'),
  setupPassword: (password) => ipcRenderer.invoke('auth:setup-password', password),
  unlockWithPassword: (password) => ipcRenderer.invoke('auth:unlock', password),
  lockApp: () => ipcRenderer.invoke('auth:lock'),
  resetPasswordWithRecoveryKey: (recoveryKey, newPassword) =>
    ipcRenderer.invoke('auth:recover', recoveryKey, newPassword),
  changePassword: (currentPassword, newPassword) =>
    ipcRenderer.invoke('auth:change-password', currentPassword, newPassword),
  regenerateRecoveryKey: (currentPassword) =>
    ipcRenderer.invoke('auth:regenerate-recovery', currentPassword),

  getAllData: () => ipcRenderer.invoke('db:get-all-data'),
  saveNote: (noteInput) => ipcRenderer.invoke('db:save-note', noteInput),
  patchNote: (id, patch) => ipcRenderer.invoke('db:patch-note', id, patch),
  toggleChecklistItem: (noteId, itemId, checked) =>
    ipcRenderer.invoke('db:toggle-checklist-item', noteId, itemId, checked),
  duplicateNote: (id) => ipcRenderer.invoke('db:duplicate-note', id),
  trashNote: (id) => ipcRenderer.invoke('db:trash-note', id),
  restoreNote: (id) => ipcRenderer.invoke('db:restore-note', id),
  deleteNoteForever: (id) => ipcRenderer.invoke('db:delete-note-forever', id),
  emptyTrash: () => ipcRenderer.invoke('db:empty-trash'),
  addNoteImage: (noteId, imagePayload) => ipcRenderer.invoke('db:add-note-image', noteId, imagePayload),
  deleteNoteImage: (imageId) => ipcRenderer.invoke('db:delete-note-image', imageId),
  createLabel: (name) => ipcRenderer.invoke('db:create-label', name),
  renameLabel: (id, name) => ipcRenderer.invoke('db:rename-label', id, name),
  deleteLabel: (id) => ipcRenderer.invoke('db:delete-label', id),
  setNoteLabels: (noteId, labelIds) => ipcRenderer.invoke('db:set-note-labels', noteId, labelIds),

  getSettings: () => ipcRenderer.invoke('settings:get'),
  updateSettings: (patch) => ipcRenderer.invoke('settings:update', patch),

  getDbInfo: () => ipcRenderer.invoke('db:get-info'),
  revealDbInExplorer: () => ipcRenderer.invoke('db:reveal-in-explorer'),
  pickAndReplaceDb: () => ipcRenderer.invoke('db:pick-and-replace'),
  pickAndExportDb: () => ipcRenderer.invoke('db:pick-and-export'),
  pickCustomDbPath: () => ipcRenderer.invoke('db:pick-custom-path'),
  resetDefaultDbPath: () => ipcRenderer.invoke('db:reset-default-path'),
  pickImages: () => ipcRenderer.invoke('dialog:pick-images'),

  onExternalDbChange: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('db:external-change', handler);
    return () => ipcRenderer.removeListener('db:external-change', handler);
  },
};

contextBridge.exposeInMainWorld('slabApi', api);
contextBridge.exposeInMainWorld('keepApi', api);
