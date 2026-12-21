/**
 * @module ProgressionManager
 * @description Gestor central de campaña, World-State Tiering, progresión elemental por mundo,
 * Karma Invisible y enlaces lógicos (`logic_links` / `sealedBy`) para *Be a Legend*.
 *
 * Responsabilidades:
 * 1. Persistir el progreso global entre sesiones en `localStorage` (`be_a_legend_campaign_v1`).
 * 2. Garantizar desbloqueo progresivo real de 1 poder elemental por mundo (`Fuego` -> `Raíces` -> `Embestida` -> `Éter`).
 * 3. Calcular multiplicadores moderados de World-State Tiering (escalado híbrido sin esponjas de daño).
 * 4. Registrar eventos de Karma Invisible con idempotencia y multiplicador económico orgánico (`0.85x`..`1.15x`).
 * 5. Coordinar `logic_links` entre interruptores/jefes y compuertas/portales sellados (`sealedBy`).
 *
 * @author Be a Legend Team
 * @version 1.0.0
 */

import { SENTINEL_VOWS, OBELISK_TRIANGULATION } from '../data/monumentVows.js';

const STORAGE_KEY = 'be_a_legend_campaign_v1';

/**
 * Orden oficial de progresión entre los 4 mundos de la campaña.
 * @constant {Record<string, { prereq: string|null, coreElement: string, index: number }>}
 */
export const CAMPAIGN_WORLD_ORDER = {
  cave_exit_intro: { prereq: null, coreElement: 'Fuego', index: 1 },
  marsh_of_spores: { prereq: 'cave_exit_intro', coreElement: 'Raíces', index: 2 },
  ash_caldera: { prereq: 'marsh_of_spores', coreElement: 'Embestida', index: 3 },
  astral_citadel: { prereq: 'ash_caldera', coreElement: 'Éter', index: 4 }
};

export class ProgressionManager {
  /**
   * @param {import('../core/StateManager.js').StateManager|null} [stateManager=null]
   */
  constructor(stateManager = null) {
    /** @type {import('../core/StateManager.js').StateManager|null} */
    this.state = stateManager;

    /** @type {Set<string>} Elementos canónicos despertados ('Fuego', 'Plantas', 'Embestida', 'Éter') */
    this.unlockedElements = new Set();

    /** @type {boolean} Indica si la Espada del Alba ya fue reclamada por Santi */
    this.hasSword = false;

    /** @type {Set<string>} Mundos cuyo Guardián Regional fue derrotado */
    this.completedWorlds = new Set();

    /** @type {Set<string>} Mundos ya alcanzados/desbloqueados por el jugador */
    this.visitedWorlds = new Set(['cave_exit_intro']);

    /** @type {number} Karma acumulado invisible (-N .. +N) */
    this.karmaLevel = 0;

    /** @type {Set<string>} IDs de eventos morales ya registrados para idempotencia */
    this.karmaEvents = new Set();

    /** @type {Set<string>} Enlaces lógicos resueltos en formato `${worldId}:${linkId}` */
    this.resolvedLinks = new Set();

    /** @type {Set<string>} Mundos cuya secuencia de revelación inicial de poder ya se mostró */
    this.seenWorldReveals = new Set();

    /** @type {Set<string>} Votos de Centinela consagrados (`vow_dawn`, etc.) */
    this.unlockedVows = new Set();

    /** @type {string|null} Voto de Centinela activo actualmente */
    this.activeVowId = null;

    /** @type {Record<string, 'bronze'|'silver'|'gold'>} Medallas obtenidas por Estela de Desafío */
    this.trialMedals = {};

    /** @type {Record<string, Array<string>>} Obeliscos Rúnicos armonizados por mundo */
    this.harmonizedObelisks = {};

    /** @type {Record<string, Array<Object>>} Candados elementales recordados para el Mapa [M] */
    this.rememberedLocks = {};

    /** @type {Record<string, Array<Object>>} Rumores cartográficos anotados por NPCs/Obeliscos */
    this.mapRumors = {};

    /** @type {Set<string>} Mundos cuya cartografía 3/3 de Atalayas fue completada */
    this.cartographyCompletedWorlds = new Set();

    /** @type {number|null} Handle de guardado diferido */
    this._saveTimer = null;

    this.loadProgress();
  }

  /**
   * Normaliza cualquier alias elemental hacia la clave canónica interna usada por `Player`.
   * @param {string} name
   * @returns {string}
   */
  normalizeElement(name) {
    if (!name) return '';
    const key = String(name).trim().toLowerCase();
    if (key === 'fuego' || key === 'fire') return 'Fuego';
    if (key === 'raíces' || key === 'raices' || key === 'plantas' || key === 'tierra' || key === 'earth') {
      return 'Plantas';
    }
    if (key === 'embestida' || key === 'kinetic' || key === 'cinético' || key === 'cinetico') {
      return 'Embestida';
    }
    if (key === 'éter' || key === 'eter' || key === 'astral' || key === 'ether' || key === 'magnetico' || key === 'magnético') {
      return 'Éter';
    }
    return name;
  }

  /**
   * Convierte una clave elemental canónica en su nombre visible para HUD/Rueda Radial.
   * @param {string} name
   * @returns {string}
   */
  toDisplayElement(name) {
    const norm = this.normalizeElement(name);
    if (norm === 'Plantas') return 'Raíces';
    return norm;
  }

  /**
   * Nivel global de la Reliquia (0..4) equivalente al número de núcleos despertados.
   * @returns {number}
   */
  getWorldTier() {
    return Math.min(4, this.unlockedElements.size);
  }

  /**
   * Sincroniza los campos globales de campaña hacia `StateManager`.
   * @param {import('../core/StateManager.js').StateManager|null} [stateManager=this.state]
   */
  syncState(stateManager = this.state) {
    const st = stateManager || this.state;
    if (!st || typeof st.set !== 'function') return;
    st.set('has_sword', Boolean(this.hasSword));
    st.set('gauntlet_tier', this.getWorldTier());
    st.set('unlocked_powers', Array.from(this.unlockedElements).map((e) => this.toDisplayElement(e)));
    if (this.unlockedElements.size === 0) {
      st.set('equipped_power', 'Dormido');
    }
    st.set('completed_worlds', Array.from(this.completedWorlds));
    st.set('visited_worlds', Array.from(this.visitedWorlds));
    st.set('karma_level', this.karmaLevel);
    st.set('active_vow_id', this.activeVowId || null);
    st.set('unlocked_vows', Array.from(this.unlockedVows));
  }

  /**
   * Registra la obtención de la Espada del Alba frente a la cueva inicial.
   * @param {import('../entities/Player.js').Player|null} [player=null]
   * @param {import('../core/StateManager.js').StateManager|null} [stateManager=this.state]
   */
  unlockSword(player = null, stateManager = this.state) {
    this.hasSword = true;
    if (player && typeof player.unlockSword === 'function') {
      player.unlockSword();
    } else if (player) {
      player.hasSword = true;
    }
    this.syncState(stateManager);
    this._scheduleSave();
  }

  /**
   * Despierta un núcleo elemental en la campaña, actualiza al jugador y guarda progreso.
   * @param {string} elem
   * @param {import('../entities/Player.js').Player|null} [player=null]
   * @param {import('../core/StateManager.js').StateManager|null} [stateManager=this.state]
   * @returns {boolean} True si es un elemento nuevo en la campaña
   */
  unlockElement(elem, player = null, stateManager = this.state) {
    const norm = this.normalizeElement(elem);
    if (!norm) return false;
    const isNew = !this.unlockedElements.has(norm);
    const chain = ['Fuego', 'Plantas', 'Embestida', 'Éter'];
    const chainIdx = chain.indexOf(norm);
    if (chainIdx > 0) {
      for (let i = 0; i < chainIdx; i++) {
        this.unlockedElements.add(chain[i]);
      }
    }
    this.unlockedElements.add(norm);
    this.hasSword = true;

    const display = this.toDisplayElement(norm);
    if (player) {
      if (typeof player.unlockSword === 'function') player.unlockSword();
      for (const unlocked of this.unlockedElements) {
        if (typeof player.unlockElement === 'function') {
          player.unlockElement(unlocked);
        }
      }
      if (typeof player.unlockElement === 'function') {
        player.unlockElement(norm);
      }
      if (typeof player.equipAbility === 'function') {
        player.equipAbility(norm);
      }
    }

    const st = stateManager || this.state;
    if (st && typeof st.set === 'function') {
      st.set('equipped_power', display);
    }
    this.syncState(st);
    this._scheduleSave();
    return isNew;
  }

  /**
   * Sincroniza los elementos y estado de espada del jugador con el estado persistente de campaña.
   * En modo Playtest del editor desbloquea los 4 elementos para permitir probar cualquier zona libremente.
   * @param {import('../entities/Player.js').Player} player
   * @param {import('../core/StateManager.js').StateManager|null} [stateManager=this.state]
   * @param {{ isPlaytest?: boolean, startDormant?: boolean }} [opts={}]
   */
  syncPlayerFromCampaign(player, stateManager = this.state, { isPlaytest = false, startDormant = false } = {}) {
    if (!player) return;
    const st = stateManager || this.state;

    if (isPlaytest) {
      if (typeof player.unlockSword === 'function') player.unlockSword();
      if (typeof player.unlockAllElements === 'function') player.unlockAllElements();
      if (st && typeof st.set === 'function') {
        st.set('has_sword', true);
        st.set('gauntlet_tier', 4);
        st.set('unlocked_powers', ['Fuego', 'Raíces', 'Embestida', 'Éter']);
        if (!player.currentAbility || !player.hasElement(player.currentAbility)) {
          player.equipAbility('Fuego');
        }
        st.set('equipped_power', this.toDisplayElement(player.currentAbility || 'Fuego'));
      }
      return;
    }

    player.unlockedElements.clear();
    for (const elem of this.unlockedElements) {
      if (player.abilities && player.abilities[elem]) {
        player.unlockedElements.add(elem);
      }
    }

    if (this.hasSword || player.unlockedElements.size > 0 || !startDormant) {
      this.hasSword = true;
      if (typeof player.unlockSword === 'function') {
        player.unlockSword();
      } else {
        player.hasSword = true;
      }
    } else {
      player.hasSword = false;
    }

    if (player.unlockedElements.size > 0) {
      if (!player.currentAbility || !player.hasElement(player.currentAbility)) {
        const firstElem = Array.from(player.unlockedElements)[0];
        player.equipAbility(firstElem);
      }
      if (st && typeof st.set === 'function') {
        st.set('equipped_power', this.toDisplayElement(player.currentAbility));
      }
    } else {
      player.currentAbility = null;
      if (st && typeof st.set === 'function') {
        st.set('equipped_power', 'Dormido');
      }
    }

    this.syncState(st);
  }

  /**
   * Garantiza coherencia retroactiva en partidas guardadas: si el jugador ya accedió
   * a un mundo posterior en la campaña (o ya visitó/avanzó en esos mundos en un save previo),
   * asegura que los Núcleos Elementales correspondientes estén despiertos en `unlockedElements`.
   * @private
   * @param {boolean} [fromLoadedSave=false]
   */
  _healPrerequisiteCores(fromLoadedSave = false) {
    const entries = Object.entries(CAMPAIGN_WORLD_ORDER);
    const hasMultipleVisited = this.visitedWorlds.size > 1;
    for (let i = 0; i < entries.length; i++) {
      const [worldId, cfg] = entries[i];
      if (!cfg || !cfg.coreElement) continue;
      let laterVisited = false;
      for (let j = i + 1; j < entries.length; j++) {
        const [laterId, laterCfg] = entries[j];
        const laterNorm = laterCfg && laterCfg.coreElement ? this.normalizeElement(laterCfg.coreElement) : '';
        if (
          this.visitedWorlds.has(laterId) ||
          this.completedWorlds.has(laterId) ||
          (laterNorm && this.unlockedElements.has(laterNorm))
        ) {
          laterVisited = true;
          break;
        }
      }
      let savedWorldProgress = false;
      if (fromLoadedSave) {
        savedWorldProgress = this.completedWorlds.has(worldId);
      }
      if (laterVisited || savedWorldProgress) {
        const norm = this.normalizeElement(cfg.coreElement);
        if (norm) this.unlockedElements.add(norm);
      }
    }
    if (this.unlockedElements.size > 0 || this.completedWorlds.size > 0 || hasMultipleVisited) {
      this.hasSword = true;
    }
  }

  /**
   * Marca un mundo como visitado para habilitar su acceso directo en sesiones posteriores.
   * @param {string} worldId
   * @param {import('../core/StateManager.js').StateManager|null} [stateManager=this.state]
   */
  markWorldVisited(worldId, stateManager = this.state) {
    if (!worldId) return;
    const hadWorld = this.visitedWorlds.has(worldId);
    this.visitedWorlds.add(worldId);
    const sizeBefore = this.unlockedElements.size;
    this._healPrerequisiteCores();
    if (!hadWorld || this.unlockedElements.size !== sizeBefore) {
      this.syncState(stateManager);
      this._scheduleSave();
    }
  }

  /**
   * Consulta si ya se mostró la guía inicial de ubicación del Núcleo Elemental para `worldId`.
   * @param {string} worldId
   * @returns {boolean}
   */
  hasSeenWorldReveal(worldId) {
    return Boolean(worldId && this.seenWorldReveals.has(worldId));
  }

  /**
   * Marca como vista la guía inicial de ubicación del Núcleo Elemental en `worldId`.
   * @param {string} worldId
   */
  markWorldRevealSeen(worldId) {
    if (!worldId || this.seenWorldReveals.has(worldId)) return;
    this.seenWorldReveals.add(worldId);
    this._scheduleSave();
  }

  /**
   * Consulta si el Núcleo Elemental propio de `worldId` ya fue despertado.
   * @param {string} worldId
   * @returns {boolean}
   */
  hasUnlockedWorldCore(worldId) {
    const cfg = CAMPAIGN_WORLD_ORDER[worldId];
    if (!cfg || !cfg.coreElement) return true;
    const norm = this.normalizeElement(cfg.coreElement);
    return this.unlockedElements.has(norm);
  }

  /**
   * Marca un mundo como conquistado tras derrotar a su Guardián Regional.
   * @param {string} worldId
   * @param {import('../core/StateManager.js').StateManager|null} [stateManager=this.state]
   * @returns {boolean} True si es la primera vez que se completa este mundo
   */
  completeWorld(worldId, stateManager = this.state) {
    if (!worldId) return false;
    const isNew = !this.completedWorlds.has(worldId);
    this.completedWorlds.add(worldId);
    this.visitedWorlds.add(worldId);
    this.syncState(stateManager);
    this._scheduleSave();
    return isNew;
  }

  /**
   * Verifica si un mundo oficial está desbloqueado para viajar desde el Códice o portales.
   * @param {string} worldId
   * @returns {boolean}
   */
  isWorldUnlocked(worldId) {
    if (!worldId) return false;
    const cfg = CAMPAIGN_WORLD_ORDER[worldId];
    if (!cfg || !cfg.prereq) return true;
    if (this.visitedWorlds.has(worldId)) return true;
    return this.completedWorlds.has(cfg.prereq) && this.hasUnlockedWorldCore(cfg.prereq);
  }

  /**
   * Registra un evento moral de Karma Invisible de manera idempotente.
   * @param {string} eventId
   * @param {number} delta
   * @param {import('../core/StateManager.js').StateManager|null} [stateManager=this.state]
   * @returns {boolean} True si se aplicó por primera vez
   */
  recordKarmaEvent(eventId, delta, stateManager = this.state) {
    if (!eventId || this.karmaEvents.has(eventId)) return false;
    this.karmaEvents.add(eventId);
    this.karmaLevel += Number(delta) || 0;
    const st = stateManager || this.state;
    if (st && typeof st.set === 'function') {
      st.set('karma_level', this.karmaLevel);
    }
    this._scheduleSave();
    return true;
  }

  /**
   * Retorna el multiplicador económico invisible derivado del Karma acumulado.
   * @returns {number} `0.85` (karma positivo >= 2), `1.15` (karma negativo <= -2), o `1.0`
   */
  getKarmaCostMultiplier() {
    if (this.karmaLevel >= 2) return 0.85;
    if (this.karmaLevel <= -2) return 1.15;
    return 1.0;
  }

  /**
   * Calcula un escalado híbrido moderado de World-State Tiering (1.0 .. 1.36x) para enemigos
   * que vuelven a zonas previas o patrullas escaladas, evitando esponjas de daño.
   * @param {string} worldId
   * @param {boolean} [isBoss=false]
   * @returns {number}
   */
  getWorldScalingMultiplier(worldId, isBoss = false) {
    const tier = this.getWorldTier();
    const worldIdx = CAMPAIGN_WORLD_ORDER[worldId]?.index || 1;
    const extraTiers = Math.max(0, tier - (worldIdx - 1));
    const step = isBoss ? 0.05 : 0.09;
    return Math.min(1.36, 1.0 + extraTiers * step);
  }

  /**
   * Verifica si todos los enlaces lógicos requeridos (`sealedBy`) ya fueron resueltos en `worldId`.
   * @param {string} worldId
   * @param {Array<string>} [reqList=[]]
   * @returns {boolean}
   */
  areRequirementsMet(worldId, reqList = []) {
    if (!Array.isArray(reqList) || reqList.length === 0) return true;
    for (let i = 0; i < reqList.length; i++) {
      const reqId = reqList[i];
      if (!reqId) continue;
      if (!this.resolvedLinks.has(`${worldId}:${reqId}`)) {
        return false;
      }
    }
    return true;
  }

  /**
   * Registra la resolución de un interruptor o jefe (`sourceId`) y desbloquea las compuertas
   * o portales (`sealedBy`) cuyas condiciones queden completas, emitiendo haz de luz y sonido.
   * @param {string} worldId
   * @param {string} sourceId
   * @param {Object|null} [context=null]
   * @param {{ x: number, y: number }|null} [sourcePos=null]
   */
  registerLinkEvent(worldId, sourceId, context = null, sourcePos = null) {
    if (!worldId || !sourceId) return;
    const key = `${worldId}:${sourceId}`;
    this.resolvedLinks.add(key);
    this._scheduleSave();

    const em = context && context.entityManager;
    if (!em || typeof em.getByTag !== 'function') return;

    const props = em.getByTag('prop');
    for (let i = props.length - 1; i >= 0; i--) {
      const prop = props[i];
      if (!prop || prop.isDead || !Array.isArray(prop.sealedBy) || prop.sealedBy.length === 0) continue;
      if (!prop.sealedBy.includes(sourceId)) continue;

      if (this.areRequirementsMet(worldId, prop.sealedBy)) {
        const targetCx = prop.pos.x + prop.width * 0.5;
        const targetCy = prop.pos.y + prop.height * 0.5;
        if (sourcePos && context.vfxRenderer && typeof context.vfxRenderer.spawnLogicBeam === 'function') {
          context.vfxRenderer.spawnLogicBeam(
            sourcePos.x,
            sourcePos.y,
            targetCx,
            targetCy,
            prop.runeColor || prop.portalColor || '#38bdf8'
          );
        }
        if (typeof prop.onSealBroken === 'function') {
          prop.onSealBroken(context);
        }
        if (context.audioManager && typeof context.audioManager.playGateUnlock === 'function') {
          context.audioManager.playGateUnlock();
        }
      }
    }
  }

  /**
   * Desbloquea un Voto de Centinela y opcionalmente lo activa como bendición vigente.
   * @param {string} vowId
   * @param {boolean} [activate=true]
   * @returns {boolean} True si es la primera vez que se consagra este voto
   */
  unlockVow(vowId, activate = true) {
    if (!vowId || !SENTINEL_VOWS[vowId]) return false;
    const isNew = !this.unlockedVows.has(vowId);
    this.unlockedVows.add(vowId);
    if (activate || !this.activeVowId) {
      this.activeVowId = vowId;
    }
    this.syncState(this.state);
    this._scheduleSave();
    return isNew;
  }

  /**
   * Selecciona cuál de los Votos desbloqueados está activo actualmente.
   * @param {string} vowId
   * @returns {boolean}
   */
  setActiveVow(vowId) {
    if (!vowId || !this.unlockedVows.has(vowId)) return false;
    this.activeVowId = vowId;
    this.syncState(this.state);
    this._scheduleSave();
    return true;
  }

  /**
   * Retorna el objeto completo del Voto de Centinela activo o `null`.
   * @returns {Object|null}
   */
  getActiveVow() {
    if (!this.activeVowId || !this.unlockedVows.has(this.activeVowId)) return null;
    return SENTINEL_VOWS[this.activeVowId] || null;
  }

  /**
   * Registra la armonización de un Obelisco Rúnico y evalúa si se completó la Triangulación 3/3.
   * @param {string} worldId
   * @param {string} obeliskId
   * @returns {{ count: number, required: number, isNew: boolean, justCompletedTriangulation: boolean, bonus: Object|null }}
   */
  registerObelisk(worldId, obeliskId) {
    const cfg = OBELISK_TRIANGULATION[worldId] || null;
    const required = cfg ? cfg.requiredCount : 3;
    if (!worldId || !obeliskId) {
      return { count: 0, required, isNew: false, justCompletedTriangulation: false, bonus: cfg };
    }
    if (!Array.isArray(this.harmonizedObelisks[worldId])) {
      this.harmonizedObelisks[worldId] = [];
    }
    const list = this.harmonizedObelisks[worldId];
    const isNew = !list.includes(obeliskId);
    const wasComplete = list.length >= required;
    if (isNew) {
      list.push(obeliskId);
      this._scheduleSave();
    }
    const count = list.length;
    const justCompletedTriangulation = Boolean(!wasComplete && count >= required);
    return { count, required, isNew, justCompletedTriangulation, bonus: cfg };
  }

  /**
   * Calcula las bonificaciones permanentes acumuladas por Triangulaciones 3/3 completadas.
   * @returns {{ max_energy: number, max_stamina: number, max_guard: number, energy_regen_pct: number }}
   */
  getTriangulationBonuses() {
    const out = { max_energy: 0, max_stamina: 0, max_guard: 0, energy_regen_pct: 0 };
    for (const [worldId, cfg] of Object.entries(OBELISK_TRIANGULATION)) {
      const list = this.harmonizedObelisks[worldId];
      if (Array.isArray(list) && list.length >= (cfg.requiredCount || 3)) {
        out[cfg.statKey] = (out[cfg.statKey] || 0) + (cfg.statDelta || 0);
      }
    }
    return out;
  }

  /**
   * Registra la mejor medalla alcanzada en una Estela de Desafío.
   * @param {string} worldId
   * @param {string} propId
   * @param {'bronze'|'silver'|'gold'} medal
   * @returns {{ isFirstClear: boolean, isNewGold: boolean, bestMedal: string }}
   */
  recordTrialMedal(worldId, propId, medal) {
    const key = `${worldId || 'global'}:${propId || 'trial'}`;
    const rankOrder = { bronze: 1, silver: 2, gold: 3 };
    const prev = this.trialMedals[key] || null;
    const isFirstClear = !prev;
    const isNewGold = medal === 'gold' && prev !== 'gold';
    if (!prev || (rankOrder[medal] || 0) > (rankOrder[prev] || 0)) {
      this.trialMedals[key] = medal;
      this._scheduleSave();
    }
    return { isFirstClear, isNewGold, bestMedal: this.trialMedals[key] };
  }

  /**
   * Consulta la mejor medalla registrada para una estela concreta.
   * @param {string} worldId
   * @param {string} propId
   * @returns {'bronze'|'silver'|'gold'|null}
   */
  getTrialMedal(worldId, propId) {
    return this.trialMedals[`${worldId || 'global'}:${propId || 'trial'}`] || null;
  }

  /**
   * Anota en la memoria cartográfica un bloqueo elemental descubierto para facilitar backtracking.
   * @param {string} worldId
   * @param {{ id: string, x: number, y: number, propType: string, element: string, label: string }} lockInfo
   */
  rememberLock(worldId, lockInfo) {
    if (!worldId || !lockInfo || !lockInfo.id) return false;
    if (!Array.isArray(this.rememberedLocks[worldId])) {
      this.rememberedLocks[worldId] = [];
    }
    const list = this.rememberedLocks[worldId];
    if (list.some((l) => l.id === lockInfo.id)) return false;
    list.push({
      id: lockInfo.id,
      x: Math.round(lockInfo.x),
      y: Math.round(lockInfo.y),
      propType: lockInfo.propType || 'runic_gate',
      element: lockInfo.element || 'Fuego',
      label: lockInfo.label || 'Paso Sellado'
    });
    this._scheduleSave();
    return true;
  }

  /**
   * Elimina de la memoria del Mapa un candado elemental que ya fue destruido o abierto.
   * @param {string} worldId
   * @param {string} propId
   */
  clearRememberedLock(worldId, propId) {
    const list = worldId ? this.rememberedLocks[worldId] : null;
    if (!Array.isArray(list)) return;
    const idx = list.findIndex((l) => l.id === propId);
    if (idx !== -1) {
      list.splice(idx, 1);
      this._scheduleSave();
    }
  }

  /**
   * Añade un marcador de rumor cartográfico (`?`) descubierto mediante NPCs u Obeliscos.
   * @param {string} worldId
   * @param {{ id: string, x: number, y: number, title: string, desc: string }} rumor
   */
  addMapRumor(worldId, rumor) {
    if (!worldId || !rumor || !rumor.id) return false;
    if (!Array.isArray(this.mapRumors[worldId])) {
      this.mapRumors[worldId] = [];
    }
    const list = this.mapRumors[worldId];
    if (list.some((r) => r.id === rumor.id)) return false;
    list.push({
      id: rumor.id,
      x: Math.round(rumor.x),
      y: Math.round(rumor.y),
      title: rumor.title || 'Rumor Cartográfico',
      desc: rumor.desc || 'Punto de interés señalado en la región.'
    });
    this._scheduleSave();
    return true;
  }

  /**
   * Marca como completada por primera vez la cartografía 3/3 de Atalayas en un mundo.
   * @param {string} worldId
   * @returns {boolean}
   */
  markCartographyCompleted(worldId) {
    if (!worldId || this.cartographyCompletedWorlds.has(worldId)) return false;
    this.cartographyCompletedWorlds.add(worldId);
    this._scheduleSave();
    return true;
  }

  /**
   * Programa guardado diferido para evitar I/O síncrono en ráfagas de eventos.
   * @private
   */
  _scheduleSave() {
    if (typeof localStorage === 'undefined' || this._saveTimer !== null) return;
    this._saveTimer = setTimeout(() => {
      this._saveTimer = null;
      this.saveProgress();
    }, 400);
  }

  /**
   * Persiste inmediatamente el estado de la campaña en `localStorage`.
   */
  saveProgress() {
    if (this._saveTimer !== null) {
      clearTimeout(this._saveTimer);
      this._saveTimer = null;
    }
    if (typeof localStorage === 'undefined') return;
    try {
      const payload = {
        hasSword: Boolean(this.hasSword),
        unlockedElements: Array.from(this.unlockedElements),
        completedWorlds: Array.from(this.completedWorlds),
        visitedWorlds: Array.from(this.visitedWorlds),
        karmaLevel: this.karmaLevel,
        karmaEvents: Array.from(this.karmaEvents),
        resolvedLinks: Array.from(this.resolvedLinks),
        seenWorldReveals: Array.from(this.seenWorldReveals),
        unlockedVows: Array.from(this.unlockedVows),
        activeVowId: this.activeVowId || null,
        trialMedals: this.trialMedals,
        harmonizedObelisks: this.harmonizedObelisks,
        rememberedLocks: this.rememberedLocks,
        mapRumors: this.mapRumors,
        cartographyCompletedWorlds: Array.from(this.cartographyCompletedWorlds)
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch (e) {
      console.warn('[ProgressionManager] Error guardando campaña:', e);
    }
  }

  /**
   * Carga el estado guardado de campaña desde `localStorage`.
   */
  loadProgress() {
    if (typeof localStorage === 'undefined') return;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        this.syncState(this.state);
        return;
      }
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        if (Array.isArray(parsed.unlockedElements)) {
          this.unlockedElements = new Set(parsed.unlockedElements.map((e) => this.normalizeElement(e)).filter(Boolean));
        }
        if (typeof parsed.hasSword === 'boolean') {
          this.hasSword = parsed.hasSword;
        } else if (this.unlockedElements.size > 0) {
          this.hasSword = true;
        }
        if (Array.isArray(parsed.completedWorlds)) {
          this.completedWorlds = new Set(parsed.completedWorlds);
        }
        if (Array.isArray(parsed.visitedWorlds)) {
          this.visitedWorlds = new Set(['cave_exit_intro', ...parsed.visitedWorlds]);
        }
        if (typeof parsed.karmaLevel === 'number' && !Number.isNaN(parsed.karmaLevel)) {
          this.karmaLevel = parsed.karmaLevel;
        }
        if (Array.isArray(parsed.karmaEvents)) {
          this.karmaEvents = new Set(parsed.karmaEvents);
        }
        if (Array.isArray(parsed.resolvedLinks)) {
          this.resolvedLinks = new Set(parsed.resolvedLinks);
        }
        if (Array.isArray(parsed.seenWorldReveals)) {
          this.seenWorldReveals = new Set(parsed.seenWorldReveals);
        }
        if (Array.isArray(parsed.unlockedVows)) {
          this.unlockedVows = new Set(parsed.unlockedVows);
        }
        this.activeVowId = typeof parsed.activeVowId === 'string' ? parsed.activeVowId : null;
        if (parsed.trialMedals && typeof parsed.trialMedals === 'object') {
          this.trialMedals = { ...parsed.trialMedals };
        }
        if (parsed.harmonizedObelisks && typeof parsed.harmonizedObelisks === 'object') {
          this.harmonizedObelisks = { ...parsed.harmonizedObelisks };
        }
        if (parsed.rememberedLocks && typeof parsed.rememberedLocks === 'object') {
          this.rememberedLocks = { ...parsed.rememberedLocks };
        }
        if (parsed.mapRumors && typeof parsed.mapRumors === 'object') {
          this.mapRumors = { ...parsed.mapRumors };
        }
        if (Array.isArray(parsed.cartographyCompletedWorlds)) {
          this.cartographyCompletedWorlds = new Set(parsed.cartographyCompletedWorlds);
        }
        this._healPrerequisiteCores(true);
      }
    } catch (e) {
      console.warn('[ProgressionManager] Error cargando campaña:', e);
    }
    this.syncState(this.state);
  }

  /**
   * Reinicia íntegramente el progreso de campaña a estado inicial dormido.
   */
  resetCampaign() {
    this.hasSword = false;
    this.unlockedElements.clear();
    this.completedWorlds.clear();
    this.visitedWorlds = new Set(['cave_exit_intro']);
    this.karmaLevel = 0;
    this.karmaEvents.clear();
    this.resolvedLinks.clear();
    this.seenWorldReveals.clear();
    this.unlockedVows.clear();
    this.activeVowId = null;
    this.trialMedals = {};
    this.harmonizedObelisks = {};
    this.rememberedLocks = {};
    this.mapRumors = {};
    this.cartographyCompletedWorlds.clear();
    this.saveProgress();
    this.syncState(this.state);
  }
}

