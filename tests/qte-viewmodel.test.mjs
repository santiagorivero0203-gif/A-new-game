import { test } from 'node:test';
import assert from 'node:assert/strict';
import { QTEViewModel, QTE_PHASES, FlashSafetyGuard } from '../src/systems/QTEViewModel.js';
import { InputGlyphResolver, GLYPH_FAMILIES } from '../src/ui/InputGlyphResolver.js';

test('QTEViewModel enforces 1.0s anticipation, 1.5s active window, and zero early-press penalty', () => {
  let finalOutcome = null;
  const vm = new QTEViewModel({ settings: { qteWindowMultiplier: 1.0, gameSpeed: 1.0 } });
  vm.start({ action: 'dodge', mode: 'tap', onComplete: (o) => { finalOutcome = o; } });

  assert.equal(vm.getSnapshot().phase, QTE_PHASES.ANTICIPATION);
  assert.equal(vm.getSnapshot().anticipationSec, 1.0);
  assert.equal(vm.getSnapshot().windowDurationSec, 1.5);

  // Early press at 0.30s MUST be silently ignored with ZERO penalty
  vm.step(0.30);
  vm.handleActionDown('dodge');
  assert.equal(vm.getSnapshot().phase, QTE_PHASES.ANTICIPATION);
  assert.equal(vm.getSnapshot().bufferedInput, false);

  // Press at 0.85s (within 220ms buffer before window opens) MUST buffer and auto-resolve gold
  vm.step(0.55);
  vm.handleActionDown('dodge');
  assert.equal(vm.getSnapshot().bufferedInput, true);

  vm.step(0.16); // Crosses 1.0s -> ACTIVE -> immediately resolves buffered tap as gold -> RESOLVING
  assert.equal(vm.getSnapshot().phase, QTE_PHASES.RESOLVING);
  assert.equal(vm.getSnapshot().outcome.grade, 'gold');

  vm.step(0.25);
  assert.equal(vm.getSnapshot().phase, QTE_PHASES.IDLE);
  assert.equal(finalOutcome.status, 'success');
});

test('QTEViewModel supports unlimited window, mash->hold (<3s), hold->toggle, auto-complete, pause, and fair rewind', () => {
  const vm = new QTEViewModel({
    settings: { qteConvertMashToHold: true, qteConvertHoldToToggle: false, qteWindowMultiplier: 'unlimited' }
  });
  vm.start({ action: 'interact', mode: 'mash', holdDurationSec: 1.8 });
  assert.equal(vm.getSnapshot().effectiveMode, 'hold');
  assert.equal(vm.getSnapshot().windowDurationSec, Infinity);

  vm.step(1.0);
  assert.equal(vm.getSnapshot().phase, QTE_PHASES.ACTIVE);
  vm.handleActionDown('interact');
  vm.step(0.9);
  vm.pause();
  const heldAtPause = vm.getSnapshot().holdProgress;
  vm.step(5.0); // Frozen while paused
  assert.equal(vm.getSnapshot().holdProgress, heldAtPause);
  vm.resume();
  vm.step(0.95);
  assert.equal(vm.getSnapshot().outcome.status, 'success');

  // Hold -> Toggle conversion
  const vmToggle = new QTEViewModel({ settings: { qteConvertHoldToToggle: true, qteWindowMultiplier: 2.0 } });
  vmToggle.start({ action: 'parry', mode: 'hold', holdDurationSec: 1.2 });
  assert.equal(vmToggle.getSnapshot().effectiveMode, 'toggle');
  assert.equal(vmToggle.getSnapshot().windowDurationSec, 3.0);
  vmToggle.step(1.0);
  vmToggle.handleActionDown('parry');
  vmToggle.handleActionUp('parry'); // Does not cancel in toggle mode!
  vmToggle.step(1.25);
  assert.equal(vmToggle.getSnapshot().outcome.status, 'success');

  // Auto-complete
  const vmAuto = new QTEViewModel({ settings: { qteAutoComplete: true } });
  vmAuto.start({ action: 'attack', mode: 'tap' });
  vmAuto.step(0.5);
  assert.equal(vmAuto.getSnapshot().outcome.status, 'auto_completed');

  // Fair failure outcome (5s rewind instead of long cinematic)
  const vmFail = new QTEViewModel({ settings: { qteWindowMultiplier: 1.0, gameSpeed: 0.5 } });
  vmFail.start({ action: 'dodge', mode: 'tap', failureConsequence: 'checkpoint_rewind_5s' });
  vmFail.step(2.0); // At 0.5x speed, 2.0 real s = 1.0 game s -> opens window
  assert.equal(vmFail.getSnapshot().phase, QTE_PHASES.ACTIVE);
  vmFail.step(3.1); // At 0.5x speed, 3.1 real s = 1.55 game s -> fails fairly
  assert.equal(vmFail.getSnapshot().outcome.status, 'failed');
  assert.equal(vmFail.getSnapshot().outcome.rewindSec, 5);
});

test('QTEViewModel.cancel() immediately resets active or paused QTE to IDLE and releases shake suppression', () => {
  const shakeEvents = [];
  const vm = new QTEViewModel({ onShakeSuppressChange: (flag) => shakeEvents.push(flag) });
  vm.start({ action: 'dodge', mode: 'tap' });
  vm.step(0.4);
  vm.pause();
  assert.equal(vm.getSnapshot().phase, QTE_PHASES.PAUSED);
  assert.equal(vm.getSnapshot().active, true);

  vm.cancel();
  assert.equal(vm.getSnapshot().phase, QTE_PHASES.IDLE);
  assert.equal(vm.getSnapshot().active, false);
  assert.equal(shakeEvents[shakeEvents.length - 1], false);
});

test('FlashSafetyGuard enforces XAG v3.2 <= 3 flashes/s, < 20% screen area, and zero saturated red', () => {
  const guard = new FlashSafetyGuard();
  assert.equal(guard.evaluatePulse({ nowSec: 0.0, areaFraction: 0.5, colorHex: '#D4A349' }).clampedArea <= 0.12, true);
  assert.equal(guard.evaluatePulse({ nowSec: 0.2, areaFraction: 0.08, colorHex: '#E11D48' }).allowed, false); // Forbidden saturated red
  assert.equal(guard.evaluatePulse({ nowSec: 0.3, areaFraction: 0.08, colorHex: '#34D399' }).allowed, true);
  assert.equal(guard.evaluatePulse({ nowSec: 0.6, areaFraction: 0.08, colorHex: '#38BDF8' }).allowed, true);
  // 4th pulse inside 1s window MUST be blocked
  const fourth = guard.evaluatePulse({ nowSec: 0.8, areaFraction: 0.08, colorHex: '#D4A349' });
  assert.equal(fourth.allowed, false);
  assert.equal(fourth.reason, 'MAX_FLASH_RATE_EXCEEDED');
});

test('InputGlyphResolver resolves all 5 device families with strict platform terminology', () => {
  const resolver = new InputGlyphResolver();
  for (const fam of GLYPH_FAMILIES) {
    const g = resolver.resolve('confirm', fam);
    assert.equal(g.family, fam);
    assert.match(g.svgMarkup, /^<svg /);
    assert.ok(g.label.length > 0);
  }
  assert.equal(resolver.resolve('confirm', 'playstation').label, 'Cruz');
  assert.equal(resolver.resolve('back', 'playstation').label, 'Círculo');
  assert.equal(resolver.resolve('confirm', 'xbox').label, 'A');
  assert.equal(resolver.resolve('dodge', 'kbm').label, 'Espacio');
  assert.equal(resolver.resolve('attack', 'touch').label, 'ESPADA');
});
