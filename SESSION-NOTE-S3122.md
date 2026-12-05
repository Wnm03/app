# S3122 — Struk Kasir (audit A1/A2/A3/A7)
Sumber: AUDIT-CETAK-BAGIKAN-STRUK-SHOP.md. File: `modules/business/kasir.js`, `index.html`, `app_production.html`. Tes: `tests/s3122-kasir-struk-bagikan.test.js`.
Belum: A4 (konfirmasi struk draft), A5 (cetak/PDF 58 mm, menunggu keputusan printer), A6 (struk di Riwayat).

S3123: A5 diselesaikan sebagai gambar JPG (canvas, `Kasir.shareReceiptImage`), bukan PDF/printer Bluetooth. Layout tombol Kasir: baris 1 = Bagikan Struk + Struk JPG; baris 2 = WhatsApp + Kosongkan.

S3124: A6 (🧾 di Riwayat, `receiptFromSale`), JPG rapi, A4 (konfirmasi + watermark DRAFT). File: kasir.js, cobek-order.js. Keterbatasan A6: uang diterima/kembalian tidak tersimpan di D.cobek, jadi struk ulang menampilkan uang diterima = DP dan kembalian 0.
