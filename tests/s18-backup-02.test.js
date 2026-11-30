'use strict';
// S18-BACKUP-02 (+Obs #5/#7; harness h19, h22-5/7): D.lastBackup rusak/masa depan = 'never'; guard null; presenter "-".
const test = require('node:test');
const assert = require('node:assert');
const { loadSource } = require('./helpers/loadSource');

const mkHealth = (D) => loadSource(['modules/shared/backup-history-api.js', 'modules/shared/backup-health-api.js'], { D }, ['BackupHealthAPI']).BackupHealthAPI;

test('S18-BACKUP-02: tanggal rusak -> level never (bukan "aman (NaN hari)")', () => {
  const s = mkHealth({ lastBackup: 'bukan-tanggal' }).status();
  assert.strictEqual(s.level, 'never');
  assert.ok(!/NaN/.test(s.label));
});
test('S18-BACKUP-02: tanggal masa depan -> level never', () => {
  const s = mkHealth({ lastBackup: new Date(Date.now() + 3 * 864e5).toISOString() }).status();
  assert.strictEqual(s.level, 'never');
  assert.strictEqual(s.days, null);
});
test('S18-BACKUP-02: kontrol 8 hari lalu = overdue, 1 hari lalu = ok, kosong = never', () => {
  assert.strictEqual(mkHealth({ lastBackup: new Date(Date.now() - 8 * 864e5).toISOString() }).status().level, 'overdue');
  assert.strictEqual(mkHealth({ lastBackup: new Date(Date.now() - 864e5).toISOString() }).status().level, 'ok');
  assert.strictEqual(mkHealth({ lastBackup: 0 }).status().level, 'never');
});

function loadRestore(D, ids, extra = {}) {
  const calls = { auto: 0 };
  const ctx = Object.assign({
    D, SCHEMA_VERSION: 12, toast() {}, save() {}, closeModal() {}, uid: () => 'u1', todayStr: () => '2026-11-28', _saveGuards: {},
    document: { getElementById: (i) => ids[i] || null },
  }, extra);
  const c = loadSource(['modules/shared/backup-restore.js'], ctx, ['checkBackup']);
  return c;
}
const el = () => ({ value: '', style: {}, classList: { add() {}, remove() {}, toggle() {} }, innerHTML: '', textContent: '' });

test('S18-BACKUP-02: checkBackup() tanpa #backupBadge/#lastBackup tidak melempar (D.lastBackup kosong/rusak/valid)', () => {
  for (const lb of [null, 'rusak', new Date(Date.now() + 5 * 864e5).toISOString(), new Date(Date.now() - 9 * 864e5).toISOString(), new Date().toISOString()]) {
    const c = loadRestore({ lastBackup: lb, backupHistory: [] }, { backupBanner: el() }, { _autoBackupIfOverdue() {} });
    assert.doesNotThrow(() => c.checkBackup(), 'lastBackup=' + lb);
  }
});
test('S18-BACKUP-02: checkBackup() D.lastBackup rusak/masa depan memperlakukan seperti never (banner tampil, badge terisi)', () => {
  for (const lb of ['rusak', new Date(Date.now() + 5 * 864e5).toISOString()]) {
    const ids = { backupBanner: el(), backupBadge: el(), lastBackup: el() };
    let removed = 0; ids.backupBanner.classList.remove = () => { removed++; };
    const c = loadRestore({ lastBackup: lb, backupHistory: [] }, ids, { _autoBackupIfOverdue() {} });
    c.checkBackup();
    assert.strictEqual(removed, 1, 'banner dimunculkan');
    assert.ok(ids.backupBadge.innerHTML.includes('Backup'));
    assert.strictEqual(ids.lastBackup.textContent, '', 'tidak menulis "Invalid Date"');
  }
});
test('S18-BACKUP-02: BackupHistoryPresenter._row timestamp tak valid -> "-" (bukan Invalid Date)', () => {
  const P = loadSource(['modules/shared/backup-history-presenter.js'], { escapeHtml: (s) => String(s) }, ['BackupHistoryPresenter']).BackupHistoryPresenter;
  const html = P._row({ timestamp: 'rusak', status: 'success', done: ['keuangan'] });
  assert.ok(!html.includes('Invalid Date'));
  assert.ok(html.includes('>-<'));
});
