# PATCH UI 3073 MINIMAL POLISH v14 (kumulatif M25–M40)

Terapkan di atas baseline app-main (timpa file dengan nama sama). Berisi semua isi v13 (v10 + v11 + M34 + M35) + M36 + M37 + M38 + M39 + M40. v10 tidak ikut ZIP ini.
Build tetap 3073 (`node scripts/build.js --require-minify 3073`). M36 mengubah sumber JS, jadi app-bundle-b.min.js ikut dibangun ulang (build baseline tanpa perubahan menghasilkan bundle identik byte-per-byte, jadi selisihnya hanya dari M36).

## Status per area
- A (Light/Modern, 390/320): tidak ada masalah (sesi 1).
- B (offline/galat/toast/CLS): tidak ada masalah (sesi 1). Tidak bisa diuji: sinkron Google terhubung, OCR/PDF/Excel sukses (butuh CDN), kamera.
- C (dialog konfirmasi): tidak ada masalah (sesi 1).
- D (37 halaman/tab, 600-1279, landscape, 320 teks 200%): diperbaiki M32-1/2/3.
- E (prefers-reduced-motion): tidak ada masalah. Lihat bagian "Area E".
- F (PIN, kontras onboarding, cincin fokus, urutan Tab): kontras onboarding diperbaiki (M33-1); sisanya tidak ada masalah. Lihat bagian "Area F".

## Perbaikan v14 (halaman panjang kedua: Beranda > Fitur dan Uang > Laporan)
- Temuan pengukuran (390px, backup 2026-12-03): kartu "Semua Fitur" SUDAH tertutup bawaan (63px; `applyDashHubMainGridDefaultCollapse`). Angka 3.649px hanya muncul setelah kartu dibuka: 10 kategori terbuka semua. Laporan > Ringkasan 2.882px, 1.533px di antaranya kartu Dana Kelolaan (isinya campuran: ringkasan, tombol, filter pemilik, panel rincian), jadi pemotongan per-jumlah-item seperti M35 tidak cocok.
- M36-1: memakai mekanisme yang sudah ada, `CARD_COLLAPSE_DEFAULT_CLOSED` (modules/shared/modal-navigasi.js), tanpa storage baru. Ditambah `danaKelolaanLapCard` dan 9 kategori `dashHubCat-*` (semua kecuali `dashboard`). Pilihan manual user di `cardCollapsePrefs` tetap menang. Satu baris konstanta; hapus kuncinya untuk mengembalikan kondisi lama.
- M36-2: tautan goTo di Dashboard Hub (modules/dashboard-hub/dashboard-hub.js) kini membuka sementara kartu yang tertutup (hanya melepas class, tidak menulis prefs). Perlu karena 5+ tile Dana Kelolaan di Beranda menuju `danaKelolaanLapCard` (DANAKELOLAAN_NAV_TARGETS.self); tanpa ini pengguna mendarat di kartu tertutup. Berlaku juga untuk kartu tertutup bawaan lain yang jadi target goTo.
- Terukur 390px: Beranda > Fitur (kartu dibuka) 3.712 -> 1.020px (grid 3.617 -> 925); Uang > Laporan > Ringkasan 2.882 -> 1.412px. Ketuk Dana Kelolaan Beranda: kartu terbuka (1.533px), `cardCollapsePrefs` tidak ditulis. Buka kategori Keuangan, pindah sub-tab, kembali: tetap terbuka (pref tersimpan). 0 error JS, 0 overflow horizontal.
- Tidak diubah: sub-tab Laporan > Dana Titipan (1.200px, tab khusus), Saldo Akun (580px, 9 akun), Aset Keluarga (310px), Arus Kas (788px), Transaksi (720px). Daftar saldo akun sengaja tidak dipotong (laporan saldo, kelengkapan lebih penting).
- M37: total Dana Kelolaan kini tampil di judul kartu (`#danaKelolaanLapTitleTotal`, diisi `DanaKelolaanPresenter.renderLaporan`), jadi tetap terlihat saat kartu tertutup bawaan (M36). Terukur 390 dan 320px: judul tetap 32px (tidak membungkus), 0 overflow, nilai sama dengan total di dalam kartu (Rp 32.506.141). Rollback: hapus span itu di index.html/app_production.html dan 3 baris M37 di dana-kelolaan-presenter.js, bangun ulang bundle.
- M38 (ruang kosong kartu tertutup, CSS saja): penyebab terbukti. Judul kartu punya margin-bawah 9px (.card-title) atau 12px (kepala kategori/kartu Laporan) untuk jarak ke isi; saat isi tertutup (.card-collapse-body.collapsed, tinggi 0, tanpa margin/padding) margin itu tinggal sebagai ruang kosong di bawah judul. Kini dilepas hanya bila saudara berikutnya tertutup (`> :has(+ .card-collapse-body.collapsed)`). Terukur 390px: kartu tertutup 63 -> 54px (Semua Fitur, Dana Kelolaan, Rekomendasi Harga/Restock, Kategori Etalase), kartu Laporan 84 -> 72px dan 101 -> 89px, kategori Fitur 49 -> 37px. Kartu terbuka tidak berubah (margin 9/12px kembali, Dana Kelolaan 1.533px, Keuangan 513px). Beranda > Fitur dibuka 1.020 -> 912px. Butuh :has() (Chrome 105+, Safari 15.4+, Firefox 121+); di peramban lama aturan diabaikan, tampilan sama seperti sebelumnya. Rollback: hapus blok M38 di modern-ui-layer.css + tes M38, sinkron docs, `--write` hash.
- M39 (radius kartu desktop >=900px, CSS saja): penyebab terbukti dengan menelusuri aturan yang cocok per kartu. (a) `tokens.css` menambah `--card-radius-up` 4px di >=900px lewat `html body[data-theme] .card`, selector yang sama kuat dengan M34 tetapi dimuat belakangan, jadi tema terang/gelap 14 -> 18px; (b) `#page-carnotes .card` (15px, selector ID) dan `.pwa-domain-page .card` (18px) menang atas M34. Kini di >=900px semua kartu memakai `--r-md` (14px) dengan selector diperkuat (`[data-theme][data-theme]`) agar tidak bergantung urutan muat CSS. Terukur 1280px, 280 kartu pada 7 halaman + tab (Pengaturan, Beranda, Shop, Keuangan, Car Notes, Aset, Pajak): sebelumnya terang 18px x128 + 14px x122 + 15px x30; sesudahnya 14px x280 di tema terang, modern, gelap, dan graphite; 0 error JS. 390px tidak berubah (10px x128, 14px x97, tema graphite). Rollback: hapus blok M39 di modern-ui-layer.css + tests/ui-minimal-polish-m39-2026-12-03.test.js, sinkron docs, `--write` hash.
- M40 (radius kartu HP <900px, CSS saja; putusan pemilik: semua tema 14px): tema graphite dan modern masih 10px di <900px karena `tokens.css` (--card-radius 10px, kepadatan tema) menang atas M34. Blok `@media (max-width: 899px)` dengan selector yang sama seperti M39 memakai `--r-md`. Terukur 390px, 225 kartu: sebelumnya graphite 10px x128 + 14px x97; sesudahnya 14px x225 di tema graphite, modern, terang, dan gelap; 0 error JS. 1280px tetap 14px x280 (graphite dicek ulang). Klaim M34 "seragam 14px" kini benar untuk semua tema dan lebar. Rollback: hapus blok M40 di modern-ui-layer.css + tests/ui-minimal-polish-m40-2026-12-03.test.js, sinkron docs, `--write` hash.
- Cek goTo ke daftar M35: semua target registry menunjuk wadah daftar (bukan item), jadi tidak butuh auto-expand item; productList/stockRekoWidgetList/priceRekoWidgetList terbuka dan terlihat (12/6/5 item), kartu tertutup bawaan dibuka otomatis.
- Gerbang: npm test 10880 tes, pass 10879, skip 1, fail 0; eslint 0 error; verify-bundle-freshness OK; verify-window-expose OK (87 modul); refresh-file-hashes --check ok=302 basi=0 hilang=0; docs/ disinkronkan (scripts/sync-docs.js).
- Rollback M36: kembalikan daftar `CARD_COLLAPSE_DEFAULT_CLOSED` ke 7 kunci awal, hapus blok `M36` di dashboard-hub.js, hapus tests/ui-minimal-polish-m36-2026-12-03.test.js, bangun ulang bundle, `--write` hash.

## Perbaikan v13 (halaman panjang, JS mandiri + CSS)
- M35: modul baru modules/shared/list-clamp.js (tanpa bundle, tanpa innerHTML, tidak mengubah data/render). Daftar panjang menampilkan N item pertama + tombol "Tampilkan semua (n) ▾" / "Ringkas daftar ▴": productList 12, stockRekoWidgetList 6, priceRekoWidgetList 5 (Shop > Etalase), sparepartCatList 10, stockList 8 (Mobil > Servis). Hanya disembunyikan bila melebihi N+2. Keadaan buka/ringkas bertahan saat pindah tab.
- Terukur 390px: Shop > Etalase 7.475 -> 3.887px; Mobil > Servis 8.342 -> 6.113px; 0 error JS; radius 300/300 kartu 14px; 0 overflow.
- Pemasangan: <script defer> di index.html dan app_production.html (setelah segmented-control.js), entri di sw.js precache, aturan [data-lc-hidden] di modern-ui-layer.css; docs/ disinkronkan lewat scripts/sync-docs.js (index, app_production, sw, modern-ui-layer; plus styles.css, tokens.css, pwa-ui-layer.css yang di baseline tertinggal dari file root dan tercatat di FILE-HASHES).
- Batas: item tersembunyi tidak bisa di-scroll-ke/disorot sebelum daftar dibuka (belum ada auto-expand; M36 hanya membuka KARTU lipat, bukan item daftar M35); Servis masih 6.113px karena kartu lain.
- Gerbang: npm test 10876 tes, pass 10875, skip 1, fail 0; verify-bundle-freshness OK; verify-window-expose OK; refresh-file-hashes --check ok=302.
- Rollback M35: hapus <script> list-clamp.js (index, app_production), entri sw.js, blok M35 di CSS, file modul dan tes M35, lalu `--write` hash.

## Perbaikan v12 (audit kartu 2026-12-03, CSS saja)
- M34-1: radius kartu seragam 14px (--r-md). Sebelumnya .card/.dashhub-wrap bercampur 14/18/20px (.pwa-domain-page .card = 18px, #dashboardHubPinnedWrap .card = 20px). Terukur 390px: 226x14 + 69x18 + 5x20 -> 300x14; 0 perubahan tinggi halaman; 0 overflow dokumen (390 dan 1280).
- Catatan M34-1: di 1280px radius BELUM seragam (terukur 18px x222, 14px x125, 15px x20) karena aturan lebar desktop lain lebih spesifik; belum ditangani.
- M34-2: Anggaran > ringkasan 3 angka (2+1 di layar sempit) -> angka ganjil terakhir selebar baris di <=520px.
- Tidak diubah: halaman panjang (butuh perubahan JS/markup), ruang kosong kartu tertutup (penyebab belum terbukti), tautan teks kecil. Area sentuh bintang/chevron sudah diperluas lewat ::after (inset -8..-10px), bukan masalah.
- Gerbang: npm test 10873 tes, pass 10872, skip 1, fail 0; refresh-file-hashes --check ok=302; verify-bundle-freshness OK.
- Rollback: hapus blok `/* M34 ... */` + tests/ui-minimal-polish-m34-2026-12-03.test.js, lalu `--write` hash.

## Perbaikan v11
- M32-1: Shop > Laporan > "Alur Bisnis", baris ber-aksi 18px -> 32px pada 600/768/1024/1279 (390 tetap 36px; tidak ada elemen ber-aksi lain di #businessFlowBody yang ikut berubah).
- M32-2: `<summary class="u-pointer">` 31px -> >=32px (Keuangan tab 5, Pajak tab 0/1; 390/768/1279).
- M32-3: teks 200% di 320px, tombol header kartu (Tagihan: Filter/Kalender/Tambah/▾; Piutang & Utang: Tambah/▾; kartu ber-`.u-flex.u-gap6.u-aic`, mis. Pensiun) terdorong ke x>320 (mis. ▾ Tagihan di x=438,5) karena aturan S2638 memaksa nowrap. Kini boleh membungkus.
  Bukti: 200% di 320 (37 halaman/tab): tombol meluber 5 -> 0. Pada 100% posisi/ukuran 58 tombol header kartu di 37 halaman/tab TIDAK berubah di 390 dan 320 (selisih 0).
  Catatan: aturan `.u-flexc8` sengaja dibatasi ke `#keuanganTab-utangpiutang`; versi luas mengubah tata letak 100% di Pajak tab 0 dan Aset tab 0 (ditolak). Baris Tagihan di 320/100% sudah melebihi kotaknya ~1,8px sebelum patch; margin khusus di @media (max-width:320px) menjaga posisinya persis sama.
  Emulasi 200%: font-size piksel tiap elemen dikali SEKALI dari nilai asli (semua dibaca dulu, baru ditulis).
- M33-1: kotak pratinjau onboarding (#obPreviewBox, dibuat onboarding.js) memberi angka warna hard-coded. Kontras merah #ef4444 (12px tebal) 3,02-3,77 pada tema terang/modern/gelap/graphite, hijau #22c55e 1,83-1,86 pada tema terang/modern. Kini memakai token --money-neg (>=4,52 di 4 tema) dan --money-pos (terang naik 1,83 -> 4,21; masih <4,5, token milik tema tidak diubah). CSS-only (selector atribut + !important); onboarding.js tidak diubah. Diukur ulang dengan sampling piksel di 390/320 dan tema terang/gelap: 0 teks gagal.

## Area E (reduced-motion), diukur dengan document.getAnimations() tiap 40 ms, reduced_motion='reduce' vs 'no-preference' (kontrol) di 1366
- Tidak ada masalah: dengan reduce 0 animasi >50 ms atau iterasi >1 pada pindah 8 halaman + semua tab, txModal/assetModal/productModal (drawer kw-drawer-in), billModal, backupModal, .flash-highlight, skeleton Dana Titipan (Keuangan > Laporan), toast/toastUndo, askConfirm, btn-spinner. Kontrol no-preference menghasilkan animasi (mis. 44 bermasalah pada pindah halaman), jadi pengukuran sahih. pin-shake: 400 ms pada kontrol, tidak ada animasi tersisa pada reduce.
- scrollIntoView({behavior:'smooth'}) eksplisit: pada reduce di Chromium scrollTop langsung lompat (1 nilai berbeda; kontrol 20 nilai), jadi tidak perlu diubah. Safari/Firefox tidak diuji.
- Banner update SW: satu baris komentar ditambahkan ke sw.js (dipulihkan, cmp OK); registration.update() memunculkan #pwaUpdateNotice (tombol Nanti 50x32, Muat ulang 83x32, tanpa animasi); klik "Muat ulang" me-reload sekali; transaksi sebelum/sesudah sama (1.301).

## Area F
- Kunci PIN setelah 5x salah (390 dan 320, jeda >=900 ms): pesan "Terlalu banyak PIN salah. Coba lagi dalam 29 detik." jelas, keypad redup dan tidak bisa diketuk, tanpa overflow, kontras pesan 5,98. Di 320 pesan membungkus 2 baris (28px, tinggi minimum 16px) sehingga keypad turun ~12px: tidak mengganggu, bukan temuan.
- Kontras onboarding: lihat M33-1. Tombol "Mulai Sekarang" (gelap di atas gradien emas) tidak bermasalah (angka 1,0 dari sampling sudut membulat hanyalah artefak).
- Cincin fokus: 19 elemen per tema (modern, dark): semuanya outline solid 2px dan tampilan berbeda saat fokus vs tidak (194-2598 piksel berbeda).
- Urutan Tab vs visual (Keuangan tab 0, Shop tab 0, Pengaturan): mengikuti urutan visual; kejadian "mundur" hanya strip tab/chip yang digeser horizontal dan kembali ke awal siklus.

## Hasil gerbang (v10 + M32 + M33)
- npm test: 10871 tes, pass 10870, skip 1, fail 0 (v10 polos: 10865/10864/1/0; +4 tes M32, +2 tes M33)
- eslint: 0 error (1876 warning lama)
- verify-bundle-freshness OK; verify-window-expose OK (87 modul)
- refresh-file-hashes --check: ok=302 basi=0 hilang=0

## Bukan bug (sesi 1)
- Deteksi "tertutup" pada tab ter-scroll di bawah sidebar nav (>=1024), chip Kasir di bawah panel checkout sticky, kolom cari Beranda di bawah header sticky: terpotong scroller/sticky.
- Celah nav salah ukur bila nav ber-kelas nav-hidden/transisi; pada >=1024px nav adalah sidebar.
- Halaman+tab = 37. 'b.red -78.94%/tahun' dan lapNetBadge pada 200%: tidak reproduksi.
- Pesan galat chat memakai nama "Gemini" walau provider "claude": di luar lingkup polish.
- Keputusan pemilik: indikator offline global disembunyikan (tidak diubah).

## Catatan verifikasi
- Ukur ulang di sesi lanjutan: reduce = 166 animasi, 0 melebihi 50 ms/1 iterasi (kontrol 202, 65 melebihi); scrollIntoView smooth pada reduce langsung (2 nilai scrollTop) vs halus pada normal (31); banner SW dan data 1.301 transaksi utuh; PIN 5x salah rapi di 390/320; fokus 70 elemen semua berubah visual; urutan Tab DOM header->halaman->nav tanpa lompatan mundur; kontras angka pratinjau onboarding setelah M33-1: merah >=4,52 (4 tema), hijau 4,86/7,7/6,72 (modern/gelap/graphite) dan 4,21 (terang, token tidak diubah).
- Percobaan JS yang memaksa scrollIntoView 'smooth' menjadi 'auto' pada reduce (nav-scroll.js) TIDAK dipakai: tidak terbukti perlu, dan memicu 3 error eslint (no-undef Element). nav-scroll.js sama dengan baseline.

## Rollback per milestone
- M33: hapus blok `/* M33 ... */` + tests/ui-minimal-polish-m33-2026-12-02.test.js.
- M32: hapus blok `/* M32 ... */` di akhir modern-ui-layer.css + tests/ui-minimal-polish-m32-2026-12-02.test.js, lalu `--write` hash.
- M31: hapus blok `/* M31 ... */` + tests/ui-minimal-polish-m31-2026-12-02.test.js.
- M25–M30: hapus blok `/* M25 ... */` s.d. `/* M30 ... */` (dan file test-nya) sesuai berkas v10.
