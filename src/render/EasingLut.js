/**
 * @module EasingLut
 * @description Librería matemática interna Zero-GC para curvas temporales independientes de FPS,
 * interpolación física de animaciones (Anticipation, Overshoot, Damped Spring) y generación
 * de tablas LUT circulares precalculadas para el ciclo continuo Día/Noche sin asignaciones por frame.
 * @author Be a Legend Team
 * @version 1.0.0
 */

/**
 * Restringe un valor al rango `[min, max]`.
 * @param {number} v
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
export function clamp(v, min, max) {
  return v < min ? min : (v > max ? max : v);
}

/**
 * Interpolación lineal simple.
 * @param {number} a
 * @param {number} b
 * @param {number} t
 * @returns {number}
 */
export function lerp(a, b, t) {
  return a + (b - a) * t;
}

/**
 * Decaimiento exponencial independiente de la frecuencia de refresco (60 / 120 / 144 Hz).
 * Reemplaza los LERP dependientes de frame (`x += (target - x) * k`).
 * @param {number} current
 * @param {number} target
 * @param {number} lambda - Constante de velocidad en s^-1 (ej. 10.5 cámara, 18 UI)
 * @param {number} dt - Delta de tiempo en segundos
 * @returns {number}
 */
export function expApproach(current, target, lambda, dt) {
  if (dt <= 0) return current;
  return target + (current - target) * Math.exp(-lambda * dt);
}

/**
 * Interpolación cúbica de Hermite C1 (`3t^2 - 2t^3`).
 * @param {number} t - Valor en [0, 1]
 * @returns {number}
 */
export function smoothstep(t) {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}

/**
 * Aceleración cuadrática suave (alzada de martillo / anticipación).
 * @param {number} t
 * @returns {number}
 */
export function easeInQuad(t) {
  const x = clamp(t, 0, 1);
  return x * x;
}

/**
 * Desaceleración cuadrática suave.
 * @param {number} t
 * @returns {number}
 */
export function easeOutQuad(t) {
  const x = clamp(t, 0, 1);
  return 1 - (1 - x) * (1 - x);
}

/**
 * Caída acelerada cúbica (impacto seco de martillo o golpe final QTE).
 * @param {number} t
 * @returns {number}
 */
export function easeInCubic(t) {
  const x = clamp(t, 0, 1);
  return x * x * x;
}

/**
 * Transición simétrica cúbica (paso de página 3D del Diario).
 * @param {number} t
 * @returns {number}
 */
export function easeInOutCubic(t) {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) * 0.5;
}

/**
 * Curva con rebote elástico (*overshoot*) para apertura de cofres y encaje mecánico.
 * @param {number} t
 * @param {number} [c1=1.70158]
 * @returns {number}
 */
export function easeOutBack(t, c1 = 1.70158) {
  const x = clamp(t, 0, 1);
  const c3 = c1 + 1;
  const u = x - 1;
  return 1 + c3 * u * u * u + c1 * u * u;
}

/**
 * Oscilación armónica sub-amortiguada (asentamiento tras impacto o rebote de tapa).
 * @param {number} t - Tiempo normalizado [0, 1]
 * @param {number} [decay=6.5]
 * @param {number} [freq=16]
 * @returns {number}
 */
export function dampedSpring(t, decay = 6.5, freq = 16) {
  const x = clamp(t, 0, 1);
  return Math.exp(-decay * x) * Math.cos(freq * x);
}

/**
 * Parsea una cadena `'rgba(r, g, b, a)'` a sus 4 componentes numéricos.
 * Se usa únicamente en inicialización de LUT (nunca por frame).
 * @param {string} rgbaStr
 * @returns {[number, number, number, number]}
 */
export function parseRgba(rgbaStr) {
  if (typeof rgbaStr !== 'string') return [14, 22, 52, 0.16];
  const m = rgbaStr.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i);
  if (!m) return [14, 22, 52, 0.16];
  return [
    clamp(Math.round(Number(m[1]) || 0), 0, 255),
    clamp(Math.round(Number(m[2]) || 0), 0, 255),
    clamp(Math.round(Number(m[3]) || 0), 0, 255),
    clamp(m[4] !== undefined ? Number(m[4]) : 1, 0, 1)
  ];
}

/**
 * Construye una tabla LUT circular de `steps` muestras (por defecto 96 = 1 cada 2.5 s)
 * para interpolación continua C1 de tinte ambiental, `glowMult`, ángulo de sombra solar
 * (`sunSkewX`, `sunSkewY`, `shadowAlpha`) y encendido nocturno de faroles (`lanternsLit`).
 * Garantiza 0 alocaciones de strings `rgba(...)` durante el bucle de juego.
 *
 * @param {Array<{id: string, name: string, weight?: number, tint: string, glowMult?: number, modifiers?: Object}>} phases
 * @param {number} [steps=96]
 * @returns {Array<Object>}
 */
export function buildWorldClockLut(phases, steps = 96) {
  const list = Array.isArray(phases) && phases.length > 0 ? phases : [
    { id: 'day', name: 'Luz de Alba', weight: 0.45, tint: 'rgba(14, 22, 52, 0.10)', glowMult: 0.9, modifiers: {} },
    { id: 'dusk', name: 'Ocaso Sereno', weight: 0.25, tint: 'rgba(34, 24, 46, 0.24)', glowMult: 1.15, modifiers: {} },
    { id: 'night', name: 'Noche Estrellada', weight: 0.30, tint: 'rgba(10, 16, 40, 0.38)', glowMult: 1.35, modifiers: {} }
  ];

  // Normalizar centros y pesos acumulados de cada fase
  let totalW = 0;
  for (let i = 0; i < list.length; i++) {
    totalW += typeof list[i].weight === 'number' && list[i].weight > 0 ? list[i].weight : 1;
  }
  if (totalW <= 0) totalW = 1;

  const stops = [];
  let accum = 0;
  for (let i = 0; i < list.length; i++) {
    const w = (typeof list[i].weight === 'number' && list[i].weight > 0 ? list[i].weight : 1) / totalW;
    const rgba = parseRgba(list[i].tint);
    // Suavizar ligeramente los tintes de pleno día para evitar exceso de azul plano y respetar art-direction.md
    if (list[i].id === 'day' && rgba[3] > 0.14) rgba[3] = 0.11;
    stops.push({
      id: list[i].id || 'day',
      name: list[i].name || 'Día',
      start: accum,
      end: accum + w,
      center: accum + w * 0.5,
      rgba,
      glowMult: typeof list[i].glowMult === 'number' ? list[i].glowMult : 1.0,
      modifiers: list[i].modifiers || {}
    });
    accum += w;
  }

  const lut = new Array(steps);
  for (let i = 0; i < steps; i++) {
    const u = i / steps; // [0, 1)

    // Determinar fase nominal activa
    let activeStop = stops[0];
    let phaseIdx = 0;
    for (let s = 0; s < stops.length; s++) {
      if (u >= stops[s].start && (u < stops[s].end || s === stops.length - 1)) {
        activeStop = stops[s];
        phaseIdx = s;
        break;
      }
    }

    // Buscar par de centros adyacentes (circular) para interpolación continua C1 sin saltos
    let prevIdx = stops.length - 1;
    let nextIdx = 0;
    let prevC = stops[prevIdx].center - 1;
    let nextC = stops[0].center;
    for (let s = 0; s < stops.length; s++) {
      const c = stops[s].center;
      if (u >= c) {
        prevIdx = s;
        prevC = c;
        nextIdx = (s + 1) % stops.length;
        nextC = nextIdx === 0 ? stops[0].center + 1 : stops[nextIdx].center;
      }
    }
    const span = Math.max(0.001, nextC - prevC);
    const localT = smoothstep((u - prevC) / span);
    const a = stops[prevIdx];
    const b = stops[nextIdx];

    const r = Math.round(lerp(a.rgba[0], b.rgba[0], localT));
    const g = Math.round(lerp(a.rgba[1], b.rgba[1], localT));
    const bl = Math.round(lerp(a.rgba[2], b.rgba[2], localT));
    const al = Number(lerp(a.rgba[3], b.rgba[3], localT).toFixed(3));
    const glowMult = Number(lerp(a.glowMult, b.glowMult, localT).toFixed(2));

    // Arco solar continuo 2.5D:
    // u in [0, 0.56]: sol cruza de NW (-38°) -> Cenit (0°) -> NE/E (+42°), sombra gira suavemente
    // u in [0.56, 1.0): luna tenue con sesgo fijo suave (+5 px)
    let sunSkewX = 5;
    let sunSkewY = 6;
    let shadowAlpha = 0.22;
    if (u < 0.56) {
      const dayT = u / 0.56;
      const arc = (dayT - 0.45) * 2.1; // [-0.95 .. +1.15]
      sunSkewX = Math.round(clamp(arc * 10, -10, 11));
      const elev = Math.sin(Math.PI * clamp(dayT, 0.05, 0.95));
      sunSkewY = Math.round(clamp(9 - elev * 4, 4, 9));
      shadowAlpha = Number((0.18 + elev * 0.08).toFixed(2));
    } else {
      const nightT = (u - 0.56) / 0.44;
      sunSkewX = Math.round(lerp(8, -6, smoothstep(nightT)));
      sunSkewY = 6;
      shadowAlpha = 0.14;
    }

    const isNightLike = activeStop.id === 'night' || activeStop.id === 'eclipse';
    const isDuskLike = activeStop.id === 'dusk' || activeStop.id === 'forge';
    const lanternsLit = u >= 0.48 && u <= 0.95;

    lut[i] = {
      id: activeStop.id,
      name: activeStop.name,
      label: activeStop.name,
      tint: `rgba(${r}, ${g}, ${bl}, ${al})`,
      r,
      g,
      b: bl,
      alpha: al,
      glowMult,
      sunSkewX,
      sunSkewY,
      shadowAlpha,
      lanternsLit,
      phaseIndex: phaseIdx,
      isNight: activeStop.id === 'night',
      isDusk: isDuskLike,
      isForge: activeStop.id === 'forge',
      isEclipse: activeStop.id === 'eclipse',
      isNightLike,
      modifiers: activeStop.modifiers
    };
  }

  return lut;
}
