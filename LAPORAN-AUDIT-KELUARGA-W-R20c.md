# Laporan Perbaikan Fixture E2E Keluarga W — R20c

Tanggal: 30 November 2026  
Basis: `app-main (25).zip` + patch kumulatif R20b Build 3001.  
Hasil build: `s2854-chat-aksi-bayar-lunasi-titipan-renov-stok-3003` (Build 3003).

## 1. Perbaikan fixture

| Skenario | Perubahan | Status verifikasi |
|---|---|---|
| s2845 | Menghapus ketergantungan pada ID pemilik `home in`; memilih pemilik Dana Titipan aktif dari portfolio. Fixture browser menetapkan BRI sebagai porsi pemilik itu dan Cash sebagai SELF. Tidak menulis ke file backup. | Sintaks lolos; E2E browser belum dijalankan (Playwright/backup tidak tersedia). |
| s2850 | Fixture memilih pemilik aktif, mengubah proyek target menjadi non-klien dan menghapus penanda `pencairanFinal` pada salinan browser. `E2E_BILL` dan `E2E_PROJECT` dapat mengganti ID default. Pemeriksaan item kini mengikuti `renovItemLinkId`/`billLinkId`, bukan ID item tetap. | Sintaks lolos; E2E browser belum dijalankan. |
| s2851 | Fixture akun BRI/Cash dan pemilik dibuat konsisten dengan skenario potong porsi vs talangan; proyek target dibuat non-klien pada salinan browser. ID bill/proyek dapat dioverride melalui env. | Sintaks lolos; E2E browser belum dijalankan. |
| s2896 | Seleksi proyek hanya menerima proyek dana klien yang belum `pencairanFinal`. Jika backup tidak menyediakan kandidat, E2E berhenti dengan status SKIP dan alasan eksplisit, bukan menguji ulang state final. | Sintaks lolos; perlu backup pra-final untuk menjalankan alur. |
| s2902 | Preflight mensyaratkan proyek `wallpanel` pra-final dengan minimal tiga item belum lunas dan dua pihak bagi hasil. Backup yang sudah final tidak dipakai sebagai fixture pra-final. | Sintaks lolos; dengan backup terakhir yang diketahui, skenario akan SKIP sampai tersedia backup pra-final. |
| s2903 | Preflight mensyaratkan proyek `wallpanel` pra-final dengan pemilik SELF dan non-SELF. Backup yang sudah final tidak dipakai ulang untuk uji sebelum pencairan. | Sintaks lolos; dengan backup terakhir yang diketahui, skenario akan SKIP sampai tersedia backup pra-final. |

Catatan: s2902/s2903 belum dibuat menjadi fixture sintetis lengkap. Perbaikan pada tahap ini adalah mencegah false failure/false pass akibat state backup yang sudah final. Nilai nominal dan relasi tiga tagihan pada skrip masih spesifik terhadap fixture wallpanel yang sesuai.

## 2. Triase s2854 dan s2917

### s2854 — Chat AI

- Tanggal pembayaran memakai tanggal runtime, bukan tanggal fixture lama.
- Piutang terbuka dipilih dari data uji yang tersedia (bukan nama tetap `istri`), dan nilai sisanya dibandingkan terhadap nilai awal yang benar.
- Stok awal produk cobek dibaca dari fixture, sehingga assertion menguji delta `+4`, bukan mengasumsikan stok awal selalu 1.
- Harness menunggu kartu aksi dan ringkasan hasil tampil, bukan hanya tidur dengan jeda tetap.
- Unit tests domain s2854 tetap lulus. Satu aksi browser yang sebelumnya gagal belum dapat diidentifikasi secara definitif tanpa log E2E lengkap dan backup yang sama; browser E2E tidak dijalankan pada sesi ini.

### s2917 — Catat Pengembalian

- Pemilik hanya dipilih jika hak titipan aktif dan ada rekening yang benar-benar memuat owner tersebut.
- Pemanggilan uji nominal berlebih memakai `accountId` hasil seleksi; tidak lagi memanggil `.id` pada hasil `find()` yang mungkin `undefined`.
- Helper selector diuji untuk owner tanpa rekening, SELF, hak nol, data kosong, serta ID numerik/string.

## 3. Regresi lintas patch yang ditemukan saat full test

Full test awal mengungkap dua assertion S2338 gagal pada `modules/shared/modules-calc.js`: `FI.monthlySurplus()` tidak lagi mengecualikan transaksi `hitungKas:false`, sedangkan `Pensiun.avgSurplus()` justru mengubah perilaku legacy dengan mengecualikannya. Filter FI dipulihkan; perilaku legacy Pensiun dipertahankan. Tes S2338 kembali 4/4 lulus.

## 4. Hasil verifikasi

- Tes terarah fixture selector + S2854 + S2917: **24/24 lulus**.
- Tes S2338 setelah koreksi: **4/4 lulus**.
- Full suite: **10.363 tes; 10.362 lulus, 0 gagal, 1 skipped; 32/32 shard PASS**.
- Build minify: **PASS**, Build 3003.
- `verify-bundle`: **PASS**, bundle A/B segar.
- `verify-window-expose`: **PASS**, 86 modul data-action ter-expose.
- `audit:patch-integrity`: **PASS** untuk manifest patch internal B1–B10 (87 apply files).
- ESLint file yang berubah: **0 error, 1 warning** (`e2e/s2902-dana-tertahan-browser.js`, variabel catch tidak dipakai).
- `release-check`: **belum terkonfirmasi**, proses melewati batas waktu lingkungan.
- E2E browser s2845/s2850/s2851/s2854/s2896/s2902/s2903/s2917: **belum dijalankan**; Playwright dan backup asli tidak tersedia pada sesi ini. Jangan menganggap hasil unit test sebagai bukti E2E browser.

Peringatan build yang tetap ada: baseline angka `docs/AUDIT_MATRIX.md` sudah usang dan tiga file source melewati ambang 1.600 baris. Keduanya tidak diubah dalam lingkup ini.

## 5. Privasi dan ruang lingkup

Tidak ada backup pribadi, nama pemilik asli, rekening pribadi, atau data transaksi backup yang dimasukkan ke ZIP. Fixture hanya dimodifikasi dalam salinan state browser saat E2E dijalankan. ZIP berisi file patch yang berubah/baru saja di bawah folder `app-main/`; tidak menyertakan seluruh source tree.
