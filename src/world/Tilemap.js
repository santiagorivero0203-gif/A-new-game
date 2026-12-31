/**
 * @module Tilemap
 * @description Motor de terreno pre-horneado de alto rendimiento para mundos Top-Down.
 *
 * Implementa tres mejoras arquitectónicas clave sobre Canvas 2D:
 * 1. **Pre-horneado offscreen O(1)**: Toda la geometría estática del mapa se renderiza una vez
 *    en `offscreenCanvas` y se copia por frame mediante recorte de frustum en `render()`.
 * 2. **Sistema Dual-Grid (-16 px en X/Y)**: Tras pintar la malla lógica, una segunda pasada
 *    desplazada `-tileSize/2` evalúa las 4 esquinas entre losetas vecinas para suavizar
 *    senderos, orillas de ríos y lindes con curvas orgánicas y sin costuras cuadradas.
 * 3. **Proyección de Gabinete (Elevación y Acantilados)**: Los bordes de mesetas (`tile === 2`)
 *    proyectan caras frontales de acantilado y sombra índigo hacia la fila inferior, dotando
 *    al plano cenital de volumen estilo *Eastward* / *The Minish Cap*.
 *
 * @author Be a Legend Team
 * @version 2.0.0
 */

/**
 * Definición cromática Hue-Shifted por bioma para los 4 Mundos de *Be a Legend*.
 * @constant {Record<string, Object>}
 */
export const BIOME_PALETTES = {
  cave_exit_intro: {
    name: 'Claro de las Reliquias',
    grassBase: '#52a549',
    grassMid: '#3d8b40',
    grassLight: '#88d459',
    grassShadow: '#1f5647',
    dirtBase: '#b57c4e',
    dirtDark: '#7e4938',
    dirtLight: '#d8a46f',
    cliffTop: '#64748b',
    cliffFace: '#475569',
    cliffShadow: '#283548',
    cliffRim: '#94a3b8',
    waterBase: '#0284c7',
    waterDeep: '#1e3a8a',
    waterFoam: '#bae6fd',
    bridgeBase: '#92400e',
    bridgeGrain: '#581c3a',
    bridgeRim: '#fbbf24',
    plazaBase: '#94a3b8',
    plazaTrim: '#64748b',
    plazaGold: '#eab308',
    flowerA: '#f8fafc',
    flowerB: '#fde047'
  },
  starting_clearing: null, // Alias asignado debajo
  marsh_of_spores: {
    name: 'Pantano de Esporas',
    grassBase: '#134e4a',
    grassMid: '#0f3d3e',
    grassLight: '#2dd4bf',
    grassShadow: '#1e1b4b',
    dirtBase: '#583148',
    dirtDark: '#3b1636',
    dirtLight: '#8e4b66',
    cliffTop: '#312e81',
    cliffFace: '#1e1b4b',
    cliffShadow: '#0f172a',
    cliffRim: '#6366f1',
    waterBase: '#0d9488',
    waterDeep: '#164e63',
    waterFoam: '#5eead4',
    bridgeBase: '#5c2d3a',
    bridgeGrain: '#3b1124',
    bridgeRim: '#2dd4bf',
    plazaBase: '#475569',
    plazaTrim: '#312e81',
    plazaGold: '#5eead4',
    flowerA: '#a855f7',
    flowerB: '#5eead4'
  },
  ash_caldera: {
    name: 'Caldera de Ceniza',
    grassBase: '#292524',
    grassMid: '#1c1917',
    grassLight: '#57534e',
    grassShadow: '#18181b',
    dirtBase: '#5c2818',
    dirtDark: '#3f1518',
    dirtLight: '#9a3412',
    cliffTop: '#3f3f46',
    cliffFace: '#27272a',
    cliffShadow: '#09090b',
    cliffRim: '#fb923c',
    waterBase: '#ea580c',   // Ríos de magma incandescente
    waterDeep: '#991b1b',
    waterFoam: '#fde047',
    bridgeBase: '#475569',  // Puentes de hierro forjado
    bridgeGrain: '#1e293b',
    bridgeRim: '#f97316',
    plazaBase: '#44403c',
    plazaTrim: '#292524',
    plazaGold: '#f97316',
    flowerA: '#fb923c',
    flowerB: '#facc15'
  },
  astral_citadel: {
    name: 'Ciudadela Astral',
    grassBase: '#312e81',
    grassMid: '#1e1b4b',
    grassLight: '#6366f1',
    grassShadow: '#0f172a',
    dirtBase: '#94a3b8',
    dirtDark: '#475569',
    dirtLight: '#e2e8f0',
    cliffTop: '#4338ca',
    cliffFace: '#1e1b4b',
    cliffShadow: '#090919',
    cliffRim: '#a5b4fc',
    waterBase: '#7c3aed',   // Cauces de éter cósmico
    waterDeep: '#2e1065',
    waterFoam: '#f5d0fe',
    bridgeBase: '#0ea5e9',  // Pasarelas de cristal rúnico
    bridgeGrain: '#1e3a8a',
    bridgeRim: '#e0f2fe',
    plazaBase: '#cbd5e1',
    plazaTrim: '#64748b',
    plazaGold: '#facc15',
    flowerA: '#e879f9',
    flowerB: '#38bdf8'
  },
  interior_wood: {
    name: 'Interior de Madera',
    grassBase: '#5A3F2B',
    grassMid: '#4E3524',
    grassLight: '#6B4C35',
    grassShadow: '#3A2619',
    dirtBase: '#7C5333',
    dirtDark: '#5C3B22',
    dirtLight: '#9A6B41',
    cliffTop: '#332419',
    cliffFace: '#241911',
    cliffShadow: '#160F0A',
    cliffRim: '#5D4532',
    waterBase: '#385C6E',
    waterDeep: '#223B48',
    waterFoam: '#8BAAB8',
    bridgeBase: '#6B4C35',
    bridgeGrain: '#4E3524',
    bridgeRim: '#9A6B41',
    plazaBase: '#7A3E36',
    plazaTrim: '#592B25',
    plazaGold: '#C8A25A',
    flowerA: '#7A3E36',
    flowerB: '#5D4532'
  },
  interior_forge: {
    name: 'Taller de Forja',
    grassBase: '#352D2B',
    grassMid: '#2C2523',
    grassLight: '#453A37',
    grassShadow: '#1C1716',
    dirtBase: '#4B3A32',
    dirtDark: '#362923',
    dirtLight: '#634D42',
    cliffTop: '#292220',
    cliffFace: '#1C1716',
    cliffShadow: '#110E0D',
    cliffRim: '#5C4338',
    waterBase: '#B4532A',
    waterDeep: '#6B2A18',
    waterFoam: '#E06D3B',
    bridgeBase: '#475569',
    bridgeGrain: '#27303F',
    bridgeRim: '#C96A42',
    plazaBase: '#524744',
    plazaTrim: '#3A312E',
    plazaGold: '#C96A42',
    flowerA: '#524744',
    flowerB: '#C96A42'
  },
  interior_apothecary: {
    name: 'Botica Alquímica',
    grassBase: '#16221F',
    grassMid: '#1F312D',
    grassLight: '#28403B',
    grassShadow: '#0D131C',
    dirtBase: '#314E47',
    dirtDark: '#1F312D',
    dirtLight: '#4E9F85',
    cliffTop: '#16221F',
    cliffFace: '#0F1816',
    cliffShadow: '#0D131C',
    cliffRim: '#314E47',
    waterBase: '#4E9F85',
    waterDeep: '#1F312D',
    waterFoam: '#6EE7B7',
    bridgeBase: '#4A3A35',
    bridgeGrain: '#2C2422',
    bridgeRim: '#D4A349',
    plazaBase: '#1F312D',
    plazaTrim: '#314E47',
    plazaGold: '#D4A349',
    flowerA: '#4E9F85',
    flowerB: '#D4A349'
  },
  interior_inn: {
    name: 'Posada Regional',
    grassBase: '#4E3524',
    grassMid: '#432D1E',
    grassLight: '#5C3F2B',
    grassShadow: '#301F14',
    dirtBase: '#6E2F2C',
    dirtDark: '#4F201E',
    dirtLight: '#873E3A',
    cliffTop: '#192330',
    cliffFace: '#121A24',
    cliffShadow: '#0D131C',
    cliffRim: '#3B4D63',
    waterBase: '#385C6E',
    waterDeep: '#223B48',
    waterFoam: '#93C5FD',
    bridgeBase: '#6B4C35',
    bridgeGrain: '#4E3524',
    bridgeRim: '#D4A349',
    plazaBase: '#2A323D',
    plazaTrim: '#1C222B',
    plazaGold: '#D4A349',
    flowerA: '#E09F6B',
    flowerB: '#D4A349'
  },
  interior_study: {
    name: 'Estudio Cartográfico',
    grassBase: '#141D26',
    grassMid: '#121A24',
    grassLight: '#192330',
    grassShadow: '#0D131C',
    dirtBase: '#4E3524',
    dirtDark: '#3A2619',
    dirtLight: '#6B4C35',
    cliffTop: '#192330',
    cliffFace: '#121A24',
    cliffShadow: '#0D131C',
    cliffRim: '#2F4054',
    waterBase: '#2F4054',
    waterDeep: '#192330',
    waterFoam: '#94A3B8',
    bridgeBase: '#4A3A35',
    bridgeGrain: '#2C2422',
    bridgeRim: '#D4A349',
    plazaBase: '#192330',
    plazaTrim: '#2F4054',
    plazaGold: '#D4A349',
    flowerA: '#94A3B8',
    flowerB: '#D4A349'
  },
  interior_shrine: {
    name: 'Santuario de la Reliquia',
    grassBase: '#121A24',
    grassMid: '#0D131C',
    grassLight: '#192330',
    grassShadow: '#050811',
    dirtBase: '#192330',
    dirtDark: '#121A24',
    dirtLight: '#2F4054',
    cliffTop: '#0D131C',
    cliffFace: '#050811',
    cliffShadow: '#050811',
    cliffRim: '#2F4054',
    waterBase: '#38BDF8',
    waterDeep: '#1E293B',
    waterFoam: '#E6ECF2',
    bridgeBase: '#223041',
    bridgeGrain: '#192330',
    bridgeRim: '#D4A349',
    plazaBase: '#192330',
    plazaTrim: '#2F4054',
    plazaGold: '#D4A349',
    flowerA: '#38BDF8',
    flowerB: '#D4A349'
  },
  interior_library: {
    name: 'Gran Biblioteca',
    grassBase: '#4B3322',
    grassMid: '#3C2719',
    grassLight: '#5C3F2B',
    grassShadow: '#261810',
    dirtBase: '#5C2A2E',
    dirtDark: '#3E1C1F',
    dirtLight: '#7A3E36',
    cliffTop: '#192330',
    cliffFace: '#121A24',
    cliffShadow: '#0D131C',
    cliffRim: '#4A3A35',
    waterBase: '#2F4054',
    waterDeep: '#192330',
    waterFoam: '#CBD5E1',
    bridgeBase: '#5C381E',
    bridgeGrain: '#3C2719',
    bridgeRim: '#D4A349',
    plazaBase: '#1C2532',
    plazaTrim: '#2F4054',
    plazaGold: '#D4A349',
    flowerA: '#D4A349',
    flowerB: '#94A3B8'
  },
  cave_grotto: {
    name: 'Gruta Subterránea',
    grassBase: '#2A333E',
    grassMid: '#222A33',
    grassLight: '#3B4654',
    grassShadow: '#141A22',
    dirtBase: '#4A3B32',
    dirtDark: '#352923',
    dirtLight: '#635044',
    cliffTop: '#1E252E',
    cliffFace: '#151B22',
    cliffShadow: '#0B0F14',
    cliffRim: '#475569',
    waterBase: '#2B6E86',
    waterDeep: '#1A4354',
    waterFoam: '#7EC4D9',
    bridgeBase: '#6B4C35',
    bridgeGrain: '#4A3324',
    bridgeRim: '#947052',
    plazaBase: '#424E5E',
    plazaTrim: '#2D3744',
    plazaGold: '#D4A349',
    flowerA: '#E06D3B',
    flowerB: '#7EC4D9'
  },
  cave_mycelium: {
    name: 'Caverna Micelar',
    grassBase: '#1C3536',
    grassMid: '#152A2B',
    grassLight: '#284C4C',
    grassShadow: '#0E1B1E',
    dirtBase: '#3A2E38',
    dirtDark: '#271E26',
    dirtLight: '#52414F',
    cliffTop: '#172329',
    cliffFace: '#10191E',
    cliffShadow: '#090F13',
    cliffRim: '#346E6A',
    waterBase: '#1E7A74',
    waterDeep: '#124A47',
    waterFoam: '#6EE7C8',
    bridgeBase: '#51373C',
    bridgeGrain: '#362326',
    bridgeRim: '#4E9F85',
    plazaBase: '#364A4B',
    plazaTrim: '#233233',
    plazaGold: '#34D399',
    flowerA: '#34D399',
    flowerB: '#818CF8'
  },
  cave_basalt: {
    name: 'Bóveda de Basalto',
    grassBase: '#26272B',
    grassMid: '#1E1F23',
    grassLight: '#36383E',
    grassShadow: '#121316',
    dirtBase: '#4A3128',
    dirtDark: '#33201A',
    dirtLight: '#694538',
    cliffTop: '#1B1C20',
    cliffFace: '#131417',
    cliffShadow: '#0B0C0E',
    cliffRim: '#52525B',
    waterBase: '#C24D27',
    waterDeep: '#7A2A14',
    waterFoam: '#E06D3B',
    bridgeBase: '#475569',
    bridgeGrain: '#2B3544',
    bridgeRim: '#9CB3C9',
    plazaBase: '#3F424A',
    plazaTrim: '#2A2C32',
    plazaGold: '#38BDF8',
    flowerA: '#E06D3B',
    flowerB: '#9CB3C9'
  },
  cave_astral: {
    name: 'Gruta del Observatorio',
    grassBase: '#21223A',
    grassMid: '#18192E',
    grassLight: '#313354',
    grassShadow: '#0F1020',
    dirtBase: '#3A3E52',
    dirtDark: '#272A3B',
    dirtLight: '#555A75',
    cliffTop: '#18182C',
    cliffFace: '#101020',
    cliffShadow: '#090913',
    cliffRim: '#5B6296',
    waterBase: '#5B3FA8',
    waterDeep: '#322066',
    waterFoam: '#C4B5FD',
    bridgeBase: '#2E6A8E',
    bridgeGrain: '#1D435E',
    bridgeRim: '#93C5FD',
    plazaBase: '#47506B',
    plazaTrim: '#2F364C',
    plazaGold: '#D4A349',
    flowerA: '#A855F7',
    flowerB: '#38BDF8'
  }
};
BIOME_PALETTES.starting_clearing = BIOME_PALETTES.cave_exit_intro;

export class Tilemap {
  /**
   * @param {number} [cols=40] - Columnas de la cuadrícula lógica.
   * @param {number} [rows=40] - Filas de la cuadrícula lógica.
   * @param {number} [tileSize=32] - Tamaño en px por loseta lógica.
   * @param {string} [layoutPreset='starting_clearing'] - Bioma o preset de disposición.
   * @param {number[][]|null} [customGrid=null] - Matriz explícita `[row][col]` opcional desde JSON.
   */
  constructor(cols = 40, rows = 40, tileSize = 32, layoutPreset = 'starting_clearing', customGrid = null) {
    this.cols = cols;
    this.rows = rows;
    this.tileSize = tileSize;
    this.layoutPreset = layoutPreset;
    this.biomeKey = BIOME_PALETTES[layoutPreset] ? layoutPreset : 'cave_exit_intro';
    this.width = cols * tileSize;
    this.height = rows * tileSize;

    /** @type {number[][]} Matriz 2D [row][col] de IDs de terreno (0..5) */
    this.grid = [];

    /** @type {number} Tamaño espacial de cada chunk lógico en losetas (8x8 = 256x256 px) */
    this.chunkTiles = 8;
    this.chunkPx = this.chunkTiles * this.tileSize;
    this.chunkCols = Math.ceil(this.cols / this.chunkTiles);
    this.chunkRows = Math.ceil(this.rows / this.chunkTiles);

    /** @type {Map<string, HTMLCanvasElement>} Paleta Flyweight de variantes únicas de loseta (compartidas por todo el bioma) */
    this._tileStamps = new Map();
    /** @type {Map<string, HTMLCanvasElement>} Caché LRU de chunks visibles renderizados bajo demanda */
    this._chunkCache = new Map();
    /** @type {number} Tope de chunks de terreno cacheados simultáneamente en RAM */
    this.maxCachedChunks = 18;
    /** @type {string|null} Bioma asociado actualmente a la paleta Flyweight horneada */
    this._stampsBiomeKey = null;

    if (Array.isArray(customGrid) && customGrid.length === rows) {
      this.grid = customGrid.map(row => row.slice());
    } else {
      this.generateLayout();
    }

    // Garantizar que `elevationGrid` exista siempre desde la construcción inicial (Mundo 1 incluido)
    this._buildElevationGrid(null);
  }

  /**
   * Reconfigura dimensiones, bioma y grilla del tilemap al cambiar de Mundo y lo reconstruye.
   * @param {Object} levelData - Metadatos del nivel JSON.
   * @param {import('../core/ResourceManager.js').ResourceManager|null} [resourceManager=null]
   */
  reconfigureFromLevel(levelData, resourceManager = null) {
    const mapCfg = levelData.map || levelData;
    this.cols = mapCfg.cols || levelData.cols || 40;
    this.rows = mapCfg.rows || levelData.rows || 40;
    this.tileSize = mapCfg.tileSize || levelData.tileSize || 32;
    this.layoutPreset = levelData.layoutPreset || levelData.biome || 'cave_exit_intro';
    this.biomeKey = BIOME_PALETTES[levelData.biome || this.layoutPreset]
      ? (levelData.biome || this.layoutPreset)
      : 'cave_exit_intro';
    this.isInteriorBiome = this.biomeKey.startsWith('interior_');
    this.isCaveBiome = this.biomeKey.startsWith('cave_') && this.biomeKey !== 'cave_exit_intro';
    this.wallWindows = Array.isArray(levelData.wallWindows) ? levelData.wallWindows : [];
    this.width = this.cols * this.tileSize;
    this.height = this.rows * this.tileSize;
    this.chunkPx = this.chunkTiles * this.tileSize;
    this.chunkCols = Math.ceil(this.cols / this.chunkTiles);
    this.chunkRows = Math.ceil(this.rows / this.chunkTiles);

    if (Array.isArray(levelData.terrainGrid) && levelData.terrainGrid.length === this.rows) {
      this.grid = levelData.terrainGrid.map(row => row.slice());
    } else {
      this.generateLayout();
    }

    this._buildElevationGrid(levelData.elevationZones);
    this.build(resourceManager);
  }

  /**
   * Construye la capa discreta de altura 2.5D (`0=foso/agua, 1=base, 2=terraza, 3=cumbre`).
   * Soporta escaleras transitables (`tile === 6`) y puentes (`tile === 4`) con elevación coherente.
   * @param {Array<{x1: number, y1: number, x2: number, y2: number, level: number}>} [elevationZones]
   * @private
   */
  _buildElevationGrid(elevationZones = null) {
    const total = this.cols * this.rows;
    this.elevationGrid = new Uint8Array(total);
    for (let r = 0; r < this.rows; r++) {
      const row = this.grid[r];
      const base = r * this.cols;
      for (let c = 0; c < this.cols; c++) {
        const t = row ? row[c] : 0;
        this.elevationGrid[base + c] = t === 3 ? 0 : (t === 2 ? 3 : 1);
      }
    }
    if (Array.isArray(elevationZones) && elevationZones.length > 0) {
      const ts = this.tileSize || 32;
      for (let i = 0; i < elevationZones.length; i++) {
        const z = elevationZones[i];
        if (!z) continue;
        const lvl = Math.max(1, Math.min(3, Math.round(z.level ?? 2)));
        const zx1 = z.x1 ?? z.x ?? 0;
        const zy1 = z.y1 ?? z.y ?? 0;
        const zx2 = z.x2 ?? (zx1 + (z.width || 0));
        const zy2 = z.y2 ?? (zy1 + (z.height || 0));
        const c0 = Math.max(0, Math.floor(zx1 / ts));
        const c1 = Math.min(this.cols - 1, Math.floor((zx2 - 1) / ts));
        const r0 = Math.max(0, Math.floor(zy1 / ts));
        const r1 = Math.min(this.rows - 1, Math.floor((zy2 - 1) / ts));
        for (let r = r0; r <= r1; r++) {
          const base = r * this.cols;
          for (let c = c0; c <= c1; c++) {
            const t = this.grid[r]?.[c];
            if (t !== 3 && t !== 2) this.elevationGrid[base + c] = lvl;
          }
        }
      }
    }
  }

  /**
   * Indica si la loseta `(col, row)` es una escalera o rampa 2.5D (`tile === 6`).
   * @param {number} col
   * @param {number} row
   * @returns {boolean}
   */
  isStairTile(col, row) {
    return this.getTile(col, row) === 6;
  }

  /**
   * Calcula la altura visual continua en píxeles (`z` en [0..20]) bajo coordenadas de mundo `(wx, wy)`.
   * Interpola suavemente a través de losetas de escalera (`tile === 6`) para ascensos/descensos 2.5D fluidos.
   * @param {number} wx
   * @param {number} wy
   * @returns {number} Altura visual en píxeles (`elev 1 => 0`, `elev 2 => 10`, `elev 3 => 20`)
   */
  getContinuousElevationZ(wx, wy) {
    const ts = this.tileSize || 32;
    const col = Math.floor(wx / ts);
    const row = Math.floor(wy / ts);
    const tile = this.getTile(col, row);
    const elevToZ = (e) => Math.max(0, (e - 1) * 10);

    if (tile !== 6) {
      return elevToZ(this.getElevation(col, row));
    }

    // Interpolación suave sobre escaleras según eje con mayor desnivel vecino
    const nE = this.getElevation(col, row - 1);
    const sE = this.getElevation(col, row + 1);
    const wE = this.getElevation(col - 1, row);
    const eE = this.getElevation(col + 1, row);
    const fx = Math.max(0, Math.min(1, (wx - col * ts) / ts));
    const fy = Math.max(0, Math.min(1, (wy - row * ts) / ts));

    if (Math.abs(nE - sE) >= Math.abs(wE - eE) && nE !== sE) {
      return elevToZ(nE) * (1 - fy) + elevToZ(sE) * fy;
    }
    if (wE !== eE) {
      return elevToZ(wE) * (1 - fx) + elevToZ(eE) * fx;
    }
    return elevToZ(this.getElevation(col, row));
  }

  /**
   * Obtiene la altura discreta (`0..3`) de una celda en O(1).
   * @param {number} col
   * @param {number} row
   * @returns {number}
   */
  getElevation(col, row) {
    if (!this.elevationGrid || row < 0 || row >= this.rows || col < 0 || col >= this.cols) {
      return 1;
    }
    return this.elevationGrid[row * this.cols + col];
  }

  /**
   * Obtiene la altura discreta (`0..3`) bajo unas coordenadas del mundo en O(1).
   * @param {number} wx
   * @param {number} wy
   * @returns {number}
   */
  getElevationAtWorld(wx, wy) {
    const ts = this.tileSize || 32;
    return this.getElevation(Math.floor(wx / ts), Math.floor(wy / ts));
  }

  /**
   * Retorna la paleta cromática activa del bioma para que consumidores externos (ej. minimapa)
   * reutilicen colores sin acoplarse a `BIOME_PALETTES`.
   * @returns {Object}
   */
  getActivePalette() {
    return BIOME_PALETTES[this.biomeKey] || BIOME_PALETTES.cave_exit_intro;
  }

  /**
   * Calcula un factor de inercia/fricción superficial según el `tileId` bajo los pies (para Slide/Dive).
   * @param {number} tileId
   * @param {string} [biomeKey='cave_exit_intro']
   * @returns {number} Multiplicador de alcance/deslizamiento (`0.88` ceniza -> `1.24` losas/musgo húmedo)
   */
  static getSurfaceSlideFactor(tileId, biomeKey = 'cave_exit_intro') {
    if (tileId === 5) return 1.22; // Plazas de piedra pulida o cristal astral
    if (tileId === 4) return 1.12; // Puentes de madera / pasarela
    if (tileId === 1) return biomeKey === 'ash_caldera' ? 0.88 : 0.96; // Tierra o ceniza densa
    if (biomeKey === 'marsh_of_spores') return 1.16; // Musgo húmedo resbaladizo
    return 1.0;
  }

  /**
   * Obtiene el valor seguro de una celda o retorna el terreno base del borde.
   * @param {number} col
   * @param {number} row
   * @returns {number}
   */
  getTile(col, row) {
    if (row < 0 || row >= this.rows || col < 0 || col >= this.cols) {
      return 0;
    }
    return this.grid[row][col];
  }

  /**
   * Genera el plano lógico del terreno acorde al `layoutPreset` / bioma activo.
   */
  generateLayout() {
    this.grid = [];
    for (let y = 0; y < this.rows; y++) {
      const row = new Array(this.cols).fill(0);
      this.grid.push(row);
    }

    if (this.layoutPreset === 'cave_exit_intro') {
      this._generateCaveExitLayout();
    } else if (this.layoutPreset === 'marsh_of_spores') {
      this._generateMarshLayout();
    } else if (this.layoutPreset === 'ash_caldera') {
      this._generateAshCalderaLayout();
    } else if (this.layoutPreset === 'astral_citadel') {
      this._generateAstralCitadelLayout();
    } else if (this.layoutPreset === 'interior_room') {
      this._generateInteriorRoomLayout();
    } else if (this.layoutPreset === 'cave_dungeon') {
      this._generateCaveDungeonLayout();
    } else if (this.layoutPreset === 'cave_grotto') {
      this._generateCaveGrottoLayout();
    } else {
      this._generateDefaultClearingLayout();
    }
  }

  /**
   * Genera una sala interior cerrada (cabaña, taller o botica) con muros perimetrales,
   * suelo entablado o enlajado, pasillo central y vano de salida al sur.
   * @private
   */
  _generateInteriorRoomLayout() {
    this._fillRect(0, 0, this.cols - 1, this.rows - 1, 2);
    this._fillRect(2, 3, this.cols - 3, this.rows - 3, 0);
    const midX = Math.floor(this.cols / 2);
    // Camino central limpio desde la puerta sur hacia el centro de la estancia
    this._fillRect(midX - 1, 4, midX + 1, this.rows - 2, 1);
    // Vano de salida en el muro sur (cols midX-1 .. midX+1, row rows-2)
    this._fillRect(midX - 1, this.rows - 2, midX + 1, this.rows - 2, 1);
    // Solado central para zona de estar / taller
    this._fillRect(4, 5, this.cols - 5, this.rows - 5, 5);
    this._fillRect(midX - 1, this.rows - 5, midX + 1, this.rows - 2, 1);
  }

  /**
   * Genera una mazmorra subterránea multi-sala estilo Zelda (`cave_dungeon`, 44x40):
   * - Vestíbulo de Entrada Sur (`cols 17..26, rows 31..37`)
   * - Ala Oeste de Acertijos (`cols 4..14, rows 18..31`) conectada por puente occidental
   * - Ala Este del Tesoro (`cols 29..39, rows 18..31`) conectada por puente oriental
   * - Cámara Central de Encrucijada (`cols 16..27, rows 17..27`)
   * - Sagrario Norte del Mini-Jefe y Relicario (`cols 13..30, rows 4..13`, puente norte)
   * @private
   */
  _generateCaveDungeonLayout() {
    this._fillRect(0, 0, this.cols - 1, this.rows - 1, 2);
    const midX = Math.floor(this.cols / 2);

    // 1. Vestíbulo Sur de Entrada (cols 16..27, rows 30..37)
    this._fillRect(16, 30, 27, 37, 0);
    this._fillRect(midX - 2, 31, midX + 2, 36, 1);
    this._fillRect(midX - 2, 34, midX + 2, 36, 5);

    // 2. Cámara Central de Encrucijada (cols 16..27, rows 17..27)
    this._fillRect(16, 17, 27, 27, 0);
    this._fillRect(19, 19, 24, 25, 5);
    // Corredor Sur -> Centro (cols 20..23, rows 27..30)
    this._fillRect(20, 27, 23, 30, 1);

    // 3. Foso subterráneo de agua/magma/éter separando las alas laterales y el sagrario norte
    this._fillRect(14, 18, 15, 27, 3);
    this._fillRect(28, 18, 29, 27, 3);
    this._fillRect(14, 13, 29, 16, 3);

    // 4. Ala Oeste (Cámara de Mecanismos, cols 4..13, rows 16..31)
    this._fillRect(4, 16, 13, 31, 0);
    this._fillRect(6, 19, 11, 28, 1);
    this._fillRect(7, 21, 10, 26, 5);
    // Puente Oeste sobre el foso (rows 21..23, cols 13..16)
    this._fillRect(13, 21, 16, 23, 4);

    // 5. Ala Este (Cámara del Tesoro, cols 30..39, rows 16..31)
    this._fillRect(30, 16, 39, 31, 0);
    this._fillRect(32, 19, 37, 28, 1);
    this._fillRect(33, 21, 36, 26, 5);
    // Puente Este sobre el foso (rows 21..23, cols 27..30)
    this._fillRect(27, 21, 30, 23, 4);

    // 6. Gran Puente Norte hacia el Sagrario del Mini-Jefe (cols 21..22, ancho 64px exacto para grotto*_north_gate)
    this._fillRect(21, 12, 22, 17, 4);

    // 7. Sagrario Norte del Mini-Jefe y Relicario Final (cols 12..31, rows 3..12)
    this._fillRect(12, 4, 31, 12, 0);
    this._fillRect(15, 5, 28, 11, 5);
    // Escalinata elevada hacia el Altar del Relicario (cols 20..23, rows 4..6)
    this._fillRect(19, 3, 24, 5, 5);
    this._fillRect(20, 6, 23, 6, 6);
    // Pozas laterales ornamentales en el sagrario (no bloquean el combate)
    this._fillRect(12, 4, 13, 6, 3);
    this._fillRect(30, 4, 31, 6, 3);
  }

  /**
   * Genera una cueva / gruta subterránea orgánica con muros de roca, laguna/lava lateral
   * opcional y galerías ramificadas conectadas en bucle.
   * @private
   */
  _generateCaveGrottoLayout() {
    this._fillRect(0, 0, this.cols - 1, this.rows - 1, 2);
    const midX = Math.floor(this.cols / 2);
    const midY = Math.floor(this.rows / 2);
    this._carveOrganicBlob(midX, midY, this.cols * 0.36, this.rows * 0.32, 0, 1.3);
    this._carveOrganicBlob(midX - 6, midY - 2, 4.2, 3.4, 0, 2.1);
    this._carveOrganicBlob(midX + 6, midY - 2, 4.2, 3.4, 0, 0.7);
    // Galería central clara hacia el santuario interior
    this._fillRect(midX - 2, this.rows - 6, midX + 2, this.rows - 3, 1);
    this._carvePathChain([[midX, this.rows - 4], [midX - 5, midY], [midX, 5]], 1, 1, null, 0.5, 1.2);
    this._carvePathChain([[midX, this.rows - 4], [midX + 5, midY], [midX, 5]], 1, 1, null, 0.5, 2.4);
    // Plaza interior para cofre/mural/puzle
    this._fillRect(midX - 3, 4, midX + 3, 7, 5);
    // Pequeñas pozas de agua/magma/éter en los costados (nunca bloquean el camino)
    this._carveOrganicBlob(4, midY, 2.2, 2.4, 3, 1.7);
    this._carveOrganicBlob(this.cols - 5, midY, 2.2, 2.4, 3, 2.8);
  }

  /**
   * Rellena un rectángulo lógico en `this.grid` respetando los límites del mapa y un filtro opcional.
   * @param {number} x0 - Columna inicial (inclusive)
   * @param {number} y0 - Fila inicial (inclusive)
   * @param {number} x1 - Columna final (inclusive)
   * @param {number} y1 - Fila final (inclusive)
   * @param {number} tileId - ID de loseta a escribir (0..5)
   * @param {Set<number>|null} [onlyOver=null] - Conjunto opcional de tiles que pueden sobrescribirse
   * @private
   */
  _fillRect(x0, y0, x1, y1, tileId, onlyOver = null) {
    const minX = Math.max(0, Math.min(x0, x1));
    const maxX = Math.min(this.cols - 1, Math.max(x0, x1));
    const minY = Math.max(0, Math.min(y0, y1));
    const maxY = Math.min(this.rows - 1, Math.max(y0, y1));
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        if (onlyOver && !onlyOver.has(this.grid[y][x])) continue;
        this.grid[y][x] = tileId;
      }
    }
  }

  /**
   * Traza un segmento de camino orgánico entre dos puntos en coordenadas de loseta,
   * con una ondulación sinusoidal determinista suave en el tramo medio para evitar rectas artificiales.
   * @param {number} x0 - Columna de origen
   * @param {number} y0 - Fila de origen
   * @param {number} x1 - Columna de destino
   * @param {number} y1 - Fila de destino
   * @param {number} [radius=1] - Radio lateral en losetas (0=1 loseta, 1=2-3 losetas)
   * @param {number} [tileId=1] - ID de loseta de camino
   * @param {Set<number>|null} [skipTiles=null] - Tiles protegidos que no se sobrescriben
   * @param {number} [waveAmp=0.9] - Amplitud de curvatura perpendicular en losetas
   * @param {number} [seed=1] - Semilla de fase determinista
   * @private
   */
  _carveRoadSegment(x0, y0, x1, y1, radius = 1, tileId = 1, skipTiles = null, waveAmp = 0.9, seed = 1) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const dist = Math.hypot(dx, dy);
    const steps = Math.max(1, Math.ceil(dist * 2.5));
    const perpX = dist > 0.001 ? -dy / dist : 0;
    const perpY = dist > 0.001 ? dx / dist : 0;
    const minR = radius <= 0 ? 0 : -Math.floor(radius);
    const maxR = radius <= 0 ? 0 : Math.ceil(radius * 0.5);

    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const env = Math.sin(t * Math.PI); // 0 en extremos para empatar exacto en intersecciones
      const offset = Math.sin(t * Math.PI * 2 + seed) * waveAmp * env;
      const cx = Math.round(x0 + dx * t + perpX * offset);
      const cy = Math.round(y0 + dy * t + perpY * offset);
      for (let oy = minR; oy <= maxR; oy++) {
        for (let ox = minR; ox <= maxR; ox++) {
          const gx = cx + ox;
          const gy = cy + oy;
          if (gx < 0 || gy < 0 || gx >= this.cols || gy >= this.rows) continue;
          if (skipTiles && skipTiles.has(this.grid[gy][gx])) continue;
          this.grid[gy][gx] = tileId;
        }
      }
    }
  }

  /**
   * Conecta una secuencia de puntos de control mediante segmentos de camino orgánico continuo.
   * @param {Array<[number, number]>} points - Polilínea de coordenadas `[col, row]`
   * @param {number} [radius=1] - Radio de trazado
   * @param {number} [tileId=1] - ID de terreno
   * @param {Set<number>|null} [skipTiles=null] - Tiles protegidos
   * @param {number} [waveAmp=0.8] - Curvatura de cada tramo
   * @param {number} [seed=1] - Semilla determinista
   * @private
   */
  _carvePathChain(points, radius = 1, tileId = 1, skipTiles = null, waveAmp = 0.8, seed = 1) {
    if (!Array.isArray(points) || points.length < 2) return;
    for (let i = 0; i < points.length - 1; i++) {
      const [ax, ay] = points[i];
      const [bx, by] = points[i + 1];
      this._carveRoadSegment(ax, ay, bx, by, radius, tileId, skipTiles, waveAmp, seed + i * 1.73);
    }
  }

  /**
   * Esculpe una masa orgánica irregular (estanque, laguna o afloramiento rocoso) con borde natural.
   * @param {number} cx - Centro X en losetas
   * @param {number} cy - Centro Y en losetas
   * @param {number} rx - Radio horizontal base
   * @param {number} ry - Radio vertical base
   * @param {number} tileId - Tile a escribir (p. ej. 2 acantilado, 3 agua/lava/vacío)
   * @param {number} [seed=1] - Semilla angular determinista
   * @param {Set<number>|null} [onlyOver=null] - Conjunto opcional de tiles permitidos para sobrescribir
   * @private
   */
  _carveOrganicBlob(cx, cy, rx, ry, tileId, seed = 1, onlyOver = null) {
    const minX = Math.max(0, Math.floor(cx - rx - 2));
    const maxX = Math.min(this.cols - 1, Math.ceil(cx + rx + 2));
    const minY = Math.max(0, Math.floor(cy - ry - 2));
    const maxY = Math.min(this.rows - 1, Math.ceil(cy + ry + 2));
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        if (onlyOver && !onlyOver.has(this.grid[y][x])) continue;
        const dx = (x - cx) / Math.max(0.5, rx);
        const dy = (y - cy) / Math.max(0.5, ry);
        const angle = Math.atan2(dy, dx);
        const wobble = 1 + 0.18 * Math.sin(angle * 3 + seed) + 0.1 * Math.cos(angle * 5 - seed * 1.4);
        if (Math.hypot(dx, dy) <= wobble) {
          this.grid[y][x] = tileId;
        }
      }
    }
  }

  /**
   * Mundo 1: Claro de las Reliquias (`cave_exit_intro`, 84x80) — Valle Radial 2.5D con 3 niveles.
   * Topología no-lineal en Hub Central (Aldea del Alba) con 3 alas cardinales:
   * - NO (elev 2): Meseta de la Cueva Hendida con escalinata de piedra (`tile=6`) hacia el bosque.
   * - SO (elev 1 -> 2): Cráter de Ruinas con pedestal elevado del Núcleo de Fuego.
   * - Centro (col 26..50, row 14..32): Aldea del Alba + Cresta Norte elevada (elev 2->3, Ciervo Acorazado).
   * - Sur (col 14..54, row 38..74): Valle de las Atalayas con lagunas gemelas, terrazas (elev 2) y lazo oeste.
   * - Este-Sureste (col 58..80, row 26..56, elev 2->3): Gran Santuario de la Zarza y Portal al Pantano.
   * @private
   */
  _generateCaveExitLayout() {
    // 1. Acantilados perimetrales orgánicos (marco natural del valle)
    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.cols; x++) {
        if (x <= 2 || x >= this.cols - 3 || y <= 2 || y >= this.rows - 3) {
          this.grid[y][x] = 2;
        }
      }
    }

    // Barrera rocosa de la meseta NO (cueva) con paso de escalinata en x=13..15
    this._fillRect(3, 10, 12, 11, 2);
    this._fillRect(16, 10, 22, 11, 2);

    // Contrafuerte natural separando Aldea del Alba del Valle Sur (paso exacto 64px por Garganta del Roble en x=36..37)
    this._fillRect(25, 33, 35, 35, 2);
    this._fillRect(38, 33, 55, 35, 2);

    // Río cristalino Oeste (baja de N a S entre x=22..25, formando meandro hacia las lagunas del Sur)
    for (let y = 3; y < this.rows - 3; y++) {
      const rx = y < 34
        ? 23.5 + Math.sin(y * 0.22) * 1.1
        : 23.5 - Math.sin((y - 34) * 0.14) * 3.2;
      for (let x = Math.floor(rx - 1.6); x <= Math.ceil(rx + 1.6); x++) {
        if (x > 2 && x < this.cols - 3 && this.grid[y][x] !== 2) {
          this.grid[y][x] = 3;
        }
      }
    }

    // Río del Vigía Este separando el Valle Sur del Gran Santuario Este (col ~56)
    for (let y = 18; y < this.rows - 3; y++) {
      const ex = 56.5 + Math.sin(y * 0.18) * 1.2;
      for (let x = Math.floor(ex - 1.5); x <= Math.ceil(ex + 1.5); x++) {
        if (x > 2 && x < this.cols - 3 && this.grid[y][x] !== 2) {
          this.grid[y][x] = 3;
        }
      }
    }

    // Murallas rocosas enmarcando el Gran Santuario Este (col 58..80, row 26..58)
    this._fillRect(55, 3, 80, 24, 2);
    this._fillRect(57, 58, 80, 76, 2);

    // 2. Lagunas orgánicas y afloramientos rocosos en el Valle Sur y esquinas
    const onlyGrass = new Set([0]);
    this._carveOrganicBlob(29, 52, 4.2, 3.0, 3, 1.1, onlyGrass); // Laguna SO del Valle
    this._carveOrganicBlob(45, 52, 4.2, 3.0, 3, 2.5, onlyGrass); // Laguna SE del Valle
    this._carveOrganicBlob(8, 52, 3.0, 4.0, 2, 0.9, onlyGrass);  // Promontorio SO
    this._carveOrganicBlob(8, 68, 3.5, 3.0, 3, 1.8, onlyGrass);  // Estanque escondido SO
    this._carveOrganicBlob(28, 72, 3.2, 2.2, 2, 2.1, onlyGrass);
    this._carveOrganicBlob(50, 72, 3.0, 2.4, 2, 0.6, onlyGrass);

    // 3. Red radial de senderos orgánicos en bucles (cero líneas rectas)
    const prot = new Set([2, 3, 5, 6]);
    // Cueva NO -> Escalinata -> Ruinas SO y Puente Oeste
    this._carvePathChain([[8, 7], [14, 8], [14, 15], [18, 18], [22, 18]], 1, 1, prot, 0.5, 1.1);
    this._carvePathChain([[14, 15], [14, 24], [14, 28]], 1, 1, prot, 0.4, 2.0);
    // Bucle de atajo SO -> Valle Sur (conectado tras el puente oeste del valle)
    this._carvePathChain([[14, 32], [14, 44], [20, 46]], 1, 1, prot, 0.6, 1.5);

    // Aldea del Alba (Hub Central): anillo completo + Calzada empedrada + Avenida Norte visible + Bucle Norte al Ciervo
    this._carvePathChain([[26, 18], [30, 16], [36, 15], [44, 16], [46, 22], [42, 28], [36, 30], [30, 27], [26, 22], [26, 18]], 1, 1, prot, 0.45, 0.9);
    this._carvePathChain([[35, 19], [35, 14], [35, 9], [40, 7], [46, 8], [46, 15]], 1, 1, prot, 0.4, 1.7);
    // Descenso desde Plaza Mayor hacia Garganta del Roble (Sur)
    this._carvePathChain([[36, 22], [36, 34], [37, 42]], 1, 1, prot, 0.25, 0.7);

    // Valle Sur de las Atalayas: anillo 360° rodeando las lagunas gemelas + brazo central + Viaducto Este
    this._carvePathChain([[37, 42], [25, 44], [21, 52], [24, 62], [37, 66], [48, 62], [51, 52], [48, 44], [37, 42]], 1, 1, prot, 0.7, 1.3);
    this._carvePathChain([[37, 42], [37, 64]], 1, 1, prot, 0.25, 2.2);
    this._carvePathChain([[49, 44], [55, 43]], 1, 1, prot, 0.2, 0.8);

    // Gran Santuario Este: anillo ceremonial en torno al Guardián Zarza y Mirador del Portal
    this._carvePathChain([[60, 43], [64, 37], [70, 36], [74, 41], [75, 43]], 1, 1, prot, 0.35, 1.4);
    this._carvePathChain([[60, 44], [64, 49], [70, 50], [74, 45], [75, 43]], 1, 1, prot, 0.35, 2.6);

    // 4. Plazas de losas talladas simétricas (tile = 5) — pintadas ANTES de puentes y escaleras
    this._fillRect(6, 5, 11, 9, 5);      // Patio exterior de la Cueva (NO, elev 2)
    this._fillRect(11, 26, 17, 31, 5);   // Ruina SO (Núcleo de Fuego, elev 2)
    this._fillRect(34, 19, 39, 24, 5);   // Plaza Mayor de Aldea del Alba
    this._fillRect(43, 5, 49, 10, 5);    // Cumbre del Ciervo Acorazado (elev 3)
    this._fillRect(20, 44, 24, 48, 5);   // Terraza Atalaya Oeste (elev 2)
    this._fillRect(35, 65, 39, 69, 5);   // Terraza Atalaya Sur (elev 2)
    this._fillRect(48, 44, 52, 48, 5);   // Terraza Atalaya Este (elev 2)
    // Arena circular del Guardián Zarza (elev 2)
    for (let y = 37; y <= 49; y++) {
      for (let x = 63; x <= 73; x++) {
        if (Math.hypot(x - 68, y - 43) <= 4.8) this.grid[y][x] = 5;
      }
    }
    this._fillRect(74, 41, 78, 45, 5);   // Mirador del Portal Este (elev 3)

    // 5. Puentes de madera (tile = 4) — solo sobre cauces de agua reales conectando ambas orillas
    this._fillRect(21, 17, 26, 19, 4); // Puente del Umbral (Oeste -> Aldea)
    this._fillRect(15, 45, 20, 47, 4); // Puente Atajo SO -> Terraza Atalaya Oeste (sin solapar plaza)
    this._fillRect(36, 51, 38, 53, 1); // Calzada seca entre Lagunas Gemelas (sin agua => camino, no puente)
    this._fillRect(54, 42, 60, 43, 4); // Viaducto del Vigía (ancho 64px exacto para m1_citadel_gate)

    // 6. Escalinatas 2.5D de piedra tallada (tile = 6) con desembarco 100% sobre terreno firme
    this._fillRect(13, 10, 15, 11, 6); // Bajada de la Meseta de la Cueva (elev 2 -> 1)
    this._fillRect(13, 24, 15, 25, 6); // Subida al Pedestal del Núcleo de Fuego (elev 1 -> 2)
    this._fillRect(34, 12, 36, 13, 6); // Subida Central despejada a la Cresta Norte (elev 1 -> 2)
    this._fillRect(45, 12, 47, 13, 6); // Subida Este a la Cresta Norte (elev 1 -> 2)
    this._fillRect(41, 7, 42, 9, 6);   // Escalinata a la Cumbre del Ciervo (elev 2 -> 3)
    this._fillRect(36, 33, 37, 35, 6); // Garganta del Roble hacia Valle Sur (ancho 64px exacto para m1_gorge_gate)
    this._fillRect(21, 51, 25, 52, 1); // Desembarco firme sur de Atalaya Oeste (evita caer a Laguna SO)
    this._fillRect(22, 49, 24, 50, 6); // Escalinata Atalaya Oeste del Valle (elev 1 -> 2)
    this._fillRect(36, 63, 38, 64, 6); // Escalinata Atalaya Sur del Valle (elev 1 -> 2)
    this._fillRect(48, 51, 52, 52, 1); // Desembarco firme sur de Atalaya Este (evita caer a Laguna SE)
    this._fillRect(49, 49, 51, 50, 6); // Escalinata Atalaya Este del Valle (elev 1 -> 2)
    this._fillRect(61, 42, 62, 43, 6); // Escalinata de entrada al Gran Santuario (elev 1 -> 2, alineada al viaducto)
    this._fillRect(72, 42, 73, 44, 6); // Escalinata al Mirador del Portal (elev 2 -> 3, sin invadir la plaza 74..78)
  }

  /**
   * Mundo 2: Pantano de Esporas Bioluminiscentes (`marsh_of_spores`, 86x82) — Archipiélago Concéntrico Sur -> Norte.
   * Flujo completamente distinto al Mundo 1:
   * - SO (col 4..16, row 56..70): Embarcadero de llegada sobre aguas bioluminiscentes.
   * - Sur-Centro (col 22..48, row 50..68, elev 2): Poblado Velo Hongar sobre terraza de palafitos.
   * - Oeste (col 6..22, row 28..44, elev 2): Atolón Druida del Núcleo de Raíces (doble puente).
   * - Sureste (col 54..78, row 50..72, elev 1->2): Claro de Lira y Nido de la Tejedora del Cieno.
   * - Centro-Norte (col 22..72, row 24..44): Anillo 360° de islas alrededor de la Laguna Bioluminiscente.
   * - Ápice Norte (col 28..58, row 4..20, elev 2->3): Santuario Inundado (Matriarca) y Portal a Caldera.
   * @private
   */
  _generateMarshLayout() {
    // 1. Mar de ciénaga base (tile = 3) + borde perimetral de riscos musgosos
    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.cols; x++) {
        if (y <= 2 || x <= 1 || y >= this.rows - 2 || x >= this.cols - 2) {
          this.grid[y][x] = 2;
        } else {
          this.grid[y][x] = 3;
        }
      }
    }

    // 2. Esculpir las 8 islas orgánicas del Archipiélago (tierra firme tile = 0)
    // Isla 1: Embarcadero SO
    this._carveOrganicBlob(10, 62, 6.2, 6.5, 0, 1.1);
    // Isla 2: Poblado Velo Hongar (Sur-Centro, elevada elev 2)
    this._fillRect(22, 50, 48, 67, 0);
    this._carveOrganicBlob(35, 58, 14.5, 9.5, 0, 2.2);
    // Isla 3: Atolón Druida Oeste (Núcleo de Raíces, elev 2)
    this._carveOrganicBlob(14, 36, 8.0, 7.5, 0, 0.8);
    // Isla 4: Claro de Lira y Nido de la Tejedora (SE)
    this._fillRect(55, 50, 77, 70, 0);
    this._carveOrganicBlob(66, 60, 12.0, 10.5, 0, 1.9);
    // Isla 5, 6, 7: Anillo del Archipiélago Central-Norte rodeando la Laguna Central (col 36..52, row 30..39)
    this._carveOrganicBlob(28, 34, 7.5, 7.5, 0, 1.4); // Atolón Central-Oeste
    this._carveOrganicBlob(58, 34, 8.5, 8.0, 0, 2.7); // Atolón Central-Este
    this._carveOrganicBlob(43, 25, 11.0, 4.5, 0, 0.5); // Arco Norte de la Laguna
    this._carveOrganicBlob(43, 42, 10.0, 4.2, 0, 3.1); // Arco Sur de la Laguna
    this._carveOrganicBlob(72, 34, 6.5, 7.0, 0, 1.6); // Atalaya Este del Archipiélago
    // Isla 8: Santuario Inundado del Ápice Norte (Matriarca + Portal, elev 2->3)
    this._fillRect(28, 5, 58, 19, 0);
    this._carveOrganicBlob(43, 12, 15.5, 7.2, 0, 2.0);
    // Laguna interior resplandeciente en el corazón del anillo
    this._carveOrganicBlob(43, 34, 6.2, 4.2, 3, 1.7);

    // 3. Senderos de barro orgánicos en anillos por cada isla
    const prot = new Set([2, 3, 5, 6]);
    this._carvePathChain([[8, 62], [14, 60], [18, 60]], 1, 1, prot, 0.3, 0.8);
    // Anillo del Poblado Velo Hongar
    this._carvePathChain([[23, 60], [27, 54], [35, 53], [43, 54], [46, 60], [42, 64], [35, 65], [27, 64], [23, 60]], 1, 1, prot, 0.4, 1.2);
    // Atolón Druida Oeste
    this._carvePathChain([[14, 42], [10, 36], [14, 31], [19, 36], [14, 42]], 1, 1, prot, 0.35, 1.8);
    // Claro de Lira y Nido de la Tejedora (SE)
    this._carvePathChain([[55, 60], [60, 55], [70, 55], [73, 62], [68, 67], [59, 66], [55, 60]], 1, 1, prot, 0.45, 2.3);
    // Anillo 360° del Archipiélago Central-Norte
    this._carvePathChain([[43, 44], [31, 41], [27, 34], [33, 26], [43, 25], [55, 26], [61, 34], [56, 41], [43, 44]], 1, 1, prot, 0.55, 0.9);
    this._carvePathChain([[62, 34], [72, 34]], 1, 1, prot, 0.3, 1.5);
    // Santuario Inundado Norte
    this._carvePathChain([[43, 18], [35, 14], [35, 9], [43, 8], [51, 9], [51, 14], [43, 18]], 1, 1, prot, 0.35, 2.1);

    // 4. Plazas talladas simétricas (tile = 5) — pintadas ANTES de puentes y escaleras
    this._fillRect(7, 60, 11, 64, 5);   // Embarcadero SO
    this._fillRect(33, 56, 37, 60, 5);  // Plaza Poblado Velo Hongar (elev 2)
    this._fillRect(12, 33, 16, 37, 5);  // Altar Isla Druida (Núcleo de Raíces, elev 2)
    this._fillRect(58, 58, 62, 62, 5);  // Claro de Lira
    this._fillRect(68, 58, 73, 63, 5);  // Nido de la Tejedora (elev 2)
    this._fillRect(26, 31, 30, 35, 5);  // Terraza Atalaya Oeste (elev 2)
    this._fillRect(70, 31, 74, 35, 5);  // Terraza Atalaya Este (elev 2)
    this._fillRect(41, 24, 45, 27, 5);  // Plazoleta Norte de la Laguna
    // Arena circular de la Matriarca Esporífera (Norte, elev 2)
    for (let y = 9; y <= 17; y++) {
      for (let x = 38; x <= 48; x++) {
        if (Math.hypot(x - 43, y - 13) <= 4.6) this.grid[y][x] = 5;
      }
    }
    this._fillRect(41, 4, 45, 7, 5);    // Mirador del Portal Norte a Caldera (elev 3)
    this._fillRect(48, 5, 52, 6, 2);    // Afloramiento rocoso para encastrar entrada de Cueva Micelar (ov2_cave_door)

    // 4.5. Canal acuático limpio al sur del Santuario Inundado y al este del Embarcadero SO (impide rodear compuertas/zarzas por tierra)
    this._fillRect(28, 20, 58, 21, 3);
    this._fillRect(15, 55, 17, 68, 3);

    // 5. Puentes de madera de palafito (tile = 4) conectando el Archipiélago sin extremos rotos
    this._fillRect(15, 59, 23, 61, 4); // Embarcadero SO -> Poblado (ancho 96px exacto para m2_west_bridge_vines de 78px)
    this._fillRect(14, 43, 16, 52, 4); // Pasarela vertical hacia Atolón Druida Sur (enlazada en L con r=50..52)
    this._fillRect(14, 50, 23, 52, 4); // Enlace Poblado -> Puente Druida (separado del Embarcadero por canal r=53..55)
    this._fillRect(20, 34, 24, 36, 4); // Atolón Druida -> Archipiélago Oeste (bucle!)
    this._fillRect(48, 59, 56, 61, 4); // Poblado -> Claro de Lira / Tejedora SE
    this._fillRect(62, 42, 64, 51, 4); // Tejedora SE -> Archipiélago Este (bucle!)
    this._fillRect(42, 44, 43, 48, 4); // Salida Norte del Poblado (ancho exacto para m2_east_gate)
    this._fillRect(42, 19, 43, 23, 4); // Calzada Norte sobre el canal (ancho exacto para m2_citadel_gate)

    // 6. Escalinatas 2.5D de palafito/piedra (tile = 6)
    this._fillRect(23, 59, 24, 61, 6); // Subida Oeste a Poblado Velo Hongar (elev 1 -> 2, alineada al puente)
    this._fillRect(42, 49, 43, 50, 6); // Bajada Norte de Poblado al Archipiélago (elev 2 -> 1, alineada al puente)
    this._fillRect(14, 41, 16, 42, 6); // Subida al Atolón Druida (elev 1 -> 2)
    this._fillRect(66, 56, 68, 57, 6); // Subida a la Meseta de la Tejedora (elev 1 -> 2)
    this._fillRect(27, 36, 29, 37, 6); // Subida Atalaya Oeste Archipiélago (elev 1 -> 2)
    this._fillRect(70, 36, 72, 37, 6); // Subida Atalaya Este Archipiélago (elev 1 -> 2)
    this._fillRect(42, 17, 43, 18, 6); // Subida al Santuario Norte (elev 1 -> 2, alineada al puente)
    this._fillRect(42, 8, 44, 9, 6);   // Subida al Trono del Portal Norte (elev 2 -> 3)
  }

  /**
   * Mundo 3: Caldera de Ceniza (`ash_caldera`, 88x84) — Espiral Volcánica Ascendente (Jefe en el Cráter Central!).
   * Flujo en espiral antihoraria con 3 niveles 2.5D reales:
   * - SE (col 66..82, row 62..76, elev 1): Desembarco de Ceniza.
   * - SO (col 10..56, row 58..78, elev 1->2): Terrazas de Borin, Cámara Secreta SO y Alcaide SE.
   * - Oeste (col 8..32, row 22..52, elev 2): Bastión Forjaceniza dominando el foso de magma.
   * - Norte (col 14..36, row 6..18, elev 3): Yunque del Norte (Núcleo de Embestida).
   * - NE (col 42..78, row 8..28, elev 2): Fundición de Escoria y Atalayas.
   * - CENTRO DEL VOLCÁN (col 38..62, row 34..54, elev 3): Gran Crisol del Coloso de la Fragua y Portal!
   * @private
   */
  _generateAshCalderaLayout() {
    // 1. Mar de magma volcánico (tile = 3) + borde montañoso de basalto (tile = 2)
    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.cols; x++) {
        if (y <= 2 || x <= 1 || y >= this.rows - 2 || x >= this.cols - 2) {
          this.grid[y][x] = 2;
        } else {
          this.grid[y][x] = 3;
        }
      }
    }

    // 2. Terrazas volcánicas en espiral ascendente
    // Sector SE: Llegada
    this._fillRect(66, 62, 82, 76, 0);
    // Sector SO: Fragua de Borin, Alcaide y Cámara Secreta SO
    this._fillRect(22, 60, 58, 76, 0);
    this._fillRect(6, 62, 16, 74, 0); // Cámara secreta SO (ash_secret_barrier)
    // Sector Oeste: Bastión Forjaceniza (elev 2)
    this._fillRect(8, 24, 32, 52, 0);
    // Sector Norte: Yunque del Norte (Núcleo de Embestida, elev 3)
    this._fillRect(12, 6, 36, 18, 0);
    // Sector NE: Fundición de Escoria (elev 2)
    this._fillRect(42, 8, 78, 28, 0);
    // Sector Este Intermedio: Contrafuerte de Atalaya Este
    this._fillRect(68, 34, 82, 54, 0);
    // CORAZÓN CENTRAL DEL VOLCÁN: Gran Crisol (elev 3, rodeado de foso de magma!)
    this._carveOrganicBlob(50, 44, 12.5, 10.2, 0, 1.3);
    this._fillRect(40, 36, 60, 52, 0);

    // 3. Calzadas de obsidiana en circuitos
    const prot = new Set([2, 3, 5, 6]);
    this._carvePathChain([[74, 68], [64, 68], [52, 68], [38, 68], [26, 68], [22, 56]], 1, 1, prot, 0.45, 0.7);
    this._carvePathChain([[16, 68], [11, 68]], 1, 1, prot, 0.1, 0.3);
    // Anillo Bastión Forjaceniza
    this._carvePathChain([[14, 46], [14, 30], [26, 29], [28, 46], [14, 46]], 1, 1, prot, 0.35, 1.2);
    this._carvePathChain([[20, 26], [20, 14], [28, 12]], 1, 1, prot, 0.3, 1.8);
    // Fundición NE y Contrafuerte Este
    this._carvePathChain([[44, 22], [54, 14], [68, 14], [74, 22], [74, 44], [66, 44]], 1, 1, prot, 0.5, 1.5);
    this._carvePathChain([[46, 22], [68, 22]], 1, 1, prot, 0.3, 2.2);
    // Anillo del Gran Crisol Central
    this._carvePathChain([[50, 36], [43, 40], [43, 48], [50, 51], [57, 48], [57, 40], [50, 36]], 1, 1, prot, 0.3, 1.9);

    // 4. Puentes de hierro forjado sobre fosos de magma (tile = 4)
    this._fillRect(58, 67, 66, 69, 4); // Llegada SE -> Terrazas SO (ash_shortcut_barrier)
    this._fillRect(16, 67, 22, 69, 4); // Cámara Secreta SO (ash_secret_barrier)
    this._fillRect(21, 52, 23, 60, 4); // Subida SO -> Bastión Oeste
    this._fillRect(20, 18, 22, 24, 4); // Bastión -> Yunque Norte (ash_north_pass_barrier)
    this._fillRect(32, 22, 42, 23, 4); // Bastión -> Fundición NE (ancho 64px exacto para m3_east_gate)
    this._fillRect(73, 28, 75, 34, 4); // Fundición NE -> Contrafuerte Este
    this._fillRect(73, 54, 75, 62, 4); // Atajo Contrafuerte Este -> Llegada SE (cierra la espiral!)
    this._fillRect(49, 28, 50, 36, 4); // Viaducto Norte al Gran Crisol Central (ancho exacto para m3_citadel_gate)
    this._fillRect(60, 43, 68, 44, 4); // Puente Este al Gran Crisol (ancho exacto para m3_east_crisol_gate)

    // 5. Escalinatas 2.5D volcánicas (tile = 6)
    this._fillRect(21, 51, 23, 52, 6); // Subida al Bastión Oeste (elev 1 -> 2)
    this._fillRect(20, 16, 22, 17, 6); // Subida al Yunque Norte (elev 2 -> 3)
    this._fillRect(44, 21, 45, 23, 6); // Subida a la Fundición NE (elev 1 -> 2)
    this._fillRect(49, 36, 50, 37, 6); // Subida al Gran Crisol Central (elev 2 -> 3)
    this._fillRect(59, 43, 60, 44, 6); // Acceso Este al Gran Crisol (elev 2 -> 3)

    // 6. Plazas de piedra forjada (tile = 5)
    this._fillRect(72, 66, 78, 70, 5); // Plaza Desembarco SE (cubre m3_return_portal)
    this._fillRect(36, 66, 40, 70, 5); // Fragua de Borin SO
    this._fillRect(48, 66, 53, 71, 5); // Cámara del Alcaide SE
    this._fillRect(9, 66, 13, 70, 5);  // Cámara Secreta SO
    this._fillRect(18, 36, 22, 40, 5); // Plaza Bastión Forjaceniza (elev 2)
    this._fillRect(22, 9, 26, 13, 5);  // Yunque Norte (Núcleo de Embestida, elev 3)
    this._fillRect(56, 12, 60, 16, 5); // Atalaya Norte Fundición (elev 2)
    this._fillRect(72, 41, 76, 45, 5); // Atalaya Este (elev 2)
    // Arena circular del Coloso de la Fragua en el CORAZÓN DEL VOLCÁN (elev 3)
    for (let y = 39; y <= 49; y++) {
      for (let x = 45; x <= 55; x++) {
        if (Math.hypot(x - 50, y - 44) <= 4.8) this.grid[y][x] = 5;
      }
    }
    this._fillRect(48, 49, 52, 52, 5); // Plataforma del Portal a Ciudadela Astral (elev 3)
    this._fillRect(63, 8, 67, 9, 2);   // Afloramiento basáltico para encastrar Cueva de Basalto (ov3_cave_door)
  }

  /**
   * Mundo 4: Ciudadela Astral (`astral_citadel`, 88x84) — Constelación Cardinal en Estrella 2.5D (Sur -> Norte).
   * Archipiélago flotante simétrico de cuarzo sobre el vacío cósmico en 3 niveles de altitud:
   * - Sur (col 36..52, row 68..79, elev 1): Terraza de Llegada Estelar.
   * - Centro-Sur (col 32..56, row 44..62, elev 2): Enclave del Prisma (Hub).
   * - Ala Oeste (col 6..26, row 38..58, elev 2->3): Observatorio del Ocaso (Núcleo de Éter Magnético).
   * - Ala Este (col 62..82, row 38..58, elev 2->3): Galería del Segador (Minijefe + Gruta).
   * - Anillo Superior (col 14..74, row 22..38, elev 2): Agujas Gemelas NO y NE + 3 Atalayas.
   * - Ápice Norte (col 32..56, row 4..20, elev 3): Gran Plaza del Cenit (Arconte + Altar de la Unificación).
   * @private
   */
  _generateAstralCitadelLayout() {
    // 1. Vacío estelar base (tile = 3)
    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.cols; x++) {
        this.grid[y][x] = 3;
      }
    }

    // 2. Siluetas biseladas de las 7 plataformas celestiales de cuarzo (tile = 0)
    const carveQuartzPlatform = (x0, y0, x1, y1, cliffNorth = false) => {
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const isCorner = (x === x0 || x === x1) && (y === y0 || y === y1);
          if (isCorner) continue;
          this.grid[y][x] = (cliffNorth && y === y0) ? 2 : 0;
        }
      }
    };

    carveQuartzPlatform(37, 68, 51, 78, false); // P1: Terraza de Llegada Sur (elev 1)
    carveQuartzPlatform(32, 44, 56, 62, false); // P2: Enclave del Prisma (Hub, elev 2)
    carveQuartzPlatform(7, 40, 25, 58, true);   // P3: Observatorio del Ocaso Oeste (elev 2->3)
    carveQuartzPlatform(63, 40, 81, 58, true);  // P4: Galería del Segador Este (elev 2->3)
    carveQuartzPlatform(16, 23, 35, 36, true);  // P5: Aguja Estelar NO (elev 2)
    carveQuartzPlatform(53, 23, 72, 36, true);  // P6: Aguja Estelar NE (elev 2)
    carveQuartzPlatform(37, 25, 51, 36, false); // P7: Concourse Estelar Central (elev 2)
    carveQuartzPlatform(32, 5, 56, 19, true);   // P8: Gran Plaza del Cenit Norte (elev 3)

    // 3. Calzadas ceremoniales de cuarzo en anillos
    const prot = new Set([2, 3, 5, 6]);
    this._carvePathChain([[44, 76], [44, 68]], 1, 1, prot, 0.1, 0.2);
    // Anillo Enclave del Prisma
    this._carvePathChain([[35, 53], [38, 47], [44, 46], [50, 47], [53, 53], [50, 59], [44, 60], [38, 59], [35, 53]], 1, 1, prot, 0.3, 1.0);
    // Observatorio Oeste & Galería Este
    this._carvePathChain([[24, 49], [16, 44], [12, 49], [16, 54], [24, 49]], 1, 1, prot, 0.3, 1.4);
    this._carvePathChain([[64, 49], [72, 44], [76, 49], [72, 54], [64, 49]], 1, 1, prot, 0.3, 1.9);
    // Anillo Superior (Aguja NO <-> Concourse <-> Aguja NE)
    this._carvePathChain([[25, 30], [44, 30], [63, 30]], 1, 1, prot, 0.25, 1.2);
    // Gran Plaza del Cenit Norte
    this._carvePathChain([[44, 18], [36, 13], [38, 8], [44, 7], [50, 8], [52, 13], [44, 18]], 1, 1, prot, 0.3, 2.3);

    // 4. Pasarelas de cristal rúnico sobre el vacío cósmico (tile = 4)
    this._fillRect(43, 62, 45, 68, 4); // Sur -> Enclave del Prisma
    this._fillRect(25, 48, 32, 50, 4); // Enclave -> Observatorio Oeste (m4_north_bridge_vines)
    this._fillRect(56, 48, 63, 50, 4); // Enclave -> Galería Este (m4_south_bridge_barrier)
    this._fillRect(43, 36, 44, 44, 4); // Enclave -> Concourse Superior (ancho 64px exacto para m4_zenith_gate)
    this._fillRect(34, 29, 38, 31, 4); // Concourse -> Aguja NO
    this._fillRect(50, 29, 54, 31, 4); // Concourse -> Aguja NE
    this._fillRect(19, 36, 21, 40, 4); // Bucle Observatorio Oeste <-> Aguja NO
    this._fillRect(67, 36, 69, 40, 4); // Bucle Galería Este <-> Aguja NE
    this._fillRect(43, 19, 44, 25, 4); // Viaducto Estelar -> Cenit Norte (ancho 64px exacto para m4_citadel_gate)

    // 5. Escalinatas celestiales 2.5D (tile = 6)
    this._fillRect(43, 61, 45, 62, 6); // Subida al Enclave del Prisma (elev 1 -> 2)
    this._fillRect(21, 48, 22, 50, 6); // Subida al Trono del Observatorio Oeste (elev 2 -> 3)
    this._fillRect(66, 48, 67, 50, 6); // Subida al Atrio del Segador Este (elev 2 -> 3)
    this._fillRect(43, 18, 44, 19, 6); // Subida a la Gran Plaza del Cenit (elev 2 -> 3)

    // 6. Plazas de cuarzo celestial simétricas (tile = 5)
    this._fillRect(42, 71, 46, 75, 5); // Terraza Sur (spawn)
    this._fillRect(42, 51, 46, 55, 5); // Plaza Central del Enclave (elev 2)
    this._fillRect(13, 47, 17, 51, 5); // Altar del Observatorio Oeste (Núcleo de Éter, elev 3)
    this._fillRect(70, 47, 75, 52, 5); // Atrio del Segador Este (elev 3)
    this._fillRect(23, 27, 27, 31, 5); // Aguja NO (Atalaya Oeste, elev 2)
    this._fillRect(61, 27, 65, 31, 5); // Aguja NE (Atalaya Este, elev 2)
    this._fillRect(42, 28, 46, 32, 5); // Concourse Central (Atalaya Norte, elev 2)
    // Arena circular del Arconte del Eclipse (Norte, elev 3)
    for (let y = 9; y <= 17; y++) {
      for (let x = 39; x <= 49; x++) {
        if (Math.hypot(x - 44, y - 13) <= 4.7) this.grid[y][x] = 5;
      }
    }
    this._fillRect(42, 5, 46, 8, 5);   // Altar de la Unificación (Ápice Norte, elev 3)
  }

  /**
   * Layout base de claro inicial clásico.
   * @private
   */
  _generateDefaultClearingLayout() {
    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.cols; x++) {
        if ((x === 18 || x === 19) && y >= 5 && y <= 34) this.grid[y][x] = 1;
        if ((y === 19 || y === 20) && x >= 5 && x <= 34) this.grid[y][x] = 1;
        if (x >= 16 && x <= 21 && y >= 17 && y <= 22) this.grid[y][x] = 1;
        if ((x === 3 || x === 4) && y < 12) this.grid[y][x] = 2;
      }
    }
  }

  /**
   * Libera todos los chunks cacheados en memoria gráfica y limpia sus buffers `<canvas>`.
   */
  clearChunks() {
    for (const c of this._chunkCache.values()) {
      if (c) {
        c.width = 0;
        c.height = 0;
      }
    }
    this._chunkCache.clear();
  }

  /**
   * Invalida un chunk específico del caché gráfico y destruye su buffer canvas.
   * @param {number} cx - Coordenada X del chunk
   * @param {number} cy - Coordenada Y del chunk
   * @returns {boolean} True si el chunk estaba en caché y fue desalojado
   */
  invalidateChunk(cx, cy) {
    const key = `${cx}_${cy}`;
    const canvas = this._chunkCache.get(key);
    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
      this._chunkCache.delete(key);
      return true;
    }
    return false;
  }

  /**
   * Modifica una loseta de la cuadrícula lógica e invalida únicamente el chunk correspondiente
   * y sus vecinos inmediatos (afectados por Dual-Grid y voladizos de gabinete).
   * Cero reconstrucción del mapa completo: renderizado incremental instantáneo para el editor.
   * @param {number} col - Columna de la loseta
   * @param {number} row - Fila de la loseta
   * @param {number} tileId - Nuevo ID de terreno (0..5)
   * @returns {boolean} True si la loseta cambió de valor
   */
  setTileAndInvalidate(col, row, tileId) {
    if (row < 0 || row >= this.rows || col < 0 || col >= this.cols) {
      return false;
    }
    if (this.grid[row][col] === tileId) {
      return false;
    }

    this.grid[row][col] = tileId;

    const cx = Math.floor(col / this.chunkTiles);
    const cy = Math.floor(row / this.chunkTiles);

    // Desalojar el chunk central y su vecindad 3x3 por si bordea o proyecta sombras/voladizos
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        this.invalidateChunk(cx + dx, cy + dy);
      }
    }

    return true;
  }

  /**
   * Libera la paleta Flyweight de variantes de losetas del bioma anterior.
   */
  clearTileStamps() {
    for (const c of this._tileStamps.values()) {
      if (c) {
        c.width = 0;
        c.height = 0;
      }
    }
    this._tileStamps.clear();
    this._stampsBiomeKey = null;
  }

  /**
   * Prepara la paleta Flyweight de texturas únicas repetibles del bioma activo
   * (4 variantes de hierba, 4 tierra, 4 agua, 4 roca y 2 losa = ~18 mini-canvases de 32x32)
   * y purga los chunks viejos para que los nuevos se horneen bajo demanda en `render()`.
   * @param {import('../core/ResourceManager.js').ResourceManager|null} [_resourceManager=null]
   */
  build(_resourceManager = null) {
    this.clearChunks();
    this._ensureBiomeTileStamps();
  }

  /**
   * Construye una única vez por bioma los sellos Flyweight reutilizables de cada loseta.
   * Una textura repetida 1,000 veces ocupa exactamente 1 objeto en RAM.
   * @private
   */
  _ensureBiomeTileStamps() {
    if (typeof document === 'undefined') return;
    if (this._stampsBiomeKey === this.biomeKey && this._tileStamps.size > 0) return;

    this.clearTileStamps();
    this._stampsBiomeKey = this.biomeKey;

    const pal = BIOME_PALETTES[this.biomeKey] || BIOME_PALETTES.cave_exit_intro;
    const ts = this.tileSize;

    const bakeVariant = (stampKey, seedX, seedY, drawFn) => {
      const canvas = document.createElement('canvas');
      canvas.width = ts;
      canvas.height = ts;
      const sctx = canvas.getContext('2d');
      if (sctx) {
        sctx.imageSmoothingEnabled = false;
        drawFn.call(this, sctx, 0, 0, seedX, seedY, pal);
      }
      this._tileStamps.set(stampKey, canvas);
    };

    for (let v = 0; v < 8; v++) {
      bakeVariant(`turf_${v}`, v * 3 + 1, v * 5 + 2, this._drawBiomeTurf);
    }
    for (let v = 0; v < 4; v++) {
      bakeVariant(`dirt_${v}`, v * 7 + 3, v * 11 + 1, this._drawBiomeDirt);
      bakeVariant(`water_${v}`, v * 5 + 2, v * 9 + 4, this._drawBiomeWater);
      bakeVariant(`cliff_${v}`, v * 2 + 1, v * 3 + 1, this._drawBiomeCliffTop);
    }
    for (let v = 0; v < 2; v++) {
      bakeVariant(`plaza_${v}`, v * 2, v * 2, this._drawBiomePlaza);
    }
  }

  /**
   * Obtiene o hornea bajo demanda el chunk de terreno `(cx, cy)` combinando:
   * 1. Estampado O(1) de texturas Flyweight compartidas.
   * 2. Autotiling Dual-Grid solo dentro de las celdas del chunk.
   * 3. Proyección de Gabinete de acantilados con solapamiento limpio de 1 fila superior.
   * @private
   * @param {number} cx
   * @param {number} cy
   * @returns {HTMLCanvasElement|null}
   */
  _getOrBakeChunk(cx, cy) {
    if (typeof document === 'undefined') return null;
    if (cx < 0 || cy < 0 || cx >= this.chunkCols || cy >= this.chunkRows) return null;

    this._ensureBiomeTileStamps();

    const key = `${cx}_${cy}`;
    const cached = this._chunkCache.get(key);
    if (cached) {
      this._chunkCache.delete(key);
      this._chunkCache.set(key, cached);
      return cached;
    }

    const ts = this.tileSize;
    const startCol = cx * this.chunkTiles;
    const endCol = Math.min(this.cols, startCol + this.chunkTiles);
    const startRow = cy * this.chunkTiles;
    const endRow = Math.min(this.rows, startRow + this.chunkTiles);
    const w = (endCol - startCol) * ts;
    const h = (endRow - startRow) * ts;
    if (w <= 0 || h <= 0) return null;

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.imageSmoothingEnabled = false;

    const pal = BIOME_PALETTES[this.biomeKey] || BIOME_PALETTES.cave_exit_intro;
    const originX = startCol * ts;
    const originY = startRow * ts;

    // Pasada 1: Estampado con sellos Flyweight compartidos (y puentes dinámicos por vecinos)
    for (let y = startRow; y < endRow; y++) {
      const py = y * ts - originY;
      for (let x = startCol; x < endCol; x++) {
        const tileId = this.grid[y][x];
        const px = x * ts - originX;
        const variantHash = this._hash2D(x, y, tileId + 1);

        if (tileId === 4) {
          this._drawBiomeBridge(ctx, px, py, x, y, pal);
        } else if (tileId === 6) {
          this._drawBiomeStairs(ctx, px, py, x, y, pal);
        } else {
          let stampName = null;
          if (tileId === 0) stampName = `turf_${variantHash & 7}`;
          else if (tileId === 1) stampName = `dirt_${variantHash & 3}`;
          else if (tileId === 2) stampName = `cliff_${variantHash & 3}`;
          else if (tileId === 3) stampName = `water_${variantHash & 3}`;
          else if (tileId === 5) stampName = `plaza_${variantHash & 1}`;

          const stamp = stampName ? this._tileStamps.get(stampName) : null;
          if (stamp) {
            ctx.drawImage(stamp, px, py);
          }
        }
      }
    }

    // Pasada 2: Autotiling de bordes en el rango del chunk
    this._renderDualGridPass(ctx, pal, startCol, endCol, startRow, endRow, originX, originY);

    // Pasada 3: Acantilados de Gabinete (o muros domésticos en interiores de casas)
    if (this.layoutPreset === 'interior_room') {
      this._renderInteriorArchitecture(
        ctx,
        pal,
        startCol,
        endCol,
        Math.max(0, startRow - 1),
        Math.min(this.rows - 1, endRow),
        originX,
        originY
      );
    } else {
      this._renderCabinetCliffs(
        ctx,
        pal,
        startCol,
        endCol,
        Math.max(0, startRow - 1),
        Math.min(this.rows - 1, endRow),
        originX,
        originY
      );
    }

    // Pasada 4: Arquitectura 2.5D real de terrazas elevadas (muros de contención, biseles y sombras direccionales top-left 35°)
    if (this.elevationGrid) {
      this._renderElevationTerraces(
        ctx,
        pal,
        startCol,
        endCol,
        Math.max(0, startRow - 1),
        endRow,
        originX,
        originY
      );
    }

    // Pasada 5: Ventanas arquitectónicas reales en muros norte de interiores alineadas con windowShafts
    if (this.isInteriorBiome && Array.isArray(this.wallWindows) && this.wallWindows.length > 0) {
      this._renderInteriorWallWindows(ctx, startCol, endCol, startRow, endRow, originX, originY);
    }

    this._chunkCache.set(key, canvas);
    while (this._chunkCache.size > this.maxCachedChunks) {
      const oldestKey = this._chunkCache.keys().next().value;
      const oldCanvas = this._chunkCache.get(oldestKey);
      if (oldCanvas) {
        oldCanvas.width = 0;
        oldCanvas.height = 0;
      }
      this._chunkCache.delete(oldestKey);
    }

    return canvas;
  }

  /**
   * Hash determinista 2D para evitar repeticiones visuales en hierba, tierra y agua.
   * @param {number} x - Coordenada X en losetas.
   * @param {number} y - Coordenada Y en losetas.
   * @param {number} [salt=0] - Semilla adicional por capa.
   * @returns {number} Entero de 32 bits sin signo.
   * @private
   */
  _hash2D(x, y, salt = 0) {
    let h = (Math.imul(x + 11, 374761393) ^ Math.imul(y + 17, 668265263) ^ Math.imul(salt + 31, 1442695041)) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
    return (h ^ (h >>> 16)) >>> 0;
  }

  /**
   * Dibuja un rectángulo dentro de una loseta `ts x ts` envolviendo de forma toroidal
   * cualquier desbordamiento en X o Y hacia el borde opuesto, garantizando texturas 100% concatenables.
   * @private
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} px - Origen X de la loseta en el canvas
   * @param {number} py - Origen Y de la loseta en el canvas
   * @param {number} ox - Desplazamiento X relativo a la loseta
   * @param {number} oy - Desplazamiento Y relativo a la loseta
   * @param {number} w - Ancho del rectángulo
   * @param {number} h - Alto del rectángulo
   */
  _fillWrapRect(ctx, px, py, ox, oy, w, h) {
    const ts = this.tileSize;
    const sx = ((Math.round(ox) % ts) + ts) % ts;
    const sy = ((Math.round(oy) % ts) + ts) % ts;
    const rw = Math.min(ts, Math.max(0, Math.round(w)));
    const rh = Math.min(ts, Math.max(0, Math.round(h)));
    if (rw <= 0 || rh <= 0) return;

    const w1 = Math.min(rw, ts - sx);
    const w2 = rw - w1;
    const h1 = Math.min(rh, ts - sy);
    const h2 = rh - h1;

    ctx.fillRect(px + sx, py + sy, w1, h1);
    if (w2 > 0) ctx.fillRect(px, py + sy, w2, h1);
    if (h2 > 0) ctx.fillRect(px + sx, py, w1, h2);
    if (w2 > 0 && h2 > 0) ctx.fillRect(px, py, w2, h2);
  }

  /**
   * Dibuja transiciones orgánicas pixel-art en bordes usando exclusivamente `fillRect` enteros.
   * Opera sobre un sub-rectángulo de chunk para evitar recorrer mapas enteros.
   * @private
   */
  _renderDualGridPass(
    ctx,
    pal,
    startCol = 0,
    endCol = this.cols,
    startRow = 0,
    endRow = this.rows,
    originX = 0,
    originY = 0
  ) {
    const ts = this.tileSize;
    const isLand = (id) => id === 0 || id === 1 || id === 5;

    for (let y = startRow; y < endRow; y++) {
      for (let x = startCol; x < endCol; x++) {
        const tileId = this.grid[y][x];
        const px = x * ts - originX;
        const py = y * ts - originY;
        const top = y > 0 ? this.grid[y - 1][x] : tileId;
        const bot = y < this.rows - 1 ? this.grid[y + 1][x] : tileId;
        const left = x > 0 ? this.grid[y][x - 1] : tileId;
        const right = x < this.cols - 1 ? this.grid[y][x + 1] : tileId;
        const h = this._hash2D(x, y, 7);

        // 1. Voladizos orgánicos de racimos foliares sobre caminos de tierra batida (tile === 1)
        if (tileId === 1) {
          if (top === 0) {
            ctx.fillStyle = pal.grassShadow;
            ctx.fillRect(px, py, ts, 2);
            ctx.fillRect(px + 2, py + 2, 7, 2);
            ctx.fillRect(px + 13, py + 2, 9, 2);
            ctx.fillRect(px + 25, py + 2, 6, 1);

            ctx.fillStyle = pal.grassMid;
            ctx.fillRect(px, py, ts, 1);
            ctx.fillRect(px + 3, py + 1, 5, 2);
            ctx.fillRect(px + 14, py + 1, 7, 2);
            ctx.fillRect(px + 26, py + 1, 4, 1);

            ctx.fillStyle = pal.grassBase;
            ctx.fillRect(px + (h & 3), py, 6, 2);
            ctx.fillRect(px + 15, py, 5, 2);
            ctx.fillRect(px + 25, py, 5, 1);

            ctx.fillStyle = pal.grassLight;
            ctx.fillRect(px + 4, py, 3, 1);
            ctx.fillRect(px + 16, py, 3, 1);
          }
          if (bot === 0) {
            ctx.fillStyle = pal.grassShadow;
            ctx.fillRect(px, py + ts - 3, ts, 3);
            ctx.fillRect(px + 4, py + ts - 4, 6, 1);
            ctx.fillRect(px + 19, py + ts - 4, 7, 1);

            ctx.fillStyle = pal.grassMid;
            ctx.fillRect(px + 1, py + ts - 2, 10, 2);
            ctx.fillRect(px + 17, py + ts - 2, 11, 2);
            ctx.fillStyle = pal.grassBase;
            ctx.fillRect(px + 4, py + ts - 3, 5, 2);
            ctx.fillRect(px + 20, py + ts - 3, 5, 2);
          }
          if (left === 0) {
            ctx.fillStyle = pal.grassShadow;
            ctx.fillRect(px, py, 2, ts);
            ctx.fillRect(px + 2, py + 4 + ((h >>> 2) & 3), 2, 7);
            ctx.fillRect(px + 2, py + 19, 2, 8);

            ctx.fillStyle = pal.grassMid;
            ctx.fillRect(px, py + 2, 2, 10);
            ctx.fillRect(px, py + 17, 2, 11);
            ctx.fillStyle = pal.grassBase;
            ctx.fillRect(px + 1, py + 5, 2, 5);
            ctx.fillRect(px + 1, py + 20, 2, 6);
            ctx.fillStyle = pal.grassLight;
            ctx.fillRect(px, py + 6, 1, 3);
          }
          if (right === 0) {
            ctx.fillStyle = pal.grassShadow;
            ctx.fillRect(px + ts - 2, py, 2, ts);
            ctx.fillRect(px + ts - 4, py + 5, 2, 7);
            ctx.fillRect(px + ts - 4, py + 18, 2, 8);

            ctx.fillStyle = pal.grassMid;
            ctx.fillRect(px + ts - 3, py + 4, 3, 8);
            ctx.fillRect(px + ts - 3, py + 17, 3, 9);
            ctx.fillStyle = pal.grassBase;
            ctx.fillRect(px + ts - 2, py + 6, 2, 5);
          }
          if (top === 0 && left === 0) {
            ctx.fillStyle = pal.grassShadow;
            ctx.fillRect(px, py, 6, 6);
            ctx.fillStyle = pal.grassBase;
            ctx.fillRect(px, py, 5, 4);
            ctx.fillRect(px, py, 4, 5);
            ctx.fillStyle = pal.grassLight;
            ctx.fillRect(px + 1, py + 1, 2, 2);
          }
          if (top === 0 && right === 0) {
            ctx.fillStyle = pal.grassShadow;
            ctx.fillRect(px + ts - 6, py, 6, 6);
            ctx.fillStyle = pal.grassBase;
            ctx.fillRect(px + ts - 5, py, 5, 4);
            ctx.fillRect(px + ts - 4, py, 4, 5);
          }
          if (bot === 0 && left === 0) {
            ctx.fillStyle = pal.grassShadow;
            ctx.fillRect(px, py + ts - 6, 6, 6);
            ctx.fillStyle = pal.grassMid;
            ctx.fillRect(px, py + ts - 4, 4, 4);
          }
          if (bot === 0 && right === 0) {
            ctx.fillStyle = pal.grassShadow;
            ctx.fillRect(px + ts - 6, py + ts - 6, 6, 6);
            ctx.fillStyle = pal.grassMid;
            ctx.fillRect(px + ts - 4, py + ts - 4, 4, 4);
          }
        }

        // 1B. Cornisas superiores y laterales biseladas de mesetas de risco (tile === 2)
        if (tileId === 2) {
          if (top !== 2) {
            ctx.fillStyle = '#0b101d';
            ctx.fillRect(px, py, ts, 1);
            ctx.fillStyle = pal.cliffRim;
            ctx.fillRect(px, py + 1, ts, 2);
            ctx.fillStyle = pal.cliffFace;
            ctx.fillRect(px, py + 3, ts, 2);
            // Muescas de unión entre rocas de la cornisa
            ctx.fillStyle = '#0b101d';
            ctx.fillRect(px + 10 + (h & 3), py + 1, 1, 3);
            ctx.fillRect(px + 23 + ((h >>> 2) & 3), py + 1, 1, 2);
          }
          if (left !== 2) {
            ctx.fillStyle = '#0b101d';
            ctx.fillRect(px, py, 1, ts);
            ctx.fillStyle = pal.cliffRim;
            ctx.fillRect(px + 1, py, 2, ts);
            ctx.fillStyle = pal.cliffFace;
            ctx.fillRect(px + 3, py, 1, ts);
            ctx.fillStyle = '#0b101d';
            ctx.fillRect(px + 1, py + 9 + (h & 3), 2, 1);
            ctx.fillRect(px + 1, py + 22, 2, 1);
          }
          if (right !== 2) {
            ctx.fillStyle = '#0b101d';
            ctx.fillRect(px + ts - 1, py, 1, ts);
            ctx.fillStyle = pal.cliffShadow;
            ctx.fillRect(px + ts - 3, py, 2, ts);
            ctx.fillStyle = '#0b101d';
            ctx.fillRect(px + ts - 3, py + 11, 2, 1);
            ctx.fillRect(px + ts - 3, py + 24, 2, 1);
          }
          if (top !== 2 && left !== 2) {
            ctx.fillStyle = '#0b101d';
            ctx.fillRect(px, py, 3, 3);
            ctx.fillStyle = pal.cliffRim;
            ctx.fillRect(px + 1, py + 1, 3, 3);
          }
          if (top !== 2 && right !== 2) {
            ctx.fillStyle = '#0b101d';
            ctx.fillRect(px + ts - 3, py, 3, 3);
            ctx.fillStyle = pal.cliffFace;
            ctx.fillRect(px + ts - 4, py + 1, 2, 2);
          }
        }

        // 2. Riberas limpias y continuas pixel-art en bordes de agua (tile === 3)
        // Se eliminan franjas discontinuas o guiones blancos que creaban artefactos de líneas cortadas
        if (tileId === 3) {
          if (isLand(top)) {
            ctx.fillStyle = '#182130';
            ctx.fillRect(px, py, ts, 2);
            ctx.fillStyle = pal.dirtDark;
            ctx.fillRect(px, py + 2, ts, 2);
            ctx.fillStyle = pal.waterDeep;
            ctx.fillRect(px, py + 4, ts, 2);
          }
          if (isLand(bot)) {
            ctx.fillStyle = '#182130';
            ctx.fillRect(px, py + ts - 2, ts, 2);
            ctx.fillStyle = pal.dirtDark;
            ctx.fillRect(px, py + ts - 4, ts, 2);
            ctx.fillStyle = pal.waterDeep;
            ctx.fillRect(px, py + ts - 6, ts, 2);
          }
          if (isLand(left)) {
            ctx.fillStyle = '#182130';
            ctx.fillRect(px, py, 2, ts);
            ctx.fillStyle = pal.dirtDark;
            ctx.fillRect(px + 2, py, 2, ts);
            ctx.fillStyle = pal.waterDeep;
            ctx.fillRect(px + 4, py, 2, ts);
          }
          if (isLand(right)) {
            ctx.fillStyle = '#182130';
            ctx.fillRect(px + ts - 2, py, 2, ts);
            ctx.fillStyle = pal.dirtDark;
            ctx.fillRect(px + ts - 4, py, 2, ts);
            ctx.fillStyle = pal.waterDeep;
            ctx.fillRect(px + ts - 6, py, 2, ts);
          }
          if (isLand(top) && isLand(left)) {
            ctx.fillStyle = '#182130';
            ctx.fillRect(px, py, 4, 4);
            ctx.fillStyle = pal.dirtDark;
            ctx.fillRect(px + 2, py + 2, 3, 3);
          }
          if (isLand(top) && isLand(right)) {
            ctx.fillStyle = '#182130';
            ctx.fillRect(px + ts - 4, py, 4, 4);
            ctx.fillStyle = pal.dirtDark;
            ctx.fillRect(px + ts - 5, py + 2, 3, 3);
          }
          if (isLand(bot) && isLand(left)) {
            ctx.fillStyle = '#182130';
            ctx.fillRect(px, py + ts - 4, 4, 4);
            ctx.fillStyle = pal.dirtDark;
            ctx.fillRect(px + 2, py + ts - 5, 3, 3);
          }
          if (isLand(bot) && isLand(right)) {
            ctx.fillStyle = '#182130';
            ctx.fillRect(px + ts - 4, py + ts - 4, 4, 4);
            ctx.fillStyle = pal.dirtDark;
            ctx.fillRect(px + ts - 5, py + ts - 5, 3, 3);
          }
          // Sombra del puente proyectada sobre el agua inmediatamente al sur (top === 4)
          if (top === 4) {
            ctx.fillStyle = pal.waterDeep;
            ctx.fillRect(px, py, ts, 5);
            ctx.fillStyle = '#182130';
            ctx.fillRect(px, py, ts, 2);
          }
        }

        // 3. Bordillos tallados de piedra alrededor de Plazas del Santuario (tile === 5)
        if (tileId === 5) {
          if (top !== 5 && top !== 2) {
            ctx.fillStyle = '#19202e';
            ctx.fillRect(px, py, ts, 1);
            ctx.fillStyle = pal.plazaTrim;
            ctx.fillRect(px, py + 1, ts, 3);
            ctx.fillStyle = '#475368';
            ctx.fillRect(px, py + 4, ts, 1);
          }
          if (bot !== 5 && bot !== 2) {
            ctx.fillStyle = pal.plazaTrim;
            ctx.fillRect(px, py + ts - 4, ts, 3);
            ctx.fillStyle = '#19202e';
            ctx.fillRect(px, py + ts - 1, ts, 1);
          }
          if (left !== 5 && left !== 2) {
            ctx.fillStyle = '#19202e';
            ctx.fillRect(px, py, 1, ts);
            ctx.fillStyle = pal.plazaTrim;
            ctx.fillRect(px + 1, py, 3, ts);
          }
          if (right !== 5 && right !== 2) {
            ctx.fillStyle = pal.plazaTrim;
            ctx.fillRect(px + ts - 4, py, 3, ts);
            ctx.fillStyle = '#19202e';
            ctx.fillRect(px + ts - 1, py, 1, ts);
          }
        }

        // 4. Rastro diegético de brasas y ceniza calcinada hacia el Pedestal Suroeste (cave_exit_intro)
        if (
          (this.layoutPreset === 'cave_exit_intro' || this.biomeKey === 'cave_exit_intro') &&
          tileId === 1 &&
          (
            (y >= 6 && y <= 8 && x >= 11 && x <= 14) ||
            (x >= 13 && x <= 15 && y >= 8 && y <= 24)
          )
        ) {
          if ((h & 3) !== 0) {
            const sx = px + 6 + ((h >>> 2) % 16);
            const sy = py + 6 + ((h >>> 6) % 16);
            // Mancha oscura calcinada sobre la tierra
            ctx.fillStyle = '#7c2d12';
            ctx.fillRect(sx - 1, sy - 1, 6, 4);
            // Brasa incandescente pequeña
            ctx.fillStyle = (h & 8) ? '#fb923c' : '#ea580c';
            ctx.fillRect(sx + 1, sy, 3, 2);
            if ((h & 16) === 0) {
              ctx.fillStyle = '#fde047';
              ctx.fillRect(sx + 2, sy, 1, 1);
            }
          }
        }
      }
    }
  }

  /**
   * Resuelve el estilo arquitectónico interior según `biomeKey` para que cada
   * edificio (Biblioteca, Santuario, Botica, Posada, Estudio, Forja, Cabaña o Sótano)
   * posea muros, zócalos, molduras, barandillas y alféizares coherentes con `art-direction.md`.
   * @private
   */
  _getInteriorArchStyle() {
    switch (this.biomeKey) {
      case 'interior_forge':
        return { plaster: '#342E2D', plasterHi: '#453D3B', shade: '#221E1D', wainscot: '#4B3A32', timber: '#261D19', cap: '#C96A42', rail: '#475569', railTop: '#C96A42', railPost: '#334155', floorAO: 'rgba(9,12,18,0.34)' };
      case 'interior_library':
        return { plaster: '#253140', plasterHi: '#2F4054', shade: '#192330', wainscot: '#4B3322', timber: '#261810', cap: '#D4A349', rail: '#5C381E', railTop: '#D4A349', railPost: '#3C2719', floorAO: 'rgba(9,13,21,0.30)' };
      case 'interior_apothecary':
        return { plaster: '#1F312D', plasterHi: '#2A423C', shade: '#13201D', wainscot: '#3C2B22', timber: '#201611', cap: '#4E9F85', rail: '#4B3322', railTop: '#4E9F85', railPost: '#2C2018', floorAO: 'rgba(7,14,14,0.32)' };
      case 'interior_inn':
        return { plaster: '#4A3B31', plasterHi: '#5C4A3E', shade: '#332820', wainscot: '#5C3B22', timber: '#2E1C10', cap: '#D4A349', rail: '#6B4223', railTop: '#D4A349', railPost: '#3C2719', floorAO: 'rgba(12,10,8,0.28)' };
      case 'interior_study':
        return { plaster: '#1F2C3B', plasterHi: '#2B3C4F', shade: '#141D26', wainscot: '#334155', timber: '#192330', cap: '#94A3B8', rail: '#334155', railTop: '#CBD5E1', railPost: '#1E293B', floorAO: 'rgba(8,12,20,0.32)' };
      case 'interior_shrine':
        return { plaster: '#192330', plasterHi: '#243347', shade: '#0F1620', wainscot: '#223041', timber: '#0D131C', cap: '#38BDF8', rail: '#2F4054', railTop: '#D4A349', railPost: '#192330', floorAO: 'rgba(5,8,17,0.38)' };
      case 'cave_grotto':
      case 'cave_mycelium':
      case 'cave_basalt':
      case 'cave_astral':
        return { plaster: '#252C36', plasterHi: '#343D4B', shade: '#161B22', wainscot: '#1E252E', timber: '#0D131C', cap: '#475569', rail: '#334155', railTop: '#64748B', railPost: '#1E293B', floorAO: 'rgba(6,8,14,0.40)' };
      default: // interior_wood
        return { plaster: '#6E5A46', plasterHi: '#856E56', shade: '#4D3E30', wainscot: '#5C3B22', timber: '#332013', cap: '#D4A349', rail: '#6B4223', railTop: '#D4A349', railPost: '#3C2719', floorAO: 'rgba(11,10,8,0.28)' };
    }
  }

  /**
   * Dibuja paredes interiores arquitectónicas reales (`layoutPreset === 'interior_room'`):
   * - Muro norte de 2 filas (viga/cornisa superior en fila 0 + paramento/zócalo en fila 1).
   * - Tabiques interiores con remate biselado de madera/piedra y moldura de latón.
   * - Sombras de oclusión ambiental (AO) proyectadas sobre el suelo junto a muros.
   * - Marco de puerta real únicamente en aperturas verificadas de la fila sur.
   * - Sin ventanas amarillas falsas hardcodeadas: las ventanas vienen de `wallWindows`.
   * @private
   */
  _renderInteriorArchitecture(
    ctx,
    pal,
    startCol = 0,
    endCol = this.cols,
    startRow = 0,
    endRow = this.rows - 1,
    originX = 0,
    originY = 0
  ) {
    const ts = this.tileSize;
    const st = this._getInteriorArchStyle();
    const maxY = Math.min(this.rows - 1, endRow);

    for (let y = startRow; y < maxY; y++) {
      for (let x = startCol; x < endCol; x++) {
        const tile = this.grid[y]?.[x];
        if (tile !== 2) {
          // Oclusión ambiental sutil en el borde del suelo pegado a muros oeste/este/norte
          const px = x * ts - originX;
          const py = y * ts - originY;
          if (y > 0 && this.grid[y - 1]?.[x] === 2) {
            ctx.fillStyle = st.floorAO;
            ctx.fillRect(px, py, ts, 7);
            ctx.fillStyle = 'rgba(9,12,18,0.14)';
            ctx.fillRect(px, py + 7, ts, 4);
          }
          if (x > 0 && this.grid[y]?.[x - 1] === 2 && this.grid[y]?.[x] !== 6) {
            ctx.fillStyle = st.timber;
            ctx.fillRect(px, py, 2, ts);
            ctx.fillStyle = 'rgba(9,12,18,0.22)';
            ctx.fillRect(px + 2, py, 5, ts);
          }
          if (x < this.cols - 1 && this.grid[y]?.[x + 1] === 2 && this.grid[y]?.[x] !== 6) {
            ctx.fillStyle = 'rgba(9,12,18,0.18)';
            ctx.fillRect(px + ts - 6, py, 4, ts);
            ctx.fillStyle = st.timber;
            ctx.fillRect(px + ts - 2, py, 2, ts);
          }
          if (y === this.rows - 2 && this.grid[this.rows - 1]?.[x] === 2) {
            ctx.fillStyle = 'rgba(9,12,18,0.22)';
            ctx.fillRect(px, py + ts - 4, ts, 2);
            ctx.fillStyle = st.timber;
            ctx.fillRect(px, py + ts - 2, ts, 2);
          }
          // Marco de puerta real en la apertura de salida sur (solo si fila final es transitable)
          if (y === this.rows - 2 && this.grid[this.rows - 1]?.[x] !== 2) {
            ctx.fillStyle = st.timber;
            ctx.fillRect(px, py + ts - 4, ts, 4);
            ctx.fillStyle = st.cap;
            ctx.fillRect(px, py + ts - 5, ts, 1);
            if (x > 0 && this.grid[y]?.[x - 1] === 2) {
              ctx.fillStyle = st.timber;
              ctx.fillRect(px, py, 5, ts);
              ctx.fillStyle = st.wainscot;
              ctx.fillRect(px + 1, py + 2, 3, ts - 4);
            }
            if (x < this.cols - 1 && this.grid[y]?.[x + 1] === 2) {
              ctx.fillStyle = st.timber;
              ctx.fillRect(px + ts - 5, py, 5, ts);
              ctx.fillStyle = st.wainscot;
              ctx.fillRect(px + ts - 4, py + 2, 3, ts - 4);
            }
          }
          continue;
        }

        const belowTile = this.grid[y + 1]?.[x];
        if (belowTile === 2) {
          // Fila 0 del muro norte: viga/entablamento oscuro de techo para dar profundidad
          if (y === 0) {
            const px = x * ts - originX;
            const py = y * ts - originY;
            ctx.fillStyle = st.shade;
            ctx.fillRect(px, py, ts, ts);
            ctx.fillStyle = st.timber;
            ctx.fillRect(px, py, ts, 5);
            ctx.fillRect(px, py + ts - 4, ts, 4);
            ctx.fillStyle = st.cap;
            ctx.fillRect(px, py + ts - 5, ts, 1);
            if (x % 4 === 2) {
              ctx.fillStyle = st.timber;
              ctx.fillRect(px + 1, py, 5, ts);
            }
          }
          continue;
        }

        const px = x * ts - originX;
        const py = y * ts - originY;
        const isNorthPerimeter = y === 1;

        if (isNorthPerimeter) {
          // Paramento arquitectónico completo en fila 1 (bajo la cornisa de fila 0)
          ctx.fillStyle = st.plaster;
          ctx.fillRect(px, py - 4, ts, 22);
          ctx.fillStyle = st.plasterHi;
          ctx.fillRect(px, py - 3, ts, 4);
          // Veta de sillería/panelado sutil según bioma
          if (this.biomeKey === 'interior_forge' || this.biomeKey === 'interior_shrine' || this.biomeKey === 'interior_study' || this.biomeKey.startsWith('cave_')) {
            ctx.fillStyle = st.shade;
            ctx.fillRect(px, py + 6, ts, 1);
            ctx.fillRect(px + ((x & 1) ? 16 : 8), py - 2, 1, 8);
            ctx.fillRect(px + ((x & 1) ? 8 : 22), py + 7, 1, 10);
          } else {
            ctx.fillStyle = st.shade;
            ctx.fillRect(px + 6, py - 2, 1, 18);
            ctx.fillRect(px + 25, py - 2, 1, 18);
          }
          // Zócalo / arrimadero inferior biselado
          ctx.fillStyle = st.timber;
          ctx.fillRect(px, py + 17, ts, 2);
          ctx.fillStyle = st.cap;
          ctx.fillRect(px, py + 17, ts, 1);
          ctx.fillStyle = st.wainscot;
          ctx.fillRect(px, py + 19, ts, 11);
          ctx.fillStyle = st.timber;
          ctx.fillRect(px, py + 29, ts, 3);
          ctx.fillRect(px + 8, py + 19, 1, 10);
          ctx.fillRect(px + 24, py + 19, 1, 10);
          // Pilastra estructural cada 4 losetas (rematada en la cornisa)
          if (x % 4 === 2) {
            ctx.fillStyle = st.timber;
            ctx.fillRect(px + 1, py - 4, 5, 36);
            ctx.fillStyle = st.wainscot;
            ctx.fillRect(px + 2, py - 3, 3, 32);
            ctx.fillStyle = st.cap;
            ctx.fillRect(px + 1, py + 16, 5, 2);
          }
        } else {
          // Tabique interior divisor (altura media-alta limpia, con tapa biselada y zócalo)
          ctx.fillStyle = st.shade;
          ctx.fillRect(px, py, ts, 6);
          ctx.fillStyle = st.cap;
          ctx.fillRect(px, py + 5, ts, 1);
          ctx.fillStyle = st.plaster;
          ctx.fillRect(px, py + 6, ts, 13);
          ctx.fillStyle = st.timber;
          ctx.fillRect(px, py + 18, ts, 2);
          ctx.fillStyle = st.wainscot;
          ctx.fillRect(px, py + 20, ts, 9);
          ctx.fillStyle = st.timber;
          ctx.fillRect(px, py + 29, ts, 3);
          // Aristas verticales si es extremo de un tabique junto a un arco
          if (x > 0 && this.grid[y]?.[x - 1] !== 2) {
            ctx.fillStyle = st.timber;
            ctx.fillRect(px, py, 2, ts);
            ctx.fillStyle = st.cap;
            ctx.fillRect(px + 1, py + 5, 2, 2);
          }
          if (x < this.cols - 1 && this.grid[y]?.[x + 1] !== 2) {
            ctx.fillStyle = st.timber;
            ctx.fillRect(px + ts - 2, py, 2, ts);
            ctx.fillStyle = st.cap;
            ctx.fillRect(px + ts - 3, py + 5, 2, 2);
          }
        }
      }
    }
  }

  /**
   * Dibuja frentes de acantilado con Proyección de Gabinete donde una celda de meseta (`2`)
   * linda por debajo con terreno más bajo (`!= 2`), acotado al chunk activo.
   * Presenta bloques facetados concatenables, musgo colgante y rocas basales.
   * @private
   */
  _renderCabinetCliffs(
    ctx,
    pal,
    startCol = 0,
    endCol = this.cols,
    startRow = 0,
    endRow = this.rows - 1,
    originX = 0,
    originY = 0
  ) {
    const ts = this.tileSize;
    const maxY = Math.min(this.rows - 1, endRow);
    for (let y = startRow; y < maxY; y++) {
      for (let x = startCol; x < endCol; x++) {
        if (this.grid[y][x] === 2 && this.grid[y + 1][x] !== 2) {
          const px = x * ts - originX;
          const faceTop = (y + 1) * ts - 12 - originY;
          const wallHeight = 20;
          const h = this._hash2D(x, y, 19);
          const leftSame = x > 0 && this.grid[y][x - 1] === 2 && this.grid[y + 1][x - 1] !== 2;
          const rightSame = x < this.cols - 1 && this.grid[y][x + 1] === 2 && this.grid[y + 1][x + 1] !== 2;
          const splitX = 14 + (h % 5);

          // 1. Sombra proyectada índigo + cojín basal de hierba para anclar el risco
          ctx.fillStyle = 'rgba(15, 18, 46, 0.34)';
          ctx.fillRect(px, faceTop + wallHeight, ts, 7);

          ctx.fillStyle = pal.grassShadow;
          ctx.fillRect(px + 1, faceTop + wallHeight, ts - 2, 3);
          ctx.fillStyle = pal.grassMid;
          ctx.fillRect(px + 4, faceTop + wallHeight, 8, 2);
          ctx.fillRect(px + 18, faceTop + wallHeight, 9, 2);

          // 2. Cara vertical facetada del risco en bloques de piedra pizarra
          ctx.fillStyle = pal.cliffFace;
          ctx.fillRect(px, faceTop, ts, wallHeight);

          // Estratos oscuros en base del muro
          ctx.fillStyle = pal.cliffShadow;
          ctx.fillRect(px, faceTop + 12, splitX, 8);
          ctx.fillRect(px + splitX, faceTop + 10, ts - splitX, 10);

          // Facetas iluminadas en esquina superior izquierda de cada bloque pétreo
          ctx.fillStyle = pal.cliffTop;
          ctx.fillRect(px + 2, faceTop + 2, splitX - 4, 8);
          ctx.fillRect(px + splitX + 2, faceTop + 2, ts - splitX - 5, 6);
          ctx.fillStyle = pal.cliffRim;
          ctx.fillRect(px + 2, faceTop + 2, Math.max(4, splitX - 6), 2);
          ctx.fillRect(px + splitX + 2, faceTop + 2, Math.max(4, ts - splitX - 8), 1);

          // 3. Grietas escalonadas entre bloques y contornos laterales en los extremos
          ctx.fillStyle = '#0b101d';
          ctx.fillRect(px + splitX, faceTop + 2, 1, 9);
          ctx.fillRect(px + splitX - 1, faceTop + 11, 1, 7);
          ctx.fillRect(px + splitX + 1, faceTop + 8, 2, 1);

          if (!leftSame) {
            ctx.fillStyle = '#0b101d';
            ctx.fillRect(px, faceTop, 1, wallHeight);
          } else {
            ctx.fillStyle = pal.cliffShadow;
            ctx.fillRect(px, faceTop + 4, 1, 13);
          }
          if (!rightSame) {
            ctx.fillStyle = '#0b101d';
            ctx.fillRect(px + ts - 1, faceTop, 1, wallHeight);
          }

          // 4. Cornisa superior biselada y contorno inferior de tinta anime
          ctx.fillStyle = '#0b101d';
          ctx.fillRect(px, faceTop - 3, ts, 1);
          ctx.fillStyle = pal.cliffRim;
          ctx.fillRect(px, faceTop - 2, ts, 3);
          ctx.fillStyle = '#0b101d';
          ctx.fillRect(px, faceTop + wallHeight - 1, ts, 2);

          // 5. Piedras redondeadas discretas al pie del risco
          if ((h & 3) !== 0) {
            const rx = px + 3 + ((h >>> 3) % 20);
            ctx.fillStyle = '#0b101d';
            ctx.fillRect(rx, faceTop + wallHeight - 3, 6, 4);
            ctx.fillStyle = pal.cliffFace;
            ctx.fillRect(rx + 1, faceTop + wallHeight - 2, 4, 2);
            ctx.fillStyle = pal.cliffRim;
            ctx.fillRect(rx + 1, faceTop + wallHeight - 2, 3, 1);
          }

          // 6. Mantos sutiles de musgo colgando de la cornisa en segmentos alternados
          if ((h & 3) <= 1) {
            const mx = px + 4 + ((h >>> 4) % 14);
            ctx.fillStyle = pal.grassShadow;
            ctx.fillRect(mx, faceTop - 1, 9, 4);
            ctx.fillRect(mx + 2, faceTop + 3, 5, 2);
            ctx.fillStyle = pal.grassBase;
            ctx.fillRect(mx + 1, faceTop - 1, 7, 3);
            ctx.fillStyle = pal.grassLight;
            ctx.fillRect(mx + 2, faceTop - 1, 4, 1);

            if ((h & 15) === 4) {
              ctx.fillStyle = pal.flowerA;
              ctx.fillRect(mx + 3, faceTop + 1, 2, 2);
              ctx.fillStyle = pal.flowerB;
              ctx.fillRect(mx + 4, faceTop + 1, 1, 1);
            }
          }
        }
      }
    }
  }

  /**
   * Dibuja un pequeño racimo foliar pixel-art (5x3 px) en tonos medios y claros sin bloques oscuros.
   * @private
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} lx - Coordenada X
   * @param {number} ly - Coordenada Y
   * @param {Object} pal - Paleta cromática del bioma
   */
  _drawTurfLeafCluster(ctx, lx, ly, pal) {
    ctx.fillStyle = pal.grassMid;
    ctx.fillRect(lx, ly + 1, 4, 1);
    ctx.fillRect(lx + 1, ly + 2, 3, 1);
    ctx.fillStyle = pal.grassLight;
    ctx.fillRect(lx, ly, 2, 1);
    ctx.fillRect(lx + 3, ly, 2, 1);
  }

  /**
   * Dibuja una loseta de grama concatenable (seamless) sin marcas fijas en los bordes,
   * variando manchas escalonadas suaves y micro-racimos foliares internos por hash.
   * @private
   */
  _drawBiomeTurf(ctx, px, py, x, y, pal) {
    const ts = this.tileSize;
    const h = this._hash2D(x, y, 1);

    if (this.isInteriorBiome) {
      // Suelos interiores dedicados para los 7 biomas (cero hierba, briznas ni flores silvestres)
      ctx.fillStyle = pal.grassBase;
      ctx.fillRect(px, py, ts, ts);
      const isWoodFloor = (
        this.biomeKey === 'interior_wood' ||
        this.biomeKey === 'interior_inn' ||
        this.biomeKey === 'interior_library'
      );
      if (isWoodFloor) {
        // Duelas / parquet escalonado suave con vetas discretas y clavos sutiles
        for (let pyRow = 0; pyRow < ts; pyRow += 8) {
          const idx = pyRow / 8;
          ctx.fillStyle = ((idx + (h & 1)) & 1) === 0 ? pal.grassLight : pal.grassMid;
          ctx.fillRect(px, py + pyRow + 1, ts, 6);
          ctx.fillStyle = 'rgba(14, 10, 8, 0.34)';
          ctx.fillRect(px, py + pyRow, ts, 1);
          const seamX = ((h >>> (idx * 3)) % 20) + 5;
          ctx.fillRect(px + seamX, py + pyRow, 1, 8);
          // Clavijas discretas en extremos de tabla
          ctx.fillStyle = 'rgba(14, 10, 8, 0.28)';
          ctx.fillRect(px + seamX - 2, py + pyRow + 2, 1, 1);
          ctx.fillRect(px + seamX + 2, py + pyRow + 5, 1, 1);
          if ((h & 3) === 0 && idx === 1) {
            ctx.fillStyle = pal.grassBase;
            ctx.fillRect(px + 6 + (h % 14), py + pyRow + 3, 5, 2);
          }
        }
      } else {
        // Suelos de losa/pizarra/basalto trabada (forja, botica, estudio, santuario)
        ctx.fillStyle = pal.grassShadow;
        ctx.fillRect(px, py, ts, 1);
        ctx.fillRect(px, py + 16, ts, 1);
        ctx.fillRect(px + 15, py, 1, 16);
        ctx.fillRect(px + 31, py + 16, 1, 16);
        ctx.fillStyle = pal.grassLight;
        ctx.fillRect(px + 2, py + 2, 11, 2);
        ctx.fillRect(px + 18, py + 18, 11, 2);
        ctx.fillStyle = pal.grassMid;
        ctx.fillRect(px + 3, py + 11, 10, 4);
        ctx.fillRect(px + 18, py + 27, 10, 4);
        // Sutil acento geométrico de latón/cuarzo en intersecciones alternas
        if (this.biomeKey === 'interior_shrine' && ((x + y) & 1) === 0) {
          ctx.fillStyle = 'rgba(212, 163, 73, 0.28)';
          ctx.fillRect(px + 14, py + 15, 3, 3);
        } else if (this.biomeKey === 'interior_apothecary' && ((x ^ y) & 1) === 0) {
          ctx.fillStyle = 'rgba(78, 159, 133, 0.14)';
          ctx.fillRect(px + 2, py + 2, 12, 13);
        }
      }
      return;
    }

    if (this.isCaveBiome) {
      // Suelo rocoso de caverna subterránea (cero hierba ni flores silvestres)
      ctx.fillStyle = pal.grassBase;
      ctx.fillRect(px, py, ts, ts);
      const ox = 3 + (h % 18);
      const oy = 3 + ((h >>> 4) % 18);
      ctx.fillStyle = pal.grassMid;
      ctx.fillRect(px + ox, py + oy, 7, 4);
      ctx.fillRect(px + ox + 2, py + oy + 4, 5, 2);
      ctx.fillStyle = pal.grassLight;
      ctx.fillRect(px + ((h >>> 8) % 18) + 4, py + ((h >>> 12) % 18) + 4, 5, 2);
      ctx.fillStyle = pal.grassShadow;
      ctx.fillRect(px + ((h >>> 16) % 20) + 2, py + ((h >>> 20) % 20) + 2, 4, 2);
      if ((h & 15) === 3) {
        ctx.fillStyle = pal.flowerA;
        ctx.fillRect(px + 10 + (h & 7), py + 12 + ((h >>> 3) & 7), 2, 2);
      }
      return;
    }

    ctx.fillStyle = pal.grassBase;
    ctx.fillRect(px, py, ts, ts);

    // Manchas escalonadas suaves cuya posición varía por hash (cero rejilla fija cada 32px)
    const ox1 = 4 + (h % 18);
    const oy1 = 4 + ((h >>> 4) % 18);
    ctx.fillStyle = pal.grassMid;
    ctx.fillRect(px + ox1, py + oy1, 5, 2);
    ctx.fillRect(px + ox1 + 2, py + oy1 + 2, 4, 1);

    if ((h & 3) !== 1) {
      const ox2 = 5 + ((h >>> 12) % 17);
      const oy2 = 5 + ((h >>> 16) % 18);
      ctx.fillRect(px + ox2, py + oy2, 4, 2);
    }

    if ((h & 3) === 0 || (h & 3) === 2) {
      ctx.fillStyle = pal.grassLight;
      ctx.fillRect(px + 6 + ((h >>> 8) % 16), py + 5 + ((h >>> 14) % 16), 3, 1);
    }

    // 2 racimos de hojitas suaves en márgenes seguros [4..23]
    const clusterA_X = px + 4 + ((h >>> 6) % 9);
    const clusterA_Y = py + 6 + ((h >>> 10) % 9);
    this._drawTurfLeafCluster(ctx, clusterA_X, clusterA_Y, pal);

    const clusterB_X = px + 15 + ((h >>> 14) % 9);
    const clusterB_Y = py + 17 + ((h >>> 18) % 8);
    this._drawTurfLeafCluster(ctx, clusterB_X, clusterB_Y, pal);

    // Briznas sutiles puntuales en variantes pares
    if ((h & 1) === 0) {
      const bx = px + 16 + ((h >>> 5) % 9);
      const by = py + 6 + ((h >>> 9) % 7);
      ctx.fillStyle = pal.grassLight;
      ctx.fillRect(bx, by, 2, 1);
      ctx.fillRect(bx + 2, by + 1, 1, 1);
    }

    // Flor silvestre muy esporádica (solo 1 de cada 8 variantes: v=7 -> seedX=22, seedY=37)
    const isFlowerTile = (x === 22 && y === 37) || ((h & 31) === 11);
    if (isFlowerTile) {
      const fx = px + 18;
      const fy = py + 11;
      ctx.fillStyle = pal.grassMid;
      ctx.fillRect(fx, fy + 2, 3, 1);
      ctx.fillStyle = pal.flowerA;
      ctx.fillRect(fx, fy, 3, 1);
      ctx.fillRect(fx + 1, fy - 1, 1, 3);
      ctx.fillStyle = pal.flowerB;
      ctx.fillRect(fx + 1, fy, 1, 1);
    }
  }

  /**
   * Dibuja una loseta de sendero de tierra concatenable (seamless) sin marcas fijas repetidas,
   * con ondas suaves por hash y pequeños guijarros discretos.
   * @private
   */
  _drawBiomeDirt(ctx, px, py, x, y, pal) {
    const ts = this.tileSize;
    const h = this._hash2D(x, y, 2);

    if (this.isInteriorBiome) {
      // Pasillo entablado o corredor de alfombra con cenefa sobria en interiores (cero tierra/guijarros)
      ctx.fillStyle = pal.dirtBase;
      ctx.fillRect(px, py, ts, ts);
      const isCarpet = this.biomeKey === 'interior_library' || this.biomeKey === 'interior_inn';
      if (isCarpet) {
        ctx.fillStyle = pal.dirtDark;
        ctx.fillRect(px, py, ts, 2);
        ctx.fillRect(px, py + ts - 2, ts, 2);
        ctx.fillStyle = pal.dirtLight;
        ctx.fillRect(px + 2, py + 4, ts - 4, 2);
        ctx.fillRect(px + 2, py + ts - 6, ts - 4, 2);
        // Trama tejida sutil con hilo dorado apagado
        if (((x + y) & 1) === 0) {
          ctx.fillStyle = 'rgba(212, 163, 73, 0.22)';
          ctx.fillRect(px + 14, py + 14, 4, 4);
        }
      } else {
        ctx.fillStyle = pal.dirtDark;
        ctx.fillRect(px, py, ts, 1);
        ctx.fillRect(px, py + 16, ts, 1);
        const seam = 6 + (h % 18);
        ctx.fillRect(px + seam, py, 1, 16);
        ctx.fillRect(px + ((seam + 12) % 26) + 2, py + 16, 1, 16);
        ctx.fillStyle = pal.dirtLight;
        ctx.fillRect(px + 2, py + 3, ts - 4, 2);
        ctx.fillRect(px + 2, py + 19, ts - 4, 2);
      }
      return;
    }

    ctx.fillStyle = pal.dirtBase;
    ctx.fillRect(px, py, ts, ts);

    // Manchas escalonadas orgánicas desplazadas por hash (cero patrón repetitivo cada 32px)
    const dx1 = 4 + (h % 17);
    const dy1 = 5 + ((h >>> 4) % 18);
    ctx.fillStyle = pal.dirtDark;
    ctx.fillRect(px + dx1, py + dy1, 5, 2);
    ctx.fillRect(px + dx1 + 2, py + dy1 + 2, 4, 1);

    const dx2 = 5 + ((h >>> 16) % 16);
    const dy2 = 6 + ((h >>> 20) % 17);
    ctx.fillRect(px + dx2, py + dy2, 4, 2);

    ctx.fillStyle = pal.dirtLight;
    const lx = 6 + ((h >>> 8) % 16);
    const ly = 7 + ((h >>> 12) % 16);
    ctx.fillRect(px + lx, py + ly, 4, 1);
    ctx.fillRect(px + lx + 1, py + ly + 1, 3, 1);

    // Guijarro pequeño facetado y granos sutiles en el interior
    const sx = px + 6 + ((h >>> 14) % 16);
    const sy = py + 8 + ((h >>> 18) % 14);
    ctx.fillStyle = pal.dirtDark;
    ctx.fillRect(sx, sy + 1, 3, 2);
    ctx.fillStyle = pal.dirtLight;
    ctx.fillRect(sx, sy, 2, 1);

    if ((h & 3) <= 1) {
      const sx2 = px + 5 + ((h >>> 20) % 18);
      const sy2 = py + 18 + ((h >>> 24) % 8);
      ctx.fillStyle = pal.dirtDark;
      ctx.fillRect(sx2, sy2, 2, 1);
      ctx.fillRect(sx2 + 4, sy2 - 3, 1, 1);
    }
  }

  /**
   * Dibuja la cima de meseta/risco concatenable (seamless) sin rejilla ni marcas fijas,
   * variando vetas pétreas suaves y fisuras minerales discretas por hash.
   * @private
   */
  _drawBiomeCliffTop(ctx, px, py, x, y, pal) {
    const ts = this.tileSize;
    const h = this._hash2D(x, y, 5);

    ctx.fillStyle = pal.cliffTop;
    ctx.fillRect(px, py, ts, ts);

    // Veta pétrea sutil desplazada por hash (cero marcas fijas en los bordes)
    const fx = 5 + (h % 16);
    const fy = 6 + ((h >>> 4) % 16);
    ctx.fillStyle = pal.cliffFace;
    ctx.fillRect(px + fx, py + fy, 6, 2);
    ctx.fillRect(px + fx + 2, py + fy + 2, 4, 1);

    const fx2 = 6 + ((h >>> 14) % 15);
    const fy2 = 7 + ((h >>> 18) % 15);
    ctx.fillRect(px + fx2, py + fy2, 4, 2);

    if ((h & 1) === 0) {
      const gx = px + 8 + ((h >>> 8) % 13);
      const gy = py + 12 + ((h >>> 12) % 11);
      ctx.fillStyle = pal.cliffShadow;
      ctx.fillRect(gx, gy, 3, 1);
      ctx.fillRect(gx + 2, gy + 1, 3, 1);
    } else {
      ctx.fillStyle = pal.cliffRim;
      ctx.fillRect(px + fx, py + fy - 1, 3, 1);
    }
  }

  /** @private */
  _drawBiomeWater(ctx, px, py, x, y, pal) {
    const ts = this.tileSize;
    const h = this._hash2D(x, y, 3);
    ctx.fillStyle = pal.waterBase;
    ctx.fillRect(px, py, ts, ts);

    // Bandas de profundidad variadas por hash (sin rayas repetidas por loseta)
    if ((h & 3) !== 0) {
      ctx.fillStyle = pal.waterDeep;
      ctx.fillRect(px + (h & 7), py + 4 + ((h >>> 3) & 7), 16 + ((h >>> 6) & 11), 6 + ((h >>> 10) & 3));
    }
    if ((h & 7) <= 3) {
      ctx.fillStyle = pal.waterDeep;
      ctx.fillRect(px + ((h >>> 8) % 14), py + 20, 12 + (h & 7), 5);
    }

    // Destellos de corriente horizontales en pixel art
    if ((h & 3) === 1 || (h & 7) === 6) {
      ctx.fillStyle = pal.waterFoam;
      ctx.fillRect(px + 4 + ((h >>> 12) % 16), py + 8 + ((h >>> 16) % 16), 7 + (h & 3), 2);
    }
    if ((h & 15) === 11) {
      ctx.fillStyle = '#d4f6ff';
      ctx.fillRect(px + 6 + ((h >>> 18) % 16), py + 12 + ((h >>> 22) % 12), 4, 1);
    }
  }

  /**
   * Dibuja un segmento del puente de madera de manera arquitectónica y consciente de sus vecinos:
   * - Fila superior (`!topB`): baranda continua norte con postes y contorno.
   * - Fila inferior (`!botB`): baranda continua sur con espesor visible y sombra.
   * - Fila central (`topB && botB`): cubierta continua de tablones sin cortes ni agua interior.
   * - Extremos oeste/este (`!leftB` / `!rightB`): estribos de piedra anclados al camino.
   * @private
   */
  _drawBiomeBridge(ctx, px, py, x, y, pal) {
    const ts = this.tileSize;
    const topB = y > 0 && this.grid[y - 1][x] === 4;
    const botB = y < this.rows - 1 && this.grid[y + 1][x] === 4;
    const leftB = x > 0 && this.grid[y][x - 1] === 4;
    const rightB = x < this.cols - 1 && this.grid[y][x + 1] === 4;
    const h = this._hash2D(x, y, 4);

    // 1. Cubierta sólida completa de tablones verticales (32x32 px) sin agua filtrada
    ctx.fillStyle = pal.bridgeBase;
    ctx.fillRect(px, py, ts, ts);

    // Alternancia sutil entre tablones de roble + juntas oscuras cada 8 px
    for (let i = 0; i < 4; i++) {
      const tx = px + i * 8;
      if (((x + i + (h & 1)) & 1) === 0) {
        ctx.fillStyle = pal.bridgeRim;
        ctx.globalAlpha = 0.22;
        ctx.fillRect(tx + 1, py, 6, ts);
        ctx.globalAlpha = 1;
      }
      // Junta vertical oscura entre tablones (1 px limpio)
      ctx.fillStyle = '#2d1a11';
      ctx.fillRect(tx, py, 1, ts);
      // Clavos de hierro en tablones (variación orgánica)
      ctx.fillStyle = '#18141a';
      ctx.fillRect(tx + 3, py + 7, 1, 1);
      ctx.fillRect(tx + 5, py + 24, 1, 1);
    }

    // Veta horizontal ligera de vigas transversales
    ctx.fillStyle = pal.bridgeGrain;
    ctx.fillRect(px, py + 15, ts, 2);

    // 2. Baranda Norte continua (solo en la fila superior del puente)
    if (!topB) {
      ctx.fillStyle = '#140c08';
      ctx.fillRect(px, py, ts, 1);
      ctx.fillStyle = pal.bridgeRim;
      ctx.fillRect(px, py + 1, ts, 2);
      ctx.fillStyle = pal.bridgeGrain;
      ctx.fillRect(px, py + 3, ts, 1);
      ctx.fillStyle = '#24140d';
      ctx.fillRect(px, py + 4, ts, 2);

      // Postes de madera cada 16 px
      for (const ox of [2, 18]) {
        ctx.fillStyle = '#140c08';
        ctx.fillRect(px + ox, py, 5, 6);
        ctx.fillStyle = pal.bridgeRim;
        ctx.fillRect(px + ox + 1, py + 1, 3, 2);
        ctx.fillStyle = pal.bridgeBase;
        ctx.fillRect(px + ox + 1, py + 3, 3, 2);
      }
    }

    // 3. Baranda Sur continua (solo en la fila inferior del puente) + Pilares 2.5D sobre el agua/abismo
    if (!botB) {
      ctx.fillStyle = pal.bridgeRim;
      ctx.fillRect(px, py + ts - 6, ts, 2);
      ctx.fillStyle = pal.bridgeGrain;
      ctx.fillRect(px, py + ts - 4, ts, 2);
      ctx.fillStyle = '#140c08';
      ctx.fillRect(px, py + ts - 2, ts, 2);

      for (const ox of [2, 18]) {
        ctx.fillStyle = '#140c08';
        ctx.fillRect(px + ox, py + ts - 7, 5, 7);
        ctx.fillStyle = pal.bridgeRim;
        ctx.fillRect(px + ox + 1, py + ts - 6, 3, 2);
        ctx.fillStyle = pal.bridgeBase;
        ctx.fillRect(px + ox + 1, py + ts - 4, 3, 2);
      }

      // Pilares de soporte 2.5D visibles bajo el tablero cuando el puente cruza agua/lava/vacío
      const southTile = y < this.rows - 1 ? this.grid[y + 1][x] : 0;
      if (southTile === 3) {
        ctx.fillStyle = '#0b101d';
        ctx.fillRect(px + 3, py + ts - 1, 5, 4);
        ctx.fillRect(px + 22, py + ts - 1, 5, 4);
        ctx.fillStyle = pal.cliffShadow;
        ctx.fillRect(px + 4, py + ts - 1, 3, 3);
        ctx.fillRect(px + 23, py + ts - 1, 3, 3);
      }
    }

    // 4. Estribos de piedra tallada en ambos anclajes de tierra (!leftB / !rightB)
    if (!leftB) {
      ctx.fillStyle = '#19202e';
      ctx.fillRect(px, py, 6, ts);
      ctx.fillStyle = pal.plazaTrim;
      ctx.fillRect(px + 1, py + 1, 4, ts - 2);
      ctx.fillStyle = '#6f7c91';
      ctx.fillRect(px + 1, py + 2, 2, 12);
      ctx.fillRect(px + 1, py + 18, 2, 12);
    }
    if (!rightB) {
      ctx.fillStyle = '#19202e';
      ctx.fillRect(px + ts - 6, py, 6, ts);
      ctx.fillStyle = pal.plazaTrim;
      ctx.fillRect(px + ts - 5, py + 1, 4, ts - 2);
      ctx.fillStyle = '#6f7c91';
      ctx.fillRect(px + ts - 5, py + 2, 2, 12);
      ctx.fillRect(px + ts - 5, py + 18, 2, 12);
    }
  }

  /**
   * Dibuja una escalera / rampa arquitectónica 2.5D (`tile === 6`) adaptada a la paleta del bioma.
   * Detecta automáticamente si conecta un desnivel Norte-Sur o Este-Oeste para orientar los peldaños
   * y dibujar pasamanos laterales con sombreado direccional (luz top-left 35°).
   * @private
   */
  _drawBiomeStairs(ctx, px, py, x, y, pal) {
    const ts = this.tileSize;
    const nE = this.getElevation(x, y - 1);
    const sE = this.getElevation(x, y + 1);
    const clampedY = Math.max(0, Math.min(this.rows - 1, y));
    const wE = this.getElevation(x - 1, clampedY);
    const eE = this.getElevation(x + 1, clampedY);
    const horizontal = Math.abs(wE - eE) > Math.abs(nE - sE);

    // Base de piedra tallada
    ctx.fillStyle = pal.plazaBase;
    ctx.fillRect(px, py, ts, ts);

    if (!horizontal) {
      // Escalinata Norte <-> Sur (4 peldaños nítidos de 8px con huella iluminada y contrahuella sombreada)
      const stepH = 8;
      for (let i = 0; i < 4; i++) {
        const sy = py + i * stepH;
        ctx.fillStyle = pal.cliffRim;
        ctx.fillRect(px + 3, sy, ts - 6, 2);
        ctx.fillStyle = pal.plazaBase;
        ctx.fillRect(px + 3, sy + 2, ts - 6, 3);
        ctx.fillStyle = pal.cliffFace;
        ctx.fillRect(px + 3, sy + 5, ts - 6, 2);
        ctx.fillStyle = '#0b101d';
        ctx.fillRect(px + 3, sy + 7, ts - 6, 1);
      }
      // Muretes laterales de piedra o pasamanos nobles con remate de latón en interiores
      const leftStair = x > 0 && this.grid[y][x - 1] === 6;
      const rightStair = x < this.cols - 1 && this.grid[y][x + 1] === 6;
      if (this.isInteriorBiome) {
        // Alfombra central sobria en escalinatas interiores
        ctx.fillStyle = pal.dirtBase || '#5C2A2E';
        ctx.fillRect(px + 9, py, ts - 18, ts);
        ctx.fillStyle = '#D4A349';
        ctx.fillRect(px + 8, py, 1, ts);
        ctx.fillRect(px + ts - 9, py, 1, ts);
      }
      if (!leftStair) {
        ctx.fillStyle = '#0b101d';
        ctx.fillRect(px, py, 4, ts);
        ctx.fillStyle = this.isInteriorBiome ? '#5C381E' : pal.cliffTop;
        ctx.fillRect(px + 1, py, 2, ts);
        ctx.fillStyle = this.isInteriorBiome ? '#D4A349' : pal.cliffRim;
        ctx.fillRect(px + 1, py, 2, this.isInteriorBiome ? 3 : ts);
      }
      if (!rightStair) {
        ctx.fillStyle = '#0b101d';
        ctx.fillRect(px + ts - 4, py, 4, ts);
        ctx.fillStyle = this.isInteriorBiome ? '#5C381E' : pal.cliffShadow;
        ctx.fillRect(px + ts - 3, py, 2, ts);
        if (this.isInteriorBiome) {
          ctx.fillStyle = '#D4A349';
          ctx.fillRect(px + ts - 3, py, 2, 3);
        }
      }
    } else {
      // Escalinata Este <-> Oeste (4 peldaños verticales con sombreado direccional)
      const stepW = 8;
      for (let i = 0; i < 4; i++) {
        const sx = px + i * stepW;
        ctx.fillStyle = pal.cliffRim;
        ctx.fillRect(sx, py + 3, 2, ts - 6);
        ctx.fillStyle = pal.plazaBase;
        ctx.fillRect(sx + 2, py + 3, 3, ts - 6);
        ctx.fillStyle = pal.cliffFace;
        ctx.fillRect(sx + 5, py + 3, 2, ts - 6);
        ctx.fillStyle = '#0b101d';
        ctx.fillRect(sx + 7, py + 3, 1, ts - 6);
      }
      const topStair = y > 0 && this.grid[y - 1][x] === 6;
      const botStair = y < this.rows - 1 && this.grid[y + 1][x] === 6;
      if (this.isInteriorBiome) {
        ctx.fillStyle = pal.dirtBase || '#5C2A2E';
        ctx.fillRect(px, py + 9, ts, ts - 18);
        ctx.fillStyle = '#D4A349';
        ctx.fillRect(px, py + 8, ts, 1);
        ctx.fillRect(px, py + ts - 9, ts, 1);
      }
      if (!topStair) {
        ctx.fillStyle = '#0b101d';
        ctx.fillRect(px, py, ts, 4);
        ctx.fillStyle = this.isInteriorBiome ? '#D4A349' : pal.cliffRim;
        ctx.fillRect(px, py + 1, ts, this.isInteriorBiome ? 2 : 2);
      }
      if (!botStair) {
        ctx.fillStyle = '#0b101d';
        ctx.fillRect(px, py + ts - 4, ts, 4);
        ctx.fillStyle = this.isInteriorBiome ? '#5C381E' : pal.cliffShadow;
        ctx.fillRect(px, py + ts - 3, ts, 2);
      }
    }
  }

  /**
   * Renderiza muros de contención 2.5D reales, cornisas iluminadas y sombras proyectadas
   * (dirección top-left 35° según art-direction.md) en todos los desniveles de `elevationGrid`.
   * @private
   */
  _renderElevationTerraces(ctx, pal, startCol, endCol, startRow, endRow, originX, originY) {
    const ts = this.tileSize;
    for (let y = startRow; y < endRow; y++) {
      const py = y * ts - originY;
      for (let x = startCol; x < endCol; x++) {
        const tileId = this.grid[y]?.[x];
        if (tileId === 2 || tileId === 3 || tileId === 6 || tileId === 4) continue;
        const elev = this.getElevation(x, y);
        if (elev < 2) continue;

        const px = x * ts - originX;
        const h = this._hash2D(x, y, 31);
        const nTile = this.getTile(x, y - 1);
        const sTile = this.getTile(x, y + 1);
        const wTile = this.getTile(x - 1, y);
        const eTile = this.getTile(x + 1, y);

        const nElev = this.getElevation(x, y - 1);
        const sElev = this.getElevation(x, y + 1);
        const wElev = this.getElevation(x - 1, y);
        const eElev = this.getElevation(x + 1, y);

        // 1. Cornisa iluminada Norte y Oeste (luz top-left 35°)
        if (nElev < elev && nTile !== 6 && nTile !== 4) {
          ctx.fillStyle = '#0b101d';
          ctx.fillRect(px, py, ts, 1);
          ctx.fillStyle = pal.cliffRim;
          ctx.fillRect(px, py + 1, ts, 2);
          ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
          ctx.fillRect(px, py + 3, ts, 1);
        }
        if (wElev < elev && wTile !== 6 && wTile !== 4) {
          ctx.fillStyle = '#0b101d';
          ctx.fillRect(px, py, 1, ts);
          ctx.fillStyle = this.isInteriorBiome ? this._getInteriorArchStyle().railTop : pal.cliffRim;
          ctx.fillRect(px + 1, py, 2, ts);
          if (this.isInteriorBiome && wTile !== 2) {
            const st = this._getInteriorArchStyle();
            ctx.fillStyle = st.rail;
            ctx.fillRect(px + 3, py, 2, ts);
            ctx.fillStyle = 'rgba(11, 16, 29, 0.22)';
            ctx.fillRect(px - 4, py + 2, 4, ts);
          }
        }

        // 2. Borde Este sombreado + barandilla/sombra proyectada hacia el Este sobre nivel inferior
        if (eElev < elev && eTile !== 6 && eTile !== 4) {
          const drop = elev - eElev;
          ctx.fillStyle = this.isInteriorBiome ? this._getInteriorArchStyle().rail : pal.cliffFace;
          ctx.fillRect(px + ts - 3, py, 2, ts);
          ctx.fillStyle = this.isInteriorBiome ? this._getInteriorArchStyle().railTop : '#0b101d';
          ctx.fillRect(px + ts - 2, py, 1, ts);
          ctx.fillStyle = '#0b101d';
          ctx.fillRect(px + ts - 1, py, 1, ts);
          // Sombra proyectada sobre la loseta este inferior
          if (eTile !== 2 && eTile !== 3) {
            ctx.fillStyle = 'rgba(11, 16, 29, 0.24)';
            ctx.fillRect(px + ts, py + 2, 4 + drop * 2, ts);
          }
        }

        // 3. Cara vertical 2.5D de muro de contención Sur cuando la loseta sur está a menor elevación
        if (sElev < elev && sTile !== 6 && sTile !== 4 && sTile !== 2) {
          const drop = Math.min(2, elev - sElev);
          const wallH = drop >= 2 ? 16 : 11;
          const faceY = py + ts - 4;
          const splitX = 12 + (h % 9);

          // Sombra proyectada hacia el sur-este sobre el terreno inferior
          ctx.fillStyle = 'rgba(11, 16, 29, 0.30)';
          ctx.fillRect(px + 2, faceY + wallH, ts, 5 + drop * 2);

          // Borde superior biselado de la terraza
          ctx.fillStyle = '#0b101d';
          ctx.fillRect(px, faceY - 1, ts, 1);
          ctx.fillStyle = pal.cliffRim;
          ctx.fillRect(px, faceY, ts, 2);

          // Mampostería / estrato vertical del muro de contención
          ctx.fillStyle = pal.cliffFace;
          ctx.fillRect(px, faceY + 2, ts, wallH - 2);
          ctx.fillStyle = pal.cliffShadow;
          ctx.fillRect(px, faceY + Math.floor(wallH * 0.58), ts, wallH - Math.floor(wallH * 0.58));

          // Bloques facetados iluminados
          ctx.fillStyle = pal.cliffTop;
          ctx.fillRect(px + 2, faceY + 3, splitX - 3, Math.max(3, wallH - 7));
          ctx.fillRect(px + splitX + 2, faceY + 3, ts - splitX - 4, Math.max(3, wallH - 8));

          // Junta vertical entre sillares + contorno inferior
          ctx.fillStyle = '#0b101d';
          ctx.fillRect(px + splitX, faceY + 2, 1, wallH - 2);
          ctx.fillRect(px, faceY + wallH - 1, ts, 2);

          // Barandilla interior 2.5D acorde al material del bioma (latón/madera, hierro/piedra o pizarra/oro)
          if (this.isInteriorBiome) {
            const st = this._getInteriorArchStyle();
            ctx.fillStyle = '#0b101d';
            ctx.fillRect(px, faceY - 9, ts, 3);
            ctx.fillStyle = st.rail;
            ctx.fillRect(px, faceY - 8, ts, 2);
            ctx.fillStyle = st.railTop;
            ctx.fillRect(px, faceY - 9, ts, 1);
            for (let bx = 4; bx < ts; bx += 8) {
              ctx.fillStyle = st.railPost;
              ctx.fillRect(px + bx, faceY - 6, 2, 6);
            }
          }
        }
      }
    }
  }

  /**
   * Dibuja ventanales arquitectónicos reales sobre muros norte interiores alineados
   * píxel a píxel con `windowShafts` (marco biselado, parteluz, cristal frío y alféizar).
   * @private
   */
  _renderInteriorWallWindows(ctx, startCol, endCol, startRow, endRow, originX, originY) {
    const ts = this.tileSize;
    const st = this._getInteriorArchStyle();
    for (let i = 0; i < this.wallWindows.length; i++) {
      const win = this.wallWindows[i];
      if (!win) continue;
      const wc = win.col;
      const wr = typeof win.row === 'number' ? win.row : 0;
      const wt = Math.max(1, win.widthTiles || 2);
      if (wc + wt <= startCol || wc >= endCol || wr + 2 <= startRow || wr >= endRow) continue;

      const wx = wc * ts - originX + 4;
      const wy = wr * ts - originY + 14;
      const ww = wt * ts - 8;
      const wh = ts + 10;

      // Dintel arqueado superior de piedra/madera encajado en la fila 0–1
      ctx.fillStyle = '#0D131C';
      ctx.fillRect(wx - 4, wy - 4, ww + 8, wh + 8);
      ctx.fillRect(wx + 2, wy - 7, ww - 4, 4);
      ctx.fillStyle = st.wainscot;
      ctx.fillRect(wx - 2, wy - 2, ww + 4, wh + 4);
      ctx.fillRect(wx + 4, wy - 5, ww - 8, 4);
      // Cristal luminoso en 3 bandas frías (coherente con art-direction.md y windowShafts)
      ctx.fillStyle = '#475569';
      ctx.fillRect(wx + 3, wy + 2, ww - 6, wh - 4);
      ctx.fillStyle = '#94A3B8';
      ctx.fillRect(wx + 4, wy + 3, ww - 8, Math.floor((wh - 6) * 0.72));
      ctx.fillStyle = '#CBD5E1';
      ctx.fillRect(wx + 5, wy + 4, Math.max(8, ww - 14), Math.floor((wh - 8) * 0.45));
      ctx.fillStyle = '#E6ECF2';
      ctx.fillRect(wx + 6, wy + 5, 8, 3);
      ctx.fillRect(wx + 6, wy + 9, 4, 6);
      // Parteluz cruciforme de hierro/madera
      const midX = wx + Math.floor(ww * 0.5);
      const midY = wy + Math.floor(wh * 0.5);
      ctx.fillStyle = '#0D131C';
      ctx.fillRect(midX - 1, wy + 1, 3, wh - 2);
      ctx.fillRect(wx + 2, midY - 1, ww - 4, 3);
      ctx.fillStyle = st.timber;
      ctx.fillRect(midX, wy + 2, 1, wh - 4);
      ctx.fillRect(wx + 3, midY, ww - 6, 1);
      // Alféizar biselado inferior + pequeño reflejo de luz en la cornisa
      ctx.fillStyle = st.timber;
      ctx.fillRect(wx - 4, wy + wh + 1, ww + 8, 5);
      ctx.fillStyle = st.cap;
      ctx.fillRect(wx - 4, wy + wh, ww + 8, 2);
      ctx.fillStyle = 'rgba(203, 213, 225, 0.22)';
      ctx.fillRect(wx - 2, wy + wh + 6, ww + 4, 6);
    }
  }

  /**
   * Dibuja losas de plaza talladas en aparejo trabado concatenable con biseles pixel-art
   * y discretos brotes de musgo en las juntas.
   * @private
   */
  _drawBiomePlaza(ctx, px, py, x, y, pal) {
    const ts = this.tileSize;
    const half = Math.floor(ts * 0.5);

    ctx.fillStyle = pal.plazaBase;
    ctx.fillRect(px, py, ts, ts);

    // Biseles claros superiores e izquierdos en cada sillar
    ctx.fillStyle = pal.cliffRim;
    ctx.fillRect(px + 1, py + 1, ts - 2, 1);
    ctx.fillRect(px + 1, py + half + 1, half - 2, 1);
    ctx.fillRect(px + half + 1, py + half + 1, half - 2, 1);
    ctx.fillRect(px + 1, py + 1, 1, half - 2);
    ctx.fillRect(px + half + 1, py + half + 1, 1, half - 2);

    // Juntas de sillares trabados (alineadas a 0 y half para concatenación exacta)
    ctx.fillStyle = pal.plazaTrim;
    ctx.fillRect(px, py, ts, 1);
    ctx.fillRect(px, py + half, ts, 1);
    ctx.fillRect(px, py + 1, 1, half - 1);
    ctx.fillRect(px + half, py + half + 1, 1, half - 1);

    // Variante alterna sobria: en interiores solo finos acentos en cruces amplios (sin puntos repetidos)
    if (this.isInteriorBiome) {
      if ((x & 3) === 2 && (y & 3) === 2) {
        ctx.fillStyle = pal.plazaGold;
        ctx.globalAlpha = 0.28;
        ctx.fillRect(px + half - 1, py + half - 1, 2, 2);
        ctx.globalAlpha = 1;
      }
    } else if ((x + y) % 4 === 0) {
      ctx.fillStyle = pal.plazaGold;
      ctx.fillRect(px + half - 1, py + half - 1, 3, 3);
      ctx.fillStyle = pal.plazaTrim;
      ctx.fillRect(px + half, py + half, 1, 1);
    } else if (!this.isCaveBiome && x !== 0) {
      ctx.fillStyle = pal.grassShadow;
      ctx.fillRect(px + half - 2, py + half, 4, 2);
      ctx.fillStyle = pal.grassMid;
      ctx.fillRect(px + half - 1, py + half, 2, 1);
    }
  }

  /**
   * Renderiza exclusivamente los chunks de terreno visibles dentro de cámara bajo demanda.
   * @param {CanvasRenderingContext2D} ctx
   * @param {import('../render/Camera.js').Camera} camera
   */
  render(ctx, camera) {
    if (!ctx || !camera) return;

    const bounds = camera.getVisibleWorldBounds(this.tileSize);
    const minCx = Math.max(0, Math.floor(bounds.minX / this.chunkPx));
    const maxCx = Math.min(this.chunkCols - 1, Math.floor(bounds.maxX / this.chunkPx));
    const minCy = Math.max(0, Math.floor(bounds.minY / this.chunkPx));
    const maxCy = Math.min(this.chunkRows - 1, Math.floor(bounds.maxY / this.chunkPx));

    for (let cy = minCy; cy <= maxCy; cy++) {
      const worldY = cy * this.chunkPx;
      for (let cx = minCx; cx <= maxCx; cx++) {
        const chunkCanvas = this._getOrBakeChunk(cx, cy);
        if (chunkCanvas) {
          ctx.drawImage(chunkCanvas, cx * this.chunkPx, worldY);
        }
      }
    }
  }

  /**
   * Anima exclusivamente los tiles líquidos o de vacío visibles (`tile === 3`) mediante
   * ondas cristalinas, burbujas bioluminiscentes, vetas de magma y destellos estelares Zero-GC.
   * @param {CanvasRenderingContext2D} ctx
   * @param {import('../render/Camera.js').Camera} camera
   * @param {number} [timeSec=0]
   */
  renderFluidAnimations(ctx, camera, timeSec = 0) {
    if (!ctx || !camera || !this.grid || this.grid.length === 0) return;

    const ts = this.tileSize || 32;
    const bounds = camera.getVisibleWorldBounds(ts);
    const minCol = Math.max(0, Math.floor(bounds.minX / ts));
    const maxCol = Math.min(this.cols - 1, Math.floor(bounds.maxX / ts));
    const minRow = Math.max(0, Math.floor(bounds.minY / ts));
    const maxRow = Math.min(this.rows - 1, Math.floor(bounds.maxY / ts));
    const biome = this.biomeKey || 'cave_exit_intro';
    let drewAny = false;

    for (let r = minRow; r <= maxRow; r++) {
      const rowArr = this.grid[r];
      if (!rowArr) continue;
      const py = r * ts;
      for (let c = minCol; c <= maxCol; c++) {
        if (rowArr[c] !== 3) continue;
        const h = this._hash2D(c, r, 41);
        if ((h & 3) === 0) continue;
        const px = c * ts;
        drewAny = true;

        if (biome === 'ash_caldera') {
          const pulse = Math.sin(timeSec * 3.1 + (h & 15) * 0.4);
          if (pulse > 0.2) {
            const ox = 6 + ((h >>> 4) % 18);
            const oy = 6 + ((h >>> 8) % 16) - Math.round(pulse * 3);
            ctx.globalAlpha = 0.55 + pulse * 0.35;
            ctx.fillStyle = pulse > 0.72 ? '#fde047' : '#fb923c';
            ctx.fillRect(px + ox, py + oy, 3, 2);
          }
        } else if (biome === 'marsh_of_spores') {
          const cyc = (timeSec * 0.65 + (h & 31) * 0.08) % 1;
          const ox = 5 + ((h >>> 3) % 20);
          const oy = Math.round(py + 24 - cyc * 16);
          ctx.globalAlpha = Math.max(0.18, (1 - cyc) * 0.72);
          ctx.fillStyle = (h & 8) ? '#5eead4' : '#c084fc';
          ctx.fillRect(px + ox, oy, cyc < 0.65 ? 2 : 3, 2);
        } else if (biome === 'astral_citadel') {
          const tw = Math.sin(timeSec * 2.4 + (h & 15) * 0.5);
          if (tw > 0.3) {
            const sx = px + 4 + ((h >>> 4) % 22);
            const sy = py + 4 + ((h >>> 9) % 22);
            ctx.globalAlpha = 0.4 + tw * 0.55;
            ctx.fillStyle = (h & 8) ? '#f5d0fe' : '#38bdf8';
            ctx.fillRect(sx, sy, 2, 2);
          }
        } else {
          // Corriente de río sereno en Claro de las Reliquias
          const drift = Math.round((timeSec * 14 + (h & 15) * 2) % 22);
          const rx = px + ((drift + (h & 7)) % 22) + 2;
          const ry = py + 8 + ((h >>> 6) % 16);
          ctx.globalAlpha = 0.52;
          ctx.fillStyle = '#e0f2fe';
          ctx.fillRect(rx, ry, 5, 1);
        }
      }
    }

    if (drewAny) {
      ctx.globalAlpha = 1;
    }
  }
}
