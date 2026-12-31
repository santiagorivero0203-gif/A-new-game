/**
 * @file compile-level.mjs
 * @description Compilador determinista de blueprints semánticos (`blueprints/**\/*.blueprint.json`)
 * hacia JSONs completos de `LevelSchema` v3 en `src/data/levels/interiors/*.json`.
 *
 * Garantías:
 * - Usa exclusivamente catálogos cerrados de `src/data/registries/*.json`.
 * - Respeta 2 filas intransitables de muro norte (`northWallRows >= 2`, 64 px).
 * - Calcula coordenadas en píxeles evitando solapamientos entre muebles según `props.registry.json`.
 * - Inserta automáticamente el felpudo `door_portal` de salida y un `playerSpawn` caminable.
 * - Calcula los 4 vértices exactos de cada `windowShaft` y fija `cameraClampMode` automáticamente.
 *
 * Uso:
 *   node scripts/compile-level.mjs
 *   node scripts/compile-level.mjs blueprints/interiors/interior_alchemist_apothecary.blueprint.json
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const REG_DIR = path.join(ROOT, 'src', 'data', 'registries');
const tilesReg = JSON.parse(fs.readFileSync(path.join(REG_DIR, 'tiles.registry.json'), 'utf8'));
const propsReg = JSON.parse(fs.readFileSync(path.join(REG_DIR, 'props.registry.json'), 'utf8'));
const lightingReg = JSON.parse(fs.readFileSync(path.join(REG_DIR, 'lighting.registry.json'), 'utf8'));

const TILE_SIZE = tilesReg.tileSize || 32;

/**
 * Resuelve un ID o alias semántico de tile desde `tiles.registry.json`.
 * @param {string|number} tileRef
 * @returns {number}
 */
function resolveTileId(tileRef) {
  if (typeof tileRef === 'number') {
    if (tilesReg.tiles[String(tileRef)]) return tileRef;
    throw new Error(`Tile numérico desconocido en tiles.registry.json: ${tileRef}`);
  }
  if (typeof tileRef === 'string') {
    if (tilesReg.aliases[tileRef] !== undefined) return tilesReg.aliases[tileRef];
    if (tilesReg.tiles[tileRef] !== undefined) return tilesReg.tiles[tileRef].id;
  }
  throw new Error(`Alias de tile no registrado: "${tileRef}"`);
}

/**
 * Recorre recursivamente un directorio buscando `*.blueprint.json`.
 * @param {string} dir
 * @returns {string[]}
 */
function findBlueprints(dir) {
  if (!fs.existsSync(dir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...findBlueprints(full));
    } else if (entry.name.endsWith('.blueprint.json')) {
      results.push(full);
    }
  }
  return results;
}

/**
 * Comprueba si dos cajas AABB se solapan con margen opcional.
 */
function boxesOverlap(a, b, pad = 4) {
  return (
    a.x < b.x + b.w + pad &&
    a.x + a.w + pad > b.x &&
    a.y < b.y + b.h + pad &&
    a.y + a.h + pad > b.y
  );
}

/**
 * Compila un blueprint semántico individual a un nivel `LevelSchema` v3.
 * @param {Object} bp
 * @param {string} sourcePath
 * @returns {Object}
 */
function compileBlueprint(bp, sourcePath) {
  if (!bp || typeof bp !== 'object') {
    throw new Error(`Blueprint inválido: ${sourcePath}`);
  }
  const id = bp.id;
  if (!id || typeof id !== 'string') {
    throw new Error(`Blueprint sin "id": ${sourcePath}`);
  }

  const cols = Math.max(10, parseInt(bp.sizeTiles?.cols, 10) || 18);
  const rows = Math.max(10, parseInt(bp.sizeTiles?.rows, 10) || 12);
  const northWallRows = Math.max(2, parseInt(bp.northWallRows, 10) || 2);
  const spaceType = bp.spaceType || 'interior';
  const biome = bp.biome || 'interior_wood';
  const atmosphereProfileId = bp.atmosphereProfileId || 'interior_wood_cabin';
  const acousticsPreset = bp.acousticsPreset || 'wood_cabin';

  if (!lightingReg.atmosphereProfiles.includes(atmosphereProfileId)) {
    throw new Error(`[${id}] atmosphereProfileId inválido: "${atmosphereProfileId}"`);
  }
  if (!lightingReg.acousticsPresets.includes(acousticsPreset)) {
    throw new Error(`[${id}] acousticsPreset inválido: "${acousticsPreset}"`);
  }

  const baseFloorId = resolveTileId(bp.baseFloorTile || 'wood_oak');
  const wallTileId = resolveTileId(bp.wallTile || 'wall_stone');
  const pathTileId = resolveTileId(bp.pathTile || 'wood_cedar');

  // 1. Matriz base: muros perimetrales + 2+ filas norte
  const grid = Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (_, c) => {
      if (r < northWallRows || r === rows - 1 || c === 0 || c === cols - 1) {
        return wallTileId;
      }
      return baseFloorId;
    })
  );

  // 2. Pintar suelos por zonas semánticas
  const zones = Array.isArray(bp.zones) ? bp.zones : [];
  for (const z of zones) {
    if (!Array.isArray(z.bounds) || z.bounds.length !== 4) continue;
    const [bx, by, bw, bh] = z.bounds;
    const tileId = resolveTileId(z.floorTile || baseFloorId);
    for (let r = Math.max(northWallRows, by); r < Math.min(rows - 1, by + bh); r++) {
      for (let c = Math.max(1, bx); c < Math.min(cols - 1, bx + bw); c++) {
        grid[r][c] = tileId;
      }
    }
  }

  // 3. Entrada sur (vano de al menos 2 tiles de ancho) y pasillo hacia el centro
  const entCol = Math.max(2, Math.min(cols - 3, parseInt(bp.entrance?.col, 10) || Math.floor(cols / 2)));
  const exitRow = rows - 2;
  for (let c = entCol - 1; c <= entCol; c++) {
    grid[rows - 1][c] = pathTileId;
    grid[exitRow][c] = pathTileId;
    grid[exitRow - 1][c] = pathTileId;
  }
  const midRow = Math.max(northWallRows + 1, Math.floor((northWallRows + rows - 2) / 2));
  for (let r = midRow; r <= exitRow; r++) {
    grid[r][entCol - 1] = pathTileId;
    grid[r][entCol] = pathTileId;
  }

  // 4. Felpudo de salida (`door_portal`) y punto de aparición de Santi (1 tile al norte)
  const exitDoor = {
    id: `${id}_exit`,
    propType: 'door_portal',
    doorStyle: 'exit_mat',
    x: (entCol - 1) * TILE_SIZE + 10,
    y: exitRow * TILE_SIZE,
    returnToExterior: bp.entrance?.returnToExterior !== false,
    label: bp.entrance?.label || 'Salida'
  };
  const playerSpawn = {
    x: (entCol - 1) * TILE_SIZE + 16,
    y: (exitRow - 1) * TILE_SIZE
  };

  // Zona protegida de pasillo/entrada donde no se colocan muebles sólidos
  const reservedBoxes = [
    { x: (entCol - 1) * TILE_SIZE - 8, y: (exitRow - 2) * TILE_SIZE, w: TILE_SIZE * 2 + 16, h: TILE_SIZE * 3 + 8 }
  ];

  // 5. Colocar NPCs y reservar su espacio de interacción
  const entities = [];
  const rawNpcs = Array.isArray(bp.npcs) ? bp.npcs : [];
  for (const n of rawNpcs) {
    const col = Array.isArray(n.anchorTile) ? n.anchorTile[0] : Math.floor(cols / 2);
    const row = Array.isArray(n.anchorTile) ? n.anchorTile[1] : northWallRows + 2;
    const nx = col * TILE_SIZE;
    const ny = row * TILE_SIZE;
    entities.push({
      id: n.id,
      type: 'npc',
      role: n.role || 'villager',
      variant: n.variant || n.role || 'villager',
      name: n.name || 'Aldeano',
      x: nx,
      y: ny,
      ...(n.shopTitle ? { shopTitle: n.shopTitle } : {}),
      ...(n.shopSubtitle ? { shopSubtitle: n.shopSubtitle } : {}),
      ...(n.dialogues ? { dialogues: n.dialogues } : {}),
      ...(n.rumorTarget ? { rumorTarget: n.rumorTarget } : {})
    });
    reservedBoxes.push({ x: nx - 6, y: ny - 6, w: 44, h: 44 });
  }

  // 6. Props explícitos y props de zonas (respetando footprints de props.registry.json)
  const props = [exitDoor];
  const placedBoxes = [...reservedBoxes];

  const tryPlaceProp = (pSpec, zoneBounds) => {
    const propType = typeof pSpec === 'string' ? pSpec : pSpec.propType;
    const reg = propsReg.props[propType];
    if (!reg) {
      throw new Error(`[${id}] propType no registrado en props.registry.json: "${propType}"`);
    }

    const propObj = {
      id: (typeof pSpec === 'object' && pSpec.id) ? pSpec.id : `${id}_${propType}_${props.length}`,
      propType,
      x: 0,
      y: 0
    };
    if (typeof pSpec === 'object') {
      for (const [k, v] of Object.entries(pSpec)) {
        if (k !== 'anchorTile' && k !== 'propType' && k !== 'id') {
          propObj[k] = v;
        }
      }
    }

    // Coordenada explícita por anchorTile
    if (typeof pSpec === 'object' && Array.isArray(pSpec.anchorTile)) {
      propObj.x = pSpec.anchorTile[0] * TILE_SIZE;
      propObj.y = pSpec.anchorTile[1] * TILE_SIZE;
      props.push(propObj);
      if (reg.solid) {
        placedBoxes.push({ x: propObj.x, y: propObj.y, w: reg.width, h: reg.height });
      }
      return;
    }

    // Colocación determinista dentro de los límites de la zona sin solapar
    const [bx, by, bw, bh] = zoneBounds;
    const minX = Math.max(1, bx) * TILE_SIZE;
    const minY = Math.max(northWallRows, by) * TILE_SIZE;
    const maxX = Math.min(cols - 1, bx + bw) * TILE_SIZE - reg.width;
    const maxY = Math.min(rows - 2, by + bh) * TILE_SIZE - reg.height;

    let placed = false;
    for (let y = minY; y <= maxY && !placed; y += TILE_SIZE) {
      for (let x = minX; x <= maxX && !placed; x += Math.max(TILE_SIZE, reg.width + 8)) {
        const candidate = { x, y, w: reg.width, h: reg.height };
        const collides = reg.solid && placedBoxes.some((b) => boxesOverlap(candidate, b, 6));
        if (!collides) {
          propObj.x = x;
          propObj.y = y;
          placed = true;
          props.push(propObj);
          if (reg.solid) placedBoxes.push(candidate);
        }
      }
    }
    if (!placed) {
      // Fallback determinista dentro del área segura interior
      propObj.x = Math.max(TILE_SIZE, Math.min((cols - 3) * TILE_SIZE, minX));
      propObj.y = Math.max(northWallRows * TILE_SIZE, Math.min((rows - 3) * TILE_SIZE, minY));
      props.push(propObj);
      if (reg.solid) placedBoxes.push({ x: propObj.x, y: propObj.y, w: reg.width, h: reg.height });
    }
  };

  if (Array.isArray(bp.props)) {
    for (const p of bp.props) {
      tryPlaceProp(p, [1, northWallRows, cols - 2, rows - northWallRows - 2]);
    }
  }
  for (const z of zones) {
    if (!Array.isArray(z.props) || !Array.isArray(z.bounds)) continue;
    for (const p of z.props) {
      tryPlaceProp(p, z.bounds);
    }
  }

  // 7. Haces de ventana (`windowShafts`) desde el muro norte
  const windowShafts = [];
  const rawShafts = Array.isArray(bp.windowShafts) ? bp.windowShafts : [];
  rawShafts.forEach((ws, idx) => {
    const startCol = Math.max(1, Math.min(cols - 3, parseInt(ws.northWallCol, 10) || 4));
    const widthTiles = Math.max(1, Math.min(4, parseInt(ws.widthTiles, 10) || 2));
    const x1 = startCol * TILE_SIZE;
    const x2 = (startCol + widthTiles) * TILE_SIZE;
    const yTop = northWallRows * TILE_SIZE;
    const yBot = Math.min((rows - 2) * TILE_SIZE, yTop + (ws.lengthPx || 116));
    windowShafts.push({
      id: ws.id || `win_north_${idx + 1}`,
      points: [
        [x1, yTop],
        [x2, yTop],
        [x2 + 26, yBot],
        [x1 - 14, yBot]
      ],
      syncWorldClock: ws.syncWorldClock !== false,
      color: ws.color || '#CBD5E1',
      alpha: typeof ws.alpha === 'number' ? ws.alpha : 0.16
    });
  });

  // 8. Luces desde presets de `lighting.registry.json`
  const lights = [];
  const rawLights = Array.isArray(bp.lights) ? bp.lights : [];
  for (const l of rawLights) {
    const preset = lightingReg.presets[l.preset];
    if (!preset) {
      throw new Error(`[${id}] preset de luz no registrado: "${l.preset}"`);
    }
    const col = Array.isArray(l.anchorTile) ? l.anchorTile[0] : Math.floor(cols / 2);
    const row = Array.isArray(l.anchorTile) ? l.anchorTile[1] : northWallRows + 2;
    const entry = {
      ...preset,
      x: Math.round(col * TILE_SIZE + TILE_SIZE * 0.5),
      y: Math.round(row * TILE_SIZE + TILE_SIZE * 0.5)
    };
    if (l.color) entry.color = l.color;
    if (typeof l.radius === 'number') entry.radius = l.radius;
    if (typeof l.intensity === 'number') entry.intensity = l.intensity;
    if (l.onlyAtNight) entry.onlyAtNight = true;
    lights.push(entry);
  }

  const cameraClampMode = (spaceType === 'interior' && cols <= 20 && rows <= 12)
    ? 'center_void'
    : 'clamped_scroll';

  return {
    schemaVersion: 3,
    id,
    worldId: id,
    zoneId: id,
    name: bp.name || bp.worldTitle || id,
    worldTitle: bp.worldTitle || bp.name || id,
    spaceType,
    biome,
    layoutPreset: 'interior_room',
    cameraClampMode,
    atmosphereProfileId,
    acousticsPreset,
    weather: bp.weather || 'none',
    cols,
    rows,
    tileSize: TILE_SIZE,
    startDormant: false,
    enableStealth: false,
    isInterior: true,
    ambientColor: bp.ambientColor || 'rgba(18, 22, 32, 0.36)',
    initialObjective: bp.initialObjective || `Explora ${bp.worldTitle || bp.name || 'este interior'}`,
    playerSpawn,
    spawnPoints: [{ id: 'default', label: 'Entrada', x: playerSpawn.x, y: playerSpawn.y }],
    arenaCenter: { x: Math.round((cols * TILE_SIZE) / 2), y: Math.round((rows * TILE_SIZE) / 2) },
    perimeterConfig: { enabled: false },
    corridorZones: [],
    solidColliders: [],
    stealthZones: [],
    elevationZones: [],
    cameraVolumes: [],
    karmaPropRules: Array.isArray(bp.karmaPropRules) ? bp.karmaPropRules : [],
    windowShafts,
    airlockConfig: { enabled: false, corridorTiles: 10, gatePropId: null },
    terrainGrid: grid,
    lights,
    props,
    entities,
    clearingTrees: [],
    foliage: []
  };
}

function main() {
  const args = process.argv.slice(2);
  const targets = args.length > 0
    ? args.map((p) => path.resolve(process.cwd(), p))
    : findBlueprints(path.join(ROOT, 'blueprints'));

  if (targets.length === 0) {
    console.log('[compile-level] No se encontraron blueprints (*.blueprint.json).');
    return;
  }

  const outDir = path.join(ROOT, 'src', 'data', 'levels', 'interiors');
  fs.mkdirSync(outDir, { recursive: true });

  for (const file of targets) {
    const bp = JSON.parse(fs.readFileSync(file, 'utf8'));
    const compiled = compileBlueprint(bp, file);
    const outFile = path.join(outDir, `${compiled.id}.json`);
    fs.writeFileSync(outFile, JSON.stringify(compiled, null, 2) + '\n', 'utf8');
    console.log(`[compile-level] OK: ${path.relative(ROOT, file)} -> ${path.relative(ROOT, outFile)} (${compiled.cols}x${compiled.rows}, ${compiled.cameraClampMode}, ${compiled.props.length} props)`);
  }
}

main();
