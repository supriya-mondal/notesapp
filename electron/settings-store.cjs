'use strict';

const fs = require('node:fs');
const path = require('node:path');

const DEFAULT_SETTINGS = {
  customDbPath: null,
  theme: 'light',
  viewMode: 'grid',
  windowBounds: null,
};

function pickFirstExisting(candidates, fallback) {
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return fallback;
}

class SettingsStore {
  /**
   * @param {object} options
   * @param {string} options.configDir Directory where settings.json is stored
   * @param {string} options.appRoot Project root directory (used in dev mode)
   * @param {string} options.userDataDir Electron userData directory
   * @param {boolean} options.isPackaged Whether running as a packaged app
   * @param {string} [options.exePath] Path to executable
   * @param {string} [options.portableDir] PORTABLE_EXECUTABLE_DIR if running as portable .exe
   */
  constructor(options) {
    this.configDir = options.configDir;
    this.appRoot = options.appRoot;
    this.userDataDir = options.userDataDir;
    this.isPackaged = Boolean(options.isPackaged);
    this.exePath = options.exePath || '';
    this.portableDir = options.portableDir || '';
    this.settingsPath = path.join(this.configDir, 'settings.json');
    this.settings = this.#load();
  }

  #load() {
    try {
      if (fs.existsSync(this.settingsPath)) {
        const raw = fs.readFileSync(this.settingsPath, 'utf8');
        const parsed = JSON.parse(raw);
        return {
          ...DEFAULT_SETTINGS,
          ...parsed,
          customDbPath:
            typeof parsed.customDbPath === 'string' && parsed.customDbPath.trim()
              ? parsed.customDbPath
              : null,
          theme: parsed.theme === 'dark' ? 'dark' : 'light',
          viewMode: parsed.viewMode === 'list' ? 'list' : 'grid',
        };
      }
    } catch {
      // Ignore corrupt settings and fall back to defaults
    }
    return { ...DEFAULT_SETTINGS };
  }

  #save() {
    fs.mkdirSync(this.configDir, { recursive: true });
    fs.writeFileSync(this.settingsPath, JSON.stringify(this.settings, null, 2), 'utf8');
  }

  getSettings() {
    return {
      ...this.settings,
      resolvedDbPath: this.resolveDbPath(),
      defaultDbPath: this.resolveDefaultDbPath(),
    };
  }

  updateSettings(patch) {
    if (!patch || typeof patch !== 'object') return this.getSettings();
    if ('customDbPath' in patch) {
      this.settings.customDbPath =
        typeof patch.customDbPath === 'string' && patch.customDbPath.trim()
          ? path.resolve(patch.customDbPath.trim())
          : null;
    }
    if (patch.theme === 'light' || patch.theme === 'dark') {
      this.settings.theme = patch.theme;
    }
    if (patch.viewMode === 'grid' || patch.viewMode === 'list') {
      this.settings.viewMode = patch.viewMode;
    }
    if ('windowBounds' in patch) {
      this.settings.windowBounds = patch.windowBounds || null;
    }
    this.#save();
    return this.getSettings();
  }

  resolveDefaultDbPath() {
    if (!this.isPackaged) {
      const devSlab = path.join(this.appRoot, 'data', 'slabnotes.db');
      const devLegacy = path.join(this.appRoot, 'data', 'notes.db');
      return pickFirstExisting([devSlab, devLegacy], devSlab);
    }

    if (this.portableDir) {
      return pickFirstExisting(
        [
          path.join(this.portableDir, 'slabnotes.db'),
          path.join(this.portableDir, 'data', 'slabnotes.db'),
          path.join(this.portableDir, 'notes.db'),
          path.join(this.portableDir, 'data', 'notes.db'),
        ],
        path.join(this.portableDir, 'data', 'slabnotes.db')
      );
    }

    if (this.exePath) {
      const exeDir = path.dirname(this.exePath);
      const found = pickFirstExisting(
        [
          path.join(exeDir, 'slabnotes.db'),
          path.join(exeDir, 'data', 'slabnotes.db'),
          path.join(exeDir, 'notes.db'),
          path.join(exeDir, 'data', 'notes.db'),
        ],
        null
      );
      if (found) return found;
    }

    return pickFirstExisting(
      [
        path.join(this.userDataDir, 'slabnotes.db'),
        path.join(this.userDataDir, 'notes.db'),
      ],
      path.join(this.userDataDir, 'slabnotes.db')
    );
  }

  resolveDbPath() {
    if (this.settings.customDbPath) {
      return path.resolve(this.settings.customDbPath);
    }
    return this.resolveDefaultDbPath();
  }
}

module.exports = { SettingsStore };
