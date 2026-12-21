/**
 * @module monumentVows
 * @description Catálogo data-driven de los 3 sistemas de Monumentos Ancestrales de *Be a Legend*:
 * 1. **Votos de Centinela (`SENTINEL_VOWS`)**: Bendiciones pasivas intercambiables consagradas
 *    al restaurar Estatuas Quebradas (`broken_statue`). Solo 1 Voto puede estar activo a la vez.
 * 2. **Ecos del Acero (`ECHO_CHAMPIONS`)**: Duelos opcionales 1v1 invocados desde Mandobles Oxidados
 *    (`rusted_greatsword`) que otorgan Esencia calibrada + 1 Sello de Maestría.
 * 3. **Triangulación de Obeliscos (`OBELISK_TRIANGULATION`)**: Bonos permanentes de región al
 *    armonizar los 3 Obeliscos Rúnicos (`runic_obelisk`) de un mundo.
 *
 * @author Be a Legend Team
 * @version 1.0.0
 */

/**
 * Definición de los 4 Votos de Centinela (1 por región).
 * @constant {Record<string, Object>}
 */
export const SENTINEL_VOWS = {
  vow_dawn: {
    id: 'vow_dawn',
    worldId: 'cave_exit_intro',
    name: 'Voto del Alba',
    shortName: 'ALBA',
    color: '#D4A349',
    essenceReward: 25,
    description: '+15% ventana de Parry Perfecto y +12 Postura recuperada al desviar proyectiles.',
    effects: {
      parryWindowMult: 1.15,
      reflectPostureRestore: 12
    }
  },
  vow_mycelium: {
    id: 'vow_mycelium',
    worldId: 'marsh_of_spores',
    name: 'Voto del Micelio',
    shortName: 'MICELIO',
    color: '#34D399',
    essenceReward: 30,
    description: 'Inmunidad a la ralentización de charcos de esporas y +25% duración de estados elementales.',
    effects: {
      sporeImmune: true,
      elementalDurationMult: 1.25
    }
  },
  vow_crucible: {
    id: 'vow_crucible',
    worldId: 'ash_caldera',
    name: 'Voto del Crisol',
    shortName: 'CRISOL',
    color: '#E06D3B',
    essenceReward: 35,
    description: '+30% daño contra escudos/corazas y -40% daño sufrido por peligros térmicos y lava.',
    effects: {
      armorBreakBonus: 0.30,
      hazardDamageMult: 0.60
    }
  },
  vow_zenith: {
    id: 'vow_zenith',
    worldId: 'astral_citadel',
    name: 'Voto del Cenit',
    shortName: 'CENIT',
    color: '#A855F7',
    essenceReward: 40,
    description: 'Alternar de elemento en combate reduce -20% el coste de tu siguiente habilidad durante 3.5 s.',
    effects: {
      elementSwapDiscount: 0.20,
      elementSwapWindowSec: 3.5
    }
  }
};

/**
 * Retorna el Voto de Centinela correspondiente a `worldId` (o `vow_dawn` por defecto).
 * @param {string} worldId
 * @returns {Object}
 */
export function getVowForWorld(worldId) {
  for (const vow of Object.values(SENTINEL_VOWS)) {
    if (vow.worldId === worldId) return vow;
  }
  return SENTINEL_VOWS.vow_dawn;
}

/**
 * Campeones Espectrales para Duelos de Eco en Mandobles Oxidados (`rusted_greatsword`).
 * @constant {Record<string, Object>}
 */
export const ECHO_CHAMPIONS = {
  cave_exit_intro: {
    id: 'echo_dawn_knight',
    name: 'Eco del Alba Caído',
    archetype: 'duelist',
    element: 'fuego',
    hpScale: 1.15,
    essenceReward: 45,
    sealReward: 1,
    color: '#D4A349',
    introLine: '¡El acero recuerda su juramento! Vence al Eco del Alba para reclamar un Sello de Maestría.'
  },
  marsh_of_spores: {
    id: 'echo_spore_warden',
    name: 'Eco del Vigía Silvestre',
    archetype: 'rival_roots',
    element: 'plantas',
    hpScale: 1.2,
    essenceReward: 55,
    sealReward: 1,
    color: '#34D399',
    introLine: 'Las raíces del memorial despiertan a un guardián espectral. ¡Demuestra tu templanza!'
  },
  ash_caldera: {
    id: 'echo_slag_duelist',
    name: 'Eco del Maestro Forjador',
    archetype: 'rival_kinetic',
    element: 'kinetic',
    hpScale: 1.25,
    essenceReward: 65,
    sealReward: 1,
    color: '#E06D3B',
    introLine: 'El acero volcánico ruge: ¡supera al Eco del Maestro Forjador en duelo singular!'
  },
  astral_citadel: {
    id: 'echo_astral_blade',
    name: 'Eco del Filo del Eclipse',
    archetype: 'rival_ether',
    element: 'eter',
    hpScale: 1.3,
    essenceReward: 75,
    sealReward: 1,
    color: '#A855F7',
    introLine: 'Un espectro del antiguo Cónclave emerge de la hoja. ¡Prueba tu dominio de la Reliquia!'
  }
};

/**
 * Bonos permanentes otorgados al completar la Triangulación (3/3 Obeliscos Rúnicos) de cada mundo.
 * @constant {Record<string, Object>}
 */
export const OBELISK_TRIANGULATION = {
  cave_exit_intro: {
    worldId: 'cave_exit_intro',
    requiredCount: 3,
    title: 'Armonía del Claro',
    bonusEssence: 30,
    statKey: 'max_energy',
    statDelta: 8,
    summary: '+8 Energía Máxima permanente y ubicación de la Bóveda de Basalto revelada en el Mapa [M].'
  },
  marsh_of_spores: {
    worldId: 'marsh_of_spores',
    requiredCount: 3,
    title: 'Armonía del Micelio',
    bonusEssence: 35,
    statKey: 'max_stamina',
    statDelta: 10,
    summary: '+10 Estamina Máxima permanente y ubicación del Santuario del Loto revelada en el Mapa [M].'
  },
  ash_caldera: {
    worldId: 'ash_caldera',
    requiredCount: 3,
    title: 'Armonía de la Fragua',
    bonusEssence: 40,
    statKey: 'max_guard',
    statDelta: 10,
    summary: '+10 Postura Máxima permanente y ubicación de la Bóveda Voltaica revelada en el Mapa [M].'
  },
  astral_citadel: {
    worldId: 'astral_citadel',
    requiredCount: 3,
    title: 'Armonía del Cenit',
    bonusEssence: 45,
    statKey: 'energy_regen_pct',
    statDelta: 0.08,
    summary: '+8% Regeneración Energética permanente y resonancia completa de la Ciudadela Astral.'
  }
};
