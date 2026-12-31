/**
 * @module RestSystem
 * @description Sistema profesional de descanso en dos bucles sincronizados con `WorldClock`,
 * `WorldMemoryStore`, `ProgressionManager` y `JournalSystem`:
 * - **Descanso Breve (`campfire_clock`)**: restaura vitalidad/postura, avanza reloj `+0.18`,
 *   reaparición controlada de patrullas menores (nunca jefes ni `noRespawn`), y si se avivaron
 *   brasas en `gold` otorga `+10%` recarga de energía durante `90 s`.
 * - **Descanso Profundo (`cozy_bed` / `inn_counter`)**: coste reactivo al Karma en posadas
 *   (`0 ✦` en Karma ≥ +5, `1.15×` en Karma ≤ -5), bono culinario regional hasta el próximo descanso,
 *   avance exacto de fase (`day`/`dusk`/`night`), y re-evaluación de `karmaPropRules`.
 * @author Be a Legend Team
 * @version 1.0.0
 */

const REST_STORAGE_KEY = 'be_a_legend_rest_v1';

export const REGIONAL_MEALS = Object.freeze({
  ash_broth:  { id: 'ash_broth',  name: 'Caldo de Ceniza',     desc: '+0.6 s en ventana de combo.' },
  spore_tea:  { id: 'spore_tea',  name: 'Infusión de Esporas', desc: '+15% recuperación tras Parry.' },
  wind_bread: { id: 'wind_bread', name: 'Pan de Viento',       desc: '-3 coste de estamina en dash.' },
  astral_tea: { id: 'astral_tea', name: 'Té Astral',           desc: '+1.5/s regeneración de energía.' }
});

const PHASE_TARGETS = {
  day: 0.14,
  dusk: 0.62,
  night: 0.86
};

export class RestSystem {
  constructor() {
    /** @type {string|null} Bono culinario activo */
    this.activeMealBuff = null;
    /** @type {number} Segundos restantes de brasas avivadas (+10% recarga energía) */
    this.stokedEmberTimer = 0;
    this._load();
  }

  /** @private */
  _load() {
    try {
      if (typeof localStorage === 'undefined') return;
      const raw = localStorage.getItem(REST_STORAGE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (data?.activeMealBuff && REGIONAL_MEALS[data.activeMealBuff]) {
        this.activeMealBuff = data.activeMealBuff;
      }
      if (typeof data?.stokedEmberTimer === 'number' && data.stokedEmberTimer > 0) {
        this.stokedEmberTimer = data.stokedEmberTimer;
      }
    } catch (_) {}
  }

  /** @private */
  _save() {
    try {
      if (typeof localStorage === 'undefined') return;
      localStorage.setItem(REST_STORAGE_KEY, JSON.stringify({
        activeMealBuff: this.activeMealBuff,
        stokedEmberTimer: Math.round(this.stokedEmberTimer)
      }));
    } catch (_) {}
  }

  /** Reinicia bonos de descanso al iniciar campaña o caer derrotado. */
  clearBuffs() {
    this.activeMealBuff = null;
    this.stokedEmberTimer = 0;
    this._save();
  }

  /** Descuenta el temporizador de brasas avivadas. */
  update(dt) {
    if (this.stokedEmberTimer > 0) {
      this.stokedEmberTimer = Math.max(0, this.stokedEmberTimer - (dt || 0));
    }
  }

  /**
   * Calcula el coste en Esencia de una estancia en Posada según el Karma Invisible.
   * @param {Object|null} progressionManager
   * @returns {number}
   */
  getInnRestCost(progressionManager) {
    const karma = progressionManager?.karmaLevel || 0;
    if (karma >= 5) return 0;
    if (karma <= -5) return Math.round(12 * 1.15);
    return 12;
  }

  /**
   * Ejecuta un Descanso Breve junto a una fogata (`campfire_clock`).
   * @param {Object} context
   * @param {{ stokeGrade?: 'gold'|'silver'|'bronze' }} [opts]
   */
  performBriefRest(context, { stokeGrade = 'silver' } = {}) {
    const pl = context?.player;
    if (pl) {
      pl.health = pl.max_health;
      pl.guard_meter = pl.max_guard || 100;
    }
    if (context?.worldClock) {
      context.worldClock.setTimeOfDay((context.worldClock.timeOfDay + 0.18) % 1);
    }
    if (stokeGrade === 'gold') {
      this.stokedEmberTimer = 90;
    }
    // Reaparición controlada de patrullas menores (nunca jefes ni noRespawn)
    const enemies = context?.entityManager?.getByTag?.('enemy') || [];
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e || e.noRespawn || e.isBoss || e.isMiniBoss || e.bossId) continue;
      if (e.isDead && typeof e.spawnX === 'number') {
        e.isDead = false;
        e.active = true;
        e.health = e.maxHealth || e.max_health || 40;
        e.pos.set(e.spawnX, e.spawnY);
      }
    }
    context?.journalSystem?.addEntry?.('Descanso en hoguera', 'Las brasas alivian la fatiga del camino.');
    context?.equipmentManager?.consumeFreshlyTemperedCombat?.();
    this._save();
  }

  /**
   * Ejecuta un Descanso Profundo en cama o posada regional.
   * @param {Object} context
   * @param {{ targetPhase?: 'day'|'dusk'|'night', mealId?: string|null, isInn?: boolean }} [opts]
   * @returns {{ ok: boolean, cost: number }}
   */
  performDeepRest(context, { targetPhase = 'day', mealId = null, isInn = false } = {}) {
    const cost = isInn ? this.getInnRestCost(context?.progressionManager) : 0;
    if (cost > 0 && context?.skillTreeManager && !context.skillTreeManager.spendEssence(cost)) {
      return { ok: false, cost };
    }
    const pl = context?.player;
    if (pl) {
      pl.health = pl.max_health;
      pl.energy = pl.max_energy || 100;
      pl.guard_meter = pl.max_guard || 100;
    }
    if (context?.worldClock) {
      const target = PHASE_TARGETS[targetPhase] ?? 0.14;
      context.worldClock.setTimeOfDay(target);
      context.lightManager?.syncWorldClock?.(context.worldClock.getPhaseInfo());
    }
    if (mealId && REGIONAL_MEALS[mealId]) {
      this.activeMealBuff = mealId;
    }
    if (typeof context?.applyKarmaPropRules === 'function') {
      context.applyKarmaPropRules();
    }
    context?.audioManager?.playClothRustle?.();
    context?.journalSystem?.addEntry?.('Descanso reparador', `Despertaste al ciclo ${targetPhase.toUpperCase()} con fuerzas renovadas.`);
    context?.equipmentManager?.consumeFreshlyTemperedCombat?.();
    this._save();
    return { ok: true, cost };
  }
}
