# 🎨 Dirección de Arte Oficial — *Be a Legend: El Legado de la Reliquia*

> **Documento obligatorio de referencia visual.** Todo agente o desarrollador debe leer y respetar estrictamente este contrato antes de generar cualquier asset visual, icono, panel o fondo de interfaz.

---

## 1. Paleta Exacta 60-30-10 (Hex) y Temperatura de Color Real

La interfaz y sus ilustraciones operan bajo una jerarquía tonal **fría y neutra en sombras/superficies**, reservando la calidez exclusivamente para el acento único controlado. **Está terminantemente prohibido aplicar baños monocromáticos naranja/ámbar ("filtro ámbar de IA") o negros/blancos quemados.**

| Proporción | Rol Visual | Código Hex | Uso Obligatorio |
| :--- | :--- | :--- | :--- |
| **60% Dominante** | Sombras Frías y Atmósfera Profunda | `#0D131C` | Fondo general recedido, capas profundas, viñetas suaves. |
| **60% Dominante** | Canal Base Oscuro | `#121A24` | Carriles de barras, fondos de previsualización, base de placas. |
| **30% Secundario** | Superficie Arquitectónica Basalto/Pizarra | `#192330` | Tarjetas, paneles modales, cabeceras de tablero. |
| **30% Secundario** | Elevación / Hover Mate | `#223041` | Estado *hover*, botones secundarios, contenedores internos. |
| **30% Secundario** | Borde Estructural Limpio | `#2F4054` | Filetes de `1px–1.5px` que sustituyen sombras de cómic gruesas. |
| **30% Neutro** | Tipografía Principal y Secundaria | `#E6ECF2` / `#94A3B8` | Títulos, descripciones (`WCAG AA+`) y etiquetas de apoyo. |
| **10% Acento Único** | Latón / Oro Antiguo Mate | `#D4A349` | **Exclusivo** para pestaña activa, nodo seleccionado, CTA primario y Esencia (`#EAB308` solo en foco puntual). |

### Colores Funcionales Acotados (Solo Datos y Combate)
* **Vitalidad:** `#E11D48` | **Fuego:** `#E06D3B` | **Embestida / Cinética:** `#38BDF8` | **Raíces:** `#34D399` | **Éter:** `#A855F7`

### Identidad Material Diferenciada por Interfaz (Sin Negro + Amarillo Neón)
* **HUD:** Pizarra fría mate translúcida (`rgba(20, 28, 38, 0.84)`), tipografía `#EEF2F6`, acento del elemento activo.
* **Árbol de Habilidades (`skills`):** Carta estelar en azul pizarra profundo (`#111A28`), líneas consteladas en plata `#8FA3B8` y bronce mate `#C69C53`.
* **Arsenal (`arsenal`):** Armería de acero y cuero (`#1B2027`), bordes acero `#9CB3C9`, cobre apagado `#B8734B` e íconos 2D reales (`public/assets/icons/*.png`).
* **Diario de Campo (`codex`):** Cuaderno abierto en **pergamino cálido** (`#EAE2D3` / `#DFD5C3`), tinta sepia `#2B241D` e ilustraciones reales a lápiz grafito (`public/assets/journal/*.png` con `mix-blend-mode: multiply`).
* **Taller de Herrero:** Piedra volcánica (`#211B1A`) + terracota `#C96A42`.
* **Botica Alquímica:** Madera/cedro y vidrio botánico (`#16221F`) + verde salvia `#4E9F85`.
* **Mapa Cartográfico:** Mesa topográfica fría (`#141D26`) con rejilla sutil e íconos SVG geométricos.

---

## 2. Técnica Única de Renderizado e Iluminación

* **Separación estricta de carriles:**
  * **Juego en `#main-canvas`:** Pixel-art entero `1:1` sin suavizado ni zoom fraccional.
  * **Fondos de UI e Íconos Ilustrados:** Pintura digital mate limpia **sin contornos negros (`no black outlines`)**, acabados sobrios en piedra pizarra y metal cepillado mate, siluetas simétricas y geometría arquitectónica coherente.
* **Iluminación Neutra y Dirección Fija:**
  * Luz ambiental suave y constante desde **arriba a la izquierda (`top-left 35°`)**.
  * Rango tonal controlado en fondos (`L* 10%–70%`), prohibidas las explosiones de partículas, destellos quemados o rayos dibujados dentro del bitmap.

---

## 3. Pipeline Obligatorio según Tipo de Asset

| Tipo de Asset | Qué Hacer (Obligatorio) | Qué Evitar (Prohibido) |
| :--- | :--- | :--- |
| **Fondos de UI / Menús** | `60–70%` de espacio negativo limpio en el área de texto/menú, contraste bajo, neblina atmosférica suave, arquitectura desplazada a un tercio. | Personajes en pose de acción centrados, chispas, rocas tapando esquinas, alto contraste o texto ilegible. |
| **Íconos Funcionales (HUD, Botones)** | Programarlos a mano en `<svg>` vectorial con `viewBox="0 0 24 24"` o `32 32`, `stroke-width` uniforme (`1.75–2`) y `currentColor`. | Generar íconos pequeños mediante IA rasterizada o usar glifos Unicode genéricos en tarjetas UI. |
| **Íconos Ilustrados / Disciplinas** | **Vista frontal plana (`2D flat front view`)** centrada sobre fondo plano `#121A24`, silueta legible a `48×48 px`, máximo `3–4` colores y **generación en cuadrícula (`2×2` o `3×3` grid) recortada por script**. | Escorzos dramáticos, fondos complejos, líneas negras gruesas o generación por llamadas sueltas sin referencia. |
| **Marcos, Tarjetas y Paneles** | Construirlos modularmente con **CSS + `<svg>` geométrico** (bordes `#2F4054`, escuadras simétricas `#D4A349`, ruido sutil por código). | Pedir a la IA imágenes de "marcos medievales" o texturas estirables con `background-size: 100% 100%`. |

---

## 4. Vocabulario de Prompts y Coherencia Técnica

* **Palabras PROHIBIDAS:** `epic`, `cinematic`, `hyperdetailed`, `intricate filigree`, `dramatic lighting`, `glowing sparks`, `masterpiece`, `8k`, `fantasy action scene`.
* **Palabras OBLIGATORIAS:** `restrained color palette`, `matte finish`, `clean silhouette`, `balanced negative space`, `low-contrast background`, `no black outlines`, `minimalist ornamentation`, `subtle ambient light`, `consistent art direction`.
* **Imagen Ancla (`public/assets/ui/style_ref.png`):** Toda nueva ilustración de UI debe tomar `style_ref.png` como referencia visual directa junto con estos códigos Hex.
* **Separación Arte vs. VFX:** La IA entrega ilustraciones limpias y sobrias; las partículas, resplandores radiales, gradientes de hover y transiciones se añaden exclusivamente por código (CSS/Canvas).

