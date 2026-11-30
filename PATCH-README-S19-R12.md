# PATCH AKUMULASI S18-S19 R12 — Build 2982

## Fokus
Menutup risiko utama temuan #81 pada fitur Arsip Data.

## Perubahan
- Efek bersih transaksi arsip per akun dipindahkan ke `baseBalance` agar saldo aktual tetap sama.
- Transaksi masa depan dan `hitungKas:false` tidak memengaruhi saldo awal.
- Transfer berpasangan wajib diarsip bersama, termasuk pasangan lintas tahun. Transfer legacy/tidak lengkap ditahan.
- Transaksi dengan relasi lintas-domain yang tidak ikut diarsipkan ditahan agar tidak meninggalkan referensi yatim.
- Penghapusan menggunakan snapshot hasil ekspor; record yang berubah setelah ekspor tidak dihapus.
- Konfirmasi ekstra untuk tahun berjalan.
- JSON arsip diberi `backupScope.partial=true`, sehingga tidak dapat disalahgunakan sebagai backup penuh.
- Simpan/flush diperiksa; saldo diverifikasi dan rollback dijalankan bila gagal.

## Pengujian
- `tests/data-archive.test.js`: 29/29 PASS.
- Tes gabungan arsip, saldo, transfer, restore: 70/70 PASS.
- Tes baru pada source R11: 9/10 FAIL (kontrol `hitungKas:false` lulus pada source lama).
- Full suite: 10.661 total, 10.660 pass, 0 fail, 1 skipped; 32/32 shard PASS.
- Build 2982, bundle syntax, window expose, bundle freshness, hash, ESLint, dan source-size strict: PASS.

## Catatan penggunaan
- JSON/CSV arsip tetap file ekspor arsip, bukan backup penuh dan bukan restore selektif. JSON sengaja ditolak oleh Restore Penuh.
- Transaksi yang masih memiliki relasi ke domain lain dan transfer legacy tanpa pasangan terverifikasi tetap disimpan di aplikasi.
- Lihat `LAPORAN-AUDIT-KELUARGA-W-R12.md` untuk batas pengujian dan temuan terbuka.
