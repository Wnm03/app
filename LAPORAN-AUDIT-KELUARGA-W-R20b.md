# Laporan Audit Keluarga W — R20b (Build 3001)

Tanggal: 30 November 2026. Basis: R20 Build 3000 + backup asli `backup-keluarga-W-2026-11-29.json` (dibaca dari env; tidak disalin ke repo/patch/laporan).

## 1. T10 — `backupCreatedAt` (diverifikasi pada backup asli)

- Backup asli: penuh (transactions/accounts/products/vehicles semuanya array), memuat `backupCreatedAt`, checksum SHA-256 dihitung **termasuk** field itu (hash cocok pada berkas asli, tidak cocok bila field dibuang manual).
- Kode R20: `isPartialBackupPayload(file)` = `false`, `verifyBackupPayload(file)` = `ok`. Restore round-trip di browser (sesi-e bagian A/B) berhasil; ekspor ulang bersih dari penanda.
- Risiko sisa: ekspor kustom lama (sebelum ada `backupScope`) yang kebetulan memuat keempat koleksi inti tetap dianggap penuh. Ekspor kustom baru selalu membawa `backupScope.partial` sehingga ditolak.

## 2. I8 (s2916) — lunas manual utang bagi hasil

- Bukan regresi: guard tidak pernah ada di kode; E2E I8 berasal dari patch S2916 yang menurut temuan 34 tidak ikut ZIP.
- Dampak nyata tanpa guard: utang bagi hasil ditandai lunas sebelum `pencairanFinal` hilang dari kartu Dana Titipan (hak tertahan) padahal dana masih di rekening proyek.
- Perbaikan: `Debt._saveInner()` menolak transisi belum→lunas untuk utang `renovBagiProjectId` bila proyek belum `pencairanFinal` (toast "belum dicairkan"). Membuka kembali tetap boleh; proyek yatim tidak diblokir; Pencairan Final tetap menandai lunas lewat jalurnya sendiri.
- Tes: `tests/r20-i8-lunas-manual-bagi-hasil.test.js` (4); s2916 10/10 pada backup asli.
- Kebijakan ini mengikuti maksud I8; bila pemilik memutuskan lain, cabut blok `R20 T11 (I8)` di `modules/finance/piutang-utang.js`.

## 3. T12 — triase E2E lama (backup 2026-11-29, pohon R20)

Dugaan "ID tidak cocok" **tidak terbukti**: ID pemilik/proyek hardcoded (1794734731912, 1794663148350, acc_bri, acc_cash) semuanya ada di backup. Penyebabnya **drift data**:

| Skrip | Penyebab terverifikasi | Jenis |
|---|---|---|
| sesi-e | "Saldo tagihan" berstatus SELF di backup ini; `masterCategoryId` ditambah migrasi saat restore | fixture (DIPERBAIKI, 47/47) |
| s2916 I8 | guard tidak ada | temuan nyata (DIPERBAIKI) |
| s2845, s2853 (detail potong porsi) | acc_bri berpemilik 100% SELF; skrip mengasumsikan BRI memuat porsi "home in" | fixture usang |
| s2850, s2851 | proyek 1794663148350 kini `dana=klien` + `pencairanFinal`; skrip mengasumsikan proyek non-klien (talangan). Aplikasi benar: proyek klien tidak menawarkan "ditalangi". s2851 juga gagal prasyarat modul Renovasi lazy | fixture usang + harness |
| s2896, s2902, s2903 | skrip mengasumsikan sebelum laba diakui / belum final; backup sudah `pencairanFinal` | fixture usang |
| s2854, s2917 | belum ditelusuri tuntas (s2854: 1 aksi chat gagal; s2917: harness `undefined.id`) | belum ditriase |

Perbaikan lanjutan yang disarankan: helper harness yang "memundurkan" proyek ke keadaan pra-pencairan dan memakai proyek non-klien sintetis di dalam halaman, tanpa menyentuh data pribadi.

## Batas klaim

Bukan klaim 0-gap. Full-repo ESLint/verify-release-ready belum dijalankan penuh.
