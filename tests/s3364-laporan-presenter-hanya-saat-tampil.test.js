const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const src = fs.readFileSync(path.join(__dirname, '..', 'modules/shared/modules-render-b.js'), 'utf8');
const PRESENTERS = [
  'BudgetRecommendationPresenter', 'CashFlowProjectionPresenter', 'FinancialGoalPresenter',
  'InvestmentPlannerPresenter', 'DebtOptimizerPresenter', 'RetirementPlannerPresenter',
  'FinancialHealthScorePresenter', 'FinancialRiskDashboardPresenter'
];

test('S3364: 8 presenter Laporan hanya dirender saat panel Laporan tampil', () => {
  const guard = src.indexOf("const _lapPanelEl=document.getElementById('keuanganTab-laporan')");
  assert.ok(guard > 0, 'guard panel Laporan harus ada di renderKeuangan');
  const open = src.indexOf('{', src.indexOf('if(!_lapPanelEl', guard));
  const close = src.indexOf('\n}\n', open);
  const block = src.slice(open, close);
  for (const p of PRESENTERS) {
    assert.ok(block.includes(p + '.render()'), p + ' harus di dalam guard');
  }
});

test('S3364: membuka tab Laporan tetap memanggil renderKeuangan() setelah panel ditampilkan', () => {
  const tabSrc = fs.readFileSync(path.join(__dirname, '..', 'modules/finance/tx-list-cashflow.js'), 'utf8');
  assert.match(tabSrc, /if\(t==='laporan'\)\{populateCatFilter\(\);populateAccFilters\(\);.*renderLaporan\(\);renderKeuangan\(\);\}\);\}/);
  const toggle = tabSrc.indexOf("getElementById('keuanganTab-laporan').classList.toggle('u-dnone', t!=='laporan')");
  const call = tabSrc.indexOf("if(t==='laporan'){populateCatFilter()");
  assert.ok(toggle > 0 && call > toggle, 'panel harus ditampilkan sebelum renderKeuangan()');
});

test('S3364: saldoPribadi memakai kwScopeMemo (memo hanya dalam satu render-scope)', () => {
  const r = fs.readFileSync(path.join(__dirname, '..', 'modules/home/renovasi.js'), 'utf8');
  assert.match(r, /function saldoPribadi\(\)\{return typeof kwScopeMemo==='function'\?kwScopeMemo\('renov\|saldoPribadi',_saldoPribadiRaw\):_saldoPribadiRaw\(\);\}/);
});
