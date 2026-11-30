# PATCH KUMULATIF — S18 + S19 + R20/R20b/R20c + Pembanding Harga Kulak (Build 3009)

Dasar: `app-main (25).zip`. Ekstrak di atas folder aplikasi (pertahankan `app-main/`), lalu HAPUS `modules/shop/modals.js` (lihat `HAPUS-FILE.txt`).

Sumber: 5 patch (BUILD3000-6, R20b 3001, R20c 3001, R20c 3003, Pembanding Harga 3008), digabung 3 arah terhadap app-main (25) karena patch 3003/3008 dibuat tanpa perubahan S18/S19.
Bundle dibangun ulang -> Build 3009.

Penyesuaian manual: gabungan PO (R8 #104 + quote) di `business-flow-presenter-inventory.js`; `run-full-test.js` (konkurensi + stdio file); filter `hitungKas===false` di `modules-calc.js` dipulihkan; `e2e/s2917` digabung; mock ledger di `tests/purchase-compare-ui-and-po.test.js`; `AUDIT_MATRIX.md` + `s2715` memakai angka patch pertama; `backup-restore.js` dipadatkan ke 1600 baris.
Versi lama yang tertimpa ada di `ARSIP-VERSI-SEBELUMNYA/` (di luar app-main).

Verifikasi: full test 10.759 tes, 10.758 lulus, 0 gagal, 1 dilewati; verify-bundle segar. Belum dijalankan: lint seluruh repo, E2E browser.
