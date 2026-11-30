# PATCH Shop — Pembanding Harga Kulak (Build 3008)

## Isi
Patch ini adalah patch kumulatif di atas `app-main (25).zip` dan patch R20c/Build 3003. ZIP hanya berisi file yang berubah/baru relatif terhadap basis tersebut, dengan struktur `app-main/`.

Fitur yang ditambahkan:
- Quote supplier append-only pada `D.purchaseQuotes`.
- Normalisasi satuan dasar, biaya per satuan/per pesanan/persentase, diskon, bonus, MOQ, kelipatan, dan harga bertingkat.
- Simulasi total biaya untuk kebutuhan yang dimasukkan.
- Dashboard, detail per barang, detail supplier, evaluasi supplier bersyarat, dan riwayat harga.
- Quote → PO → penerimaan melalui jalur PO existing, dengan traceability dua arah.
- Backup/restore dan Shop JSON kompatibel dengan data lama.

## Cara menerapkan
1. Ekstrak ZIP ke lokasi kerja yang berisi folder `app-main`.
2. Overlay folder `app-main/` dari ZIP ke `app-main/` basis yang sesuai.
3. Terapkan penghapusan yang tercantum di `HAPUS-FILE.txt` bila file tersebut masih ada; repo juga sudah memiliki `DELETE-FILES.txt` untuk penghapusan itu.
4. Jalankan build dan gate rilis sebelum deploy. Upload semua file patch, termasuk kedua bundle, HTML, dan service worker; jangan hanya upload HTML/SW.

## Verifikasi
Verifikasi final: full suite 10.390 tests (10.389 PASS, 0 FAIL, 1 SKIPPED; 32/32 shard); tes fitur 26/26 PASS; browser harness 390×844 PASS tanpa horizontal overflow; release firewall 10/10 PASS; reproducible build dan test-runner determinism PASS. Full-repo ESLint / `verify-release-ready.js` belum selesai karena timeout, sedangkan ESLint seluruh file berubah PASS. Rincian dan batas verifikasi ada di `AUDIT-PEMBANDING-HARGA-KULAK-SHOP.md`.

## Prinsip data
Quote tidak mengubah harga beli, stok, kas, transaksi, atau laba. Harga aktual baru ditulis setelah barang quote-PO benar-benar diterima. Quote lama tidak ditimpa saat koreksi.

Patch tidak menyertakan backup pengguna, akun, transaksi, atau data pribadi.
