/**
 * @module ObjectActionModal
 * @description Contenedor fino v3 que monta dinámicamente cualquier subclase de `BasePixelStage`
 * (`320×190` en `PixelStageCanvas`), unificando entrada de ratón, táctil y teclado.
 * Mantiene compatibilidad total con las variantes heredadas (`signpost`, `vow_stele`, `campfire`).
 * @author Be a Legend Team
 * @version 3.0.0
 */

import { PixelStageCanvas } from '../render/PixelStageCanvas.js';
import { SignpostStage } from './stages/SignpostStage.stage.js';
import { VowSteleStage } from './stages/VowSteleStage.stage.js';
import { CampfireStage } from './stages/CampfireStage.stage.js';
import { BedRestStage } from './stages/BedRestStage.stage.js';
import { ArchiveStage } from './stages/ArchiveStage.stage.js';
import { CartographyStage } from './stages/CartographyStage.stage.js';
import { MuralCleanStage } from './stages/MuralCleanStage.stage.js';
import { LockTumblerStage } from './stages/LockTumblerStage.stage.js';
import { RackInspectStage } from './stages/RackInspectStage.stage.js';
import { ExtractionStage } from './stages/ExtractionStage.stage.js';

const STAGE_MAP = {
  signpost: SignpostStage,
  SignpostStage,
  vow_stele: VowSteleStage,
  VowSteleStage,
  campfire: CampfireStage,
  CampfireStage,
  BedRestStage,
  ArchiveStage,
  CartographyStage,
  MuralCleanStage,
  LockTumblerStage,
  RackInspectStage,
  ExtractionStage
};

export class ObjectActionModal {
  constructor() {
    this.backdrop = null;
    this.stageCanvas = null;
    this.pixelStage = null;
    this.activeStage = null;
    this.isOpen = false;
    this._onCloseCb = null;
    this._cfg = null;
    this._ensureDOM();
  }

  /** @private */
  _ensureDOM() {
    if (typeof document === 'undefined') return;
    let el = document.getElementById('object-action-modal');
    if (!el) {
      el = document.createElement('div');
      el.id = 'object-action-modal';
      el.className = 'object-action-modal hidden';
      el.setAttribute('role', 'dialog');
      el.setAttribute('aria-modal', 'true');
      el.innerHTML = `
        <div class="oam-pixel-shell">
          <div class="oam-stage-wrap">
            <canvas id="oam-pixel-canvas" class="oam-pixel-canvas" width="320" height="190"></canvas>
            <button type="button" id="oam-close-btn" class="oam-close-btn" aria-label="Cerrar">
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
          </div>
          <div id="oam-subtitle-bar" class="oam-subtitle-bar"></div>
          <div id="oam-actions" class="oam-actions"></div>
        </div>
      `;
      const container = document.getElementById('ui-overlay') || document.body;
      container.appendChild(el);
    }
    this.backdrop = el;
    this.stageCanvas = el.querySelector('#oam-pixel-canvas');
    if (this.stageCanvas) {
      this.pixelStage = new PixelStageCanvas(this.stageCanvas, 320, 190);
      this.stageCanvas.addEventListener('pointerdown', (e) => {
        if (!this.isOpen || !this.activeStage || !this.pixelStage) return;
        const pt = this.pixelStage.clientToLogical(e.clientX, e.clientY);
        this.activeStage.onPointerDown(pt.x, pt.y);
      });
      this.stageCanvas.addEventListener('pointermove', (e) => {
        if (!this.isOpen || !this.activeStage || !this.pixelStage) return;
        const pt = this.pixelStage.clientToLogical(e.clientX, e.clientY);
        this.activeStage.onPointerMove(pt.x, pt.y);
      });
      window.addEventListener('pointerup', (e) => {
        if (!this.isOpen || !this.activeStage || !this.pixelStage) return;
        const pt = this.pixelStage.clientToLogical(e.clientX, e.clientY);
        this.activeStage.onPointerUp(pt.x, pt.y);
      });
    }

    el.addEventListener('click', (e) => {
      if (e.target === el) this.close();
    });
    el.querySelector('#oam-close-btn')?.addEventListener('click', () => this.close());
    window.addEventListener('keydown', (e) => {
      if (!this.isOpen) return;
      if (e.code === 'Escape') {
        e.preventDefault();
        this.close();
      } else {
        this.activeStage?.onKeyDown(e.code);
      }
    });
    window.addEventListener('keyup', (e) => {
      if (this.isOpen) this.activeStage?.onKeyUp(e.code);
    });
  }

  /** @private */
  _extractPlainText(htmlOrText) {
    if (!htmlOrText) return '';
    return String(htmlOrText)
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/p>|<\/div>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&laquo;/g, '«')
      .replace(/&raquo;/g, '»')
      .replace(/&nbsp;/g, ' ')
      .replace(/\s+\n/g, '\n')
      .replace(/\n+/g, '\n')
      .replace(/[ \t]{2,}/g, ' ')
      .trim();
  }

  /** @private */
  _resolveStageClass(cfg) {
    if (cfg.stageModule && STAGE_MAP[cfg.stageModule]) return STAGE_MAP[cfg.stageModule];
    if (cfg.variant && STAGE_MAP[cfg.variant]) return STAGE_MAP[cfg.variant];
    const eb = String(cfg.eyebrow || '').toUpperCase();
    if (eb.includes('SEÑAL') || eb.includes('POSTE') || eb.includes('RUTA')) return SignpostStage;
    if (eb.includes('FOGATA') || eb.includes('HOGUERA') || eb.includes('CAMPAMENTO')) return CampfireStage;
    return VowSteleStage;
  }

  /**
   * Abre un diorama interactivo `320×190`.
   * @param {Object} cfg
   */
  open(cfg = {}) {
    if (!this.backdrop) this._ensureDOM();
    this._onCloseCb = typeof cfg.onClose === 'function' ? cfg.onClose : null;
    const plain = this._extractPlainText(cfg.bodyHtml || cfg.plainText || '');
    const routeLines = Array.isArray(cfg.lines) && cfg.lines.length > 0
      ? cfg.lines
      : plain.split(/[·\n]+/).map((s) => s.trim()).filter(Boolean);

    this._cfg = {
      ...cfg,
      eyebrow: cfg.eyebrow || 'OBJETO',
      title: cfg.title || 'Interacción',
      accent: cfg.accent || '#D4A349',
      plainText: plain,
      routeLines,
      effectText: cfg.effectText || '',
      isActivated: Boolean(cfg.isActivated),
      phaseIndex: typeof cfg.phaseIndex === 'number' ? cfg.phaseIndex : 0
    };

    const StageClass = this._resolveStageClass(this._cfg);
    if (this.activeStage) this.activeStage.destroy();
    this.activeStage = new StageClass(this, this._cfg);
    this.activeStage.init();

    this.backdrop.style.setProperty('--oam-accent', this._cfg.accent);
    this.backdrop.dataset.variant = cfg.stageModule || cfg.variant || 'vow_stele';

    const subBar = this.backdrop.querySelector('#oam-subtitle-bar');
    if (subBar) {
      if (cfg.effectText && StageClass === CampfireStage) {
        subBar.textContent = cfg.effectText;
        subBar.classList.remove('hidden');
      } else {
        subBar.textContent = '';
        subBar.classList.add('hidden');
      }
    }

    const actionsEl = this.backdrop.querySelector('#oam-actions');
    if (actionsEl) {
      actionsEl.innerHTML = '';
      for (const act of (cfg.actions || [])) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `oam-btn ${act.primary ? 'is-primary' : 'is-secondary'}`;
        btn.textContent = act.label;
        btn.addEventListener('click', () => {
          if (typeof this.activeStage?.triggerPulse === 'function') this.activeStage.triggerPulse();
          if (typeof this.activeStage?.rotateDial === 'function') this.activeStage.rotateDial();
          const keepOpen = act.onClick && act.onClick(this.activeStage) === true;
          if (!keepOpen) this.close();
        });
        actionsEl.appendChild(btn);
      }
    }

    this.isOpen = true;
    this.backdrop.classList.remove('hidden');

    if (this.pixelStage) {
      this.pixelStage.start((ctx, dt, w, h) => {
        if (!this.activeStage) return;
        this.activeStage.update(dt);
        this.activeStage.render(ctx, w, h);
      });
    }
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    if (this.pixelStage) this.pixelStage.stop();
    if (this.activeStage) {
      this.activeStage.destroy();
      this.activeStage = null;
    }
    if (this.backdrop) this.backdrop.classList.add('hidden');
    const cb = this._onCloseCb;
    this._onCloseCb = null;
    if (cb) cb();
  }
}
