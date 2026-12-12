# PATCH S3275–S3278 (build 3284) — kumulatif S3272–S3278
Menggantikan PATCH-S3272-S3274. Tes penuh: 11.685 tes, 0 gagal.

Audit backup nyata 390×844: Beranda tidak basi setelah mutasi Aset / transaksi dari Shop (nav merender ulang via render-version). Zakat & penjualan Shop lewat UI belum teruji penuh. Tidak ada scroll horizontal / elemen keluar layar di 8 halaman.

- S3275: tile Kasir stok-habis opacity .4→.78 (kontras 2,3→≥4,5); label .fl opacity 1 (3,5→≥4,5); toggle .tgl-switch area tap 40px (::after); label checkbox & label[for] di samping checkbox min-height 40px. Komentar CSS S3272/S3274 dipadatkan agar styles.css ≤180000 byte.
- S3276: onboarding menanyakan "Uang Tunai Sekarang" (opsional) → baseBalance+balance akun Cash.
- S3277: Beranda: "Gabungan semua domain"→"Semua yang perlu dicek"; "Pantau Domain"→"Ringkasan Cepat"; tombol "Titipan"→"Uang Titipan".
- S3278: menu ➕: Pengeluaran di atas Pemasukan (tes S2311 disesuaikan).
Tes: s3275-kontras-area-tap, s3276-onboarding-saldo-awal, s3277-istilah-awam-beranda, s3278-urutan-menu-tambah.
