'use strict';
// S18-Observation #4: backup Google Drive yang berhasil (tanpa file lokal) ikut mereset D.lastBackup; sumber dicatat di riwayat.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const { loadSource } = require('./helpers/loadSource');

function setup({ driveOk, localOk = false }) {
  const toasts = [];
  const D = { lastBackup: null, backupHistory: [] };
  const el = { classList: { add() {} }, textContent: '', innerHTML: '', disabled: false };
  const ctx = {
    D, toast: (m) => toasts.push(m), save: () => true, console: { error() {}, log() {}, warn() {} },
    document: { getElementById: () => el },
    _saveGuards: {}, _scanBtnBusy() {}, _scanBtnIdle() {}, _sanitizeBackupError: (e) => String(e && e.message || e),
    gdriveAccessToken: 'tok', _uploadBackupToDriveInner: async () => { if (!driveOk) throw new Error('drive gagal'); return true; },
    _sheetsSyncInner: async () => true, Blob: class {}, _downloadBackupBlob: () => localOk, _backupTodayStr: () => '2026-11-29',
  };
  const c = loadSource(['modules/shared/backup-history-api.js', 'modules/shared/backup-restore.js'], ctx, ['runFullBackup']);
  return { D, toasts, run: c.runFullBackup };
}

test('S18-Obs4: file lokal gagal, Drive sukses -> lastBackup terisi, riwayat source=drive', async () => {
  const s = setup({ driveOk: true });
  await s.run();
  assert.ok(s.D.lastBackup && !Number.isNaN(new Date(s.D.lastBackup).getTime()));
  assert.strictEqual(s.D.backupHistory[0].source, 'drive');
  assert.strictEqual(s.D.backupHistory[0].status, 'partial');
});

test('S18-Obs4: kontrol — file lokal dan Drive sama-sama gagal -> lastBackup tetap null, tanpa source', async () => {
  const s = setup({ driveOk: false });
  await s.run();
  assert.strictEqual(s.D.lastBackup, null);
  assert.ok(!s.D.backupHistory[0].source);
});

test('S18-Obs4: jalur file lokal tetap mencatat source=lokal (kontrak source-level)', () => {
  const src = fs.readFileSync('modules/shared/backup-restore.js', 'utf8');
  assert.match(src, /_backupSource=done\.includes\('File lokal \(JSON\)'\)\?'lokal'/);
});
