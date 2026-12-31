/**
 * @file compile-level.mjs
 * @description Compilador determinista de blueprints semánticos (`blueprints/**\/*.blueprint.json`)
 * hacia JSONs completos de `LevelSchema` v3 en `src/data/levels/interiors/*.json`.
 *
 * Garantías (v2 — Cuartos, Plantas, Elevación 2.5D y Luces Ancladas):
 * - Usa exclusivamente catálogos cerrados de `src/data/registries/*.json`.
 * - Respeta 2 filas intransitables de muro norte (`northWallRows >= 2`, 64 px).
 * - Soporta `rooms`, `floorIndex`, `parentInteriorId`, `requiresTorch`.
 * - Soporta `elevationZones` (en tiles o píxeles), `stairs` (`tile = 6`), `bridges` (`tile = 4`)
 *   e `interiorWalls` (`tile = 2`) con vanos transitables opcionales (`archGap`).
 * - Genera automáticamente `wallWindows` alineados píxel a píxel con `windowShafts`.
 * - Soporta múltiples `spawnPoints` con nombre (`default`, `from_f2`, `from_b1`, ...).
 * - Ancla físicamente cada luz a su `fixtureId` (prop, ventana o NPC) para que ninguna luz flote.
 * - Evita solapamientos entre muebles sólidos y protege zonas de paso/puertas/escaleras.
 *
 * Uso:
 *   node scripts/compile-level.mjs
 *   node scripts/compile-level.mjs blueprints/interiors/interior_grand_library.blueprint.json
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
 * Pinta un rectángulo seguro en la matriz de terreno `[rows][cols]`.
 */
function paintRect(grid, col, row, colsCount, rowsCount, tileId, maxCols, maxRows) {
  const r0 = Math.max(0, row);
  const r1 = Math.min(maxRows - 1, row + rowsCount - 1);
  const c0 = Math.max(0, col);
  const c1 = Math.min(maxCols - 1, col + colsCount - 1);
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      grid[r][c] = tileId;
    }
  }
}

/**
 * Normaliza un cuarto (`room`) desde coordenadas en tiles o píxeles hacia el esquema en píxeles/tiles.
 */
function normalizeRoom(r) {
  const out = {
    id: r.id,
    name: r.name || r.id
  };
  if (Array.isArray(r.boundsTiles) && r.boundsTiles.length === 4) {
    const [bx, by, bw, bh] = r.boundsTiles;
    out.boundsTiles = [bx, by, bw, bh];
    out.x1 = bx * TILE_SIZE;
    out.y1 = by * TILE_SIZE;
    out.x2 = (bx + bw) * TILE_SIZE;
    out.y2 = (by + bh) * TILE_SIZE;
  } else {
    out.x1 = r.x1 ?? 0;
    out.y1 = r.y1 ?? 0;
    out.x2 = r.x2 ?? out.x1 + (r.width || TILE_SIZE * 4);
    out.y2 = r.y2 ?? out.y1 + (r.height || TILE_SIZE * 4);
  }
  if (typeof r.elevation === 'number') out.elevation = r.elevation;
  if (typeof r.dimUnoccupied === 'boolean') out.dimUnoccupied = r.dimUnoccupied;
  if (typeof r.floorIndex === 'number') out.floorIndex = r.floorIndex;
  if (r.subtitle) out.subtitle = r.subtitle;
  return out;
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
  const floorIndex = typeof bp.floorIndex === 'number' ? bp.floorIndex : 0;
  const parentInteriorId = bp.parentInteriorId || null;
  const requiresTorch = Boolean(bp.requiresTorch);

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

  // 2b. Tabiques interiores (`interiorWalls`) con vano de arco caminable opcional (`archGap`)
  const interiorWalls = Array.isArray(bp.interiorWalls) ? bp.interiorWalls : [];
  for (const iw of interiorWalls) {
    const wTile = iw.tile ? resolveTileId(iw.tile) : wallTileId;
    const floorFill = iw.gapTile ? resolveTileId(iw.gapTile) : pathTileId;
    const cStart = iw.col ?? 0;
    const rStart = iw.row ?? 0;
    const cCount = Math.max(1, iw.cols ?? 1);
    const rCount = Math.max(1, iw.rows ?? 1);
    paintRect(grid, cStart, rStart, cCount, rCount, wTile, cols, rows);

    const gaps = Array.isArray(iw.archGaps) ? iw.archGaps : (iw.archGap ? [iw.archGap] : []);
    for (const gap of gaps) {
      const off = Math.max(0, gap.offset ?? 0);
      const len = Math.max(1, gap.length ?? 2);
      if (cCount >= rCount) {
        paintRect(grid, cStart + off, rStart, len, rCount, floorFill, cols, rows);
      } else {
        paintRect(grid, cStart, rStart + off, cCount, len, floorFill, cols, rows);
      }
    }
  }

  // 2c. Fosos/vacíos interiores opcionales (`voidRects`, p.ej. barandilla sobre vestíbulo)
  if (Array.isArray(bp.voidRects)) {
    for (const vr of bp.voidRects) {
      paintRect(grid, vr.col, vr.row, vr.cols || 1, vr.rows || 1, 3, cols, rows);
    }
  }

  // 2d. Puentes/pasarelas (`bridges`, tile = 4) y escaleras 2.5D (`stairs`, tile = 6)
  if (Array.isArray(bp.bridges)) {
    for (const br of bp.bridges) {
      paintRect(grid, br.col, br.row, br.cols || 1, br.rows || 1, 4, cols, rows);
    }
  }
  if (Array.isArray(bp.stairs)) {
    for (const st of bp.stairs) {
      paintRect(grid, st.col, st.row, st.cols || 1, st.rows || 1, 6, cols, rows);
    }
  }

  // 2e. Pintar recortes de suelo explícitos (`floorPatches`) al final si se necesitan alfombras o caminos exactos
  if (Array.isArray(bp.floorPatches)) {
    for (const fp of bp.floorPatches) {
      const tId = resolveTileId(fp.tile || pathTileId);
      paintRect(grid, fp.col, fp.row, fp.cols || 1, fp.rows || 1, tId, cols, rows);
    }
  }

  // 3. Entrada sur (vano de al menos 2 tiles de ancho) cuando el blueprint tiene entrada exterior
  const hasExteriorEntrance = bp.entrance !== null && bp.entrance?.kind !== 'none';
  const props = [];
  const reservedBoxes = [];
  let playerSpawn = { x: Math.floor(cols / 2) * TILE_SIZE, y: (rows - 3) * TILE_SIZE };

  if (hasExteriorEntrance) {
    const entCol = Math.max(2, Math.min(cols - 3, parseInt(bp.entrance?.col, 10) || Math.floor(cols / 2)));
    const exitRow = rows - 2;
    const autoPath = bp.entrance?.paintPath !== false;
    if (autoPath) {
      for (let c = entCol - 1; c <= entCol; c++) {
        grid[rows - 1][c] = pathTileId;
        grid[exitRow][c] = pathTileId;
        grid[exitRow - 1][c] = pathTileId;
      }
      if (bp.entrance?.pathToRow !== false) {
        const midRow = typeof bp.entrance?.pathToRow === 'number'
          ? Math.max(northWallRows, bp.entrance.pathToRow)
          : Math.max(northWallRows + 1, Math.floor((northWallRows + rows - 2) / 2));
        for (let r = midRow; r <= exitRow; r++) {
          grid[r][entCol - 1] = pathTileId;
          grid[r][entCol] = pathTileId;
        }
      }
    } else {
      for (let c = entCol - 1; c <= entCol; c++) {
        grid[rows - 1][c] = pathTileId;
        grid[exitRow][c] = pathTileId;
      }
    }

    const exitDoor = {
      id: bp.entrance?.id || `${id}_exit`,
      propType: 'door_portal',
      doorStyle: bp.entrance?.doorStyle || 'exit_mat',
      x: (entCol - 1) * TILE_SIZE + 10,
      y: exitRow * TILE_SIZE,
      returnToExterior: bp.entrance?.returnToExterior !== false,
      label: bp.entrance?.label || 'Salida'
    };
    props.push(exitDoor);

    playerSpawn = {
      x: (entCol - 1) * TILE_SIZE + 16,
      y: (exitRow - 1) * TILE_SIZE
    };

    reservedBoxes.push({
      x: (entCol - 1) * TILE_SIZE - 8,
      y: (exitRow - 2) * TILE_SIZE,
      w: TILE_SIZE * 2 + 16,
      h: TILE_SIZE * 3 + 8
    });
  }

  // 3b. `spawnPoints` con nombre (si existe `default`, sobreescribe `playerSpawn`)
  const spawnPoints = [];
  if (Array.isArray(bp.spawnPoints) && bp.spawnPoints.length > 0) {
    for (const sp of bp.spawnPoints) {
      const sx = Array.isArray(sp.anchorTile)
        ? Math.round(sp.anchorTile[0] * TILE_SIZE)
        : (sp.x ?? playerSpawn.x);
      const sy = Array.isArray(sp.anchorTile)
        ? Math.round(sp.anchorTile[1] * TILE_SIZE)
        : (sp.y ?? playerSpawn.y);
      const entry = {
        id: sp.id || 'default',
        label: sp.label || sp.id || 'Entrada',
        x: sx,
        y: sy
      };
      spawnPoints.push(entry);
      if (entry.id === 'default') {
        playerSpawn = { x: sx, y: sy };
      }
    }
    if (!spawnPoints.some((s) => s.id === 'default')) {
      spawnPoints.unshift({ id: 'default', label: 'Entrada', x: playerSpawn.x, y: playerSpawn.y });
    } else if (!hasExteriorEntrance) {
      playerSpawn = { x: spawnPoints[0].x, y: spawnPoints[0].y };
    }
  } else {
    spawnPoints.push({ id: 'default', label: 'Entrada', x: playerSpawn.x, y: playerSpawn.y });
  }

  // Reservar espacio alrededor de escaleras para no taparlas con muebles
  if (Array.isArray(bp.stairs)) {
    for (const st of bp.stairs) {
      reservedBoxes.push({
        x: st.col * TILE_SIZE - 4,
        y: st.row * TILE_SIZE - 4,
        w: (st.cols || 1) * TILE_SIZE + 8,
        h: (st.rows || 1) * TILE_SIZE + 8
      });
    }
  }

  // 4. Colocar NPCs y reservar su espacio de interacción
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
      ...(n.rumorTarget ? { rumorTarget: n.rumorTarget } : {}),
      ...(n.roomId ? { roomId: n.roomId } : {})
    });
    reservedBoxes.push({ x: nx - 6, y: ny - 6, w: 44, h: 44 });
  }

  // 5. Props explícitos y props de zonas (respetando footprints de props.registry.json)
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

    // Coordenada explícita por anchorTile (soporta floats para centrado fino)
    if (typeof pSpec === 'object' && Array.isArray(pSpec.anchorTile)) {
      propObj.x = Math.round(pSpec.anchorTile[0] * TILE_SIZE);
      propObj.y = Math.round(pSpec.anchorTile[1] * TILE_SIZE);
      props.push(propObj);
      if (reg.solid) {
        placedBoxes.push({ x: propObj.x, y: propObj.y, w: reg.width, h: reg.height });
      }
      return;
    }

    // Coordenada explícita en píxeles
    if (typeof pSpec === 'object' && typeof pSpec.x === 'number' && typeof pSpec.y === 'number') {
      propObj.x = Math.round(pSpec.x);
      propObj.y = Math.round(pSpec.y);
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

  // 6. Haces de ventana (`windowShafts`) + `wallWindows` arquitectónicas reales alineadas
  const windowShafts = [];
  const wallWindows = [];
  const rawShafts = Array.isArray(bp.windowShafts) ? bp.windowShafts : [];
  rawShafts.forEach((ws, idx) => {
    const startCol = Math.max(1, Math.min(cols - 3, parseInt(ws.northWallCol, 10) || 4));
    const widthTiles = Math.max(1, Math.min(4, parseInt(ws.widthTiles, 10) || 2));
    const wsId = ws.id || `win_north_${idx + 1}`;
    const x1 = startCol * TILE_SIZE;
    const x2 = (startCol + widthTiles) * TILE_SIZE;
    const yTop = northWallRows * TILE_SIZE;
    const yBot = Math.min((rows - 2) * TILE_SIZE, yTop + (ws.lengthPx || 116));

    wallWindows.push({
      id: wsId,
      col: startCol,
      row: typeof ws.wallRow === 'number' ? ws.wallRow : 0,
      widthTiles,
      style: ws.style || 'north_arched'
    });

    windowShafts.push({
      id: wsId,
      points: [
        [x1, yTop],
        [x2, yTop],
        [x2 + 26, yBot],
        [x1 - 14, yBot]
      ],
      syncWorldClock: ws.syncWorldClock !== false,
      color: ws.color || '#CBD5E1',
      alpha: typeof ws.alpha === 'number' ? ws.alpha : 0.16,
      ...(ws.roomId ? { roomId: ws.roomId } : {})
    });
  });

  // Permitir ventanas decorativas extra sin haz (si se declaran explícitamente)
  if (Array.isArray(bp.wallWindows)) {
    for (const ww of bp.wallWindows) {
      if (!wallWindows.some((existing) => existing.id === ww.id && ww.id)) {
        wallWindows.push({
          id: ww.id || `win_extra_${wallWindows.length + 1}`,
          col: ww.col,
          row: typeof ww.row === 'number' ? ww.row : 0,
          widthTiles: ww.widthTiles || 2,
          style: ww.style || 'north_arched'
        });
      }
    }
  }

  // Mapa de anclaje físico para luces (`fixtureId` -> centro exacto en píxeles)
  const fixtureCoords = new Map();
  for (const p of props) {
    const reg = propsReg.props[p.propType];
    const fw = reg?.width || TILE_SIZE;
    const fh = reg?.height || TILE_SIZE;
    fixtureCoords.set(p.id, {
      x: Math.round(p.x + fw * 0.5),
      y: Math.round(p.y + fh * 0.5),
      roomId: p.roomId || null
    });
  }
  for (const ws of windowShafts) {
    const [p0, p1] = ws.points;
    fixtureCoords.set(ws.id, {
      x: Math.round((p0[0] + p1[0]) * 0.5),
      y: Math.round(p0[1] + 12),
      roomId: ws.roomId || null
    });
  }
  for (const n of entities) {
    fixtureCoords.set(n.id, {
      x: Math.round(n.x + 16),
      y: Math.round(n.y + 16),
      roomId: n.roomId || null
    });
  }

  // 7. Cuartos (`rooms`) y Zonas de Elevación (`elevationZones` en píxeles)
  const rooms = Array.isArray(bp.rooms) ? bp.rooms.map(normalizeRoom) : [];
  const elevationZones = Array.isArray(bp.elevationZones)
    ? bp.elevationZones.map((ez, i) => {
        if (Array.isArray(ez.boundsTiles) && ez.boundsTiles.length === 4) {
          const [bx, by, bw, bh] = ez.boundsTiles;
          return {
            id: ez.id || `elev_${i + 1}`,
            x1: bx * TILE_SIZE,
            y1: by * TILE_SIZE,
            x2: (bx + bw) * TILE_SIZE,
            y2: (by + bh) * TILE_SIZE,
            level: Math.max(1, Math.min(3, Math.round(ez.level ?? 2)))
          };
        }
        return {
          id: ez.id || `elev_${i + 1}`,
          x1: ez.x1 ?? 0,
          y1: ez.y1 ?? 0,
          x2: ez.x2 ?? (ez.x1 ?? 0) + (ez.width || TILE_SIZE * 2),
          y2: ez.y2 ?? (ez.y1 ?? 0) + (ez.height || TILE_SIZE * 2),
          level: Math.max(1, Math.min(3, Math.round(ez.level ?? 2)))
        };
      })
    : [];

  // Inferir cuarto automáticamente para una posición si el blueprint no especificó `roomId`
  const findRoomId = (px, py) => {
    for (const r of rooms) {
      if (px >= r.x1 && px < r.x2 && py >= r.y1 && py < r.y2) return r.id;
    }
    return null;
  };

  // 8. Luces desde presets de `lighting.registry.json`, ancladas físicamente a `fixtureId`
  const lights = [];
  const rawLights = Array.isArray(bp.lights) ? bp.lights : [];
  for (const l of rawLights) {
    const preset = lightingReg.presets[l.preset];
    if (!preset) {
      throw new Error(`[${id}] preset de luz no registrado: "${l.preset}"`);
    }
    let lx = 0;
    let ly = 0;
    let roomId = l.roomId || null;

    if (l.fixtureId) {
      const fx = fixtureCoords.get(l.fixtureId);
      if (!fx) {
        throw new Error(`[${id}] fixtureId no encontrado para luz "${l.id || l.preset}": "${l.fixtureId}"`);
      }
      lx = fx.x + (l.offsetX || 0);
      ly = fx.y + (l.offsetY || 0);
      if (!roomId && fx.roomId) roomId = fx.roomId;
    } else if (Array.isArray(l.anchorTile)) {
      lx = Math.round(l.anchorTile[0] * TILE_SIZE + TILE_SIZE * 0.5);
      ly = Math.round(l.anchorTile[1] * TILE_SIZE + TILE_SIZE * 0.5);
    } else {
      lx = Math.round(cols * TILE_SIZE * 0.5);
      ly = Math.round((northWallRows + 2) * TILE_SIZE);
    }

    if (!roomId && rooms.length > 0) {
      roomId = findRoomId(lx, ly);
    }

    const entry = {
      ...(l.id ? { id: l.id } : {}),
      ...preset,
      x: Math.round(lx),
      y: Math.round(ly)
    };
    if (l.fixtureId) entry.fixtureId = l.fixtureId;
    if (roomId) entry.roomId = roomId;
    if (l.color) entry.color = l.color;
    if (typeof l.radius === 'number') entry.radius = l.radius;
    if (typeof l.intensity === 'number') entry.intensity = l.intensity;
    if (typeof l.flickerSpeed === 'number') entry.flickerSpeed = l.flickerSpeed;
    if (l.onlyAtNight) entry.onlyAtNight = true;
    lights.push(entry);
  }

  const cameraClampMode = bp.cameraClampMode || (
    spaceType === 'interior' && cols <= 20 && rows <= 12
      ? 'center_void'
      : 'clamped_scroll'
  );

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
    floorIndex,
    parentInteriorId,
    requiresTorch,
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
    spawnPoints,
    arenaCenter: { x: Math.round((cols * TILE_SIZE) / 2), y: Math.round((rows * TILE_SIZE) / 2) },
    perimeterConfig: { enabled: false },
    corridorZones: [],
    solidColliders: [],
    stealthZones: [],
    rooms,
    elevationZones,
    cameraVolumes: [],
    karmaPropRules: Array.isArray(bp.karmaPropRules) ? bp.karmaPropRules : [],
    wallWindows,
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
    console.log(`[compile-level] OK: ${path.relative(ROOT, file)} -> ${path.relative(ROOT, outFile)} (${compiled.cols}x${compiled.rows}, ${compiled.rooms.length} cuartos, ${compiled.elevationZones.length} zonas elev, ${compiled.props.length} props, ${compiled.lights.length} luces)`);
  }
}

main();
