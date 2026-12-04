// E2E (opt-in) S3117 — pratinjau sebelum/sesudah harga otomatis, backup asli. Jaringan DIMOCK; CSP asli aktif.
//   BACKUP=/path/backup.json node e2e/s3117-pratinjau-harga.js
// Exit: 0 lulus | 1 gagal | 2 error harness | 3 dilewati
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const BACKUP = process.env.BACKUP || process.env.E2E_BACKUP;
if (!BACKUP || !fs.existsSync(BACKUP)) { console.log('SKIP — set BACKUP=/path/backup.json'); process.exit(process.env.E2E_SKIP_OK === '1' ? 0 : 3); }
process.env.ROOT = path.resolve(process.env.ROOT || path.join(__dirname, '..'));
const harness = require('./dana-proyek-browser/harness');
const BK = JSON.parse(fs.readFileSync(BACKUP, 'utf8'));
const res = [];
const ck = (n, ok, d) => { res.push(!!ok); console.log((ok ? '✓ ' : '✗ ') + n + (d !== undefined ? '  → ' + JSON.stringify(d).slice(0, 240) : '')); };

(async () => {
  const H = await harness.start({ width: 390, height: 844 }, true);
  const { p, errs } = H; const ev = (f, a) => p.evaluate(f, a); const sleep = (ms) => p.waitForTimeout(ms);
  const goTab = async () => { await ev(() => { showPage('aset'); setAsetTab('investasi'); }); await sleep(500); };
  const tap = async (re) => {
    const sel = await ev((src) => { const r = new RegExp(src); const rows = [...document.querySelectorAll('#investmentHoldingList [data-action="InvestmentListUI.openModal"]')]; const row = rows.find((x) => r.test(x.querySelector('.tx-name').textContent)); if (!row) return null; row.setAttribute('data-e2e', 'tap'); return '[data-e2e="tap"]'; }, re);
    if (!sel) throw new Error('baris tidak ditemukan: ' + re);
    await p.click(sel); await sleep(400);
    await ev(() => document.querySelectorAll('[data-e2e]').forEach((x) => x.removeAttribute('data-e2e')));
  };
  const mock = { btc: 1200000000, calls: 0 };
  const cors = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };
  await p.route('https://api.coingecko.com/**', (r) => { mock.calls++; return r.fulfill({ status: 200, headers: cors, body: JSON.stringify({ bitcoin: { idr: mock.btc } }) }); });
  try {
    for (let i = 0; i < 3 && !(await ev(() => (D.investments || []).length >= 13)); i++) {
      await ev(async (bk) => { Object.keys(D).forEach((k) => delete D[k]); Object.assign(D, bk); localStorage.setItem('kw_v4', JSON.stringify(D)); try { await IDBStore.set('kw_v4_mirror', JSON.stringify(D)); } catch (e) { void e; } }, BK);
      await p.reload(); await p.waitForFunction(() => getComputedStyle(document.getElementById('mainApp')).display !== 'none'); await sleep(1200);
    }
    ck('Backup termuat (13 investasi)', await ev(() => (D.investments || []).length === 13));
    const before = await ev(() => D.investments.map((h) => [h.id, h.currentPrice]));
    await ev(() => { window._ask = []; window._askAns = false; window.askConfirm = async (m) => { window._ask.push(String(m)); return window._askAns; }; });
    await goTab(); await goTab();
    await tap('^BTC');
    ck('Tombol "Cek nilai" ada di modal', await ev(() => !!document.getElementById('investAutoPreviewBtn')));
    await p.selectOption('#investAutoProvider', 'crypto'); await sleep(200);
    await p.fill('#investAutoSymbol', 'BTC'); await p.fill('#investAutoFactor', '1');
    await p.click('#investAutoPreviewBtn'); await sleep(700);
    const t1 = await ev(() => document.getElementById('investAutoPreview').textContent);
    ck('Pratinjau faktor salah: tampil nilai lama → baru + peringatan sangat besar', /1200000000|1\.200\.000\.000|1,200,000,000/.test(t1) && /sangat besar/.test(t1), t1);
    ck('Pratinjau tidak mengubah data', await ev((b) => JSON.stringify(D.investments.map((h) => [h.id, h.currentPrice])) === JSON.stringify(b) && !D.investments.find((h) => h.name === 'BTC').autoPrice, before));
    mock.btc = 154000000; // × 0,0003 = 46.200 (≈ nilai lama 46.353, rasio wajar)
    await p.fill('#investAutoFactor', '0,0003');
    await p.click('#investAutoPreviewBtn'); await sleep(700);
    const t2 = await ev(() => document.getElementById('investAutoPreview').textContent);
    ck('Pratinjau faktor benar: 46.200 tanpa peringatan, tanpa "Rp Rp"', /46\.200/.test(t2) && !/besar/.test(t2) && !/Rp Rp/.test(t2), t2);
    // simpan dgn faktor salah + batal konfirmasi -> config tidak ditulis
    await p.fill('#investAutoFactor', '1');
    await p.click('[data-action="InvestmentListUI.save"]'); await sleep(1000);
    ck('Simpan faktor salah: konfirmasi muncul', await ev(() => window._ask.length === 1 && /Terapkan harga otomatis/.test(window._ask[0])), await ev(() => window._ask));
    ck('Batal: autoPrice tidak tertulis, harga BTC tetap', await ev((b) => { const h = D.investments.find((x) => x.name === 'BTC'); return !h.autoPrice && h.currentPrice === b.find((r) => r[0] === h.id)[1]; }, before));
    // simpan faktor benar -> tanpa konfirmasi
    await goTab(); await tap('^BTC');
    await p.selectOption('#investAutoProvider', 'crypto'); await sleep(200);
    await p.fill('#investAutoSymbol', 'BTC'); await p.fill('#investAutoFactor', '0,0003');
    await ev(() => { window._ask.length = 0; });
    await p.click('[data-action="InvestmentListUI.save"]'); await sleep(1000);
    ck('Faktor benar: tanpa konfirmasi, harga = 46.200', await ev(() => window._ask.length === 0 && D.investments.find((h) => h.name === 'BTC').currentPrice === 46200));
    const real = errs.filter((e) => !/ERR_TUNNEL_CONNECTION_FAILED|ERR_INTERNET_DISCONNECTED|server responded with a status of (403|407|500|502)/.test(e));
    ck('Tanpa pageerror / pelanggaran CSP (di luar Google Sign-In yang diblokir sandbox)', real.length === 0 && !errs.some((e) => /Content Security Policy/i.test(e)), real);
  } catch (e) { console.log('ERROR harness', e && e.stack || e); await H.close && H.close(); process.exit(2); }
  await H.close && H.close();
  const fail = res.filter((x) => !x).length;
  console.log(res.length - fail + '/' + res.length + ' lulus');
  process.exit(fail ? 1 : 0);
})();
