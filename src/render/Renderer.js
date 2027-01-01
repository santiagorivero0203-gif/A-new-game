/**
 * @module Renderer
 * @description Administrador del contexto gráfico principal para el dibujo de la escena.
 * Controla el ciclo begin/end de la cámara, el pintado de entidades ordenadas por profundidad
 * y utilidades de depuración visual de hitboxes (cajas de colisión).
 * @author Be a Legend Team
 * @version 1.1.0
 */
export class Renderer {
  /**
   * @param {HTMLCanvasElement} canvas
   */
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.ctx.imageSmoothingEnabled = false;
  }

  /**
   * Reestablece el suavizado de imagen en false tras cualquier cambio de dimensiones del canvas.
   */
  resize() {
    this.ctx.imageSmoothingEnabled = false;
  }

  /**
   * Limpia el canvas principal antes de iniciar el nuevo fotograma con relleno opaco rápido.
   */
  clear() {
    this.ctx.fillStyle = '#050811';
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
  }

  /**
   * Prepara el canvas y aplica la matriz de transformación de la cámara.
   * Asegura que el modo pixel-perfect (imageSmoothingEnabled = false) permanezca activo.
   * @param {import('./Camera.js').Camera} camera
   */
  begin(camera) {
    this.clear();
    this.ctx.imageSmoothingEnabled = false;
    camera.applyTransform(this.ctx);
  }

  /**
   * Restaura la transformación de la cámara al finalizar el dibujado de elementos del mundo.
   * @param {import('./Camera.js').Camera} camera
   */
  end(camera) {
    camera.restoreTransform(this.ctx);
  }

  /**
   * Renderiza los conos de visión únicamente cuando StealthSystem está activado.
   * Cuando está archivado/inactivo retorna de inmediato en O(1).
   * @param {Array<Object>} entities
   * @param {import('../systems/StealthSystem.js').StealthSystem|null} [stealthSystem=null]
   * @param {((key: string) => HTMLCanvasElement|null)|null} [getConeSpriteFn=null]
   */
  drawEnemyGroundDecals(entities, stealthSystem = null, getConeSpriteFn = null) {
    if (!stealthSystem || !stealthSystem.enabled) return;

    const ctx = this.ctx;
    for (let i = 0; i < entities.length; i++) {
      const ent = entities[i];
      if (!ent || ent.active === false || ent.isDead || typeof ent.drawVisionCone !== 'function') {
        continue;
      }
      ent.drawVisionCone(ctx, stealthSystem, getConeSpriteFn);
    }
  }

  /**
   * Renderiza entidades pre-filtradas por Frustum y ordenadas por Y-Sort.
   * @param {Array<Object>} entities
   * @param {boolean} [alreadyCulled=false]
   * @param {import('./Camera.js').Camera|null} [camera=null]
   */
  drawEntities(entities, camera = null, alreadyCulled = false, playerCenter = null) {
    const bounds = (!alreadyCulled && camera && typeof camera.getVisibleWorldBounds === 'function')
      ? camera.getVisibleWorldBounds(112)
      : null;

    const ctx = this.ctx;
    for (let i = 0; i < entities.length; i++) {
      const ent = entities[i];
      if (!ent || ent.active === false) continue;

      if (bounds) {
        if (
          ent.pos.x + ent.width < bounds.minX ||
          ent.pos.x > bounds.maxX ||
          ent.pos.y + ent.height < bounds.minY ||
          ent.pos.y > bounds.maxY
        ) {
          continue;
        }
      }

      ent.draw(ctx, playerCenter);
    }
  }

  /**
   * Proyecta sombras pixel-art direccionales 2.5D moduladas por ciclo solar continuo
   * y por fuentes de luz cercanas (`LightManager.getNearestLight`) en Zero-GC.
   * @param {Array<Object>} treeEntities
   * @param {import('./Camera.js').Camera|null} [camera=null]
   * @param {number} [time=0] - Reloj continuo en segundos.
   * @param {number} [sunSkewX=6] - Desplazamiento horizontal solar continuo.
   * @param {number} [sunSkewY=6] - Desplazamiento vertical solar continuo.
   * @param {number} [shadowAlpha=0.22] - Densidad de sombra según elevación solar.
   */
  drawCanopyShadows(treeEntities, camera = null, time = 0, sunSkewX = 6, sunSkewY = 6, shadowAlpha = 0.22) {
    if (!treeEntities || treeEntities.length === 0) return;

    const bounds = (camera && typeof camera.getVisibleWorldBounds === 'function')
      ? camera.getVisibleWorldBounds(140)
      : null;

    const ctx = this.ctx;
    const sway = Math.round(Math.sin(time * 0.75) * 2);
    const prevAlpha = ctx.globalAlpha;

    for (let i = 0; i < treeEntities.length; i++) {
      const ent = treeEntities[i];
      if (!ent) continue;

      if (bounds) {
        if (
          ent.pos.x + ent.width < bounds.minX ||
          ent.pos.x > bounds.maxX ||
          ent.pos.y + ent.height < bounds.minY ||
          ent.pos.y > bounds.maxY
        ) {
          continue;
        }
      }

      const hScale = ent.heightScale || 1.0;
      const cx = Math.round(ent.pos.x + ent.width * 0.5 + sway + sunSkewX * hScale);
      const cy = Math.round(ent.pos.y + ent.height - 10 + Math.round((sunSkewY - 6) * 0.6));
      const tv = (ent.variant || 0) & 3;
      const outerW = Math.round((tv === 2 ? 48 : tv === 1 ? 54 : 64) * hScale);
      const midW = outerW - 8;
      const innerW = Math.round(outerW * 0.68);

      // Óvalo pixel-art escalonado exterior (hex fijo + globalAlpha para 0 strings por frame)
      ctx.fillStyle = '#0C1430';
      ctx.globalAlpha = shadowAlpha;
      ctx.fillRect(cx - Math.floor(outerW * 0.5), cy - 7, outerW, 14);
      ctx.fillRect(cx - Math.floor(midW * 0.5), cy - 9, midW, 18);

      ctx.globalAlpha = shadowAlpha * 0.64;
      ctx.fillRect(cx - Math.floor(innerW * 0.5), cy - 5, innerW, 10);
    }
    ctx.globalAlpha = prevAlpha;
  }

  /**
   * Proyecta sombras arquitectónicas 2.5D direccionales moduladas por ciclo solar
   * bajo edificios visibles (`House`), reforzando el anclaje volumétrico al suelo.
   * @param {Array<Object>} houseEntities
   * @param {import('./Camera.js').Camera|null} [camera=null]
   * @param {number} [sunSkewX=8]
   * @param {number} [sunSkewY=6]
   * @param {number} [shadowAlpha=0.22]
   */
  drawBuildingShadows(houseEntities, camera = null, sunSkewX = 8, sunSkewY = 6, shadowAlpha = 0.22) {
    if (!houseEntities || houseEntities.length === 0) return;

    const bounds = (camera && typeof camera.getVisibleWorldBounds === 'function')
      ? camera.getVisibleWorldBounds(180)
      : null;

    const ctx = this.ctx;
    const prevAlpha = ctx.globalAlpha;
    ctx.fillStyle = '#0B101D';

    for (let i = 0; i < houseEntities.length; i++) {
      const h = houseEntities[i];
      if (!h) continue;
      if (bounds) {
        if (
          h.pos.x + h.width < bounds.minX ||
          h.pos.x > bounds.maxX ||
          h.pos.y + h.height < bounds.minY ||
          h.pos.y > bounds.maxY
        ) {
          continue;
        }
      }
      const hb = h.getHitbox();
      const tallBonus = h.storyProfile === 'tall' ? 6 : (h.storyProfile === 'low' ? -2 : 2);
      const offX = Math.round(sunSkewX + (sunSkewX >= 0 ? tallBonus * 0.45 : -tallBonus * 0.45));
      const offY = Math.round(sunSkewY + tallBonus * 0.4);
      ctx.globalAlpha = shadowAlpha;
      ctx.fillRect(Math.round(hb.x + offX), Math.round(hb.y + offY), Math.round(hb.width), Math.round(hb.height + 4));
      ctx.globalAlpha = shadowAlpha * 0.78;
      ctx.fillRect(Math.round(hb.x - 2), Math.round(hb.y + hb.height - 2), Math.round(hb.width + 6), 6);
    }
    ctx.globalAlpha = prevAlpha;
  }

  /**
   * Proyecta sombras direccionales dinámicas bajo actores (Santi, NPCs, enemigos),
   * mezclando el ángulo solar con la fuente de luz puntual más cercana (Antorcha/Fogata) en Zero-GC.
   * @param {Array<Object>} entities
   * @param {import('./LightManager.js').LightManager|null} lightManager
   * @param {number} [sunSkewX=4]
   * @param {number} [shadowAlpha=0.26]
   */
  drawDynamicActorShadows(entities, lightManager = null, sunSkewX = 4, shadowAlpha = 0.26) {
    if (!entities || entities.length === 0) return;
    const ctx = this.ctx;
    const prevAlpha = ctx.globalAlpha;
    ctx.fillStyle = '#090E18';

    for (let i = 0; i < entities.length; i++) {
      const ent = entities[i];
      if (!ent || ent.active === false || ent.isDead) continue;
      const isActor = typeof ent.hasTag === 'function'
        && (ent.hasTag('player') || ent.hasTag('enemy') || ent.hasTag('npc'));
      if (!isActor) continue;

      const elevLiftY = ent.visualElevation > 1
        ? -Math.round((Math.max(1, ent.visualElevation) - 1) * 10)
        : 0;
      const fx = ent.pos.x + ent.width * 0.5;
      const fy = ent.pos.y + ent.height - 3 + elevLiftY;
      let sx = sunSkewX * 0.45;
      let sy = 2;

      if (lightManager && typeof lightManager.getNearestLight === 'function') {
        const near = lightManager.getNearestLight(fx, fy, 220);
        if (near.found && near.light && near.distSq > 9) {
          const r = near.light.radius || 160;
          const rSq = r * r;
          if (near.distSq < rSq) {
            const t = 1 - (near.distSq / rSq);
            const wL = t * t;
            const dist = Math.sqrt(near.distSq);
            const lx = (near.dx / dist) * 9;
            const ly = (near.dy / dist) * 4;
            sx = sx * (1 - wL) + lx * wL;
            sy = sy * (1 - wL) + ly * wL;
          }
        }
      }

      const cx = Math.round(fx + sx);
      const cy = Math.round(fy + sy);
      const w = ent.width >= 48 ? 30 : 18;
      ctx.globalAlpha = shadowAlpha;
      ctx.fillRect(cx - (w >> 1), cy - 3, w, 6);
      ctx.fillRect(cx - ((w - 4) >> 1), cy - 4, w - 4, 8);
    }
    ctx.globalAlpha = prevAlpha;
  }

  /**
   * Dibuja los límites de colisión de las entidades para depuración.
   * @param {Array<import('../entities/Entity.js').Entity>} entities
   */
  drawColliders(entities) {
    this.ctx.save();
    this.ctx.strokeStyle = '#FF3B30';
    this.ctx.lineWidth = 1;

    for (let i = 0; i < entities.length; i++) {
      const entity = entities[i];
      const hitbox = entity.getHitbox();
      this.ctx.strokeRect(hitbox.x, hitbox.y, hitbox.width, hitbox.height);
    }

    this.ctx.restore();
  }
}
