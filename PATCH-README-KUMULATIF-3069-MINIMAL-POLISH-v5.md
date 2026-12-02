# PATCH KUMULATIF v5 — Audit UI 3061 + Minimal Polish M1–M23 (build 3071)
Ekstrak ke root app-main (timpa). Isi = file yang berubah terhadap basis app-main_1 (sudah termasuk v4/3067).
Baru di v5 (M23, data terisi dari backup 342 stok):
1. Servis → Stok sparepart tampil bertahap: 20 baris, tombol "Tampilkan N lagi" (+20). Sebelumnya 342 baris = ±62.000px. Reset saat pencarian/filter/kendaraan berubah. (modules/vehicle/sparepart-servis-ui.js)
2. Teks inline #ff5050 / #4a90e2 / #2ecc71 / oranye dicampur ke --text tema (kontras AA di Light/Modern, tetap terbaca di Dark/Graphite). Tema-netral.
3. Teks tab non-aktif desktop sedikit lebih pekat.
4. Tombol aksi baris Etalase desktop min 40×36.
5. Servis: "Tambah Kategori/Stok Sparepart" (#cnTab-servis .summary-body-pad) jadi ghost; hanya "Catat Servis" beraksen. Etalase tidak diubah (2 tombol utama di bagian berbeda).
Tes: 10.825 lulus, 0 gagal (node --test tests/*.test.js). Chromium + backup: 8 kombinasi (4 tema × 390/1366px) → 40 baris awal, 80 setelah ketuk, tanpa pageerror.
Rollback: hapus blok M23 di akhir modern-ui-layer.css + kembalikan sparepart-servis-ui.js dari v4, lalu build.
