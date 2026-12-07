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

    this.build(resourceManager);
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
    } else {
      this._generateDefaultClearingLayout();
    }
  }

  /**
   * Diseña el nivel inicial ("cave_exit_intro", 112x52) como mundo extenso multi-rama con Atalayas:
   * - NO: Acantilado norte, boca de cueva y patio empedrado inicial.
   * - SO: Ruina anfiteatro simétrica (Núcleo de Fuego centrado) cerrada por riscos sur.
   * - Centro: Río sereno, puente quemable, Aldea del Alba (4 edificios únicos) y Atalaya de Vigía.
   * - Rama Norte Dispersa: Claro de Valerio y Santuario del Roble Antiguo (Subjefe Ciervo Acorazado).
   * - Valle Este de las Atalayas (x=52..82): Camino sinuoso, Cresta Vigía Norte (Brasero de Frontera + Atalaya),
   *   Arboleda Hundida Sur (Puesto Avanzado + Atalaya Sur), Viaducto Estrecho sobre segundo río y Compuerta Final.
   * - Extremo Este (x=88..109): Gran Santuario de la Zarza (Guardián Zarza) y Plaza del Portal al Pantano.
   * @private
   */
  _generateCaveExitLayout() {
    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.cols; x++) {
        // 1. Caminos de tierra batida (sector oeste preservado + nuevo Valle Este)
        if (y >= 6 && y <= 8 && x >= 11 && x <= 14) this.grid[y][x] = 1;
        if (x >= 13 && x <= 15 && y >= 8 && y <= 24) this.grid[y][x] = 1;
        if (y >= 17 && y <= 19 && x >= 14 && x <= 38) this.grid[y][x] = 1;
        if (y >= 19 && y <= 20 && x >= 38 && x <= 104) this.grid[y][x] = 1;
        // Rama norte hacia Valerio (x=31..38) y santuario del Ciervo Acorazado (x=38..48)
        if (x >= 34 && x <= 36 && y >= 8 && y <= 17) this.grid[y][x] = 1;
        if (y >= 7 && y <= 10 && x >= 30 && x <= 46) this.grid[y][x] = 1;
        // Nuevos senderos del Valle de las Atalayas (Cresta Vigía Norte y Arboleda Sur)
        if (x >= 63 && x <= 65 && y >= 10 && y <= 41) this.grid[y][x] = 1;
        if (y >= 9 && y <= 11 && x >= 58 && x <= 74) this.grid[y][x] = 1;
        if (y >= 39 && y <= 41 && x >= 56 && x <= 74) this.grid[y][x] = 1;

        // 2. Plazas de losas talladas simétricas (tile = 5)
        // Patio exterior de la cueva (NO)
        if (x >= 5 && x <= 10 && y >= 5 && y <= 9) this.grid[y][x] = 5;
        // Ruina SO simétrica (x=11..17, y=24..30 -> centro exacto 464, 880)
        if (x >= 11 && x <= 17 && y >= 24 && y <= 30) this.grid[y][x] = 5;
        // Memorial de la espada al cruzar el puente
        if (x >= 28 && x <= 30 && y >= 15 && y <= 17) this.grid[y][x] = 5;
        // Plaza Mayor de Aldea del Alba (centro x=36, y=19 -> 5x5)
        if (x >= 34 && x <= 38 && y >= 17 && y <= 21) this.grid[y][x] = 5;
        // Santuario Norte del Ciervo Acorazado (x=43..48, y=5..11)
        if (x >= 43 && x <= 48 && y >= 5 && y <= 11) this.grid[y][x] = 5;
        // Mirador de Atalaya Oeste (x=29..33, y=24..28)
        if (x >= 29 && x <= 33 && y >= 24 && y <= 28) this.grid[y][x] = 5;
        // Cresta Vigía Norte (Brasero de Frontera + Atalaya Norte)
        if (x >= 62 && x <= 66 && y >= 7 && y <= 11) this.grid[y][x] = 5;
        // Plaza del Puesto Avanzado Sur (Valle Este)
        if (x >= 62 && x <= 66 && y >= 38 && y <= 42) this.grid[y][x] = 5;
        // Gran Santuario del Guardián Zarza (x=92..99, y=16..23 -> centro ~3056, 640)
        if (Math.hypot(x - 95.5, y - 19.5) <= 4.6) this.grid[y][x] = 5;
        // Plaza del Portal Este simétrica (x=103..107, y=17..21 -> centro exacto 3376, 624)
        if (x >= 103 && x <= 107 && y >= 17 && y <= 21) this.grid[y][x] = 5;

        // 3. Mesetas y acantilados framing bordes exteriores y gargantas selladas (tile = 2)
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
        // Cierre sur bajo Aldea del Alba hasta la garganta (evita bordes vacíos en y=32..47 oeste)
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
        // Esquinas interiores del Valle Este y muralla de la Compuerta de Frontera (x=85..86 salvo y=19..20)
        if (x >= 77 && x <= 80 && y >= 32) {
          this.grid[y][x] = 2;
        }
        if ((x === 85 || x === 86) && (y <= 18 || y >= 21)) {
          this.grid[y][x] = 2;
        }
        if (x >= 87 && (y <= 12 || y >= 29)) {
          this.grid[y][x] = 2;
        }

        // 4. Río cristalino Oeste (col ~24) + Río del Vigía Este (col ~81)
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

        // 5. Puentes de madera / viaductos de piedra sobre ambos ríos (tile = 4)
        if (y >= 17 && y <= 19 && x >= 22 && x <= 26) {
          this.grid[y][x] = 4;
        }
        if (y >= 19 && y <= 20 && x >= 79 && x <= 84) {
          this.grid[y][x] = 4;
        }
      }
    }
  }

  /**
   * Mundo 2: Pantano de Esporas Bioluminiscentes (`marsh_of_spores`, 114x54).
   * Arquitectura extensa multi-isla con Atalayas de palafitos:
   * - Embarcadero Oeste con portal centrado (x=4..8, y=17..21) y estanque anti-agua (col 7, row 6).
   * - Poblado Velo Hongar central sobre palafitos + Atalaya Oeste.
   * - Isla Druida Norte (Núcleo de Raíces centrado) y Santuario Sur (Lira + Tejedora del Cieno).
   * - Archipiélago Este (x=50..82): Puesto Lacustre, Isla del Tótem Norte (+ Atalaya), Ciénaga Hundida Sur (+ Atalaya)
   *   y Pasarela del Canal Exterior (x=83..88) sellada por Compuerta Exterior.
   * - Extremo Este (x=90..111): Santuario Inundado (Matriarca Esporífera) y Plaza del Portal a Caldera.
   * @private
   */
  _generateMarshLayout() {
    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.cols; x++) {
        // 1. Acantilados musgosos en bordes exteriores y marcos internos no jugables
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

        // 2. Canales navegables con puentes, estanque de seguridad (col 7, row 6) y lagunas
        const inWestCanal = x >= 14 && x <= 15;
        const inMidCanal = (x === 37 || x === 38) && y <= 29;
        const inEastCanal = x >= 45 && x <= 46; // Sella completamente paso N/S respecto a m2_east_gate
        const inNorthCanal = (y === 12 || y === 13) && x >= 15 && x <= 38;
        const inSouthCanal = (y === 27 || y === 28) && x >= 15 && x <= 46;
        const inEastCorridorWater = x >= 39 && x <= 44 && ((y >= 14 && y <= 18) || (y >= 21 && y <= 26));
        const inOuterNorthCanal = (y === 14 || y === 15) && x >= 47 && x <= 84;
        const inOuterSouthCanal = (y === 29 || y === 30) && x >= 47 && x <= 84;
        const inFrontierCanal = (x === 84 || x === 85); // Sella completamente el acceso al jefe este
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

        // 3. Senderos de barro y áreas transitables
        if (y >= 18 && y <= 21 && x >= 4 && x <= 16) this.grid[y][x] = 1;
        if (y >= 19 && y <= 20 && x >= 17 && x <= 36) this.grid[y][x] = 1;
        if (x >= 25 && x <= 27 && y >= 7 && y <= 37) this.grid[y][x] = 1;
        if (y >= 34 && y <= 36 && x >= 25 && x <= 42) this.grid[y][x] = 1;
        // Calzada Este principal cruzando ambos canales (x=39..106)
        if (y >= 19 && y <= 20 && x >= 39 && x <= 106) this.grid[y][x] = 1;
        // Ramal N-S del Archipiélago Profundo (x=64..66, y=7..42)
        if (x >= 64 && x <= 66 && y >= 7 && y <= 42) this.grid[y][x] = 1;
        if (y >= 8 && y <= 10 && x >= 58 && x <= 74) this.grid[y][x] = 1;
        if (y >= 39 && y <= 41 && x >= 56 && x <= 76) this.grid[y][x] = 1;

        // Enmarcar lagunas exteriores oeste/sur para evitar praderas vacías
        if (x <= 13 && y >= 26 && this.grid[y][x] === 0) this.grid[y][x] = 3;
        if (x >= 47 && x <= 51 && y >= 31 && this.grid[y][x] === 0) this.grid[y][x] = 3;
        if (x >= 47 && x <= 51 && y <= 13 && this.grid[y][x] === 0) this.grid[y][x] = 3;

        // Plazas de piedra antigua simétricas (tile = 5)
        // Embarcadero Oeste (x=4..8, y=17..21 -> centro exacto 208, 624)
        if (x >= 4 && x <= 8 && y >= 17 && y <= 21) this.grid[y][x] = 5;
        // Plaza Poblado Velo Hongar (x=24..28, y=17..21)
        if (x >= 24 && x <= 28 && y >= 17 && y <= 21) this.grid[y][x] = 5;
        // Isla Norte (x=24..28, y=5..9 -> centro exacto 848, 240)
        if (x >= 24 && x <= 28 && y >= 5 && y <= 9) this.grid[y][x] = 5;
        // Claro de Lira Sur (x=19..23, y=33..37)
        if (x >= 19 && x <= 23 && y >= 33 && y <= 37) this.grid[y][x] = 5;
        // Nido Sur de la Tejedora (x=39..43, y=33..37)
        if (x >= 39 && x <= 43 && y >= 33 && y <= 37) this.grid[y][x] = 5;
        // Isla del Tótem Vigía Norte (x=63..67, y=6..10)
        if (x >= 63 && x <= 67 && y >= 6 && y <= 10) this.grid[y][x] = 5;
        // Puesto Lacustre Central del Archipiélago (x=63..67, y=18..22)
        if (x >= 63 && x <= 67 && y >= 18 && y <= 22) this.grid[y][x] = 5;
        // Ciénaga Hundida Sur (x=63..67, y=38..42)
        if (x >= 63 && x <= 67 && y >= 38 && y <= 42) this.grid[y][x] = 5;
        // Arena Santuario Inundado (x=94..101, y=16..23 -> centro ~3120, 624)
        if (Math.hypot(x - 97.5, y - 19.5) <= 4.8) this.grid[y][x] = 5;
        // Plaza del Portal Este (x=105..109, y=17..21 -> centro exacto 3440, 624)
        if (x >= 105 && x <= 109 && y >= 17 && y <= 21) this.grid[y][x] = 5;

        // 4. Puentes de madera sobre canales (tile = 4)
        if (x >= 13 && x <= 16 && y >= 18 && y <= 21) this.grid[y][x] = 4;
        if (x >= 25 && x <= 27 && y >= 11 && y <= 14) this.grid[y][x] = 4;
        if (x >= 25 && x <= 27 && y >= 26 && y <= 29) this.grid[y][x] = 4;
        if (x >= 36 && x <= 47 && y >= 19 && y <= 20) this.grid[y][x] = 4;
        if (x >= 64 && x <= 66 && y >= 13 && y <= 16) this.grid[y][x] = 4;
        if (x >= 64 && x <= 66 && y >= 28 && y <= 31) this.grid[y][x] = 4;
        if (x >= 83 && x <= 86 && y >= 19 && y <= 20) this.grid[y][x] = 4;
      }
    }
  }

  /**
   * Mundo 3: Caldera de Ceniza (`ash_caldera`, 116x56).
   * Arquitectura volcánica extensa con fosos de magma reales y Atalayas de escoria:
   * - Sector Oeste preservado: Acantilado Oeste, Cañón Norte hacia Embestida, Bastión Forjaceniza,
   *   Fragua Sur + Cámara Secreta SO + Alcaide SE.
   * - Foso de las Torres de Escoria (x=50..85): Bastión Norte de Forja (Pilar de Frontera + Atalaya),
   *   Fundición Avanzada Central y Bóveda de Ceniza Sur (+ Atalaya Sur), sellado por puente estrecho en x=84..89.
   * - Extremo Este (x=91..113): Gran Crisol (Coloso de la Fragua) y Plaza del Portal Astral.
   * @private
   */
  _generateAshCalderaLayout() {
    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.cols; x++) {
        // 1. Mesetas volcánicas perimetrales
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

        // 2. Fosos y ríos de magma incandescente (tile = 3)
        const westMagma = x >= 14 && x <= 15 && y >= 4;
        const midMagma = x >= 39 && x <= 48 && y >= 12 && y <= 31;
        const eastSealMagma = x >= 47 && x <= 48 && y >= 32; // Sella paso sur bajo m3_east_gate
        const northLavaTrench = (y === 12 || y === 13) && x >= 15 && x <= 86;
        const southLavaTrench = (y === 28 || y === 29) && x >= 15 && x <= 86;
        const swCornerLava = (y === 30 || y === 31) && x <= 14;
        const northGeyserFlank = x >= 16 && x <= 38 && y >= 4 && y <= 6;
        const outerFrontierMagma = (x === 85 || x === 86); // Sella completamente el acceso al Gran Crisol
        const outerSwLava = x >= 49 && x <= 51 && y >= 32;

        if (
          westMagma || midMagma || eastSealMagma || northLavaTrench ||
          southLavaTrench || swCornerLava || northGeyserFlank || outerFrontierMagma || outerSwLava
        ) {
          this.grid[y][x] = 3;
        }

        // 3. Calzadas de obsidiana y terrazas transitables (tile = 1 / 0)
        if (x >= 5 && x <= 13 && y >= 8 && y <= 22) this.grid[y][x] = 1;
        if (y >= 8 && y <= 10 && x >= 11 && x <= 44) this.grid[y][x] = 1;
        if (y >= 19 && y <= 20 && x >= 5 && x <= 38 && (x < 14 || x > 15)) this.grid[y][x] = 1;
        if (x >= 25 && x <= 26 && y >= 14 && y <= 37) this.grid[y][x] = 1;
        if (y >= 35 && y <= 37 && x >= 6 && x <= 43) this.grid[y][x] = 1;
        // Calzada Este principal cruzando ambas trincheras (x=47..109)
        if (y >= 19 && y <= 20 && x >= 47 && x <= 109) this.grid[y][x] = 1;
        // Ramal N-S del Foso de Escoria (x=66..68, y=7..43)
        if (x >= 66 && x <= 68 && y >= 7 && y <= 43) this.grid[y][x] = 1;
        if (y >= 8 && y <= 10 && x >= 58 && x <= 76) this.grid[y][x] = 1;
        if (y >= 40 && y <= 42 && x >= 56 && x <= 78) this.grid[y][x] = 1;

        // Terrazas limpias de obsidiana
        if (x >= 17 && x <= 38 && y >= 15 && y <= 27 && this.grid[y][x] === 3) this.grid[y][x] = 0;
        if (x >= 39 && x <= 45 && y >= 5 && y <= 11) this.grid[y][x] = 0;
        if (x >= 18 && x <= 46 && y >= 32 && y <= 41) this.grid[y][x] = 0;
        if (x >= 50 && x <= 83 && y >= 14 && y <= 27 && this.grid[y][x] === 3) this.grid[y][x] = 0;
        if (x >= 52 && x <= 83 && y >= 5 && y <= 11 && this.grid[y][x] === 3) this.grid[y][x] = 0;
        if (x >= 52 && x <= 83 && y >= 32 && y <= 49 && this.grid[y][x] === 3) this.grid[y][x] = 0;
        if (x >= 91 && x <= 111 && y >= 13 && y <= 29) this.grid[y][x] = 0;

        // Plazas de piedra forjada simétricas (tile = 5)
        // Acantilado Oeste (x=4..8, y=17..21 -> centro exacto 208, 624)
        if (x >= 4 && x <= 8 && y >= 17 && y <= 21) this.grid[y][x] = 5;
        // Plaza Bastión Forjaceniza
        if (x >= 24 && x <= 28 && y >= 17 && y <= 21) this.grid[y][x] = 5;
        // Yunque NE (x=41..45, y=6..10 -> centro exacto 1392, 272)
        if (x >= 41 && x <= 45 && y >= 6 && y <= 10) this.grid[y][x] = 5;
        // Fragua Sur Borin
        if (x >= 23 && x <= 27 && y >= 34 && y <= 38) this.grid[y][x] = 5;
        // Cámara Secreta SO (x=5..9, y=34..38 -> centro exacto 240, 1168)
        if (x >= 5 && x <= 9 && y >= 34 && y <= 38) this.grid[y][x] = 5;
        // Cámara del Alcaide SE (x=39..44, y=34..39)
        if (x >= 39 && x <= 44 && y >= 34 && y <= 39) this.grid[y][x] = 5;
        // Bastión Norte de Escoria (x=65..69, y=6..10)
        if (x >= 65 && x <= 69 && y >= 6 && y <= 10) this.grid[y][x] = 5;
        // Fundición Avanzada Central (x=65..69, y=18..22)
        if (x >= 65 && x <= 69 && y >= 18 && y <= 22) this.grid[y][x] = 5;
        // Bóveda de Ceniza Sur (x=65..69, y=39..43)
        if (x >= 65 && x <= 69 && y >= 39 && y <= 43) this.grid[y][x] = 5;
        // Gran Crisol Este (arena Coloso: x=96..103, y=16..23 -> centro ~3184, 624)
        if (Math.hypot(x - 99.5, y - 19.5) <= 4.8) this.grid[y][x] = 5;
        // Plaza Portal Este (x=107..111, y=17..21 -> centro exacto 3504, 624)
        if (x >= 107 && x <= 111 && y >= 17 && y <= 21) this.grid[y][x] = 5;

        // 4. Puentes de hierro forjado sobre magma (tile = 4)
        if (x >= 13 && x <= 16 && y >= 8 && y <= 10) this.grid[y][x] = 4;    // Desvío Norte
        if (x >= 36 && x <= 40 && y >= 8 && y <= 10) this.grid[y][x] = 4;    // Hacia Yunque NE
        if (x >= 13 && x <= 16 && y >= 19 && y <= 20) this.grid[y][x] = 4;   // Atajo Central
        if (x >= 25 && x <= 26 && y >= 12 && y <= 15) this.grid[y][x] = 4;   // Norte -> Bastión
        if (x >= 25 && x <= 26 && y >= 27 && y <= 30) this.grid[y][x] = 4;   // Bastión -> Fragua Sur
        if (x >= 12 && x <= 16 && y >= 35 && y <= 36) this.grid[y][x] = 4;   // Cámara Secreta SO
        if (x >= 38 && x <= 50 && y >= 19 && y <= 20) this.grid[y][x] = 4;   // Puente Estrecho -> Escoria
        if (x >= 66 && x <= 68 && y >= 11 && y <= 15) this.grid[y][x] = 4;   // Escoria -> Bastión Norte
        if (x >= 66 && x <= 68 && y >= 27 && y <= 32) this.grid[y][x] = 4;   // Escoria -> Bóveda Sur
        if (x >= 83 && x <= 91 && y >= 19 && y <= 20) this.grid[y][x] = 4;   // Viaducto del Crisol
      }
    }
  }

  /**
   * Mundo 4: Ciudadela Astral (`astral_citadel`, 120x56).
   * Islas flotantes de cuarzo sobre el vacío cósmico con Agujas Vigías:
   * - Terraza Oeste, Enclave del Prisma, Observatorio Norte, Galería Sur y Atrio SE preservados.
   * - Anillo de las Agujas Estelares (x=50..88): Concourse del Prisma Oriental, Aguja Astral Norte (Pilón de Frontera + Atalaya)
   *   y Nave Estelar Sur (+ Puesto Estelar + Atalaya Sur), sellada hacia el Cenit por la Pasarela Estelar (x=85..92).
   * - Extremo Este (x=93..117): Gran Plaza del Cenit (Arconte del Eclipse) y Portal Final de Unificación.
   * @private
   */
  _generateAstralCitadelLayout() {
    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.cols; x++) {
        // Base absoluta: vacío estelar (tile = 3)
        this.grid[y][x] = 3;

        // Plataforma 1: Terraza de Llegada Oeste
        if (x >= 3 && x <= 12 && y >= 17 && y <= 25) this.grid[y][x] = 0;
        // Plataforma 2: Enclave del Prisma (Ciudad Astral)
        if (x >= 17 && x <= 37 && y >= 14 && y <= 28) this.grid[y][x] = 0;
        // Plataforma 3: Observatorio Norte
        if (x >= 19 && x <= 36 && y >= 4 && y <= 11) this.grid[y][x] = y <= 4 ? 2 : 0;
        // Plataforma 4: Galería Sur
        if (x >= 18 && x <= 35 && y >= 32 && y <= 42) this.grid[y][x] = 0;
        // Plataforma 5: Atrio Disperso del Segador (SE)
        if (x >= 38 && x <= 47 && y >= 32 && y <= 41) this.grid[y][x] = 0;

        // Plataforma 6: Concourse del Prisma Oriental (Puente de Agujas Estelares)
        if (x >= 49 && x <= 84 && y >= 15 && y <= 28) this.grid[y][x] = y <= 15 ? 2 : 0;
        // Plataforma 7: Aguja Astral Norte (Pilón de Frontera + Atalaya)
        if (x >= 57 && x <= 78 && y >= 4 && y <= 12) this.grid[y][x] = y <= 4 ? 2 : 0;
        // Plataforma 8: Nave Estelar Sur (Puesto Estelar + Atalaya Sur)
        if (x >= 54 && x <= 81 && y >= 33 && y <= 49) this.grid[y][x] = 0;
        // Plataforma 9: Gran Plaza del Cenit Este (Arconte + Portal Final)
        if (x >= 93 && x <= 116 && y >= 12 && y <= 31) this.grid[y][x] = y <= 12 ? 2 : 0;

        // Calzadas ceremoniales (tile = 1)
        if (y >= 21 && y <= 22 && x >= 6 && x <= 37) this.grid[y][x] = 1;
        if (x >= 26 && x <= 28 && y >= 7 && y <= 38) this.grid[y][x] = 1;
        if (y >= 36 && y <= 37 && x >= 24 && x <= 43) this.grid[y][x] = 1;
        if (y >= 21 && y <= 22 && x >= 49 && x <= 84) this.grid[y][x] = 1;
        if (x >= 66 && x <= 68 && y >= 7 && y <= 44) this.grid[y][x] = 1;
        if (y >= 8 && y <= 10 && x >= 60 && x <= 75) this.grid[y][x] = 1;
        if (y >= 40 && y <= 42 && x >= 58 && x <= 77) this.grid[y][x] = 1;
        if (y >= 21 && y <= 22 && x >= 93 && x <= 113) this.grid[y][x] = 1;

        // Plazas de cuarzo celestial simétricas (tile = 5)
        // Terraza Oeste (x=4..8, y=19..23 -> centro exacto 208, 688)
        if (x >= 4 && x <= 8 && y >= 19 && y <= 23) this.grid[y][x] = 5;
        // Plaza Enclave del Prisma
        if (x >= 25 && x <= 29 && y >= 19 && y <= 23) this.grid[y][x] = 5;
        // Observatorio Norte (x=25..29, y=5..9 -> centro exacto 880, 240)
        if (x >= 25 && x <= 29 && y >= 5 && y <= 9) this.grid[y][x] = 5;
        // Galería Sur
        if (x >= 24 && x <= 28 && y >= 34 && y <= 38) this.grid[y][x] = 5;
        // Atrio del Segador (SE disperso)
        if (x >= 40 && x <= 45 && y >= 34 && y <= 39) this.grid[y][x] = 5;
        // Aguja Astral Norte (x=65..69, y=6..10)
        if (x >= 65 && x <= 69 && y >= 6 && y <= 10) this.grid[y][x] = 5;
        // Concourse Oriental (x=65..69, y=19..23)
        if (x >= 65 && x <= 69 && y >= 19 && y <= 23) this.grid[y][x] = 5;
        // Nave Estelar Sur (x=65..69, y=39..43)
        if (x >= 65 && x <= 69 && y >= 39 && y <= 43) this.grid[y][x] = 5;
        // Arena Cenit Este (x=99..106, y=17..25 -> centro ~3312, 672)
        if (Math.hypot(x - 103, y - 21) <= 4.9) this.grid[y][x] = 5;
        // Plaza Portal de Unificación (x=110..114, y=19..23 -> centro exacto 3600, 688)
        if (x >= 110 && x <= 114 && y >= 19 && y <= 23) this.grid[y][x] = 5;

        // Pasarelas de cristal rúnico sobre el éter (tile = 4)
        if (x >= 12 && x <= 17 && y >= 21 && y <= 22) this.grid[y][x] = 4; // P1 -> Enclave del Prisma
        if (x >= 26 && x <= 28 && y >= 11 && y <= 14) this.grid[y][x] = 4; // Ciudad -> Observatorio Norte
        if (x >= 26 && x <= 28 && y >= 28 && y <= 32) this.grid[y][x] = 4; // Ciudad -> Galería Sur
        if (x >= 35 && x <= 38 && y >= 36 && y <= 37) this.grid[y][x] = 4; // Galería -> Atrio Segador SE
        if (x >= 37 && x <= 49 && y >= 21 && y <= 22) this.grid[y][x] = 4; // Pasarela del Vacío -> Concourse
        if (x >= 66 && x <= 68 && y >= 12 && y <= 15) this.grid[y][x] = 4; // Concourse -> Aguja Norte
        if (x >= 66 && x <= 68 && y >= 28 && y <= 33) this.grid[y][x] = 4; // Concourse -> Nave Sur
        if (x >= 84 && x <= 93 && y >= 21 && y <= 22) this.grid[y][x] = 4; // Pasarela Estelar -> Cenit
      }
    }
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
    if (!ctx || !camera) return;

    const ts = this.tileSize || 32;
    const bounds = camera.getVisibleWorldBounds(ts);
    const minCol = Math.max(0, Math.floor(bounds.minX / ts));
    const maxCol = Math.min(this.cols - 1, Math.floor(bounds.maxX / ts));
    const minRow = Math.max(0, Math.floor(bounds.minY / ts));
    const maxRow = Math.min(this.rows - 1, Math.floor(bounds.maxY / ts));

    const biome = this.biome || 'cave_exit_intro';
    let drewAny = false;

    for (let r = minRow; r <= maxRow; r++) {
      const row = this.grid[r];
      if (!row) continue;
      const wy = r * ts;
      for (let c = minCol; c <= maxCol; c++) {
        if (row[c] !== 3) continue;
        const wx = c * ts;
        const seed = c * 1.37 + r * 2.13;
        drewAny = true;

        if (biome === 'ash_caldera') {
          const phase = (timeSec * 0.65 + (c * 0.19 + r * 0.31)) % 1;
          ctx.fillStyle = phase > 0.72 ? '#fde047' : '#fb923c';
          ctx.globalAlpha = 0.28 + Math.sin(timeSec * 3.1 + seed) * 0.18;
          const sx = wx + ((c * 11 + Math.floor(timeSec * 6)) % 22) + 3;
          const sy = wy + 26 - Math.floor(phase * 20);
          ctx.fillRect(sx, sy, 3, 2);
          if ((c + r) % 2 === 0) {
            ctx.fillStyle = '#fef08a';
            ctx.globalAlpha = 0.22 + Math.cos(timeSec * 2.4 + seed) * 0.14;
            ctx.fillRect(wx + 6 + Math.round(Math.sin(timeSec * 1.8 + seed) * 3), wy + 15, 10, 2);
          }
        } else if (biome === 'marsh_of_spores') {
          const cycle = (timeSec * 0.48 + ((c * 7 + r * 13) % 10) * 0.1) % 1;
          ctx.fillStyle = ((c + r) & 1) === 0 ? '#5eead4' : '#4ade80';
          ctx.globalAlpha = (1 - cycle) * 0.62;
          const bx = wx + 8 + ((c * 9 + r * 5) % 14);
          const by = wy + 25 - Math.round(cycle * 16);
          ctx.fillRect(bx, by, cycle < 0.5 ? 3 : 2, cycle < 0.5 ? 3 : 2);
          ctx.fillStyle = '#ffffff';
          ctx.globalAlpha = (1 - cycle) * 0.45;
          ctx.fillRect(bx, by, 1, 1);
        } else if (biome === 'astral_citadel') {
          const twinkle = Math.sin(timeSec * 2.6 + seed * 1.9);
          if (twinkle > 0.1) {
            ctx.fillStyle = ((c + r) & 1) === 0 ? '#f5d0fe' : '#38bdf8';
            ctx.globalAlpha = twinkle * 0.65;
            const sx = wx + 5 + ((c * 13 + r * 7) % 20);
            const sy = wy + 5 + ((c * 5 + r * 11) % 20);
            ctx.fillRect(sx, sy, 2, 2);
            if (twinkle > 0.72) {
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(sx - 1, sy, 4, 1);
            }
          }
        } else {
          // Praderas / Cueva: ondas y reflejos suaves de río cristalino
          const waveX = Math.round(Math.sin(timeSec * 2.2 + seed) * 3);
          ctx.fillStyle = '#bae6fd';
          ctx.globalAlpha = 0.28 + Math.sin(timeSec * 2.8 + seed) * 0.14;
          ctx.fillRect(wx + 6 + waveX, wy + 10 + ((c + r) % 3) * 6, 9, 2);
          if (((c + r) & 1) === 0) {
            ctx.fillStyle = '#ffffff';
            ctx.globalAlpha = 0.24 + Math.cos(timeSec * 3.4 + seed) * 0.12;
            ctx.fillRect(wx + 12 - waveX, wy + 22, 4, 1);
          }
        }
      }
    }

    if (drewAny) {
      ctx.globalAlpha = 1;
    }
  }

  /**
   * Superpone animación en vivo Zero-GC sobre losetas líquidas/vacías (`tile === 3`) dentro de cámara:
   * - Claro (`cave_exit_intro`): ondas cristalinas de corriente.
   * - Pantano (`marsh_of_spores`): burbujas bioluminiscentes flotantes.
   * - Caldera (`ash_caldera`): pulsos de magma incandescente y chispas de lava.
   * - Ciudadela (`astral_citadel`): estrellas y destellos etéreos en movimiento.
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

    for (let r = minRow; r <= maxRow; r++) {
      const rowArr = this.grid[r];
      if (!rowArr) continue;
      for (let c = minCol; c <= maxCol; c++) {
        if (rowArr[c] !== 3) continue;
        const h = this._hash2D(c, r, 41);
        if ((h & 3) === 0) continue;
        const px = c * ts;
        const py = r * ts;

        if (biome === 'ash_caldera') {
          const pulse = Math.sin(timeSec * 3.1 + (h & 15) * 0.4);
          if (pulse > 0.25) {
            const ox = 6 + ((h >>> 4) % 18);
            const oy = 6 + ((h >>> 8) % 16) - Math.round(pulse * 3);
            ctx.fillStyle = pulse > 0.72 ? '#fde047' : '#fb923c';
            ctx.fillRect(px + ox, py + oy, 3, 2);
          }
        } else if (biome === 'marsh_of_spores') {
          const cyc = (timeSec * 0.75 + (h & 31) * 0.08) % 1;
          const ox = 5 + ((h >>> 3) % 20);
          const oy = Math.round(py + 24 - cyc * 16);
          ctx.fillStyle = (h & 8) ? '#5eead4' : '#c084fc';
          ctx.fillRect(px + ox, oy, cyc < 0.7 ? 2 : 3, 2);
        } else if (biome === 'astral_citadel') {
          const tw = Math.sin(timeSec * 2.4 + (h & 15) * 0.5);
          if (tw > 0.35) {
            const sx = px + 4 + ((h >>> 4) % 22);
            const sy = py + 4 + ((h >>> 9) % 22);
            ctx.fillStyle = (h & 8) ? '#f5d0fe' : '#38bdf8';
            ctx.fillRect(sx, sy, 2, 2);
          }
        } else {
          // Corriente de río sereno en Claro de las Reliquias
          const drift = Math.round((timeSec * 14 + (h & 15) * 2) % 22);
          const rx = px + ((drift + (h & 7)) % 22) + 2;
          const ry = py + 8 + ((h >>> 6) % 16);
          ctx.fillStyle = 'rgba(224, 242, 254, 0.55)';
          ctx.fillRect(rx, ry, 5, 1);
        }
      }
    }
  }
}
