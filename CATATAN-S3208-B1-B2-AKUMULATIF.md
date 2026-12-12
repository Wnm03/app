# Patch akumulatif S3200-S3207 + S3208 (B1, B2, B3, B4) — build 3213

Baseline: app-main v3199 (app-main_11.zip). Satu ZIP, hanya file yang berbeda dari baseline. Timpa ke root proyek. Sudah ter-build (esbuild --require-minify), docs-sync dan FILE-HASHES-SHA256 sinkron; tidak perlu build ulang.

## B1 — Ringkasan hasil filter (jumlah + total) di daftar Keuangan
- `modules/finance/filter-laporan.js`: fungsi baru `keuFilterSummaryText(list,f,label)` + `_keuFilterActive(f)`; `updatePenanggungSummary()` kini memakai fungsi itu. Tampil bila filter/pencarian APA PUN aktif (tipe, kategori, sub, akun, metode, proyek, sumber dana, penanggung, klasifikasi, servis, cari).
- Format: `N transaksi · Masuk X · Keluar Y · Selisih Z · M transfer (tidak dihitung)`; bagian yang tidak ada tidak ditampilkan; hasil kosong = `0 transaksi cocok dengan filter`.
- Hanya Penanggung aktif -> teks lama S3124 tetap persis (`Dana Titipan: 2 pengeluaran · Total ...`).
- Elemen `#allTxPenanggungSummary` dipakai ulang (tidak ada elemen/ID baru), kartu ringkasan bulan tidak disentuh.
- Angka = baris yang tampil di daftar pada periode terpilih (apa yang dilihat = apa yang dihitung), bukan basis Pribadi/Fisik seperti kartu bulan.

## B2 — Laporan Shop: filter pelanggan / produk / kategori produk
- `index.html`: kartu "Filter Laporan" (3 select + tombol Reset + catatan) di tab Laporan Shop.
- `modules/shop/cobek-order.js` (Laporan): `lapFilter`, `lapView()`, `populateLapFilters()`, `readLapFilters()`, `resetLapFilters()`; `renderTab()` dan grafik `lapGrafikBars` memakai view terfilter. `modules/shop/cobek-io.js`: `resetLaporanShopFilter()`.
- Pelanggan = filter tingkat transaksi (angka persis). Produk/Kategori = tingkat ITEM: Omzet = Σ lineTotal item cocok (tanpa ongkir/diskon); Untung = Σ(lineTotal - cogs); item lama tanpa cogs memakai alokasi proporsional profit transaksi dan dihitung sebagai estimasi (ditampilkan di catatan). Data sumber tidak berubah (view = salinan).
- Tidak ikut difilter: kartu Dana Kelolaan, Business Engine, Pengiriman, Alur Bisnis (dinyatakan di catatan filter). Filter tidak disimpan (reset saat app dimuat ulang). Hanya transaksi ownership SELF (aturan Sesi 194 tetap).
- Bug ditemukan E2E & diperbaiki sebelum rilis: tombol Reset tidak menghapus filter karena renderTab membaca ulang nilai select.

## B3 — Pemilih filter bersama untuk Subkategori
Tidak perlu komponen baru: `modules/shared/select-search.js` (S2799) sudah berlaku untuk SEMUA `<select>`. Diverifikasi di Chromium (backup asli): kfSub berisi 111 opsi, panel cari terbuka, ketik "bensin" -> hanya opsi cocok. Ditambahkan tes pengunci (kfSub/fSub tidak dikecualikan) + E2E. Catatan data: subkategori "bensin" dan "Bensin" muncul sebagai dua opsi (beda huruf besar/kecil); bisa dirapikan lewat Kelola Kategori.

## B4 — Cari Buku Aset (satu-satunya bagian B4 yang dikerjakan)
`index.html` input `#assetSearch`; `modules/asset/aset.js` renderList memfilter nama/jenis/lokasi/catatan (AND dgn filter owner+status, hanya tampilan; opsi filter owner tetap dibangun dari daftar penuh); `onAsetSearchInput()`. aset.js 1568 baris (batas 1600). Kelola kategori sudah selesai di S3207 (K1); Riwayat backup dilewati (keputusan).

## Verifikasi
- Suite penuh (`node scripts/run-full-test.js`): 11.598 tes, 11.596 lulus, 0 gagal, 2 dilewati (baseline patch S3207: 11.576). Tes baru: tests/s3208-b1-ringkasan-filter-keuangan.test.js (7), tests/s3208-b2-laporan-shop-filter.test.js (9), tests/s3208-b3-b4-select-search-aset-cari.test.js (2).
- E2E Chromium backup asli 2026-12-06: `e2e/s3208_b1_b2.py` 19/19 (B1-B4) (jumlah/total dibanding hitungan independen dari JSON), `s3203_filter_ringan.py` 27/27, `s3204_filter_medium.py` 67/67.
- verify-window-expose OK, verify-bundle-freshness OK, release gate LOLOS.

## Rollback
Kembalikan filter-laporan.js, cobek-order.js, cobek-io.js, index.html ke S3207 (atau baseline v3199), `node scripts/build.js --require-minify`, `node scripts/sync-docs.js`, `python3 scripts/refresh-file-hashes.py --write`; hapus 2 tes S3208 + e2e/s3208_b1_b2.py. Tidak ada perubahan data/skema.

## Saran keputusan (B3, B4, dan titik keputusan B1/B2)
Semua disetujui pemilik (7 Des 2026): B2 hitung per item (estimasi utk item lama tanpa cogs), B1 angka = baris tampil, B3 sudah tercakup, B4 hanya cari Aset.

## S3210 (audit lanjutan)
- Baru: `modules/finance/saldo-negatif-alert.js` (kartu peringatan akun kas bersaldo minus di Beranda & Akun; hook 1 baris di modules-render.js).
- CSS rilis tanpa komentar (modern-ui-layer 115.522 B, styles 178.424 B); salinan beranotasi di `docs/css-annotated/`; tes yang berjangkar komentar membaca salinan itu.
- Budget `pwa-ui-layer.css` 15.000 -> 17.000 (alasan di performance-budget.js); pin GROUP_B 355.
- Tes penuh: 11610 tes, 0 gagal. Gate: release-ready, bundle-freshness, perf-budget, release-contract, window-expose, source-size PASS.
- Utang tes: e2e/s2930 section C memakai API ShopPurchaseCompare lama.

## S3211
- `kategori.js`: `_canonSubName` — subkategori baru memakai ejaan yang sudah ada lintas kategori (Aksesoris vs aksesoris).
- `scripts/seragamkan-subkategori-backup-s3211.js`: seragamkan backup lama (8 sub + 126 transaksi pada backup 7 Des); dry-run tanpa argumen keluaran; checksum disegel ulang.
- E2E `e2e/s2930-audit-ui-fungsi.js` diperbarui: bagian C ke API Pembanding Kulak saat ini (papan harga/banding baca-saja); D4 BBM memakai KM maju & bukan tangki penuh (dialog anomali konsumsi memakai UI konfirmasi sendiri). Hasil pada backup 7 Des terkoreksi: 20/20 lulus.

## S3212 — UI datar minimalis
- Audit tampilan (HP 390px + desktop 1100px): UI terlalu "berkotak". Blok `S3212` di akhir modern-ui-layer.css: kartu/KPI/field/tombol sekunder = garis tipis tanpa isi, tanpa bayangan & gradien; ikon header tanpa kotak; pill ringkasan Beranda tanpa pembatas; bilah nav HP datar edge-to-edge (hanya <=860px; sidebar desktop tidak berubah).
- Hanya warna/garis/bayangan/bobot huruf; tanpa ubah ukuran, markup, ID. Berkas +~1.8 KB (modern-ui-layer.css 117.3 KB dari 128 KB). Rollback = hapus blok.
- S3212 audit browser nyata (4 viewport, 11 modal): temuan nyata hanya bar BBM 10px sebagai tombol -> area ketuk 44px via ::after.
- S3212 lanjutan: ubin KPI Shop (`.pwa-domain-kpis .shop-stat`) dan `.stat-box/.bbm-stat/.budget-sum-box` ikut datar (latar transparan, garis tipis). Emoji pada judul/tab belum disentuh (ada di markup dan tes).
- S3212 B/C: (B) HP: Kalkulator Gaji/Absensi jadi tautan sebaris, baris tahun tipis, deskripsi "Perlu Perhatian" 1 baris (CSS). (C) 47 judul halaman/label tab utama di index.html kehilangan emoji awal (teks, ID, data-action tetap); emoji data (kategori, akun) tidak disentuh.
- S3213: saldo minus Beranda memakai merah 60% + teks tema 40%, bobot 600 (sebelumnya merah penuh tebal). Rollback = hapus 1 baris di blok S3212.

## S3214 — optimasi
- Profil CPU (backup 7 Des, 1310 transaksi): `renovClientFundState` (dana klien Renovasi) ~600 ms per perpindahan halaman karena dipanggil puluhan kali (skor kesehatan, forecast) dan memindai semua transaksi per pembayaran. Kini: indeks id->transaksi (Map), himpunan akun DP sekali per panggilan, satu lintasan dp/refund, Set id proyek. Hasil identik (tes ekuivalensi sintetis).
- Hasil ukur (ms): Uang>Kelola>Transaksi 324->133, AI 259->117, Pajak 117->71, Beranda 119->85. Biaya per panggilan 0,62 ms.
- Bundel & startup tidak diubah (load 343 ms lokal, heap 54 MB, 8.183 node DOM).

## S3215 — verifikasi tampilan 4 tema
- 9 halaman x 4 tema (dark/light/graphite/modern) di 390px dilihat langsung; kontras angka saldo minus Beranda 7.40 / 5.61 / 6.41 / 5.41 :1 (>= 4.5 AA), pill 4.91-6.90, label 5.17-5.81, tab 5.50-6.89. Tanpa error JS.
- Temuan: tab "Pengingat" (Pengaturan, terpotong "Penginga") dan sub-tab cni/cnb/budget masih berlabel emoji -> emoji awal dihapus (7 label).

## S3216 — audit profesional (aksesibilitas & PWA)
- Temuan: tanpa h1 di tiap halaman; 50 baris/kartu klik tidak dapat difokus keyboard; theme-color tetap gelap saat tema terang; tanpa meta description/color-scheme.
- `modules/shared/a11y-enhancer.js` (baru, GROUP_B): `.page-title` -> role=heading aria-level=1; `[data-action]` non-native tanpa kontrol bersarang -> role=button tabindex=0 (Enter/Space sudah ditangani `_dataActionKeyActivate`); `meta theme-color` mengikuti latar tema aktif (dark #14161b, light #f0eff4, modern #f6f6f4, graphite #1a1c1f). Biaya ~0,7 ms per pemindaian, didebounce rAF.
- Sisa: 50 baris riwayat BBM memuat tombol hapus di dalamnya -> sengaja tidak dijadikan role=button (hindari kontrol bersarang); hanya sentuh/mouse.
- index.html: + meta description, color-scheme. manifest.json: ikon SVG+PNG bukan duplikat -> tidak diubah.
- Catatan tes: 12 tes keuangan (monthlySurplus/volatilitas) gagal HANYA bila jam WIB 00:00–07:00 (tanggal UTC dibanding jam lokal); gagal juga di baseline app-main_12. Utang tes, bukan regresi.

## S3217 — Flake zona waktu (00:00–07:00 WIB)
- Penyebab: fallback tanggal (saat getCachedTxDateMs belum dimuat) memakai `new Date('YYYY-MM-DD')` = UTC tengah malam, sehingga transaksi hari ini dianggap masa depan sebelum 07:00 WIB.
- Perbaikan: `_calcTxDateMs`, `_txPerfDateMs`, `_lapTxDateMs`, `_billTxDateMs`, `_targetTxDateMs` mem-parse `YYYY-MM-DD` sebagai tanggal lokal. Perilaku app nyata tidak berubah (sudah memakai getCachedTxDateMs).
- Tes baru: `tests/s3217-calc-tanggal-lokal.test.js`; 3 tes kontrak lama disesuaikan. Full test hijau di TZ default dan TZ=UTC (11627 tes, 0 gagal).

## S3218 — Optimasi render
- Pengaturan: hitung ukuran data (JSON.stringify+Blob) ditunda ke idle; buka halaman 78→44 ms.
- Tren BBM: formatter Intl di-cache (tidak per baris).
- Tes: `tests/s3218-optimasi-render.test.js`. Full test 11629 tes, 0 gagal; 6 gate lulus.
- Temuan belum dikerjakan: halaman Catatan Mobil ~133 ms dan AI ~105 ms (sisanya tersebar, tanpa satu hotspot dominan).

## S3219 — Halaman AI
- initChat: bubble briefing/rekomendasi/antrean (~50 ms) diisi saat idle lewat placeholder; urutan bubble terverifikasi di browser. Buka halaman AI 72→10 ms. Catatan Mobil ~41 ms saat diukur ulang.
- Tes ditambah di `tests/s3218-optimasi-render.test.js`. Full test 11630 tes, 0 gagal; 6 gate lulus.

## S3220 — Halaman Pajak tidak lagi menulis data saat dibuka
- Temuan: membuka Pajak memicu 3x save() seluruh data (Zakat.hitungMaal, PPh21.hitung, PBB.hitung), tiap save ~13 ms JSON + tulis IDB.
- Perbaikan: save() hanya bila nilai input benar-benar berubah (nilai tetap ditulis ke D seperti semula). Browser: buka=0 save, ubah input=1 save. Buka halaman Pajak 86→60 ms.
- Sampingan: pencarian servis terbaru memakai pemindaian linear (`_firstByServiceRecency`), bukan sort penuh; hasil identik.
- Dasbor Hub (~56 ms) dan Shop (~40 ms) diprofil: tidak ada hotspot dominan, dibiarkan.
- Tes: `tests/s3220-pajak-simpan-bila-berubah.test.js`, 2 tes kontrak disesuaikan. Full test 11633 tes, 0 gagal; 6 gate lulus.

## S3221 — Log error persisten
- Audit: error handler global, indikator offline, update PWA, pencarian global, persist storage SUDAH ada. Celah: error hanya toast lalu hilang.
- Tambahan: `window.KWErrorLog` (ring buffer 40 entri di localStorage `kw_error_log`, dedup + hitungan, URL/path disamarkan), kartu "Log Error" di Pengaturan (Salin Laporan / Hapus Log). Terverifikasi di browser.
- Tes: `tests/s3221-error-log-persisten.test.js`. Full test 11636 tes, 0 gagal; 6 gate lulus.

## S3222 — Form input lebih ringkas (semua modal, HP)
- Audit browser 104 modal / 311 field (390 px): 17 modal lebih panjang dari 1 layar; terpanjang assetModal 1,64 layar. Field 48 px, jarak 12 px.
- CSS (hanya ≤600 px): jarak grup 16→10, margin label 8→5, padding field dirapatkan; tinggi field tetap ≥44 px (target sentuh). Terpanjang 1,64→1,56 layar.
- Markup: 7 pasangan field pendek 2 kolom (`.grid2.modal-pair`): Tanggal+Jatuh Tempo (utang, piutang), STNK/Plat/Uji (tanggal+biaya, 3 pasang), BBM (tanggal+odometer), Edukasi (inflasi+return). ID input tidak berubah, sehingga logika simpan/validasi sama. Tidak ada overflow di 390 dan 320 px; E2E 20/20.
- Tidak dipasangkan (sengaja): field yang dipisah teks petunjuk, select dengan label panjang, dan grup bertoggle.
- Tes: `tests/s3222-modal-form-ringkas.test.js`. Full test 11638 tes, 0 gagal; 6 gate lulus.

## S3223 — Lipatan field opsional (Investasi, Aset)
- `<details class="sheet-fold" data-fold-auto data-fold-select>` (pola S2732 yang sudah ada): Investasi → "Tanggal, catatan, kustodian & tautan (opsional)" (5 field), Aset → "Akun transaksi (opsional)" (menyembunyikan hint panjang ±8 baris).
- `_syncFoldAutoOpen` ditambah dukungan `<select>` bernilai non-kosong, HANYA untuk lipatan ber-atribut `data-fold-select` (lipatan lama tidak berubah). Lipatan otomatis terbuka saat edit data yang terisi/tertaut; tertutup untuk data baru.
- Semua ID field tetap, tombol aksi di luar lipatan. Browser: simpan holding dengan catatan+tanggal di lipatan tertutup → tersimpan benar.
- Modal Order TIDAK dilipat statis: sudah dilipat runtime oleh pwa-ux-performance (`orderCustomerFold`); dicoba dulu lalu dibatalkan agar tidak ganda.
- Tes: tambahan di `tests/s3222-modal-form-ringkas.test.js`. Full test 11640 tes, 0 gagal; E2E 20/20; 6 gate lulus.

## S3224 — Salinan Lokal Otomatis
- Modul baru `modules/shared/local-snapshots.js` (GROUP_B, `window.LocalSnapshots`): 3 slot bergulir di IndexedDB (`kw_v4_autosnap_0..2` + `kw_v4_autosnap_meta`), isinya backup lengkap bersegel dari `buildBackupPayload()` (format sama dengan file backup, ±1,5 MB, ±52 ms).
- Otomatis ±1x sehari (jeda ≥20 jam, 12 dtk setelah app dibuka, saat idle). Pengaman: tidak menyalin data kosong, dan tidak menggulirkan salinan baik bila transaksi menyusut >50% (mis. data terhapus).
- UI: Pengaturan → Notif&Backup → Backup & Restore → "Salinan Lokal Otomatis" (Unduh / Pulihkan / Buat Salinan Sekarang). Pulihkan memakai `applyRestoredData()` yang sudah ada (validasi checksum dan salinan pengaman `kw_v4_prerestore` tetap berlaku); alur restore lama tidak diubah.
- Browser: 5 salinan paksa → tetap 3 slot (0,1,2); data dirusak jadi 3 transaksi → pulihkan → kembali 1310 transaksi. Reset-semua-data (IDBStore.clear) ikut menghapus salinan (disengaja).
- Catatan: salinan di perangkat yang sama BUKAN pengganti backup keluar perangkat (HP hilang/uninstall browser ikut hilang).
- Pin GROUP_B 356→357. Tes: `tests/s3224-salinan-lokal.test.js` (5). Full test 11645 tes, 0 gagal; E2E 20/20; 6 gate lulus.

## S3225 — Baris berisi tombol bisa dioperasikan keyboard
- a11y-enhancer: elemen `[data-action]` non-native yang memuat kontrol lain (mis. baris BBM/transaksi dengan tombol hapus) tadinya dilewati. Sekarang `role="group"` + `tabindex=0` + `aria-label` (teks baris tanpa emoji, maks. 90 karakter) + `data-a11y-row`. Sengaja BUKAN role=button (hindari kontrol bersarang).
- Enter/Space pada baris (target = baris itu sendiri) menjalankan aksi barisnya; Enter pada tombol di dalam tetap hanya aksi tombol itu. Browser: 50 baris BBM + baris tagihan/transaksi lain terfokus; Enter membuka modal BBM; tombol hapus tidak memicu edit.
- Tes: tambahan di `tests/s3216-a11y-enhancer.test.js`. Full test 11646 tes, 0 gagal; E2E 20/20; 6 gate lulus.

## S3226 — Kesiapan PWA
- Audit: manifest standalone, ikon SVG+PNG (maskable 512 PNG), viewport-fit=cover, safe-area (35 aturan), overscroll/tap-highlight/reduced-motion, SW dengan fallback offline, apple-touch-icon — sudah ada.
- Ditambah: `apple-mobile-web-app-status-bar-style=black` (status bar iOS standalone tidak lagi putih di tema gelap); manifest `id` (= start_url, identitas instal tidak berubah) dan `categories`.
- Tidak ditambah (sengaja): `shortcuts` (butuh router deep-link baru), `screenshots` (butuh aset), orientasi tetap portrait.
- Tidak bisa diuji di sandbox: install PWA, offline via SW, tampilan notch/status bar asli. Tes: `tests/s3226-pwa-identitas-instal.test.js`. Full test 11648 tes, 0 gagal; 6 gate lulus.

## S3227–S3229 — UI lebih modern, tidak generik (ikon garis, tipografi, permukaan datar)
- S3227: sprite SVG ikon garis (stroke 1,5, currentColor) di `index.html`; emoji awalan pada judul kartu, label statistik, menu "Lainnya", tombol FAB, aksi cepat dan header Dashboard Hub diganti ikon. Dashboard Hub (`dashboard-hub-overview.js`) memakai helper `_dhoIco`. Sapaan "Halo, W 👋" dan emoji pada ringkasan perhatian dihapus.
- S3228: label mikro tidak lagi HURUF KAPITAL + letter-spacing; angka tabular dipertahankan.
- S3229: hero Dashboard, kartu ldr/trs, tombol primer light/modern dan tombol "+" tengah dibuat datar (tanpa gradient/teks gradient); bayangan kartu dihapus.
- Anggaran ukuran HTML dinaikkan 360 KB → 364 KB (`scripts/performance-budget.js`) karena sprite ikon (~12 KB).
- Tes: `tests/s3227-ikon-garis-datar.test.js`; pin lama diselaraskan (`audit-ui-browser-2026-12-01-ringan`, `s3103-p3-...placeholder`).
- Emoji di modal, halaman Shop/Mobil/Aset dan string JS lain belum diganti (bertahap).
- Verifikasi: tes penuh 11653 (0 gagal), 6 gate exit 0, E2E 20/20.

## S3230 — Ikon garis di empty-state, chip, tombol pengaturan, dan judul kartu berbasis JS
- Emoji awalan pada `.empty-icon`, `.chip-btn`, `.card-setting-btn`, `.type-btn`, `.card-title` di `index.html` dan ±40 modul JS diganti ikon sprite (`#i-...`); emoji tanpa padanan ikon dibuang. CSS ukuran ikon ditambah di `modern-ui-layer.css` (+salinan beranotasi).
- Tes: ditambah di `tests/s3227-ikon-garis-datar.test.js`; pin lama `servis-reminder-severity-filter-and-history-period-fix` diselaraskan.
- Verifikasi: tes penuh 11654 (0 gagal), 6 gate exit 0, E2E 20/20.
- Sisa emoji di teks tombol, toast, dan pesan biasa dibiarkan (bukan ikon struktural).

## S3231 — Rapikan sisa: kartu aksi domain dan label kapital
- Hasil sapuan 4 tema × 5 halaman (390 px): 0 ikon membesar, 0 overflow.
- Kartu aksi domain (`.pwa-action-card`, mis. Shop: Transaksi baru / Tambah produk / Export data) memakai ikon garis.
- Label `.stat-label`, `.shop-lbl`, `.fl`, `.pwa-domain-eyebrow`, `.pwa-workspace-kicker` tidak lagi HURUF KAPITAL + letter-spacing.
- Anggaran HTML dinaikkan 364 KB → 366 KB (`scripts/performance-budget.js`), karena tambahan ikon statis.
- Tes: ditambah di `tests/s3227-ikon-garis-datar.test.js`. Verifikasi: tes penuh 11655 (0 gagal), 6 gate exit 0, E2E 20/20.

## S3232 — Pintasan ikon aplikasi, getaran halus, umpan balik sentuhan
- `manifest.json`: `shortcuts` (tekan lama ikon): Catat pengeluaran, Catat pemasukan, Kasir Shop → `./app_production.html?aksi=...`.
- `pwa-ux-performance.js`: `PwaAksi.jalankan()` membaca `?aksi=` (hanya pengeluaran/pemasukan/kasir; nilai lain diabaikan), menunggu aplikasi siap (setelah PIN bila ada, maks 20 dtk), membuka modalnya, lalu membersihkan parameter dari URL. Service worker sudah memakai `ignoreSearch`, jadi tetap jalan offline.
- Getaran 12 ms (`kwHapticOk`) hanya untuk toast sukses; dilewati bila `prefers-reduced-motion` atau `D.profile.haptic === false`. Dipanggil dari `toast()` di `format-tema.js`.
- CSS: `.btn`, `.qs-action`, `.pwa-action-card` mengecil sedikit saat ditekan (hanya tanpa reduced-motion).
- Tidak dikerjakan: tombol Simpan menempel di bawah modal (struktur modal beragam, risiko regresi), geser-bawah untuk menutup sheet, font sendiri (butuh berkas font; sandbox tanpa jaringan).
- Tes: `tests/s3232-pintasan-haptic.test.js` (4). Browser: 3 pintasan membuka modal yang benar, getaran terpanggil. Tes penuh 11659 (0 gagal), 6 gate exit 0, E2E 20/20.

## S3233 — Empty state dengan tombol aksi
- Daftar transaksi (periode kosong, tanpa filter), Tagihan (tanpa filter/navigasi bulan), Piutang dan Buku Utang yang kosong kini punya tombol langsung: "Catat transaksi" (membuka modal pengeluaran), "Tambah tagihan", "Catat piutang", "Catat utang". Saat daftar kosong karena filter, tombol tidak muncul (hanya pesan "tidak ada yang cocok").
- Memakai data-action yang sudah ada (`openTxModal` + `data-args`, `openBillModal`, `openPiutangModal`, `openDebtModal`); tanpa handler baru. CSS `.empty-cta` margin atas.
- Tes: `tests/s3233-empty-state-aksi.test.js`. Browser: keempat tombol membuka modal yang benar. Tes penuh 11661 (0 gagal), 6 gate exit 0, E2E 20/20.
- Sudah ada sebelumnya, jadi tidak diulang: pengingat backup terlambat (kartu "Backup" di Perlu Perhatian).

## S3234 — Ikon garis di menu aksi cepat (sheet pengaturan domain)
- 34 ikon `.qs-action-icon` dan 12 judul `.qs-section-title` di `index.html` (Keuangan, Shop, Mobil, dst.) diganti SVG sprite berformat ringkas (`<svg><use href="#i-..."/></svg>`); 3 simbol baru (transfer, cap, trash). CSS `.qs-action-icon > svg` dan `.qs-section-title > svg`.
- Browser: sheet Keuangan menampilkan 9 ikon 24 px, rapi di tema dark.
- Tes: `tests/s3234-menu-aksi-cepat-ikon.test.js` (2). Tes penuh 11663 (0 gagal), 6 gate exit 0, E2E 20/20. Anggaran HTML tidak berubah (366 KB).
