/**
 * @module PropAnimator
 * @description Interpolador Zero-GC de animaciones físicas para props en `#main-canvas`.
 * Usa curvas de `EasingLut.js` para aplicar `squashX`, `stretchY`, `offsetY`, `shakeX`,
 * `glowPulse` y `lidAngle` sobre un pool fijo de 32 ranuras sin alocar objetos en runtime.
 * @author Be a Legend Team
 * @version 1.0.0
 */

import { easeOutBack } from '../render/EasingLut.js';

const MAX_ACTIVE_ANIMS = 32;

export class PropAnimator {
  constructor() {
    /** @type {Array<Object>} Pool pre-alocado Zero-GC */
    this._slots = Array.from({ length: MAX_ACTIVE_ANIMS }, () => ({
      active: false,
      prop: null,
      kind: 'bounce_press',
      elapsed: 0,
      duration: 0.45
    }));
  }

  /**
   * Dispara una micro-animación física sobre un `InteractableProp`.
   * @param {Object} prop
   * @param {'bounce_press'|'chest_bounce'|'shake_hit'|'sway_pulse'|'glow_flare'|'water_ripple_surge'} [kind='bounce_press']
   * @param {number} [duration=0.45]
   */
  trigger(prop, kind = 'bounce_press', duration = 0.45) {
    if (!prop) return;
    let slot = null;
    for (let i = 0; i < MAX_ACTIVE_ANIMS; i++) {
      if (this._slots[i].active && this._slots[i].prop === prop) {
        slot = this._slots[i];
        break;
      }
      if (!slot && !this._slots[i].active) slot = this._slots[i];
    }
    if (!slot) slot = this._slots[0];
    slot.active = true;
    slot.prop = prop;
    slot.kind = kind;
    slot.elapsed = 0;
    slot.duration = Math.max(0.18, duration);
  }

  /**
   * Actualiza todas las ranuras activas y escribe los desplazamientos en el objeto prop
   * (`_animOffsetY`, `_animShakeX`, `_animScaleX`, `_animScaleY`, `_animGlow`).
   * @param {number} dt
   */
  update(dt) {
    for (let i = 0; i < MAX_ACTIVE_ANIMS; i++) {
      const s = this._slots[i];
      if (!s.active) continue;
      s.elapsed += dt;
      const p = s.prop;
      if (!p || p.isDead) {
        s.active = false;
        s.prop = null;
        continue;
      }

      const t = Math.min(1, s.elapsed / s.duration);
      const decay = 1 - t;

      if (s.kind === 'shake_hit') {
        p._animShakeX = Math.round(Math.sin(t * Math.PI * 6) * 3 * decay);
        p._animOffsetY = 0;
        p._animScaleX = 1;
        p._animScaleY = 1;
        p._animGlow = decay * 0.4;
      } else if (s.kind === 'chest_bounce') {
        const pop = easeOutBack(Math.min(1, t * 1.4));
        p._animOffsetY = -Math.round(Math.sin(t * Math.PI) * 5);
        p._animScaleX = 1 + (1 - pop) * 0.14;
        p._animScaleY = 1 - (1 - pop) * 0.12;
        p._animShakeX = 0;
        p._animGlow = decay * 0.85;
      } else if (s.kind === 'sway_pulse') {
        p._animShakeX = Math.round(Math.sin(t * Math.PI * 4) * 2 * decay);
        p._animOffsetY = 0;
        p._animScaleX = 1;
        p._animScaleY = 1;
        p._animGlow = 0;
      } else if (s.kind === 'glow_flare' || s.kind === 'water_ripple_surge') {
        p._animShakeX = 0;
        p._animOffsetY = -Math.round(Math.sin(t * Math.PI) * 2);
        p._animScaleX = 1 + Math.sin(t * Math.PI) * 0.06;
        p._animScaleY = 1 - Math.sin(t * Math.PI) * 0.05;
        p._animGlow = Math.sin(t * Math.PI);
      } else {
        // bounce_press
        p._animShakeX = 0;
        p._animOffsetY = -Math.round(Math.sin(t * Math.PI) * 3);
        p._animScaleX = 1 + Math.sin(t * Math.PI) * 0.08;
        p._animScaleY = 1 - Math.sin(t * Math.PI) * 0.08;
        p._animGlow = decay * 0.3;
      }

      if (t >= 1) {
        p._animShakeX = 0;
        p._animOffsetY = 0;
        p._animScaleX = 1;
        p._animScaleY = 1;
        p._animGlow = 0;
        s.active = false;
        s.prop = null;
      }
    }
  }
}
