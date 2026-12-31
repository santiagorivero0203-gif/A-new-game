/**
 * @module weapons
 * @description Catálogo data-driven de los niveles de despertar y la curva unificada
 * Nivel 1–9 de la *Espada del Alba*, más los 4 Temples Elementales intercambiables.
 * @author Be a Legend Team
 * @version 3.0.0
 */

export const WEAPONS = {
  training_sword: {
    id: 'training_sword',
    name: 'Espada del Alba · Filo Despierto',
    tierLabel: 'NIVEL I · ESTADO BASE',
    enchantmentColor: '#38bdf8',
    damage: 16,
    recoveryTime: 0.16,
    duration: 0.20,
    knockback: 30,
    lungeForce: 8,
    energyOnHit: 2,
    element: 'physical',
    unlockHint: 'Empuñada frente a la Cueva Hendida (Mundo 1).',
    description: 'La hoja ancestral ligada a la Reliquia. Su acero rúnico canaliza encantamientos elementales sin perder su esencia única.'
  },
  thorn_saber: {
    id: 'thorn_saber',
    name: 'Espada del Alba · Encantamiento de Zarza',
    tierLabel: 'NIVEL II · ENCANTAMIENTO SILVESTRE',
    enchantmentColor: '#4ade80',
    damage: 22,
    recoveryTime: 0.14,
    duration: 0.19,
    knockback: 32,
    lungeForce: 11,
    energyOnHit: 4,
    element: 'physical',
    finisherEffect: { tag: 'sangrado_espinas', duration: 3.0 },
    unlockHint: 'Bendición de Lira al rescatarla en el Pantano de Esporas (Mundo 2).',
    description: 'Imbuye la Espada del Alba con espinas druídicas vivas; su tercer tajo provoca sangrado continuo.'
  },
  forge_claymore: {
    id: 'forge_claymore',
    name: 'Espada del Alba · Temple de Magma',
    tierLabel: 'NIVEL III · TEMPLE ÍGNEO',
    enchantmentColor: '#fb923c',
    damage: 31,
    recoveryTime: 0.165,
    duration: 0.23,
    knockback: 46,
    lungeForce: 10,
    energyOnHit: 5,
    element: 'physical',
    finisherEffect: { tag: 'armor_break', duration: 3.2 },
    unlockHint: 'Relicario oculto tras la muralla de basalto en la Caldera de Ceniza (Mundo 3).',
    description: 'Templa la Espada del Alba en magma incandescente del Crisol; su tercer golpe quiebra defensas enemigas.'
  },
  relic_blade: {
    id: 'relic_blade',
    name: 'Espada del Alba · Cenit Astral',
    tierLabel: 'NIVEL IV · DESPERTAR SUPREMO',
    enchantmentColor: '#c084fc',
    damage: 39,
    recoveryTime: 0.11,
    duration: 0.20,
    knockback: 42,
    lungeForce: 13,
    energyOnHit: 6,
    element: 'physical',
    unlockHint: 'Consagrado en la Galería Sur de la Ciudadela Astral (Mundo 4).',
    description: 'El despertar supremo de la Espada del Alba, imbuida con la resonancia astral pura de los cuatro núcleos.'
  }
};

/**
 * Curva unificada estrictamente monotónica Nivel 1–9 de la Espada del Alba.
 * @constant {Array<Object>}
 */
export const WEAPON_UPGRADE_CURVE = Object.freeze([
  { level: 1, weaponId: 'training_sword', tierLabel: 'FILO DESPIERTO',      reqWorld: 'cave_exit_intro', reqWorldIndex: 1, materialId: null,             materialQty: 0, essenceCost: 0,   damage: 16, recoveryTime: 0.160, postureMult: 1.00, energyOnHit: 2, visualTag: 'base_steel',    gameFeelDesc: 'Acero rúnico base, brillo celeste.' },
  { level: 2, weaponId: 'training_sword', tierLabel: 'FILO +1 TEMPLE',      reqWorld: 'cave_exit_intro', reqWorldIndex: 1, materialId: 'cinder_slag',    materialQty: 1, essenceCost: 25,  damage: 19, recoveryTime: 0.155, postureMult: 1.10, energyOnHit: 3, visualTag: 'brass_guard',   gameFeelDesc: 'Guarda en latón y chispas en el 3.er tajo.' },
  { level: 3, weaponId: 'thorn_saber',    tierLabel: 'ZARZA · TIER II',     reqWorld: 'marsh_of_spores', reqWorldIndex: 2, materialId: null,             materialQty: 0, essenceCost: 0,   damage: 22, recoveryTime: 0.140, postureMult: 1.15, energyOnHit: 4, visualTag: 'thorn_vein',    gameFeelDesc: '3.er golpe aplica sangrado_espinas (3.0 s).' },
  { level: 4, weaponId: 'thorn_saber',    tierLabel: 'ZARZA +1 TEMPLE',     reqWorld: 'marsh_of_spores', reqWorldIndex: 2, materialId: 'mycelium_resin', materialQty: 1, essenceCost: 45,  damage: 25, recoveryTime: 0.135, postureMult: 1.22, energyOnHit: 4, visualTag: 'spore_trail',   gameFeelDesc: 'Estela ensanchada +8% con micro-esporas.' },
  { level: 5, weaponId: 'thorn_saber',    tierLabel: 'ZARZA +2 TEMPLE',     reqWorld: 'marsh_of_spores', reqWorldIndex: 2, materialId: 'mycelium_resin', materialQty: 2, essenceCost: 65,  damage: 28, recoveryTime: 0.130, postureMult: 1.30, energyOnHit: 5, visualTag: 'thorn_edge',    gameFeelDesc: 'Sangrado incrementa +15% daño a postura.' },
  { level: 6, weaponId: 'forge_claymore', tierLabel: 'MAGMA · TIER III',    reqWorld: 'ash_caldera',     reqWorldIndex: 3, materialId: null,             materialQty: 0, essenceCost: 0,   damage: 31, recoveryTime: 0.165, postureMult: 1.40, energyOnHit: 5, visualTag: 'magma_core',    gameFeelDesc: '3.er golpe aplica armor_break (3.2 s).' },
  { level: 7, weaponId: 'forge_claymore', tierLabel: 'MAGMA +1 TEMPLE',     reqWorld: 'ash_caldera',     reqWorldIndex: 3, materialId: 'basalt_core',    materialQty: 1, essenceCost: 85,  damage: 35, recoveryTime: 0.155, postureMult: 1.52, energyOnHit: 5, visualTag: 'ember_runes',   gameFeelDesc: 'HitStop +15 ms y onda al quebrar guardia.' },
  { level: 8, weaponId: 'relic_blade',    tierLabel: 'CENIT · TIER IV',     reqWorld: 'astral_citadel',  reqWorldIndex: 4, materialId: null,             materialQty: 0, essenceCost: 0,   damage: 39, recoveryTime: 0.110, postureMult: 1.60, energyOnHit: 6, visualTag: 'astral_halo',   gameFeelDesc: 'Recuperación veloz y halo rúnico continuo.' },
  { level: 9, weaponId: 'relic_blade',    tierLabel: 'FORJA MAESTRA',       reqWorld: 'astral_citadel',  reqWorldIndex: 4, materialId: 'eclipse_quartz', materialQty: 1, essenceCost: 120, damage: 44, recoveryTime: 0.105, postureMult: 1.75, energyOnHit: 7, visualTag: 'masterwork',    gameFeelDesc: 'Onda de choque >70% energía. Acabado reactivo al Karma.' }
]);

/**
 * 4 Temples Elementales intercambiables desbloqueados en las cuevas regionales.
 * @constant {Record<string, Object>}
 */
export const ELEMENTAL_TEMPERS = Object.freeze({
  temper_ember: {
    id: 'temper_ember',
    name: 'Temple de Escoria',
    sourceCave: 'cave_ember_grotto',
    color: '#E06D3B',
    description: 'Golpes tras un contraataque exitoso imbuyen brasas (debil_fuego, 2.5 s).'
  },
  temper_sap: {
    id: 'temper_sap',
    name: 'Temple de Savia',
    sourceCave: 'cave_mycelium_hollow',
    color: '#34D399',
    description: 'Golpear enemigos inmovilizados por raíces restaura +4 energía elemental.'
  },
  temper_wind: {
    id: 'temper_wind',
    name: 'Temple de Viento',
    sourceCave: 'cave_basalt_vault',
    color: '#38BDF8',
    description: 'Reduce 2 frames de recuperación al encadenar ataque básico hacia dash cinético.'
  },
  temper_obsidian: {
    id: 'temper_obsidian',
    name: 'Temple de Obsidiana',
    sourceCave: 'cave_astral_sanctum',
    color: '#A855F7',
    description: 'Amplía el radio de atracción de orbes de Esencia en +65%.'
  }
});
