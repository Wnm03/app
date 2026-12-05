# AUDIT S3128 — Portofolio Investasi: Langkah Perbaikan

Sumber: backup `backup-keluarga-W-2026-12-04.json` + kode `app-main_5.zip`. Build patch ini: 3151 (S3125–S3131).

## 1. Ringkasan temuan

| # | Temuan | Dampak | Penyelesaian |
|---|--------|--------|--------------|
| 1 | Kripto (BTC, ETH, TAO, BGB) tersimpan `unit=1`, harga rata-rata = harga kini (Rp557–46.353) | Untung/rugi selalu 0; harga otomatis tidak bisa dipakai | **Data** (langkah A) |
| 2 | Emas (5 perhiasan, 57% portofolio) memakai harga beli sebagai harga kini | Nilai portofolio tidak pernah ikut pasar | **Data** (langkah B) |
| 3 | `investmentTx` kosong (0 transaksi) | Dividen, laba terealisasi, fee tidak terpakai | **Data** (langkah C) |
| 4 | Kripto + 2 reksa dana tanpa tanggal perolehan | CAGR/XIRR tidak mencakup holding tsb | **Data** (langkah C) |
| 5 | Komposisi 57% emas / 43% reksa dana / 0,3% kripto vs profil "agresif" | Tidak ada peringatan konsentrasi / selisih target | **Kode S3128** (sudah) |
| 6 | Tidak ada XIRR (CAGR mengabaikan waktu arus kas) | Return kurang akurat | **Kode S3128** (sudah) |
| 7 | Daftar holding tanpa bobot persen | Sulit menilai porsi | **Kode S3128** (sudah) |

## 2. Yang sudah dikerjakan di kode (S3125–S3128)

- S3125: bundle di-build ulang (pembersih filter usang aktif) + opsi "Milik Sendiri" di Filter Pemilik.
- S3126: chip filter jenis (Semua / Emas / Kripto / Reksa Dana).
- S3127: tombol "Hapus Semua Filter".
- S3128 (`modules/asset/investasi.js`, `investasi-list-view.js`):
  - `Investment.holdingWeightPct()` — bobot per holding; tampil "NN% porto" di tiap baris.
  - `Investment.concentrationWarnings()` — peringatan bila satu jenis >50% atau satu holding >30%.
  - `Investment.xirr()` / `portfolioXirr()` — XIRR portofolio; hanya bila rentang arus kas >= 365 hari, menampilkan % nilai yang tercakup.
  - `Investment.targetDrift()` — selisih alokasi aktual vs preset profil risiko (`ALOKASI_PRESETS`, Kas dikeluarkan, target dinormalisasi). Pemetaan jenis→kelas perkiraan: Reksa Dana dianggap "Reksadana Saham / Saham".
  - Kartu ringkasan menampilkan XIRR, peringatan konsentrasi, dan selisih target.

- S3129: urutan daftar holding (Terbaru / Nilai ↓ / ROI ↓ / Nama, state sesi) dan baris "Total biaya transaksi" di kartu ringkasan (`Investment.totalFees()`).

- S3130: kotak pencarian nama/jenis di atas daftar holding (state sesi; ikut direset oleh "Hapus Semua Filter").
- S3131: riwayat harga per holding (`h.priceHistory`, 1 titik/hari, maks 120; tercatat otomatis tiap `currentPrice` berubah, termasuk dari harga otomatis) + grafik mini di baris holding (muncul setelah >= 3 titik); baris "Emas jika dijual kembali (perkiraan)" memakai potongan 10% (bisa diatur lewat `D.investSettings.emasHaircutPct`, belum ada UI).

## 3. Langkah perbaikan DATA (dikerjakan di app, urut prioritas)

### A. Kripto — catat jumlah koin
1. Aset → Investasi → tap holding (mis. BTC).
2. **Unit** = jumlah koin yang dipegang (mis. 0,0012).
3. **Harga Rata-rata** = harga beli per koin (Rp). **Harga Saat Ini** = harga per koin sekarang.
4. Isi **Tanggal Perolehan**.
5. Buka kotak "Harga otomatis" → pilih Kripto (CoinGecko), isi simbol (bitcoin / ethereum / bittensor / bitget-token) dan jumlah koin → Simpan → tap "Perbarui Harga".
6. Ulangi untuk ETH, TAO, BGB.

### B. Emas — satuan gram
1. Untuk tiap perhiasan: **Unit** = berat gram, **Harga Rata-rata** = harga beli per gram, **Harga Saat Ini** = taksiran harga per gram.
2. Harga otomatis emas = harga spot dunia, BUKAN harga toko/Antam; perhiasan juga kena potongan jual kembali. Rekomendasi: jangan aktifkan otomatis untuk perhiasan; perbarui manual tiap 1–3 bulan memakai harga beli-kembali toko (bukan harga jual), supaya nilai konservatif.
3. Perhiasan ber-ongkos (Kelapa Mas, Mustika Gold) → pertimbangkan harga kini = harga beli-kembali, sehingga rugi ongkos terlihat jujur.

### C. Riwayat transaksi & tanggal
1. Reksa dana tanpa tanggal (Schorder, Bni am): isi Tanggal Perolehan.
2. Mulai sekarang catat tiap beli/jual/dividen lewat Riwayat Transaksi holding (bukan ubah angka langsung), agar laba terealisasi, fee, dan XIRR akurat.
3. Setelah A–C, XIRR muncul dengan cakupan mendekati 100%.

### D. Alokasi
1. Aset → Rekomendasi Alokasi Aset: pilih profil risiko yang sesuai kenyataan.
2. Lihat baris "Vs profil" di kartu ringkasan investasi; selisih >= 10 poin ditampilkan.
3. Arahkan dana baru ke kelas yang kurang (bukan menjual yang berlebih) untuk menghindari pajak/biaya.

## 4. Backlog (belum dikerjakan)
- Grafik kinerja portofolio gabungan (riwayat per holding sudah mulai terkumpul, S3131).
- Ringkasan pajak (sengaja ditunda: aturan pajak dividen/capital gain beda per instrumen, perlu keputusan).
- UI pengaturan besar potongan emas (default 10%, angka perkiraan).
- Pemetaan jenis→kelas yang lebih tepat (reksa dana pasar uang vs saham).

## 5. Verifikasi
- Tes baru: `tests/s3126-investmentlistui-filter-jenis.test.js`, `tests/s3128-investasi-analitik-portofolio.test.js`.
- Seluruh 50 file tes bernama "invest*" lulus.
- Gate kumulatif: 4 tes lama gagal sejak app-main_5 (s256au, s2744, s3120, s3129), tidak terkait.

## 6. Rekomendasi tambahan (belum dikerjakan, urut prioritas)

| Prio | Rekomendasi | Alasan | Perkiraan sesi |
|------|-------------|--------|----------------|
| P1 | ~~**Cek kesehatan data holding**~~ **SELESAI (S3133)** `Investment.dataHealth()` + daftar di kartu ringkasan. Semula: (data-health): tandai Kripto/Emas dengan `unit=1` dan harga rata-rata = harga kini, tanpa tanggal perolehan, tanpa harga otomatis | Akar masalah audit ini ada di data; app sebaiknya menegur sendiri | 1 |
| P1 | ~~**UI pengaturan potongan emas**~~ **SELESAI (S3133)** tombol "Potongan emas" di kartu ringkasan. Semula: (default 10%) di kartu investasi | Saat ini hanya lewat `D.investSettings.emasHaircutPct`, tanpa UI | 1 |
| P1 | ~~**Perbaiki 4 tes lama yang gagal**~~ **SELESAI (S3135)**: s256au = hash file disegarkan (`refresh-file-hashes.py --write`); s2744 = tes basi (tombol Tarik dari Sheets sengaja dihapus S3128, K1a); s3120/S3121 = chip penanggung disambung lagi di `tx-list-cashflow.js` (panggilan hilang); s3129 = `link-registry.js` didaftarkan di `build.js`/`scripts/build.js` (sebelumnya TIDAK masuk bundle, jadi cek Data Health registri & penjaga hapus produk/kendaraan diam-diam tidak aktif. KOREKSI S3138 (#12): `delAcc` (akun.js) TIDAK memakai LinkRegistry — ia punya jalur sendiri (migrasi data + pilih akun tujuan); LinkRegistry hanya melindungi produk & kendaraan). Semula: sejak app-main_5: `s256au` (hash file), `s2744` (kartu Google di index.html), `s3120`/S3121 (badge penanggung), `s3129` (urutan link-registry di build.js) | Gate kumulatif tidak bersih; menutupi regresi baru | 1–2 |
| P2 | ~~**Saran arah dana baru**~~ **SELESAI (S3134)** tombol "Arah dana baru". Semula:: dari selisih target (`targetDrift`) hitung "dana baru Rp X sebaiknya ke kelas Y" tanpa menjual | Rebalancing tanpa pajak/biaya jual | 1 |
| P2 | ~~**Subjenis Reksa Dana**~~ **SELESAI (S3134)** kolom Subjenis di form (Campuran dibagi 50/50 saham/obligasi; belum dipilih = tebakan dari nama, lalu dianggap Saham). Semula: (Pasar Uang / Pendapatan Tetap / Campuran / Saham) | Saat ini semua Reksa Dana dipetakan ke kelas saham sehingga selisih target bias | 1 |
| P2 | ~~**Grafik kinerja portofolio gabungan**~~ **SELESAI (S3134)** grafik mini di kartu ringkasan (perkiraan: unit sekarang dianggap tetap). Semula: dari `wealthSnapshots` + riwayat harga per holding | Riwayat per holding mulai terkumpul sejak S3131 | 1–2 |
| P2 | **Data yatim**: Emas "Kalung/Gelang 750" punya `ownerSettlement` untuk pemilik "istri" tetapi tanpa `owners` | Status kepemilikan ambigu; bisa memengaruhi filter pemilik & zakat | 1 |
| P3 | **Ringkasan pajak** (dividen, capital gain, PPh final reksa dana/obligasi/kripto) | Aturan beda per instrumen → butuh keputusan aturan mana dipakai | 1 |
| P3 | ~~**Ekspor CSV portofolio**~~ **SELESAI (S3133)** tombol "Ekspor CSV". Semula: (holding, bobot, ROI, XIRR) | Berguna untuk arsip & pihak ketiga | 1 |
| P3 | **Ketahanan harga otomatis** (SEBAGIAN S3133: umur harga + peringatan >7 hari/gagal di cek kesehatan; backoff & mode offline belum): tampilkan umur data per holding, backoff saat CoinGecko membatasi laju, mode offline | Harga basi tidak terlihat jelas | 1 |
| P3 | ~~**Pengingat dividen/kupon & jatuh tempo**~~ **SELESAI (S3134)** kolom tanggal di form + baris 🔔 di kartu ringkasan (30 hari ke depan & terlewat); belum ada notifikasi push. Semula: (Obligasi/Deposito) | Instrumen ini ada di daftar jenis tetapi tanpa jadwal | 1 |
| P3 | ~~**Batas ukuran `priceHistory`**~~ **SELESAI (S3132)** `Investment.sanitizePriceHistory()` saat restore (maks 120 titik, buang titik rusak); jalur sinkron Sheets tidak membawa `priceHistory`. Semula: di backup/restore & sinkronisasi Sheets | 120 titik × banyak holding menambah ukuran backup | 0,5 |

Catatan: tampilan Dashboard Hub belum diperiksa menyeluruh; bila grafik alokasi sudah ada di sana, rekomendasi "grafik" bisa menyesuaikan.

## 7. Prompt lanjutan (salin ke sesi berikutnya)

Prompt tersedia juga sebagai berkas terpisah: `PROMPT-LANJUTAN-PORTOFOLIO-INVESTASI.md`.

## 8. Status S3132–S3135
S3132 sanitasi priceHistory; S3133 potongan emas, cek kesehatan data, ekspor CSV, umur harga; S3134 subjenis Reksa Dana, arah dana baru, pengingat jatuh tempo/kupon, grafik gabungan. S3135 memperbaiki 4 tes lama (gate kumulatif bersih: 11.306 lulus, 0 gagal, 2 skip). Belum: data yatim Kalung/Gelang 750 (data), ringkasan pajak (butuh keputusan), backoff harga otomatis.


> **Catatan S3138 (#3):** angka "Emas 57%" memakai nilai penuh holding; "% porto" di baris holding memakai porsi MILIK SENDIRI (mis. Emas 99%). Keduanya benar menurut dasarnya; UI kini memberi label "(porsi Anda)".
