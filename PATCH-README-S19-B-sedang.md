# PATCH-README-S19-B-sedang — Audit Bagian A, batch temuan sedang

Dasar: `app-main (25).zip` + patch S18 T1 .. T5j + S19-A-ringan (urut).

## Temuan selesai (8)
8, 13, 17, 18, 25, 30, 36, 43. (Temuan 37 sengaja belum: lokasi `checkAll()` di dasbor tidak jelas dari audit; perlu dibaca dulu.)

## File source diubah (9)
- modules/asset/investasi.js — #17 portfolioSummary: totalCost diskalakan porsi SELF; #18 assetAllocation: penyebut = nilai porsi SELF
- modules/finance/dana-titipan-aggregation-api.js — #25 transaksi ber-`titipanReturnId` tidak masuk usedMap/talanganMap dan baris ledger "transaction" (pengembalian mode "keluar" tak lagi terhitung dua kali)
- modules/finance/tx-transfer.js — #8 saveTransfer menolak tanggal kosong dan tidak wajar (isTxDateImplausible)
- modules/finance/titipan-expense-ui.js — #30 _readAmount memakai parseAmtStrict ('1500,50' = 1500,5; teks sembarang = NaN, ditolak validasi)
- modules/finance/worthit.js — #13 `WorthIt._ddSaved(dd)`: Dana Darurat tertaut akun memakai saldo akun; `saved` undefined tidak lagi jadi NaN
- modules/asset/aset.js — #36 Aset.delete: guard stale-state, snapshot aset+utang, rollback + toast bila save() gagal
- modules/vehicle/vehicle-core.js — #43 pengingat zakat penghasilan hanya menghitung pemasukan pribadi (tanpa "Catatan saja" dan aliran klien)

## Test
Baru: tests/s19-sedang-a.test.js (10 kasus). Di basis tanpa patch ini: 8 gagal, 2 lulus (kontrol); sesudah: 10 lulus.

## Hasil build
`node scripts/build.js --require-minify` exit 0, versi 2952 -> 2953; stempel versi, docs/FILE-MAP.md, docs/COVERAGE-PER-MODULE.md, FILE-HASHES-SHA256.txt ikut diperbarui.
Full suite (dasar + S18 + S19-A + S19-B): 10482 test, 10481 lulus, 0 gagal, 1 dilewati. verify-window-expose: OK.

## Catatan batasan
- #43 hanya memperbaiki saringan pemasukan; bagian utang (`FI.totalDebt()`) dari saran audit tidak diubah.
- #17: yield tertimbang (`holdingYieldPct`) tetap berbobot biaya penuh; tidak diubah.
