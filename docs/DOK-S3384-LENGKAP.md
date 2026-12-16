# DOKUMEN LENGKAP — Perapian Checklist Servis (S3384, build 3446)

Dasar: app-main (9) + PATCH-S3383-KUMULATIF-BUILD-3445. Patch ini kumulatif (hanya file yang berubah; S3380–S3383 ikut terbawa).

## 1. Ringkasan
Menutup empat kekurangan yang tercatat setelah S3383 — tanpa fitur yang berkurang:
1. Gaya inline checklist servis dipindah ke kelas CSS (`tokens.css`, blok "S3384"); tema gelap/terang ikut lewat `var()`.
2. Pengujian diperluas: semua kendaraan × semua grup × 4 konfigurasi layar/tema, ada bukti tangkapan layar.
3. Target sentuh 44 px (`--touch-min`) untuk tombol tindakan, ✓, hasil pemeriksaan, Otomatis, ringkasan Detail/Biaya/Pengingat dan chip kategori; chip kini punya petunjuk geser.
4. Simpan ulang catatan impor lama tidak lagi menggandakan komponen yang sudah punya baris sendiri.

## 2. Perubahan kode
| File | Perubahan |
|---|---|
| modules/vehicle/servis.js | Kartu checklist, header, kartu grup, ringkasan biaya sesi, dan baris Kategori Servis memakai kelas `sc-*` (0 atribut `style=` tersisa di blok itu). Chip kategori: pembungkus `sc-cat-wrap`, JS kecil menandai `sc-can-scroll`/`sc-has-more` hanya bila chip melebihi lebar. Kontrak S3383 tetap (`details.sc-more`, `role="group" aria-label="Hasil pemeriksaan"`, `aria-pressed`). |
| tokens.css | Blok S3384: kelas `sc-*`. Selektor kedua dengan id `#servisMasterCategoryChips` menimpa aturan lama `min-height:40px` di modern-ui-layer.css. Area sentuh "Tidak berlaku" diperbesar lewat `::before` (tinggi baris tidak bertambah). Tanpa warna hex. |
| modules/vehicle/service-session-mutation-s2047.js | `dedupeAgainstStandalone`: hanya saat memecah catatan lama (baris tanpa `sessionId` dengan checklist >1), komponen yang sudah punya baris sendiri pada kendaraan+tanggal+KM+tindakan yang sama tidak dibuat ulang. Baris asli tidak disentuh (biaya, `txLinkId`, idempotencyKey utuh). Dicatat di `editHistory` sebagai `DEDUP` + `refId`. Baris pertama (memakai id baris asli sesi) tidak pernah dibuang. |
| tests/s3384-servis-css-dedup-impor.test.js | 6 tes: tanpa inline style, kelas ada, 44 px (tanpa 36 px), dedup, perilaku lama tanpa kembaran, kembaran beda tindakan, edit sesi normal tak tersentuh. |
| e2e/s3384-sweep-checklist-servis.js | Sapuan browser berulang (`BACKUP=… node e2e/s3384-sweep-checklist-servis.js`). |
| docs/bukti-s3384/*.png | Tangkapan layar bukti. |
| bundle, html, sw.js, FILE-HASHES, FILE-MAP, COVERAGE | Hasil build 3446 + sinkron hash. |

## 3. Hasil uji (Chromium nyata, backup 14 Des 2026)
- **Sapuan penuh:** 5 kendaraan (3 motor, 2 mobil) × semua grup kategori × {390 px gelap, 390 px terang, 820 px gelap, 1280 px terang} = **244 kombinasi**, 0 kontrol di bawah 44 px, 0 scroll horizontal, 0 gaya inline di checklist, 0 error. Grup terbesar yang diuji: 18 komponen (Servis CVT, Vario 125).
- **Kartu Pengereman (Vario 125, 390 px):** ±1.690 px → ±1.776 px (+5%) karena tombol naik 36 → 44 px; masih ±48% lebih pendek dari sebelum S3383 (3.612 px).
- **Petunjuk geser chip:** muncul bila ada chip di luar layar, hilang saat mentok kanan (diperiksa lewat scroll nyata).
- **Simpan ulang catatan impor (log 1783591790610, klik Simpan nyata):** baris 124 → **128** (sebelumnya 129); "Minyak Rem" 1 Jun tetap **1** baris; jumlah dan total transaksi tidak berubah; baris asli Minyak Rem (Rp 8.000, tautan transaksi) tidak berubah.
- **Tes:** tes penuh 32 shard: 11.938 tes, 11.934 lulus, 0 gagal, 4 dilewati (11.932 sebelumnya + 6 tes baru); gate bundle-freshness dan window-expose lulus; eslint 0 error; hash S256AU disegarkan setelah build.

## 4. Batas & catatan yang masih berlaku
- **Hanya diuji di Chromium desktop yang meniru layar HP** — belum di perangkat sentuh asli, Safari iOS, atau Firefox.
- **Catatan impor yang sudah disimpan ulang:** Minyak Rem tidak lagi ada di checklist sesi 610 (barisnya berdiri sendiri, jadi riwayat dan pengingat tetap benar), sehingga saat sesi dibuka kembali Minyak Rem tampak tidak tercentang. Jika ingin tercentang, itu perlu keputusan lain (mengadopsi baris asli ke sesi akan menimpa biaya dan tautan transaksinya).
- **Cakram:** setelah simpan ulang, cakram tercatat "bersih 1 Jun @15.917" dan tidak lagi "ganti" — sesuai keputusan pemilik; catatan "terakhir diperiksa 1 Jun" tetap tidak ada (konsekuensi keputusan, bukan bug). Pada probe saya, data yang belum disimpan ulang memproyeksikan cakram sebagai "ganti @15.917" dan kampas belum terbaca "bersih"; setelah simpan ulang keduanya sesuai keputusan. Ini berbeda dari klaim S3383 bahwa baseline identik sebelum/sesudah simpan; fungsi proyeksi riwayat belum saya telusuri lebih jauh.
- `servis.js` kini 2.096 baris (batas guard 2.100) — fitur berikutnya di berkas ini perlu memecah berkas dulu.
- Tidak ada fitur baru; ini perapian tampilan, keterjangkauan sentuh, dan koreksi penyimpanan.

## 5. Cara pasang
1. Terapkan PATCH-S3384-KUMULATIF-BUILD-3446.zip ke app-main; upload SEMUA file di dalamnya (bundle, html, sw.js, tokens.css).
2. Import/Restore backup-keluarga-W-2026-12-14-koreksi-rem.json bila data rem belum terkoreksi.
3. Menyimpan ulang catatan impor sekarang aman dari baris ganda, tetapi tetap memecah catatan menjadi satu baris per komponen.
