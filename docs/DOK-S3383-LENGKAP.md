# DOKUMEN LENGKAP — Input Servis Ringkas & Koreksi "Pembersihan Rem" (S3383, build 3445)

Dasar: app-main (9) + PATCH-S3382-KUMULATIF-BUILD-3440. Patch ini kumulatif (hanya file yang berubah).

## 1. Ringkasan
1. Catatan impor "Import: Pembersihan Rem" (1 Jun 2026, Vario 125) dikoreksi sesuai keputusan pemilik.
2. Kampas & cakram rem kini boleh bertindakan "bersih" di checklist.
3. Input servis (form Detail) diringkas tanpa menghapus fungsi: kartu checklist, kategori, Jenis Pekerjaan, petunjuk mode edit.

## 2. Keputusan data (pemilik)
Minyak rem DIGANTI; kampas & cakram DIBERSIHKAN; kaliper, master rem & reservoir, selang tetap DIPERIKSA.
Koreksi disimpan di backup-keluarga-W-2026-12-14-koreksi-rem.json (log id 1783591790610):
| Komponen | Sebelum | Sesudah |
|---|---|---|
| Jenis utama catatan | bersih | ganti |
| Kampas Rem Depan | periksa (baik) | bersih |
| Minyak Rem | ganti | ganti |
| Cakram Rem Depan | periksa (baik) | bersih |
| Kaliper / Master Rem / Selang | periksa | periksa (tetap) |
Dampak baseline pengingat (diukur di Chromium):
- Kampas: terakhir dibersihkan 2026-06-01 @15.917 km; terakhir diperiksa tetap 2026-06-30 @16.824.
- Cakram: terakhir dibersihkan 2026-06-01 @15.917; catatan "terakhir diperiksa 1 Jun" hilang (kini belum pernah diperiksa).
- Minyak rem: terakhir diganti tetap 2026-06-30 @16.824 (catatan lebih baru menang).
Ditambahkan satu entri editHistory (actionType, checklist) pada log tersebut.

## 3. Perubahan kode
| File | Perubahan |
|---|---|
| modules/vehicle/servis-checklist.js | `_validActionTypesFor`: kampas-rem-* & cakram-rem-* menerima `bersih` (sebelumnya hanya periksa/ganti, sehingga tindakan bersih ditimpa balik saat dibuka/disimpan). |
| modules/vehicle/servis.js | (a) Kartu komponen: tombol tindakan, hasil pemeriksaan (satu baris, `role=group`), Otomatis, Tidak berlaku tetap di baris utama; catatan kondisi, biaya, stok, katalog, foto, pengingat, Identitas SOT dilipat dalam `<details class="sc-more">` dengan ringkasan (biaya/stok/katalog/foto/interval/catatan). (b) Chip Kategori Servis satu baris yang bisa digeser (tinggi ±40 px), `aria-pressed`. (c) Kotak Jenis Pekerjaan: teks penjelasan dipindah ke `title`/`aria-label`. (d) Petunjuk mode edit dipersingkat (aturan sama). |
| tests/s3383-servis-checklist-ringkas.test.js | Tes kontrak baru. |
| tests/service-component-action-sot-s1810.test.js | Disesuaikan: kampas/cakram = periksa, ganti, bersih. |
| docs/, FILE-HASHES-SHA256.txt, bundle, html, sw.js | Hasil build & dokumen. |

## 4. Hasil ukur (Chromium 390 px, backup 14 Des 2026)
- Kartu Sistem Pengereman (6 komponen): 3.612 px -> ±1.690 px.
- Checklist kini mulai ±437 px dari atas modal edit dan terlihat di layar pertama.
- Semua kontrol di dalam Detail terbukti ada: catatan kondisi, biaya, stok, katalog, foto, interval, Identitas SOT. Detail tetap terbuka saat tombol tindakan/kondisi ditekan.
- Tab Detail, Pengingat, Riwayat, Audit terbuka tanpa error.
- Input baru (klik nyata): kategori Pengereman -> Kampas "Bersih" -> catatan -> Simpan: tersimpan (+1 baris, tindakan bersih), 0 error.
- Simpan DENGAN perubahan pada catatan impor: 124 -> 129 baris adalah normalisasi sesi checklist (satu baris per komponen); tindakan tiap baris benar dan baseline pengingat identik sebelum/sesudah.

## 5. Cara pasang
1. Terapkan PATCH-S3383-KUMULATIF-BUILD-3445.zip ke app-main; upload SEMUA file di dalamnya (bundle, html, sw.js, bukan hanya HTML).
2. Import / Restore backup-keluarga-W-2026-12-14-koreksi-rem.json agar data rem terkoreksi.
3. Jangan koreksi lewat tombol Simpan (memecah baris, lihat butir 4).

## 6. Tes
Tes servis S3380-S3383, S1810, S256AU (hash), bundle freshness lulus. Tes penuh: 11.932 tes, 11.928 lulus, 0 gagal, 4 dilewati.

## 7. Batas & catatan
- Tombol tindakan 36 px (di bawah target 44 px kartu Pengingat) — tidak diubah.
- Chip kategori kini digeser horizontal; kategori di luar layar terlihat dengan menggeser.
- Hanya grup Pengereman yang diukur tingginya.
- Baris "Minyak Rem" 1 Jun dapat muncul ganda setelah simpan ulang (data impor asli sudah punya baris sendiri); baseline tidak terpengaruh.
- Kampas/cakram belakang dan komponen lain tidak diubah aturannya, kecuali id `kampas-rem-*`/`cakram-rem-*`.
