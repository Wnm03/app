# Audit kecepatan muat (S3378)

Alat ukur: Chromium (Playwright) + CDP, viewport 390x844, CPU throttle 1x dan 4x (setara HP menengah), 3 putaran per skenario (median), data uji = backup-keluarga-W-2026-12-14 (1324 transaksi) dan akun kosong. Jaringan = localhost, jadi **waktu unduh belum terhitung** (lihat estimasi di bawah).

## KOREKSI PENTING: jangan ukur di localhost
`modules/shared/smoke-test.js` aktif di "mode dev", dan `localhost` / `127.0.0.1` dianggap dev (isDevMode). Di mode dev ia memindai ulang seluruh source (fetch ulang bundle, regex, querySelectorAll) = ±170-300 ms CPU 4x. Pengukuran pertama S3378 memakai 127.0.0.1 sehingga FCP dan "permintaan ganda bundle" **menggelembung/keliru**. Ukur dengan hostname non-dev, mis. `--host-resolver-rules="MAP kw.test 127.0.0.1"` lalu buka `http://kw.test:PORT/`.

## Baseline benar (produksi-setara, sebelum perubahan S3378-E)
| Skenario | FCP | DOMContentLoaded | Total long task |
|---|---|---|---|
| Akun kosong, CPU 1x | 420 ms | 350 ms | 61 ms |
| Akun kosong, CPU 4x | 1752 ms | 1399 ms | 756 ms |
| Seed 1324 tx, CPU 1x | 400 ms | 311 ms | 56 ms |
| Seed 1324 tx, CPU 4x | 1732 ms | 1332 ms | 711 ms |

(Angka lama di dev-mode: FCP 744 ms / 2948 ms. Jangan dipakai.)

## Ukuran muat
| File | Raw | Gzip |
|---|---|---|
| app-bundle-a.min.js | 1.320.238 B | ±334 KB |
| app-bundle-b.min.js (sebelum) | 3.025.645 B | ±776 KB |
| app-bundle-b.min.js (sesudah Ride lazy) | 2.993.830 B | ±772 KB |
| index.html | 378 KB | 83 KB |
| 6 file CSS | ±343 KB | ±65 KB |
Total muat awal setelah S3378: gzip ≈ 1,107 MB (batas peringatan 1,218 MB). Estimasi unduhan kunjungan pertama (bukan ukuran): ±1 dtk di 4G cepat (9 Mbps), ±5-6 dtk di 1,6 Mbps. Kunjungan berikutnya dilayani cache service worker.

## Temuan
1. **Bundle A dan B memblokir parser.** `bundle-load-guard.js` memuat keduanya dengan `document.write`; HTML sesudahnya menunggu. Alasannya sah (banyak `document.write(MODAL_HTML[...])` di bawahnya memakai fungsi bundle), tapi ini komponen terbesar FCP di HP lambat.
2. **Hanya 31% (A) dan 15% (B) fungsi bundle yang dipanggil saat startup** (coverage level-fungsi, CDP). V8 hanya pre-parse fungsi tak terpakai, jadi biayanya terutama unduhan + pre-parse, bukan eksekusi.
3. **Profil CPU startup (4x, produksi-setara):** idle 3060 ms; native (parse/compile/layout/paint) 666 ms; JS self-time: bundle B 352 ms, bundle A 275 ms, inline 193 ms, renovasi.js 55 ms, boot-early.js 47 ms. Tidak ada satu fungsi dominan; fungsi terberat 81 ms (`app-bundle-a` baris 7), `querySelectorAll` 106 ms agregat. Artinya startup adalah "banyak pekerjaan kecil" dari ±350 modul eager, bukan satu titik panas.
4. **renovasi.js tetap dimuat saat startup bila data punya proyek klien**: `ensureKlienEngineSafe` (modules/finance/akun.js) sengaja memuatnya karena `saldoPribadi` bergantung padanya. Bukan bug.
5. **Permintaan ulang bundle ±450 ms** yang saya laporkan sebelumnya = smoke-test dev-mode, bukan pemanasan offline. Di produksi tidak terjadi. Pemanasan offline (`scheduleOfflineWarm`) memang ada, tapi ditunda 6 dtk + requestIdle dan dilewati pada Hemat Data/2G.
6. Komposisi bundle B (source): vehicle 1,97 MB, finance 1,71 MB, shared 0,71 MB, asset 0,34 MB.

## Yang dikerjakan (usulan #1, versi aman)
Modul **Ride** (7 file: ride-activity-metrics, -gps-recorder, -storage, -ui, -map, -history, -vehicle-integration; ±112 KB source) dikeluarkan dari GROUP_B dan dimuat on-demand saat tab Mobil > Jalan dibuka.
- `scripts/build.js`: 7 entri dihapus dari GROUP_B (358 -> 351 file).
- `modules/shared/feature-lazy-loader.js`: `RIDE_FEATURE_SCRIPTS` + `ensureRideFeatureScripts()` (urutan = urutan lama, idempoten, retry bila gagal) + masuk daftar offline-warm.
- `modules/shared/modules-render-b.js` (cabang tab 'jalan'): bila `RideUI` belum ada, muat lalu render hanya jika pengguna masih di tab Jalan; gagal muat -> `__moduleLoadFail`.
- `modules/vehicle/car-notes-performance.js`: inventaris diagnostik tidak menganggap Ride "hilang" bila loader tersedia.
- `scripts/audit-lazy-boundaries.js` (+24 cek, kini 123/123) dan `scripts/audit-bundle-b-residency.js` (daftar lazy) diperbarui.
- Pin tes diperbarui: `s2252-bundle-b-residency-contract` dan `s2391-regression-contract-realignment` (358 -> 351).
Pemanggil Ride di luar cluster hanya satu (modules-render-b.js) dan sudah berguard `typeof RideUI`. Modul Ride tidak punya efek samping saat boot.

Bukti browser: 0 request ride-* saat startup dan saat membuka Mobil; 7 file dimuat tepat saat tab Jalan dibuka, sekali saja (bolak-balik tab tidak memuat ulang); isi tab Jalan normal; overflow 0; tanpa error console. Tes penuh 11920 lulus / 0 gagal / 4 skip; performance-budget lulus (B 59,9% dari batas).

## Dampak terukur: TIDAK TERUKUR
Pengurangan hanya -31,8 KB minified (-4 KB gzip, 0,7% bundle B). A/B 7 putaran bergantian (CPU 4x) tidak bisa membedakannya: uji A/A (kode identik) saja memberi selisih ±10%. Jadi **tidak ada klaim percepatan**. Perubahan ini benar dan aman, tapi bukan solusi kecepatan.

## Mengapa #1 versi besar (cluster Servis/Sparepart) tidak dikerjakan
Cluster terbesar di bundle B (servis.js 186 KB, vehicle-core, sparepart-servis, servis-b, vehicle-part-sot, service-master-data, servis-checklist) dipakai oleh jalur eager: kartu "Perlu Perhatian"/Kendaraan di Beranda, reminder, notifikasi, dan SOT servis. Memindahkannya memerlukan memecah modul (bagian render vs bagian data/SOT), bukan sekadar menandai lazy. Risiko tinggi untuk integritas data servis; butuh sesi sendiri dengan peta dependensi per fungsi.

## Rekomendasi berikutnya (urut nilai/risiko)
1. **Skeleton/shell awal sebelum bundle B** (B `defer`, atau muat setelah render pertama). Satu-satunya langkah yang menurunkan FCP secara nyata di HP lambat. Risiko tinggi: bergantung pada urutan `document.write(MODAL_HTML...)`; perlu audit semua inline writer.
2. **Pecah modul vehicle eager** menjadi inti data/SOT (eager) dan render/UI (lazy), dimulai dari servis.js + servis-b.js + sparepart-servis-ui.js. Potensi ±300-500 KB raw. Risiko sedang-tinggi.
3. **Gabung 6 CSS menjadi 1** (kurangi round-trip). Risiko rendah, tapi banyak tes mengacu nama file.
4. Backup/Restore (110 KB source) dan modul editor sekali-pakai (bulk identity editor 27 KB) ke lazy: butuh cek konsumen satu per satu.
5. Metodologi: pakai hostname non-dev, minimal 15 putaran bergantian + A/A sebagai kontrol sebelum mengklaim percepatan < 10%.

## Eksperimen yang tidak berguna (jangan diulang)
- Mengukur di localhost/127.0.0.1 (dev-mode memicu smoke-test).
- A/B dengan 7 putaran untuk perubahan < 10%: di bawah noise.

## Uji real di browser (Chromium, Playwright, S3378)
Semua dengan data seed 1324 transaksi, PIN dimasukkan lewat UI.
1. **Offline penuh (service worker aktif, `http://localhost`)**: online 9 dtk -> SW aktif, cache `kw-cache-v3428` berisi ke-7 file ride-*.js (offline-warm bekerja) -> `setOffline(true)` -> reload: aplikasi hidup -> Mobil > Jalan: `RideUI` termuat dari cache SW tanpa jaringan.
2. **Alur Ride dengan GPS tiruan (offline)**: Mulai ("Merekam") -> 4 perpindahan koordinat -> Jeda ("Dijeda") -> Lanjut -> Selesai: 0,43 km / 29 dtk. IndexedDB `kw_ride_storage_v1`: rides=1, trackpoints=6. Overflow 0. Catatan: toast "Position unavailable" muncul sesaat karena mock geolocation Chromium saat offline; kecepatan 0 karena mock tanpa data speed (artefak uji, bukan bug).
3. **Regresi ditemukan & diperbaiki oleh uji ini**: smoke-test dev melaporkan 5 aksi `RideUI.start/pause/resume/stop/discard` "tidak ter-expose" setelah Ride lazy. Perbaikan: daftarkan `RideUI: typeof ensureRideFeatureScripts...` di registri lazy-owner dispatcher (`features-helpers-global-security.js`) + kontrak di `audit-lazy-boundaries.js` (124/124). Smoke-test kembali 67 masalah (semuanya lama, sebelum S3378) dan 49 aksi lazy ditunda (44 + 5 Ride).
4. **Crawl semua halaman/tab** (Beranda, Uang, Shop, Aset, Mobil, Pajak; 34 tab per lebar) di 390, 820, 1280 px: 0 overflow, 0 bocor markup (`<svg`, `&lt;`, `[object Object]`, `undefined`, `NaN`), 0 error JS. Satu `ERR_NAME_NOT_RESOLVED` = sumber eksternal, sandbox tanpa internet.
5. Respons 503 saat offline hanya `perf-marks.js` dan `smoke-test.js` (skrip dev-mode, memang tidak diprecache); tidak ada di produksi.

Batasan jujur: hanya Chromium (tidak ada Firefox/WebKit/Safari iOS di sandbox ini); GPS adalah mock; SW diuji di `localhost` (HTTPS self-signed ditolak Chromium untuk SW) sehingga dev-mode ikut aktif; belum diuji di perangkat fisik. Uji di HP asli tetap disarankan untuk GPS nyata dan Safari iOS.
