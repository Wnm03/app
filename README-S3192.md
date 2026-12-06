# Patch kumulatif S3192 (S3190 + S3191 + S3192) — build 3193
Basis: app-main (8). Kumulatif, hanya file yang berubah. Tanpa migrasi data.

## S3192
1. Logo aplikasi baru (logo-wnm-geser50.svg): `icon-192.svg`, `icon-512.svg`, dan PNG `icon-192.png`, `icon-512.png`, `apple-touch-icon.png` (dirender dari SVG yang sama). Nama file & manifest tidak berubah. Setelah deploy, ikon di layar utama HP baru berganti setelah PWA di-update; bila masih lama, hapus lalu pasang ulang shortcut.
2. Daftar holding Investasi: lencana "🔒 Pokok terkunci Rp X" bila kunci berlaku, peringatan merah bila kunci tersimpan tapi tidak berlaku.

## S3191 (ikut kumulatif)
Status kunci jujur (ownerLockStatus + peringatan), label basis biaya, nominal kunci dipertahankan saat porsi tidak diubah, investasi.js di bawah 1600 baris.

## Bukti
Full test 11.492 tes: 11.490 lulus, 0 gagal, 2 skip. Build --require-minify, sync-docs, refresh-file-hashes, release gate: lolos.
Browser 390x844 & 360x640 (backup 2026-12-06): 12 cek S3192 + 14 cek S3191 + 30 cek S3190 lulus, 0 error JS. Belum: HP Android sungguhan.
