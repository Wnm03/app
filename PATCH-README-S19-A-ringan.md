# PATCH-README-S19-A-ringan — Audit Bagian A, batch temuan ringan

Dasar: `app-main (25).zip` + patch S18 T1 .. T5j (urut).

## Temuan selesai (9)
1, 14, 15, 16, 19, 28, 49, 89, 98 (nomor Bagian A, audit domain uang).

## File source diubah (9)
- modules/finance/transaksi.js — #1 openCatatan(edit): guard `catatanSaveBtn`/`catatanCancelEditBtn` (tidak ada di modal; sebelumnya TypeError, modal tak terbuka)
- modules/shared/modules-calc.js — #14 Pensiun.avgSurplus menyaring `hitungKas===false`; #15 `rekoPersen` 0 dihormati (kosong/NaN tetap 20)
- modules/finance/finance-intelligence.js — #16 incomeVsExpense menyaring `hitungKas===false` (txCount tetap)
- modules/finance/debt-optimizer-api.js — #19 `_overview` memakai `sisaTenor > 0` (sama dengan DSR)
- modules/finance/titipan-reconcile.js — #28 checkPendingOwnerReview membaca `date/amount/note`
- modules/asset/aset-owners.js — #49 hapus `+` ganda (panel Rebalance: mode Manual hidup lagi, tidak ada NaN/0 nyasar)
- pajak-aset-ui-wrappers.js — #89 isNoSpendDay mengabaikan "Catatan saja" dan aliran klien; tanggal dibandingkan `slice(0,10)`
- modules/business/tukang-absensi.js — #98 ambang lembur hanya 0<x<=24 (selain itu default 7); addWorker menolak jam kerja normal di luar 1–24

## Test
Baru: tests/s19-ringan-a.test.js (11 kasus). Sebelum patch 10 dari 11 gagal (kasus kontrol `rekoPersen` kosong lulus); sesudah semua lulus.
Diubah SENGAJA (kontrak lama mengunci perilaku yang dilaporkan sebagai bug):
- tests/s2338-financial-projection-single-pass.test.js — avgSurplus: hasil 500 -> 350 (transaksi "Catatan saja" tak lagi dihitung; temuan 14)
- tests/titipan-reconcile.test.js — fixture memakai `date/amount/note` (field transaksi sebenarnya); temuan 28

## Hasil build
`node scripts/build.js --require-minify` exit 0, versi 2951 -> 2952. Ikut berubah: bundle a/b, index.html, app_production.html, sw.js, chat-action-handlers.js, modules/shared/{modals,modules-calc,modules-render,features-helpers-global-security}.js (stempel versi), docs/FILE-MAP.md, docs/COVERAGE-PER-MODULE.md, FILE-HASHES-SHA256.txt (refresh-file-hashes.py --write).
Full suite (dasar + S18 + patch ini): 10472 test, 10471 lulus, 0 gagal, 1 dilewati. verify-window-expose: OK.

## Tidak ada di ZIP (sengaja)
Penghapusan modules/shop/modals.js (sudah dihapus build di pohon kerja; ZIP tak bisa membawa penghapusan), folder backups/.

## Belum dikerjakan
Semua temuan Bagian A lain (sedang/berat/perlu keputusan) — lihat STATUS-AUDIT-KELUARGA-W.md.
