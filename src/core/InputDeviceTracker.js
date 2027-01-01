/**
 * @module InputDeviceTracker
 * @description Detección en caliente del dispositivo de entrada activo
 * (`kbm`, `xbox`, `playstation`, `switch`, `touch`) mediante eventos DOM y polling
 * de la Gamepad API, con soporte de vibración háptica (`experiential`, `functional`, `off`)
 * y eventos de navegación de menú/QTE con nombres consistentes por plataforma.
 * @version 1.0.0
 */

/**
 * Clasifica la familia de un mando usando el `id` reportado por la Gamepad API.
 * @param {string} idStr
 * @returns {'xbox'|'playstation'|'switch'}
 */
export function detectGamepadFamily(idStr = '') {
  const s = String(idStr).toLowerCase();
  if (s.includes('dualsense') || s.includes('dualshock') || s.includes('playstation') || s.includes('sony') || s.includes('054c')) {
    return 'playstation';
  }
  if (s.includes('nintendo') || s.includes('switch') || s.includes('joy-con') || s.includes('pro controller') || s.includes('057e')) {
    return 'switch';
  }
  return 'xbox';
}

const STANDARD_BTN_MAP = Object.freeze({
  0: 'confirm',   // A (Xbox) / Cruz (PS) / B (Switch posicional)
  1: 'back',      // B (Xbox) / Círculo (PS) / A (Switch posicional)
  2: 'attack',    // X / Cuadrado / Y
  3: 'ability',   // Y / Triángulo / X
  4: 'tabPrev',   // LB / L1 / L
  5: 'tabNext',   // RB / R1 / R
  6: 'parry',     // LT / L2 / ZL
  7: 'interact',  // RT / R2 / ZR
  9: 'pause',     // Start / Options / +
  12: 'up',
  13: 'down',
  14: 'left',
  15: 'right'
});

export class InputDeviceTracker {
  /**
   * @param {Object} [options]
   * @param {Window|null} [options.win]
   * @param {string} [options.overrideFamily='auto']
   * @param {'experiential'|'functional'|'off'} [options.vibrationMode='functional']
   */
  constructor({
    win = typeof window !== 'undefined' ? window : null,
    overrideFamily = 'auto',
    vibrationMode = 'functional'
  } = {}) {
    this._win = win;
    /** @type {'kbm'|'xbox'|'playstation'|'switch'|'touch'} */
    this.detectedFamily = this._isInitialTouch() ? 'touch' : 'kbm';
    /** @type {'auto'|'kbm'|'xbox'|'playstation'|'switch'|'touch'} */
    this.overrideFamily = overrideFamily;
    /** @type {'experiential'|'functional'|'off'} */
    this.vibrationMode = vibrationMode;

    this._deviceListeners = new Set();
    this._actionListeners = new Set();
    this._prevButtons = new Map();
    this._pollRaf = null;
    this._lastAxisDir = null;
    this._lastAxisRepeatMs = 0;

    this._onKey = () => this._setDetected('kbm');
    this._onPointer = (e) => {
      if (e?.pointerType === 'touch') this._setDetected('touch');
      else if (e?.pointerType === 'mouse' || e?.pointerType === 'pen') this._setDetected('kbm');
    };
    this._onTouch = () => this._setDetected('touch');
    this._onGamepadConnected = (e) => {
      const fam = detectGamepadFamily(e?.gamepad?.id || '');
      this._setDetected(fam);
      this._startPolling();
    };

    if (this._win && typeof this._win.addEventListener === 'function') {
      this._win.addEventListener('keydown', this._onKey, { passive: true, capture: true });
      this._win.addEventListener('pointerdown', this._onPointer, { passive: true, capture: true });
      this._win.addEventListener('touchstart', this._onTouch, { passive: true, capture: true });
      this._win.addEventListener('gamepadconnected', this._onGamepadConnected, { passive: true });
      this._startPolling();
    }
  }

  /** @private */
  _isInitialTouch() {
    const nav = this._win?.navigator;
    if (!nav) return false;
    return /Android|webOS|iPhone|iPad|iPod/i.test(nav.userAgent || '') || Boolean(nav.userAgentData?.mobile);
  }

  /** Familia efectiva que deben mostrar los glifos UI/QTE. */
  getActiveFamily() {
    return this.overrideFamily && this.overrideFamily !== 'auto'
      ? this.overrideFamily
      : this.detectedFamily;
  }

  /** @param {'auto'|'kbm'|'xbox'|'playstation'|'switch'|'touch'} family */
  setOverrideFamily(family) {
    this.overrideFamily = family || 'auto';
    this._emitDevice();
  }

  /** @param {'experiential'|'functional'|'off'} mode */
  setVibrationMode(mode) {
    this.vibrationMode = mode || 'functional';
  }

  /** @private */
  _setDetected(family) {
    if (this.detectedFamily === family) return;
    this.detectedFamily = family;
    if (this.overrideFamily === 'auto') {
      this._emitDevice();
    }
  }

  /** @private */
  _emitDevice() {
    const active = this.getActiveFamily();
    for (const cb of this._deviceListeners) cb(active, this.detectedFamily);
  }

  /** @private */
  _emitAction(action, state, family) {
    for (const cb of this._actionListeners) cb({ action, state, family });
  }

  /** @private */
  _startPolling() {
    if (this._pollRaf !== null || !this._win || typeof this._win.requestAnimationFrame !== 'function') return;
    const poll = () => {
      this._pollGamepads();
      this._pollRaf = this._win.requestAnimationFrame(poll);
    };
    this._pollRaf = this._win.requestAnimationFrame(poll);
  }

  /** @private */
  _pollGamepads() {
    const nav = this._win?.navigator;
    if (!nav || typeof nav.getGamepads !== 'function') return;
    let pads;
    try {
      pads = nav.getGamepads();
    } catch (err) {
      // Entorno sin permisos de Gamepad API (ej. iframe sandbox)
      return;
    }
    if (!pads) return;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    for (let p = 0; p < pads.length; p++) {
      const gp = pads[p];
      if (!gp || !gp.buttons) continue;
      const fam = detectGamepadFamily(gp.id || '');
      const prev = this._prevButtons.get(gp.index) || [];

      for (let i = 0; i < gp.buttons.length; i++) {
        const pressed = Boolean(gp.buttons[i]?.pressed || gp.buttons[i]?.value > 0.5);
        const was = Boolean(prev[i]);
        prev[i] = pressed;
        const action = STANDARD_BTN_MAP[i];
        if (!action) continue;
        if (pressed && !was) {
          this._setDetected(fam);
          this._emitAction(action, 'down', fam);
        } else if (!pressed && was) {
          this._emitAction(action, 'up', fam);
        }
      }
      this._prevButtons.set(gp.index, prev);

      // Stick izquierdo para navegación direccional discreta con repetición suave
      const axX = gp.axes?.[0] || 0;
      const axY = gp.axes?.[1] || 0;
      let dir = null;
      if (axY < -0.58) dir = 'up';
      else if (axY > 0.58) dir = 'down';
      else if (axX < -0.58) dir = 'left';
      else if (axX > 0.58) dir = 'right';

      if (dir && (dir !== this._lastAxisDir || now - this._lastAxisRepeatMs > 280)) {
        this._lastAxisDir = dir;
        this._lastAxisRepeatMs = now;
        this._setDetected(fam);
        this._emitAction(dir, 'down', fam);
      } else if (!dir && this._lastAxisDir) {
        this._lastAxisDir = null;
      }
    }
  }

  /**
   * Dispara vibración háptica controlada respetando el ajuste del usuario.
   * @param {'ui'|'qte_cue'|'qte_success'|'qte_fail'} kind
   */
  triggerRumble(kind = 'qte_cue') {
    if (this.vibrationMode === 'off') return;
    if (this.vibrationMode === 'functional' && kind === 'ui') return;

    const presets = {
      ui:          { ms: 20, weak: 0.15, strong: 0.0 },
      qte_cue:     { ms: 65, weak: 0.35, strong: 0.18 },
      qte_success: { ms: 110, weak: 0.5, strong: 0.45 },
      qte_fail:    { ms: 140, weak: 0.6, strong: 0.3 }
    };
    const cfg = presets[kind] || presets.qte_cue;
    const nav = this._win?.navigator;

    if (nav && typeof nav.getGamepads === 'function') {
      try {
        const pads = nav.getGamepads() || [];
        for (const gp of pads) {
          if (gp?.vibrationActuator && typeof gp.vibrationActuator.playEffect === 'function') {
            gp.vibrationActuator.playEffect('dual-rumble', {
              duration: cfg.ms,
              weakMagnitude: cfg.weak,
              strongMagnitude: cfg.strong
            }).catch((err) => {
              console.debug('[InputDeviceTracker] Vibración no soportada por mando:', err?.message || err);
            });
          }
        }
      } catch (err) {
        console.debug('[InputDeviceTracker] Sin acceso a vibración Gamepad:', err?.message || err);
      }
    } else if (nav && typeof nav.vibrate === 'function') {
      try {
        nav.vibrate(cfg.ms);
      } catch (err) {
        console.debug('[InputDeviceTracker] vibrate() no disponible:', err?.message || err);
      }
    }
  }

  /** @param {(active: string, detected: string) => void} cb @returns {() => void} */
  onDeviceChange(cb) {
    this._deviceListeners.add(cb);
    return () => this._deviceListeners.delete(cb);
  }

  /** @param {(evt: { action: string, state: string, family: string }) => void} cb @returns {() => void} */
  onGamepadAction(cb) {
    this._actionListeners.add(cb);
    return () => this._actionListeners.delete(cb);
  }

  destroy() {
    if (this._pollRaf !== null && this._win?.cancelAnimationFrame) {
      this._win.cancelAnimationFrame(this._pollRaf);
      this._pollRaf = null;
    }
    if (this._win && typeof this._win.removeEventListener === 'function') {
      this._win.removeEventListener('keydown', this._onKey, true);
      this._win.removeEventListener('pointerdown', this._onPointer, true);
      this._win.removeEventListener('touchstart', this._onTouch, true);
      this._win.removeEventListener('gamepadconnected', this._onGamepadConnected);
    }
  }
}
