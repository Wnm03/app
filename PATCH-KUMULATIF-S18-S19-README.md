# PATCH KUMULATIF S18 + S19 (hanya file yang berubah)

Dasar: `app-main (25).zip` (tanpa patch). ZIP ini menggantikan seluruh patch sebelumnya (T1–T5j, S19-A-ringan, S19-B-sedang, S19-C-ringan); cukup timpa ke pohon app-main (25).

## Isi
- S18 T1–T5j: 30 defect Putaran 18 + Observation #1–#7 (lihat PATCH-README-S18-*.md).
- S19-A-ringan: temuan Bagian A 1, 14, 15, 16, 19, 28, 49, 89, 98.
- S19-B-sedang: temuan Bagian A 8, 13, 17, 18, 25, 30, 36, 43.
- S19-C-ringan: temuan Bagian A 21, 22, 33, 62, 63, 64, 65, 79, 86, 94 (total Bagian A selesai: 27 temuan).
- Versi build akhir 2954. Full suite: 10501 test, 10500 lulus, 0 gagal, 1 dilewati.
- (Lanjutan) S19-D dan S19-R1-ringan: lihat README-PATCH-AKUMULASI-S18-S19-E.md dan PATCH-README-S19-R1-ringan.md. Versi build akhir kini 2957.

## Wajib dilakukan manual
HAPUS `modules/shop/modals.js` (tercantum di DELETE-FILES.txt; ZIP tidak bisa membawa penghapusan, build bawaan repo juga menghapusnya). Selama file ini ada, 2 test lama gagal.

## Tidak ikut
Folder backups/ (salinan bundle lama buatan build).


## R17 — Build 2997

Menutup temuan #100 (snapshot HPP historis saat edit Order) dan #102 (validasi harga/diskon serta fail-closed repository/Etalase). Detail dan batas verifikasi: `LAPORAN-AUDIT-KELUARGA-W-R17.md` dan `PATCH-README-S19-R17.md`.


## INDEKS SESI (akumulasi lengkap sampai R20c, Build 3001)

ZIP ini satu-satunya yang perlu diterapkan di atas `app-main (25)` murni: isinya gabungan semua sesi di bawah (versi file terbaru), dan README tiap sesi tetap ada. Tidak ada sesi yang dibuang.

- S18: `PATCH-README-S18-T1.md`, `PATCH-README-S18-T2.md`, `PATCH-README-S18-T3.md`, `PATCH-README-S18-T4.md`, `PATCH-README-S18-T4b.md`, `PATCH-README-S18-T5.md`, `PATCH-README-S18-T5b.md`, `PATCH-README-S18-T5c.md`, `PATCH-README-S18-T5d.md`, `PATCH-README-S18-T5e.md`, `PATCH-README-S18-T5f.md`, `PATCH-README-S18-T5g.md`, `PATCH-README-S18-T5h.md`, `PATCH-README-S18-T5i.md`, `PATCH-README-S18-T5j.md`
- S19 non-R: `PATCH-README-S19-A-ringan.md`, `PATCH-README-S19-B-sedang.md`, `PATCH-README-S19-C-ringan.md`
- R1: `PATCH-README-S19-R1-ringan.md`
- R2: `PATCH-README-S19-R2.md`
- R3: `PATCH-README-S19-R3.md`
- R4: `PATCH-README-S19-R4.md`, `PATCH-README-S19-R4b.md`
- R5: `PATCH-README-S19-R5.md`
- R6: `LAPORAN-AUDIT-KELUARGA-W-R6.md`, `PATCH-README-S19-R6.md`
- R7: `LAPORAN-AUDIT-KELUARGA-W-R7.md`, `PATCH-README-S19-R7.md`
- R8: `LAPORAN-AUDIT-KELUARGA-W-R8.md`, `PATCH-README-S19-R8.md`
- R9: `LAPORAN-AUDIT-KELUARGA-W-R9.md`, `PATCH-README-S19-R9.md`
- R10: `LAPORAN-AUDIT-KELUARGA-W-R10.md`, `PATCH-README-S19-R10.md`
- R11: `LAPORAN-AUDIT-KELUARGA-W-R11.md`, `PATCH-README-S19-R11.md`
- R12: `LAPORAN-AUDIT-KELUARGA-W-R12.md`, `PATCH-README-S19-R12.md`
- R13: `LAPORAN-AUDIT-KELUARGA-W-R13.md`, `PATCH-README-S19-R13.md`
- R14: `LAPORAN-AUDIT-KELUARGA-W-R14.md`, `PATCH-README-S19-R14.md`
- R15: `PATCH-README-S19-R15.md`
- R16: `PATCH-MANIFEST-S19-R16.md`, `PATCH-README-S19-R16.md`
- R17: `LAPORAN-AUDIT-KELUARGA-W-R17.md`, `PATCH-MANIFEST-S19-R17.md`, `PATCH-README-S19-R17.md`
- R18: `LAPORAN-AUDIT-KELUARGA-W-R18.md`, `PATCH-MANIFEST-S19-R18.md`, `PATCH-README-S19-R18.md`
- R19: `LAPORAN-AUDIT-KELUARGA-W-R19.md`, `PATCH-MANIFEST-S19-R19.md`, `PATCH-README-S19-R19.md`
- R20: `LAPORAN-AUDIT-KELUARGA-W-R20.md`, `LAPORAN-AUDIT-KELUARGA-W-R20b.md`, `PATCH-MANIFEST-S19-R20.md`, `PATCH-README-S19-R20.md`, `PATCH-README-S19-R20b.md`, `PATCH-README-S19-R20c.md`
- R20c: `PATCH-README-S19-R20c.md` (perbaikan fixture E2E terhadap backup 28 Nov; fixture baru `e2e/dana-proyek-browser/fixture-akun.js`)

## Penerapan akhir
Ekstrak di atas folder aplikasi (pertahankan `app-main/`), lalu hapus file di `HAPUS-FILE.txt` (`modules/shop/modals.js`). Build 3001; full suite 10.728 tes, 10.727 lulus, 0 gagal, 1 dilewati.
