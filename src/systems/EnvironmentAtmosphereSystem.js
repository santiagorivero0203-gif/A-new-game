/**
 * @module EnvironmentAtmosphereSystem
 * @description Simulador ambiental Zero-GC para interiores, cuevas y exteriores.
 * Generaliza la arquitectura de `CaveAtmosphereSystem` usando `SoAParticlePool(64)` en
 * `Float32Array` con 6 comportamientos discretos:
 * - `DRIP_BALLISTIC` (goteras balísticas en cuevas + eco estéreo)
 * - `EMBER_RISE` (ceniza y brasas ascendentes en herrería/caldera)
 * - `DUST_SHAFT` (motas de polvo visibles únicamente dentro de `freeform_poly` activos)
 * - `SPORE_DRIFT` (esporas suaves en pantano/caverna micelar)
 * - `VAPOR_BUBBLE` (vapor botánico ascendente en botica)
 * - `STATIC_SPARK` (chispas verticales sagradas en santuarios/ciudadela)
 * @author Be a Legend Team
 * @version 1.0.0
 */

import { SoAParticlePool, POOL_STATE } from '../render/SoAParticlePool.js';
import { getAtmosphereProfile } from '../data/AtmosphereProfiles.js';

export class EnvironmentAtmosphereSystem {
  constructor() {
    this.pool = new SoAParticlePool(64);
    this.active = false;
    this.behavior = 'DUST_SHAFT';
    this.colors = ['#E6ECF2', '#CBD5E1'];
    this.maxParticles = 40;
    this.emitters = [];
    this._spawnTimer = 0.2;
    this._phase = 0;
    this._mapW = 640;
    this._mapH = 360;
    this._lightManager = null;
  }

  /**
   * Configura emisores y comportamiento de partículas para el nivel activo.
   * @param {string} profileId
   * @param {Object|null} levelData
   * @param {import('../world/Tilemap.js').Tilemap|null} tilemap
   * @param {import('../render/LightManager.js').LightManager|null} [lightManager=null]
   */
  configure(profileId, levelData, tilemap, lightManager = null) {
    this.pool.clear();
    this.emitters.length = 0;
    this._lightManager = lightManager;

    const prof = getAtmosphereProfile(profileId);
    this.behavior = prof.particleBehavior || 'DUST_SHAFT';
    this.colors = prof.particleColors || ['#E6ECF2', '#CBD5E1'];
    this.maxParticles = Math.min(64, prof.maxParticles || 40);
    this._mapW = tilemap ? (tilemap.cols * (tilemap.tileSize || 32)) : ((levelData?.cols || 20) * 32);
    this._mapH = tilemap ? (tilemap.rows * (tilemap.tileSize || 32)) : ((levelData?.rows || 14) * 32);
    this.active = true;
    this._spawnTimer = 0.15;

    // Anclar emisores a props relevantes (fraguas, alambiques, chimeneas, calderos, estalactitas)
    if (levelData && Array.isArray(levelData.props)) {
      for (let i = 0; i < levelData.props.length; i++) {
        const p = levelData.props[i];
        if (!p) continue;
        if (this.behavior === 'EMBER_RISE' && (p.propType === 'hearth_fireplace' || p.propType === 'forge_anvil_station' || p.propType === 'cave_brazier' || p.propType === 'inn_hearth_pot' || p.propType === 'wall_sconce')) {
          this.emitters.push({ x: p.x + 20, y: p.y + 14 });
        } else if (this.behavior === 'VAPOR_BUBBLE' && (p.propType === 'alchemy_alembic' || p.propType === 'mortar_station' || p.propType === 'herb_drying_rack')) {
          this.emitters.push({ x: p.x + 20, y: p.y + 14 });
        } else if (this.behavior === 'DRIP_BALLISTIC' && p.propType === 'cave_stalactite') {
          this.emitters.push({ x: p.x + 16, y: p.y + 42 });
        } else if (this.behavior === 'STATIC_SPARK' && (p.propType === 'relic_pedestal' || p.propType === 'sanctuary_altar' || p.propType === 'solar_seal' || p.propType === 'elemental_brazier' || p.propType === 'astrolabe_stand')) {
          this.emitters.push({ x: p.x + 20, y: p.y + 18 });
        } else if (this.behavior === 'DUST_SHAFT' && p.propType === 'floor_skylight') {
          this.emitters.push({ x: p.x + 32, y: p.y + 24 });
        }
      }
    }

    // Sembrar partículas iniciales en DUST_SHAFT / SPORE_DRIFT para atmósfera viva desde frame 1
    if (this.behavior === 'DUST_SHAFT' || this.behavior === 'SPORE_DRIFT') {
      const seedCount = Math.min(20, this.maxParticles);
      for (let i = 0; i < seedCount; i++) {
        const px = 48 + Math.random() * Math.max(64, this._mapW - 96);
        const py = 64 + Math.random() * Math.max(64, this._mapH - 96);
        this.pool.spawn(
          px, py, 0,
          (Math.random() - 0.5) * 6,
          -4 + Math.random() * 8,
          0,
          4.0 + Math.random() * 4.0,
          0, i & 1, i & 1, 2, POOL_STATE.RESTING
        );
      }
    }
  }

  /**
   * Actualiza partículas ambientales en Zero-GC.
   * @param {number} dt
   * @param {Object} [context=null]
   */
  update(dt, context = null) {
    if (!this.active) return;
    this._phase += dt;

    const p = this.pool;
    // Emisión controlada respetando maxParticles
    if (p.count < this.maxParticles) {
      this._spawnTimer -= dt;
      if (this._spawnTimer <= 0) {
        if (this.behavior === 'EMBER_RISE') {
          this._spawnTimer = 0.14 + Math.random() * 0.16;
          const em = this.emitters.length > 0
            ? this.emitters[(Math.random() * this.emitters.length) | 0]
            : { x: 64 + Math.random() * (this._mapW - 128), y: this._mapH * 0.55 };
          p.spawn(em.x + (Math.random() - 0.5) * 32, em.y, 0, (Math.random() - 0.5) * 14, -(18 + Math.random() * 24), 0, 1.4 + Math.random() * 1.1, 0, Math.random() < 0.5 ? 0 : 1, 0, 2, POOL_STATE.RESTING);
        } else if (this.behavior === 'VAPOR_BUBBLE') {
          this._spawnTimer = 0.22 + Math.random() * 0.24;
          const em = this.emitters.length > 0
            ? this.emitters[(Math.random() * this.emitters.length) | 0]
            : { x: this._mapW * 0.5, y: this._mapH * 0.45 };
          p.spawn(em.x + (Math.random() - 0.5) * 26, em.y, 0, (Math.random() - 0.5) * 8, -(12 + Math.random() * 14), 0, 1.6 + Math.random() * 1.0, 0, Math.random() < 0.5 ? 0 : 1, 0, 2, POOL_STATE.RESTING);
        } else if (this.behavior === 'STATIC_SPARK') {
          this._spawnTimer = 0.18 + Math.random() * 0.25;
          const em = this.emitters.length > 0
            ? this.emitters[(Math.random() * this.emitters.length) | 0]
            : { x: 64 + Math.random() * (this._mapW - 128), y: 80 + Math.random() * (this._mapH - 120) };
          p.spawn(em.x + (Math.random() - 0.5) * 44, em.y + (Math.random() - 0.5) * 20, 0, 0, -(16 + Math.random() * 16), 0, 1.2 + Math.random() * 0.9, 0, Math.random() < 0.5 ? 0 : 1, 0, 2, POOL_STATE.RESTING);
        } else if (this.behavior === 'DUST_SHAFT' || this.behavior === 'SPORE_DRIFT') {
          this._spawnTimer = 0.35 + Math.random() * 0.35;
          const shafts = this._lightManager && this.behavior === 'DUST_SHAFT'
            ? this._lightManager.getActiveShaftBounds()
            : null;
          let sx = 48 + Math.random() * Math.max(64, this._mapW - 96);
          let sy = 64 + Math.random() * Math.max(64, this._mapH - 96);
          if (shafts && shafts.length > 0) {
            const b = shafts[(Math.random() * shafts.length) | 0];
            sx = b.minX + Math.random() * Math.max(12, b.maxX - b.minX);
            sy = b.minY + Math.random() * Math.max(12, b.maxY - b.minY);
          } else if (this.emitters.length > 0) {
            const em = this.emitters[(Math.random() * this.emitters.length) | 0];
            sx = em.x + (Math.random() - 0.5) * 44;
            sy = em.y + (Math.random() - 0.5) * 32;
          }
          p.spawn(sx, sy, 0, (Math.random() - 0.5) * 7, -3 + Math.random() * 6, 0, 4.0 + Math.random() * 3.0, 0, Math.random() < 0.5 ? 0 : 1, 0, 2, POOL_STATE.RESTING);
        } else {
          this._spawnTimer = 0.5;
        }
      }
    }

    // Avanzar partículas existentes
    for (let i = p.count - 1; i >= 0; i--) {
      p.age[i] += dt;
      if (p.age[i] >= p.maxAge[i]) {
        p.removeAt(i);
        continue;
      }
      p.x[i] += (p.vx[i] + Math.sin(this._phase * 2.0 + i) * 3.5) * dt;
      p.y[i] += p.vy[i] * dt;
    }

    // Paneo estéreo sutil si hay emisor de fuego cercano (solo en herrería/cueva)
    if (this.behavior === 'DRIP_BALLISTIC' && context?.audioManager && this.emitters.length > 0 && context.player && Math.random() < dt * 0.6) {
      const em = this.emitters[(Math.random() * this.emitters.length) | 0];
      const dx = em.x - context.player.pos.x;
      const pan = Math.max(-0.85, Math.min(0.85, dx / 220));
      if (typeof context.audioManager.playWaterDrip === 'function') {
        context.audioManager.playWaterDrip(pan);
      }
    }
  }

  /**
   * Renderiza las partículas en el lienzo de mundo. En `DUST_SHAFT`, solo dibuja motas
   * cuyo `(x, y)` cae dentro de algún `freeform_poly` activo.
   * @param {CanvasRenderingContext2D} ctx
   * @param {import('../render/Camera.js').Camera} camera
   */
  render(ctx, camera) {
    if (!this.active || !ctx || this.pool.count === 0) return;
    const p = this.pool;
    const shafts = (this.behavior === 'DUST_SHAFT' && this._lightManager)
      ? this._lightManager.getActiveShaftBounds()
      : null;
    const bounds = camera && typeof camera.getVisibleWorldBounds === 'function'
      ? camera.getVisibleWorldBounds(48)
      : null;
    const prevAlpha = ctx.globalAlpha;

    for (let i = 0; i < p.count; i++) {
      const wx = p.x[i];
      const wy = p.y[i];
      if (bounds && (wx < bounds.minX || wx > bounds.maxX || wy < bounds.minY || wy > bounds.maxY)) {
        continue;
      }

      if (shafts && shafts.length > 0) {
        let inside = false;
        for (let s = 0; s < shafts.length; s++) {
          const b = shafts[s];
          if (wx >= b.minX && wx <= b.maxX && wy >= b.minY && wy <= b.maxY) {
            inside = true;
            break;
          }
        }
        if (!inside && this.emitters.length > 0) {
          for (let e = 0; e < this.emitters.length; e++) {
            const em = this.emitters[e];
            if (Math.abs(wx - em.x) <= 32 && Math.abs(wy - em.y) <= 24) {
              inside = true;
              break;
            }
          }
        }
        if (!inside) continue;
      }

      const lifeT = p.age[i] / Math.max(0.1, p.maxAge[i]);
      const fade = lifeT < 0.2 ? (lifeT / 0.2) : (1 - (lifeT - 0.2) / 0.8);
      ctx.globalAlpha = (this.behavior === 'DUST_SHAFT' ? 0.24 : 0.72) * Math.max(0, fade);
      ctx.fillStyle = this.colors[p.kind[i] & 1] || this.colors[0];
      const sz = this.behavior === 'VAPOR_BUBBLE' && lifeT > 0.5 ? 3 : 2;
      ctx.fillRect(Math.round(wx), Math.round(wy), sz, sz);
    }

    ctx.globalAlpha = prevAlpha;
  }
}
