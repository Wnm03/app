# PATCH S3366 — sub-tab Laporan > Dana Titipan dirender hanya saat dibuka (build 3366, kumulatif 3354–3366)

Basis: app-main (6). Patch ini MENGGANTIKAN patch-v3365 (berisi semua file 3354–3365 + perubahan S3366).

## Perubahan
- `modules/shared/modules-render-b.js` (renderLaporan): `DanaTitipanPortfolioPresenter.renderInto('danaTitipanTabList')`
  dilewati bila pane `#laporanTab-titipan` sedang tersembunyi (class `u-dnone`). Pane tidak ada = perilaku lama.
- `modules/finance/tx-list-cashflow.js` (setLaporanTab): saat `t==='titipan'`, isi `#danaTitipanTabList` SETELAH pane
  ditampilkan (dalam `kwRenderScope`). Selalu render ulang tiap dibuka, jadi isinya selalu segar.
- Pemanggil lain `renderInto('danaTitipanTabList')` (akun.js, investasi-*, titipan-*, aset-owners, dst) TIDAK diubah.
- Mengubah aturan lama "semua sub-tab Laporan diisi sekaligus" khusus sub-tab Dana Titipan (komentar di setLaporanTab dijelaskan S3366).

## Tes & verifikasi
- Baru: `tests/s3366-laporan-subtab-titipan-lazy.test.js` (5 tes). E2E opt-in: `e2e/s3366-subtab-titipan-browser.js`.
- Full suite: 11.894 test, 11.890 lulus, 0 gagal, 4 dilewati.
- Browser (Chromium sandbox, CPU 4x, 1.324 tx, backup 14 Des 2026, 3 putaran): hash 8 grid Laporan = 2d6a017eccd1 (sama),
  isi `#danaTitipanTabList` setelah sub-tab dibuka identik dengan 3365 (hash 4cee836bce20, 38.119 karakter),
  0 error konsol. Sebelum sub-tab dibuka, container kosong (3365: sudah terisi).
- Waktu (perkiraan sandbox, bukan HP asli, derau tinggi): buka tab Laporan median ±684 → ±629 ms; buka sub-tab titipan
  ±245 → ±328 ms (biaya render ±120 ms pindah ke sini). Untung bersih kecil; keuntungan nyata hanya bagi yang tidak membuka sub-tab titipan.

## Cara pasang
Ekstrak app-main (6), timpa isi patch ini. Build/hash sudah dijalankan (`build.js --require-minify`, `refresh-file-hashes.py --write` → `--check` lulus).
