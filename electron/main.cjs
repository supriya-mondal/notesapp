'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { app, BrowserWindow, dialog, ipcMain, shell } = require('electron');
const { SettingsStore } = require('./settings-store.cjs');
const { DatabaseManager } = require('./db-manager.cjs');

const isSmokeTest = process.argv.includes('--smoke-test');

let mainWindow = null;
let settingsStore = null;
let dbManager = null;
let pollTimer = null;

const MIME_BY_EXT = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};

function notifyIfExternalDbChanged() {
  if (!mainWindow || mainWindow.isDestroyed() || !dbManager) return;
  if (dbManager.hasExternalChange()) {
    try {
      dbManager.ensureSchema();
      const authState = dbManager.getAuthState();
      if (authState.status === 'unlocked') {
        mainWindow.webContents.send('db:external-change', {
          authState,
          ...dbManager.getAllData(),
        });
      } else {
        mainWindow.webContents.send('db:external-change', {
          authState,
          notes: [],
          labels: [],
          dbInfo: dbManager.getDbInfo(),
        });
      }
    } catch {
      // File may still be mid-copy by OS; next focus/poll will retry
    }
  }
}

function createWindow() {
  const settings = settingsStore.getSettings();
  const bounds = settings.windowBounds || {};

  mainWindow = new BrowserWindow({
    width: typeof bounds.width === 'number' ? bounds.width : 1280,
    height: typeof bounds.height === 'number' ? bounds.height : 820,
    x: typeof bounds.x === 'number' ? bounds.x : undefined,
    y: typeof bounds.y === 'number' ? bounds.y : undefined,
    minWidth: 760,
    minHeight: 520,
    title: 'SlabNotes',
    icon: path.join(__dirname, 'icon.ico'),
    autoHideMenuBar: true,
    show: !isSmokeTest,
    backgroundColor: settings.theme === 'dark' ? '#202124' : '#ffffff',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.on('focus', () => {
    notifyIfExternalDbChanged();
  });

  mainWindow.on('close', () => {
    if (!mainWindow || mainWindow.isDestroyed() || isSmokeTest) return;
    if (!mainWindow.isMinimized() && !mainWindow.isMaximized()) {
      settingsStore.updateSettings({ windowBounds: mainWindow.getBounds() });
    }
  });

  const devUrl =
    process.env.VITE_DEV_SERVER_URL ||
    (!app.isPackaged && !isSmokeTest && process.env.SLABNOTES_DEV === '1'
      ? 'http://localhost:5173'
      : '');
  const distHtml = path.join(__dirname, '..', 'dist', 'index.html');

  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else if (!app.isPackaged && !fs.existsSync(distHtml)) {
    mainWindow.loadURL('http://localhost:5173');
  } else {
    mainWindow.loadFile(distHtml);
  }

  if (isSmokeTest) {
    mainWindow.webContents.on('did-finish-load', async () => {
      try {
        const result = await mainWindow.webContents.executeJavaScript(`
          (async () => {
            if (!window.slabApi) throw new Error('slabApi missing');
            const initialAuth = await window.slabApi.getAuthState();
            if (initialAuth.status !== 'needs_setup') {
              throw new Error('Expected needs_setup, got ' + initialAuth.status);
            }
            const setupRes = await window.slabApi.setupPassword('TestPass123!');
            const saved = await window.slabApi.saveNote({
              title: 'Secret Note',
              content: '<h1>Heading</h1><b>Bold</b>'
            });
            const lockedState = await window.slabApi.lockApp();
            if (lockedState.status !== 'locked') {
              throw new Error('Expected locked state after lockApp');
            }
            const unlocked = await window.slabApi.unlockWithPassword('TestPass123!');
            const found = unlocked.notes.find((n) => n.id === saved.id);
            if (!found || found.title !== 'Secret Note' || found.content !== '<h1>Heading</h1><b>Bold</b>') {
              throw new Error('Decrypted note mismatch');
            }
            return {
              hasApi: true,
              recoveryKeyPrefix: setupRes.recoveryKey.slice(0, 5),
              noteCount: unlocked.notes.length,
              dbPath: unlocked.dbInfo && unlocked.dbInfo.dbPath,
              rootHtmlLen: document.getElementById('root')?.innerHTML?.length || 0
            };
          })()
        `);
        console.log('SMOKE_TEST_OK', JSON.stringify(result));
        app.exit(0);
      } catch (err) {
        console.error('SMOKE_TEST_FAIL', err);
        app.exit(1);
      }
    });
  }
}

function registerIpcHandlers() {
  ipcMain.handle('auth:get-state', () => dbManager.getAuthState());
  ipcMain.handle('auth:setup-password', (_e, password) => dbManager.setupPassword(password));
  ipcMain.handle('auth:unlock', (_e, password) => dbManager.unlockWithPassword(password));
  ipcMain.handle('auth:lock', () => dbManager.lock());
  ipcMain.handle('auth:recover', (_e, recoveryKey, newPassword) =>
    dbManager.resetPasswordWithRecoveryKey(recoveryKey, newPassword)
  );
  ipcMain.handle('auth:change-password', (_e, currentPassword, newPassword) =>
    dbManager.changePassword(currentPassword, newPassword)
  );
  ipcMain.handle('auth:regenerate-recovery', (_e, currentPassword) =>
    dbManager.regenerateRecoveryKey(currentPassword)
  );

  ipcMain.handle('db:get-all-data', () => dbManager.getAllData());
  ipcMain.handle('db:save-note', (_e, noteInput) => dbManager.saveNote(noteInput));
  ipcMain.handle('db:patch-note', (_e, id, patch) => dbManager.patchNote(id, patch));
  ipcMain.handle('db:toggle-checklist-item', (_e, noteId, itemId, checked) =>
    dbManager.toggleChecklistItem(noteId, itemId, checked)
  );
  ipcMain.handle('db:duplicate-note', (_e, id) => dbManager.duplicateNote(id));
  ipcMain.handle('db:trash-note', (_e, id) => dbManager.trashNote(id));
  ipcMain.handle('db:restore-note', (_e, id) => dbManager.restoreNote(id));
  ipcMain.handle('db:delete-note-forever', (_e, id) => dbManager.deleteNoteForever(id));
  ipcMain.handle('db:empty-trash', () => dbManager.emptyTrash());
  ipcMain.handle('db:add-note-image', (_e, noteId, payload) => dbManager.addNoteImage(noteId, payload));
  ipcMain.handle('db:delete-note-image', (_e, imageId) => dbManager.deleteNoteImage(imageId));
  ipcMain.handle('db:create-label', (_e, name) => dbManager.createLabel(name));
  ipcMain.handle('db:rename-label', (_e, id, name) => dbManager.renameLabel(id, name));
  ipcMain.handle('db:delete-label', (_e, id) => dbManager.deleteLabel(id));
  ipcMain.handle('db:set-note-labels', (_e, noteId, labelIds) => dbManager.setNoteLabels(noteId, labelIds));

  ipcMain.handle('settings:get', () => settingsStore.getSettings());
  ipcMain.handle('settings:update', (_e, patch) => settingsStore.updateSettings(patch));

  ipcMain.handle('db:get-info', () => dbManager.getDbInfo());

  ipcMain.handle('db:reveal-in-explorer', () => {
    dbManager.ensureSchema();
    shell.showItemInFolder(dbManager.dbPath);
    return true;
  });

  ipcMain.handle('db:pick-and-replace', async () => {
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Select Data File',
      buttonLabel: 'Replace',
      properties: ['openFile'],
      filters: [
        { name: 'Notes Data', extensions: ['db', 'sqlite', 'sqlite3'] },
        { name: 'All Files', extensions: ['*'] },
      ],
    });
    if (res.canceled || res.filePaths.length === 0) {
      return { canceled: true };
    }
    const backupDir = path.join(path.dirname(dbManager.dbPath), 'backups');
    const data = dbManager.replaceDatabaseFile(res.filePaths[0], backupDir);
    return { canceled: false, ...data };
  });

  ipcMain.handle('db:pick-and-export', async () => {
    const res = await dialog.showSaveDialog(mainWindow, {
      title: 'Save Backup',
      defaultPath: path.join(app.getPath('documents'), 'slabnotes.db'),
      buttonLabel: 'Save',
      filters: [{ name: 'Notes Data', extensions: ['db'] }],
    });
    if (res.canceled || !res.filePath) {
      return { canceled: true };
    }
    const result = dbManager.exportDatabaseFile(res.filePath);
    return { canceled: false, ...result };
  });

  ipcMain.handle('db:pick-custom-path', async () => {
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Choose Data File',
      buttonLabel: 'Open',
      properties: ['openFile'],
      filters: [
        { name: 'Notes Data', extensions: ['db', 'sqlite', 'sqlite3'] },
        { name: 'All Files', extensions: ['*'] },
      ],
    });
    if (res.canceled || res.filePaths.length === 0) {
      return { canceled: true };
    }
    const chosenPath = res.filePaths[0];
    dbManager.validateSqliteFile(chosenPath);
    settingsStore.updateSettings({ customDbPath: chosenPath });
    dbManager.setDbPath(chosenPath);
    const authState = dbManager.getAuthState();
    const payload =
      authState.status === 'unlocked'
        ? dbManager.getAllData()
        : { notes: [], labels: [], dbInfo: dbManager.getDbInfo() };
    return {
      canceled: false,
      authState,
      ...payload,
      settings: settingsStore.getSettings(),
    };
  });

  ipcMain.handle('db:reset-default-path', () => {
    const updatedSettings = settingsStore.updateSettings({ customDbPath: null });
    dbManager.setDbPath(updatedSettings.resolvedDbPath);
    const authState = dbManager.getAuthState();
    const payload =
      authState.status === 'unlocked'
        ? dbManager.getAllData()
        : { notes: [], labels: [], dbInfo: dbManager.getDbInfo() };
    return {
      authState,
      ...payload,
      settings: updatedSettings,
    };
  });

  ipcMain.handle('dialog:pick-images', async () => {
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Attach Images to Note',
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif'] }],
    });
    if (res.canceled || res.filePaths.length === 0) {
      return [];
    }
    return res.filePaths.map((filePath) => {
      const ext = path.extname(filePath).toLowerCase();
      const mimeType = MIME_BY_EXT[ext] || 'image/png';
      const base64Data = fs.readFileSync(filePath).toString('base64');
      return {
        mimeType,
        base64Data,
        filename: path.basename(filePath),
      };
    });
  });
}

app.whenReady().then(() => {
  const userDataDir = isSmokeTest
    ? path.join(app.getPath('temp'), `slabnotes-smoke-${process.pid}`)
    : app.getPath('userData');

  settingsStore = new SettingsStore({
    configDir: userDataDir,
    appRoot: path.resolve(__dirname, '..'),
    userDataDir,
    isPackaged: app.isPackaged,
    exePath: app.getPath('exe'),
    portableDir: process.env.PORTABLE_EXECUTABLE_DIR || '',
  });

  const dbPath = isSmokeTest
    ? path.join(userDataDir, 'slabnotes.db')
    : settingsStore.resolveDbPath();

  dbManager = new DatabaseManager(dbPath);
  dbManager.ensureSchema();

  registerIpcHandlers();
  createWindow();

  if (!isSmokeTest) {
    pollTimer = setInterval(notifyIfExternalDbChanged, 2500);
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
