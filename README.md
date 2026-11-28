# SlabNotes

**SlabNotes** is a lightweight, Google Keep–style Windows desktop note-taking application with client-side encryption and a single-file SQLite database for effortless migration across systems.

---

## Features

- **Google Keep–Style Workspace**: Masonry grid and single-column list views, 12 note colors, Light & Dark themes, pinning, archiving, trash with undo, and custom labels.
- **Formatting & Checklists**: Minimal formatting bar (`H1`, `H2`, **Bold**, *Italic*, <u>Underline</u>, Clear formatting) plus interactive checklists with one-click conversion between text notes and checklists.
- **Image Attachments**: Attach images via file picker, drag-and-drop, or clipboard paste—stored directly inside the database file.
- **Password Lock & Encryption**:
  - Protects the app with a password on launch and manual lock (`Ctrl+L`).
  - Encrypts note titles, formatted note bodies, and checklist items with **AES-256-GCM** before saving to SQLite.
  - Generates a one-time **Recovery Key** on setup to reset a forgotten password.
- **Portable Single-File Migration**:
  - Uses SQLite rollback journal mode (`DELETE`) with no `-wal`/`-shm` sidecar files and no idle file locks.
  - Copy `slabnotes.db` to another Windows PC, or use **Data Settings → Replace Data / Export Backup** inside the app to migrate without recreating any data.

---

## Download Built Application

Pre-built Windows executables are published automatically on every push to `main` under **GitHub Releases**:

👉 **[Download Latest Release](https://github.com/supriya-mondal/notesapp/releases/latest)**

Two options are provided in each release:
- **`SlabNotes-Setup-<version>.exe`** — Windows Setup Wizard (lets you choose any installation folder, creates Start Menu & Desktop shortcuts, and includes an uninstaller).
- **`SlabNotes-Portable-<version>.exe`** — Standalone portable executable (runs directly without installation; stores `slabnotes.db` in a `data/` folder alongside the `.exe`).

> **Note:** Because releases are unsigned, Windows SmartScreen may show an *"Unknown publisher"* prompt on first launch—click **More info → Run anyway** to proceed.

---

## Building Locally

### Prerequisites
- **Windows 10 / 11 (x64)**
- **Node.js 22+** (required for built-in `node:sqlite`) and **npm**

### 1. Install Dependencies
```powershell
git clone https://github.com/supriya-mondal/notesapp.git
cd notesapp
npm install
```

### 2. Run in Development Mode
Starts Vite on port `5173` and launches Electron:
```powershell
npm run dev
```

### 3. Run Tests
Runs the encryption, recovery, and cross-system database migration test suite:
```powershell
npm test
```

### 4. Build & Package Windows Executables
- **Production build + run locally:**
  ```powershell
  npm start
  ```
- **Build Windows Installer (`release/SlabNotes-Setup-*.exe`):**
  ```powershell
  npm run dist:installer
  ```
- **Build Portable Executable (`release/SlabNotes-Portable.exe`):**
  ```powershell
  npm run dist:win
  ```
- **Build Both Installer & Portable:**
  ```powershell
  npm run build
  npx electron-builder --win nsis portable
  ```
- **Regenerate App Icons (`build/icon.ico`, `electron/icon.ico`):**
  ```powershell
  npm run gen:icons
  ```
