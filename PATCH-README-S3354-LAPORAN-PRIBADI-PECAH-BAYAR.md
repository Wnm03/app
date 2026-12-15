# PATCH v3354 (kumulatif: v3340, v3344–v3350, v3352, v3353, v3354)

Baseline: app-main (5).zip (v3336). Timpa dengan isi ZIP ini, lalu jalankan `node scripts/build.js --require-minify` HANYA bila ingin memverifikasi ulang (bundle/versi sudah dibangun di v3354).

Isi v3354 (detail: DOK-LANJUTAN-ABSENSI-TUKANG-SOT.md, Tahap 3i):
1. Laporan → filter Penanggung kini memakai basis Arus fisik otomatis (dulu pemilik titipan tampil Rp 0). Terverifikasi lewat UI untuk semua opsi.
2. Laporan Proyek pribadi satu layar (tombol di panel proyek pribadi); CSV/PDF proyek pribadi tanpa kolom klien, plus sumber dana per pemilik dan upah per tukang.
3. Pecah bayar otomatis di bayar item: sisa titipan + sisanya dari Cash (dua transaksi).
4. Label baris item dari riwayat pembayaran ("Lunas · 🏦 Saldo tagihan (titipan) + 💵 Cash"); peringatan saldo akun biasa (Cash) minus.

Berkas kode: modules/finance/akun.js, modules/finance/tx-renov.js, modules/home/renovasi.js (+ bundle, index.html, app_production.html, sw.js, docs/*, FILE-HASHES-SHA256.txt).
Tes: tests/s3354-laporan-pribadi-pecah-bayar.test.js, tests/s3352-...test.js (diperbarui); e2e/s3354-*.js (browser).
Batasan: pecah bayar belum untuk form bayar upah; PDF belum diuji di browser (jsPDF dari CDN).
