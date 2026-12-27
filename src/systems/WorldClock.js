/**
 * @module WorldClock
 * @description Reloj ambiental y perfilador de ciclo día/noche personalizado por bioma.
 * Modula de forma orgánica la iluminación (`LightManager`), visibilidad enemiga (`CombatDirectives`),
 * regeneración energética y mecánicas de puzles/NPCs sin sobrecargar el bucle principal.
 * @author Be a Legend Team
 * @version 1.0.0
 */

import { WORLDS_CATALOG } from '../data/worlds.js';
import { buildWorldClockLut } from '../render/EasingLut.js';

const DEFAULT_PHASES = [
  { id: 'day', name: 'Luz de Alba', weight: 0.45, tint: 'rgba(14, 22, 52, 0.10)', glowMult: 0.9, modifiers: {} },
  { id: 'dusk', name: 'Ocaso Sereno', weight: 0.25, tint: 'rgba(34, 24, 46, 0.24)', glowMult: 1.15, modifiers: {} },
  { id: 'night', name: 'Noche Estrellada', weight: 0.30, tint: 'rgba(10, 16, 40, 0.38)', glowMult: 1.35, modifiers: { enemyVisionMult: 0.85 } }
];

const LUT_STEPS = 96;

export class WorldClock {
  /**
   * @param {number} [cycleDurationSec=240] - Duración completa de un ciclo en segundos reales
   */
  constructor(cycleDurationSec = 240) {
    /** @type {number} Duración total del ciclo (segundos) */
    this.cycleDurationSec = Math.max(30, cycleDurationSec);
    /** @type {number} Hora normalizada [0..1) dentro del ciclo del mundo activo */
    this.timeOfDay = 0.12;
    /** @type {string} ID del mundo activo */
    this.worldId = 'cave_exit_intro';
    /** @type {Array<Object>} Fases del mundo activo */
    this.phases = DEFAULT_PHASES;
    /** @type {Array<Object>} LUT circular precalculada (96 pasos, 0 alocaciones por frame) */
    this._lut = [];
    /** @type {number} Acumulador para escalonar actualizaciones de curva ambiental (150ms) */
    this._sampleAccum = 0.2;
    /** @type {Object} Caché Zero-GC del estado de fase actual */
    this._phaseInfo = {
      id: 'day',
      name: 'Luz de Alba',
      label: 'Luz de Alba',
      tint: 'rgba(14, 22, 52, 0.10)',
      glowMult: 1.0,
      sunSkewX: -4,
      sunSkewY: 6,
      shadowAlpha: 0.22,
      lanternsLit: false,
      timeOfDay: 0.12,
      phaseIndex: 0,
      isNight: false,
      isDusk: false,
      isForge: false,
      isEclipse: false,
      modifiers: {}
    };
    this.setWorld('cave_exit_intro');
  }

  /**
   * Configura las fases horarias propias del mundo indicado y precalcula su LUT circular de 96 muestras.
   * @param {string} worldId
   */
  setWorld(worldId) {
    this.worldId = worldId || 'cave_exit_intro';
    const meta = WORLDS_CATALOG[this.worldId];
    const profile = meta && meta.dayCycleProfile && Array.isArray(meta.dayCycleProfile.phases)
      ? meta.dayCycleProfile.phases
      : DEFAULT_PHASES;
    this.phases = profile.length > 0 ? profile : DEFAULT_PHASES;
    this._lut = buildWorldClockLut(this.phases, LUT_STEPS);
    this._sampleAccum = 0.2;
    this._recomputePhase();
  }

  /**
   * Ajusta manualmente la hora normalizada `[0..1)`.
   * @param {number} t01
   */
  setTimeOfDay(t01) {
    const wrapped = ((Number(t01) || 0) % 1 + 1) % 1;
    this.timeOfDay = wrapped;
    this._recomputePhase();
  }

  /**
   * Avanza inmediatamente al inicio de la siguiente fase horaria (ej. al descansar en una Hoguera).
   * @returns {Object} Nueva información de fase activa
   */
  advanceToNextPhase() {
    const curIdx = this._phaseInfo.phaseIndex || 0;
    const nextIdx = (curIdx + 1) % this.phases.length;
    let totalW = 0;
    for (let i = 0; i < this.phases.length; i++) {
      totalW += (typeof this.phases[i].weight === 'number' ? this.phases[i].weight : 1);
    }
    if (totalW <= 0) totalW = 1;
    let accum = 0;
    for (let i = 0; i < nextIdx; i++) {
      accum += (typeof this.phases[i].weight === 'number' ? this.phases[i].weight : 1);
    }
    this.timeOfDay = Math.min(0.99, Math.max(0, (accum / totalW) + 0.02));
    this._recomputePhase();
    return this._phaseInfo;
  }

  /**
   * Avanza el reloj ambiental y recalcula la fase cada ~150 ms.
   * @param {number} dt
   * @returns {boolean} True si cambió la fase o se muestreo una nueva curva ambiental
   */
  update(dt) {
    const delta = Number(dt) || 0;
    if (delta <= 0) return false;
    this.timeOfDay = (this.timeOfDay + delta / this.cycleDurationSec) % 1;
    this._sampleAccum += delta;
    if (this._sampleAccum < 0.15) return false;
    this._sampleAccum = 0;
    const prevId = this._phaseInfo.id;
    this._recomputePhase();
    return this._phaseInfo.id !== prevId;
  }

  /**
   * Lee en O(1) la muestra continua C1 de la tabla LUT precalculada sin generar strings.
   * @private
   */
  _recomputePhase() {
    if (!this._lut || this._lut.length === 0) {
      this._lut = buildWorldClockLut(this.phases, LUT_STEPS);
    }
    const idx = Math.floor((((this.timeOfDay % 1) + 1) % 1) * this._lut.length) % this._lut.length;
    const sample = this._lut[idx];
    const out = this._phaseInfo;
    out.id = sample.id;
    out.name = sample.name;
    out.label = sample.label;
    out.tint = sample.tint;
    out.glowMult = sample.glowMult;
    out.sunSkewX = sample.sunSkewX;
    out.sunSkewY = sample.sunSkewY;
    out.shadowAlpha = sample.shadowAlpha;
    out.lanternsLit = sample.lanternsLit;
    out.timeOfDay = this.timeOfDay;
    out.phaseIndex = sample.phaseIndex;
    out.isNight = sample.isNight;
    out.isDusk = sample.isDusk;
    out.isForge = sample.isForge;
    out.isEclipse = sample.isEclipse;
    out.modifiers = sample.modifiers;
  }

  /**
   * Retorna la referencia Zero-GC al estado actual de fase horaria.
   * @returns {{id: string, name: string, tint: string, glowMult: number, timeOfDay: number, phaseIndex: number, isNight: boolean, isDusk: boolean, isForge: boolean, isEclipse: boolean, modifiers: Object}}
   */
  getPhaseInfo() {
    return this._phaseInfo;
  }
}
