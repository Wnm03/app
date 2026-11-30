# PATCH S19 R20c — Build 3001 (akumulasi R20 + R20b + perbaikan fixture E2E)

Hanya file yang berbeda dari `app-main_25`. Tidak ada perubahan kode aplikasi di R20c; hanya skrip E2E dan hash.

## Perbaikan fixture E2E (backup 28 Nov 2026)
Penyebab kegagalan ada di data fixture, bukan di aplikasi:
- Porsi "home in" kini ada di rekening `acc_homein_148350`; BRI 100% SELF. Peran "rekening berporsi" diturunkan dari backup (`e2e/dana-proyek-browser/fixture-akun.js`, `adapt`), tagihan RAB wallpanel dipindah ke rekening itu. Dipakai s2845, s2850, s2851.
- Proyek wallpanel diklasifikasi `klien` pada 20 Nov; s2850/s2851 menguji proyek non-klien (talangan) -> `proyekNonKlien` mengembalikan ke belum-diklasifikasi hanya di fixture.
- s2854: ada >1 piutang "istri" belum lunas; aplikasi memang menolak nama ambigu (S2853) -> `piutangTunggal` menyisakan satu. Stok cobek kini dibandingkan relatif (awal+4), bukan angka tetap.
- s2917: pemilik dipilih yang benar-benar memegang dana di rekening (sebelumnya pemilik pertama tanpa rekening -> tanpa sumber dana, lalu crash `.id`).

## Hasil (backup-keluarga-W-2026-11-28.json, browser nyata 390x844)
s2845 lulus, s2850 15/15, s2851 14/14, s2854 19/19, s2917 7/7.
Full suite: 10.728 tes, 3 gagal pada tumpukan awal (hapus `modules/shop/modals.js` dari HAPUS-FILE.txt belum diterapkan; hash s2917 basi) -> ketiganya lulus setelah dibereskan.

## Penerapan
Ekstrak di atas folder aplikasi (mempertahankan `app-main/`), lalu hapus file di `HAPUS-FILE.txt` (`modules/shop/modals.js`). Build tetap 3001, bundle tidak dibangun ulang.
