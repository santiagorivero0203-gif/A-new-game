/**
 * @module LightManager
 * @description Gestor de iluminación atmosférica cuantizada pixel-art (4 bandas discretas)
 * y 4 primitivas de luz Zero-GC sobre `#light-canvas`:
 * - `radial_spot`: foco circular cuantizado (antorchas, braseros, aura de Santi).
 * - `freeform_poly`: polígono de 4 vértices para haces de ventanas sincronizados con `WorldClock`.
 * - `directional_bounce`: elipse 2:1 achatada para rebotes rasantes sobre suelo/muro.
 * - `emissive_exempt`: halo aditivo ligero aplicado **después** de la capa de oscuridad.
 *
 * Presupuesto estricto: máximo 8 luces activas simultáneas dentro del viewport visible.
 * @author Be a Legend Team
 * @version 3.0.0
 */

import { getAtmosphereProfile } from '../data/AtmosphereProfiles.js';

/**
 * Tintes atmosféricos preconfigurados por bioma con desplazamiento cromático frío/cálido.
 * @constant {Record<string, string>}
 */
export const BIOME_AMBIENT_TINTS = {
  cave_exit_intro: 'rgba(14, 22, 52, 0.22)',
  starting_clearing: 'rgba(14, 22, 52, 0.22)',
  marsh_of_spores: 'rgba(13, 38, 52, 0.34)',
  ash_caldera: 'rgba(38, 18, 28, 0.36)',
  astral_citadel: 'rgba(19, 14, 48, 0.34)'
};

const MAX_ACTIVE_LIGHTS_PER_VIEWPORT = 8;
const STEP_RADII = [1.0, 0.76, 0.50, 0.26];
const STEP_ALPHAS = [0.12, 0.36, 0.68, 1.00];

export class LightManager {
  /**
   * @param {HTMLCanvasElement} canvas - Lienzo dedicado (`#light-canvas`)
   * @param {boolean} [isInterior=false]
   */
  constructor(canvas, isInterior = false) {
    this.canvas = canvas;
    this.ctx = canvas ? canvas.getContext('2d') : null;
    if (this.ctx) {
      this.ctx.imageSmoothingEnabled = false;
    }

    this.isInterior = isInterior;
    this.biomeKey = 'cave_exit_intro';
    this.atmosphereProfileId = 'cave_exit_intro';
    this.ambientLight = isInterior
      ? 'rgba(13, 19, 28, 0.56)'
      : BIOME_AMBIENT_TINTS.cave_exit_intro;

    /** @type {Array<Object>} Lista de luces activas en el nivel */
    this.lights = [];
    this._glowMult = 1.0;
    this._isCanvasCleared = false;
    this._renderCooldown = 0;
    this._dirty = true;
    this._lastCamX = NaN;
    this._lastCamY = NaN;
    this._lastZoom = NaN;
    this._isNightNow = false;
    this._sunSkewX = 0;
    this._sunSkewY = 0;
    this._shaftColor = '#CBD5E1';
    this._shaftAlpha = 0.16;

    // Cachés Zero-GC para consultas de sombra direccional, proyección y polígonos
    this._nearestCache = { found: false, distSq: Infinity, dx: 0, dy: 0, light: null };
    this._polyBuf = new Float32Array(8);
    this._shaftBoundsCache = [];

    // Máscaras radiales cuantizadas (4 escalones discretos, 0 alocaciones en runtime)
    this._cutoutMask = this._createSteppedMask('#FFFFFF');
    this._colorMasks = new Map();

    this._syncCanvasVisibility();
  }

  /**
   * Pre-hornea una máscara radial cuantizada de 128×128 px con 4 bandas discretas
   * (`1.00, 0.68, 0.36, 0.12, 0.00`) para conservar nitidez pixel-art sin halos borrosos.
   * @param {string} fillColor
   * @returns {HTMLCanvasElement|null}
   * @private
   */
  _createSteppedMask(fillColor) {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const gctx = c.getContext('2d');
    if (gctx) {
      gctx.imageSmoothingEnabled = false;
      gctx.fillStyle = fillColor || '#FFFFFF';
      for (let i = 0; i < STEP_RADII.length; i++) {
        const r = Math.round(62 * STEP_RADII[i]);
        gctx.globalAlpha = STEP_ALPHAS[i];
        gctx.beginPath();
        gctx.arc(64, 64, r, 0, Math.PI * 2);
        gctx.fill();
      }
      gctx.globalAlpha = 1;
    }
    return c;
  }

  /**
   * Obtiene o pre-hornea una máscara cromática cuantizada para un color dado.
   * @private
   */
  _getColorMask(color) {
    const key = color || '#D4A349';
    let mask = this._colorMasks.get(key);
    if (!mask) {
      mask = this._createSteppedMask(key);
      this._colorMasks.set(key, mask);
    }
    return mask;
  }

  /**
   * Reestablece el suavizado desactivado y fuerza el re-horneado tras un resize.
   */
  resize() {
    if (this.ctx) {
      this.ctx.imageSmoothingEnabled = false;
    }
    this._isCanvasCleared = false;
    this._dirty = true;
  }

  /** @private */
  _syncCanvasVisibility() {
    if (this.canvas) {
      this.canvas.style.display = 'none';
    }
  }

  /**
   * Activa o desactiva el modo interior.
   * @param {boolean} isInterior
   */
  setInterior(isInterior) {
    this.isInterior = Boolean(isInterior);
    this.ambientLight = this.isInterior
      ? 'rgba(13, 19, 28, 0.56)'
      : (BIOME_AMBIENT_TINTS[this.biomeKey] || BIOME_AMBIENT_TINTS.cave_exit_intro);
    this._isCanvasCleared = false;
    this._dirty = true;
    this._syncCanvasVisibility();
  }

  /**
   * Aplica un perfil atmosférico cerrado de `AtmosphereProfiles.js`.
   * @param {string} profileId
   * @param {string|null} [customAmbient=null]
   */
  applyAtmosphereProfile(profileId, customAmbient = null) {
    const prof = getAtmosphereProfile(profileId);
    this.atmosphereProfileId = prof.id;
    this._glowMult = prof.glowMult || 1.0;
    this.ambientLight = customAmbient || prof.ambientLight;
    this._dirty = true;
  }

  /**
   * Ajusta la atmósfera luminosa según el Bioma / Mundo activo.
   * @param {string} biomeKey
   * @param {string|null} [customAmbient=null]
   */
  setBiomeAtmosphere(biomeKey, customAmbient = null) {
    this.biomeKey = biomeKey || 'cave_exit_intro';
    if (!this.isInterior) {
      this.ambientLight = customAmbient || BIOME_AMBIENT_TINTS[this.biomeKey] || BIOME_AMBIENT_TINTS.cave_exit_intro;
    } else if (customAmbient) {
      this.ambientLight = customAmbient;
    }
    this._isCanvasCleared = false;
    this._dirty = true;
    this._syncCanvasVisibility();
  }

  /**
   * Modula el tinte ambiental y multiplicador de brillo desde `WorldClock`.
   * @param {string} rgbaString
   * @param {number} [glowMult=1.0]
   */
  setDynamicAmbient(rgbaString, glowMult = 1.0) {
    if (this.isInterior || !rgbaString) return;
    if (this.ambientLight === rgbaString && this._glowMult === glowMult) return;
    this.ambientLight = rgbaString;
    this._glowMult = glowMult;
    this._dirty = true;
  }

  /**
   * Sincroniza haces de ventana (`freeform_poly`) y luces `onlyAtNight` con `WorldClock`.
   * Diseñado para ejecutarse cada ~150 ms sin alocaciones.
   * @param {Object} phaseInfo
   */
  syncWorldClock(phaseInfo) {
    if (!phaseInfo) return;
    const t = typeof phaseInfo.timeOfDay === 'number' ? phaseInfo.timeOfDay : 0.25;
    const nextNight = Boolean(phaseInfo.isNight || phaseInfo.lanternsLit || t >= 0.75);
    const nextSkewX = (phaseInfo.sunSkewX || 0) * 2.4;
    const nextSkewY = (phaseInfo.sunSkewY || 0) * 1.8;

    let nextColor = '#CBD5E1';
    let nextAlpha = 0.16;
    if (t >= 0.55 && t < 0.75) {
      nextColor = '#E09F6B';
      nextAlpha = 0.14;
    } else if (t >= 0.75 || phaseInfo.isNight) {
      nextColor = '#64748B';
      nextAlpha = 0.10;
    }

    const changed =
      nextNight !== this._isNightNow ||
      Math.abs(nextSkewX - this._sunSkewX) > 0.25 ||
      Math.abs(nextSkewY - this._sunSkewY) > 0.25 ||
      nextColor !== this._shaftColor;

    if (!changed) return;

    this._isNightNow = nextNight;
    this._sunSkewX = nextSkewX;
    this._sunSkewY = nextSkewY;
    this._shaftColor = nextColor;
    this._shaftAlpha = nextAlpha;
    this._dirty = true;
  }

  /**
   * Registra los haces de ventana definidos en `level.windowShafts` como polígonos `freeform_poly`.
   * @param {Array<Object>} windowShafts
   */
  setWindowShafts(windowShafts) {
    this._shaftBoundsCache.length = 0;
    if (!Array.isArray(windowShafts)) return;
    for (let i = 0; i < windowShafts.length; i++) {
      const ws = windowShafts[i];
      if (!ws || !Array.isArray(ws.points) || ws.points.length < 4) continue;
      this.addLight({
        id: ws.id,
        type: 'freeform_poly',
        points: ws.points,
        color: ws.color || '#CBD5E1',
        intensity: typeof ws.alpha === 'number' ? ws.alpha : 0.16,
        syncWorldClock: ws.syncWorldClock !== false
      });
    }
  }

  /**
   * Registra una fuente de luz dinámica o estática.
   * @param {Object} light
   * @returns {Object|undefined}
   */
  addLight(light) {
    if (!light) return;
    const type = light.type || 'radial_spot';
    const entry = {
      id: light.id || null,
      type,
      x: light.x || 0,
      y: light.y || 0,
      radius: light.radius || 140,
      color: light.color || '#D4A349',
      intensity: light.intensity !== undefined ? light.intensity : 0.75,
      flickerSpeed: light.flickerSpeed !== undefined ? light.flickerSpeed : 1.5,
      flickerAmp: light.flickerAmp !== undefined ? light.flickerAmp : 0.055,
      bandCount: light.bandCount || 4,
      onlyAtNight: Boolean(light.onlyAtNight),
      syncWorldClock: Boolean(light.syncWorldClock),
      points: Array.isArray(light.points) ? light.points : null,
      disabled: Boolean(light.disabled),
      _baseIntensity: light.intensity !== undefined ? light.intensity : 0.75,
      _currentRadius: light.radius || 140,
      _phase: Math.random() * Math.PI * 2
    };
    if (type === 'freeform_poly' && entry.points && entry.points.length >= 4) {
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (let i = 0; i < 4; i++) {
        const px = entry.points[i][0];
        const py = entry.points[i][1];
        if (px < minX) minX = px;
        if (py < minY) minY = py;
        if (px > maxX) maxX = px;
        if (py > maxY) maxY = py;
      }
      entry.x = (minX + maxX) * 0.5;
      entry.y = (minY + maxY) * 0.5;
      entry.radius = Math.max(maxX - minX, maxY - minY) * 0.65;
      this._shaftBoundsCache.push({ minX, minY, maxX, maxY });
    }
    this.lights.push(entry);
    this._dirty = true;
    return entry;
  }

  /**
   * Retorna los bounding boxes cacheados de los haces de ventana activos (Zero-GC).
   * Usado por `EnvironmentAtmosphereSystem` para recortar `DUST_SHAFT`.
   * @returns {Array<{minX: number, minY: number, maxX: number, maxY: number}>}
   */
  getActiveShaftBounds() {
    return this._shaftBoundsCache;
  }

  /**
   * Elimina una fuente de luz específica del mapa activo.
   * @param {Object} light
   */
  removeLight(light) {
    const idx = this.lights.indexOf(light);
    if (idx !== -1) {
      this.lights.splice(idx, 1);
      this._dirty = true;
    }
  }

  /**
   * Limpia todas las luces registradas.
   */
  clearLights() {
    this.lights.length = 0;
    this._shaftBoundsCache.length = 0;
    this._dirty = true;
  }

  /**
   * Consulta Zero-GC que determina la fuente de luz puntual más cercana a unas coordenadas de mundo.
   * @param {number} worldX
   * @param {number} worldY
   * @param {number} [maxRange=360]
   * @returns {{found: boolean, distSq: number, dx: number, dy: number, light: Object|null}}
   */
  getNearestLight(worldX, worldY, maxRange = 360) {
    const cache = this._nearestCache;
    cache.found = false;
    cache.distSq = maxRange * maxRange;
    cache.dx = 0;
    cache.dy = 0;
    cache.light = null;

    for (let i = 0; i < this.lights.length; i++) {
      const l = this.lights[i];
      if (l.disabled || l.type === 'freeform_poly' || l.type === 'emissive_exempt') continue;
      if (l.onlyAtNight && !this._isNightNow) continue;
      const dx = worldX - l.x;
      const dy = worldY - l.y;
      const dSq = dx * dx + dy * dy;
      if (dSq < cache.distSq) {
        cache.found = true;
        cache.distSq = dSq;
        cache.dx = dx;
        cache.dy = dy;
        cache.light = l;
      }
    }
    return cache;
  }

  /**
   * Actualiza la oscilación orgánica de radio para antorchas, magma y halos arcanos.
   * @param {number} deltaTime
   */
  update(deltaTime) {
    const dt = deltaTime || 0.016;
    if (this._renderCooldown > 0) {
      this._renderCooldown -= dt;
    }
    for (let i = 0; i < this.lights.length; i++) {
      const l = this.lights[i];
      if (l.disabled || l.type === 'freeform_poly') continue;
      l._phase += dt * (l.flickerSpeed || 1.5);
      const amp = l.flickerAmp || 0.055;
      const pulse = Math.sin(l._phase) * amp + Math.cos(l._phase * 1.7) * (amp * 0.45);
      l._currentRadius = Math.max(24, l.radius * (1 + pulse));
    }
  }

  /**
   * Dibuja un polígono `freeform_poly` en 2 pasadas concéntricas (penumbra + núcleo) en Zero-GC.
   * @private
   */
  _drawPolyLight(ctx, l, camera, scaleX, scaleY, fillColor, baseAlpha) {
    const pts = l.points;
    if (!pts || pts.length < 4) return;
    const skewX = l.syncWorldClock ? this._sunSkewX : 0;
    const skewY = l.syncWorldClock ? this._sunSkewY : 0;
    const buf = this._polyBuf;

    for (let i = 0; i < 4; i++) {
      const isBottom = i >= 2;
      const scr = camera ? camera.worldToScreen({ x: pts[i][0] + (isBottom ? skewX : 0), y: pts[i][1] + (isBottom ? skewY : 0) }) : pts[i];
      buf[i * 2] = Math.round((camera ? scr.x : pts[i][0]) * scaleX);
      buf[i * 2 + 1] = Math.round((camera ? scr.y : pts[i][1]) * scaleY);
    }

    ctx.fillStyle = fillColor;
    // Pasada 1: penumbra exterior
    ctx.globalAlpha = baseAlpha * 0.55;
    ctx.beginPath();
    ctx.moveTo(buf[0], buf[1]);
    ctx.lineTo(buf[2], buf[3]);
    ctx.lineTo(buf[4], buf[5]);
    ctx.lineTo(buf[6], buf[7]);
    ctx.closePath();
    ctx.fill();

    // Pasada 2: núcleo ligeramente retraído
    const cx = (buf[0] + buf[2] + buf[4] + buf[6]) * 0.25;
    const cy = (buf[1] + buf[3] + buf[5] + buf[7]) * 0.25;
    ctx.globalAlpha = baseAlpha;
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const px = Math.round(cx + (buf[i * 2] - cx) * 0.72);
      const py = Math.round(cy + (buf[i * 2 + 1] - cy) * 0.78);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }

  /**
   * Renderiza la capa de oscuridad y recorta/añade hasta 8 luces visibles simultáneas.
   * @param {import('./Camera.js').Camera} camera
   */
  render(camera) {
    if (!this.ctx || !this.canvas) return;
    const w = this.canvas.width;
    const h = this.canvas.height;
    if (w <= 0 || h <= 0) return;

    const camPos = camera ? (camera.pos || camera.position) : null;
    const camX = camPos ? camPos.x : 0;
    const camY = camPos ? camPos.y : 0;
    const zoom = (camera && camera.zoom) ? camera.zoom : 1;
    const largeJump =
      Math.abs(camX - this._lastCamX) >= 12 ||
      Math.abs(camY - this._lastCamY) >= 12 ||
      zoom !== this._lastZoom;

    if (!this._dirty && !largeJump && this._renderCooldown > 0) {
      return;
    }

    this._dirty = false;
    this._renderCooldown = 0.033;
    this._lastCamX = camX;
    this._lastCamY = camY;
    this._lastZoom = zoom;

    const ctx = this.ctx;
    ctx.imageSmoothingEnabled = false;
    this._isCanvasCleared = false;
    ctx.clearRect(0, 0, w, h);

    // 1. Capa de tinte atmosférico Hue-Shifted
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = this.ambientLight;
    ctx.fillRect(0, 0, w, h);

    const scaleX = (camera && camera.viewportWidth > 0) ? (w / camera.viewportWidth) : 1;
    const scaleY = (camera && camera.viewportHeight > 0) ? (h / camera.viewportHeight) : 1;

    if (this.lights.length > 0 && this._cutoutMask) {
      // 2. Recortar tinte (`destination-out`) respetando presupuesto duro de 8 luces en viewport
      ctx.globalCompositeOperation = 'destination-out';
      let drawnCount = 0;
      for (let i = 0; i < this.lights.length && drawnCount < MAX_ACTIVE_LIGHTS_PER_VIEWPORT; i++) {
        const l = this.lights[i];
        if (l.disabled || l.type === 'emissive_exempt') continue;
        if (l.onlyAtNight && !this._isNightNow) continue;

        if (l.type === 'freeform_poly') {
          this._drawPolyLight(ctx, l, camera, scaleX, scaleY, '#FFFFFF', l.syncWorldClock ? this._shaftAlpha * 2.2 : l.intensity * 1.8);
          drawnCount++;
          continue;
        }

        const scr = camera ? camera.worldToScreen(l) : l;
        const sx = Math.round(scr.x * scaleX);
        const sy = Math.round(scr.y * scaleY);
        const screenR = Math.round((l._currentRadius || l.radius) * zoom * scaleX);

        if (sx + screenR < 0 || sx - screenR > w || sy + screenR < 0 || sy - screenR > h) {
          continue;
        }

        ctx.globalAlpha = Math.max(0, Math.min(1, l.intensity));
        if (l.type === 'directional_bounce') {
          ctx.drawImage(this._cutoutMask, sx - screenR, sy - Math.round(screenR * 0.5), screenR * 2, screenR);
        } else {
          ctx.drawImage(this._cutoutMask, sx - screenR, sy - screenR, screenR * 2, screenR * 2);
        }
        drawnCount++;
      }

      // 3. Halo cromático cuantizado (`lighter`) respetando el mismo presupuesto de 8
      ctx.globalCompositeOperation = 'lighter';
      const baseGlow = Math.min(0.42, (this.isInterior ? 0.22 : 0.17) * (this._glowMult || 1.0));
      drawnCount = 0;
      for (let i = 0; i < this.lights.length && drawnCount < MAX_ACTIVE_LIGHTS_PER_VIEWPORT; i++) {
        const l = this.lights[i];
        if (l.disabled || l.type === 'emissive_exempt') continue;
        if (l.onlyAtNight && !this._isNightNow) continue;

        if (l.type === 'freeform_poly') {
          const col = l.syncWorldClock ? this._shaftColor : l.color;
          const alp = l.syncWorldClock ? this._shaftAlpha : l.intensity;
          this._drawPolyLight(ctx, l, camera, scaleX, scaleY, col, alp);
          drawnCount++;
          continue;
        }

        const scr = camera ? camera.worldToScreen(l) : l;
        const sx = Math.round(scr.x * scaleX);
        const sy = Math.round(scr.y * scaleY);
        const screenR = Math.round((l._currentRadius || l.radius) * zoom * 0.85 * scaleX);

        if (sx + screenR < 0 || sx - screenR > w || sy + screenR < 0 || sy - screenR > h) {
          continue;
        }

        const colorMask = this._getColorMask(l.color);
        if (colorMask) {
          ctx.globalAlpha = baseGlow;
          if (l.type === 'directional_bounce') {
            ctx.drawImage(colorMask, sx - screenR, sy - Math.round(screenR * 0.5), screenR * 2, screenR);
          } else {
            ctx.drawImage(colorMask, sx - screenR, sy - screenR, screenR * 2, screenR * 2);
          }
        }
        drawnCount++;
      }
      ctx.globalAlpha = 1;
    }

    ctx.globalCompositeOperation = 'source-over';
  }

  /**
   * Compone el mapa de iluminación cuantizado sobre `#main-canvas` sin suavizado (`imageSmoothingEnabled = false`).
   * @param {CanvasRenderingContext2D} targetCtx
   * @param {number} targetWidth
   * @param {number} targetHeight
   */
  compositeTo(targetCtx, targetWidth, targetHeight) {
    if (!targetCtx || !this.canvas || targetWidth <= 0 || targetHeight <= 0) return;
    const prevSmooth = targetCtx.imageSmoothingEnabled;
    targetCtx.imageSmoothingEnabled = false;
    targetCtx.drawImage(this.canvas, 0, 0, targetWidth, targetHeight);
    targetCtx.imageSmoothingEnabled = prevSmooth;
  }

  /**
   * Dibuja luces `emissive_exempt` **después** de la capa de oscuridad para que brasas,
   * runas y cristales mantengan su brillo limpio sobre la penumbra.
   * @param {CanvasRenderingContext2D} targetCtx
   * @param {import('./Camera.js').Camera} camera
   */
  renderEmissivePass(targetCtx, camera) {
    if (!targetCtx || !camera || this.lights.length === 0) return;
    const prevComp = targetCtx.globalCompositeOperation;
    const prevAlpha = targetCtx.globalAlpha;
    const prevSmooth = targetCtx.imageSmoothingEnabled;
    targetCtx.imageSmoothingEnabled = false;
    targetCtx.globalCompositeOperation = 'lighter';

    let drawn = 0;
    for (let i = 0; i < this.lights.length && drawn < MAX_ACTIVE_LIGHTS_PER_VIEWPORT; i++) {
      const l = this.lights[i];
      if (l.disabled || l.type !== 'emissive_exempt') continue;
      if (l.onlyAtNight && !this._isNightNow) continue;
      const mask = this._getColorMask(l.color);
      if (!mask) continue;
      const r = Math.round(l._currentRadius || l.radius);
      const sx = Math.round(l.x - r);
      const sy = Math.round(l.y - r);
      targetCtx.globalAlpha = Math.max(0.05, Math.min(0.65, l.intensity || 0.35));
      targetCtx.drawImage(mask, sx, sy, r * 2, r * 2);
      drawn++;
    }

    targetCtx.globalCompositeOperation = prevComp;
    targetCtx.globalAlpha = prevAlpha;
    targetCtx.imageSmoothingEnabled = prevSmooth;
  }
}
