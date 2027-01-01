# Arquitectura y Reglas de UI / QTE — *Be a Legend*

> **Contrato técnico obligatorio** para toda nueva pantalla, menú, modal y secuencia QTE en *Be a Legend*.  
> Alineado con `art-direction.md` (paleta fría 60-30-10 + acento único `#D4A349`), **W3C DTCG 2025.10**, **WCAG 2.2 AA/AAA**, **APCA** y **Xbox Accessibility Guidelines v3.2**.

---

## 1. Design Tokens en 3 Niveles (`tokens.dtcg.json`)

Compilados mediante `npm run tokens:build` hacia `src/ui/tokens.generated.css` y `src/ui/tokens.generated.js`.

| Nivel | Prefijo JSON | Regla de uso |
| :--- | :--- | :--- |
| **1. Primitivos** | `global.*` | Paleta cruda (sRGB + OKLCH), escalas espaciales, radios, duraciones y ratios decimales (`0.9`, `0.96`). **Prohibido referenciarlos directamente en CSS/JS de componentes.** |
| **2. Semánticos** | `semantic.*` | Alias con rol funcional (`--ui-color-surface-menu-base`, `--ui-color-action-primary`, `--ui-color-qte-window`, `--ui-duration-hover`). **Todo token incluye `$description`.** |
| **3. Componente** | `component.*` | Sobrescrituras críticas (`--ui-focus-ring-width`, `--ui-focus-ring-offset`, `--ui-qte-ring-stroke-urgent`, `--ui-qte-scrim-opacity-*`, `--ui-qte-glyph-scale-*`). |

### Modos integrados desde el día 1
- **`default`:** Pizarra fría mate + latón antiguo `#D4A349`. Borde de control `#5F7793` (`3.43:1` sobre superficie), texto secundario `#B0C0D1` (`8.54:1`, APCA `Lc -65.0`) y peligro `#FF7B8E` (`6.40:1`, sin colapso de luminancia en fondo oscuro).
- **`high-contrast`:** Texto principal y secundario `>= 12:1`, CTA `12.30:1`, bordes `>= 11:1`, todo texto funcional `>= 7:1`.
- **`colorblind-safe`:** Pares categóricos Okabe-Ito adaptados a luminancia oscura (`#E69F00` naranja/latón, `#56B4E9` azul cielo éxito/ventana, `#F0E442` amarillo foco/anticipación, `#FF9666` coral peligro, `#DF95BF` púrpura info). Ningún estado depende jamás del color aislado.
- **`data-ui-wireframe="true"`:** Modo estructural *Grey-Box* neutro para validar geometría, flujo responsivo y *unhappy paths* antes del acabado artístico.
- **Forced Colors / Reduced Motion:** `@media (forced-colors: active)` usa palabras clave del sistema (`Canvas`, `CanvasText`, `Highlight`, `GrayText`); `@media (prefers-reduced-motion: reduce)` anula transiciones.

---

## 2. Tipografía y Escala

- **Display:** `'Outfit', system-ui, sans-serif` (títulos, emblemas).
- **Body / HUD:** `'Inter', system-ui, sans-serif` (controles, descripciones, lectura).
- **Tamaños base a 1080p:** `18px` en escritorio (`--ui-font-base`), `26px` en modo TV/Consola (`[data-ui-density="tv"]`).
- **Escalado vivo:** `--ui-text-scale` de `1.0` a `2.0` (`200%`) sin recortes ni solapamientos.
- **Texto 100% vivo:** Prohibido incrustar etiquetas, títulos o glifos textuales en bitmaps.

---

## 3. Estándar de los 7 Estados Interactivos (`src/ui/components.css`)

Todos los controles (`Button`, `Switch`, `Segmented`, `Slider`, `Tab`) implementan **doble señal sensorial** (nunca solo color):

| Estado | Regla visual y sensorial | Timing / Contraste |
| :--- | :--- | :--- |
| **Normal** | Borde estructural + etiqueta viva; hitbox `>= 44×44 px`, separación `>= 8 px`. | Texto `>= 4.5:1` (`>= 7:1` HC); borde `>= 3:1`. |
| **Hover** | Solo bajo `@media (hover: hover) and (pointer: fine)` (sin hover pegajoso táctil). Escala `+3%` + elevación + audio `playUiHover()`. | `120 ms` (entre 80–150 ms, nunca `> 250 ms`). |
| **Focus** | `:focus-visible` distinto de Hover: doble anillo (`focus-inner` + `outline` exterior `>= 3 px`) + marcador lateral + `playUiFocus()`. | Contraste `>= 3:1` contra fondo y estado normal. |
| **Pressed** | Solo `.ui-btn-face` escala a `0.96` y desciende `1 px`; **hitbox exterior inmóvil**. Activación en *up-event* cancelable arrastrando fuera. | `45 ms` (`< 60 ms`). |
| **Disabled** | `aria-disabled="true"` (bloqueado en lógica real JS, sin hover), icono SVG de candado + motivo explícito (`aria-describedby` y nota visible). | Texto `>= 3:1` (`5.28:1` default / `9.41:1` HC). |
| **Selected** | Relleno sólido/lavado acentuado + borde `2px` + marcador geométrico (marca/barra), distinto del foco transitorio. | Contraste `>= 4.5:1` / doble codificación forma+color. |
| **Loading** | Microcopy contextual junto al control; spinner suprimido si tarda `< 1000 ms`; doble envío bloqueado en JS. | Retardo spinner `1000 ms`. |

### Panel maestro 9-slice
- Se utiliza un único contenedor modular `.ui-panel-9slice` (CSS + escuadras geométricas SVG) controlado por tokens de tema/estado. Prohibido generar imágenes separadas por botón o estado.

---

## 4. Arquitectura MVVM, Layout Dual y Navegación sin Callejones

1. **Separación MVVM estricta:** Los ViewModels (`*ViewModel.js`) contienen estado reactivo y comandos; las Vistas (`*View.js`) solo suscriben snapshots y despachan comandos. Cero lógica de gameplay o *polling* en render UI.
2. **Layout Dual (`SafeZoneLayout.js`):**
   - **Edge Layer:** fondos edge-to-edge sin distorsión.
   - **Safe Zone Layer:** contenido crítico acotado a un máximo centrado de `16:9` en ultrawide (`21:9` / `32:9`), margen interior `90% Title-Safe` configurable (`85%–100%`) e integración de `env(safe-area-inset-*)`.
3. **ScreenStack + FocusScopeStack:**
   - Al abrir cualquier modal, el fondo recibe `inert = true`, el foco entra al primer control (o al botón seguro **Cancelar** en diálogos destructivos) y queda atrapado (`Tab` / `Shift+Tab`).
   - Al cerrar, el foco vuelve **exactamente** al disparador previo.
   - Bucle cíclico (`loop: true`) **solo** en listas lineales 1D; **desactivado** (`loop: false`) en grillas 2D con navegación espacial por bordes reales (`getBoundingClientRect()`).
   - Retorno universal consistente: `Escape` / `B` / `Círculo` + botón visible en pantalla.
4. **Rendimiento GPU:** Solo se animan `transform`, `opacity` y `stroke-dashoffset`. Prohibido animar `width`, `height`, `top`, `left` o `margin`. Las pantallas ocultas usan `hidden` (`display: none`), nunca `opacity: 0` dejando hitboxes vivos.

---

## 5. Motor QTE AAA y Seguridad Médica (XAG v3.2)

1. **Anticipación y ventana:** Anillo de anticipación obligatorio de **`1.0 s`** + ventana activa base de **`1.5 s`** (`1.0x / 1.5x / 2.0x / Sin límite`).
2. **Input buffering sin castigo:** Pulsaciones en los últimos `220 ms` de anticipación se amortiguan y resuelven al abrir la ventana; pulsaciones anteriores se ignoran sin penalización.
3. **Mapeo consistente:** Siempre atado al comando físico real de combate (`attack`, `dodge`, `parry`, `interact`, `ability`). Prohibido el patrón aleatorio "Simón dice".
4. **Cero mashing obligatorio y fallos justos:** Conversión global **Mash → Hold (`1.8 s < 3 s`)** y **Hold → Toggle**; **Auto-complete** opcional; velocidad de juego `50%–100%`; pausa libre durante QTEs y cinemáticas. Fallos ramificados o reinicio `<= 5 s` antes del prompt.
5. **Posicionamiento y cámara:** Anclado sobre el objeto (`camera.worldToScreen` acotado a `SafeZoneLayout`) + opción **Posición fija de QTE**. Supresión automática de *camera shake* durante la ventana activa.
6. **Seguridad fotosensible (`FlashSafetyGuard`):** `<= 3 destellos/segundo`, `< 20%` del área de pantalla y prohibición total de destellos rojos saturados.
7. **Redundancia sensorial y glifos:** Aviso visual + scrim configurable (`Claro/Medio/Oscuro`) + señal sonora diferenciada + vibración (`Experiencial/Funcional/Desactivada`) + `InputGlyphResolver` SVG dinámico (KB/M, Xbox, DualSense, Switch, Táctil).

---

## 6. Fronteras de Revisión Humana Obligatoria

| Ruta crítica | Módulo principal | Tests deterministas |
| :--- | :--- | :--- |
| **(a) Router de entrada QTE** | `src/systems/QTEViewModel.js`, `src/systems/QTEEngine.js` | `tests/qte-viewmodel.test.mjs` |
| **(b) Pila de foco modal y pantallas** | `src/ui/FocusScopeStack.js`, `src/ui/ScreenStack.js` | `tests/focus-screen-stack.test.mjs` |
| **(c) Persistencia de ajustes y errores** | `src/core/SettingsStore.js` | `tests/settings-store.test.mjs` |

---

## 7. Patrones Prohibidos

- Colores hexadecimales, `rgba`, espaciados, radios o tiempos hardcodeados en nuevos archivos CSS/JS.
- Bloques `catch` vacíos o errores silenciados.
- Nombres genéricos (`Container2`, `Frame12`, `Final_v2`). Usar nomenclatura semántica (`UI_Menu_Main_Btn_Play`, `HUD_QTE_Container`).
- Concatenación suelta de strings en lugar de claves ICU en `src/i18n/locales/*.json`.
- `void el.offsetWidth` (reflow síncrono) para reiniciar animaciones.
- `e.preventDefault()` global sobre `Tab`, `Enter` o `Escape` mientras exista una pantalla modal activa.

---

## 8. Plantilla Repetible para Migrar Pantallas Legacy

*(Santuario, Arsenal, Códice, Mapa Regional, Tienda de Artesanos, Showcases y Overlays QTE)*

1. **Externalizar textos** en `src/i18n/locales/es.json` con formato ICU (variables nombradas y plurales).
2. **Crear `*ViewModel.js`** puro (sin DOM ni `window`): estado inmutable por snapshot + métodos de comando + estados *unhappy path* (vacío, 32 caracteres, error de guardado, bloqueado, confirm destructiva).
3. **Construir `*View.js` en Grey-Box primero** usando `MenuPrimitives.js` (`createButton`, `createSwitch`, `createSlider`, `createSegmented`, `createPanel9Slice`) y atributos `id`/`data-ui-node` semánticos.
4. **Registrar en `ScreenStack` + `FocusScopeStack`** (`navMode: 'linear'` con `loop: true` para listas simples; `navMode: 'grid'` con `loop: false` para inventarios/árboles 2D).
5. **Validar con Pseudolocalización** (`?pseudoloc=1`), **escala `200%`**, **modo TV (`26px`)**, **3 temas** (`default`, `high-contrast`, `colorblind-safe`) y **5 relaciones de aspecto** (`16:9`, `21:9`, `16:10`, `4:3`, `9:16`).
6. **Conectar en `main.js` / QTE** solo mediante eventos/callbacks (sin lógica de negocio en la Vista).
7. **Ejecutar `npm run check`** y confirmar 0 errores en tokens, validaciones, tests y build.
