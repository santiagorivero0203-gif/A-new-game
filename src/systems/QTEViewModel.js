/**
 * @module QTEViewModel
 * @description Motor QTE determinista de nivel AAA / XAG v3.2 (Critical Human-Review Path A).
 * - Sin dependencias de DOM (testeable 100% headless en Node).
 * - Anillo de anticipación obligatorio de `1.0 s` antes de abrir la ventana.
 * - Ventana activa estándar de `1.5 s` * multiplicador (`1.0x | 1.5x | 2.0x | 'unlimited'`).
 * - Input buffering (`220 ms` finales de anticipación) y **cero penalización por pulsación temprana**.
 * - Mapeo consistente por acción lógica (`attack | dodge | parry | interact | ability`).
 * - Conversión global: `mash -> hold` (`1.8 s < 3.0 s`), `hold -> toggle` y `auto-complete`.
 * - Pausa libre que congela con exactitud temporizadores y progreso.
 * - `FlashSafetyGuard` (XAG v3.2): `<= 3 destellos/s`, `< 20%` área, cero rojo saturado.
 * @version 3.0.0
 */

export const QTE_PHASES = Object.freeze({
  IDLE: 'IDLE',
  ANTICIPATION: 'ANTICIPATION',
  ACTIVE: 'ACTIVE',
  RESOLVING: 'RESOLVING',
  PAUSED: 'PAUSED'
});

export const QTE_CONSTANTS = Object.freeze({
  ANTICIPATION_SEC: 1.0,
  BASE_WINDOW_SEC: 1.5,
  AUTO_ANTICIPATION_SEC: 0.45,
  BUFFER_WINDOW_SEC: 0.22,
  HOLD_FILL_SEC: 1.8,        // Estrictamente < 3.0 s
  RESOLVE_SEC: 0.22,
  MASH_TARGET_PRESSES: 5,
  MAX_FLASH_PER_SEC: 3,
  MAX_FLASH_AREA_FRACTION: 0.12 // Estrictamente < 0.20 (20%)
});

function hexToHsl(hex) {
  if (typeof hex !== 'string') return { h: 0, s: 0, l: 0 };
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return { h: 0, s: 0, l: 0 };
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) * 0.5;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return { h: h * 60, s, l };
}

/**
 * Guardián médico de fotosensibilidad (XAG v3.2).
 */
export class FlashSafetyGuard {
  constructor() {
    /** @type {number[]} Marcas temporales (segundos) de destellos permitidos */
    this._timestamps = [];
  }

  /**
   * Comprueba si un color está prohibido por ser rojo saturado (riesgo fotosensible).
   * @param {string} hexColor
   * @returns {boolean}
   */
  isForbiddenSaturatedRed(hexColor) {
    const { h, s, l } = hexToHsl(hexColor);
    const isRedHue = h <= 15 || h >= 345;
    return isRedHue && s >= 0.6 && l >= 0.2 && l <= 0.68;
  }

  /**
   * Evalúa si se puede emitir un pulso visual en `nowSec` respetando <= 3 Hz,
   * área < 20% y ausencia de rojo saturado.
   * @param {{ nowSec: number, areaFraction: number, colorHex?: string }} pulse
   * @returns {{ allowed: boolean, reason: string, rateHz: number, clampedArea: number }}
   */
  evaluatePulse({ nowSec, areaFraction, colorHex = '#D4A349' }) {
    const cutoff = nowSec - 1.0;
    this._timestamps = this._timestamps.filter((ts) => ts > cutoff);

    if (colorHex && this.isForbiddenSaturatedRed(colorHex)) {
      return { allowed: false, reason: 'FORBIDDEN_SATURATED_RED', rateHz: this._timestamps.length, clampedArea: 0 };
    }
    if (this._timestamps.length >= QTE_CONSTANTS.MAX_FLASH_PER_SEC) {
      return { allowed: false, reason: 'MAX_FLASH_RATE_EXCEEDED', rateHz: this._timestamps.length, clampedArea: 0 };
    }
    const maxSafe = Math.min(QTE_CONSTANTS.MAX_FLASH_AREA_FRACTION, 0.199);
    const clampedArea = Math.max(0, Math.min(maxSafe, Number(areaFraction) || 0));
    this._timestamps.push(nowSec);
    return { allowed: true, reason: 'OK', rateHz: this._timestamps.length, clampedArea };
  }

  /** @param {number} nowSec @returns {number} Destellos en el último segundo */
  getCurrentRate(nowSec) {
    const cutoff = nowSec - 1.0;
    this._timestamps = this._timestamps.filter((ts) => ts > cutoff);
    return this._timestamps.length;
  }

  reset() {
    this._timestamps = [];
  }
}

export class QTEViewModel {
  /**
   * @param {Object} [options]
   * @param {Object} [options.settings] - Snapshot inicial compatible con `SettingsStore`.
   * @param {(phase: string) => void} [options.onCue]
   * @param {(kind: string) => void} [options.onRumble]
   * @param {(suppressed: boolean) => void} [options.onShakeSuppressChange]
   */
  constructor(options = {}) {
    this.settings = {
      qteWindowMultiplier: 1.0,
      qtePositionMode: 'anchored',
      qteScrim: 'medium',
      qteGlyphSize: 'm',
      qteConvertMashToHold: true,
      qteConvertHoldToToggle: false,
      qteAutoComplete: false,
      gameSpeed: 1.0,
      reducedMotion: false,
      ...(options.settings || {})
    };
    this._onCue = typeof options.onCue === 'function' ? options.onCue : null;
    this._onRumble = typeof options.onRumble === 'function' ? options.onRumble : null;
    this._onShakeSuppressChange = typeof options.onShakeSuppressChange === 'function' ? options.onShakeSuppressChange : null;

    this.flashGuard = new FlashSafetyGuard();
    this._clockSec = 0;
    this._phase = QTE_PHASES.IDLE;
    this._resumePhase = null;
    this._activePrompt = null;
    this._lastOutcome = null;
    this._listeners = new Set();
  }

  /** Sincroniza ajustes en caliente desde `SettingsStore`. */
  applySettings(settingsSnap) {
    if (!settingsSnap) return;
    this.settings = { ...this.settings, ...settingsSnap };
    this._emit();
  }

  /**
   * Resuelve el modo efectivo tras aplicar conversiones globales de accesibilidad.
   * @param {'tap'|'mash'|'hold'} requestedMode
   * @returns {'tap'|'hold'|'toggle'|'mash'|'auto'}
   */
  resolveEffectiveMode(requestedMode) {
    if (this.settings.qteAutoComplete) return 'auto';
    if (requestedMode === 'mash') {
      if (this.settings.qteConvertMashToHold) {
        return this.settings.qteConvertHoldToToggle ? 'toggle' : 'hold';
      }
      return 'mash';
    }
    if (requestedMode === 'hold') {
      return this.settings.qteConvertHoldToToggle ? 'toggle' : 'hold';
    }
    return 'tap';
  }

  /** Calcula la duración de ventana activa según multiplicador de accesibilidad. */
  getWindowDurationSec(baseSec = QTE_CONSTANTS.BASE_WINDOW_SEC) {
    const mult = this.settings.qteWindowMultiplier;
    if (mult === 'unlimited') return Infinity;
    const numeric = Number(mult);
    return baseSec * (Number.isFinite(numeric) && numeric >= 1 ? numeric : 1.0);
  }

  /**
   * Inicia un QTE determinista con anticipación obligatoria de 1.0 s.
   * @param {Object} cfg
   * @param {string} [cfg.id]
   * @param {'attack'|'dodge'|'parry'|'interact'|'ability'} [cfg.action='dodge']
   * @param {'tap'|'mash'|'hold'} [cfg.mode='tap']
   * @param {string} [cfg.direction='▲']
   * @param {{ x: number, y: number }|null} [cfg.worldTarget=null]
   * @param {'branch'|'tactical_damage'|'checkpoint_rewind_5s'} [cfg.failureConsequence='checkpoint_rewind_5s']
   * @param {number} [cfg.holdDurationSec=1.8]
   * @param {number} [cfg.windowBaseSec=1.5]
   * @param {(outcome: Object) => void} [cfg.onComplete]
   */
  start(cfg = {}) {
    const effectiveMode = this.resolveEffectiveMode(cfg.mode || 'tap');
    const anticipationSec = effectiveMode === 'auto'
      ? QTE_CONSTANTS.AUTO_ANTICIPATION_SEC
      : QTE_CONSTANTS.ANTICIPATION_SEC;
    const windowBase = cfg.windowBaseSec || QTE_CONSTANTS.BASE_WINDOW_SEC;
    const windowDurationSec = this.getWindowDurationSec(windowBase);
    const holdDurationSec = Math.min(2.9, Math.max(0.6, Number(cfg.holdDurationSec) || QTE_CONSTANTS.HOLD_FILL_SEC));

    this._activePrompt = {
      id: cfg.id || `qte_${Date.now()}`,
      action: cfg.action || 'dodge',
      requestedMode: cfg.mode || 'tap',
      effectiveMode,
      direction: cfg.direction || '▲',
      worldTarget: cfg.worldTarget || null,
      failureConsequence: cfg.failureConsequence || 'checkpoint_rewind_5s',
      anticipationSec,
      windowDurationSec,
      holdDurationSec,
      elapsed: 0,
      holdProgress: 0,
      isHolding: false,
      toggleActive: false,
      mashCount: 0,
      bufferedInput: false,
      outcome: null,
      onComplete: typeof cfg.onComplete === 'function' ? cfg.onComplete : null
    };
    this._phase = QTE_PHASES.ANTICIPATION;
    this._resumePhase = null;
    this._onShakeSuppressChange?.(true);
    this._onCue?.('anticipation');
    this._onRumble?.('qte_cue');
    this.flashGuard.evaluatePulse({ nowSec: this._clockSec, areaFraction: 0.08, colorHex: '#D4A349' });
    this._emit();
  }

  /** Pausa el QTE preservando exactamente los contadores y progreso. */
  pause() {
    if (this._phase === QTE_PHASES.IDLE || this._phase === QTE_PHASES.PAUSED) return;
    this._resumePhase = this._phase;
    this._phase = QTE_PHASES.PAUSED;
    this._emit();
  }

  /** Reanuda un QTE pausado exactamente donde quedó. */
  resume() {
    if (this._phase !== QTE_PHASES.PAUSED) return;
    this._phase = this._resumePhase || QTE_PHASES.ACTIVE;
    this._resumePhase = null;
    this._emit();
  }

  /**
   * Avanza la simulación de manera determinista (`rawDt` en segundos).
   * Respeta el ajuste de accesibilidad `gameSpeed` (50%–100%).
   * @param {number} rawDt
   */
  step(rawDt) {
    const dt = Math.max(0, Number(rawDt) || 0);
    this._clockSec += dt;
    if (!this._activePrompt || this._phase === QTE_PHASES.IDLE || this._phase === QTE_PHASES.PAUSED) {
      return this.getSnapshot();
    }

    const speed = Math.max(0.5, Math.min(1.0, Number(this.settings.gameSpeed) || 1.0));
    const scaledDt = dt * speed;
    const p = this._activePrompt;

    if (this._phase === QTE_PHASES.ANTICIPATION) {
      p.elapsed += scaledDt;
      if (p.elapsed >= p.anticipationSec) {
        p.elapsed = 0;
        this._phase = QTE_PHASES.ACTIVE;
        this._onCue?.('window_open');
        this._onRumble?.('qte_cue');
        this.flashGuard.evaluatePulse({ nowSec: this._clockSec, areaFraction: 0.1, colorHex: '#34D399' });

        if (p.effectiveMode === 'auto') {
          this._finish('auto_completed', 'auto');
        } else if (p.bufferedInput && (p.effectiveMode === 'tap' || p.effectiveMode === 'toggle')) {
          p.bufferedInput = false;
          if (p.effectiveMode === 'tap') {
            this._finish('success', 'gold');
          } else {
            p.toggleActive = true;
          }
        }
      }
    } else if (this._phase === QTE_PHASES.ACTIVE) {
      p.elapsed += scaledDt;

      if (p.effectiveMode === 'hold' && p.isHolding) {
        p.holdProgress = Math.min(1, p.holdProgress + scaledDt / p.holdDurationSec);
        this._onCue?.('progress_tick');
        if (p.holdProgress >= 1) {
          this._finish('success', 'gold');
        }
      } else if (p.effectiveMode === 'toggle' && p.toggleActive) {
        p.holdProgress = Math.min(1, p.holdProgress + scaledDt / p.holdDurationSec);
        this._onCue?.('progress_tick');
        if (p.holdProgress >= 1) {
          this._finish('success', 'gold');
        }
      }

      if (this._phase === QTE_PHASES.ACTIVE && Number.isFinite(p.windowDurationSec) && p.elapsed >= p.windowDurationSec) {
        // Solo fallar si el jugador no completó el objetivo antes de expirar la ventana activa
        if (p.effectiveMode === 'hold' && p.holdProgress >= 0.72) {
          this._finish('success', 'bronze');
        } else {
          this._finish('failed', 'miss');
        }
      }
    } else if (this._phase === QTE_PHASES.RESOLVING) {
      p.elapsed += dt;
      if (p.elapsed >= QTE_CONSTANTS.RESOLVE_SEC) {
        const doneOutcome = p.outcome;
        const cb = p.onComplete;
        this._activePrompt = null;
        this._phase = QTE_PHASES.IDLE;
        this._onShakeSuppressChange?.(false);
        this._emit();
        if (cb) cb(doneOutcome);
        return this.getSnapshot();
      }
    }

    this._emit();
    return this.getSnapshot();
  }

  /**
   * Registra la pulsación inicial del comando mapeado.
   * - Durante `ANTICIPATION`: **cero penalización**. Si está en los últimos `220 ms`,
   *   activa `bufferedInput` para responder al instante al abrir la ventana.
   * @param {string} action
   */
  handleActionDown(action) {
    const p = this._activePrompt;
    if (!p || action !== p.action) return false;
    if (this._phase === QTE_PHASES.PAUSED || this._phase === QTE_PHASES.RESOLVING || this._phase === QTE_PHASES.IDLE) {
      return false;
    }

    if (this._phase === QTE_PHASES.ANTICIPATION) {
      const remaining = p.anticipationSec - p.elapsed;
      if (remaining <= QTE_CONSTANTS.BUFFER_WINDOW_SEC) {
        p.bufferedInput = true;
        this._emit();
      }
      // Nunca penalizar al jugador por anticiparse!
      return true;
    }

    // ACTIVE
    if (p.effectiveMode === 'tap') {
      const ratio = Number.isFinite(p.windowDurationSec) ? p.elapsed / p.windowDurationSec : 0.2;
      const grade = ratio <= 0.45 ? 'gold' : ratio <= 0.78 ? 'silver' : 'bronze';
      this._finish('success', grade);
      return true;
    }
    if (p.effectiveMode === 'hold') {
      p.isHolding = true;
      this._emit();
      return true;
    }
    if (p.effectiveMode === 'toggle') {
      p.toggleActive = !p.toggleActive;
      this._emit();
      return true;
    }
    if (p.effectiveMode === 'mash') {
      p.mashCount += 1;
      p.holdProgress = Math.min(1, p.mashCount / QTE_CONSTANTS.MASH_TARGET_PRESSES);
      this._onCue?.('progress_tick');
      if (p.mashCount >= QTE_CONSTANTS.MASH_TARGET_PRESSES) {
        this._finish('success', 'gold');
      } else {
        this._emit();
      }
      return true;
    }
    return false;
  }

  /**
   * Registra liberación del comando físico (usado en modo `hold`).
   * @param {string} action
   */
  handleActionUp(action) {
    const p = this._activePrompt;
    if (!p || action !== p.action) return;
    if (p.effectiveMode === 'hold') {
      p.isHolding = false;
      this._emit();
    }
  }

  /** Omite el QTE de forma limpia (ej. accesibilidad). */
  skip() {
    if (!this._activePrompt || this._phase === QTE_PHASES.IDLE) return;
    this._finish('skipped', 'bronze');
  }

  /**
   * Cancela y desmonta de inmediato cualquier QTE activo sin fase RESOLVING
   * (usado al cerrar la Sala de Prueba QTE o cambiar de pantalla).
   */
  cancel() {
    if (!this._activePrompt && this._phase === QTE_PHASES.IDLE) return;
    this._activePrompt = null;
    this._phase = QTE_PHASES.IDLE;
    this._resumePhase = null;
    this._onShakeSuppressChange?.(false);
    this._emit();
  }

  /** @private */
  _finish(status, grade) {
    const p = this._activePrompt;
    if (!p) return;
    const isFail = status === 'failed';
    const outcome = {
      id: p.id,
      action: p.action,
      status,
      grade,
      consequence: isFail ? p.failureConsequence : 'none',
      rewindSec: isFail && p.failureConsequence === 'checkpoint_rewind_5s' ? 5 : 0
    };
    p.outcome = outcome;
    p.elapsed = 0;
    p.isHolding = false;
    p.toggleActive = false;
    this._lastOutcome = outcome;
    this._phase = QTE_PHASES.RESOLVING;
    this._onCue?.(isFail ? 'fail' : 'success');
    this._onRumble?.(isFail ? 'qte_fail' : 'qte_success');
    this.flashGuard.evaluatePulse({
      nowSec: this._clockSec,
      areaFraction: 0.11,
      colorHex: isFail ? '#FF8A65' : '#34D399'
    });
    this._emit();
  }

  /** @returns {Object} Snapshot inmutable para la vista. */
  getSnapshot() {
    const p = this._activePrompt;
    const activePhase = this._phase === QTE_PHASES.PAUSED ? (this._resumePhase || QTE_PHASES.ACTIVE) : this._phase;
    const antProgress = p && activePhase === QTE_PHASES.ANTICIPATION
      ? Math.max(0, Math.min(1, p.elapsed / p.anticipationSec))
      : (p ? 1 : 0);
    const winProgress = p && activePhase === QTE_PHASES.ACTIVE && Number.isFinite(p.windowDurationSec)
      ? Math.max(0, Math.min(1, p.elapsed / p.windowDurationSec))
      : 0;
    const isUrgent = Boolean(p && activePhase === QTE_PHASES.ACTIVE && Number.isFinite(p.windowDurationSec) && winProgress >= 0.67);

    return Object.freeze({
      phase: this._phase,
      visualPhase: activePhase,
      active: this._phase !== QTE_PHASES.IDLE,
      paused: this._phase === QTE_PHASES.PAUSED,
      action: p?.action || null,
      effectiveMode: p?.effectiveMode || 'tap',
      direction: p?.direction || '▲',
      worldTarget: p?.worldTarget || null,
      anticipationSec: p?.anticipationSec ?? QTE_CONSTANTS.ANTICIPATION_SEC,
      windowDurationSec: p?.windowDurationSec ?? QTE_CONSTANTS.BASE_WINDOW_SEC,
      anticipationProgress: antProgress,
      windowProgress: winProgress,
      holdProgress: p?.holdProgress ?? 0,
      bufferedInput: Boolean(p?.bufferedInput),
      toggleActive: Boolean(p?.toggleActive),
      isUrgent,
      outcome: p?.outcome || this._lastOutcome,
      flashRateHz: this.flashGuard.getCurrentRate(this._clockSec),
      positionMode: this.settings.qtePositionMode,
      scrim: this.settings.qteScrim,
      glyphSize: this.settings.qteGlyphSize
    });
  }

  subscribe(cb) {
    this._listeners.add(cb);
    return () => this._listeners.delete(cb);
  }

  _emit() {
    const snap = this.getSnapshot();
    for (const cb of this._listeners) cb(snap);
  }
}
