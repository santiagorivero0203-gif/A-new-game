/**
 * @module ShrineShowcaseStage
 * @description Escena Tier 3 (`384×216`) del Santuario de Resonancia (`#0D131C` + acento elemental)
 * con cambios reales de plano (`WIDE_ESTABLISHING` → `CLOSEUP_CRAFT` en el trazo rúnico → `WIDE_ESTABLISHING`).
 */
import { drawPixelText } from '../../render/PixelStageCanvas.js';
import { HoldConfirmButton } from '../components/HoldConfirmButton.js';
import { CinematicCameraRig, SHOT_TYPES } from './CinematicCameraRig.js';

export class ShrineShowcaseStage {
  constructor(controller, overlay, deps = {}) {
    this.controller = controller;
    this.overlay = overlay;
    this.deps = deps;
    this.audio = deps.audioManager;
    this.qte = deps.qteEngine;
    this.skills = deps.skillTreeManager;
    this.rig = new CinematicCameraRig(SHOT_TYPES.WIDE_ESTABLISHING);
    this.clock = 0;
    this.traceProgress = 0;
    this.tracing = false;
    this.lastX = 0;
    this.lastY = 0;
    this.harmonized = false;
    this._holdBtn = null;
  }

  mount() {
    this.audio?.playLockClick?.();
    const tabsEl = this.overlay.querySelector('#showcase-tabs');
    if (tabsEl) tabsEl.innerHTML = `<button type="button" role="tab" aria-selected="true">RESONANCIA</button>`;
    const holdEl = this.overlay.querySelector('#showcase-hold-btn');
    const lblEl = holdEl?.querySelector('.hold-btn-label');
    if (lblEl) lblEl.textContent = 'MANTENER PARA ARMONIZAR';
    this._holdBtn = new HoldConfirmButton(holdEl, {
      holdMs: 450,
      audioManager: this.audio,
      canConfirm: () => !this.harmonized,
      onComplete: () => this._completeHarmonize()
    });
    this._renderDOM();
  }

  _renderDOM() {
    const lvlEl = this.overlay.querySelector('#showcase-cur-lvl');
    const tierEl = this.overlay.querySelector('#showcase-cur-tier');
    const essEl = this.overlay.querySelector('#showcase-essence-val');
    const matEl = this.overlay.querySelector('#showcase-active-mat-pill');
    const listEl = this.overlay.querySelector('#showcase-upgrade-list');
    const deltaEl = this.overlay.querySelector('#showcase-delta-card');
    const ribbonEl = this.overlay.querySelector('#showcase-status-ribbon');
    const costEl = this.overlay.querySelector('#showcase-btn-cost');
    const holdEl = this.overlay.querySelector('#showcase-hold-btn');

    if (lvlEl) lvlEl.textContent = this.harmonized ? 'ON' : '--';
    if (tierEl) tierEl.textContent = 'SANTUARIO DE RELIQUIA';
    if (essEl) essEl.textContent = String(this.skills?.getEssence?.() || 0);
    if (matEl) matEl.textContent = `Braseros: ${Math.min(4, Math.floor(this.traceProgress * 4))}/4`;
    if (costEl) costEl.textContent = this.harmonized ? 'LISTO' : 'GRATIS';
    if (holdEl) holdEl.disabled = this.harmonized;
    if (listEl) {
      listEl.innerHTML = `<div class="showcase-row is-current"><strong>RUNA</strong><span>Traza la runa o mantén para armonizar</span><em>${Math.round(this.traceProgress * 100)}%</em></div>`;
    }
    if (deltaEl) deltaEl.innerHTML = `<p class="delta-note">La resonancia del santuario restaura tu energía y despierta los braseros ceremoniales.</p>`;
    if (ribbonEl) ribbonEl.textContent = this.harmonized ? 'Santuario armonizado. Energía elemental al 100%.' : 'Desliza sobre la runa o pulsa [W/A/S/D] para encender los braseros.';
  }

  _completeHarmonize() {
    if (this.harmonized) return;
    this.harmonized = true;
    this.traceProgress = 1;
    this.rig.setShot(SHOT_TYPES.WIDE_ESTABLISHING, true);
    if (this.deps.player) {
      this.deps.player.health = this.deps.player.max_health;
      this.deps.player.energy = this.deps.player.max_energy || 100;
    }
    this.audio?.playCoreAwakening?.('Éter');
    this._renderDOM();
  }

  onPointerDown(x, y) {
    this.tracing = true;
    this.lastX = x;
    this.lastY = y;
    if (!this.harmonized) this.rig.setShot(SHOT_TYPES.CLOSEUP_CRAFT);
  }
  onPointerMove(x, y) {
    if (!this.tracing || this.harmonized) return;
    const d = Math.hypot(x - this.lastX, y - this.lastY);
    this.lastX = x;
    this.lastY = y;
    const gain = this.qte?.assistEnabled ? 0.011 : 0.0075;
    this.traceProgress = Math.min(1, this.traceProgress + d * gain);
    if (this.traceProgress >= 1) this._completeHarmonize();
  }
  onPointerUp() {
    this.tracing = false;
    if (!this.harmonized) this.rig.setShot(SHOT_TYPES.WIDE_ESTABLISHING);
  }
  onKeyDown(code) {
    if (this.harmonized) return;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space'].includes(code)) {
      this.traceProgress = Math.min(1, this.traceProgress + 0.25);
      this.rig.setShot(SHOT_TYPES.CLOSEUP_CRAFT);
      this.audio?.playLockClick?.();
      if (this.traceProgress >= 1) this._completeHarmonize();
      else this._renderDOM();
    }
  }

  update(dt) {
    this.clock += dt;
    this.rig.update(dt);
  }

  render(ctx, w, h) {
    ctx.fillStyle = '#0D131C';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#192330';
    ctx.fillRect(0, 150, w, h - 150);

    if (this.rig.shot === SHOT_TYPES.CLOSEUP_CRAFT) {
      // Primer plano de la runa + brazo/guantelete de Santi
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(192, 98, 48, -Math.PI * 0.5, -Math.PI * 0.5 + this.traceProgress * Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#D4A349';
      ctx.fillRect(184, 90, 16, 16);
      drawPixelText(ctx, `TRAZO ${Math.round(this.traceProgress * 100)}%`, 192, 166, '#E6ECF2', 1, '#0D131C', 'center');
    } else {
      // Plano general ceremonial con 4 braseros y columnas en perspectiva
      const lit = this.harmonized ? 4 : Math.floor(this.traceProgress * 4);
      const xs = [136, 186, 294, 344];
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = '#1E293B';
        ctx.fillRect(xs[i] - 4, 36, 24, 114);
        ctx.fillStyle = '#2F4054';
        ctx.fillRect(xs[i], 112, 16, 38);
        if (i < lit) {
          ctx.fillStyle = '#D4A349';
          ctx.fillRect(xs[i] + 3, 96 - (Math.floor(this.clock * 4 + i) & 1) * 2, 10, 16);
        }
      }
      ctx.strokeStyle = this.harmonized ? '#D4A349' : '#38BDF8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(248, 98, 34, 0, Math.PI * 2);
      ctx.stroke();
      drawPixelText(ctx, this.harmonized ? 'RESONANCIA ACTIVA' : 'TRAZA LA RUNA', 248, 168, '#E6ECF2', 1, '#0D131C', 'center');
    }
    this.rig.renderLetterbox(ctx, w, h);
  }

  destroy() {
    this._holdBtn?.destroy();
  }
}
