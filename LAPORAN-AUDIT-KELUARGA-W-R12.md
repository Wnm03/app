# Laporan pengerjaan audit Keluarga W — R12 (temuan #81)

**Basis:** `app-main (25).zip` + patch akumulasi R4 sampai R11.  
**Build akhir:** `s2854-chat-aksi-bayar-lunasi-titipan-renov-stok-2982`.  
**Status batch:** jalur arsip transaksi dibuat konservatif; saldo aktual dipertahankan, transfer tidak dipisah, transaksi lintas-domain ditahan, dan penghapusan memakai snapshot hasil ekspor. Ini bukan klaim bahwa seluruh audit aplikasi sudah 0-gap.

## 1. Temuan #81 — pengarsipan transaksi mengubah saldo dan membuat transfer yatim

Reproduksi audit sebelumnya: akun A memiliki `baseBalance` Rp1.000.000; transaksi 2024 berisi pemasukan Rp5.000.000, pengeluaran Rp2.000.000, dan transfer keluar Rp300.000. Ada transaksi 2026 sebesar Rp500.000. Saldo A turun dari Rp3.200.000 menjadi Rp500.000 setelah transaksi 2024 dihapus karena efek bersih arsip tidak dipindahkan ke `baseBalance`. Transfer lintas tahun juga dapat kehilangan satu kaki.

### Perbaikan

- `modules/shared/data-archive.js` kini menghitung efek bersih transaksi yang benar-benar diarsipkan per akun, mengikuti aturan saldo aktual: pemasukan/transfer masuk menambah, pengeluaran/transfer keluar mengurangi, `hitungKas:false` diabaikan, transaksi masa depan tidak dihitung.
- Efek bersih dipindahkan ke `accounts[].baseBalance` sebelum transaksi dihapus. Saldo seluruh akun dibandingkan sebelum/sesudah dengan toleransi Rp0,01; jika berbeda, operasi dibatalkan.
- Transfer dengan `transferPairId` hanya diarsipkan bila dua kaki valid, nominal sama, akun berbeda, dan keduanya bukan transaksi masa depan. Pasangan lintas tahun ikut diekspor bersama. Transfer legacy tanpa ID pasangan atau pasangan yang tidak lengkap ditahan; tidak ada tebakan pasangan berdasarkan nominal/tanggal.
- Transaksi yang mempunyai tautan ke domain yang tidak ikut diarsipkan (mis. tagihan, Dana Titipan, Renovasi, pelunasan piutang/utang, servis yang tidak ikut diekspor) ditahan agar relasi tidak menjadi yatim. Jumlah transaksi yang ditahan ditampilkan pada preview/hasil.
- Penghapusan menggunakan snapshot data yang sama dengan ekspor, bukan mengumpulkan ulang seluruh data. Record yang berubah setelah ekspor tidak dihapus. Transfer pasangan dibatalkan bersama jika salah satu kaki berubah/hilang.
- Tahun berjalan memerlukan konfirmasi tambahan. JSON arsip diberi `backupScope.partial=true` agar mekanisme restore penuh R11 menolaknya; file arsip bukan citra backup penuh.
- Jalur simpan memanggil `save({financeMutation:false})`, `saveFlush()`, menunggu antrean persistensi bila tersedia, memeriksa metadata persistensi yang tersedia, lalu memverifikasi saldo lagi. Kegagalan mengembalikan snapshot akun, koleksi arsip, dan riwayat; flush rollback dicoba.

### Batas yang disengaja

- File JSON/CSV arsip tetap merupakan ekspor arsip, bukan fitur restore arsip di dalam aplikasi. JSON ditandai parsial dan ditolak oleh restore penuh. Belum ada UI khusus untuk mengimpor kembali arsip secara selektif.
- Transaksi tertaut dan transfer legacy yang tidak mempunyai pasangan terverifikasi tetap berada di aplikasi. Ini sengaja konservatif; pengguna akan melihat informasi bahwa data tersebut ditahan.
- Pemeriksaan penyimpanan menunggu antrean persistensi yang tersedia dan memeriksa metadata lokal/IDB bila dapat dibaca. Tidak ada uji kegagalan perangkat/IndexedDB nyata pada browser dalam batch ini.

## 2. Tes perilaku dan bukti source lama

`tests/data-archive.test.js` diperluas menjadi **29/29 PASS**.

Skenario utama:
- Reproduksi saldo A/B sebelum dan sesudah arsip 2024; memakai `recalcAccBalance()` asli dari `akun.js`.
- Transfer 31 Desember 2024 dan 1 Januari 2025 diekspor/dihapus sebagai satu pasangan.
- Transaksi masa depan dan `hitungKas:false` tidak mengubah `baseBalance`.
- Transfer tanpa pasangan valid/transfer legacy ditahan.
- Referensi `billLinkId`, `titipanLinkId`, `linkedPayoffTxId`, dan tautan servis tidak dibuat yatim.
- Data yang berubah setelah ekspor tidak dihapus; kegagalan `saveFlush()` melakukan rollback.
- Tahun berjalan memerlukan konfirmasi kedua.
- JSON arsip dikenali `PWAProductionHardening.isPartialBackupPayload()` sebagai arsip parsial.

Tes gabungan arsip + saldo aktual + transfer legacy + restore: **70/70 PASS**.  
Bukti regresi: tes baru pada source R11 sebelum perbaikan menghasilkan **9 FAIL dari 10** (1 kontrol `hitungKas:false` tetap lulus pada source lama).

## 3. Pipeline build dan full test

- Build: **PASS**, `s2854-chat-aksi-bayar-lunasi-titipan-renov-stok-2982`.
- Sintaks kedua bundle: **PASS**. Bundle A 1.195,0 KB; bundle B 2.700,6 KB.
- Full suite: **10.661 total, 10.660 lulus, 0 gagal, 1 dilewati, 0 cancelled**.
- Full test: **32/32 shard PASS**, 1.679 file tes; checkpoint diverifikasi terhadap manifest dan hash file tes.
- `verify-window-expose`: **PASS**, 86 modul yang dipakai lewat `data-action` sudah diekspos.
- `verify-bundle-freshness`: **PASS**, bundle A/B segar.
- `refresh-file-hashes.py --check`: **52 entri valid, 0 basi, 0 hilang**.
- `verify-source-size.js --strict`: exit **PASS**; tiga file lama tetap di atas ambang dan tercatat sebagai warning: `modules/vehicle/servis.js` (2.071), `modules/shared/features-helpers-global-security.js` (1.750), `build.js` (1.621).
- `node --check` dan ESLint `--quiet` pada source/test yang disentuh: **PASS**.
- Build tetap memberi warning bahwa angka Coverage Baseline `docs/AUDIT_MATRIX.md` usang; tidak diubah karena di luar scope #81.

## 4. File yang berubah pada R12

- `modules/shared/data-archive.js`
- `tests/data-archive.test.js`
- File hasil build, sinkronisasi versi, hash, `FILE-MAP.md`, dan `COVERAGE-PER-MODULE.md`.

## 5. Temuan yang tetap terbuka

- #88 + #95 — parser nominal dan kuantitas terpadu.
- #99 + #101 — sinkronisasi status lunas piutang Shop dan transaksi tertaut.
- #3, #7, #24, #27, #54 — tes regresi belum dibuat.
- Fitur restore selektif arsip belum tersedia; arsip JSON ditolak oleh restore penuh untuk mencegah kehilangan data.
- E2E browser/Playwright dan uji UI manual belum dilakukan. `verify-release-ready.js` tidak dijalankan pada batch ini.
- #55 tetap ditunda sesuai keputusan pemilik; #23, #2, #66b, NJOPTKP, dan S18-SHOP-01 tetap tidak diubah.

## 6. Integritas patch akumulasi

Patch R12 dihitung sebagai delta kumulatif terhadap basis asli `app-main (25).zip`, meneruskan R4–R11. File sementara, `backups/`, `.test-checkpoints/`, `node_modules/`, `.git/`, dan file log tidak disertakan. Penghapusan tetap mengikuti `HAPUS-FILE.txt` yang telah ada. Manifest SHA-256 dibuat untuk setiap file payload.

### Rincian paket

- 129 file berubah, 95 file baru, 1 file dihapus (`modules/shop/modals.js`).
- 224 file payload + 1 manifest SHA-256 = 225 entri ZIP.
- Semua 224 hash payload terverifikasi.
- Root ZIP konsisten `app-main/`.
- Rekonstruksi patch di atas basis asli menghasilkan **0 perbedaan** terhadap working tree R12.
