/**
 * @module ShowcaseOverlayController
 * @description Controlador unificado para las escenas de primer plano Tier 3 (`384×216`):
 * Herrería (`ForgeShowcaseStage`), Botica (`ApothecaryShowcaseStage`),
 * Posada (`InnShowcaseStage`) y Santuario (`ShrineShowcaseStage`).
 * Pausa el motor, repliega el HUD hacia las esquinas y gestiona `Escape` y limpieza.
 * @author Be a Legend Team
 * @version 1.0.0
 */

import { PixelStageCanvas } from '../render/PixelStageCanvas.js';

export class ShowcaseOverlayController {
  constructor() {
    this.overlay = null;
    this.canvas = null;
    this.pixelStage = null;
    this.activeStage = null;
    this.isOpen = false;
    this._factories = new Map();
    this._onCloseCb = null;
    this._onKeyDown = (e) => {
      if (!this.isOpen) return;
      if (e.code === 'Escape') {
        e.preventDefault();
        this.close();
      } else if (this.activeStage && typeof this.activeStage.onKeyDown === 'function') {
        this.activeStage.onKeyDown(e.code);
      }
    };
  }

  /**
   * Registra un constructor de stage Tier 3 por clave (`'forge'`, `'apothecary'`, `'inn'`, `'shrine'`).
   * @param {string} key
   * @param {Function} StageClass
   */
  register(key, StageClass) {
    this._factories.set(key, StageClass);
  }

  /** @private */
  _ensureDOM() {
    if (this.overlay) return true;
    this.overlay = document.getElementById('showcase-overlay');
    if (!this.overlay) return false;
    this.canvas = this.overlay.querySelector('#showcase-stage-canvas');
    if (this.canvas) {
      this.pixelStage = new PixelStageCanvas(this.canvas, 384, 216);
      this.canvas.addEventListener('pointerdown', (e) => {
        if (!this.isOpen || !this.activeStage || !this.pixelStage) return;
        const pt = this.pixelStage.clientToLogical(e.clientX, e.clientY);
        this.activeStage.onPointerDown?.(pt.x, pt.y);
      });
      this.canvas.addEventListener('pointermove', (e) => {
        if (!this.isOpen || !this.activeStage || !this.pixelStage) return;
        const pt = this.pixelStage.clientToLogical(e.clientX, e.clientY);
        this.activeStage.onPointerMove?.(pt.x, pt.y);
      });
      window.addEventListener('pointerup', () => {
        if (this.isOpen) this.activeStage?.onPointerUp?.();
      });
    }
    this.overlay.querySelector('#showcase-close-btn')?.addEventListener('click', () => this.close());
    window.addEventListener('keydown', this._onKeyDown);
    return true;
  }

  /**
   * Abre la escena de primer plano solicitada.
   * @param {string} key
   * @param {Object} deps
   * @param {Function} [onClose]
   */
  open(key, deps = {}, onClose = null) {
    if (!this._ensureDOM()) return false;
    const StageClass = this._factories.get(key);
    if (!StageClass) return false;

    if (this.activeStage) {
      this.activeStage.destroy?.();
      this.activeStage = null;
    }

    this._onCloseCb = typeof onClose === 'function' ? onClose : null;
    this.overlay.classList.remove('theme-forge', 'theme-apothecary', 'theme-inn', 'theme-shrine', 'is-ritual');
    this.overlay.classList.add(`theme-${key}`);
    this.overlay.classList.remove('hidden');
    document.body.classList.add('showcase-active');

    this.activeStage = new StageClass(this, this.overlay, deps);
    this.activeStage.mount?.();
    this.isOpen = true;

    if (this.pixelStage) {
      this.pixelStage.start((ctx, dt, w, h) => {
        if (!this.activeStage) return;
        this.activeStage.update?.(dt);
        this.activeStage.render?.(ctx, w, h);
      });
    }
    return true;
  }

  /** Cierra la escena activa y restaura el HUD. */
  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    if (this.pixelStage) this.pixelStage.stop();
    if (this.activeStage) {
      this.activeStage.destroy?.();
      this.activeStage = null;
    }
    this.overlay?.classList.add('hidden');
    this.overlay?.classList.remove('is-ritual');
    document.body.classList.remove('showcase-active');
    const cb = this._onCloseCb;
    this._onCloseCb = null;
    if (cb) cb();
  }
}
