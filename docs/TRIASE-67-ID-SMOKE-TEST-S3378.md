# Triase 67 "ID dirujuk getElementById() tapi tidak ada di HTML" (smoke-test dev) - S3378

Status: **hanya baca; tidak ada kode diubah.** Sumber daftar: console `[smoke-test]` saat dev-mode (localhost), akun baru, baseline sama seperti sebelum S3378 (67 sebelum dan sesudah; tidak ada yang baru dari S3378).

## Kesimpulan
1. **Tidak ada risiko crash yang ditemukan.** Dari 67 ID, hanya 2 diakses langsung tanpa guard di baris yang sama (`billBannerTitle`, `billBannerSub`, `modules/finance/tagihan-kalender.js:1595-1596`), tetapi fungsinya (`checkBills`) sudah keluar lebih dulu lewat `if(!banner)return;` karena `#billBanner` tidak ada di HTML mana pun -> **seluruh badan `checkBills` adalah kode mati** (banner jatuh tempo tidak pernah tampil lewat jalur ini).
2. **`page-dashboard`** adalah id halaman legacy (sekarang `page-dashboard-hub`); `dashboard-hub-settings.js:34` memakai optional chaining, kode lain menangani keduanya. Aman, referensi basi.
3. **Bukti dinamis:** crawl 6 halaman + semua tab dan sub-tab (data seed 1324 transaksi, 390 px): **0 dari 67 ID pernah muncul di DOM.** Jadi bukan sekadar elemen lazy-render yang belum dibuka; kemungkinan terbesar adalah UI lama yang HTML-nya sudah dihapus sementara JS pembacanya tertinggal (mis. blok `renderLDR` yang komentarnya "moved to modules-render.js", kartu `dashBudget*`, `dashAcc*`).
4. **Batasan:** (a) ID yang muncul hanya pada kondisi data tertentu (mis. kartu muncul bila ada tagihan jatuh tempo) bisa lolos dari crawl satu seed; (b) deteksi "diakses tanpa guard" hanya mencocokkan `getElementById('x').` langsung, bukan `const el=...; el.foo` di baris lain; (c) pola definisi ID di smoke-test hanya `id="x"` dan `.id='x'`, jadi ID yang dibuat dengan `setAttribute('id',..)`/konkatenasi dinamis tampak "hilang".

## Rekomendasi
- **Jangan hapus massal.** Tiap kelompok = sesi kecil: buktikan elemennya benar-benar tidak dibuat (cek penulis dinamis + tes yang menyebut id/fungsinya), hapus pembaca mati, perbarui tes yang mencocokkan string, jalankan tes penuh.
- Mulai dari kelompok dengan nilai bersih-bersih tertinggi dan risiko terendah: `checkBills` (tagihan-kalender.js, kode mati terbukti), lalu kelompok `ldr*`/`dashAcc*` (modules-render.js), lalu `dashBudget*` (budget.js).
- Kelompok servis (`servis*`, 13 ID di servis.js/servis-b.js/servis-checklist.js) = jalur data servis: kerjakan paling akhir dan hanya bersama pemecahan cluster vehicle (usulan #5).
- Alternatif murah: perbaiki smoke-test agar mengenali `setAttribute('id',..)`; kalau jumlahnya turun drastis berarti sebagian besar "hilang" hanyalah deteksi.

## Daftar per file sumber pembaca (67 ID)

| Jumlah | File pembaca | ID |
|---|---|---|
| 12 | modules/vehicle/servis.js | servisHistoryCard, servisPartQtyWrap, servisCatalogPartQtyWrap, servisCatalogRecoWrap, servisCatalogRecoList, servisActionTypeWrap, servisActionTypeHint, servisJobTypeCompact, servisItemSuggestBox, servisCatalogPartialWrap, servisCatalogPartialList, servisPhotoThumbs |
| 9 | modules/shared/modules-render.js | dashAccList, dashAccTotal, ldrCycle, ldrNum, ldrSub, ldrUnit, ldrFill, ldrDate, dashSewaKiosReminderCard |
| 5 | budget.js | dashBudgetMiniCard, dashBudgetUsed, dashBudgetLimit, dashBudgetPct, dashBudgetBar |
| 4 | modules/finance/transaksi.js | catatanSaveBtn, catatanCancelEditBtn, txHitungKasWrap, txEditServisBtn |
| 4 | modules/home/refleksi-selfcare.js | refSyukurSaveBtn, refSyukurCancelEditBtn, refCatatanSaveBtn, refCatatanCancelEditBtn |
| 3 | modules/finance/tagihan-kalender.js | billBanner, billBannerTitle, billBannerSub |
| 2 | modules/business/tukang-absensi.js | tkAddWorkerBtn, tkCancelEditWorkerBtn |
| 2 | modules/shared/backup-restore.js | backupBanner, lastBackupDate |
| 2 | modules/shared/modules-render-b.js | gdDisconnectBtn, gsDisconnectBtn |
| 2 | modules/vehicle/servis-b.js | servisManualItemWrap, servisManualItemBtn |
| 1 | e2e/s3184-perlakuan-dana.js, modules/finance/renov-modal-ui.js, modules/home/renovasi.js | renovBhSave |
| 1 | modules/asset/aset-misc.js | timelineWCard |
| 1 | modules/asset/investasi-list-view.js | investmentAssetLinkAction |
| 1 | modules/business/payroll-absensi.js | whPokokProrataLamaBox |
| 1 | modules/cross/cross-dashboard-card.js | crossDashGrid |
| 1 | modules/dashboard-hub/dashboard-hub-settings.js | page-dashboard |
| 1 | modules/dashboard-hub/dashboard-hub.js | dashHubOwnershipSummaryList |
| 1 | modules/finance/financial-forecast-presenter.js | forecastGrid |
| 1 | modules/finance/pajak-pbb-zakat.js | pbbTarifScopeHint |
| 1 | modules/finance/transaksi-b.js | catatanAnakList |
| 1 | modules/finance/transaksi-b.js, modules/finance/transaksi.js | txHitungKas |
| 1 | modules/finance/transaksi-b.js, modules/shared/modules-render.js | nextPulang |
| 1 | modules/finance/tx-target.js | tEmergencySuggestBadge |
| 1 | modules/shared/backup-health-presenter.js | stgTabBadgeNotif |
| 1 | modules/shared/modules-calc.js | dashDanaDaruratCard |
| 1 | modules/shop/cobek-order.js | siapPulangCard |
| 1 | modules/vehicle/servis-checklist.js | servisChecklistBody |
| 1 | modules/vehicle/sparepart-servis.js | sparepartRecommendBox |
| 1 | modules/vehicle/vehicle-alert-panel.js | vehAlertBody |
| 1 | modules/vehicle/vehicle-core.js | cnOfflineStatus |
| 1 | modules/vehicle/vehicle-decision-presenter.js | vehDecisionBody |
| 1 | modules/vehicle/vehicle-insight-feed.js | vehInsightFeedBody |
