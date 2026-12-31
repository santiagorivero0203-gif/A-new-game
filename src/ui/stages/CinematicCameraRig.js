/**
 * @module CinematicCameraRig
 * @description Controlador Zero-GC de planos cinematográficos y paralaje en 3 capas
 * para los Showcases Tier 3 (`384×216`).
 * Soporta cortes limpios o transiciones suaves entre:
 * - `WIDE_ESTABLISHING` (plano general del recinto)
 * - `MEDIUM_DUO` (plano medio Santi + artesano/estación)
 * - `CLOSEUP_CRAFT` (primer plano del yunque / guantelete / ritual)
 * - `DETAIL_MACRO` (plano detalle del matraz / fuego / runa)
 * - `REVEAL_HERO` (contraplano de revelado con barra de cine)
 * @author Be a Legend Team
 * @version 1.0.0
 */

import { expApproach } from '../../render/EasingLut.js';

export const SHOT_TYPES = Object.freeze({
  WIDE_ESTABLISHING: 'WIDE_ESTABLISHING',
  MEDIUM_DUO: 'MEDIUM_DUO',
  CLOSEUP_CRAFT: 'CLOSEUP_CRAFT',
  DETAIL_MACRO: 'DETAIL_MACRO',
  REVEAL_HERO: 'REVEAL_HERO'
});

const SHOT_PRESETS = Object.freeze({
  WIDE_ESTABLISHING: { zoom: 1.00, panX: 0,   panY: 0,   letterbox: 0  },
  MEDIUM_DUO:        { zoom: 1.12, panX: -6,  panY: -4,  letterbox: 0  },
  CLOSEUP_CRAFT:     { zoom: 1.38, panX: 0,   panY: -14, letterbox: 16 },
  DETAIL_MACRO:      { zoom: 1.56, panX: 8,   panY: -10, letterbox: 18 },
  REVEAL_HERO:       { zoom: 1.24, panX: -12, panY: -8,  letterbox: 14 }
});

export class CinematicCameraRig {
  constructor(initialShot = SHOT_TYPES.MEDIUM_DUO) {
    this.shot = initialShot;
    const p = SHOT_PRESETS[initialShot] || SHOT_PRESETS.MEDIUM_DUO;
    this.zoom = p.zoom;
    this.panX = p.panX;
    this.panY = p.panY;
    this.letterbox = p.letterbox;
    this.targetZoom = p.zoom;
    this.targetPanX = p.panX;
    this.targetPanY = p.panY;
    this.targetLetterbox = p.letterbox;
    this.cutFlash = 0;
  }

  /**
   * Cambia de plano cinematográfico (corte directo o transición suavizada).
   * @param {string} shotType
   * @param {boolean} [hardCut=false]
   */
  setShot(shotType, hardCut = false) {
    const p = SHOT_PRESETS[shotType] || SHOT_PRESETS.MEDIUM_DUO;
    this.shot = shotType;
    this.targetZoom = p.zoom;
    this.targetPanX = p.panX;
    this.targetPanY = p.panY;
    this.targetLetterbox = p.letterbox;
    if (hardCut) {
      this.zoom = p.zoom;
      this.panX = p.panX;
      this.panY = p.panY;
      this.letterbox = p.letterbox;
      this.cutFlash = 0.25;
    }
  }

  update(dt) {
    this.zoom = expApproach(this.zoom, this.targetZoom, 8.5, dt);
    this.panX = expApproach(this.panX, this.targetPanX, 8.5, dt);
    this.panY = expApproach(this.panY, this.targetPanY, 8.5, dt);
    this.letterbox = expApproach(this.letterbox, this.targetLetterbox, 10, dt);
    if (this.cutFlash > 0) this.cutFlash = Math.max(0, this.cutFlash - dt * 2.5);
  }

  /**
   * Calcula desplazamiento horizontal de paralaje para una capa (`depth`: 0.2 fondo, 0.5 medio, 1.0 primer plano).
   */
  parallaxX(depth = 0.5) {
    return Math.round(this.panX * depth);
  }

  /**
   * Dibuja bandas de *letterbox* cinematográfico suave durante rituales.
   */
  renderLetterbox(ctx, w, h) {
    const bh = Math.round(this.letterbox);
    if (bh <= 0) return;
    ctx.fillStyle = '#050811';
    ctx.fillRect(0, 0, w, bh);
    ctx.fillRect(0, h - bh, w, bh);
    ctx.fillStyle = '#D4A349';
    ctx.globalAlpha = 0.35;
    ctx.fillRect(0, bh, w, 1);
    ctx.fillRect(0, h - bh - 1, w, 1);
    ctx.globalAlpha = 1;
  }
}
