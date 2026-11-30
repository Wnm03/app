# PATCH-README-S19-C-ringan — Audit Bagian A, batch temuan ringan kedua

Dasar: `app-main (25).zip` + patch S18 T1 .. T5j + S19-A-ringan + S19-B-sedang (urut).

## Temuan selesai (10)
21, 22, 33, 62, 63, 64, 65, 79, 86, 94.

## File source diubah (14)
- modules/finance/filter-laporan.js — #21 `hasActive` ikut memeriksa `proyek`, `sumber`, `serviceCategory`, `serviceComponent` (panel filter tersimpan terbuka otomatis)
- modules/finance/tx-renov.js — #22 `escapeHtml` dibuang dari 2 pesan toast Renovasi (toast memakai textContent; "&" tidak lagi tampil `&amp;`)
- modules/finance/titipan-sync.js — #33 `reconcileAccounts`: saldo non-finite tidak membuat nilai utang NaN (baris yang ada dibiarkan, baris baru tidak dibuat); saldo negatif jadi nilai 0 + lunas
- modules/asset/aset-emas-impor.js — #62 `GoldZakat` satu populasi (`_goldPopulasi`): hanya SELF, bukan `_migratedToInvestmentId`, bukan `investmentId`; dipakai untuk gram dan nilai
- modules/asset/aset-keluarga.js — #63 `carNotes`: aset kendaraan disaring SELF, nilai pakai `selfOwnedValue`
- modules/asset/property-management-api.js — #63 `_properti` menyaring SELF
- modules/asset/asset-portfolio-api.js — #64 `allocationBreakdown`: penyebut persen = jumlah kategori positif; kas negatif pct 0 dengan penanda `negatif:true`; `assetCount` ikut menyaring migrasi/tertaut Holding
- modules/asset/investasi.js — #65 `holdingYieldPct` null untuk umur < 365 hari (CAGR tidak lagi ribuan persen)
- modules/asset/investasi-list-view.js — #65 teks "belum bisa dihitung" menyebut syarat umur minimal 1 tahun
- modules/asset/invest-ai-widget.js — #65 `_checkDanaDarurat` melewati rekomendasi bila `saved` non-finite
- modules/self-reward/self-reward-engine.js — #79 `getSettings` menjepit persen ke 100 dan hari tenggang ke 365
- modules/self-reward/self-reward-view.js — #79 koma desimal ("2,5") terbaca 2,5
- modules/shared/modules-render.js — #86 `renderBillItemHtml`: bar cicilan hanya bila `sisaTenor` angka hingga; `sudah` dijepit 0..tenor, `pct` 0..100
- modules/home/renovasi.js — #94 `saveItem` dan impor CSV membulatkan harga (`Math.round`)

## Test
Baru: tests/s19-ringan-b.test.js (19 kasus). Di basis tanpa patch ini: 14 gagal, 5 lulus (kontrol); sesudah: 19 lulus.

## Hasil build
`node scripts/build.js --require-minify` exit 0, versi 2953 -> 2954; stempel versi, docs/FILE-MAP.md, docs/COVERAGE-PER-MODULE.md, FILE-HASHES-SHA256.txt ikut diperbarui.
Full suite (dasar + S18 + S19-A + S19-B + S19-C): 10501 test, 10500 lulus, 0 gagal, 1 dilewati. verify-window-expose: OK.

## Catatan batasan
- #62 gram dan nilai memakai populasi yang sama, tetapi emas tanpa data kadar/berat tetap ikut nilai (bukan nisab) seperti sebelumnya; rasio itu tidak diubah.
- #63 `PropertyManagementAPI` hanya disaring SELF; nilai properti tidak diskalakan porsi (PBB dihitung atas nilai penuh objek pajak).
- #65 `InvestAI._checkDiversifikasi` / `_checkVsPreset` masih memakai `a.nilai` penuh (keluarga temuan 44, belum dikerjakan); `_checkDanaDarurat` sebenarnya sudah tidak menulis NaN (NaN < 100 false), guard ditambahkan hanya sebagai pengaman.
- #64 label kas negatif di presenter (temuan 59) belum diubah; API kini menyediakan `negatif:true`.
