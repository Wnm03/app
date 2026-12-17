#!/usr/bin/env node
'use strict';
// Menggabungkan CSS sumber menjadi app.css terminifikasi (satu permintaan). Urutan = urutan kaskade; JANGAN diubah.
// Sunting file sumbernya, bukan app.css, lalu jalankan "npm run build".
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const CSS_SOURCES = ['styles.css', 'modern-ui-layer.css', 'minimal-ui-theme.css', 'pwa-ui-layer.css', 'tokens.css', 'text-polish.css'];
const OUT_FILE = 'app.css';

// target lama sengaja dipasang: tanpa target esbuild boleh memakai sintaks baru (mis. inset) yang tak dikenal HP lama.
const MINIFY_OPTS = { loader: 'css', minify: true, charset: 'utf8', target: ['chrome70', 'safari12'], legalComments: 'none' };

function composeAppCss(root = ROOT) {
  const css = CSS_SOURCES.map((f) => fs.readFileSync(path.join(root, f), 'utf8')).join('\n');
  const res = require('esbuild').transformSync(css, MINIFY_OPTS);
  if (res.warnings.length) throw new Error(`CSS bermasalah: ${res.warnings.map((w) => w.text).join('; ')}`);
  return res.code;
}

function writeAppCss(root = ROOT) {
  const css = composeAppCss(root);
  fs.writeFileSync(path.join(root, OUT_FILE), css);
  return Buffer.byteLength(css, 'utf8');
}

module.exports = { CSS_SOURCES, OUT_FILE, composeAppCss, writeAppCss };

if (require.main === module) console.log(`${OUT_FILE}: ${writeAppCss()} B`);
