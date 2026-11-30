# Laporan pengerjaan audit Keluarga W — R13 (temuan #88 + #95)

**Basis:** `app-main (25).zip` + patch akumulasi R4 sampai R12.  
**Build akhir:** `s2854-chat-aksi-bayar-lunasi-titipan-renov-stok-2988`.  
**Status batch:** parser nominal rupiah dan parser kuantitas disatukan pada satu kontrak; parser transaksi tetap ketat; impor Renovasi menampilkan nilai sumber dan hasil parse sebelum konfirmasi. Ini bukan klaim bahwa seluruh audit aplikasi sudah 0-gap.

## 1. Temuan #88 — parser nominal berbeda semantik

Audit sebelumnya menguji `parsePzNum`, `parseMoneyID`, `parseDecStr`, `normalizeOcrNumber`, dan `parseAmtStrict`. Nilai yang sama dibaca berbeda, termasuk `0.500`, `12.5`, `1500,50`, `-25.000`, dan `Rp 12.500`. Parser kuantitas juga pernah dipakai untuk nominal sehingga `Rp 12.500` menjadi 12,5.

### Keputusan parser R13

**Nominal rupiah** menggunakan `parseIdNumber` sebagai parser kanonis:

| Input | Hasil |
|---|---:|
| `1.500` | 1.500 |
| `1,500` | 1,5 |
| `0.500` | 0,5 |
| `12.5` | 12,5 |
| `1500,50` | 1.500,5 |
| `-25.000` | -25.000 |
| `Rp 12.500` | 12.500 |
| `0.500.000` | 500.000 |

**Kuantitas/tarif** menggunakan `parseQuantityID`: satu titik/koma adalah desimal; kelompok ribuan berulang tetap dikenali; prefix uang `Rp/IDR` ditolak. Contoh `1.500` untuk kuantitas menjadi 1,5, bukan 1.500.

Wrapper lama tetap tersedia agar pemanggil tidak perlu diganti sekaligus:
- `parseMoneyID` mendelegasikan ke parser nominal kanonis.
- `parsePzNum` memakai parser nominal lalu membulatkan ke rupiah utuh, sesuai kontrak tampilan/pengaturan zakat.
- `parseDecimalID` dan `parseDecStr` mendelegasikan ke parser kuantitas.
- `normalizeOcrNumber` memakai parser nominal kanonis; fallback mandiri dipertahankan untuk halaman/harness lama yang memuat wrapper tanpa `kalkulator-input.js`.
- `parseAmtStrict` tetap khusus nominal transaksi: format Indonesia dan ekspresi aritmetika didukung, tetapi `1e3`, teks bebas, serta akhiran impor `rb/jt` tetap ditolak. Ini mempertahankan kontrak ketat S2821.

## 2. Temuan #95 — `_renovParsePrice` salah membaca angka

`modules/home/renovasi.js` sebelumnya membuang huruf dan menebak separator secara lokal, sehingga `0.125` menjadi 125, `1e3` menjadi 13, dan `1.5jt` menjadi 1,5.

### Perbaikan

- `_renovParsePrice` sekarang menggunakan `parseMoneyID` / `parseIdNumber`, bukan parser lokal.
- `0.125` tetap desimal 0,125; `1e3` ditolak; `1.5jt` menjadi 1.500.000; `1.500.000` menjadi 1.500.000; `1.500,50` menjadi 1.500,5.
- Preview impor CSV dan Excel sekarang menampilkan contoh **input mentah → hasil nominal yang akan disimpan** (maksimal delapan baris). Nilai preview hanya disimpan sebagai metadata sementara hasil parse, bukan sebagai properti item proyek.
- Harga item tetap dibulatkan ke rupiah utuh saat impor, mengikuti guard #94 yang sudah ada. Jika hasil parse kurang dari atau sama dengan nol atau tidak valid, baris tidak diimpor.

## 3. Tes perilaku dan bukti source lama

File tes baru: `tests/s19-r12-parser-unification.test.js` (**7/7 PASS**).

Kasus yang diuji:
- Tabel semantik nominal lintas `parseMoneyID`, `parseAmtStrict`, `normalizeOcrNumber`, dan `parsePzNum`.
- Penolakan notasi ilmiah, teks bebas, dan token nominal rusak.
- Tabel kuantitas, termasuk desimal dan penolakan prefix `Rp`.
- Ekspresi kalkulator `0.125*8` dan `1.500+500`.
- Renovasi CSV/Excel untuk `0.125`, `1e3`, `1.5jt`, dan format rupiah Indonesia.
- Preview CSV memperlihatkan nilai mentah dan hasil yang akan disimpan.
- Parser Excel menyimpan contoh nilai mentah hanya di objek preview, bukan di data item.

**Bukti regresi:** 7 tes baru dijalankan pada source R12 sebelum perbaikan dan menghasilkan **7 FAIL dari 7**; pada source R13 menghasilkan **7 PASS dari 7**.

Tes gabungan parser, OCR, Renovasi, S2821, dan regresi parser lama: **86/86 PASS**.

## 4. Pipeline build dan full test

- Build: **PASS**, `s2854-chat-aksi-bayar-lunasi-titipan-renov-stok-2988`.
- Sintaks kedua bundle: **PASS**.
- Full suite: **10.668 total, 10.667 lulus, 0 gagal, 1 dilewati, 0 cancelled**.
- Full test: **32/32 shard PASS**, 1.680 file tes; checkpoint diverifikasi terhadap manifest dan hash file tes.
- `verify-window-expose`: **PASS**, 86 modul yang dipakai lewat `data-action` sudah diekspos.
- `verify-bundle-freshness`: **PASS**, bundle A/B segar.
- `refresh-file-hashes.py --check`: **52 entri valid, 0 basi, 0 hilang**.
- ESLint pada tiga source yang disentuh: **PASS**.
- `verify-source-size.js --strict`: **PASS**; tiga file lama tetap di atas ambang dan tercatat sebagai warning: `modules/vehicle/servis.js` (2.071), `modules/shared/features-helpers-global-security.js` (1.750), `build.js` (1.621).
- Build tetap memberi warning bahwa angka Coverage Baseline `docs/AUDIT_MATRIX.md` usang; tidak diubah karena di luar scope #88/#95.

## 5. File sumber dan tes yang berubah pada R13

- `modules/shared/kalkulator-input.js`
- `pajak-aset-ui-wrappers.js`
- `modules/home/renovasi.js`
- `tests/s19-r12-parser-unification.test.js` (baru)
- File hasil build, sinkronisasi versi, hash, `FILE-MAP.md`, dan `COVERAGE-PER-MODULE.md`.

## 6. Batas dan temuan yang tetap terbuka

- Parser impor Shop R4 (`parseIdNumber(..., {money:true})`) tetap mempertahankan kompatibilitas khusus impor yang sudah diuji; perubahan R13 menyatukan parser wrapper nominal/kuantitas dan jalur Renovasi, bukan mengubah interpretasi semua format file impor Shop. Format ambigu perlu tetap terlihat pada preview impor.
- `parseAmtStrict` tidak menerima akhiran `rb/jt`; akhiran tersebut hanya didukung parser nominal impor seperti Renovasi.
- #99 + #101 — sinkronisasi status lunas piutang Shop dan transaksi tertaut masih terbuka.
- #3, #7, #24, #27, #54 — tes regresi belum dibuat.
- E2E browser/Playwright dan uji UI manual belum dilakukan. `verify-release-ready.js` belum dijalankan pada batch ini.
- #55 tetap ditunda sesuai keputusan pemilik; #23, #2, #66b, NJOPTKP, dan S18-SHOP-01 tetap tidak diubah.

## 7. Integritas patch akumulasi

Patch R13 dihitung sebagai delta kumulatif terhadap basis asli `app-main (25).zip`, meneruskan R4–R12. File sementara, `backups/`, `.test-checkpoints/`, `node_modules/`, `.git/`, dan file log tidak disertakan. Penghapusan tetap mengikuti `HAPUS-FILE.txt` yang telah ada. Manifest SHA-256 dibuat untuk setiap file payload.

### Rincian paket R13

- 129 file berubah, 98 file baru, 1 file dihapus (`modules/shop/modals.js`).
- 227 file payload + 1 manifest SHA-256 = 228 entri ZIP.
- Semua 227 hash payload terverifikasi.
- Root ZIP konsisten `app-main/`.
- Rekonstruksi patch di atas basis asli menghasilkan **0 perbedaan** terhadap working tree R13.
- Ukuran ZIP: 2.995.550 byte.
