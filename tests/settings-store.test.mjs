import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SettingsStore, SETTINGS_STORAGE_KEY, LEGACY_KEYS } from '../src/core/SettingsStore.js';

function createMemStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    _map: map
  };
}

test('SettingsStore migrates legacy keys non-destructively and clamps out-of-range values', () => {
  const storage = createMemStorage({
    [LEGACY_KEYS.AUDIO_MUTED]: 'true',
    [LEGACY_KEYS.QTE_ASSIST]: '1',
    [LEGACY_KEYS.UI_PREFS]: JSON.stringify({ minimapCollapsed: true })
  });
  const store = new SettingsStore({ storage, win: null, logger: { warn() {} } });

  assert.equal(store.migratedFromLegacy, true);
  assert.equal(store.get('audioMuted'), true);
  assert.equal(store.get('qteWindowMultiplier'), 1.5);
  assert.equal(store.get('minimapCollapsed'), true);
  assert.ok(storage.getItem(SETTINGS_STORAGE_KEY));

  // Clamping checks
  store.set('textScale', 4.5);
  assert.equal(store.get('textScale'), 2.0);
  store.set('gameSpeed', 0.1);
  assert.equal(store.get('gameSpeed'), 0.5);
  store.set('safeZoneScale', 0.4);
  assert.equal(store.get('safeZoneScale'), 0.85);
});

test('SettingsStore recovers cleanly from corrupt JSON and reports structured error', () => {
  const warnings = [];
  const storage = createMemStorage({ [SETTINGS_STORAGE_KEY]: '{not-valid-json' });
  const store = new SettingsStore({ storage, win: null, logger: { warn: (...args) => warnings.push(args) } });

  assert.equal(store.lastError?.code, 'STORAGE_CORRUPT_JSON');
  assert.equal(store.get('theme'), 'default');
  assert.equal(warnings.length, 1);
});

test('SettingsStore never silences QuotaExceededError and notifies error subscribers', () => {
  const mem = createMemStorage();
  const failingStorage = {
    getItem: (k) => mem.getItem(k),
    setItem: () => {
      const err = new Error('Quota exceeded');
      err.name = 'QuotaExceededError';
      throw err;
    }
  };
  const errors = [];
  const warnings = [];
  const store = new SettingsStore({
    storage: failingStorage,
    win: null,
    logger: { warn: (...args) => warnings.push(args) }
  });
  store.onError((err) => errors.push(err));

  const saved = store.set('theme', 'high-contrast');
  assert.equal(saved, false);
  assert.equal(store.get('theme'), 'high-contrast'); // State kept in memory
  assert.equal(store.lastError?.code, 'STORAGE_QUOTA_EXCEEDED');
  assert.equal(errors[errors.length - 1]?.code, 'STORAGE_QUOTA_EXCEEDED');
  assert.ok(warnings.length >= 1);
});
