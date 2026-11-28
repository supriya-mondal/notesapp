'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { DatabaseManager } = require('../electron/db-manager.cjs');
const { SettingsStore } = require('../electron/settings-store.cjs');
const {
  isEncryptedString,
  generateDek,
  generateRecoveryKey,
  normalizeRecoveryKey,
  encryptText,
  decryptText,
} = require('../electron/crypto-manager.cjs');

const SAMPLE_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test('crypto-manager AES-256-GCM encryption, tamper rejection, and recovery key normalization', () => {
  const dek = generateDek();
  const cipher = encryptText('<h1>Top Secret</h1><b>Bold</b>', dek);
  assert.equal(isEncryptedString(cipher), true);
  assert.equal(cipher.includes('Secret'), false);
  assert.equal(decryptText(cipher, dek), '<h1>Top Secret</h1><b>Bold</b>');

  // Tampering fails authentication tag
  const tampered = cipher.slice(0, -4) + 'AAAA';
  assert.throws(() => decryptText(tampered, dek));

  const recKey = generateRecoveryKey();
  assert.match(recKey, /^SLAB-([A-Z2-9]{4}-){5}[A-Z2-9]{4}$/);
  assert.equal(normalizeRecoveryKey(recKey.toLowerCase().replace(/-/g, ' ')), recKey);
});

test('encrypts note title, formatted body, and checklists in SQLite while keeping labels and images unencrypted', (t) => {
  const dir = makeTempDir('slabnotes-enc-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  const dbPath = path.join(dir, 'slabnotes.db');
  const manager = new DatabaseManager(dbPath);
  assert.equal(manager.getAuthState().status, 'needs_setup');

  // Locked before password setup
  assert.throws(() => manager.getAllData(), /locked/i);

  const setupRes = manager.setupPassword('MasterPass#1');
  assert.equal(setupRes.authState.status, 'unlocked');
  assert.match(setupRes.recoveryKey, /^SLAB-/);

  const label = manager.createLabel('Finance');
  const note = manager.saveNote({
    title: 'Q4 Tax Checklist',
    content: '<h1>Quarterly</h1><b>Important</b> <u>Review</u>',
    color: 'mint',
    pinned: true,
    labelIds: [label.id],
    newImages: [{ mimeType: 'image/png', base64Data: SAMPLE_PNG_BASE64, filename: 'receipt.png' }],
  });

  const checklistNote = manager.saveNote({
    title: 'Groceries',
    isChecklist: true,
    checklistItems: [
      { text: 'Oat Milk', checked: false, position: 0 },
      { text: 'Espresso Beans', checked: true, position: 1 },
    ],
  });

  assert.equal(note.title, 'Q4 Tax Checklist');
  assert.equal(note.content, '<h1>Quarterly</h1><b>Important</b> <u>Review</u>');
  assert.equal(checklistNote.checklistItems[0].text, 'Oat Milk');

  // Inspect raw SQLite file directly without DatabaseManager
  const rawDb = new DatabaseSync(dbPath, { readOnly: true });
  try {
    const modeRow = rawDb.prepare('PRAGMA journal_mode;').get();
    assert.equal(String(modeRow.journal_mode).toLowerCase(), 'delete');

    const rawNote = rawDb.prepare('SELECT title, content FROM notes WHERE id = ?').get(note.id);
    assert.equal(isEncryptedString(rawNote.title), true);
    assert.equal(isEncryptedString(rawNote.content), true);
    assert.equal(rawNote.title.includes('Tax'), false);
    assert.equal(rawNote.content.includes('Quarterly'), false);

    const rawItems = rawDb
      .prepare('SELECT text FROM checklist_items WHERE note_id = ?')
      .all(checklistNote.id);
    assert.equal(rawItems.length, 2);
    for (const item of rawItems) {
      assert.equal(isEncryptedString(item.text), true);
      assert.equal(item.text.includes('Milk'), false);
      assert.equal(item.text.includes('Espresso'), false);
    }

    // Labels and images remain unencrypted as configured
    const rawLabel = rawDb.prepare('SELECT name FROM labels WHERE id = ?').get(label.id);
    assert.equal(rawLabel.name, 'Finance');

    const rawImg = rawDb.prepare('SELECT data FROM note_images WHERE note_id = ?').get(note.id);
    assert.equal(Buffer.from(rawImg.data).toString('base64'), SAMPLE_PNG_BASE64);
  } finally {
    rawDb.close();
  }

  assert.equal(fs.existsSync(`${dbPath}-wal`), false);
  assert.equal(fs.existsSync(`${dbPath}-shm`), false);
});

test('lock/unlock, wrong password rejection, password change, and one-time recovery key rotation', (t) => {
  const dir = makeTempDir('slabnotes-auth-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  const dbPath = path.join(dir, 'slabnotes.db');
  const manager = new DatabaseManager(dbPath);
  const { recoveryKey } = manager.setupPassword('FirstPass99');
  const saved = manager.saveNote({
    title: 'Private Note',
    content: '<h2>Subheading</h2><i>Italicized</i>',
  });

  // Lock and reject access until unlocked
  const lockedState = manager.lock();
  assert.equal(lockedState.status, 'locked');
  assert.throws(() => manager.getAllData(), /locked/i);

  assert.throws(() => manager.unlockWithPassword('WrongPass'), /Incorrect password/);
  const unlocked = manager.unlockWithPassword('FirstPass99');
  assert.equal(unlocked.notes[0].content, '<h2>Subheading</h2><i>Italicized</i>');

  // Change password
  assert.throws(() => manager.changePassword('WrongCurrent', 'SecondPass88'), /incorrect/i);
  manager.changePassword('FirstPass99', 'SecondPass88');
  manager.lock();
  assert.throws(() => manager.unlockWithPassword('FirstPass99'), /Incorrect password/);
  manager.unlockWithPassword('SecondPass88');

  // Recover with one-time Recovery Key -> rotates to new one-time key
  manager.lock();
  const recovered = manager.resetPasswordWithRecoveryKey(recoveryKey, 'ThirdPass77');
  assert.equal(recovered.authState.status, 'unlocked');
  assert.equal(recovered.notes.find((n) => n.id === saved.id).title, 'Private Note');
  assert.notEqual(recovered.recoveryKey, recoveryKey);

  // Old recovery key must no longer work
  manager.lock();
  assert.throws(() => manager.resetPasswordWithRecoveryKey(recoveryKey, 'FourthPass66'), /Invalid Recovery Key/);
  const unlockedWithThird = manager.unlockWithPassword('ThirdPass77');
  assert.equal(unlockedWithThird.notes.length, 1);
});

test('cross-PC encrypted DB migration AND auto-encryption of imported unencrypted legacy DBs', (t) => {
  const root = makeTempDir('slabnotes-migrate-');
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const sysADir = path.join(root, 'pcA');
  const sysBDir = path.join(root, 'pcB');
  const legacyDir = path.join(root, 'legacy');
  fs.mkdirSync(sysADir, { recursive: true });
  fs.mkdirSync(sysBDir, { recursive: true });
  fs.mkdirSync(legacyDir, { recursive: true });

  // PC A creates encrypted DB
  const dbAPath = path.join(sysADir, 'slabnotes.db');
  const dbA = new DatabaseManager(dbAPath);
  dbA.setupPassword('PcASecret!');
  const tag = dbA.createLabel('Travel');
  dbA.saveNote({
    title: 'Itinerary',
    content: '<h1>Tokyo</h1><u>Flight JL44</u>',
    labelIds: [tag.id],
    isChecklist: false,
  });

  // PC B has its own password and DB
  const dbBPath = path.join(sysBDir, 'slabnotes.db');
  const dbB = new DatabaseManager(dbBPath);
  dbB.setupPassword('PcBSecret!');
  dbB.saveNote({ title: 'Local B', content: 'Old' });

  // Replace PC B's DB file with PC A's DB file via Explorer copy-paste
  fs.copyFileSync(dbAPath, dbBPath);
  assert.equal(dbB.hasExternalChange(), true);
  // PC B's old in-memory key does NOT match PC A's DB, so PC B locks and prompts for PC A's password
  assert.equal(dbB.getAuthState().status, 'locked');
  assert.throws(() => dbB.unlockWithPassword('PcBSecret!'), /Incorrect password/);
  const unlockedAonB = dbB.unlockWithPassword('PcASecret!');
  assert.equal(unlockedAonB.notes.length, 1);
  assert.equal(unlockedAonB.notes[0].title, 'Itinerary');
  assert.equal(unlockedAonB.notes[0].content, '<h1>Tokyo</h1><u>Flight JL44</u>');

  // Create an unencrypted legacy SQLite DB (no meta auth keys)
  const legacyPath = path.join(legacyDir, 'legacy.db');
  const rawLegacy = new DatabaseSync(legacyPath);
  rawLegacy.exec(`
    CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE notes (
      id TEXT PRIMARY KEY, title TEXT NOT NULL DEFAULT '', content TEXT NOT NULL DEFAULT '',
      is_checklist INTEGER NOT NULL DEFAULT 0, color TEXT NOT NULL DEFAULT 'default',
      pinned INTEGER NOT NULL DEFAULT 0, archived INTEGER NOT NULL DEFAULT 0,
      trashed INTEGER NOT NULL DEFAULT 0, trashed_at TEXT, position REAL NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL
    );
    CREATE TABLE checklist_items (
      id TEXT PRIMARY KEY, note_id TEXT NOT NULL, text TEXT NOT NULL DEFAULT '',
      checked INTEGER NOT NULL DEFAULT 0, position INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE labels (id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL);
    CREATE TABLE note_labels (note_id TEXT NOT NULL, label_id TEXT NOT NULL, PRIMARY KEY (note_id, label_id));
    CREATE TABLE note_images (
      id TEXT PRIMARY KEY, note_id TEXT NOT NULL, mime_type TEXT NOT NULL,
      data BLOB NOT NULL, filename TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL
    );
  `);
  rawLegacy
    .prepare(
      `INSERT INTO notes (id, title, content, is_checklist, color, pinned, archived, trashed, position, created_at, updated_at)
       VALUES ('n1', 'Legacy Plain Title', 'Legacy Plain Body', 0, 'default', 0, 0, 0, 1, '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z')`
    )
    .run();
  rawLegacy.close();

  // Import legacy unencrypted DB while dbB is unlocked -> auto-encrypts using dbB's active key!
  const replaced = dbB.replaceDatabaseFile(legacyPath, path.join(sysBDir, 'backups'));
  assert.equal(replaced.autoEncrypted, true);
  assert.equal(replaced.authState.status, 'unlocked');
  assert.equal(replaced.notes[0].title, 'Legacy Plain Title');

  // Verify on disk that legacy rows are now encrypted!
  const checkRaw = new DatabaseSync(dbBPath, { readOnly: true });
  try {
    const r = checkRaw.prepare("SELECT title, content FROM notes WHERE id = 'n1'").get();
    assert.equal(isEncryptedString(r.title), true);
    assert.equal(isEncryptedString(r.content), true);
    assert.equal(r.title.includes('Legacy'), false);
  } finally {
    checkRaw.close();
  }
});

test('SettingsStore resolves slabnotes.db portable path cleanly', (t) => {
  const dir = makeTempDir('slabnotes-settings-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  const portableDir = path.join(dir, 'portable-usb');
  fs.mkdirSync(portableDir, { recursive: true });
  const rootDb = path.join(portableDir, 'slabnotes.db');
  fs.writeFileSync(rootDb, 'placeholder');

  const store = new SettingsStore({
    configDir: path.join(dir, 'config'),
    appRoot: dir,
    userDataDir: path.join(dir, 'userData'),
    isPackaged: true,
    exePath: path.join(dir, 'temp', 'SlabNotes.exe'),
    portableDir,
  });

  assert.equal(store.resolveDbPath(), rootDb);
});
