/**
 * @module UIAudioBridge
 * @description Puente de audio de interfaz con rate-limiting y duración <= 100 ms
 * para hover, focus, press, back, error y señales acústicas diferenciadas de QTE.
 * @version 1.0.0
 */

export class UIAudioBridge {
  /**
   * @param {import('../core/AudioManager.js').AudioManager|null} [audioManager=null]
   */
  constructor(audioManager = null) {
    this.audioManager = audioManager;
    this._lastHoverMs = 0;
    this._lastFocusMs = 0;
    this._lastPressMs = 0;
  }

  _now() {
    return typeof performance !== 'undefined' ? performance.now() : Date.now();
  }

  /** Audio breve de Hover (<= 55 ms) con rate-limiting de 65 ms. */
  hover() {
    const now = this._now();
    if (now - this._lastHoverMs < 65) return;
    this._lastHoverMs = now;
    this.audioManager?.playUiHover?.();
  }

  /** Audio breve de Focus (<= 60 ms) distinto de Hover con rate-limiting de 60 ms. */
  focus() {
    const now = this._now();
    if (now - this._lastFocusMs < 60) return;
    this._lastFocusMs = now;
    this.audioManager?.playUiFocus?.();
  }

  /** Audio breve táctil de confirmación Pressed (<= 65 ms). */
  press() {
    const now = this._now();
    if (now - this._lastPressMs < 45) return;
    this._lastPressMs = now;
    this.audioManager?.playUiPress?.();
  }

  /** Audio de retorno/cierre modal. */
  back() {
    this.audioManager?.playUiBack?.();
  }

  /** Audio discreto de error o acción bloqueada. */
  error() {
    this.audioManager?.playUiError?.();
  }

  /**
   * Señales sonoras diferenciadas para redundancia sensorial de QTEs.
   * @param {'anticipation'|'window_open'|'progress_tick'|'success'|'fail'} phase
   */
  qteCue(phase) {
    this.audioManager?.playQteCue?.(phase);
  }
}
