'use strict';
// S18-OCR-07 (harness h21-B): odometer berformat ribuan.
const test = require('node:test');
const assert = require('node:assert');
const { loadSource } = require('./helpers/loadSource');

const f = () => loadSource(['pajak-aset-ui-wrappers.js', 'modules/shared/scan-ocr.js'], { D: { assets: [] } }, ['extractOdometerKm']).extractOdometerKm;

test('S18-OCR-07: "12.345 km" -> 12345', () => assert.strictEqual(f()('12.345 km'), 12345));
test('S18-OCR-07: "12345 km" -> 12345', () => assert.strictEqual(f()('12345 km'), 12345));
test('S18-OCR-07: "123.4 km" tetap 123 (desimal)', () => assert.strictEqual(f()('123.4 km'), 123));
test('S18-OCR-07: "12,345 km" -> 12345', () => assert.strictEqual(f()('12,345 km'), 12345));
