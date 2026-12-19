# Catatan akumulasi S3439 — batas, timeout, diagnosis (build 3553)
Akumulatif: S3435 + S3436 + S3437 + S3438 + S3439

## Yang berubah
| File | Perubahan | Kenapa |
|---|---|---|
| `modules/ai/ai-tool-loop.js` | DEFAULTS memuat semua angka batas; anggaran total 20.000; cache; tenggat lunak/keras; `signal` ke callModel; `onDiag`/`provider`/`noCache` | satu tempat untuk angka; model dipaksa menjawab saat boros/lama |
| `modules/ai/ai-tool-limits.js` (BARU, GROUP_B 355→356) | `fetchJson`, `redact`, `friendly`, diagnosis, panel | timeout tak menggantung; key tidak bocor; diagnosis tanpa isi data |
| `modules/ai/ai-agent-providers.js` | Claude/Gemini lewat `_fj`; signal; timeout Gemini tidak coba model kedua | konsisten dgn batas |
| `ai-chat.js` | `openaiRequest` (+signal, fetchJson dgn cadangan fetch biasa), `provider/noCache` ke loop, galat chat disamarkan (+2 baris, file 1503) | jalur ChatGPT/Groq/OpenRouter ikut batas |
| `index.html` / `app_production.html` | panel Diagnosis AI | terlihat pengguna |
| `modules/shared/profil-pengaturan.js` | +1 baris render panel | |
| `scripts/build.js` | daftar GROUP_B | |
| tes | `s3439-*` baru (20); pin di `s2252`, `s2391` | |
Hasil build: bundle A/B, `sw.js` (kw-cache-v3552), versi di 5 source, FILE-MAP, COVERAGE, FILE-HASHES.

## Tambahan akumulasi (rekomendasi)
- `ai-failover.js`: `code==='aborted'` tidak failover (menyiapkan Stop S3444). `ai-agent-providers.js`: fallback prompt penuh dicatat. `ai-chat.js` (+0 baris bersih): catatan ℹ️ bila `forcedBy` anggaran/waktu.
- Build dinaikkan ke 3553 karena build ulang.

## Keputusan desain yang perlu diketahui
- Penjaga "timer terpicu sebelum waktunya diabaikan" di `_race`/`fetchJson`: dibuat agar tes lama yang memalsukan `setTimeout` langsung-jalan tidak memicu tenggat. Di browser timer tidak pernah terpicu lebih awal, jadi tidak berdampak.
- Tanpa `setTimeout` (sandbox minimal) tidak ada tenggat keras; jalur S3434 tetap utuh.
- Timeout/putus tidak berstatus HTTP → tetap memicu failover S3435 (seperti "koneksi gagal"); `aborted` (Stop, S3444) nanti perlu dikecualikan dari failover.
- Nilai fallback di `AIToolLimits._L()` menduplikasi DEFAULTS hanya bila AIToolLoop tidak ada (urutan GROUP_B menjamin ada).
- Diagnosis hanya mencatat jalur beralat (Claude/Gemini agen, ChatGPT/Groq/OpenRouter beralat). Jalur prompt penuh lama tidak dicatat.

## Tes
Baru: 22 (19 gagal di S3438 bersih, 1 penjaga regresi jalur lama). Baseline bersih S3438: 12.173 lulus, 0 gagal.

## Yang BELUM terverifikasi
- e2e Chromium pada bundle produksi build 3553 (lihat bagian Gerbang bila dijalankan).
- Perilaku AbortController/timeout pada fetch sungguhan di HP (Safari/Chrome Android), dan galat nyata tiap provider.
- Angka 20.000 karakter ≈ 5–7 ribu token dan kuota tier gratis hanya perkiraan.
- esbuild lint (`npm run lint`) tidak dijalankan.

## Uji di HP
1. Mode pesawat saat jawaban berjalan → pesan "Tidak ada koneksi internet…", tidak menggantung.
2. Sinyal sangat lambat → setelah ±45 dtk pesan "terlalu lama".
3. Key salah → pesan galat tanpa potongan key.
4. Pertanyaan multi-alat → panel Pengaturan → AI Asisten → Diagnosis AI menampilkan alat, durasi, "(cache)" untuk panggilan ganda.
5. Catat bensin 50rb dengan aiAgentV2 menyala di Claude atau Gemini, dan satu lagi di ChatGPT → tombol konfirmasi → satu transaksi.

## Rollback
`aiAgentV2` mati → Claude/Gemini kembali ke jalur S3435 (tetap dengan timeout). Jalur ChatGPT/Groq/OpenRouter selalu beralat; timeout/penyamaran key aktif di sana. Pasang ulang build 3551 bila perlu.
