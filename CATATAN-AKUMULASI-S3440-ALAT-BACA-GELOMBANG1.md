# S3440 — alat baca gelombang 1 (build 3555) — KANDIDAT LENGKAP
Akumulatif: S3435 + S3436 + S3437 + S3438(+b) + S3439 + S3440. Menggantikan ZIP S3440 SOURCE-ONLY.

## Yang berubah
| File | Perubahan |
|---|---|
| `modules/ai/ai-read-tools-extra.js` (BARU, GROUP_B 356→357) | get_cash_projection, get_investments, get_emergency_fund, get_zakat_pajak; read-only; saklar `aiExtraTools` |
| `modules/ai/ai-read-tools.js` | alat extra hanya bila saklar menyala |
| `modules/finance/zakat-reminder.js` | +maalSnapshot()/penghasilanSnapshot() (baca-saja) |
| `ai-chat.js`, `index.html`, `app_production.html`, `profil-pengaturan.js` | prompt menyebut alat baru hanya saat saklar nyala; saklar `sAIExtraTools` (default mati) |
| S3440b (temuan e2e produksi) | `get_investments`: petunjuk+dasarHitung di DEPAN, holding dipangkas adaptif (anggaran 5.600), `catatanPemangkasan`. Sebelumnya 7.656 karakter → ekor (dasar hitung + larangan saran beli/jual) terpotong loop. Kini 5.347 |
| build | bundle A/B, `sw.js` kw-cache-v3555, 5 konstanta versi, `docs/` disinkronkan (19 aset), FILE-MAP, COVERAGE, FILE-HASHES, CHANGELOG |
| tes/e2e | `tests/s3440-*` (29; 3 gagal tanpa S3440b), pin `s2252`/`s2391` 357; `e2e/s3440-alat-baca-gelombang1-browser.js` (26); `e2e/s3436-*` ekspektasi Groq 10 baca + propose_action |

## Gerbang (dijalankan)
- Suite penuh: 12.228 tes, 12.224 lulus, 0 gagal, 4 skip (sebelum build: 32 gagal, semua bundle/hash).
- E2E Chromium (backup 14 Des): S3435 29/29, S3436 9/9, S3437 22/22, S3439 15/15, S3440 26/26.
- Uji angka vs data produksi: proyeksiKas/sisaKewajiban/proyeksiGaji = teks kartu Proyeksi Kas; nilai investasi & dana darurat = Beranda; D identik sebelum/sesudah alat.
- `eslint .`: 0 error (2.117 warning lama). verify-window-expose OK; verify-source-size --strict exit 0; verify-bundle-freshness OK.
- `verify-release-ready.js`: LOLOS dengan override lint (`CONFIRM_LINT_UNAVAILABLE_REASON`, lint dijalankan terpisah).

## Yang BELUM terverifikasi
- Perilaku API sungguhan (Claude/Gemini/OpenAI/Groq/OpenRouter): hanya mock; perlu uji di HP.
- Kecocokan di HP asli; kuota token tier gratis (perkiraan).
- Alat kas/dana darurat/zakat tanpa pemangkasan adaptif (kini <2 rb karakter; data jauh lebih besar bisa terpotong ekor).
- `npm run build` memakai `--require-minify`; tes browser hanya Chromium headless.

## Uji di HP
Nyalakan "Alat baca tambahan": tanya proyeksi kas, kinerja investasi (harus menyebut tanggal harga, tanpa saran beli/jual), dana darurat, zakat; cocokkan dengan kartu.

## Rollback
Matikan saklar "Alat baca tambahan" → identik S3439. Atau pasang ulang build 3553.
