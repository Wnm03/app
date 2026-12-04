# AKUMULASI S3108–S3115 — Proyeksi Kas 30 Hari, Perbaikan Angka, Kartu Duplikat, Langkah Berikutnya

Baseline: `app-main` build 3107. Hasil akhir: build 3115 (build dijalankan beberapa kali, tiap kali menaikkan nomor). Dokumen ini merangkum seluruh proses, keputusan, alasan, dan batasannya.

## 1. Ringkasan satu halaman

| Tahap | Build | Isi | Status tes |
|---|---|---|---|
| A. Proyeksi Saldo 30 Hari | 3108 | Mesin `getCashProjection30Hari()` + bagian baru di kartu Proyeksi Kas | Lolos |
| B. Perbaikan temuan 2–4 | 3109 | Pembagi rata-rata, tagihan dobel, DSR, risiko ganda | Lolos |
| C. Kurangi kartu duplikat | 3110 | Hapus Forecast, tile skor ganda, ringkas 6 kartu sparepart | Lolos |
| D. Langkah Berikutnya | 3111 | Blok 3 prioritas teratas di Finance Dashboard | Lolos |
| E. Uji skenario | 3112 | "Bagaimana kalau" di kartu Proyeksi Kas | Lolos |
| F. Dana musiman | 3113 | Sisihan per bulan untuk tagihan tahunan/sekali bayar, di kartu Proyeksi Kas | Lolos |
| G. Stabilitas penghasilan | 3113 | Kartu di Risk Dashboard + saran lama dana darurat | Lolos |
| H. Status proteksi | 3113 | Kartu di Risk Dashboard: BPJS & asuransi yang terdeteksi | Lolos |
| I. Tren kekayaan bersih | 3113 | Baris tren di atas daftar snapshot Kekayaan | Lolos |
| J. Koreksi Dana musiman | 3115 | Nominal pajak/uji kendaraan yang sudah ada kini terhitung; anti dobel dengan Tagihan | Lolos |
| K. Skenario pengeluaran tak terduga | 3115 | Dua baris baru di Uji skenario | Lolos |
| L. Polis resmi | 3115 | `D.profile.polis` + modal "Polis & Proteksi" + Status Proteksi dari data polis | Lolos |
| M. UP jiwa vs penghasilan | 3115 | Catatan di kartu Status Proteksi bila di bawah 10x penghasilan tahunan | Lolos |

Suite penuh akhir (setelah tahap M): lihat bagian 9. Build dan cek kesegaran bundle lolos. **Belum diuji di HP nyata.**

## 2. Tahap A — Proyeksi Saldo 30 Hari (`cash-projection.js`)

Fungsi baca-saja (tidak menulis ke `D`). Cara hitung:

- **Gaji mingguan:** tiap hari Sabtu dalam 30 hari = satu gajian. Minggu berjalan memakai absensi yang belum di-reset. Minggu tanpa data memakai gaji pokok mingguan, atau rata-rata 4 gajian terakhir, cadangan terakhir rata-rata gaji tercatat 8 minggu. Minggu yang gajinya sudah tercatat tidak dihitung lagi.
- **Jatah istri:** nilai "Kiriman Mingguan" di Profil, dikurangkan tiap Sabtu; minggu ini dilewati bila sudah tercatat.
- **Tagihan:** semua kemunculan `D.bills` dalam 30 hari, termasuk yang rutin tgl 1 dan 5.
- **Cek akhir bulan:** saldo akhir bulan dikurangi cadangan tagihan tgl 1 dan 5 bulan depan. Gaji Sabtu awal bulan depan sengaja tidak dihitung (konservatif).
- Keluaran antara lain: `saldoProyeksi`, `lowest` + `lowestDate`, `saldoAkhirBulan`, `cadangan`, `sisaSetelahCadangan`, `topTagihan`.
- Baris di kartu "Arus Kas Bulan Ini" kini berlabel "Proyeksi saldo 30 hari" dan memakai angka yang sama.

Asumsi yang perlu dicek pemilik: jatah istri = "Kiriman Mingguan" di Profil; tanggal pencairan jatuh di hari Sabtu.

Bug yang ditemukan tes saat pembuatan: helper hari Sabtu hanya terdefinisi di fungsi bulanan; dibuat versi lokal.

## 3. Tahap B — Perbaikan temuan 2–4

| # | Masalah | Perbaikan | File |
|---|---|---|---|
| 2 | Rata-rata bulanan = total ÷ jumlah bulan utuh, padahal bulan berjalan baru sebagian, jadi rata-rata terlalu kecil | `cfMonthDivisor(months, now)` = (bulan−1) + porsi bulan berjalan, lantai 1 | `tx-list-cashflow.js` |
| 3 | Pembayaran tagihan (`billLinkId`) masuk rata-rata pengeluaran lalu tagihan jatuh tempo dikurangkan lagi | Field baru `expAvgOperasional` (tanpa bayar tagihan) dipakai untuk `projected`; `expAvg` tetap total | `tx-list-cashflow.js` |
| 4 | DSR memakai `WorthIt.incomeAvg` yang tidak mengecualikan `hitungKas:false` | Guard `hitungKas` + pembagi yang sama | `worthit.js` |
| 4b | Satu masalah terhitung dua kali di Risk Dashboard (mis. DSR tinggi + "Rasio Utang rendah") | Komponen skor kesehatan dibuang bila topiknya sudah ada di sumber asli; skor keseluruhan hanya dihitung bila tak ada penjelas lain | `financial-risk-dashboard-api.js`, `financial-health-score-api.js` |

Dampak yang terlihat pemakai: angka rata-rata pemasukan/pengeluaran naik, proyeksi saldo bisa bergeser, dan jumlah faktor risiko bisa berkurang. Itu memang tujuannya.

Keputusan desain yang bisa dibalik: aturan "skor keseluruhan hanya dihitung bila tak ada penjelas lain" adalah pilihan saya, bukan aturan baku.

Tes: `s3108-temuan-2-4-proyeksi.test.js` (6 tes baru); 7 tes lama (`cashflow-projection-settings`, `s2366-cashflow-forecast-single-pass`) disesuaikan karena asumsi pembagi `/3` sudah tidak berlaku.

## 4. Tahap C — Kurangi kartu duplikat

Prinsip: minimalkan kartu, tanpa regresi, tetap informatif.

| Kartu | Tindakan | Alasan |
|---|---|---|
| Financial Forecast (`#forecastWrap`) | HTML dan pemanggilan `FinancialForecastPresenter.render()` dihapus | Isinya (pemasukan, pengeluaran, saldo 30 hari) sudah ada di Proyeksi Kas |
| Tile "Skor Kesehatan Finansial" di Finance Dashboard | Dihapus (`_healthCard`) | Kartu Financial Health Score lengkap tetap ada |
| 6 kartu sparepart di Finance Dashboard | Diringkas jadi 1 kartu "Sparepart" (nilai stok, beli, terpakai, tren) | Detail tetap di Dashboard Sparepart; kartu membukanya |
| Dana Pensiun di Beranda (`dashPensiunCard`) | **Tidak dihapus** | Sudah berupa ringkasan mini dengan tombol aktif/nonaktif sendiri; menghapusnya berisiko merusak pengaturan tersimpan. Rekomendasi awal saya keliru soal ini |

Catatan: `FinancialForecastPresenter` masih ada di repo tetapi tidak dipanggil lagi (masih punya tes dan rujukan komentar). Dibersihkan di patch terpisah.

Tes: `s3109-kartu-duplikat-dihapus.test.js`; tes `s652` dan `s690` disesuaikan.

## 5. Tahap D — Langkah Berikutnya

`FinanceDashboard.nextSteps(limit=3)` di `finance-dashboard.js`, tampil sebagai blok lebar paling atas Finance Dashboard. Tidak ada modul atau rumus keuangan baru: hanya memilih dan mengurutkan dari sumber yang ada. Tiap sumber di-guard (gagal = dilewati, tidak throw).

Urutan prioritas (rank kecil = lebih mendesak):

1. Saldo akhir bulan kurang untuk tagihan tgl 1 dan 5 (`getCashProjection30Hari`).
2. Saldo diproyeksi minus dalam 30 hari / defisit / arus kas minus. Tidak ditampilkan dobel bila no. 1 sudah muncul.
3. Tagihan jatuh tempo ≤3 hari yang belum dibayar periode ini.
4. Anggaran lewat batas.
5. DSR tinggi.
6. Dana darurat belum tercapai.
7. Faktor risiko lain.

Bila tidak ada apa pun: "Tidak ada yang mendesak". Tes: `s3110-langkah-berikutnya.test.js` (5 tes).

## 5b. Tahap E — Uji skenario "bagaimana kalau" (saran no. 3)

`getCashProjection30Hari(opts)` mendapat dua opsi baru, keduanya opsional (tanpa opsi, hasilnya identik dengan sebelumnya):

- `gajiFactor` — pengali nominal gaji masa depan (mis. 0.8 = turun 20%). Nilai negatif atau bukan angka diabaikan.
- `skipGajiWeeks` — N gajian mingguan terdekat dianggap tidak ada. Diabaikan untuk gaji bulanan tetap, supaya tidak menghapus satu-satunya gaji bulan itu.

Gaji minggu lalu yang absensinya belum di-reset (sudah dikerjakan) tidak ikut diubah skenario. Jatah istri dan tagihan tidak berubah.

Di kartu Proyeksi Kas muncul kotak "Uji skenario" dengan tiga baris: Gaji turun 20%, Gaji turun 50%, Tanpa gaji 2 minggu. Tiap baris menampilkan sisa akhir bulan setelah cadangan tagihan tgl 1 dan 5, dengan tanda ✅ (aman) atau ⚠️ (kurang). Skenario dihitung ulang tiap kartu dirender (tiga panggilan tambahan, baca-saja).

Batasan: skenario ini sederhana (pengali gaji dan hilangnya gajian). Belum memodelkan lonjakan pengeluaran atau tagihan tak terduga. Tes: 4 tes baru di `cash-projection-30hari.test.js` + 1 tes sumber di `s3110-langkah-berikutnya.test.js`.

## 5c. Tahap F–I — empat rekomendasi terakhir (build 3113)

Semua fungsi baru ada di `modules/finance/cash-projection.js`, murni baca-saja (tidak menulis ke `D`), tanpa field data baru dan tanpa kartu baru. Tes: `tests/s3113-dana-musiman-stabilitas-proteksi-tren.test.js` (23 tes).

**F. Dana musiman — `getDanaMusiman(opts)`** (kotak di kartu Proyeksi Kas, di bawah "Uji skenario")
- Cakupan: tagihan `freq` `tahunan` atau `sekali` yang jatuh tempo 31 hari s.d. 12 bulan ke depan. Tagihan bulanan/mingguan/cicilan tidak ikut. Yang jatuh tempo dalam 30 hari tidak ikut karena sudah masuk Proyeksi Saldo 30 Hari.
- Sisihan per bulan = nominal ÷ jumlah bulan sampai jatuh tempo (dibulatkan ke atas, minimal 1).
- Pajak kendaraan (`vehicles[].pajakTahunanTgl` / `pajakLimaTahunTgl`) hanya punya tanggal. Nominal TIDAK ditebak; muncul di "Belum ada nominal", kecuali sudah ada tagihan tahunan bernama pajak/stnk. Pajak 5 tahunan yang tanggalnya sama dengan pajak tahunan tidak ditampilkan dobel.

**G. Stabilitas penghasilan — `getIncomeStability(opts)`** (kartu "Stabilitas Penghasilan" di Risk Dashboard)
- Pemasukan kas (`hitungKas!==false`, bukan aliran klien) per bulan kalender penuh, 6 bulan terakhir; bulan berjalan tidak ikut; butuh minimal 3 bulan.
- Ukuran = koefisien variasi (simpangan baku ÷ rata-rata): <15% stabil (saran 3 bulan pengeluaran), <30% cukup stabil (6), selebihnya fluktuatif (9). Ambang ini pilihan saya, bukan aturan baku.
- Pembanding "tanpa bulan tertinggi": satu bulan besar (mis. proyek sekali jadi) bisa membuat penghasilan tampak fluktuatif. Bila level berubah, kartu menampilkan rentang (mis. 3–9 bulan) dan menyebut bulan penyebabnya.
- Nominal saran memakai `suggestEmergencyFundTarget()` yang sudah ada; terkumpul vs target diambil dari Target Dana Darurat.
- Informasional: TIDAK menambah hitungan faktor risiko (`financial-risk-dashboard-api.js` tidak diubah).

**H. Status proteksi — `getProteksiStatus()`** (kartu "Status Proteksi" di Risk Dashboard)
- Aplikasi belum menyimpan data polis/kepesertaan. Status dideteksi dari bukti tidak langsung: tagihan aktif, atau pengeluaran 120 hari terakhir, yang memuat "bpjs" (BPJS) atau "asuransi/insurance/premi" (asuransi).
- "Belum terlihat" BUKAN berarti tidak punya proteksi (bisa dibayar lewat kantor atau tidak dicatat). Bila ada tanggungan (`profile.tanggungan`) dan asuransi belum terlihat, kartu memberi catatan.
- Informasional, tidak masuk hitungan faktor risiko.

**I. Tren kekayaan bersih — `getNetWorthTrend(opts)`** (baris "Tren kekayaan bersih" di atas daftar snapshot Kekayaan; dibuat lewat JS, HTML tidak diubah)
- Satu snapshot terakhir per bulan, maksimal 6 bulan. Snapshot awal bernilai ≤0 dibuang. Lonjakan >50% antar dua snapshot berurutan dianggap data baru dimasukkan (bukan hasil menabung): titik sebelum lonjakan dibuang dan tampilan memberi tahu.
- Menampilkan rata-rata perubahan per bulan, jumlah bulan naik, dan selisih snapshot terakhir. Memberi peringatan bila snapshot pertama dan terakhir beda basis hitung (`Kekayaan.basisBeda`).

Dampak pada tes lama: `finance-nav-consistency-s254a.test.js` mengunci jumlah kartu Risk Dashboard di angka 3; kini 5 (3 risiko + stabilitas + proteksi).

Hasil pada backup 3 Des 2026 (sandbox, bukan HP): dana musiman belum ada angka sisihan (tidak ada tagihan tahunan/sekali; hanya pajak Vario 125, 8 Agu 2027, tanpa nominal) -- KOREKSI di 5d-J: nominalnya sebenarnya ada (Rp 229.500) dan kini terhitung. Stabilitas: variasi 61% (Jun–Nov 2026), terdorong satu bulan besar (Nov 2026, Rp 9,84 jt, termasuk proyek renovasi); tanpa bulan itu variasi turun ke sekitar 15%, tepat di batas stabil (<15%), jadi saran 3–9 bulan. Proteksi: BPJS terlihat (tagihan bulanan), asuransi belum terlihat, ada 2 tanggungan. Tren: snapshot 2 Agu 2026 (Rp 28 jt) dibuang karena lonjakan ke Rp 330 jt; dari 1 Sep s.d. 1 Des naik rata-rata sekitar Rp 860 rb/bulan.

## 5d. Tahap J–M — tiga gagasan lanjutan + satu rekomendasi tambahan (build 3115)

Tes: `tests/s3114-polis-pajak-skenario.test.js` (23 tes). Fungsi baca-saja ada di `modules/finance/cash-projection.js`; penulisan polis dan modalnya ada di file baru `modules/finance/polis-proteksi.js` (terdaftar di `scripts/build.js` tepat setelah `cash-projection.js`).

**J. Koreksi Dana musiman: nominal pajak kendaraan SUDAH ada (bukan kolom baru)**
- Temuan: modal "Pajak & Uji Kelayakan" sudah punya nominal (`vehicles[].biayaTahunan`, `biayaLimaTahun`, `biayaUji`), tetapi `getDanaMusiman` (S3113) hanya membaca tanggalnya sehingga semua pajak tampil "belum ada nominal". Catatan S3113 yang menyebut pajak Vario 125 "belum bernominal" salah: pada backup 3 Des 2026 nominalnya Rp 229.500.
- Sekarang: tanggal + nominal > 0 ikut dihitung (pajak tahunan, pajak 5 tahunan, uji kelayakan). Tanggal tanpa nominal tetap di "Belum ada nominal" (tidak ditebak). Tanggal sudah lewat atau < 31 hari tidak ikut.
- Anti dobel: dilewati bila pajak itu sudah diikat ke Tagihan (`bills[].taxLink.key` = `vehtax:<id kendaraan>:<jenis>`), atau ada tagihan tahunan/sekali bernama pajak/stnk yang menyebut kendaraan itu (kata pertama namanya). Tagihan pajak yang tidak menyebut kendaraan mana pun tetap menutup semua (perilaku S3113); tagihan untuk kendaraan lain tidak lagi menutup kendaraan ini.
- Tidak ada field data baru.
- Hasil pada backup 3 Des 2026 (sandbox): Dana musiman = Rp 25.500/bulan (pajak tahunan Vario 125, Rp 229.500, 8 Agu 2027, 9 bulan). Uji kelayakan Grandmax (11 Sep 2026) sudah lewat dan nominalnya 0, jadi tidak ikut.

**K. Skenario "pengeluaran tak terduga" di Uji skenario**
- `getCashProjection30Hari({pengeluaranTakTerduga: N})`: N rupiah keluar sekali di hari pertama jendela (konservatif). Mengurangi saldo proyeksi, saldo akhir bulan, sisa setelah cadangan, dan saldo terendah. Nilai bukan angka atau <= 0 diabaikan. Hasil menambah `totalDarurat`.
- Kartu Proyeksi Kas menambah dua baris: "Pengeluaran tak terduga" (25% rata-rata pengeluaran bulanan dari `suggestEmergencyFundTarget`, dibulatkan ke ribuan) dan "Gaji turun 20% + pengeluaran tak terduga". Angka 25% adalah pilihan saya, bukan aturan baku. Baris tidak muncul bila data pengeluaran historis belum cukup.

**L. Data polis resmi — `D.profile.polis` + modal "Polis & Proteksi"**
- Bentuk: `{id, jenis, nama, premi, freq, berakhir, pertanggungan}`; `jenis` = bpjs | kesehatan | jiwa | kendaraan | lainnya; `freq` = bulanan | tahunan; `berakhir` = `YYYY-MM-DD` atau kosong.
- Disimpan di dalam `D.profile` (bukan kunci D baru): profil sudah ikut ekspor/impor backup utuh, jadi `backup-restore.js`, daftar kunci impor, dan migrasi tidak berubah. Backup lama tanpa field ini tetap valid (dianggap kosong).
- `getProteksiStatus()` mendahulukan polis aktif (sumber `polis`); tanpa polis perilakunya sama seperti S3113 (deteksi dari tagihan/transaksi). Polis kedaluwarsa tidak dihitung aktif dan memunculkan peringatan; polis yang berakhir <= 60 hari ditandai "segera". Asuransi kendaraan tidak dihitung sebagai asuransi pribadi.
- `getPolisRingkas()` (baru, baca-saja): total/aktif/berakhir/segera, premi per bulan (tahunan ÷ 12), total uang pertanggungan jiwa.
- Kartu "Status Proteksi" di Risk Dashboard kini bisa diketuk membuka modal (tambah, ubah, hapus polis; hapus meminta konfirmasi). Modal dibuat lewat JS saat pertama dibuka; `MODAL_HTML` tidak diubah. Setelah simpan/hapus, Risk Dashboard dan dashboard dirender ulang.
- Premi polis TAHUNAN dengan tanggal berakhir (jatuh tempo perpanjangan) ikut di Dana musiman, kecuali sudah ada tagihan yang namanya memuat nama polis. Premi bulanan tidak masuk. Polis tidak ditambahkan otomatis ke Tagihan.
- Tidak ada angka polis pada backup 3 Des 2026 (belum pernah diisi); kartu tetap memakai deteksi lama sampai polis dicatat.

**M. Rekomendasi tambahan: uang pertanggungan jiwa vs penghasilan tahunan**
- Bila ada polis jiwa dengan uang pertanggungan dan penghasilan 6 bulan penuh tersedia, `getProteksiStatus().upJiwa` = {up, penghasilanTahunan (rata-rata x 12), kelipatan}. Bila ada tanggungan dan kelipatan < 10x, pesan kartu menyebutnya. Patokan 10x adalah pilihan saya, bukan aturan baku; hanya informasi, tidak masuk faktor risiko.

## 6. Rekomendasi yang BELUM dikerjakan

Semua gagasan lanjutan dari S3113 sudah dikerjakan di Tahap J–L. Yang masih terbuka (belum dikerjakan):
- Menambah polis bulanan sebagai tagihan otomatis (sekarang hanya dicatat; premi bulanan tidak masuk proyeksi kas kecuali sudah ada di Tagihan).
- Tombol "Ikat ke Tagihan" langsung dari modal polis (pola sama dengan `ikatVehTaxTagihan` di Pajak Kendaraan).
- Pengingat notifikasi untuk polis yang segera berakhir (saat ini hanya muncul di kartu Status Proteksi).
- Skenario lonjakan pengeluaran dengan nominal yang bisa diatur pengguna (saat ini tetap 25% rata-rata bulanan).

## 7. Cara pasang

1. Timpa file di ZIP patch ke baseline sesuai struktur folder.
2. Upload SEMUA file yang berubah, termasuk `app-bundle-a.min.js`, `app-bundle-b.min.js`, `index.html`, `app_production.html`, `sw.js`.
3. Setelah memasang, buka di HP dan cek: Proyeksi Kas (bagian 30 hari, Uji skenario, kotak Dana musiman), Risk Dashboard (kartu Stabilitas Penghasilan dan Status Proteksi), Kekayaan (baris Tren kekayaan bersih), Finance Dashboard (blok Langkah Berikutnya, satu kartu Sparepart), dan pastikan kartu Financial Forecast sudah tidak muncul.

## 8. Batasan dan risiko yang diketahui

- Belum diuji di perangkat nyata; tes otomatis memakai data tiruan.
- Angka rata-rata berubah (lihat tahap B); bandingkan dengan catatan sebelumnya bila ada.
- `nextSteps` memanggil beberapa API tiap render Finance Dashboard; bila terasa lambat, hasilnya bisa di-cache.
- Peringatan tagihan ≤3 hari memakai `D.bills[].nextDue`; tagihan tanpa tanggal valid diabaikan.

## 9. Hasil verifikasi akhir (build 3115)

- Suite penuh (40 shard, 2 inti di sandbox): 11.161 tes, 11.159 lolos, 0 gagal, 2 dilewati bawaan (11.138 tes S3113 + 23 tes baru `s3114-polis-pajak-skenario.test.js`).
- Dua tes pin jumlah file GROUP_B (`s2252-bundle-b-residency-contract`, `s2391-regression-contract-realignment`) disesuaikan 367 -> 368 karena `polis-proteksi.js` ditambahkan (sesuai konvensi pin proyek).
- `npm run build` (esbuild), cek kesegaran bundle, `verify-release-ready` (semua gerbang, termasuk docs-sync dan no-inline-handlers), `verify-window-expose` lolos. Lint: 0 error pada berkas yang diubah (warning lama tidak disentuh).
- Diuji di Chromium headless (viewport HP 390x844) memakai `app_production.html` hasil build dan backup 3 Des 2026: aplikasi tampil tanpa error JS; kartu Risk Dashboard (5 kartu), kotak Uji skenario (5 baris) dan Dana musiman tampil; modal Polis & Proteksi bisa menambah polis (tersimpan di `D.profile.polis`) dan kartu Status Proteksi ikut berubah. Ini bukan HP nyata.
- Pada backup yang sama, di aplikasi sungguhan, kartu Stabilitas Penghasilan menampilkan variasi 14% (Stabil), bukan 61% seperti di catatan S3113: perhitungan sandbox S3113 memakai penyaring aliran klien tiruan, sedangkan aplikasi mengecualikan aliran proyek klien. Angka di aplikasi yang berlaku.
- Berkas hash (`FILE-HASHES-SHA256.txt`) dan salinan `docs/` disinkronkan ulang setelah build; kalau build dijalankan lagi di sisi Anda (build menaikkan nomor versi otomatis), jalankan `python3 scripts/refresh-file-hashes.py --write` dan `node scripts/sync-docs.js` sesudahnya.
- Belum diuji di HP nyata (sentuhan, keyboard Android, mode terang).
