# PATCH KUMULATIF v6 — Audit UI 3061 + Minimal Polish M1–M24 (build 3072)
Ekstrak ke root app-main (timpa). Isi = SEMUA file v5 (build 3071) + perbaikan M24 di bawah; tidak ada file v5 yang dihapus/hilang.
Baru di v6 (M24, dari audit Chromium + data backup nyata 1.301 transaksi / 342 stok; mobile 390px & desktop 1366px, tema Light):
1. Shop > Kasir desktop (>=861px): daftar produk jatuh ke kolom kanan 350px (auto-placement grid; bug sudah ada di baseline). `#kasirGrid{grid-column:1}` + `#kasirCheckoutSection{grid-row:2/span 4}` (modern-ui-layer.css). Terukur: grid produk x=254 lebar 728, keranjang di kolom kanan.
2. Kasir: produk bisa dijual tampil dulu, lalu preorder aktif, lalu stok habis (sort stabil pada salinan, D.products tidak dimutasi; semantik preorder/stok-habis tidak berubah). Data uji: 9 produk tersedia di atas, 24 stok-habis di bawah. (modules/business/kasir.js)
3. Tombol lipat ▾ (.card-collapse-toggle): area ketuk tetap 44px, kotak visual kini 30px di tengah (::before) sehingga tidak menonjol 6px keluar tepi kartu dan header tidak timpang (Uang, Mobil, Pajak, Aset).
4. Grafik BBM (Mobil): grafik lebih lebar dari kartu kini dibuka di sisi TERBARU (sebelumnya bulan terakhir tak terlihat tanpa menggeser) + petunjuk "‹ geser untuk data lebih lama" hanya bila memang bisa digeser. (car-notes.js)
Build 3072 (esbuild minify, node --check lolos). Tes baru: tests/ui-minimal-polish-m24-2026-12-02.test.js (7 tes).
Tidak diubah (di luar cakupan): tab "Profil" Pengaturan menempel di tepi kiri, kolom chat AI sedikit tertutup nav, "Rp 0" untuk harga belum diisi, kepadatan navigasi bertingkat di Mobil/Uang.
Rollback: hapus blok M24 di akhir modern-ui-layer.css, kembalikan kasir.js & car-notes.js ke versi sebelum M24 (tidak ada di v5 = versi baseline app-main), lalu build.
