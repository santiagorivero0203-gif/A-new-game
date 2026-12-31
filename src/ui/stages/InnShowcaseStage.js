/**
 * @module InnShowcaseStage
 * @description Escena Tier 3 (`384×216`) de la Posada Regional (`#192330 + #D4A349`)
 * con cambio real de plano (`MEDIUM_DUO` → `WIDE_ESTABLISHING` de ventana durante transición 1.8 s)
 * y retrato animado del Posadero Román (`InteriorSpriteAtlas`).
 */
import { REGIONAL_MEALS } from '../../systems/RestSystem.js';
import { getArtisanPortraitSprite, getModernPropStrip } from '../../render/InteriorSpriteAtlas.js';
import { HoldConfirmButton } from '../components/HoldConfirmButton.js';
import { drawPixelText } from '../../render/PixelStageCanvas.js';
import { CinematicCameraRig, SHOT_TYPES } from './CinematicCameraRig.js';

const PHASES = [
  { id: 'day', label: 'ALBA', sky: '#2C4A6E', sun: '#E6D3A3' },
  { id: 'dusk', label: 'OCASO', sky: '#4A2C3B', sun: '#E09F6B' },
  { id: 'night', label: 'NOCHE', sky: '#0F172A', sun: '#CBD5E1' }
];

export class InnShowcaseStage {
  constructor(controller, overlay, deps = {}) {
    this.controller = controller;
    this.overlay = overlay;
    this.deps = deps;
    this.rest = deps.restSystem;
    this.progression = deps.progressionManager;
    this.skills = deps.skillTreeManager;
    this.audio = deps.audioManager;
    this.rig = new CinematicCameraRig(SHOT_TYPES.MEDIUM_DUO);
    this.phaseIdx = 0;
    this.mealId = 'ash_broth';
    this.clock = 0;
    this.ritualActive = false;
    this.ritualElapsed = 0;
    this._holdBtn = null;
  }

  mount() {
    this.audio?.playWoodCreak?.();
    const tabsEl = this.overlay.querySelector('#showcase-tabs');
    if (tabsEl) {
      tabsEl.innerHTML = PHASES.map((p, i) => `
        <button type="button" role="tab" data-phase="${i}" aria-selected="${i === this.phaseIdx}">${p.label}</button>
      `).join('');
      tabsEl.querySelectorAll('[data-phase]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.phaseIdx = Number(btn.dataset.phase) || 0;
          tabsEl.querySelectorAll('[data-phase]').forEach((b) => b.setAttribute('aria-selected', String(b === btn)));
          this.audio?.playLockClick?.();
          this._renderDOM();
        });
      });
    }

    const holdEl = this.overlay.querySelector('#showcase-hold-btn');
    const lblEl = holdEl?.querySelector('.hold-btn-label');
    if (lblEl) lblEl.textContent = 'MANTENER PARA DESCANSAR';
    this._holdBtn = new HoldConfirmButton(holdEl, {
      holdMs: 450,
      audioManager: this.audio,
      canConfirm: () => {
        if (this.ritualActive) return false;
        const cost = this.rest?.getInnRestCost?.(this.progression) ?? 0;
        return cost === 0 || (this.skills?.getEssence?.() || 0) >= cost;
      },
      onComplete: () => {
        this.ritualActive = true;
        this.ritualElapsed = 0;
        this.rig.setShot(SHOT_TYPES.WIDE_ESTABLISHING, true);
        this.overlay.classList.add('is-ritual');
      }
    });
    this._renderDOM();
  }

  _renderDOM() {
    const cost = this.rest?.getInnRestCost?.(this.progression) ?? 0;
    const ess = this.skills?.getEssence?.() || 0;
    const lvlEl = this.overlay.querySelector('#showcase-cur-lvl');
    const tierEl = this.overlay.querySelector('#showcase-cur-tier');
    const essEl = this.overlay.querySelector('#showcase-essence-val');
    const matEl = this.overlay.querySelector('#showcase-active-mat-pill');
    const listEl = this.overlay.querySelector('#showcase-upgrade-list');
    const deltaEl = this.overlay.querySelector('#showcase-delta-card');
    const ribbonEl = this.overlay.querySelector('#showcase-status-ribbon');
    const costEl = this.overlay.querySelector('#showcase-btn-cost');
    const holdEl = this.overlay.querySelector('#showcase-hold-btn');

    if (lvlEl) lvlEl.textContent = PHASES[this.phaseIdx].label;
    if (tierEl) tierEl.textContent = 'POSADA REGIONAL';
    if (essEl) essEl.textContent = String(ess);
    if (matEl) matEl.textContent = cost === 0 ? 'Cortesía (Karma)' : `Estancia ${cost} ✦`;
    if (costEl) costEl.textContent = cost === 0 ? 'GRATIS' : `${cost} ✦`;
    if (holdEl) holdEl.disabled = cost > 0 && ess < cost;

    if (listEl) {
      listEl.innerHTML = Object.values(REGIONAL_MEALS).map((m) => `
        <button type="button" class="showcase-row showcase-temper-btn ${m.id === this.mealId ? 'is-next' : ''}" data-meal="${m.id}">
          <strong>${m.id === this.mealId ? '●' : '○'}</strong><span>${m.name}</span><em>BONO</em>
        </button>
      `).join('');
      listEl.querySelectorAll('[data-meal]').forEach((el) => {
        el.addEventListener('click', () => {
          this.mealId = el.dataset.meal;
          this.audio?.playClothRustle?.();
          this._renderDOM();
        });
      });
    }
    const meal = REGIONAL_MEALS[this.mealId];
    if (deltaEl && meal) deltaEl.innerHTML = `<div class="delta-row"><span>PLATO</span><em>${meal.name}</em></div><p class="delta-note">${meal.desc}</p>`;
    if (ribbonEl) ribbonEl.textContent = cost === 0 ? 'Los viajeros agradecen tu ayuda: descanso gratuito.' : 'Descanso profundo: restaura vida, energía y postura.';
  }

  update(dt) {
    this.clock += dt;
    this.rig.update(dt);
    if (!this.ritualActive) return;
    this.ritualElapsed += dt;
    if (this.ritualElapsed >= 1.8) {
      this.ritualActive = false;
      this.rig.setShot(SHOT_TYPES.MEDIUM_DUO);
      this.overlay.classList.remove('is-ritual');
      this.rest?.performDeepRest?.(this.deps, {
        targetPhase: PHASES[this.phaseIdx].id,
        mealId: this.mealId,
        isInn: true
      });
      this._renderDOM();
    }
  }

  render(ctx, w, h) {
    const ph = PHASES[this.phaseIdx];
    const bgX = this.rig.parallaxX(0.3);
    const midX = this.rig.parallaxX(0.6);

    ctx.fillStyle = '#192330';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#233041';
    ctx.fillRect(0, 148, w, h - 148);
    ctx.fillStyle = '#3B4D63';
    ctx.fillRect(0, 148, w, 2);

    // Ventanal con cielo vivo
    ctx.fillStyle = '#0D131C';
    ctx.fillRect(216 + bgX, 34, 132, 78);
    ctx.fillStyle = ph.sky;
    ctx.fillRect(220 + bgX, 38, 124, 70);
    ctx.fillStyle = ph.sun;
    const sunY = this.ritualActive ? Math.round(92 - Math.min(1, this.ritualElapsed / 1.8) * 38) : 54;
    ctx.fillRect(274 + bgX, sunY, 16, 16);
    ctx.fillStyle = '#192330';
    ctx.fillRect(281 + bgX, 38, 2, 70);

    // Hogar con caldero 4-frame + Posadero Román
    const hearth = getModernPropStrip('inn_hearth_pot', 'interior_inn');
    if (hearth) {
      ctx.drawImage(hearth.canvas, (Math.floor(this.clock * 4) & 3) * hearth.frameW, 0, hearth.frameW, hearth.frameH, 164 + midX, 82, 84, 66);
    }
    if (!this.ritualActive) {
      const keeper = getArtisanPortraitSprite('innkeeper', Math.floor(this.clock * 3) & 3);
      if (keeper) ctx.drawImage(keeper, 266 + midX, 72);
    } else {
      ctx.globalAlpha = Math.sin((this.ritualElapsed / 1.8) * Math.PI) * 0.45;
      ctx.fillStyle = '#0D131C';
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = 1;
      drawPixelText(ctx, `AMANECER: ${ph.label}`, 192, 130, '#D4A349', 1, '#0D131C', 'center');
    }
    this.rig.renderLetterbox(ctx, w, h);
  }

  destroy() {
    this._holdBtn?.destroy();
  }
}
