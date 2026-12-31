/**
 * @module AtmosphereProfiles
 * @description Catálogo cerrado de perfiles atmosféricos para *Be a Legend* alineado con
 * `art-direction.md` y `src/data/registries/lighting.registry.json`.
 * Define tinte ambiental base, comportamiento de partículas Zero-GC (`EnvironmentAtmosphereSystem`)
 * y preset acústico (`AudioManager.setSpaceAcoustics`).
 * @author Be a Legend Team
 * @version 1.0.0
 */

/** @constant {Record<string, Object>} */
export const ATMOSPHERE_PROFILES = Object.freeze({
  interior_forge: Object.freeze({
    id: 'interior_forge',
    ambientLight: 'rgba(24, 17, 16, 0.42)',
    isInterior: true,
    glowMult: 1.15,
    particleBehavior: 'EMBER_RISE',
    particleColors: ['#C96A42', '#D4A349'],
    maxParticles: 48,
    acousticsPreset: 'forge_stone'
  }),
  interior_wood_cabin: Object.freeze({
    id: 'interior_wood_cabin',
    ambientLight: 'rgba(18, 22, 32, 0.36)',
    isInterior: true,
    glowMult: 1.0,
    particleBehavior: 'DUST_SHAFT',
    particleColors: ['#E6ECF2', '#CBD5E1'],
    maxParticles: 40,
    acousticsPreset: 'wood_cabin'
  }),
  interior_apothecary: Object.freeze({
    id: 'interior_apothecary',
    ambientLight: 'rgba(14, 24, 22, 0.40)',
    isInterior: true,
    glowMult: 1.08,
    particleBehavior: 'VAPOR_BUBBLE',
    particleColors: ['#4E9F85', '#6EE7B7'],
    maxParticles: 44,
    acousticsPreset: 'apothecary_glass'
  }),
  interior_inn: Object.freeze({
    id: 'interior_inn',
    ambientLight: 'rgba(20, 24, 34, 0.34)',
    isInterior: true,
    glowMult: 1.05,
    particleBehavior: 'DUST_SHAFT',
    particleColors: ['#E6ECF2', '#E09F6B'],
    maxParticles: 42,
    acousticsPreset: 'inn_warm'
  }),
  interior_study: Object.freeze({
    id: 'interior_study',
    ambientLight: 'rgba(15, 22, 32, 0.32)',
    isInterior: true,
    glowMult: 0.96,
    particleBehavior: 'DUST_SHAFT',
    particleColors: ['#CBD5E1', '#D4A349'],
    maxParticles: 36,
    acousticsPreset: 'study_quiet'
  }),
  interior_shrine: Object.freeze({
    id: 'interior_shrine',
    ambientLight: 'rgba(13, 19, 28, 0.56)',
    isInterior: true,
    glowMult: 1.25,
    particleBehavior: 'STATIC_SPARK',
    particleColors: ['#38BDF8', '#D4A349'],
    maxParticles: 48,
    acousticsPreset: 'shrine_hall'
  }),
  interior_library: Object.freeze({
    id: 'interior_library',
    ambientLight: 'rgba(16, 20, 30, 0.40)',
    isInterior: true,
    glowMult: 1.0,
    particleBehavior: 'DUST_SHAFT',
    particleColors: ['#E6ECF2', '#D4A349'],
    maxParticles: 40,
    acousticsPreset: 'study_quiet'
  }),
  cave_grotto: Object.freeze({
    id: 'cave_grotto',
    ambientLight: 'rgba(8, 10, 24, 0.80)',
    isInterior: true,
    glowMult: 1.15,
    particleBehavior: 'DRIP_BALLISTIC',
    particleColors: ['#93C5FD', '#D4A349'],
    maxParticles: 48,
    acousticsPreset: 'cave_echo'
  }),
  cave_mycelium: Object.freeze({
    id: 'cave_mycelium',
    ambientLight: 'rgba(8, 16, 22, 0.78)',
    isInterior: true,
    glowMult: 1.25,
    particleBehavior: 'SPORE_DRIFT',
    particleColors: ['#6EE7B7', '#34D399'],
    maxParticles: 48,
    acousticsPreset: 'cave_echo'
  }),
  cave_basalt: Object.freeze({
    id: 'cave_basalt',
    ambientLight: 'rgba(10, 10, 20, 0.82)',
    isInterior: true,
    glowMult: 1.2,
    particleBehavior: 'EMBER_RISE',
    particleColors: ['#38BDF8', '#E06D3B'],
    maxParticles: 48,
    acousticsPreset: 'cave_echo'
  }),
  cave_astral: Object.freeze({
    id: 'cave_astral',
    ambientLight: 'rgba(10, 8, 28, 0.80)',
    isInterior: true,
    glowMult: 1.3,
    particleBehavior: 'STATIC_SPARK',
    particleColors: ['#A855F7', '#CBD5E1'],
    maxParticles: 48,
    acousticsPreset: 'cave_echo'
  }),
  cave_exit_intro: Object.freeze({
    id: 'cave_exit_intro',
    ambientLight: 'rgba(14, 22, 52, 0.22)',
    isInterior: false,
    glowMult: 1.0,
    particleBehavior: 'SPORE_DRIFT',
    particleColors: ['#E6ECF2', '#D4A349'],
    maxParticles: 24,
    acousticsPreset: 'exterior_open'
  }),
  marsh_of_spores: Object.freeze({
    id: 'marsh_of_spores',
    ambientLight: 'rgba(13, 38, 52, 0.34)',
    isInterior: false,
    glowMult: 1.15,
    particleBehavior: 'SPORE_DRIFT',
    particleColors: ['#6EE7B7', '#34D399'],
    maxParticles: 36,
    acousticsPreset: 'exterior_open'
  }),
  ash_caldera: Object.freeze({
    id: 'ash_caldera',
    ambientLight: 'rgba(38, 18, 28, 0.36)',
    isInterior: false,
    glowMult: 1.2,
    particleBehavior: 'EMBER_RISE',
    particleColors: ['#E06D3B', '#D4A349'],
    maxParticles: 36,
    acousticsPreset: 'exterior_open'
  }),
  astral_citadel: Object.freeze({
    id: 'astral_citadel',
    ambientLight: 'rgba(19, 14, 48, 0.34)',
    isInterior: false,
    glowMult: 1.25,
    particleBehavior: 'STATIC_SPARK',
    particleColors: ['#A855F7', '#CBD5E1'],
    maxParticles: 32,
    acousticsPreset: 'exterior_open'
  })
});

/**
 * Resuelve un perfil atmosférico a partir de `atmosphereProfileId` o `biome`,
 * con alias seguros para nombres heredados (`interior_wood`, `starting_clearing`).
 * @param {string} profileIdOrBiome
 * @returns {Object}
 */
export function getAtmosphereProfile(profileIdOrBiome) {
  if (!profileIdOrBiome) return ATMOSPHERE_PROFILES.cave_exit_intro;
  if (ATMOSPHERE_PROFILES[profileIdOrBiome]) return ATMOSPHERE_PROFILES[profileIdOrBiome];
  if (profileIdOrBiome === 'interior_wood') return ATMOSPHERE_PROFILES.interior_wood_cabin;
  if (profileIdOrBiome === 'starting_clearing') return ATMOSPHERE_PROFILES.cave_exit_intro;
  return ATMOSPHERE_PROFILES.cave_exit_intro;
}
