# 🎨 Interfaz Responsiva (HUD), Efectos Visuales y Audio Procedural

> **Resumen Técnico:** Arquitectura de HUD desacoplada de alto rendimiento mediante DOM Overlay con *dirty-checking* (0 reflows innecesarios), síntesis sonora procedimental con Web Audio API (cero dependencias de archivos de sonido) y renderizado de partículas 2D.

---

## 1. Arquitectura de Interfaz: Las 4 Reglas del HUD Responsivo

La interfaz del juego vive en el DOM HTML (`index.html` + `src/ui/ui.css` + `src/ui/UIManager.js`) superpuesta al Canvas. Sigue estrictamente 4 reglas de diseño para pantallas de escritorio (16:9) y móviles táctiles (9:16):

```
┌─────────────────────────────────────────────────────────────┐
│ [TOP-LEFT] Ancla Periférica       [TOP-RIGHT] Notificaciones│
│  • Corazones (Vida)                • Esencia Ancestral (✦)  │
│  • Barra de Postura / Guardia      • Objetivos de Misión    │
│                                                             │
│                    [CENTER] Modales                         │
│                    • Hub del Santuario                      │
│                    • Cuadros de Diálogo                     │
│                                                             │
│ [BOTTOM-LEFT] Habilidades        [BOTTOM-RIGHT] Controles   │
│  • Guantelete Elemental           • Pad Táctil Virtual      │
│  • Barra de Energía Arcana        • Botones de Acción       │
└─────────────────────────────────────────────────────────────┘
```

1. **Anclas Periféricas:** Los indicadores de supervivencia (salud, postura) se anclan a las esquinas superiores; los controles y habilidades activas a las inferiores.
2. **Pivotes Coincidentes (`transform-origin`):** Los contenedores fijados a `top: 0; left: 0` deben usar escalado desde `top left` para no deformar las barras de vida en resoluciones escaladas.
3. **Anclaje Central Separado:** Diálogos narrativos y el modal del Santuario (`#skill-tree-modal`) se anclan al centro exacto mediante `top: 50%; left: 50%; transform: translate(-50%, -50%)`.
4. **Breakpoints 16:9 vs 9:16:** Mediante media queries en `ui.css`, en orientación vertical o pantallas móviles (`@media (max-width: 768px)` o `aspect-ratio < 1`):
   * Se ocultan atajos de teclado y se muestran joysticks virtuales táctiles.
   * Las barras de estado reducen su ancho y padding un 30%.

---

## 2. El Patrón de *Dirty-Checking* en `UIManager.js`

`UIManager.updateHUD(player, state)` se invoca en cada fotograma del motor, pero **NUNCA modifica el DOM directamente sin verificar un cambio real**.

```js
// Patrón de sombras en UIManager:
updateHealth(currentHealth, maxHealth) {
  // Solo muta el DOM si cambió el número de corazones
  if (this._lastHealth === currentHealth && this._lastMaxHealth === maxHealth) {
    return; // 0 REFLOWS
  }
  this._lastHealth = currentHealth;
  this._lastMaxHealth = maxHealth;
  this._renderHearts(currentHealth, maxHealth);
}

updateEnergy(energy, maxEnergy) {
  const pct = (energy / maxEnergy) * 100;
  // Umbral de tolerancia de 0.4% para evitar oscilaciones sub-píxel
  if (Math.abs(pct - this._lastEnergyPct) < 0.4) return;
  this._lastEnergyPct = pct;
  this.energyBarEl.style.width = `${pct}%`;
}
```

---

## 3. Dirección de Arte de Estudio y UI Modular (`art-direction.md`, `ui.css`, `UIManager.js`, `CinematicManager.js`)

* **Paleta 60-30-10 en Pizarra Fría + Acento Único Bronce Mate (`art-direction.md`, `ui.css`):** Toda la interfaz (HUD, Santuario, Tienda Artesanal, Tutorial, Cinemáticas y Portales) sigue el contrato obligatorio [`art-direction.md`](file:///c:/Users/user/Desktop/video%20proyectos/Be%20a%20legend/art-direction.md): **60% pizarra profunda desaturada (`--ui-bg-deep: #0D131C`, `--ui-bg-recessed: #121A24`)**, **30% superficies arquitectónicas (`--ui-surface: #192330`, `--ui-surface-elevated: #223041`, borde `--ui-border: #2F4054`)** y **10% único acento controlado en bronce mate (`--ui-accent: #D4A349`)**, reservando los tintes semánticos exclusivamente para barras vitales, partículas CSS y estados de poder. Quedan prohibidos los baños monocromáticos ámbar/marrón, texturas rasterizadas deformables en marcos (`tutorial_tablet_bg.jpg` y `gauntlet_crest.jpg` eliminados) y contornos negros gruesos en ilustraciones UI.
* **HUD Esculpido sin Desbordes, Íconos SVG Geométricos y Cámara con Paridad PC/Móvil (`#hud-container.rpg-player-hud`, `Camera.js`, `InputManager.js`, `ui.css`):** El medallón del Guantelete (`#hud-relic-badge`) usa un **SVG geométrico escalable (`#hud-relic-icon`)** coloreado dinámicamente en vez de un bitmap encogido, y el botón rápido `#btn-quick-talents` etiqueta explícitamente **`HABILIDADES [U]`**. Dentro de `#skill-tree-modal`, `.st-nav-tabs` mantiene una sola fila (`flex-wrap: nowrap`) y `.st-trees-grid` habilita desplazamiento limpio entre `110%–150%` de zoom. En `Camera.updatePixelPerfectZoom()`, el área visible lógica queda acotada a `<= 520×292` en apaisado (`baseMinAxis = 245`) y `<= 320×480` en vertical (`baseMinAxis = 195`) con escala `1:1` (`zoomBoost = 0`), igualando la presencia visual del protagonista entre escritorio y móvil, mientras `InputManager` vuelve automáticamente al HUD limpio de teclado si un equipo híbrido táctil vuelve a usar teclas. `@media (min-width: 2100px)` escala el HUD cuando el navegador se aleja (`20%–65%`). Los carriles de Vitalidad y Energía usan canales biselados, rastro dorado de daño (`130ms` + caída de `480ms`), escala real de energía máxima (`player_max_energy`) y muescas dinámicas para Curación (`#hud-energy-heal-tick`) y Poder Fuerte (`#hud-energy-strong-tick`). Al curarse se activan animaciones coordinadas (`.hp-chassis.is-healing`, `.hp-fill.is-healing`, `.relic-heart-svg.heart-restored`), halo de Escudo Vital (`.has-vitality-shield`), pulso de poder en `#hud-relic-badge`, sacudida de impacto (`.is-damaged`) y punto dorado de aviso (`#hud-talent-badge-dot` + `.can-upgrade`). La vida de enemigos se renderiza únicamente encima de ellos (`Enemy.draw`).
* **Línea de Rumbo Minimalista estilo *God of War Ragnarök* y Faro Perimetral en Minimapa (`#objective-hud-tracker` + `MinimapRenderer.js`):** La brújula superior sin recuadro proyecta el diamante indicador por hemisferio (`O · NO · N · NE · E` / `SO · S · SE`) con distancia en metros y color por tipo de objetivo (`story`, `core`, `boss`), ahora sincronizada con un **faro perimetral `'objective'`** en `MinimapRenderer` que se sujeta al borde del radar cuando el objetivo queda lejos o en un chunk sin montar.
* **Árbol de Habilidades Progresivo, Hoja 2×2 Coherecia y Separación Arte/VFX (`UIManager.js` + `ui.css`):** En `renderSkillTree`, los 3 carriles por disciplina (`ÉGIDA`, `ACERO`, `RELIQUIA`) muestran subtítulos de senda, conductos animados (`conduit-flow` / `conduit-surge` al energizar), ondas de despertar (`node-awakening-shockwave`), barras de progreso por disciplina y barra de meta hacia el próximo desbloqueo (`#st-next-unlock-fill` + `#st-top-mastery`). Cada uno de los 36 nodos posee un icono SVG semántico único en `_getSkillSvgIcon`; el panel inspector (`#st-inspector-preview`) separa el arte 2D frontal limpio —recortado desde un único *sheet* `2×2` anclado a `public/assets/ui/style_ref.png` (`skill_aegis_preview.jpg`, `skill_wrath_preview.jpg`, `skill_relic_preview.jpg`, `skill_combat_preview.jpg`) con `object-fit: contain`— del halo ambiental CSS (`data-discipline`), todo sobre el fondo arquitectónico calmado `menu_sanctuary_bg.jpg` (70% espacio negativo). Tocar un nodo inspecciona sus datos (`selectAndInspectNode` con filtro anti-arrastre `< 12 px`) antes de confirmar en `#st-inspector-buy-btn`, con botón `.st-respec-btn` (`REEMBOLSAR` 100%) y resumen en vivo de Arsenal (`.st-arsenal-summary-strip`).
* **Tutorial Guiado Interactivo con Panel Modular CSS y SVG (`#tutorial-scrim` + `#tutorial-guide-overlay`):** Durante la apertura del Mundo 1 (`cave_exit_intro`), el juego realiza 3 pausas formativas (`step_1_hud`, `step_2_combat`, `step_3_powers`) sobre un panel arquitectónico modular en pizarra fría con textura sutil por CSS e íconos SVG (`viewBox="0 0 24 24"`, sin emojis/Unicode planos ni imágenes estiradas), con cuerpo deslizable independiente (`.tutorial-guide-body` con `overflow-y: auto`) y pie fijo (`.tutorial-guide-footer` `flex-shrink: 0`) para que `#btn-tutorial-next` permanezca siempre visible en pantallas `16:9` y `9:16`. Permite avanzar pulsando `#btn-tutorial-next`, tocando brevemente la tablilla/fondo (`tutorialGuideOverlay` / `#tutorial-scrim` protegido contra arrastres de scroll `< 12 px` y doble disparo) o con `[Espacio]` / `[Enter]` / `[Esc]`, mientras `InputManager` y las reglas ID-específicas `body.tutorial-active #hud-gameplay-layer, body.tutorial-active #virtual-gamepad` bloquean por completo clics/atajos subyacentes; los elementos iluminados rompen el *stacking context* en `z-index: 65` con `.tutorial-spotlight-host` debajo del panel (`z-index: 68`) y el botón permanente `#btn-replay-tutorial` (`VER GUÍA`) en Ajustes permite repetir la guía.
* **Minimapa Periférico DOM y Mapa Regional Completo (`#hud-minimap-wrap`, `#world-map-modal` + `MinimapRenderer.js`):** El radar superior derecho anclado en `top-right` (`transform-origin: top right`, `92×92 px` en escritorio y `72×72 px` en `9:16`) conserva plegado rápido por tecla `[N]`, faro de objetivo perimetral y preferencia persistente (`be_a_legend_ui_prefs_v1`). Hacer clic/tocar el minimapa, pulsar **`[M]`**, usar el botón del Códice (`#btn-codex-open-map`) o re-interactuar con una **Atalaya (`watchtower`)** sincronizada abre `#world-map-modal`: vista completa cartográfica de todo el mapa extendido (`112..120 × 52..56` losetas) con zoom anclado al cursor (`1.0x–3.0x`), pellizco táctil, paneo acotado a los bordes reales, atajos (`[+]`/`[-]`/`[0]`/`[C]`), tracking en vivo de enemigos/retadores/NPCs por `_chunkUid`, etiqueta flotante de POI seleccionado, contador de Atalayas e inspector en la paleta 60-30-10 (`#0D131C` / `#192330` / `#D4A349`).
* **Controles Táctiles Reactivos, Aviso Contextual `[E]` y Diálogo Descartable (`ui.css`, `UIManager.js`, `InteractionSystem.js`, `InputManager.js`):** El gamepad virtual adopta el color del elemento equipado (`--skill-accent`), atenúa botones sin energía suficiente (`.is-insufficient`) o con espada bloqueada (`.is-locked`), cambia la etiqueta de `#touch-btn-heal` entre `CURAR` / `ESCUDO` / `ACTIVO` según salud y buff activo (pulsando `.is-urgent` con 1 corazón), e ilumina `#touch-btn-interact` junto al nuevo aviso flotante `#hud-interact-prompt` (`InteractionSystem.updateProximityState()`) al acercarse a NPCs, Altares, Estelas o Pedestales. `#dialogue-card` muestra barra de duración (`#dialogue-timer-fill`), color heráldico por interlocutor y puede cerrarse al tocarla/clicarla.
* **Transición de Teletransporte y Epílogo Final (`#world-teleport-overlay`, `#victory-epilogue-overlay`):** Al cruzar un portal desbloqueado entre mundos o viajar desde el Códice, se reproduce una animación de haz vertical sobre Santi y un vórtice cromático (`Z-65`). En la primera visita a Mundos 2, 3 y 4 se ejecuta un paneo breve de cámara hacia el pedestal del Núcleo Elemental correspondiente. Al derrotar al Arconte del Eclipse en la Ciudadela Astral y cruzar el Altar de la Unificación se despliega el Epílogo Final reactivo al Karma (`Z-75`).
* **Ajustes Diferenciados, Interruptores Animados y Doble Confirmación (`vite.config.js` + `main.js` + `ui.css`):** Al abrir `#skill-tree-modal` se reproduce `sanctuary-opening` (`st-backdrop-fade` + `st-window-open`) y al cambiar de pestaña `st-pane-enter`. Desde `#main-menu`, `.is-main-menu-settings` oculta pestañas/recursos de partida y deja solo ajustes globales (`VOLVER AL TÍTULO`, `BORRAR PROGRESO GUARDADO`); en partida abre el Santuario completo de 4 pestañas con pausa y `REINICIAR CAMPAÑA`. Audio, Gamepad Táctil y Minimapa usan interruptores deslizantes `.st-switch-btn` con respuesta `.setting-card-pop`, mientras los botones destructivos exigen doble toque de confirmación (`.confirm-armed`, 3.5 s). Ambos modos muestran `#st-build-version` (`__APP_VERSION__`) y la paleta pizarra fría `#0D131C`/`#192330` uniforme.
* **Cinemáticas "Crónica de la Reliquia" (`CinematicManager.js`):** Tablilla arquitectónica en pizarra fría `#0D131C`/`#192330` con acento bronce `#D4A349`, franjas *letterbox*, escudo heráldico reactivo por personaje (`data-speaker`), diamantes de progreso de escena (`#cinematic-progress-pips`), detección táctil en `#cinematic-prompt-text` (oculta `[Espacio]` en móvil), compactación responsiva en pantallas móviles/horizontales (`@media (max-height: 540px)` con `max-width: min(620px, 72vw)`, `min-height: 0` y pie reducido únicamente a pastillas de progreso) y carga segura `encodeURI` en `<img id="cinematic-img-el">`.
* **Rastro de Daño en Postura (`#hud-posture-ghost-fill`):** La barra principal responde en `14ms`, mientras que la sub-barra de rastro dorada/blanca decae con `320ms ease-out` tras impactos o bloqueos pesados.
* **Biselado Angular de la Reliquia (`clip-path: polygon(...)`):** Las barras, tarjetas del Atlas (`.st-world-card`) y botones táctiles sustituyen bordes web genéricos por chaflanes angulares simétricos/asimétricos con respuesta háptica en `75ms`.

---

## 4. Sistema de Audio Procedural Reactivo (`AudioManager.js`)

El juego sintetiza sonido en tiempo real mediante **Web Audio API** sin pistas pregrabadas `.mp3`/`.wav`:

### Bus Maestro y Variación Orgánica
* **Filtro Pasa-Bajos Crítico (`BiquadFilterNode` `'lowpass'`):** La cadena maestra opera abierta en `20000 Hz`; `setCriticalAudioState(true)` la cierra suavemente a `380 Hz` cuando el jugador queda en 1 corazón o sufre rotura de guardia (`STATE_STAGGERED`).
* **Aleatorización Acústica:** `_randPitch()` (`±7%`) y `_randGain()` (`±10%`) evitan fatiga repetitiva en combos continuos.

### Catálogo de Efectos y Ambientes
* `playSwordSwing()` / `playDash()` / `playParry()` / `playExplosion()` / `playEnemyAlert()` / `playShieldBreak()` / `playHeal()`.
* `playHitImpact(type, material)`: Superpone capas según material objetivo (`'armor'`, `'wood'`, `'slime'`, `'stone'`, `'flesh'`).
* `playRunicResonance()`: Acorde armónico cristalino al activar altares, portales u obeliscos rúnicos.
* `playSmashKOFinish(isMajorBoss)` / `playForgeHammer()` / `playPotionBrew()`: Síntesis dramática para remates definitivos de Jefe/Subjefe y oficios de ciudad.
* `setBiomeAmbience(biomeKey)` / `stopBiomeAmbience()`: Ambientes procedimentales filtrados continuos para los 4 biomas.

> [!NOTE]
> `AudioManager` inicializa su `AudioContext` en estado `suspended` hasta la primera interacción del usuario, activando automáticamente `_currentBiome` tras desbloquear el contexto.

---

## 5. Iluminación Hue-Shifted, Clima Zero-GC y Renderizado 2D

* **Horneado Hue-Shifted y Animación Multi-Frame (`CelSpriteAtlas.js`, `Tilemap.js`, `Tree.js`, `House.js`, `FoliageSystem.js`):** Contornos `#0b101d`, caché extendida (`MAX_CACHED_SPRITES = 640`) con pre-calentamiento prioritario incremental, sprites de 4 fotogramas para NPCs (`tarak`, `valerio`, `blacksmith`, `alchemist`, `guard`, `villager` con parpadeo), 3 fotogramas para enemigos/retadores espejo/subjefes/jefes con Squash & Stretch anclado al suelo, **4 especies arbóreas diferenciadas por color/silueta** (`tree_trunk_v5_*` + `tree_canopy_back_v5_*` + `tree_canopy_front_v5_*` con doble capa de viento desfasada en fase), **3 siluetas de arbustos (`bush_v5_*`)**, **16 edificios en perspectiva 3/4 natural (`house_v5_*`)** con faldones de tejas inclinadas, aleros con sombra sobre fachada, altos hornos integrados al suelo, buhardillas y chimeneas animadas, props rúnicos biselados y fluidos vivos unificados en `Tilemap.renderFluidAnimations()`.
* **Tienda RPG de Artesanos (`#artisan-shop-modal` + `UIManager.renderArtisanShop`):** Interfaz modular en obsidiana y bronce que despliega mejoras permanentes de Herrería (`FORJAR`) y destilados de Mago Alquimista (`DESTILAR` / `BEBER`) al interactuar con artesanos en cada ciudad regional.
* **Tilemap Dual-Grid y Acantilados (`Tilemap.js`):** Pre-renderizado estático en capas con transiciones Dual-Grid desplazadas `-tileSize/2` y acantilados en Proyección de Gabinete por bioma.
* **Iluminación Dinámica y Sombras de Dosel (`LightManager.js` + `Renderer.js`):** Tintes atmosféricos por bioma (`setBiomeAtmosphere`), halos de color aditivos, consulta `getNearestLight(...)` Zero-GC para estirar elipses de sombra en los pies, y sombras móviles de copas (`drawCanopyShadows`).
* **Clima Ambiental y Partículas (`VFXRenderer.js`):** Pool Zero-GC para `updateBiomeWeather(dt, camera, weatherKey)` (`pollen`, `spores`, `embers`, `stardust`) junto con impactos y sinergias de combate.


---

## Actualización v3.0 — QTE v2, Showcases Tier 3 y Acústica Espacial

- **`AudioManager.setSpaceAcoustics(presetId)`:** filtro arquitectónico `BiquadFilterNode` + eco procedural acotado (`DelayNode` feedback `0.18–0.30`) con rampas de `0.35 s`, paneo estéreo en `playWaterDrip(pan)` y SFX procedurales (`playForgeHammer(pitchMult)`, `playForgeAmbienceFocus`, `playWaterSplash`, `playClothRustle`, `playGlassClink`, `playWoodCreak`, `playPaperTurn`, `playLockClick`, `playMineStrike`, `playQteTelegraph`).
- **`QTEEngine` v2 (`src/systems/QTEEngine.js`):** 5 gramáticas físicas (`tap_rhythm`, `hold_charge_release`, `dynamic_balance`, `directional_trace`, `feint_cadence`), FSM determinista, `assistEnabled` (`1.4×` ventanas, `-25%` velocidad), `prefers-reduced-motion` y cero fallos punitivos fatales.
- **Dioramas Tier 2 (`ObjectActionModal` v3 + `src/ui/stages/*.stage.js`):** `SignpostStage`, `VowSteleStage`, `CampfireStage`, `BedRestStage`, `ArchiveStage`, `CartographyStage`, `MuralCleanStage`, `LockTumblerStage`, `RackInspectStage`, `ExtractionStage`.
- **Escenas de Primer Plano Tier 3 (`#showcase-overlay` + `ShowcaseOverlayController`):** `ForgeShowcaseStage`, `ApothecaryShowcaseStage`, `InnShowcaseStage` y `ShrineShowcaseStage` sobre `PixelStageCanvas 384×216`, `HoldConfirmButton` (`0.45 s`), paleta `art-direction.md` y breakpoint `16:9` <-> `9:16` conforme a `responsive-game-hud`.


## Actualización v3.1 — Dirección Cinematográfica por Cortes de Plano en Showcases

- **`src/ui/stages/CinematicCameraRig.js`:** rig de cámara con cortes reales de plano (`WIDE_ESTABLISHING`, `MEDIUM_DUO`, `CLOSEUP_CRAFT`, `DETAIL_MACRO`, `REVEAL_HERO`), paralaje sutil y bandas cinematográficas suaves.
- **4 Showcases Tier 3 actualizados:** `ForgeShowcaseStage`, `ApothecaryShowcaseStage`, `InnShowcaseStage` y `ShrineShowcaseStage` integran `CinematicCameraRig`, `getArtisanPortraitSprite()` y `getModernPropStrip()` para cortes reales entre plano medio, macro del oficio/alambique/runa y revelación final.
