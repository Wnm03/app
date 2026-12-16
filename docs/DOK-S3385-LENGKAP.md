# DOKUMEN LENGKAP — Minyak Rem tertaut & baseline catatan impor (S3385, build 3447)

Dasar: app-main (9) + PATCH-S3384-KUMULATIF-BUILD-3446. Patch ini kumulatif (hanya file yang berubah; S3380–S3384 ikut terbawa). Menutup dua catatan terbuka di DOK-S3384.

## 1. Minyak Rem tercentang lagi di sesi 610, tanpa menimpa biaya
Masalah: setelah catatan impor dipecah, Minyak Rem (baris asli Rp 8.000 + tautan transaksi) tidak dibuat ulang sehingga tidak muncul di checklist sesi.
Perbaikan:
- `servis.js` (`openModal`): komponen yang tercatat `DEDUP` di `editHistory` sesi ikut dimuat ke checklist (hanya checklist-nya; baris asli tidak diubah).
- `service-session-mutation-s2047.js`: dedup berlaku juga untuk sesi yang sudah bersessionId **bila** kembarannya tercatat di jejak `DEDUP` sesi itu. Simpan kedua tidak membuat baris, tidak menulis `ADDED`, dan tidak menambah entri riwayat baru. Kembaran tanpa jejak `DEDUP` tidak pernah dibuang.
Dibuktikan di Chromium (backup 14 Des 2026): buka → simpan → buka ulang → simpan lagi: baris 124 → 128 → 128; Minyak Rem 1 Jun tetap satu baris (id 1783591790608, Rp 8.000, tautan transaksi utuh); jumlah & total transaksi sama; `minyak-rem` tercentang saat dibuka ulang.

## 2. Beda baseline cakram/kampas sebelum vs sesudah simpan
Akar masalah: catatan impor lama adalah satu baris dengan tindakan baris `ganti` dan checklist tertanam. Fungsi baseline (`_matchesActionTypeForReset`) memakai tindakan baris untuk semua komponen di dalamnya, sehingga sebelum disimpan ulang cakram terbaca "ganti @15.917" (padahal "bersih") — dan setelah dipecah berubah. Itu sebabnya klaim S3383 "baseline identik" tidak terbukti pada pengukuran saya di S3384.
Perbaikan (`servis-b.js`): untuk baris lama bertanda checklist >1 tanpa sessionId, tindakan diambil dari entri checklist yang cocok dengan kategori pengingat.
Hasil ukur (km terakhir per tindakan, via `getLastServiceKmForCat`), identik **sebelum simpan, sesudah simpan 1, dan sesudah simpan 2**:
| Komponen | ganti | bersih | periksa |
|---|---|---|---|
| Kampas Rem Depan | — | 15.917 | 16.824 |
| Cakram Rem Depan | — | 15.917 | — |
| Minyak Rem | 16.824 | — | — |
Perubahan perilaku yang disengaja: cakram tidak lagi dihitung "diganti @15.917" (sesuai keputusan pemilik: dibersihkan), jadi pengingat ganti cakram tidak ter-reset oleh catatan 1 Jun. Jika Anda lebih suka perilaku lama, ini satu blok di `servis-b.js`.

## 3. Tes
- Tes penuh 32 shard: 11.941 tes, 11.937 lulus, 0 gagal, 4 dilewati (+3 tes baru di `tests/s3385-…`).
- Sapuan S3384 diulang: 244 kombinasi, 0 pelanggaran. Hash S256AU, bundle-freshness lulus.

## 4. Batas
- Hanya Chromium yang meniru HP; belum perangkat sentuh asli.
- Cakram tetap belum punya catatan "terakhir diperiksa" (konsekuensi keputusan data).
- `servis.js` 2.095 baris (batas guard 2.100): belum dipecah.
