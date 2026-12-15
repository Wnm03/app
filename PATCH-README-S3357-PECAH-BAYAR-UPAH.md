# PATCH v3357 (kumulatif: v3340, v3344–v3350, v3352–v3354, v3357)

Baseline: app-main (5).zip (v3336). Timpa dengan isi ZIP ini. Bundle/versi sudah dibangun (v3357); jangan build ulang kecuali perlu.

Tambahan sejak v3354 (detail: DOK-LANJUTAN-ABSENSI-TUKANG-SOT.md, Tahap 3j):
1. Pecah bayar untuk form bayar upah: sisa titipan + sisanya dari Cash sebagai dua transaksi, alokasi absensi dipotong urut tanggal.
2. Perbaikan renovTitipanShortfall: batas = minimum(saldo akun, sisa titipan pemilik), dibulatkan ke bawah (juga memperbaiki pecah bayar item).
3. Laporan proyek pribadi menghitung upah dibayar langsung (di luar item proyek): modal, CSV, PDF, sumber dana.

Berkas kode: modules/finance/tx-renov.js, modules/finance/transaksi-b.js, modules/business/tukang-absensi.js, modules/home/renovasi.js (+ bundle, index.html, app_production.html, sw.js, docs/*, FILE-HASHES-SHA256.txt).
Tes: tests/s3354-laporan-pribadi-pecah-bayar.test.js; e2e/s3355-upah-split-langsung.js, e2e/s3354-*.js.
