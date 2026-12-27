/**
 * @module MilestoneShowcase
 * @description Presentación visual en `<canvas>` pixel-art (`PixelStageCanvas 260x160`)
 * reservada para hitos mayores (Atalayas sincronizadas, Reliquias y Sellos de Mazmorra).
 * Erradica todos los SVGs geométricos planos y usa los sprites pixel-art reales del motor
 * junto con partículas `SoAParticlePool` y paleta sobria `#0D131C` / `#D4A349`.
 * @author Be a Legend Team
 * @version 2.0.0
 */

import { PixelStageCanvas, drawPixelText } from '../render/PixelStageCanvas.js';
import { SoAParticlePool, POOL_STATE } from '../render/SoAParticlePool.js';
import { CelSpriteAtlas } from '../render/CelSpriteAtlas.js';
import { easeOutBack } from '../render/EasingLut.js';

export class MilestoneShowcase {
  constructor() {
    this.backdrop = null;
    this.canvasEl = null;
    this.pixelStage = null;
    this.eyebrowEl = null;
    this.titleEl = null;
    this.subEl = null;
    this.hintEl = null;
    this.isOpen = false;
    this._canDismiss = false;
    this._dismissTimer = null;
    this._autoCloseTimer = null;
    this._onCloseCb = null;
    this._clock = 0;
    this._kind = 'relic';
    this._accent = '#D4A349';
    this._particles = new SoAParticlePool(40);
    this._ensureDOM();
  }

  /** @private */
  _ensureDOM() {
    if (typeof document === 'undefined') return;
    let el = document.getElementById('milestone-showcase-overlay');
    if (!el) {
      el = document.createElement('div');
      el.id = 'milestone-showcase-overlay';
      el.className = 'milestone-showcase-overlay hidden';
      el.setAttribute('role', 'dialog');
      el.setAttribute('aria-modal', 'true');
      el.innerHTML = `
        <div class="ms-content-card ms-pixel-card">
          <div id="ms-eyebrow" class="ms-eyebrow">HITO DESCUBIERTO</div>
          <div id="ms-stage" class="ms-stage" aria-hidden="true">
            <canvas id="ms-pixel-canvas" class="ms-pixel-canvas" width="260" height="160"></canvas>
          </div>
          <h2 id="ms-title" class="ms-title">ATALAYA SINCRONIZADA</h2>
          <p id="ms-sub" class="ms-sub"></p>
          <div id="ms-hint" class="ms-hint">Toca o pulsa cualquier tecla para continuar</div>
        </div>
      `;
      const container = document.getElementById('ui-overlay') || document.body;
      container.appendChild(el);
    }
    this.backdrop = el;
    this.canvasEl = el.querySelector('#ms-pixel-canvas');
    if (this.canvasEl) {
      this.pixelStage = new PixelStageCanvas(this.canvasEl, 260, 160);
    }
    this.eyebrowEl = el.querySelector('#ms-eyebrow');
    this.titleEl = el.querySelector('#ms-title');
    this.subEl = el.querySelector('#ms-sub');
    this.hintEl = el.querySelector('#ms-hint');

    const closeHandler = (e) => {
      if (!this.isOpen || !this._canDismiss) return;
      if (e) {
        e.preventDefault();
        e.stopPropagation();
      }
      this.close();
    };
    el.addEventListener('click', closeHandler);
    el.addEventListener('touchend', closeHandler, { passive: false });
    window.addEventListener('keydown', (e) => {
      if (!this.isOpen || !this._canDismiss) return;
      if (['Escape', 'Space', 'Enter', 'KeyE'].includes(e.code)) {
        e.preventDefault();
        this.close();
      }
    });
  }

  /**
   * Abre la presentación animada en `<canvas>` pixel-art.
   * @param {{ kind?: 'watchtower'|'treasure_chest'|'relic', eyebrow?: string, title?: string, subtitle?: string, accent?: string, isMobile?: boolean, autoCloseMs?: number, onClose?: Function }} opts
   */
  show(opts = {}) {
    if (!this.backdrop) this._ensureDOM();
    this._kind = opts.kind || 'relic';
    this._accent = opts.accent || '#D4A349';
    this._clock = 0;
    this._particles.clear();

    for (let i = 0; i < 18; i++) {
      const a = (Math.PI * 2 * i) / 18;
      const sp = 28 + (i % 4) * 14;
      this._particles.spawn(130, 84, 6, Math.cos(a) * sp, Math.sin(a) * sp * 0.65, 85 + (i % 3) * 35, 2.2, 0, i % 2, 0, 2, POOL_STATE.BALLISTIC);
    }

    this.backdrop.style.setProperty('--ms-accent', this._accent);
    if (this.eyebrowEl) this.eyebrowEl.textContent = opts.eyebrow || 'REVELACIÓN';
    if (this.titleEl) this.titleEl.textContent = opts.title || 'HITO COMPLETADO';
    if (this.subEl) {
      this.subEl.textContent = opts.subtitle || '';
      this.subEl.style.display = opts.subtitle ? '' : 'none';
    }
    if (this.hintEl) {
      this.hintEl.textContent = opts.isMobile
        ? 'Toca para continuar'
        : 'Clic o pulsa [Espacio] / [Esc] para continuar';
    }

    this._onCloseCb = typeof opts.onClose === 'function' ? opts.onClose : null;
    this.isOpen = true;
    this._canDismiss = false;
    this.backdrop.classList.remove('hidden');

    if (this.pixelStage) {
      this.pixelStage.start((ctx, dt, w, h) => this._render(ctx, dt, w, h));
    }

    clearTimeout(this._dismissTimer);
    clearTimeout(this._autoCloseTimer);
    this._dismissTimer = setTimeout(() => {
      this._canDismiss = true;
    }, 450);

    const autoMs = typeof opts.autoCloseMs === 'number' ? opts.autoCloseMs : 3600;
    if (autoMs > 0) {
      this._autoCloseTimer = setTimeout(() => {
        if (this.isOpen) this.close();
      }, autoMs);
    }
  }

  /** @private */
  _render(ctx, dt, w, h) {
    this._clock += dt;
    this._particles.stepBallistics(dt, { gravity: 180, airDrag: 1.4, restitution: 0.4, expireOnMaxAge: true });

    // Fondo arquitectónico frío 60-30-10
    ctx.fillStyle = '#0D131C';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#121A24';
    ctx.fillRect(6, 6, w - 12, h - 12);
    // Suelo de piedra
    ctx.fillStyle = '#192330';
    ctx.fillRect(6, 122, w - 12, 32);
    ctx.fillStyle = '#2F4054';
    ctx.fillRect(6, 122, w - 12, 2);

    const cx = Math.round(w * 0.5);
    const intro = Math.min(1, this._clock / 0.45);
    const scalePop = easeOutBack(intro);

    // Halo radial contenido
    const grad = ctx.createRadialGradient(cx, 74, 4, cx, 74, 68);
    grad.addColorStop(0, 'rgba(212, 163, 73, 0.28)');
    grad.addColorStop(1, 'rgba(13, 19, 28, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(cx - 68, 6, 136, 136);

    if (this._kind === 'watchtower') {
      // Ondas de sincronización cartográfica expandiéndose desde el faro
      for (let r = 0; r < 3; r++) {
        const p = (this._clock * 0.65 + r * 0.33) % 1;
        ctx.strokeStyle = this._accent;
        ctx.globalAlpha = (1 - p) * 0.6;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(cx, 38, Math.round(10 + p * 54), 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      // Torre pixel-art de 4 tonos
      const ty = Math.round(126 - 92 * Math.min(1, scalePop));
      ctx.fillStyle = '#0D131C';
      ctx.fillRect(cx - 18, ty + 18, 36, 74);
      ctx.fillStyle = '#192330';
      ctx.fillRect(cx - 16, ty + 20, 32, 70);
      ctx.fillStyle = '#2F4054';
      ctx.fillRect(cx - 14, ty + 20, 12, 70);
      ctx.fillStyle = '#475569';
      ctx.fillRect(cx - 22, ty + 14, 44, 8);
      // Faro dorado encendido
      ctx.fillStyle = this._accent;
      ctx.fillRect(cx - 5, ty + 4, 10, 10);
      ctx.fillRect(cx - 2, ty + 30, 4, 46);
      ctx.fillStyle = '#FFF7E0';
      ctx.fillRect(cx - 3, ty + 6, 6, 6);
    } else if (this._kind === 'treasure_chest') {
      // Tira real de 5 frames del cofre abriéndose fotograma a fotograma
      const strip = CelSpriteAtlas.getTreasureChestStrip();
      const frame = this._clock < 0.14 ? 0 : this._clock < 0.24 ? 1 : this._clock < 0.38 ? 2 : this._clock < 0.56 ? 3 : 4;
      if (strip) {
        ctx.drawImage(strip, frame * 48, 0, 48, 48, cx - 48, 42, 96, 96);
      }
    } else {
      // Sello / Reliquia pixel-art rotando con runas orbitantes
      const bob = Math.round(Math.sin(this._clock * 3.2) * 4);
      const crystal = CelSpriteAtlas.getEssenceCrystalSprite(2);
      ctx.strokeStyle = '#2F4054';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, 74, 34, 0, Math.PI * 2);
      ctx.stroke();
      for (let k = 0; k < 4; k++) {
        const a = this._clock * 1.4 + (k * Math.PI * 0.5);
        const rx = Math.round(cx + Math.cos(a) * 34);
        const ry = Math.round(74 + Math.sin(a) * 34);
        ctx.fillStyle = this._accent;
        ctx.fillRect(rx - 2, ry - 2, 4, 4);
      }
      if (crystal) {
        const sz = Math.round(48 * Math.min(1.08, scalePop));
        ctx.drawImage(crystal, 0, 0, 16, 16, Math.round(cx - sz * 0.5), Math.round(74 - sz * 0.5 + bob), sz, sz);
      }
      drawPixelText(ctx, 'SELLO DESPIERTO', cx, 134, '#E6D3A3', 1, '#0D131C', 'center');
    }

    // Partículas SoA pixeladas
    const p = this._particles;
    for (let i = 0; i < p.count; i++) {
      ctx.fillStyle = p.kind[i] === 0 ? '#FFF7E0' : this._accent;
      ctx.fillRect(Math.round(p.x[i]), Math.round(p.y[i] - p.z[i] * 0.45), 2, 2);
    }
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    clearTimeout(this._dismissTimer);
    clearTimeout(this._autoCloseTimer);
    if (this.pixelStage) this.pixelStage.stop();
    if (this.backdrop) this.backdrop.classList.add('hidden');
    const cb = this._onCloseCb;
    this._onCloseCb = null;
    if (cb) cb();
  }
}
