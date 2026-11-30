# Patch S19 R5 — Build 2963

## Temuan selesai
- #34: tidak ditemukan produsen `akunTitipanLive`, `akunTitipanTotal`, atau `akunTitipanDebtTotal`; seluruh pemakai health-check dan E2E yang mengandalkan field tersebut dihapus. Tidak membuat produsen baru.
- #48: tautan aset otomatis kendaraan dipulihkan bila aset otomatis lama masih ada; nilai awal harus finite, > 0, dan maksimal Rp999 miliar. Toast membedakan tautan yang dipulihkan.
- #52: `zakatableAssets()` mengecualikan aset yang sudah pindah/tertaut ke Holding; PBB hanya menghitung properti SELF. NJOPTKP tidak diubah.
- #103: omzet tetap ditampilkan termasuk ongkir; margin dan komposisi modal dihitung dari omzet tanpa ongkir.
- #105: `receiveGoods` menulis metadata ledger (`source`, `refType`, `refId`, `idempotencyKey`) dan memberi peringatan duplikasi/gagal; tidak membuat transaksi pengeluaran otomatis.

## File utama
- `data-health-check.js`, `e2e/s2916-invarian-lintas-fitur.js`, `e2e/s2917-catat-pengembalian-browser.js`
- `modules/vehicle/vehicle-core.js`, `modules/asset/aset-reports.js`
- `modules/shop/cobek-order.js`, `modules/shop/business-flow-presenter.js`, `index.html`
- `tests/s19-r5-owner-decisions.test.js`, `tests/vehicle-asset-auto-create-opsiA.test.js`

## Bukti tes
- Tes perilaku R5: 4 skenario utama lulus; tes #34 `[baca-sumber]`.
- Tes R5 baru dijalankan di pohon bersih (basis + R4): 7 gagal; di pohon perbaikan seluruhnya lulus.
- `business-flow-presenter.js`: 1.599 baris; di bawah batas 1.600.

## Pipeline
- Build: `s2854-chat-aksi-bayar-lunasi-titipan-renov-stok-2963`.
- Full suite pasca-build: 10.596 total, 10.595 lulus, 0 gagal, 1 dilewati.
- `verify-window-expose`: PASS.
- `verify-bundle-freshness`: PASS.
