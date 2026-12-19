# S3437 — Loop alat untuk Claude & Gemini (build 3548)

Akumulatif: S3411–S3413 (build 3542) + S3434 (agen OpenAI, 3544) + S3435 (failover, 3545) + S3436 (adaptor alat, 3546) + **S3437**.
Rujukan: `RENCANA-IMPLEMENTASI-AGEN-AI-S3436-S3451.md`, Fase A, sesi kedua. Di balik saklar **`aiAgentV2` (default MATI)**.
Catatan penomoran build: build 3547 dipakai sementara selama sesi ini lalu naik ke 3548 setelah saklar dipindah ke bawah panel failover; yang dikirim adalah **3548**.

## Yang berubah
- **`modules/ai/ai-agent-providers.js` (baru)** — `AIAgentProviders`: `callWithTools(provider,key,prompt,history)` memakai `AIToolLoop.run` + `AIToolAdapters` (S3436) apa adanya.
  - Claude: body `{model:'claude-sonnet-4-6', system, messages, tools, tool_choice}`; header disalin persis dari `callAIProviderOnce`. Semua `tool_result` satu putaran digabung dalam SATU giliran user (`mergeToolResults`). Putaran terakhir: `tools` tetap dikirim + `tool_choice:none`.
  - Gemini: `system_instruction`, `contents`, `functionDeclarations`, `toolConfig` AUTO/NONE; key lewat header `x-goog-api-key`. Daftar model berurutan seperti jalur lama (404/503/429 lanjut model berikutnya; 429 + retryDelay ≤ 20 dtk diulang 1x). Model yang berhasil diingat per percakapan alat supaya tidak berpindah model di tengah jalan. `parts` giliran model dikirim balik UTUH (termasuk `thoughtSignature`).
  - `run(...)`: bila jalur beralat ditolak **HTTP 400** (termasuk `MALFORMED_FUNCTION_CALL`/diblokir pada Gemini, yang diberi status 400), memanggil `opts.fallback()` = prompt penuh lama, SEKALI, untuk permintaan itu saja; hasilnya diberi penanda `agentFallback:true` (bahan diagnosis S3439). 401/403/404/429/5xx/koneksi **tidak** memicu fallback; diteruskan apa adanya ke failover S3435. 400 tetap tidak memicu pindah provider.
- **`ai-chat.js`** — `_chatOne`: +1 cabang. Urutan: (1) provider berformat OpenAI → `callOpenAIWithTools` (tidak berubah), (2) Claude/Gemini dengan `AIAgentProviders.canUse(pv)` → jalur agen + fallback, (3) jalur lama prompt penuh (tidak berubah). File 1486 → ±1491 baris (batas 1600).
- **Pengaturan → AI Asisten**: saklar “🧰 Agen AI (Claude & Gemini pakai alat baca)” (`#sAIAgentV2`, `index.html` & `app_production.html`, di bawah panel Provider Cadangan); `profil-pengaturan.js` menyimpan/merender `D.profile.aiAgentV2`. Tanpa perubahan `SCHEMA_VERSION`, tanpa field baru di backup (saklar ikut `D.profile` seperti `aiFailover`).
- **`scripts/build.js`** — modul di GROUP_B setelah `ai-failover.js`. Pin GROUP_B 353→354 di `s2252` & `s2391`.
- `features-helpers-global-security.js` hanya konstanta versi oleh build (tetap 1750/1750). Tidak ada host baru di CSP (api.anthropic.com & generativelanguage.googleapis.com sudah ada).
- Aksi tulis TIDAK berubah: balasan model tetap hanya usulan; `[[ACTION]]` + tombol konfirmasi dipertahankan (`propose_action` = S3438).

## Tes & gerbang (dijalankan di sandbox)
- Baru: `tests/s3437-ai-agent-providers.test.js` — 26 tes (saklar, body Claude/Gemini, penggabungan hasil alat, putaran terakhir, 404/429, fallback 400 vs bukan-400, read-only, injeksi data, wiring). Terbukti **gagal tanpa perubahan kode** (25 dari 26 gagal), lulus dengan kode.
- Baru: `e2e/s3437-agen-claude-gemini-browser.js` — **22/22** di Chromium, backup `backup-keluarga-W-2026-12-14`, bundle produksi, jaringan AI dimock: saklar mati = prompt penuh tanpa alat (30.776 karakter); saklar nyala = prompt hemat (9.494 karakter) + alat; hasil alat berisi saldo nyata dari backup; 400 → prompt penuh; 429 → 1 permintaan; Groq tetap jalur OpenAI-compat; rollback = matikan saklar.
- Regresi: `e2e/s3436` 9/9, `e2e/s3435` 29/29 pada build 3548.
- Suite penuh (`TEST_SHARDS=32`): **12.144 tes, 12.140 lulus, 0 gagal, 4 dilewati** (12.118 + 26 baru; 4 dilewati sama seperti S3436, tidak diperiksa asalnya).
- `node scripts/build.js --require-minify` dijalankan sungguhan (esbuild ada): bundle A/B dibangun, `verify-bundle-freshness` lulus, `verify-window-expose` lulus, `verify-source-size --strict` lulus (peringatan ukuran pra-eksisting tidak bertambah), ESLint 0 error (19 peringatan pra-eksisting), `refresh-file-hashes.py --write` lalu `--check` 0 basi, `sw.js` CACHE_NAME `kw-cache-v3548`.
- `backups/` dari build TIDAK dimasukkan ke ZIP.

## Yang BELUM terverifikasi (jujur)
Semua butir bergantung API sungguhan (sandbox tanpa internet); fixture ditulis tangan dari dokumentasi:
- Claude: `tool_choice:{type:'none'}` di putaran akhir bersama `tools`; perilaku `tool_use` terpotong `max_tokens`; model `claude-sonnet-4-6` menerima 10 skema alat saat ini.
- Gemini: `toolConfig.functionCallingConfig.mode` NONE; `functionResponse` memakai `role:'user'`; `thoughtSignature` dikirim balik utuh; skema hasil `_geminiSchema` diterima `gemini-2.5-flash` DAN `gemini-2.5-flash-lite` (flash-lite bisa menolak alat → akan jatuh ke fallback 400); penggabungan semua `functionResponse` satu putaran.
- Mutu jawaban: model mungkin kurang memanggil alat / mengarang angka dibanding prompt penuh. Bandingkan 5–10 pertanyaan angka dengan layar sebelum saklar dinyalakan permanen.
- Penolakan 400 yang BUKAN soal alat (mis. key Gemini salah = 400) akan memicu satu permintaan fallback sia-sia sebelum galat tampil; tidak berbahaya, hanya satu panggilan ekstra.
- Belum ada timeout/Stop/baris langkah (S3439, S3443, S3444): putaran alat bisa terasa lama di jaringan lambat.

## Uji di HP (urutan singkat; pakai key uji dan SALINAN data)
1. Pengaturan → AI Asisten → saklar “Agen AI” masih mati. Provider Claude: tanya “saldo semua akun” → jawaban normal seperti biasa.
2. Nyalakan saklar. Tanya hal yang sama → angka harus cocok dengan layar Akun. Ulangi dengan provider Gemini.
3. Tanya yang butuh banyak alat (“bandingkan pengeluaran bulan ini dan bulan lalu”) → ≤ 5 putaran, angka cocok.
4. “catat bensin 150 ribu kemarin” → tombol konfirmasi tetap muncul (jalur `[[ACTION]]`), konfirmasi → satu transaksi.
5. Bila muncul galat aneh: matikan saklar → perilaku kembali seperti S3435.

## Rollback
Matikan saklar “Agen AI” (seketika), atau pasang ulang build 3546 (patch S3436). Tidak ada perubahan data/skema.

## Berikutnya
**S3438** — `propose_action` terstruktur + audit atomisitas 14 handler (`modules/ai/ai-write-proposals.js`), di balik `aiAgentV2`.
