/**
 * @module shields
 * @description Catálogo data-driven de escudos y curva unificada Nivel 1–8 de la Égida.
 * @author Be a Legend Team
 * @version 3.0.0
 */

export const SHIELDS = {
  wooden_shield: {
    id: 'wooden_shield',
    name: 'Escudo de Roble',
    posture_drain_rate: 1.0,
    can_reflect_projectiles: true,
    elemental_weakness: 'fuego',
    unlockHint: 'Equipado al iniciar la travesía.',
    description: 'Escudo robusto tallado en roble milenario con refuerzos de cuero.'
  },
  iron_pavise: {
    id: 'iron_pavise',
    name: 'Broquel de Acero Templado',
    posture_drain_rate: 0.68,
    can_reflect_projectiles: true,
    elemental_weakness: null,
    unlockHint: 'Auxilia a Valerio en el sendero norte del Claro (Mundo 1).',
    description: 'Broquel de aleación forjado para desviar impactos brutales sin arder.'
  },
  obsidian_aegis: {
    id: 'obsidian_aegis',
    name: 'Égida de Obsidiana',
    posture_drain_rate: 0.50,
    can_reflect_projectiles: true,
    elemental_weakness: null,
    unlockHint: 'Auxilia al Maestro Herrero en la Caldera de Ceniza (Mundo 3).',
    description: 'Escudo volcánico de obsidiana astral capaz de absorber golpes de titanes.'
  },
  astral_crest: {
    id: 'astral_crest',
    name: 'Blasón del Cenit Astral',
    posture_drain_rate: 0.35,
    can_reflect_projectiles: true,
    elemental_weakness: null,
    unlockHint: 'Rescata a Aurelia en la Ciudadela Astral (Mundo 4).',
    description: 'Égida estelar forjada con cuarzo celeste que disipa impactos devastadores y refleja energía astral.'
  }
};

/**
 * Curva unificada estrictamente monotónica Nivel 1–8 para la Égida.
 * @constant {Array<Object>}
 */
export const SHIELD_UPGRADE_CURVE = Object.freeze([
  { level: 1, shieldId: 'wooden_shield',  tierLabel: 'ROBLE BASE',        reqWorld: 'cave_exit_intro', reqWorldIndex: 1, materialId: null,             materialQty: 0, essenceCost: 0,   posture_drain_rate: 1.00, maxGuard: 100, fireWeakMult: 2.5, tacticalDesc: 'Bloqueo y reflejo de proyectiles estándar.' },
  { level: 2, shieldId: 'wooden_shield',  tierLabel: 'ROBLE +1',          reqWorld: 'cave_exit_intro', reqWorldIndex: 1, materialId: 'cinder_slag',    materialQty: 1, essenceCost: 20,  posture_drain_rate: 0.86, maxGuard: 115, fireWeakMult: 1.6, tacticalDesc: 'Reduce debilidad a fuego de 2.5× a 1.6×.' },
  { level: 3, shieldId: 'iron_pavise',    tierLabel: 'BROQUEL DE ACERO',  reqWorld: 'cave_exit_intro', reqWorldIndex: 1, materialId: null,             materialQty: 0, essenceCost: 0,   posture_drain_rate: 0.68, maxGuard: 130, fireWeakMult: 1.0, tacticalDesc: 'Inmune a debilidad elemental de fuego.' },
  { level: 4, shieldId: 'iron_pavise',    tierLabel: 'BROQUEL +1',        reqWorld: 'marsh_of_spores', reqWorldIndex: 2, materialId: 'mycelium_resin', materialQty: 1, essenceCost: 42,  posture_drain_rate: 0.58, maxGuard: 145, fireWeakMult: 1.0, tacticalDesc: 'Parry Perfecto emite micro-onda (42 px).' },
  { level: 5, shieldId: 'obsidian_aegis', tierLabel: 'ÉGIDA OBSIDIANA',   reqWorld: 'ash_caldera',     reqWorldIndex: 3, materialId: null,             materialQty: 0, essenceCost: 0,   posture_drain_rate: 0.50, maxGuard: 165, fireWeakMult: 1.0, tacticalDesc: 'Absorción pesada frente a postura alta.' },
  { level: 6, shieldId: 'obsidian_aegis', tierLabel: 'ÉGIDA +1',          reqWorld: 'ash_caldera',     reqWorldIndex: 3, materialId: 'basalt_core',    materialQty: 1, essenceCost: 75,  posture_drain_rate: 0.42, maxGuard: 180, fireWeakMult: 1.0, tacticalDesc: 'Proyectiles reflejados +35% vel. y perforan.' },
  { level: 7, shieldId: 'astral_crest',   tierLabel: 'BLASÓN ASTRAL',     reqWorld: 'astral_citadel',  reqWorldIndex: 4, materialId: null,             materialQty: 0, essenceCost: 0,   posture_drain_rate: 0.35, maxGuard: 200, fireWeakMult: 1.0, tacticalDesc: 'Disipación de energía astral en bloqueo.' },
  { level: 8, shieldId: 'astral_crest',   tierLabel: 'BLASÓN MAESTRO',    reqWorld: 'astral_citadel',  reqWorldIndex: 4, materialId: 'eclipse_quartz', materialQty: 1, essenceCost: 110, posture_drain_rate: 0.28, maxGuard: 220, fireWeakMult: 1.0, tacticalDesc: 'Parry recarga +12 energía y +0.25 s ventana.' }
]);
