import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { I18nService, pseudolocalizeString } from '../src/i18n/I18nService.js';
import { computeSafeZoneRect, clampPointToSafeZone } from '../src/ui/SafeZoneLayout.js';

test('I18nService supports ICU named variables and pluralization', () => {
  const es = JSON.parse(fs.readFileSync(path.resolve('src/i18n/locales/es.json'), 'utf8'));
  const i18n = new I18nService({ locale: 'es', catalogs: { es } });

  assert.equal(i18n.t('menu.main.saveSummary', { profileName: 'Santi', cores: 0 }), 'Santi · Sin núcleos despertados');
  assert.equal(i18n.t('menu.main.saveSummary', { profileName: 'Santi', cores: 1 }), 'Santi · 1 núcleo despertado');
  assert.equal(i18n.t('menu.main.saveSummary', { profileName: 'Santi', cores: 3 }), 'Santi · 3 núcleos despertados');
});

test('Pseudolocalization expands +35%+, adds diacritics, brackets, and preserves {placeholders}', () => {
  const src = 'Última ubicación: {location}';
  const pseudo = pseudolocalizeString(src);
  assert.ok(pseudo.startsWith('[') && pseudo.endsWith(']'));
  assert.ok(pseudo.includes('{location}'), 'Placeholder must remain untouched');

  const basePlay = pseudolocalizeString('Play');
  assert.ok(basePlay.length >= 9, `Short label should expand significantly, got: ${basePlay}`);

  const longPhrase = 'Configuración de accesibilidad para combates';
  const expanded = pseudolocalizeString(longPhrase);
  const ratio = (expanded.length - 2) / longPhrase.length;
  assert.ok(ratio >= 1.35, `Expected >= 35% expansion, got ${(ratio * 100).toFixed(1)}% (${expanded})`);

  // Nested t() calls under pseudoloc must produce single outer brackets without nesting
  const es = JSON.parse(fs.readFileSync(path.resolve('src/i18n/locales/es.json'), 'utf8'));
  const i18nPseudo = new I18nService({ locale: 'es', catalogs: { es }, pseudoloc: true });
  const nested = i18nPseudo.t('common.device', { device: i18nPseudo.t('device.kbm') });
  assert.ok(nested.startsWith('[') && nested.endsWith(']'), `Expected outer brackets: ${nested}`);
  assert.equal(nested.slice(1, -1).includes('['), false, `Found nested '[' in pseudoloc string: ${nested}`);
  assert.equal(nested.slice(1, -1).includes(']'), false, `Found nested ']' in pseudoloc string: ${nested}`);
});

test('SafeZoneLayout caps 21:9 ultrawide to centered 16:9 and enforces 90% Title-Safe across 4 viewports + 9:16', () => {
  // 16:9 (1920x1080)
  const r169 = computeSafeZoneRect(1920, 1080, { safeZoneScale: 0.9 });
  assert.equal(r169.isUltrawide, false);
  assert.equal(r169.safeWidth, 1728);
  assert.equal(r169.safeHeight, 972);
  assert.equal(r169.safeX, 96);
  assert.equal(r169.safeY, 54);

  // 21:9 (2560x1080) -> frame capped to 16:9 (1920 wide) centered inside 2560!
  const r219 = computeSafeZoneRect(2560, 1080, { safeZoneScale: 0.9 });
  assert.equal(r219.isUltrawide, true);
  assert.equal(r219.frameWidth, 1920);
  assert.equal(r219.frameX, 320);
  assert.equal(r219.safeWidth, 1728);
  assert.equal(r219.safeX, 416);

  // 16:10 (1280x800)
  const r1610 = computeSafeZoneRect(1280, 800, { safeZoneScale: 0.9 });
  assert.equal(r1610.isUltrawide, false);
  assert.equal(r1610.safeWidth, 1152);
  assert.equal(r1610.safeHeight, 720);

  // 4:3 (1024x768)
  const r43 = computeSafeZoneRect(1024, 768, { safeZoneScale: 0.9 });
  assert.equal(r43.isUltrawide, false);
  assert.ok(r43.safeWidth <= 1024 && r43.safeHeight <= 768);

  // 9:16 mobile (390x844) with safe-area notch insets
  const rMob = computeSafeZoneRect(390, 844, { safeZoneScale: 0.95, insets: { top: 44, bottom: 34, left: 0, right: 0 } });
  assert.equal(rMob.isPortrait, true);
  assert.ok(rMob.safeY >= 44);
  assert.ok(rMob.safeY + rMob.safeHeight <= 810);

  // Clamping offscreen QTE anchor stays strictly inside safe zone
  const pt = clampPointToSafeZone(-200, 9999, r219, 64);
  assert.ok(pt.x >= r219.safeX + 64 && pt.x <= r219.safeX + r219.safeWidth - 64);
  assert.ok(pt.y >= r219.safeY + 64 && pt.y <= r219.safeY + r219.safeHeight - 64);
});
