'use strict';
// S18-BACKUP-03 (harness h20-A): runBackup tanpa modul terpilih tidak boleh mengunduh / mengubah lastBackup / mencatat riwayat.
const test = require('node:test');
const assert = require('node:assert');
const { loadSource } = require('./helpers/loadSource');

function setup() {
  const toasts = [], hist = [], dl = [];
  const el = (v) => ({ value: v, style: {}, classList: { add() {}, remove() {}, toggle() {} }, innerHTML: '', textContent: '' });
  const ids = { bPeriode: el('selamanya'), bTipe: el('semua'), bFormat: el('json'), bCustomRange: el(''), backupBadge: el(''), lastBackup: el(''), backupBanner: el('') };
  const ctx = {
    Blob: function (p, o) { this.parts = p; this.type = o && o.type; },
    document: { getElementById: (i) => ids[i] || null },
    toast: (m) => toasts.push(m), save() {}, closeModal() {}, SCHEMA_VERSION: 12,
    PWAProductionHardening: { downloadBlob: (b, n) => { dl.push({ n, b }); return true; } },
    BackupHistoryAPI: { recordEntry: (e) => hist.push(e) },
    D: { transactions: [], accounts: [{ id: 'a1', name: 'Kas' }], lastBackup: null, backupHistory: [] },
    uid: () => 'u1', todayStr: () => '2026-11-28', _saveGuards: {},
  };
  const c = loadSource(['modules/shared/backup-restore.js'], ctx, ['runBackup', 'toggleBackupModule']);
  return { c, ctx, toasts, hist, dl };
}

const MODS = ['keuangan', 'carnotes', 'shop', 'aset', 'renov', 'pensiunZakat', 'habit', 'lain'];
const stubEl = { classList: { toggle() {} } };

test('S18-BACKUP-03: semua modul dimatikan -> peringatan, tanpa unduh, lastBackup tetap, tanpa riwayat', () => {
  const { c, ctx, toasts, hist, dl } = setup();
  MODS.forEach((m) => c.toggleBackupModule(m, stubEl)); // default semua aktif -> semua nonaktif
  c.runBackup();
  assert.ok(toasts.some((x) => /minimal 1 modul/.test(x)), JSON.stringify(toasts));
  assert.strictEqual(dl.length, 0, 'tidak mengunduh');
  assert.strictEqual(ctx.D.lastBackup, null, 'lastBackup tidak berubah');
  assert.strictEqual(hist.length, 0, 'tidak mencatat riwayat');
});

test('S18-BACKUP-03: kontrol — satu modul aktif tetap mengunduh & mencatat riwayat', () => {
  const { c, toasts, hist, dl } = setup();
  MODS.filter((m) => m !== 'keuangan').forEach((m) => c.toggleBackupModule(m, stubEl));
  c.runBackup();
  assert.ok(!toasts.some((x) => /minimal 1 modul/.test(x)));
  assert.strictEqual(dl.length, 1);
  assert.strictEqual(hist.length, 1);
});
