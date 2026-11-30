'use strict';
// S18-AI-03 (harness h17): _lastNoteQueried hanya di-set setelah request sukses & dikosongkan oleh hideSuggest().
const test = require('node:test');
const assert = require('node:assert');
const { loadSource } = require('./helpers/loadSource');

function setup() {
  const st = { calls: 0, fail: false };
  const els = { txNote: { value: '' }, txCatAiSuggest: { classList: { add() {}, remove() {} }, innerHTML: '', dataset: {} }, txCat: { value: '' } };
  const ctx = {
    document: { getElementById: (i) => els[i] || null }, curTxType: 'expense', D: { profile: { apiKey: 'k' } },
    getCatsByType: () => [{ id: 1, name: 'Belanja', emoji: '🛒', subs: [] }],
    callAIProviderRaw: async () => { st.calls++; if (st.fail) throw new Error('net'); return { ok: true, text: '{"category":"Belanja","subcategory":null,"confidence":"tinggi","alasan":"x"}' }; },
    escapeHtml: (s) => String(s), toast() {}, console, window: {},
  };
  const c = loadSource(['modules/ai/kategorisasi-ai.js'], ctx, ['AutoKat']);
  return { st, els, AutoKat: c.AutoKat };
}

test('S18-AI-03: request gagal tidak memblokir percobaan ulang untuk catatan yang sama', async () => {
  const { st, els, AutoKat } = setup();
  els.txNote.value = 'bensin motor';
  st.fail = true; await AutoKat.runAiSuggest('bensin motor');
  st.fail = false; await AutoKat.runAiSuggest('bensin motor');
  assert.strictEqual(st.calls, 2, 'gagal tidak dihitung sebagai sudah ditanyakan');
});

test('S18-AI-03: setelah sukses, hideSuggest() mengosongkan _lastNoteQueried (catatan sama boleh ditanya lagi)', async () => {
  const { st, els, AutoKat } = setup();
  els.txNote.value = 'galon+beras warung';
  await AutoKat.runAiSuggest('galon+beras warung');
  assert.strictEqual(st.calls, 1);
  await AutoKat.runAiSuggest('galon+beras warung');
  assert.strictEqual(st.calls, 1, 'catatan identik tanpa reset tetap dedup (perilaku lama dipertahankan)');
  AutoKat.hideSuggest();
  assert.strictEqual(AutoKat._lastNoteQueried, '');
  await AutoKat.runAiSuggest('galon+beras warung');
  assert.strictEqual(st.calls, 2);
});
