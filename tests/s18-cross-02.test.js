'use strict';
// S18-CROSS-02 (harness h10): item non-kendaraan tidak boleh memakai ikon ⛔; ikon kendaraan hanya untuk kind 'vehicle'.
const test = require('node:test');
const assert = require('node:assert');
const { loadSource } = require('./helpers/loadSource');

test('S18-CROSS-02: LifePriorityPanel._row(tagihan) tidak menampilkan ⛔ dan memakai ikon per-kind', () => {
  const els = { personalOverviewBody: { innerHTML: '' }, lifePriorityBody: { innerHTML: '' } };
  const ctx = {
    document: { getElementById: (i) => els[i] || null }, escapeHtml: (s) => String(s),
    UnifiedSummaryAPI: { summary: () => ({ ok: true, insightCount: 0,
      finance: { ok: true, healthScore: { score: 85, label: 'Sehat' }, budget: { ok: true, overCount: 0, items: [] } },
      vehicle: { ok: true, intelligence: { fleet: { totalVehicles: 1, avgHealth: 90 } }, reminder: { overdueCount: 0, dueSoonCount: 0, all: [] } } }) },
    TagihanReminder: { summary: () => ({ total: 2, overdueCount: 2, dueSoonCount: 0, all: [
      { severity: 'overdue', name: 'Listrik', message: 'Tagihan Listrik lewat jatuh tempo' },
      { severity: 'overdue', name: 'Air', message: 'Tagihan Air lewat jatuh tempo' }] }) },
  };
  const c = loadSource(['modules/cross/unified-ai-briefing.js', 'modules/cross/life-dashboard-summary-api.js', 'modules/cross/priority-engine.js',
    'modules/cross/life-priority-panel.js', 'modules/cross/personal-overview-presenter.js'], ctx, ['LifePriorityPanel', 'PriorityEngine']);
  const items = c.PriorityEngine.getItems().items;
  const row = c.LifePriorityPanel._row(items[0]);
  assert.ok(!row.includes('⛔'), 'tidak ada ⛔ untuk tagihan');
  assert.ok(row.includes('🧾'), 'ikon per-kind tagihan');
  // kind lain: tiap kind non-kendaraan punya ikon, bukan ⛔; kind tak dikenal -> fallback netral
  for (const kind of ['piutangUtang', 'shopRestock', 'danaTitipan', 'financialRisk', 'zakat', 'kind-baru']) {
    const r = c.LifePriorityPanel._row({ kind, severity: 'warning', message: 'm', name: 'n' });
    assert.ok(!r.includes('⛔'), kind + ' tanpa ⛔');
  }
  // kendaraan tetap memakai ikon kendaraan
  assert.ok(c.LifePriorityPanel._row({ kind: 'vehicle', severity: 'overdue', vehicleType: 'service', message: 'x' }).includes('🔧'));
});

test('S18-CROSS-02: ActionQueue.render tidak menampilkan ⛔ untuk item non-kendaraan', () => {
  const els = { actionQueueBody: { innerHTML: '' } };
  const ctx = {
    document: { getElementById: (i) => els[i] || null }, escapeHtml: (s) => String(s),
    DecisionCenterAPI: { summary: () => ({ ok: true, priorityItems: [
      { kind: 'tagihan', severity: 'overdue', name: 'Listrik', message: 'Tagihan Listrik' },
      { kind: 'zakat', severity: 'warning', message: 'Zakat' },
      { kind: 'vehicle', severity: 'overdue', vehicleType: 'tax', message: 'Pajak' }] }) },
  };
  const c = loadSource(['modules/cross/action-queue.js'], ctx, ['ActionQueue']);
  c.ActionQueue.render();
  assert.ok(!els.actionQueueBody.innerHTML.includes('⛔'));
  assert.ok(els.actionQueueBody.innerHTML.includes('📋'), 'kendaraan tax tetap 📋');
});
