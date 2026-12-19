# S3436 — Adaptor alat AI lintas provider (build 3546)

Akumulatif: S3411–S3413 (build 3542) + S3434 (agen OpenAI, build 3544) + S3435 (failover, build 3545) + **S3436**.
Rujukan: `RENCANA-IMPLEMENTASI-AGEN-AI-S3436-S3451.md`, Fase A, sesi pertama. **Tidak ada perubahan perilaku yang terlihat pengguna.**

## Yang berubah
- **`modules/ai/ai-tool-adapters.js` (baru)** — `AIToolAdapters` (murni logic; tanpa fetch/DOM/`D`):
  - `toOpenAI / toClaude / toGemini(tools)`: terima format netral `{name, description, parameters}` atau format OpenAI. Skema Gemini dibersihkan (buang `additionalProperties`, `default`, `$schema`, `format`, `pattern`, dst.; enum non-string dipindah ke deskripsi; tipe larik -> `nullable`; alat tanpa argumen tanpa `parameters`).
  - `parseResponse(provider, bodyJSON)` -> `{ok, text, toolCalls:[{id,name,args}], assistantMsg, finish}` untuk OpenAI-compat, Claude (`tool_use`) dan Gemini (`functionCall`). Giliran model Claude/Gemini disimpan **utuh**. Argumen rusak -> `{}` (+ `badArgs`). Panggilan OpenAI tanpa nama dibuang dari `tool_calls` yang dikirim balik (setiap id wajib dibalas). `tool_use` Claude yang terpotong `max_tokens` tidak dieksekusi.
  - `toolResultMsg(provider, call, str)` dan `mergeToolResults(provider, messages)`: semua hasil alat satu putaran digabung dalam SATU giliran user (Claude `tool_result`, Gemini `functionResponse`); tidak memutasi masukan.
  - `toolControl(provider, tools, allowTools)`: potongan body untuk alat. Putaran terakhir: OpenAI tanpa `tools` (perilaku lama); Claude tetap kirim `tools` + `tool_choice:none` (Claude menolak riwayat berisi `tool_use` tanpa `tools`); Gemini `mode:NONE`.
  - `validate(tools)`: nama (`^[A-Za-z0-9_-]{1,64}$`), duplikat, deskripsi, `parameters.type==='object'`.
- **`modules/ai/ai-read-tools.js`** — `neutralSpecs()` baru; `specs()` kini memanggil `AIToolAdapters.toOpenAI` (cadangan pemetaan lama bila adaptor belum dimuat). Keluaran `specs()` IDENTIK (dibuktikan tes).
- **`scripts/build.js`** — `ai-tool-adapters.js` di GROUP_B sebelum `ai-read-tools.js`. Pin GROUP_B 352→353 di `s2252` & `s2391`.
- `ai-chat.js` TIDAK disentuh (1486 baris); tidak ada baris ditambah di `features-helpers-global-security.js` (tetap 1750/1750, hanya konstanta versi oleh build).

## Tes & gerbang (dijalankan di sandbox)
- Baru: `tests/s3436-ai-tool-adapters.test.js` — 31 tes (konversi, skema Gemini, validasi, `toolControl`, parse tiga provider, hasil alat, merge, integrasi dengan `AIToolLoop` utk tiap provider, wiring, kemurnian modul). Terbukti **gagal tanpa modul** (30 dari 31 gagal), lulus dengan modul.
- Baru: `e2e/s3436-adaptor-alat-browser.js` — 9/9 lulus di Chromium dengan `backup-keluarga-W-2026-12-13__2_.json` (modul ada di bundle, 10 alat valid, hasil alat nyata lolos format Claude/Gemini, `D` tidak berubah, `callOpenAIWithTools` produksi tetap jalan).
- `e2e/s3435-failover-browser.js` — 29/29 lulus pada build 3546.
- Suite penuh (`scripts/run-full-test.js`, 32 shard): **12.118 tes, 12.114 lulus, 0 gagal, 4 dilewati** (apakah 4 yang dilewati pra-eksisting tidak diperiksa di sesi ini).
- `node scripts/build.js --require-minify` dijalankan sungguhan (esbuild tersedia di sandbox): bundle A/B dibangun ulang, build 3545→3546; `verify-bundle-freshness` lulus; `verify-window-expose` lulus; `verify-source-size --strict` lulus (peringatan ukuran pra-eksisting tidak bertambah); ESLint 0 error; `refresh-file-hashes.py --write` lalu `--check` 0 basi.
- Catatan: build membuat folder `backups/` (salinan bundle lama) — TIDAK dimasukkan ke ZIP.

## Yang BELUM terverifikasi (jujur)
Semua butir ini bergantung pada API sungguhan (sandbox tanpa internet); fixture ditulis tangan dari dokumentasi. Wajib dicek ke dokumentasi resmi + uji di HP pada S3437:
- Claude: `tool_choice:{type:'none'}` pada putaran akhir; perilaku `tool_use` terpotong `max_tokens`.
- Gemini: `toolConfig.functionCallingConfig.mode` `NONE`; `functionResponse` memakai `role:'user'`; `thoughtSignature` pada `parts` harus dikirim balik apa adanya (adaptor menyimpan `parts` utuh, belum dibuktikan); penolakan `parameters` kosong; penanganan enum non-string; daftar kata kunci skema yang dibuang.
- Penggabungan semua `tool_result`/`functionResponse` satu putaran dalam satu giliran adalah keharusan menurut dokumentasi yang saya ketahui, belum dibuktikan ke API.
- Label versi build tetap `s3413-gemini-retry-zakat-3546` (build hanya menaikkan angka; label lama tidak diubah — sama seperti S3435).

## Uji di HP
Tidak ada perubahan terlihat pengguna. Cukup pastikan chat tetap normal (ChatGPT/Groq/OpenRouter memakai alat; Claude/Gemini seperti biasa).

## Rollback
Pasang ulang build 3545 (patch S3435). Tidak ada perubahan data/skema, tidak ada saklar baru di sesi ini.

## Berikutnya
**S3437** — loop alat untuk Claude & Gemini (`modules/ai/ai-agent-providers.js`) di balik saklar `aiAgentV2` (default mati).
