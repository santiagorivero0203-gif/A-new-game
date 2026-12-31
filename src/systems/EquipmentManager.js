/**
 * @module EquipmentManager
 * @description Gestor data-driven de equipamiento con curva unificada Nivel 1–9 (Espada del Alba)
 * y Nivel 1–8 (Égida), inventario de materiales de bioma y Temples Elementales intercambiables.
 * @author Be a Legend Team
 * @version 3.0.0
 */
import { WEAPONS, WEAPON_UPGRADE_CURVE, ELEMENTAL_TEMPERS } from '../data/weapons.js';
import { SHIELDS, SHIELD_UPGRADE_CURVE } from '../data/shields.js';

const EQUIPMENT_STORAGE_KEY = 'be_a_legend_equipment';

export class EquipmentManager {
  constructor() {
    /** @type {number} Nivel unificado de Espada del Alba (1..9) */
    this.weaponLevel = 1;
    /** @type {number} Nivel unificado de Égida (1..8) */
    this.shieldLevel = 1;
    /** @type {Object} Arma actualmente equipada */
    this.equippedWeapon = { ...WEAPONS.training_sword };
    /** @type {Object|null} Escudo actualmente equipado */
    this.equippedShield = { ...SHIELDS.wooden_shield };
    /** @type {Set<string>} */
    this.unlockedWeapons = new Set(['training_sword']);
    /** @type {Set<string>} */
    this.unlockedShields = new Set(['wooden_shield']);
    /** @type {Record<string, number>} Materiales exclusivos de las 4 cuevas */
    this.materials = {
      cinder_slag: 0,
      mycelium_resin: 0,
      basalt_core: 0,
      eclipse_quartz: 0
    };
    /** @type {Set<string>} Temples Elementales desbloqueados */
    this.unlockedTempers = new Set();
    /** @type {string|null} Temple activo en ranura intercambiable */
    this.activeTemperId = null;
    /** @type {number} Combates restantes con el estado "Filo Recién Templado" (+15% energía) */
    this.freshlyTemperedCombats = 0;

    this._loadFromStorage();
  }

  /** @private */
  _loadFromStorage() {
    if (typeof localStorage === 'undefined') return;
    try {
      const raw = localStorage.getItem(EQUIPMENT_STORAGE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (!data || typeof data !== 'object') return;

      if (Array.isArray(data.unlockedWeapons)) {
        for (const id of data.unlockedWeapons) {
          if (WEAPONS[id]) this.unlockedWeapons.add(id);
        }
      }
      if (Array.isArray(data.unlockedShields)) {
        for (const id of data.unlockedShields) {
          if (SHIELDS[id]) this.unlockedShields.add(id);
        }
      }
      if (typeof data.weaponLevel === 'number') {
        this.weaponLevel = Math.max(1, Math.min(WEAPON_UPGRADE_CURVE.length, Math.floor(data.weaponLevel)));
      }
      if (typeof data.shieldLevel === 'number') {
        this.shieldLevel = Math.max(1, Math.min(SHIELD_UPGRADE_CURVE.length, Math.floor(data.shieldLevel)));
      }
      if (data.materials && typeof data.materials === 'object') {
        for (const k of Object.keys(this.materials)) {
          this.materials[k] = Math.max(0, Math.floor(Number(data.materials[k]) || 0));
        }
      }
      if (Array.isArray(data.unlockedTempers)) {
        for (const t of data.unlockedTempers) {
          if (ELEMENTAL_TEMPERS[t]) this.unlockedTempers.add(t);
        }
      }
      if (data.activeTemperId && this.unlockedTempers.has(data.activeTemperId)) {
        this.activeTemperId = data.activeTemperId;
      }
      if (typeof data.freshlyTemperedCombats === 'number') {
        this.freshlyTemperedCombats = Math.max(0, Math.floor(data.freshlyTemperedCombats));
      }
      if (data.weaponId && this.unlockedWeapons.has(data.weaponId) && WEAPONS[data.weaponId]) {
        this.equippedWeapon = { ...WEAPONS[data.weaponId] };
      }
      if (data.shieldId && this.unlockedShields.has(data.shieldId) && SHIELDS[data.shieldId]) {
        this.equippedShield = { ...SHIELDS[data.shieldId] };
      }
      this._syncEquippedFromLevels();
    } catch (_) {}
  }

  /** @private */
  _syncEquippedFromLevels() {
    const wRow = WEAPON_UPGRADE_CURVE[Math.max(0, this.weaponLevel - 1)];
    if (wRow && WEAPONS[wRow.weaponId]) {
      this.unlockedWeapons.add(wRow.weaponId);
      this.equippedWeapon = {
        ...WEAPONS[wRow.weaponId],
        level: wRow.level,
        damage: wRow.damage,
        recoveryTime: wRow.recoveryTime,
        postureMult: wRow.postureMult,
        energyOnHit: wRow.energyOnHit,
        tierLabel: wRow.tierLabel,
        visualTag: wRow.visualTag
      };
    }
    const sRow = SHIELD_UPGRADE_CURVE[Math.max(0, this.shieldLevel - 1)];
    if (sRow && SHIELDS[sRow.shieldId]) {
      this.unlockedShields.add(sRow.shieldId);
      this.equippedShield = {
        ...SHIELDS[sRow.shieldId],
        level: sRow.level,
        posture_drain_rate: sRow.posture_drain_rate,
        maxGuard: sRow.maxGuard,
        fireWeakMult: sRow.fireWeakMult,
        tierLabel: sRow.tierLabel
      };
    }
  }

  /** @private */
  _saveToStorage() {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(EQUIPMENT_STORAGE_KEY, JSON.stringify({
        weaponLevel: this.weaponLevel,
        shieldLevel: this.shieldLevel,
        weaponId: this.equippedWeapon ? this.equippedWeapon.id : 'training_sword',
        shieldId: this.equippedShield ? this.equippedShield.id : 'wooden_shield',
        unlockedWeapons: Array.from(this.unlockedWeapons),
        unlockedShields: Array.from(this.unlockedShields),
        materials: this.materials,
        unlockedTempers: Array.from(this.unlockedTempers),
        activeTemperId: this.activeTemperId,
        freshlyTemperedCombats: this.freshlyTemperedCombats
      }));
    } catch (_) {}
  }

  /** Reinicia equipamiento y materiales para nueva campaña. */
  reset() {
    this.weaponLevel = 1;
    this.shieldLevel = 1;
    this.unlockedWeapons = new Set(['training_sword']);
    this.unlockedShields = new Set(['wooden_shield']);
    this.materials = { cinder_slag: 0, mycelium_resin: 0, basalt_core: 0, eclipse_quartz: 0 };
    this.unlockedTempers = new Set();
    this.activeTemperId = null;
    this.freshlyTemperedCombats = 0;
    this._syncEquippedFromLevels();
    this._saveToStorage();
  }

  /** @returns {number} */
  getMaterialCount(id) {
    return this.materials[id] || 0;
  }

  /** Suma un material exclusivo de bioma. */
  addMaterial(id, qty = 1) {
    if (!(id in this.materials)) return false;
    this.materials[id] = Math.max(0, this.materials[id] + Math.max(1, qty | 0));
    this._saveToStorage();
    return true;
  }

  /** Consume material si hay suficiente stock. */
  consumeMaterial(id, qty = 1) {
    if (qty <= 0) return true;
    if (this.getMaterialCount(id) < qty) return false;
    this.materials[id] -= qty;
    this._saveToStorage();
    return true;
  }

  /** Desbloquea un Temple Elemental de cueva. */
  unlockTemper(temperId) {
    if (!ELEMENTAL_TEMPERS[temperId]) return false;
    const isNew = !this.unlockedTempers.has(temperId);
    this.unlockedTempers.add(temperId);
    if (!this.activeTemperId) this.activeTemperId = temperId;
    if (isNew) this._saveToStorage();
    return isNew;
  }

  /** Equipa gratis un Temple desbloqueado (o lo retira con `null`). */
  equipTemper(temperId) {
    if (temperId !== null && !this.unlockedTempers.has(temperId)) return false;
    this.activeTemperId = temperId;
    this._saveToStorage();
    return true;
  }

  /** Activa el estado temporal "Filo Recién Templado" (+15% ganancia elemental durante N combates). */
  grantFreshlyTemperedBuff(combats = 3) {
    this.freshlyTemperedCombats = Math.max(this.freshlyTemperedCombats, combats | 0);
    this._saveToStorage();
  }

  /** Descuenta un combate del buff "Filo Recién Templado". */
  consumeFreshlyTemperedCombat() {
    if (this.freshlyTemperedCombats > 0) {
      this.freshlyTemperedCombats--;
      this._saveToStorage();
    }
  }

  /** Retorna el multiplicador de ganancia de energía elemental activo. */
  getEnergyGainMultiplier() {
    return this.freshlyTemperedCombats > 0 ? 1.15 : 1.0;
  }

  /** Retorna stats efectivos del nivel actual de la Espada del Alba. */
  getEffectiveWeaponStats() {
    return WEAPON_UPGRADE_CURVE[Math.max(0, Math.min(WEAPON_UPGRADE_CURVE.length - 1, this.weaponLevel - 1))];
  }

  /** Retorna stats efectivos del nivel actual de la Égida. */
  getEffectiveShieldStats() {
    return SHIELD_UPGRADE_CURVE[Math.max(0, Math.min(SHIELD_UPGRADE_CURVE.length - 1, this.shieldLevel - 1))];
  }

  /** Evalúa el techo de mundo desbloqueado en campaña (1..4). */
  _getReachedWorldIndex(progressionManager) {
    if (!progressionManager) return 4;
    const tier = Math.max(1, progressionManager.getWorldTier ? progressionManager.getWorldTier() : 1);
    const visited = progressionManager.visitedWorlds ? progressionManager.visitedWorlds.size : 1;
    return Math.min(4, Math.max(tier, visited));
  }

  /** Evalúa si el siguiente nivel de espada es forjable. */
  canUpgradeWeapon(progressionManager, skillTreeManager, costMult = 1.0) {
    const next = WEAPON_UPGRADE_CURVE[this.weaponLevel];
    if (!next) return { ok: false, reason: 'max_level' };
    if (next.reqWorldIndex > this._getReachedWorldIndex(progressionManager)) {
      return { ok: false, reason: 'world_locked', next };
    }
    const cost = Math.max(0, Math.round(next.essenceCost * costMult));
    if (next.materialId && this.getMaterialCount(next.materialId) < next.materialQty) {
      return { ok: false, reason: 'missing_material', next, cost };
    }
    if (skillTreeManager && cost > 0 && skillTreeManager.getEssence() < cost) {
      return { ok: false, reason: 'insufficient_essence', next, cost };
    }
    return { ok: true, next, cost };
  }

  /** Ejecuta la mejora de espada al siguiente nivel. */
  upgradeWeapon(progressionManager, skillTreeManager, costMult = 1.0) {
    const check = this.canUpgradeWeapon(progressionManager, skillTreeManager, costMult);
    if (!check.ok) return check;
    if (check.next.materialId && !this.consumeMaterial(check.next.materialId, check.next.materialQty)) {
      return { ok: false, reason: 'missing_material' };
    }
    if (check.cost > 0 && skillTreeManager && !skillTreeManager.spendEssence(check.cost)) {
      return { ok: false, reason: 'insufficient_essence' };
    }
    this.weaponLevel = check.next.level;
    this._syncEquippedFromLevels();
    this._saveToStorage();
    return { ok: true, level: this.weaponLevel, entry: check.next };
  }

  /** Evalúa si el siguiente nivel de escudo es forjable. */
  canUpgradeShield(progressionManager, skillTreeManager, costMult = 1.0) {
    const next = SHIELD_UPGRADE_CURVE[this.shieldLevel];
    if (!next) return { ok: false, reason: 'max_level' };
    if (next.reqWorldIndex > this._getReachedWorldIndex(progressionManager)) {
      return { ok: false, reason: 'world_locked', next };
    }
    const cost = Math.max(0, Math.round(next.essenceCost * costMult));
    if (next.materialId && this.getMaterialCount(next.materialId) < next.materialQty) {
      return { ok: false, reason: 'missing_material', next, cost };
    }
    if (skillTreeManager && cost > 0 && skillTreeManager.getEssence() < cost) {
      return { ok: false, reason: 'insufficient_essence', next, cost };
    }
    return { ok: true, next, cost };
  }

  /** Ejecuta la mejora de escudo al siguiente nivel. */
  upgradeShield(progressionManager, skillTreeManager, costMult = 1.0) {
    const check = this.canUpgradeShield(progressionManager, skillTreeManager, costMult);
    if (!check.ok) return check;
    if (check.next.materialId && !this.consumeMaterial(check.next.materialId, check.next.materialQty)) {
      return { ok: false, reason: 'missing_material' };
    }
    if (check.cost > 0 && skillTreeManager && !skillTreeManager.spendEssence(check.cost)) {
      return { ok: false, reason: 'insufficient_essence' };
    }
    this.shieldLevel = check.next.level;
    this._syncEquippedFromLevels();
    this._saveToStorage();
    return { ok: true, level: this.shieldLevel, entry: check.next };
  }

  isWeaponUnlocked(weaponId) {
    return Boolean(weaponId && this.unlockedWeapons.has(weaponId));
  }

  unlockWeapon(weaponId) {
    if (!WEAPONS[weaponId]) return false;
    const isNew = !this.unlockedWeapons.has(weaponId);
    this.unlockedWeapons.add(weaponId);
    const tierRow = WEAPON_UPGRADE_CURVE.find((r) => r.weaponId === weaponId);
    if (tierRow && tierRow.level > this.weaponLevel) {
      this.weaponLevel = tierRow.level;
      this._syncEquippedFromLevels();
    }
    if (isNew) this._saveToStorage();
    return isNew;
  }

  isShieldUnlocked(shieldId) {
    return Boolean(shieldId && this.unlockedShields.has(shieldId));
  }

  unlockShield(shieldId) {
    if (!SHIELDS[shieldId]) return false;
    const isNew = !this.unlockedShields.has(shieldId);
    this.unlockedShields.add(shieldId);
    const tierRow = SHIELD_UPGRADE_CURVE.find((r) => r.shieldId === shieldId);
    if (tierRow && tierRow.level > this.shieldLevel) {
      this.shieldLevel = tierRow.level;
      this._syncEquippedFromLevels();
    }
    if (isNew) this._saveToStorage();
    return isNew;
  }

  getWeapon() {
    return this.equippedWeapon;
  }

  equipWeapon(weaponIdOrConfig) {
    const targetId = typeof weaponIdOrConfig === 'string' ? weaponIdOrConfig : weaponIdOrConfig?.id;
    if (!targetId || !this.isWeaponUnlocked(targetId)) return false;
    this.equippedWeapon = typeof weaponIdOrConfig === 'object' ? weaponIdOrConfig : { ...WEAPONS[targetId] };
    this._saveToStorage();
    return true;
  }

  getShield() {
    return this.equippedShield;
  }

  equipShield(shieldIdOrConfig) {
    const targetId = typeof shieldIdOrConfig === 'string' ? shieldIdOrConfig : shieldIdOrConfig?.id;
    if (!targetId || !this.isShieldUnlocked(targetId)) return false;
    this.equippedShield = typeof shieldIdOrConfig === 'object' ? shieldIdOrConfig : { ...SHIELDS[targetId] };
    this._saveToStorage();
    return true;
  }

  removeShield() {
    this.equippedShield = null;
  }
}
