/**
 * @module ApothecaryShowcaseStage
 * @description Escena Tier 3 (`384×216`) de la Botica Alquímica (*#16221F + #4E9F85 + #D4A349*)
 * con cambios reales de plano (`MEDIUM_DUO` → `DETAIL_MACRO` → `REVEAL_HERO`) y retrato animado
 * de Maestra Selene (`InteriorSpriteAtlas`).
 */
import { getArtisanPortraitSprite, getModernPropStrip } from '../../render/InteriorSpriteAtlas.js';
import { SoAParticlePool, POOL_STATE } from '../../render/SoAParticlePool.js';
import { drawPixelText } from '../../render/PixelStageCanvas.js';
import { HoldConfirmButton } from '../components/HoldConfirmButton.js';
import { CinematicCameraRig, SHOT_TYPES } from './CinematicCameraRig.js';

export class ApothecaryShowcaseStage {
  constructor(controller, overlay, deps = {}) {
    this.controller = controller;
    this.overlay = overlay;
    this.artisan = deps.artisanSystem;
    this.skills = deps.skillTreeManager;
    this.player = deps.player;
    this.stateManager = deps.stateManager;
    this.audio = deps.audioManager;
    this.qte = deps.qteEngine;

    this.items = this.artisan?.getCatalogForRole?.('alchemist') || [];
    this.selectedId = this.items[0]?.id || 'potion_fury_draught';
    this.particles = new SoAParticlePool(40);
    this.rig = new CinematicCameraRig(SHOT_TYPES.MEDIUM_DUO);
    this.clock = 0;
    this.ritualActive = false;
    this.ritualElapsed = 0;
    this.needle = 0.5;
    this.needleVel = 0;
    this.holding = false;
    this.inBandTime = 0;
    this._holdBtn = null;
  }

  mount() {
    this.audio?.playGlassClink?.();
    const tabsEl = this.overlay.querySelector('#showcase-tabs');
    if (tabsEl) tabsEl.innerHTML = `<button type="button" role="tab" aria-selected="true">BOTICA</button>`;
    const holdEl = this.overlay.querySelector('#showcase-hold-btn');
    const lblEl = holdEl?.querySelector('.hold-btn-label');
    if (lblEl) lblEl.textContent = 'MANTENER PARA DESTILAR';
    this._holdBtn = new HoldConfirmButton(holdEl, {
      holdMs: 450,
      audioManager: this.audio,
      canConfirm: () => !this.ritualActive && Boolean(this.artisan?.canPurchase?.(this.selectedId, this.skills)),
      onComplete: () => this._startDistill()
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

    if (essEl) essEl.textContent = String(this.skills?.getEssence?.() || 0);
    if (lvlEl) lvlEl.textContent = '∞';
    if (tierEl) tierEl.textContent = 'ALQUIMIA BOTÁNICA';
    if (matEl) matEl.textContent = 'Esencia pura';

    const cur = this.items.find((i) => i.id === this.selectedId) || this.items[0];
    const canBuy = cur && this.artisan?.canPurchase?.(cur.id, this.skills);
    const cost = cur ? this.artisan?.getItemCost?.(cur.id) : 0;
    if (costEl) costEl.textContent = cur && !cur.consumable && this.artisan?.isMaxRank?.(cur.id) ? 'MÁX' : `${cost} ✦`;
    if (holdEl) holdEl.disabled = !canBuy;

    if (listEl) {
      listEl.innerHTML = this.items.map((item) => {
        const rank = this.artisan?.getRank?.(item.id) || 0;
        const maxR = item.maxRank || 1;
        return `<button type="button" class="showcase-row showcase-temper-btn ${item.id === this.selectedId ? 'is-next' : ''}" data-brew="${item.id}">
          <strong>${item.consumable ? 'POC' : `${rank}/${maxR}`}</strong><span>${item.name}</span><em>${this.artisan?.getItemCost?.(item.id) || 0} ✦</em>
        </button>`;
      }).join('');
      listEl.querySelectorAll('[data-brew]').forEach((el) => {
        el.addEventListener('click', () => {
          this.selectedId = el.dataset.brew;
          this.audio?.playGlassClink?.();
          this._renderDOM();
        });
      });
    }
    if (deltaEl && cur) deltaEl.innerHTML = `<div class="delta-row"><span>EFECTO</span><em>${cur.badge}</em></div><p class="delta-note">${cur.bonusPerRank}</p>`;
    if (ribbonEl) ribbonEl.textContent = canBuy ? 'Mantén para destilar · Estabiliza el calor para +45 s / +20 energía' : 'Esencia insuficiente o elixir al máximo';
  }

  _startDistill() {
    this.ritualActive = true;
    this.ritualElapsed = 0;
    this.needle = 0.5;
    this.needleVel = 0;
    this.inBandTime = 0;
    this.rig.setShot(SHOT_TYPES.DETAIL_MACRO, true);
    this.overlay.classList.add('is-ritual');
  }

  onPointerDown() { if (this.ritualActive) this.holding = true; }
  onPointerUp() { this.holding = false; }
  onKeyDown(code) { if (this.ritualActive && (code === 'Space' || code === 'Enter')) this.holding = true; }
  onKeyUp() { this.holding = false; }

  update(dt) {
    this.clock += dt;
    this.rig.update(dt);
    if (this.particles.count < 26 && Math.random() < dt * 9) {
      this.particles.spawn(180 + Math.random() * 58, 128, 0, (Math.random() - 0.5) * 10, -(16 + Math.random() * 14), 0, 1.5, 0, Math.random() < 0.5 ? 0 : 1, 0, 2, POOL_STATE.RESTING);
    }
    for (let i = this.particles.count - 1; i >= 0; i--) {
      this.particles.age[i] += dt;
      if (this.particles.age[i] >= this.particles.maxAge[i]) this.particles.removeAt(i);
      else {
        this.particles.x[i] += this.particles.vx[i] * dt;
        this.particles.y[i] += this.particles.vy[i] * dt;
      }
    }
    if (!this.ritualActive) return;

    this.ritualElapsed += dt;
    const spd = this.qte ? this.qte.getBalanceSpeedMult() : 1.0;
    const accel = (this.holding ? 1.5 : -1.2) * spd;
    this.needleVel = (this.needleVel + accel * dt) * 0.94;
    this.needle = Math.max(0.05, Math.min(0.95, this.needle + this.needleVel * dt));
    const halfBand = this.qte?.assistEnabled ? 0.22 : 0.16;
    if (Math.abs(this.needle - 0.5) <= halfBand) this.inBandTime += dt;

    if (this.ritualElapsed >= 2.6) {
      const grade = this.qte ? this.qte.evaluateBalanceRatio(this.inBandTime / 2.6) : 'silver';
      this.ritualActive = false;
      this.holding = false;
      this.rig.setShot(SHOT_TYPES.MEDIUM_DUO);
      this.overlay.classList.remove('is-ritual');
      const res = this.artisan?.purchase?.(this.selectedId, this.skills, this.player, this.stateManager, this.audio);
      if (res?.ok && grade === 'gold') {
        if (this.selectedId === 'potion_fury_draught') this.artisan.furyBuffRemaining += 45;
        else if (this.player) this.player.energy = Math.min(this.player.max_energy || 100, (this.player.energy || 0) + 20);
      }
      this._renderDOM();
      const ribbonEl = this.overlay.querySelector('#showcase-status-ribbon');
      if (ribbonEl && grade === 'gold') ribbonEl.textContent = '¡Destilado puro! Bono extra aplicado.';
    }
  }

  render(ctx, w, h) {
    const bgX = this.rig.parallaxX(0.25);
    const midX = this.rig.parallaxX(0.55);

    ctx.fillStyle = '#16221F';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#1F312D';
    ctx.fillRect(0, 144, w, h - 144);
    ctx.fillStyle = '#314E47';
    ctx.fillRect(0, 144, w, 2);

    // Estantería botánica en profundidad
    const shelf = getModernPropStrip('elixir_shelf', 'interior_apothecary');
    if (shelf) {
      ctx.drawImage(shelf.canvas, (Math.floor(this.clock * 2) & 3) * shelf.frameW, 0, shelf.frameW, shelf.frameH, 224 + bgX, 64, 96, 76);
    }

    if (this.rig.shot === SHOT_TYPES.DETAIL_MACRO) {
      // Plano macro del matraz de vidrio burbujeante + manómetro
      const al = getModernPropStrip('alchemy_alembic', 'interior_apothecary');
      if (al) {
        const f = Math.floor(this.clock * 6) & 3;
        ctx.drawImage(al.canvas, f * al.frameW, 0, al.frameW, al.frameH, 136, 36, 112, 112);
      }
      const halfBand = this.qte?.assistEnabled ? 0.22 : 0.16;
      const bx = 92;
      const bw = 200;
      ctx.fillStyle = '#0D131C';
      ctx.fillRect(bx, 162, bw, 14);
      ctx.fillStyle = '#4E9F85';
      ctx.fillRect(Math.round(bx + (0.5 - halfBand) * bw), 163, Math.round(halfBand * 2 * bw), 12);
      ctx.fillStyle = '#D4A349';
      ctx.fillRect(Math.round(bx + this.needle * bw) - 3, 160, 6, 18);
      drawPixelText(ctx, 'MANTEN [ESPACIO] EN ZONA VERDE', 192, 148, '#E6ECF2', 1, '#0D131C', 'center');
    } else {
      const selene = getArtisanPortraitSprite('alchemist', Math.floor(this.clock * 3) & 3);
      if (selene) ctx.drawImage(selene, 184 + midX, 68);
      const al = getModernPropStrip('alchemy_alembic', 'interior_apothecary');
      if (al) {
        const f = Math.floor(this.clock * 4) & 3;
        ctx.drawImage(al.canvas, f * al.frameW, 0, al.frameW, al.frameH, 256 + midX, 92, 64, 64);
      }
    }

    for (let i = 0; i < this.particles.count; i++) {
      ctx.fillStyle = this.particles.kind[i] === 0 ? '#4E9F85' : '#6EE7B7';
      ctx.fillRect(Math.round(this.particles.x[i]), Math.round(this.particles.y[i]), 2, 2);
    }
    this.rig.renderLetterbox(ctx, w, h);
  }

  destroy() {
    this._holdBtn?.destroy();
  }
}
