/**
 * @module InteractableStageRegistry
 * @description Registro declarativo central del sistema "Cada Objeto Vivo" (3 niveles):
 * - Nivel 1: Micro-animación diegética directa en `#main-canvas` (`PropAnimator` + pose de Santi).
 * - Nivel 2: Diorama interactivo modular `320×190` (`ObjectActionModal` v3 + `src/ui/stages/*.stage.js`).
 * - Nivel 3: Escena de primer plano `384×216` con UI responsiva única (`ShowcaseOverlayController`).
 * @author Be a Legend Team
 * @version 1.0.0
 */

/** @constant {Record<string, Object>} */
export const INTERACTABLE_REGISTRY = Object.freeze({
  water_fountain:        { tier: 1, verb: 'BEBER',       playerPose: 'kneel_tend',     durationSec: 0.75, propAnim: 'water_ripple_surge', sfx: 'playWaterSplash', effect: 'restore_small_energy' },
  quench_trough:         { tier: 1, verb: 'TEMPLAR',     playerPose: 'kneel_tend',     durationSec: 0.65, propAnim: 'water_ripple_surge', sfx: 'playWaterSplash', effect: 'vapor_puff' },
  herb_drying_rack:      { tier: 1, verb: 'RECOLECTAR',  playerPose: 'interact_reach', durationSec: 0.55, propAnim: 'sway_pulse',         sfx: 'playClothRustle', effect: 'inspect_herbs' },
  mortar_station:        { tier: 1, verb: 'MOLER',       playerPose: 'interact_reach', durationSec: 0.65, propAnim: 'bounce_press',       sfx: 'playGlassClink',  effect: 'grind_dust' },
  hearth_fireplace:      { tier: 1, verb: 'AVIVAR',      playerPose: 'kneel_tend',     durationSec: 0.65, propAnim: 'glow_flare',         sfx: 'playForgeAmbienceFocus', effect: 'stoke_flame' },
  stone_lantern:         { tier: 1, verb: 'ENCENDER',    playerPose: 'interact_reach', durationSec: 0.45, propAnim: 'glow_flare',         sfx: 'playLockClick',   effect: 'toggle_light' },
  cave_brazier:          { tier: 1, verb: 'ENCENDER',    playerPose: 'kneel_tend',     durationSec: 0.50, propAnim: 'glow_flare',         sfx: 'playForgeAmbienceFocus', effect: 'light_brazier' },
  elemental_brazier:     { tier: 1, verb: 'ENCENDER',    playerPose: 'kneel_tend',     durationSec: 0.55, propAnim: 'glow_flare',         sfx: 'playForgeAmbienceFocus', effect: 'puzzle_brazier' },
  banner_pole:           { tier: 1, verb: 'EXAMINAR',    playerPose: 'interact_reach', durationSec: 0.45, propAnim: 'sway_pulse',         sfx: 'playClothRustle', effect: 'banner_wave' },
  breakable_crate:       { tier: 1, verb: 'ROMPER',      playerPose: 'interact_reach', durationSec: 0.35, propAnim: 'shake_hit',          sfx: 'playWoodCreak',   effect: 'break_drop' },
  push_block:            { tier: 1, verb: 'EMPUJAR',     playerPose: 'pull_heavy',     durationSec: 0.50, propAnim: 'shake_hit',          sfx: 'playMineStrike',  effect: 'slide_block' },
  watchtower:            { tier: 1, verb: 'ATALAYA',     playerPose: 'interact_reach', durationSec: 0.70, propAnim: 'glow_flare',         sfx: 'playLockClick',   effect: 'pan_vista' },
  treasure_chest:        { tier: 1, verb: 'ABRIR',       playerPose: 'interact_reach', durationSec: 0.65, propAnim: 'chest_bounce',       sfx: 'playLockClick',   effect: 'open_chest' },
  door_portal:           { tier: 1, verb: 'ENTRAR',      playerPose: 'interact_reach', durationSec: 0.35, propAnim: 'bounce_press',       sfx: 'playWoodCreak',   effect: 'portal_travel' },
  world_portal:          { tier: 1, verb: 'VIAJAR',      playerPose: 'inspect_weapon', durationSec: 0.50, propAnim: 'glow_flare',         sfx: 'playLockClick',   effect: 'world_travel' },
  runic_gate:            { tier: 1, verb: 'EXAMINAR',    playerPose: 'interact_reach', durationSec: 0.50, propAnim: 'shake_hit',          sfx: 'playLockClick',   effect: 'gate_check' },
  kinetic_pillar:        { tier: 1, verb: 'IMPULSAR',    playerPose: 'pull_heavy',     durationSec: 0.55, propAnim: 'shake_hit',          sfx: 'playMineStrike',  effect: 'pillar_pulse' },
  root_totem:            { tier: 1, verb: 'ACTIVAR',     playerPose: 'kneel_tend',     durationSec: 0.55, propAnim: 'glow_flare',         sfx: 'playClothRustle', effect: 'root_pulse' },
  ether_pylon:           { tier: 1, verb: 'RESONAR',     playerPose: 'interact_reach', durationSec: 0.55, propAnim: 'glow_flare',         sfx: 'playGlassClink',  effect: 'ether_pulse' },
  starter_sword:         { tier: 1, verb: 'EMPUÑAR',     playerPose: 'pull_heavy',     durationSec: 0.85, propAnim: 'glow_flare',         sfx: 'playForgeHammer', effect: 'unlock_sword' },

  // Nivel 2 — Dioramas interactivos modulares 320×190
  signpost:              { tier: 2, verb: 'LEER',        playerPose: 'interact_reach', durationSec: 0.45, propAnim: 'sway_pulse',         sfx: 'playWoodCreak',   stageModule: 'SignpostStage' },
  runic_obelisk:         { tier: 2, verb: 'ARMONIZAR',   playerPose: 'interact_reach', durationSec: 0.60, propAnim: 'glow_flare',         sfx: 'playLockClick',   stageModule: 'VowSteleStage' },
  campfire_clock:        { tier: 2, verb: 'DESCANSAR',   playerPose: 'kneel_tend',     durationSec: 0.70, propAnim: 'glow_flare',         sfx: 'playForgeAmbienceFocus', stageModule: 'CampfireStage' },
  cozy_bed:              { tier: 2, verb: 'DESCANSAR',   playerPose: 'kneel_tend',     durationSec: 0.65, propAnim: 'bounce_press',       sfx: 'playClothRustle', stageModule: 'BedRestStage' },
  bookshelf:             { tier: 2, verb: 'LEER',        playerPose: 'sketch_journal', durationSec: 0.60, propAnim: 'bounce_press',       sfx: 'playPaperTurn',   stageModule: 'ArchiveStage' },
  wooden_table:          { tier: 2, verb: 'EXAMINAR',    playerPose: 'sketch_journal', durationSec: 0.55, propAnim: 'bounce_press',       sfx: 'playPaperTurn',   stageModule: 'ArchiveStage' },
  elixir_shelf:          { tier: 2, verb: 'EXAMINAR',    playerPose: 'interact_reach', durationSec: 0.55, propAnim: 'bounce_press',       sfx: 'playGlassClink',  stageModule: 'ArchiveStage' },
  rumor_board:           { tier: 2, verb: 'RUMORES',     playerPose: 'sketch_journal', durationSec: 0.55, propAnim: 'sway_pulse',         sfx: 'playPaperTurn',   stageModule: 'ArchiveStage' },
  cartography_table:     { tier: 2, verb: 'CARTOGRAFIAR',playerPose: 'sketch_journal', durationSec: 0.65, propAnim: 'bounce_press',       sfx: 'playPaperTurn',   stageModule: 'CartographyStage' },
  monument_rubbing_desk: { tier: 2, verb: 'CALCAR',      playerPose: 'sketch_journal', durationSec: 0.65, propAnim: 'bounce_press',       sfx: 'playPaperTurn',   stageModule: 'CartographyStage' },
  astrolabe_stand:       { tier: 2, verb: 'ALINEAR',     playerPose: 'interact_reach', durationSec: 0.65, propAnim: 'glow_flare',         sfx: 'playLockClick',   stageModule: 'CartographyStage' },
  ancient_mural:         { tier: 2, verb: 'LIMPIAR',     playerPose: 'interact_reach', durationSec: 0.70, propAnim: 'glow_flare',         sfx: 'playClothRustle', stageModule: 'MuralCleanStage' },
  broken_statue:         { tier: 2, verb: 'EXAMINAR',    playerPose: 'interact_reach', durationSec: 0.65, propAnim: 'shake_hit',          sfx: 'playMineStrike',  stageModule: 'MuralCleanStage' },
  restoration_site:      { tier: 2, verb: 'RESTAURAR',   playerPose: 'kneel_tend',     durationSec: 0.70, propAnim: 'glow_flare',         sfx: 'playLockClick',   stageModule: 'MuralCleanStage' },
  weapon_rack:           { tier: 2, verb: 'INSPECCIONAR',playerPose: 'inspect_weapon', durationSec: 0.60, propAnim: 'bounce_press',       sfx: 'playForgeHammer', stageModule: 'RackInspectStage' },
  weapon_shrine:         { tier: 2, verb: 'RECLAMAR',    playerPose: 'inspect_weapon', durationSec: 0.75, propAnim: 'glow_flare',         sfx: 'playForgeHammer', stageModule: 'RackInspectStage' },
  rusted_greatsword:     { tier: 2, verb: 'TIRAR',       playerPose: 'pull_heavy',     durationSec: 0.85, propAnim: 'shake_hit',          sfx: 'playMineStrike',  stageModule: 'ExtractionStage' },
  mineral_vein:          { tier: 2, verb: 'MINAR',       playerPose: 'pull_heavy',     durationSec: 0.80, propAnim: 'shake_hit',          sfx: 'playMineStrike',  stageModule: 'ExtractionStage' },
  horde_totem:           { tier: 2, verb: 'DESAFÍO',     playerPose: 'inspect_weapon', durationSec: 0.60, propAnim: 'glow_flare',         sfx: 'playForgeHammer', stageModule: 'VowSteleStage' },
  dungeon_seal_altar:    { tier: 2, verb: 'DESPERTAR',   playerPose: 'inspect_weapon', durationSec: 0.75, propAnim: 'glow_flare',         sfx: 'playLockClick',   stageModule: 'VowSteleStage' },

  // Nivel 3 — Escenas de primer plano 384×216 con UI única responsiva
  forge_anvil_station:   { tier: 3, verb: 'FORJAR',      playerPose: 'inspect_weapon', durationSec: 0.50, propAnim: 'glow_flare',         sfx: 'playForgeAmbienceFocus', stageModule: 'ForgeShowcaseStage' },
  alchemy_alembic:       { tier: 3, verb: 'DESTILAR',    playerPose: 'interact_reach', durationSec: 0.50, propAnim: 'glow_flare',         sfx: 'playGlassClink',         stageModule: 'ApothecaryShowcaseStage' },
  inn_counter:           { tier: 3, verb: 'POSADA',      playerPose: 'kneel_tend',     durationSec: 0.50, propAnim: 'bounce_press',       sfx: 'playWoodCreak',          stageModule: 'InnShowcaseStage' },
  inn_hearth_pot:        { tier: 3, verb: 'PROBAR',      playerPose: 'kneel_tend',     durationSec: 0.50, propAnim: 'glow_flare',         sfx: 'playWaterSplash',        stageModule: 'InnShowcaseStage' },
  relic_pedestal:        { tier: 3, verb: 'RESONAR',     playerPose: 'inspect_weapon', durationSec: 0.55, propAnim: 'glow_flare',         sfx: 'playLockClick',          stageModule: 'ShrineShowcaseStage' },
  sanctuary_altar:       { tier: 3, verb: 'SANTUARIO',   playerPose: 'inspect_weapon', durationSec: 0.55, propAnim: 'glow_flare',         sfx: 'playLockClick',          stageModule: 'ShrineShowcaseStage' },
  solar_seal:            { tier: 3, verb: 'ALINEAR',     playerPose: 'interact_reach', durationSec: 0.55, propAnim: 'glow_flare',         sfx: 'playLockClick',          stageModule: 'ShrineShowcaseStage' },

  // Arquitectura multi-cuarto, luminarias físicas y cambios de planta
  wall_sconce:           { tier: 1, verb: 'ENCENDER',    playerPose: 'interact_reach', durationSec: 0.40, propAnim: 'glow_flare',         sfx: 'playForgeAmbienceFocus', effect: 'toggle_light' },
  wall_window:           { tier: 1, verb: 'EXAMINAR',    playerPose: 'interact_reach', durationSec: 0.40, propAnim: 'sway_pulse',         sfx: 'playWoodCreak',          effect: 'peek_outside' },
  floor_skylight:        { tier: 1, verb: 'EXAMINAR',    playerPose: 'interact_reach', durationSec: 0.45, propAnim: 'glow_flare',         sfx: 'playGlassClink',         effect: 'skylight_gaze' },
  stairs_portal:         { tier: 1, verb: 'SUBIR',       playerPose: 'interact_reach', durationSec: 0.35, propAnim: 'bounce_press',       sfx: 'playWoodCreak',          effect: 'floor_travel' },
  reading_lectern:       { tier: 2, verb: 'LEER',        playerPose: 'sketch_journal', durationSec: 0.60, propAnim: 'bounce_press',       sfx: 'playPaperTurn',          stageModule: 'ArchiveStage' },
  tall_bookshelf:        { tier: 2, verb: 'LEER',        playerPose: 'sketch_journal', durationSec: 0.60, propAnim: 'bounce_press',       sfx: 'playPaperTurn',          stageModule: 'ArchiveStage' },
  interior_balustrade:   { tier: 1, verb: 'EXAMINAR',    playerPose: 'interact_reach', durationSec: 0.35, propAnim: 'bounce_press',       sfx: 'playWoodCreak',          effect: 'look_balcony' },
  interior_arch:         { tier: 1, verb: 'EXAMINAR',    playerPose: 'interact_reach', durationSec: 0.35, propAnim: 'bounce_press',       sfx: 'playWoodCreak',          effect: 'arch_passage' }
});

/**
 * Obtiene la especificación declarativa de un `propType`, con fallback seguro de Nivel 1.
 * @param {string} propType
 * @returns {Object}
 */
export function getInteractableSpec(propType) {
  return INTERACTABLE_REGISTRY[propType] || {
    tier: 1,
    verb: 'EXAMINAR',
    playerPose: 'interact_reach',
    durationSec: 0.45,
    propAnim: 'bounce_press',
    sfx: null
  };
}
