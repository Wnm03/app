'use strict';
// S3438b — sisa S3438: pemilik dicocokkan, prompt ringkas memakai satu kalimat usulan aksi, jalur OpenAI-compat menawarkan
// propose_action, dan ketuk dua kali pada Konfirmasi hanya mengeksekusi satu kali.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { loadSource } = require('./helpers/loadSource');
const ai = fs.readFileSync(path.join(__dirname, '..', 'ai-chat.js'), 'utf8');
function slice(from, to) { const a = ai.indexOf(from), b = ai.indexOf(to, a + 1); assert.ok(a >= 0 && b > a, from); return ai.slice(a, b); }

test('S3438b: ownerName tak dikenal ditolak untuk add_transaksi; add_titipan boleh pemilik baru', () => {
  const D = { accounts: [{ id: 'a1', name: 'BRI' }], bills: [], piutang: [], renovProjects: [], vehicles: [], transactions: [] };
  const ctx = loadSource(['modules/ai/chat-action.js', 'chat-action-handlers.js', 'modules/ai/ai-write-proposals.js'],
    { D, fmtFull: String, save() {}, uid() { return 'u'; }, todayStr: () => '2026-12-19', refreshCurrentPage() {},
      DanaTitipanPortfolioAPI: { listExistingOwners: () => [{ ownerId: 1, ownerName: 'Ani' }] } }, ['AIWriteProposals']);
  const P = ctx.AIWriteProposals;
  assert.ok(P.propose({ type: 'add_transaksi', data: { amount: 1, category: 'x', ownerName: 'Fiktif' } }).error);
  assert.equal(P.propose({ type: 'add_transaksi', data: { amount: 1, category: 'x', ownerName: 'ani' } }).status, 'menunggu_konfirmasi');
  assert.equal(P.propose({ type: 'add_titipan', data: { ownerName: 'Baru', amount: 5 } }).status, 'menunggu_konfirmasi');
});

function leanCtx(withModule) {
  const c = vm.createContext({ console });
  if (withModule) vm.runInContext('var AIWriteProposals={};', c);
  vm.runInContext(slice('function buildLeanChatPrompt', '// authHint') .split('// authHint')[0] + ';this.f=buildLeanChatPrompt;', c);
  return c;
}
const FULL = 'PERAN\n- USUL AKSI (opsional): panjang sekali [[ACTION]]{...}\n\nKERANGKA NASIHAT (x)\n1. a\n\nDATA KEUANGAN BULAN INI\nbanyak data';
const SNAP = { today: '2026-12-19', bulan: 'Desember 2026', inc: 'Rp 1', exp: 'Rp 2', net: 'Rp -1', nTx: 3, akun: 'BRI', owners: 'Ani', renov: '-' };
test('S3438b: prompt ringkas — kalimat propose_action menggantikan blok [[ACTION]] hanya bila modul ada', () => {
  const on = leanCtx(true).f(FULL, SNAP), off = leanCtx(false).f(FULL, SNAP);
  assert.ok(on.includes('propose_action') && !on.includes('[[ACTION]]{') && on.includes('KERANGKA NASIHAT') && !on.includes('banyak data'));
  assert.ok(off.includes('[[ACTION]]{'));
});

test('S3438b: confirmChatAction diketuk dua kali → handler dijalankan sekali', async () => {
  let n = 0;
  const c = vm.createContext({ console, _pendingChatActions: { a1: { type: 't', data: {} } }, escapeHtml: String, toast() {},
    document: { getElementById: () => ({ innerHTML: '' }) }, CHAT_ACTION_HANDLERS: { t: async () => { n++; await new Promise((r) => setTimeout(r, 5)); return 'ok'; } } });
  vm.runInContext(slice('async function confirmChatAction', '// S2853: konfirmasi semua') + ';this.f=confirmChatAction;', c);
  await Promise.all([c.f('a1'), c.f('a1')]);
  assert.equal(n, 1);
});

test('S3438b: jalur OpenAI-compat menawarkan propose_action dan mengembalikan r.proposals', async () => {
  const rd = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const calls = []; let n = 0;
  const c = vm.createContext({ console, window: undefined, D: { accounts: [], bills: [{ name: 'Listrik' }], piutang: [], renovProjects: [], vehicles: [], profile: { apiKey: 'k' } },
    fmtFull: String, save() {}, uid: () => 'u', todayStr: () => '2026-12-19', refreshCurrentPage() {},
    AIReadTools: { specs: () => [], execute: () => ({ error: 'x' }) }, openaiBuildBody: (m, t, tools) => ({ tools }),
    openaiRequest: async (k, body) => { calls.push(body); n++;
      return { ok: true, data: { choices: [{ message: n === 1 ? { content: null, tool_calls: [{ id: 'c1', function: { name: 'propose_action', arguments: JSON.stringify({ type: 'pay_tagihan', data: { name: 'Listrik' } }) } }] } : { content: 'cek & konfirmasi tombol di bawah ya' } }] } }; } });
  const code = ['modules/ai/chat-action.js', 'chat-action-handlers.js', 'modules/ai/ai-tool-loop.js', 'modules/ai/ai-tool-adapters.js', 'modules/ai/ai-write-proposals.js'].map(rd).join('\n')
    + '\n' + slice('async function callOpenAIWithTools', 'function buildLeanChatPrompt').replace(/(\n\/\/[^\n]*)+\s*$/, '') + ';this.f=callOpenAIWithTools;';
  vm.runInContext(code, c);
  const r = await c.f('sys', [{ role: 'user', content: 'bayar listrik' }], { apiKey: 'k', provider: 'openai' });
  assert.ok(calls[0].tools.some((t) => t.function && t.function.name === 'propose_action'));
  assert.equal(r.proposals.length, 1); assert.equal(r.proposals[0].type, 'pay_tagihan');
});
