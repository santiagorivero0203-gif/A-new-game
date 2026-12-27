# ☁️ Contexto para Continuar en la Nube — *Be a Legend: El Legado de la Reliquia*

> **Objetivo:** Este archivo resume el estado exacto del repositorio para retomar el desarrollo en cualquier sesión o agente en la nube sin perder contexto ni re-explorar todo el proyecto.
> **Última actualización:** 2026-12-27 · **Rama:** `main` · **HEAD:** `110f3a7`

---

## 1. Identidad del Repositorio y Comandos

* **Repositorio remoto:** `https://github.com/santiagorivero0203-gif/A-new-game.git`
* **Rama principal:** `main` (último commit: `110f3a7 polish(pixel-ui): add ASCII arrow glyphs to bitmap font and remove duplicate vow subtitle`)
* **Stack:** JavaScript moderno (ES Modules nativos), HTML5 Canvas 2D, DOM Overlay CSS3, Web Audio API procedural. **0 dependencias de runtime** (`package.json` solo tiene `vite: ^5.0.0` en `devDependencies`).
* **Comandos rápidos:**
  ```bash
  npm install      # Instalar Vite
  npm run dev      # Servidor local (localhost:5173)
  npm run build    # Compilación de producción (dist/)
  npm run preview  # Previsualizar build
  ```
* **Documentación de referencia obligatoria en el repo:**
  * [`GEMINI.md`](GEMINI.md) — índice rápido y reglas anti-AI slop.
  * [`art-direction.md`](art-direction.md) — paleta 60-30-10, ángulo de luz y técnica.
  * [`gemini/README.md`](gemini/README.md) — `ARCHITECTURE.md`, `COMBAT_AND_ENTITIES.md`, `DATA_SCHEMAS.md`, `LEVEL_EDITOR.md`, `UI_AND_AUDIO.md`, `DEVELOPER_RULES.md`.

---

## 2. Reglas Innegociables y Directorios Prohibidos

1. **Directorios que NUNCA debes leer, modificar ni hacer `git add`:**
   * `"Be a legend - optimizado/"` (carpeta untracked local — mantener fuera de git)
   * `Cinematics/` (JPGs pesados de alta resolución)
   * `revision_esencial/` y `revision_esencial.zip` (backups obsoletos)
   * `dist/` y `node_modules/` (artefactos generados)
2. **Estética y UI:**
   * Paleta base `#0D131C` / `#192330` / `#2F4054` / acento `#D4A349`.
   * **Cero amarillo neón** (`#facc15`, `#fde047`, `#eab308`, `#fef08a`) en `src/ui/ui.css`.
   * Sin tarjetas crema/blancas redondeadas tipo SaaS ni ilustraciones SVG primitivas: usar dioramas pixel-art (`PixelStageCanvas`), spritesheets y CSS modular pizarra-latón.
   * Íconos de UI siempre en SVG limpio geométrico.
3. **Código y rendimiento:**
   * Documentar código nuevo/editado con JSDoc en español (`@param`, `@returns`).
   * **Zero-GC** dentro de `update()` y `render()` (sin allocaciones de objetos/arrays/strings por fotograma; usar `SoAParticlePool`, `EasingLut` y caches reutilizables).
   * Preservar separación estricta: entidades no manipulan DOM; UI se comunica vía contexto / `StateManager`.
   * En Windows PowerShell 5.1 usar `;` y verificar `$LASTEXITCODE` (no `&&`/`||`).

---

## 3. Estado Actual (Plan Maestro v4 Completado y Subido)

### Últimos commits relevantes en `main`
* `110f3a7` — Glifos de flecha ASCII (`<`, `>`, `^`) en fuente bitmap 5×7 y eliminación de subtítulo duplicado en `vow_stele`.
* `ca2d42e` — Alineación de las 4 entradas de cueva sobre acantilados reales, ajuste del puente oeste en `marsh_of_spores` y `font-size: 9px` en `.touch-sub-label`.
* `0380288` — Cierre de overlays pixel-art, QTE de clímax de jefes en 3 actos, pulido de cuevas y sellado de bypasses de compuertas.
* `7e05506` — Limpieza de oclusiones de casas/escaleras, overlaps en agua, ancho de grilla del diario y wrap de prompt de clímax.
* `56e2419` — Overhaul de interiores, cuevas, diario 3D, showcases, QTE y gating de mapa.
* `fabf0f9` — Motor 2.5D real, mundos no-lineales y auditoría lógica v6.0.

### Nuevos módulos y mejoras clave ya integrados en `src/`
* **Motor Pixel-Art / Zero-GC (`src/render/`):**
  * `EasingLut.js` — curvas Zero-GC y LUT solar continua C1 de 96 muestras (`buildWorldClockLut`).
  * `SpriteSheetAnimator.js` — reproductor de tiras horizontales con duraciones asimétricas.
  * `SoAParticlePool.js` — pool contiguo `Float32Array`/`Uint8Array` 2.5D con balística Euler semi-implícita y borrado O(1).
  * `PixelStageCanvas.js` — escenario pixel-art `320×190` con fuente bitmap 5×7 offline (acentos, `ñ`, flechas).
  * `CelSpriteAtlas.js` — strips artesanales de fogata (`192×48`, 4 cuadros), cofre (`240×48`, 5 cuadros), cristales de Esencia (`0|1|2`), antorcha (`48×16`, 4 cuadros), estalactitas/estalagmitas y props (`push_block`, `breakable_crate`). Bandera estática `CelSpriteAtlas.isDarkCave`.
  * `LightManager.js` — bug `camera.position` → `camera.pos` corregido.
  * `Renderer.js` — sombras 2.5D continuas (`drawBuildingShadows`, `drawCanopyShadows`, `drawDynamicActorShadows`) acopladas al ángulo solar y `getNearestLight`.
* **Sistemas (`src/systems/`):**
  * `EssenceOrbSystem.js` — cristales físicos 2.5D (`15/5/1`), rebote en suelo, sombra escalada por altura `z`, absorción magnética críticamente amortiguada, Resonancia de Combate (`×1.0 → ×1.5`) y batch en `#hud-reward-feed`.
  * `CaveAtmosphereSystem.js` — goteras subterráneas Zero-GC (`48` slots), gravedad `540 px/s²`, ondas elípticas `2:1` y motas minerales.
  * `QTEEngine.js` — QTE unificado con modo *Asistencia* persistido (`+40%` ventana), evaluación `gold/silver/bronze/miss` y Remate de Ruptura diegético en combate (solo Élites/Jefes, máx. 1/12s).
  * `WorldClock.js` — LUT continua C1 de 96 muestras (`sunSkewX`, `sunSkewY`, `shadowAlpha`, `lanternsLit`).
  * `CombatManager.js` — incrementa Resonancia de Esencia en Parry Perfecto.
* **UI y Overlays (`src/ui/`):**
  * `OverlayController.js` — control centralizado de foco, pausa/reanudación y aislamiento de `InputManager`.
  * `ObjectActionModal.js` — dioramas pixel-art para `signpost` (tablones tallados), `vow_stele` (monolito biselado de pizarra/latón) y `campfire` (fogata animada + Reloj Solar).
  * `MilestoneShowcase.js` — showcase `260×160` en `PixelStageCanvas` (sin SVGs primitivos).
  * `CaveMinigameOverlay.js` — los 4 minijuegos de mazmorra en `PixelStageCanvas 320×190` @ 60 FPS (*Yunque de las Brasas*, *Corazón de Esporas*, *Monolito de Obsidiana*, *Astrolabio del Eclipse*).
  * `BossClimaxOverlay.js` — secuencia QTE en 3 Actos con estela de corte, calificación graduada y recompensa física de Esencia.
  * `UnchartedJournalOverlay.js` — **Diario de Campo 3D pixel-art** (cuero cosido, esquinas de latón, hojas apiladas, marcapáginas carmesí, giro `rotateY`) con extracción sepia de grafito y revelado progresivo `1.55 s` seguido por un lápiz pixel-art animado + botón **TRAZAR**.
* **Entidades, Mundo y Editor:**
  * `InteractableProp.js` — eliminados rectángulos de luz sobre fogata/farol, cofre 5 cuadros in-world con eyección física en fotograma 2, ofrenda en fogata (`10 ✦` → cura + *Égida de Brasa* 1 golpe), `water_fountain`, `cave_stalactite`, `cave_stalagmite`, `cave_brazier` (persistente), `breakable_crate`, `push_block`, `restoration_site`.
  * `Player.js` — `torchLit` (antorcha encendida automáticamente en cuevas, alternable con `[T]`), absorción `emberShieldHits`, rescate anti-agua/acantilado en `_triggerRelicRebirth`.
  * `Enemy.js` — suelta cristales físicos vía `essenceOrbSystem`, QTE de Remate de Ruptura en Élites/Jefes y ojos legibles en cuevas oscuras.
  * `Tilemap.js` — plazas pintadas antes que puentes y escaleras; puentes/escaleras coherentes sin extremos al agua; canales cerrando bypasses de compuertas en `marsh_of_spores` y `ash_caldera`; afloramientos rocosos para bocas de cueva.
  * `EditorCatalog.js` — registrados `cave_stalactite`, `cave_stalagmite`, `cave_brazier`, `breakable_crate`, `push_block` y `restoration_site`.

---

## 4. Inventario de Niveles (`src/data/levels/`)

* **4 Mundos principales:**
  * `cave_exit_intro.json` (`84×80`) — incluye `restoration_site` (*Gran Farol de la Aldea*), `breakable_crate` y `push_block`.
  * `marsh_of_spores.json` (`86×82`)
  * `ash_caldera.json` (`88×84`)
  * `astral_citadel.json` (`88×84`)
* **Alias / legado:** `starting_clearing.json`
* **6 Interiores / Cuevas (`src/data/levels/interiors/`):**
  * `interior_tarak_cabin.json`, `interior_forge_workshop.json`
  * `cave_ember_grotto.json` (`ambientColor: rgba(8,12,18,0.74)` + estalactitas/estalagmitas/pebeteros/cajas)
  * `cave_mycelium_hollow.json` (`rgba(7,16,18,0.73)`)
  * `cave_basalt_vault.json` (`rgba(14,10,12,0.75)`)
  * `cave_astral_sanctum.json` (`rgba(10,10,22,0.74)`)

---

## 5. Última Verificación Superada (sobre `110f3a7`)

* **Validador espacial estricto (`map_spatial_validator --strict`):** `0` problemas en los 4 mundos (`treesOnRoad: 0`, `canopyOcclusions: 0`, `badBridges: 0`, `badStairs: 0`).
* **Auditoría profunda (`deep_audit`):** `83` módulos JS, `0` imports rotos, `0` ciclos, `0` assets faltantes, `0` superposiciones en los 4 mundos.
* **Pruebas de mundos y sistemas (`verify_worlds_and_systems`):** `17/17` bloques superados.
* **Pruebas de UI y cinemáticas (`verify_ui_and_cinematics`):** todas las aserciones superadas (integridad DOM, 16:9 y 9:16, controles táctiles `>= 44px` y etiquetas `>= 9px`, cero amarillo neón).
* **Build de producción (`npm run build`):** limpio (`99` módulos, `dist/assets/index-*.js` ~911 kB).
* **Pruebas en vivo con Chrome CDP (previas al micro-fix `110f3a7`):**
  * `verify_doors_live`: 6/6 interiores/cuevas + 3 viajes ida/vuelta con `0` pantallas negras y `0` errores.
  * `freeze_probe`: `totalStalls=0`, `engineErrors=0`, `loopDeadCount=0` en los 4 mundos.
  * `perf_probe`: CPU 1× `lazyBakes=3`, `maxLazyMs=0.7ms`; CPU 4× `maxLazyMs=7.2ms`.
  * 8 capturas reales inspeccionadas (`signpost`, `vow_stele`, `campfire`, mundo/cofre, cueva oscura con antorcha, minijuego `ember_forge`, diario 3D en trazado y completo).

> **Nota para la nube:** Los scripts de prueba (`map_spatial_validator.mjs`, `deep_audit.mjs`, `verify_worlds_and_systems.mjs`, `verify_ui_and_cinematics.mjs`, `verify_doors_live.mjs`, `freeze_probe.mjs`, `perf_probe.mjs`) vivían en una carpeta temporal local `scratch/` fuera del repositorio. En la nube, parte verificando con `npm run build` y crea pruebas equivalentes si modificas geometría de mapas o sistemas críticos.

---

## 6. Siguientes Pasos Recomendados en la Nube

1. **Extender props vivos a Mundos 2–4:** añadir `restoration_site`, `breakable_crate` y `push_block` en `marsh_of_spores.json`, `ash_caldera.json` y `astral_citadel.json` (actualmente solo están colocados en `cave_exit_intro.json` y cajas en las 4 cuevas).
2. **Pulido de Economía 2.0:** revisar `essenceReward` de `ancient_mural` en los JSON para que entreguen principalmente bocetos/lore del Diario en vez de Esencia gratuita si se desea apretar aún más la economía.
3. **Ergonomía móvil & empaquetado:** validar HUD landscape (`844×390`) y vertical (`390×844`) en dispositivo/emulador real (tamaño de botones en dioramas, `ObjectActionModal`, `CaveMinigameOverlay`, `UnchartedJournalOverlay`) y preparar `manualChunks` en Vite (actualmente `index-*.js` supera los 500 kB y `cave_exit_intro.json` es importado de forma estática y dinámica a la vez).
4. **Limpieza de avisos menores:** revisar `isInt: false` reportado en `lightManager` dentro de interiores (actualmente se controla mediante `ambientColor` del JSON) y considerar dividir `src/main.js` (~4 300 líneas) en módulos de orquestación (`WorldTransitionController`, `WorldMapModal`, `TutorialGuide`) para mayor escalabilidad.
5. **Revisión de QTE y combate:** añadir acceso visual/toggle en **Ajustes** para `qteEngine.setAssistEnabled(...)` (el soporte en `QTEEngine.js` ya existe y persiste en `localStorage`, solo falta exponer el interruptor en el DOM de Ajustes) y opcionalmente un botón táctil dedicado para alternar la antorcha (`[T]`) dentro de cuevas en móvil.
