# PATCH S2923 — Ambang segmen BBM ganjil & toleransi liter-vs-biaya bisa diatur di Pengaturan (build 3078 → 3079), AKUMULASI S2918 + S2919 + S2920 + S2921 + S2922 + S2923

Terapkan di atas baseline `app-main.zip` build 3073 (timpa file dengan nama sama). KUMULATIF: memuat seluruh isi S2918–S2922; tidak perlu patch terpisah. Hanya file yang berubah/baru dibanding baseline 3073.

## 1. Dua field persisten baru (D.profile, ikut backup/restore otomatis)
| Field | Default | Rentang | Dipakai oleh |
|---|---|---|---|
| `D.profile.fuelSegDeviationPct` | 30 | 5–90 | segmen ganjil: `checkFuelSegmentAnomaly` (peringatan saat simpan), `_fuelSuspectsFromNorm` → `listFuelSuspectSegments`, `analyzeFuelLogChangeImpact` (edit/hapus), tinjauan segmen |
| `D.profile.fuelLiterCostTolerancePct` | 10 | 1–50 | `checkFuelLiterCostMismatch` (dialog "Liter tidak cocok dengan biaya") |

Getter/setter di `modules/finance/tx-bbm.js`: `getFuelSegDeviationPct()/setFuelSegDeviationPct()/getFuelSegDeviation()` dan `getFuelLiterCostTolerancePct()/setFuelLiterCostTolerancePct()/getFuelLiterCostTolerance()` (pola sama dgn `aiVehicleFuelDropThresholdPct`). Nilai kosong / bukan angka / di luar rentang → default (30 / 10). Aman dipanggil tanpa `D.profile`. Konstanta lama `FUEL_SEG_DEVIATION` (0.30) dan `FUEL_LITER_COST_TOLERANCE` (0.10) tetap ada sebagai nilai DEFAULT; hasil `30/100` dan `10/100` identik persis, jadi pengguna yang tidak mengubah apa pun tidak melihat perubahan perilaku. `FUEL_SEG_MIN_SAMPLES` (5) tetap hardcode (syarat data cukup, bukan sensitivitas).

## 2. Hook di Pengaturan
Dua input baru di kartu **Pengaturan → 🤖 AI Asisten** (setelah "Ambang Turun Efisiensi BBM"): `sFuelSegDeviation` ("Ambang Segmen BBM Ganjil (%)") dan `sFuelLiterCostTol` ("Toleransi Liter vs Biaya BBM (%)"). Pakai `data-oninput="autoSaveProfile"` (tanpa inline handler, patuh CSP). Simpan: `autoSaveProfile()` (profil-pengaturan.js); isi ulang saat buka Pengaturan: `renderSettings()` (modules-render-b.js). index.html → app_production.html cermin otomatis lewat build.

## File
Kode: modules/finance/tx-bbm.js, modules/shared/profil-pengaturan.js, modules/shared/modules-render-b.js, index.html (+ file S2918–S2922).
Tes: tests/s2923-fuel-thresholds-settings.test.js (BARU, 7 tes).
Hasil build 3079: bundle a/b, index.html, app_production.html, sw.js, FILE-HASHES-SHA256.txt, chat-action-handlers.js, modules/shared/{modals,modules-render,modules-calc,features-helpers-global-security}.js, docs/*.

## Verifikasi
`node --test tests/*.test.js`: 10.944 tes, 0 gagal setelah `scripts/refresh-file-hashes.py --write` (hash modules-render-b.js & profil-pengaturan.js memang harus diperbarui). Build lolos `--require-minify` dan cek sintaks bundle.

## Batas
- Mengubah ambang tidak menulis ulang data lama; segmen berpenanda `confirmed-ok`/`missed-fill` tetap dihormati. Ambang hanya menentukan segmen mana yang dianggap ganjil saat dinilai.
- Mengubah ambang tidak mereset sesi "sekali per sesi" (tawaran tinjau segmen); berlaku di penilaian berikutnya.
- Toleransi "geser desimal" (saran 47 vs 4,7, ±5%) tetap tetap, bukan bagian pengaturan ini.
- Belum diuji di browser/HP nyata (tes vm otomatis + kontrak HTML).
