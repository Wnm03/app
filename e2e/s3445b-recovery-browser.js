// E2E browser nyata (opt-in) S3445b: panel Pemulihan Data. BACKUP=/path/backup.json node e2e/s3445b-recovery-browser.js
'use strict';
const fs = require('node:fs'), path = require('node:path');
process.env.ROOT = path.resolve(process.env.ROOT || path.join(__dirname, '..'));
const harness = require('./dana-proyek-browser/harness');
const BK = JSON.parse(fs.readFileSync(process.env.BACKUP, 'utf8'));
const SHOTS = process.env.E2E_SHOTS || '';
const res = [];
const ck = (n, ok, d) => { res.push({ n, ok: !!ok }); console.log((ok ? '✓ ' : '✗ ') + n + (d !== undefined ? '  → ' + JSON.stringify(d).slice(0, 220) : '')); };
const COLS = ['transactions', 'vehicles', 'accounts', 'servisLogs', 'partsStock', 'bbmLogs', 'kmLogs', 'jalanLogs', 'archiveHistory'];
(async () => {
  const H = await harness.start({ width: 390, height: 844 }, true);
  const { p, errs } = H; const sleep = (ms) => p.waitForTimeout(ms); const ev = (f, a) => p.evaluate(f, a);
  const shot = async (n) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 's3445b-' + n + '.png') }); };
  const booted = () => p.waitForFunction(() => { const m = document.getElementById('mainApp'); return m && getComputedStyle(m).display !== 'none'; }, null, { timeout: 25000 });
  // siapkan kondisi "storage kosong tapi catatan lama pernah berisi" persis seperti laporan pengguna
  const seed = async (withSnap) => {
    // pasang blokir simpan DULU lalu beri waktu penulisan mirror yang sedang berjalan selesai; kalau tidak, tulisan async halaman hidup
    // menimpa seed kosong dan app sah boot dari mirror IndexedDB yang penuh (tes flaky, bukan bug app).
    await ev(() => { window.__kwPersistenceRecoveryRequired = true; }); await sleep(1500);
    await ev(async ([bk, cols, withSnap]) => {
      const blank = JSON.stringify({ schemaVersion: bk.schemaVersion, transactions: [], accounts: [], vehicles: [] });
      localStorage.setItem('kw_v4', blank); await IDBStore.set('kw_v4_mirror', blank);
      const hw = { build: 'x' }; cols.forEach((k) => { hw[k] = (bk[k] || []).length; });
      localStorage.setItem('kw_v4_continuity_highwater_v1', JSON.stringify(hw)); localStorage.setItem('kw_setup', '1');
      const m = JSON.parse(localStorage.getItem('kw_v4_runtime_meta') || '{}'); m.build = 'build-lama'; localStorage.setItem('kw_v4_runtime_meta', JSON.stringify(m));
      if (withSnap) { await IDBStore.set('kw_v4_autosnap_0', JSON.stringify(bk)); await IDBStore.set('kw_v4_autosnap_meta', JSON.stringify([{ slot: 0, t: Date.now() - 86400000, reason: 'harian', tx: bk.transactions.length, bytes: 1 }])); }
    }, [BK, COLS, withSnap]);
    // halaman yang masih hidup menyimpan ulang D saat reload/pagehide dan menimpa seed; flag pemulihan memblokir save/saveFlush.
    await ev(() => { window.__kwPersistenceRecoveryRequired = true; });
  };
  try {
    // ===== Skenario A: ada salinan lokal otomatis =====
    await seed(true); await p.reload(); await sleep(5000);
    ck('A: mode pemulihan aktif & dashboard tetap terkunci', await ev(() => window.__kwPersistenceRecoveryRequired === true && getComputedStyle(document.getElementById('mainApp')).display === 'none'));
    ck('A: panel pemulihan tampil di atas layar', await ev(() => { const r = document.getElementById('kwRecoveryPanel'); return !!r && r.getBoundingClientRect().height > 600; }));
    const rows = await ev(() => Array.from(document.querySelectorAll('#kwRecoveryPanel button[data-rec="restore"]')).map((b) => b.getAttribute('data-id')));
    ck('A: salinan lokal otomatis terdaftar & bisa dipulihkan', rows.includes('snap-0'), rows);
    const txt = await ev(() => document.getElementById('kwRecoveryPanel').innerText);
    ck('A: menampilkan jumlah transaksi salinan', new RegExp(BK.transactions.length + ' transaksi').test(txt));
    await shot('01-panel');
    await ev(() => document.querySelector('#kwRecoveryPanel button[data-rec="restore"][data-id="snap-0"]').click()); await sleep(300);
    ck('A: ada konfirmasi sebelum menimpa (belum ada perubahan storage)', await ev(() => getComputedStyle(document.getElementById('kwRecConfirm')).display !== 'none' && (JSON.parse(localStorage.getItem('kw_v4')).transactions || []).length === 0));
    await shot('02-konfirmasi');
    await ev(() => document.getElementById('kwRecYes').click());
    await p.waitForNavigation({ timeout: 15000 }).catch(() => {}); await booted(); await sleep(1500);
    const a = await ev(() => ({ tx: (D.transactions || []).length, acc: (D.accounts || []).length, recovery: window.__kwPersistenceRecoveryRequired === true, panel: !!document.getElementById('kwRecoveryPanel'), modal: /Pemulihan Data Diperlukan/.test(document.body.innerText) }));
    ck('A: setelah pulih → dashboard terbuka dengan seluruh transaksi', a.tx === BK.transactions.length && a.acc === BK.accounts.length && !a.recovery && !a.panel && !a.modal, a);
    await shot('03-dashboard');
    await p.reload(); await booted(); await sleep(1200);
    ck('A: reload berikutnya tetap normal (penjaga kontinuitas tidak memicu lagi)', await ev((n) => (D.transactions || []).length === n && window.__kwPersistenceRecoveryRequired !== true, BK.transactions.length));
    const prev = await ev(async () => { try { return await IDBStore.get('kw_v4_mirror') ? true : false; } catch (e) { void e; return false; } });
    ck('A: mirror IndexedDB ikut terisi', prev);

    // ===== Skenario B: tanpa salinan lokal → restore dari file backup =====
    await seed(false); await ev(async () => { await IDBStore.set('kw_v4_autosnap_meta', '[]'); await IDBStore.set('kw_v4_autosnap_0', ''); }); await p.reload(); await sleep(5000);
    console.log('B dbg', JSON.stringify(await ev(() => ({ rec: window.__kwPersistenceRecoveryRequired, panel: !!document.getElementById('kwRecoveryPanel'), btns: Array.from(document.querySelectorAll('#kwRecoveryPanel button[data-rec="restore"]')).map((b) => b.dataset.id), txt: (document.getElementById('kwRecoveryPanel') || document.body).innerText.slice(0, 300) }))));
    ck('B: panel tampil tanpa salinan yang bisa dipulihkan', await ev(() => !!document.getElementById('kwRecoveryPanel') && document.querySelectorAll('#kwRecoveryPanel button[data-rec="restore"]').length === 0));
    // file salah ditolak
    const bad = path.join(require('os').tmpdir(), 'bukan-backup.json'); fs.writeFileSync(bad, '{"halo":1}');
    await p.setInputFiles('#kwRecFile', bad); await sleep(500);
    ck('B: file bukan backup ditolak dengan pesan, storage tak berubah', await ev(() => /bukan (JSON )?backup/i.test(document.getElementById("kwRecMsg").textContent) && (JSON.parse(localStorage.getItem('kw_v4')).transactions || []).length === 0));
    const good = process.env.BACKUP;
    await p.setInputFiles('#kwRecFile', good); await sleep(800);
    ck('B: file backup valid → muncul konfirmasi dengan jumlah transaksi', await ev((n) => getComputedStyle(document.getElementById('kwRecConfirm')).display !== 'none' && document.getElementById('kwRecConfirm').innerText.includes(n + ' transaksi'), BK.transactions.length));
    await ev(() => document.getElementById('kwRecYes').click());
    await p.waitForNavigation({ timeout: 15000 }).catch(() => {}); await booted(); await sleep(1500);
    ck('B: setelah restore dari file → dashboard terbuka & data lengkap', await ev((n) => (D.transactions || []).length === n && window.__kwPersistenceRecoveryRequired !== true && !document.getElementById('kwRecoveryPanel'), BK.transactions.length));
    // fungsi inti app tetap jalan setelah pemulihan: simpan tidak diblokir
    ck('B: save() tidak lagi diblokir', await ev(() => save() !== false));

    // ===== Skenario C: unduh salinan mentah =====
    await seed(true); await p.reload(); await sleep(5000);
    const dl = p.waitForEvent('download', { timeout: 8000 }).catch(() => null);
    await ev(() => document.querySelector('#kwRecoveryPanel button[data-rec="dl"]').click());
    const d = await dl;
    ck('C: tombol Unduh memulai unduhan berkas .json', !!d && /\.json$/.test(d.suggestedFilename()), d && d.suggestedFilename());
    const real = errs.filter((e) => !/favicon|ERR_FAILED|Failed to load resource|\[KW Persistence\]|Boot dihentikan/.test(e));
    ck('Tidak ada error JS tak terduga', real.length === 0, real);
  } catch (e) { console.log('ERROR harness:', e.stack || e); res.push({ n: 'harness', ok: false }); }
  await H.close();
  const bad = res.filter((x) => !x.ok).length;
  console.log('\n' + (res.length - bad) + '/' + res.length + ' lulus' + (bad ? ' — ' + bad + ' GAGAL' : ''));
  process.exit(bad ? 1 : 0);
})();
