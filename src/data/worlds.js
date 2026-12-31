/**
 * @module worlds
 * @description Catálogo ligero de los 4 Mundos / Biomas de *Be a Legend: El Legado de la Reliquia*
 * con carga dinámica bajo demanda (`import()`) para no analizar ni retener en RAM los JSONs de
 * escenarios que el jugador no está visitando actualmente.
 * @author Be a Legend Team
 * @version 2.0.0
 */

import { normalizeLevel } from './LevelSchema.js';

const LEVEL_IMPORTERS = {
  cave_exit_intro: () => import('./levels/cave_exit_intro.json'),
  marsh_of_spores: () => import('./levels/marsh_of_spores.json'),
  ash_caldera: () => import('./levels/ash_caldera.json'),
  astral_citadel: () => import('./levels/astral_citadel.json')
};

/** Importadores dinámicos de Interiores y Cuevas visitables (separados del Atlas de 4 Mundos) */
const INTERIOR_IMPORTERS = {
  interior_tarak_cabin: () => import('./levels/interiors/interior_tarak_cabin.json'),
  interior_tarak_cabin_f2: () => import('./levels/interiors/interior_tarak_cabin_f2.json'),
  interior_forge_workshop: () => import('./levels/interiors/interior_forge_workshop.json'),
  interior_forge_workshop_b1: () => import('./levels/interiors/interior_forge_workshop_b1.json'),
  interior_alchemist_apothecary: () => import('./levels/interiors/interior_alchemist_apothecary.json'),
  interior_regional_inn: () => import('./levels/interiors/interior_regional_inn.json'),
  interior_regional_inn_f2: () => import('./levels/interiors/interior_regional_inn_f2.json'),
  interior_cartographer_study: () => import('./levels/interiors/interior_cartographer_study.json'),
  interior_cartographer_study_f2: () => import('./levels/interiors/interior_cartographer_study_f2.json'),
  interior_relic_shrine: () => import('./levels/interiors/interior_relic_shrine.json'),
  interior_grand_library: () => import('./levels/interiors/interior_grand_library.json'),
  interior_grand_library_f2: () => import('./levels/interiors/interior_grand_library_f2.json'),
  cave_ember_grotto: () => import('./levels/interiors/cave_ember_grotto.json'),
  cave_mycelium_hollow: () => import('./levels/interiors/cave_mycelium_hollow.json'),
  cave_basalt_vault: () => import('./levels/interiors/cave_basalt_vault.json'),
  cave_astral_sanctum: () => import('./levels/interiors/cave_astral_sanctum.json')
};

/** @type {Map<string, Object>} Caché acotada solo al nivel activo o solicitado */
const _loadedLevelsCache = new Map();

/** @type {Map<string, Object>} Niveles esenciales fijados en memoria para evitar fallos de red */
const _pinnedLevels = new Map();

/**
 * Fija en memoria un escenario esencial (como el Mundo 1 inicial) para que nunca dependa de red
 * ni sea desalojado al cambiar de región.
 * @param {string} worldKey
 * @param {Object} data
 */
export function pinWorldData(worldKey, data) {
  if (!worldKey || !data) return;
  _pinnedLevels.set(worldKey, data);
  _loadedLevelsCache.set(worldKey, data);
}

/** @type {Map<string, Object>} Registro dinámico de mundos/zonas personalizadas y borradores del editor */
const _customWorlds = new Map();

/**
 * Registra un mundo o zona personalizada en memoria para ser cargado por el motor como un nivel estándar.
 * @param {Object} worldData - Objeto plano que cumple el contrato de nivel/zona JSON
 */
export function registerCustomWorld(worldData) {
  if (!worldData || !worldData.id) return;
  // Proteger los 4 mundos oficiales de la campaña contra sobreescrituras accidentales en localStorage
  if (LEVEL_IMPORTERS[worldData.id]) return;
  const normalized = normalizeLevel(worldData);
  normalized.id = worldData.id;
  _customWorlds.set(normalized.id, normalized);
  _loadedLevelsCache.set(normalized.id, normalized);
}

/**
 * Desregistra un mundo o zona personalizada liberando sus referencias.
 * @param {string} worldId
 */
export function unregisterCustomWorld(worldId) {
  if (!worldId) return;
  _customWorlds.delete(worldId);
  _loadedLevelsCache.delete(worldId);
}

/**
 * Obtiene la definición de un mundo o zona personalizada si existe.
 * @param {string} worldId
 * @returns {Object|null}
 */
export function getCustomWorld(worldId) {
  return _customWorlds.get(worldId) || null;
}

/**
 * Retorna todas las zonas/mundos personalizados registrados actualmente en memoria.
 * @returns {Object[]}
 */
export function getAllCustomWorlds() {
  return Array.from(_customWorlds.values());
}

/**
 * Retorna todas las zonas registradas pertenecientes a un mismo `worldId`, ordenadas por `zoneOrder`.
 * @param {string} worldId - Identificador del Mundo padre
 * @returns {Object[]}
 */
export function getZonesByWorld(worldId) {
  if (!worldId) return [];
  return Array.from(_customWorlds.values())
    .filter(z => z.worldId === worldId && z.id !== '__editor_playtest__')
    .sort((a, b) => (a.zoneOrder || 1) - (b.zoneOrder || 1));
}

/**
 * Carga bajo demanda el JSON de un escenario específico sin incluirlo en el bloque inicial.
 * Soporta tanto mundos oficiales (import dinámico) como mundos creados en el editor (registro en memoria).
 * @param {string} worldKey
 * @param {boolean} [evictOthers=true] - Si true, libera referencias de otros escenarios para comprimir RAM
 * @returns {Promise<Object|null>}
 */
export async function loadWorldData(worldKey, evictOthers = true) {
  if (!worldKey) return null;

  if (_customWorlds.has(worldKey)) {
    const data = _customWorlds.get(worldKey);
    if (evictOthers) {
      _loadedLevelsCache.clear();
      _loadedLevelsCache.set(worldKey, data);
    }
    return data;
  }

  if (_pinnedLevels.has(worldKey)) {
    const pinned = _pinnedLevels.get(worldKey);
    if (evictOthers) {
      _loadedLevelsCache.clear();
    }
    _loadedLevelsCache.set(worldKey, pinned);
    return pinned;
  }

  const importer = LEVEL_IMPORTERS[worldKey] || INTERIOR_IMPORTERS[worldKey];
  if (!importer) return null;
  if (_loadedLevelsCache.has(worldKey)) {
    return _loadedLevelsCache.get(worldKey);
  }
  const mod = await importer();
  const data = (mod && mod.default) ? mod.default : mod;
  if (evictOthers) {
    _loadedLevelsCache.clear();
  }
  _loadedLevelsCache.set(worldKey, data);
  return data;
}

/**
 * Libera explícitamente la referencia cacheada de un escenario.
 * @param {string} [worldKey]
 */
export function releaseWorldData(worldKey) {
  if (worldKey) {
    _loadedLevelsCache.delete(worldKey);
  } else {
    _loadedLevelsCache.clear();
  }
}

/**
 * Metadatos ligeros de los 4 mundos explorables (sin incrustar matrices JSON).
 * @constant {Record<string, Object>}
 */
export const WORLDS_CATALOG = {
  cave_exit_intro: {
    id: 'cave_exit_intro',
    index: 1,
    coreElement: 'Fuego',
    name: 'Claro de las Reliquias',
    subtitle: 'Mundo 1 · Aldea del Alba y Garganta del Roble',
    biome: 'cave_exit_intro',
    weather: 'pollen',
    accentColor: '#4ade80',
    description: 'Praderas musgosas, la Cueva Hendida y la Aldea del Alba con herrero, botica, desfiladeros y el Guardián Zarza.',
    dayCycleProfile: {
      phases: [
        { id: 'day', name: 'Amanecer del Claro', weight: 0.48, tint: 'rgba(14, 22, 52, 0.14)', glowMult: 0.9, modifiers: {} },
        { id: 'dusk', name: 'Ocaso Ámbar', weight: 0.24, tint: 'rgba(42, 24, 48, 0.28)', glowMult: 1.15, modifiers: {} },
        { id: 'night', name: 'Noche Estrellada', weight: 0.28, tint: 'rgba(10, 16, 42, 0.40)', glowMult: 1.35, modifiers: { enemyVisionMult: 0.85 } }
      ]
    }
  },
  marsh_of_spores: {
    id: 'marsh_of_spores',
    index: 2,
    coreElement: 'Raíces',
    name: 'Pantano de Esporas',
    subtitle: 'Mundo 2 · Poblado Velo Hongar',
    biome: 'marsh_of_spores',
    weather: 'spores',
    accentColor: '#2dd4bf',
    description: 'Poblado sobre palafitos entre canales cenagosos, tótems druídicos, la Tejedora del Cieno y la Matriarca.',
    dayCycleProfile: {
      phases: [
        { id: 'day', name: 'Bruma Breve', weight: 0.25, tint: 'rgba(13, 38, 52, 0.22)', glowMult: 0.95, modifiers: {} },
        { id: 'dusk', name: 'Atardecer Esmeralda', weight: 0.25, tint: 'rgba(12, 44, 48, 0.32)', glowMult: 1.15, modifiers: {} },
        { id: 'night', name: 'Noche Bioluminiscente', weight: 0.50, tint: 'rgba(8, 26, 44, 0.44)', glowMult: 1.45, modifiers: { enemyVisionMult: 0.75, biolumBoost: 1.35 } }
      ]
    }
  },
  ash_caldera: {
    id: 'ash_caldera',
    index: 3,
    coreElement: 'Embestida',
    name: 'Caldera de Ceniza',
    subtitle: 'Mundo 3 · Bastión Forjaceniza',
    biome: 'ash_caldera',
    weather: 'embers',
    accentColor: '#fb923c',
    description: 'Fortaleza volcánica de artesanos del magma, puentes sobre lava, el Alcaide Acorazado y el Coloso de la Fragua.',
    dayCycleProfile: {
      phases: [
        { id: 'day', name: 'Calma Cenicienta', weight: 0.38, tint: 'rgba(38, 18, 28, 0.26)', glowMult: 1.0, modifiers: {} },
        { id: 'forge', name: 'Hora de la Fragua', weight: 0.34, tint: 'rgba(52, 18, 20, 0.38)', glowMult: 1.4, modifiers: { enemyAggroMult: 1.18, thermalBoost: true } },
        { id: 'night', name: 'Noche de Brasas', weight: 0.28, tint: 'rgba(26, 12, 24, 0.42)', glowMult: 1.25, modifiers: { enemyVisionMult: 0.9 } }
      ]
    }
  },
  astral_citadel: {
    id: 'astral_citadel',
    index: 4,
    coreElement: 'Éter',
    name: 'Ciudadela Astral',
    subtitle: 'Mundo 4 · Enclave del Prisma',
    biome: 'astral_citadel',
    weather: 'stardust',
    accentColor: '#c084fc',
    description: 'Ciudadela celeste suspendida sobre el vacío estelar donde el Segador Astral y el Arconte custodian el Cenit.',
    dayCycleProfile: {
      phases: [
        { id: 'day', name: 'Fase Solar Pálida', weight: 0.36, tint: 'rgba(19, 14, 48, 0.24)', glowMult: 0.95, modifiers: {} },
        { id: 'dusk', name: 'Crepúsculo Violeta', weight: 0.30, tint: 'rgba(28, 14, 60, 0.34)', glowMult: 1.2, modifiers: {} },
        { id: 'eclipse', name: 'Eclipse Total', weight: 0.34, tint: 'rgba(14, 8, 38, 0.46)', glowMult: 1.5, modifiers: { energyRegenMult: 1.20, astralReveal: true } }
      ]
    }
  }
};

/** Lista ordenada de los mundos para itinerarios del Atlas */
export const WORLDS_LIST = [
  WORLDS_CATALOG.cave_exit_intro,
  WORLDS_CATALOG.marsh_of_spores,
  WORLDS_CATALOG.ash_caldera,
  WORLDS_CATALOG.astral_citadel
];

/** Catálogo ligero de Interiores y Cuevas visitables */
export const INTERIORS_CATALOG = {
  interior_tarak_cabin: {
    id: 'interior_tarak_cabin',
    isInterior: true,
    name: 'Cabaña de Tarak',
    subtitle: 'Interior · Aldea del Alba',
    biome: 'interior_wood',
    weather: 'none',
    accentColor: '#C99B63'
  },
  interior_forge_workshop: {
    id: 'interior_forge_workshop',
    isInterior: true,
    name: 'Taller del Herrero',
    subtitle: 'Interior · Forja del Alba',
    biome: 'interior_forge',
    weather: 'embers',
    accentColor: '#C96A42'
  },
  interior_alchemist_apothecary: {
    id: 'interior_alchemist_apothecary',
    isInterior: true,
    name: 'Botica de la Bruma',
    subtitle: 'Interior · Botica Alquímica',
    biome: 'interior_apothecary',
    weather: 'none',
    accentColor: '#4E9F85'
  },
  interior_regional_inn: {
    id: 'interior_regional_inn',
    isInterior: true,
    name: 'Posada del Alba',
    subtitle: 'Interior · Posada Regional',
    biome: 'interior_inn',
    weather: 'none',
    accentColor: '#D4A349'
  },
  interior_cartographer_study: {
    id: 'interior_cartographer_study',
    isInterior: true,
    name: 'Estudio del Cartógrafo',
    subtitle: 'Interior · Mesa Topográfica',
    biome: 'interior_study',
    weather: 'none',
    accentColor: '#94A3B8'
  },
  interior_relic_shrine: {
    id: 'interior_relic_shrine',
    isInterior: true,
    name: 'Santuario de la Reliquia',
    subtitle: 'Interior · Cámara de Resonancia',
    biome: 'interior_shrine',
    weather: 'none',
    accentColor: '#38BDF8'
  },
  interior_grand_library: {
    id: 'interior_grand_library',
    isInterior: true,
    name: 'Gran Biblioteca del Alba',
    subtitle: 'Interior · Planta Baja',
    biome: 'interior_library',
    weather: 'none',
    accentColor: '#D4A349'
  },
  interior_grand_library_f2: {
    id: 'interior_grand_library_f2',
    isInterior: true,
    name: 'Galería de Códices Prohibidos',
    subtitle: 'Interior · Biblioteca Planta Alta',
    biome: 'interior_library',
    weather: 'none',
    accentColor: '#D4A349'
  },
  interior_forge_workshop_b1: {
    id: 'interior_forge_workshop_b1',
    isInterior: true,
    name: 'Sótano de Crisoles',
    subtitle: 'Interior · Subsuelo de la Forja',
    biome: 'cave_grotto',
    weather: 'embers',
    accentColor: '#E06D3B'
  },
  interior_tarak_cabin_f2: {
    id: 'interior_tarak_cabin_f2',
    isInterior: true,
    name: 'Desván de Tarak',
    subtitle: 'Interior · Planta Alta',
    biome: 'interior_wood',
    weather: 'none',
    accentColor: '#C99B63'
  },
  interior_regional_inn_f2: {
    id: 'interior_regional_inn_f2',
    isInterior: true,
    name: 'Habitaciones de la Posada',
    subtitle: 'Interior · Posada Planta Alta',
    biome: 'interior_inn',
    weather: 'none',
    accentColor: '#D4A349'
  },
  interior_cartographer_study_f2: {
    id: 'interior_cartographer_study_f2',
    isInterior: true,
    name: 'Cúpula del Astrolabio',
    subtitle: 'Interior · Torre del Astrolabio',
    biome: 'interior_study',
    weather: 'none',
    accentColor: '#94A3B8'
  },
  cave_ember_grotto: {
    id: 'cave_ember_grotto',
    isInterior: true,
    name: 'Cueva de las Brasas',
    subtitle: 'Gruta Secreta · Mundo 1',
    biome: 'cave_grotto',
    weather: 'embers',
    accentColor: '#E06D3B'
  },
  cave_mycelium_hollow: {
    id: 'cave_mycelium_hollow',
    isInterior: true,
    name: 'Caverna Micelar',
    subtitle: 'Gruta Secreta · Mundo 2',
    biome: 'cave_mycelium',
    weather: 'spores',
    accentColor: '#34D399'
  },
  cave_basalt_vault: {
    id: 'cave_basalt_vault',
    isInterior: true,
    name: 'Bóveda de Basalto',
    subtitle: 'Gruta Secreta · Mundo 3',
    biome: 'cave_basalt',
    weather: 'embers',
    accentColor: '#38BDF8'
  },
  cave_astral_sanctum: {
    id: 'cave_astral_sanctum',
    isInterior: true,
    name: 'Gruta del Observatorio',
    subtitle: 'Gruta Secreta · Mundo 4',
    biome: 'cave_astral',
    weather: 'stardust',
    accentColor: '#A855F7'
  }
};
