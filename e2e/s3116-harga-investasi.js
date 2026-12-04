// E2E (opt-in) S3116 — harga investasi otomatis, memakai backup asli. Jaringan DIMOCK (page.route); CSP asli tetap aktif.
//   BACKUP=/path/backup.json E2E_SHOTS=/dir node e2e/s3116-harga-investasi.js
// Exit: 0 lulus | 1 gagal | 2 error harness | 3 dilewati
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const BACKUP = process.env.BACKUP || process.env.E2E_BACKUP;
if (!BACKUP || !fs.existsSync(BACKUP)) { console.log('SKIP — set BACKUP=/path/backup.json'); process.exit(process.env.E2E_SKIP_OK === '1' ? 0 : 3); }
process.env.ROOT = path.resolve(process.env.ROOT || path.join(__dirname, '..'));
const harness = require('./dana-proyek-browser/harness');
const BK = JSON.parse(fs.readFileSync(BACKUP, 'utf8'));
const SHOTS = process.env.E2E_SHOTS || '';
const res = [];
const ck = (n, ok, d) => { res.push(!!ok); console.log((ok ? '✓ ' : '✗ ') + n + (d !== undefined ? '  → ' + JSON.stringify(d).slice(0, 240) : '')); };

(async () => {
  const H = await harness.start({ width: 390, height: 844 }, true);
  const { p, errs } = H; const ev = (f, a) => p.evaluate(f, a); const sleep = (ms) => p.waitForTimeout(ms);
  const goTab = async () => { await ev(() => { showPage('aset'); setAsetTab('investasi'); }); await sleep(500); };
  const tap = async (re) => { // buka modal edit lewat KETUKAN baris nyata (bukan panggilan langsung)
    const sel = await ev((src) => { const r = new RegExp(src); const rows = [...document.querySelectorAll('#investmentHoldingList [data-action="InvestmentListUI.openModal"]')]; const row = rows.find((x) => r.test(x.querySelector('.tx-name').textContent)); if (!row) return null; row.setAttribute('data-e2e', 'tap'); return '[data-e2e="tap"]'; }, re);
    if (!sel) throw new Error('baris tidak ditemukan: ' + re);
    await p.click(sel); await sleep(400);
    await ev(() => document.querySelectorAll('[data-e2e]').forEach((x) => x.removeAttribute('data-e2e')));
  };
  const shot = async (n) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 's3116-' + n + '.png') }); };
  const mock = { btc: 1200000000, fail: false, calls: { cg: 0, gold: 0, er: 0 } };
  const cors = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };
  await p.route('https://api.coingecko.com/**', (r) => { mock.calls.cg++; return mock.fail ? r.fulfill({ status: 500, headers: cors, body: '{}' }) : r.fulfill({ status: 200, headers: cors, body: JSON.stringify({ bitcoin: { idr: mock.btc } }) }); });
  await p.route('https://api.gold-api.com/**', (r) => { mock.calls.gold++; return r.fulfill({ status: 200, headers: cors, body: JSON.stringify({ price: 3110.34768 }) }); });
  await p.route('https://open.er-api.com/**', (r) => { mock.calls.er++; return r.fulfill({ status: 200, headers: cors, body: JSON.stringify({ rates: { IDR: 16000 } }) }); });
  try {
    for (let i = 0; i < 3 && !(await ev(() => (D.investments || []).length >= 13)); i++) {
      await ev(async (bk) => { Object.keys(D).forEach((k) => delete D[k]); Object.assign(D, bk); localStorage.setItem('kw_v4', JSON.stringify(D)); try { await IDBStore.set('kw_v4_mirror', JSON.stringify(D)); } catch (e) { void e; } }, BK);
      await p.reload(); await p.waitForFunction(() => getComputedStyle(document.getElementById('mainApp')).display !== 'none'); await sleep(1200);
    }
    ck('Backup termuat (13 investasi)', await ev(() => (D.investments || []).length === 13));
    const manualBefore = await ev(() => D.investments.map((h) => [h.id, h.currentPrice]));
    await ev(() => { window.askConfirm = async () => true; window._t = []; const o = window.toast; window.toast = function (m) { window._t.push(String(m)); return o.apply(this, arguments); }; });
    await ev(() => { showPage('aset'); setAsetTab('investasi'); }); await sleep(600);
    ck('Bar hint tampil saat belum ada harga otomatis', await ev(() => /Harga Kripto/.test((document.getElementById('investPriceBar') || {}).textContent || '')));
    ck('Tidak ada fetch otomatis tanpa konfigurasi', mock.calls.cg + mock.calls.gold + mock.calls.er === 0, mock.calls);
    await shot('01-list-awal');

    // ---- Kripto: BTC
    await tap('^BTC');
    ck('Kotak "Harga otomatis" ada di modal', await ev(() => !!document.getElementById('investAutoProvider')));
    ck('Kolom kripto tersembunyi saat Manual', await ev(() => document.getElementById('investAutoFields').classList.contains('u-dnone')));
    await p.selectOption('#investAutoProvider', 'crypto'); await sleep(200);
    ck('Memilih Kripto menampilkan kolom (lewat data-onchange)', await ev(() => !document.getElementById('investAutoFields').classList.contains('u-dnone') && !document.getElementById('investAutoSymbolFg').classList.contains('u-dnone') && document.getElementById('investAutoPurityFg').classList.contains('u-dnone')));
    await shot('02-modal-kripto');
    // validasi: faktor kosong -> ditolak, tidak tersimpan
    await p.fill('#investAutoSymbol', 'BTC');
    await ev(() => { window._t.length = 0; }); await p.click('[data-action="InvestmentListUI.save"]'); await sleep(300);
    ck('Faktor kosong ditolak + toast', await ev(() => window._t.some((m) => /Jumlah aset per unit/.test(m)) && !D.investments.find((h) => h.name === 'BTC').autoPrice));
    await p.fill('#investAutoFactor', '0,0003');
    await p.click('[data-action="InvestmentListUI.save"]'); await sleep(900);
    const btc = await ev(() => D.investments.find((h) => h.name === 'BTC'));
    ck('BTC tersimpan dgn autoPrice (simbol ternormalisasi ke bitcoin)', btc.autoPrice && btc.autoPrice.provider === 'crypto' && btc.autoPrice.symbol === 'bitcoin' && btc.autoPrice.factor === 0.0003, btc.autoPrice);
    ck('currentPrice = 1.200.000.000 × 0,0003 = 360.000 (CSP lolos, fetch jalan)', btc.currentPrice === 360000 && mock.calls.cg === 2 /* S3117: 1 pratinjau + 1 refresh saat aktivasi */, { cp: btc.currentPrice, calls: mock.calls });
    ck('Meta sumber & waktu terisi', btc.priceSourceLabel === 'CoinGecko' && !!btc.priceUpdatedAt && !btc.priceError);
    ck('Toast hasil tampil', await ev(() => window._t.some((m) => /harga diperbarui/.test(m))), await ev(() => window._t));
    ck('Daftar menampilkan nilai baru Rp 360', await ev(() => /360/.test(document.getElementById('investmentHoldingList').textContent)));
    // Catatan: simpan modal Holding mengembalikan ke Beranda juga di baseline (tanpa fitur ini) saat halaman dibuka lewat showPage() langsung; kembali ke tab agar uji berlanjut.
    await goTab();
    ck('Bar menampilkan 1 holding otomatis + tombol Perbarui', await ev(() => /1 holding harga otomatis/.test(document.getElementById('investPriceBar').textContent) && !!document.getElementById('investPriceRefreshBtn')));
    await shot('03-list-setelah-auto');

    // ---- Tombol Perbarui (harga berubah)
    mock.btc = 1300000000; await p.click('#investPriceRefreshBtn'); await sleep(700);
    ck('Tombol Perbarui memperbarui harga (390.000)', await ev(() => D.investments.find((h) => h.name === 'BTC').currentPrice === 390000) && mock.calls.cg === 3);

    // ---- Gagal jaringan -> harga lama tetap
    mock.fail = true; await p.click('#investPriceRefreshBtn'); await sleep(700);
    const af = await ev(() => D.investments.find((h) => h.name === 'BTC'));
    ck('Gagal fetch: harga lama dipertahankan + priceError', af.currentPrice === 390000 && /500/.test(af.priceError || ''), af.priceError);
    ck('Bar menandai gagal', await ev(() => /gagal/.test(document.getElementById('investPriceBar').textContent)));
    mock.fail = false;

    // ---- Emas: Cincin (kadar 0.75, 3 gram)
    await tap('^Cincin emas 750');
    await p.selectOption('#investAutoProvider', 'gold'); await sleep(200);
    ck('Pilih Emas: kadar tampil, simbol tersembunyi', await ev(() => !document.getElementById('investAutoPurityFg').classList.contains('u-dnone') && document.getElementById('investAutoSymbolFg').classList.contains('u-dnone')));
    await p.fill('#investAutoFactor', '3'); await p.fill('#investAutoPurity', '0.75');
    await shot('04-modal-emas');
    await p.click('[data-action="InvestmentListUI.save"]'); await sleep(900); await goTab();
    // 3110.34768 USD/oz × 16000 / 31.1034768 = 1.600.000 /g ; ×3×0.75 = 3.600.000
    ck('Emas: currentPrice = 1.600.000 × 3 g × 0,75 = 3.600.000', await ev(() => D.investments.find((h) => /^Cincin emas 750/.test(h.name)).currentPrice === 3600000));

    // ---- Holding lain (manual) tidak tersentuh
    const after = await ev(() => D.investments.map((h) => [h.id, h.currentPrice]));
    const touched = after.filter((r, i) => r[1] !== manualBefore[i][1]).length;
    ck('Hanya 2 holding berubah (BTC & Cincin); 11 lain tetap manual', touched === 2, touched);
    ck('11 holding tanpa autoPrice', await ev(() => D.investments.filter((h) => !h.autoPrice).length === 11));

    // ---- Kembali ke manual
    await tap('^BTC');
    ck('Modal edit memuat konfigurasi tersimpan', await ev(() => document.getElementById('investAutoProvider').value === 'crypto' && document.getElementById('investAutoFactor').value === '0.0003' && document.getElementById('investAutoSymbol').value === 'bitcoin'));
    await p.selectOption('#investAutoProvider', ''); await p.click('[data-action="InvestmentListUI.save"]'); await sleep(500);
    const mb = await ev(() => D.investments.find((h) => h.name === 'BTC'));
    ck('Kembali Manual: autoPrice dihapus, harga terakhir tetap', !mb.autoPrice && mb.currentPrice === 390000, mb.currentPrice);

    // ---- Persistensi
    await p.reload(); await p.waitForFunction(() => getComputedStyle(document.getElementById('mainApp')).display !== 'none'); await sleep(1000);
    ck('Setelah reload: konfigurasi emas persisten', await ev(() => { const g = D.investments.find((h) => /^Cincin emas 750/.test(h.name)); return !!(g && g.autoPrice && g.autoPrice.purity === 0.75 && g.currentPrice === 3600000); }));
    ck('Backup round-trip: field baru ikut ter-serialisasi', await ev(() => JSON.stringify(D).indexOf('"autoPrice"') > 0));
    // Abaikan: Google Sign-In diblokir sandbox, dan HTTP 500 hasil mock kegagalan yang disengaja di langkah "Gagal fetch".
    const real = errs.filter((e) => !/ERR_TUNNEL_CONNECTION_FAILED|ERR_INTERNET_DISCONNECTED|server responded with a status of (403|407|500|502)/.test(e));
    ck('Tanpa pageerror / pelanggaran CSP (di luar Google Sign-In yang diblokir sandbox)', real.length === 0 && !errs.some((e) => /Content Security Policy/i.test(e)), real);
  } catch (e) { console.log('HARNESS ERROR', e); await H.close(); process.exit(2); }
  await H.close();
  const bad = res.filter((x) => !x).length;
  console.log(bad ? ('GAGAL ' + bad + '/' + res.length) : ('LULUS ' + res.length + '/' + res.length));
  process.exit(bad ? 1 : 0);
})();
