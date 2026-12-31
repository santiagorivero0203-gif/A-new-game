/**
 * @module EssenceOrbSystem
 * @description Sistema físico 2.5D Zero-GC de Esencia Ancestral (`SoAParticlePool`).
 * En lugar de sumar números invisibles al contador, enemigos, cofres y jefes eyectan
 * motas, lascas y cristales pixel-art físicos con balística `(x, y, z)`, rebote inelástico
 * en el suelo, sombra escalada por altura y captura magnética críticamente amortiguada
 * (sin órbitas parásitas) hacia el Brazalete de Santi, modulada por Resonancia de Combate.
 * @author Be a Legend Team
 * @version 1.0.0
 */

import { SoAParticlePool, POOL_STATE } from '../render/SoAParticlePool.js';
import { CelSpriteAtlas } from '../render/CelSpriteAtlas.js';

export class EssenceOrbSystem {
  /**
   * @param {number} [capacity=64]
   */
  constructor(capacity = 64) {
    this.pool = new SoAParticlePool(capacity);
    /** @type {number} Multiplicador de Resonancia de Combate (1.0 -> 1.25 -> 1.5) */
    this.resonanceMult = 1.0;
    /** @type {number} Racha actual de parries/esquivas/QTEs limpios sin daño */
    this.resonanceStreak = 0;
    /** @type {number} Acumulador temporal para consolidar avisos en #hud-reward-feed */
    this._feedBatchAmount = 0;
    this._feedBatchTimer = 0;
    this._feedBatchLabel = 'Esencia Ancestral';
    /** @type {number} Contador musical para escalar tono de absorción consecutiva */
    this._chimeCombo = 0;
    this._chimeResetTimer = 0;
  }

  /**
   * Limpia todos los cristales en vuelo (al cambiar de mundo). Si había cristales pendientes
   * del jugador, los acredita de forma segura para que nunca se pierdan al cruzar una puerta.
   * @param {Object|null} [skillTreeManager=null]
   */
  flushAndClear(skillTreeManager = null) {
    if (skillTreeManager && this.pool.count > 0) {
      let leftover = 0;
      for (let i = 0; i < this.pool.count; i++) {
        leftover += this.pool.value[i];
      }
      if (leftover > 0) skillTreeManager.addEssence(Math.round(leftover));
    }
    this.pool.clear();
    this._feedBatchAmount = 0;
    this._feedBatchTimer = 0;
  }

  /**
   * Eleva la racha de Resonancia (parry perfecto, esquiva limpia o QTE exitoso).
   * @param {number} [steps=1]
   * @param {import('../core/StateManager.js').StateManager|null} [stateManager=null]
   */
  addResonance(steps = 1, stateManager = null) {
    this.resonanceStreak = Math.min(10, this.resonanceStreak + Math.max(1, steps | 0));
    this.resonanceMult = this.resonanceStreak >= 6 ? 1.5 : (this.resonanceStreak >= 3 ? 1.25 : 1.0);
    if (stateManager) stateManager.set('essence_resonance', this.resonanceMult);
  }

  /**
   * Reinicia la racha de Resonancia cuando Santi recibe daño directo.
   * @param {import('../core/StateManager.js').StateManager|null} [stateManager=null]
   */
  resetResonance(stateManager = null) {
    if (this.resonanceStreak === 0 && this.resonanceMult === 1.0) return;
    this.resonanceStreak = 0;
    this.resonanceMult = 1.0;
    if (stateManager) stateManager.set('essence_resonance', 1.0);
  }

  /**
   * Descompone una cantidad total de Esencia en cristales físicos de 3 tallas (15, 5, 1)
   * y los eyecta en arco parabólico 2.5D desde `(wx, wy)`.
   * @param {number} wx
   * @param {number} wy
   * @param {number} totalAmount
   * @param {Object} [opts]
   * @param {boolean} [opts.applyResonance=false]
   * @param {string} [opts.sourceLabel='Esencia Ancestral']
   * @param {number} [opts.spreadSpeed=95]
   */
  spawnBurst(wx, wy, totalAmount, opts = null) {
    const base = Math.max(0, Math.round(Number(totalAmount) || 0));
    if (base <= 0) return;
    const mult = opts?.applyResonance ? this.resonanceMult : 1.0;
    let remaining = Math.max(1, Math.round(base * mult));
    if (opts?.sourceLabel) this._feedBatchLabel = opts.sourceLabel;

    const spread = opts?.spreadSpeed ?? 95;
    let spawned = 0;
    // Máximo 10 cristales por ráfaga para mantener densidad visual elegante y O(1)
    while (remaining > 0 && spawned < 10) {
      let chunk = 1;
      let tier = 0;
      if (remaining >= 15 && spawned < 8) {
        chunk = 15;
        tier = 2;
      } else if (remaining >= 5 && spawned < 9) {
        chunk = 5;
        tier = 1;
      } else if (spawned === 9) {
        chunk = remaining;
        tier = chunk >= 10 ? 2 : (chunk >= 4 ? 1 : 0);
      }
      remaining -= chunk;
      spawned++;

      const angle = (Math.PI * 2 * (spawned - 0.5)) / Math.max(3, Math.min(10, spawned + 2)) + (Math.random() - 0.5) * 0.55;
      const spd = spread * (0.48 + Math.random() * 0.62);
      const vx = Math.cos(angle) * spd;
      const vy = Math.sin(angle) * spd * 0.72;
      const vz = 165 + Math.random() * 95 + tier * 24;
      this.pool.spawn(wx, wy, 10 + tier * 3, vx, vy, vz, 35, chunk, tier, tier, tier === 2 ? 12 : (tier === 1 ? 10 : 8), POOL_STATE.BALLISTIC);
    }
  }

  /**
   * Simula balística 2.5D, atracción magnética críticamente amortiguada hacia Santi
   * y consolida el aviso de recompensa en `#hud-reward-feed`.
   * @param {number} dt
   * @param {Object} context
   */
  update(dt, context) {
    if (this._chimeResetTimer > 0) {
      this._chimeResetTimer -= dt;
      if (this._chimeResetTimer <= 0) this._chimeCombo = 0;
    }

    if (this._feedBatchTimer > 0) {
      this._feedBatchTimer -= dt;
      if (this._feedBatchTimer <= 0 && this._feedBatchAmount > 0) {
        const amt = Math.round(this._feedBatchAmount);
        this._feedBatchAmount = 0;
        if (context?.uiManager && typeof context.uiManager.pushRewardFeed === 'function') {
          context.uiManager.pushRewardFeed({
            id: 'essence_gain',
            label: this._feedBatchLabel || 'Esencia Ancestral',
            amount: amt,
            accent: '#D4A349'
          });
        }
      }
    }

    const p = this.pool;
    if (p.count === 0) return;

    p.stepBallistics(dt, {
      gravity: 680,
      airDrag: 2.4,
      restitution: 0.46,
      groundFriction: 0.72,
      expireOnMaxAge: false
    });

    const player = context?.player;
    if (!player || player.isDead) return;
    const px = player.pos.x + player.width * 0.5;
    const py = player.pos.y + player.height * 0.5;
    const obsidianBoost = context?.equipmentManager?.activeTemperId === 'temper_obsidian' ? 1.65 : 1.0;
    const magRadius = Math.round(118 * obsidianBoost);
    const magRadSq = magRadius * magRadius;
    const captureRadSq = 18 * 18;
    const dampPerp = Math.exp(-14 * dt);

    for (let i = p.count - 1; i >= 0; i--) {
      if (p.age[i] < 0.24) continue;
      const dx = px - p.x[i];
      const dy = py - p.y[i];
      const dSq = dx * dx + dy * dy;

      if (dSq <= captureRadSq) {
        const val = Math.max(1, Math.round(p.value[i]));
        p.removeAt(i);
        if (context.skillTreeManager) {
          context.skillTreeManager.addEssence(val);
        } else if (context.state) {
          context.state.set('player_essence', (context.state.get('player_essence') || 0) + val);
        }
        this._feedBatchAmount += val;
        this._feedBatchTimer = 0.28;
        this._chimeCombo = Math.min(8, this._chimeCombo + 1);
        this._chimeResetTimer = 0.65;
        if (context.audioManager) {
          if (typeof context.audioManager.playEssencePickup === 'function') {
            context.audioManager.playEssencePickup(this._chimeCombo);
          } else if (typeof context.audioManager.playHeal === 'function' && this._chimeCombo <= 2) {
            context.audioManager.playHeal();
          }
        }
        continue;
      }

      if (dSq <= magRadSq || p.state[i] === POOL_STATE.MAGNETIC) {
        p.state[i] = POOL_STATE.MAGNETIC;
        const dist = Math.max(1, Math.sqrt(dSq));
        const rx = dx / dist;
        const ry = dy / dist;
        const vRad = p.vx[i] * rx + p.vy[i] * ry;
        const vPerpX = (p.vx[i] - vRad * rx) * dampPerp;
        const vPerpY = (p.vy[i] - vRad * ry) * dampPerp;
        const accel = 980 * (1 + magRadius / Math.max(20, dist));
        const nextVRad = Math.min(440, Math.max(110, vRad + accel * dt));
        p.vx[i] = rx * nextVRad + vPerpX;
        p.vy[i] = ry * nextVRad + vPerpY;
        p.x[i] += p.vx[i] * dt;
        p.y[i] += p.vy[i] * dt;
        // Elevar ligeramente hacia la altura del brazalete de Santi
        p.z[i] += (12 - p.z[i]) * Math.min(1, 10 * dt);
      }
    }
  }

  /**
   * Renderiza las sombras escaladas por altura `z` y los cristales facetados 1:1 en Zero-GC.
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} clockSec
   */
  render(ctx, clockSec = 0) {
    const p = this.pool;
    if (!ctx || p.count === 0) return;

    const prevAlpha = ctx.globalAlpha;
    // 1. Sombras elípticas en el suelo escaladas inversamente a la altura z
    ctx.fillStyle = '#090E18';
    for (let i = 0; i < p.count; i++) {
      const z = p.z[i];
      const scale = Math.max(0.45, Math.min(1.0, 1 - z / 96));
      const sw = Math.max(4, Math.round((p.kind[i] === 2 ? 10 : 7) * scale));
      const sx = Math.round(p.x[i] - sw * 0.5);
      const sy = Math.round(p.y[i] - 1);
      ctx.globalAlpha = 0.34 * scale;
      ctx.fillRect(sx, sy, sw, 3);
    }
    ctx.globalAlpha = prevAlpha;

    // 2. Cristales facetados con flotación sutil en reposo
    for (let i = 0; i < p.count; i++) {
      const tier = p.kind[i];
      const spr = CelSpriteAtlas.getEssenceCrystalSprite(tier);
      const bob = p.state[i] === POOL_STATE.RESTING ? Math.sin(clockSec * 4.5 + i * 1.3) * 2.2 : 0;
      const dx = Math.round(p.x[i] - 8);
      const dy = Math.round(p.y[i] - p.z[i] - 11 + bob);
      if (spr) {
        ctx.drawImage(spr, dx, dy);
      } else {
        ctx.fillStyle = '#D4A349';
        ctx.fillRect(dx + 6, dy + 6, 4, 4);
      }
    }
  }
}
