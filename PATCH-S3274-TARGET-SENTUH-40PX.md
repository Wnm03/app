# PATCH S3274 (build 3279) — audit alur ber-data, target sentuh 40px
Kumulatif S3272–S3274 (menggantikan PATCH-S3272-S3273).

Audit dengan backup-keluarga-W-2026-12-07.json (1.310 tx, 5 kendaraan, 124 servis, 33 produk) di 390×844:
0 error JS, 0 scroll horizontal tingkat halaman; Beranda tidak basi setelah Pemasukan/Pengeluaran/BBM/Servis dari ➕.

## Perbaikan S3274
1. Tombol Edit/Hapus baris Stok sparepart: 36px -> 40px.
2. Tombol Edit Checklist/Hapus Riwayat Servis: 36px -> 40px; header bulan Riwayat Servis 36 -> 40px.
3. Baris ringkasan alur Shop (Laporan): min-height 40px + role="button" tabindex="0" (Enter/Space sudah ditangani _dataActionKeyActivate).
Aturan dasar 36px tidak diubah (dikunci tes S2129/S2130/S2131); blok override ada di akhir styles.css.

Tes: tests/s3274-touch-target-40.test.js. Suite penuh 11672 tes, 0 gagal.
Belum teruji: mutasi Aset/Pajak-Zakat/penjualan Shop -> Beranda, kontras, butir B-D.
