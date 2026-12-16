# Usulan dan keputusan (akhir S3378)

Dasar: `PROMPT-LANJUTAN-S3378.md`, `CATATAN-S3378.md`, `docs/AUDIT-KECEPATAN-MUAT-S3378.md`, dan temuan selama uji browser.
Status S3378: tes penuh 11920 lulus / 0 gagal / 4 skip; CSS terakhir: styles.css 179949 B (penuh), pwa-ui-layer.css 14977 B (penuh), modern-ui-layer.css 127534 B (sisa 466 B dari batas 128000; JANGAN tambah), text-polish.css 1065 B (anggaran 3000 B, sisa 1935 B).

Legenda: **Nilai** = manfaat bagi pengguna; **Risiko** = peluang merusak fungsi/tes; **Perlu persetujuan** = prompt mewajibkan tanya dulu.

## KEPUTUSAN (disepakati di akhir S3378)
**Dikerjakan:** #1 (SELESAI), #9 (triase SELESAI, hanya baca; lihat `docs/TRIASE-67-ID-SMOKE-TEST-S3378.md`), #13 (SELESAI: bagian "Catatan rilis" di bawah sudah final).
**Menunggu Anda:** #12 uji di HP asli (Chrome Android + Safari iOS: Jalan dengan GPS, offline, tampilan tablet). Hasilnya menjadi dasar keputusan kecepatan.
**Opsional, hanya bila diminta:** #3 paket futuristik, #10 tablet 1024-1279 px (3 screenshot).
**Ditunda sampai ada pemicu:** #4 skeleton, #5 pecah cluster vehicle. Pemicu: FCP di HP asli > 2,5 dtk, atau aplikasi terasa lambat dibuka. Bila terpicu, mulai dari #4 (bukan #5). Alasan: FCP produksi-setara pada CPU 4x = ±1,73 dtk (<1,8 dtk ambang "baik" web.dev, belum termasuk jaringan); aplikasi local-first dan kunjungan berulang dilayani cache SW; risiko `document.write` dan integritas data servis.
**Dilewati:** #2, #6, #7, #8, #11 (nilai kecil/tidak terukur; lazy Ride membuktikan penghematan byte sekecil itu tidak terukur).
Urutan berikutnya: uji HP asli -> putuskan #3 dan #10 -> kembali ke kecepatan hanya bila data menuntut.

## Ringkasan prioritas
| # | Usulan | Jenis | Nilai | Risiko | Perlu persetujuan |
|---|---|---|---|---|---|
| 1 | **SELESAI** Tile statistik BBM lebih sempit dari kartu | Bug nyata (CSS) | Rendah-sedang | Rendah | Tidak |
| 2 | Emoji "⬇️ Tampilkan lebih banyak" -> ikon | Preferensi desain (ubah logika JS) | Rendah | Sedang | **Ya** (prompt C.3) |
| 3 | Paket "futuristik tapi ringan" (D) | Preferensi desain (CSS) | Sedang | Sedang | **Ya** (hanya bila diminta) |
| 4 | Skeleton/shell awal sebelum bundle B | Kecepatan | **Tinggi** | **Tinggi** | **Ya** (ubah arsitektur) |
| 5 | Pecah cluster vehicle: data/SOT eager, UI lazy | Kecepatan | Tinggi | Tinggi | **Ya** |
| 6 | Backup/Restore + editor sekali-pakai ke lazy | Kecepatan | Rendah-sedang | Sedang | Ya |
| 7 | Evaluasi Pajak dan Aset lanjutan sebagai kandidat lazy | Kecepatan | Belum diketahui | Sedang | Ya |
| 8 | Gabung 6 CSS jadi 1 | Kecepatan | Rendah | Rendah-sedang | Ya |
| 9 | **TRIASE SELESAI (baca-saja)** Triase 67 "ID dirujuk tapi tidak ada di HTML" (smoke-test) | Kebersihan kode / bug potensial | Sedang | Rendah | Tidak |
| 10 | Kenyamanan baca tablet 1024-1279 px | Evaluasi desain | Rendah-sedang | Rendah | Tidak |
| 11 | Baris yatim dari nama produk (data) | Preferensi desain | Rendah | Rendah | Tidak |
| 12 | **MENUNGGU ANDA** Uji lintas-browser/perangkat/jaringan nyata | Verifikasi | **Tinggi** | Tidak ada | Tidak |
| 13 | **SELESAI** Catatan rilis: sinkron `docs/`, bump versi | Operasional | Rendah | Rendah | Tidak |

---

## 1. Tile statistik BBM lebih sempit dari kartu (BUG NYATA, CSS) - SELESAI
**Hasil:** akar masalah = `.bbm-stat-grid` (grid 3 kolom) adalah anak flex `0 1 auto` dari `#cnTab-bbm` (flex row wrap), jadi lebarnya mengikuti isi: 277 px (akun kosong) dan 339 px (seed) dari 366 px. Perbaikan: `#cnTab-bbm .bbm-stat-grid{width:100%}` di `text-polish.css` (+38 B, 1065 B total). Terukur grid = kartu: 390 px 366=366, 360 px 336=336, 320 px 296=296, tile 118/109/95 px merata, overflow 0 (akun kosong dan seed). Di 820 px grid mengisi baris penuh 696 px di atas kartu dua kolom. `#sparepartDashboard .bbm-stat-grid` tidak tersentuh (selektor dibatasi ke `#cnTab-bbm`).
**Catatan awal (sebelum dikerjakan):**
- **Gejala:** Mobil > BBM, akun kosong, 390 px: tiga tile ("Rata² km/liter", "Total liter", "Total biaya") berhenti di ±500 px dari lebar 680 px (dsf 2) dan rata kiri; kartu di sekitarnya selebar penuh (366 px).
- **Akar (sudah terbukti untuk kartu Fuel, S3378 C.2):** induk `#cnTab-bbm` adalah `display:flex; flex-direction:row; align-items:center`, sehingga anak ber-`flex:0 1 auto` menyusut mengikuti isi saat kontennya pendek. Kartu Fuel sudah diperbaiki dengan `#fuelIntelWrap{width:100%}`.
- **Usulan:** aturan lebar 100% untuk wadah tile statistik (cari id/kelasnya lewat `document.querySelectorAll('#cnTab-bbm > *')`), di `text-polish.css` (±60 B). Alternatif lebih menyeluruh: `#cnTab-bbm > *{width:100%}` (perlu cek tab Jalan/Servis/Pajak yang punya anak flex sengaja).
- **Verifikasi:** ukur lebar tile vs kartu di 390/360/320 px pada akun kosong dan seed; overflow 0; jalankan tes fuel-card dan fase4.
- **Risiko:** rendah; hati-hati selektor lama yang sangat spesifik (periksa aturan yang cocok lewat `document.styleSheets`).

## 2. [DILEWATI] Emoji tersisa "⬇️ Tampilkan lebih banyak" (butuh ubah logika)
- Label diatur lewat `textContent`, sehingga ikon SVG (markup) tidak bisa dimasukkan tanpa mengubah ke `innerHTML` atau membangun node. Ini mengubah logika, jadi prompt meminta tanya dulu.
- **Usulan:** ganti emoji dengan `<svg class="ico" aria-hidden="true"><use href="#i-chev"/></svg>` + teks, dibangun lewat `createElement` (hindari `innerHTML` dengan data pengguna). Cari semua pemakai: `grep -rn "Tampilkan lebih banyak" modules`; perbarui tes yang mencocokkan string.
- **Risiko:** sedang (banyak daftar memakai pola ini; tes mencocokkan teks persis).

## 3. [OPSIONAL, hanya bila diminta] Paket "futuristik tapi ringan" (D) - hanya bila diminta
Spesifikasi dari prompt: CSS murni, <2 KB; gradasi halus kartu hero; glow tipis tab aktif; angka utama lebih besar (`tabular-nums`); transisi 150-200 ms pada tab di bawah `@media (prefers-reduced-motion: no-preference)`; `backdrop-filter` HANYA di header/bar nav (jangan melanggar tes `perf-t1-backdrop-coarse-pointer`).
- **Anggaran:** `text-polish.css` sisa 1973 B dari 3000 B. Paket <2 KB nyaris pas; bila melewati, naikkan anggaran di `scripts/performance-budget.js` dengan alasan tertulis.
- **Jangan** menambah ke `modern-ui-layer.css` (sisa 466 B) atau `styles.css`/`pwa-ui-layer.css` (penuh).
- **Verifikasi:** 4 tema (dark, graphite, modern, light), tanpa overflow di 390/320/820/1280, screenshot sebelum/sesudah, ukur kontras teks di atas gradasi (>=4,5:1), cek `prefers-reduced-motion` (emulasi `reducedMotion: 'reduce'` -> tanpa transisi), cek performa (tidak menambah long task; `backdrop-filter` tidak di kartu).
- **Risiko:** sedang; selektor lama sangat spesifik dan tes mencocokkan teks CSS persis (jangan ubah format "; ").

## 4. [DITUNDA, pemicu: FCP HP asli >2,5 dtk atau terasa lambat; mulai dari sini] Skeleton/shell awal sebelum bundle B (nilai tertinggi untuk kecepatan)
- **Latar:** `bundle-load-guard.js` memuat bundle A dan B dengan `document.write` yang memblokir parser. Produksi-setara (CPU 4x): FCP ±1,73 dtk, DOMContentLoaded ±1,33 dtk, long task ±0,71 dtk. Profil CPU tidak menunjukkan satu fungsi dominan; biayanya tersebar di ±350 modul eager. Jadi memperkecil byte saja tidak mengubah FCP (terbukti oleh lazy Ride: -32 KB, tidak terukur).
- **Usulan:** render shell (header + nav + kerangka kartu) sebelum bundle B, lalu muat B `defer` atau setelah paint pertama.
- **Prasyarat/risiko tinggi:** banyak `document.write(MODAL_HTML[...])` di bawah bundle bergantung pada fungsi di bundle; urutan muat tidak boleh berubah. Perlu audit semua penulis inline, `self-test`, dan tes yang memuat bundle.
- **Kriteria keberhasilan:** FCP turun >=300 ms pada CPU 4x dengan >=15 putaran bergantian + uji A/A sebagai kontrol; semua tes lulus; tidak ada flash onboarding/PIN (lihat catatan BUGFIX di `pwa-setup.js`).

## 5. [DITUNDA, setelah #4 bila terpicu] Pecah cluster vehicle (data/SOT eager, UI lazy)
- **Fakta:** `modules/vehicle` = 1,97 MB source di bundle B (143 file). Terbesar: servis.js 186 KB, vehicle-core.js 110 KB, sparepart-servis.js 98 KB, servis-b.js 88 KB, vehicle-part-sot.js 78 KB, service-master-data.generated.js 77 KB, sparepart-servis-ui.js 72 KB, servis-checklist.js 61 KB.
- **Mengapa tidak sekadar ditandai lazy:** dipakai jalur eager Beranda (kartu Perlu Perhatian/Kendaraan), reminder, notifikasi, dan SOT servis. Modul seperti servis.js mencampur data + render.
- **Usulan:** peta dependensi per fungsi (siapa memanggil apa di jalur Beranda), lalu pecah menjadi inti data/SOT (eager) dan render/UI (lazy) mulai dari servis.js + servis-b.js + sparepart-servis-ui.js. Potensi ±300-500 KB raw (±5-8% bundle B).
- **Pola yang dipakai:** `RIDE_FEATURE_SCRIPTS` + `ensureRideFeatureScripts()` di `feature-lazy-loader.js`; daftarkan owner di registri dispatcher (`features-helpers-global-security.js`), `audit-lazy-boundaries.js`, `audit-bundle-b-residency.js`, daftar offline-warm, pin tes s2252/s2391.
- **Risiko:** tinggi untuk integritas data servis; kerjakan satu sub-cluster per sesi.

## 6. [DILEWATI] Backup/Restore dan editor sekali-pakai ke lazy
- Kandidat: `backup-restore.js` (±110 KB source), `service-history-bulk-identity-editor.js` (27 KB), `service-history-component-explorer-s2006.js` (9,7 KB), `service-history-audit-package.js` (14,8 KB).
- **Syarat:** konsumen eksternal diperiksa satu per satu. Analisis simbol otomatis terlalu berisik (nama umum seperti `items`, `target`, `status`); gunakan pencarian simbol khas (nama global kapital) seperti yang dilakukan untuk Ride.
- **Catatan:** Backup/Restore dipanggil saat boot untuk pemulihan; pastikan tidak ada pemulihan otomatis yang bergantung padanya.

## 7. [DILEWATI] Evaluasi Pajak dan Aset lanjutan (kandidat dari prompt, BELUM dievaluasi)
- Prompt E menyebut Pajak, Renovasi, Aset lanjutan. Renovasi sudah lazy (tetap dimuat saat startup bila ada proyek klien: `ensureKlienEngineSafe` di akun.js, disengaja). Pajak dan Aset lanjutan belum diukur.
- **Langkah:** ukur ukuran + konsumen eksternal modul Pajak (`modules/finance/pajak-*`, `pajak-aset-ui-wrappers.js`) dan Aset lanjutan; laporkan ukuran dulu, baru usul.

## 8. [DILEWATI] Gabung 6 CSS jadi 1
- Mengurangi round-trip dan memperpendek rantai render-blocking (6 file, ±343 KB raw / ±65 KB gzip).
- **Kendala:** banyak tes dan skrip (`sw.js`, `sync-docs.js`, `verify-docs-sync.js`, `build-preview.js`, `performance-budget.js`) mengacu nama file; anggaran per file harus diganti anggaran gabungan.
- **Risiko:** rendah-sedang; nilai kecil bila SW sudah meng-cache (kunjungan berulang).

## 9. Triase 67 - TRIASE SELESAI (hanya baca)
**Hasil (detail di `docs/TRIASE-67-ID-SMOKE-TEST-S3378.md`):** tidak ada risiko crash; 0 dari 67 ID muncul di DOM saat crawl 6 halaman + semua tab/sub-tab (seed 1324 tx), jadi kemungkinan besar UI lama yang HTML-nya sudah dihapus. Bukti kode mati: `checkBills` (tagihan-kalender.js) selalu keluar lewat `if(!banner)return;` karena `#billBanner` tidak ada di HTML. `page-dashboard` = id legacy (kini `page-dashboard-hub`), aman. Pembersihan = sesi terpisah per kelompok (tidak dihapus massal). **Catatan awal:** "ID dirujuk getElementById() tapi tidak ada di HTML" (smoke-test dev)
- **Fakta:** sudah ada sebelum S3378 (diukur pada baseline: 67 masalah). Contoh: dashAccList, dashAccTotal, nextPulang, ldrCycle, ldrNum, ldrSub, ldrUnit, ldrFill, ldrDate, dashSewaKiosReminderCard, gdDisconnectBtn, gsDisconnectBtn, dashDana...
- **Kemungkinan:** (a) elemen dibuat dinamis dan memang sah (smoke-test hanya mengenali pola `id="..."` dan `.id=`), (b) referensi mati sisa refaktor (kode tidak berfungsi diam-diam).
- **Langkah:** kelompokkan per file; untuk tiap ID cari penulisnya (`createElement`, template `id=\"x\"`, konkatenasi); yang benar-benar mati: hapus atau perbaiki. Hasil: daftar "sah" (perbaiki deteksi smoke-test) vs "mati" (bug potensial).
- **Cara menjalankan:** buka dengan `localhost` atau `?dev=1`; lihat console `[smoke-test]`.

## 10. [OPSIONAL] Kenyamanan baca tablet pada 1024-1279 px
- Batas 720 px hanya di 768-1023 px (S3378 A). Di 1024-1279 px sidebar aktif dan halaman selebar ±790-1047 px; belum dinilai apakah teks/kartu terlalu melebar (mis. iPad landscape).
- **Langkah:** screenshot Beranda/Uang/Shop/Mobil di 1024, 1180, 1279; bila terlalu lebar, usul batas ±900 px di rentang itu (hati-hati tes fase4a/4b/4c dan layout tabel `tx-tbl`).

## 11. [DILEWATI] Baris yatim dari nama produk (data)
- Sisa baris pendek pada `.tx-name` (line-clamp, teks dari data pengguna, 15 px). Usul opsional: `text-wrap:pretty` pada `.tx-name`; tidak semua kasus bisa dihindari (nama sangat panjang). Nilai rendah.

## 12. Verifikasi yang belum bisa dilakukan di sandbox - MENUNGGU ANDA (uji HP asli)
- **Browser:** hanya Chromium; belum Firefox, WebKit/Safari iOS (perilaku `text-wrap:pretty`, `backdrop-filter`, `env(safe-area-inset-*)`, SW/IndexedDB berbeda).
- **Perangkat nyata:** GPS Ride sungguhan (mock tidak punya data kecepatan; "Position unavailable" muncul di mock offline), baterai, performa di HP menengah (CPU 4x hanya aproksimasi).
- **HTTPS produksi:** SW hanya terdaftar di HTTPS atau `localhost` persis (`pwa-setup.js: isHosted`); uji SW saya memakai `localhost` sehingga dev-mode (smoke-test) aktif. Uji ulang di domain HTTPS asli.
- **Jaringan nyata:** waktu unduh kunjungan pertama belum terukur (estimasi: ±1 dtk di 9 Mbps, ±5-6 dtk di 1,6 Mbps). Gunakan Lighthouse/WebPageTest dari HP.
- **Metodologi pengukuran kecepatan:** gunakan hostname non-dev (di localhost, `smoke-test.js` aktif dan menggelembungkan angka), minimal 15 putaran bergantian + uji A/A sebagai kontrol; A/B 7 putaran tidak bisa membedakan perubahan <10%.

## 13. Catatan rilis/operasional - SELESAI (final)
- `docs/` tidak sinkron dengan root sejak lama (disengaja, tidak diperiksa tes). `node scripts/verify-docs-sync.js` melaporkan `text-polish.css` dan `manifest.json` belum sinkron: jalankan `node scripts/sync-docs.js` HANYA saat rilis. (Dalam S3378 saya sempat menjalankannya dan menimpa 6 file `docs/`; sudah dikembalikan ke keadaan sebelumnya.)
- Setiap `node scripts/build.js` menaikkan nomor versi (`?v=`, nama cache SW) dan menulis ulang beberapa file sumber (stempel versi); wajar bila daftar "file berubah" panjang.
- Setelah ubah JS/HTML/CSS: `build --require-minify` -> `refresh-file-hashes --write` -> tes penuh. `backups/` = artefak build, jangan masuk zip.
- Perubahan residency bundle B memerlukan pembaruan pin tes `s2252` dan `s2391` (kini 351 file) dan `audit-bundle-b-residency.js`.

## Eksperimen yang sudah gagal (jangan diulang)
- `html body .page{max-width:720px}` (kalah spesifisitas dari `body[data-theme] .page`); batas 720 sampai 1279 px (tidak konsisten dengan sidebar >=1024 px).
- Mengukur performa di localhost/127.0.0.1 (smoke-test dev aktif).
- A/B dengan 7 putaran untuk perubahan <10% (di bawah noise; uji A/A saja memberi selisih ±10%).
- Mengklaim percepatan dari lazy Ride (-32 KB minified, -4 KB gzip): tidak terukur.
- Analisis simbol otomatis untuk mencari konsumen modul (terlalu berisik); pakai nama global khas.
- Sertifikat HTTPS self-signed untuk uji service worker (ditolak Chromium meski dengan flag SPKI).
