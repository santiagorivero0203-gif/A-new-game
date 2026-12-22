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
   * Construye la capa discreta de altura 2.5D (`0=foso/agua, 1=base, 2-3=mesetas/puentes`).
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
        this.elevationGrid[base + c] = t === 3 ? 0 : (t === 2 || t === 4) ? 2 : 1;
      }
    }
    if (Array.isArray(elevationZones) && elevationZones.length > 0) {
      const ts = this.tileSize || 32;
      for (let i = 0; i < elevationZones.length; i++) {
        const z = elevationZones[i];
        if (!z) continue;
        const lvl = Math.max(0, Math.min(3, Math.round(z.level ?? 2)));
        const zx1 = z.x1 ?? z.x ?? 0;
        const zy1 = z.y1 ?? z.y ?? 0;
        const zx2 = z.x2 ?? (zx1 + (z.width || 0));
        const zy2 = z.y2 ?? (zy1 + (z.height || 0));
        const c0 = Math.max(0, Math.floor(zx1 / ts));
        const c1 = Math.min(this.cols - 1, Math.floor(zx2 / ts));
        const r0 = Math.max(0, Math.floor(zy1 / ts));
        const r1 = Math.min(this.rows - 1, Math.floor(zy2 / ts));
        for (let r = r0; r <= r1; r++) {
          const base = r * this.cols;
          for (let c = c0; c <= c1; c++) {
            const t = this.grid[r]?.[c];
            if (t !== 3) this.elevationGrid[base + c] = lvl;
          }
        }
      }
    }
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
    } else if (this.layoutPreset === 'cave_grotto') {
      this._generateCaveGrottoLayout();
    } else {
      this._generateDefaultClearingLayout();
    }
  }

  /**
   * Genera una sala interior cerrada (cabaña, taller o botica) con muros perimetrales
   * y alfombra central (`tile=5`) que guía la vista desde la puerta hasta el fondo.
   * @private
   */
  _generateInteriorRoomLayout() {
    this._fillRect(0, 0, this.cols - 1, this.rows - 1, 2);
    this._fillRect(2, 2, this.cols - 3, this.rows - 3, 0);
    // Camino de madera clara desde la puerta al centro
    const midX = Math.floor(this.cols / 2);
    this._fillRect(midX - 1, 4, midX + 1, this.rows - 3, 1);
    // Alfombra o solado central decorativo
    this._fillRect(4, 4, this.cols - 5, this.rows - 6, 5);
    this._fillRect(midX - 2, this.rows - 5, midX + 2, this.rows - 3, 5);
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
   * Diseña el nivel inicial ("cave_exit_intro", 112x52) como mundo extenso multi-rama con Atalayas:
   * - NO: Acantilado norte, boca de cueva y patio empedrado inicial.
   * - SO: Ruina anfiteatro simétrica (Núcleo de Fuego centrado) cerrada por riscos sur.
   * - Centro: Río sereno, puente quemable, Aldea del Alba en anillo (4 edificios únicos), Atalaya de Vigía
   *   y bucle Norte hacia Valerio y el Ciervo Acorazado (sin callejones sin salida).
   * - Valle Este de las Atalayas (x=52..82): 3 rutas interconectadas (Cresta Vigía Norte, calzada sinuosa
   *   central y Arboleda Sur con lagunas gemelas y puente de madera), Viaducto Estrecho y Compuerta Final.
   * - Extremo Este (x=87..109): Paseo circular del Gran Santuario (Guardián Zarza) y Plaza del Portal al Pantano.
   * @private
   */
  _generateCaveExitLayout() {
    // Capa 1: Acantilados base, gargantas selladas y ambos ríos norte-sur
    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.cols; x++) {
        // Mesetas y acantilados perimetrales
        if (x <= 2 || x >= 109 || y >= 47) {
          this.grid[y][x] = 2;
        }
        if (y <= 3 && (x <= 21 || (x >= 27 && x <= 78) || x >= 85)) {
          this.grid[y][x] = 2;
        }
        // Muralla natural del umbral de la cueva (Roca Agrietada en x=13..15)
        if (y >= 10 && y <= 11 && ((x >= 0 && x <= 12) || (x >= 16 && x <= 22))) {
          this.grid[y][x] = 2;
        }
        // Contrafuertes flanqueando acceso SO y marco de las ruinas
        if (y >= 22 && y <= 23 && ((x >= 0 && x <= 11) || (x >= 17 && x <= 22))) {
          this.grid[y][x] = 2;
        }
        if (y >= 32 && x <= 22) {
          this.grid[y][x] = 2;
        }
        // Cierre sur bajo Aldea del Alba hasta la garganta
        if (x >= 27 && x <= 48 && y >= 32 && y <= 46) {
          this.grid[y][x] = 2;
        }
        // Acantilados sellando completamente la garganta de x=48..51 salvo la puerta en y=19..20
        if (x >= 51 && x <= 53 && y <= 13) {
          this.grid[y][x] = 2;
        }
        if ((x >= 48 && x <= 51) && (y >= 13 && y <= 18)) {
          this.grid[y][x] = 2;
        }
        if ((x >= 48 && x <= 51) && y >= 21) {
          this.grid[y][x] = 2;
        }
        // Marcos de frontera y Santuario Este
        if (x >= 77 && x <= 80 && y >= 32) {
          this.grid[y][x] = 2;
        }
        if ((x === 85 || x === 86) && (y <= 18 || y >= 21)) {
          this.grid[y][x] = 2;
        }
        if (x >= 87 && (y <= 12 || y >= 29)) {
          this.grid[y][x] = 2;
        }

        // Río cristalino Oeste (col ~24) + Río del Vigía Este (col ~81.5)
        let streamCenterX = 24;
        if (y < 15) {
          streamCenterX = 24 - Math.sin((15 - y) * 0.22) * 1.8;
        } else if (y > 21) {
          streamCenterX = 24 + Math.sin((y - 21) * 0.22) * 1.8;
        }
        if (Math.abs(x - streamCenterX) < 1.55) {
          this.grid[y][x] = 3;
        }
        const eastStreamX = 81.5 + Math.sin(y * 0.20) * 1.1;
        if (Math.abs(x - eastStreamX) < 1.5 && this.grid[y][x] !== 2) {
          this.grid[y][x] = 3;
        }
      }
    }

    // Capa 2: Esculpido orgánico de esquinas y lagunas en áreas abiertas sin uso
    const onlyGrass = new Set([0]);
    // Promontorios rocosos exteriores que enmarcan el paisaje
    this._carveOrganicBlob(5, 16, 2.2, 3.0, 2, 1.1, onlyGrass);
    this._carveOrganicBlob(46, 27, 2.4, 3.6, 2, 2.2, onlyGrass);
    this._carveOrganicBlob(54, 5, 3.2, 1.8, 2, 0.7, onlyGrass);
    this._carveOrganicBlob(75, 5, 3.0, 2.0, 2, 1.9, onlyGrass);
    this._carveOrganicBlob(53, 45, 2.5, 2.2, 2, 3.1, onlyGrass);
    this._carveOrganicBlob(75, 44, 3.0, 2.5, 2, 2.7, onlyGrass);
    this._carveOrganicBlob(88, 13, 1.8, 1.6, 2, 1.4, onlyGrass);
    this._carveOrganicBlob(106, 27, 2.4, 1.8, 2, 0.9, onlyGrass);

    // Estanques y lagunas gemelas en el Valle Este (cruzadas por pasarela central)
    this._carveOrganicBlob(7, 15, 1.8, 1.5, 3, 1.5, onlyGrass); // Poza musgosa junto a la cueva
    this._carveOrganicBlob(45, 28, 1.9, 1.5, 3, 2.4, onlyGrass); // Estanque SE bajo casa (38..41,23..25)
    this._carveOrganicBlob(58, 27, 3.4, 2.2, 3, 0.8, onlyGrass); // Laguna Sur-Oeste del Valle
    this._carveOrganicBlob(71, 27, 3.4, 2.2, 3, 2.6, onlyGrass); // Laguna Sur-Este del Valle

    // Capa 3: Red de caminos orgánicos interconectados en anillo y bucles
    const protectedTerrain = new Set([2, 3, 5]);
    // Sector Cueva -> Derrumbe Norte -> Puente Oeste y Ramal Sur -> Núcleo de Fuego
    this._carvePathChain([[8, 7], [13, 8], [14, 15], [18, 18], [22, 18]], 1, 1, protectedTerrain, 0.65, 1.1);
    this._carvePathChain([[14, 15], [14, 22], [14, 25]], 1, 1, protectedTerrain, 0.35, 2.2);

    // Aldea del Alba: Anillo conectando Puente, 4 Casas, Altar, Elara, Atalaya y Bucle Norte del Ciervo
    this._carvePathChain([[27, 18], [30, 17], [31, 14], [36, 15], [39, 14], [41, 19], [39, 24], [35, 21], [31, 24], [28, 20], [27, 18]], 1, 1, protectedTerrain, 0.45, 0.9);
    // Calzada principal empedrada (tile 5) para distinguir la ruta troncal de los senderos de exploración (tile 1)
    this._carveRoadSegment(27, 19, 34, 19, 0, 5, protectedTerrain, 0.15, 0.8);
    this._carveRoadSegment(38, 19, 52, 19, 0, 5, protectedTerrain, 0.15, 1.2);
    this._carveRoadSegment(35, 19, 48, 19, 1, 1, protectedTerrain, 0.35, 1.5); // Salida hacia garganta
    // Bucle Norte: Subida por Valerio (31,8) -> Ciervo (45,8) -> descenso curvo este (43,14 -> 41,19)
    this._carvePathChain([[32, 14], [32, 9], [37, 8], [44, 8]], 1, 1, protectedTerrain, 0.6, 1.7);
    this._carvePathChain([[45, 10], [44, 15], [41, 19]], 1, 1, protectedTerrain, 0.65, 2.9);

    // Valle Este de las Atalayas (3 rutas: Cresta Norte, Calzada Central ondulada, Arboleda Sur)
    this._carvePathChain([[52, 19], [59, 21], [65, 20], [72, 18], [79, 19]], 1, 1, protectedTerrain, 0.85, 0.5);
    this._carvePathChain([[52, 19], [55, 15], [58, 10], [64, 9], [72, 11], [76, 16], [78, 19]], 1, 1, protectedTerrain, 0.75, 1.3);
    this._carvePathChain([[53, 21], [53, 33], [55, 39], [59, 39], [64, 40], [70, 39], [75, 35], [76, 23], [78, 20]], 1, 1, protectedTerrain, 0.75, 2.4);
    this._carvePathChain([[65, 21], [65, 38]], 1, 1, protectedTerrain, 0.3, 3.1); // Travesía central sobre pasarela

    // Santuario Este: Anillo en torno a la Arena del Guardián Zarza y Portal
    this._carvePathChain([[86, 19], [89, 16], [95, 15], [101, 17], [103, 19]], 1, 1, protectedTerrain, 0.4, 1.8);
    this._carvePathChain([[86, 20], [89, 23], [95, 24], [101, 21], [103, 19]], 1, 1, protectedTerrain, 0.4, 2.6);

    // Capa 4: Puentes y pasarelas de madera (tile = 4)
    this._fillRect(22, 17, 26, 19, 4); // Puente principal Oeste
    this._fillRect(79, 19, 84, 20, 4); // Viaducto Este
    this._fillRect(64, 26, 66, 28, 4); // Pasarela central entre lagunas del Valle Este

    // Capa 5: Plazas de losas talladas simétricas (tile = 5)
    this._fillRect(5, 5, 10, 9, 5);      // Patio exterior de la cueva (NO)
    this._fillRect(11, 24, 17, 30, 5);   // Ruina SO simétrica (Núcleo de Fuego)
    this._fillRect(28, 15, 30, 17, 5);   // Memorial de la espada
    this._fillRect(34, 17, 38, 21, 5);   // Plaza Mayor de Aldea del Alba
    this._fillRect(43, 5, 48, 11, 5);    // Santuario Norte del Ciervo Acorazado
    this._fillRect(29, 24, 33, 28, 5);   // Mirador de Atalaya Oeste
    this._fillRect(54, 14, 56, 16, 5);   // Plazoleta Atalaya Oeste del Valle
    this._fillRect(62, 7, 66, 11, 5);    // Cresta Vigía Norte
    this._fillRect(64, 18, 67, 21, 5);   // Cruce Central de Rowan
    this._fillRect(62, 38, 66, 42, 5);   // Plaza Puesto Avanzado Sur
    for (let y = 15; y <= 24; y++) {
      for (let x = 90; x <= 101; x++) {
        if (Math.hypot(x - 95.5, y - 19.5) <= 4.6) this.grid[y][x] = 5;
      }
    }
    this._fillRect(103, 17, 107, 21, 5); // Plaza del Portal Este (centrada 3376, 624)
  }

  /**
   * Mundo 2: Pantano de Esporas Bioluminiscentes (`marsh_of_spores`, 114x54).
   * Arquitectura orgánica multi-isla en bucles reales con Atalayas de palafitos:
   * - Embarcadero Oeste y Poblado Velo Hongar conectado en anillo.
   * - Isla Druida Norte con doble puente (bucle al Núcleo de Raíces y Tótem) y Santuario Sur
   *   conectado en anillo entre Claro de Lira, Tejedora del Cieno y el poblado.
   * - Archipiélago Profundo (x=49..82): 4 puentes secundarios y lagunas orgánicas para recorrer
   *   las Atalayas en circuito completo hacia la Compuerta Exterior.
   * - Extremo Este (x=88..111): Santuario Inundado (Matriarca Esporífera) y Plaza del Portal.
   * @private
   */
  _generateMarshLayout() {
    // Capa 1: Acantilados perimetrales y canales de progresión (sellos intactos)
    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.cols; x++) {
        if (y <= 2 || x <= 1 || y >= 50 || x >= 111) {
          this.grid[y][x] = 2;
          continue;
        }
        if (x >= 39 && x <= 48 && y <= 11) {
          this.grid[y][x] = 2;
          continue;
        }
        if (x >= 88 && (y <= 11 || y >= 31)) {
          this.grid[y][x] = 2;
          continue;
        }

        const inWestCanal = x >= 14 && x <= 15;
        const inMidCanal = (x === 37 || x === 38) && y <= 29;
        const inEastCanal = x >= 45 && x <= 46; // Sella acceso N/S respecto a m2_east_gate
        const inNorthCanal = (y === 12 || y === 13) && x >= 15 && x <= 38;
        const inSouthCanal = (y === 27 || y === 28) && x >= 15 && x <= 46;
        const inEastCorridorWater = x >= 39 && x <= 44 && ((y >= 14 && y <= 18) || (y >= 21 && y <= 26));
        const inOuterNorthCanal = (y === 14 || y === 15) && x >= 47 && x <= 84;
        const inOuterSouthCanal = (y === 29 || y === 30) && x >= 47 && x <= 84;
        const inFrontierCanal = (x === 84 || x === 85); // Sella acceso al jefe este
        const decorPondA = Math.hypot(x - 7, y - 6) < 2.8;
        const decorPondSw = Math.hypot(x - 8, y - 38) < 6.0;
        const decorPondMidSw = Math.hypot(x - 30, y - 45) < 4.2;

        if (
          inWestCanal || inMidCanal || inEastCanal || inNorthCanal ||
          inSouthCanal || inEastCorridorWater || inOuterNorthCanal || inOuterSouthCanal ||
          inFrontierCanal || decorPondA || decorPondSw || decorPondMidSw
        ) {
          this.grid[y][x] = 3;
        }
        if (x >= 3 && x <= 12 && y >= 8 && y <= 15 && this.grid[y][x] === 3 && !decorPondA) {
          this.grid[y][x] = 0;
        }
        if (x <= 13 && y >= 26 && this.grid[y][x] === 0) this.grid[y][x] = 3;
        if (x >= 47 && x <= 51 && y >= 31 && this.grid[y][x] === 0) this.grid[y][x] = 3;
        if (x >= 47 && x <= 51 && y <= 13 && this.grid[y][x] === 0) this.grid[y][x] = 3;
      }
    }

    // Capa 2: Esculpido orgánico de ciénagas periféricas e isletas libres
    const onlyTurf = new Set([0]);
    this._carveOrganicBlob(52, 6, 3.0, 2.4, 3, 0.9, onlyTurf);
    this._carveOrganicBlob(79, 6, 3.2, 2.5, 3, 2.1, onlyTurf);
    this._carveOrganicBlob(53, 45, 3.5, 2.8, 3, 1.7, onlyTurf);
    this._carveOrganicBlob(78, 45, 3.6, 2.8, 3, 2.8, onlyTurf);
    this._carveOrganicBlob(20, 45, 3.2, 2.4, 3, 1.3, onlyTurf);
    this._carveOrganicBlob(40, 44, 3.0, 2.4, 3, 2.5, onlyTurf);
    this._carveOrganicBlob(106, 27, 2.5, 2.0, 3, 0.6, onlyTurf);
    // Afloramientos musgosos en esquinas exteriores
    this._carveOrganicBlob(3, 5, 1.6, 1.6, 2, 1.2, onlyTurf);
    this._carveOrganicBlob(81, 4, 2.2, 1.8, 2, 2.4, onlyTurf);
    this._carveOrganicBlob(80, 48, 2.4, 1.8, 2, 1.8, onlyTurf);

    // Capa 3: Red de senderos de barro en anillos y circuitos entre islas
    const protectedTerrain = new Set([2, 3, 5]);
    // Embarcadero Oeste -> Tarak -> Puente Oeste
    this._carvePathChain([[6, 19], [11, 18], [13, 19]], 1, 1, protectedTerrain, 0.4, 0.8);
    // Aldea Velo Hongar: anillo de 4 casas + Kael + Zeph + Esporas
    this._carvePathChain([[16, 19], [19, 15], [26, 16], [31, 16], [33, 19], [31, 23], [24, 24], [20, 22], [16, 19]], 1, 1, protectedTerrain, 0.5, 1.2);
    this._carveRoadSegment(17, 19, 46, 19, 1, 1, protectedTerrain, 0.25, 0.4);
    // Isla Druida Norte: bucle entre Pedestal (26,6), Mandoble (20,6) y Tótem (32,7)
    this._carvePathChain([[21, 10], [21, 7], [26, 7], [32, 7], [32, 10], [26, 10], [21, 10]], 1, 1, protectedTerrain, 0.4, 1.9);
    // Santuario Sur: bucle Lira (20,34) <-> Tótem B (29,34) <-> Tejedora (41,35) <-> retorno pueblo
    this._carvePathChain([[20, 29], [21, 35], [29, 35], [35, 34], [41, 35], [35, 38], [26, 36], [26, 29]], 1, 1, protectedTerrain, 0.6, 2.3);

    // Archipiélago Profundo (x=48..83): 3 ejes conectados con doble anillo Norte y Sur
    this._carvePathChain([[47, 19], [55, 21], [65, 20], [74, 18], [82, 19]], 1, 1, protectedTerrain, 0.8, 0.7);
    this._carvePathChain([[57, 17], [58, 10], [65, 8], [73, 10], [74, 17]], 1, 1, protectedTerrain, 0.65, 1.6);
    this._carvePathChain([[55, 22], [55, 37], [59, 39], [65, 40], [71, 39], [74, 34], [74, 21]], 1, 1, protectedTerrain, 0.65, 2.7);
    this._carvePathChain([[65, 9], [65, 40]], 1, 1, protectedTerrain, 0.3, 1.1);

    // Santuario Inundado Este: circuito en torno a Matriarca y Portal
    this._carvePathChain([[86, 19], [92, 16], [98, 15], [104, 18], [107, 19]], 1, 1, protectedTerrain, 0.4, 1.4);
    this._carvePathChain([[86, 20], [92, 24], [98, 25], [104, 21], [107, 19]], 1, 1, protectedTerrain, 0.4, 2.5);

    // Capa 4: Puentes de madera sobre canales principales y bucles secundarios (tile = 4)
    this._fillRect(13, 18, 16, 21, 4); // Puente Oeste principal
    this._fillRect(25, 11, 27, 14, 4); // Isla Norte O
    this._fillRect(31, 11, 32, 14, 4); // Isla Norte E (bucle druida)
    this._fillRect(20, 26, 21, 29, 4); // Atajo Lira Sur (bucle ciénaga)
    this._fillRect(25, 26, 27, 29, 4); // Puente Sur central
    this._fillRect(36, 19, 47, 20, 4); // Calzada Este principal (sobre compuerta)
    this._fillRect(58, 13, 59, 16, 4); // Archipiélago Norte-Oeste (libre de atalaya 54..56)
    this._fillRect(64, 13, 66, 16, 4); // Archipiélago Norte-Centro
    this._fillRect(73, 13, 75, 16, 4); // Archipiélago Norte-Este
    this._fillRect(54, 28, 56, 31, 4); // Archipiélago Sur-Oeste
    this._fillRect(64, 28, 66, 31, 4); // Archipiélago Sur-Centro
    this._fillRect(73, 28, 75, 31, 4); // Archipiélago Sur-Este
    this._fillRect(83, 19, 86, 20, 4); // Puente Frontera Este

    // Capa 5: Plazas de losas talladas simétricas (tile = 5)
    this._fillRect(4, 17, 8, 21, 5);    // Embarcadero Oeste (208, 624)
    this._fillRect(24, 17, 28, 21, 5);  // Plaza Poblado Velo Hongar
    this._fillRect(24, 5, 28, 9, 5);    // Isla Druida Norte (848, 240)
    this._fillRect(19, 33, 23, 37, 5);  // Claro de Lira Sur
    this._fillRect(39, 33, 43, 37, 5);  // Nido de la Tejedora
    this._fillRect(53, 15, 56, 18, 5);  // Terraza seca Atalaya Oeste (despeja canal)
    this._fillRect(63, 6, 67, 10, 5);   // Isla del Tótem Vigía Norte
    this._fillRect(63, 18, 67, 22, 5);  // Puesto Lacustre Central
    this._fillRect(63, 38, 67, 42, 5);  // Ciénaga Hundida Sur
    for (let y = 15; y <= 24; y++) {
      for (let x = 92; x <= 103; x++) {
        if (Math.hypot(x - 97.5, y - 19.5) <= 4.8) this.grid[y][x] = 5;
      }
    }
    this._fillRect(105, 17, 109, 21, 5); // Plaza del Portal Este (3440, 624)
  }

  /**
   * Mundo 3: Caldera de Ceniza (`ash_caldera`, 116x56).
   * Arquitectura volcánica extensa con fosos de magma, basaltos esculpidos y anillos de obsidiana:
   * - Mantiene selladas ash_shortcut_barrier (14,19), ash_north_pass_barrier (25,13),
   *   ash_secret_barrier (13,35), m3_east_gate (48,19) y m3_citadel_gate (87,19).
   * - Bucle Sur del Bastión Forjaceniza hacia Alcaide SE y Fragua de Borin mediante segundo puente en x=34..35.
   * - Foso de Escoria Este (x=50..83) transformado en cuadrícula en bucle con puentes de hierro laterales.
   * @private
   */
  _generateAshCalderaLayout() {
    // Capa 1: Mesetas volcánicas y fosos de magma estructurales (sellos intactos)
    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.cols; x++) {
        if (y <= 3 || x <= 1 || y >= 52 || x >= 113) {
          this.grid[y][x] = 2;
          continue;
        }
        if (x >= 46 && x <= 49 && y <= 11) {
          this.grid[y][x] = 2;
          continue;
        }
        if (x >= 90 && (y <= 11 || y >= 31)) {
          this.grid[y][x] = 2;
          continue;
        }

        const westMagma = x >= 14 && x <= 15 && y >= 4;
        const midMagma = x >= 39 && x <= 48 && y >= 12 && y <= 31;
        const eastSealMagma = x >= 47 && x <= 48 && y >= 32; // Sella paso sur bajo m3_east_gate
        const northLavaTrench = (y === 12 || y === 13) && x >= 15 && x <= 86;
        const southLavaTrench = (y === 28 || y === 29) && x >= 15 && x <= 86;
        const swCornerLava = (y === 30 || y === 31) && x <= 14;
        const northGeyserFlank = x >= 16 && x <= 38 && y >= 4 && y <= 6;
        const outerFrontierMagma = (x === 85 || x === 86); // Sella acceso al Gran Crisol
        const outerSwLava = x >= 49 && x <= 51 && y >= 32;

        if (
          westMagma || midMagma || eastSealMagma || northLavaTrench ||
          southLavaTrench || swCornerLava || northGeyserFlank || outerFrontierMagma || outerSwLava
        ) {
          this.grid[y][x] = 3;
        }
      }
    }

    // Capa 2: Terrazas de ceniza, riscos volcánicos y pozos de magma en franjas ociosas
    this._fillRect(17, 15, 38, 27, 0, new Set([3]));
    this._fillRect(39, 5, 45, 11, 0, new Set([2, 3]));
    this._fillRect(18, 32, 46, 41, 0, new Set([3]));
    this._fillRect(50, 14, 83, 27, 0, new Set([3]));
    this._fillRect(52, 5, 83, 11, 0, new Set([3]));
    this._fillRect(52, 32, 83, 49, 0, new Set([3]));
    this._fillRect(91, 13, 111, 29, 0, new Set([3]));

    const onlyAsh = new Set([0]);
    // Pozos de magma y mesetas basálticas en franjas sur/norte libres
    this._carveOrganicBlob(8, 25, 2.5, 2.2, 3, 1.2, onlyAsh);
    this._carveOrganicBlob(8, 46, 3.2, 2.6, 3, 2.1, onlyAsh);
    this._carveOrganicBlob(25, 46, 4.0, 2.8, 3, 0.7, onlyAsh);
    this._carveOrganicBlob(41, 46, 3.5, 2.8, 3, 1.8, onlyAsh);
    this._carveOrganicBlob(54, 46, 3.2, 2.6, 3, 2.4, onlyAsh);
    this._carveOrganicBlob(79, 46, 3.5, 2.8, 3, 1.4, onlyAsh);
    this._carveOrganicBlob(54, 6, 2.6, 1.8, 3, 0.9, onlyAsh);
    this._carveOrganicBlob(80, 6, 2.8, 1.8, 3, 2.7, onlyAsh);
    this._carveOrganicBlob(108, 27, 2.4, 2.0, 2, 1.5, onlyAsh);
    this._carveOrganicBlob(4, 46, 2.2, 3.0, 2, 2.0, onlyAsh);

    // Capa 3: Red de calzadas de obsidiana en circuitos e interconexiones
    const protectedTerrain = new Set([2, 3, 5]);
    // Sector Oeste: Acantilado -> Desvío Norte -> Yunque NE (respetando barrera norte en x=25..26)
    this._carvePathChain([[6, 19], [10, 14], [11, 9], [13, 9]], 1, 1, protectedTerrain, 0.4, 0.8);
    this._carvePathChain([[17, 9], [25, 9], [36, 9]], 1, 1, protectedTerrain, 0.45, 1.6);
    this._carvePathChain([[10, 19], [13, 19]], 1, 1, protectedTerrain, 0.1, 0.3);
    // Bastión Forjaceniza: anillo alrededor de las 4 herrerías y casas + unión hacia Fragua Sur y Alcaide SE
    this._carvePathChain([[17, 19], [20, 15], [27, 15], [32, 16], [35, 19], [31, 23], [24, 24], [20, 22], [17, 19]], 1, 1, protectedTerrain, 0.4, 1.1);
    this._carveRoadSegment(17, 19, 38, 19, 1, 1, protectedTerrain, 0.2, 0.5);
    this._carvePathChain([[25, 22], [25, 26]], 1, 1, protectedTerrain, 0.15, 0.9);
    this._carvePathChain([[34, 22], [35, 26]], 1, 1, protectedTerrain, 0.15, 1.7); // Bucle hacia puente sur-este
    // Zona Sur de Borin + Alcaide SE + Cámara Secreta SO
    this._carvePathChain([[8, 36], [11, 36]], 1, 1, protectedTerrain, 0.1, 0.2);
    this._carvePathChain([[17, 36], [24, 36], [33, 35], [41, 36], [36, 39], [25, 38], [25, 31]], 1, 1, protectedTerrain, 0.55, 2.1);
    this._carveRoadSegment(35, 31, 39, 35, 1, 1, protectedTerrain, 0.35, 1.4);

    // Foso de Escoria Este (x=50..84): anillos Norte y Sur con rutas diagonales orgánicas
    this._carvePathChain([[51, 19], [58, 21], [67, 20], [76, 18], [83, 19]], 1, 1, protectedTerrain, 0.85, 0.6);
    this._carvePathChain([[59, 17], [59, 10], [67, 8], [75, 10], [76, 17]], 1, 1, protectedTerrain, 0.55, 1.5);
    this._carvePathChain([[57, 22], [57, 37], [60, 40], [67, 41], [73, 39], [76, 35], [76, 21]], 1, 1, protectedTerrain, 0.6, 2.3);
    this._carvePathChain([[67, 10], [67, 41]], 1, 1, protectedTerrain, 0.25, 1.2);

    // Gran Crisol Este: anillo alrededor de la arena del Coloso
    this._carvePathChain([[91, 19], [94, 16], [100, 15], [105, 17], [108, 19]], 1, 1, protectedTerrain, 0.35, 1.7);
    this._carvePathChain([[91, 20], [94, 24], [100, 25], [105, 22], [108, 19]], 1, 1, protectedTerrain, 0.35, 2.8);

    // Capa 4: Puentes de hierro forjado sobre magma (tile = 4)
    this._fillRect(13, 8, 16, 10, 4);    // Desvío Norte
    this._fillRect(36, 8, 40, 10, 4);    // Hacia Yunque NE
    this._fillRect(13, 19, 16, 20, 4);   // Atajo Central (ash_shortcut_barrier)
    this._fillRect(25, 12, 26, 15, 4);   // Norte -> Bastión (ash_north_pass_barrier)
    this._fillRect(25, 27, 26, 30, 4);   // Bastión -> Fragua Sur
    this._fillRect(34, 27, 35, 30, 4);   // Puente Sur-Este -> Alcaide SE (crea bucle sur completo)
    this._fillRect(12, 35, 16, 36, 4);   // Cámara Secreta SO (ash_secret_barrier)
    this._fillRect(38, 19, 50, 20, 4);   // Puente Estrecho -> Escoria (m3_east_gate)
    this._fillRect(58, 11, 59, 15, 4);   // Escoria -> Bastión Norte O (despeja Atalaya en 56,15)
    this._fillRect(66, 11, 68, 15, 4);   // Escoria -> Bastión Norte Centro
    this._fillRect(75, 11, 76, 15, 4);   // Escoria -> Bastión Norte E
    this._fillRect(56, 27, 57, 32, 4);   // Escoria -> Bóveda Sur O
    this._fillRect(66, 27, 68, 32, 4);   // Escoria -> Bóveda Sur Centro
    this._fillRect(75, 27, 76, 32, 4);   // Escoria -> Bóveda Sur E
    this._fillRect(83, 19, 91, 20, 4);   // Viaducto del Crisol (m3_citadel_gate)

    // Capa 5: Plazas de piedra forjada simétricas (tile = 5)
    this._fillRect(4, 17, 8, 21, 5);     // Acantilado Oeste
    this._fillRect(24, 17, 28, 21, 5);   // Plaza Bastión Forjaceniza
    this._fillRect(41, 6, 45, 10, 5);    // Yunque NE
    this._fillRect(23, 34, 27, 38, 5);   // Fragua Sur Borin
    this._fillRect(5, 34, 9, 38, 5);     // Cámara Secreta SO
    this._fillRect(39, 34, 44, 39, 5);   // Cámara del Alcaide SE
    this._fillRect(55, 15, 57, 17, 5);   // Plazoleta Atalaya Oeste Escoria
    this._fillRect(65, 6, 69, 10, 5);    // Bastión Norte de Escoria
    this._fillRect(65, 18, 69, 22, 5);   // Fundición Avanzada Central
    this._fillRect(65, 39, 69, 43, 5);   // Bóveda de Ceniza Sur
    for (let y = 15; y <= 24; y++) {
      for (let x = 94; x <= 105; x++) {
        if (Math.hypot(x - 99.5, y - 19.5) <= 4.8) this.grid[y][x] = 5;
      }
    }
    this._fillRect(107, 17, 111, 21, 5); // Plaza Portal Este (3504, 624)
  }

  /**
   * Mundo 4: Ciudadela Astral (`astral_citadel`, 120x56).
   * Archipiélago flotante de cuarzo sobre el vacío cósmico con siluetas biseladas,
   * paseos perimetrales y anillo oriental de 4 pasarelas cristalinas:
   * - Respeta los 4 sellos obligatorios: m4_north_bridge_vines (26,12), m4_south_bridge_barrier (26,30),
   *   m4_zenith_gate (48,21) y m4_citadel_gate (90,21).
   * - Conecta casas, obeliscos, santuarios y atalayas en circuitos continuos sin depender de una sola línea recta.
   * @private
   */
  _generateAstralCitadelLayout() {
    // Capa 1: Vacío estelar base (tile = 3) y siluetas biseladas de las 9 plataformas de cuarzo
    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.cols; x++) {
        this.grid[y][x] = 3;

        // P1: Terraza de Llegada Oeste (esquinas redondeadas hacia vacío)
        if (x >= 3 && x <= 12 && y >= 17 && y <= 25 && !(x === 3 && (y === 17 || y === 25))) {
          this.grid[y][x] = 0;
        }
        // P2: Enclave del Prisma (Ciudad Astral) con esquinas exteriores biseladas
        if (x >= 17 && x <= 37 && y >= 13 && y <= 29) {
          const inBisel = (x <= 18 && (y === 13 || y === 29)) || (x >= 36 && (y === 13 || y === 29));
          if (!inBisel) this.grid[y][x] = 0;
        }
        // P3: Observatorio Norte
        if (x >= 19 && x <= 36 && y >= 4 && y <= 11) {
          this.grid[y][x] = y <= 4 ? 2 : 0;
        }
        // P4: Galería Sur
        if (x >= 18 && x <= 35 && y >= 32 && y <= 42 && !(x === 18 && y >= 41)) {
          this.grid[y][x] = 0;
        }
        // P5: Atrio Disperso del Segador (SE)
        if (x >= 38 && x <= 47 && y >= 32 && y <= 41 && !(x === 47 && (y === 32 || y === 41))) {
          this.grid[y][x] = 0;
        }
        // P6: Concourse del Prisma Oriental
        if (x >= 49 && x <= 84 && y >= 15 && y <= 28) {
          const notchVoid = (x >= 49 && x <= 51 && y >= 25) || (x >= 82 && y >= 26) || (x >= 81 && y <= 16);
          if (!notchVoid) this.grid[y][x] = y <= 15 ? 2 : 0;
        }
        // P7: Aguja Astral Norte
        if (x >= 57 && x <= 78 && y >= 4 && y <= 12) {
          this.grid[y][x] = y <= 4 ? 2 : 0;
        }
        // P8: Nave Estelar Sur (silueta acotada sin franja inferior ociosa)
        if (x >= 54 && x <= 81 && y >= 33 && y <= 48) {
          const notchVoid = (x <= 56 && y >= 45) || (x >= 79 && y >= 45);
          if (!notchVoid) this.grid[y][x] = 0;
        }
        // P9: Gran Plaza del Cenit Este (octagonal suave)
        if (x >= 93 && x <= 116 && y >= 12 && y <= 31) {
          const cornerCut = (x >= 113 && (y <= 14 || y >= 28)) || (x <= 95 && y >= 29);
          if (!cornerCut) this.grid[y][x] = y <= 12 ? 2 : 0;
        }
      }
    }

    // Estanques etéreos decorativos en áreas ociosas de P6/P8
    const onlyQuartz = new Set([0]);
    this._carveOrganicBlob(52, 24, 1.8, 1.5, 3, 1.3, onlyQuartz);
    this._carveOrganicBlob(80, 24, 1.9, 1.6, 3, 2.2, onlyQuartz);
    this._carveOrganicBlob(58, 46, 1.7, 1.3, 3, 0.8, onlyQuartz);
    this._carveOrganicBlob(76, 46, 1.7, 1.3, 3, 1.9, onlyQuartz);

    // Capa 3: Calzadas ceremoniales de cuarzo en anillos y circuitos
    const protectedTerrain = new Set([2, 3, 5]);
    // P1 & P2 Enclave del Prisma: anillo alrededor de las 4 casas + estatuas + obelisco + ejes N/S/E
    this._carvePathChain([[6, 21], [12, 21]], 1, 1, protectedTerrain, 0.1, 0.2);
    this._carvePathChain([[18, 21], [21, 17], [27, 16], [32, 17], [35, 21], [31, 25], [27, 26], [21, 26], [18, 21]], 1, 1, protectedTerrain, 0.4, 1.0);
    this._carveRoadSegment(18, 21, 36, 21, 1, 1, protectedTerrain, 0.2, 0.5);
    this._carveRoadSegment(27, 15, 27, 28, 1, 1, protectedTerrain, 0.15, 1.3);
    // P3 Observatorio Norte
    this._carvePathChain([[21, 8], [24, 7], [28, 7], [33, 7], [27, 10]], 1, 1, protectedTerrain, 0.35, 1.8);
    // P4 & P5 Galería Sur -> Atrio del Segador
    this._carvePathChain([[20, 36], [26, 36], [33, 36], [42, 37], [32, 39], [23, 39], [20, 36]], 1, 1, protectedTerrain, 0.45, 2.1);

    // P6/P7/P8 Anillo Oriental de las Agujas Estelares (circuito 360° por 4 pasarelas secundarias)
    this._carvePathChain([[50, 21], [59, 20], [67, 21], [75, 22], [83, 21]], 1, 1, protectedTerrain, 0.7, 0.7);
    this._carvePathChain([[59, 17], [59, 9], [67, 8], [74, 9], [74, 17]], 1, 1, protectedTerrain, 0.5, 1.5);
    this._carvePathChain([[59, 22], [59, 36], [61, 40], [67, 41], [73, 40], [74, 36], [74, 22]], 1, 1, protectedTerrain, 0.55, 2.4);
    this._carvePathChain([[67, 8], [67, 41]], 1, 1, protectedTerrain, 0.2, 1.2);

    // P9 Gran Plaza del Cenit Este: paseo circular alrededor de Arconte y Obelisco
    this._carvePathChain([[94, 21], [98, 16], [105, 15], [109, 18], [111, 21]], 1, 1, protectedTerrain, 0.35, 1.6);
    this._carvePathChain([[94, 22], [98, 26], [105, 26], [109, 23], [111, 21]], 1, 1, protectedTerrain, 0.35, 2.7);

    // Capa 4: Pasarelas de cristal rúnico sobre el éter (tile = 4)
    this._fillRect(12, 21, 17, 22, 4); // P1 -> Enclave del Prisma
    this._fillRect(26, 11, 28, 14, 4); // Ciudad -> Observatorio Norte (m4_north_bridge_vines)
    this._fillRect(26, 28, 28, 32, 4); // Ciudad -> Galería Sur (m4_south_bridge_barrier)
    this._fillRect(35, 36, 38, 37, 4); // Galería -> Atrio Segador SE
    this._fillRect(37, 21, 49, 22, 4); // Pasarela del Vacío -> Concourse (m4_zenith_gate)
    this._fillRect(58, 12, 59, 15, 4); // Concourse -> Aguja Norte (ala oeste)
    this._fillRect(66, 12, 68, 15, 4); // Concourse -> Aguja Norte (centro)
    this._fillRect(74, 12, 75, 15, 4); // Concourse -> Aguja Norte (ala este)
    this._fillRect(58, 28, 59, 33, 4); // Concourse -> Nave Sur (ala oeste)
    this._fillRect(66, 28, 68, 33, 4); // Concourse -> Nave Sur (centro)
    this._fillRect(74, 28, 75, 33, 4); // Concourse -> Nave Sur (ala este)
    this._fillRect(84, 21, 93, 22, 4); // Pasarela Estelar -> Cenit (m4_citadel_gate)

    // Capa 5: Plazas de cuarzo celestial simétricas (tile = 5)
    this._fillRect(4, 19, 8, 23, 5);     // Terraza Oeste (208, 688)
    this._fillRect(25, 19, 29, 23, 5);   // Plaza Enclave del Prisma
    this._fillRect(25, 5, 29, 9, 5);     // Observatorio Norte (880, 240)
    this._fillRect(24, 34, 28, 38, 5);   // Galería Sur
    this._fillRect(40, 34, 45, 39, 5);   // Atrio del Segador SE
    this._fillRect(55, 17, 57, 19, 5);   // Plazoleta Atalaya Oeste Concourse
    this._fillRect(65, 6, 69, 10, 5);    // Aguja Astral Norte
    this._fillRect(65, 19, 69, 23, 5);   // Concourse Oriental
    this._fillRect(65, 39, 69, 43, 5);   // Nave Estelar Sur
    for (let y = 16; y <= 26; y++) {
      for (let x = 98; x <= 108; x++) {
        if (Math.hypot(x - 103, y - 21) <= 4.9) this.grid[y][x] = 5;
      }
    }
    this._fillRect(110, 19, 114, 23, 5); // Plaza Portal de Unificación (3600, 688)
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

    // Pasada 3: Acantilados de Gabinete (incluyendo fila superior inmediata por voladizo de pared)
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

    // Pasada 4: Bordes sutiles de relieve en terrazas transitables con elevación >= 2
    if (this.elevationGrid) {
      for (let y = startRow; y < endRow; y++) {
        const py = y * ts - originY;
        for (let x = startCol; x < endCol; x++) {
          const tileId = this.grid[y][x];
          if (tileId === 2 || tileId === 3) continue;
          const elev = this.getElevation(x, y);
          if (elev < 2) continue;
          const px = x * ts - originX;
          if (this.getElevation(x, y - 1) < elev) {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
            ctx.fillRect(px, py, ts, 2);
          }
          if (this.getElevation(x - 1, y) < elev) {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.11)';
            ctx.fillRect(px, py, 2, ts);
          }
          if (this.getElevation(x, y + 1) < elev) {
            ctx.fillStyle = 'rgba(11, 16, 29, 0.28)';
            ctx.fillRect(px, py + ts - 3, ts, 3);
          }
        }
      }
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

    // 3. Baranda Sur continua (solo en la fila inferior del puente)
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

    // Variante alterna con sutil acento dorado rúnico o musgo en junta
    if ((x + y) % 4 === 0) {
      ctx.fillStyle = pal.plazaGold;
      ctx.fillRect(px + half - 1, py + half - 1, 3, 3);
      ctx.fillStyle = pal.plazaTrim;
      ctx.fillRect(px + half, py + half, 1, 1);
    } else if (x !== 0) {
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
