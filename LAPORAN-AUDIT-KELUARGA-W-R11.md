# Laporan pengerjaan audit Keluarga W — R11 (temuan #71)

**Basis:** `app-main (25).zip` + patch akumulasi R4 sampai R10.  
**Build akhir:** `s2854-chat-aksi-bayar-lunasi-titipan-renov-stok-2978`.  
**Status batch:** #71 ditutup dengan strategi konservatif: backup kustom ditandai parsial dan restore-nya ditolak. Ini bukan klaim bahwa seluruh audit aplikasi sudah 0-gap.

## 1. Temuan #71 — Backup kustom parsial dapat menghapus transaksi saat restore

Temuan awal menunjukkan `runBackup()` hanya mengekspor subset domain, rentang tanggal, dan/atau jenis transaksi. Namun file tidak memiliki penanda parsial. `applyRestoredData()` lalu melakukan merge dangkal `D={...D,...imp}`, sehingga array seperti `transactions` diganti dengan subset backup. Kasus reproduksi sebelumnya: 5 transaksi menjadi 1 dan saldo hasil hitung turun dari Rp6.400.000 menjadi Rp4.000.000. Jalur custom juga memperbarui `D.lastBackup`, walaupun bukan backup pemulihan penuh.

### Perbaikan
- `modules/shared/pwa-production-hardening.js`: menambahkan pembentuk metadata `backupScope` dan pemeriksa payload parsial.
- `modules/shared/backup-restore.js`: setiap JSON backup kustom diberi metadata `backupScope` dengan `partial:true`, modul terpilih, periode, jenis transaksi, rentang tanggal, dan waktu pembuatan.
- Restore menolak payload bertanda parsial sebelum snapshot pengaman, migrasi, atau mutasi `D`. Penolakan sengaja dipilih daripada merge per ID karena beberapa domain berelasi dan tidak semuanya mempunyai identitas/aturan merge yang aman.
- Backup kustom legacy dari versi sebelumnya juga dikenali melalui `backupCreatedAt`; full backup dari `buildBackupPayload()` tidak memakai field tersebut.
- Backup kustom tidak lagi mengubah `D.lastBackup`, tidak menyembunyikan banner pengingat backup penuh, dan riwayatnya diberi label `Backup custom parsial`.
- CSV custom tetap merupakan ekspor laporan yang dapat dibaca; restore aplikasi menerima JSON, bukan CSV.

### Dampak UX yang disengaja
Backup kustom masih dapat diunduh dan dipakai sebagai arsip/ekspor data terpilih. File tersebut tidak dapat dipakai untuk restore penuh. Untuk pemulihan aplikasi, pengguna harus memakai menu Backup Penuh. Ini mencegah restore subset menghapus transaksi dan mengubah saldo secara diam-diam.

## 2. Tes perilaku dan bukti kode lama

Tes baru: `tests/s19-r11-backup-partial-restore.test.js`.

- Metadata scope kustom menyimpan modul, periode, tipe, dan rentang: PASS.
- Payload custom baru dan legacy terdeteksi parsial: PASS.
- Full backup tidak salah ditandai parsial: PASS.
- Restore menolak backup parsial sebelum snapshot/mutasi; `D.transactions`, akun, dan `lastBackup` tetap identik: PASS.
- Jalur backup kustom tidak memperbarui `lastBackup` atau menghilangkan pengingat: PASS.
- Tes baru pada source R10 sebelum fix: **5/5 gagal sesuai harapan**.
- Tes baru + tes restore lama + S18-BACKUP-03: **30/30 PASS**.

## 3. Pipeline build dan full test

- Build: **PASS**, `s2854-chat-aksi-bayar-lunasi-titipan-renov-stok-2978`.
- Full suite: **10.651 total, 10.650 lulus, 0 gagal, 1 dilewati, 0 cancelled**.
- Full test: **32/32 shard PASS**, 1.679 file tes; checkpoint diverifikasi terhadap manifest dan hash file tes.
- `verify-window-expose`: **PASS**, 86 modul yang dipakai lewat `data-action` semuanya diekspos.
- `verify-bundle-freshness`: **PASS**, bundle A/B segar.
- `refresh-file-hashes.py --check`: **52 entri valid, 0 basi, 0 hilang**.
- `verify-source-size.js --strict`: **PASS**. Tiga file lama tetap berada dalam allowlist ukuran: `modules/vehicle/servis.js` (2.071), `modules/shared/features-helpers-global-security.js` (1.750), dan `build.js` (1.621). `backup-restore.js` dijaga pada 1.599 baris.
- `node --check` pada dua source yang diubah: **PASS**.
- ESLint `--quiet` pada dua source yang diubah: **PASS**, tanpa error.

## 4. File yang berubah pada R11

- `modules/shared/backup-restore.js`
- `modules/shared/pwa-production-hardening.js`
- `tests/s19-r11-backup-partial-restore.test.js`
- File hasil build, sinkronisasi versi, hash, `FILE-MAP.md`, dan `COVERAGE-PER-MODULE.md`.

## 5. Temuan yang tetap terbuka

### Paket berat berikutnya
- #81 — arsip transaksi dengan saldo akun tetap sama dan transfer berpasangan.
- #88 + #95 — parser nominal dan kuantitas terpadu.
- #99 + #101 — sinkronisasi status lunas piutang Shop dan transaksi tertaut.

### Tes regresi yang belum dibuat
- #3, #7, #24, #27, dan #54.

### Keputusan pemilik yang tetap dihormati
- #55 tetap ditunda sesuai keputusan pemilik.
- #23, #2, dan #66b tidak diubah sesuai keputusan pemilik.
- Keputusan sebelumnya terkait NJOPTKP dan S18-SHOP-01 tetap dipertahankan.

## 6. Batas pengujian

- Tidak menjalankan E2E browser/Playwright atau uji UI manual pada perangkat.
- `verify-release-ready.js` tidak dijalankan pada batch ini.
- ESLint dijalankan hanya pada dua file JavaScript yang disentuh, bukan seluruh repository.
- Tidak menyatakan seluruh audit sudah 0-gap; paket berat dan tes regresi di atas masih terbuka.

## 7. Integritas patch akumulasi

Patch R11 meneruskan R4–R10 tanpa menghapus perbaikan terdahulu. Isi ZIP dihitung sebagai delta terhadap basis asli `app-main (25).zip`; file sementara, `backups/`, `.test-checkpoints/`, `node_modules/`, dan `.git/` tidak disertakan. Penghapusan tetap mengikuti `HAPUS-FILE.txt` yang telah ada.
