import { Entity } from './Entity.js';
import { Enemy } from './Enemy.js';
import { CelSpriteAtlas } from '../render/CelSpriteAtlas.js';
import { getModernPropStrip } from '../render/InteriorSpriteAtlas.js';
import { SpriteSheetAnimator } from '../render/SpriteSheetAnimator.js';
import { formatControlPrompts } from '../utils/textFormatter.js';
import { SENTINEL_VOWS, getVowForWorld } from '../data/monumentVows.js';
import { getInteractableSpec } from '../data/InteractableStageRegistry.js';

/**
 * @module InteractableProp
 * @description Entidad arquitectónica e interactiva Data-Driven para el diseño de niveles
 * sistémicos (Kishōtenketsu, Espacio Compartido y Puertas Elementales).
 *
 * Soporta los siguientes tipos declarativos desde JSON:
 * - 'cave_mouth'       : Arco monumental de salida de la cueva con cristales violetas.
 * - 'cliff_rock'       : Peñasco sólido de cañón para esculpir rutas y miradores.
 * - 'crystal_rock'     : Peñasco con drusa de cristales luminosos de cueva.
 * - 'cracked_rock'     : Barricada mineral agrietada ('pared_falsa') rompible a espadazos o cinética.
 * - 'relic_pedestal'   : Pedestal ancestral que despierta el Núcleo Elemental en el Guantelete.
 * - 'burnable_vines'   : Zarzas espinosas gigantes ('debil_fuego') que bloquean el puente hasta quemarlas.
 * - 'sanctuary_altar'  : Monolito de Resonancia Sagrada (cura, armoniza elementos y abre Habilidades).
 * - 'horde_totem'      : Estela de Desafío Táctico para invocar las oleadas de prueba a voluntad.
 *
 * @author Be a Legend Team
 * @version 1.0.0
 */

const INK = '#0b101d';

export class InteractableProp extends Entity {
  /**
   * @param {Object} config
   * @param {string} config.propType - Tipo de prop interactivo o estructural
   * @param {number} config.x - Coordenada X en el mundo
   * @param {number} config.y - Coordenada Y en el mundo
   * @param {string} [config.id] - Identificador único para eventos del nivel
   * @param {string} [config.label] - Etiqueta descriptiva opcional
   * @param {string} [config.grantsElement] - Elemento que despierta ('Fuego', 'All', etc.)
   */
  constructor(config) {
    const normalizedType = InteractableProp._normalizePropType(config.propType);
    const dims = InteractableProp._getDimensions(normalizedType, config);
    super(config.x, config.y, dims.w, dims.h);

    this.propId = config.id || `${normalizedType}_${Math.round(config.x)}_${Math.round(config.y)}`;
    this.propType = normalizedType;
    this.label = config.label || '';
    this.grantsElement = config.grantsElement || 'Fuego';

    // Metadatos narrativos, enlaces lógicos, peligros ambientales y portales entre mundos
    this.biomeTint = config.biomeTint || 'forest';
    this.loreTitle = config.loreTitle || '';
    this.loreText = config.loreText || '';
    this.runeColor = config.runeColor || '#38bdf8';
    this.portalColor = config.portalColor || '#38bdf8';
    this.targetWorld = config.targetWorld || '';
    this.targetSpawnId = config.targetSpawnId || null;
    this.isVictoryPortal = Boolean(config.isVictoryPortal);
    this.worldLabel = config.worldLabel || 'Atlas de Mundos';
    this.essenceReward = Number(config.essenceReward || 0);
    this.sealedBy = Array.isArray(config.sealedBy) ? [...config.sealedBy] : [];
    this.sealedHint = config.sealedHint || '';
    this.grantsWeapon = config.grantsWeapon || null;
    this.grantsShield = config.grantsShield || null;
    this.hazardKind = config.hazardKind || 'magma_geyser';
    this.cycleTime = Math.max(1.5, Number(config.cycleTime) || 3.8);
    this.activeTime = Math.max(0.3, Number(config.activeTime) || 0.75);
    this.hazardRadius = Math.max(20, Number(config.hazardRadius) || 44);
    this.lightColor = config.lightColor || null;
    this._hazardTimer = Number(config.phaseOffset) || 0;
    this._hazardPhase = 'idle';
    this._hazardHitThisCycle = false;
    this._hazardDisableTimer = 0;
    this._hazardEnemyHitSet = new Set();
    this._addedLight = false;
    this._isPortalSealed = this.sealedBy.length > 0;
    this._echoActive = false;

    // Mecánicas de puzles de 2ª generación (elementos requeridos, temporizador, secuencia y fusión)
    this.requiredElement = config.requiredElement || null;
    this.requiredPhase = config.requiredPhase || null;
    this.sketchKind = config.sketchKind || 'sun_seal';
    this.linkTarget = config.linkTarget || null;
    this.directionsText = config.directionsText || '';
    this.bannerColor = config.bannerColor || '#B8734B';
    this.doorStyle = config.doorStyle || 'cave_entrance';
    this.targetInterior = config.targetInterior || '';
    this.returnToExterior = Boolean(config.returnToExterior);
    this.attachedToHouse = Boolean(config.attachedToHouse || this.doorStyle === 'house_threshold' || this.doorStyle === 'house_door');
    this.biome = config.biome || 'cave_exit_intro';
    this.caveId = config.caveId || '';
    this.unlocksChapter = config.unlocksChapter || '';
    this.isFloorProp = Boolean(
      normalizedType === 'woven_rug' ||
      normalizedType === 'solar_seal' ||
      (normalizedType === 'door_portal' && (this.doorStyle === 'exit_mat' || this.doorStyle === 'house_threshold' || this.doorStyle === 'house_door'))
    );
    this._chestOpenAnim = 0;
    this.heightScale = typeof config.heightScale === 'number' ? config.heightScale : 1.0;
    this._lanternLit = Boolean(config.isActivated || config.startLit);
    this.timedGroup = config.timedGroup || null;
    this.decaySec = Math.max(4, Number(config.decaySec) || 12);
    this._decayTimer = 0;
    this.sequenceGroup = config.sequenceGroup || null;
    this.sequenceOrder = Number(config.sequenceOrder) || 0;
    this.requiredSynergy = Boolean(config.requiredSynergy);

    // Metadatos para objetos de ambiente personalizados (Forja de Zonas)
    this.customKey = config.customKey || 'objeto_personalizado';
    this.devDescription = config.devDescription || '';
    this.textureUrl = config.textureUrl || '';
    this.isSolidProp = config.isSolid !== false;
    this.isInteractableProp = config.isInteractable !== false;
    this.tintColor = config.tintColor || '#a855f7';

    this.tags.push('prop');
    this.isConsumed = false;
    this.isActivated = Boolean(config.isActivated || config.startLit);
    this.isBurning = false;
    this.burnProgress = 0;
    this.flashTimer = 0;
    this.animClock = Math.random() * Math.PI * 2;
    this.playerNearby = false;

    this._configureCollisionAndTags();
  }

  /**
   * Serializa de forma compacta el estado persistente del prop al descargar su chunk
   * (zarzas quemadas, roca destruida, espada recogida, obelisco activado).
   * @returns {Object}
   */
  serializeChunkState() {
    return {
      isConsumed: Boolean(this.isConsumed),
      isActivated: Boolean(this.isActivated),
      isDead: Boolean(this.isDead),
      health: this.health,
      isBurning: Boolean(this.isBurning),
      burnProgress: this.burnProgress
    };
  }

  /**
   * Restaura el estado recordado del prop al recargar su chunk.
   * @param {Object} state
   */
  restoreChunkState(state) {
    if (!state) return;
    this.isConsumed = Boolean(state.isConsumed);
    this.isActivated = Boolean(state.isActivated);
    this.isDead = Boolean(state.isDead);
    this.isBurning = Boolean(state.isBurning);
    this.burnProgress = state.burnProgress || 0;
    if (typeof state.health === 'number') {
      this.health = state.health;
    }

    // Si el obstáculo ya fue destruido/consumido, garantizar que no vuelva a bloquear paso ni interacciones
    if (this.isConsumed || this.isDead) {
      if (
        this.propType === 'cracked_rock' ||
        this.propType === 'burnable_vines' ||
        this.propType === 'kinetic_barrier' ||
        this.propType === 'runic_gate'
      ) {
        this.isDead = true;
        this.active = false;
        this.tags = this.tags.filter((t) => t !== 'solid' && t !== 'destructible_prop' && t !== 'interactable');
      } else if (
        this.propType === 'starter_sword' ||
        this.propType === 'relic_pedestal' ||
        this.propType === 'broken_statue' ||
        this.propType === 'rusted_greatsword' ||
        this.propType === 'weapon_shrine'
      ) {
        this.tags = this.tags.filter((t) => t !== 'interactable');
      }
    }
  }

  /**
   * Normaliza alias históricos de `propType` usados en archivos JSON de niveles.
   * @private
   * @param {string} propType
   * @returns {string}
   */
  static _normalizePropType(propType) {
    if (propType === 'thorn_gate') return 'burnable_vines';
    if (propType === 'elemental_Switch_fire' || propType === 'elemental_switch_fire') {
      return 'runic_obelisk';
    }
    return propType;
  }

  /**
   * Retorna dimensiones canónicas por tipo de prop (o dimensiones explícitas para `custom_env_prop`).
   * @private
   * @param {string} propType
   * @param {Object|null} [config=null]
   * @returns {{ w: number, h: number }}
   */
  static _getDimensions(propType, config = null) {
    const normalizedType = InteractableProp._normalizePropType(propType);
    switch (normalizedType) {
      case 'cave_mouth': return { w: 192, h: 156 };
      case 'starter_sword': return { w: 48, h: 58 };
      case 'cliff_rock':
      case 'crystal_rock': return { w: 64, h: 60 };
      case 'cracked_rock': return { w: 64, h: 56 };
      case 'burnable_vines': return { w: 72, h: 96 };
      case 'relic_pedestal': return { w: 56, h: 68 };
      case 'sanctuary_altar': return { w: 76, h: 102 };
      case 'horde_totem': return { w: 56, h: 78 };
      case 'broken_statue': return { w: 64, h: 80 };
      case 'rusted_greatsword': return { w: 48, h: 56 };
      case 'runic_obelisk': return { w: 56, h: 88 };
      case 'watchtower': return { w: 64, h: 120 };
      case 'world_portal': return { w: 76, h: 76 };
      case 'elemental_brazier': return { w: 44, h: 52 };
      case 'root_totem': return { w: 48, h: 64 };
      case 'kinetic_barrier': return { w: 64, h: 60 };
      case 'kinetic_pillar': return { w: 48, h: 68 };
      case 'ether_pylon': return { w: 48, h: 76 };
      case 'runic_gate': return { w: 72, h: 68 };
      case 'weapon_shrine': return { w: 56, h: 68 };
      case 'hazard_vent': return { w: 56, h: 44 };
      case 'campfire_clock': return { w: 48, h: 48 };
      case 'solar_seal': return { w: 48, h: 56 };
      case 'ancient_mural': return { w: 56, h: 56 };
      case 'signpost': return { w: 40, h: 52 };
      case 'banner_pole': return { w: 36, h: 76 };
      case 'stone_lantern': return { w: 36, h: 64 };
      case 'water_fountain': return { w: 64, h: 64 };
      case 'treasure_chest': return { w: 48, h: 48 };
      case 'cave_stalactite': return { w: 32, h: 48 };
      case 'cave_stalagmite': return { w: 32, h: 40 };
      case 'cave_brazier': return { w: 36, h: 44 };
      case 'push_block': return { w: 40, h: 40 };
      case 'breakable_crate': return { w: 36, h: 36 };
      case 'restoration_site': return { w: 48, h: 56 };
      case 'dungeon_seal_altar': return { w: 64, h: 72 };
      case 'wooden_table': return { w: 64, h: 48 };
      case 'bookshelf': return { w: 64, h: 56 };
      case 'cozy_bed': return { w: 56, h: 72 };
      case 'hearth_fireplace': return { w: 72, h: 64 };
      case 'forge_anvil_station': return { w: 72, h: 56 };
      case 'woven_rug': return { w: 96, h: 64 };
      case 'weapon_rack': return { w: 56, h: 56 };
      case 'quench_trough': return { w: 44, h: 28 };
      case 'alchemy_alembic': return { w: 42, h: 42 };
      case 'herb_drying_rack': return { w: 44, h: 38 };
      case 'elixir_shelf': return { w: 48, h: 38 };
      case 'mortar_station': return { w: 32, h: 28 };
      case 'inn_hearth_pot': return { w: 56, h: 42 };
      case 'rumor_board': return { w: 48, h: 36 };
      case 'inn_counter': return { w: 72, h: 32 };
      case 'cartography_table': return { w: 56, h: 36 };
      case 'monument_rubbing_desk': return { w: 44, h: 32 };
      case 'astrolabe_stand': return { w: 36, h: 44 };
      case 'mineral_vein': return { w: 36, h: 34 };
      case 'wall_sconce': return { w: 20, h: 28 };
      case 'wall_window': return { w: 64, h: 36 };
      case 'floor_skylight': return { w: 64, h: 48 };
      case 'stairs_portal': return { w: 48, h: 44 };
      case 'reading_lectern': return { w: 36, h: 36 };
      case 'tall_bookshelf': return { w: 48, h: 54 };
      case 'interior_balustrade': return { w: 32, h: 20 };
      case 'interior_arch': return { w: 64, h: 40 };
      case 'door_portal': {
        const st = config?.doorStyle || 'cave_entrance';
        return st === 'cave_entrance' ? { w: 80, h: 68 } : { w: 56, h: 56 };
      }
      case 'custom_env_prop':
        return {
          w: Math.max(16, Math.min(384, Number(config?.width) || 64)),
          h: Math.max(16, Math.min(384, Number(config?.height) || 64))
        };
      default: return { w: 48, h: 48 };
    }
  }

  /**
   * Configura hitboxes precisas en la base para Y-Sorting perfecto y etiquetas de combate/interacción.
   * @private
   */
  _configureCollisionAndTags() {
    switch (this.propType) {
      case 'cave_mouth':
        // El arco central queda libre para caminar saliendo de la cueva; colisiona en la roca superior
        this.tags.push('solid');
        this.hitbox = { offsetX: 16, offsetY: 22, width: 160, height: 62 };
        break;

      case 'starter_sword':
        this.tags.push('interactable');
        this.hitbox = { offsetX: 10, offsetY: 34, width: 28, height: 18 };
        break;

      case 'cliff_rock':
      case 'crystal_rock':
        this.tags.push('solid');
        this.hitbox = { offsetX: 8, offsetY: 22, width: 48, height: 30 };
        break;

      case 'cracked_rock':
        this.tags.push('solid');
        this.tags.push('destructible_prop');
        this.tags.push('pared_falsa');
        this.health = 32;
        this.max_health = 32;
        this.hitbox = { offsetX: 6, offsetY: 16, width: 52, height: 34 };
        break;

      case 'burnable_vines':
        this.tags.push('solid');
        this.tags.push('destructible_prop');
        this.tags.push('debil_fuego');
        this.tags.push('flammable');
        this.health = 25;
        this.max_health = 25;
        this.hitbox = { offsetX: 8, offsetY: 10, width: 56, height: 78 };
        break;

      case 'relic_pedestal':
        this.tags.push('solid');
        this.tags.push('interactable');
        this.hitbox = { offsetX: 10, offsetY: 38, width: 36, height: 24 };
        break;

      case 'sanctuary_altar':
        this.tags.push('solid');
        this.tags.push('interactable');
        this.hitbox = { offsetX: 12, offsetY: 62, width: 52, height: 32 };
        break;

      case 'horde_totem':
        this.tags.push('solid');
        this.tags.push('interactable');
        this.hitbox = { offsetX: 10, offsetY: 46, width: 36, height: 24 };
        break;

      case 'broken_statue':
        this.tags.push('solid');
        this.tags.push('interactable');
        this.tags.push('lore_prop');
        this.hitbox = { offsetX: 12, offsetY: 50, width: 40, height: 24 };
        break;

      case 'rusted_greatsword':
        this.tags.push('solid');
        this.tags.push('interactable');
        this.tags.push('lore_prop');
        this.hitbox = { offsetX: 10, offsetY: 34, width: 28, height: 16 };
        break;

      case 'runic_obelisk':
        this.tags.push('solid');
        this.tags.push('interactable');
        this.tags.push('destructible_prop');
        this.tags.push('runic_resonator');
        this.hitbox = { offsetX: 12, offsetY: 60, width: 32, height: 22 };
        break;

      case 'watchtower':
        this.tags.push('solid');
        this.tags.push('interactable');
        this.tags.push('watchtower');
        this.hitbox = { offsetX: 10, offsetY: 82, width: 44, height: 32 };
        break;

      case 'world_portal':
        this.tags.push('interactable');
        this.tags.push('world_portal');
        this.hitbox = { offsetX: 18, offsetY: 28, width: 40, height: 26 };
        break;

      case 'elemental_brazier':
        this.tags.push('solid');
        this.tags.push('destructible_prop');
        this.tags.push('flammable');
        this.hitbox = { offsetX: 8, offsetY: 22, width: 28, height: 24 };
        break;

      case 'root_totem':
        this.tags.push('solid');
        this.tags.push('destructible_prop');
        this.tags.push('interactable');
        this.tags.push('rootable');
        this.hitbox = { offsetX: 10, offsetY: 36, width: 28, height: 22 };
        break;

      case 'kinetic_barrier':
        this.tags.push('solid');
        this.tags.push('destructible_prop');
        this.tags.push('pared_falsa');
        this.tags.push('breakable');
        this.health = 40;
        this.max_health = 40;
        this.hitbox = { offsetX: 4, offsetY: 8, width: 56, height: 50 };
        break;

      case 'kinetic_pillar':
        this.tags.push('solid');
        this.tags.push('destructible_prop');
        this.tags.push('interactable');
        this.tags.push('breakable');
        this.tags.push('metallic');
        this.hitbox = { offsetX: 10, offsetY: 38, width: 28, height: 24 };
        break;

      case 'ether_pylon':
        this.tags.push('solid');
        this.tags.push('destructible_prop');
        this.tags.push('interactable');
        this.tags.push('metallic');
        this.tags.push('light_reflective');
        this.hitbox = { offsetX: 10, offsetY: 46, width: 28, height: 24 };
        break;

      case 'runic_gate':
        this.tags.push('solid');
        this.tags.push('destructible_prop');
        this.tags.push('interactable');
        this.hitbox = { offsetX: 6, offsetY: 10, width: 60, height: 54 };
        break;

      case 'weapon_shrine':
        this.tags.push('solid');
        this.tags.push('interactable');
        this.hitbox = { offsetX: 10, offsetY: 38, width: 36, height: 24 };
        break;

      case 'quench_trough':
      case 'alchemy_alembic':
      case 'herb_drying_rack':
      case 'elixir_shelf':
      case 'mortar_station':
      case 'inn_hearth_pot':
      case 'rumor_board':
      case 'inn_counter':
      case 'cartography_table':
      case 'monument_rubbing_desk':
      case 'astrolabe_stand':
      case 'mineral_vein':
      case 'reading_lectern':
      case 'tall_bookshelf':
      case 'interior_balustrade':
        this.tags.push('solid');
        this.tags.push('interactable');
        this.hitbox = { offsetX: 4, offsetY: Math.max(6, this.height - 20), width: Math.max(18, this.width - 8), height: Math.min(18, this.height - 4) };
        break;

      case 'wall_sconce':
      case 'wall_window':
      case 'floor_skylight':
      case 'stairs_portal':
      case 'interior_arch':
        this.tags.push('interactable');
        this.isFloorProp = (this.propType === 'floor_skylight' || this.propType === 'stairs_portal');
        this.hitbox = { offsetX: 4, offsetY: 4, width: Math.max(12, this.width - 8), height: Math.max(12, this.height - 8) };
        break;

      case 'hazard_vent':
        this.tags.push('hazard_vent');
        this.tags.push('destructible_prop');
        this.hitbox = { offsetX: 8, offsetY: 12, width: 40, height: 26 };
        break;

      case 'campfire_clock':
        this.tags.push('solid');
        this.tags.push('interactable');
        this.tags.push('campfire_clock');
        this.tags.push('flammable');
        this.hitbox = { offsetX: 8, offsetY: 22, width: 32, height: 20 };
        break;

      case 'signpost':
        this.tags.push('solid');
        this.tags.push('interactable');
        this.tags.push('signpost');
        this.hitbox = { offsetX: 12, offsetY: 36, width: 16, height: 14 };
        break;

      case 'banner_pole':
        this.tags.push('solid');
        this.hitbox = { offsetX: 11, offsetY: 58, width: 14, height: 14 };
        break;

      case 'stone_lantern':
        this.tags.push('solid');
        this.tags.push('stone_lantern');
        this.hitbox = { offsetX: 10, offsetY: 46, width: 16, height: 14 };
        break;

      case 'water_fountain':
        this.tags.push('solid');
        this.tags.push('interactable');
        this.hitbox = { offsetX: 6, offsetY: 22, width: 52, height: 32 };
        break;

      case 'treasure_chest':
        this.tags.push('solid');
        this.tags.push('interactable');
        this.tags.push('treasure_chest');
        this.hitbox = { offsetX: 6, offsetY: 20, width: 36, height: 22 };
        this._chestAnimator = new SpriteSheetAnimator({
          frameWidth: 48,
          frameHeight: 48,
          durationsMs: [60, 75, 100, 140, 120],
          mode: 'once'
        });
        this._chestAnimator.setFrame(0);
        break;

      case 'cave_stalactite':
        // Estalactita colgando de muros norte (no bloquea el tránsito en el suelo)
        this.tags.push('cave_prop');
        this.hitbox = { offsetX: 8, offsetY: 6, width: 16, height: 16 };
        break;

      case 'cave_stalagmite':
        this.tags.push('solid');
        this.tags.push('cave_prop');
        this.hitbox = { offsetX: 6, offsetY: 22, width: 20, height: 14 };
        break;

      case 'cave_brazier':
        this.tags.push('solid');
        this.tags.push('interactable');
        this.tags.push('destructible_prop');
        this.tags.push('cave_brazier');
        this.hitbox = { offsetX: 6, offsetY: 22, width: 24, height: 18 };
        break;

      case 'push_block':
        this.tags.push('solid');
        this.tags.push('destructible_prop');
        this.tags.push('push_block');
        this.hitbox = { offsetX: 4, offsetY: 10, width: 32, height: 26 };
        this._pushVx = 0;
        this._pushVy = 0;
        break;

      case 'breakable_crate':
        this.tags.push('solid');
        this.tags.push('destructible_prop');
        this.tags.push('breakable_crate');
        this.hitbox = { offsetX: 5, offsetY: 12, width: 26, height: 20 };
        break;

      case 'restoration_site':
        this.tags.push('solid');
        this.tags.push('interactable');
        this.tags.push('restoration_site');
        this.hitbox = { offsetX: 8, offsetY: 28, width: 32, height: 22 };
        break;

      case 'door_portal':
        this.tags.push('interactable');
        this.tags.push('door_portal');
        this.hitbox = { offsetX: 10, offsetY: 28, width: 36, height: 24 };
        break;

      case 'solar_seal':
        this.tags.push('solid');
        this.tags.push('interactable');
        this.tags.push('destructible_prop');
        this.tags.push('light_reflective');
        this.hitbox = { offsetX: 8, offsetY: 32, width: 32, height: 20 };
        break;

      case 'ancient_mural':
        this.tags.push('solid');
        this.tags.push('interactable');
        this.tags.push('lore_prop');
        this.hitbox = { offsetX: 8, offsetY: 36, width: 40, height: 18 };
        break;

      case 'dungeon_seal_altar':
        this.tags.push('solid');
        this.tags.push('interactable');
        this.hitbox = { offsetX: 10, offsetY: 42, width: 44, height: 26 };
        break;

      case 'wooden_table':
        this.tags.push('solid');
        this.hitbox = { offsetX: 6, offsetY: 22, width: 52, height: 22 };
        break;

      case 'bookshelf':
        this.tags.push('solid');
        this.tags.push('interactable');
        this.hitbox = { offsetX: 6, offsetY: 26, width: 52, height: 26 };
        break;

      case 'cozy_bed':
        this.tags.push('solid');
        this.tags.push('interactable');
        this.hitbox = { offsetX: 6, offsetY: 28, width: 44, height: 38 };
        break;

      case 'hearth_fireplace':
        this.tags.push('solid');
        this.hitbox = { offsetX: 8, offsetY: 30, width: 56, height: 30 };
        break;

      case 'forge_anvil_station':
        this.tags.push('solid');
        this.tags.push('interactable');
        this.hitbox = { offsetX: 8, offsetY: 24, width: 56, height: 28 };
        break;

      case 'woven_rug':
        this.hitbox = { offsetX: 0, offsetY: 0, width: 96, height: 64 };
        break;

      case 'weapon_rack':
        this.tags.push('solid');
        this.hitbox = { offsetX: 8, offsetY: 26, width: 40, height: 24 };
        break;

      case 'custom_env_prop':
        if (this.isSolidProp) this.tags.push('solid');
        if (this.isInteractableProp) {
          this.tags.push('interactable');
          this.tags.push('custom_env_prop');
        }
        this.hitbox = {
          offsetX: Math.round(this.width * 0.12),
          offsetY: Math.round(this.height * 0.55),
          width: Math.max(12, Math.round(this.width * 0.76)),
          height: Math.max(10, Math.round(this.height * 0.38))
        };
        break;
    }

    this._hitboxCache.width = this.hitbox.width;
    this._hitboxCache.height = this.hitbox.height;
  }

  /**
   * Actualización por fotograma: evalúa proximidad del jugador para mostrar prompt contextual
   * y procesa animaciones de incineración en puertas vegetales.
   * @param {Object} context
   */
  update(context) {
    if (this.isDead) return;
    const dt = (context && context.deltaTime) ? context.deltaTime : 0.016;
    this.animClock += dt * 3.2;

    if (this.flashTimer > 0) {
      this.flashTimer = Math.max(0, this.flashTimer - dt);
    }
    if (this._chestOpenAnim > 0) {
      this._chestOpenAnim = Math.max(0, this._chestOpenAnim - dt * 1.4);
    }
    if (this._chestAnimator) {
      if ((this.isConsumed || this.isActivated) && !this._chestAnimator.playing && this._chestAnimator.frameIndex === 0) {
        this._chestAnimator.setFrame(4);
      }
      const reached = this._chestAnimator.update(dt);
      if (reached === 2 && this._pendingChestBurst && context?.essenceOrbSystem) {
        const b = this._pendingChestBurst;
        this._pendingChestBurst = null;
        context.essenceOrbSystem.spawnBurst(this.pos.x + 24, this.pos.y + 22, b.amount, {
          sourceLabel: b.label,
          spreadSpeed: 88
        });
      }
    }

    // Braseros subterráneos de cueva: se encienden al pasar con la Antorcha y guardan estado persistente
    if (this.propType === 'cave_brazier') {
      const worldId = context?.state ? context.state.get('current_world') : null;
      if (!this.isActivated && worldId && context?.worldMemoryStore?.getWorldFlag(worldId, `brazier_${this.propId}`)) {
        this.isActivated = true;
      }
      if (!this.isActivated && context?.player?.torchLit) {
        const dx = (context.player.pos.x + context.player.width * 0.5) - (this.pos.x + this.width * 0.5);
        const dy = (context.player.pos.y + context.player.height * 0.5) - (this.pos.y + this.height * 0.5);
        if (dx * dx + dy * dy <= 52 * 52) {
          this.isActivated = true;
          if (worldId && context?.worldMemoryStore) context.worldMemoryStore.setWorldFlag(worldId, `brazier_${this.propId}`, true);
          if (context?.audioManager?.playHeal) context.audioManager.playHeal();
          if (context?.vfxRenderer) context.vfxRenderer.spawnImpact('fire_burst', this.pos.x + 18, this.pos.y + 14, { radius: 28, duration: 0.32 });
        }
      }
      if (this.isActivated && context?.lightManager && !this._lightRef) {
        this._lightRef = context.lightManager.addLight({
          x: this.pos.x + 18,
          y: this.pos.y + 14,
          radius: 148,
          color: '#E06D3B',
          intensity: 0.85,
          flickerSpeed: 2.8
        });
      }
      return;
    }

    // Bloque rúnico empujable con fricción dependiente de superficie y snap suave a loseta 32px
    if (this.propType === 'push_block' && (Math.abs(this._pushVx || 0) > 1 || Math.abs(this._pushVy || 0) > 1)) {
      const drag = Math.exp(-7.5 * dt);
      const nextX = this.pos.x + this._pushVx * dt;
      const nextY = this.pos.y + this._pushVy * dt;
      if (context?.physicsSystem && typeof context.physicsSystem.moveWithCollisions === 'function') {
        const res = context.physicsSystem.moveWithCollisions(this, nextX, nextY);
        this.pos.set(res.x, res.y);
      } else {
        this.pos.set(nextX, nextY);
      }
      this._pushVx *= drag;
      this._pushVy *= drag;
      if (Math.hypot(this._pushVx, this._pushVy) < 12) {
        this._pushVx = 0;
        this._pushVy = 0;
        // Auto-centrado limpio a múltiplos de 16 px al asentarse
        this.pos.x = Math.round(this.pos.x / 16) * 16;
        this.pos.y = Math.round(this.pos.y / 16) * 16;
      }
    }

    // Encendido automático de faroles de piedra con luz radial real en LightManager (cero cuadrado fillRect)
    if (this.propType === 'stone_lantern') {
      const pi = context?.worldClock && typeof context.worldClock.getPhaseInfo === 'function'
        ? context.worldClock.getPhaseInfo()
        : null;
      const shouldLit = Boolean(this.isActivated || (pi && (pi.lanternsLit || pi.isNight || pi.isDusk || pi.isForge || pi.isEclipse)));
      this._lanternLit = shouldLit;
      if (context && context.lightManager) {
        if (shouldLit && !this._lightRef) {
          this._lightRef = context.lightManager.addLight({
            x: this.pos.x + this.width * 0.5,
            y: this.pos.y + 20,
            radius: 108,
            color: '#E6B86A',
            intensity: 0.62,
            flickerSpeed: 2.1
          });
        } else if (!shouldLit && this._lightRef) {
          context.lightManager.removeLight(this._lightRef);
          this._lightRef = null;
        }
      }
      return;
    }

    // Luz radial cálida real para cada Fogata de Campamento (elimina el cuadrado marrón bugeado)
    if (this.propType === 'campfire_clock' && context && context.lightManager && !this._lightRef) {
      this._lightRef = context.lightManager.addLight({
        x: this.pos.x + this.width * 0.5,
        y: this.pos.y + 22,
        radius: 158,
        color: '#E06D3B',
        intensity: 0.82,
        flickerSpeed: 3.1
      });
    }

    // Sincronizar compuertas o portales sellados con ProgressionManager
    if (this.sealedBy.length > 0 && context && context.progressionManager) {
      const worldId = context.state ? context.state.get('current_world') : null;
      if (worldId) {
        const unlocked = context.progressionManager.areRequirementsMet(worldId, this.sealedBy);
        if (this.propType === 'runic_gate' && unlocked) {
          this.onSealBroken(context);
          return;
        }
        if (this.propType === 'world_portal') {
          const coreReady = typeof context.progressionManager.hasUnlockedWorldCore === 'function'
            ? context.progressionManager.hasUnlockedWorldCore(worldId)
            : true;
          this._isPortalSealed = !(unlocked && coreReady);
          if (unlocked && coreReady) this.isActivated = true;
        }
      }
    }

    // Temporizador de puzles de 2ª generación (`timedGroup`): se apaga si expira antes de resolver todo el grupo
    if (this.timedGroup && this.isActivated && this._decayTimer > 0) {
      const worldId = context && context.state ? context.state.get('current_world') : null;
      const isSolved = worldId && context?.progressionManager?.resolvedLinks?.has(`${worldId}:${this.timedGroup}_solved`);
      if (!isSolved) {
        this._decayTimer -= dt;
        if (this._decayTimer <= 0) {
          this._decayTimer = 0;
          this.isActivated = false;
          if (worldId && context?.progressionManager?.resolvedLinks) {
            context.progressionManager.resolvedLinks.delete(`${worldId}:${this.propId}`);
          }
          if (context && context.audioManager) context.audioManager.playHitImpact('resisted');
        }
      }
    }

    // Respiraderos ambientales peligrosos 2.0 (Bidireccionales: afectan enemigos y reaccionan a elementos)
    if (this.propType === 'hazard_vent') {
      if (this._hazardDisableTimer > 0) {
        this._hazardDisableTimer = Math.max(0, this._hazardDisableTimer - dt);
        this._hazardPhase = 'idle';
        this._hazardHitThisCycle = false;
        this._hazardEnemyHitSet.clear();
        return;
      }
      const player = context && context.player;
      const activeVow = context?.progressionManager?.getActiveVow ? context.progressionManager.getActiveVow() : null;
      const cx = this.pos.x + this.width * 0.5;
      const cy = this.pos.y + this.height * 0.5;
      const radiusSq = this.hazardRadius * this.hazardRadius;

      if (this.hazardKind === 'spore_pool') {
        if (player && !player.isDead && !player.isDashing && !player.lowProfile && !activeVow?.effects?.sporeImmune) {
          const px = player.pos.x + player.width * 0.5;
          const py = player.pos.y + player.height * 0.5;
          if ((px - cx) * (px - cx) + (py - cy) * (py - cy) <= radiusSq) {
            player.applyEffect('enredado_espinas', 0.45);
            player.stamina = Math.max(0, (player.stamina || 0) - 14 * dt);
            if (context.vfxRenderer && Math.random() < 0.22) {
              context.vfxRenderer.addParticle({
                x: px, y: py + 6, vx: (Math.random() - 0.5) * 16, vy: -18, color: '#2dd4bf', size: 3, life: 0.35
              });
            }
          }
        }
        // También ralentiza ligeramente enemigos que caminan sobre el charco cuando Santi está cerca
        if (player && context.entityManager && ((player.pos.x - cx) ** 2 + (player.pos.y - cy) ** 2) <= 360 * 360) {
          const enemies = context.entityManager.getByTag('enemy');
          for (let i = 0; i < enemies.length; i++) {
            const en = enemies[i];
            if (!en || en.isDead || en.isBoss) continue;
            const ex = en.pos.x + en.width * 0.5;
            const ey = en.pos.y + en.height * 0.5;
            if ((ex - cx) * (ex - cx) + (ey - cy) * (ey - cy) <= radiusSq) {
              en.applyEffect('enredado_espinas', 0.35);
            }
          }
        }
      } else {
        this._hazardTimer = (this._hazardTimer + dt) % this.cycleTime;
        const activeStart = Math.max(0.5, this.cycleTime - this.activeTime);
        const telegraphStart = Math.max(0, activeStart - 0.95);
        const prevPhase = this._hazardPhase;
        if (this._hazardTimer >= activeStart) {
          this._hazardPhase = 'active';
          if (prevPhase !== 'active') {
            this._hazardHitThisCycle = false;
            this._hazardEnemyHitSet.clear();
            if (context && context.audioManager && typeof context.audioManager.playHazardErupt === 'function') {
              context.audioManager.playHazardErupt(this.hazardKind);
            }
            if (context && context.vfxRenderer) {
              context.vfxRenderer.spawnImpact(
                this.hazardKind === 'storm_coil' ? 'ether_arc' : 'fire_burst',
                cx,
                cy,
                { radius: this.hazardRadius, duration: 0.42 }
              );
            }
          }
          if (!this._hazardHitThisCycle && player && !player.isDead && !player.hasTag('iframe') && !player.isDashing) {
            const canLowEvade = this.hazardKind === 'storm_coil' && player.lowProfile;
            if (!canLowEvade) {
              const px = player.pos.x + player.width * 0.5;
              const py = player.pos.y + player.height * 0.5;
              if ((px - cx) * (px - cx) + (py - cy) * (py - cy) <= radiusSq) {
                this._hazardHitThisCycle = true;
                // Voto del Crisol mitiga el daño térmico dejando un escudo protector en 40% de los casos
                const resistThermal = this.hazardKind === 'magma_geyser' && activeVow?.effects?.hazardDamageMult && (Math.random() < 0.4);
                if (!resistThermal && typeof player.takeDamage === 'function') {
                  player.takeDamage(1, { heartDamage: 1, hitbox: { x: cx - 16, y: cy - 16, width: 32, height: 32 } }, context);
                } else if (resistThermal && context?.uiManager) {
                  context.uiManager.spawnDamageNumber(px, py - 10, 'VOTO CRISOL', '#E06D3B');
                }
              }
            }
          }
          // Peligro bidireccional: daña enemigos empujados dentro de la erupción cuando Santi está cerca
          if (player && context && context.entityManager && ((player.pos.x - cx) ** 2 + (player.pos.y - cy) ** 2) <= 440 * 440) {
            const enemies = context.entityManager.getByTag('enemy');
            const isCoil = this.hazardKind === 'storm_coil';
            for (let i = 0; i < enemies.length; i++) {
              const en = enemies[i];
              if (!en || en.isDead || this._hazardEnemyHitSet.has(en)) continue;
              const ex = en.pos.x + en.width * 0.5;
              const ey = en.pos.y + en.height * 0.5;
              if ((ex - cx) * (ex - cx) + (ey - cy) * (ey - cy) <= radiusSq) {
                this._hazardEnemyHitSet.add(en);
                en.applyEffect(isCoil ? 'sobrecarga_eter' : 'quemadura_ignea', 2.8);
                if (typeof en.takeDamage === 'function') {
                  en.takeDamage(18, { element: isCoil ? 'eter' : 'fuego', isFriendlySynergy: true }, context, false);
                }
              }
            }
          }
        } else if (this._hazardTimer >= telegraphStart) {
          this._hazardPhase = 'telegraph';
        } else {
          this._hazardPhase = 'idle';
          this._hazardHitThisCycle = false;
          this._hazardEnemyHitSet.clear();
        }
      }
      return;
    }

    // Proceso de combustión cuando las Zarzas Gigantes reciben Fuego
    if (this.isBurning) {
      this.burnProgress += dt * 1.35;
      if (context && context.vfxRenderer && Math.random() < 0.45) {
        context.vfxRenderer.addParticle({
          x: this.pos.x + 12 + Math.random() * (this.width - 24),
          y: this.pos.y + 16 + Math.random() * (this.height - 28),
          vx: (Math.random() - 0.5) * 28,
          vy: -35 - Math.random() * 35,
          color: Math.random() > 0.4 ? '#fb923c' : '#fef08a',
          size: 4.5,
          life: 0.42
        });
      }
      if (this.burnProgress >= 1.0) {
        this._destroyObstacle(context, '¡Zarzas incineradas! El puente hacia el Claro del Santuario está libre.', 0);
      }
      return;
    }

    // Detectar cercanía del jugador para mostrar indicador contextual [E]
    const player = context && context.player;
    if (player && this.hasTag('interactable')) {
      const px = player.pos.x + player.width / 2;
      const py = player.pos.y + player.height / 2;
      const cx = this.pos.x + this.width / 2;
      const cy = this.pos.y + this.height / 2;
      const baseCy = this.hitbox
        ? this.pos.y + this.hitbox.offsetY + this.hitbox.height * 0.5
        : cy;
      const distCenterSq = (px - cx) * (px - cx) + (py - cy) * (py - cy);
      const distBaseSq = (px - cx) * (px - cx) + (py - baseCy) * (py - baseCy);
      const distSq = Math.min(distCenterSq, distBaseSq);
      this.playerNearby = distSq <= 68 * 68;

      // Auto-despertar inmediato cuando el jugador se acerca o toca la Espada del Alba o cualquier Pedestal Elemental
      if (this.propType === 'starter_sword' && !this.isConsumed && distSq <= 38 * 38) {
        const msg = this.interact(context.state, context);
        if (msg && context.state) {
          context.state.set('active_dialogue', {
            speaker: 'ESPADA DEL ALBA',
            text: msg,
            timer: 4.4
          });
        }
      }
      if (this.propType === 'relic_pedestal' && !this.isConsumed && distSq <= 60 * 60) {
        const msg = this.interact(context.state, context);
        if (msg && context.state) {
          context.state.set('active_dialogue', {
            speaker: (this.label || 'PEDESTAL DE LA RELIQUIA').toUpperCase(),
            text: msg,
            timer: 4.4
          });
        }
      }
    } else {
      this.playerNearby = false;
    }
  }

  /**
   * Gestiona impactos de armas o magias del jugador sobre obstáculos ambientales.
   * @param {number} amount
   * @param {Object} attack
   * @param {Object} context
   */
  takeEnvironmentalHit(amount, attack, context) {
    if (this.isDead || this.isBurning) return;

    const attackElem = (attack && attack.element) ? attack.element : 'physical';

    // Reacción Fuego -> Brasero subterráneo de cueva (se enciende a distancia de forma persistente)
    if (this.propType === 'cave_brazier') {
      if (!this.isActivated && attackElem === 'fuego') {
        this.isActivated = true;
        const wId = context?.state?.get('current_world');
        if (wId && context?.worldMemoryStore) context.worldMemoryStore.setWorldFlag(wId, `brazier_${this.propId}`, true);
        if (context?.audioManager?.playHeal) context.audioManager.playHeal();
        if (context?.vfxRenderer) context.vfxRenderer.spawnImpact('fire_burst', this.pos.x + 18, this.pos.y + 14, { radius: 34, duration: 0.36 });
      }
      return;
    }

    // Bloque rúnico empujable (Cinética o tajo pesado aplica impulso direccional con fricción)
    if (this.propType === 'push_block') {
      const ox = attack?.originX ?? (context?.player ? context.player.pos.x + 16 : this.pos.x);
      const oy = attack?.originY ?? (context?.player ? context.player.pos.y + 16 : this.pos.y);
      const dx = (this.pos.x + this.width * 0.5) - ox;
      const dy = (this.pos.y + this.height * 0.5) - oy;
      const imp = attackElem === 'kinetic' ? 320 : 185;
      if (Math.abs(dx) >= Math.abs(dy)) {
        this._pushVx = Math.sign(dx || 1) * imp;
        this._pushVy = 0;
      } else {
        this._pushVx = 0;
        this._pushVy = Math.sign(dy || 1) * imp;
      }
      if (context?.audioManager?.playHitImpact) context.audioManager.playHitImpact('resisted', 'stone');
      if (context?.vfxRenderer) context.vfxRenderer.spawnImpact('dash_dust', this.pos.x + 20, this.pos.y + 34, { radius: 22, duration: 0.28 });
      return;
    }

    // Caja / barril rompible: suelta curación o energía táctica (0 Esencia gratuita para evitar inflación)
    if (this.propType === 'breakable_crate') {
      this.isConsumed = true;
      this.isDead = true;
      const pl = context?.player;
      if (pl && pl.health < pl.max_health) {
        if (typeof pl.heal === 'function') pl.heal(1);
        else pl.health = Math.min(pl.max_health, pl.health + 1);
        context?.uiManager?.pushRewardFeed?.({ id: 'crate_heal', label: 'Provisiones halladas', text: '+1 Vida', accent: '#34D399' });
      } else if (pl) {
        pl.energy = Math.min(pl.max_energy || 100, (pl.energy || 0) + 25);
        context?.uiManager?.pushRewardFeed?.({ id: 'crate_energy', label: 'Frasco de Ánimo', text: '+25% Energía', accent: '#38BDF8' });
      }
      if (context?.audioManager?.playHitImpact) context.audioManager.playHitImpact('wood');
      if (context?.vfxRenderer) context.vfxRenderer.spawnImpact('dash_dust', this.pos.x + 18, this.pos.y + 18, { radius: 26, duration: 0.3 });
      return;
    }

    // Caso 0: Peligros Ambientales Interactivos (`hazard_vent` 2.0) — reacciones elementales del jugador
    if (this.propType === 'hazard_vent') {
      const hcx = this.pos.x + this.width * 0.5;
      const hcy = this.pos.y + this.height * 0.5;
      if (this._hazardDisableTimer <= 0 && !attack?.isFriendlySynergy) {
        if (this.hazardKind === 'spore_pool' && attackElem === 'fuego') {
          this._hazardDisableTimer = 8.0;
          if (context?.audioManager) context.audioManager.playExplosion();
          if (context?.vfxRenderer) context.vfxRenderer.spawnImpact('fire_burst', hcx, hcy, { radius: 64, duration: 0.42 });
          if (context?.combatManager) {
            context.combatManager.addAttack({
              owner: attack.owner || context.player,
              isFriendlySynergy: true,
              type: 'synergy',
              element: 'fuego',
              damage: 34,
              duration: 0.16,
              isSweep: true,
              originX: hcx,
              originY: hcy,
              hitEntities: new Set(),
              hitbox: { x: hcx - 64, y: hcy - 64, width: 128, height: 128 }
            });
          }
        } else if (this.hazardKind === 'magma_geyser' && (attackElem === 'plantas' || attackElem === 'kinetic')) {
          this._hazardDisableTimer = 6.0;
          if (context?.audioManager) context.audioManager.playHitImpact('resisted', 'stone');
          if (context?.vfxRenderer) context.vfxRenderer.spawnImpact('dash_dust', hcx, hcy, { radius: 36, duration: 0.35 });
        } else if (this.hazardKind === 'storm_coil' && (attackElem === 'eter' || attackElem === 'astral')) {
          this._hazardDisableTimer = 6.0;
          if (context?.audioManager) context.audioManager.playAbility('eter', false);
          if (context?.vfxRenderer) context.vfxRenderer.spawnImpact('ether_arc', hcx, hcy, { radius: 74, duration: 0.38 });
          if (context?.combatManager) {
            context.combatManager.addAttack({
              owner: attack.owner || context.player,
              isFriendlySynergy: true,
              type: 'synergy',
              element: 'eter',
              damage: 30,
              duration: 0.16,
              isSweep: true,
              originX: hcx,
              originY: hcy,
              applyEffect: { tag: 'sobrecarga_eter', duration: 3.5 },
              hitEntities: new Set(),
              hitbox: { x: hcx - 72, y: hcy - 72, width: 144, height: 144 }
            });
          }
        }
      }
      return;
    }

    // Caso 0.6: Sello Solar (`solar_seal`) — se activa por fase del día o golpe elemental afín
    if (this.propType === 'solar_seal') {
      if (this.isActivated || attack?.isFriendlySynergy || attackElem === 'physical') return;
      const req = String(this.requiredElement || '').toLowerCase();
      const matches = !req || attackElem === req ||
        (req.includes('fuego') && attackElem === 'fuego') ||
        (req.includes('raí') && attackElem === 'plantas') ||
        (req.includes('embest') && attackElem === 'kinetic') ||
        (req.includes('éter') && attackElem === 'eter');
      if (matches) {
        const msg = this._activateSolarSeal(context?.state || null, context);
        if (msg && context?.state) {
          context.state.set('active_dialogue', { speaker: (this.label || 'SELLO SOLAR').toUpperCase(), text: msg, timer: 4.0 });
        }
      }
      return;
    }

    // Caso 0.5: Obelisco Rúnico (`runic_obelisk`) — puede armonizarse golpeándolo con su elemento
    if (this.propType === 'runic_obelisk') {
      if (attack?.isFriendlySynergy || attackElem === 'physical') return;
      const req = (this.requiredElement || '').toLowerCase();
      const matches = !req || attackElem === req ||
        (req.includes('raí') && attackElem === 'plantas') ||
        (req.includes('embest') && attackElem === 'kinetic') ||
        (req.includes('éter') && attackElem === 'eter');
      if (matches && !this.isConsumed) {
        const msg = this._harmonizeObelisk(context?.state, context);
        if (msg && context?.state) {
          context.state.set('active_dialogue', { speaker: (this.label || 'OBELISCO RÚNICO').toUpperCase(), text: msg, timer: 4.2 });
        }
      }
      return;
    }

    // Caso 1: Zarzas Gigantes ('debil_fuego') — exigen usar el Núcleo de Fuego recién adquirido
    if (this.propType === 'burnable_vines') {
      if (attackElem === 'fuego') {
        this.isBurning = true;
        this.flashTimer = 0.25;
        if (context && context.audioManager) context.audioManager.playAbility('fuego', false);
        if (context && context.camera) context.camera.shake(0.35, 0.2);
      } else {
        this.flashTimer = 0.14;
        if (context && context.audioManager) context.audioManager.playHitImpact('shield_bounce');
        if (context && context.progressionManager && context.state) {
          const wId = context.state.get('current_world');
          if (wId) {
            context.progressionManager.rememberLock(wId, {
              id: this.propId,
              x: this.pos.x + this.width * 0.5,
              y: this.pos.y + this.height * 0.5,
              propType: this.propType,
              element: 'Fuego',
              label: this.label || 'Zarzas Selladas'
            });
          }
        }
        if (context && context.state) {
          const hasFire = (context.state.get('gauntlet_tier') || 0) >= 1;
          context.state.set('active_dialogue', {
            speaker: 'SANTI',
            text: hasFire
              ? '¡El acero rebota en estas espinas! Debo quemarlas con Fuego [Clic Der / K].'
              : 'Espinas demasiado gruesas para mi espada... Hay un brillo cálido al sur de esta ribera.',
            timer: 3.4
          });
        }
      }
      return;
    }

    // Caso 2: Barricada Mineral Agrietada ('pared_falsa') — cede ante combo de espada o impacto cinético
    if (this.propType === 'cracked_rock') {
      const bonusMult = (attack && attack.damageType === 'armor_break') ? 3.0 : 1.0;
      this.health -= amount * bonusMult;
      this.flashTimer = 0.14;
      if (context && context.audioManager) context.audioManager.playHitImpact('normal');
      if (context && context.vfxRenderer) {
        context.vfxRenderer.spawnImpact('dash_dust', this.pos.x + this.width / 2, this.pos.y + this.height / 2, {
          radius: 22,
          duration: 0.25
        });
      }
      if (this.health <= 0) {
        this._destroyObstacle(context, null, 0);
        if (context && context.state && (context.state.get('intro_stage') || 0) < 2) {
          context.state.set('intro_stage', 1);
          context.state.set('level_objective', 'Sigue el rastro ígneo hacia la ribera sur y reclama el Núcleo de Brasa');
        }
      }
      return;
    }

    const cx = this.pos.x + this.width * 0.5;
    const cy = this.pos.y + this.height * 0.5;
    const worldId = context && context.state ? context.state.get('current_world') : null;

    // Caso 3: Brasero Elemental (`elemental_brazier`) — requiere Fuego (soporta timedGroup / sequenceGroup / requiredSynergy)
    if (this.propType === 'elemental_brazier') {
      const okSynergy = !this.requiredSynergy || (attack && attack.type === 'synergy');
      if (attackElem === 'fuego' && okSynergy) {
        this._activateMechanismWithPuzzleRules(context, worldId, cx, cy, () => {
          if (context && context.audioManager) context.audioManager.playAbility('fuego', false);
          if (context && context.vfxRenderer) {
            context.vfxRenderer.spawnImpact('fire_burst', cx, cy, { radius: 34, duration: 0.35 });
          }
          if (context && context.lightManager && !this._addedLight) {
            this._addedLight = true;
            context.lightManager.addLight({ x: cx, y: cy, radius: 170, color: this.lightColor || '#fb923c', intensity: 0.8, flickerSpeed: 2.6 });
          }
        });
      } else {
        this.flashTimer = 0.14;
        if (context && context.audioManager) context.audioManager.playHitImpact('shield_bounce');
        if (context && context.state) {
          context.state.set('active_dialogue', {
            speaker: 'SANTI',
            text: this.requiredSynergy
              ? 'Brasero de fusión: requiere detonar una Sinergia Elemental sobre él.'
              : 'Brasero apagado: debo encenderlo con Fuego [Clic Der / K].',
            timer: 2.8
          });
        }
      }
      return;
    }

    // Caso 4: Tótem Silvestre (`root_totem`) — responde a Raíces / Plantas

    if (this.propType === 'root_totem') {
      if (attackElem === 'plantas' || attackElem === 'tierra' || attackElem === 'raices') {
        this._activateMechanismWithPuzzleRules(context, worldId, cx, cy, () => {
          if (context && context.audioManager) context.audioManager.playAbility('plantas', false);
          if (context && context.vfxRenderer) {
            context.vfxRenderer.spawnImpact('earth_root', cx, cy, { radius: 38, duration: 0.4 });
          }
          if (context && context.skillTreeManager) context.skillTreeManager.addEssence(4);
        });
      } else {
        this.flashTimer = 0.14;
        if (context && context.audioManager) context.audioManager.playHitImpact('shield_bounce');
        if (context && context.state) {
          context.state.set('active_dialogue', {
            speaker: 'SANTI',
            text: 'Las runas piden fuerza silvestre: usa Raíces para anclar este tótem.',
            timer: 2.8
          });
        }
      }
      return;
    }

    // Caso 5: Barrera de Basalto Cinético (`kinetic_barrier`) — cede ante Cinética o Éter
    if (this.propType === 'kinetic_barrier') {
      if (attackElem === 'kinetic' || attackElem === 'eter' || (attack && attack.damageType === 'armor_break')) {
        this.health -= Math.max(amount * 2.5, 40);
        this.flashTimer = 0.16;
        if (this.health <= 0) {
          this._destroyObstacle(context, '¡Muralla de basalto demolida con impacto cinético!', 8);
        }
      } else {
        this.flashTimer = 0.14;
        if (context && context.audioManager) context.audioManager.playHitImpact('resisted', 'stone');
        if (context && context.progressionManager && worldId) {
          context.progressionManager.rememberLock(worldId, {
            id: this.propId,
            x: cx,
            y: cy,
            propType: this.propType,
            element: 'Embestida',
            label: this.label || 'Barrera de Basalto'
          });
        }
        if (context && context.state) {
          context.state.set('active_dialogue', {
            speaker: 'SANTI',
            text: 'Basalto demasiado denso para mi espada... Necesita Embestida Cinética o Éter.',
            timer: 3.0
          });
        }
      }
      return;
    }

    // Caso 6: Pilar Cinético (`kinetic_pillar`) — responde a Embestida / Cinética
    if (this.propType === 'kinetic_pillar') {
      if (attackElem === 'kinetic') {
        this._activateMechanismWithPuzzleRules(context, worldId, cx, cy, () => {
          if (context && context.audioManager) context.audioManager.playAbility('kinetic', false);
          if (context && context.vfxRenderer) {
            context.vfxRenderer.spawnImpact('plasma_pulse', cx, cy, { radius: 40, duration: 0.36 });
          }
        });
      } else {
        this.flashTimer = 0.14;
        if (context && context.audioManager) context.audioManager.playHitImpact('shield_bounce');
        if (context && context.state) {
          context.state.set('active_dialogue', {
            speaker: 'SANTI',
            text: 'El mecanismo requiere un golpe de Embestida Cinética para activarse.',
            timer: 2.8
          });
        }
      }
      return;
    }

    // Caso 7: Pilón Voltaico (`ether_pylon`) — responde a Éter Magnético
    if (this.propType === 'ether_pylon') {
      if (attackElem === 'eter' || attackElem === 'astral') {
        this._activateMechanismWithPuzzleRules(context, worldId, cx, cy, () => {
          if (context && context.audioManager) context.audioManager.playAbility('eter', false);
          if (context && context.vfxRenderer) {
            context.vfxRenderer.spawnImpact('ether_arc', cx, cy, { radius: 42, duration: 0.36 });
          }
          if (context && context.lightManager && !this._addedLight) {
            this._addedLight = true;
            context.lightManager.addLight({ x: cx, y: cy, radius: 185, color: '#c084fc', intensity: 0.85, flickerSpeed: 2.1 });
          }
        });
      } else {
        this.flashTimer = 0.14;
        if (context && context.audioManager) context.audioManager.playHitImpact('shield_bounce');
        if (context && context.state) {
          context.state.set('active_dialogue', {
            speaker: 'SANTI',
            text: 'Este pilón astral solo responde a pulsos de Éter Magnético.',
            timer: 2.8
          });
        }
      }
      return;
    }

    // Caso 8: Compuerta Rúnica (`runic_gate`)
    if (this.propType === 'runic_gate') {
      this.flashTimer = 0.14;
      if (context && context.audioManager) context.audioManager.playHitImpact('shield_bounce');
      if (context && context.progressionManager && worldId) {
        const hintLow = (this.sealedHint || '').toLowerCase();
        const lockElem = hintLow.includes('raí') ? 'Raíces' : hintLow.includes('embest') ? 'Embestida' : hintLow.includes('éter') ? 'Éter' : 'Fuego';
        context.progressionManager.rememberLock(worldId, {
          id: this.propId,
          x: cx,
          y: cy,
          propType: this.propType,
          element: lockElem,
          label: this.label || 'Compuerta Sellada'
        });
      }
      if (context && context.state) {
        context.state.set('active_dialogue', {
          speaker: 'SELLO RÚNICO',
          text: this.sealedHint || 'Esta compuerta rúnica está sellada por mecanismos de la zona.',
          timer: 3.2
        });
      }
    }
  }

  /**
   * Ejecuta la apertura de compuerta o liberación visual de portal cuando se cumplen sus `sealedBy`.
   * @param {Object} context
   */
  onSealBroken(context) {
    if (this.propType === 'runic_gate' && !this.isDead) {
      this._destroyObstacle(
        context,
        this.label ? `¡${this.label} desbloqueada!` : '¡El sello de la compuerta rúnica se ha quebrado!',
        0
      );
      return;
    }
    if (this.propType === 'dungeon_seal_altar') {
      if (context?.vfxRenderer) {
        context.vfxRenderer.spawnImpact('parry_spark', this.pos.x + this.width * 0.5, this.pos.y + this.height * 0.5, {
          radius: 44,
          duration: 0.45
        });
      }
      context?.uiManager?.pushRewardFeed?.({
        id: 'seal_unlocked',
        label: 'Altar Desbloqueado',
        text: 'Acércate para iniciar la prueba',
        accent: '#34D399'
      });
      return;
    }
    if (this.propType === 'world_portal') {
      this._isPortalSealed = false;
      if (!this.isActivated) {
        this.isActivated = true;
        if (context && context.vfxRenderer) {
          context.vfxRenderer.spawnImpact('parry_spark', this.pos.x + this.width * 0.5, this.pos.y + this.height * 0.5, {
            radius: 48,
            duration: 0.48
          });
        }
        if (context && context.state) {
          context.state.set('active_dialogue', {
            speaker: 'RELIQUIA',
            text: `¡Los sellos hacia ${this.worldLabel} resuenan abiertos!`,
            timer: 3.5
          });
        }
      }
    }
  }

  /**
   * Destruye el obstáculo liberando su paso físico y otorgando Esencia solo si se indica explícitamente.
   * @private
   */
  _destroyObstacle(context, message = null, essenceReward = 0) {
    this.isDead = true;
    this.isConsumed = true;
    this.tags = this.tags.filter(t => t !== 'solid' && t !== 'destructible_prop' && t !== 'interactable');

    if (context) {
      if (context.progressionManager && context.state) {
        const wId = context.state.get('current_world');
        if (wId) context.progressionManager.clearRememberedLock(wId, this.propId);
      }
      if (context.entityManager && typeof context.entityManager.unregisterSolid === 'function') {
        context.entityManager.unregisterSolid(this);
      }
      if (context.audioManager) context.audioManager.playExplosion();
      if (context.camera) context.camera.shake(0.42, 0.22);
      if (context.vfxRenderer) {
        context.vfxRenderer.spawnImpact('wood_explosion', this.pos.x + this.width / 2, this.pos.y + this.height / 2, {
          radius: 44,
          duration: 0.4
        });
      }
      if (context.skillTreeManager && essenceReward > 0) {
        context.skillTreeManager.addEssence(essenceReward);
      } else if (context.state && essenceReward > 0) {
        const cur = context.state.get('player_essence') ?? 0;
        context.state.set('player_essence', cur + essenceReward);
      }
      if (context.state) {
        if (this.propType === 'burnable_vines') {
          context.state.set('bridge_vines_burned', true);
          if ((context.state.get('intro_stage') || 0) < 3) {
            context.state.set('intro_stage', 3);
            context.state.set('level_objective', 'Cruza el puente hacia el Claro del Santuario (o auxilia el sendero norte)');
          }
        }
        if (message) {
          context.state.set('active_dialogue', {
            speaker: 'RELIQUIA',
            text: message,
            timer: 3.5
          });
        }
      }
      if (context.entityManager) {
        context.entityManager.removeEntity(this);
      }
    }
  }

  /**
   * Determina si la sesión activa usa interfaz táctil leyendo `context.input` o la bandera cacheada.
   * @private
   * @param {Object|null} context
   * @returns {boolean}
   */
  _isMobileSession(context) {
    return Boolean(
      context?.input?.shouldShowTouchControls ||
      context?.inputManager?.shouldShowTouchControls ||
      CelSpriteAtlas.isTouchMode
    );
  }

  /**
   * Ejecuta la interacción contextual cuando el jugador pulsa [E] o activa el prop.
   * @param {import('../core/StateManager.js').StateManager} stateManager
   * @param {Object} [context=null]
   * @returns {string|null}
   */
  interact(stateManager, context = null) {
    const player = stateManager ? stateManager.get('player') : null;
    const spec = getInteractableSpec(this.propType);
    if (context?.propAnimator && spec.propAnim) {
      context.propAnimator.trigger(this, spec.propAnim, spec.durationSec || 0.45);
    }
    if (context?.audioManager && spec.sfx && typeof context.audioManager[spec.sfx] === 'function') {
      context.audioManager[spec.sfx]();
    }

    // Interacciones dedicadas para los 12 nuevos props del diseño de mundo v3
    if (this.propType === 'quench_trough') {
      if (player) player.energy = Math.min(player.max_energy || 100, (player.energy || 0) + 12);
      return 'El vapor sisea en la pila de temple. Tu brazo recupera firmeza (+12 Energía).';
    }
    if (this.propType === 'alchemy_alembic') {
      if (context && typeof context.openShowcase === 'function') {
        context.openShowcase('apothecary', { prop: this, name: this.label || 'Alambique de Destilación' });
        return null;
      }
      return 'El alambique burbujea con esencias botánicas.';
    }
    if (this.propType === 'herb_drying_rack') {
      return 'Manojos de salvia y raíz lunar secándose al aire fresco del taller.';
    }
    if (this.propType === 'mortar_station') {
      return 'El mortero guarda polvo aromático listo para destilar elixires.';
    }
    if (this.propType === 'elixir_shelf' || this.propType === 'rumor_board') {
      if (context && typeof context.openObjectMenu === 'function') {
        context.openObjectMenu({
          stageModule: 'ArchiveStage',
          eyebrow: this.propType === 'rumor_board' ? 'TABLÓN DE RUMORES' : 'ESTANTE DE ELIXIRES',
          title: this.label || (this.propType === 'rumor_board' ? 'Rumores de la Posada' : 'Colección Botánica'),
          accent: this.propType === 'rumor_board' ? '#D4A349' : '#4E9F85',
          plainText: this.loreText || 'Registros y pistas sobre las cuatro grutas ocultas y los templos antiguos.',
          audioManager: context.audioManager,
          qteEngine: context.qteEngine,
          actions: [{ label: 'CERRAR', primary: true, onClick: () => false }]
        });
        return null;
      }
      return this.loreText || 'Notas útiles de la región.';
    }
    if (this.propType === 'inn_counter' || this.propType === 'inn_hearth_pot') {
      if (context && typeof context.openShowcase === 'function') {
        context.openShowcase('inn', { prop: this, name: this.label || 'Posada Regional' });
        return null;
      }
      return 'El caldo humea junto al hogar de la posada.';
    }
    if (this.propType === 'cartography_table' || this.propType === 'monument_rubbing_desk' || this.propType === 'astrolabe_stand') {
      if (context && typeof context.openObjectMenu === 'function') {
        context.openObjectMenu({
          stageModule: 'CartographyStage',
          eyebrow: 'ESTUDIO CARTOGRÁFICO',
          title: this.label || 'Mesa Topográfica',
          accent: '#38BDF8',
          audioManager: context.audioManager,
          qteEngine: context.qteEngine,
          onStageComplete: () => {
            context.journalSystem?.addSketch?.('triangulation_map', this.label || 'Triangulación');
          },
          actions: [{ label: 'GUARDAR CALCO', primary: true, onClick: () => false }]
        });
        return null;
      }
      return 'Cartas estelares y trazos de obeliscos.';
    }
    if (this.propType === 'mineral_vein') {
      if (this.isConsumed) return 'Esta veta mineral ya fue extraída.';
      const matId = this.materialId || (
        this.biome?.includes('mycelium') || this.biome?.includes('marsh') ? 'mycelium_resin'
          : this.biome?.includes('basalt') || this.biome?.includes('ash') ? 'basalt_core'
            : this.biome?.includes('astral') ? 'eclipse_quartz'
              : 'cinder_slag'
      );
      const colMap = { cinder_slag: '#E06D3B', mycelium_resin: '#34D399', basalt_core: '#38BDF8', eclipse_quartz: '#A855F7' };
      const nameMap = { cinder_slag: 'Escoria de Brasa', mycelium_resin: 'Resina Micelar', basalt_core: 'Núcleo de Basalto', eclipse_quartz: 'Cuarzo del Eclipse' };
      if (context && typeof context.openObjectMenu === 'function') {
        context.openObjectMenu({
          stageModule: 'ExtractionStage',
          eyebrow: 'EXTRACCIÓN MINERAL',
          title: nameMap[matId] || 'Veta Mineral',
          accent: colMap[matId] || '#D4A349',
          audioManager: context.audioManager,
          qteEngine: context.qteEngine,
          onStageComplete: (grade) => {
            this.isConsumed = true;
            const qty = grade === 'gold' ? 2 : 1;
            context.equipmentManager?.addMaterial?.(matId, qty);
            context.uiManager?.pushRewardFeed?.({
              id: `mat_${matId}`,
              label: `${nameMap[matId] || matId} x${qty}`,
              amount: qty,
              accent: colMap[matId] || '#D4A349'
            });
          },
          actions: [{ label: 'CERRAR', primary: true, onClick: () => false }]
        });
        return null;
      }
      this.isConsumed = true;
      context?.equipmentManager?.addMaterial?.(matId, 1);
      return `Extraes ${nameMap[matId] || matId}.`;
    }

    if (this.propType === 'starter_sword') {
      if (this.isConsumed) {
        return null;
      }
      this.isConsumed = true;
      if (context && context.progressionManager && typeof context.progressionManager.unlockSword === 'function') {
        context.progressionManager.unlockSword(player, stateManager);
      } else if (player && typeof player.unlockSword === 'function') {
        player.unlockSword();
      }
      if (player && typeof player.triggerItemGetAnimation === 'function') {
        player.triggerItemGetAnimation({
          kind: 'sword',
          title: '¡ESPADA DEL ALBA!',
          color: '#facc15'
        });
      }
      const isMobile = this._isMobileSession(context);
      if (stateManager) {
        stateManager.set('has_sword', true);
        if ((stateManager.get('intro_stage') || 0) < 1) {
          stateManager.set('intro_stage', 1);
        }
        stateManager.set(
          'level_objective',
          formatControlPrompts('Rompe la roca agrietada [Clic Izq / J] y sigue el rastro ígneo hacia el Núcleo de Fuego', isMobile)
        );
      }
      if (context && context.audioManager) {
        if (typeof context.audioManager.playZeldaItemFanfare === 'function') {
          context.audioManager.playZeldaItemFanfare('sword');
        } else {
          if (typeof context.audioManager.playParry === 'function') context.audioManager.playParry();
          if (typeof context.audioManager.playHeal === 'function') context.audioManager.playHeal();
        }
      }
      if (context && context.vfxRenderer) {
        if (typeof context.vfxRenderer.spawnCoreAwakening === 'function') {
          context.vfxRenderer.spawnCoreAwakening(this.pos.x + this.width / 2, this.pos.y + 24, '#facc15');
        } else {
          context.vfxRenderer.spawnImpact('parry_spark', this.pos.x + this.width / 2, this.pos.y + 24, {
            radius: 36,
            duration: 0.42
          });
        }
      }
      if (context && context.camera) {
        context.camera.shake(0.26, 0.15);
      }
      return formatControlPrompts('¡Has empuñado la Espada del Alba! Su filo rúnico puede quebrar rocas agrietadas [Clic Izq / J].', isMobile);
    }

    if (this.propType === 'relic_pedestal') {
      if (this.isConsumed) {
        return `El pedestal ya entregó el Núcleo de ${this.grantsElement || 'Fuego'} a tu Guantelete.`;
      }
      this.isConsumed = true;
      const pedestalEssence = this.essenceReward > 0 ? this.essenceReward : 12;
      if (context && context.skillTreeManager) {
        context.skillTreeManager.addEssence(pedestalEssence);
      } else if (stateManager) {
        const curEssence = stateManager.get('player_essence') ?? 0;
        stateManager.set('player_essence', curEssence + pedestalEssence);
      }

      const rawElem = this.grantsElement || 'Fuego';
      const normElem = player && typeof player._normalizeElementName === 'function'
        ? player._normalizeElementName(rawElem)
        : rawElem;
      const displayElem = normElem === 'Plantas' ? 'Raíces' : normElem;

      if (context && context.progressionManager) {
        context.progressionManager.unlockElement(normElem, player, stateManager);
      } else {
        if (player) {
          player.unlockElement(normElem);
          player.equipAbility(normElem);
        }
        if (stateManager) {
          stateManager.set('gauntlet_tier', Math.max(1, stateManager.get('gauntlet_tier') || 0));
          stateManager.set('equipped_power', displayElem);
        }
      }

      if (player) {
        player.health = player.max_health;
        player.energy = player.max_energy || 100;
        const coreColor = displayElem === 'Fuego'
          ? '#fb923c'
          : displayElem === 'Embestida'
            ? '#38bdf8'
            : displayElem === 'Éter'
              ? '#c084fc'
              : '#4ade80';
        if (typeof player.triggerItemGetAnimation === 'function') {
          player.triggerItemGetAnimation({
            kind: 'core',
            title: `¡NÚCLEO DE ${displayElem.toUpperCase()}!`,
            color: coreColor,
            element: displayElem
          });
        }
      }
      if (context && context.input && typeof context.input.setPower === 'function') {
        context.input.setPower(displayElem);
      }

      const isMobile = this._isMobileSession(context);
      const coreMeta = {
        Fuego: {
          title: 'NÚCLEO DE FUEGO DESPERTADO',
          objective: 'Usa Fuego [Clic Der / K] para quemar las Zarzas del Puente y el Brasero',
          sub: `Ceniza Ígnea activa • Pulsa [Clic Der / K] (+${pedestalEssence} ✦)`
        },
        Raíces: {
          title: 'NÚCLEO DE RAÍCES DESPERTADO',
          objective: 'Ancla los Tótems Inestables con Raíces [Clic Der / K] y abre la Compuerta',
          sub: `Látigo y Prisión Silvestre activos • Alterna con [R] / [3] (+${pedestalEssence} ✦)`
        },
        Embestida: {
          title: 'NÚCLEO CINÉTICO DESPERTADO',
          objective: 'Demuele la Muralla de Basalto y activa los Pilares Cinéticos con [Clic Der / K]',
          sub: `Embestida Rompedora y Taladro activos • Alterna con [R] / [2] (+${pedestalEssence} ✦)`
        },
        Éter: {
          title: 'NÚCLEO DE ÉTER MAGNÉTICO DESPERTADO',
          objective: 'Sincroniza los Pilones Voltaicos con Éter [Clic Der / K] para abrir el Cenit',
          sub: `Pulso de Polaridad y Singularidad activos • Alterna con [R] / [4] (+${pedestalEssence} ✦)`
        }
      }[displayElem] || {
        title: `NÚCLEO DE ${displayElem.toUpperCase()} DESPERTADO`,
        objective: `Domina ${displayElem} [Clic Der / K] para superar los sellos del bioma`,
        sub: `Nuevo conducto activo (+${pedestalEssence} ✦)`
      };

      if (stateManager) {
        stateManager.set('intro_stage', Math.max(2, stateManager.get('intro_stage') || 0));
        stateManager.set('level_objective', formatControlPrompts(coreMeta.objective, isMobile));
        stateManager.set('horde_victory_announcement', {
          title: coreMeta.title,
          rewardText: formatControlPrompts(coreMeta.sub, isMobile)
        });
        stateManager.set('core_awakened', {
          element: displayElem,
          x: this.pos.x + this.width * 0.5,
          y: this.pos.y + this.height * 0.5,
          ts: Date.now()
        });
      }
      if (context && context.audioManager) {
        if (typeof context.audioManager.playCoreAwakening === 'function') {
          context.audioManager.playCoreAwakening(displayElem);
        } else {
          context.audioManager.playHeal();
        }
      }
      if (context && context.camera) context.camera.shake(0.38, 0.25);

      // Al despertar Raíces, Embestida o Éter (excluye Fuego), invocar un retador espejo del nuevo poder
      if (displayElem !== 'Fuego' && !this._rivalSpawned) {
        this._rivalSpawned = true;
        Enemy.spawnMirrorRivalForElement(
          displayElem,
          this.pos.x + this.width * 0.5,
          this.pos.y + this.height * 0.5,
          context
        );
      }

      return `¡El Núcleo de ${displayElem} se funde con el Guantelete!`;
    }

    if (this.propType === 'sanctuary_altar') {
      const isMobile = this._isMobileSession(context);
      this.isActivated = true;
      if (stateManager && context?.progressionManager?.registerLinkEvent) {
        const wId = stateManager.get('current_world');
        if (wId) context.progressionManager.registerLinkEvent(wId, this.propId, context, { x: this.pos.x + this.width * 0.5, y: this.pos.y + 40 });
      }
      if (stateManager) {
        stateManager.set('intro_stage', Math.max(4, stateManager.get('intro_stage') || 0));
        stateManager.set(
          'level_objective',
          formatControlPrompts('Santuario Armonizado • Mejora talentos [U], Viaja Rápido [M] o desafía al Guardián', isMobile)
        );
        if (player) {
          player.spawnX = Math.round(player.pos.x);
          player.spawnY = Math.round(player.pos.y);
          player.health = player.max_health;
          player.energy = player.max_energy || 100;
          player.guard_meter = player.max_guard || 100;
          stateManager.set('player_health', player.health);
          stateManager.set('player_energy', player.energy);
        }
        if (context && context.audioManager) context.audioManager.playHeal();
        const openHook = stateManager.get('open_sanctuary_hook');
        if (typeof openHook === 'function') {
          openHook('skills');
          return null;
        }
      }
      return 'El Altar de Resonancia restaura tu vitalidad, postura y energía elemental.';
    }

    if (this.propType === 'horde_totem') {
      if (context && context.waveManager) {
        if (!context.waveManager.isStarted) {
          if (player) {
            player.spawnX = Math.round(player.pos.x);
            player.spawnY = Math.round(player.pos.y);
          }
          if (stateManager) {
            stateManager.set('level_objective', 'Supera las 3 Oleadas de la Prueba Regional');
          }
          context.waveManager.startHorde(context, {
            totemId: this.propId,
            origin: { x: this.pos.x + this.width * 0.5, y: this.pos.y + this.height * 0.5 }
          });
          return null;
        } else if (context.waveManager.state === 'INTERMISSION') {
          context.waveManager.timer = 0.05;
          return '¡Adelantando la siguiente oleada del desafío!';
        }
      }
      return 'La Estela del Desafío vibra en pleno combate. ¡Derrota a los enemigos restantes!';
    }

    if (this.propType === 'broken_statue') {
      const worldId = (stateManager && stateManager.get('current_world')) || this.biomeTint || 'cave_exit_intro';
      const vow = getVowForWorld(worldId);
      const prog = context?.progressionManager || null;
      const isFirst = !this.isConsumed;
      if (isFirst) {
        this.isConsumed = true;
        this.isActivated = true;
        const reward = this.essenceReward > 0 ? Math.min(this.essenceReward, 12) : 10;
        if (context && context.skillTreeManager) {
          context.skillTreeManager.addEssence(reward);
        }
        if (prog && vow) {
          prog.unlockVow(vow.id, true);
        }
        if (context && context.vfxRenderer) {
          context.vfxRenderer.spawnImpact('parry_spark', this.pos.x + this.width * 0.5, this.pos.y + 32, { radius: 42, duration: 0.45 });
        }
        if (context && context.audioManager && typeof context.audioManager.playRunicResonance === 'function') {
          context.audioManager.playRunicResonance();
        }
      }
      if (context && typeof context.openObjectMenu === 'function' && vow) {
        const isActive = prog?.activeVowId === vow.id;
        const unlockedList = prog ? Array.from(prog.unlockedVows || []) : [];
        const actions = [
          {
            label: isActive ? 'VOTO ACTIVO ✓' : 'ACTIVAR ESTE VOTO',
            primary: true,
            onClick: () => {
              if (prog) prog.setActiveVow(vow.id);
            }
          }
        ];
        if (unlockedList.length > 1) {
          actions.push({
            label: 'ALTERNAR OTRO VOTO',
            primary: false,
            onClick: () => {
              const idx = unlockedList.indexOf(prog.activeVowId);
              prog.setActiveVow(unlockedList[(idx + 1) % unlockedList.length]);
            }
          });
        }
        context.openObjectMenu({
          variant: 'vow_stele',
          eyebrow: 'ALTAR DEL CENTINELA',
          title: vow.name,
          accent: '#D4A349',
          effectText: vow.description,
          isActivated: isActive,
          bodyHtml: `
            <p class="oam-desc">${this.loreText || 'Los bloques antiguos se reensamblan alrededor de tu Reliquia.'}</p>
          `,
          actions
        });
        return null;
      }
      if (!isFirst && prog && prog.unlockedVows && prog.unlockedVows.size > 1) {
        const unlockedList = Array.from(prog.unlockedVows);
        const idx = unlockedList.indexOf(prog.activeVowId);
        prog.setActiveVow(unlockedList[(idx + 1) % unlockedList.length]);
      }
      return `${vow?.name || 'Voto'}: ${vow?.description || ''}`;
    }

    if (this.propType === 'rusted_greatsword') {
      const worldId = (stateManager && stateManager.get('current_world')) || this.biomeTint || 'cave_exit_intro';
      if (this.isConsumed) {
        return 'El Eco del Campeón caído ya descansó en paz tras tu duelo de acero.';
      }
      if (this._echoActive) {
        return '¡El Eco del Campeón ya te desafía junto al memorial! Derrótalo en combate.';
      }
      this._echoActive = true;
      if (player) {
        const maxE = player.max_energy || player.maxEnergy || 100;
        player.energy = Math.min(maxE, player.energy + 30);
      }
      if (context && context.audioManager && typeof context.audioManager.playRunicResonance === 'function') {
        context.audioManager.playRunicResonance();
      }
      if (context && context.entityManager && typeof Enemy.spawnEchoChampionForWorld === 'function') {
        Enemy.spawnEchoChampionForWorld(worldId, this.pos.x + this.width * 0.5, this.pos.y + this.height * 0.5, context, this);
        return null;
      }
      // Respaldo limpio en pruebas sin context completo
      this.isConsumed = true;
      this.isActivated = true;
      const reward = this.essenceReward > 0 ? this.essenceReward : 45;
      if (context && context.skillTreeManager) {
        context.skillTreeManager.addEssence(reward);
        if (typeof context.skillTreeManager.addMasterySeals === 'function') {
          context.skillTreeManager.addMasterySeals(1);
        }
      }
      return `${this.loreText || 'El Eco de la hoja antigua reconoce tu temple.'} (+${reward} ✦ + 1 Sello de Maestría)`;
    }

    if (this.propType === 'runic_obelisk') {
      return this._harmonizeObelisk(stateManager, context);
    }

    if (this.propType === 'weapon_shrine') {
      if (this.isConsumed) {
        return 'El relicario ya consagró tu Espada del Alba.';
      }
      this.isConsumed = true;
      let unlockedName = this.label || 'Encantamiento del Alba';
      let shrineColor = '#facc15';
      if (context && context.equipmentManager) {
        if (this.grantsWeapon) {
          context.equipmentManager.unlockWeapon(this.grantsWeapon);
          context.equipmentManager.equipWeapon(this.grantsWeapon);
          const wp = context.equipmentManager.getWeapon();
          unlockedName = wp?.name || unlockedName;
          shrineColor = wp?.enchantmentColor || '#fb923c';
          if (player) player.activeSwordTint = shrineColor;
        }
        if (this.grantsShield) {
          context.equipmentManager.unlockShield(this.grantsShield);
          context.equipmentManager.equipShield(this.grantsShield);
          unlockedName = context.equipmentManager.getShield()?.name || unlockedName;
          shrineColor = '#38bdf8';
        }
      }
      if (player && typeof player.triggerItemGetAnimation === 'function') {
        player.triggerItemGetAnimation({
          kind: this.grantsWeapon ? 'enchantment' : 'shield',
          title: `¡${(this.label || unlockedName).toUpperCase()}!`,
          color: shrineColor
        });
      }
      if (context && context.audioManager) {
        if (typeof context.audioManager.playZeldaItemFanfare === 'function') {
          context.audioManager.playZeldaItemFanfare(this.grantsWeapon ? 'enchantment' : 'shield');
        } else if (typeof context.audioManager.playCoreAwakening === 'function') {
          context.audioManager.playCoreAwakening('Éter');
        } else {
          context.audioManager.playHeal();
        }
      }
      if (context && context.vfxRenderer) {
        if (typeof context.vfxRenderer.spawnCoreAwakening === 'function') {
          context.vfxRenderer.spawnCoreAwakening(this.pos.x + this.width * 0.5, this.pos.y + 24, shrineColor);
        } else {
          context.vfxRenderer.spawnImpact('parry_spark', this.pos.x + this.width * 0.5, this.pos.y + 24, { radius: 42, duration: 0.45 });
        }
      }
      return this.grantsWeapon
        ? `¡Tu Espada del Alba resuena con un nuevo temple: ${unlockedName}! Revisa el Arsenal [I] cuando quieras.`
        : `¡Has consagrado y equipado ${unlockedName}! Revisa el Arsenal [I] cuando quieras.`;
    }

    if (this.propType === 'watchtower') {
      const isMobile = this._isMobileSession(context);
      if (!this.isActivated) {
        this.isActivated = true;
        const towerEssence = this.essenceReward > 0 ? this.essenceReward : 3;
        if (context && context.skillTreeManager) {
          context.skillTreeManager.addEssence(towerEssence);
        } else if (stateManager) {
          const curEssence = stateManager.get('player_essence') ?? 0;
          stateManager.set('player_essence', curEssence + towerEssence);
        }
        if (context && context.minimapRenderer && typeof context.minimapRenderer.revealAroundWorldPos === 'function') {
          context.minimapRenderer.revealAroundWorldPos(
            this.pos.x + this.width * 0.5,
            this.pos.y + this.height * 0.5,
            36
          );
        }
        let fullMapDone = false;
        if (stateManager && context && context.progressionManager && typeof context.progressionManager.registerLinkEvent === 'function') {
          const wId = stateManager.get('current_world');
          if (wId) {
            context.progressionManager.registerLinkEvent(wId, this.propId, context, {
              x: this.pos.x + this.width * 0.5,
              y: this.pos.y + 40
            });
            if (typeof context.progressionManager.markCartographyCompleted === 'function') {
              let totalT = 0;
              let activeT = 0;
              if (context.chunkManager && context.chunkManager.chunkBlueprints) {
                for (const list of context.chunkManager.chunkBlueprints.values()) {
                  for (let i = 0; i < list.length; i++) {
                    const bp = list[i];
                    if (bp && bp.kind === 'prop' && bp.propType === 'watchtower') {
                      totalT++;
                      const tid = bp.propConfig?.id || bp.uid;
                      if (tid === this.propId || context.progressionManager.areRequirementsMet(wId, [tid])) {
                        activeT++;
                      }
                    }
                  }
                }
              } else if (context.entityManager) {
                const allProps = context.entityManager.getByTag('prop');
                for (let i = 0; i < allProps.length; i++) {
                  if (allProps[i]?.propType === 'watchtower') {
                    totalT++;
                    if (allProps[i].isActivated || context.progressionManager.areRequirementsMet(wId, [allProps[i].propId])) activeT++;
                  }
                }
              }
              if (totalT >= 3 && activeT >= totalT && context.progressionManager.markCartographyCompleted(wId)) {
                fullMapDone = true;
                if (context.skillTreeManager) context.skillTreeManager.addEssence(15);
                if (context.minimapRenderer && typeof context.minimapRenderer.revealAroundWorldPos === 'function') {
                  context.minimapRenderer.revealAroundWorldPos(
                    context.minimapRenderer.cols * 16,
                    context.minimapRenderer.rows * 16,
                    context.minimapRenderer.cols
                  );
                }
              }
            }
          }
        }
        if (context && context.audioManager) {
          if (typeof context.audioManager.playRunicResonance === 'function') {
            context.audioManager.playRunicResonance();
          } else if (typeof context.audioManager.playParry === 'function') {
            context.audioManager.playParry();
          }
        }
        if (context && context.vfxRenderer) {
          if (typeof context.vfxRenderer.spawnCoreAwakening === 'function') {
            context.vfxRenderer.spawnCoreAwakening(this.pos.x + this.width * 0.5, this.pos.y + 24, this.runeColor || '#D4A349');
          } else {
            context.vfxRenderer.spawnImpact('parry_spark', this.pos.x + this.width * 0.5, this.pos.y + 24, { radius: 36, duration: 0.45 });
          }
        }
        if (context && context.camera) {
          context.camera.shake(0.22, 0.14);
        }
        if (context && typeof context.showMilestoneShowcase === 'function') {
          context.showMilestoneShowcase({
            kind: 'watchtower',
            eyebrow: fullMapDone ? 'CARTOGRAFÍA COMPLETA' : 'ATALAYA ENCENDIDA',
            title: this.label || 'Atalaya Vigía',
            subtitle: fullMapDone
              ? '¡Mapa regional revelado al 100%! (+15 ✦)'
              : 'Sector cartografiado en tu minimapa.',
            accent: '#D4A349',
            isMobile
          });
          return null;
        }
        return null;
      }
      if (context && typeof context.openWorldMap === 'function') {
        context.openWorldMap();
        return null;
      }
      return null;
    }

    if (this.propType === 'campfire_clock') {
      const worldId = (stateManager && stateManager.get('current_world')) || 'cave_exit_intro';
      const phaseObj = context?.worldClock?.getPhaseInfo?.() || null;
      const curPhase = phaseObj?.label || 'Amanecer';
      const pl = player || context?.player;
      // Encender antorcha automáticamente al acercarse a una hoguera en cueva
      if (pl && worldId.startsWith('cave_')) {
        pl.torchLit = true;
      }
      const curEssence = context?.skillTreeManager?.getEssence?.() ?? (stateManager?.get('player_essence') || 0);
      if (context && typeof context.openObjectMenu === 'function') {
        context.openObjectMenu({
          variant: 'campfire',
          stageModule: 'CampfireStage',
          eyebrow: 'HOGUERA DE CAMPAMENTO',
          title: this.label || 'Fogata del Sendero',
          accent: '#E06D3B',
          phaseIndex: phaseObj?.phaseIndex ?? 0,
          effectText: `Fase actual: ${curPhase} · Esencia disponible: ${curEssence}`,
          bodyHtml: `Fase: ${curPhase}`,
          audioManager: context.audioManager,
          qteEngine: context.qteEngine,
          onStokeResult: (grade) => {
            this._lastStokeGrade = grade;
          },
          actions: [
            {
              label: 'DESCANSAR (DESCANSO BREVE)',
              primary: true,
              onClick: () => {
                if (context?.restSystem?.performBriefRest) {
                  context.restSystem.performBriefRest(context, { stokeGrade: this._lastStokeGrade || 'silver' });
                } else if (pl) {
                  pl.health = pl.max_health;
                  pl.guard_meter = pl.max_guard || 100;
                  pl.energy = pl.max_energy || 100;
                }
                this._lastStokeGrade = null;
                if (context?.audioManager?.playHeal) context.audioManager.playHeal();
                if (context?.vfxRenderer) context.vfxRenderer.spawnImpact('fire_burst', this.pos.x + 24, this.pos.y + 20, { radius: 28, duration: 0.36 });
                context?.uiManager?.pushRewardFeed?.({ id: 'campfire_rest', label: 'Descanso junto al fuego', text: 'Vida y postura restauradas', accent: '#34D399' });
              }
            },
            {
              label: 'OFRENDA DE LLAMA (10 ✦ · ÉGIDA + CURA)',
              onClick: () => {
                const ok = context?.skillTreeManager && typeof context.skillTreeManager.spendEssence === 'function'
                  ? context.skillTreeManager.spendEssence(10)
                  : false;
                if (!ok) {
                  context?.uiManager?.pushRewardFeed?.({ id: 'no_essence', label: 'Falta Esencia', text: 'Requiere 10 ✦', accent: '#E06D3B' });
                  return true;
                }
                if (pl) {
                  pl.health = pl.max_health || 3;
                  pl.energy = pl.max_energy || 100;
                  pl.emberShieldHits = Math.max(1, pl.emberShieldHits || 0);
                  if (stateManager) stateManager.set('player_health', pl.health);
                }
                if (context?.audioManager?.playCoreAwakening) context.audioManager.playCoreAwakening('Fuego');
                context?.uiManager?.pushRewardFeed?.({ id: 'ember_aegis', label: 'Égida de Brasa', text: 'Cura + Escudo 1 golpe', accent: '#D4A349' });
              }
            },
            {
              label: 'AVANZAR RELOJ SOLAR',
              onClick: () => {
                const nextPhase = context?.worldClock?.advanceToNextPhase?.();
                const phaseLabel = nextPhase?.label || nextPhase?.name || 'Nueva Fase';
                if (context?.audioManager?.playHeal) context.audioManager.playHeal();
                context?.journalSystem?.addChronicle?.(
                  `campfire_${worldId}`,
                  `Vigilia en ${this.label || 'Campamento'}`,
                  `El cielo cambió a ${phaseLabel}. El calor de las brasas templó el rumbo antes de partir.`,
                  worldId
                );
                context?.uiManager?.pushRewardFeed?.({ id: 'clock_advance', label: 'Reloj del Mundo', text: phaseLabel, accent: '#E06D3B' });
              }
            }
          ]
        });
        return null;
      }
      // Fallback directo sin modal (entorno headless o invocación directa)
      let phaseLabel = curPhase;
      if (pl) {
        pl.health = Math.min(pl.max_health || 3, (pl.health || 0) + 1);
        pl.energy = pl.max_energy || 100;
        if (stateManager) stateManager.set('player_health', pl.health);
      }
      if (context?.worldClock && typeof context.worldClock.advanceToNextPhase === 'function') {
        const nextP = context.worldClock.advanceToNextPhase();
        phaseLabel = nextP?.label || curPhase;
      }
      return `Descansas junto a la hoguera (+1 Vida). El tiempo avanza hacia ${phaseLabel}.`;
    }

    if (this.propType === 'signpost') {
      const txt = this.directionsText || this.loreText || 'Sigue la calzada principal hacia el siguiente santuario.';
      if (context && typeof context.openObjectMenu === 'function') {
        context.openObjectMenu({
          variant: 'signpost',
          eyebrow: 'SEÑAL DEL CAMINO',
          title: this.label || 'Poste de Rutas',
          accent: '#D4A349',
          lines: txt.split('·').map((s) => s.trim()).filter(Boolean),
          bodyHtml: txt,
          actions: [
            { label: 'SEGUIR RUTA', primary: true, onClick: () => {} }
          ]
        });
        return null;
      }
      return txt;
    }

    if (this.propType === 'water_fountain') {
      const pl = player || context?.player;
      if (pl) pl.energy = pl.max_energy || 100;
      if (context?.audioManager?.playWaterDrip) context.audioManager.playWaterDrip();
      if (context?.uiManager?.pushRewardFeed) {
        context.uiManager.pushRewardFeed({ id: 'fountain_sip', label: 'Fuente del Alba', text: 'Energía al 100%', accent: '#38BDF8' });
      }
      return null;
    }

    if (this.propType === 'cave_brazier') {
      if (!this.isActivated) {
        this.isActivated = true;
        const worldId = stateManager?.get('current_world');
        if (worldId && context?.worldMemoryStore) context.worldMemoryStore.setWorldFlag(worldId, `brazier_${this.propId}`, true);
        if (context?.audioManager?.playHeal) context.audioManager.playHeal();
        if (context?.vfxRenderer) context.vfxRenderer.spawnImpact('fire_burst', this.pos.x + 18, this.pos.y + 14, { radius: 32, duration: 0.36 });
        if (context?.uiManager?.pushRewardFeed) {
          context.uiManager.pushRewardFeed({ id: 'brazier_lit', label: 'Brasero Encendido', text: 'Cámara iluminada', accent: '#E06D3B' });
        }
      }
      return null;
    }

    if (this.propType === 'restoration_site') {
      const worldId = stateManager?.get('current_world') || 'cave_exit_intro';
      const cost = this.essenceReward > 0 ? this.essenceReward : 25;
      if (this.isActivated) return null;
      const spent = context?.skillTreeManager?.spendEssence?.(cost);
      if (!spent) {
        context?.uiManager?.pushRewardFeed?.({ id: 'restore_need', label: this.label || 'Estructura', text: `Requiere ${cost} ✦`, accent: '#D4A349' });
        return null;
      }
      this.isActivated = true;
      this.isConsumed = true;
      context?.worldMemoryStore?.setWorldFlag?.(worldId, `restored_${this.propId}`, true);
      if (context?.audioManager?.playCoreAwakening) context.audioManager.playCoreAwakening('Éter');
      if (context?.vfxRenderer) context.vfxRenderer.spawnImpact('parry_spark', this.pos.x + 24, this.pos.y + 24, { radius: 48, duration: 0.48 });
      context?.uiManager?.pushRewardFeed?.({ id: 'restored_ok', label: this.label || 'Obra Restaurada', text: 'Aldea mejorada', accent: '#34D399' });
      return null;
    }

    if (this.propType === 'treasure_chest') {
      if (this.isConsumed) {
        return null;
      }
      this.isConsumed = true;
      this.isActivated = true;
      this._chestOpenAnim = 1.0;
      const worldId = stateManager?.get('current_world');
      if (worldId && context?.worldMemoryStore) {
        context.worldMemoryStore.setWorldFlag(worldId, `chest_${this.propId}`, true);
      }
      const reward = this.essenceReward > 0 ? this.essenceReward : 20;
      if (this._chestAnimator) {
        this._chestAnimator.reset(true);
      }
      if (context?.essenceOrbSystem) {
        // Eyectar cristales físicos 2.5D en el fotograma 2 (tapa abriéndose 45°)
        this._pendingChestBurst = { amount: reward, label: this.label || 'Cofre hallado' };
      } else {
        if (context?.skillTreeManager) context.skillTreeManager.addEssence(reward);
        if (context?.uiManager?.pushRewardFeed) {
          context.uiManager.pushRewardFeed({ id: 'essence_gain', label: this.label || 'Cofre hallado', amount: reward, accent: '#D4A349' });
        }
      }
      let extraItemLabel = '';
      if (context?.equipmentManager) {
        if (this.grantsWeapon) {
          context.equipmentManager.unlockWeapon(this.grantsWeapon);
          context.equipmentManager.equipWeapon(this.grantsWeapon);
          const wp = context.equipmentManager.getWeapon();
          extraItemLabel = wp?.name || this.grantsWeapon;
          if (player && wp?.enchantmentColor) player.activeSwordTint = wp.enchantmentColor;
        } else if (this.grantsShield) {
          context.equipmentManager.unlockShield(this.grantsShield);
          context.equipmentManager.equipShield(this.grantsShield);
          extraItemLabel = context.equipmentManager.getShield()?.name || this.grantsShield;
        }
      }
      if (extraItemLabel && context?.uiManager?.pushRewardFeed) {
        context.uiManager.pushRewardFeed({ id: 'chest_gear', label: extraItemLabel, text: 'Equipado', accent: '#38BDF8' });
      }
      if (context?.audioManager && typeof context.audioManager.playChestOpen === 'function') {
        context.audioManager.playChestOpen();
      }
      if (context?.audioManager && typeof context.audioManager.playZeldaItemFanfare === 'function') {
        context.audioManager.playZeldaItemFanfare('chest');
      } else if (context?.audioManager && typeof context.audioManager.playHeal === 'function') {
        context.audioManager.playHeal();
      }
      if (context?.vfxRenderer) {
        context.vfxRenderer.spawnImpact('parry_spark', this.pos.x + 24, this.pos.y + 18, { radius: 34, duration: 0.42 });
      }
      return null;
    }

    if (this.propType === 'door_portal') {
      if (this.returnToExterior && context && typeof context.exitInterior === 'function') {
        context.exitInterior();
        return null;
      }
      if (this.targetInterior && context && typeof context.enterInterior === 'function') {
        const retX = this.pos.x + this.width * 0.5 - 16;
        const retY = this.attachedToHouse
          ? (this.pos.y + 42)
          : (this.pos.y + this.height + 10);
        context.enterInterior(this.targetInterior, { x: retX, y: retY }, this.targetSpawnId || null);
        return null;
      }
      return 'La puerta permanece sellada por ahora.';
    }

    if (this.propType === 'stairs_portal') {
      if (this.targetInterior && context && typeof context.enterInterior === 'function') {
        context.enterInterior(this.targetInterior, null, this.targetSpawnId || 'default');
        return null;
      }
      return 'Las escaleras conectan con otra planta.';
    }
    if (this.propType === 'reading_lectern' || this.propType === 'tall_bookshelf') {
      if (context && typeof context.openObjectMenu === 'function') {
        context.openObjectMenu({
          stageModule: 'ArchiveStage',
          eyebrow: 'GRAN BIBLIOTECA',
          title: this.label || 'Códice Antiguo',
          accent: '#D4A349',
          plainText: this.loreText || 'Tomos de historia, arquitectura subterránea y tratados de la Reliquia.',
          audioManager: context.audioManager,
          qteEngine: context.qteEngine,
          actions: [{ label: 'CERRAR', primary: true, onClick: () => false }]
        });
        return null;
      }
      return this.loreText || 'Un volumen antiguo encuadernado en cuero y latón.';
    }

    if (this.propType === 'solar_seal') {
      if (this.isActivated) {
        return `${this.label || 'Sello Solar'} ya irradia en armonía con el cielo.`;
      }
      const phaseInfo = context?.worldClock && typeof context.worldClock.getPhaseInfo === 'function'
        ? context.worldClock.getPhaseInfo()
        : null;
      const reqPhase = String(this.requiredPhase || '').toLowerCase();
      const phaseMatches = Boolean(
        phaseInfo && reqPhase && (
          String(phaseInfo.id || '').toLowerCase() === reqPhase ||
          (reqPhase === 'night' && phaseInfo.isNight) ||
          (reqPhase === 'forge' && phaseInfo.isForge) ||
          (reqPhase === 'eclipse' && phaseInfo.isEclipse)
        )
      );
      if (phaseMatches) {
        return this._activateSolarSeal(stateManager, context);
      }
      return `Sello Solar dormido: espera a la fase "${this.requiredPhase || 'Noche'}" en una Fogata o golpéalo con ${this.requiredElement || 'tu Reliquia'}.`;
    }

    if (this.propType === 'ancient_mural' || this.propType === 'bookshelf') {
      const worldId = (stateManager && stateManager.get('current_world')) || 'cave_exit_intro';
      const isNew = !this.isActivated;
      this.isActivated = true;
      this.isConsumed = true;
      const unlockFn = () => {
        if (this.unlocksChapter && context?.journalSystem && typeof context.journalSystem.unlockParallelChapter === 'function') {
          context.journalSystem.unlockParallelChapter(this.unlocksChapter, true);
        }
        if (context?.journalSystem && typeof context.journalSystem.unlockSketch === 'function') {
          context.journalSystem.unlockSketch(
            this.propId,
            this.label || this.loreTitle || 'Mural Antiguo',
            this.sketchKind || 'sun_seal',
            this.loreText || 'Grabado geométrico de la antigua orden del Vínculo.',
            worldId
          );
        }
      };
      if (context && typeof context.openObjectMenu === 'function') {
        const isShelf = this.propType === 'bookshelf';
        context.openObjectMenu({
          stageModule: isShelf ? 'ArchiveStage' : 'MuralCleanStage',
          eyebrow: isShelf ? 'ARCHIVO Y MANUSCRITOS' : 'MURAL ANTIGUO',
          title: this.label || this.loreTitle || (isShelf ? 'Estantería' : 'Grabado Antiguo'),
          accent: this.runeColor || '#D4A349',
          plainText: this.loreText || 'Grabado geométrico de la antigua orden del Vínculo.',
          audioManager: context.audioManager,
          qteEngine: context.qteEngine,
          onStageComplete: () => {
            unlockFn();
            if (isNew && this.essenceReward > 0) context.skillTreeManager?.addEssence?.(this.essenceReward);
          },
          actions: [
            {
              label: 'REGISTRAR EN DIARIO',
              primary: true,
              onClick: () => {
                unlockFn();
                if (typeof context.openFullscreenJournal === 'function') {
                  context.openFullscreenJournal({ targetId: this.label || this.loreTitle || null, startAtEnd: isNew });
                }
              }
            }
          ]
        });
        return null;
      }
      unlockFn();
      return this.loreText || 'Boceto antiguo registrado en el Diario de Campo.';
    }

    if (this.propType === 'cozy_bed') {
      const phaseObj = context?.worldClock?.getPhaseInfo?.() || null;
      if (context && typeof context.openObjectMenu === 'function') {
        context.openObjectMenu({
          stageModule: 'BedRestStage',
          eyebrow: 'DESCANSO PROFUNDO',
          title: this.label || 'Lecho de Descanso',
          accent: '#D4A349',
          phaseIndex: phaseObj?.phaseIndex ?? 0,
          audioManager: context.audioManager,
          qteEngine: context.qteEngine,
          actions: [
            {
              label: 'DORMIR HASTA LA FASE ELEGIDA',
              primary: true,
              onClick: (stage) => {
                const phaseMap = ['day', 'dusk', 'night'];
                const targetPhase = phaseMap[stage?.selectedIdx || 0] || 'day';
                if (context?.restSystem?.performDeepRest) {
                  context.restSystem.performDeepRest(context, { targetPhase, isInn: false });
                } else {
                  const pl = player || context?.player;
                  if (pl) {
                    pl.health = pl.max_health;
                    pl.energy = pl.max_energy || 100;
                    pl.guard_meter = pl.max_guard || 100;
                  }
                }
                context?.uiManager?.pushRewardFeed?.({
                  id: 'bed_rest',
                  label: 'Sueño reparador',
                  text: 'Vitalidad y energía al máximo',
                  accent: '#34D399'
                });
              }
            }
          ]
        });
        return null;
      }
      const pl = player || context?.player;
      if (pl) {
        pl.health = pl.max_health;
        pl.energy = pl.max_energy || 100;
      }
      if (context?.audioManager?.playHeal) context.audioManager.playHeal();
      return null;
    }

    if (this.propType === 'forge_anvil_station') {
      if (context && typeof context.openShowcase === 'function') {
        context.openShowcase('forge', { prop: this });
      } else if (context && typeof context.openArtisanShop === 'function') {
        context.openArtisanShop({
          role: 'blacksmith',
          name: 'Yunque del Taller',
          shopTitle: 'YUNQUE INTERIOR · TEMPLE',
          shopSubtitle: 'Refuerza tu acero y guardia con Esencia Ancestral.'
        });
      }
      return null;
    }

    if (this.propType === 'dungeon_seal_altar') {
      const worldId = (stateManager && stateManager.get('current_world')) || '';
      if (this.isConsumed) {
        if (context?.uiManager?.pushRewardFeed) {
          context.uiManager.pushRewardFeed({ id: 'seal_done', label: 'Sello purificado', text: 'Recompensa obtenida', accent: '#34D399' });
        }
        return null;
      }
      if (this.sealedBy.length > 0 && context?.progressionManager && !context.progressionManager.areRequirementsMet(worldId, this.sealedBy)) {
        if (context?.audioManager?.playHitImpact) context.audioManager.playHitImpact('shield_bounce');
        context?.uiManager?.pushRewardFeed?.({
          id: 'seal_locked',
          label: 'Sello custodiado',
          text: 'Derrota al Guardián de la cueva',
          accent: '#FB923C'
        });
        return null;
      }
      if (context && typeof context.startCaveMinigame === 'function') {
        context.startCaveMinigame(this.caveId || worldId, (success) => {
          if (!success) return;
          this.isConsumed = true;
          this.isActivated = true;
          const rewardEss = this.essenceReward > 0 ? this.essenceReward : 35;
          if (context?.skillTreeManager) {
            context.skillTreeManager.addEssence(rewardEss);
            if (typeof context.skillTreeManager.addMasterySeals === 'function') {
              context.skillTreeManager.addMasterySeals(1);
            }
          }
          if (this.unlocksChapter && context?.journalSystem?.unlockParallelChapter) {
            context.journalSystem.unlockParallelChapter(this.unlocksChapter, true);
          }
          let eqName = '';
          if (context?.equipmentManager) {
            const cId = this.caveId || worldId;
            const caveRewardMap = {
              cave_ember_grotto: { mat: 'cinder_slag', matName: 'Escoria de Brasa', temper: 'temper_ember' },
              cave_mycelium_hollow: { mat: 'mycelium_resin', matName: 'Resina Micelar', temper: 'temper_sap' },
              cave_basalt_vault: { mat: 'basalt_core', matName: 'Núcleo de Basalto', temper: 'temper_wind' },
              cave_astral_sanctum: { mat: 'eclipse_quartz', matName: 'Cuarzo del Eclipse', temper: 'temper_obsidian' }
            };
            const cr = caveRewardMap[cId];
            if (cr) {
              context.equipmentManager.addMaterial?.(cr.mat, 1);
              context.equipmentManager.unlockTemper?.(cr.temper);
              context.uiManager?.pushRewardFeed?.({
                id: `cave_mat_${cr.mat}`,
                label: `${cr.matName} + Temple`,
                amount: 1,
                accent: this.runeColor || '#D4A349'
              });
            }
            if (this.grantsWeapon) {
              context.equipmentManager.unlockWeapon(this.grantsWeapon);
              context.equipmentManager.equipWeapon(this.grantsWeapon);
              eqName = context.equipmentManager.getWeapon()?.name || '';
              if (player && context.equipmentManager.getWeapon()?.enchantmentColor) {
                player.activeSwordTint = context.equipmentManager.getWeapon().enchantmentColor;
              }
            } else if (this.grantsShield) {
              context.equipmentManager.unlockShield(this.grantsShield);
              context.equipmentManager.equipShield(this.grantsShield);
              eqName = context.equipmentManager.getShield()?.name || '';
            }
          }
          if (context?.progressionManager && worldId) {
            context.progressionManager.registerLinkEvent(worldId, this.propId, context, {
              x: this.pos.x + this.width * 0.5,
              y: this.pos.y + 32
            });
          }
          if (typeof context.showMilestoneShowcase === 'function') {
            context.showMilestoneShowcase({
              kind: 'relic',
              eyebrow: 'MAZMORRA COMPLETADA',
              title: this.label || 'Reliquia de Cámara',
              subtitle: eqName
                ? `${eqName} · +1 Sello de Maestría · +${rewardEss} ✦`
                : `+1 Sello de Maestría · +${rewardEss} ✦ Esencia`,
              accent: this.runeColor || '#D4A349',
              isMobile: this._isMobileSession(context)
            });
          }
        });
        return null;
      }
      return null;
    }

    if (this.propType === 'root_totem') {
      return this.isActivated
        ? 'El tótem silvestre resuena con tus raíces.'
        : 'Tótem inestable: golpéalo con el poder de Raíces [Clic Der / K] para anclarlo.';
    }
    if (this.propType === 'kinetic_pillar') {
      return this.isActivated
        ? 'El pilar cinético vibra en sintonía.'
        : 'Pilar dormido: impáctalo con Embestida Cinética [Clic Der / K] para activarlo.';
    }
    if (this.propType === 'ether_pylon') {
      return this.isActivated
        ? 'El pilón voltaico canaliza corriente astral.'
        : 'Pilón apagado: energízalo con Éter Magnético [Clic Der / K] para completar el circuito.';
    }
    if (this.propType === 'runic_gate') {
      const worldId = stateManager ? stateManager.get('current_world') : null;
      if (worldId && context?.progressionManager) {
        const hintLow = (this.sealedHint || '').toLowerCase();
        const lockElem = hintLow.includes('raí') ? 'Raíces' : hintLow.includes('embest') ? 'Embestida' : hintLow.includes('éter') ? 'Éter' : 'Fuego';
        context.progressionManager.rememberLock(worldId, {
          id: this.propId,
          x: this.pos.x + this.width * 0.5,
          y: this.pos.y + this.height * 0.5,
          propType: this.propType,
          element: lockElem,
          label: this.label || 'Compuerta Sellada'
        });
      }
      return this.sealedHint || 'Esta compuerta rúnica está sellada por mecanismos de la zona.';
    }

    if (this.propType === 'world_portal') {
      if (stateManager && this.sealedBy.length > 0 && context && context.progressionManager) {
        const currentWorld = stateManager.get('current_world');
        if (currentWorld && !context.progressionManager.areRequirementsMet(currentWorld, this.sealedBy)) {
          if (context.audioManager) context.audioManager.playHitImpact('resisted');
          return this.sealedHint || `Portal sellado. Derrota al Guardián de esta región para liberar el paso hacia ${this.worldLabel}.`;
        }
        if (
          currentWorld &&
          typeof context.progressionManager.hasUnlockedWorldCore === 'function' &&
          !context.progressionManager.hasUnlockedWorldCore(currentWorld)
        ) {
          if (context.audioManager) context.audioManager.playHitImpact('resisted');
          return 'El portal rechaza tu paso: aún debes despertar el Núcleo Elemental de este mundo antes de avanzar.';
        }
      }
      if (stateManager) {
        if (this.isVictoryPortal) {
          const victoryHook = stateManager.get('victory_epilogue_hook');
          if (typeof victoryHook === 'function') {
            victoryHook({
              portalColor: this.portalColor,
              portalX: this.pos.x + this.width * 0.5,
              portalY: this.pos.y + this.height * 0.5
            });
            return null;
          }
        }
        const loadWorldHook = stateManager.get('load_world_hook');
        if (this.targetWorld && typeof loadWorldHook === 'function') {
          loadWorldHook(this.targetWorld, {
            spawnId: this.targetSpawnId,
            animated: true,
            portalColor: this.portalColor,
            worldLabel: this.worldLabel,
            portalX: this.pos.x + this.width * 0.5,
            portalY: this.pos.y + this.height * 0.5
          });
          return null;
        }
        const openHook = stateManager.get('open_sanctuary_hook');
        if (typeof openHook === 'function') {
          openHook('codex');
          return null;
        }
      }
      return `Portal del Atlas sintonizado hacia ${this.worldLabel}.`;
    }

    if (this.propType === 'custom_env_prop') {
      if (context && context.audioManager && typeof context.audioManager.playRunicResonance === 'function') {
        context.audioManager.playRunicResonance();
      }
      return this.loreText
        || (this.devDescription
          ? `[${this.label || this.customKey}] ${this.devDescription}`
          : `Objeto de ambiente: ${this.label || this.customKey}.`);
    }

    return null;
  }

  /**
   * Activa un mecanismo (`elemental_brazier`, `root_totem`, `kinetic_pillar`, `ether_pylon`)
   * respetando las reglas de 2ª generación (`timedGroup`, `sequenceGroup`) y disparando `registerLinkEvent`.
   * @private
   */
  _activateMechanismWithPuzzleRules(context, worldId, cx, cy, onVisualActivate) {
    if (this.isActivated) return;

    // Validar orden secuencial si el mecanismo pertenece a un `sequenceGroup`
    if (this.sequenceGroup && this.sequenceOrder > 1 && context?.entityManager) {
      const props = context.entityManager.getByTag('prop');
      const prevNotReady = props.some(
        (p) => p !== this && p.sequenceGroup === this.sequenceGroup && p.sequenceOrder < this.sequenceOrder && !p.isActivated
      );
      if (prevNotReady) {
        // Reiniciar el grupo secuencial sin castigo injusto
        for (let i = 0; i < props.length; i++) {
          if (props[i].sequenceGroup === this.sequenceGroup) {
            props[i].isActivated = false;
            if (worldId && context?.progressionManager?.resolvedLinks) {
              context.progressionManager.resolvedLinks.delete(`${worldId}:${props[i].propId}`);
            }
          }
        }
        if (context.audioManager) context.audioManager.playHitImpact('resisted');
        if (context.state) {
          context.state.set('active_dialogue', {
            speaker: 'SECUENCIA RÚNICA',
            text: `Orden incorrecto: activa las runas en secuencia I → II → III.`,
            timer: 3.0
          });
        }
        return;
      }
    }

    this.isActivated = true;
    this.flashTimer = 0.2;
    if (this.timedGroup) {
      this._decayTimer = this.decaySec;
    }
    if (typeof onVisualActivate === 'function') onVisualActivate();

    // Si pertenece a un grupo temporal y TODOS los miembros del mundo (incluso en otros chunks) están activos, sellar solución
    if (this.timedGroup && context?.entityManager && worldId && context?.progressionManager?.resolvedLinks) {
      const mates = context.entityManager.getByTag('prop').filter((p) => p.timedGroup === this.timedGroup);
      let expectedTotal = mates.length;
      if (context.chunkManager && context.chunkManager.chunkBlueprints) {
        let bpCount = 0;
        for (const list of context.chunkManager.chunkBlueprints.values()) {
          for (let i = 0; i < list.length; i++) {
            if (list[i]?.propConfig?.timedGroup === this.timedGroup) bpCount++;
          }
        }
        if (bpCount > expectedTotal) expectedTotal = bpCount;
      }
      if (mates.length >= expectedTotal && mates.length > 0 && mates.every((m) => m.isActivated)) {
        context.progressionManager.resolvedLinks.add(`${worldId}:${this.timedGroup}_solved`);
      }
    }

    if (context && context.progressionManager && worldId) {
      context.progressionManager.registerLinkEvent(worldId, this.propId, context, { x: cx, y: cy });
    }
  }

  /**
   * Armoniza activamente un Obelisco Rúnico (requiere despejar hostiles cercanos si se pulsa [E],
   * o golpear con el elemento inscrito), progresa la Triangulación 3/3 y guía al siguiente obelisco.
   * @private
   */
  _harmonizeObelisk(stateManager, context = null) {
    const player = (context && context.player) || (stateManager ? stateManager.get('player') : null);
    const cx = this.pos.x + this.width * 0.5;
    const cy = this.pos.y + this.height * 0.5;

    if (!this.isConsumed && context?.entityManager) {
      const enemies = context.entityManager.getByTag('enemy');
      const blockedByHostile = enemies.some((e) => !e.isDead && e.health > 0 && ((e.pos.x + e.width * 0.5 - cx) ** 2 + (e.pos.y + e.height * 0.5 - cy) ** 2) <= 116 * 116);
      if (blockedByHostile) {
        if (context.audioManager) context.audioManager.playHitImpact('resisted');
        return 'Energía interferida por enemigos cercanos: despeja el entorno antes de armonizar el obelisco.';
      }
    }

    this.isActivated = true;
    if (context && context.audioManager && typeof context.audioManager.playRunicResonance === 'function') {
      context.audioManager.playRunicResonance();
    }
    if (context && context.vfxRenderer) {
      context.vfxRenderer.spawnImpact('parry_spark', cx, cy - 10, { radius: 42, duration: 0.45 });
    }

    if (!this.isConsumed) {
      this.isConsumed = true;
      const reward = this.essenceReward > 0 ? this.essenceReward : 20;
      if (context && context.skillTreeManager) {
        context.skillTreeManager.addEssence(reward);
      }
      if (player) {
        const maxE = player.max_energy || player.maxEnergy || 100;
        player.health = Math.min(player.max_health, player.health + 1);
        player.energy = Math.min(maxE, player.energy + 50);
      }

      const worldId = stateManager ? stateManager.get('current_world') : null;
      if (worldId && context?.progressionManager && typeof context.progressionManager.registerObelisk === 'function') {
        const tri = context.progressionManager.registerObelisk(worldId, this.propId);
        // Proyectar haz hacia el siguiente obelisco pendiente del mundo
        if (!tri.justCompletedTriangulation && context.entityManager && context.vfxRenderer?.spawnLogicBeam) {
          const nextOb = context.entityManager.getByTag('prop').find((p) => p !== this && p.propType === 'runic_obelisk' && !p.isConsumed);
          if (nextOb) {
            context.vfxRenderer.spawnLogicBeam(cx, cy, nextOb.pos.x + nextOb.width * 0.5, nextOb.pos.y + nextOb.height * 0.5, this.runeColor);
          }
        }
        if (tri.justCompletedTriangulation && tri.bonus) {
          if (context.skillTreeManager && tri.bonus.bonusEssence > 0) {
            context.skillTreeManager.addEssence(tri.bonus.bonusEssence);
          }
          return `¡TRIANGULACIÓN ${tri.count}/${tri.required} COMPLETADA (${tri.bonus.title})! ${tri.bonus.summary} (+${reward + (tri.bonus.bonusEssence || 0)} ✦)`;
        }
        return `${this.loreText || 'Obelisco armonizado.'} (Triangulación ${tri.count}/${tri.required} · +1 ♥, +50 Energía, +${reward} ✦)`;
      }
      return `${this.loreText || 'Las runas del obelisco responden al Guantelete Elemental.'} (+1 Corazón, +50 Energía, +${reward} Esencia)`;
    }
    return this.loreText || 'El obelisco resuena en armonía con tu Guantelete.';
  }

  /**
   * Dibuja una sombra pixel-art escalonada bajo props terrestres visibles
   * (sustituye las sombras genéricas duplicadas en Renderer).
   * @private
   */
  _drawGroundShadow(ctx, x, y) {
    if (this.propType === 'cave_mouth' || this.propType === 'world_portal') return;
    const sw = Math.min(44, Math.max(20, Math.round(this.width * 0.62)));
    const sx = Math.round(x + this.width * 0.5 - sw * 0.5);
    const sy = Math.round(y + this.height - 6);
    ctx.fillStyle = 'rgba(11, 16, 29, 0.28)';
    ctx.fillRect(sx, sy, sw, 3);
    ctx.fillRect(sx + 3, sy + 3, Math.max(10, sw - 6), 1);
  }

  /**
   * Encola en segundo plano el horneado del sprite base de este prop antes de que entre en cámara,
   * eliminando picos por horneado perezoso durante la exploración.
   */
  warmSprites() {
    const t = this.propType;
    if (t === 'cave_mouth') {
      CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getCaveMouthSprite(), true);
    } else if (t === 'cliff_rock' || t === 'crystal_rock') {
      const isCrystal = t === 'crystal_rock';
      CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getCliffRockSprite(isCrystal), true);
    } else if (t === 'broken_statue') {
      const tint = this.biomeTint;
      CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getBrokenStatueSprite(tint), true);
    } else if (t === 'rusted_greatsword') {
      CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getRustedGreatswordSprite(), true);
    } else if (t === 'runic_obelisk') {
      const col = this.runeColor;
      const curAct = Boolean(this.isActivated || this.playerNearby);
      CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getRunicObeliskSprite(curAct, col), true);
      CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getRunicObeliskSprite(!curAct, col), false);
    } else if (t === 'watchtower') {
      const tint = this.biomeTint;
      const curAct = Boolean(this.isActivated || this.playerNearby);
      CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getWatchtowerSprite(tint, curAct), true);
      CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getWatchtowerSprite(tint, !curAct), false);
    } else if (t === 'world_portal') {
      const col = this.portalColor;
      CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getWorldPortalSprite(col), true);
    } else if (t === 'elemental_brazier') {
      const curAct = Boolean(this.isActivated);
      CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getBrazierSprite(curAct), true);
      if (!curAct) CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getBrazierSprite(true), false);
    } else if (t === 'root_totem') {
      const curAct = Boolean(this.isActivated);
      CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getRootTotemSprite(curAct), true);
      if (!curAct) CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getRootTotemSprite(true), false);
    } else if (t === 'kinetic_barrier') {
      CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getKineticBarrierSprite(false), true);
    } else if (t === 'kinetic_pillar') {
      const curAct = Boolean(this.isActivated);
      CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getKineticPillarSprite(curAct), true);
      if (!curAct) CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getKineticPillarSprite(true), false);
    } else if (t === 'ether_pylon') {
      const curAct = Boolean(this.isActivated);
      CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getEtherPylonSprite(curAct), true);
      if (!curAct) CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getEtherPylonSprite(true), false);
    } else if (t === 'runic_gate') {
      const col = this.runeColor || '#38bdf8';
      CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getRunicGateSprite(col), true);
    } else if (t === 'weapon_shrine') {
      const col = this.runeColor || '#facc15';
      const curCon = Boolean(this.isConsumed);
      CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getWeaponShrineSprite(curCon, col), true);
      if (!curCon) CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getWeaponShrineSprite(true, col), false);
    } else if (t === 'sanctuary_altar') {
      const w = this.width;
      const h = this.height;
      CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getSanctuaryAltarSprite(w, h), true);
    } else if (t === 'horde_totem' || t === 'horde_stela') {
      const w = this.width;
      const h = this.height;
      CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getHordeTotemSprite(w, h), true);
    } else if (t === 'relic_pedestal') {
      const w = this.width;
      const h = this.height;
      CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getRelicPedestalSprite(w, h), true);
      if (!this.isConsumed) {
        const elemKey = String(this.grantsElement || 'Fuego').toLowerCase();
        const orbTag = (elemKey.includes('raí') || elemKey.includes('rai') || elemKey.includes('plant'))
          ? 'roots'
          : (elemKey.includes('embest') || elemKey.includes('kinet') || elemKey.includes('cin'))
            ? 'kin'
            : (elemKey.includes('éter') || elemKey.includes('eter') || elemKey.includes('astral'))
              ? 'ether'
              : 'fire';
        CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getRelicOrbSprite(orbTag), true);
      }
    } else if (t === 'hazard_vent') {
      const kind = this.hazardKind;
      const phase = this._hazardPhase;
      CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getHazardVentSprite(kind, phase), true);
    } else if (t === 'cracked_rock') {
      CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getCrackedRockSprite(false), true);
    } else if (t === 'burnable_vines') {
      CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getBurnableVinesSprite('idle'), true);
    } else if (t === 'starter_sword') {
      CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getStarterSwordStoneSprite(), true);
      if (!this.isConsumed) {
        CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getStarterSwordBladeSprite(), true);
      }
    } else if (t === 'campfire_clock') {
      CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getCampfireStrip(), true);
    } else if (t === 'solar_seal') {
      const curAct = Boolean(this.isActivated);
      const col = this.runeColor || '#D4A349';
      CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getSolarSealSprite(curAct, col), true);
      if (!curAct) CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getSolarSealSprite(true, col), false);
    } else if (t === 'ancient_mural') {
      const curAct = Boolean(this.isActivated);
      const col = this.runeColor || '#D4A349';
      CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getAncientMuralSprite(curAct, col), true);
      if (!curAct) CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getAncientMuralSprite(true, col), false);
    } else if (t === 'signpost') {
      CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getSignpostSprite(), true);
    } else if (t === 'banner_pole') {
      CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getBannerPoleSprite(), true);
    } else if (t === 'stone_lantern') {
      CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getStoneLanternSprite(false), true);
      CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getStoneLanternSprite(true), false);
    } else if (t === 'water_fountain') {
      CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getWaterFountainSprite(), true);
    } else if (t === 'treasure_chest') {
      CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getTreasureChestStrip(), true);
    } else if (t === 'cave_stalactite') {
      const bm = this.biome || 'cave_grotto';
      CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getCaveFormationSprite(bm, false), true);
    } else if (t === 'cave_stalagmite') {
      const bm = this.biome || 'cave_grotto';
      CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getCaveFormationSprite(bm, true), true);
    } else if (t === 'cave_brazier') {
      CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getCampfireStrip(), false);
    } else if (t === 'push_block' || t === 'breakable_crate') {
      CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getInteractiveWorldPropSprite(t, false), true);
    } else if (t === 'door_portal') {
      const st = this.doorStyle || 'cave_entrance';
      const bm = this.biome || 'cave_exit_intro';
      CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getDoorPortalSprite(st, bm), true);
    }
  }

  /**
   * Renderizado 2D Pixel-Art 16-bit de alta limpieza con indicadores contextuales y sombras únicas.
   * @param {CanvasRenderingContext2D} ctx
   */
  draw(ctx) {
    if (this.isDead) return;
    if ((this.propType === 'cracked_rock' || this.propType === 'burnable_vines') && this.isConsumed) {
      return;
    }

    const x = Math.round(this.pos.x + (this._animShakeX || 0));
    const y = Math.round(this.pos.y + (this._animOffsetY || 0));

    if (
      this.propType === 'quench_trough' ||
      this.propType === 'alchemy_alembic' ||
      this.propType === 'herb_drying_rack' ||
      this.propType === 'elixir_shelf' ||
      this.propType === 'mortar_station' ||
      this.propType === 'inn_hearth_pot' ||
      this.propType === 'rumor_board' ||
      this.propType === 'inn_counter' ||
      this.propType === 'cartography_table' ||
      this.propType === 'monument_rubbing_desk' ||
      this.propType === 'astrolabe_stand' ||
      this.propType === 'mineral_vein' ||
      this.propType === 'wall_sconce' ||
      this.propType === 'wall_window' ||
      this.propType === 'floor_skylight' ||
      this.propType === 'stairs_portal' ||
      this.propType === 'reading_lectern' ||
      this.propType === 'tall_bookshelf' ||
      this.propType === 'interior_balustrade' ||
      this.propType === 'interior_arch'
    ) {
      if (!this.isFloorProp && this.propType !== 'wall_sconce' && this.propType !== 'wall_window') {
        this._drawGroundShadow(ctx, x, y);
      }
      this._drawModernWorldProp(ctx, x, y);
      return;
    }

    if (this.propType === 'cave_mouth') {
      const spr = CelSpriteAtlas.getCaveMouthSprite();
      if (spr) ctx.drawImage(spr, x, y);
      const pulse = 0.14 + Math.sin(this.animClock) * 0.05;
      ctx.save();
      ctx.globalAlpha = pulse;
      ctx.fillStyle = '#c084fc';
      ctx.fillRect(x + 62, y + 114, 68, 18);
      ctx.restore();
      return;
    }

    this._drawGroundShadow(ctx, x, y);

    if (this.propType === 'cliff_rock' || this.propType === 'crystal_rock') {
      const spr = CelSpriteAtlas.getCliffRockSprite(this.propType === 'crystal_rock');
      if (spr) ctx.drawImage(spr, x, y);
      return;
    }

    if (this.propType === 'broken_statue') {
      const spr = CelSpriteAtlas.getBrokenStatueSprite(this.biomeTint);
      if (spr) ctx.drawImage(spr, x, y);
    } else if (this.propType === 'rusted_greatsword') {
      const spr = CelSpriteAtlas.getRustedGreatswordSprite();
      if (spr) ctx.drawImage(spr, x, y);
    } else if (this.propType === 'runic_obelisk') {
      const spr = CelSpriteAtlas.getRunicObeliskSprite(this.isActivated || this.playerNearby, this.runeColor);
      if (spr) ctx.drawImage(spr, x, y);
      if (this.isActivated || this.playerNearby) {
        const pulse = 0.18 + Math.sin(this.animClock * 1.4) * 0.08;
        ctx.save();
        ctx.globalAlpha = pulse;
        ctx.fillStyle = this.runeColor;
        ctx.fillRect(x + 12, y + 16, 32, 42);
        ctx.restore();
      }
    } else if (this.propType === 'watchtower') {
      const spr = CelSpriteAtlas.getWatchtowerSprite(this.biomeTint, this.isActivated || this.playerNearby);
      if (spr) ctx.drawImage(spr, x, y);
      if (this.isActivated || this.playerNearby) {
        const pulse = (this.isActivated ? 0.28 : 0.16) + Math.sin(this.animClock * 1.5) * 0.10;
        const beamCol = this.runeColor || '#D4A349';
        ctx.save();
        ctx.globalAlpha = pulse;
        ctx.fillStyle = beamCol;
        ctx.fillRect(x + 22, y + 12, 20, 12);
        if (this.isActivated) {
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = 0.18 + Math.sin(this.animClock * 1.9) * 0.08;
          ctx.fillRect(x + 26, y - 54, 12, 66);
          ctx.fillStyle = '#EED6A1';
          ctx.globalAlpha = 0.26;
          ctx.fillRect(x + 30, y - 48, 4, 58);
        }
        ctx.restore();
      }
    } else if (this.propType === 'world_portal') {
      const spr = CelSpriteAtlas.getWorldPortalSprite(this.portalColor);
      if (spr) {
        ctx.save();
        if (this._isPortalSealed) ctx.globalAlpha = 0.55;
        ctx.drawImage(spr, x, y);
        ctx.restore();
      }
      if (this._isPortalSealed) {
        ctx.save();
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x + 16, y + 18);
        ctx.lineTo(x + 60, y + 58);
        ctx.moveTo(x + 60, y + 18);
        ctx.lineTo(x + 16, y + 58);
        ctx.stroke();
        ctx.restore();
      } else {
        const pulse = 0.22 + Math.sin(this.animClock * 1.6) * 0.1;
        ctx.save();
        ctx.strokeStyle = this.portalColor;
        ctx.globalAlpha = pulse;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(x + 38, y + 40, Math.round(29 + Math.sin(this.animClock) * 2), 19, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    } else if (this.propType === 'elemental_brazier') {
      const spr = CelSpriteAtlas.getBrazierSprite(this.isActivated);
      if (spr) ctx.drawImage(spr, x, y);
    } else if (this.propType === 'root_totem') {
      const spr = CelSpriteAtlas.getRootTotemSprite(this.isActivated);
      if (spr) ctx.drawImage(spr, x, y);
    } else if (this.propType === 'kinetic_barrier') {
      const spr = CelSpriteAtlas.getKineticBarrierSprite(this.flashTimer > 0);
      if (spr) ctx.drawImage(spr, x, y);
      return;
    } else if (this.propType === 'kinetic_pillar') {
      const spr = CelSpriteAtlas.getKineticPillarSprite(this.isActivated);
      if (spr) ctx.drawImage(spr, x, y);
    } else if (this.propType === 'ether_pylon') {
      const spr = CelSpriteAtlas.getEtherPylonSprite(this.isActivated);
      if (spr) ctx.drawImage(spr, x, y);
    } else if (this.propType === 'runic_gate') {
      const spr = CelSpriteAtlas.getRunicGateSprite(this.runeColor || '#38bdf8');
      if (spr) ctx.drawImage(spr, x, y);
    } else if (this.propType === 'weapon_shrine') {
      const spr = CelSpriteAtlas.getWeaponShrineSprite(this.isConsumed, this.runeColor || '#facc15');
      if (spr) ctx.drawImage(spr, x, y);
    } else if (this.propType === 'hazard_vent') {
      const spr = CelSpriteAtlas.getHazardVentSprite(this.hazardKind, this._hazardPhase);
      if (spr) ctx.drawImage(spr, x, y);
      if (this._hazardPhase === 'telegraph') {
        const cx = x + this.width * 0.5;
        const cy = y + this.height * 0.5;
        ctx.save();
        ctx.strokeStyle = this.hazardKind === 'storm_coil' ? '#e879f9' : '#fb923c';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.arc(cx, cy, this.hazardRadius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      return;
    } else if (this.propType === 'cracked_rock') {
      this._drawCrackedRock(ctx, x, y);
      return;
    } else if (this.propType === 'burnable_vines') {
      this._drawBurnableVines(ctx, x, y);
      return;
    } else if (this.propType === 'relic_pedestal') {
      this._drawRelicPedestal(ctx, x, y);
    } else if (this.propType === 'starter_sword') {
      this._drawStarterSword(ctx, x, y);
    } else if (this.propType === 'sanctuary_altar') {
      this._drawSanctuaryAltar(ctx, x, y);
    } else if (this.propType === 'horde_totem') {
      this._drawHordeTotem(ctx, x, y);
    } else if (this.propType === 'campfire_clock') {
      const clk = CelSpriteAtlas.renderClockSec + this.animClock;
      const fIdx = Math.floor(clk * 7.5) & 3;
      const sheet = typeof CelSpriteAtlas.getCampfireStrip === 'function'
        ? CelSpriteAtlas.getCampfireStrip()
        : null;
      if (sheet) {
        ctx.drawImage(sheet, fIdx * 48, 0, 48, 48, x, y, 48, 48);
      } else {
        const spr = CelSpriteAtlas.getCampfireSprite(true);
        if (spr) ctx.drawImage(spr, x, y);
      }
      // 3 brasas finas ascendentes pixel-art (cero rectángulo translúcido cuadrado sobre la piedra)
      const prevA = ctx.globalAlpha;
      for (let e = 0; e < 3; e++) {
        const p = (clk * (0.62 + e * 0.14) + e * 0.33) % 1;
        ctx.globalAlpha = (1 - p) * (1 - p);
        ctx.fillStyle = e === 0 ? '#FFF7E0' : '#E06D3B';
        const ex = Math.round(x + 23 + Math.sin(clk * 3.8 + e * 2.1) * (4 + p * 3));
        const ey = Math.round(y + 15 - p * 20);
        ctx.fillRect(ex, ey, 2, 2);
      }
      ctx.globalAlpha = prevA;
    } else if (this.propType === 'solar_seal') {
      const spr = CelSpriteAtlas.getSolarSealSprite(this.isActivated, this.runeColor || '#D4A349');
      if (spr) ctx.drawImage(spr, x, y);
      if (this.isActivated) {
        const clk = CelSpriteAtlas.renderClockSec + this.animClock;
        const bob = Math.round(Math.sin(clk * 3) * 2);
        ctx.fillStyle = '#E6D3A3';
        ctx.fillRect(x + 22, y + 16 + bob, 4, 4);
      }
    } else if (this.propType === 'ancient_mural') {
      const spr = CelSpriteAtlas.getAncientMuralSprite(this.isActivated, this.runeColor || '#D4A349');
      if (spr) ctx.drawImage(spr, x, y);
    } else if (this.propType === 'signpost') {
      const spr = CelSpriteAtlas.getSignpostSprite();
      if (spr) ctx.drawImage(spr, x, y);
    } else if (this.propType === 'banner_pole') {
      const spr = CelSpriteAtlas.getBannerPoleSprite();
      if (spr) ctx.drawImage(spr, x, y);
      // Tela ondeando al viento
      const clk = CelSpriteAtlas.renderClockSec + this.animClock;
      const w1 = Math.round(Math.sin(clk * 4.2) * 2);
      const w2 = Math.round(Math.sin(clk * 4.2 - 0.8) * 3.2);
      ctx.fillStyle = INK;
      ctx.fillRect(x + 17, y + 11, 14 + w1, 12);
      ctx.fillStyle = this.bannerColor || '#B8734B';
      ctx.fillRect(x + 18, y + 12, 12 + w1, 10);
      ctx.fillRect(x + 18, y + 22, 10 + w2, 10);
      ctx.fillStyle = '#C8A25A';
      ctx.fillRect(x + 18, y + 16, 10 + w1, 2);
    } else if (this.propType === 'stone_lantern') {
      const lit = Boolean(this._lanternLit || this.isActivated);
      const spr = CelSpriteAtlas.getStoneLanternSprite(lit);
      if (spr) ctx.drawImage(spr, x, y);
      if (lit) {
        // Destello cálido contenido únicamente en el cristal interior (sin caja cuadrada externa)
        const clk = CelSpriteAtlas.renderClockSec + this.animClock;
        ctx.fillStyle = '#E09F6B';
        ctx.fillRect(x + 14, y + 17, 8, 8);
        ctx.fillStyle = '#FFF7E0';
        ctx.fillRect(x + 16, y + 18 + (Math.sin(clk * 6) > 0 ? 0 : 1), 4, 4);
      }
    } else if (this.propType === 'water_fountain') {
      const spr = CelSpriteAtlas.getWaterFountainSprite();
      if (spr) ctx.drawImage(spr, x, y);
      // Ondas concéntricas y gotas animadas
      const clk = CelSpriteAtlas.renderClockSec + this.animClock;
      const rp = (clk * 0.8) % 1;
      ctx.strokeStyle = `rgba(230, 236, 242, ${(1 - rp) * 0.55})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(x + 32, y + 35, 8 + rp * 16, 4 + rp * 7, 0, 0, Math.PI * 2);
      ctx.stroke();
      const dropY = Math.round(y + 6 + ((clk * 1.4) % 1) * 18);
      ctx.fillStyle = '#E0F2FE';
      ctx.fillRect(x + 24, dropY, 2, 3);
      ctx.fillRect(x + 38, dropY + 2, 2, 3);
    } else if (this.propType === 'treasure_chest') {
      const open = Boolean(this.isConsumed || this.isActivated);
      const strip = CelSpriteAtlas.getTreasureChestStrip();
      if (strip && this._chestAnimator) {
        if (open && !this._chestAnimator.playing && this._chestAnimator.frameIndex === 0) {
          this._chestAnimator.setFrame(4);
        }
        this._chestAnimator.draw(ctx, strip, x, y);
      } else {
        const spr = CelSpriteAtlas.getTreasureChestSprite(open);
        if (spr) ctx.drawImage(spr, x, y);
      }
      if (!open) {
        const clk = CelSpriteAtlas.renderClockSec + this.animClock;
        if (Math.sin(clk * 3.6) > 0.78) {
          ctx.fillStyle = '#E6D3A3';
          ctx.fillRect(x + 23, y + 12, 2, 5);
          ctx.fillRect(x + 21, y + 14, 6, 2);
        }
      }
    } else if (this.propType === 'cave_stalactite') {
      const spr = CelSpriteAtlas.getCaveFormationSprite(this.biome || 'cave_grotto', false);
      if (spr) ctx.drawImage(spr, x, y);
    } else if (this.propType === 'cave_stalagmite') {
      const spr = CelSpriteAtlas.getCaveFormationSprite(this.biome || 'cave_grotto', true);
      if (spr) ctx.drawImage(spr, x, y);
    } else if (this.propType === 'cave_brazier') {
      // Pedestal de hierro + llama de 4 frames si está encendido
      ctx.fillStyle = 'rgba(13, 19, 28, 0.42)';
      ctx.fillRect(x + 6, y + 36, 24, 6);
      ctx.fillStyle = INK;
      ctx.fillRect(x + 8, y + 18, 20, 22);
      ctx.fillStyle = '#334155';
      ctx.fillRect(x + 10, y + 20, 16, 18);
      ctx.fillStyle = '#475569';
      ctx.fillRect(x + 10, y + 20, 16, 4);
      ctx.fillStyle = '#192330';
      ctx.fillRect(x + 12, y + 24, 12, 6);
      if (this.isActivated) {
        const clk = CelSpriteAtlas.renderClockSec + this.animClock;
        const fIdx = Math.floor(clk * 8) & 3;
        const strip = CelSpriteAtlas.getTorchFlameStrip();
        if (strip) ctx.drawImage(strip, fIdx * 12, 0, 12, 16, x + 12, y + 4, 12, 16);
      }
    } else if (this.propType === 'push_block' || this.propType === 'breakable_crate') {
      const spr = CelSpriteAtlas.getInteractiveWorldPropSprite(this.propType, Boolean(this.isActivated));
      if (spr) ctx.drawImage(spr, x, y);
    } else if (this.propType === 'restoration_site') {
      // Sitio de restauración de aldea: ruina apagada vs gran farol restaurado
      const spr = CelSpriteAtlas.getStoneLanternSprite(Boolean(this.isActivated));
      if (spr) ctx.drawImage(spr, x + 6, y - 6);
      if (!this.isActivated) {
        ctx.fillStyle = '#D4A349';
        ctx.fillRect(x + 22, y + 12 + Math.round(Math.sin(CelSpriteAtlas.renderClockSec * 3) * 2), 4, 4);
      }
    } else if (
      this.propType === 'wooden_table' ||
      this.propType === 'bookshelf' ||
      this.propType === 'cozy_bed' ||
      this.propType === 'hearth_fireplace' ||
      this.propType === 'forge_anvil_station' ||
      this.propType === 'woven_rug' ||
      this.propType === 'weapon_rack'
    ) {
      const spr = CelSpriteAtlas.getInteriorFurnitureSprite(this.propType, this.biome || 'interior_wood');
      if (spr) ctx.drawImage(spr, x, y);
      if (this.propType === 'hearth_fireplace') {
        const clk = CelSpriteAtlas.renderClockSec + this.animClock;
        const fl = Math.round(Math.sin(clk * 7.5));
        // Rebote cálido sobrio de 2 bandas en el piso + llama pixel-art de 3 tonos
        ctx.fillStyle = 'rgba(224, 109, 59, 0.14)';
        ctx.fillRect(x + 14, y + 40, 44, 16);
        ctx.fillStyle = 'rgba(224, 159, 107, 0.16)';
        ctx.fillRect(x + 22, y + 44, 28, 8);
        ctx.fillStyle = '#E06D3B';
        ctx.fillRect(x + 30, y + 36 - (fl & 1), 12, 10 + (fl & 1));
        ctx.fillStyle = '#E09F6B';
        ctx.fillRect(x + 32 + (fl > 0 ? 1 : 0), y + 38, 8, 7);
        ctx.fillStyle = '#FFF7E0';
        ctx.fillRect(x + 34, y + 40, 4, 4);
      }
    } else if (this.propType === 'dungeon_seal_altar') {
      const altarSpr = CelSpriteAtlas.getSanctuaryAltarSprite(64, 72);
      if (altarSpr) ctx.drawImage(altarSpr, x, y, 64, 72);
      const col = this.runeColor || '#D4A349';
      const clk = CelSpriteAtlas.renderClockSec + this.animClock;
      const bob = Math.round(Math.sin(clk * 2.6) * 3);
      if (!this.isConsumed) {
        ctx.fillStyle = col;
        ctx.fillRect(x + 25, y + 10 + bob, 14, 14);
        ctx.fillStyle = '#FEF08A';
        ctx.fillRect(x + 29, y + 14 + bob, 6, 6);
      }
    } else if (this.propType === 'door_portal') {
      const st = this.doorStyle || 'cave_entrance';
      const spr = CelSpriteAtlas.getDoorPortalSprite(st, this.biome || 'cave_exit_intro');
      if (spr) ctx.drawImage(spr, x, y);
      const clk = CelSpriteAtlas.renderClockSec + this.animClock;
      if (st === 'cave_entrance') {
        const glowA = 0.14 + Math.sin(clk * 2.2) * 0.08;
        ctx.fillStyle = `rgba(212, 163, 73, ${glowA})`;
        ctx.fillRect(x + 9, y + 38, 6, 8);
        ctx.fillRect(x + 65, y + 38, 6, 8);
      } else if (st === 'house_threshold' || st === 'house_door') {
        const spillA = 0.12 + Math.sin(clk * 1.8) * 0.06;
        ctx.fillStyle = `rgba(230, 211, 163, ${spillA})`;
        ctx.fillRect(x + 14, y + 28, 28, 12);
      }
    } else if (this.propType === 'custom_env_prop') {
      const customImg = CelSpriteAtlas.getCustomTextureImage(this.textureUrl);
      if (customImg) {
        ctx.drawImage(customImg, x, y, this.width, this.height);
      } else {
        const placeholder = CelSpriteAtlas.getCustomPropPlaceholderSprite(this.width, this.height, this.tintColor);
        if (placeholder) ctx.drawImage(placeholder, x, y, this.width, this.height);
      }
    }

    if (
      this.playerNearby &&
      !(this.propType === 'custom_env_prop' && !this.isInteractableProp) &&
      !((this.propType === 'relic_pedestal' || this.propType === 'starter_sword' || this.propType === 'treasure_chest') && this.isConsumed)
    ) {
      this._drawPromptBadge(ctx, x + this.width / 2, y - 8);
    }
  }

  /** @private */
  _drawCrackedRock(ctx, x, y) {
    const sprite = CelSpriteAtlas.getCrackedRockSprite(this.flashTimer > 0);
    if (sprite) ctx.drawImage(sprite, Math.round(x), Math.round(y));
  }

  /** @private */
  _drawBurnableVines(ctx, x, y) {
    const state = this.flashTimer > 0 ? 'hit' : (this.isBurning ? 'burn' : 'idle');
    const sprite = CelSpriteAtlas.getBurnableVinesSprite(state);
    if (!sprite) return;

    if (this.isBurning) {
      ctx.save();
      ctx.globalAlpha = Math.max(0.1, 1 - this.burnProgress);
      ctx.drawImage(sprite, Math.round(x), Math.round(y));
      ctx.restore();
    } else {
      ctx.drawImage(sprite, Math.round(x), Math.round(y));
    }
  }

  /** @private */
  _drawRelicPedestal(ctx, x, y) {
    const baseSprite = CelSpriteAtlas.getRelicPedestalSprite(this.width, this.height);
    if (baseSprite) ctx.drawImage(baseSprite, Math.round(x), Math.round(y));

    // Si aún no ha sido absorbido, dibujar faro vertical cromático + Orbe Elemental flotando
    if (!this.isConsumed) {
      const elemKey = String(this.grantsElement || 'Fuego').toLowerCase();
      const isRoots = elemKey.includes('raí') || elemKey.includes('rai') || elemKey.includes('plant');
      const isKin = elemKey.includes('embest') || elemKey.includes('kinet') || elemKey.includes('cin');
      const isEther = elemKey.includes('éter') || elemKey.includes('eter') || elemKey.includes('astral');
      const beamHex = isRoots ? '#4ade80' : isKin ? '#38bdf8' : isEther ? '#c084fc' : '#fb923c';
      const orbHi = isRoots ? '#86efac' : isKin ? '#67e8f9' : isEther ? '#e879f9' : '#fb923c';
      const orbTag = isRoots ? 'roots' : isKin ? 'kin' : isEther ? 'ether' : 'fire';

      const rx = Math.round(x);
      const ry = Math.round(y);
      const pulse = 0.24 + Math.sin(this.animClock * 1.8) * 0.10;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = pulse;
      ctx.fillStyle = beamHex;
      ctx.fillRect(rx + 18, ry - 92, 20, 108);
      ctx.globalAlpha = pulse * 0.85;
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(rx + 25, ry - 86, 6, 100);
      ctx.globalAlpha = 1;
      // Chispas ascendentes pixel-art
      for (let i = 0; i < 3; i++) {
        const lift = ((this.animClock * 16 + i * 28) % 84);
        const sx = rx + 22 + ((i * 7) % 13);
        const sy = Math.round(ry + 10 - lift);
        ctx.fillStyle = i % 2 === 0 ? '#fef08a' : orbHi;
        ctx.fillRect(sx, sy, 2, 2);
      }
      ctx.restore();

      const orbSprite = CelSpriteAtlas.getRelicOrbSprite(orbTag);
      const floatY = Math.round(y + 6 + Math.sin(this.animClock * 1.4) * 3);
      if (orbSprite) ctx.drawImage(orbSprite, Math.round(x + (this.width - 24) * 0.5), floatY);
    }
  }

  /**
   * Dibuja la base rúnica musgosa y la Espada del Alba clavada frente a la salida de la cueva.
   * Cuando el jugador la empuña (`isConsumed === true`), permanece la losa rúnica vacía en el suelo.
   * @private
   */
  _drawStarterSword(ctx, x, y) {
    const rx = Math.round(x);
    const ry = Math.round(y);
    const stoneBase = CelSpriteAtlas.getStarterSwordStoneSprite();
    if (stoneBase) ctx.drawImage(stoneBase, rx, ry);

    if (!this.isConsumed) {
      const pulse = 0.22 + Math.sin(this.animClock * 2.1) * 0.1;
      const hover = Math.round(Math.sin(this.animClock * 2.0));
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = pulse * 0.85;
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(rx + 18, ry - 26, 12, 66);
      ctx.globalAlpha = pulse * 0.7;
      ctx.fillStyle = '#facc15';
      ctx.fillRect(rx + 22, ry - 18, 4, 54);
      ctx.restore();

      const bladeSprite = CelSpriteAtlas.getStarterSwordBladeSprite();
      if (bladeSprite) ctx.drawImage(bladeSprite, rx, ry + hover);

      // Destello pixelado de 4 puntas junto a la guarda
      const gl = (Math.floor(this.animClock * 3) % 2 === 0);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(gl ? rx + 31 : rx + 14, ry + 11 + hover, 2, 2);
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(gl ? rx + 13 : rx + 33, ry + 26 + hover, 2, 2);
    }
  }

  /** @private */
  _drawSanctuaryAltar(ctx, x, y) {
    const altarSprite = CelSpriteAtlas.getSanctuaryAltarSprite(this.width, this.height);
    if (altarSprite) ctx.drawImage(altarSprite, Math.round(x), Math.round(y));

    // Runas cian y doradas resplandecientes en fillRect entero
    const glow = 0.65 + Math.sin(this.animClock) * 0.35;
    const rx = Math.round(x);
    const ry = Math.round(y);
    ctx.save();
    ctx.globalAlpha = glow;
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(rx + 33, ry + 40, 3, 32);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(rx + 41, ry + 40, 3, 32);
    ctx.restore();
  }

  /** @private */
  _drawHordeTotem(ctx, x, y) {
    const totemSprite = CelSpriteAtlas.getHordeTotemSprite(this.width, this.height);
    if (totemSprite) ctx.drawImage(totemSprite, Math.round(x), Math.round(y));

    // Emblema pixelado romboidal carmesí/dorado
    const pulse = 0.7 + Math.sin(this.animClock * 1.5) * 0.3;
    const tx = Math.round(x + 28);
    const ty = Math.round(y + 34);
    ctx.save();
    ctx.globalAlpha = pulse;
    ctx.fillStyle = '#facc15';
    ctx.fillRect(tx - 1, ty - 11, 2, 22);
    ctx.fillRect(tx - 6, ty - 6, 12, 12);
    ctx.fillStyle = '#f43f5e';
    ctx.fillRect(tx - 4, ty - 4, 8, 8);
    ctx.fillRect(tx - 2, ty - 8, 4, 16);
    ctx.restore();
  }

  /**
   * Activa un Sello Solar (`solar_seal`), entrega Esencia, registra la entrada de Diario
   * y dispara un SeamlessBeat o evento de enlace si está configurado.
   * @private
   */
  _activateSolarSeal(stateManager, context = null) {
    if (this.isActivated) return null;
    this.isActivated = true;
    this.isConsumed = true;
    const reward = this.essenceReward || 24;
    if (context?.skillTreeManager) {
      context.skillTreeManager.addEssence(reward);
    }
    const worldId = (stateManager && stateManager.get('current_world')) || 'cave_exit_intro';
    if (context?.journalSystem && typeof context.journalSystem.addChronicle === 'function') {
      context.journalSystem.addChronicle(
        `solar_seal_${this.propId}`,
        `Resonancia: ${this.label || 'Sello Solar'}`,
        `Al alinear el ${this.label || 'Sello Solar'} con la energía correcta, la piedra respondió con un destello ancestral.`,
        worldId
      );
    }
    if (this.linkTarget && context?.progressionManager) {
      context.progressionManager.registerLinkEvent(worldId, this.linkTarget, context, {
        x: this.pos.x + this.width * 0.5,
        y: this.pos.y + this.height * 0.5
      });
    }
    if (context?.cinematicDirector && typeof context.cinematicDirector.triggerSeamlessBeat === 'function') {
      context.cinematicDirector.triggerSeamlessBeat(
        this.pos.x + this.width * 0.5,
        this.pos.y + this.height * 0.5,
        1.5,
        this.label || 'Sello Solar',
        context
      );
    }
    if (context?.audioManager && typeof context.audioManager.playRunicResonance === 'function') {
      context.audioManager.playRunicResonance();
    }
    if (context?.vfxRenderer) {
      context.vfxRenderer.spawnImpact('parry_spark', this.pos.x + this.width * 0.5, this.pos.y + 24, { radius: 38, duration: 0.42 });
    }
    return `¡${this.label || 'Sello Solar'} despertado! (+${reward} ✦ Esencia).`;
  }

  /**
   * Dibuja una insignia flotante limpia indicando "[E]" en PC o "USAR" en móvil.
   * @private
   */
  _drawPromptBadge(ctx, cx, topY) {
    const isTouch = CelSpriteAtlas.isTouchMode;
    // En móvil táctil la píldora inferior dedicada ya muestra la acción: evitar duplicidad visual sobre el sprite
    if (isTouch) return;
    const prefix = '[E]';
    let action = isTouch ? 'VER' : 'EXAMINAR';
    if (this.propType === 'relic_pedestal') action = 'NÚCLEO';
    else if (this.propType === 'starter_sword') action = isTouch ? 'ESPADA' : 'EMPUÑAR ESPADA';
    else if (this.propType === 'sanctuary_altar') action = 'ALTAR';
    else if (this.propType === 'horde_totem') action = 'HORDAS';
    else if (this.propType === 'broken_statue') action = 'VOTO';
    else if (this.propType === 'rusted_greatsword') action = 'DUELO';
    else if (this.propType === 'runic_obelisk') action = 'OBELISCO';
    else if (this.propType === 'watchtower') action = this.isActivated ? 'MAPA' : 'ATALAYA';
    else if (this.propType === 'weapon_shrine') action = 'TEMPLE';
    else if (this.propType === 'runic_gate') action = 'SELLADO';
    else if (this.propType === 'root_totem') action = 'TÓTEM';
    else if (this.propType === 'kinetic_pillar') action = 'PILAR';
    else if (this.propType === 'ether_pylon') action = 'PILÓN';
    else if (this.propType === 'campfire_clock') action = isTouch ? 'FOGATA' : 'HOGUERA';
    else if (this.propType === 'solar_seal') action = this.isActivated ? 'SELLADO' : 'SELLO';
    else if (this.propType === 'ancient_mural' || this.propType === 'bookshelf') action = isTouch ? 'DIARIO' : 'LEER DIARIO';
    else if (this.propType === 'signpost') action = isTouch ? 'LEER' : 'LEER LETRERO';
    else if (this.propType === 'cozy_bed') action = 'DORMIR';
    else if (this.propType === 'forge_anvil_station') action = 'FORJAR';
    else if (this.propType === 'dungeon_seal_altar') action = this.isConsumed ? 'SELLADO' : 'PRUEBA';
    else if (this.propType === 'treasure_chest') action = this.isConsumed ? 'ABIERTO' : (isTouch ? 'COFRE' : 'ABRIR COFRE');
    else if (this.propType === 'door_portal') action = this.returnToExterior ? 'SALIR' : 'ENTRAR';
    else if (this.propType === 'stairs_portal') action = this.stairDirection === 'down' ? 'BAJAR' : 'SUBIR';
    else if (this.propType === 'quench_trough') action = 'TEMPLAR';
    else if (this.propType === 'alchemy_alembic') action = 'DESTILAR';
    else if (this.propType === 'herb_drying_rack') action = 'HIERBAS';
    else if (this.propType === 'mortar_station') action = 'MOLER';
    else if (this.propType === 'elixir_shelf') action = 'ELIXIRES';
    else if (this.propType === 'inn_counter') action = 'POSADA';
    else if (this.propType === 'inn_hearth_pot') action = 'CALDERO';
    else if (this.propType === 'rumor_board') action = 'RUMORES';
    else if (this.propType === 'cartography_table') action = 'MAPA';
    else if (this.propType === 'monument_rubbing_desk') action = 'CALCAR';
    else if (this.propType === 'astrolabe_stand') action = 'ASTROLABIO';
    else if (this.propType === 'mineral_vein') action = this.isConsumed ? 'AGOTADA' : 'MINAR';
    else if (this.propType === 'wall_sconce') action = 'ANTORCHA';
    else if (this.propType === 'reading_lectern' || this.propType === 'tall_bookshelf') action = 'LEER';
    else if (this.propType === 'world_portal') action = this._isPortalSealed ? 'SELLADO' : this.worldLabel.toUpperCase();
    const label = `${prefix} ${action}`;
    const by = Math.round(topY - 17 + Math.sin(this.animClock * 1.6) * 2);
    const badgeSpr = CelSpriteAtlas.getBadgeSprite(label, '#C8A25A', '#E6ECF2');
    if (badgeSpr) {
      ctx.drawImage(badgeSpr, Math.round(cx - badgeSpr.width * 0.5), by);
      return;
    }
    ctx.save();
    ctx.font = '800 9px Outfit, sans-serif';
    const w = Math.max(48, ctx.measureText(label).width + 14);
    const bx = Math.round(cx - w / 2);

    ctx.fillStyle = 'rgba(13, 19, 28, 0.92)';
    ctx.strokeStyle = '#C8A25A';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(bx, by, w, 16, 5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#E6ECF2';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, cx, by + 8.5);
    ctx.restore();
  }

  /**
   * Renderiza los 20 props de interior/veta utilizando tiras pixel-art de 4 fotogramas
   * pre-horneadas en `InteriorSpriteAtlas.js` (cero rectángulos planos).
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} x
   * @param {number} y
   * @private
   */
  _drawModernWorldProp(ctx, x, y) {
    const strip = getModernPropStrip(this.propType, this.biome || 'interior_wood');
    if (strip && strip.canvas) {
      const f = this.isConsumed && this.propType === 'mineral_vein'
        ? 0
        : (Math.floor(this.animClock * 4) & 3);
      ctx.drawImage(
        strip.canvas,
        f * strip.frameW,
        0,
        strip.frameW,
        strip.frameH,
        x,
        y,
        this.width,
        this.height
      );
      if (this.isConsumed && this.propType === 'mineral_vein') {
        ctx.fillStyle = 'rgba(13, 19, 28, 0.55)';
        ctx.fillRect(x + 2, y + 6, this.width - 4, this.height - 8);
      }
    }
    if (this.playerNearby && this.label) {
      this._drawPromptBadge(ctx, x + this.width * 0.5, y - 8);
    }
  }
}
