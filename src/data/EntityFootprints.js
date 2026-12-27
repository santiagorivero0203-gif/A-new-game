/**
 * @module EntityFootprints
 * @description Fuente única de verdad para dimensiones reales, anclaje 2.5D y modelo de 3 cajas
 * (`solidBox`, `clearanceBox`, `canopyBox`) compartida entre el Motor de Juego (`Entity`,
 * `InteractableProp`, `Tree`, `House`, `NPC`, `Enemy`), el Validador Espacial y la Forja de Mundos.
 *
 * Convención unificada:
 * - Props, estructuras, árboles, arbustos, casas, NPCs, enemigos y zonas usan `(x, y)`
 *   como esquina superior izquierda base (`anchor: 'top-left'`).
 * - `Tree` y `House` ajustan su esquina real según `heightScale` / `storyProfile` manteniendo
 *   alineada su base física con la coordenada base de diseño.
 * - Marcadores puntuales (`playerSpawn`, `arenaCenter`, `lights`) usan `(x, y)` central.
 *
 * @author Be a Legend Team
 * @version 2.0.0
 */

import { InteractableProp } from '../entities/InteractableProp.js';

/**
 * Calcula las dimensiones reales y el desplazamiento de anclaje de un árbol (`Tree.js`).
 * @param {Object} [item={}]
 * @returns {{ x: number, y: number, width: number, height: number, heightScale: number, trunkW: number, trunkH: number }}
 */
export function resolveTreeGeometry(item = {}) {
  const rawX = Number(item?.x) || 0;
  const rawY = Number(item?.y) || 0;
  const autoTier = Math.abs(Math.round(rawX / 64) * 7 + Math.round(rawY / 64) * 11) % 5;
  const heightScale = typeof item?.heightScale === 'number'
    ? Math.max(0.72, Math.min(1.32, item.heightScale))
    : (autoTier === 0 ? 0.78 : autoTier === 4 ? 1.24 : 1.0);
  const baseW = 84;
  const baseH = 98;
  const width = Math.round(baseW * heightScale);
  const height = Math.round(baseH * heightScale);
  const x = rawX - Math.round((width - baseW) * 0.5);
  const y = rawY - (height - baseH);
  const clampedS = Math.min(1.15, Math.max(0.8, heightScale));
  const trunkW = Math.round(24 * clampedS);
  const trunkH = Math.round(18 * clampedS);
  return { x, y, width, height, heightScale, trunkW, trunkH };
}

/**
 * Calcula las dimensiones reales y el desplazamiento de anclaje de un edificio (`House.js`).
 * @param {Object} [item={}]
 * @returns {{ x: number, y: number, width: number, height: number, storyProfile: string }}
 */
export function resolveHouseGeometry(item = {}) {
  const rawX = Number(item?.x) || 0;
  const rawY = Number(item?.y) || 0;
  const bt = item?.buildingType || 'cottage';
  const autoProfile = bt === 'civic' ? 'tall' : (bt === 'cottage' ? 'low' : 'standard');
  const storyProfile = item?.storyProfile || autoProfile;
  const width = storyProfile === 'tall' ? 176 : (storyProfile === 'low' ? 156 : 168);
  const height = storyProfile === 'tall' ? 186 : (storyProfile === 'low' ? 136 : 152);
  const x = rawX - Math.round((width - 168) * 0.5);
  const y = rawY - (height - 152);
  return { x, y, width, height, storyProfile };
}

/**
 * Retorna la huella lógica (`width`, `height`, `anchor`) de un objeto del nivel.
 * @param {string} category
 * @param {Object} [item={}]
 * @returns {{ width: number, height: number, anchor: 'top-left'|'center' }}
 */
export function getObjectFootprint(category, item = {}) {
  switch (category) {
    case 'player':
    case 'arena':
      return { width: 32, height: 32, anchor: 'center' };

    case 'lights':
      return { width: 24, height: 24, anchor: 'center' };

    case 'solidColliders':
    case 'stealthZones':
      return {
        width: Math.max(16, Number(item.width) || 64),
        height: Math.max(16, Number(item.height) || 64),
        anchor: 'top-left'
      };

    case 'props': {
      const dims = InteractableProp._getDimensions(item.propType || 'cliff_rock', item);
      return { width: dims.w, height: dims.h, anchor: 'top-left' };
    }

    case 'clearingTrees': {
      const g = resolveTreeGeometry(item);
      return { width: g.width, height: g.height, anchor: 'top-left' };
    }

    case 'foliage':
      return { width: 48, height: 44, anchor: 'top-left' };

    case 'entities': {
      if (item.type === 'house') {
        const g = resolveHouseGeometry(item);
        return { width: g.width, height: g.height, anchor: 'top-left' };
      }
      return { width: 32, height: 32, anchor: 'top-left' };
    }

    default:
      return {
        width: Math.max(16, Number(item.width) || 32),
        height: Math.max(16, Number(item.height) || 32),
        anchor: 'top-left'
      };
  }
}

/**
 * Calcula la caja delimitadora visual exacta y el centro geométrico de un objeto del nivel.
 * @param {string} category
 * @param {Object} item
 * @returns {{ x: number, y: number, width: number, height: number, cx: number, cy: number, anchor: 'top-left'|'center' }}
 */
export function getObjectBounds(category, item = {}) {
  if (category === 'clearingTrees') {
    const g = resolveTreeGeometry(item);
    return {
      x: g.x,
      y: g.y,
      width: g.width,
      height: g.height,
      cx: g.x + g.width * 0.5,
      cy: g.y + g.height * 0.5,
      anchor: 'top-left'
    };
  }
  if (category === 'entities' && item?.type === 'house') {
    const g = resolveHouseGeometry(item);
    return {
      x: g.x,
      y: g.y,
      width: g.width,
      height: g.height,
      cx: g.x + g.width * 0.5,
      cy: g.y + g.height * 0.5,
      anchor: 'top-left'
    };
  }

  const fp = getObjectFootprint(category, item);
  const rawX = Number(item?.x) || 0;
  const rawY = Number(item?.y) || 0;

  if (fp.anchor === 'center') {
    const x = rawX - fp.width / 2;
    const y = rawY - fp.height / 2;
    return { x, y, width: fp.width, height: fp.height, cx: rawX, cy: rawY, anchor: fp.anchor };
  }

  return {
    x: rawX,
    y: rawY,
    width: fp.width,
    height: fp.height,
    cx: rawX + fp.width / 2,
    cy: rawY + fp.height / 2,
    anchor: fp.anchor
  };
}

/**
 * Modelo matemático de 3 cajas espaciales para auditoría de mapas y prevención de solapamientos:
 * - `solidBox`: huella física real del tronco/cimiento/base en colisión AABB.
 * - `clearanceBox`: anillo de tránsito libre (`solidBox` expandido por `clearancePx`, 20 px por defecto).
 * - `canopyBox`: volumen aéreo 2.5D de copa o tejado que jamás debe tapar objetos interactivos/NPCs.
 * @param {string} category
 * @param {Object} item
 * @param {number} [clearancePx=20]
 * @returns {{ solidBox: Object, clearanceBox: Object, canopyBox: Object }}
 */
export function getObjectThreeBoxes(category, item = {}, clearancePx = 20) {
  let solidBox;
  let canopyBox;

  if (category === 'clearingTrees') {
    const g = resolveTreeGeometry(item);
    const sx = g.x + Math.round((g.width - g.trunkW) * 0.5);
    const sy = g.y + g.height - g.trunkH - 2;
    solidBox = { x: sx, y: sy, width: g.trunkW, height: g.trunkH };
    canopyBox = { x: g.x + 6, y: g.y + 4, width: Math.max(16, g.width - 12), height: Math.max(24, g.height - g.trunkH - 4) };
  } else if (category === 'entities' && item?.type === 'house') {
    const g = resolveHouseGeometry(item);
    const hbW = Math.round(g.width - 28);
    const hbH = 54;
    solidBox = { x: g.x + 14, y: g.y + g.height - hbH - 6, width: hbW, height: hbH };
    canopyBox = { x: g.x + 4, y: g.y, width: g.width - 8, height: Math.max(40, g.height - hbH) };
  } else {
    const b = getObjectBounds(category, item);
    solidBox = { x: b.x, y: b.y, width: b.width, height: b.height };
    canopyBox = { x: b.x, y: b.y, width: b.width, height: b.height };
  }

  const clearanceBox = {
    x: solidBox.x - clearancePx,
    y: solidBox.y - clearancePx,
    width: solidBox.width + clearancePx * 2,
    height: solidBox.height + clearancePx * 2
  };
  return { solidBox, clearanceBox, canopyBox };
}
