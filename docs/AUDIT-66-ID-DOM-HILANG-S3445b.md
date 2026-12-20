# Audit 66 "ID DOM hilang" (smoke-test dev) — S3445b

Lanjutan `docs/TRIASE-67-ID-SMOKE-TEST-S3378.md`. Baseline build 3557. Metode: tiap ID dicari di SEMUA source non-minified (HTML + JS: `id="x"`, `.id=`, `setAttribute('id',..)`), lalu tiap pembacanya dicek apakah aman-null.

## Hasil
- **66 = 58 basi + 8 lazy sah.** (`siapPulangCard` di triase lama sudah tidak dilaporkan: kini punya definisi di `index.html`.)
- **58 ID basi:** dirujuk `getElementById()` tetapi elemennya TIDAK dibuat oleh HTML statis maupun kode JS mana pun (sisa UI lama / redesign Dashboard Hub; mis. `modules-render-b.js:122` mencatat `dashAccList` dll. dihapus). Semua pembaca aman-null: satu-satunya dereference langsung (`billBannerTitle/Sub`) berada setelah `if(!banner)return;` di `checkBills()`; `dashBudget*` dijaga `if(!usedEl||!limEl||!pctEl||!bar)`; `txHitungKas` dijaga ternary; `nextPulang` dijaga `&&_np`. **Tidak ada risiko crash.**
- **8 ID lazy sah:** `renovBhSave` (modules/home/renovasi.js) dan 7 ID `servis*` (modules/asset/modals.js) — markup dibuat modul yang dimuat belakangan, jadi belum terlihat saat smoke-test membaca source halaman. Bukan bug.
- **Penyaji kendaraan lama** (`vehAlertBody`, `vehInsightFeedBody`, `vehDecisionBody`): dokumentasi modulnya menyebut sudah digantikan `vehicle-attention-presenter.js` ("file lama, tidak dihapus utk histori") → mati sengaja.

## Perubahan (S3445b)
- `modules/shared/smoke-test.js`: `KNOWN_STALE_DOM_IDS` (58) dan `KNOWN_LAZY_DOM_IDS` (8) dipisahkan dari `domMissing`. Banner merah [DEV] dan hitungan masalah kini hanya untuk ID BARU yang hilang + `data-action` putus. Daftar tetap dicetak ke `console.debug`; baris sukses menyebut jumlahnya.
- `tests/s3445b-smoke-known-stale-ids.test.js` (7 tes) menjaga daftar jujur: ID basi yang kembali punya definisi → tes gagal (harus dikeluarkan); ID lazy yang definisinya hilang → gagal; pembaca baru yang men-dereference ID basi tanpa guard → gagal; ID di luar daftar tetap dilaporkan hilang.
- Tidak ada kode produksi selain smoke-test (dev-only) yang diubah; tidak ada yang dihapus.

## Daftar ID basi per file pembaca (58 ID)
| Jml | File pembaca | ID |
|---|---|---|
| 10 | modules/shared/modules-render.js | dashAccList, dashAccTotal, nextPulang, ldrCycle, ldrNum, ldrSub, ldrUnit, ldrFill, ldrDate, dashSewaKiosReminderCard |
| 5 | budget.js | dashBudgetMiniCard, dashBudgetUsed, dashBudgetLimit, dashBudgetPct, dashBudgetBar |
| 5 | modules/finance/transaksi.js | catatanSaveBtn, catatanCancelEditBtn, txHitungKasWrap, txHitungKas, txEditServisBtn |
| 5 | modules/vehicle/servis.js | servisHistoryCard, servisActionTypeWrap, servisActionTypeHint, servisJobTypeCompact, servisPhotoThumbs |
| 4 | modules/home/refleksi-selfcare.js | refSyukurSaveBtn, refSyukurCancelEditBtn, refCatatanSaveBtn, refCatatanCancelEditBtn |
| 3 | modules/finance/tagihan-kalender.js | billBanner, billBannerTitle, billBannerSub |
| 2 | modules/shared/modules-render-b.js | gdDisconnectBtn, gsDisconnectBtn |
| 2 | modules/shared/backup-restore.js | backupBanner, lastBackupDate |
| 2 | modules/business/tukang-absensi.js | tkAddWorkerBtn, tkCancelEditWorkerBtn |
| 2 | modules/vehicle/servis-b.js | servisManualItemWrap, servisManualItemBtn |
| 1 | modules/shared/modules-calc.js | dashDanaDaruratCard |
| 1 | modules/finance/pajak-pbb-zakat.js | pbbTarifScopeHint |
| 1 | modules/asset/aset-misc.js | timelineWCard |
| 1 | modules/finance/tx-target.js | tEmergencySuggestBadge |
| 1 | modules/finance/transaksi-b.js | catatanAnakList |
| 1 | modules/shared/backup-health-presenter.js | stgTabBadgeNotif |
| 1 | modules/business/payroll-absensi.js | whPokokProrataLamaBox |
| 1 | modules/vehicle/vehicle-core.js | cnOfflineStatus |
| 1 | modules/vehicle/sparepart-servis.js | sparepartRecommendBox |
| 1 | modules/vehicle/servis-checklist.js | servisChecklistBody |
| 1 | modules/finance/financial-forecast-presenter.js | forecastGrid |
| 1 | modules/vehicle/vehicle-alert-panel.js | vehAlertBody |
| 1 | modules/vehicle/vehicle-insight-feed.js | vehInsightFeedBody |
| 1 | modules/vehicle/vehicle-decision-presenter.js | vehDecisionBody |
| 1 | modules/cross/cross-dashboard-card.js | crossDashGrid |
| 1 | modules/dashboard-hub/dashboard-hub.js | dashHubOwnershipSummaryList |
| 1 | modules/dashboard-hub/dashboard-hub-settings.js | page-dashboard |
| 1 | modules/asset/investasi-list-view.js | investmentAssetLinkAction |

## Batasan
- "Basi" dibuktikan dari source + crawl S3378 (0 dari 67 muncul di DOM pada seed 1.324 transaksi); ID yang muncul hanya pada kondisi data tertentu bisa lolos dari crawl itu.
- Pembersihan pembaca mati (hapus kode) sengaja TIDAK dikerjakan di sini: rekomendasi S3378 tetap berlaku (per kelompok, bersama tes yang menyebut id/fungsinya; kelompok `servis*` paling akhir).
