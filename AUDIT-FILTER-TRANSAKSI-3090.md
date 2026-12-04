# Audit filter transaksi (Keuangan dan Laporan) — v3090

**Cakupan:** `modules/finance/filter-laporan.js` (txMatchesFilters, txMatchesSearch, get/save/loadKeuFilterPrefs, reset, badge), `getTxListRange`/`getRange` (tx-list-cashflow.js), `renderKeuangan`, `showFilteredTx`, opsi dropdown di index.html. Verifikasi: pembacaan kode + uji fungsi di Chromium lintas zona waktu. Klik UI end-to-end belum diuji.

## Diperbaiki (patch 3090)
**Rentang custom membuang transaksi pada tanggal "dari" di zona waktu di depan UTC (termasuk Jakarta, UTC+7).**
`new Date('2026-12-01')` dibaca UTC (= 07:00 WIB), sedangkan tanggal transaksi dibaca lokal 00:00 (`getCachedTxDateMs`), jadi transaksi 1 Des < from dan tidak tampil. Terjadi di dua tempat: daftar Keuangan (`txListFrom`) dan Laporan (`fFrom`). Perbaikan: `new Date(f+'T00:00:00')` (lokal), simetris dengan `to`.
- Sebelum (Asia/Jakarta, dari 1 Des sampai 2 Des): hanya 2026-12-02. Sesudah: 2026-12-01 dan 2026-12-02. UTC dan New_York tetap benar.
- Tes baru: `tests/fix-s3090-custom-range-local-date.test.js` (2 tes, termasuk TZ Jakarta/UTC/New_York).
- Ini koreksi perilaku yang disengaja (bukan patch performa). Rollback: kembalikan dua baris `new Date(f)`.

## Sudah sesuai (diverifikasi)
- Tipe (income/expense/transfer): transfer = transfer_in dan transfer_out. Laporan tidak punya opsi Transfer dan memang mengecualikan transfer, konsisten.
- Kategori/Sub, Akun, Proyek (termasuk "Tanpa proyek"), Sumber Dana, Servis (kategori dan komponen; komponen otomatis reset saat kategori ganti): logika cocok dengan opsi dropdown.
- Metode: payMethod lama `transfer`/kosong dihitung `tunai`, sehingga tidak lolos dari semua filter.
- Reset, simpan dan pulihkan preferensi (urutan populate lalu load benar di kedua pemanggil), badge (menghitung 10 filter + pencarian, tidak menghitung periode).
- Pencarian ikut diterapkan di daftar utama dan di `showFilteredTx` scope keuangan (BUG-010 sudah tertutup).
- Panel yang dipulihkan dari preferensi tampil benar (`.u-dnone` tanpa !important, inline display menang).

## Catatan, tidak diubah (keputusan produk)
1. **Pencarian** hanya mencocokkan kategori, subkategori, catatan, dan nama akun. Nominal, tanggal, nama proyek, dan pemilik tidak dicari.
2. **Filter Klasifikasi (7 kelas):** transaksi yang `resolveSeven` kembalikan null (mis. PERLU_DITINJAU) hilang saat filter kelas aktif, dan tidak ada opsi "belum terklasifikasi".
3. **Kartu ringkasan** (`showFilteredTx` scope keuangan) memakai bulan yang sedang dibuka (`curMonth/curYear`), sama dengan kartu `mIncome`/`mExpense`; diperiksa pada S3092: konsisten, bukan bug.
4. **Custom tanpa "sampai":** `to` = hari ini, jadi transaksi bertanggal ke depan tidak masuk (chip periode lain memakai rentang penuh).

## Tes dan gate
11.027 tes, 11.025 lulus, 0 gagal, 2 dilewati. lazy-boundaries, window-expose, sot, architecture, persistence, pwa, performance-budget PASS; audit-version-reuse PASS (3089 -> 3090).

---

## Tindak lanjut S3091 (catatan 1 dan 2 dikerjakan; versi 3091)

**Perubahan perilaku disengaja (bukan patch performa):**
1. **Opsi "Belum terklasifikasi"** di filter Klasifikasi Keuangan (`kfClass`) dan Laporan (`fClass`), nilai `__none`: hanya PENGELUARAN yang `resolveSeven` kembalikan null. Income dan transfer tidak punya kelas (selalu null, diverifikasi), jadi sengaja tidak ikut. Kelas lain tidak berubah.
2. **Pencarian nominal** (`txMatchesSearch`): kata kunci angka >= 3 digit (boleh `1.250.000`, `Rp 1,250,000`) dicocokkan ke digit nominal. Kurang dari 3 digit tidak dicocokkan ke nominal agar tidak berisik; pencarian teks lama tidak berubah. Konsekuensi: kata kunci angka seperti `250` juga cocok dengan nominal yang mengandung `250` (substring).

**Verifikasi UI nyata (Chromium):** pencarian `1.250.000` hanya menampilkan BPJS; filter `__none` hanya menampilkan pengeluaran kategori tak terklasifikasi (income dan BPJS tidak ikut); badge `Filter (1)`; 0 error halaman.
**Tes:** `tests/s3091-filter-unclassified-and-amount-search.test.js` (4 tes). Suite 11.031 tes, 11.029 lulus, 0 gagal, 2 dilewati; semua gate PASS; version-reuse PASS (3090 -> 3091).
**Rollback:** hapus dua `<option value="__none">` di index.html dan kembalikan dua blok di filter-laporan.js lalu build ulang.
**Tidak dikerjakan:** catatan 3 (kartu ringkasan bulan berjalan) dan 4 (custom tanpa "sampai"), keduanya kemungkinan disengaja.

---

## S3092: catatan 3 diperiksa, catatan 4 dikerjakan (versi 3092)
- **Catatan 3:** tidak ada perubahan. `mIncome`/`mExpense` dan `showFilteredTx` scope keuangan sama-sama memakai `curMonth/curYear`, jadi kartu dan daftar yang dibuka dari kartu selalu sebulan yang sama. Redaksi catatan 3 di atas dikoreksi ("bulan berjalan" -> "bulan yang sedang dibuka").
- **Catatan 4 (perubahan perilaku disengaja):** rentang custom dengan "sampai" kosong kini terbuka ke depan (`new Date(8640000000000000)`), bukan berhenti di hari ini; berlaku di daftar Keuangan dan Laporan. Alasan: chip hari/minggu/bulan/tahun/selamanya sudah mengembalikan rentang penuh (S695), sehingga tagihan bertanggal ke depan terlihat; custom kini konsisten. Bila "sampai" diisi, perilaku tidak berubah. Tes: `tests/fix-s3090-custom-range-local-date.test.js` (+1). Rollback: kembalikan `:now}` pada dua baris tersebut.
