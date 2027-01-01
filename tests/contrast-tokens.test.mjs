import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DESIGN_TOKENS, TOKEN_MODES } from '../src/ui/tokens.generated.js';

function srgbToLin(c) {
  c /= 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}
function hexToRgb(h) {
  const clean = h.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(clean.slice(i, i + 2), 16));
}
function relLum(h) {
  const [r, g, b] = hexToRgb(h);
  return 0.2126 * srgbToLin(r) + 0.7152 * srgbToLin(g) + 0.0722 * srgbToLin(b);
}
function wcagRatio(fg, bg) {
  const l1 = relLum(fg);
  const l2 = relLum(bg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}
function apcaLc(fg, bg) {
  const yApca = (h) => {
    const [r, g, b] = hexToRgb(h).map((x) => x / 255);
    const y = 0.2126729 * (r ** 2.4) + 0.7151522 * (g ** 2.4) + 0.072175 * (b ** 2.4);
    return y > 0.022 ? y : y + (0.022 - y) ** 1.414;
  };
  const txtY = yApca(fg);
  const bgY = yApca(bg);
  if (Math.abs(bgY - txtY) < 0.0005) return 0;
  if (bgY > txtY) {
    const sapc = (bgY ** 0.56 - txtY ** 0.57) * 1.14;
    return sapc < 0.1 ? 0 : (sapc - 0.027) * 100;
  }
  const sapc = (bgY ** 0.65 - txtY ** 0.62) * 1.14;
  return sapc > -0.1 ? 0 : (sapc + 0.027) * 100;
}

test('W3C DTCG 2025.10 schema has 3 strict tiers, semantic descriptions, and decimal ratios', () => {
  const raw = JSON.parse(fs.readFileSync(path.resolve('tokens.dtcg.json'), 'utf8'));
  assert.ok(raw.global && raw.semantic && raw.component);

  const walk = (node, p, checkDesc) => {
    for (const [k, v] of Object.entries(node)) {
      if (k.startsWith('$')) continue;
      if (v && typeof v === 'object' && '$value' in v) {
        assert.ok(v.$type, `Missing $type at ${p}.${k}`);
        if (typeof v.$value === 'string') {
          assert.doesNotMatch(v.$value, /^\d+(\.\d+)?%$/, `Use pure decimal ratio instead of % at ${p}.${k}`);
        }
        if (checkDesc) {
          assert.ok(typeof v.$description === 'string' && v.$description.length >= 8, `Missing $description at ${p}.${k}`);
        }
      } else if (v && typeof v === 'object') {
        walk(v, `${p}.${k}`, checkDesc);
      }
    }
  };
  walk(raw.global, 'global', false);
  walk(raw.semantic, 'semantic', true);
  walk(raw.component, 'component', false);
});

test('WCAG 2.2 AA/AAA and APCA contrast hold across default, high-contrast, and colorblind-safe modes', () => {
  assert.deepEqual(TOKEN_MODES, ['default', 'high-contrast', 'colorblind-safe']);

  for (const mode of TOKEN_MODES) {
    const s = DESIGN_TOKENS[mode].semantic;
    const minText = mode === 'high-contrast' ? 7.0 : 4.5;

    assert.ok(wcagRatio(s['color.text.primary'], s['color.surface.menu.base']) >= minText, `${mode} primary/surface`);
    assert.ok(wcagRatio(s['color.text.secondary'], s['color.surface.menu.base']) >= minText, `${mode} secondary/surface`);
    assert.ok(wcagRatio(s['color.text.secondary'], s['color.surface.menu.elevated']) >= minText, `${mode} secondary/elevated`);
    assert.ok(wcagRatio(s['color.text.disabled'], s['color.surface.menu.base']) >= 3.0, `${mode} disabled legible`);
    assert.ok(wcagRatio(s['color.action.onPrimary'], s['color.action.primary']) >= minText, `${mode} onPrimary/primary`);
    assert.ok(wcagRatio(s['color.border.control'], s['color.surface.menu.base']) >= 3.0, `${mode} border control`);
    assert.ok(wcagRatio(s['color.focus.outer'], s['color.surface.menu.base']) >= 3.0, `${mode} focus ring`);
    assert.ok(wcagRatio(s['color.status.dangerText'], s['color.surface.menu.base']) >= minText, `${mode} danger no collapse`);
    assert.ok(wcagRatio(s['color.qte.anticipation'], s['color.bg.deep']) >= 4.5, `${mode} qte anticipation`);
    assert.ok(wcagRatio(s['color.qte.window'], s['color.bg.deep']) >= 4.5, `${mode} qte window`);
    assert.ok(wcagRatio(s['color.qte.urgent'], s['color.bg.deep']) >= 4.5, `${mode} qte urgent`);

    // APCA perceptual body contrast check on dark surface
    assert.ok(Math.abs(apcaLc(s['color.text.primary'], s['color.surface.menu.base'])) >= 90, `${mode} APCA primary`);
    assert.ok(Math.abs(apcaLc(s['color.text.secondary'], s['color.surface.menu.base'])) >= 60, `${mode} APCA secondary`);
  }
});

test('components.css has zero hardcoded hex/rgba/layout transitions and includes required media guards', () => {
  const css = fs.readFileSync(path.resolve('src/ui/components.css'), 'utf8');
  assert.equal((css.match(/#[0-9a-fA-F]{3,8}\b/g) || []).length, 0, 'Found hardcoded hex in components.css');
  assert.equal((css.match(/rgba?\(/g) || []).length, 0, 'Found hardcoded rgb/rgba in components.css');
  assert.equal((css.match(/transition[^;]*\b(width|height|top|left|right|bottom|margin|padding)\b/g) || []).length, 0, 'Found layout transition in components.css');
  assert.match(css, /@media\s*\(hover:\s*hover\)\s*and\s*\(pointer:\s*fine\)/, 'Missing fine-pointer hover guard');
  assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)/, 'Missing reduced-motion guard');
  const tokensCss = fs.readFileSync(path.resolve('src/ui/tokens.generated.css'), 'utf8');
  assert.match(tokensCss, /@media\s*\(forced-colors:\s*active\)/, 'Missing forced-colors fallback');
});
