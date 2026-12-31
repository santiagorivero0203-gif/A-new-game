/**
 * @file validate-game-data.mjs
 * @description Gatekeeper determinista de integridad para *Be a Legend* (8 auditorías bloqueantes).
 * Devuelve `EXIT 0` si todas las verificaciones pasan o `EXIT 1` listando cada error exacto.
 *
 * Uso:
 *   node scripts/validate-game-data.mjs
 *   node scripts/validate-game-data.mjs --self-test
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const REG_DIR = path.join(ROOT, 'src', 'data', 'registries');

const propsReg = JSON.parse(fs.readFileSync(path.join(REG_DIR, 'props.registry.json'), 'utf8'));
const tilesReg = JSON.parse(fs.readFileSync(path.join(REG_DIR, 'tiles.registry.json'), 'utf8'));
const lightingReg = JSON.parse(fs.readFileSync(path.join(REG_DIR, 'lighting.registry.json'), 'utf8'));
const materialsReg = JSON.parse(fs.readFileSync(path.join(REG_DIR, 'materials.registry.json'), 'utf8'));
const paletteReg = JSON.parse(fs.readFileSync(path.join(REG_DIR, 'palette.registry.json'), 'utf8'));

/**
 * Busca recursivamente archivos con extensión dada dentro de `dir`.
 */
function walkFiles(dir, ext) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full, ext));
    else if (entry.name.endsWith(ext)) out.push(full);
  }
  return out;
}

/**
 * Reconstruye la grilla base de presets deterministas (`interior_room`, `cave_dungeon`)
 * cuando el JSON no incrusta `terrainGrid` explícito (espejo de `Tilemap.js`).
 */
function buildPresetGrid(level) {
  const cols = level.cols || 22;
  const rows = level.rows || 16;
  const grid = Array.from({ length: rows }, () => new Array(cols).fill(0));
  const fill = (x1, y1, x2, y2, v) => {
    for (let r = Math.max(0, y1); r <= Math.min(rows - 1, y2); r++) {
      for (let c = Math.max(0, x1); c <= Math.min(cols - 1, x2); c++) {
        grid[r][c] = v;
      }
    }
  };

  if (level.layoutPreset === 'interior_room') {
    fill(0, 0, cols - 1, rows - 1, 2);
    fill(2, 3, cols - 3, rows - 3, 0);
    const midX = Math.floor(cols / 2);
    fill(midX - 1, 4, midX + 1, rows - 2, 1);
    fill(4, 5, cols - 5, rows - 5, 5);
    fill(midX - 1, rows - 5, midX + 1, rows - 2, 1);
    return grid;
  }

  if (level.layoutPreset === 'cave_dungeon') {
    fill(0, 0, cols - 1, rows - 1, 2);
    const midX = Math.floor(cols / 2);
    // Vestíbulo Sur
    fill(16, 30, 27, 37, 0);
    fill(midX - 2, 31, midX + 2, 36, 1);
    // Central
    fill(16, 17, 27, 27, 0);
    fill(midX - 2, 26, midX + 2, 31, 4);
    // Ala Oeste
    fill(4, 18, 14, 31, 0);
    fill(14, 21, 16, 24, 4);
    // Ala Este
    fill(29, 18, 39, 31, 0);
    fill(27, 21, 29, 24, 4);
    // Sagrario Norte
    fill(13, 4, 30, 13, 0);
    fill(midX - 2, 13, midX + 2, 17, 4);
    return grid;
  }

  return null;
}

/**
 * Extrae las claves declaradas en `LEVEL_IMPORTERS` y `INTERIOR_IMPORTERS` de `src/data/worlds.js`.
 */
function parseRegisteredWorldIds() {
  const txt = fs.readFileSync(path.join(ROOT, 'src', 'data', 'worlds.js'), 'utf8');
  const map = new Map();
  const re = /^\s*([a-zA-Z0-9_]+)\s*:\s*\(\)\s*=>\s*import\(['"]([^'"]+)['"]\)/gm;
  let m;
  while ((m = re.exec(txt)) !== null) {
    map.set(m[1], path.resolve(ROOT, 'src', 'data', m[2]));
  }
  return map;
}

/**
 * Auditoría 1: Esquema y Catálogos Cerrados.
 */
function auditSchemaAndRegistries(levels, errors) {
  for (const { rel, data } of levels) {
    if (!data.id) errors.push(`[A1 Esquema] ${rel}: falta "id".`);
    if (data.atmosphereProfileId && !lightingReg.atmosphereProfiles.includes(data.atmosphereProfileId)) {
      errors.push(`[A1 Esquema] ${rel}: atmosphereProfileId desconocido "${data.atmosphereProfileId}".`);
    }
    if (data.acousticsPreset && !lightingReg.acousticsPresets.includes(data.acousticsPreset)) {
      errors.push(`[A1 Esquema] ${rel}: acousticsPreset desconocido "${data.acousticsPreset}".`);
    }
    for (const p of (data.props || [])) {
      if (!p || !propsReg.props[p.propType]) {
        errors.push(`[A1 Esquema] ${rel}: propType no registrado "${p?.propType}" (id: ${p?.id || 'sin_id'}).`);
      }
    }
    for (const l of (data.lights || [])) {
      const lType = l.type || 'radial_spot';
      if (!lightingReg.types.includes(lType)) {
        errors.push(`[A1 Esquema] ${rel}: tipo de luz desconocido "${lType}".`);
      }
    }
    if (Array.isArray(data.terrainGrid)) {
      for (let r = 0; r < data.terrainGrid.length; r++) {
        const row = data.terrainGrid[r];
        if (!Array.isArray(row)) continue;
        for (let c = 0; c < row.length; c++) {
          if (!tilesReg.tiles[String(row[c])]) {
            errors.push(`[A1 Esquema] ${rel}: tile ID desconocido ${row[c]} en (${c},${r}).`);
            return;
          }
        }
      }
    }
  }

  // Verificar que todas las claves de InteractableStageRegistry.js existan en props.registry.json
  const regJsPath = path.join(ROOT, 'src', 'data', 'InteractableStageRegistry.js');
  if (fs.existsSync(regJsPath)) {
    const txt = fs.readFileSync(regJsPath, 'utf8');
    const re = /^\s{2}([a-z][a-z0-9_]+)\s*:\s*\{/gm;
    let m;
    while ((m = re.exec(txt)) !== null) {
      if (!propsReg.props[m[1]]) {
        errors.push(`[A1 Esquema] InteractableStageRegistry.js referencia propType no registrado: "${m[1]}".`);
      }
    }
  }
}

/**
 * Reconstruye la grilla de elevación 2.5D (`0=foso, 1=base, 2=terraza, 3=cumbre`)
 * siguiendo exactamente la lógica de `Tilemap.js::_buildElevationGrid`.
 */
function buildElevationGrid(grid, cols, rows, tileSize, elevationZones) {
  const elev = new Uint8Array(cols * rows);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const t = grid[r]?.[c] ?? 0;
      elev[r * cols + c] = t === 3 ? 0 : (t === 2 ? 3 : 1);
    }
  }
  if (Array.isArray(elevationZones) && elevationZones.length > 0) {
    for (const z of elevationZones) {
      if (!z) continue;
      const lvl = Math.max(1, Math.min(3, Math.round(z.level ?? 2)));
      const zx1 = z.x1 ?? z.x ?? 0;
      const zy1 = z.y1 ?? z.y ?? 0;
      const zx2 = z.x2 ?? (zx1 + (z.width || 0));
      const zy2 = z.y2 ?? (zy1 + (z.height || 0));
      const c0 = Math.max(0, Math.floor(zx1 / tileSize));
      const c1 = Math.min(cols - 1, Math.floor((zx2 - 1) / tileSize));
      const r0 = Math.max(0, Math.floor(zy1 / tileSize));
      const r1 = Math.min(rows - 1, Math.floor((zy2 - 1) / tileSize));
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          const t = grid[r]?.[c];
          if (t !== 3 && t !== 2) elev[r * cols + c] = lvl;
        }
      }
    }
  }
  return elev;
}

/**
 * Auditoría 2: Accesibilidad Topológica 2.5D (BFS con elevación y escaleras/puentes)
 * sobre interiores, plantas y cuevas con grilla conocida.
 */
function auditBfsAccessibility(levels, errors) {
  const IMPORTANT_PROPS = new Set([
    'door_portal',
    'stairs_portal',
    'treasure_chest',
    'forge_anvil_station',
    'alchemy_alembic',
    'inn_counter',
    'relic_pedestal',
    'dungeon_seal_altar',
    'reading_lectern',
    'astrolabe_stand'
  ]);

  for (const { rel, data } of levels) {
    const grid = (Array.isArray(data.terrainGrid) && data.terrainGrid.length === data.rows)
      ? data.terrainGrid
      : buildPresetGrid(data);
    if (!grid) continue;

    const ts = data.tileSize || 32;
    const cols = data.cols;
    const rows = data.rows;
    const elev = buildElevationGrid(grid, cols, rows, ts, data.elevationZones);
    const walkable = (c, r) => {
      if (r < 0 || c < 0 || r >= rows || c >= cols) return false;
      const t = tilesReg.tiles[String(grid[r]?.[c])];
      return Boolean(t && t.walkable);
    };
    const canStep = (fc, fr, tc, tr) => {
      if (!walkable(tc, tr)) return false;
      const ft = grid[fr]?.[fc];
      const tt = grid[tr]?.[tc];
      // Escaleras (6) y puentes (4) habilitan transición entre niveles distintos
      if (ft === 6 || tt === 6 || ft === 4 || tt === 4) return true;
      return elev[fr * cols + fc] === elev[tr * cols + tc];
    };

    const spawnC = Math.floor((data.playerSpawn?.x ?? ts) / ts);
    const spawnR = Math.floor((data.playerSpawn?.y ?? ts) / ts);
    if (!walkable(spawnC, spawnR)) {
      errors.push(`[A2 BFS] ${rel}: playerSpawn (${data.playerSpawn?.x}, ${data.playerSpawn?.y}) cae en celda no transitable (${spawnC},${spawnR}).`);
      continue;
    }

    const visited = new Uint8Array(cols * rows);
    const queue = [spawnR * cols + spawnC];
    visited[spawnR * cols + spawnC] = 1;
    let head = 0;
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    while (head < queue.length) {
      const idx = queue[head++];
      const r = Math.floor(idx / cols);
      const c = idx % cols;
      for (const [dc, dr] of dirs) {
        const nc = c + dc;
        const nr = r + dr;
        if (nc >= 0 && nr >= 0 && nc < cols && nr < rows) {
          const nIdx = nr * cols + nc;
          if (!visited[nIdx] && canStep(c, r, nc, nr)) {
            visited[nIdx] = 1;
            queue.push(nIdx);
          }
        }
      }
    }

    const isReachableWithin = (px, py, maxTiles = 2) => {
      const tc = Math.floor(px / ts);
      const tr = Math.floor(py / ts);
      for (let dr = -maxTiles; dr <= maxTiles; dr++) {
        for (let dc = -maxTiles; dc <= maxTiles; dc++) {
          const nc = tc + dc;
          const nr = tr + dr;
          if (nc >= 0 && nr >= 0 && nc < cols && nr < rows && visited[nr * cols + nc]) {
            return true;
          }
        }
      }
      return false;
    };

    for (const p of (data.props || [])) {
      if (!IMPORTANT_PROPS.has(p.propType)) continue;
      const reg = propsReg.props[p.propType];
      const cx = p.x + (reg ? reg.width * 0.5 : 16);
      const cy = p.y + (reg ? reg.height * 0.5 : 16);
      if (!isReachableWithin(cx, cy, 2)) {
        errors.push(`[A2 BFS] ${rel}: prop crítico inaccesible "${p.id || p.propType}" en (${p.x},${p.y}).`);
      }
    }

    for (const e of (data.entities || [])) {
      if (e.type !== 'npc') continue;
      if (!isReachableWithin(e.x + 16, e.y + 16, 2)) {
        errors.push(`[A2 BFS] ${rel}: NPC inaccesible "${e.name || e.id}" en (${e.x},${e.y}).`);
      }
    }

    for (const sp of (data.spawnPoints || [])) {
      const sc = Math.floor((sp.x ?? 0) / ts);
      const sr = Math.floor((sp.y ?? 0) / ts);
      if (!walkable(sc, sr)) {
        errors.push(`[A2 BFS] ${rel}: spawnPoint "${sp.id}" (${sp.x},${sp.y}) cae en celda no transitable.`);
      } else if (!visited[sr * cols + sc]) {
        errors.push(`[A2 BFS] ${rel}: spawnPoint "${sp.id}" (${sp.x},${sp.y}) es inalcanzable desde playerSpawn.`);
      }
    }

    // Verificar que cada cuarto declarado tenga al menos 1 celda caminable alcanzable
    for (const room of (data.rooms || [])) {
      const rx1 = Math.max(0, Math.floor((room.x1 ?? 0) / ts));
      const ry1 = Math.max(0, Math.floor((room.y1 ?? 0) / ts));
      const rx2 = Math.min(cols - 1, Math.floor(((room.x2 ?? ts) - 1) / ts));
      const ry2 = Math.min(rows - 1, Math.floor(((room.y2 ?? ts) - 1) / ts));
      let reachable = false;
      for (let r = ry1; r <= ry2 && !reachable; r++) {
        for (let c = rx1; c <= rx2 && !reachable; c++) {
          if (visited[r * cols + c]) reachable = true;
        }
      }
      if (!reachable) {
        errors.push(`[A2 BFS] ${rel}: cuarto "${room.id}" (${room.name}) inalcanzable desde playerSpawn.`);
      }
    }

    // Detectar props sólidos exactamente encimados en interiores
    if (data.spaceType === 'interior') {
      const seenSolidPos = new Map();
      for (const p of (data.props || [])) {
        const reg = propsReg.props[p.propType];
        if (!reg || !reg.solid) continue;
        const key = `${Math.round(p.x)}_${Math.round(p.y)}`;
        if (seenSolidPos.has(key)) {
          errors.push(`[A2 Solapamiento] ${rel}: props sólidos encimados en (${p.x},${p.y}): "${seenSolidPos.get(key)}" y "${p.id || p.propType}".`);
        } else {
          seenSolidPos.set(key, p.id || p.propType);
        }
      }
    }
  }
}

/**
 * Auditoría 3: Integridad Bidireccional de Portales (`door_portal` y `stairs_portal`).
 */
function auditPortals(levels, registeredWorlds, errors) {
  for (const { rel, data } of levels) {
    const isInteriorOrCave = Boolean(data.isInterior || data.spaceType === 'interior' || data.spaceType === 'cave');
    let hasExit = false;

    for (const p of (data.props || [])) {
      if (p.propType !== 'door_portal' && p.propType !== 'stairs_portal') continue;
      if (p.returnToExterior) hasExit = true;
      const destId = p.targetInterior || p.targetWorld;
      if (destId) {
        if (data.parentInteriorId && destId === data.parentInteriorId) {
          hasExit = true;
        }
        if (!registeredWorlds.has(destId)) {
          errors.push(`[A3 Portales] ${rel}: portal "${p.id}" apunta a destino no registrado en worlds.js: "${destId}".`);
        } else {
          const destPath = registeredWorlds.get(destId);
          if (!fs.existsSync(destPath)) {
            errors.push(`[A3 Portales] ${rel}: archivo destino faltante para "${destId}": ${destPath}`);
          }
        }
      }
    }

    if (isInteriorOrCave && !hasExit) {
      errors.push(`[A3 Portales] ${rel}: interior/cueva carece de salida (door_portal returnToExterior o stairs_portal a parentInteriorId).`);
    }
  }
}

/**
 * Auditoría 4: Presupuesto Lumínico (≤8 por viewport 640×360) y Paleta Prohibida.
 */
function auditLightingAndPalette(levels, errors) {
  const { maxActivePerViewport, viewportWidth, viewportHeight, minRadius, maxRadius, minIntensity, maxIntensity } = lightingReg.limits;

  for (const { rel, data } of levels) {
    const lights = (data.lights || []).filter((l) => (l.type || 'radial_spot') !== 'emissive_exempt');
    for (const l of lights) {
      if ((l.type || 'radial_spot') === 'radial_spot') {
        if (typeof l.radius === 'number' && (l.radius < minRadius || l.radius > maxRadius)) {
          errors.push(`[A4 Luz] ${rel}: radio fuera de rango (${l.radius}; permitido ${minRadius}..${maxRadius}).`);
        }
        if (typeof l.intensity === 'number' && (l.intensity < minIntensity || l.intensity > maxIntensity)) {
          errors.push(`[A4 Luz] ${rel}: intensidad fuera de rango (${l.intensity}; permitido ${minIntensity}..${maxIntensity}).`);
        }
      }
    }

    // Verificar ventana máxima centrada en cada luz (excluyendo duplicado exacto nocturno/diurno)
    for (const anchor of lights) {
      const x0 = (anchor.x || 0) - viewportWidth * 0.5;
      const y0 = (anchor.y || 0) - viewportHeight * 0.5;
      const x1 = x0 + viewportWidth;
      const y1 = y0 + viewportHeight;
      let count = 0;
      for (const other of lights) {
        if (other.onlyAtNight && anchor.onlyAtNight === false) continue;
        const r = other.radius || 0;
        if ((other.x || 0) + r >= x0 && (other.x || 0) - r <= x1 && (other.y || 0) + r >= y0 && (other.y || 0) - r <= y1) {
          count++;
        }
      }
      if (count > maxActivePerViewport) {
        errors.push(`[A4 Luz] ${rel}: exceso de luces simultáneas (${count} > ${maxActivePerViewport}) cerca de (${anchor.x},${anchor.y}).`);
        break;
      }
    }

    // Validación física de luces en interiores: sin encimado ni luces flotantes sin emisor
    if (data.spaceType === 'interior') {
      const radialSpots = lights.filter((l) => (l.type || 'radial_spot') === 'radial_spot');
      for (let i = 0; i < radialSpots.length; i++) {
        const a = radialSpots[i];
        for (let j = i + 1; j < radialSpots.length; j++) {
          const b = radialSpots[j];
          // No comparar luz exclusivamente nocturna contra una diurna si no coexisten por turno opuesto
          if (Boolean(a.onlyAtNight) !== Boolean(b.onlyAtNight)) continue;
          const dist = Math.hypot((a.x || 0) - (b.x || 0), (a.y || 0) - (b.y || 0));
          if (dist < 36) {
            errors.push(`[A4 Luz] ${rel}: luces encimadas (<36px, ${Math.round(dist)}px) entre (${a.x},${a.y}) y (${b.x},${b.y}).`);
          }
        }

        // Anclaje físico: debe tener fixtureId válido o estar a <=64px de un prop, ventana o tragaluz
        const anchors = [];
        for (const p of (data.props || [])) {
          const reg = propsReg.props[p.propType];
          anchors.push({
            id: p.id,
            x: p.x + (reg ? reg.width * 0.5 : 16),
            y: p.y + (reg ? reg.height * 0.5 : 16)
          });
        }
        for (const ws of (data.windowShafts || [])) {
          if (Array.isArray(ws.points) && ws.points.length >= 2) {
            anchors.push({
              id: ws.id,
              x: (ws.points[0][0] + ws.points[1][0]) * 0.5,
              y: ws.points[0][1]
            });
          }
        }
        for (const ww of (data.wallWindows || [])) {
          const ts = data.tileSize || 32;
          anchors.push({
            id: ww.id,
            x: (ww.col + (ww.widthTiles || 2) * 0.5) * ts,
            y: ((ww.row || 0) + 1.5) * ts
          });
        }
        for (const n of (data.entities || [])) {
          anchors.push({ id: n.id, x: n.x + 16, y: n.y + 16 });
        }

        const matchedById = a.fixtureId && anchors.some((anc) => anc.id === a.fixtureId);
        const matchedByDist = anchors.some((anc) => Math.hypot((a.x || 0) - anc.x, (a.y || 0) - anc.y) <= 64);
        if (!matchedById && !matchedByDist) {
          errors.push(`[A4 Luz] ${rel}: luz flotante sin emisor físico (prop/ventana/tragaluz <=64px) en (${a.x},${a.y})${a.id ? ` [${a.id}]` : ''}.`);
        }
      }
    }
  }

  // Verificar hexes prohibidos en reglas `.showcase-*` de ui.css
  const cssPath = path.join(ROOT, 'src', 'ui', 'ui.css');
  if (fs.existsSync(cssPath)) {
    const css = fs.readFileSync(cssPath, 'utf8');
    const showcaseBlock = css.match(/\.showcase-[^{]*\{[^}]*\}/g) || [];
    const forbiddenSet = new Set(paletteReg.forbiddenHexes.map((h) => h.toUpperCase()));
    for (const block of showcaseBlock) {
      const hexes = block.match(/#[0-9A-Fa-f]{6}/g) || [];
      for (const hx of hexes) {
        if (forbiddenSet.has(hx.toUpperCase())) {
          errors.push(`[A4 Paleta] src/ui/ui.css: color prohibido ${hx} encontrado en bloque .showcase-*.`);
        }
      }
    }
  }

}

/**
 * Auditoría 5: Monotonicidad de Curva de Escalada (armas/escudos/materiales).
 */
async function auditProgressionCurve(errors) {
  try {
    const weaponsMod = await import(pathToFileURL(path.join(ROOT, 'src', 'data', 'weapons.js')).href);
    const shieldsMod = await import(pathToFileURL(path.join(ROOT, 'src', 'data', 'shields.js')).href);

    if (Array.isArray(weaponsMod.WEAPON_UPGRADE_CURVE)) {
      const curve = weaponsMod.WEAPON_UPGRADE_CURVE;
      for (let i = 0; i < curve.length; i++) {
        const cur = curve[i];
        if (cur.materialId && !materialsReg.materials[cur.materialId]) {
          errors.push(`[A5 Curva] WEAPON_UPGRADE_CURVE Nv.${cur.level}: material inexistente "${cur.materialId}".`);
        } else if (cur.materialId) {
          const mat = materialsReg.materials[cur.materialId];
          if (mat.worldOrderIndex > cur.reqWorldIndex) {
            errors.push(`[A5 Curva] WEAPON_UPGRADE_CURVE Nv.${cur.level}: material "${cur.materialId}" (Mundo ${mat.worldOrderIndex}) antes de Mundo ${cur.reqWorldIndex}.`);
          }
        }
        if (i > 0) {
          const prev = curve[i - 1];
          if (!(cur.damage > prev.damage)) {
            errors.push(`[A5 Curva] Espada daño no creciente: Nv.${prev.level} (${prev.damage}) -> Nv.${cur.level} (${cur.damage}).`);
          }
          if (cur.essenceCost > 0 && prev.essenceCost > 0 && cur.essenceCost < prev.essenceCost) {
            errors.push(`[A5 Curva] Espada coste decreciente: Nv.${prev.level} (${prev.essenceCost}) -> Nv.${cur.level} (${cur.essenceCost}).`);
          }
        }
      }
    }

    if (Array.isArray(shieldsMod.SHIELD_UPGRADE_CURVE)) {
      const curve = shieldsMod.SHIELD_UPGRADE_CURVE;
      for (let i = 0; i < curve.length; i++) {
        const cur = curve[i];
        if (cur.materialId && !materialsReg.materials[cur.materialId]) {
          errors.push(`[A5 Curva] SHIELD_UPGRADE_CURVE Nv.${cur.level}: material inexistente "${cur.materialId}".`);
        }
        if (i > 0) {
          const prev = curve[i - 1];
          if (!(cur.maxGuard > prev.maxGuard)) {
            errors.push(`[A5 Curva] Escudo postura no creciente: Nv.${prev.level} (${prev.maxGuard}) -> Nv.${cur.level} (${cur.maxGuard}).`);
          }
          if (!(cur.posture_drain_rate < prev.posture_drain_rate)) {
            errors.push(`[A5 Curva] Escudo drenaje no decreciente: Nv.${prev.level} (${prev.posture_drain_rate}) -> Nv.${cur.level} (${cur.posture_drain_rate}).`);
          }
        }
      }
    }
  } catch (err) {
    errors.push(`[A5 Curva] Error al importar catálogos de armas/escudos: ${err.message}`);
  }
}

/**
 * Auditoría 6: Cumplimiento `responsive-game-hud` en CSS.
 */
function auditResponsiveCss(errors) {
  const cssPath = path.join(ROOT, 'src', 'ui', 'ui.css');
  if (!fs.existsSync(cssPath)) return;
  const css = fs.readFileSync(cssPath, 'utf8');

  if (!/@media\s*\(\s*max-aspect-ratio\s*:\s*1\s*\/\s*1\s*\)/.test(css)) {
    errors.push('[A6 CSS] Falta breakpoint @media (max-aspect-ratio: 1/1) en src/ui/ui.css.');
  }

  // Verificar que los bloques showcase periféricos tengan transform-origin cuando existan
  if (css.includes('.showcase-header-left')) {
    const cornerSelectors = [
      '.showcase-header-left',
      '.showcase-header-right',
      '.showcase-cta-cluster'
    ];
    for (const sel of cornerSelectors) {
      const re = new RegExp(`\\${sel}\\s*\\{[^}]*\\}`, 'g');
      const matches = css.match(re) || [];
      const hasOrigin = matches.some((m) => m.includes('transform-origin'));
      if (!hasOrigin) {
        errors.push(`[A6 CSS] ${sel} debe definir transform-origin explícito acorde a su esquina.`);
      }
    }
    const ribbonMatches = css.match(/\.showcase-status-ribbon\s*\{[^}]*\}/g) || [];
    for (const blk of ribbonMatches) {
      if (/left\s*:\s*50%/.test(blk)) {
        errors.push('[A6 CSS] .showcase-status-ribbon no debe usar left: 50%; usar anclas separadas left + right + max-width.');
      }
    }
  }

}

/**
 * Auditoría 7: Protección Zero-GC en bucles críticos de renderizado y actualización.
 */
function auditZeroGcHotLoops(errors) {
  const dirs = [
    path.join(ROOT, 'src', 'render'),
    path.join(ROOT, 'src', 'systems'),
    path.join(ROOT, 'src', 'ui', 'stages')
  ];
  const forbidden = /\b(new\s+Array|new\s+Map|new\s+Set|createRadialGradient)\s*\(/;

  for (const dir of dirs) {
    for (const file of walkFiles(dir, '.js')) {
      const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
      let inHotMethod = false;
      let braceDepth = 0;
      let methodName = '';

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const trimmed = line.trim();
        if (trimmed.startsWith('//') || trimmed.startsWith('*')) continue;

        if (!inHotMethod) {
          const m = trimmed.match(/^(?:update|render|drawFrame|compositeTo)\s*\([^)]*\)\s*\{/);
          if (m) {
            inHotMethod = true;
            methodName = trimmed.split('(')[0];
            braceDepth = (line.match(/\{/g) || []).length - (line.match(/\}/g) || []).length;
            continue;
          }
        } else {
          if (forbidden.test(line)) {
            const rel = path.relative(ROOT, file);
            errors.push(`[A7 Zero-GC] ${rel}:${i + 1} (${methodName}): alocación prohibida en hot-loop -> "${trimmed}".`);
          }
          braceDepth += (line.match(/\{/g) || []).length - (line.match(/\}/g) || []).length;
          if (braceDepth <= 0) {
            inHotMethod = false;
            braceDepth = 0;
          }
        }
      }
    }
  }

}

/**
 * Auditoría 8: Accesibilidad de QTEs/Minijuegos.
 */
function auditQteAccessibility(errors) {
  const qteUsers = [
    path.join(ROOT, 'src', 'ui', 'CaveMinigameOverlay.js'),
    path.join(ROOT, 'src', 'ui', 'BossClimaxOverlay.js')
  ];
  for (const file of qteUsers) {
    if (!fs.existsSync(file)) continue;
    const txt = fs.readFileSync(file, 'utf8');
    const rel = path.relative(ROOT, file);
    if (!txt.includes('getEffectiveWindow') && !txt.includes('assistEnabled')) {
      errors.push(`[A8 QTE] ${rel}: no consulta getEffectiveWindow() ni assistEnabled.`);
    }
    if (!txt.includes('keydown') || (!txt.includes('mousedown') && !txt.includes('pointerdown') && !txt.includes('click'))) {
      errors.push(`[A8 QTE] ${rel}: debe soportar entrada de teclado y puntero/táctil.`);
    }
  }
}

async function runSelfTest() {
  console.log('[validate --self-test] Sembrando errores controlados en memoria...');
  const errs = [];
  const fakeLevels = [
    {
      rel: 'test_invalid_prop.json',
      data: {
        id: 'test_invalid',
        isInterior: true,
        cols: 12,
        rows: 10,
        tileSize: 32,
        layoutPreset: 'interior_room',
        playerSpawn: { x: 64, y: 64 },
        props: [{ id: 'bad', propType: 'nonexistent_prop_xyz', x: 100, y: 100 }],
        lights: [],
        entities: []
      }
    }
  ];
  auditSchemaAndRegistries(fakeLevels, errs);
  auditBfsAccessibility(fakeLevels, errs);
  const caughtProp = errs.some((e) => e.includes('nonexistent_prop_xyz'));
  const caughtBfs = errs.some((e) => e.includes('playerSpawn'));
  if (caughtProp && caughtBfs) {
    console.log('[validate --self-test] OK: Detectados prop inválido y playerSpawn bloqueado.');
    process.exit(0);
  }
  console.error('[validate --self-test] FALLO:', errs);
  process.exit(1);
}

async function main() {
  if (process.argv.includes('--self-test')) {
    await runSelfTest();
    return;
  }

  const levelFiles = walkFiles(path.join(ROOT, 'src', 'data', 'levels'), '.json');
  const levels = levelFiles.map((file) => ({
    file,
    rel: path.relative(ROOT, file).replace(/\\/g, '/'),
    data: JSON.parse(fs.readFileSync(file, 'utf8'))
  }));

  const registeredWorlds = parseRegisteredWorldIds();
  const errors = [];

  auditSchemaAndRegistries(levels, errors);
  auditBfsAccessibility(levels, errors);
  auditPortals(levels, registeredWorlds, errors);
  auditLightingAndPalette(levels, errors);
  await auditProgressionCurve(errors);
  auditResponsiveCss(errors);
  auditZeroGcHotLoops(errors);
  auditQteAccessibility(errors);

  if (errors.length > 0) {
    console.error(`\n[validate] FALLO — ${errors.length} error(es) encontrado(s):\n`);
    for (const err of errors) {
      console.error('  ✗', err);
    }
    process.exit(1);
  }

  console.log(`[validate] OK — 8 auditorías aprobadas en ${levels.length} niveles.`);
}

main();
