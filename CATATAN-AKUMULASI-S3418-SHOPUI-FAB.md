# AKUMULASI S3418 — perbaikan hasil audit browser + uji backup 2026-12-14

Patch kumulatif, HANYA berisi file yang berubah dari baseline app-main (zip asli). Menggantikan S3417 (dan S3411/S3415/S3416). Build sudah dijalankan (v3535, sw kw-cache-v3535) — jangan build ulang.

## Temuan audit (Chromium headless, 390px / 320px / 1280px, backup 1.324 transaksi dipulihkan lewat input restore asli)
1. KRITIS — tab Shop crash saat ada produk: `ReferenceError: ShopUI is not defined` (38 error console di Shop/Kasir/Beli stok/Riwayat).
   Akar: `modules/shop/shop-ui.js` (S3411) tidak pernah terdaftar di `scripts/build.js` -> tidak ada di bundle; test unit lolos karena memuat dari source.
   Perbaikan: didaftarkan di GROUP_A sebelum cobek-etalase.js. Sesudah build: 0 error non-jaringan di 28 tampilan HP + 30 desktop.
2. Menu Tambah (FAB) tidak menutup dengan Escape (aria-expanded tetap true). Perbaikan: listener keydown di action-wrappers.js, fokus kembali ke tombol.

3. Kosmetik (semula di text-polish.css; DIPINDAH ke minimal-ui-theme.css di S3419 karena melampaui budget 3.800 yang dikunci tes s3401): target sentuh tombol "Ubah" & menu ⋯ Shop min 36px (44px di layar sentuh/HP), saklar #poCfgAktif/#stockShowArchived 22px, header "Pengingat Servis per Part" tidak lagi memecah badge "(N TERLEWAT)". Tap target kecil di Shop>Produk desktop: 100 -> 0.

## Diuji di browser (sebelumnya belum)
- PIN: layar kunci muncul sesudah reload; PIN salah ditolak ("PIN salah (1/5)"); PIN benar membuka app.
- Offline: reload tanpa jaringan tetap memuat app dari service worker.
- Retur sebagian (data backup): menu ⋯ -> Retur sebagian -> modal -> konfirmasi -> "Retur tercatat"; stok 5->6, transaksi +1, catatan retur +1, modal menutup, 0 error.
- Laporan Shop memuat bagian omzet/UMKM tanpa error. (Angka pajak UMKM belum diverifikasi manual.)
- Tidak teruji: WebKit/Safari iOS (tidak terpasang di sandbox), HP fisik, CDN.

## Test baru
- tests/s3418-shopui-in-bundle.test.js (3 tes: terdaftar di build, terdefinisi di bundle, Escape menutup FAB).
- FILE-HASHES-SHA256.txt disegarkan (refresh-file-hashes.py --write).

## Verifikasi
- Test penuh: 12.022 tes, 12.018 lulus (sesudah hash disegarkan), 0 gagal, 4 skip.
- verify-bundle & verify-window-expose lulus.

## Dicek dan BUKAN masalah (tidak diubah)
- Badge "Backup" di HP hanya ikon: sudah punya aria-label "Cadangkan data sekarang".
- Chip kendaraan/kategori yang terpotong di HP: sengaja scroll horizontal dengan petunjuk geser (.sw-hint-r).
- Kontras 1.2 pada tombol primer: salah baca skor otomatis (latar gradien).

## Belum diuji
- Safari iOS / HP fisik, offline, grafik dari CDN (cdnjs diblokir di sandbox), PIN asli backup (layar kunci dilewati saat uji).
- Klik retur sebagian / pelacak omzet UMKM (S3408–S3410) belum dijalankan lewat UI.

## Saran lanjutan (kosmetik, belum dikerjakan)
- Target sentuh kecil di tabel Shop > Produk desktop (tombol "Ubah" dan menu ⋯), saklar #poCfgAktif/#stockShowArchived.
- Header "Pengingat servis per part" membungkus ke 3 baris di 390px ("(10 TERLEWAT)").
- Judul halaman "Mobil" untuk kendaraan yang isinya motor.
