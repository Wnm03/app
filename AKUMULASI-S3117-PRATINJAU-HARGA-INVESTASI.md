# AKUMULASI S3108–S3117 — + Pratinjau sebelum/sesudah harga otomatis

Baseline: `app-main_3.zip` (build 3107) + patch kumulatif → build akhir **3117**. `AKUMULASI-S3116-HARGA-INVESTASI-OTOMATIS.md` dan `AKUMULASI-S3110-PROYEKSI-KAS-DAN-KARTU.md` tetap berlaku tanpa perubahan.

## Masalah
Guard lonjakan >10× di `InvestmentPriceFeed.refresh()` hanya aktif SETELAH holding pernah diperbarui otomatis (`priceUpdatedAt` terisi). Pada aktivasi pertama tidak ada pembanding, jadi salah isi `factor` (jumlah koin/gram) atau `purity` langsung menimpa `currentPrice` tanpa peringatan. Ini risiko nyata untuk 13 holding di backup (Unit=1, harga = nilai total).

## Yang ditambahkan (aditif, tanpa file baru di bundle, GROUP_B tetap 370)
| Lokasi | Isi |
|---|---|
| `investasi-price-feed.js` | `evaluateChange(prev,next)` → level `ok` (0,5×–2×) / `warn` / `danger` (>10× atau <0,1×, sama dgn ambang guard) / `bad`; `preview(cfg, prevPrice)` ambil harga pasar & hitung nilai baru TANPA menulis apa pun, tidak pernah throw |
| `investasi-price-view.js` | Tombol **🔍 Cek nilai sebelum simpan** + area hasil di kotak "Harga otomatis" (modal holding): “harga per unit sekarang Rp A → Rp B (N×)”, peringatan berwarna bila `warn`/`danger` |
| `investasi-price-view.js` `applyAfterSave` | Bila aktivasi pertama / konfigurasi berubah: pratinjau dulu; jika `warn`/`danger` → konfirmasi (`askConfirm`). Batal = `autoPrice` TIDAK ditulis, harga lama utuh. Pratinjau gagal (offline) tidak memblokir (refresh tetap aman: gagal = harga lama dipertahankan). Simpan ulang dengan konfigurasi sama tidak memicu pratinjau |

Konsekuensi: aktivasi pertama kini memakai 2 request CoinGecko/emas (pratinjau + refresh) — `e2e/s3116-harga-investasi.js` disesuaikan (cg 1→2, 2→3).

## Verifikasi (yang benar-benar dijalankan)
- `tests/s3117-investasi-pratinjau.test.js`: 14 tes baru (fetch di-inject, 0 jaringan).
- Full suite: 11187 tes, 11185 lulus, 0 gagal, 2 skip.
- Build `node scripts/build.js s3117-pratinjau-harga-investasi-3117` sukses (esbuild, `node --check` lolos); `docs/index.html`, `docs/app_production.html`, `docs/sw.js` disalin dari root; `refresh-file-hashes.py --write` dijalankan.
- E2E Chromium dgn backup 2026-12-03 (jaringan dimock, CSP asli aktif): `e2e/s3117-pratinjau-harga.js` 9/9, `e2e/s3116-harga-investasi.js` 25/25 (setelah penyesuaian jumlah request).

## Batasan yang jujur
- **Endpoint asli CoinGecko, gold-api, open.er-api tetap belum pernah dipanggil**: proxy sandbox menolak ketiga host (HTTP 403). Respons hanya dimock sesuai dokumentasi publik. Coba “Cek nilai” sekali di browser/HP sungguhan.
- Lint penuh, release gate penuh, dan uji di HP nyata tidak dijalankan.
- Jalur pratinjau dikonfirmasi hanya saat menyimpan lewat modal. Jika pratinjau gagal (offline) lalu auto-refresh berhasil belakangan, aktivasi pertama itu tidak melewati pengecekan ambang (perilaku S3116 dipertahankan; tes S3116 “aktivasi pertama boleh” tetap berlaku).
- Pratinjau per holding di modal, belum ada tampilan ringkasan semua 13 holding sekaligus.
- Temuan lama #4 (simpan modal Holding setelah `showPage()` langsung kembali ke Beranda) TIDAK disentuh. `scripts/build.js` masih 1623 baris (ambang 1600).
- Holding backup Anda belum dimigrasi; faktor tiap holding harus diisi manual (jumlah koin/gram & kadar).
