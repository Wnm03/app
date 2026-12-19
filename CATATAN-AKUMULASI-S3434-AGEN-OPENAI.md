# S3434 — Agen AI Tahap 1: alat baca + loop function-calling + provider ChatGPT (build 3544)

Akumulatif: S3411–S3413 (patch build 3542) + S3434.

## Yang berubah
- **Provider baru `openai`** (Pengaturan → AI Asisten → "ChatGPT (OpenAI)"). Model default `gpt-5-mini`, bisa diganti lewat `D.profile.openaiModel`. CSP `connect-src` ditambah `https://api.openai.com` di `index.html` & `app_production.html`.
- **`modules/ai/ai-read-tools.js` (baru)** — 10 alat baca read-only terdaftar di `AICommandCenter` (saldo akun, transaksi, pengeluaran per kategori, tagihan, utang/piutang, aset, kekayaan bersih, target, ringkasan Shop, pemilik titipan). Hasil dibatasi maks 50 baris. Tidak menulis `D`, tidak memanggil `save()`.
- **`modules/ai/ai-tool-loop.js` (baru)** — loop function-calling generik: maks 5 putaran (putaran terakhir tanpa alat), maks 4 alat/putaran, hasil dipotong 6000 karakter.
- **`ai-chat.js`** — `openaiRequest/openaiBuildBody`, cabang `openai` di `callAIProviderRaw`, `callOpenAIWithTools`, `buildLeanChatPrompt`; `_sendChatInner` memakai prompt hemat + alat HANYA saat provider = openai. Gemini & Claude tidak berubah (tetap kirim konteks penuh).
- **`AICommandCenter.registerCommand`** — field opsional `schema` & `readOnly` (aditif).
- `scripts/build.js` — 2 file baru di GROUP_B; pin GROUP_B 349→351 di 2 test.

## Keputusan/pengaman
- Penulisan data TETAP hanya lewat blok `[[ACTION]]` + tombol konfirmasi. Tidak ada alat tulis/hapus/pelunasan.
- `AIReadTools.execute` hanya menjalankan command berkategori `ai-read-tool` dengan `readOnly===true`; nama alat dari model dianggap tak tepercaya.
- Fitur yang butuh pencarian web (harga emas/BBM/pasar, biaya sekolah, referensi zakat) DITOLAK dengan pesan jelas bila provider = ChatGPT (tidak dijawab diam-diam dari pengetahuan lama). Ganti ke Claude/Gemini untuk fitur itu.

## Verifikasi
- Test baru `tests/s3434-ai-read-tools-openai.test.js` (24 test). Suite penuh: 12059 pass, 0 fail, 4 skipped (lama).
- `node scripts/build.js` → build 3544; `verify-bundle-freshness` & `verify-window-expose` OK; `refresh-file-hashes.py --write` dijalankan.
- BELUM diuji ke API OpenAI sungguhan (sandbox tanpa akses ke api.openai.com) — uji di HP: pilih ChatGPT, isi key, tanya "saldo semua akun?" dan "catat bensin 50rb".
