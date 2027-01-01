/**
 * @file prop-render-safety.test.mjs
 * @description Pruebas de regresión deterministas para evitar pantalla negra por métodos
 * indefinidos en `InteractableProp.draw()`, verificar que el sprite gris de interacción
 * esté desactivado en `Player` y asegurar la distribución clásica del Taller del Herrero.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { InteractableProp } from '../src/entities/InteractableProp.js';
import { Player } from '../src/entities/Player.js';
import { CelSpriteAtlas } from '../src/render/CelSpriteAtlas.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function createMockCtx() {
  const noop = () => {};
  return {
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    imageSmoothingEnabled: false,
    font: '10px sans-serif',
    textAlign: 'left',
    textBaseline: 'top',
    save: noop,
    restore: noop,
    translate: noop,
    scale: noop,
    rotate: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    arc: noop,
    ellipse: noop,
    rect: noop,
    roundRect: noop,
    fill: noop,
    stroke: noop,
    fillRect: noop,
    strokeRect: noop,
    clearRect: noop,
    drawImage: noop,
    setLineDash: noop,
    fillText: noop,
    measureText: (txt) => ({ width: String(txt || '').length * 6 })
  };
}

test('InteractableProp.draw() no lanza errores con playerNearby=true para todos los props del registro', () => {
  const regPath = path.join(ROOT, 'src', 'data', 'registries', 'props.registry.json');
  const reg = JSON.parse(fs.readFileSync(regPath, 'utf8'));
  const propTypes = Object.keys(reg.props || {});
  assert.ok(propTypes.length >= 40, 'Se esperaban al menos 40 propTypes registrados');

  const prevTouch = CelSpriteAtlas.isTouchMode;
  const prevDoc = globalThis.document;
  CelSpriteAtlas.isTouchMode = false;
  const ctx = createMockCtx();
  globalThis.document = {
    createElement: (tag) => {
      if (tag === 'canvas') {
        return {
          width: 64,
          height: 64,
          getContext: () => createMockCtx()
        };
      }
      return { style: {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false } };
    }
  };

  try {
    for (const propType of propTypes) {
      const prop = new InteractableProp({
        id: `test_${propType}`,
        propType,
        x: 120,
        y: 120,
        label: `Prueba ${propType}`,
        stairDirection: 'down'
      });
      prop.playerNearby = true;
      assert.doesNotThrow(() => {
        prop.draw(ctx);
      }, `InteractableProp.draw() falló para propType="${propType}"`);
    }
  } finally {
    CelSpriteAtlas.isTouchMode = prevTouch;
    globalThis.document = prevDoc;
  }
});

test('Player.triggerInteractionPose es no-op y conserva interactionPose en null', () => {
  const player = new Player(100, 100);
  player.triggerInteractionPose('interact_reach', 0.65);
  assert.equal(player.interactionPose, null);
  assert.equal(player.interactionPoseTimer, 0);

  player.triggerInteractionPose('kneel_tend', 0.75);
  assert.equal(player.interactionPose, null);
  assert.equal(player.interactionPoseTimer, 0);
});

test('interior_forge_workshop.json conserva la distribución clásica abierta 22x16 con acceso a b1', () => {
  const forgePath = path.join(ROOT, 'src', 'data', 'levels', 'interiors', 'interior_forge_workshop.json');
  const forge = JSON.parse(fs.readFileSync(forgePath, 'utf8'));

  assert.equal(forge.cols, 22);
  assert.equal(forge.rows, 16);
  assert.equal(forge.layoutPreset, 'interior_room');
  assert.equal(forge.terrainGrid, undefined, 'No debe tener terrainGrid divisor de múltiples cuartos');
  assert.equal(forge.elevationZones, undefined, 'No debe tener elevationZones de dos plantas');

  const propIds = new Set((forge.props || []).map((p) => p.id));
  for (const required of [
    'forge_exit',
    'forge_rug',
    'forge_hearth',
    'forge_anvil',
    'forge_quench',
    'forge_rack',
    'forge_table',
    'forge_mural',
    'forge_chest',
    'forge_stairs_b1'
  ]) {
    assert.ok(propIds.has(required), `Falta el prop requerido "${required}" en interior_forge_workshop.json`);
  }

  const spawnIds = new Set((forge.spawnPoints || []).map((sp) => sp.id));
  assert.ok(spawnIds.has('default'));
  assert.ok(spawnIds.has('from_b1'));

  const borin = (forge.entities || []).find((e) => e.id === 'forge_interior_smith');
  assert.ok(borin, 'Falta el NPC Maestro Borin');
  assert.equal(borin.x, 336);
  assert.equal(borin.y, 144);
});
