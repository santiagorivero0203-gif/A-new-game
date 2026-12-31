/**
 * @module HoldConfirmButton
 * @description Componente reutilizable de confirmación mantenida (`0.45 s`).
 * Soporta puntero (`pointerdown`/`pointerup`/`pointercancel`), táctil y teclado (`Space`/`Enter`).
 * Anima `stroke-dashoffset` del contorno de latón SVG `#D4A349` y cancela limpiamente al soltar antes.
 * @author Be a Legend Team
 * @version 1.0.0
 */

export class HoldConfirmButton {
  /**
   * @param {HTMLElement|null} buttonEl
   * @param {Object} [opts]
   * @param {number} [opts.holdMs=450]
   * @param {() => void} [opts.onComplete]
   * @param {() => boolean} [opts.canConfirm]
   * @param {Object|null} [opts.audioManager]
   */
  constructor(buttonEl, opts = {}) {
    this.el = buttonEl;
    this.holdMs = Math.max(200, opts.holdMs || 450);
    this.onComplete = typeof opts.onComplete === 'function' ? opts.onComplete : null;
    this.canConfirm = typeof opts.canConfirm === 'function' ? opts.canConfirm : () => true;
    this.audioManager = opts.audioManager || null;
    this._rect = buttonEl ? buttonEl.querySelector('.hold-progress-ring rect') : null;
    this._holding = false;
    this._progress = 0;
    this._raf = null;
    this._lastTs = 0;
    this._perimeter = 264;
    if (this._rect) {
      this._rect.style.strokeDasharray = String(this._perimeter);
      this._rect.style.strokeDashoffset = String(this._perimeter);
    }
    this._bindEvents();
  }

  /** @private */
  _bindEvents() {
    if (!this.el) return;
    this._onDown = (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      if (!this.canConfirm()) return;
      e.preventDefault();
      this.startHold();
    };
    this._onUp = () => this.cancelHold();
    this._onKeyDown = (e) => {
      if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat && this.el && document.activeElement === this.el) {
        if (!this.canConfirm()) return;
        e.preventDefault();
        this.startHold();
      }
    };
    this._onKeyUp = (e) => {
      if (e.code === 'Space' || e.code === 'Enter') this.cancelHold();
    };
    this.el.addEventListener('pointerdown', this._onDown);
    this.el.addEventListener('pointerup', this._onUp);
    this.el.addEventListener('pointercancel', this._onUp);
    this.el.addEventListener('pointerleave', this._onUp);
    this.el.addEventListener('keydown', this._onKeyDown);
    this.el.addEventListener('keyup', this._onKeyUp);
  }

  /** Inicia el llenado de progreso de confirmación mantenida. */
  startHold() {
    if (this._holding || !this.canConfirm()) return;
    this._holding = true;
    this._progress = 0;
    this._lastTs = performance.now();
    this.el?.classList.add('is-holding');
    this.audioManager?.playLockClick?.();

    const step = (now) => {
      if (!this._holding) return;
      const dtMs = Math.min(50, Math.max(1, now - this._lastTs));
      this._lastTs = now;
      this._progress = Math.min(1, this._progress + dtMs / this.holdMs);
      this._syncRing();
      if (this._progress >= 1) {
        this._holding = false;
        this.el?.classList.remove('is-holding');
        this._progress = 0;
        this._syncRing();
        if (this.onComplete) this.onComplete();
        return;
      }
      this._raf = requestAnimationFrame(step);
    };
    this._raf = requestAnimationFrame(step);
  }

  /** Cancela limpiamente sin activar la acción. */
  cancelHold() {
    if (!this._holding && this._progress === 0) return;
    this._holding = false;
    this._progress = 0;
    this.el?.classList.remove('is-holding');
    if (this._raf !== null) {
      cancelAnimationFrame(this._raf);
      this._raf = null;
    }
    this._syncRing();
  }

  /** @private */
  _syncRing() {
    if (!this._rect) return;
    this._rect.style.strokeDashoffset = String(Math.round(this._perimeter * (1 - this._progress)));
  }

  /** Libera listeners al desmontar. */
  destroy() {
    this.cancelHold();
    if (!this.el) return;
    this.el.removeEventListener('pointerdown', this._onDown);
    this.el.removeEventListener('pointerup', this._onUp);
    this.el.removeEventListener('pointercancel', this._onUp);
    this.el.removeEventListener('pointerleave', this._onUp);
    this.el.removeEventListener('keydown', this._onKeyDown);
    this.el.removeEventListener('keyup', this._onKeyUp);
  }
}
