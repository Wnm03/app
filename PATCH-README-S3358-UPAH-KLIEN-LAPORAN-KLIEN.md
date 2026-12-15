# PATCH v3358 (kumulatif: v3340, v3344–v3350, v3352–v3354, v3357, v3358)

Baseline: app-main (5).zip (v3336). Timpa dengan isi ZIP ini. Bundle/versi sudah dibangun (v3358); jangan build ulang kecuali perlu.

Tambahan sejak v3357 (detail: DOK-LANJUTAN-ABSENSI-TUKANG-SOT.md, Tahap 3k):
1. Upah absensi → proyek KLIEN: selector sumber dana (Dana Proyek / talangan ditagih / talangan pribadi), validasi tautan proyek + sumber dana, item upah ber-`payments[]`+`sumberDana` (status dana tetap HIJAU, laba berkurang tepat sekali, talangan ditagih jadi piutang), hapus transaksi upah ikut menghapus item upah.
2. Laporan proyek klien satu layar (`renovKlienReport`, tombol "📋 Laporan Proyek"), CSV/PDF klien menambah ringkasan dana klien, upah per tukang, upah dibayar langsung. Angka sama dengan panel Arus Dana.
3. Laporan Keuangan untuk upah proyek klien terverifikasi lewat UI (tanpa perubahan kode).

Berkas kode: modules/business/tukang-absensi.js, modules/finance/transaksi-b.js, modules/finance/tx-renov.js, modules/home/renovasi.js (+ bundle, index.html, app_production.html, sw.js, docs/*, FILE-HASHES-SHA256.txt).
Tes: tests/s3358-upah-klien-laporan-klien.test.js; e2e/s3358-upah-klien.js, e2e/s3358-laporan-klien.js, e2e/s3358-laporan-keuangan-klien.js.
Belum teruji: PDF di browser nyata (jsPDF dari CDN; hanya tiruan), edit transaksi upah klien.
