'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const {
  isEncryptedString,
  generateSaltBase64,
  generateDek,
  generateRecoveryKey,
  normalizeRecoveryKey,
  deriveKey,
  wrapDek,
  unwrapDek,
  encryptText,
  decryptText,
} = require('./crypto-manager.cjs');

const SQLITE_HEADER = Buffer.from('SQLite format 3\0', 'ascii');
const SCHEMA_VERSION = '2';
const DEK_CHECK_SENTINEL = 'SLABNOTES_DEK_OK';
const AUTH_META_KEYS = [
  'auth_key_id',
  'pwd_salt',
  'wrapped_dek_pwd',
  'rec_salt',
  'wrapped_dek_rec',
  'dek_check',
];

const VALID_COLORS = new Set([
  'default',
  'coral',
  'peach',
  'sand',
  'mint',
  'sage',
  'fog',
  'storm',
  'dusk',
  'blossom',
  'clay',
  'chalk',
]);

function normalizeColor(color) {
  return VALID_COLORS.has(color) ? color : 'default';
}

function cloneRow(row) {
  return row ? { ...row } : null;
}

function decodeHtmlEntities(str) {
  return str
    .replace(/&nbsp;/gi, ' ')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&amp;/gi, '&');
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function htmlToPlainLines(htmlOrText) {
  const raw = String(htmlOrText ?? '');
  if (!raw) return [''];
  const withBreaks = raw
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(h1|h2|div|p)>/gi, '\n')
    .replace(/<[^>]+>/g, '');
  const decoded = decodeHtmlEntities(withBreaks).replace(/\r\n/g, '\n');
  const trimmed = decoded.endsWith('\n') ? decoded.slice(0, -1) : decoded;
  const lines = trimmed.split('\n');
  return lines.length > 0 ? lines : [''];
}

function linesToRichHtml(lines) {
  return lines.map((line) => escapeHtml(line)).join('<br>');
}

class DatabaseManager {
  /**
   * @param {string} dbPath Absolute path to SQLite database file
   */
  constructor(dbPath) {
    this.dbPath = path.resolve(dbPath);
    this._lastSig = null;
    this._schemaSignature = null;
    this._dek = null;
  }

  #getFileSig(targetPath = this.dbPath) {
    try {
      const stat = fs.statSync(targetPath);
      return `${targetPath}|${stat.mtimeMs}|${stat.size}`;
    } catch {
      return null;
    }
  }

  #recordOwnFileSig() {
    this._lastSig = this.#getFileSig();
    this._schemaSignature = this._lastSig;
  }

  /**
   * Opens a short-lived synchronous handle to SQLite and always closes it in finally,
   * ensuring Windows Explorer can freely copy or replace the .db file at idle.
   */
  withDb(fn) {
    fs.mkdirSync(path.dirname(this.dbPath), { recursive: true });
    const db = new DatabaseSync(this.dbPath);
    try {
      db.exec('PRAGMA foreign_keys = ON;');
      db.exec('PRAGMA busy_timeout = 3000;');
      return fn(db);
    } finally {
      try {
        db.close();
      } catch {
        // Ignore close errors
      }
      this.#recordOwnFileSig();
    }
  }

  hasExternalChange() {
    const current = this.#getFileSig();
    if (!current && !this._lastSig) return false;
    return current !== this._lastSig;
  }

  ensureSchema() {
    const currentSig = this.#getFileSig();
    if (currentSig && currentSig === this._schemaSignature) {
      return;
    }

    fs.mkdirSync(path.dirname(this.dbPath), { recursive: true });
    const db = new DatabaseSync(this.dbPath);
    try {
      // Enforce single-file rollback journal mode so 100% of committed data lives in slabnotes.db.
      db.exec('PRAGMA journal_mode = DELETE;');
      db.exec('PRAGMA synchronous = NORMAL;');
      db.exec('PRAGMA foreign_keys = ON;');

      db.exec(`
        CREATE TABLE IF NOT EXISTS meta (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS notes (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL DEFAULT '',
          content TEXT NOT NULL DEFAULT '',
          is_checklist INTEGER NOT NULL DEFAULT 0,
          color TEXT NOT NULL DEFAULT 'default',
          pinned INTEGER NOT NULL DEFAULT 0,
          archived INTEGER NOT NULL DEFAULT 0,
          trashed INTEGER NOT NULL DEFAULT 0,
          trashed_at TEXT,
          position REAL NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS checklist_items (
          id TEXT PRIMARY KEY,
          note_id TEXT NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
          text TEXT NOT NULL DEFAULT '',
          checked INTEGER NOT NULL DEFAULT 0,
          position INTEGER NOT NULL DEFAULT 0
        );

        CREATE TABLE IF NOT EXISTS labels (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL UNIQUE COLLATE NOCASE,
          created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS note_labels (
          note_id TEXT NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
          label_id TEXT NOT NULL REFERENCES labels(id) ON DELETE CASCADE,
          PRIMARY KEY (note_id, label_id)
        );

        CREATE TABLE IF NOT EXISTS note_images (
          id TEXT PRIMARY KEY,
          note_id TEXT NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
          mime_type TEXT NOT NULL,
          data BLOB NOT NULL,
          filename TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_notes_status
          ON notes (trashed, archived, pinned, position DESC, updated_at DESC);
        CREATE INDEX IF NOT EXISTS idx_checklist_note_pos
          ON checklist_items (note_id, position);
        CREATE INDEX IF NOT EXISTS idx_note_labels_note
          ON note_labels (note_id);
        CREATE INDEX IF NOT EXISTS idx_note_labels_label
          ON note_labels (label_id);
        CREATE INDEX IF NOT EXISTS idx_note_images_note
          ON note_images (note_id);
      `);

      db.prepare(
        `INSERT INTO meta (key, value) VALUES ('schema_version', ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`
      ).run(SCHEMA_VERSION);
    } finally {
      try {
        db.close();
      } catch {
        // Ignore close errors
      }
      for (const suffix of ['-wal', '-shm']) {
        const sidecar = `${this.dbPath}${suffix}`;
        if (fs.existsSync(sidecar)) {
          try {
            fs.unlinkSync(sidecar);
          } catch {
            // Ignore if locked externally
          }
        }
      }
      this.#recordOwnFileSig();
    }
  }

  #readAuthMetaWithHandle(db) {
    const rows = db.prepare('SELECT key, value FROM meta').all().map(cloneRow);
    const map = {};
    for (const r of rows) {
      map[r.key] = r.value;
    }
    return map;
  }

  #writeAuthMetaInTx(db, metaObj) {
    const upsert = db.prepare(
      `INSERT INTO meta (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`
    );
    for (const key of AUTH_META_KEYS) {
      if (metaObj[key] != null) {
        upsert.run(key, String(metaObj[key]));
      }
    }
  }

  #encryptAllPlaintextRowsInTx(db, dek) {
    const noteRows = db
      .prepare('SELECT id, title, content FROM notes')
      .all()
      .map(cloneRow);
    const updateNote = db.prepare('UPDATE notes SET title = ?, content = ? WHERE id = ?');
    for (const row of noteRows) {
      const needsTitle = !isEncryptedString(row.title);
      const needsContent = !isEncryptedString(row.content);
      if (needsTitle || needsContent) {
        updateNote.run(
          needsTitle ? encryptText(row.title ?? '', dek) : row.title,
          needsContent ? encryptText(row.content ?? '', dek) : row.content,
          row.id
        );
      }
    }

    const itemRows = db
      .prepare('SELECT id, text FROM checklist_items')
      .all()
      .map(cloneRow);
    const updateItem = db.prepare('UPDATE checklist_items SET text = ? WHERE id = ?');
    for (const item of itemRows) {
      if (!isEncryptedString(item.text)) {
        updateItem.run(encryptText(item.text ?? '', dek), item.id);
      }
    }
  }

  #dekMatchesMeta(dek, metaMap) {
    if (!dek || !metaMap.dek_check) return false;
    try {
      return decryptText(metaMap.dek_check, dek) === DEK_CHECK_SENTINEL;
    } catch {
      return false;
    }
  }

  #requireDek() {
    if (!this._dek) {
      throw new Error('Database is locked.');
    }
    return this._dek;
  }

  isUnlocked() {
    return this.getAuthState().status === 'unlocked';
  }

  lock() {
    if (this._dek) {
      this._dek.fill(0);
    }
    this._dek = null;
    return this.getAuthState();
  }

  getAuthState() {
    this.ensureSchema();
    return this.withDb((db) => {
      const meta = this.#readAuthMetaWithHandle(db);
      const countRow = cloneRow(db.prepare('SELECT COUNT(*) AS noteCount FROM notes').get());
      const noteCount = Number(countRow?.noteCount ?? 0);

      if (!meta.wrapped_dek_pwd || !meta.pwd_salt) {
        if (this._dek) {
          this._dek.fill(0);
          this._dek = null;
        }
        return {
          status: 'needs_setup',
          dbPath: this.dbPath,
          noteCount,
        };
      }

      if (this._dek && this.#dekMatchesMeta(this._dek, meta)) {
        return {
          status: 'unlocked',
          dbPath: this.dbPath,
          noteCount,
        };
      }

      if (this._dek) {
        this._dek.fill(0);
        this._dek = null;
      }
      return {
        status: 'locked',
        dbPath: this.dbPath,
        noteCount,
      };
    });
  }

  setupPassword(password) {
    if (typeof password !== 'string' || password.length < 4) {
      throw new Error('Password must be at least 4 characters.');
    }
    this.ensureSchema();

    const dek = generateDek();
    const recoveryKey = generateRecoveryKey();
    const pwdSalt = generateSaltBase64();
    const recSalt = generateSaltBase64();
    const pwdKek = deriveKey(password, pwdSalt);
    const recKek = deriveKey(recoveryKey, recSalt);

    const authMeta = {
      auth_key_id: crypto.randomUUID(),
      pwd_salt: pwdSalt,
      wrapped_dek_pwd: wrapDek(dek, pwdKek),
      rec_salt: recSalt,
      wrapped_dek_rec: wrapDek(dek, recKek),
      dek_check: encryptText(DEK_CHECK_SENTINEL, dek),
    };

    this.withDb((db) => {
      db.exec('BEGIN IMMEDIATE');
      try {
        const existingMeta = this.#readAuthMetaWithHandle(db);
        if (existingMeta.wrapped_dek_pwd) {
          throw new Error('Password is already configured for this database.');
        }
        this.#writeAuthMetaInTx(db, authMeta);
        this.#encryptAllPlaintextRowsInTx(db, dek);
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    });

    this._dek = dek;
    return {
      recoveryKey,
      authState: this.getAuthState(),
      ...this.getAllData(),
    };
  }

  unlockWithPassword(password) {
    if (typeof password !== 'string' || !password) {
      throw new Error('Password is required.');
    }
    this.ensureSchema();

    const dek = this.withDb((db) => {
      const meta = this.#readAuthMetaWithHandle(db);
      if (!meta.wrapped_dek_pwd || !meta.pwd_salt) {
        throw new Error('No password is set on this database yet.');
      }
      const pwdKek = deriveKey(password, meta.pwd_salt);
      let unwrapped;
      try {
        unwrapped = unwrapDek(meta.wrapped_dek_pwd, pwdKek);
      } catch {
        throw new Error('Incorrect password.');
      }

      db.exec('BEGIN IMMEDIATE');
      try {
        this.#encryptAllPlaintextRowsInTx(db, unwrapped);
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
      return unwrapped;
    });

    this._dek = dek;
    return {
      authState: this.getAuthState(),
      ...this.getAllData(),
    };
  }

  resetPasswordWithRecoveryKey(recoveryKeyInput, newPassword) {
    if (typeof newPassword !== 'string' || newPassword.length < 4) {
      throw new Error('New password must be at least 4 characters.');
    }
    const normalizedRecKey = normalizeRecoveryKey(recoveryKeyInput);
    this.ensureSchema();

    const nextRecoveryKey = generateRecoveryKey();
    const dek = this.withDb((db) => {
      db.exec('BEGIN IMMEDIATE');
      try {
        const meta = this.#readAuthMetaWithHandle(db);
        if (!meta.wrapped_dek_rec || !meta.rec_salt) {
          throw new Error('Recovery Key is not configured for this database.');
        }
        const recKek = deriveKey(normalizedRecKey, meta.rec_salt);
        let unwrapped;
        try {
          unwrapped = unwrapDek(meta.wrapped_dek_rec, recKek);
        } catch {
          throw new Error('Invalid Recovery Key.');
        }

        const newPwdSalt = generateSaltBase64();
        const newRecSalt = generateSaltBase64();
        const newPwdKek = deriveKey(newPassword, newPwdSalt);
        const newRecKek = deriveKey(nextRecoveryKey, newRecSalt);

        this.#writeAuthMetaInTx(db, {
          auth_key_id: meta.auth_key_id || crypto.randomUUID(),
          pwd_salt: newPwdSalt,
          wrapped_dek_pwd: wrapDek(unwrapped, newPwdKek),
          rec_salt: newRecSalt,
          wrapped_dek_rec: wrapDek(unwrapped, newRecKek),
          dek_check: meta.dek_check || encryptText(DEK_CHECK_SENTINEL, unwrapped),
        });
        this.#encryptAllPlaintextRowsInTx(db, unwrapped);
        db.exec('COMMIT');
        return unwrapped;
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    });

    this._dek = dek;
    return {
      recoveryKey: nextRecoveryKey,
      authState: this.getAuthState(),
      ...this.getAllData(),
    };
  }

  changePassword(currentPassword, newPassword) {
    if (typeof newPassword !== 'string' || newPassword.length < 4) {
      throw new Error('New password must be at least 4 characters.');
    }
    this.ensureSchema();

    const dek = this.withDb((db) => {
      db.exec('BEGIN IMMEDIATE');
      try {
        const meta = this.#readAuthMetaWithHandle(db);
        if (!meta.wrapped_dek_pwd || !meta.pwd_salt) {
          throw new Error('Password is not configured for this database.');
        }
        const curKek = deriveKey(String(currentPassword ?? ''), meta.pwd_salt);
        let unwrapped;
        try {
          unwrapped = unwrapDek(meta.wrapped_dek_pwd, curKek);
        } catch {
          throw new Error('Current password is incorrect.');
        }

        const newPwdSalt = generateSaltBase64();
        const newPwdKek = deriveKey(newPassword, newPwdSalt);
        this.#writeAuthMetaInTx(db, {
          pwd_salt: newPwdSalt,
          wrapped_dek_pwd: wrapDek(unwrapped, newPwdKek),
        });
        db.exec('COMMIT');
        return unwrapped;
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    });

    this._dek = dek;
    return { ok: true };
  }

  regenerateRecoveryKey(currentPassword) {
    this.ensureSchema();
    const nextRecoveryKey = generateRecoveryKey();

    this.withDb((db) => {
      db.exec('BEGIN IMMEDIATE');
      try {
        const meta = this.#readAuthMetaWithHandle(db);
        if (!meta.wrapped_dek_pwd || !meta.pwd_salt) {
          throw new Error('Password is not configured for this database.');
        }
        const curKek = deriveKey(String(currentPassword ?? ''), meta.pwd_salt);
        let unwrapped;
        try {
          unwrapped = unwrapDek(meta.wrapped_dek_pwd, curKek);
        } catch {
          throw new Error('Current password is incorrect.');
        }

        const newRecSalt = generateSaltBase64();
        const newRecKek = deriveKey(nextRecoveryKey, newRecSalt);
        this.#writeAuthMetaInTx(db, {
          rec_salt: newRecSalt,
          wrapped_dek_rec: wrapDek(unwrapped, newRecKek),
        });
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    });

    return { recoveryKey: nextRecoveryKey };
  }

  setDbPath(newPath) {
    let prevDek = null;
    let prevAuthMeta = null;
    if (this._dek && fs.existsSync(this.dbPath)) {
      try {
        prevAuthMeta = this.withDb((db) => this.#readAuthMetaWithHandle(db));
        if (this.#dekMatchesMeta(this._dek, prevAuthMeta)) {
          prevDek = Buffer.from(this._dek);
        }
      } catch {
        prevAuthMeta = null;
      }
    }

    this.dbPath = path.resolve(newPath);
    this._lastSig = null;
    this._schemaSignature = null;
    this.ensureSchema();

    this.#syncEncryptionAfterPathSwitch(prevDek, prevAuthMeta);
    if (prevDek) prevDek.fill(0);
  }

  #syncEncryptionAfterPathSwitch(prevDek, prevAuthMeta) {
    let autoEncrypted = false;
    this.withDb((db) => {
      const targetMeta = this.#readAuthMetaWithHandle(db);
      if (!targetMeta.wrapped_dek_pwd || !targetMeta.pwd_salt) {
        if (prevDek && prevAuthMeta && prevAuthMeta.wrapped_dek_pwd) {
          db.exec('BEGIN IMMEDIATE');
          try {
            this.#writeAuthMetaInTx(db, prevAuthMeta);
            this.#encryptAllPlaintextRowsInTx(db, prevDek);
            db.exec('COMMIT');
            this._dek = Buffer.from(prevDek);
            autoEncrypted = true;
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        } else {
          this._dek = null;
        }
        return;
      }

      if (prevDek && this.#dekMatchesMeta(prevDek, targetMeta)) {
        this._dek = Buffer.from(prevDek);
      } else {
        if (this._dek) this._dek.fill(0);
        this._dek = null;
      }
    });
    return autoEncrypted;
  }

  #hydrateNoteById(db, noteId, dek) {
    const rawNote = cloneRow(db.prepare('SELECT * FROM notes WHERE id = ?').get(noteId));
    if (!rawNote) return null;

    const checklistRows = db
      .prepare('SELECT id, note_id, text, checked, position FROM checklist_items WHERE note_id = ? ORDER BY position ASC')
      .all(noteId)
      .map(cloneRow);

    const labelRows = db
      .prepare('SELECT label_id FROM note_labels WHERE note_id = ?')
      .all(noteId)
      .map(cloneRow);

    const imageRows = db
      .prepare('SELECT id, note_id, mime_type, data, filename, created_at FROM note_images WHERE note_id = ? ORDER BY created_at ASC')
      .all(noteId)
      .map(cloneRow);

    return this.#formatHydratedNote(
      rawNote,
      checklistRows,
      labelRows.map((r) => r.label_id),
      imageRows,
      dek
    );
  }

  #formatHydratedNote(rawNote, checklistRows, labelIds, imageRows, dek) {
    return {
      id: rawNote.id,
      title: decryptText(rawNote.title ?? '', dek),
      content: decryptText(rawNote.content ?? '', dek),
      isChecklist: Boolean(rawNote.is_checklist),
      color: normalizeColor(rawNote.color),
      pinned: Boolean(rawNote.pinned),
      archived: Boolean(rawNote.archived),
      trashed: Boolean(rawNote.trashed),
      trashedAt: rawNote.trashed_at ?? null,
      position: Number(rawNote.position ?? 0),
      createdAt: rawNote.created_at,
      updatedAt: rawNote.updated_at,
      checklistItems: checklistRows.map((item) => ({
        id: item.id,
        text: decryptText(item.text ?? '', dek),
        checked: Boolean(item.checked),
        position: Number(item.position ?? 0),
      })),
      labelIds: [...labelIds],
      images: imageRows.map((img) => ({
        id: img.id,
        mimeType: img.mime_type,
        filename: img.filename ?? '',
        createdAt: img.created_at,
        dataUrl: `data:${img.mime_type};base64,${Buffer.from(img.data).toString('base64')}`,
      })),
    };
  }

  #getDbInfoWithHandle(db) {
    let sizeBytes = 0;
    let updatedAt = null;
    let exists = false;
    try {
      const stat = fs.statSync(this.dbPath);
      exists = true;
      sizeBytes = stat.size;
      updatedAt = new Date(stat.mtimeMs).toISOString();
    } catch {
      exists = false;
    }

    const counts = cloneRow(
      db
        .prepare(
          `SELECT
            COUNT(*) AS noteCount,
            COALESCE(SUM(CASE WHEN trashed = 0 AND archived = 0 THEN 1 ELSE 0 END), 0) AS activeCount,
            COALESCE(SUM(CASE WHEN trashed = 0 AND archived = 1 THEN 1 ELSE 0 END), 0) AS archivedCount,
            COALESCE(SUM(CASE WHEN trashed = 1 THEN 1 ELSE 0 END), 0) AS trashedCount
          FROM notes`
        )
        .get()
    );
    const labelCountRow = cloneRow(db.prepare('SELECT COUNT(*) AS labelCount FROM labels').get());
    const imageCountRow = cloneRow(db.prepare('SELECT COUNT(*) AS imageCount FROM note_images').get());

    return {
      dbPath: this.dbPath,
      exists,
      sizeBytes,
      updatedAt,
      noteCount: Number(counts?.noteCount ?? 0),
      activeCount: Number(counts?.activeCount ?? 0),
      archivedCount: Number(counts?.archivedCount ?? 0),
      trashedCount: Number(counts?.trashedCount ?? 0),
      labelCount: Number(labelCountRow?.labelCount ?? 0),
      imageCount: Number(imageCountRow?.imageCount ?? 0),
    };
  }

  getDbInfo() {
    this.ensureSchema();
    return this.withDb((db) => this.#getDbInfoWithHandle(db));
  }

  getAllData() {
    this.ensureSchema();
    const dek = this.#requireDek();
    return this.withDb((db) => {
      const meta = this.#readAuthMetaWithHandle(db);
      if (!this.#dekMatchesMeta(dek, meta)) {
        throw new Error('Database is locked.');
      }

      const noteRows = db
        .prepare('SELECT * FROM notes ORDER BY pinned DESC, position DESC, updated_at DESC')
        .all()
        .map(cloneRow);

      const allChecklistRows = db
        .prepare('SELECT id, note_id, text, checked, position FROM checklist_items ORDER BY position ASC')
        .all()
        .map(cloneRow);

      const allNoteLabelRows = db
        .prepare('SELECT note_id, label_id FROM note_labels')
        .all()
        .map(cloneRow);

      const allImageRows = db
        .prepare('SELECT id, note_id, mime_type, data, filename, created_at FROM note_images ORDER BY created_at ASC')
        .all()
        .map(cloneRow);

      const labels = db
        .prepare('SELECT id, name, created_at FROM labels ORDER BY name COLLATE NOCASE ASC')
        .all()
        .map((row) => ({
          id: row.id,
          name: row.name,
          createdAt: row.created_at,
        }));

      const checklistByNote = new Map();
      for (const item of allChecklistRows) {
        if (!checklistByNote.has(item.note_id)) checklistByNote.set(item.note_id, []);
        checklistByNote.get(item.note_id).push(item);
      }

      const labelsByNote = new Map();
      for (const rel of allNoteLabelRows) {
        if (!labelsByNote.has(rel.note_id)) labelsByNote.set(rel.note_id, []);
        labelsByNote.get(rel.note_id).push(rel.label_id);
      }

      const imagesByNote = new Map();
      for (const img of allImageRows) {
        if (!imagesByNote.has(img.note_id)) imagesByNote.set(img.note_id, []);
        imagesByNote.get(img.note_id).push(img);
      }

      const notes = noteRows.map((note) =>
        this.#formatHydratedNote(
          note,
          checklistByNote.get(note.id) || [],
          labelsByNote.get(note.id) || [],
          imagesByNote.get(note.id) || [],
          dek
        )
      );

      const dbInfo = this.#getDbInfoWithHandle(db);
      return { notes, labels, dbInfo };
    });
  }

  saveNote(noteInput) {
    this.ensureSchema();
    const dek = this.#requireDek();
    const now = new Date().toISOString();
    const id = noteInput.id || crypto.randomUUID();

    return this.withDb((db) => {
      db.exec('BEGIN IMMEDIATE');
      try {
        const existing = cloneRow(db.prepare('SELECT * FROM notes WHERE id = ?').get(id));
        const existingTitle = existing ? decryptText(existing.title, dek) : '';
        const existingContent = existing ? decryptText(existing.content, dek) : '';

        const plainTitle = 'title' in noteInput ? String(noteInput.title ?? '') : existingTitle;
        const plainContent = 'content' in noteInput ? String(noteInput.content ?? '') : existingContent;
        const encTitle = encryptText(plainTitle, dek);
        const encContent = encryptText(plainContent, dek);

        const isChecklist =
          'isChecklist' in noteInput
            ? noteInput.isChecklist
              ? 1
              : 0
            : existing
              ? existing.is_checklist
              : 0;
        const color = normalizeColor(noteInput.color ?? existing?.color ?? 'default');
        const archived =
          'archived' in noteInput
            ? noteInput.archived
              ? 1
              : 0
            : existing
              ? existing.archived
              : 0;
        const trashed =
          'trashed' in noteInput
            ? noteInput.trashed
              ? 1
              : 0
            : existing
              ? existing.trashed
              : 0;
        let pinned =
          'pinned' in noteInput
            ? noteInput.pinned
              ? 1
              : 0
            : existing
              ? existing.pinned
              : 0;
        if (archived || trashed) pinned = 0;

        const trashedAt = trashed ? existing?.trashed_at || now : null;
        const position =
          typeof noteInput.position === 'number'
            ? noteInput.position
            : existing
              ? existing.position
              : Date.now();
        const createdAt = existing?.created_at || now;

        if (existing) {
          db.prepare(
            `UPDATE notes
             SET title = ?, content = ?, is_checklist = ?, color = ?, pinned = ?,
                 archived = ?, trashed = ?, trashed_at = ?, position = ?, updated_at = ?
             WHERE id = ?`
          ).run(encTitle, encContent, isChecklist, color, pinned, archived, trashed, trashedAt, position, now, id);
        } else {
          db.prepare(
            `INSERT INTO notes (
              id, title, content, is_checklist, color, pinned, archived, trashed,
              trashed_at, position, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          ).run(id, encTitle, encContent, isChecklist, color, pinned, archived, trashed, trashedAt, position, createdAt, now);
        }

        if (Array.isArray(noteInput.checklistItems)) {
          db.prepare('DELETE FROM checklist_items WHERE note_id = ?').run(id);
          const insertItem = db.prepare(
            'INSERT INTO checklist_items (id, note_id, text, checked, position) VALUES (?, ?, ?, ?, ?)'
          );
          noteInput.checklistItems.forEach((item, index) => {
            insertItem.run(
              item.id || crypto.randomUUID(),
              id,
              encryptText(String(item.text ?? ''), dek),
              item.checked ? 1 : 0,
              typeof item.position === 'number' ? item.position : index
            );
          });
        }

        if (Array.isArray(noteInput.labelIds)) {
          db.prepare('DELETE FROM note_labels WHERE note_id = ?').run(id);
          const insertLabelRel = db.prepare(
            'INSERT OR IGNORE INTO note_labels (note_id, label_id) VALUES (?, ?)'
          );
          for (const labelId of noteInput.labelIds) {
            if (labelId) {
              insertLabelRel.run(id, labelId);
            }
          }
        }

        if (Array.isArray(noteInput.newImages) && noteInput.newImages.length > 0) {
          const insertImg = db.prepare(
            'INSERT INTO note_images (id, note_id, mime_type, data, filename, created_at) VALUES (?, ?, ?, ?, ?, ?)'
          );
          for (const img of noteInput.newImages) {
            if (!img || !img.base64Data) continue;
            const buf = Buffer.from(img.base64Data, 'base64');
            insertImg.run(
              img.id || crypto.randomUUID(),
              id,
              String(img.mimeType || 'image/png'),
              buf,
              String(img.filename || ''),
              now
            );
          }
        }

        const hydrated = this.#hydrateNoteById(db, id, dek);
        db.exec('COMMIT');
        return hydrated;
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    });
  }

  patchNote(id, patch) {
    this.ensureSchema();
    const dek = this.#requireDek();
    const now = new Date().toISOString();

    return this.withDb((db) => {
      db.exec('BEGIN IMMEDIATE');
      try {
        const existing = cloneRow(db.prepare('SELECT * FROM notes WHERE id = ?').get(id));
        if (!existing) {
          db.exec('ROLLBACK');
          return null;
        }

        const plainTitle =
          'title' in patch ? String(patch.title ?? '') : decryptText(existing.title, dek);
        let plainContent =
          'content' in patch ? String(patch.content ?? '') : decryptText(existing.content, dek);
        let isChecklist = existing.is_checklist;
        const color = 'color' in patch ? normalizeColor(patch.color) : existing.color;
        let archived = 'archived' in patch ? (patch.archived ? 1 : 0) : existing.archived;
        let trashed = 'trashed' in patch ? (patch.trashed ? 1 : 0) : existing.trashed;
        let pinned = 'pinned' in patch ? (patch.pinned ? 1 : 0) : existing.pinned;

        if ('archived' in patch && archived === 1) {
          pinned = 0;
        }
        if ('pinned' in patch && pinned === 1 && archived === 1) {
          archived = 0;
        }
        if (trashed === 1) {
          pinned = 0;
        }

        const trashedAt = trashed === 1 ? existing.trashed_at || now : null;

        if ('isChecklist' in patch) {
          const wantChecklist = patch.isChecklist ? 1 : 0;
          if (wantChecklist === 1 && existing.is_checklist === 0) {
            isChecklist = 1;
            const lines = htmlToPlainLines(plainContent);
            db.prepare('DELETE FROM checklist_items WHERE note_id = ?').run(id);
            const insertItem = db.prepare(
              'INSERT INTO checklist_items (id, note_id, text, checked, position) VALUES (?, ?, ?, ?, ?)'
            );
            lines.forEach((line, idx) => {
              insertItem.run(crypto.randomUUID(), id, encryptText(line, dek), 0, idx);
            });
            plainContent = '';
          } else if (wantChecklist === 0 && existing.is_checklist === 1) {
            isChecklist = 0;
            const items = db
              .prepare('SELECT text FROM checklist_items WHERE note_id = ? ORDER BY position ASC')
              .all(id)
              .map(cloneRow);
            const plainLines = items.map((i) => decryptText(i.text, dek));
            plainContent = linesToRichHtml(plainLines);
            db.prepare('DELETE FROM checklist_items WHERE note_id = ?').run(id);
          }
        }

        db.prepare(
          `UPDATE notes
           SET title = ?, content = ?, is_checklist = ?, color = ?, pinned = ?,
               archived = ?, trashed = ?, trashed_at = ?, updated_at = ?
           WHERE id = ?`
        ).run(
          encryptText(plainTitle, dek),
          encryptText(plainContent, dek),
          isChecklist,
          color,
          pinned,
          archived,
          trashed,
          trashedAt,
          now,
          id
        );

        const hydrated = this.#hydrateNoteById(db, id, dek);
        db.exec('COMMIT');
        return hydrated;
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    });
  }

  toggleChecklistItem(noteId, itemId, checked) {
    this.ensureSchema();
    const dek = this.#requireDek();
    const now = new Date().toISOString();
    return this.withDb((db) => {
      db.exec('BEGIN IMMEDIATE');
      try {
        db.prepare('UPDATE checklist_items SET checked = ? WHERE id = ? AND note_id = ?').run(
          checked ? 1 : 0,
          itemId,
          noteId
        );
        db.prepare('UPDATE notes SET updated_at = ? WHERE id = ?').run(now, noteId);
        const hydrated = this.#hydrateNoteById(db, noteId, dek);
        db.exec('COMMIT');
        return hydrated;
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    });
  }

  duplicateNote(id) {
    this.ensureSchema();
    const dek = this.#requireDek();
    const now = new Date().toISOString();
    const newId = crypto.randomUUID();

    return this.withDb((db) => {
      db.exec('BEGIN IMMEDIATE');
      try {
        const src = cloneRow(db.prepare('SELECT * FROM notes WHERE id = ?').get(id));
        if (!src) {
          db.exec('ROLLBACK');
          return null;
        }

        const plainTitle = decryptText(src.title, dek);
        const plainContent = decryptText(src.content, dek);

        db.prepare(
          `INSERT INTO notes (
            id, title, content, is_checklist, color, pinned, archived, trashed,
            trashed_at, position, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          newId,
          encryptText(plainTitle, dek),
          encryptText(plainContent, dek),
          src.is_checklist,
          src.color,
          0,
          src.archived,
          0,
          null,
          Date.now(),
          now,
          now
        );

        const items = db
          .prepare('SELECT text, checked, position FROM checklist_items WHERE note_id = ? ORDER BY position ASC')
          .all(id)
          .map(cloneRow);
        const insertItem = db.prepare(
          'INSERT INTO checklist_items (id, note_id, text, checked, position) VALUES (?, ?, ?, ?, ?)'
        );
        for (const item of items) {
          const plainItem = decryptText(item.text, dek);
          insertItem.run(
            crypto.randomUUID(),
            newId,
            encryptText(plainItem, dek),
            item.checked,
            item.position
          );
        }

        const rels = db
          .prepare('SELECT label_id FROM note_labels WHERE note_id = ?')
          .all(id)
          .map(cloneRow);
        const insertRel = db.prepare('INSERT INTO note_labels (note_id, label_id) VALUES (?, ?)');
        for (const rel of rels) {
          insertRel.run(newId, rel.label_id);
        }

        const imgs = db
          .prepare('SELECT mime_type, data, filename FROM note_images WHERE note_id = ? ORDER BY created_at ASC')
          .all(id)
          .map(cloneRow);
        const insertImg = db.prepare(
          'INSERT INTO note_images (id, note_id, mime_type, data, filename, created_at) VALUES (?, ?, ?, ?, ?, ?)'
        );
        for (const img of imgs) {
          insertImg.run(crypto.randomUUID(), newId, img.mime_type, img.data, img.filename, now);
        }

        const hydrated = this.#hydrateNoteById(db, newId, dek);
        db.exec('COMMIT');
        return hydrated;
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    });
  }

  trashNote(id) {
    return this.patchNote(id, { trashed: true, pinned: false });
  }

  restoreNote(id) {
    return this.patchNote(id, { trashed: false });
  }

  deleteNoteForever(id) {
    this.ensureSchema();
    this.#requireDek();
    return this.withDb((db) => {
      const info = db.prepare('DELETE FROM notes WHERE id = ?').run(id);
      return Number(info.changes ?? 0) > 0;
    });
  }

  emptyTrash() {
    this.ensureSchema();
    this.#requireDek();
    return this.withDb((db) => {
      const info = db.prepare('DELETE FROM notes WHERE trashed = 1').run();
      return Number(info.changes ?? 0);
    });
  }

  addNoteImage(noteId, { mimeType, base64Data, filename }) {
    this.ensureSchema();
    const dek = this.#requireDek();
    const now = new Date().toISOString();
    const imgId = crypto.randomUUID();
    const buf = Buffer.from(base64Data, 'base64');

    return this.withDb((db) => {
      db.exec('BEGIN IMMEDIATE');
      try {
        const exists = db.prepare('SELECT id FROM notes WHERE id = ?').get(noteId);
        if (!exists) {
          db.exec('ROLLBACK');
          return null;
        }
        db.prepare(
          'INSERT INTO note_images (id, note_id, mime_type, data, filename, created_at) VALUES (?, ?, ?, ?, ?, ?)'
        ).run(imgId, noteId, String(mimeType || 'image/png'), buf, String(filename || ''), now);
        db.prepare('UPDATE notes SET updated_at = ? WHERE id = ?').run(now, noteId);
        const hydrated = this.#hydrateNoteById(db, noteId, dek);
        db.exec('COMMIT');
        return hydrated;
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    });
  }

  deleteNoteImage(imageId) {
    this.ensureSchema();
    const dek = this.#requireDek();
    const now = new Date().toISOString();
    return this.withDb((db) => {
      db.exec('BEGIN IMMEDIATE');
      try {
        const row = cloneRow(db.prepare('SELECT note_id FROM note_images WHERE id = ?').get(imageId));
        if (!row) {
          db.exec('ROLLBACK');
          return null;
        }
        db.prepare('DELETE FROM note_images WHERE id = ?').run(imageId);
        db.prepare('UPDATE notes SET updated_at = ? WHERE id = ?').run(now, row.note_id);
        const hydrated = this.#hydrateNoteById(db, row.note_id, dek);
        db.exec('COMMIT');
        return hydrated;
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    });
  }

  createLabel(name) {
    this.ensureSchema();
    this.#requireDek();
    const trimmed = String(name ?? '').trim();
    if (!trimmed) {
      throw new Error('Label name cannot be empty.');
    }
    const now = new Date().toISOString();
    return this.withDb((db) => {
      const existing = cloneRow(
        db.prepare('SELECT id, name, created_at FROM labels WHERE name = ? COLLATE NOCASE').get(trimmed)
      );
      if (existing) {
        return { id: existing.id, name: existing.name, createdAt: existing.created_at };
      }
      const id = crypto.randomUUID();
      db.prepare('INSERT INTO labels (id, name, created_at) VALUES (?, ?, ?)').run(id, trimmed, now);
      return { id, name: trimmed, createdAt: now };
    });
  }

  renameLabel(id, name) {
    this.ensureSchema();
    this.#requireDek();
    const trimmed = String(name ?? '').trim();
    if (!trimmed) {
      throw new Error('Label name cannot be empty.');
    }
    return this.withDb((db) => {
      const conflict = cloneRow(
        db
          .prepare('SELECT id FROM labels WHERE name = ? COLLATE NOCASE AND id != ?')
          .get(trimmed, id)
      );
      if (conflict) {
        throw new Error(`A label named "${trimmed}" already exists.`);
      }
      db.prepare('UPDATE labels SET name = ? WHERE id = ?').run(trimmed, id);
      const updated = cloneRow(db.prepare('SELECT id, name, created_at FROM labels WHERE id = ?').get(id));
      return updated ? { id: updated.id, name: updated.name, createdAt: updated.created_at } : null;
    });
  }

  deleteLabel(id) {
    this.ensureSchema();
    this.#requireDek();
    return this.withDb((db) => {
      const info = db.prepare('DELETE FROM labels WHERE id = ?').run(id);
      return Number(info.changes ?? 0) > 0;
    });
  }

  setNoteLabels(noteId, labelIds) {
    this.ensureSchema();
    const dek = this.#requireDek();
    const now = new Date().toISOString();
    return this.withDb((db) => {
      db.exec('BEGIN IMMEDIATE');
      try {
        db.prepare('DELETE FROM note_labels WHERE note_id = ?').run(noteId);
        const insertRel = db.prepare(
          'INSERT OR IGNORE INTO note_labels (note_id, label_id) VALUES (?, ?)'
        );
        for (const labelId of labelIds || []) {
          if (labelId) insertRel.run(noteId, labelId);
        }
        db.prepare('UPDATE notes SET updated_at = ? WHERE id = ?').run(now, noteId);
        const hydrated = this.#hydrateNoteById(db, noteId, dek);
        db.exec('COMMIT');
        return hydrated;
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    });
  }

  validateSqliteFile(filePath) {
    const resolved = path.resolve(filePath);
    if (!fs.existsSync(resolved)) {
      throw new Error('Selected database file does not exist.');
    }
    const stat = fs.statSync(resolved);
    if (!stat.isFile()) {
      throw new Error('Selected path is not a file.');
    }
    if (stat.size < 100) {
      throw new Error('Selected file is empty or too small to be a valid SQLite database.');
    }

    const header = Buffer.alloc(16);
    const fd = fs.openSync(resolved, 'r');
    try {
      const bytesRead = fs.readSync(fd, header, 0, 16, 0);
      if (bytesRead < 16 || !header.equals(SQLITE_HEADER)) {
        throw new Error('Selected file is not a valid SQLite 3 database.');
      }
    } finally {
      fs.closeSync(fd);
    }

    const checkDb = new DatabaseSync(resolved, { readOnly: true });
    try {
      const result = cloneRow(checkDb.prepare('PRAGMA integrity_check;').get());
      const status = result ? Object.values(result)[0] : '';
      if (String(status).toLowerCase() !== 'ok') {
        throw new Error(`Database integrity check failed: ${status}`);
      }
    } finally {
      try {
        checkDb.close();
      } catch {
        // Ignore close errors
      }
    }
  }

  replaceDatabaseFile(sourcePath, backupDir) {
    const resolvedSource = path.resolve(sourcePath);
    if (resolvedSource === path.resolve(this.dbPath)) {
      throw new Error('Selected file is already the active database.');
    }

    this.validateSqliteFile(resolvedSource);

    let prevDek = null;
    let prevAuthMeta = null;
    if (this._dek && fs.existsSync(this.dbPath)) {
      try {
        prevAuthMeta = this.withDb((db) => this.#readAuthMetaWithHandle(db));
        if (this.#dekMatchesMeta(this._dek, prevAuthMeta)) {
          prevDek = Buffer.from(this._dek);
        }
      } catch {
        prevAuthMeta = null;
      }
    }

    let backupPath = null;
    if (fs.existsSync(this.dbPath)) {
      const stat = fs.statSync(this.dbPath);
      if (stat.size > 0) {
        const effectiveBackupDir = backupDir || path.join(path.dirname(this.dbPath), 'backups');
        fs.mkdirSync(effectiveBackupDir, { recursive: true });
        const stamp = new Date().toISOString().replace(/[:.]/g, '-');
        backupPath = path.join(effectiveBackupDir, `slabnotes-backup-${stamp}.db`);
        fs.copyFileSync(this.dbPath, backupPath);
      }
    }

    fs.mkdirSync(path.dirname(this.dbPath), { recursive: true });
    fs.copyFileSync(resolvedSource, this.dbPath);

    for (const suffix of ['-wal', '-shm']) {
      const targetSidecar = `${this.dbPath}${suffix}`;
      const sourceSidecar = `${resolvedSource}${suffix}`;
      if (fs.existsSync(sourceSidecar)) {
        fs.copyFileSync(sourceSidecar, targetSidecar);
      } else if (fs.existsSync(targetSidecar)) {
        try {
          fs.unlinkSync(targetSidecar);
        } catch {
          // Ignore
        }
      }
    }

    this._lastSig = null;
    this._schemaSignature = null;
    this.ensureSchema();

    const autoEncrypted = this.#syncEncryptionAfterPathSwitch(prevDek, prevAuthMeta);
    if (prevDek) prevDek.fill(0);

    const authState = this.getAuthState();
    if (authState.status === 'unlocked') {
      return {
        authState,
        ...this.getAllData(),
        backupPath,
        autoEncrypted,
      };
    }

    return {
      authState,
      notes: [],
      labels: [],
      dbInfo: this.getDbInfo(),
      backupPath,
      autoEncrypted: false,
    };
  }

  exportDatabaseFile(targetPath) {
    const resolvedTarget = path.resolve(targetPath);
    if (resolvedTarget === path.resolve(this.dbPath)) {
      throw new Error('Cannot export directly onto the currently active database path.');
    }
    this.ensureSchema();
    fs.mkdirSync(path.dirname(resolvedTarget), { recursive: true });
    if (fs.existsSync(resolvedTarget)) {
      fs.unlinkSync(resolvedTarget);
    }
    const escaped = resolvedTarget.replace(/'/g, "''");
    this.withDb((db) => {
      db.exec(`VACUUM INTO '${escaped}'`);
    });
    return {
      exportedPath: resolvedTarget,
      sizeBytes: fs.statSync(resolvedTarget).size,
    };
  }
}

module.exports = { DatabaseManager, htmlToPlainLines, linesToRichHtml };
