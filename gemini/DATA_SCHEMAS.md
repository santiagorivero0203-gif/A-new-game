# 📊 Esquemas de Datos y Persistencia Data-Driven

> **Resumen Técnico:** Contratos JSON y objetos JavaScript que definen el balance, equipamiento, diseño de niveles y persistencia en disco del juego.

---

## 1. Catálogo de Armas (`src/data/weapons.js`)

Cada arma en el objeto `WEAPONS` implementa la siguiente estructura:

```js
export const WEAPONS = {
  [weaponId]: {
    id: 'string',            // Identificador único (ej: 'training_sword')
    name: 'string',          // Nombre en pantalla para el Santuario
    damage: number,          // Daño base infligido por tajo
    recoveryTime: number,    // Tiempo de enfriamiento post-ataque en segundos (ej: 0.16)
    duration: number,        // Duración de la ventana de daño del swing (ej: 0.20)
    knockback: number,       // Fuerza de retroceso en píxeles (ej: 32)
    lungeForce: number,      // Desplazamiento 'Push-Forward' hacia el enemigo (ej: 10)
    energyOnHit: number,     // Energía Elemental restaurada por impacto conectado (ej: 6)
    element: 'string',       // Elemento base (usualmente 'physical')
    description: 'string'    // Descripción para el Códice / Santuario
  }
};
```

---

## 2. Catálogo de Escudos (`src/data/shields.js`)

Cada escudo en el objeto `SHIELDS` implementa:

```js
export const SHIELDS = {
  [shieldId]: {
    id: 'string',                    // Identificador único (ej: 'wooden_shield')
    name: 'string',                  // Nombre visible
    posture_drain_rate: number,      // Multiplicador de consumo de postura (1.0 = normal, 0.65 = 35% mitigación)
    can_reflect_projectiles: boolean,// Si permite desviar proyectiles en Parry Deportivo
    elemental_weakness: string|null, // Debilidad elemental reactiva ('fuego' o null)
    description: 'string'            // Descripción para la UI
  }
};
```

---

## 3. Estadísticas Base del Jugador (`src/data/PlayerStats.js`)

```js
export const PLAYER_STATS = {
  health: 3,                   // Corazones actuales
  max_health: 3,               // Corazones máximos
  energy: 100,                 // Energía Elemental actual (0 - 100)
  max_energy: 100,             // Energía máxima
  energy_regen_rate: 6,        // Regeneración pasiva de energía por segundo
  guard_meter: 100,            // Medidor de postura/guardia (0 - 100)
  max_guard: 100,              // Postura máxima
  speed: 195,                  // Velocidad de movimiento a pie (px/s)
  
  // Utilidad & Combate
  dash_cost: 10,               // Coste de energía por esquiva
  dash_cooldown_base: 0.40,    // Enfriamiento entre esquivas (s)
  dash_cooldown_upgraded: 0.25,// Enfriamiento con talento 'lightning_step'
  dash_speed: 420,             // Velocidad durante la esquiva (px/s)
  dash_duration: 0.22,         // Duración del desplazamiento y iframes (s)
  heal_cost: 30,               // Coste de Esencia para cura
  heal_cooldown: 1.2,          // Enfriamiento de sanación
  sword_cooldown: 0.08,        // Cooldown base de la espada
  guard_break_duration: 1.8,   // Segundos aturdido si te rompen la postura
  parry_window_base: 0.16,     // Ventana activa de Parry Perfecto (160ms)
  parry_window_upgraded: 0.26  // Ventana activa con talento 'parry_window' (260ms)
};
```

---

## 4. Esquema de Niveles JSON y Catálogo de 4 Mundos (`src/data/worlds.js` y `src/data/levels/*.json`)

Los niveles se agrupan en `src/data/worlds.js` (`WORLDS_CATALOG`, `WORLDS_LIST`) con 4 biomas extensos multi-rama (`112×52` a `120×56` losetas, ~`2.3×` área navegable sin zonas vacías) cargados por `LevelLoader.js` + `Tilemap.js` (Dual-Grid `-16px` y acantilados en Proyección de Gabinete). Cada mundo incluye una aldea principal + puesto fronterizo (`>= 6` edificios), **3 Atalayas temáticas (`watchtower`, `64×120 px`)** que revelan sectores de cartografía (`36` losetas de radio) para el Mapa Regional Completo (`[M]`), mecanismos y compuertas de frontera (`mX_citadel_gate`), pasillos estrechos (`3–4 corridorZones`), Subjefe disperso y Guardián Regional con todos los `world_portal` (`76×76`) y `relic_pedestal` (`56×68`) centrados geométricamente dentro de plazas de losas simétricas (`tile = 5`):

```json
{
  "id": "marsh_of_spores",
  "name": "Mundo 2 · Pantano de Esporas",
  "worldTitle": "Mundo 2 · Pantano de Esporas Bioluminiscentes",
  "biome": "marsh_of_spores",
  "layoutPreset": "marsh_of_spores",
  "weather": "spores",
  "ambientColor": "rgba(13, 38, 52, 0.34)",
  "map": {
    "cols": 54,
    "rows": 36,
    "tileSize": 32
  },
  "playerSpawn": { "x": 220, "y": 628 },
  "arenaCenter": { "x": 1344, "y": 384 },
  "lights": [
    { "x": 512, "y": 448, "radius": 190, "color": "#2dd4bf", "intensity": 0.72, "flickerSpeed": 1.6 }
  ],
  "corridorZones": [
    { "id": "m2_root_corridor", "x": 1248, "y": 592, "width": 176, "height": 96, "label": "Paso de Raíces Oscuras" }
  ],
  "solidColliders": [
    { "x": 0, "y": 0, "width": 1728, "height": 118 }
  ],
  "props": [
    { "propType": "world_portal", "x": 1520, "y": 608, "portalColor": "#fb923c", "targetWorld": "ash_caldera", "worldLabel": "Caldera de Ceniza" },
    { "propType": "broken_statue", "x": 448, "y": 684, "biomeTint": "marsh", "loreTitle": "...", "loreText": "...", "essenceReward": 22 },
    { "propType": "rusted_greatsword", "x": 790, "y": 340, "loreTitle": "...", "loreText": "...", "essenceReward": 18 },
    { "propType": "runic_obelisk", "x": 830, "y": 530, "runeColor": "#2dd4bf", "loreTitle": "...", "loreText": "...", "essenceReward": 30 },
    { "propType": "brambles_barrier", "x": 580, "y": 480, "weakness": "fuego" }
  ],
  "entities": [
    { "type": "enemy", "archetype": "miniboss_weaver", "isMiniBoss": true, "bossId": "miniboss_m2", "element": "plantas", "x": 1560, "y": 616 },
    { "type": "npc", "variant": "blacksmith", "role": "blacksmith", "biome": "marsh_of_spores", "name": "Herrero Kael", "shopTitle": "Forja Palafito", "x": 960, "y": 556 },
    { "type": "npc", "variant": "guard", "role": "guard", "patrolPoints": [{ "x": 800, "y": 656 }, { "x": 864, "y": 656 }], "x": 800, "y": 656 },
    { "type": "house", "biome": "marsh_of_spores", "buildingType": "forge", "label": "Forja del Pantano", "x": 888, "y": 396 }
  ],
  "foliage": [{ "x": 530, "y": 560 }],
  "clearingTrees": [{ "x": 360, "y": 490 }],
  "perimeterConfig": {
    "step": 75,
    "hasOpenRoad": true,
    "roadGapY": [560, 700]
  }
}
```

> [!NOTE]
> Tanto `Tilemap.reconfigureFromLevel()` como `LevelLoader.loadLevel()` normalizan dimensiones desde `levelData.map` o desde la raíz (`cols`, `rows`, `tileSize`), y aceptan tanto `solidColliders` como `colliders`.

---

## 5. Esquema de Habilidades Multi-Rango v5.0 (`skillTreeData.js` y `SkillTreeManager.js`)

El Santuario organiza el árbol simétrico en **48 nodos multi-rango**: **3 Disciplinas × 4 Carriles (`lane: 0..3`) × 4 Tiers (`tier: 0..3`)** con economía calibrada (`essence: 0` al iniciar campaña nueva, curva unificada `18 → 32 → 52 → 85` con `SKILL_RANK_SCALE = 1.32`), reembolso individual por nodo hoja (`refundSkill`) y **Sellos de Maestría** requeridos para los nodos ápice Tier 3 (`reqMasterySeal: 1`):
1. `aegis`: Égida y Parry (`parry_window`, `vital_surge`, `guardian_stride`, `aegis_ward` + derivaciones).
2. `wrath`: Ira del Acero (`blade_tempo`, `dash_cooldown`, `stamina_mastery`/`swift_recovery`, `spellblade_charge` + derivaciones).
3. `relic`: Dominio de la Reliquia (`ember_fan`, `thorn_leech`, `energy_regen`, `polarity_prism` + derivaciones — paridad elemental en Fuego, Raíces, Cinética y Éter).

Cada disciplina exige acumular inversión en su rama (`TIER_POINT_REQUIREMENTS = { 0: 0, 1: 1, 2: 3, 3: 5 }`) además del rango 1 del nodo padre (`dependsOn`), manteniendo los 12 nodos iniciales (`tier: 0`) abiertos a libre elección desde el comienzo.

```js
// Estructura canónica de un nodo en SKILL_TREE_DEFINITIONS (v5.0):
{
  id: 'parry_window',         // ID único (48 nodos simétricos)
  name: 'Reflejos del Guardián',
  tree: 'aegis',              // 'aegis' | 'wrath' | 'relic'
  lane: 0,                    // 0 | 1 | 2 | 3 (4 carriles por disciplina)
  laneTitle: 'GUARDIA',       // Etiqueta superior del carril en el Árbol
  tier: 0,                    // 0..3 (nivel vertical)
  maxRank: 3,                 // Rangos invertibles (1..3); getSkillRank(id) y isMaxRank(id)
  reqTreePoints: 0,           // Puntos totales requeridos en su disciplina (0, 1, 3, 5)
  reqMasterySeal: 0,          // 1 para nodos Maestría Tier 3
  isMastery: false,           // true en nodos Tier 3 de maestría
  svgType: 'shield_parry',    // 48 claves únicas renderizadas por UIManager._getSkillSvgIcon
  badge: 'PARRY',
  inputHint: 'Pulsa [Shift] justo antes del impacto',
  description: 'Descripción narrativa para el inspector.',
  mechanicsText: 'Ventana base 0.16s ➔ hasta 0.28s según rango.',
  cost: 18,                   // Coste base (18 / 32 / 52 / 85) + escalado 1.32^rank / Karma
  costScale: 1.32,
  dependsOn: []               // IDs de nodos previos con rango >= 1 requerido
}
```

---

## 6. Llaves de Persistencia Local (`localStorage`)

Para evitar migraciones rotas o balances inflados de versiones antiguas, el motor utiliza llaves versionadas limpias en `v5`:

| Llave en `localStorage` | Contenido | Gestor Encargado |
| :--- | :--- | :--- |
| `'be_a_legend_campaign_v1'` | Núcleos, mundos visitados/completados, `karmaLevel`, `resolvedLinks`, Votos (`unlockedVows`/`activeVowId`), medallas, obeliscos, cerraduras y rumores. | `ProgressionManager.js` (debounce 400ms). |
| `'be_a_legend_world_memory_v1'` | Deltas compactos por mundo (`_worlds`) y máscaras `Uint32Array` de Niebla de Guerra (`_minimapMasks`). | `WorldMemoryStore.js` (debounce 1200ms). |
| `'be_a_legend_skill_ranks_v5'` | Mapa de rangos por ID (`Record<string, number>`). | `SkillTreeManager.js` (debounce 450ms). |
| `'be_a_legend_mastery_seals_v5'` | Total de Sellos de Maestría obtenidos (`number`). | `SkillTreeManager.js` |
| `'be_a_legend_essence_v3'` | Saldo entero de Esencia Ancestral (`0` al iniciar campaña nueva). | `SkillTreeManager.js` |
| `'be_a_legend_audio_config'` | Preferencias de volumen y mute (`{ muted: boolean }`). | `AudioManager.js` |
| `'be_a_legend_equipment'` | Armas/escudos desbloqueados y equipo activo (`{ unlockedWeapons, unlockedShields, weaponId, shieldId }`). | `EquipmentManager.js` |

---

## 7. Campaña Progresiva de 4 Mundos, Props Lógicos y Arsenal v4.0

### Catálogo de Arsenal Progresivo
* **Armas (`WEAPONS`)**: `training_sword` (16 dmg, base), `thorn_saber` (22 dmg, `finisherEffect: sangrado_espinas`, Mundo 2 Karma), `forge_claymore` (30 dmg, `finisherEffect: armor_break`, Mundo 3 santuario secreto) y `relic_blade` (34 dmg, 0.11s recovery, +6 energía/golpe, Mundo 4 santuario).
* **Escudos (`SHIELDS`)**: `wooden_shield` (1.0x drenaje, débil a `fuego`), `iron_pavise` (0.65x drenaje, ignífugo, Mundo 1 Karma) y `obsidian_aegis` (0.50x drenaje, ignífugo, Mundo 3 Karma).

### Props Sistémicos y Enlaces Lógicos (`InteractableProp.js` + `ProgressionManager.js`)
* **Pedestales Elementales (`relic_pedestal`)**: Desbloquean 1 núcleo por mundo (`Fuego` ➔ `Raíces` ➔ `Embestida` ➔ `Éter`), disparando la animación `core_awakening` y aumentando el *World-State Tiering* (`1..4`).
* **Interruptores y Barreras**: `elemental_brazier` (`Fuego`), `root_totem` (`Raíces`/`Plantas`), `kinetic_barrier` (rompible con `Embestida`/`Éter`), `kinetic_pillar` (`Embestida`), `ether_pylon` (`Éter`), `runic_gate` (abierta al cumplirse su arreglo `sealedBy` mediante haz `logic_beam`), `weapon_shrine` y `hazard_vent` (`spore_pool`, `magma_geyser`, `storm_coil`).
* **Orden Canónico de Campaña (`CAMPAIGN_WORLD_ORDER`)**:
  1. `cave_exit_intro` (`56×38`) — Núcleo: `Fuego` | Jefe: `boss_bramble` (`boss_m1`)
  2. `marsh_of_spores` (`58×40`) — Núcleo: `Raíces` | Jefe: `boss_spore` (`boss_m2`)
  3. `ash_caldera` (`58×40`) — Núcleo: `Embestida` | Jefe: `boss_forge` (`boss_m3`)
  4. `astral_citadel` (`60×40`) — Núcleo: `Éter` | Jefe: `boss_astral` (`boss_m4`)

---

## 8. Esquemas de Evolución (`elevationZones`, `cameraVolumes`, Props de Diario y Tiempo)

* **Persistencia adicional:** `'be_a_legend_journal_v1'` (`{ chronicle, sketches, bestiary, relics, unreadCount }`) gestionada por [`JournalSystem.js`](file:///c:/Users/user/Desktop/video%20proyectos/Be%20a%20legend/src/systems/JournalSystem.js).
* **`elevationZones[]`:** `{ id, x1, y1, x2, y2, level }` (normalizado en `LevelSchema.js`; horneado en `Tilemap._buildElevationGrid()`, que también tolera `x/y/width/height`).
* **`cameraVolumes[]`:** `{ id, type: 'vista'|'arena'|'corridor', x1, y1, x2, y2, offsetX, offsetY }`.
* **Nuevos props interactivos (`InteractableProp.js`):**
  * `campfire_clock` (`48×48`): descansa (`+1 ♥`), avanza la fase de `WorldClock` y añade entrada de Crónica.
  * `ancient_mural` (`56×56`): desbloquea boceto SVG (`sketchKind`) en el Diario `[O]` (`+15 ✦`).
  * `solar_seal` (`48×56`): se activa en su `requiredPhase` (`night`/`forge`/`eclipse`) o con `requiredElement`, otorga `+24 ✦` y dispara `triggerSeamlessBeat`.
* **Etiquetas químicas en props:** `flammable`, `metallic`, `breakable`, `rootable`, `light_reflective`.

---

## 9. Interiores/Cuevas, Nuevos Props Animados e Ilustraciones de Diario

* **Sub-zonas (`src/data/levels/interiors/*.json`):** `layoutPreset: 'interior_room' | 'cave_grotto'` con `isInterior: true` y paletas `interior_wood`, `interior_forge`, `cave_grotto`, `cave_mycelium`, `cave_basalt`, `cave_astral`.
* **Props añadidos en `InteractableProp.js`:** `signpost`, `banner_pole`, `stone_lantern` (encendido nocturno automático vía `WorldClock`), `water_fountain`, `treasure_chest` (recompensa por `#hud-reward-feed`) y `door_portal` (`house_door | cave_entrance | exit_mat`).
* **Assets recortados `2×2`:** `public/assets/journal/*.png` (8 ilustraciones a lápiz grafito para el Diario `[O]` sobre pergamino `#EAE2D3`) y `public/assets/icons/*.png` (8 íconos 2D mate de armas, escudo y núcleos elementales).



---

## Actualización v3.0 — Registros Cerrados, LevelSchema v3 y Blueprints

- **Versión de esquema:** `SCHEMA_VERSION = 3` (`src/data/LevelSchema.js`), con migración retrocompatible automática desde v2.
- **Nuevos campos:** `spaceType` (`overworld | interior | dungeon | cave`), `cameraClampMode` (`free | center_void | clamped_scroll`), `atmosphereProfileId`, `acousticsPreset`, `karmaPropRules`, `windowShafts`, `airlockConfig`.
- **Registros cerrados (`src/data/registries/`):** `palette.registry.json`, `tiles.registry.json`, `props.registry.json` (58 `propType`), `lighting.registry.json`, `materials.registry.json`.
- **Blueprints y pipeline:** Los nuevos interiores residen en `blueprints/interiors/*.blueprint.json` y se compilan con `npm run level:compile` -> `src/data/levels/interiors/*.json`.
- **Gatekeeper:** `npm run validate` (`scripts/validate-game-data.mjs`) ejecuta 8 auditorías bloqueantes (esquema/catálogos, BFS, portales, presupuesto lumínico ≤8 y paleta, monotonicidad de curva Nv. 1–9 / 1–8, CSS responsivo, Zero-GC en hot-loops y accesibilidad QTE). `npm run check` ejecuta `validate` + `vite build`.
- **Escalada unificada:** `WEAPON_UPGRADE_CURVE` (Nv. 1–9) y `SHIELD_UPGRADE_CURVE` (Nv. 1–8) + 4 `ELEMENTAL_TEMPERS` intercambiables (`temper_ember`, `temper_sap`, `temper_wind`, `temper_obsidian`).


## Actualización v3.1 — Cuartos, Plantas, Elevación 2.5D y Luces Ancladas

- **Nuevos campos en `LevelSchema` v3:** `rooms` (`{ id, name, subtitle?, boundsTiles?, x1, y1, x2, y2, elevation? }`), `floorIndex` (`-1`, `0`, `1`), `parentInteriorId`, `requiresTorch`, `wallWindows` (`{ id, col, row, widthTiles, style }`).
- **8 nuevos `propType` en `props.registry.json` (total: 66):** `wall_sconce`, `wall_window`, `floor_skylight`, `stairs_portal`, `reading_lectern`, `tall_bookshelf`, `interior_balustrade`, `interior_arch`.
- **Compilador `scripts/compile-level.mjs` v2:** soporta `interiorWalls` (con `archGap` / `archGaps`), `elevationZones`, `stairs` (`tile = 6`), `bridges` (`tile = 4`), `voidRects`, `floorPatches`, múltiples `spawnPoints`, auto-generación de `wallWindows` alineados con `windowShafts`, y anclaje físico obligatorio de luces por `fixtureId`.
- **Validador `scripts/validate-game-data.mjs` (21 niveles):**
  - **A2 BFS 2.5D:** reconstruye `elevationGrid` y exige `tile = 6` o `tile = 4` para cruzar desniveles; valida alcance de todos los `rooms`, `spawnPoints`, NPCs, `door_portal`, `stairs_portal`, cofres y estaciones; detecta props sólidos encimados en interiores.
  - **A3 Portales:** soporta `stairs_portal` bidireccionales y salidas hacia `parentInteriorId`.
  - **A4 Luz Física:** en interiores bloquea luces `radial_spot` encimadas (`< 36 px` en el mismo turno) y luces flotantes sin emisor físico (`fixtureId` o `<= 64 px`).
- **Catálogo de 12 interiores y 4 cuevas 2.5D (`src/data/worlds.js`):**
  - *Gran Biblioteca del Alba* (`interior_grand_library`, `26×18` con dos escalinatas gemelas a galería en U `elev 2`) + planta alta `interior_grand_library_f2` (entradas en `cave_exit_intro` y `astral_citadel`).
  - *Taller del Herrero* (`24×16`, plataforma elevada `elev 2`) + sótano `interior_forge_workshop_b1` (`requiresTorch: true`).
  - *Cabaña de Tarak* (`24×16`, 3 cuartos divididos) + desván `interior_tarak_cabin_f2`.
  - *Botica de la Bruma* (`22×14`, tienda + lab + entresuelo secadero `elev 2`).
  - *Posada del Alba* (`24×16`, cocina + salón + rellano) + planta alta `interior_regional_inn_f2` (3 cuartos + karma).
  - *Estudio del Cartógrafo* (`20×14`, estrado elevado `elev 2` con tragaluz) + torre `interior_cartographer_study_f2`.
  - *Santuario de la Reliquia* (`22×18`, 3 terrazas ascendentes `elev 1 → 2 → 3`, props desacoplados).
  - 4 cuevas `44×40` con `terrainGrid` explícito 2.5D, `requiresTorch: true` y luces ancladas: `cave_ember_grotto`, `cave_mycelium_hollow`, `cave_basalt_vault`, `cave_astral_sanctum`.
