# PATCH-README-S19-R1-ringan — kelompok R1 (Titipan & validasi finance)

Dasar: `app-main (25).zip` + patch S18 T1..T5j + S19-A/B/C/D (build 2956), lalu `modules/shop/modals.js` dihapus. ZIP ini KUMULATIF: berisi seluruh isi patch sebelumnya, ditambah/ditimpa file yang berubah di sesi ini.

## Status verifikasi sebelum dikerjakan (semua masih terbuka di kode build 2956)
| # | Status |
|---|---|
| 12 | Terbuka: `validateCicilanFields` pakai `parseFloat` mentah, tanpa batas atas |
| 20 | Terbuka: `showFilteredTx` mengurangi `transfer_in`, tidak menyaring aliran klien |
| 26 | Terbuka: API Dana Titipan menerima input kosong, tanpa batas atas/pembulatan/tanggal |
| 29 | Terbuka: repair tanpa guard stale, hasil `save()` diabaikan, tanpa guard null |
| 31 | Terbuka: nominal 0,4 dan tanggal 2062 lolos |
| 35 | Terbuka: pemilik registry dibuat sebelum komitmen divalidasi |
| 37 | Terbuka (hanya bagian `checkAll()` di dasbor; `build()` per kartu kendaraan sengaja tidak diubah, sesuai batas R1) |
| 2 | Terbuka: 3 elemen HTML tidak ada |

## Yang diubah
- #12 `modules/finance/cicilan.js`: total di-parse `parseAmtStrict` (format Indonesia, koma desimal), nilai ditulis balik ke field supaya `saveTx` membaca angka yang sama; batas atas 999 miliar; tenor 1–600 bulan (batas 600 saya pilih sendiri, audit tidak menyebut angka); teks bukan angka ditolak dengan pesan jelas.
- #20 `modules/finance/filter-laporan.js`: `transfer_in` dihitung positif; scope dashboard/keuangan/laporan menyaring `isAliranKlienSafe` di total (scope `account` tetap lengkap).
- #26 `dana-titipan-commitment-return-api.js`, `dana-titipan-pool-api.js`: input kosong/spasi ditolak; `Math.round`; batas 999 miliar; tanggal lewat `isTxDateImplausible`; `recordReturn` wajib > 0.
- #29 `titipan-reconcile.js`: guard stale di 6 fungsi repair (hasil `{blocked:true, code:'STALE_CROSS_TAB'}`); `repairPinjamUtangLinkage` memakai snapshot + `save()` diperiksa, gagal = data dikembalikan dan `{persisted:false}`; guard `d &&`/`a &&`/`h &&` di helper `_actual*`/`_expected*`. `data-health-check.js` tidak lagi toast sukses saat gagal/blokir. `self-test.js` memeriksa `save()` setelah repair dan mengembalikan data bila gagal.
- #31 `titipan-expense-flow.js`: nominal dicek setelah pembulatan; tanggal lewat `isTxDateImplausible`.
- #35 `chat-action-handlers.js`: `add_titipan` memulihkan `D.ownerRegistry` bila `saveCommitment` gagal/melempar (pemilik baru tidak tertinggal).
- #37 `modules/cross/life-dashboard-summary-api.js`: `checkAll()` dibungkus try/catch; gagal dianggap `ok:true` dengan penanda `danaTitipan.checkError:true`.
- #2 hapus kode mati: `EduFund.renderDashMini` (+2 pemanggilnya), `Zakat.renderDashMini`, pembungkus global `renderDashZakatMini`.

## Keputusan yang saya ambil (mohon dikoreksi bila salah)
1. **Nominal 0 tetap sah** untuk `saveCommitment` dan entri pool: tes lama (s485b #8, session01) menetapkannya sebagai spec (">= 0"). Yang ditutup hanya input kosong, pembulatan, batas atas, tanggal. `recordReturn` memang jadi wajib > 0 (sama dengan `recordReturnWithTransfer`).
2. Tes lama `s516-...ownerid-escaping` mengirim pokok kosong (dulu terbaca 0); saya isi `'1000'` agar tes tetap fokus ke ownerId. Itu satu-satunya tes lama yang diubah.
3. **`checkBills` / `billBanner` TIDAK dihapus** (#2): dipanggil ±15 tempat dan dirujuk ±20 tes lama; menghapusnya mengubah banyak file di luar R1. Fungsinya aman (return dini bila elemen tidak ada). Perlu keputusan: hapus semua pemanggil + tes, atau biarkan.

## Tidak dijalankan / catatan
- Pencairan klien (`pencairanKlienBulanSafe`) tidak ditambahkan ke total modal #20, karena itu wilayah S1 (helper pemasukan pribadi). Akibatnya total modal bisa beda dari kartu bila ada pencairan klien bulan itu.
- #26: `recordReturn` belum dibandingkan dengan sisa pokok (audit menyebutnya, tapi tidak masuk usulan R1).
- #29: `repairOrphans`/`repairMissing` tetap menyerahkan `save()` ke pemanggil (`self-test.js` sekarang memeriksanya).
- E2E browser tidak dijalankan.

## Tes dan build
- Baru: `tests/s19-r1-ringan.test.js` (15 kasus). Di kode lama (basis + patch 2956): 15 gagal; sesudah: 15 lulus.
- Full suite: 10554 tes, 10553 lulus, 0 gagal, 1 dilewati.
- `node scripts/build.js --require-minify` exit 0, versi 2956 -> 2957. `verify-window-expose`: OK. `verify-bundle-freshness`: OK.

## Wajib manual
HAPUS `modules/shop/modals.js` (lihat HAPUS-FILE.txt). Folder backups/ tidak ikut.
