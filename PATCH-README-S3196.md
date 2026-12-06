# S3196 — Audit buka-pertama: API key AI, sambung Google, service worker (build 3196)

Basis: app-main__10_.zip (build 3195). Patch KUMULATIF-DELTA: hanya file yang berubah, path relatif repo.
Bundle `app-bundle-a/b.min.js`, `index.html`, `app_production.html`, `sw.js` (CACHE_NAME kw-cache-v3196), 5 file konstanta versi,
`docs/FILE-MAP.md`, `docs/COVERAGE-PER-MODULE.md`, `FILE-HASHES-SHA256.txt` adalah hasil `node scripts/build.js --require-minify`
yang BENAR-BENAR dijalankan (bukan bump manual) + `python3 scripts/refresh-file-hashes.py --write`.

## Temuan → perbaikan
| # | Temuan (kode asli) | Perbaikan |
|---|---|---|
| 1 | `persistApiKeyEncrypted()` langsung `return` kalau tidak ada PIN, sementara `_buildSaveJson()` selalu membuang `apiKey` → key Gemini HILANG tiap app ditutup bila PIN tidak aktif | Tanpa PIN: salinan lokal `kw_apikey_nopin` (tanpa enkripsi, tidak ikut backup/Drive/Sheets), dimuat saat boot (`loadApiKeyNoPin`). PIN aktif: tetap `kw_apikey_enc` terenkripsi dan salinan tanpa-PIN dibuang |
| 2 | Menonaktifkan PIN menghapus key | Key dipindah ke salinan tanpa-PIN; teks konfirmasi diperbarui |
| 3 | Restore backup / Tarik Sheets mengganti `D.profile` (tanpa apiKey) → key hilang dari memori sampai app dibuka ulang | `applyRestoredData` membawa key aktif ke profile hasil restore (tidak pernah ikut tersimpan) |
| 4 | Timer 3 dtk memanggil reconnect Google TANPA gestur → popup sering diblokir, gagal diam-diam; lalu tombol Sync memunculkan popup lagi ("loading berkali-kali") | `gdriveBootReconnect`: pulihkan token tersimpan (tanpa jaringan); reconnect otomatis HANYA untuk pengguna Sinkron Otomatis dan menunggu sentuhan pertama; selain itu tidak ada permintaan Google sampai user menekan Sync |
| 5 | Token Google di `sessionStorage` (hilang tiap app ditutup) | `localStorage` (fallback sessionStorage; sisa token lama tetap terbaca). Token ±1 jam, scope drive.file+spreadsheets+email, dibuang saat Putuskan/401/kedaluwarsa |
| 6 | Sync Sheets memunculkan toast "⏳" berantai (Menyiapkan/Memperbesar/Menulis/Menghapus) bahkan saat silent | Mode silent tanpa toast progres & tanpa toast sukses; manual tetap tampil, progres per-potongan hanya bila modul >400 baris |
| 7 | Navigasi SW network-first murni: sinyal lemah = layar kosong menunggu fetch | Tetap network-first, tapi bila jaringan belum menjawab dalam 3 dtk dan shell ada di cache, shell cache tampil dulu (fetch tetap jalan & mengisi cache). Tanpa cache (instal pertama) tetap menunggu jaringan |
| 8 | `preconnect`/`dns-prefetch` ke accounts.google.com tiap buka walau Google tidak dipakai | Dibuang (skrip Google dimuat lazy lewat `ensureGoogleGSI`) |

## Batas yang JUJUR
- Sambung Google TIDAK bisa sepenuhnya latar belakang tanpa tampilan: Google Identity Services (token flow) tidak punya refresh token dan tanpa server sendiri token hanya berlaku ±1 jam. Yang dicapai: tanpa popup/loading otomatis saat buka; token bertahan antar buka-tutup selama masih berlaku; sync silent tanpa toast.
- Perilaku popup GIS di HP/PWA nyata TIDAK bisa diuji di sandbox (hanya uji unit via vm). Perlu uji di perangkat: buka app → tidak ada popup; tekan Sync → satu kali login; tutup-buka dalam 1 jam → tetap tersambung.
- Bobot bundle (1,2 MB + 3,0 MB), 5 CSS, dan 101 blok modal `document.write` TIDAK diubah (butuh sesi tersendiri; lihat audit).

## Uji
- Baru: `tests/s3196-buka-pertama-apikey-google-sw.test.js` (20 tes; 14 di antaranya gagal pada kode lama = kontrol negatif).
- Diubah (kontrak sengaja berubah): `tests/s2275-service-worker-cache-contract.test.js` (harness menambah setTimeout), `tests/backup-restore-regression-s266.test.js` (key aktif dipertahankan setelah restore; export ulang tetap tanpa apiKey).
- Suite penuh `node --test tests/*.test.js`: 11514 lulus, 0 gagal, 2 skip. `verify-window-expose`, `verify-bundle-freshness`, `verify-source-size --strict` lolos. eslint: 0 error.
- Guard ukuran: backup-restore.js tetap 1599 baris, features-helpers-global-security.js tetap 1749 (perubahan dipadatkan tanpa menambah baris).

## Catatan untuk N
- Tanpa PIN, key AI kini tersimpan tanpa enkripsi di perangkat ini (sama aman dengan data keuangan tanpa PIN). Aktifkan PIN bila ingin key terenkripsi.
- CACHE_NAME naik ke v3196 oleh build; setelah deploy, upload SEMUA file di ZIP ini, bukan hanya HTML/sw.js.
