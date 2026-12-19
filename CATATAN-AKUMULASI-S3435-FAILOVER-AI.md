# S3435 — Failover antar provider AI + provider Groq & OpenRouter (build 3545)

Akumulatif: S3411–S3413 (build 3542) + S3434 (agen OpenAI, build 3544) + S3435.

## Yang berubah
- **Provider baru:** `groq` (default `llama-3.3-70b-versatile`) dan `openrouter` (default `meta-llama/llama-3.3-70b-instruct:free`), format Chat Completions seperti ChatGPT. Model bisa diganti lewat `D.profile.groqModel` / `D.profile.openrouterModel`. Cerebras SENGAJA belum dimasukkan (akses dari browser belum terverifikasi).
- **`modules/ai/ai-failover.js` (baru)** — `AIFailover`: registry provider, urutan cadangan, cooldown, penyimpanan key cadangan, dan `run()` (inti failover).
- **Pemicu pindah:** HTTP 429, 402, 401, 403, 404, 5xx/529, atau koneksi gagal. Error 400 biasa TIDAK memicu pindah (data tidak dikirim sia-sia ke provider lain). Provider yang kena 429/402/401/403/5xx dilewati 5 menit.
- **`ai-chat.js`** — `callAIProviderRaw` kini pembungkus failover; panggilan tunggal per provider ada di `callAIProviderOnce(provider,key,...)`. `openaiModel/openaiBuildBody/openaiRequest/callOpenAIWithTools` menerima `provider`. Groq/OpenRouter memakai `max_tokens` (bukan `max_completion_tokens`) dan tanpa `reasoning_effort`. Berlaku untuk SEMUA fitur AI (chat, kasir, zakat, renovasi, harga BBM, harga pasar, biaya sekolah, kategorisasi, dll.) karena semuanya lewat `callAIProviderRaw`.
- **Chat (`_sendChatInner`)** — satu fungsi `_chatOne(provider,key)` dipakai provider utama & cadangan: provider berformat OpenAI (ChatGPT/Groq/OpenRouter) = prompt hemat + alat baca; Claude/Gemini = prompt penuh (tidak berubah). Bila yang menjawab bukan provider utama, muncul catatan "↪️ Dijawab oleh X (Y sedang tidak bisa dipakai)".
- **Fitur yang butuh pencarian web** hanya dilayani Claude/Gemini; provider berformat OpenAI dilewati tanpa panggilan sia-sia. Bila tak ada cadangan berkemampuan web, provider utama menjawab dengan pesan jelasnya (tidak dijawab diam-diam dari pengetahuan lama).
- **Pengaturan → AI Asisten:** dropdown +Groq +OpenRouter; saklar "Provider Cadangan Otomatis" (default MATI); kolom key per provider cadangan + tombol ↑/↓ urutan; peringatan bahwa data ikut terkirim ke provider cadangan. Saat provider utama diganti, key lama diamankan sebagai cadangan dan key provider baru (bila pernah diisi) dimuat otomatis ke kolom utama.
- **Key cadangan** disimpan TERPISAH dari data utama: `kw_aibk_enc` (terenkripsi PBKDF2+AES-GCM dengan PIN, bila PIN aktif) atau `kw_aibk_nopin` (tanpa PIN, apa adanya) — sama seperti key utama. TIDAK ikut backup/Drive/Sheets, TIDAK pernah masuk `D.profile`. Hook: boot tanpa PIN (`app-init-runtime.js`), buka kunci PIN, ganti PIN (re-enkripsi), aktifkan/nonaktifkan PIN (`keamanan-pin.js`).
- **CSP** `connect-src` + `https://api.groq.com https://openrouter.ai` (`index.html` & `app_production.html`).
- `scripts/build.js` — +1 file di GROUP_B (`ai-failover.js`); pin GROUP_B 351→352 di `s2252` & `s2391`.

## Tes
- Baru: `tests/s3435-ai-failover.test.js` (24 tes: matriks error, urutan, cooldown, 400 tidak pindah, jalur web, exception jaringan, endpoint/body Groq & OpenRouter, penyimpanan key tanpa/dengan PIN, wiring HTML/CSP/build).
- Disesuaikan (kontrak lama, perubahan disengaja): `s3434` (cara chat memilih jalur alat, kini `_chatOne`), `s2815` (jumlah link petunjuk key 3→6), `s2252` & `s2391` (351→352).

## Yang BELUM terverifikasi (jujur)
- API Groq/OpenRouter BELUM diuji sungguhan (sandbox tanpa internet). Model default Groq cocok dengan dokumentasi yang ditemukan; model OpenRouter `:free` belum diverifikasi — bila 404, set `D.profile.openrouterModel`.
- Dukungan function-calling untuk model `:free` OpenRouter bervariasi; bila chat via OpenRouter error 400, itu bukan pemicu pindah (sengaja).
- Batas gratis (Groq ±30 req/menit & 1.000/hari untuk model 70B; OpenRouter `:free` ±20/menit & 50/hari) berasal dari postingan komunitas 25 Juli 2026, bukan halaman resmi — cek lagi sebelum diandalkan.
- Uji browser (Chromium headless, backup 14 Des, 29/29 lulus): panel Pengaturan, tukar key, penyimpanan key, CSP, failover & chat. Jaringan ke penyedia AI DIMOCK (sandbox tanpa internet), jadi respons API asli Groq/OpenRouter tetap belum teruji. Jalankan ulang: `BACKUP=/path/backup.json node e2e/s3435-failover-browser.js`.

## Uji di HP (urutan singkat)
1. Pengaturan → AI Asisten → aktifkan "Provider Cadangan Otomatis" → isi key Groq → atur urutan.
2. Pakai key utama yang sengaja salah (atau provider yang kuotanya habis), tanya di chat → harus muncul catatan "↪️ Dijawab oleh Groq".
3. Ganti provider utama ke Groq → key lama harus pindah jadi cadangan dan key Groq terisi otomatis.
