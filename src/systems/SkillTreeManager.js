import {
  TIER_POINT_REQUIREMENTS,
  SKILL_RANK_SCALE,
  SKILL_TREE_DEFINITIONS
} from '../data/skillTreeData.js';

export { TIER_POINT_REQUIREMENTS };

/**
 * @module SkillTreeManager
 * @description Gestor del Árbol de Maestría del Santuario v5.0 de **48 Nodos simétricos**
 * (3 Disciplinas × 4 Carriles × 4 Tiers) con soporte Multi-Rango, paridad de los 4 Elementos,
 * **Sellos de Maestría** para nodos Keystone (Tier 3), **Reembolso Quirúrgico por Nodo**,
 * economía calibrada (`18 / 32 / 52 / 85`, `×1.32`) y compatibilidad retroactiva con saves previos.
 *
 * @author Be a Legend Team
 * @version 5.0.0
 */

const STORAGE_KEYS = {
  SKILLS_LEGACY_V2: 'be_a_legend_skills_v2',
  SKILL_RANKS_V3: 'be_a_legend_skill_ranks_v3',
  SKILL_RANKS_V4: 'be_a_legend_skill_ranks_v4',
  SKILL_RANKS_V5: 'be_a_legend_skill_ranks_v5',
  ESSENCE: 'be_a_legend_essence_v3',
  MASTERY_SEALS: 'be_a_legend_mastery_seals_v5'
};

export class SkillTreeManager {
  /**
   * @param {import('../core/StateManager.js').StateManager|null} [stateManager=null]
   * @param {import('./ProgressionManager.js').ProgressionManager|null} [progressionManager=null]
   */
  constructor(stateManager = null, progressionManager = null) {
    /** @type {import('../core/StateManager.js').StateManager|null} */
    this.state = stateManager;

    /** @type {import('./ProgressionManager.js').ProgressionManager|null} */
    this.progressionManager = progressionManager;

    /** @type {number} Esencia Antigua ganada en combate y exploración (0 al iniciar nueva campaña) */
    this.essence = 0;

    /** @type {number} Sellos de Maestría acumulados en Duelos de Eco, Jefes y Pruebas de Oro */
    this.masterySeals = 0;

    /** @type {Record<string, number>} Mapa de rangos adquiridos por `skillId` */
    this.skillRanks = {};

    /** @type {Set<string>} Vista booleana compatible (`rank >= 1`) */
    this.unlockedSkills = new Set();

    /** @type {number|null} Handle para debounce de persistencia */
    this._saveTimer = null;

    /**
     * Definición simétrica de 48 habilidades (3 Disciplinas × 4 Carriles × 4 Tiers).
     * @type {Record<string, Object>}
     */
    this.skills = SKILL_TREE_DEFINITIONS;

    this.loadProgress();
  }

  /**
   * Carga rangos guardados (v5 o migración v2/v3/v4), Sellos de Maestría y Esencia calibrada.
   */
  loadProgress() {
    if (typeof localStorage === 'undefined') return;
    try {
      const savedRanksV5 = localStorage.getItem(STORAGE_KEYS.SKILL_RANKS_V5);
      const savedRanksLegacy =
        savedRanksV5 ||
        localStorage.getItem(STORAGE_KEYS.SKILL_RANKS_V4) ||
        localStorage.getItem(STORAGE_KEYS.SKILL_RANKS_V3);
      if (savedRanksLegacy) {
        const parsed = JSON.parse(savedRanksLegacy);
        if (parsed && typeof parsed === 'object') {
          this.skillRanks = {};
          for (const [rawId, r] of Object.entries(parsed)) {
            const id = rawId === 'swift_recovery' ? 'stamina_mastery' : rawId;
            if (this.skills[id] && Number(r) > 0) {
              const prev = this.skillRanks[id] || 0;
              this.skillRanks[id] = Math.min(this.skills[id].maxRank || 1, Math.max(prev, Math.floor(Number(r))));
            }
          }
        }
      } else {
        const legacyRaw = localStorage.getItem(STORAGE_KEYS.SKILLS_LEGACY_V2);
        if (legacyRaw) {
          const arr = JSON.parse(legacyRaw);
          if (Array.isArray(arr)) {
            for (const rawId of arr) {
              const id = rawId === 'swift_recovery' ? 'stamina_mastery' : rawId;
              if (this.skills[id]) {
                this.skillRanks[id] = 1;
              }
            }
          }
        }
      }

      this._syncUnlockedSet();

      const savedEssence = localStorage.getItem(STORAGE_KEYS.ESSENCE);
      if (savedEssence !== null) {
        const num = Number(savedEssence);
        if (!Number.isNaN(num)) {
          this.essence = Math.max(0, num);
        }
      }

      const savedSeals = localStorage.getItem(STORAGE_KEYS.MASTERY_SEALS);
      if (savedSeals !== null) {
        const seals = Number(savedSeals);
        if (!Number.isNaN(seals)) {
          this.masterySeals = Math.max(0, Math.floor(seals));
        }
      }
    } catch (e) {
      console.warn('[SkillTreeManager] Error cargando progresión:', e);
    }

    if (this.state) {
      this.state.set('player_essence', this.essence);
      this.state.set('mastery_seals', this.masterySeals);
      this.state.set('available_mastery_seals', this.getAvailableMasterySeals());
      this.state.set('unlocked_skills', Array.from(this.unlockedSkills));
      this.state.set('skill_ranks', { ...this.skillRanks });
    }
  }

  /**
   * Sincroniza `unlockedSkills` (`Set<string>`) con `this.skillRanks`.
   * @private
   */
  _syncUnlockedSet() {
    this.unlockedSkills.clear();
    for (const [id, rank] of Object.entries(this.skillRanks)) {
      if (rank >= 1) {
        this.unlockedSkills.add(id);
      }
    }
  }

  /**
   * Programa guardado diferido (Debounce) para no saturar `localStorage`.
   * @private
   */
  _scheduleSave() {
    if (this._saveTimer !== null) return;
    this._saveTimer = setTimeout(() => {
      this._saveTimer = null;
      this.saveProgress();
    }, 350);
  }

  /**
   * Persiste rangos actuales, Sellos de Maestría y Esencia Antigua en `localStorage`.
   */
  saveProgress() {
    if (this._saveTimer !== null) {
      clearTimeout(this._saveTimer);
      this._saveTimer = null;
    }
    if (typeof localStorage === 'undefined') return;
    try {
      const jsonRanks = JSON.stringify(this.skillRanks);
      localStorage.setItem(STORAGE_KEYS.SKILL_RANKS_V5, jsonRanks);
      localStorage.setItem(STORAGE_KEYS.SKILL_RANKS_V4, jsonRanks);
      localStorage.setItem(STORAGE_KEYS.SKILL_RANKS_V3, jsonRanks);
      localStorage.setItem(STORAGE_KEYS.SKILLS_LEGACY_V2, JSON.stringify(Array.from(this.unlockedSkills)));
      localStorage.setItem(STORAGE_KEYS.ESSENCE, String(this.essence));
      localStorage.setItem(STORAGE_KEYS.MASTERY_SEALS, String(this.masterySeals));
    } catch (e) {
      console.warn('[SkillTreeManager] Error guardando progresión:', e);
    }
  }

  /** @returns {number} */
  getEssence() {
    return this.essence;
  }

  /**
   * Añade Esencia Antigua tras combates o exploración.
   * @param {number} amount
   * @returns {number} Nuevo total
   */
  addEssence(amount) {
    const val = Math.max(0, Math.round(amount));
    if (val <= 0) return this.essence;
    this.essence += val;
    if (this.state) {
      this.state.set('player_essence', this.essence);
    }
    this._scheduleSave();
    return this.essence;
  }

  /**
   * Consume Esencia Antigua para mejoras.
   * @param {number} amount
   * @returns {boolean}
   */
  spendEssence(amount) {
    if (this.essence < amount) return false;
    this.essence -= amount;
    if (this.state) {
      this.state.set('player_essence', this.essence);
    }
    this._scheduleSave();
    return true;
  }

  /** @returns {number} Total histórico de Sellos de Maestría ganados */
  getMasterySeals() {
    return this.masterySeals;
  }

  /**
   * Cuenta cuántos Sellos de Maestría están actualmente comprometidos en Keystones activas.
   * @returns {number}
   */
  getSpentMasterySeals() {
    let spent = 0;
    for (const [id, rank] of Object.entries(this.skillRanks)) {
      if (rank >= 1 && this.skills[id]?.reqMasterySeal) {
        spent += this.skills[id].reqMasterySeal;
      }
    }
    return spent;
  }

  /**
   * Sellos de Maestría disponibles para despertar nuevas Keystones (Tier 3).
   * @returns {number}
   */
  getAvailableMasterySeals() {
    return Math.max(0, this.masterySeals - this.getSpentMasterySeals());
  }

  /**
   * Concede Sellos de Maestría al completar Duelos de Eco, Jefes o Medallas de Oro.
   * @param {number} [amount=1]
   * @returns {number}
   */
  addMasterySeals(amount = 1) {
    const val = Math.max(0, Math.floor(amount));
    if (val <= 0) return this.masterySeals;
    this.masterySeals += val;
    if (this.state) {
      this.state.set('mastery_seals', this.masterySeals);
      this.state.set('available_mastery_seals', this.getAvailableMasterySeals());
    }
    this._scheduleSave();
    return this.masterySeals;
  }

  /**
   * Devuelve el rango actual invertido en un talento (`0` si no adquirido).
   * Mantiene compatibilidad transparente con `'swift_recovery'` unificado en `'stamina_mastery'`.
   * @param {string} skillId
   * @returns {number}
   */
  getSkillRank(skillId) {
    if (skillId === 'swift_recovery') {
      return Math.max(this.skillRanks.swift_recovery || 0, this.skillRanks.stamina_mastery || 0);
    }
    return this.skillRanks[skillId] || 0;
  }

  /**
   * Indica si el nodo alcanzó su rango máximo.
   * @param {string} skillId
   * @returns {boolean}
   */
  isMaxRank(skillId) {
    const sk = this.skills[skillId];
    if (!sk) return true;
    return this.getSkillRank(skillId) >= (sk.maxRank || 1);
  }

  /**
   * Calcula el multiplicador económico invisible derivado del Karma acumulado.
   * @private
   * @returns {number}
   */
  _getKarmaMultiplier() {
    if (this.progressionManager && typeof this.progressionManager.getKarmaCostMultiplier === 'function') {
      return this.progressionManager.getKarmaCostMultiplier();
    }
    const karma = this.state ? (this.state.get('karma_level') || 0) : 0;
    if (karma >= 2) return 0.85;
    if (karma <= -2) return 1.15;
    return 1.0;
  }

  /**
   * Calcula el coste en Esencia para el siguiente rango de un nodo, ajustado por Karma Invisible.
   * @param {string} skillId
   * @returns {number}
   */
  getSkillCost(skillId) {
    const sk = this.skills[skillId];
    if (!sk) return 9999;
    const rank = this.getSkillRank(skillId);
    const scale = sk.costScale || SKILL_RANK_SCALE;
    const raw = sk.cost * Math.pow(scale, rank);
    return Math.max(1, Math.round(raw * this._getKarmaMultiplier()));
  }

  /**
   * Calcula el coste exacto que tuvo el rango actual de un nodo para su reembolso individual.
   * @param {string} skillId
   * @returns {number}
   */
  getRefundValue(skillId) {
    const sk = this.skills[skillId];
    const rank = this.getSkillRank(skillId);
    if (!sk || rank <= 0) return 0;
    const scale = sk.costScale || SKILL_RANK_SCALE;
    return Math.max(1, Math.round(sk.cost * Math.pow(scale, rank - 1) * this._getKarmaMultiplier()));
  }

  /**
   * Suma los puntos (rangos) invertidos dentro de una disciplina (`aegis`, `wrath`, `relic`).
   * @param {string} treeKey
   * @returns {number}
   */
  getTreePoints(treeKey) {
    let total = 0;
    for (const [id, sk] of Object.entries(this.skills)) {
      if (sk.tree === treeKey) {
        total += this.getSkillRank(id);
      }
    }
    return total;
  }

  /**
   * Total de rangos invertidos entre las 3 disciplinas.
   * @returns {number}
   */
  getTotalAllocatedRanks() {
    let total = 0;
    for (const rank of Object.values(this.skillRanks)) {
      total += rank;
    }
    return total;
  }

  /**
   * Capacidad total posible del Árbol del Santuario (todos los rangos sumados).
   * @returns {number}
   */
  getTotalMaxRanks() {
    let total = 0;
    for (const sk of Object.values(this.skills)) {
      total += (sk.maxRank || 1);
    }
    return total;
  }

  /**
   * Evalúa la progresión coherente vertical del Árbol:
   * - Tier 0: abierto libremente desde el inicio (12 sendas iniciales a elegir según estilo).
   * - Tiers 1–3: requieren al menos Rango 1 en su nodo padre (`dependsOn`) y alcanzar la inversión mínima en su disciplina.
   * @param {string} skillId
   * @returns {boolean}
   */
  areDependenciesMet(skillId) {
    const sk = this.skills[skillId];
    if (!sk) return false;
    if ((sk.tier || 0) === 0) return true;

    const deps = Array.isArray(sk.dependsOn) ? sk.dependsOn : [];
    for (let i = 0; i < deps.length; i++) {
      if (this.getSkillRank(deps[i]) < 1) return false;
    }

    const reqPts = sk.reqTreePoints || 0;
    if (reqPts > 0 && this.getTreePoints(sk.tree) < reqPts) {
      return false;
    }
    return true;
  }

  /**
   * Verifica si existen Sellos de Maestría suficientes para activar una Keystone (`Tier 3`).
   * @param {string} skillId
   * @returns {boolean}
   */
  hasRequiredMasterySeals(skillId) {
    const sk = this.skills[skillId];
    if (!sk || !sk.reqMasterySeal || this.getSkillRank(skillId) > 0) return true;
    return this.getAvailableMasterySeals() >= sk.reqMasterySeal;
  }

  /**
   * Determina si un talento puede adquirirse o subir de rango ahora mismo.
   * @param {string} skillId
   * @returns {boolean}
   */
  canUnlock(skillId) {
    const sk = this.skills[skillId];
    if (!sk) return false;
    if (this.isMaxRank(skillId)) return false;
    if (!this.areDependenciesMet(skillId)) return false;
    if (!this.hasRequiredMasterySeals(skillId)) return false;
    return this.essence >= this.getSkillCost(skillId);
  }

  /**
   * Evalúa si es estructuralmente seguro reembolsar `-1` rango del nodo `skillId`
   * sin dejar huérfano ningún nodo hijo adquirido ni violar `reqTreePoints` de nodos activos.
   * @param {string} skillId
   * @returns {boolean}
   */
  canRefundSkill(skillId) {
    const sk = this.skills[skillId];
    const rank = this.getSkillRank(skillId);
    if (!sk || rank <= 0) return false;

    const nextRank = rank - 1;
    const nextTreePoints = this.getTreePoints(sk.tree) - 1;

    for (const other of Object.values(this.skills)) {
      if (other.id === skillId || this.getSkillRank(other.id) <= 0) continue;
      if (nextRank === 0 && Array.isArray(other.dependsOn) && other.dependsOn.includes(skillId)) {
        return false;
      }
      if (other.tree === sk.tree && (other.reqTreePoints || 0) > 0) {
        // Excluir los propios rangos aportados por tiers estrictamente mayores solo si el requisito
        // evalúa puntos totales de la disciplina: verificar que el umbral sigue intacto tras restar 1.
        if (nextTreePoints < other.reqTreePoints) {
          return false;
        }
      }
    }
    return true;
  }

  /**
   * Reembolsa `-1` rango de un talento individual devolviendo su coste en Esencia
   * y liberando su Sello de Maestría si era una Keystone.
   * @param {string} skillId
   * @returns {number} Esencia reembolsada (`0` si no es elegible)
   */
  refundSkill(skillId) {
    if (!this.canRefundSkill(skillId)) return 0;
    const refund = this.getRefundValue(skillId);
    const curRank = this.getSkillRank(skillId);
    if (curRank <= 1) {
      delete this.skillRanks[skillId];
    } else {
      this.skillRanks[skillId] = curRank - 1;
    }
    this._syncUnlockedSet();
    this.essence += refund;
    this.saveProgress();

    if (this.state) {
      this.state.set('player_essence', this.essence);
      this.state.set('mastery_seals', this.masterySeals);
      this.state.set('available_mastery_seals', this.getAvailableMasterySeals());
      this.state.set('unlocked_skills', Array.from(this.unlockedSkills));
      this.state.set('skill_ranks', { ...this.skillRanks });
    }
    return refund;
  }

  /**
   * Indica en O(N) ligero si existe al menos una habilidad disponible para comprar/mejorar con la Esencia actual.
   * @returns {boolean}
   */
  hasAffordableSkill() {
    for (const skillId in this.skills) {
      if (this.canUnlock(skillId)) return true;
    }
    return false;
  }

  /**
   * Calcula el progreso hacia el siguiente desbloqueo o mejora disponible más económico.
   * @returns {{ nextCost: number, currentEssence: number, pct: number, targetSkillName: string, ready: boolean }}
   */
  getNextUnlockProgress() {
    let minCost = Infinity;
    let targetName = 'MAESTRÍA COMPLETA';

    for (const sk of Object.values(this.skills)) {
      if (this.isMaxRank(sk.id) || !this.areDependenciesMet(sk.id) || !this.hasRequiredMasterySeals(sk.id)) {
        continue;
      }
      const cost = this.getSkillCost(sk.id);
      if (cost < minCost) {
        minCost = cost;
        targetName = sk.name;
      }
    }

    if (!Number.isFinite(minCost)) {
      return { nextCost: 0, currentEssence: this.essence, pct: 1, targetSkillName: targetName, ready: false };
    }

    const pct = Math.max(0, Math.min(1, this.essence / Math.max(1, minCost)));
    return {
      nextCost: minCost,
      currentEssence: this.essence,
      pct,
      targetSkillName: targetName,
      ready: this.essence >= minCost
    };
  }

  /**
   * Compra o sube de rango un talento descontando su coste dinámico en Esencia.
   * @param {string} skillId
   * @returns {boolean}
   */
  unlockSkill(skillId) {
    if (!this.canUnlock(skillId)) return false;
    const cost = this.getSkillCost(skillId);
    if (!this.spendEssence(cost)) return false;

    const nextRank = this.getSkillRank(skillId) + 1;
    this.skillRanks[skillId] = nextRank;
    this._syncUnlockedSet();
    this.saveProgress();

    if (this.state) {
      this.state.set('available_mastery_seals', this.getAvailableMasterySeals());
      this.state.set('unlocked_skills', Array.from(this.unlockedSkills));
      this.state.set('skill_ranks', { ...this.skillRanks });
    }
    return true;
  }

  /**
   * Devuelve true si el talento posee al menos Rango 1.
   * @param {string} skillId
   * @returns {boolean}
   */
  hasSkill(skillId) {
    return this.getSkillRank(skillId) >= 1;
  }

  /**
   * Reinicia el árbol reembolsando íntegramente toda la Esencia invertida en los rangos actuales
   * (y liberando automáticamente todos los Sellos de Maestría asignados a Keystones).
   * @returns {number} Esencia total reembolsada.
   */
  reset() {
    let refunded = 0;
    const karmaMult = this._getKarmaMultiplier();
    for (const [id, rank] of Object.entries(this.skillRanks)) {
      const sk = this.skills[id];
      if (!sk || rank <= 0) continue;
      const scale = sk.costScale || SKILL_RANK_SCALE;
      for (let r = 0; r < rank; r++) {
        refunded += Math.max(1, Math.round(sk.cost * Math.pow(scale, r) * karmaMult));
      }
    }

    this.skillRanks = {};
    this.unlockedSkills.clear();
    if (refunded > 0) {
      this.essence += refunded;
    }
    this.saveProgress();

    if (this.state) {
      this.state.set('player_essence', this.essence);
      this.state.set('available_mastery_seals', this.getAvailableMasterySeals());
      this.state.set('unlocked_skills', []);
      this.state.set('skill_ranks', {});
    }
    return refunded;
  }

  /**
   * Reinicia por completo el progreso del árbol, Sellos de Maestría y esencia (`0`).
   */
  resetCampaign() {
    this.skillRanks = {};
    this.unlockedSkills.clear();
    this.essence = 0;
    this.masterySeals = 0;
    this.saveProgress();
    if (this.state) {
      this.state.set('player_essence', this.essence);
      this.state.set('mastery_seals', 0);
      this.state.set('available_mastery_seals', 0);
      this.state.set('unlocked_skills', []);
      this.state.set('skill_ranks', {});
    }
  }
}
