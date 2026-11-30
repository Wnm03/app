'use strict';
// S18-DASH-02 (harness h14): localStorage diblokir tidak boleh membuat getDefaultTab()/applyDashDisplayPrefs() melempar.
const test = require('node:test');
const assert = require('node:assert');
const { loadSource } = require('./helpers/loadSource');

const bad = { getItem() { throw new Error('SecurityError'); }, setItem() { throw new Error('SecurityError'); }, removeItem() { throw new Error('SecurityError'); } };

test('S18-DASH-02: localStorage diblokir -> tab default "ringkasan", tanpa throw', () => {
  const els = { 'page-dashboard-hub': { classList: { toggle() {}, remove() {}, add() {} } } };
  const ctx = { localStorage: bad, document: { getElementById: (i) => els[i] || null, querySelectorAll: () => [] }, console };
  const c = loadSource(['modules/dashboard-hub/dashboard-hub-settings.js', 'modules/dashboard-hub/dashboard-hub.js'], ctx, ['DashboardHub', 'DashboardSettings']);
  assert.strictEqual(c.DashboardSettings.getDefaultTab(), 'ringkasan');
  assert.strictEqual(c.DashboardHub._currentSectionTab(), 'ringkasan');
  assert.doesNotThrow(() => c.DashboardSettings.applyDashDisplayPrefs());
});

test('S18-DASH-02: applyDashDisplayPrefs memakai default (tidak ringkas, density normal) saat localStorage gagal', () => {
  const added = []; const toggled = [];
  const els = { 'page-dashboard-hub': { classList: { toggle: (n, v) => toggled.push([n, v]), remove() {}, add: (n) => added.push(n) } } };
  const ctx = { localStorage: bad, document: { getElementById: (i) => els[i] || null, querySelectorAll: () => [] }, console };
  const c = loadSource(['modules/dashboard-hub/dashboard-hub-settings.js'], ctx, ['DashboardSettings']);
  c.DashboardSettings.applyDashDisplayPrefs();
  assert.deepStrictEqual(toggled, [['dash-compact', false]]);
  assert.deepStrictEqual(added, ['dash-density-normal']);
});
