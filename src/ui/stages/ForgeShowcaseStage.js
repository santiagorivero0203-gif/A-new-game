/**
 * @module ForgeShowcaseStage
 * @description Escena cinematográfica en primer plano `384×216` de la Herrería (*Maestro Borin*):
 * - Capa 0: Pared volcánica `#211B1A`, fragua latiendo y herrero animado según pestaña (`weapon`, `shield`, `temper`).
 * - Capa 1: `SoAParticlePool(40)` de brasas y vapor al templar.
 * - Capa 2: Primer plano pixel-art de Santi (`CelSpriteAtlas.getSantiForgeCloseup()`) inclinando el arma
 *   12° al previsualizar una mejora.
 * - Ritual cinematográfico de 2.2 s con 3 golpes de yunque (pitch `+0%`, `+6%`, `+14%`) y
 *   anillo rúnico `tap_rhythm` opcional en el 3.er golpe que otorga *Filo Recién Templado* en `gold`.
 * @author Be a Legend Team
 * @version 1.0.0
 */

import { CelSpriteAtlas } from '../../render/CelSpriteAtlas.js';
import { SoAParticlePool, POOL_STATE } from '../../render/SoAParticlePool.js';
import { drawPixelText } from '../../render/PixelStageCanvas.js';
import { expApproach } from '../../render/EasingLut.js';
import { WEAPON_UPGRADE_CURVE, ELEMENTAL_TEMPERS } from '../../data/weapons.js';
import { SHIELD_UPGRADE_CURVE } from '../../data/shields.js';
import { HoldConfirmButton } from '../components/HoldConfirmButton.js';

const MAT_NAMES = {
  cinder_slag: 'Escoria de Brasa',
  mycelium_resin: 'Resina Micelar',
  basalt_core: 'Núcleo de Basalto',
  eclipse_quartz: 'Cuarzo del Eclipse'
};

export class ForgeShowcaseStage {
  constructor(controller, overlay, deps = {}) {
    this.controller = controller;
    this.overlay = overlay;
    this.deps = deps;
    this.equipment = deps.equipmentManager;
    this.progression = deps.progressionManager;
    this.skills = deps.skillTreeManager;
    this.audio = deps.audioManager;
    this.qte = deps.qteEngine;
    this.player = deps.player;

    this.tab = 'weapon';
    this.selectedTemper = this.equipment?.activeTemperId || 'temper_ember';
    this.particles = new SoAParticlePool(40);
    this.clock = 0;
    this.tilt = 0;
    this.ritualActive = false;
    this.ritualElapsed = 0;
    this.strikeCount = 0;
    this.qteWindowOpen = false;
    this.qteResolved = false;
    this.qteGrade = 'silver';
    this.flash = 0;
    this._pendingAction = null;
    this._holdBtn = null;
    this._tabHandlers = [];
  }

  mount() {
    this.audio?.playForgeAmbienceFocus?.();
    const tabsEl = this.overlay.querySelector('#showcase-tabs');
    if (tabsEl) {
      tabsEl.innerHTML = `
        <button type="button" role="tab" data-tab="weapon" aria-selected="true">ESPADA</button>
        <button type="button" role="tab" data-tab="shield" aria-selected="false">ÉGIDA</button>
        <button type="button" role="tab" data-tab="temper" aria-selected="false">TEMPLES</button>
      `;
      tabsEl.querySelectorAll('button[data-tab]').forEach((btn) => {
        const fn = () => {
          if (this.ritualActive) return;
          this.tab = btn.dataset.tab;
          tabsEl.querySelectorAll('button[data-tab]').forEach((b) => b.setAttribute('aria-selected', String(b === btn)));
          this.tilt = 1.0;
          this.audio?.playLockClick?.();
          this._renderDOM();
        };
        btn.addEventListener('click', fn);
        this._tabHandlers.push([btn, fn]);
      });
    }

    const holdEl = this.overlay.querySelector('#showcase-hold-btn');
    const lblEl = holdEl?.querySelector('.hold-btn-label');
    if (lblEl) lblEl.textContent = 'MANTENER PARA FORJAR';
    this._holdBtn = new HoldConfirmButton(holdEl, {
      holdMs: 450,
      audioManager: this.audio,
      canConfirm: () => this._canConfirmCurrent(),
      onComplete: () => this._startRitual()
    });

    this._renderDOM();
  }

  _getCostMult() {
    return this.progression?.getKarmaCostMultiplier?.() || 1.0;
  }

  _canConfirmCurrent() {
    if (this.ritualActive || !this.equipment) return false;
    if (this.tab === 'weapon') return this.equipment.canUpgradeWeapon(this.progression, this.skills, this._getCostMult()).ok;
    if (this.tab === 'shield') return this.equipment.canUpgradeShield(this.progression, this.skills, this._getCostMult()).ok;
    if (this.tab === 'temper') return this.equipment.unlockedTempers.has(this.selectedTemper);
    return false;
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

    const ess = this.skills ? this.skills.getEssence() : 0;
    if (essEl) essEl.textContent = String(ess);

    const wCur = this.equipment?.getEffectiveWeaponStats() || WEAPON_UPGRADE_CURVE[0];
    const sCur = this.equipment?.getEffectiveShieldStats() || SHIELD_UPGRADE_CURVE[0];
    const costMult = this._getCostMult();

    if (this.tab === 'weapon') {
      const check = this.equipment?.canUpgradeWeapon(this.progression, this.skills, costMult) || { ok: false };
      if (lvlEl) lvlEl.textContent = String(wCur.level);
      if (tierEl) tierEl.textContent = wCur.tierLabel;
      const next = check.next || WEAPON_UPGRADE_CURVE[wCur.level];
      if (matEl) {
        matEl.textContent = next?.materialId
          ? `${MAT_NAMES[next.materialId] || next.materialId}: ${this.equipment.getMaterialCount(next.materialId)}/${next.materialQty}`
          : 'Sin material';
      }
      if (costEl) costEl.textContent = next ? `${Math.round(next.essenceCost * costMult)} ✦` : 'MÁX';
      if (holdEl) holdEl.disabled = !check.ok;
      if (listEl) {
        listEl.innerHTML = WEAPON_UPGRADE_CURVE.map((r) => `
          <div class="showcase-row ${r.level === wCur.level ? 'is-current' : ''} ${r.level === wCur.level + 1 ? 'is-next' : ''} ${r.level < wCur.level ? 'is-done' : ''}">
            <strong>NV.${r.level}</strong>
            <span>${r.tierLabel}</span>
            <em>${r.damage} DMG</em>
          </div>
        `).join('');
      }
      if (deltaEl) {
        deltaEl.innerHTML = next
          ? `
            <div class="delta-row"><span>DAÑO</span><strong>${wCur.damage} → <em>${next.damage}</em></strong></div>
            <div class="delta-row"><span>POSTURA</span><strong>${wCur.postureMult.toFixed(2)}× → <em>${next.postureMult.toFixed(2)}×</em></strong></div>
            <div class="delta-row"><span>ENERGÍA/GOLPE</span><strong>+${wCur.energyOnHit} → <em>+${next.energyOnHit}</em></strong></div>
            <p class="delta-note">${next.gameFeelDesc}</p>
          `
          : `<p class="delta-note">Espada del Alba en Forja Maestra (Nivel 9).</p>`;
      }
      if (ribbonEl) {
        ribbonEl.textContent = check.ok
          ? 'Mantén para forjar · 3.er golpe opcional (+15% energía)'
          : (check.reason === 'world_locked' ? 'Requiere avanzar al siguiente Mundo de campaña'
            : check.reason === 'missing_material' ? `Falta ${MAT_NAMES[next?.materialId] || 'material'} (cuevas / vetas)`
              : check.reason === 'insufficient_essence' ? 'Esencia insuficiente'
                : 'Obra maestra completada');
      }
    } else if (this.tab === 'shield') {
      const check = this.equipment?.canUpgradeShield(this.progression, this.skills, costMult) || { ok: false };
      if (lvlEl) lvlEl.textContent = String(sCur.level);
      if (tierEl) tierEl.textContent = sCur.tierLabel;
      const next = check.next || SHIELD_UPGRADE_CURVE[sCur.level];
      if (matEl) {
        matEl.textContent = next?.materialId
          ? `${MAT_NAMES[next.materialId] || next.materialId}: ${this.equipment.getMaterialCount(next.materialId)}/${next.materialQty}`
          : 'Sin material';
      }
      if (costEl) costEl.textContent = next ? `${Math.round(next.essenceCost * costMult)} ✦` : 'MÁX';
      if (holdEl) holdEl.disabled = !check.ok;
      if (listEl) {
        listEl.innerHTML = SHIELD_UPGRADE_CURVE.map((r) => `
          <div class="showcase-row ${r.level === sCur.level ? 'is-current' : ''} ${r.level === sCur.level + 1 ? 'is-next' : ''} ${r.level < sCur.level ? 'is-done' : ''}">
            <strong>NV.${r.level}</strong>
            <span>${r.tierLabel}</span>
            <em>${r.maxGuard} POS</em>
          </div>
        `).join('');
      }
      if (deltaEl) {
        deltaEl.innerHTML = next
          ? `
            <div class="delta-row"><span>POSTURA MÁX</span><strong>${sCur.maxGuard} → <em>${next.maxGuard}</em></strong></div>
            <div class="delta-row"><span>DRENAJE</span><strong>${sCur.posture_drain_rate.toFixed(2)}× → <em>${next.posture_drain_rate.toFixed(2)}×</em></strong></div>
            <p class="delta-note">${next.tacticalDesc}</p>
          `
          : `<p class="delta-note">Égida en nivel máximo (Nivel 8).</p>`;
      }
      if (ribbonEl) ribbonEl.textContent = check.ok ? 'Refuerza tu Égida manteniendo el botón' : 'Avanza en campaña o reúne minerales de cueva';
    } else {
      if (lvlEl) lvlEl.textContent = String(wCur.level);
      if (tierEl) tierEl.textContent = 'TEMPLE ELEMENTAL';
      if (matEl) matEl.textContent = 'Cambio gratuito';
      const unlocked = this.equipment?.unlockedTempers.has(this.selectedTemper);
      if (costEl) costEl.textContent = unlocked ? 'EQUIPAR' : 'CERRADO';
      if (holdEl) holdEl.disabled = !unlocked;
      if (listEl) {
        listEl.innerHTML = Object.values(ELEMENTAL_TEMPERS).map((t) => {
          const isUnl = this.equipment?.unlockedTempers.has(t.id);
          const isAct = this.equipment?.activeTemperId === t.id;
          return `
            <button type="button" class="showcase-row showcase-temper-btn ${isAct ? 'is-current' : ''} ${t.id === this.selectedTemper ? 'is-next' : ''}" data-temper="${t.id}">
              <strong>${isAct ? '●' : isUnl ? '○' : '×'}</strong>
              <span>${t.name}</span>
              <em>${isUnl ? (isAct ? 'ACTIVO' : 'LISTO') : 'CUEVA'}</em>
            </button>
          `;
        }).join('');
        listEl.querySelectorAll('[data-temper]').forEach((el) => {
          el.addEventListener('click', () => {
            this.selectedTemper = el.dataset.temper;
            this.tilt = 1.0;
            this.audio?.playLockClick?.();
            this._renderDOM();
          });
        });
      }
      const tp = ELEMENTAL_TEMPERS[this.selectedTemper];
      if (deltaEl) deltaEl.innerHTML = `<p class="delta-note">${tp?.description || ''}</p>`;
      if (ribbonEl) ribbonEl.textContent = unlocked ? 'Mantén para equipar el temple seleccionado' : 'Desbloquea este temple en su cueva regional';
    }
  }

  _startRitual() {
    if (this.tab === 'temper') {
      this.equipment?.equipTemper(this.selectedTemper);
      this.audio?.playForgeHammer?.(1.1);
      this._renderDOM();
      return;
    }
    this._pendingAction = this.tab;
    this.ritualActive = true;
    this.ritualElapsed = 0;
    this.strikeCount = 0;
    this.qteWindowOpen = false;
    this.qteResolved = false;
    this.qteGrade = 'silver';
    this.overlay.classList.add('is-ritual');
  }

  onPointerDown() {
    if (this.ritualActive && this.qteWindowOpen && !this.qteResolved) {
      this._resolveThirdStrike();
    }
  }

  onKeyDown(code) {
    if (this.ritualActive && this.qteWindowOpen && !this.qteResolved && (code === 'Space' || code === 'Enter')) {
      this._resolveThirdStrike();
    }
  }

  _resolveThirdStrike() {
    this.qteResolved = true;
    const errMs = Math.abs(this.ritualElapsed - 1.38) * 1000;
    this.qteGrade = this.qte ? this.qte.evaluateTapMs(errMs) : (errMs <= 120 ? 'gold' : 'silver');
    this.flash = 1.0;
    this.controller.pixelStage?.triggerShake?.(3, 0.16);
    this.audio?.playForgeHammer?.(1.14);
    for (let i = 0; i < 16; i++) {
      const a = -Math.PI * (0.15 + Math.random() * 0.7);
      const sp = 55 + Math.random() * 90;
      this.particles.spawn(192, 128, 0, Math.cos(a) * sp, Math.sin(a) * sp, 0, 0.65, 0, i & 1, 0, 2, POOL_STATE.RESTING);
    }
  }

  update(dt) {
    this.clock += dt;
    this.tilt = expApproach(this.tilt, 0, 4.5, dt);
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 4);

    // Emitir brasas continuas
    if (this.particles.count < 26 && Math.random() < dt * 10) {
      this.particles.spawn(72 + Math.random() * 68, 122, 0, (Math.random() - 0.5) * 18, -(24 + Math.random() * 24), 0, 1.3, 0, Math.random() < 0.5 ? 0 : 1, 0, 2, POOL_STATE.RESTING);
    }
    for (let i = this.particles.count - 1; i >= 0; i--) {
      this.particles.age[i] += dt;
      if (this.particles.age[i] >= this.particles.maxAge[i]) {
        this.particles.removeAt(i);
        continue;
      }
      this.particles.x[i] += this.particles.vx[i] * dt;
      this.particles.y[i] += this.particles.vy[i] * dt;
    }

    if (!this.ritualActive) return;
    this.ritualElapsed += dt;

    // 3 golpes secuenciales en 0.35s, 0.80s, 1.38s
    if (this.strikeCount === 0 && this.ritualElapsed >= 0.35) {
      this.strikeCount = 1;
      this.flash = 0.85;
      this.audio?.playForgeHammer?.(1.0);
      this.controller.pixelStage?.triggerShake?.(2, 0.12);
    } else if (this.strikeCount === 1 && this.ritualElapsed >= 0.80) {
      this.strikeCount = 2;
      this.flash = 0.85;
      this.audio?.playForgeHammer?.(1.06);
      this.controller.pixelStage?.triggerShake?.(2.5, 0.12);
      this.qteWindowOpen = true;
    } else if (this.strikeCount === 2 && this.ritualElapsed >= 1.56) {
      this.strikeCount = 3;
      this.qteWindowOpen = false;
      if (!this.qteResolved) {
        this.audio?.playForgeHammer?.(1.14);
        this.flash = 0.9;
      }
      // Ejecutar mejora permanente siempre (cero fallos punitivos)
      if (this._pendingAction === 'weapon') {
        this.equipment?.upgradeWeapon(this.progression, this.skills, this._getCostMult());
      } else if (this._pendingAction === 'shield') {
        this.equipment?.upgradeShield(this.progression, this.skills, this._getCostMult());
      }
      if (this.qteGrade === 'gold') {
        this.equipment?.grantFreshlyTemperedBuff(3);
      }
    } else if (this.ritualElapsed >= 2.2) {
      this.ritualActive = false;
      this.overlay.classList.remove('is-ritual');
      this._renderDOM();
      const ribbonEl = this.overlay.querySelector('#showcase-status-ribbon');
      if (ribbonEl && this.qteGrade === 'gold') {
        ribbonEl.textContent = '¡Filo Recién Templado! (+15% energía elemental por 3 combates)';
      }
    }
  }

  render(ctx, w, h) {
    // Capa 0: Pared volcánica y boca de fragua
    ctx.fillStyle = '#211B1A';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#2C2422';
    ctx.fillRect(0, 148, w, h - 148);
    ctx.fillStyle = '#4A3A35';
    ctx.fillRect(0, 148, w, 2);

    // Arco de la fragua latiendo con contraste controlado
    const glow = 0.25 + Math.sin(this.clock * 3.0) * 0.08;
    ctx.fillStyle = '#171212';
    ctx.fillRect(58, 54, 96, 94);
    ctx.fillStyle = '#C96A42';
    ctx.globalAlpha = glow + 0.35;
    ctx.fillRect(72, 86, 68, 58);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#E06D3B';
    ctx.fillRect(88, 108, 36, 36);

    // Maestro Herrero en plano secundario (cambia pose sutil según pestaña)
    ctx.fillStyle = '#0D131C';
    ctx.fillRect(156, 86, 34, 62);
    ctx.fillStyle = '#4A3A35';
    ctx.fillRect(158, 98, 30, 48);
    ctx.fillStyle = '#D4A349';
    ctx.fillRect(166, 90, 14, 12);
    const armOff = this.ritualActive && this.strikeCount < 3 ? Math.round(Math.sin(this.ritualElapsed * 20) * 6) : 0;
    ctx.fillStyle = '#64748B';
    ctx.fillRect(188, 104 + armOff, 14, 6);

    // Capa 1: Partículas de brasas / vapor
    const p = this.particles;
    for (let i = 0; i < p.count; i++) {
      ctx.fillStyle = p.kind[i] === 0 ? '#C96A42' : '#D4A349';
      ctx.fillRect(Math.round(p.x[i]), Math.round(p.y[i]), 2, 2);
    }

    // Capa 2: Primer plano de Santi en el tercio derecho (16:9) o centrado arriba
    if (this.ritualActive && this.ritualElapsed < 1.56) {
      // Primer plano del yunque y hoja al rojo
      ctx.fillStyle = '#334155';
      ctx.fillRect(126, 126, 132, 26);
      ctx.fillStyle = '#E06D3B';
      ctx.fillRect(138, 118, 108, 8);
      if (this.qteWindowOpen && !this.qteResolved) {
        const ringT = Math.max(0, 1 - Math.abs(this.ritualElapsed - 1.38) / 0.55);
        const r = Math.round(34 - ringT * 18);
        ctx.strokeStyle = '#D4A349';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(192, 122, Math.max(10, r), 0, Math.PI * 2);
        ctx.stroke();
        drawPixelText(ctx, '[ESPACIO] TEMPLE', 192, 80, '#FFF7E0', 1, '#0D131C', 'center');
      }
    } else {
      const portrait = CelSpriteAtlas.getSantiForgeCloseup?.({
        mode: this.tab,
        weaponLevel: this.equipment?.weaponLevel || 1,
        shieldLevel: this.equipment?.shieldLevel || 1,
        enchantColor: this.equipment?.equippedWeapon?.enchantmentColor || '#38BDF8',
        karmaLevel: this.progression?.karmaLevel || 0,
        blink: Math.sin(this.clock * 1.7) > 0.96,
        breathFrame: Math.floor(this.clock * 1.1) & 1
      });
      const isNarrow = typeof window !== 'undefined' && (window.innerWidth <= 820 || window.innerHeight > window.innerWidth);
      const cx = isNarrow ? 192 : 274;
      const cy = isNarrow ? 106 : 122;
      if (portrait) {
        ctx.save();
        ctx.translate(cx, cy);
        if (this.tilt > 0.01) ctx.rotate(-0.21 * this.tilt);
        ctx.drawImage(portrait, -48, -56);
        ctx.restore();
      }
    }

    if (this.flash > 0.1) {
      ctx.globalAlpha = this.flash * (this.qte?.reducedMotion ? 0.15 : 0.45);
      ctx.fillStyle = '#FFF7E0';
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = 1;
    }
  }

  destroy() {
    this._holdBtn?.destroy();
    for (const [btn, fn] of this._tabHandlers) btn.removeEventListener('click', fn);
    this._tabHandlers.length = 0;
  }
}
