/**
 * @module CaveAtmosphereSystem
 * @description Simulador ambiental subterráneo Zero-GC para cuevas reales:
 * gestiona goteras cayendo desde estalactitas/cornisas con gravedad (`540 px/s^2`),
 * salpicaduras en ondas elípticas pixel-art `2:1` sobre la roca húmeda y motas minerales
 * flotantes usando `SoAParticlePool` (48 ranuras en `Float32Array`, 0 objetos por frame).
 * @author Be a Legend Team
 * @version 1.0.0
 */

import { SoAParticlePool, POOL_STATE } from '../render/SoAParticlePool.js';

const BIOME_DROP_PALETTE = {
  cave_grotto: { drop: '#93C5FD', ring: '#64748B', dust: '#D4A349' },
  cave_mycelium: { drop: '#6EE7B7', ring: '#34D399', dust: '#34D399' },
  cave_basalt: { drop: '#7DD3FC', ring: '#38BDF8', dust: '#E06D3B' },
  cave_astral: { drop: '#DDD6FE', ring: '#A855F7', dust: '#C084FC' }
};

export class CaveAtmosphereSystem {
  constructor() {
    this.pool = new SoAParticlePool(48);
    this.active = false;
    this.biome = 'cave_grotto';
    /** @type {Array<{x: number, y: number}>} Puntos de goteo anclados a estalactitas/techo */
    this.emitters = [];
    this._spawnTimer = 0.35;
    this._dustPhase = 0;
  }

  /**
   * Configura el sistema al cargar un mundo o cueva.
   * @param {boolean} isCave
   * @param {string} biome
   * @param {Object|null} levelData
   * @param {import('../world/Tilemap.js').Tilemap|null} tilemap
   */
  configure(isCave, biome, levelData, tilemap) {
    this.pool.clear();
    this.emitters.length = 0;
    this.active = Boolean(isCave);
    this.biome = biome || 'cave_grotto';
    this._spawnTimer = 0.25;
    if (!this.active || !tilemap) return;

    // 1. Anclar goteras a estalactitas explícitas del nivel si existen
    if (levelData && Array.isArray(levelData.props)) {
      for (let i = 0; i < levelData.props.length; i++) {
        const p = levelData.props[i];
        if (p && p.propType === 'cave_stalactite') {
          this.emitters.push({ x: p.x + 16, y: p.y + 42 });
        }
      }
    }

    // 2. Complementar con puntos deterministas sobre suelo caminable interior si hay pocos
    if (this.emitters.length < 10 && Array.isArray(tilemap.grid)) {
      const ts = tilemap.tileSize || 32;
      for (let r = 3; r < tilemap.rows - 3; r += 3) {
        for (let c = 3; c < tilemap.cols - 3; c += 4) {
          const t = tilemap.grid[r]?.[c];
          if (t === 0 || t === 1 || t === 5) {
            if (((r * 7 + c * 13) % 3) === 0) {
              this.emitters.push({ x: c * ts + 16, y: r * ts + 16 });
            }
          }
        }
      }
    }
  }

  /**
   * Simula el crecimiento de gota, caída acelerada y expansión de onda capilar `2:1`.
   * @param {number} dt
   * @param {Object} [context=null]
   */
  update(dt, context = null) {
    if (!this.active) return;
    this._dustPhase += dt;

    // Emitir nuevas goteras desde los emisores activos
    if (this.emitters.length > 0) {
      this._spawnTimer -= dt;
      if (this._spawnTimer <= 0) {
        this._spawnTimer = 0.28 + Math.random() * 0.42;
        const em = this.emitters[(Math.random() * this.emitters.length) | 0];
        const height = 46 + Math.random() * 28;
        // state=BALLISTIC, size=altura de inicio, value=0.35s de formación colgando antes de caer
        this.pool.spawn(em.x, em.y, height, 0, 0, 0, 1.8, 0.35, 0, 0, height, POOL_STATE.BALLISTIC);
      }
    }

    const p = this.pool;
    for (let i = p.count - 1; i >= 0; i--) {
      p.age[i] += dt;
      const st = p.state[i];

      if (st === POOL_STATE.BALLISTIC) {
        // Fase 1: gota engordando colgada de la estalactita
        if (p.age[i] < p.value[i]) continue;
        // Fase 2: caída libre acelerada g = 540 px/s^2
        p.vz[i] -= 540 * dt;
        p.z[i] += p.vz[i] * dt;
        if (p.z[i] <= 0) {
          p.z[i] = 0;
          p.vz[i] = 0;
          p.state[i] = POOL_STATE.RING;
          p.age[i] = 0;
          p.maxAge[i] = 0.55;
          // Eco de gota sutil si cae cerca de Santi
          const player = context?.player;
          if (player && context?.audioManager && typeof context.audioManager.playWaterDrip === 'function') {
            const dx = p.x[i] - player.pos.x;
            const dy = p.y[i] - player.pos.y;
            if (dx * dx + dy * dy <= 210 * 210 && Math.random() < 0.38) {
              context.audioManager.playWaterDrip();
            }
          }
        }
      } else if (st === POOL_STATE.RING) {
        if (p.age[i] >= p.maxAge[i]) {
          p.removeAt(i);
        }
      }
    }
  }

  /**
   * Dibuja gotas en caída con estela vertical y ondas capilares `2:1` pixel-art en el suelo.
   * @param {CanvasRenderingContext2D} ctx
   * @param {import('../render/Camera.js').Camera} camera
   */
  render(ctx, camera) {
    if (!this.active || !ctx) return;
    const pal = BIOME_DROP_PALETTE[this.biome] || BIOME_DROP_PALETTE.cave_grotto;
    const bounds = camera && typeof camera.getVisibleWorldBounds === 'function'
      ? camera.getVisibleWorldBounds(64)
      : null;
    const p = this.pool;
    const prevAlpha = ctx.globalAlpha;

    for (let i = 0; i < p.count; i++) {
      const wx = p.x[i];
      const wy = p.y[i];
      if (bounds && (wx < bounds.minX || wx > bounds.maxX || wy < bounds.minY || wy > bounds.maxY)) {
        continue;
      }

      if (p.state[i] === POOL_STATE.BALLISTIC) {
        const sy = Math.round(wy - p.z[i]);
        const sx = Math.round(wx);
        if (p.age[i] < p.value[i]) {
          // Gota colgando
          const grow = p.age[i] / Math.max(0.1, p.value[i]);
          ctx.globalAlpha = 0.85;
          ctx.fillStyle = pal.drop;
          ctx.fillRect(sx - 1, sy, 2, grow > 0.55 ? 3 : 2);
        } else {
          // Gota en caída con estela fina
          ctx.globalAlpha = 0.4;
          ctx.fillStyle = pal.drop;
          ctx.fillRect(sx, sy - 4, 1, 4);
          ctx.globalAlpha = 0.92;
          ctx.fillRect(sx - 1, sy, 2, 3);
        }
      } else if (p.state[i] === POOL_STATE.RING) {
        const t = Math.min(1, p.age[i] / Math.max(0.1, p.maxAge[i]));
        const radX = Math.round(2 + 15 * Math.sqrt(t));
        const radY = Math.max(1, Math.round(radX * 0.5));
        const fade = (1 - t) * (1 - t);
        ctx.globalAlpha = fade * 0.72;
        ctx.strokeStyle = pal.ring;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(Math.round(wx), Math.round(wy), radX, radY, 0, 0, Math.PI * 2);
        ctx.stroke();
        if (t < 0.25) {
          ctx.fillStyle = pal.drop;
          ctx.fillRect(Math.round(wx - 2), Math.round(wy - 2 - t * 14), 1, 2);
          ctx.fillRect(Math.round(wx + 2), Math.round(wy - 1 - t * 12), 1, 2);
        }
      }
    }

    // Motas minerales subterráneas flotantes (Zero-GC deterministas)
    if (bounds) {
      ctx.fillStyle = pal.dust;
      const step = 96;
      const startX = Math.floor(bounds.minX / step) * step;
      const startY = Math.floor(bounds.minY / step) * step;
      for (let gy = startY; gy <= bounds.maxY; gy += step) {
        for (let gx = startX; gx <= bounds.maxX; gx += step) {
          const seed = Math.abs(gx * 13 + gy * 29);
          const ox = ((seed * 37) % 72) + Math.sin(this._dustPhase * 0.9 + seed) * 7;
          const oy = ((seed * 53) % 72) + Math.cos(this._dustPhase * 0.7 + seed) * 5;
          ctx.globalAlpha = 0.16 + 0.14 * Math.sin(this._dustPhase * 2.1 + seed);
          ctx.fillRect(Math.round(gx + ox), Math.round(gy + oy), 2, 2);
        }
      }
    }
    ctx.globalAlpha = prevAlpha;
  }
}
