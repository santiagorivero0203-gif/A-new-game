/**
 * @module biomeTrials
 * @description Catálogo de Pruebas de Horda (`horde_totem`) temáticas por bioma para `WaveManager` 2.0.
 * Cada región posee 3 oleadas tácticas coherentes con su fauna, armaduras y poderes elementales,
 * además de umbrales de clasificación Bronce / Plata / Oro y recompensas calibradas.
 *
 * @author Be a Legend Team
 * @version 1.0.0
 */

/**
 * Factor de recompensa al rejugar una estela cuya medalla ya fue conquistada (evita farming infinito).
 * @constant {number}
 */
export const TRIAL_REPLAY_ESSENCE_FACTOR = 0.15;

/**
 * Definición de las pruebas tácticas de 3 oleadas por mundo.
 * Las coordenadas `(ox, oy)` son relativas al `arenaCenter` de la estela o arena regional.
 * @constant {Record<string, Object>}
 */
export const BIOME_TRIALS = {
  cave_exit_intro: {
    worldId: 'cave_exit_intro',
    trialName: 'Prueba del Claro Hendido',
    goldTimeSec: 52,
    silverTimeSec: 80,
    firstClearEssence: 45,
    goldBonusEssence: 25,
    goldSealReward: 1,
    waves: [
      {
        waveNumber: 1,
        title: 'OLEADA 1 · MANADA DEL CLARO',
        subtitle: 'Sabuesos de zarza y acechadores · Controla el espacio con barridos y Dash',
        reward: 10,
        enemies: [
          { archetype: 'hound', element: 'plantas', name: 'Sabueso de Zarzas', ox: -110, oy: -48 },
          { archetype: 'hound', element: 'plantas', name: 'Sabueso de Zarzas', ox: 110, oy: -48 },
          { archetype: 'stalker_ambusher', element: 'plantas', name: 'Acechador del Roble', ox: 0, oy: 96 }
        ]
      },
      {
        waveNumber: 2,
        title: 'OLEADA 2 · BATERÍA DE BRASAS',
        subtitle: 'Artilleros elementales · Desvía proyectiles con Parry Perfecto [Shift]',
        reward: 14,
        enemies: [
          { archetype: 'artillery', element: 'fuego', name: 'Artillero de Brasa', ox: -118, oy: -64 },
          { archetype: 'artillery', element: 'plantas', name: 'Esporífero Vigía', ox: 118, oy: -64 },
          { archetype: 'hound', element: 'fuego', name: 'Sabueso Ígneo', ox: 0, oy: 92 }
        ]
      },
      {
        waveNumber: 3,
        title: 'OLEADA 3 · FALANGE CORTEZASOL',
        subtitle: 'Centinelas con escudo de roble · Quema defensas con Fuego y ejecuta Riposte',
        reward: 21,
        enemies: [
          { archetype: 'tank', element: 'plantas', name: 'Centinela Pavés', ox: -90, oy: -54, hasWoodenShield: true },
          { archetype: 'tank', element: 'plantas', name: 'Centinela Pavés', ox: 90, oy: -54, hasWoodenShield: true },
          { archetype: 'artillery', element: 'fuego', name: 'Artillero de Brasa', ox: 0, oy: 102 },
          { archetype: 'hound', element: 'plantas', name: 'Sabueso Alfa', ox: -115, oy: 56 }
        ]
      }
    ]
  },

  marsh_of_spores: {
    worldId: 'marsh_of_spores',
    trialName: 'Prueba de la Ciénaga Viva',
    goldTimeSec: 58,
    silverTimeSec: 88,
    firstClearEssence: 55,
    goldBonusEssence: 30,
    goldSealReward: 1,
    waves: [
      {
        waveNumber: 1,
        title: 'OLEADA 1 · BROTE ESPORÍFERO',
        subtitle: 'Slimes y sabuesos del cieno · Inmoviliza con Raíces y detona con Fuego',
        reward: 14,
        enemies: [
          { archetype: 'slime', element: 'plantas', name: 'Cieno Esporífero', ox: -110, oy: -44 },
          { archetype: 'slime', element: 'plantas', name: 'Cieno Esporífero', ox: 110, oy: -44 },
          { archetype: 'hound', element: 'plantas', name: 'Sabueso del Pantano', ox: 0, oy: 98 }
        ]
      },
      {
        waveNumber: 2,
        title: 'OLEADA 2 · ALQUIMISTAS DEL VELO',
        subtitle: 'Nubes tóxicas y artillería · Usa Sinergia Raíces + Fuego para limpiar el claro',
        reward: 18,
        enemies: [
          { archetype: 'spore_alchemist', element: 'plantas', name: 'Alquimista Esporífero', ox: -112, oy: -60 },
          { archetype: 'spore_alchemist', element: 'plantas', name: 'Alquimista del Cieno', ox: 112, oy: -60 },
          { archetype: 'artillery', element: 'plantas', name: 'Tirador Fúngico', ox: 0, oy: 100 }
        ]
      },
      {
        waveNumber: 3,
        title: 'OLEADA 3 · GUARDIA DEL MICELIO',
        subtitle: 'Vanguardia silvestre · Rompe escudos y encadena sinergias elementales',
        reward: 23,
        enemies: [
          { archetype: 'tank', element: 'plantas', name: 'Guardián de Corteza', ox: -96, oy: -52, hasWoodenShield: true },
          { archetype: 'spore_alchemist', element: 'plantas', name: 'Alquimista Mayor', ox: 96, oy: -52 },
          { archetype: 'stalker_ambusher', element: 'plantas', name: 'Acechador de Esporas', ox: -108, oy: 74 },
          { archetype: 'artillery', element: 'fuego', name: 'Chispa del Pantano', ox: 108, oy: 74 }
        ]
      }
    ]
  },

  ash_caldera: {
    worldId: 'ash_caldera',
    trialName: 'Prueba del Crisol Ardiente',
    goldTimeSec: 62,
    silverTimeSec: 94,
    firstClearEssence: 65,
    goldBonusEssence: 35,
    goldSealReward: 1,
    waves: [
      {
        waveNumber: 1,
        title: 'OLEADA 1 · CHISPAS DE ESCORIA',
        subtitle: 'Duelistas y piro-herreros · Mantén el ritmo y esquiva las ondas térmicas',
        reward: 16,
        enemies: [
          { archetype: 'duelist', element: 'kinetic', name: 'Duelista de Obsidiana', ox: -112, oy: -48 },
          { archetype: 'pyro_smith', element: 'fuego', name: 'Piro-Herrero', ox: 112, oy: -48 },
          { archetype: 'duelist', element: 'fuego', name: 'Espadachín de Ceniza', ox: 0, oy: 96 }
        ]
      },
      {
        waveNumber: 2,
        title: 'OLEADA 2 · BATERÍA DE LA FRAGUA',
        subtitle: 'Corazas metálicas · Quebra armaduras con Embestida Cinética [K]/[L]',
        reward: 22,
        enemies: [
          { archetype: 'tank', element: 'fuego', name: 'Gólem de Escoria', ox: -100, oy: -56, hasMetalArmor: true },
          { archetype: 'pyro_smith', element: 'fuego', name: 'Maestro de Escoria', ox: 100, oy: -56 },
          { archetype: 'artillery', element: 'fuego', name: 'Mortero de Magma', ox: 0, oy: 102 }
        ]
      },
      {
        waveNumber: 3,
        title: 'OLEADA 3 · VANGUARDIA DEL CRISOL',
        subtitle: 'Fuerza acorazada mixta · Usa Embestida, Parry y Fuego para dominar el crisol',
        reward: 27,
        enemies: [
          { archetype: 'tank', element: 'kinetic', name: 'Bastión de Basalto', ox: -98, oy: -52, hasMetalArmor: true },
          { archetype: 'tank', element: 'fuego', name: 'Bastión Ígneo', ox: 98, oy: -52, hasMetalArmor: true },
          { archetype: 'duelist', element: 'kinetic', name: 'Campeón Cinético', ox: -108, oy: 78 },
          { archetype: 'pyro_smith', element: 'fuego', name: 'Forjador de Élite', ox: 108, oy: 78 }
        ]
      }
    ]
  },

  astral_citadel: {
    worldId: 'astral_citadel',
    trialName: 'Prueba de la Cúpula Astral',
    goldTimeSec: 66,
    silverTimeSec: 98,
    firstClearEssence: 75,
    goldBonusEssence: 40,
    goldSealReward: 1,
    waves: [
      {
        waveNumber: 1,
        title: 'OLEADA 1 · ECOS DEL VACÍO',
        subtitle: 'Acechadores y centinelas voltaicos · Refleja proyectiles con Pulso de Éter',
        reward: 20,
        enemies: [
          { archetype: 'void_blinker', element: 'eter', name: 'Acechador del Vacío', ox: -114, oy: -48 },
          { archetype: 'sentinel_ether', element: 'eter', name: 'Centinela Voltaico', ox: 114, oy: -48 },
          { archetype: 'duelist', element: 'eter', name: 'Hoja Prisma', ox: 0, oy: 96 }
        ]
      },
      {
        waveNumber: 2,
        title: 'OLEADA 2 · SINGULARIDAD DEL PRISMA',
        subtitle: 'Agrupa enemigos con Singularidad [L] y detona sinergias elementales cruzadas',
        reward: 24,
        enemies: [
          { archetype: 'sentinel_ether', element: 'eter', name: 'Centinela de Polaridad', ox: -116, oy: -60 },
          { archetype: 'sentinel_ether', element: 'eter', name: 'Centinela de Polaridad', ox: 116, oy: -60 },
          { archetype: 'void_blinker', element: 'eter', name: 'Sombra Astral', ox: -96, oy: 84 },
          { archetype: 'tank', element: 'kinetic', name: 'Coloso de Cuarzo', ox: 96, oy: 84, hasMetalArmor: true }
        ]
      },
      {
        waveNumber: 3,
        title: 'OLEADA 3 · CONVERGENCIA DEL ECLIPSE',
        subtitle: 'Prueba definitiva · Combina los 4 Núcleos de la Reliquia sin ceder terreno',
        reward: 31,
        enemies: [
          { archetype: 'tank', element: 'eter', name: 'Preboste del Prisma', ox: -98, oy: -54, hasMetalArmor: true },
          { archetype: 'void_blinker', element: 'eter', name: 'Espectro del Eclipse', ox: 98, oy: -54 },
          { archetype: 'sentinel_ether', element: 'eter', name: 'Arconte Menor', ox: 0, oy: -102 },
          { archetype: 'duelist', element: 'kinetic', name: 'Espada del Cenit', ox: -108, oy: 76 },
          { archetype: 'pyro_smith', element: 'fuego', name: 'Incinerador Estelar', ox: 108, oy: 76 }
        ]
      }
    ]
  }
};

/**
 * Obtiene la configuración de prueba correspondiente al `worldId` activo.
 * @param {string} worldId
 * @returns {Object}
 */
export function getBiomeTrial(worldId) {
  return BIOME_TRIALS[worldId] || BIOME_TRIALS.cave_exit_intro;
}
