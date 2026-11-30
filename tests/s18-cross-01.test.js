'use strict';
// S18-CROSS-01 (harness h10): kartu "Ringkasan Hidup Pribadi" tidak boleh memuat dua pesan "mendesak" yang saling menyangkal;
// satu sumber hitungan = priorityCount (seluruh modul); UnifiedAIBriefing tetap tidak membaca PriorityEngine (anti-siklus S116).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const { loadSource } = require('./helpers/loadSource');

function render({ budgetOver = 0, tagihanOverdue = 0 } = {}) {
  const els = { personalOverviewBody: { innerHTML: '' } };
  const items = Array.from({ length: tagihanOverdue }, (_, i) => ({ severity: 'overdue', name: 'T' + i, message: 'Tagihan T' + i }));
  const ctx = {
    document: { getElementById: (i) => els[i] || null }, escapeHtml: (s) => String(s),
    UnifiedSummaryAPI: { summary: () => ({ ok: true, insightCount: 0,
      finance: { ok: true, healthScore: { score: 85, label: 'Sehat' }, budget: { ok: true, overCount: budgetOver, items: [] } },
      vehicle: { ok: true, intelligence: { fleet: { totalVehicles: 1, avgHealth: 90 } }, reminder: { overdueCount: 0, dueSoonCount: 0, all: [] } } }) },
    TagihanReminder: { summary: () => ({ total: tagihanOverdue, overdueCount: tagihanOverdue, dueSoonCount: 0, all: items }) },
  };
  loadSource(['modules/cross/unified-ai-briefing.js', 'modules/cross/life-dashboard-summary-api.js', 'modules/cross/personal-overview-presenter.js'], ctx, ['PersonalOverviewPresenter']).PersonalOverviewPresenter.render();
  return els.personalOverviewBody.innerHTML.replace(/\s+/g, ' ');
}

test('S18-CROSS-01: tagihan overdue (di luar finance/vehicle) -> tidak ada "Tidak ada hal mendesak" bersama "2 hal butuh perhatian"', () => {
  const html = render({ tagihanOverdue: 2 });
  assert.ok(!/Tidak ada hal mendesak/.test(html), html);
  assert.ok(/2 hal butuh perhatian dari seluruh modul/.test(html), html);
  assert.ok(!/Finance &amp; Vehicle/.test(html), 'label lama hilang');
  assert.ok(/Skor kesehatan finansial 85/.test(html), 'kalimat skor briefing tetap tampil');
});

test('S18-CROSS-01: hitungan bawahan parsial ("1 hal ... anggaran") tidak muncul berdampingan dengan hitungan gabungan', () => {
  const html = render({ budgetOver: 1, tagihanOverdue: 2 });
  assert.strictEqual((html.match(/hal butuh perhatian/g) || []).length, 1, html);
  assert.ok(/3 hal butuh perhatian dari seluruh modul/.test(html), html);
});

test('S18-CROSS-01: kontrol — semua aman -> satu pesan aman, tanpa peringatan', () => {
  const html = render();
  assert.ok(/Semua aman, tidak ada yang mendesak/.test(html), html);
  assert.ok(!/⚠️/.test(html));
  assert.ok(/Skor kesehatan finansial 85/.test(html));
});

test('S18-CROSS-01: UnifiedAIBriefing tidak membaca PriorityEngine/LifeDashboardSummaryAPI (kontrak anti-siklus)', () => {
  const src = fs.readFileSync(require('path').join(__dirname, '..', 'modules/cross/unified-ai-briefing.js'), 'utf8')
    .split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n');
  assert.ok(!/PriorityEngine|LifeDashboardSummaryAPI|ActionQueue|DecisionCenterAPI/.test(src));
});
