# AKUMULASI S3108–S3116 — + Harga Investasi Otomatis

Baseline: `app-main_3.zip` (build 3107) + patch kumulatif S3115 → build akhir **3116**. Dokumen S3110–S3115 (`AKUMULASI-S3110-PROYEKSI-KAS-DAN-KARTU.md`) tetap berlaku tanpa perubahan.

## Masalah
`currentPrice` di `D.investments[]` hanya diisi manual; tidak ada pengambilan harga emas/kripto/saham di `modules/asset` (13 investasi di backup 2026-12-03: 4 kripto, 5 emas, 4 reksa dana).

## Yang ditambahkan (opt-in per holding, holding lama tidak berubah)
| File | Isi |
|---|---|
| `modules/asset/investasi-price-feed.js` (baru) | `InvestmentPriceFeed`: penyedia harga, `refresh()`, TTL 6 jam, backoff 15 menit, guard lompatan >10x |
| `modules/asset/investasi-price-view.js` (baru) | `InvestmentPriceUI`: bar "🔄 Perbarui Harga", kotak "Harga otomatis" di modal holding (dibuat dinamis, `MODAL_HTML` tidak berubah) |
| `modules/asset/investasi-list-view.js` | 3 titik kait: `render()`, `openModal()`, `save()` |
| `scripts/build.js` | 2 file baru di GROUP_B (368 → 370) |
| `index.html`, `app_production.html` (+ salinan `docs/`) | CSP `connect-src` + `api.coingecko.com`, `api.gold-api.com` |

Model data aditif: `h.autoPrice = {provider:'crypto'|'gold', symbol?, factor, purity?}`, `h.priceUpdatedAt`, `h.priceSourceLabel`, `h.priceError`.
`currentPrice = harga pasar IDR × factor × (purity||1)`. `factor` = jumlah koin/gram per SATU unit holding (wajib, karena holding Anda memakai unit=1 dengan harga = nilai total, jadi harga koin mentah akan salah tanpa faktor).

## Sumber harga
- **Kripto**: CoinGecko `simple/price` (IDR). Ticker umum (BTC, ETH, TAO, BGB, …) dipetakan otomatis ke id CoinGecko.
- **Emas**: spot XAU (`api.gold-api.com`) × kurs USD/IDR (`open.er-api.com`, sudah ada di CSP) ÷ 31,1035 g; cadangan XAU dari `open.er-api.com`. **Ini harga spot dunia, bukan harga toko/Antam/perhiasan** — selisihnya bisa besar (terutama perhiasan 750 dengan ongkos).
- **Saham & reksa dana: belum didukung** (tidak ada API gratis tanpa-kunci dengan CORS yang andal). Tetap manual. `PROVIDERS` dirancang agar bisa ditambah.

## Keselamatan
Gagal fetch/respons aneh → `currentPrice` tidak disentuh (harga lama dipertahankan, `priceError` diisi). Penulisan lewat `Investment.updateHolding()` (jalur edit manual) agar sinkron utang titipan/Kekayaan Bersih tetap konsisten. Auto-refresh hanya saat tab Investasi dibuka, online, dan data basi >6 jam.

## Verifikasi
- Tes baru `tests/s3116-investasi-harga-otomatis.test.js` (12 tes, fetch di-inject).
- Pin diperbarui: `s2252` & `s2391` (GROUP_B 368→370), `FILE-HASHES-SHA256.txt`.
- Full suite: 11173 tes, 11171 lulus, 0 gagal, 2 skip. `verify-window-expose` & `verify-bundle-freshness` OK.
- E2E Chromium dengan backup asli (`e2e/s3116-harga-investasi.js`, 25/25): CSP asli aktif, jaringan dimock. Mencakup ketuk baris → pilih Kripto/Emas → simpan → harga terisi, tombol Perbarui, gagal fetch, kembali manual, reload, 11 holding lain tidak berubah.

## Batasan yang jujur
- **Endpoint asli belum dipanggil dari sandbox** (tanpa jaringan): bentuk respons CoinGecko/gold-api/open.er-api dipakai sesuai dokumentasi publik dan dimock. Coba tombol "Perbarui Harga" sekali di HP/browser sungguhan.
- Lint, minify-gate rilis penuh, dan uji di HP nyata tidak dijalankan.
- Temuan lama (bukan dari patch ini): menyimpan modal Holding setelah halaman dibuka lewat `showPage()` langsung mengembalikan ke Beranda; identik di baseline.
- Backup Anda belum dimigrasi: holding belum punya `autoPrice` sampai Anda mengaturnya per holding (BTC/ETH/TAO/BGB perlu "jumlah koin" yang dipegang; emas perlu gram & kadar).
