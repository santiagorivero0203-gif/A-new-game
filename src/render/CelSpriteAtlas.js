/**
 * @module CelSpriteAtlas
 * @description Generador y caché de sprites horneados fuera de pantalla con estética
 * Cel-Shaded Anime / The Minish Cap / Eastward.
 *
 * Técnicas aplicadas:
 * - **Anime Inking**: Contornos limpios `#0b101d` con grosor consistente.
 * - **Hue Shifting (2-3 tonos Cel)**: Sombras desplazadas hacia índigo/púrpura frío
 *   (`#1e1b4b`, `#311042`) y luces hacia ámbar/marfil cálido (`#fef3c7`, `#fde68a`)
 *   en lugar de ensuciar colores con negro o gris puro.
 * - **Zero-Alloc en runtime**: Cada variante se hornea una única vez bajo demanda o en
 *   `prewarm()` y se almacena en `Map<string, HTMLCanvasElement>`.
 *
 * @author Be a Legend Team
 * @version 2.0.0
 */

const INK = '#0b101d';
const COOL_SHADOW_TINT = 'rgba(30, 27, 75, 0.34)';

/**
 * Paletas elementales pre-curadas con Hue Shifting por afinidad.
 * @constant {Record<string, {base: string, dark: string, mid: string, light: string, glow: string}>}
 */
const ELEMENT_PALETTES = {
  plantas: {
    base: '#22c55e',
    dark: '#164e4d',  // Desplazado hacia verde azulado frío
    mid: '#15803d',
    light: '#bef264', // Desplazado hacia lima cálido
    glow: '#86efac'
  },
  fuego: {
    base: '#f97316',
    dark: '#6b1d45',  // Desplazado hacia carmesí violeta frío
    mid: '#c2410c',
    light: '#fde047', // Desplazado hacia amarillo dorado
    glow: '#fb923c'
  },
  kinetic: {
    base: '#06b6d4',
    dark: '#1e296b',  // Desplazado hacia azul cobalto profundo
    mid: '#0e7490',
    light: '#e0f2fe', // Brillo hielo-dorado
    glow: '#67e8f9'
  },
  astral: {
    base: '#a855f7',
    dark: '#2e1065',
    mid: '#7e22ce',
    light: '#f5d0fe',
    glow: '#e879f9'
  },
  normal: {
    base: '#64748b',
    dark: '#1e1b4b',
    mid: '#334155',
    light: '#fde68a',
    glow: '#cbd5e1'
  }
};

/**
 * Paletas arquitectónicas por bioma para las Atalayas Vigía (`watchtower`).
 * @constant {Readonly<Record<string, {base: string, shaft: string, light: string, trim: string, beam: string, roof: string}>>}
 */
const WATCHTOWER_PALETTES = Object.freeze({
  cave_exit_intro: Object.freeze({ base: '#334155', shaft: '#475569', light: '#64748b', trim: '#D4A349', beam: '#fde047', roof: '#1e293b' }),
  marsh_of_spores: Object.freeze({ base: '#1e1b4b', shaft: '#3b1636', light: '#583148', trim: '#2dd4bf', beam: '#5eead4', roof: '#0f3d3e' }),
  ash_caldera:     Object.freeze({ base: '#18181b', shaft: '#27272a', light: '#44403c', trim: '#f97316', beam: '#fb923c', roof: '#3f3f46' }),
  astral_citadel:  Object.freeze({ base: '#1e1b4b', shaft: '#312e81', light: '#94a3b8', trim: '#D4A349', beam: '#38bdf8', roof: '#4338ca' })
});

export class CelSpriteAtlas {
  /** @type {Map<string, HTMLCanvasElement>} Caché Flyweight global con marca de uso LRU sin mutar Map en hits */
  static _cache = new Map();

  /** @type {Map<string, {status: 'loading'|'loaded'|'error', img: HTMLImageElement, listeners: Function[]}>} Caché de imágenes personalizadas */
  static _customImageCache = new Map();

  /** @type {number} Contador monotónico de uso para desalojo LRU sin delete+set en cada frame */
  static _useClock = 0;

  /** @type {number} Tope de sprites únicos en caché simultáneamente (cubre el set completo de un mundo pre-calentado) */
  static MAX_CACHED_SPRITES = 640;

  /** @type {Array<() => void>} Cola de alta prioridad para fotogramas base (idle 0 / props principales) */
  static _highWarmQueue = [];

  /** @type {Array<() => void>} Cola secundaria de pre-calentamiento (frames de animación, parpadeo, herido) */
  static _warmQueue = [];

  /** @type {boolean} Verdadero mientras `drainWarmQueue` ejecuta tareas (clasifica el horneado como "warm" y no "lazy") */
  static _warming = false;

  /** @type {number} Reloj continuo de renderizado (segundos) compartido con entidades para pausar animación limpia sin llamar performance.now() por entidad */
  static renderClockSec = 0;

  /** @type {boolean} Bandera cacheada de controles táctiles activos (evita leer document.body.classList en draw() de entidades) */
  static isTouchMode = false;

  /**
   * Estadísticas de horneado para diagnóstico y sondas de rendimiento.
   * - `lazy*`: sprites horneados en el momento de dibujarse (causan picos de frame).
   * - `warm*`: sprites horneados en segundo plano por la cola de pre-calentamiento.
   * @type {{lazyBakes: number, lazyMs: number, maxLazyMs: number, warmBakes: number, warmMs: number}}
   */
  static _stats = { lazyBakes: 0, lazyMs: 0, maxLazyMs: 0, warmBakes: 0, warmMs: 0 };

  /** Reinicia los contadores de horneado (usado por las sondas de rendimiento). */
  static resetStats() {
    const s = CelSpriteAtlas._stats;
    s.lazyBakes = 0;
    s.lazyMs = 0;
    s.maxLazyMs = 0;
    s.warmBakes = 0;
    s.warmMs = 0;
  }

  /**
   * Total de tareas pendientes entre las colas prioritaria y secundaria.
   * @returns {number}
   */
  static getPendingWarmCount() {
    return CelSpriteAtlas._highWarmQueue.length + CelSpriteAtlas._warmQueue.length;
  }

  /**
   * Encola una tarea de pre-calentamiento (normalmente `() => CelSpriteAtlas.getXSprite(...)`).
   * Los getters son idempotentes por clave de caché, por lo que las duplicadas cuestan O(1).
   * @param {() => void} thunk
   * @param {boolean} [highPriority=false] - Prioriza sprites base visibles en el primer fotograma de cámara.
   */
  static enqueueWarm(thunk, highPriority = false) {
    if (typeof thunk !== 'function') return;
    if (highPriority) {
      CelSpriteAtlas._highWarmQueue.push(thunk);
    } else {
      CelSpriteAtlas._warmQueue.push(thunk);
    }
  }

  /**
   * Ejecuta tareas de pre-calentamiento priorizando `_highWarmQueue` sobre `_warmQueue` hasta agotar presupuesto.
   * Mueve el coste de horneado de sprites fuera del frame en que entran en cámara.
   * Es adaptativo: con más de 40 tareas pendientes usa `boostBudgetMs`; con cola corta usa `budgetMs`.
   * @param {number} [budgetMs=3] - Milisegundos máximos de esta pasada con cola corta.
   * @param {number} [boostBudgetMs=8] - Milisegundos máximos con cola larga.
   * @returns {number} Tareas restantes combinadas.
   */
  static drainWarmQueue(budgetMs = 3, boostBudgetMs = 8) {
    const hq = CelSpriteAtlas._highWarmQueue;
    const q = CelSpriteAtlas._warmQueue;
    const totalPending = hq.length + q.length;
    if (totalPending === 0) return 0;

    const limit = totalPending > 40 ? boostBudgetMs : budgetMs;
    const t0 = performance.now();
    CelSpriteAtlas._warming = true;
    let hIdx = 0;
    let lIdx = 0;
    try {
      while (hIdx < hq.length) {
        const task = hq[hIdx++];
        try { task(); } catch (_e) { /* una tarea fallida no debe frenar el resto */ }
        if (performance.now() - t0 >= limit) break;
      }
      if (hIdx >= hq.length && performance.now() - t0 < limit) {
        while (lIdx < q.length) {
          const task = q[lIdx++];
          try { task(); } catch (_e) { /* una tarea fallida no debe frenar el resto */ }
          if (performance.now() - t0 >= limit) break;
        }
      }
    } finally {
      CelSpriteAtlas._warming = false;
    }
    if (hIdx > 0) hq.splice(0, hIdx);
    if (lIdx > 0) q.splice(0, lIdx);
    return hq.length + q.length;
  }

  /** Vacía ambas colas de pre-calentamiento (cambio de mundo o regreso al menú). */
  static clearWarmQueue() {
    CelSpriteAtlas._highWarmQueue.length = 0;
    CelSpriteAtlas._warmQueue.length = 0;
  }

  /**
   * Obtiene un sprite horneado desde caché o ejecuta la función constructora una sola vez.
   * Marca `_lastUse` en O(1) sin reordenar el `Map` en cada draw; desaloja el más antiguo solo al llenar tope.
   * @param {string} key - Clave única de caché.
   * @param {number} width - Ancho del lienzo fuera de pantalla.
   * @param {number} height - Alto del lienzo fuera de pantalla.
   * @param {(ctx: CanvasRenderingContext2D, w: number, h: number) => void} drawFn - Pintor procedural.
   * @returns {HTMLCanvasElement} Lienzo horneado reutilizable.
   */
  static getOrBake(key, width, height, drawFn, skipCrispen = false) {
    const existing = CelSpriteAtlas._cache.get(key);
    if (existing) {
      existing._lastUse = ++CelSpriteAtlas._useClock;
      return existing;
    }

    const bakeStart = performance.now();
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    // `willReadFrequently` mantiene el lienzo en CPU: evita el readback GPU→CPU (stall) del pase de crispen
    const ctx = skipCrispen
      ? canvas.getContext('2d')
      : canvas.getContext('2d', { willReadFrequently: true });
    if (ctx) {
      ctx.imageSmoothingEnabled = false;
      drawFn(ctx, width, height);
      if (!skipCrispen) {
        CelSpriteAtlas._crispenAndOutline(ctx, width, height);
      }
    }

    canvas._lastUse = ++CelSpriteAtlas._useClock;
    CelSpriteAtlas._cache.set(key, canvas);

    const bakeMs = performance.now() - bakeStart;
    const stats = CelSpriteAtlas._stats;
    if (CelSpriteAtlas._warming) {
      stats.warmBakes++;
      stats.warmMs += bakeMs;
    } else {
      stats.lazyBakes++;
      stats.lazyMs += bakeMs;
      if (bakeMs > stats.maxLazyMs) stats.maxLazyMs = bakeMs;
    }

    // Desalojo LRU por lotes: una sola ordenación libera el 12 % más antiguo (evita escanear el Map en cada inserción)
    if (CelSpriteAtlas._cache.size > CelSpriteAtlas.MAX_CACHED_SPRITES) {
      const entries = Array.from(CelSpriteAtlas._cache.entries());
      entries.sort((a, b) => ((a[1] && a[1]._lastUse) || 0) - ((b[1] && b[1]._lastUse) || 0));
      const evictCount = Math.max(1, Math.ceil(CelSpriteAtlas.MAX_CACHED_SPRITES * 0.12));
      for (let i = 0; i < evictCount && i < entries.length; i++) {
        const [k, c] = entries[i];
        if (c === canvas) continue;
        if (c) {
          c.width = 0;
          c.height = 0;
        }
        CelSpriteAtlas._cache.delete(k);
      }
    }
    return canvas;
  }

  /**
   * Libera todos los sprites horneados de RAM (útil al cambiar de mundo o regresar al menú).
   */
  static clear() {
    CelSpriteAtlas.clearWarmQueue();
    for (const canvas of CelSpriteAtlas._cache.values()) {
      if (canvas) {
        canvas.width = 0;
        canvas.height = 0;
      }
    }
    CelSpriteAtlas._cache.clear();
  }

  /**
   * Cuantiza el canal alfa para eliminar antialiasing en los sprites horneados
   * sin engrosar bordes ni encajonar siluetas completas.
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} width
   * @param {number} height
   */
  static _crispenAndOutline(ctx, width, height) {
    try {
      const imgData = ctx.getImageData(0, 0, width, height);
      const data = imgData && imgData.data;
      if (!data || data.length !== width * height * 4) return;

      for (let i = 0; i < data.length; i += 4) {
        data[i + 3] = data[i + 3] >= 96 ? 255 : 0;
      }

      ctx.putImageData(imgData, 0, 0);
    } catch (_e) {
      // Entornos mock o sin soporte de lectura de píxeles
    }
  }

  /**
   * Dibuja un rectángulo pixel-art escalonado con contorno de 1px sin curvas suaves.
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} x
   * @param {number} y
   * @param {number} w
   * @param {number} h
   * @param {number} r
   * @param {string} fill
   * @param {string} [stroke=INK]
   * @param {number} [lineWidth=1.8]
   */
  static _inkRoundRect(ctx, x, y, w, h, r, fill, stroke = INK, lineWidth = 1.8) {
    const ix = Math.round(x);
    const iy = Math.round(y);
    const iw = Math.max(1, Math.round(w));
    const ih = Math.max(1, Math.round(h));
    const hasStroke = Boolean(stroke && lineWidth > 0);
    const rad = Math.min(Math.round(r), Math.floor(iw * 0.5), Math.floor(ih * 0.5));

    const drawRectRows = (inset, color) => {
      ctx.fillStyle = color;
      for (let row = inset; row < ih - inset; row++) {
        let trim = 0;
        if (rad > 1) {
          const topDist = row;
          const botDist = ih - 1 - row;
          if (topDist === 0 || botDist === 0) trim = Math.min(rad - 1, 2);
          else if (rad >= 3 && (topDist === 1 || botDist === 1)) trim = 1;
        }
        const left = Math.max(trim, inset);
        const rowW = iw - left * 2;
        if (rowW > 0) {
          ctx.fillRect(ix + left, iy + row, rowW, 1);
        }
      }
    };

    if (hasStroke) {
      drawRectRows(0, stroke);
    }
    if (fill) {
      drawRectRows(hasStroke ? 1 : 0, fill);
    }
  }

  /**
   * Dibuja una elipse con relleno y contorno anime limpio.
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} cx
   * @param {number} cy
   * @param {number} rx
   * @param {number} ry
   * @param {string} fill
   * @param {string} [stroke=INK]
   * @param {number} [lineWidth=1.8]
   */
  static _inkEllipse(ctx, cx, cy, rx, ry, fill, stroke = INK, lineWidth = 1.8) {
    const icx = Math.round(cx);
    const icy = Math.round(cy);
    const irx = Math.max(1, Math.round(rx));
    const iry = Math.max(1, Math.round(ry));
    const hasStroke = Boolean(stroke && lineWidth > 0);

    const fillPixelEllipse = (erx, ery, color) => {
      if (erx <= 0 || ery <= 0) return;
      ctx.fillStyle = color;
      const ry2 = ery * ery;
      for (let dy = -ery; dy <= ery; dy++) {
        const span = Math.floor(Math.sqrt(Math.max(0, 1 - (dy * dy) / ry2)) * erx + 0.25);
        if (span >= 0) {
          ctx.fillRect(icx - span, icy + dy, span * 2 + 1, 1);
        }
      }
    };

    if (hasStroke) {
      fillPixelEllipse(irx, iry, stroke);
      if (fill && irx > 1 && iry > 1) {
        fillPixelEllipse(irx - 1, iry - 1, fill);
      }
    } else if (fill) {
      fillPixelEllipse(irx, iry, fill);
    }
  }

  /**
   * Dibuja una chispa/destello pixel-art de cuatro puntas alineada a enteros.
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} cx
   * @param {number} cy
   * @param {number} size
   * @param {string} [color='#fef9c3']
   */
  static _drawSparkle(ctx, cx, cy, size, color = '#fef9c3') {
    const ix = Math.round(cx);
    const iy = Math.round(cy);
    const r = Math.max(2, Math.round(size));
    ctx.fillStyle = color;
    ctx.fillRect(ix - r, iy, r * 2 + 1, 1);
    ctx.fillRect(ix, iy - r, 1, r * 2 + 1);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(ix - 1, iy - 1, 3, 3);
  }

  // =========================================================================
  // SANTI (PROTAGONISTA) — Capa cel-shaded de 3 tonos con Hue Shifting
  // =========================================================================

  /**
   * Genera u obtiene el sprite detallado de Santi (40x44 px).
   * Incluye pantalones oliva, botas reforzadas con hebillas doradas, túnica cobalto
   * con sombras índigo y filos áureos de la Reliquia, pañuelo ondulante, funda de la
   * Espada del Alba cuando `hasSword === true` y el Guantelete Elemental con gema facetada.
   * @param {'down'|'up'|'left'|'right'} [facing='down']
   * @param {number} [stepFrame=0] - Fotograma de caminata (0..3)
   * @param {string} [gauntletGemColor='#fb923c']
   * @param {boolean} [hasSword=true] - Muestra la empuñadura/vaina en la espalda si ya recogió la espada
   * @returns {HTMLCanvasElement}
   */
  static getSantiSprite(facing = 'down', stepFrame = 0, gauntletGemColor = '#fb923c', hasSword = true) {
    const key = `santi_v4_${facing}_${stepFrame}_${gauntletGemColor}_${hasSword ? 1 : 0}`;
    return CelSpriteAtlas.getOrBake(key, 40, 44, (ctx) => {
      const cx = 20;
      const bobY = (stepFrame === 1 || stepFrame === 3) ? -1 : 0;
      const legStep = stepFrame === 1 ? -2 : stepFrame === 3 ? 2 : 0;
      const armSwing = stepFrame === 1 ? 2 : stepFrame === 3 ? -2 : 0;
      const ox = '#0b101d';
      const hairOutline = '#2a120a';
      const hairDark = '#5c2415';
      const hairBase = '#8c3b20';
      const hairLight = '#c86432';
      const hairHighlight = '#f59e0b';

      const by = bobY;

      // 0. Empuñadura trasera de la Espada del Alba cuando Santi mira al frente o de lado
      if (hasSword && facing !== 'up') {
        const hiltX = facing === 'left' ? cx + 4 : cx - 10;
        const hiltY = 10 + by;
        ctx.fillStyle = ox;
        ctx.fillRect(hiltX - 1, hiltY - 1, 6, 9);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(hiltX + 1, hiltY, 2, 2);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(hiltX, hiltY + 2, 4, 2);
        ctx.fillStyle = '#475569';
        ctx.fillRect(hiltX + 1, hiltY + 4, 2, 3);
      }

      // 1. Piernas y botas pixel-art alineadas a grilla entera
      if (facing === 'left' || facing === 'right') {
        const dir = facing === 'right' ? 1 : -1;
        const backX = cx - 3 - legStep;
        const frontX = cx - 3 + legStep;
        // Pierna trasera
        CelSpriteAtlas._inkRoundRect(ctx, backX, 29, 6, 8, 1, '#365314', ox, 1);
        CelSpriteAtlas._inkRoundRect(ctx, backX + (dir > 0 ? 0 : -1), 35, 7, 5, 1, '#4a1d3a', ox, 1);
        // Pierna delantera
        CelSpriteAtlas._inkRoundRect(ctx, frontX, 29, 6, 8, 1, '#4d7c0f', ox, 1);
        CelSpriteAtlas._inkRoundRect(ctx, frontX + (dir > 0 ? 0 : -1), 35, 7, 5, 1, '#78350f', ox, 1);
        ctx.fillStyle = '#fde68a';
        ctx.fillRect(frontX + 2 + dir, 36, 2, 1);
      } else {
        const lOffY = stepFrame === 1 ? -1 : 0;
        const rOffY = stepFrame === 3 ? -1 : 0;
        // Pantalones oliva
        CelSpriteAtlas._inkRoundRect(ctx, cx - 7, 29 + lOffY, 6, 8, 1, '#4d7c0f', ox, 1);
        CelSpriteAtlas._inkRoundRect(ctx, cx + 1, 29 + rOffY, 6, 8, 1, '#365314', ox, 1);
        // Botas de aventurero con brillo cálido
        CelSpriteAtlas._inkRoundRect(ctx, cx - 7, 35 + lOffY, 6, 5, 1, '#854d0e', ox, 1);
        CelSpriteAtlas._inkRoundRect(ctx, cx + 1, 35 + rOffY, 6, 5, 1, '#581c3a', ox, 1);
        ctx.fillStyle = '#fde68a';
        ctx.fillRect(cx - 5, 36 + lOffY, 2, 1);
        ctx.fillRect(cx + 3, 36 + rOffY, 2, 1);
      }

      // 2. Cola de bufanda trasera / Capa al viento
      if (facing === 'down') {
        const tailShift = stepFrame === 1 ? -1 : stepFrame === 3 ? 1 : 0;
        CelSpriteAtlas._inkRoundRect(ctx, cx - 11 + tailShift, 18 + by, 5, 10, 1, '#9f1239', ox, 1);
      }

      // 3. Torso: Chaqueta azul cobalto + camisa blanca + cinturón dorado
      const torsoW = (facing === 'left' || facing === 'right') ? 12 : 16;
      const torsoX = cx - Math.floor(torsoW * 0.5);
      CelSpriteAtlas._inkRoundRect(ctx, torsoX, 18 + by, torsoW, 13, 2, '#2563eb', ox, 1);
      ctx.fillStyle = '#1e3a8a';
      ctx.fillRect(torsoX + 1, 25 + by, torsoW - 2, 4);
      ctx.fillStyle = '#60a5fa';
      ctx.fillRect(torsoX + 2, 19 + by, torsoW - 4, 2);

      if (facing === 'down') {
        // Camisa interior blanca y solapa abierta
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(cx - 2, 20 + by, 4, 7);
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(cx - 2, 25 + by, 4, 2);
      } else if (facing === 'up') {
        // Mochila/pliegue de chaqueta trasero
        ctx.fillStyle = '#1e1b4b';
        ctx.fillRect(cx - 5, 20 + by, 10, 8);
        ctx.fillStyle = '#60a5fa';
        ctx.fillRect(cx - 4, 21 + by, 3, 5);
        ctx.fillRect(cx + 1, 21 + by, 3, 5);

        // Vaina diagonal y empuñadura rúnica de la Espada del Alba cruzando la espalda
        if (hasSword) {
          ctx.fillStyle = ox;
          ctx.fillRect(cx - 7, 13 + by, 6, 4);
          ctx.fillRect(cx - 4, 17 + by, 10, 12);
          ctx.fillStyle = '#334155';
          for (let s = 0; s < 8; s++) {
            ctx.fillRect(cx - 5 + s, 18 + by + s, 3, 3);
          }
          ctx.fillStyle = '#facc15';
          ctx.fillRect(cx - 6, 15 + by, 5, 2);
          ctx.fillStyle = '#38bdf8';
          ctx.fillRect(cx - 6, 13 + by, 2, 2);
        }
      }

      // Cinturón de cuero y hebilla dorada de la Reliquia
      ctx.fillStyle = '#581c3a';
      ctx.fillRect(torsoX + 1, 26 + by, torsoW - 2, 3);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(cx - 2, 26 + by, 4, 3);

      // Bufanda carmesí alrededor del cuello
      CelSpriteAtlas._inkRoundRect(ctx, cx - 6, 16 + by, 12, 4, 1, '#e11d48', ox, 1);
      ctx.fillStyle = '#fda4af';
      ctx.fillRect(cx - 4, 17 + by, 6, 1);

      // 4. Brazos y Guantelete Elemental con gema brillante
      if (facing === 'left' || facing === 'right') {
        const isRight = facing === 'right';
        const gx = isRight ? cx - 2 : cx - 5;
        const gy = 19 + by - Math.round(armSwing * 0.5);
        CelSpriteAtlas._inkRoundRect(ctx, gx, gy, 7, 9, 1, '#334155', ox, 1);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(gx + 1, gy + 1, 5, 2);
        ctx.fillStyle = ox;
        ctx.fillRect(gx + 2, gy + 3, 4, 4);
        ctx.fillStyle = gauntletGemColor || '#fb923c';
        ctx.fillRect(gx + 3, gy + 4, 2, 2);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(gx + 3, gy + 4, 1, 1);
      } else if (facing === 'up') {
        // Brazos traseros equilibrados al caminar
        CelSpriteAtlas._inkRoundRect(ctx, cx - 10, 19 + by + armSwing, 4, 8, 1, '#2563eb', ox, 1);
        CelSpriteAtlas._inkRoundRect(ctx, cx + 6, 18 + by - armSwing, 5, 9, 1, '#334155', ox, 1);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(cx + 7, 19 + by - armSwing, 3, 2);
      } else {
        // Brazo izquierdo (mano libre)
        const ly = 19 + by + armSwing;
        CelSpriteAtlas._inkRoundRect(ctx, cx - 11, ly, 4, 8, 1, '#2563eb', ox, 1);
        ctx.fillStyle = '#fed7aa';
        ctx.fillRect(cx - 10, ly + 5, 2, 2);
        // Brazo derecho: Guantelete Relicario metálico con núcleo luminoso
        const gy = 18 + by - armSwing;
        CelSpriteAtlas._inkRoundRect(ctx, cx + 6, gy, 6, 10, 1, '#334155', ox, 1);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(cx + 7, gy + 1, 4, 2);
        ctx.fillStyle = ox;
        ctx.fillRect(cx + 7, gy + 4, 4, 4);
        ctx.fillStyle = gauntletGemColor || '#fb923c';
        ctx.fillRect(cx + 8, gy + 5, 2, 2);
        ctx.fillStyle = '#fef9c3';
        ctx.fillRect(cx + 8, gy + 5, 1, 1);
      }

      // 5. Cabeza y Rostro Anime Pixel-Art
      CelSpriteAtlas._inkRoundRect(ctx, cx - 7, 6 + by, 14, 12, 3, '#fed7aa', ox, 1);
      ctx.fillStyle = '#e2a395';
      ctx.fillRect(cx - 5, 15 + by, 10, 2);

      if (facing === 'down') {
        // Ojos expresivos con iris cian y brillo especular
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(cx - 4, 12 + by, 2, 3);
        ctx.fillRect(cx + 2, 12 + by, 2, 3);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(cx - 4, 14 + by, 2, 1);
        ctx.fillRect(cx + 2, 14 + by, 2, 1);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(cx - 4, 12 + by, 1, 1);
        ctx.fillRect(cx + 2, 12 + by, 1, 1);

        // Cabello castaño puntiagudo completo (contorno + masa + mechones + brillo)
        ctx.fillStyle = hairOutline;
        ctx.fillRect(cx - 7, 3 + by, 14, 2);
        ctx.fillRect(cx - 9, 5 + by, 18, 6);
        ctx.fillRect(cx - 9, 10 + by, 3, 4);
        ctx.fillRect(cx + 6, 10 + by, 3, 4);
        ctx.fillStyle = hairBase;
        ctx.fillRect(cx - 6, 4 + by, 12, 2);
        ctx.fillRect(cx - 8, 6 + by, 16, 4);
        ctx.fillRect(cx - 8, 10 + by, 2, 3);
        ctx.fillRect(cx + 6, 10 + by, 2, 3);
        // Sombra y mechones del flequillo
        ctx.fillStyle = hairDark;
        ctx.fillRect(cx - 5, 10 + by, 3, 2);
        ctx.fillRect(cx - 1, 9 + by, 3, 3);
        ctx.fillRect(cx + 3, 10 + by, 3, 2);
        // Brillo cálido superior
        ctx.fillStyle = hairLight;
        ctx.fillRect(cx - 5, 5 + by, 9, 2);
        ctx.fillStyle = hairHighlight;
        ctx.fillRect(cx - 3, 4 + by, 5, 1);

        // Bandana azul cobalto + broche dorado
        ctx.fillStyle = '#1d4ed8';
        ctx.fillRect(cx - 7, 8 + by, 14, 2);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(cx + 3, 8 + by, 2, 2);
      } else if (facing === 'up') {
        // Parte trasera de cabello completo + cinta de bandana azul
        ctx.fillStyle = hairOutline;
        ctx.fillRect(cx - 7, 3 + by, 14, 14);
        ctx.fillRect(cx - 9, 5 + by, 18, 10);
        ctx.fillStyle = hairDark;
        ctx.fillRect(cx - 8, 6 + by, 16, 9);
        ctx.fillRect(cx - 6, 4 + by, 12, 12);
        ctx.fillStyle = hairBase;
        ctx.fillRect(cx - 6, 4 + by, 12, 7);
        ctx.fillRect(cx - 7, 6 + by, 14, 5);
        ctx.fillStyle = hairLight;
        ctx.fillRect(cx - 4, 5 + by, 8, 2);
        ctx.fillStyle = '#1d4ed8';
        ctx.fillRect(cx - 7, 10 + by, 14, 2);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(cx - 1, 10 + by, 2, 2);
      } else {
        const dir = facing === 'right' ? 1 : -1;
        // Ojo lateral
        const eyeX = dir > 0 ? cx + 2 : cx - 4;
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(eyeX, 12 + by, 2, 3);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(eyeX, 14 + by, 2, 1);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(eyeX, 12 + by, 1, 1);

        // Perfil de cabello con nuca y flequillo puntiagudo
        const backOff = dir > 0 ? -9 : -7;
        ctx.fillStyle = hairOutline;
        ctx.fillRect(cx - 7, 3 + by, 14, 2);
        ctx.fillRect(cx + backOff, 5 + by, 16, 6);
        ctx.fillRect(cx + (dir > 0 ? -9 : 5), 10 + by, 4, 5);
        ctx.fillStyle = hairBase;
        ctx.fillRect(cx - 6, 4 + by, 12, 2);
        ctx.fillRect(cx + backOff + 1, 6 + by, 14, 4);
        ctx.fillRect(cx + (dir > 0 ? -8 : 5), 10 + by, 3, 4);
        // Mechón frontal
        ctx.fillStyle = hairDark;
        ctx.fillRect(cx + (dir > 0 ? 4 : -8), 9 + by, 4, 3);
        ctx.fillStyle = hairLight;
        ctx.fillRect(cx - 4, 5 + by, 8, 2);
        ctx.fillStyle = '#1d4ed8';
        ctx.fillRect(cx - 7, 8 + by, 14, 2);
      }
    });
  }

  // =========================================================================
  // NPCS ALIADOS Y CIUDADANOS — Animación Multi-Frame + Oficios RPG
  // =========================================================================

  /**
   * Genera u obtiene el sprite animado de un NPC aliado o ciudadano (44x48 px).
   * Soporta roles RPG (`tarak`, `valerio`, `blacksmith`, `alchemist`, `guard`, `villager`),
   * fotogramas de acción/caminata (`0..3`), orientación y parpadeo natural.
   * @param {'tarak'|'valerio'|'blacksmith'|'alchemist'|'guard'|'villager'|string} [variant='tarak']
   * @param {number} [animFrame=0] - Frame de animación (0..3)
   * @param {'down'|'up'|'left'|'right'} [facing='down']
   * @param {string} [biome='cave_exit_intro']
   * @param {boolean} [blink=false]
   * @returns {HTMLCanvasElement}
   */
  static getNPCSprite(variant = 'tarak', animFrame = 0, facing = 'down', biome = 'cave_exit_intro', blink = false) {
    const f = ((Math.floor(animFrame) % 4) + 4) % 4;
    const effBlink = facing === 'up' ? false : Boolean(blink);
    const effBiome = (variant === 'tarak' || variant === 'valerio') ? 'shared' : (biome || 'cave_exit_intro');
    const key = `npc_v3_${variant}_${f}_${facing}_${effBiome}_${effBlink ? 1 : 0}`;
    return CelSpriteAtlas.getOrBake(key, 44, 48, (ctx) => {
      const cx = 22;
      const by = (f === 1 || f === 3) ? -1 : 0;
      const legStep = f === 1 ? -2 : f === 3 ? 2 : 0;
      const armPhase = f === 1 ? -2 : f === 2 ? 2 : f === 3 ? 1 : 0;
      const ox = INK;

      ctx.fillStyle = COOL_SHADOW_TINT;
      ctx.beginPath();
      ctx.ellipse(cx, 43, 10, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();

      // Piernas y botas articuladas (animación de marcha/balanceo)
      CelSpriteAtlas._inkRoundRect(ctx, cx - 6, 33 + Math.min(0, legStep), 5, 8, 1, '#334155', ox, 1);
      CelSpriteAtlas._inkRoundRect(ctx, cx + 1, 33 + Math.min(0, -legStep), 5, 8, 1, '#1e293b', ox, 1);
      CelSpriteAtlas._inkRoundRect(ctx, cx - 7, 38 + Math.min(0, legStep), 6, 4, 1, '#581c3a', ox, 1);
      CelSpriteAtlas._inkRoundRect(ctx, cx + 1, 38 + Math.min(0, -legStep), 6, 4, 1, '#451a03', ox, 1);

      const drawFaceEyes = (eyeY = 14 + by, irisColor = '#1e293b') => {
        const shiftX = facing === 'left' ? -2 : facing === 'right' ? 2 : 0;
        if (facing === 'up') return;
        if (effBlink) {
          ctx.fillStyle = ox;
          ctx.fillRect(cx - 4 + shiftX, eyeY + 1, 3, 1);
          ctx.fillRect(cx + 1 + shiftX, eyeY + 1, 3, 1);
          return;
        }
        ctx.fillStyle = ox;
        ctx.fillRect(cx - 4 + shiftX, eyeY, 2, 3);
        ctx.fillRect(cx + 2 + shiftX, eyeY, 2, 3);
        ctx.fillStyle = irisColor;
        ctx.fillRect(cx - 4 + shiftX, eyeY + 2, 2, 1);
        ctx.fillRect(cx + 2 + shiftX, eyeY + 2, 2, 1);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(cx - 4 + shiftX, eyeY, 1, 1);
        ctx.fillRect(cx + 2 + shiftX, eyeY, 1, 1);
      };

      if (variant === 'blacksmith') {
        // Maestro Herrero con peto de cuero, guantes de forja y martillo animado
        CelSpriteAtlas._inkRoundRect(ctx, cx - 10, 19 + by, 20, 16, 3, '#7c2d12', ox, 1);
        ctx.fillStyle = '#451a03';
        ctx.fillRect(cx - 8, 28 + by, 16, 6);
        // Delantal de cuero curtido + hebilla de bronce
        CelSpriteAtlas._inkRoundRect(ctx, cx - 6, 20 + by, 12, 15, 2, '#b45309', ox, 1);
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(cx - 2, 22 + by, 4, 3);
        // Brazo y martillo pesado subiendo/bajando con f
        const hammerY = f === 0 ? 12 : f === 1 ? 10 : f === 2 ? 22 : 16;
        CelSpriteAtlas._inkRoundRect(ctx, cx + 8, 20 + by, 5, 9, 1, '#fed7aa', ox, 1);
        ctx.fillStyle = '#78350f';
        ctx.fillRect(cx + 10, hammerY + by, 2, 12);
        CelSpriteAtlas._inkRoundRect(ctx, cx + 7, hammerY - 2 + by, 8, 5, 1, '#64748b', ox, 1);
        ctx.fillStyle = '#fb923c';
        ctx.fillRect(cx + 8, hammerY - 1 + by, 5, 2);
        // Cabeza + banda de sudor + barba espesa
        CelSpriteAtlas._inkRoundRect(ctx, cx - 7, 8 + by, 14, 12, 4, '#fdba74', ox, 1);
        CelSpriteAtlas._inkRoundRect(ctx, cx - 6, 16 + by, 12, 5, 2, '#57534e', ox, 1);
        CelSpriteAtlas._inkRoundRect(ctx, cx - 8, 6 + by, 16, 4, 1, '#991b1b', ox, 1);
        drawFaceEyes(13 + by, '#f59e0b');
      } else if (variant === 'alchemist') {
        // Mago/Alquimista con túnica mística, frascos brillantes y cayado con matraz
        const robeCol = biome === 'ash_caldera' ? '#7c2d12' : biome === 'astral_citadel' ? '#4338ca' : '#0f766e';
        const trimCol = biome === 'ash_caldera' ? '#fb923c' : biome === 'astral_citadel' ? '#e879f9' : '#5eead4';
        CelSpriteAtlas._inkRoundRect(ctx, cx - 9, 19 + by, 18, 17, 4, robeCol, ox, 1);
        ctx.fillStyle = trimCol;
        ctx.fillRect(cx - 2, 20 + by, 4, 15);
        // Frascos luminosos en el cinturón
        CelSpriteAtlas._inkRoundRect(ctx, cx - 8, 28 + by, 4, 5, 1, '#4ade80', ox, 1);
        CelSpriteAtlas._inkRoundRect(ctx, cx + 4, 28 + by, 4, 5, 1, '#a855f7', ox, 1);
        // Bastón con ampolla flotante que oscila
        const flaskOff = f === 1 ? -2 : f === 3 ? 2 : 0;
        ctx.fillStyle = '#78350f';
        ctx.fillRect(cx - 12, 12 + by, 3, 25);
        CelSpriteAtlas._inkEllipse(ctx, cx - 11, 10 + by + flaskOff, 4, 4, trimCol, ox, 1);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(cx - 12, 9 + by + flaskOff, 2, 2);
        // Cabeza + capucha puntiaguda
        CelSpriteAtlas._inkRoundRect(ctx, cx - 7, 8 + by, 14, 11, 4, '#fed7aa', ox, 1);
        CelSpriteAtlas._inkRoundRect(ctx, cx - 9, 4 + by, 18, 6, 3, robeCol, ox, 1);
        ctx.fillStyle = trimCol;
        ctx.fillRect(cx - 6, 5 + by, 12, 2);
        drawFaceEyes(13 + by, trimCol);
      } else if (variant === 'guard') {
        // Guardia de ciudadela/aldea con yelmo, escudo lateral y alabarda
        const armorCol = biome === 'ash_caldera' ? '#44403c' : biome === 'astral_citadel' ? '#312e81' : '#475569';
        const crestCol = biome === 'ash_caldera' ? '#f97316' : biome === 'astral_citadel' ? '#facc15' : biome === 'marsh_of_spores' ? '#2dd4bf' : '#16a34a';
        CelSpriteAtlas._inkRoundRect(ctx, cx - 9, 19 + by, 18, 16, 3, armorCol, ox, 1);
        ctx.fillStyle = crestCol;
        ctx.fillRect(cx - 6, 22 + by, 12, 3);
        // Escudo en brazo izquierdo + lanza en derecho
        CelSpriteAtlas._inkRoundRect(ctx, cx - 13, 20 + by + Math.round(armPhase * 0.5), 6, 12, 2, '#92400e', ox, 1);
        ctx.fillStyle = crestCol;
        ctx.fillRect(cx - 11, 24 + by + Math.round(armPhase * 0.5), 2, 4);
        ctx.fillStyle = '#78350f';
        ctx.fillRect(cx + 10, 6 + by - Math.round(armPhase * 0.5), 2, 32);
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(cx + 9, 2 + by - Math.round(armPhase * 0.5), 4, 6);
        // Yelmo con penacho
        CelSpriteAtlas._inkRoundRect(ctx, cx - 7, 7 + by, 14, 12, 3, '#64748b', ox, 1);
        ctx.fillStyle = crestCol;
        ctx.fillRect(cx - 2, 3 + by, 4, 5);
        ctx.fillStyle = '#090919';
        ctx.fillRect(cx - 5, 13 + by, 10, 3);
        ctx.fillStyle = '#fde68a';
        ctx.fillRect(cx - 4, 14 + by, 2, 1);
        ctx.fillRect(cx + 2, 14 + by, 2, 1);
      } else if (variant === 'villager') {
        // Aldeano/habitante adaptado cromáticamente a cada bioma
        const tunic = biome === 'marsh_of_spores' ? '#0d9488' : biome === 'ash_caldera' ? '#9a3412' : biome === 'astral_citadel' ? '#4f46e5' : '#65a30d';
        const sash = biome === 'astral_citadel' ? '#fde047' : '#d97706';
        CelSpriteAtlas._inkRoundRect(ctx, cx - 8, 20 + by, 16, 15, 3, tunic, ox, 1);
        ctx.fillStyle = sash;
        ctx.fillRect(cx - 7, 27 + by, 14, 3);
        // Brazos balanceándose
        CelSpriteAtlas._inkRoundRect(ctx, cx - 11, 21 + by + armPhase, 4, 8, 1, tunic, ox, 1);
        CelSpriteAtlas._inkRoundRect(ctx, cx + 7, 21 + by - armPhase, 4, 8, 1, tunic, ox, 1);
        CelSpriteAtlas._inkRoundRect(ctx, cx - 7, 8 + by, 14, 12, 4, '#fed7aa', ox, 1);
        CelSpriteAtlas._inkRoundRect(ctx, cx - 8, 5 + by, 16, 5, 2, '#78350f', ox, 1);
        drawFaceEyes(13 + by, '#1e293b');
      } else if (variant === 'tarak') {
        // Mochila de cuero con pergamino enrollado
        CelSpriteAtlas._inkRoundRect(ctx, cx - 10.5, 18 + by, 7, 13.5, 2.5, '#7c2d12', ox, 1.75);
        CelSpriteAtlas._inkRoundRect(ctx, cx - 11, 15.5 + by, 6.5, 3.2, 1.4, '#fef3c7', ox, 1.4);
        // Gabán verde bosque
        CelSpriteAtlas._inkRoundRect(ctx, cx - 8, 20 + by, 16, 15.5, 3.5, '#15803d', ox, 1.9);
        ctx.fillStyle = '#0f3d44';
        ctx.fillRect(cx - 6.5, 28 + by, 13, 6);
        // Bufanda dorada con ligero ondeo según frame
        CelSpriteAtlas._inkRoundRect(ctx, cx - 6.5, 18.5 + by, 13, 5.2, 2, '#f59e0b', ox, 1.6);
        ctx.fillStyle = '#fde68a';
        ctx.fillRect(cx - 4.5 + (f === 2 ? 1 : 0), 19.4 + by, 8, 1.4);
        // Cabeza + ojos
        CelSpriteAtlas._inkRoundRect(ctx, cx - 7.5, 8 + by, 15, 12, 5, '#fed7aa', ox, 1.8);
        ctx.fillStyle = '#e2a395';
        ctx.fillRect(cx - 6, 16.8 + by, 12, 2);
        drawFaceEyes(13 + by, '#0f172a');
        // Boina de explorador + pluma oscilante
        CelSpriteAtlas._inkRoundRect(ctx, cx - 9, 5 + by, 18, 5.5, 2.5, '#166534', ox, 1.8);
        ctx.fillStyle = '#4ade80';
        ctx.fillRect(cx - 6.5, 5.9 + by, 11, 1.5);
        CelSpriteAtlas._inkRoundRect(ctx, cx + 5.5, 3.2 + by + (f === 1 ? -1 : 0), 5, 2.2, 1, '#fbbf24', ox, 1.2);
      } else {
        // Aliado de rescate / Viajero (Valerio, Lira, Borin, Aurelia)
        CelSpriteAtlas._inkRoundRect(ctx, cx - 10, 19 + by, 20, 17, 4, '#312e81', ox, 1.9);
        ctx.fillStyle = '#1e1b4b';
        ctx.fillRect(cx - 8.5, 29 + by, 17, 6);
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(cx - 1.5, 20.5 + by, 3, 14);
        CelSpriteAtlas._inkRoundRect(ctx, cx - 8, 18.5 + by, 16, 12.5, 3.2, '#e2e8f0', ox, 1.8);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(cx - 6.5, 25.5 + by, 13, 4);
        CelSpriteAtlas._inkRoundRect(ctx, cx - 7.5, 8 + by, 15, 12, 4.8, '#fed7aa', ox, 1.8);
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(cx - 5, 11.6 + by, 3.8, 1.8);
        ctx.fillRect(cx + 1.2, 11.6 + by, 3.8, 1.8);
        drawFaceEyes(13.4 + by, '#1e293b');
        CelSpriteAtlas._inkRoundRect(ctx, cx - 8.5, 4.5 + by, 17, 5.5, 2.5, '#475569', ox, 1.8);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(cx - 6.5, 5.4 + by, 12, 1.4);
        const orbFloat = f === 1 ? -1 : f === 3 ? 1 : 0;
        CelSpriteAtlas._inkRoundRect(ctx, cx + 9, 7 + by + orbFloat, 6, 7.5, 2, '#fbbf24', ox, 1.5);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(cx + 10.6, 8.6 + by + orbFloat, 2.2, 2.6);
      }
    });
  }

  // =========================================================================
  // ENEMIGOS, ARQUETIPOS REGIONALES Y MINI-JEFES — Sprites Multi-Frame
  // =========================================================================

  /**
   * Genera u obtiene el sprite detallado animado de un enemigo (44x44), mini-jefe (50x50)
   * o jefe regional (56x56). Soporta 3 fotogramas de locomoción/acción (`animFrame: 0..2`).
   * @param {string} [archetype='hound']
   * @param {string} [element='plantas']
   * @param {boolean} [isHurt=false]
   * @param {number} [animFrame=0]
   * @returns {HTMLCanvasElement}
   */
  static getEnemySprite(archetype = 'hound', element = 'plantas', isHurt = false, animFrame = 0) {
    const isBoss = typeof archetype === 'string' && archetype.startsWith('boss_');
    const isMiniBoss = typeof archetype === 'string' && archetype.startsWith('miniboss_');
    const spriteSize = isBoss ? 56 : isMiniBoss ? 50 : 44;
    const f = ((Math.floor(animFrame) % 3) + 3) % 3;
    const key = `enemy_v5_${archetype}_${element}_${isHurt ? 1 : 0}_${f}`;
    return CelSpriteAtlas.getOrBake(key, spriteSize, spriteSize, (ctx) => {
      const cx = Math.floor(spriteSize / 2);
      const ox = INK;
      const pal = ELEMENT_PALETTES[element] || ELEMENT_PALETTES.plantas;
      const fillBase = isHurt ? '#ffffff' : pal.base;
      const fillDark = isHurt ? '#fef08a' : pal.dark;
      const fillLight = isHurt ? '#ffffff' : pal.light;
      const stepL = f === 1 ? -2 : f === 2 ? 2 : 0;
      const stepR = -stepL;
      const bob = f === 1 ? -1 : f === 2 ? 1 : 0;

      if (archetype === 'hound') {
        ctx.fillStyle = ox;
        ctx.fillRect(cx - 17, 13 + bob, 5, 4);
        ctx.fillRect(cx - 15, 17 + bob, 4, 8);
        ctx.fillRect(cx - 12, 22 + bob, 4, 4);
        ctx.fillStyle = fillDark;
        ctx.fillRect(cx - 16, 14 + bob, 3, 2);
        ctx.fillRect(cx - 14, 16 + bob, 2, 7);
        ctx.fillStyle = fillLight;
        ctx.fillRect(cx - 16, 14 + bob, 1, 2);

        CelSpriteAtlas._inkRoundRect(ctx, cx - 10 + stepL, 30, 5, 9, 1, fillDark, ox, 1);
        CelSpriteAtlas._inkRoundRect(ctx, cx + 5 + stepR, 30, 5, 9, 1, fillDark, ox, 1);
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(cx - 9 + stepL, 37, 1, 1);
        ctx.fillRect(cx + 6 + stepR, 37, 1, 1);

        CelSpriteAtlas._inkEllipse(ctx, cx, 26 + bob, 12, 8, fillBase, ox, 1);
        ctx.fillStyle = fillDark;
        ctx.fillRect(cx - 9, 29 + bob, 18, 3);
        ctx.fillStyle = fillLight;
        ctx.fillRect(cx - 7, 21 + bob, 14, 2);

        for (let i = -1; i <= 1; i++) {
          const sx = cx + i * 5;
          ctx.fillStyle = ox;
          ctx.fillRect(sx - 2, 16 + bob, 5, 4);
          ctx.fillRect(sx - 1, 14 + bob, 3, 2);
          ctx.fillStyle = fillLight;
          ctx.fillRect(sx - 1, 15 + bob, 3, 3);
        }

        ctx.fillStyle = ox;
        ctx.fillRect(cx - 11, 5 + bob, 5, 7);
        ctx.fillRect(cx + 6, 5 + bob, 5, 7);
        ctx.fillStyle = fillDark;
        ctx.fillRect(cx - 10, 5 + bob, 3, 6);
        ctx.fillRect(cx + 7, 5 + bob, 3, 6);

        CelSpriteAtlas._inkRoundRect(ctx, cx - 9, 10 + bob, 18, 13, 3, fillBase, ox, 1);
        ctx.fillStyle = fillDark;
        ctx.fillRect(cx - 7, 19 + bob, 14, 3);
        ctx.fillStyle = isHurt ? '#f97316' : '#fef08a';
        ctx.fillRect(cx - 6, 13 + bob, 3, 2);
        ctx.fillRect(cx + 3, 13 + bob, 3, 2);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(cx - 4, 20 + bob, 2, 2);
        ctx.fillRect(cx + 2, 20 + bob, 2, 2);
      } else if (archetype === 'artillery') {
        CelSpriteAtlas._inkRoundRect(ctx, cx - 9, 30 + Math.min(0, stepL), 6, 9, 1, fillDark, ox, 1);
        CelSpriteAtlas._inkRoundRect(ctx, cx + 3, 30 + Math.min(0, stepR), 6, 9, 1, fillDark, ox, 1);
        CelSpriteAtlas._inkEllipse(ctx, cx, 27 + bob, 10, 8, fillBase, ox, 1);
        const capColor = isHurt ? '#ffffff' : (element === 'fuego' ? '#fb7185' : element === 'kinetic' ? '#6366f1' : '#9333ea');
        const capDark = isHurt ? '#fef08a' : (element === 'fuego' ? '#9f1239' : element === 'kinetic' ? '#312e81' : '#3b0764');
        CelSpriteAtlas._inkEllipse(ctx, cx, 13 + bob, 15 + (f === 1 ? 1 : 0), 9, capColor, ox, 1);
        ctx.fillStyle = capDark;
        ctx.fillRect(cx - 12, 17 + bob, 24, 3);
        ctx.fillStyle = fillLight;
        ctx.fillRect(cx - 10, 9 + bob, 4, 3);
        ctx.fillRect(cx + 5, 8 + bob, 4, 3);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(cx - 5, 23 + bob, 2, 2);
        ctx.fillRect(cx + 3, 23 + bob, 2, 2);
        CelSpriteAtlas._inkEllipse(ctx, cx, 29 + bob, 3, 3, '#0b101d', fillLight, 1);
      } else if (archetype === 'tank') {
        const steelMid = isHurt ? '#ffffff' : '#475569';
        const steelDark = isHurt ? '#fef08a' : '#1e293b';
        const steelLight = isHurt ? '#ffffff' : '#94a3b8';

        CelSpriteAtlas._inkRoundRect(ctx, cx - 10, 34 + Math.min(0, stepL), 7, 7, 1, steelDark, ox, 1);
        CelSpriteAtlas._inkRoundRect(ctx, cx + 3, 34 + Math.min(0, stepR), 7, 7, 1, steelDark, ox, 1);

        const maceOff = f === 1 ? -2 : f === 2 ? 2 : 0;
        CelSpriteAtlas._inkRoundRect(ctx, cx + 11, 20 + maceOff, 4, 14, 1, '#78350f', ox, 1);
        CelSpriteAtlas._inkEllipse(ctx, cx + 14, 18 + maceOff, 5, 5, steelMid, ox, 1);

        CelSpriteAtlas._inkRoundRect(ctx, cx - 11, 16 + bob, 22, 19, 4, steelMid, ox, 1);
        ctx.fillStyle = steelDark;
        ctx.fillRect(cx - 9, 28 + bob, 18, 6);
        ctx.fillStyle = steelLight;
        ctx.fillRect(cx - 8, 18 + bob, 16, 2);
        ctx.fillStyle = isHurt ? '#ffffff' : '#eab308';
        ctx.fillRect(cx - 10, 27 + bob, 20, 2);
        CelSpriteAtlas._inkEllipse(ctx, cx + 1, 22 + bob, 3, 3, fillBase, ox, 1);

        CelSpriteAtlas._inkRoundRect(ctx, cx - 14, 15 + bob, 7, 9, 2, fillBase, ox, 1);
        CelSpriteAtlas._inkRoundRect(ctx, cx + 7, 15 + bob, 7, 9, 2, fillDark, ox, 1);

        CelSpriteAtlas._inkEllipse(ctx, cx, 10 + bob, 9, 7, steelDark, ox, 1);
        ctx.fillStyle = ox;
        ctx.fillRect(cx - 12, 5 + bob, 3, 5);
        ctx.fillRect(cx + 9, 5 + bob, 3, 5);
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(cx - 11, 6 + bob, 2, 3);
        ctx.fillRect(cx + 9, 6 + bob, 2, 3);
        ctx.fillStyle = '#090919';
        ctx.fillRect(cx - 6, 10 + bob, 12, 3);
        ctx.fillStyle = isHurt ? '#f97316' : pal.glow;
        ctx.fillRect(cx - 5, 11 + bob, 3, 2);
        ctx.fillRect(cx + 2, 11 + bob, 3, 2);
      } else if (archetype === 'duelist') {
        CelSpriteAtlas._inkRoundRect(ctx, cx - 11, 17 + bob, 22, 17, 3, isHurt ? '#ffffff' : '#1e1b4b', ox, 1);
        ctx.fillStyle = fillDark;
        ctx.fillRect(cx - 9, 29 + bob, 18, 4);
        ctx.fillStyle = isHurt ? '#fef08a' : '#4338ca';
        ctx.fillRect(cx - 4, 18 + bob, 8, 14);
        CelSpriteAtlas._inkRoundRect(ctx, cx - 10, 15 + bob, 20, 5, 2, fillDark, ox, 1);
        CelSpriteAtlas._inkEllipse(ctx, cx, 11 + bob, 8, 7, isHurt ? '#ffffff' : '#1e1b4b', ox, 1);
        CelSpriteAtlas._inkRoundRect(ctx, cx - 6, 8 + bob, 12, 10, 3, isHurt ? '#ffffff' : '#f8fafc', ox, 1);
        ctx.fillStyle = isHurt ? '#f97316' : pal.glow;
        ctx.fillRect(cx - 4, 11 + bob, 3, 2);
        ctx.fillRect(cx + 1, 11 + bob, 3, 2);
        const bladeCol = isHurt ? '#ffffff' : '#e2e8f0';
        const dOff = f === 1 ? -2 : f === 2 ? 2 : 0;
        for (let d = 0; d < 7; d++) {
          ctx.fillStyle = ox;
          ctx.fillRect(cx + 9 + d, 25 + dOff - d, 3, 3);
          ctx.fillRect(cx - 12 - d, 26 - dOff - d, 3, 3);
          ctx.fillStyle = bladeCol;
          ctx.fillRect(cx + 10 + d, 25 + dOff - d, 2, 2);
          ctx.fillRect(cx - 11 - d, 26 - dOff - d, 2, 2);
        }
      } else if (archetype === 'sentinel_ether') {
        const hover = f === 1 ? -2 : f === 2 ? 2 : 0;
        CelSpriteAtlas._inkRoundRect(ctx, cx - 10, 12 + hover, 20, 22, 5, isHurt ? '#ffffff' : '#312e81', ox, 1);
        CelSpriteAtlas._inkEllipse(ctx, cx, 10 + hover, 7, 5, isHurt ? '#ffffff' : '#4338ca', ox, 1);
        ctx.fillStyle = isHurt ? '#f97316' : '#38bdf8';
        ctx.fillRect(cx - 4, 9 + hover, 8, 3);
        CelSpriteAtlas._inkEllipse(ctx, cx, 21 + hover, 5, 5, isHurt ? '#ffffff' : '#c084fc', ox, 1);
        ctx.fillStyle = '#f5d0fe';
        ctx.fillRect(cx - 2, 19 + hover, 4, 4);
        CelSpriteAtlas._inkRoundRect(ctx, cx - 16, 14 - hover, 5, 11, 2, fillBase, ox, 1);
        CelSpriteAtlas._inkRoundRect(ctx, cx + 11, 14 - hover, 5, 11, 2, fillBase, ox, 1);
      } else if (archetype === 'stalker_ambusher') {
        // Acechador de Ramas / Pantano agazapado con manto vegetal y zarpas dobles
        CelSpriteAtlas._inkRoundRect(ctx, cx - 11 + stepL, 30, 5, 8, 1, '#14532d', ox, 1);
        CelSpriteAtlas._inkRoundRect(ctx, cx + 5 + stepR, 30, 5, 8, 1, '#14532d', ox, 1);
        CelSpriteAtlas._inkEllipse(ctx, cx, 23 + bob, 12, 9, isHurt ? '#ffffff' : '#166534', ox, 1);
        CelSpriteAtlas._inkRoundRect(ctx, cx - 9, 10 + bob, 18, 12, 4, isHurt ? '#ffffff' : '#15803d', ox, 1);
        ctx.fillStyle = '#fde047';
        ctx.fillRect(cx - 5, 14 + bob, 3, 2);
        ctx.fillRect(cx + 2, 14 + bob, 3, 2);
        ctx.fillStyle = '#bef264';
        ctx.fillRect(cx - 14, 22 + bob + stepL, 5, 3);
        ctx.fillRect(cx + 9, 22 + bob + stepR, 5, 3);
      } else if (archetype === 'spore_alchemist') {
        // Alquimista de Esporas con capucha violeta y incensario tóxico
        CelSpriteAtlas._inkRoundRect(ctx, cx - 9, 18 + bob, 18, 18, 4, isHurt ? '#ffffff' : '#115e59', ox, 1);
        CelSpriteAtlas._inkRoundRect(ctx, cx - 8, 7 + bob, 16, 12, 4, isHurt ? '#ffffff' : '#6b21a8', ox, 1);
        ctx.fillStyle = '#5eead4';
        ctx.fillRect(cx - 4, 13 + bob, 3, 2);
        ctx.fillRect(cx + 1, 13 + bob, 3, 2);
        CelSpriteAtlas._inkEllipse(ctx, cx + 13, 22 - bob, 5, 5, '#a855f7', ox, 1);
        ctx.fillStyle = '#5eead4';
        ctx.fillRect(cx + 12, 21 - bob, 2, 2);
      } else if (archetype === 'pyro_smith') {
        // Herrero Piroclástico con máscara de bronce y tenazas incandescentes
        CelSpriteAtlas._inkRoundRect(ctx, cx - 12, 16 + bob, 24, 21, 4, isHurt ? '#ffffff' : '#292524', ox, 1);
        ctx.fillStyle = '#b45309';
        ctx.fillRect(cx - 8, 22 + bob, 16, 12);
        CelSpriteAtlas._inkRoundRect(ctx, cx - 8, 7 + bob, 16, 11, 3, isHurt ? '#ffffff' : '#9a3412', ox, 1);
        ctx.fillStyle = '#fde047';
        ctx.fillRect(cx - 5, 11 + bob, 4, 2);
        ctx.fillRect(cx + 1, 11 + bob, 4, 2);
        CelSpriteAtlas._inkRoundRect(ctx, cx + 11, 18 + stepL, 6, 14, 2, '#ea580c', ox, 1);
      } else if (archetype === 'void_blinker') {
        // Acechador del Vacío flotante con guja astral
        const hv = f === 1 ? -2 : f === 2 ? 2 : 0;
        CelSpriteAtlas._inkRoundRect(ctx, cx - 9, 14 + hv, 18, 20, 4, isHurt ? '#ffffff' : '#1e1b4b', ox, 1);
        CelSpriteAtlas._inkEllipse(ctx, cx, 10 + hv, 7, 6, isHurt ? '#ffffff' : '#4c1d95', ox, 1);
        ctx.fillStyle = '#e879f9';
        ctx.fillRect(cx - 4, 9 + hv, 8, 3);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(cx + 10, 12 + hv, 3, 18);
        ctx.fillRect(cx - 13, 12 - hv, 3, 18);
      } else if (archetype === 'rival_roots') {
        // Retador Espejo de Raíces: Guardabosques con manto de espinas y látigo vivo
        CelSpriteAtlas._inkRoundRect(ctx, cx - 10 + stepL, 31, 6, 9, 1, '#14532d', ox, 1);
        CelSpriteAtlas._inkRoundRect(ctx, cx + 4 + stepR, 31, 6, 9, 1, '#14532d', ox, 1);
        CelSpriteAtlas._inkRoundRect(ctx, cx - 11, 16 + bob, 22, 18, 4, isHurt ? '#ffffff' : '#166534', ox, 1);
        ctx.fillStyle = '#4ade80';
        ctx.fillRect(cx - 8, 20 + bob, 16, 3);
        // Látigo vegetal enrollado a la derecha
        ctx.fillStyle = '#22c55e';
        ctx.fillRect(cx + 11, 16 + bob + stepL, 5, 14);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(cx + 12, 26 + bob + stepL, 3, 3);
        // Yelmo de corteza + astas verdes
        CelSpriteAtlas._inkRoundRect(ctx, cx - 8, 7 + bob, 16, 11, 3, isHurt ? '#ffffff' : '#3f6212', ox, 1);
        ctx.fillStyle = '#86efac';
        ctx.fillRect(cx - 12, 3 + bob, 4, 6);
        ctx.fillRect(cx + 8, 3 + bob, 4, 6);
        ctx.fillStyle = '#fde047';
        ctx.fillRect(cx - 5, 11 + bob, 3, 2);
        ctx.fillRect(cx + 2, 11 + bob, 3, 2);
      } else if (archetype === 'rival_kinetic') {
        // Retador Espejo Cinético: Rompemuros acorazado con guanteletes de cobalto
        CelSpriteAtlas._inkRoundRect(ctx, cx - 11 + stepL, 32, 7, 9, 1, '#1e293b', ox, 1);
        CelSpriteAtlas._inkRoundRect(ctx, cx + 4 + stepR, 32, 7, 9, 1, '#1e293b', ox, 1);
        CelSpriteAtlas._inkRoundRect(ctx, cx - 12, 15 + bob, 24, 19, 4, isHurt ? '#ffffff' : '#0f172a', ox, 1);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(cx - 9, 22 + bob, 18, 4);
        // Puños cinéticos sobredimensionados
        CelSpriteAtlas._inkRoundRect(ctx, cx - 16, 18 + bob + stepL, 7, 11, 2, '#0284c7', ox, 1);
        CelSpriteAtlas._inkRoundRect(ctx, cx + 9, 18 + bob + stepR, 7, 11, 2, '#0284c7', ox, 1);
        ctx.fillStyle = '#e0f2fe';
        ctx.fillRect(cx - 14, 20 + bob + stepL, 3, 5);
        ctx.fillRect(cx + 11, 20 + bob + stepR, 3, 5);
        CelSpriteAtlas._inkRoundRect(ctx, cx - 8, 6 + bob, 16, 11, 3, isHurt ? '#ffffff' : '#334155', ox, 1);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(cx - 5, 10 + bob, 10, 3);
      } else if (archetype === 'rival_ether') {
        // Retador Espejo de Éter: Conjurador de Polaridad con aros orbitales
        const hv = f === 1 ? -2 : f === 2 ? 2 : 0;
        CelSpriteAtlas._inkRoundRect(ctx, cx - 10, 14 + hv, 20, 21, 5, isHurt ? '#ffffff' : '#3b0764', ox, 1);
        ctx.fillStyle = '#c084fc';
        ctx.fillRect(cx - 5, 19 + hv, 10, 12);
        CelSpriteAtlas._inkEllipse(ctx, cx, 10 + hv, 8, 6, isHurt ? '#ffffff' : '#1e1b4b', ox, 1);
        ctx.fillStyle = '#f5d0fe';
        ctx.fillRect(cx - 5, 9 + hv, 4, 2);
        ctx.fillRect(cx + 1, 9 + hv, 4, 2);
        // Orbes magnéticos izquierdo y derecho
        CelSpriteAtlas._inkEllipse(ctx, cx - 14, 20 - hv, 4, 4, '#38bdf8', ox, 1);
        CelSpriteAtlas._inkEllipse(ctx, cx + 14, 20 + hv, 4, 4, '#e879f9', ox, 1);
      } else if (archetype === 'miniboss_stag') {
        // Mini-Jefe M1: Acechador Cornamenta (50x50)
        CelSpriteAtlas._inkRoundRect(ctx, cx - 12 + stepL, 35, 7, 10, 2, '#451a03', ox, 1);
        CelSpriteAtlas._inkRoundRect(ctx, cx + 5 + stepR, 35, 7, 10, 2, '#451a03', ox, 1);
        CelSpriteAtlas._inkRoundRect(ctx, cx - 14, 17 + bob, 28, 21, 5, isHurt ? '#ffffff' : '#14532d', ox, 1);
        CelSpriteAtlas._inkRoundRect(ctx, cx - 9, 10 + bob, 18, 12, 4, isHurt ? '#ffffff' : '#78350f', ox, 1);
        // Gran cornamenta rúnica
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(cx - 15, 3 + bob, 5, 9);
        ctx.fillRect(cx + 10, 3 + bob, 5, 9);
        ctx.fillRect(cx - 18, 5 + bob, 4, 4);
        ctx.fillRect(cx + 14, 5 + bob, 4, 4);
        ctx.fillStyle = '#fde047';
        ctx.fillRect(cx - 5, 14 + bob, 3, 2);
        ctx.fillRect(cx + 2, 14 + bob, 3, 2);
        CelSpriteAtlas._inkEllipse(ctx, cx, 27 + bob, 5, 5, '#fb923c', ox, 1);
      } else if (archetype === 'miniboss_weaver') {
        // Mini-Jefe M2: Tejedora Micótica (50x50)
        const legOff = f === 1 ? -2 : 2;
        ctx.fillStyle = ox;
        for (let l = -1; l <= 1; l++) {
          ctx.fillRect(cx - 20, 22 + l * 6 + legOff, 8, 3);
          ctx.fillRect(cx + 12, 22 + l * 6 - legOff, 8, 3);
        }
        CelSpriteAtlas._inkEllipse(ctx, cx, 28 + bob, 14, 11, isHurt ? '#ffffff' : '#6b21a8', ox, 1);
        CelSpriteAtlas._inkEllipse(ctx, cx, 17 + bob, 11, 8, isHurt ? '#ffffff' : '#0f766e', ox, 1);
        ctx.fillStyle = '#5eead4';
        ctx.fillRect(cx - 6, 15 + bob, 4, 3);
        ctx.fillRect(cx + 2, 15 + bob, 4, 3);
        ctx.fillRect(cx - 2, 12 + bob, 4, 2);
      } else if (archetype === 'miniboss_warden') {
        // Mini-Jefe M3: Alcaide de Escoria (50x50)
        CelSpriteAtlas._inkRoundRect(ctx, cx - 13 + stepL, 35, 8, 11, 2, '#1c1917', ox, 1);
        CelSpriteAtlas._inkRoundRect(ctx, cx + 5 + stepR, 35, 8, 11, 2, '#1c1917', ox, 1);
        CelSpriteAtlas._inkRoundRect(ctx, cx - 15, 15 + bob, 30, 23, 5, isHurt ? '#ffffff' : '#44403c', ox, 1);
        ctx.fillStyle = '#ea580c';
        ctx.fillRect(cx - 11, 23 + bob, 22, 3);
        CelSpriteAtlas._inkRoundRect(ctx, cx - 9, 7 + bob, 18, 11, 3, isHurt ? '#ffffff' : '#292524', ox, 1);
        ctx.fillStyle = '#fde047';
        ctx.fillRect(cx - 5, 11 + bob, 4, 2);
        ctx.fillRect(cx + 1, 11 + bob, 4, 2);
      } else if (archetype === 'miniboss_reaver') {
        // Mini-Jefe M4: Segador del Vacío (50x50)
        const hv = f === 1 ? -2 : f === 2 ? 2 : 0;
        CelSpriteAtlas._inkRoundRect(ctx, cx - 14, 14 + hv, 28, 25, 5, isHurt ? '#ffffff' : '#2e1065', ox, 1);
        CelSpriteAtlas._inkEllipse(ctx, cx, 10 + hv, 9, 7, isHurt ? '#ffffff' : '#0f172a', ox, 1);
        ctx.fillStyle = '#e879f9';
        ctx.fillRect(cx - 5, 9 + hv, 4, 2);
        ctx.fillRect(cx + 1, 9 + hv, 4, 2);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(cx - 18, 10 + hv, 4, 22);
        ctx.fillRect(cx + 14, 10 - hv, 4, 22);
      } else if (archetype === 'boss_bramble') {
        CelSpriteAtlas._inkRoundRect(ctx, cx - 14 + stepL, 38, 10, 13, 2, '#3f2e1d', ox, 1);
        CelSpriteAtlas._inkRoundRect(ctx, cx + 4 + stepR, 38, 10, 13, 2, '#3f2e1d', ox, 1);
        CelSpriteAtlas._inkRoundRect(ctx, cx - 16, 16 + bob, 32, 26, 5, isHurt ? '#ffffff' : '#14532d', ox, 1);
        ctx.fillStyle = isHurt ? '#fef08a' : '#15803d';
        ctx.fillRect(cx - 13, 18 + bob, 26, 8);
        CelSpriteAtlas._inkRoundRect(ctx, cx - 10, 8 + bob, 20, 13, 4, isHurt ? '#ffffff' : '#78350f', ox, 1);
        ctx.fillStyle = ox;
        ctx.fillRect(cx - 15, 4 + bob, 5, 8);
        ctx.fillRect(cx + 10, 4 + bob, 5, 8);
        ctx.fillStyle = '#4ade80';
        ctx.fillRect(cx - 14, 5 + bob, 3, 6);
        ctx.fillRect(cx + 11, 5 + bob, 3, 6);
        ctx.fillStyle = '#fde047';
        ctx.fillRect(cx - 6, 13 + bob, 4, 3);
        ctx.fillRect(cx + 2, 13 + bob, 4, 3);
        CelSpriteAtlas._inkEllipse(ctx, cx, 29 + bob, 6, 6, isHurt ? '#ffffff' : '#fb923c', ox, 1);
      } else if (archetype === 'boss_spore') {
        CelSpriteAtlas._inkRoundRect(ctx, cx - 12 + stepL, 34, 9, 16, 2, '#312e81', ox, 1);
        CelSpriteAtlas._inkRoundRect(ctx, cx + 3 + stepR, 34, 9, 16, 2, '#312e81', ox, 1);
        CelSpriteAtlas._inkEllipse(ctx, cx, 32 + bob, 15, 11, isHurt ? '#ffffff' : '#0f766e', ox, 1);
        CelSpriteAtlas._inkEllipse(ctx, cx, 16 + bob, 22 + (f === 1 ? 1 : 0), 12, isHurt ? '#ffffff' : '#7e22ce', ox, 1);
        ctx.fillStyle = '#3b0764';
        ctx.fillRect(cx - 18, 21 + bob, 36, 4);
        ctx.fillStyle = '#5eead4';
        ctx.fillRect(cx - 13, 10 + bob, 5, 4);
        ctx.fillRect(cx + 7, 11 + bob, 6, 4);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(cx - 7, 29 + bob, 4, 3);
        ctx.fillRect(cx + 3, 29 + bob, 4, 3);
      } else if (archetype === 'boss_forge') {
        CelSpriteAtlas._inkRoundRect(ctx, cx - 15 + stepL, 38, 11, 14, 2, '#1e293b', ox, 1);
        CelSpriteAtlas._inkRoundRect(ctx, cx + 4 + stepR, 38, 11, 14, 2, '#1e293b', ox, 1);
        CelSpriteAtlas._inkRoundRect(ctx, cx - 18, 14 + bob, 36, 28, 5, isHurt ? '#ffffff' : '#334155', ox, 1);
        ctx.fillStyle = isHurt ? '#fef08a' : '#ea580c';
        ctx.fillRect(cx - 14, 24 + bob, 28, 3);
        CelSpriteAtlas._inkEllipse(ctx, cx, 28 + bob, 6, 6, '#f97316', ox, 1);
        ctx.fillStyle = '#fde047';
        ctx.fillRect(cx - 2, 26 + bob, 4, 4);
        CelSpriteAtlas._inkRoundRect(ctx, cx - 10, 5 + bob, 20, 12, 3, isHurt ? '#ffffff' : '#1e293b', ox, 1);
        ctx.fillStyle = '#fb923c';
        ctx.fillRect(cx - 6, 10 + bob, 4, 3);
        ctx.fillRect(cx + 2, 10 + bob, 4, 3);
      } else if (archetype === 'boss_astral') {
        const hv = f === 1 ? -2 : f === 2 ? 1 : 0;
        CelSpriteAtlas._inkRoundRect(ctx, cx - 16, 17 + hv, 32, 32, 6, isHurt ? '#ffffff' : '#1e1b4b', ox, 1);
        ctx.fillStyle = isHurt ? '#fef08a' : '#4338ca';
        ctx.fillRect(cx - 10, 19 + hv, 20, 26);
        CelSpriteAtlas._inkRoundRect(ctx, cx - 12, 16 + hv, 24, 18, 4, isHurt ? '#ffffff' : '#312e81', ox, 1);
        CelSpriteAtlas._inkEllipse(ctx, cx, 11 + hv, 10, 7, isHurt ? '#ffffff' : '#0f172a', ox, 1);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(cx - 7, 3 + hv, 3, 5);
        ctx.fillRect(cx - 1, 1 + hv, 2, 6);
        ctx.fillRect(cx + 4, 3 + hv, 3, 5);
        ctx.fillStyle = '#e879f9';
        ctx.fillRect(cx - 6, 10 + hv, 5, 3);
        ctx.fillRect(cx + 1, 10 + hv, 5, 3);
        CelSpriteAtlas._inkEllipse(ctx, cx, 24 + hv, 5, 5, '#c084fc', ox, 1);
      } else {
        // Slime Elemental gelatinoso con compresión real por frame
        const rx = f === 1 ? 14 : f === 2 ? 11 : 13;
        const ry = f === 1 ? 9 : f === 2 ? 12 : 11;
        CelSpriteAtlas._inkEllipse(ctx, cx, 26 + (f === 1 ? 2 : 0), rx, ry, fillBase, ox, 1);
        ctx.fillStyle = fillDark;
        ctx.fillRect(cx - rx + 2, 31, (rx - 2) * 2, 4);
        CelSpriteAtlas._inkEllipse(ctx, cx, 25, 4, 4, isHurt ? '#fef08a' : pal.mid, null, 0);
        ctx.fillStyle = ox;
        ctx.fillRect(cx - 6, 22 + bob, 3, 4);
        ctx.fillRect(cx + 3, 22 + bob, 3, 4);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(cx - 5, 23 + bob, 1, 1);
        ctx.fillRect(cx + 4, 23 + bob, 1, 1);
      }
    });
  }

  // =========================================================================
  // ARQUITECTURA DE CIUDADES POR BIOMA Y FLORA ANIMADA (4 BIOMAS × 4 TIPOS)
  // =========================================================================

  /**
   * Hornea un edificio arquitectónico detallado de ciudad regional (168x152 px).
   * Soporta 4 biomas × 4 siluetas únicas sin tejados triangulares planos:
   * - `cottage`: Tejado mansarda curvo con buhardilla arqueada y toldo frontal
   * - `forge`: Almenas escalonadas de piedra + horno abovedado con doble chimenea
   * - `alchemist`: Cúpula hemisférica nervada de botica + torreón lateral con cúpula
   * - `civic`: Pabellón imperial de dos niveles aterrazados con aleros curvos
   * @param {'cave_exit_intro'|'marsh_of_spores'|'ash_caldera'|'astral_citadel'} [biome='cave_exit_intro']
   * @param {'cottage'|'forge'|'alchemist'|'civic'} [buildingType='cottage']
   * @returns {HTMLCanvasElement}
   */
  static getHouseSprite(biome = 'cave_exit_intro', buildingType = 'cottage') {
    const normBiome = (biome === 'marsh_of_spores' || biome === 'ash_caldera' || biome === 'astral_citadel') ? biome : 'cave_exit_intro';
    const bType = (buildingType === 'forge' || buildingType === 'alchemist' || buildingType === 'civic') ? buildingType : 'cottage';
    return CelSpriteAtlas.getOrBake(`house_v5_${normBiome}_${bType}`, 168, 152, (ctx, w, h) => {
      const palettes = {
        cave_exit_intro: {
          wall: '#f5ebd1', wallShade: '#d6c5a3', plinth: '#64748b', plinthDark: '#334155',
          timber: '#78350f', timberHi: '#9a5233', roof: '#b45309', roofDark: '#7c2d12', roofHi: '#fbbf24',
          door: '#854d0e', accent: '#16a34a', accentHi: '#86efac', win: '#fde047'
        },
        marsh_of_spores: {
          wall: '#5c4738', wallShade: '#3f3028', plinth: '#31231d', plinthDark: '#1a110e',
          timber: '#422a22', timberHi: '#6b4738', roof: '#0f766e', roofDark: '#134e4a', roofHi: '#5eead4',
          door: '#5c2d3a', accent: '#a855f7', accentHi: '#e879f9', win: '#5eead4'
        },
        ash_caldera: {
          wall: '#44403c', wallShade: '#292524', plinth: '#1c1917', plinthDark: '#09090b',
          timber: '#7c2d12', timberHi: '#b45309', roof: '#52525b', roofDark: '#27272a', roofHi: '#fb923c',
          door: '#7c2d12', accent: '#fb923c', accentHi: '#fde047', win: '#fb923c'
        },
        astral_citadel: {
          wall: '#e2e8f0', wallShade: '#94a3b8', plinth: '#312e81', plinthDark: '#1e1b4b',
          timber: '#b45309', timberHi: '#facc15', roof: '#6d28d9', roofDark: '#3b0764', roofHi: '#e879f9',
          door: '#4338ca', accent: '#38bdf8', accentHi: '#f5d0fe', win: '#f5d0fe'
        }
      };
      const pal = palettes[normBiome] || palettes.cave_exit_intro;

      // Helper interno para trazar un faldón de tejado 3/4 trapezoidal con tejas escalonadas
      const paintSlopedRoof = (yTop, yBot, topLeft, topRight, botLeft, botRight, mainCol, darkCol, hiCol, shingleStep = 9) => {
        const bands = [];
        const span = Math.max(1, yBot - yTop);
        for (let y = yTop; y <= yBot; y += 2) {
          const t = (y - yTop) / span;
          const lx = Math.round(topLeft + (botLeft - topLeft) * t);
          const rx = Math.round(topRight + (botRight - topRight) * t);
          bands.push([y, Math.min(y + 1, yBot), lx, Math.max(4, rx - lx)]);
        }
        CelSpriteAtlas._fillRowBands(ctx, bands, mainCol, INK);

        // Sombra inferior del alero y resaltado superior de cumbrera
        ctx.fillStyle = hiCol;
        ctx.fillRect(topLeft + 2, yTop + 1, Math.max(4, topRight - topLeft - 4), 3);
        ctx.fillStyle = darkCol;
        ctx.fillRect(botLeft + 2, yBot - 4, Math.max(6, botRight - botLeft - 4), 4);

        // Hileras alternadas de tejas 3/4 pixel-art con relieve superior izquierdo
        for (let sy = yTop + 6; sy < yBot - 5; sy += shingleStep) {
          const t = (sy - yTop) / span;
          const lx = Math.round(topLeft + (botLeft - topLeft) * t) + 3;
          const rx = Math.round(topRight + (botRight - topRight) * t) - 3;
          const rowShift = ((Math.floor((sy - yTop) / shingleStep)) % 2) * 5;
          ctx.fillStyle = darkCol;
          ctx.fillRect(lx, sy + 2, Math.max(2, rx - lx), 1);
          for (let tx = lx + rowShift; tx < rx - 6; tx += 11) {
            ctx.fillRect(tx, sy - 2, 1, 4);
            ctx.fillStyle = hiCol;
            ctx.fillRect(tx + 2, sy - 1, 5, 1);
            ctx.fillStyle = darkCol;
          }
        }
      };

      // 1. Sombra basal en el suelo (alineada a la hitbox 14,92,140,54)
      ctx.fillStyle = 'rgba(11, 16, 29, 0.34)';
      ctx.fillRect(12, h - 16, w - 24, 11);

      // 2. Zócalo / Basamento de piedra o palafito de pantano
      if (bType === 'forge') {
        CelSpriteAtlas._inkRoundRect(ctx, 16, h - 30, 100, 18, 2, pal.plinth, INK, 2);
        ctx.fillStyle = pal.plinthDark;
        ctx.fillRect(19, h - 20, 94, 5);
      } else {
        CelSpriteAtlas._inkRoundRect(ctx, 18, h - 30, w - 36, 18, 2, pal.plinth, INK, 2);
        ctx.fillStyle = pal.plinthDark;
        ctx.fillRect(21, h - 20, w - 42, 5);
      }
      if (normBiome === 'marsh_of_spores') {
        for (const px of [24, 62, 100, 134]) {
          CelSpriteAtlas._inkRoundRect(ctx, px, h - 22, 10, 14, 1, pal.timber, INK, 1);
        }
      } else {
        ctx.fillStyle = pal.wallShade;
        for (let sx = 28; sx < (bType === 'forge' ? 108 : w - 34); sx += 18) {
          ctx.fillRect(sx, h - 28, 2, 8);
        }
      }

      // 3. Fachada principal con entramado de madera, sillares esquineros y sombra de alero
      const wallW = bType === 'forge' ? 96 : w - 40;
      CelSpriteAtlas._inkRoundRect(ctx, 20, 72, wallW, 56, 2, pal.wall, INK, 2);
      // Sombra arrojada por el alero del tejado sobre la parte alta de la fachada
      ctx.fillStyle = pal.wallShade;
      ctx.fillRect(22, 74, wallW - 4, 8);
      ctx.fillStyle = 'rgba(11, 16, 29, 0.22)';
      ctx.fillRect(22, 74, wallW - 4, 4);

      // Vetas / tablones suaves en pared
      ctx.fillStyle = 'rgba(11, 16, 29, 0.11)';
      for (let wy = 86; wy < 122; wy += 10) {
        ctx.fillRect(24, wy, wallW - 8, 1);
      }
      // Postes verticales de madera estructural
      ctx.fillStyle = pal.timber;
      ctx.fillRect(28, 76, 4, 50);
      ctx.fillRect(20 + wallW - 12, 76, 4, 50);
      if (bType !== 'forge') {
        ctx.fillRect(82, 76, 4, 16);
      }
      // Sillares de piedra trabados en las esquinas
      for (let qy = 76; qy < 124; qy += 12) {
        CelSpriteAtlas._inkRoundRect(ctx, 18, qy, 8, 10, 1, pal.plinth, INK, 1);
        if (bType !== 'forge') {
          CelSpriteAtlas._inkRoundRect(ctx, w - 26, qy, 8, 10, 1, pal.plinth, INK, 1);
        }
      }

      // 4. Arquitectura de cubierta 3/4 natural + chimeneas integradas (cero óvalos flotantes)
      if (bType === 'cottage') {
        // Chimenea de mampostería trasera-derecha saliendo del faldón
        CelSpriteAtlas._inkRoundRect(ctx, 118, 10, 18, 52, 2, pal.plinth, INK, 2);
        ctx.fillStyle = pal.plinthDark;
        ctx.fillRect(128, 14, 6, 44);
        CelSpriteAtlas._inkRoundRect(ctx, 115, 7, 24, 6, 1, pal.plinthDark, INK, 1.5);
        ctx.fillStyle = pal.wallShade;
        ctx.fillRect(120, 18, 8, 2);
        ctx.fillRect(121, 26, 6, 2);

        // Tejado 3/4 a dos aguas trapezoidal con caballete y alero ancho
        paintSlopedRoof(22, 75, 34, 134, 10, 158, pal.roof, pal.roofDark, pal.roofHi, 10);
        // Viga maestra de cumbrera superior
        CelSpriteAtlas._inkRoundRect(ctx, 32, 17, 104, 6, 2, pal.timber, INK, 1.5);
        ctx.fillStyle = pal.timberHi;
        ctx.fillRect(34, 18, 100, 2);

        // Buhardilla integrada con su propio tejadillo inclinado (sin elipses)
        CelSpriteAtlas._inkRoundRect(ctx, 70, 38, 28, 20, 2, pal.wall, INK, 1.5);
        paintSlopedRoof(31, 41, 74, 94, 67, 101, pal.roofDark, INK, pal.roofHi, 8);
        CelSpriteAtlas._inkRoundRect(ctx, 78, 44, 12, 10, 1, pal.win, INK, 1);
        ctx.fillStyle = pal.timber;
        ctx.fillRect(83, 44, 2, 10);
      } else if (bType === 'forge') {
        // Ala derecha: Alto Horno de piedra integrado desde el suelo hasta la chimenea
        CelSpriteAtlas._inkRoundRect(ctx, 114, 16, 38, 122, 2, '#3f3f46', INK, 2);
        CelSpriteAtlas._inkRoundRect(ctx, 118, 8, 28, 14, 2, '#27272a', INK, 2);
        CelSpriteAtlas._inkRoundRect(ctx, 115, 5, 34, 6, 1, '#18181b', INK, 1.5);
        ctx.fillStyle = '#ea580c';
        ctx.fillRect(124, 11, 16, 3);
        // Tirantes de hierro forjado en la torre del horno
        ctx.fillStyle = '#18181b';
        ctx.fillRect(115, 36, 36, 3);
        ctx.fillRect(115, 64, 36, 3);
        ctx.fillStyle = '#52525b';
        ctx.fillRect(116, 24, 16, 10);
        ctx.fillRect(118, 44, 14, 14);
        // Boca arqueada encendida del horno en planta baja
        CelSpriteAtlas._inkRoundRect(ctx, 119, 98, 28, 36, 4, '#18181b', INK, 2);
        ctx.fillStyle = '#7c2d12';
        ctx.fillRect(122, 102, 22, 28);
        ctx.fillStyle = '#ea580c';
        ctx.fillRect(124, 108, 18, 20);
        ctx.fillStyle = '#fde047';
        ctx.fillRect(127, 116, 12, 10);
        // Yunque de herrero sobre tocón junto al horno
        CelSpriteAtlas._inkRoundRect(ctx, 97, 128, 14, 11, 1, pal.timber, INK, 1);
        CelSpriteAtlas._inkRoundRect(ctx, 95, 122, 18, 6, 1, '#64748b', INK, 1);
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(97, 123, 14, 2);

        // Cubierta 3/4 inclinada del taller izquierdo + lucernario ventilado de metal
        paintSlopedRoof(28, 75, 24, 114, 11, 121, pal.roof, pal.roofDark, pal.roofHi, 10);
        CelSpriteAtlas._inkRoundRect(ctx, 40, 17, 54, 13, 2, pal.plinthDark, INK, 2);
        ctx.fillStyle = pal.roofHi;
        ctx.fillRect(42, 19, 50, 2);
        for (let lx = 46; lx < 88; lx += 8) {
          ctx.fillStyle = INK;
          ctx.fillRect(lx, 23, 4, 5);
        }
      } else if (bType === 'alchemist') {
        // Chimenea alambique de piedra integrada en la derecha
        CelSpriteAtlas._inkRoundRect(ctx, 120, 12, 18, 54, 2, pal.plinth, INK, 2);
        CelSpriteAtlas._inkRoundRect(ctx, 117, 9, 24, 5, 1, pal.plinthDark, INK, 1.5);
        ctx.fillStyle = pal.accentHi;
        ctx.fillRect(124, 19, 10, 3);

        // Cubierta mansarda 3/4 en dos pendientes empinadas + remate de cristal/cobre
        paintSlopedRoof(42, 75, 26, 142, 11, 157, pal.roof, pal.roofDark, pal.roofHi, 9);
        paintSlopedRoof(18, 44, 46, 122, 26, 142, pal.roofDark, INK, pal.roofHi, 8);
        CelSpriteAtlas._inkRoundRect(ctx, 44, 15, 80, 5, 1, pal.timber, INK, 1.5);
        // Pináculo alquímico superior
        CelSpriteAtlas._inkRoundRect(ctx, 81, 6, 6, 10, 1, pal.accent, INK, 1);
        ctx.fillStyle = pal.accentHi;
        ctx.fillRect(83, 8, 2, 4);

        // Ventana buhardilla botánica integrada en la mansarda
        CelSpriteAtlas._inkRoundRect(ctx, 70, 34, 28, 22, 3, pal.timber, INK, 1.5);
        CelSpriteAtlas._inkRoundRect(ctx, 75, 38, 18, 14, 2, pal.win, INK, 1);
        ctx.fillStyle = pal.timber;
        ctx.fillRect(83, 38, 2, 14);
      } else {
        // Pabellón Cívico: doble cubierta 3/4 escalonada con claristorio central
        paintSlopedRoof(50, 75, 22, 146, 8, 160, pal.roof, pal.roofDark, pal.roofHi, 8);
        // Claristorio con pilares cortos entre ambos tejados
        CelSpriteAtlas._inkRoundRect(ctx, 34, 38, w - 68, 15, 1, pal.wallShade, INK, 1.5);
        for (const cxWin of [52, 80, 108]) {
          CelSpriteAtlas._inkRoundRect(ctx, cxWin, 42, 8, 8, 1, pal.win, INK, 1);
        }
        // Tejado superior 3/4 hipped + viga emblema
        paintSlopedRoof(14, 40, 48, 120, 28, 140, pal.roofDark, pal.roof, pal.roofHi, 8);
        CelSpriteAtlas._inkRoundRect(ctx, 46, 11, 76, 5, 1, pal.plinth, INK, 1.5);
        CelSpriteAtlas._inkRoundRect(ctx, 76, 8, 16, 9, 2, pal.roofHi, INK, 1.5);
      }

      if (normBiome === 'marsh_of_spores') {
        ctx.fillStyle = pal.accent;
        ctx.fillRect(32, 68, 6, 4);
        ctx.fillRect(112, 68, 6, 4);
      }

      // 5. Puertas con umbral, contraventanas y jardineras 3/4
      if (bType === 'civic') {
        const doorW = 32;
        const doorX = Math.round(w * 0.5 - doorW * 0.5);
        // Pilastras de piedra flanqueando el pórtico y escalinata
        CelSpriteAtlas._inkRoundRect(ctx, doorX - 10, 74, 8, 56, 1, pal.plinth, INK, 1.5);
        CelSpriteAtlas._inkRoundRect(ctx, doorX + doorW + 2, 74, 8, 56, 1, pal.plinth, INK, 1.5);
        CelSpriteAtlas._inkRoundRect(ctx, doorX, 86, doorW, 44, 4, pal.door, INK, 2);
        ctx.fillStyle = pal.roofHi;
        ctx.fillRect(doorX + 15, 88, 2, 40);
        // Escalones pétreos del pórtico
        CelSpriteAtlas._inkRoundRect(ctx, doorX - 8, 130, doorW + 16, 7, 1, pal.plinth, INK, 1);
        CelSpriteAtlas._inkRoundRect(ctx, doorX - 12, 137, doorW + 24, 7, 1, pal.plinthDark, INK, 1);
        // Ventanas arqueadas simétricas con parteluz
        for (const wx of [38, 112]) {
          CelSpriteAtlas._inkRoundRect(ctx, wx, 90, 18, 18, 2, pal.win, INK, 2);
          ctx.fillStyle = pal.timber;
          ctx.fillRect(wx + 8, 90, 2, 18);
          ctx.fillRect(wx, 98, 18, 2);
        }
        // Soportes superiores de estandartes
        ctx.fillStyle = pal.timber;
        ctx.fillRect(22, 74, 12, 3);
        ctx.fillRect(134, 74, 12, 3);
      } else {
        const doorX = bType === 'forge' ? 32 : 40;
        const doorW = bType === 'forge' ? 28 : 26;
        CelSpriteAtlas._inkRoundRect(ctx, doorX, 88, doorW, 44, 3, pal.door, INK, 2);
        // Tablas verticales y herrajes de la puerta + umbral de piedra
        ctx.fillStyle = pal.timber;
        ctx.fillRect(doorX + Math.floor(doorW * 0.5), 90, 2, 40);
        ctx.fillStyle = pal.roofHi;
        ctx.fillRect(doorX + doorW - 6, 108, 3, 3);
        CelSpriteAtlas._inkRoundRect(ctx, doorX - 4, 132, doorW + 8, 8, 1, pal.plinthDark, INK, 1.5);

        if (bType === 'cottage') {
          // Tejadillo de entrada de madera sobre la puerta
          CelSpriteAtlas._inkRoundRect(ctx, 35, 80, 36, 8, 1, pal.roofDark, INK, 1.5);
          ctx.fillStyle = pal.roofHi;
          ctx.fillRect(37, 81, 32, 2);
        }

        // Ventana con contraventanas de madera y alféizar
        const winX = bType === 'forge' ? 76 : 98;
        const winW = bType === 'forge' ? 24 : 28;
        CelSpriteAtlas._inkRoundRect(ctx, winX - 4, 90, 4, 18, 1, pal.timber, INK, 1);
        CelSpriteAtlas._inkRoundRect(ctx, winX + winW, 90, 4, 18, 1, pal.timber, INK, 1);
        CelSpriteAtlas._inkRoundRect(ctx, winX, 90, winW, 18, 2, pal.win, INK, 2);
        ctx.fillStyle = pal.timber;
        ctx.fillRect(winX + Math.floor(winW * 0.5) - 1, 90, 2, 18);
        ctx.fillRect(winX, 98, winW, 2);

        if (bType === 'alchemist') {
          // Soporte de madera del cartel colgante con frasco
          ctx.fillStyle = pal.timber;
          ctx.fillRect(72, 78, 16, 3);
          CelSpriteAtlas._inkRoundRect(ctx, winX - 2, 108, winW + 4, 6, 1, pal.accent, INK, 1);
          ctx.fillStyle = pal.accentHi;
          ctx.fillRect(winX + 4, 109, 4, 3);
          ctx.fillRect(winX + 16, 109, 4, 3);
        } else if (bType === 'cottage') {
          // Jardinera florida bajo la ventana
          CelSpriteAtlas._inkRoundRect(ctx, winX - 2, 108, winW + 4, 6, 1, pal.timber, INK, 1);
          ctx.fillStyle = pal.accent;
          ctx.fillRect(winX, 106, winW, 4);
          ctx.fillStyle = pal.accentHi;
          ctx.fillRect(winX + 4, 106, 3, 2);
          ctx.fillRect(winX + 18, 106, 3, 2);
        }
      }
    }, true);
  }

  /**
   * Hornea el tronco anclado a tierra de un árbol adaptado a 4 especies distintas por bioma (84x98 px).
   * La base sólida permanece exactamente alineada a la hitbox `(30, 78, 24, 18)`.
   * @param {string} [biome='cave_exit_intro']
   * @param {number} [variant=0]
   * @returns {HTMLCanvasElement}
   */
  static getTreeTrunkSprite(biome = 'cave_exit_intro', variant = 0) {
    const normBiome = (biome === 'marsh_of_spores' || biome === 'ash_caldera' || biome === 'astral_citadel') ? biome : 'cave_exit_intro';
    const v = ((variant % 4) + 4) % 4;
    return CelSpriteAtlas.getOrBake(`tree_trunk_v5_${normBiome}_${v}`, 84, 98, (ctx, w, h) => {
      const cx = Math.floor(w * 0.5);
      const baseY = h - 6;

      // Paletas de corteza diferenciadas por especie y bioma
      let barkDark = '#4a2419';
      let barkMid = '#783c26';
      let barkHi = '#9a5233';
      let mossBase = '#3b8c32';

      if (normBiome === 'cave_exit_intro') {
        if (v === 1) { // Abedul dorado: corteza clara con marcas oscuras
          barkDark = '#64748b'; barkMid = '#cbd5e1'; barkHi = '#f1f5f9'; mossBase = '#65a30d';
        } else if (v === 2) { // Pino boreal: corteza rojiza oscura
          barkDark = '#29150e'; barkMid = '#5c2d1c'; barkHi = '#7c3f26'; mossBase = '#0f766e';
        } else if (v === 3) { // Sauce florido: corteza musgosa
          barkDark = '#3f2e18'; barkMid = '#6b4c2a'; barkHi = '#8c663a'; mossBase = '#4d7c0f';
        }
      } else if (normBiome === 'marsh_of_spores') {
        if (v === 1) { // Tallo de hongo bioluminiscente
          barkDark = '#64748b'; barkMid = '#cbd5e1'; barkHi = '#f8fafc'; mossBase = '#581c87';
        } else {
          barkDark = '#2d1e18'; barkMid = '#5c3a28'; barkHi = '#7c503a'; mossBase = '#0f766e';
        }
      } else if (normBiome === 'ash_caldera') {
        if (v === 3) {
          barkDark = '#44403c'; barkMid = '#a8a29e'; barkHi = '#e7e5e4'; mossBase = '#7c2d12';
        } else {
          barkDark = '#09090b'; barkMid = '#292524'; barkHi = '#44403c'; mossBase = '#9a3412';
        }
      } else if (normBiome === 'astral_citadel') {
        barkDark = '#312e81'; barkMid = '#64748b'; barkHi = '#cbd5e1'; mossBase = v === 1 ? '#0284c7' : '#6d28d9';
      }

      // Base de musgo o sustrato en el suelo bajo las raíces
      ctx.fillStyle = mossBase;
      ctx.fillRect(cx - 17, baseY - 3, 34, 5);

      if (v === 1 && normBiome === 'marsh_of_spores') {
        // Pie grueso de hongo gigante con anillo collarín
        ctx.fillStyle = INK;
        ctx.fillRect(cx - 11, 44, 22, baseY - 44);
        ctx.fillRect(cx - 15, baseY - 9, 30, 8);
        ctx.fillStyle = barkMid;
        ctx.fillRect(cx - 10, 45, 20, baseY - 46);
        ctx.fillRect(cx - 14, baseY - 8, 28, 7);
        ctx.fillStyle = barkHi;
        ctx.fillRect(cx - 8, 46, 6, baseY - 49);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(cx + 3, 47, 7, baseY - 49);
        ctx.fillStyle = '#e879f9';
        ctx.fillRect(cx - 11, 56, 22, 3);
        return;
      }

      const trunkW = v === 2 ? 14 : v === 1 ? 16 : 20;
      const halfW = Math.floor(trunkW * 0.5);
      const topY = v === 2 ? 54 : 46;

      // Silueta principal + raíces escalonadas (ancle sólido en tierra)
      ctx.fillStyle = INK;
      ctx.fillRect(cx - halfW, topY, trunkW, baseY - topY);
      ctx.fillRect(cx - halfW - 3, baseY - 12, trunkW + 6, 11);
      ctx.fillRect(cx - halfW - 6, baseY - 6, trunkW + 12, 6);

      ctx.fillStyle = barkMid;
      ctx.fillRect(cx - halfW + 1, topY + 1, trunkW - 2, baseY - topY - 2);
      ctx.fillRect(cx - halfW - 2, baseY - 11, trunkW + 4, 10);
      ctx.fillRect(cx - halfW - 5, baseY - 5, trunkW + 10, 4);

      // Luz vertical izquierda y sombra derecha
      ctx.fillStyle = barkHi;
      ctx.fillRect(cx - halfW + 2, topY + 2, 4, baseY - topY - 6);
      ctx.fillStyle = barkDark;
      ctx.fillRect(cx + 2, topY + 3, halfW - 3, baseY - topY - 4);
      ctx.fillRect(cx + 4, baseY - 11, halfW, 10);

      // Detalle de especie en el fuste (abedul lenticelas / horquilla roble / veta brasa / raíz zancuda)
      if (normBiome === 'cave_exit_intro' && v === 1) {
        ctx.fillStyle = '#334155';
        ctx.fillRect(cx - 5, 58, 5, 2);
        ctx.fillRect(cx + 1, 67, 5, 2);
        ctx.fillRect(cx - 4, 76, 6, 2);
      } else if (normBiome === 'marsh_of_spores' && v === 0) {
        ctx.fillStyle = INK;
        ctx.fillRect(cx - 15, baseY - 16, 5, 16);
        ctx.fillRect(cx + 10, baseY - 16, 5, 16);
        ctx.fillStyle = barkMid;
        ctx.fillRect(cx - 14, baseY - 15, 3, 14);
        ctx.fillRect(cx + 11, baseY - 15, 3, 14);
      } else if (normBiome === 'ash_caldera') {
        ctx.fillStyle = '#ea580c';
        ctx.fillRect(cx - 2, 56, 2, 18);
        ctx.fillStyle = '#fde047';
        ctx.fillRect(cx - 2, 62, 2, 6);
      } else if (v === 0 || v === 3) {
        ctx.fillStyle = INK;
        ctx.fillRect(cx - 13, 44, 6, 8);
        ctx.fillRect(cx + 7, 45, 6, 7);
        ctx.fillStyle = barkMid;
        ctx.fillRect(cx - 12, 45, 4, 7);
        ctx.fillRect(cx + 8, 46, 4, 6);
      }
    }, true);
  }

  /**
   * Resuelve la paleta y especie de copa para `getTreeCanopyBackSprite` y `getTreeCanopySprite`.
   * @private
   */
  static _getTreeSpeciesConfig(normBiome, variant) {
    const v = ((variant % 4) + 4) % 4;
    if (normBiome === 'cave_exit_intro') {
      if (v === 1) return { shape: 'tapered', shadow: '#78350f', mid: '#d97706', light: '#f59e0b', accent: '#fef08a' }; // Abedul ámbar alto
      if (v === 2) return { shape: 'pine', shadow: '#064e3b', mid: '#0f766e', light: '#10b981', accent: '#6ee7b7' }; // Pino boreal cónico
      if (v === 3) return { shape: 'willow', shadow: '#365314', mid: '#4d7c0f', light: '#84cc16', accent: '#fecdd3' }; // Sauce florido
      return { shape: 'oak', shadow: '#163829', mid: '#2d7a3e', light: '#5cb846', accent: '#bef264' }; // Roble esmeralda
    }
    if (normBiome === 'marsh_of_spores') {
      if (v === 1) return { shape: 'mushroom', shadow: '#3b0764', mid: '#7e22ce', light: '#c084fc', accent: '#5eead4' }; // Hongo gigante
      if (v === 2) return { shape: 'pine', shadow: '#042f2e', mid: '#115e59', light: '#14b8a6', accent: '#99f6e4' }; // Ciprés de esporas
      if (v === 3) return { shape: 'willow', shadow: '#14532d', mid: '#15803d', light: '#34d399', accent: '#67e8f9' }; // Sauce cenagoso
      return { shape: 'oak', shadow: '#134e4a', mid: '#0d9488', light: '#2dd4bf', accent: '#e879f9' }; // Manglar turquesa
    }
    if (normBiome === 'ash_caldera') {
      if (v === 1) return { shape: 'tapered', shadow: '#1c1917', mid: '#57534e', light: '#d97706', accent: '#fde047' }; // Olmo de ceniza
      if (v === 2) return { shape: 'pine', shadow: '#18181b', mid: '#3f3f46', light: '#ea580c', accent: '#fde047' }; // Aguja basáltica
      if (v === 3) return { shape: 'willow', shadow: '#450a0a', mid: '#9a3412', light: '#f97316', accent: '#fef08a' }; // Fresno llameante
      return { shape: 'oak', shadow: '#291716', mid: '#7c2d12', light: '#ea580c', accent: '#fb923c' }; // Árbol brasa
    }
    // astral_citadel
    if (v === 1) return { shape: 'tapered', shadow: '#164e63', mid: '#0284c7', light: '#38bdf8', accent: '#fef08a' }; // Ginkgo celestial
    if (v === 2) return { shape: 'pine', shadow: '#1e1b4b', mid: '#3730a3', light: '#6366f1', accent: '#facc15' }; // Ciprés estelar
    if (v === 3) return { shape: 'willow', shadow: '#3b0764', mid: '#7e22ce', light: '#d946ef', accent: '#67e8f9' }; // Sauce nebular
    return { shape: 'oak', shadow: '#2e1065', mid: '#6d28d9', light: '#a855f7', accent: '#f5d0fe' }; // Arbor cristalino
  }

  /**
   * Hornea el trasfondo/bajos de la copa vegetal (capa trasera para animación al viento con desfase de fase, 84x98 px).
   * @param {string} [biome='cave_exit_intro']
   * @param {number} [variant=0]
   * @returns {HTMLCanvasElement}
   */
  static getTreeCanopyBackSprite(biome = 'cave_exit_intro', variant = 0) {
    const normBiome = (biome === 'marsh_of_spores' || biome === 'ash_caldera' || biome === 'astral_citadel') ? biome : 'cave_exit_intro';
    const v = ((variant % 4) + 4) % 4;
    return CelSpriteAtlas.getOrBake(`tree_canopy_back_v5_${normBiome}_${v}`, 84, 98, (ctx, w) => {
      const cx = Math.floor(w * 0.5);
      const cfg = CelSpriteAtlas._getTreeSpeciesConfig(normBiome, v);
      const paintLobe = (lx, ly, rx, ry, col) => {
        ctx.fillStyle = col;
        for (let dy = -ry; dy <= ry; dy++) {
          const ny = dy / (ry + 0.35);
          const hw = Math.max(1, Math.round(rx * Math.sqrt(Math.max(0, 1 - ny * ny))));
          ctx.fillRect(cx + lx - hw, ly + dy, hw * 2, 1);
        }
      };

      if (cfg.shape === 'pine') {
        // Falda inferior ancha del pino cónico
        const bands = [];
        for (let row = 0; row <= 22; row += 2) {
          const hw = Math.min(31, 6 + Math.round(row * 1.15));
          bands.push([42 + row, Math.min(64, 43 + row), cx - hw, hw * 2]);
        }
        CelSpriteAtlas._fillRowBands(ctx, bands, cfg.shadow, INK);
        ctx.fillStyle = cfg.mid;
        ctx.fillRect(cx - 22, 48, 44, 10);
      } else if (cfg.shape === 'mushroom') {
        // Laminillas sombreadas bajo el sombrero del hongo gigante
        paintLobe(0, 46, 30, 11, INK);
        paintLobe(0, 45, 29, 10, cfg.shadow);
        ctx.fillStyle = cfg.accent;
        for (let gx = cx - 22; gx <= cx + 20; gx += 6) {
          ctx.fillRect(gx, 46, 2, 6);
        }
      } else if (cfg.shape === 'tapered') {
        // Ramaje bajo estrecho del abedul/ginkgo
        const lobes = [[-14, 52, 13, 10], [14, 52, 13, 10], [0, 56, 16, 10]];
        for (const [lx, ly, rx, ry] of lobes) paintLobe(lx, ly, rx + 1, ry + 1, INK);
        for (const [lx, ly, rx, ry] of lobes) paintLobe(lx, ly, rx, ry, cfg.shadow);
        for (const [lx, ly, rx, ry] of lobes) paintLobe(lx - 1, ly - 2, rx - 3, ry - 3, cfg.mid);
      } else if (cfg.shape === 'willow') {
        // Cortinas exteriores colgantes de sauce
        const lobes = [[-25, 52, 11, 14], [25, 52, 11, 14], [-14, 56, 12, 13], [14, 56, 12, 13]];
        for (const [lx, ly, rx, ry] of lobes) paintLobe(lx, ly, rx + 1, ry + 1, INK);
        for (const [lx, ly, rx, ry] of lobes) paintLobe(lx, ly, rx, ry, cfg.shadow);
        ctx.fillStyle = cfg.mid;
        for (const ox of [-28, -18, 16, 26]) {
          ctx.fillRect(cx + ox, 52, 4, 15);
          ctx.fillStyle = cfg.accent;
          ctx.fillRect(cx + ox + 1, 64, 2, 3);
          ctx.fillStyle = cfg.mid;
        }
      } else {
        // Roble ancho: lóbulos laterales inferiores
        const lobes = [[-22, 48, 15, 13], [22, 48, 15, 13], [0, 52, 20, 12]];
        for (const [lx, ly, rx, ry] of lobes) paintLobe(lx, ly, rx + 1, ry + 1, INK);
        for (const [lx, ly, rx, ry] of lobes) paintLobe(lx, ly, rx, ry, cfg.shadow);
        for (const [lx, ly, rx, ry] of lobes) paintLobe(lx - 1, ly - 2, rx - 2, ry - 3, cfg.mid);
      }
    }, true);
  }

  /**
   * Hornea la corona superior principal del árbol según su especie por color (84x98 px).
   * Se renderiza sobre `getTreeCanopyBackSprite` con ligero desfase de fase al viento.
   * @param {string} [biome='cave_exit_intro']
   * @param {number} [variant=0]
   * @returns {HTMLCanvasElement}
   */
  static getTreeCanopySprite(biome = 'cave_exit_intro', variant = 0) {
    const normBiome = (biome === 'marsh_of_spores' || biome === 'ash_caldera' || biome === 'astral_citadel') ? biome : 'cave_exit_intro';
    const v = ((variant % 4) + 4) % 4;
    return CelSpriteAtlas.getOrBake(`tree_canopy_front_v5_${normBiome}_${v}`, 84, 98, (ctx, w) => {
      const cx = Math.floor(w * 0.5);
      const cfg = CelSpriteAtlas._getTreeSpeciesConfig(normBiome, v);

      const paintLobe = (lx, ly, rx, ry, col) => {
        ctx.fillStyle = col;
        for (let dy = -ry; dy <= ry; dy++) {
          const ny = dy / (ry + 0.35);
          const hw = Math.max(1, Math.round(rx * Math.sqrt(Math.max(0, 1 - ny * ny))));
          ctx.fillRect(cx + lx - hw, ly + dy, hw * 2, 1);
        }
      };

      if (cfg.shape === 'pine') {
        // Tres pisos cónicos escalonados con punta aguda y acentos en las ramas
        const drawCone = (yStart, height, maxHalfW) => {
          const bands = [];
          for (let row = 0; row <= height; row += 2) {
            const hw = Math.max(2, Math.round((row / height) * maxHalfW));
            bands.push([yStart + row, Math.min(yStart + height, yStart + row + 1), cx - hw, hw * 2]);
          }
          CelSpriteAtlas._fillRowBands(ctx, bands, cfg.mid, INK);
          ctx.fillStyle = cfg.light;
          for (let row = 2; row < height - 2; row += 3) {
            const hw = Math.max(1, Math.round((row / height) * (maxHalfW * 0.52)));
            ctx.fillRect(cx - hw - 2, yStart + row, hw + 2, 2);
          }
          ctx.fillStyle = cfg.shadow;
          ctx.fillRect(cx + 2, yStart + height - 3, Math.max(4, maxHalfW - 4), 3);
        };
        drawCone(26, 22, 24);
        drawCone(8, 22, 16);
        ctx.fillStyle = cfg.accent;
        ctx.fillRect(cx - 2, 6, 4, 4);
        ctx.fillRect(cx - 10, 22, 4, 2);
        ctx.fillRect(cx + 6, 36, 4, 2);
      } else if (cfg.shape === 'mushroom') {
        // Sombrero abovedado bioluminiscente con motas luminosas
        const capBands = [
          [16, 19, cx - 16, 32],
          [20, 25, cx - 24, 48],
          [26, 35, cx - 30, 60],
          [36, 42, cx - 32, 64]
        ];
        CelSpriteAtlas._fillRowBands(ctx, capBands, cfg.mid, INK);
        ctx.fillStyle = cfg.light;
        ctx.fillRect(cx - 18, 18, 28, 8);
        ctx.fillRect(cx - 24, 26, 22, 7);
        ctx.fillStyle = cfg.shadow;
        ctx.fillRect(cx - 28, 38, 56, 4);
        // Manchas luminosas sobre el sombrerete
        ctx.fillStyle = cfg.accent;
        ctx.fillRect(cx - 16, 24, 6, 4);
        ctx.fillRect(cx + 8, 21, 5, 4);
        ctx.fillRect(cx - 2, 30, 6, 5);
        ctx.fillRect(cx + 16, 31, 4, 3);
      } else if (cfg.shape === 'tapered') {
        // Copa alargada esbelta en dos pisos altos (abedul / olmo / ginkgo)
        const lobes = [[-13, 38, 13, 12], [13, 38, 13, 12], [0, 32, 18, 15], [0, 16, 16, 14]];
        for (const [lx, ly, rx, ry] of lobes) paintLobe(lx, ly, rx + 1, ry + 1, INK);
        for (const [lx, ly, rx, ry] of lobes) paintLobe(lx, ly, rx, ry, cfg.shadow);
        for (const [lx, ly, rx, ry] of lobes) paintLobe(lx - 1, ly - 1, Math.max(2, rx - 1), Math.max(2, ry - 2), cfg.mid);
        for (const [lx, ly, rx, ry] of lobes) paintLobe(lx - 2, ly - 4, Math.max(2, Math.round(rx * 0.65)), Math.max(2, Math.round(ry * 0.5)), cfg.light);
        ctx.fillStyle = cfg.accent;
        ctx.fillRect(cx - 7, 10, 5, 3);
        ctx.fillRect(cx + 4, 22, 4, 2);
        ctx.fillRect(cx - 12, 30, 4, 2);
      } else if (cfg.shape === 'willow') {
        // Sauce ancho frondoso con brotes colgantes y flores de acento
        const lobes = [[-18, 36, 16, 14], [18, 36, 16, 14], [0, 24, 23, 16], [0, 40, 18, 12]];
        for (const [lx, ly, rx, ry] of lobes) paintLobe(lx, ly, rx + 1, ry + 1, INK);
        for (const [lx, ly, rx, ry] of lobes) paintLobe(lx, ly, rx, ry, cfg.shadow);
        for (const [lx, ly, rx, ry] of lobes) paintLobe(lx - 1, ly - 2, rx - 2, ry - 2, cfg.mid);
        for (const [lx, ly, rx, ry] of lobes) paintLobe(lx - 2, ly - 5, Math.round(rx * 0.62), Math.round(ry * 0.48), cfg.light);
        ctx.fillStyle = cfg.accent;
        ctx.fillRect(cx - 14, 20, 3, 3);
        ctx.fillRect(cx + 8, 17, 3, 3);
        ctx.fillRect(cx - 4, 31, 4, 3);
        ctx.fillRect(cx + 14, 36, 3, 3);
      } else {
        // Roble amplio asimétrico con claros en las hojas y acentos cálidos
        const lobes = [[-17, 34, 17, 14], [17, 35, 17, 14], [0, 22, 24, 18], [0, 39, 17, 12]];
        for (const [lx, ly, rx, ry] of lobes) paintLobe(lx, ly, rx + 1, ry + 1, INK);
        for (const [lx, ly, rx, ry] of lobes) paintLobe(lx, ly, rx, ry, cfg.shadow);
        for (const [lx, ly, rx, ry] of lobes) paintLobe(lx - 1, ly - 1, Math.max(2, rx - 1), Math.max(2, ry - 2), cfg.mid);
        for (const [lx, ly, rx, ry] of lobes) paintLobe(lx - 1, ly - 4, Math.max(2, Math.round(rx * 0.68)), Math.max(2, Math.round(ry * 0.54)), cfg.light);
        ctx.fillStyle = cfg.accent;
        ctx.fillRect(cx - 14, 16, 4, 2);
        ctx.fillRect(cx - 4, 12, 5, 2);
        ctx.fillRect(cx + 8, 22, 4, 2);
        ctx.fillRect(cx - 18, 31, 3, 2);
      }
    }, true);
  }

  /**
   * Hornea un arbusto reactivo en 3 siluetas botánicas diferenciadas por bioma (48x44 px).
   * @param {string} [biome='cave_exit_intro']
   * @param {number} [variant=0]
   * @returns {HTMLCanvasElement}
   */
  static getBiomeBushSprite(biome = 'cave_exit_intro', variant = 0) {
    const normBiome = (biome === 'marsh_of_spores' || biome === 'ash_caldera' || biome === 'astral_citadel') ? biome : 'cave_exit_intro';
    const v = ((variant % 3) + 3) % 3;
    return CelSpriteAtlas.getOrBake(`bush_v5_${normBiome}_${v}`, 48, 44, (ctx, w, h) => {
      const cx = Math.floor(w * 0.5);
      const cy = Math.floor(h * 0.60);
      let shadow = '#1e564f';
      let mid = '#2b9348';
      let light = '#55a630';
      let petal = '#fde047';
      let petal2 = '#fb7185';
      if (normBiome === 'marsh_of_spores') { shadow = '#134e4a'; mid = '#0d9488'; light = '#5eead4'; petal = '#e879f9'; petal2 = '#99f6e4'; }
      else if (normBiome === 'ash_caldera') { shadow = '#292524'; mid = '#7c2d12'; light = '#ea580c'; petal = '#fde047'; petal2 = '#fb923c'; }
      else if (normBiome === 'astral_citadel') { shadow = '#1e1b4b'; mid = '#5b21b6'; light = '#c084fc'; petal = '#38bdf8'; petal2 = '#f5d0fe'; }

      const drawLobe = (ox, oy, rx, ry, col) => {
        ctx.fillStyle = col;
        for (let dy = -ry; dy <= ry; dy++) {
          const ny = dy / (ry + 0.3);
          const hw = Math.max(1, Math.round(rx * Math.sqrt(Math.max(0, 1 - ny * ny))));
          ctx.fillRect(cx + ox - hw, oy + dy, hw * 2, 1);
        }
      };

      if (v === 1) {
        // Variante 1: Zarza silvestre alta bimorfa con tallos visibles
        ctx.fillStyle = '#4a2419';
        ctx.fillRect(cx - 4, cy + 7, 3, 6);
        ctx.fillRect(cx + 3, cy + 7, 2, 6);
        const lobes = [[-8, cy - 10, 8, 7], [7, cy - 6, 8, 7], [-2, cy - 2, 11, 8]];
        for (const [ox, oy, rx, ry] of lobes) drawLobe(ox, oy, rx + 1, ry + 1, INK);
        for (const [ox, oy, rx, ry] of lobes) drawLobe(ox, oy, rx, ry, shadow);
        for (const [ox, oy, rx, ry] of lobes) drawLobe(ox - 1, oy - 1, Math.max(2, rx - 1), Math.max(2, ry - 2), mid);
        for (const [ox, oy, rx, ry] of lobes) drawLobe(ox - 1, oy - 3, Math.max(2, Math.round(rx * 0.62)), Math.max(2, Math.round(ry * 0.48)), light);
        ctx.fillStyle = petal2;
        ctx.fillRect(cx - 9, cy - 11, 3, 3);
        ctx.fillRect(cx + 7, cy - 5, 3, 3);
      } else if (v === 2) {
        // Variante 2: Mata radial de helechos / juncos lanceolados con capullos centrales
        const fronds = [
          [-12, cy - 4, 6, 4], [12, cy - 4, 6, 4],
          [-7, cy - 11, 5, 6], [7, cy - 11, 5, 6],
          [0, cy + 1, 11, 7]
        ];
        for (const [ox, oy, rx, ry] of fronds) drawLobe(ox, oy, rx + 1, ry + 1, INK);
        for (const [ox, oy, rx, ry] of fronds) drawLobe(ox, oy, rx, ry, shadow);
        for (const [ox, oy, rx, ry] of fronds) drawLobe(ox, oy - 2, Math.max(2, rx - 1), Math.max(2, ry - 2), mid);
        drawLobe(0, cy - 5, 6, 4, light);
        ctx.fillStyle = petal;
        ctx.fillRect(cx - 2, cy - 9, 4, 4);
        ctx.fillRect(cx - 10, cy - 2, 2, 2);
        ctx.fillRect(cx + 8, cy - 2, 2, 2);
      } else {
        // Variante 0: Arbusto ancho frondoso clásico con flores silvestres
        const lobes = [[-11, cy - 6, 8, 5], [11, cy - 5, 8, 5], [0, cy - 10, 10, 7], [-5, cy + 2, 12, 8], [10, cy + 3, 8, 7]];
        for (const [ox, oy, rx, ry] of lobes) drawLobe(ox, oy, rx + 1, ry + 1, INK);
        for (const [ox, oy, rx, ry] of lobes) drawLobe(ox, oy, rx, ry, shadow);
        for (const [ox, oy, rx, ry] of lobes) drawLobe(ox - 1, oy - 1, Math.max(2, rx - 1), Math.max(2, ry - 2), mid);
        for (const [ox, oy, rx, ry] of lobes) drawLobe(ox - 1, oy - 3, Math.max(2, Math.round(rx * 0.65)), Math.max(2, Math.round(ry * 0.5)), light);
        ctx.fillStyle = petal;
        ctx.fillRect(cx - 11, cy - 7, 3, 3);
        ctx.fillRect(cx + 6, cy + 1, 3, 3);
        ctx.fillStyle = petal2;
        ctx.fillRect(cx - 1, cy - 4, 2, 2);
      }
    }, true);
  }

  // =========================================================================
  // PROPS ARQUITECTÓNICOS Y DE NARRATIVA AMBIENTAL (PIXEL-ART 16-BIT)
  // =========================================================================

  /**
   * Helper interno para trazar un contorno + relleno pixel-art por franjas horizontales `[yStart, yEnd, leftX, width]`.
   * Garantiza bordes exteriores de 1px totalmente definidos sin suavizado sub-píxel.
   * @private
   */
  static _fillRowBands(ctx, bands, fillColor, outlineColor = INK) {
    if (outlineColor) {
      ctx.fillStyle = outlineColor;
      for (let b = 0; b < bands.length; b++) {
        const [y0, y1, lx, w] = bands[b];
        for (let y = y0; y <= y1; y++) {
          ctx.fillRect(lx - 1, y - 1, w + 2, 3);
        }
      }
    }
    ctx.fillStyle = fillColor;
    for (let b = 0; b < bands.length; b++) {
      const [y0, y1, lx, w] = bands[b];
      ctx.fillRect(lx, y0, w, y1 - y0 + 1);
    }
  }

  /**
   * Dibuja una diminuta flor silvestre blanca con centro amarillo sobre piedra o musgo.
   * @private
   */
  static _drawMiniRockFlower(ctx, fx, fy) {
    ctx.fillStyle = '#1e564f';
    ctx.fillRect(fx - 1, fy + 1, 5, 2);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(fx, fy, 3, 1);
    ctx.fillRect(fx + 1, fy - 1, 1, 3);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(fx + 1, fy, 1, 1);
  }

  /**
   * Dibuja una pequeña seta roja con motas blancas para rocas y entornos boscosos.
   * @private
   */
  static _drawMiniRockMushroom(ctx, mx, my) {
    ctx.fillStyle = INK;
    ctx.fillRect(mx - 1, my, 7, 4);
    ctx.fillRect(mx + 1, my + 3, 3, 3);
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(mx + 2, my + 4, 1, 1);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(mx, my + 1, 5, 2);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(mx + 1, my + 1, 1, 1);
    ctx.fillRect(mx + 3, my + 2, 1, 1);
  }

  /**
   * Boca de caverna pixel-art de 192x156 px con clave rúnica, arco en peldaños enteros,
   * facetas de piedra pizarra, musgo colgante y rocas basales.
   * @returns {HTMLCanvasElement}
   */
  static getCaveMouthSprite() {
    return CelSpriteAtlas.getOrBake('prop_cave_mouth_v4', 192, 156, (ctx, w, h) => {
      // Silueta escalonada de piedra pizarra
      const rockBands = [
        [8, 15, 62, 68],
        [16, 27, 44, 104],
        [28, 43, 28, 136],
        [44, 65, 16, 160],
        [66, h - 10, 10, 172]
      ];
      CelSpriteAtlas._fillRowBands(ctx, rockBands, '#475569', INK);

      // Cojín basal verde-azulado alrededor de la base de la cueva
      ctx.fillStyle = '#1e564f';
      ctx.fillRect(8, h - 12, 46, 5);
      ctx.fillRect(138, h - 12, 46, 5);
      ctx.fillStyle = '#3d8b40';
      ctx.fillRect(12, h - 11, 36, 3);
      ctx.fillRect(142, h - 11, 36, 3);

      // Facetas superiores iluminadas en pizarra claro y biseles
      ctx.fillStyle = '#64748b';
      ctx.fillRect(62, 10, 68, 8);
      ctx.fillRect(46, 18, 92, 10);
      ctx.fillRect(30, 28, 98, 15);
      ctx.fillRect(18, 45, 42, 30);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(64, 10, 54, 4);
      ctx.fillRect(48, 18, 60, 4);
      ctx.fillRect(31, 28, 42, 3);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(65, 10, 28, 2);
      ctx.fillRect(49, 18, 22, 2);

      // Plano de sombra lateral derecha y estrías verticales facetadas
      ctx.fillStyle = '#334155';
      ctx.fillRect(136, 34, 34, h - 46);
      ctx.fillStyle = '#283548';
      ctx.fillRect(148, 48, 24, h - 60);
      ctx.fillRect(160, 68, 18, h - 78);

      // Fisuras verticales escalonadas en los contrafuertes laterales
      ctx.fillStyle = INK;
      ctx.fillRect(38, 46, 2, 18);
      ctx.fillRect(36, 64, 2, 20);
      ctx.fillRect(146, 54, 2, 16);
      ctx.fillRect(148, 70, 2, 18);

      // Arco interior abismal escalonado pixel-art
      const abyssBands = [
        [54, 61, 76, 40],
        [62, 71, 64, 64],
        [72, 83, 56, 80],
        [84, h - 10, 52, 88]
      ];
      CelSpriteAtlas._fillRowBands(ctx, abyssBands, '#090919', INK);

      // Dintel superior de piedra labrada y clave con runa turquesa
      CelSpriteAtlas._inkRoundRect(ctx, 84, 38, 24, 18, 2, '#64748b', INK, 1);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(86, 39, 20, 3);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(94, 42, 4, 10);
      ctx.fillRect(91, 45, 10, 3);
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(95, 43, 2, 4);

      // Mantos de musgo en capas sobre las repisas + diminutas flores
      CelSpriteAtlas._inkRoundRect(ctx, 24, 34, 34, 10, 2, '#1e564f', INK, 1);
      ctx.fillStyle = '#2b9348';
      ctx.fillRect(26, 35, 29, 6);
      ctx.fillStyle = '#74c69d';
      ctx.fillRect(28, 35, 19, 3);
      CelSpriteAtlas._drawMiniRockFlower(ctx, 42, 37);

      CelSpriteAtlas._inkRoundRect(ctx, 132, 40, 30, 9, 2, '#1e564f', INK, 1);
      ctx.fillStyle = '#2b9348';
      ctx.fillRect(134, 41, 25, 6);
      ctx.fillStyle = '#74c69d';
      ctx.fillRect(136, 41, 16, 3);
      CelSpriteAtlas._drawMiniRockFlower(ctx, 146, 43);

      // Rocas secundarias facetadas en la base a ambos lados del túnel
      CelSpriteAtlas._inkRoundRect(ctx, 14, h - 24, 26, 14, 2, '#475569', INK, 1);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(16, h - 23, 18, 4);
      CelSpriteAtlas._inkRoundRect(ctx, 150, h - 25, 28, 15, 2, '#334155', INK, 1);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(152, h - 24, 18, 5);
    });
  }

  /**
   * Peñasco de risco facetado estilo pixel-art (64x60 px) con musgo, rocas basales,
   * setas o cristal arcano según variante.
   * @param {boolean} [withCrystal=false]
   * @returns {HTMLCanvasElement}
   */
  static getCliffRockSprite(withCrystal = false) {
    return CelSpriteAtlas.getOrBake(`prop_cliff_rock_v4_${withCrystal ? 'crystal' : 'plain'}`, 64, 60, (ctx) => {
      // Base suave de hierba verde-azulada bajo las piedras
      ctx.fillStyle = '#1e564f';
      ctx.fillRect(6, 46, 52, 8);
      ctx.fillRect(10, 44, 44, 11);
      ctx.fillStyle = '#3d8b40';
      ctx.fillRect(9, 47, 46, 5);

      // Cuerpo principal facetado del peñasco
      const bands = [
        [13, 18, 20, 22],
        [19, 26, 13, 36],
        [27, 36, 10, 43],
        [37, 49, 8, 47]
      ];
      CelSpriteAtlas._fillRowBands(ctx, bands, '#475569', INK);

      // Cima plana iluminada y faceta izquierda clara
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(21, 14, 19, 5);
      ctx.fillRect(15, 19, 17, 6);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(22, 14, 14, 2);
      ctx.fillRect(16, 19, 10, 2);

      // Faceta media izquierda y arista vertical de corte
      ctx.fillStyle = '#64748b';
      ctx.fillRect(11, 25, 19, 18);
      ctx.fillRect(20, 20, 14, 10);

      // Faceta derecha sombreada y estrato basal
      ctx.fillStyle = '#334155';
      ctx.fillRect(34, 22, 16, 25);
      ctx.fillStyle = '#283548';
      ctx.fillRect(38, 30, 15, 18);
      ctx.fillRect(11, 44, 42, 5);

      // Grietas angulares entre planos de piedra
      ctx.fillStyle = INK;
      ctx.fillRect(31, 18, 1, 10);
      ctx.fillRect(32, 28, 1, 11);
      ctx.fillRect(30, 39, 1, 8);
      ctx.fillRect(21, 31, 1, 13);
      ctx.fillRect(22, 29, 4, 1);

      // Piedras pequeñas adosadas a la base
      CelSpriteAtlas._inkRoundRect(ctx, 6, 42, 11, 8, 2, '#475569', INK, 1);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(8, 43, 6, 2);

      CelSpriteAtlas._inkRoundRect(ctx, 43, 41, 14, 10, 2, '#475569', INK, 1);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(45, 42, 9, 3);
      ctx.fillStyle = '#283548';
      ctx.fillRect(49, 46, 6, 3);

      // Parche de musgo verde sobre el hombro superior derecho
      ctx.fillStyle = '#1e564f';
      ctx.fillRect(34, 15, 10, 6);
      ctx.fillRect(38, 21, 6, 3);
      ctx.fillStyle = '#2b9348';
      ctx.fillRect(35, 15, 8, 4);
      ctx.fillStyle = '#74c69d';
      ctx.fillRect(36, 15, 5, 2);

      // Flores silvestres discretas en la base derecha
      CelSpriteAtlas._drawMiniRockFlower(ctx, 41, 39);
      CelSpriteAtlas._drawMiniRockFlower(ctx, 46, 49);

      if (withCrystal) {
        CelSpriteAtlas._inkRoundRect(ctx, 26, 7, 10, 18, 2, '#38bdf8', INK, 1);
        CelSpriteAtlas._inkRoundRect(ctx, 34, 12, 7, 12, 2, '#0284c7', INK, 1);
        ctx.fillStyle = '#e0f2fe';
        ctx.fillRect(28, 9, 3, 11);
        ctx.fillRect(35, 14, 2, 6);
      } else {
        // Dos pequeñas setas rojas junto a la base izquierda (Ref 2)
        CelSpriteAtlas._drawMiniRockMushroom(ctx, 9, 46);
        CelSpriteAtlas._drawMiniRockMushroom(ctx, 18, 48);
      }
    });
  }

  /**
   * Estatua rota del Santuario en pixel-art entero cubierta de musgo bioma (64x80 px).
   * @param {string} [biome='forest']
   * @returns {HTMLCanvasElement}
   */
  static getBrokenStatueSprite(biome = 'forest') {
    return CelSpriteAtlas.getOrBake(`prop_broken_statue_v3_${biome}`, 64, 80, (ctx) => {
      const mossCol = biome === 'ash' ? '#92400e' : biome === 'marsh' ? '#0d9488' : biome === 'astral' ? '#6b21a8' : '#15803d';
      const mossLight = biome === 'ash' ? '#fb923c' : biome === 'marsh' ? '#5eead4' : biome === 'astral' ? '#e879f9' : '#84cc16';

      // Pedestal escalonado pixel-art
      CelSpriteAtlas._inkRoundRect(ctx, 10, 56, 44, 15, 2, '#475569', INK, 1);
      ctx.fillStyle = '#1e1b4b';
      ctx.fillRect(12, 64, 40, 5);
      CelSpriteAtlas._inkRoundRect(ctx, 14, 48, 36, 10, 2, '#64748b', INK, 1);

      // Runa dorada en el pedestal
      ctx.fillStyle = '#eab308';
      ctx.fillRect(28, 58, 8, 2);
      ctx.fillRect(31, 55, 2, 7);

      // Torso de mármol quebrado en escalones enteros
      const torsoBands = [
        [18, 22, 23, 14],
        [23, 28, 19, 22],
        [29, 48, 18, 26]
      ];
      CelSpriteAtlas._fillRowBands(ctx, torsoBands, '#94a3b8', INK);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(20, 24, 8, 20);
      ctx.fillStyle = '#475569';
      ctx.fillRect(35, 30, 8, 18);

      // Cabeza caída junto al pedestal
      CelSpriteAtlas._inkRoundRect(ctx, 41, 61, 14, 11, 2, '#94a3b8', INK, 1);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(43, 63, 6, 4);

      // Enredadera / musgo ambiental pixel-art
      CelSpriteAtlas._inkRoundRect(ctx, 15, 44, 14, 7, 2, mossCol, INK, 1);
      CelSpriteAtlas._inkRoundRect(ctx, 34, 49, 13, 6, 2, mossCol, INK, 1);
      ctx.fillStyle = mossLight;
      ctx.fillRect(17, 45, 7, 2);
      ctx.fillRect(36, 50, 6, 2);
    });
  }

  /**
   * Espadón oxidado de un antiguo caballero clavado en piedra en grilla pixel-art nítida (48x56 px).
   * @returns {HTMLCanvasElement}
   */
  static getRustedGreatswordSprite() {
    return CelSpriteAtlas.getOrBake('prop_rusted_greatsword_v3', 48, 56, (ctx) => {
      // Túmulo de piedra rúnica escalonado + musgo
      CelSpriteAtlas._inkRoundRect(ctx, 10, 38, 28, 12, 2, '#475569', INK, 1);
      ctx.fillStyle = '#1e1b4b';
      ctx.fillRect(12, 45, 24, 4);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(13, 39, 22, 2);
      ctx.fillStyle = '#15803d';
      ctx.fillRect(12, 40, 6, 3);
      ctx.fillRect(30, 41, 6, 3);
      ctx.fillStyle = '#84cc16';
      ctx.fillRect(13, 40, 4, 1);

      // Hoja ancha de acero clavada ligeramente inclinada en escalera pixel-art entera
      for (let i = 0; i < 24; i++) {
        const y = 39 - i;
        const dx = Math.floor(i / 6);
        const bx = 21 - dx;
        ctx.fillStyle = INK;
        ctx.fillRect(bx - 1, y, 8, 1);
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(bx, y, 2, 1);
        ctx.fillStyle = '#64748b';
        ctx.fillRect(bx + 2, y, 2, 1);
        ctx.fillStyle = '#334155';
        ctx.fillRect(bx + 4, y, 2, 1);
      }

      // Manchas de herrumbre ámbar sobre la hoja
      ctx.fillStyle = '#b45309';
      ctx.fillRect(21, 29, 3, 4);
      ctx.fillRect(19, 21, 2, 4);
      ctx.fillStyle = '#d97706';
      ctx.fillRect(22, 30, 1, 2);

      // Guarda cruciforme inclinada 1px por peldaño sin antialiasing
      CelSpriteAtlas._inkRoundRect(ctx, 9, 14, 8, 3, 1, '#78350f', INK, 1);
      CelSpriteAtlas._inkRoundRect(ctx, 16, 13, 8, 3, 1, '#92400e', INK, 1);
      CelSpriteAtlas._inkRoundRect(ctx, 23, 12, 7, 3, 1, '#78350f', INK, 1);
      ctx.fillStyle = '#eab308';
      ctx.fillRect(18, 13, 4, 2);

      // Empuñadura y pomo dorado ancestral
      CelSpriteAtlas._inkRoundRect(ctx, 17, 5, 5, 8, 1, '#4a1d3a', INK, 1);
      ctx.fillStyle = '#7c2d12';
      ctx.fillRect(18, 7, 3, 2);
      CelSpriteAtlas._inkEllipse(ctx, 19, 4, 3, 3, '#eab308', INK, 1);
      ctx.fillStyle = '#fef9c3';
      ctx.fillRect(18, 3, 1, 1);
    });
  }

  /**
   * Obelisco rúnico pixel-art del Santuario (56x88 px) que reacciona al Guantelete Elemental.
   * @param {boolean} [activated=false] - Si las runas brillan con energía activa.
   * @param {string} [runeColor='#38bdf8'] - Color elemental de las runas.
   * @returns {HTMLCanvasElement}
   */
  static getRunicObeliskSprite(activated = false, runeColor = '#38bdf8') {
    const key = `prop_runic_obelisk_v3_${activated ? 'on' : 'off'}_${runeColor}`;
    return CelSpriteAtlas.getOrBake(key, 56, 88, (ctx) => {
      // Base escalonada
      CelSpriteAtlas._inkRoundRect(ctx, 10, 67, 36, 13, 2, '#334155', INK, 1);
      ctx.fillStyle = '#1e1b4b';
      ctx.fillRect(13, 73, 30, 5);

      // Columna de basalto afilada en peldaños enteros
      const obeliskBands = [
        [8, 13, 25, 6],
        [14, 21, 21, 14],
        [22, 35, 18, 20],
        [36, 68, 15, 26]
      ];
      CelSpriteAtlas._fillRowBands(ctx, obeliskBands, '#1e293b', INK);

      // Plano izquierdo iluminado pizarra
      ctx.fillStyle = '#475569';
      ctx.fillRect(25, 9, 3, 5);
      ctx.fillRect(21, 14, 7, 8);
      ctx.fillRect(19, 22, 9, 14);
      ctx.fillRect(16, 36, 12, 30);

      // Grabados rúnicos verticales sólidos
      ctx.fillStyle = activated ? runeColor : '#334155';
      ctx.fillRect(26, 22, 4, 12);
      ctx.fillRect(23, 27, 10, 3);
      ctx.fillRect(26, 38, 4, 10);
      ctx.fillRect(24, 52, 8, 5);
      if (activated) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(27, 23, 2, 10);
        ctx.fillRect(27, 39, 2, 8);
        CelSpriteAtlas._drawSparkle(ctx, 28, 12, 4, runeColor);
      }
    });
  }

  /**
   * Atalaya Vigía regional en pixel-art arquitectónico (64x120 px) diferenciada por bioma.
   * Permite sincronizar sectores amplios de cartografía en el Mapa Completo y enlazar mecanismos.
   * @param {string} [biome='cave_exit_intro']
   * @param {boolean} [activated=false]
   * @returns {HTMLCanvasElement}
   */
  static getWatchtowerSprite(biome = 'cave_exit_intro', activated = false) {
    const normBiome = WATCHTOWER_PALETTES[biome] ? biome : 'cave_exit_intro';
    const key = `watchtower_v1_${normBiome}_${activated ? 'on' : 'off'}`;
    return CelSpriteAtlas.getOrBake(key, 64, 120, (ctx) => {
      const pal = WATCHTOWER_PALETTES[normBiome];

      // Basamento sólido anclado al suelo (sin techos triangulares planos)
      CelSpriteAtlas._inkRoundRect(ctx, 10, 96, 44, 18, 2, pal.base, INK, 1);
      ctx.fillStyle = pal.light;
      ctx.fillRect(13, 98, 18, 4);
      ctx.fillStyle = INK;
      ctx.fillRect(26, 98, 12, 14);
      ctx.fillStyle = pal.trim;
      ctx.fillRect(25, 97, 14, 2);

      // Fuste estructural escalonado con vanos de vigía
      CelSpriteAtlas._inkRoundRect(ctx, 16, 40, 32, 58, 2, pal.shaft, INK, 1);
      ctx.fillStyle = pal.light;
      ctx.fillRect(18, 42, 10, 54);
      // Hiladas de sillería o vigas horizontales
      ctx.fillStyle = pal.base;
      ctx.fillRect(18, 56, 28, 2);
      ctx.fillRect(18, 72, 28, 2);
      ctx.fillRect(18, 86, 28, 2);
      // Aspilleras iluminadas según estado
      ctx.fillStyle = activated ? pal.beam : '#0f172a';
      ctx.fillRect(30, 48, 4, 8);
      ctx.fillRect(30, 63, 4, 7);
      ctx.fillRect(30, 77, 4, 7);

      // Balcón superior almenado / plataforma de observación
      CelSpriteAtlas._inkRoundRect(ctx, 10, 26, 44, 15, 2, pal.roof, INK, 1);
      ctx.fillStyle = pal.trim;
      ctx.fillRect(11, 38, 42, 2);
      // Almenas planas simétricas
      for (let bx = 11; bx <= 47; bx += 9) {
        ctx.fillStyle = pal.light;
        ctx.fillRect(bx, 22, 6, 5);
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1;
        ctx.strokeRect(bx + 0.5, 22.5, 5, 4);
      }

      // Linterna / Astrolabio superior del vigía
      CelSpriteAtlas._inkRoundRect(ctx, 22, 11, 20, 14, 2, pal.base, INK, 1);
      ctx.fillStyle = pal.trim;
      ctx.fillRect(21, 9, 22, 3);
      ctx.fillStyle = activated ? pal.beam : '#334155';
      ctx.fillRect(26, 13, 12, 9);
      if (activated) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(29, 15, 6, 5);
        CelSpriteAtlas._drawSparkle(ctx, 32, 6, 4, pal.beam);
      }
    });
  }

  /**
   * Portal del Atlas / Reliquia en pixel-art entero (76x76 px) para transicionar entre los 4 Mundos.
   * @param {string} [portalColor='#38bdf8']
   * @returns {HTMLCanvasElement}
   */
  static getWorldPortalSprite(portalColor = '#38bdf8') {
    return CelSpriteAtlas.getOrBake(`prop_world_portal_v3_${portalColor}`, 76, 76, (ctx) => {
      const cx = 38;
      const cy = 40;
      CelSpriteAtlas._inkEllipse(ctx, cx, cy, 31, 22, '#1e1b4b', INK, 1);
      CelSpriteAtlas._inkEllipse(ctx, cx, cy, 24, 16, '#0f172a', portalColor, 1);
      CelSpriteAtlas._inkEllipse(ctx, cx, cy, 17, 11, portalColor, null, 0);
      CelSpriteAtlas._inkEllipse(ctx, cx, cy, 9, 6, '#e0f2fe', null, 0);

      // Pilares laterales con runas flotantes
      CelSpriteAtlas._inkRoundRect(ctx, 6, 15, 11, 28, 2, '#334155', INK, 1);
      CelSpriteAtlas._inkRoundRect(ctx, 59, 15, 11, 28, 2, '#334155', INK, 1);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(8, 17, 7, 4);
      ctx.fillRect(61, 17, 7, 4);
      ctx.fillStyle = portalColor;
      ctx.fillRect(9, 22, 4, 8);
      ctx.fillRect(63, 22, 4, 8);
      CelSpriteAtlas._drawSparkle(ctx, cx, 11, 4, '#fde68a');
    });
  }

  /**
   * Barricada mineral agrietada ('cracked_rock', 64x56 px) rompible con espada/embestida,
   * con facetado azul-pizarra, guijarros basales y grietas doradas luminosas.
   * @param {boolean} [isHit=false]
   * @returns {HTMLCanvasElement}
   */
  static getCrackedRockSprite(isHit = false) {
    const key = isHit ? 'prop_cracked_rock_hit' : 'prop_cracked_rock_v3';
    return CelSpriteAtlas.getOrBake(key, 64, 56, (sctx) => {
      if (!isHit) {
        sctx.fillStyle = '#1e564f';
        sctx.fillRect(5, 44, 54, 7);
        sctx.fillStyle = '#3d8b40';
        sctx.fillRect(8, 45, 48, 4);
      }

      const rows = [
        [24, 18, 8],
        [20, 28, 10],
        [15, 36, 13],
        [12, 42, 16],
        [10, 45, 20],
        [8, 49, 26],
        [7, 51, 36],
        [6, 52, 48]
      ];
      for (let yPos = 8; yPos <= 48; yPos++) {
        let minX = 6;
        let span = 52;
        for (let r = 0; r < rows.length; r++) {
          if (yPos <= rows[r][2]) {
            minX = rows[r][0];
            span = rows[r][1];
            break;
          }
        }
        sctx.fillStyle = INK;
        sctx.fillRect(minX - 1, yPos, span + 2, 1);
        sctx.fillStyle = isHit ? '#ffffff' : (yPos >= 43 ? '#283548' : '#475569');
        sctx.fillRect(minX, yPos, span, 1);
      }

      if (!isHit) {
        // Facetas superiores e izquierdas iluminadas
        sctx.fillStyle = '#64748b';
        sctx.fillRect(15, 11, 20, 15);
        sctx.fillRect(9, 20, 18, 18);
        sctx.fillStyle = '#94a3b8';
        sctx.fillRect(18, 11, 15, 5);
        sctx.fillRect(12, 17, 13, 5);
        sctx.fillStyle = '#cbd5e1';
        sctx.fillRect(20, 11, 10, 2);

        // Faceta derecha sombreada
        sctx.fillStyle = '#334155';
        sctx.fillRect(38, 17, 16, 25);
        sctx.fillStyle = '#283548';
        sctx.fillRect(42, 27, 13, 18);

        // Guijarros basales facetados
        CelSpriteAtlas._inkRoundRect(sctx, 5, 40, 10, 8, 2, '#475569', INK, 1);
        sctx.fillStyle = '#94a3b8';
        sctx.fillRect(7, 41, 6, 2);
        CelSpriteAtlas._inkRoundRect(sctx, 48, 41, 10, 7, 2, '#334155', INK, 1);
        sctx.fillStyle = '#64748b';
        sctx.fillRect(50, 42, 5, 2);

        // Grieta ígnea dorada escalonada con borde oscuro
        sctx.fillStyle = INK;
        sctx.fillRect(27, 12, 4, 7);
        sctx.fillRect(25, 19, 4, 8);
        sctx.fillRect(27, 26, 6, 4);
        sctx.fillRect(31, 29, 5, 7);
        sctx.fillRect(29, 36, 5, 9);
        sctx.fillRect(16, 28, 10, 4);

        sctx.fillStyle = '#facc15';
        sctx.fillRect(28, 12, 2, 7);
        sctx.fillRect(26, 19, 2, 8);
        sctx.fillRect(28, 27, 4, 2);
        sctx.fillRect(32, 29, 3, 7);
        sctx.fillRect(30, 36, 3, 9);
        sctx.fillRect(17, 29, 9, 2);

        sctx.fillStyle = '#fef08a';
        sctx.fillRect(28, 13, 1, 5);
        sctx.fillRect(32, 30, 1, 5);
      }
    });
  }

  /**
   * Zarzas espinosas quemables ('burnable_vines', 72x96 px).
   * @param {'idle'|'hit'|'burn'} [state='idle']
   * @returns {HTMLCanvasElement}
   */
  static getBurnableVinesSprite(state = 'idle') {
    return CelSpriteAtlas.getOrBake(`prop_burnable_vines_${state}_v2`, 72, 96, (sctx) => {
      const bodyColor = state === 'hit' ? '#fca5a5' : (state === 'burn' ? '#ea580c' : '#1d5c38');
      const lightColor = state === 'hit' ? '#fecaca' : (state === 'burn' ? '#fb923c' : '#6ebd30');
      const thornColor = state === 'burn' ? '#fef08a' : '#e11d48';

      for (let i = 0; i < 4; i++) {
        const cx = 36 + (i % 2 === 0 ? -2 : 2);
        const cy = 20 + i * 20;
        CelSpriteAtlas._inkEllipse(sctx, cx, cy, 26, 12, bodyColor, '#050811', 1);
        sctx.fillStyle = lightColor;
        sctx.fillRect(cx - 14, cy - 6, 22, 4);
      }

      const thorns = [
        [18, 22], [50, 28], [24, 48],
        [48, 56], [20, 74], [46, 78]
      ];
      for (let i = 0; i < thorns.length; i++) {
        const tx = thorns[i][0];
        const ty = thorns[i][1];
        sctx.fillStyle = '#050811';
        sctx.fillRect(tx - 4, ty + 1, 9, 4);
        sctx.fillRect(tx - 2, ty - 2, 5, 3);
        sctx.fillRect(tx - 1, ty - 5, 3, 3);
        sctx.fillStyle = thornColor;
        sctx.fillRect(tx - 3, ty + 2, 7, 2);
        sctx.fillRect(tx - 1, ty - 2, 3, 4);
        sctx.fillRect(tx, ty - 4, 1, 2);
      }
    });
  }

  /**
   * Losa de piedra musgosa del pedestal de la Espada del Alba (48x58 px).
   * @returns {HTMLCanvasElement}
   */
  static getStarterSwordStoneSprite() {
    return CelSpriteAtlas.getOrBake('prop_starter_sword_stone_v1', 48, 58, (sctx) => {
      CelSpriteAtlas._inkEllipse(sctx, 24, 45, 19, 9, '#475569', '#050811', 1);
      sctx.fillStyle = '#64748b';
      sctx.fillRect(10, 39, 28, 6);
      sctx.fillStyle = '#94a3b8';
      sctx.fillRect(14, 38, 20, 3);
      sctx.fillStyle = '#1d5c38';
      sctx.fillRect(7, 42, 7, 5);
      sctx.fillRect(34, 41, 7, 5);
      sctx.fillStyle = '#6ebd30';
      sctx.fillRect(9, 41, 4, 2);
      sctx.fillRect(35, 40, 4, 2);
      sctx.fillStyle = '#0f172a';
      sctx.fillRect(21, 39, 6, 4);
      sctx.fillStyle = '#38bdf8';
      sctx.fillRect(15, 43, 3, 2);
      sctx.fillRect(30, 43, 3, 2);
    });
  }

  /**
   * Hoja flotante de la Espada del Alba (48x58 px).
   * @returns {HTMLCanvasElement}
   */
  static getStarterSwordBladeSprite() {
    return CelSpriteAtlas.getOrBake('prop_starter_sword_blade_v1', 48, 58, (bctx) => {
      bctx.fillStyle = '#050811';
      bctx.fillRect(21, 5, 6, 13);
      bctx.fillStyle = '#38bdf8';
      bctx.fillRect(22, 6, 4, 3);
      bctx.fillStyle = '#1e3a8a';
      bctx.fillRect(22, 9, 4, 8);
      bctx.fillStyle = '#050811';
      bctx.fillRect(14, 15, 20, 6);
      bctx.fillStyle = '#eab308';
      bctx.fillRect(15, 16, 18, 4);
      bctx.fillStyle = '#fef08a';
      bctx.fillRect(16, 16, 16, 2);
      bctx.fillStyle = '#050811';
      bctx.fillRect(20, 21, 8, 21);
      bctx.fillStyle = '#cbd5e1';
      bctx.fillRect(21, 21, 6, 20);
      bctx.fillStyle = '#f8fafc';
      bctx.fillRect(22, 21, 2, 19);
      bctx.fillStyle = '#38bdf8';
      bctx.fillRect(24, 23, 2, 14);
    });
  }

  /**
   * Brasero rúnico elemental encendible con Fuego (`44x52`).
   * @param {boolean} [lit=false]
   * @returns {HTMLCanvasElement}
   */
  static getBrazierSprite(lit = false) {
    return CelSpriteAtlas.getOrBake(`prop_brazier_${lit ? 'lit' : 'off'}`, 44, 52, (ctx) => {
      // Base de piedra escalonada 3/4 y trípode metálico
      CelSpriteAtlas._inkRoundRect(ctx, 8, 36, 28, 11, 2, '#334155', INK, 1.5);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(10, 37, 24, 3);
      CelSpriteAtlas._inkRoundRect(ctx, 13, 28, 18, 10, 2, '#475569', INK, 1.5);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(15, 29, 8, 4);
      // Copa cuenco del brasero con remaches de bronce
      CelSpriteAtlas._inkRoundRect(ctx, 6, 18, 32, 13, 3, '#1e293b', INK, 1.5);
      ctx.fillStyle = '#475569';
      ctx.fillRect(8, 19, 28, 4);
      ctx.fillStyle = '#D4A349';
      ctx.fillRect(10, 25, 4, 3);
      ctx.fillRect(20, 25, 4, 3);
      ctx.fillRect(30, 25, 4, 3);
      // Lecho de carbones / fuego escalonado
      ctx.fillStyle = lit ? '#ea580c' : '#0f172a';
      ctx.fillRect(10, 15, 24, 5);
      if (lit) {
        ctx.fillStyle = '#f97316';
        ctx.fillRect(12, 9, 20, 9);
        ctx.fillStyle = '#fde047';
        ctx.fillRect(16, 5, 12, 10);
        ctx.fillStyle = '#fef9c3';
        ctx.fillRect(20, 3, 4, 6);
      }
    });
  }

  /**
   * Tótem silvestre anclable con Raíces (`48x64`).
   * @param {boolean} [anchored=false]
   * @returns {HTMLCanvasElement}
   */
  static getRootTotemSprite(anchored = false) {
    return CelSpriteAtlas.getOrBake(`prop_root_totem_${anchored ? 'on' : 'off'}`, 48, 64, (ctx) => {
      // Pedestal de roca musgosa facetado + pilar tallado
      CelSpriteAtlas._inkRoundRect(ctx, 7, 46, 34, 12, 3, '#334155', INK, 1.5);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(9, 47, 26, 4);
      CelSpriteAtlas._inkRoundRect(ctx, 13, 12, 22, 38, 3, '#475569', INK, 1.5);
      // Corona escalonada e iluminación en faceta izquierda
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(15, 14, 16, 4);
      ctx.fillRect(15, 18, 5, 28);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(29, 16, 4, 30);
      // Runa silvestre grabada en forma de brote
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(20, 20, 8, 22);
      ctx.fillStyle = anchored ? '#4ade80' : '#64748b';
      ctx.fillRect(22, 22, 4, 18);
      ctx.fillRect(18, 26, 12, 4);
      if (anchored) {
        // Raíces vivas envolviendo la base
        CelSpriteAtlas._inkRoundRect(ctx, 6, 44, 12, 8, 2, '#15803d', INK, 1);
        CelSpriteAtlas._inkRoundRect(ctx, 30, 44, 12, 8, 2, '#15803d', INK, 1);
        ctx.fillStyle = '#86efac';
        ctx.fillRect(8, 45, 7, 3);
        ctx.fillRect(32, 45, 7, 3);
        ctx.fillRect(21, 18, 6, 3);
      }
    });
  }

  /**
   * Barrera de Basalto Cinético destructible solo con Embestida o Éter (`64x60`).
   * @param {boolean} [isHit=false]
   * @returns {HTMLCanvasElement}
   */
  static getKineticBarrierSprite(isHit = false) {
    return CelSpriteAtlas.getOrBake(`prop_kinetic_barrier_${isHit ? 'hit' : 'idle'}`, 64, 60, (ctx) => {
      const stone = isHit ? '#bae6fd' : '#334155';
      const stoneDark = isHit ? '#7dd3fc' : '#1e293b';
      const stoneHi = isHit ? '#ffffff' : '#64748b';
      const rune = isHit ? '#facc15' : '#38bdf8';
      // Tres bloques hexagonales de basalto trabados en 3/4
      CelSpriteAtlas._inkRoundRect(ctx, 4, 22, 20, 32, 3, stoneDark, INK, 1.5);
      CelSpriteAtlas._inkRoundRect(ctx, 40, 22, 20, 32, 3, stoneDark, INK, 1.5);
      CelSpriteAtlas._inkRoundRect(ctx, 14, 10, 36, 44, 4, stone, INK, 1.5);
      ctx.fillStyle = stoneHi;
      ctx.fillRect(16, 12, 30, 6);
      ctx.fillRect(6, 24, 12, 4);
      ctx.fillRect(42, 24, 12, 4);
      // Grietas rúnicas cinéticas iluminadas
      ctx.fillStyle = rune;
      ctx.fillRect(29, 17, 6, 28);
      ctx.fillRect(20, 28, 24, 5);
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(31, 20, 2, 20);
    });
  }

  /**
   * Pilar de Impacto Cinético activable con Embestida (`48x68`).
   * @param {boolean} [activated=false]
   * @returns {HTMLCanvasElement}
   */
  static getKineticPillarSprite(activated = false) {
    return CelSpriteAtlas.getOrBake(`prop_kinetic_pillar_${activated ? 'on' : 'off'}`, 48, 68, (ctx) => {
      CelSpriteAtlas._inkRoundRect(ctx, 7, 50, 34, 12, 2, '#334155', INK, 1.5);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(9, 51, 26, 3);
      CelSpriteAtlas._inkRoundRect(ctx, 12, 12, 24, 42, 3, '#475569', INK, 1.5);
      // Bandas metálicas de amortiguación + faceta iluminada
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(14, 14, 18, 4);
      ctx.fillRect(14, 18, 4, 32);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(12, 24, 24, 3);
      ctx.fillRect(12, 40, 24, 3);
      // Núcleo cinético central tipo diana de impacto
      CelSpriteAtlas._inkRoundRect(ctx, 17, 27, 14, 12, 2, '#0f172a', INK, 1);
      ctx.fillStyle = activated ? '#38bdf8' : '#475569';
      ctx.fillRect(19, 29, 10, 8);
      ctx.fillStyle = activated ? '#e0f2fe' : '#94a3b8';
      ctx.fillRect(22, 31, 4, 4);
    });
  }

  /**
   * Pilón Voltaico sincronizable con Éter Magnético (`48x76`).
   * @param {boolean} [activated=false]
   * @returns {HTMLCanvasElement}
   */
  static getEtherPylonSprite(activated = false) {
    return CelSpriteAtlas.getOrBake(`prop_ether_pylon_${activated ? 'on' : 'off'}`, 48, 76, (ctx) => {
      CelSpriteAtlas._inkRoundRect(ctx, 8, 58, 32, 12, 2, '#1e1b4b', INK, 1.5);
      ctx.fillStyle = '#4338ca';
      ctx.fillRect(10, 59, 24, 3);
      // Fuste prismático con bobinas de bronce/amatista
      CelSpriteAtlas._inkRoundRect(ctx, 15, 22, 18, 40, 3, '#312e81', INK, 1.5);
      ctx.fillStyle = '#6366f1';
      ctx.fillRect(17, 24, 5, 34);
      ctx.fillStyle = '#D4A349';
      ctx.fillRect(13, 30, 22, 3);
      ctx.fillRect(13, 44, 22, 3);
      // Cristal flotante en la cúspide
      const crystalCol = activated ? '#c084fc' : '#475569';
      CelSpriteAtlas._inkRoundRect(ctx, 18, 6, 12, 16, 3, crystalCol, INK, 1.5);
      ctx.fillStyle = activated ? '#f5d0fe' : '#94a3b8';
      ctx.fillRect(21, 9, 5, 8);
      ctx.fillStyle = activated ? '#38bdf8' : '#1e293b';
      ctx.fillRect(21, 34, 6, 9);
    });
  }

  /**
   * Compuerta Rúnica sellada por enlaces lógicos (`72x68`).
   * @param {string} [color='#38bdf8']
   * @returns {HTMLCanvasElement}
   */
  static getRunicGateSprite(color = '#38bdf8') {
    return CelSpriteAtlas.getOrBake(`prop_runic_gate_${color}`, 72, 68, (ctx) => {
      // Pilares de piedra con capiteles y basas
      CelSpriteAtlas._inkRoundRect(ctx, 4, 8, 16, 54, 2, '#334155', INK, 1.5);
      CelSpriteAtlas._inkRoundRect(ctx, 52, 8, 16, 54, 2, '#334155', INK, 1.5);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(6, 10, 10, 5);
      ctx.fillRect(54, 10, 10, 5);
      ctx.fillRect(6, 15, 4, 42);
      ctx.fillRect(54, 15, 4, 42);
      // Dintel superior + reja de barrera arcana
      CelSpriteAtlas._inkRoundRect(ctx, 16, 12, 40, 10, 2, '#475569', INK, 1.5);
      CelSpriteAtlas._inkRoundRect(ctx, 18, 20, 36, 38, 2, '#1e1b4b', INK, 1.5);
      ctx.fillStyle = color;
      ctx.fillRect(22, 26, 28, 3);
      ctx.fillRect(22, 38, 28, 3);
      ctx.fillRect(22, 49, 28, 3);
      ctx.fillRect(34, 22, 4, 34);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(35, 36, 2, 6);
    });
  }

  /**
   * Relicario de Arma o Escudo (`56x68`).
   * @param {boolean} [isConsumed=false]
   * @param {string} [accentColor='#facc15']
   * @returns {HTMLCanvasElement}
   */
  static getWeaponShrineSprite(isConsumed = false, accentColor = '#facc15') {
    return CelSpriteAtlas.getOrBake(`prop_weapon_shrine_${isConsumed ? 'empty' : 'full'}_${accentColor}`, 56, 68, (ctx) => {
      CelSpriteAtlas._inkRoundRect(ctx, 6, 46, 44, 15, 2, '#334155', INK, 1.5);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(8, 47, 36, 4);
      CelSpriteAtlas._inkRoundRect(ctx, 14, 29, 28, 19, 2, '#475569', INK, 1.5);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(16, 31, 24, 4);
      ctx.fillStyle = '#D4A349';
      ctx.fillRect(22, 37, 12, 4);
      if (!isConsumed) {
        ctx.fillStyle = INK;
        ctx.fillRect(25, 6, 6, 25);
        ctx.fillRect(19, 20, 18, 5);
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(26, 7, 4, 22);
        ctx.fillStyle = accentColor;
        ctx.fillRect(20, 21, 16, 3);
        ctx.fillRect(27, 4, 2, 4);
      }
    });
  }

  /**
   * Respiradero ambiental (`spore_pool` | `magma_geyser` | `storm_coil`) (`56x44`).
   * @param {string} [kind='magma_geyser']
   * @param {'idle'|'telegraph'|'active'} [phase='idle']
   * @returns {HTMLCanvasElement}
   */
  static getHazardVentSprite(kind = 'magma_geyser', phase = 'idle') {
    return CelSpriteAtlas.getOrBake(`prop_hazard_${kind}_${phase}`, 56, 44, (ctx) => {
      if (kind === 'spore_pool') {
        CelSpriteAtlas._inkEllipse(ctx, 28, 22, 23, 15, '#134e4a', INK, 1);
        CelSpriteAtlas._inkEllipse(ctx, 28, 22, 16, 10, '#2dd4bf', null, 0);
        ctx.fillStyle = '#a855f7';
        ctx.fillRect(19, 18, 4, 4);
        ctx.fillRect(33, 23, 5, 4);
      } else if (kind === 'storm_coil') {
        CelSpriteAtlas._inkEllipse(ctx, 28, 26, 20, 11, '#1e1b4b', INK, 1);
        const col = phase === 'active' ? '#f5d0fe' : (phase === 'telegraph' ? '#e879f9' : '#6366f1');
        CelSpriteAtlas._inkEllipse(ctx, 28, 20, 9, 9, col, INK, 1);
      } else {
        CelSpriteAtlas._inkEllipse(ctx, 28, 25, 22, 12, '#292524', INK, 1);
        const core = phase === 'active' ? '#fde047' : (phase === 'telegraph' ? '#fb923c' : '#9a3412');
        CelSpriteAtlas._inkEllipse(ctx, 28, 25, 13, 7, core, INK, 1);
      }
    });
  }

  /**
   * Obtiene o pre-hornea sprites Flyweight de proyectiles y conos compactos
   * para renderizado en lote (batching) sin asignaciones ni gradientes por frame.
   * @param {string} key - 'fire_orb'|'enemy_fire_orb'|'poison_orb'|'kinetic_bolt'|'reflected_gold'|'blade_wave'|'cone_patrol'|'cone_alert'
   * @returns {HTMLCanvasElement|null}
   */
  static getProjectileSprite(key) {
    if (typeof document === 'undefined') return null;
    if (key === 'blade_wave') {
      return CelSpriteAtlas.getOrBake('proj_blade_wave_v1', 48, 48, (ctx) => {
        ctx.translate(24, 24);
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.78)';
        ctx.lineWidth = 7;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(-6, 0, 20, -Math.PI * 0.42, Math.PI * 0.42);
        ctx.stroke();
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(-4, 0, 21, -Math.PI * 0.36, Math.PI * 0.36);
        ctx.stroke();
      }, true);
    }

    if (key === 'cone_patrol' || key === 'cone_alert') {
      const isAlert = key === 'cone_alert';
      return CelSpriteAtlas.getOrBake(`stealth_${key}_v1`, 128, 128, (ctx) => {
        const range = 112;
        const halfAng = Math.PI / 6;
        ctx.beginPath();
        ctx.moveTo(8, 64);
        ctx.arc(8, 64, range, -halfAng, halfAng);
        ctx.closePath();
        ctx.fillStyle = isAlert ? 'rgba(239, 68, 68, 0.14)' : 'rgba(250, 204, 21, 0.08)';
        ctx.strokeStyle = isAlert ? 'rgba(239, 68, 68, 0.38)' : 'rgba(250, 204, 21, 0.22)';
        ctx.fill();
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }, true);
    }

    const orbPalettes = {
      fire_orb: { size: 38, core: '#fffbeb', mid: '#f59e0b', edge: '#ea580c', fade: 'rgba(220, 38, 38, 0)', dot: 4.4 },
      enemy_fire_orb: { size: 28, core: '#fff7ed', mid: '#fb923c', edge: 'rgba(239, 68, 68, 0.75)', fade: 'rgba(239, 68, 68, 0)', dot: 3.5 },
      poison_orb: { size: 28, core: '#f0fdf4', mid: '#4ade80', edge: 'rgba(168, 85, 247, 0.72)', fade: 'rgba(168, 85, 247, 0)', dot: 3.5 },
      kinetic_bolt: { size: 28, core: '#ffffff', mid: '#38bdf8', edge: 'rgba(14, 165, 233, 0.72)', fade: 'rgba(14, 165, 233, 0)', dot: 3.6 },
      ether_orb: { size: 30, core: '#f5d0fe', mid: '#c084fc', edge: 'rgba(56, 189, 248, 0.76)', fade: 'rgba(56, 189, 248, 0)', dot: 3.8 },
      astral_orb: { size: 30, core: '#ffffff', mid: '#e879f9', edge: 'rgba(168, 85, 247, 0.80)', fade: 'rgba(168, 85, 247, 0)', dot: 4.0 },
      reflected_gold: { size: 32, core: '#ffffff', mid: '#facc15', edge: 'rgba(250, 204, 21, 0.75)', fade: 'rgba(250, 204, 21, 0)', dot: 5.5 }
    };
    const cfg = orbPalettes[key] || orbPalettes.fire_orb;

    return CelSpriteAtlas.getOrBake(`proj_${key}_v1`, cfg.size, cfg.size, (gctx, w) => {
      const half = w * 0.5;
      const grad = gctx.createRadialGradient(half, half, 2, half, half, half - 1);
      grad.addColorStop(0, cfg.core);
      grad.addColorStop(0.38, cfg.mid);
      grad.addColorStop(0.76, cfg.edge);
      grad.addColorStop(1, cfg.fade);
      gctx.fillStyle = grad;
      gctx.beginPath();
      gctx.arc(half, half, half - 1, 0, Math.PI * 2);
      gctx.fill();

      gctx.fillStyle = '#ffffff';
      gctx.beginPath();
      gctx.arc(half, half, cfg.dot, 0, Math.PI * 2);
      gctx.fill();
    }, true);
  }

  /**
   * Obtiene o carga asíncronamente una imagen externa o Data URL para objetos de ambiente personalizados.
   * Retorna la instancia `HTMLImageElement` inmediatamente si ya finalizó la carga, o `null` mientras carga o si falló.
   * @param {string} textureUrl - Ruta relativa/absoluta o Data URL de la textura personalizada
   * @param {Function|null} [onLoad=null] - Callback opcional invocado cuando la imagen termina de cargar
   * @returns {HTMLImageElement|null}
   */
  static getCustomTextureImage(textureUrl, onLoad = null) {
    if (!textureUrl || typeof textureUrl !== 'string' || typeof Image === 'undefined') {
      return null;
    }

    const existing = CelSpriteAtlas._customImageCache.get(textureUrl);
    if (existing) {
      if (existing.status === 'loaded') return existing.img;
      if (existing.status === 'loading' && typeof onLoad === 'function') {
        if (!existing.listeners.includes(onLoad)) {
          existing.listeners.push(onLoad);
        }
      }
      return null;
    }

    const img = new Image();
    const entry = {
      status: 'loading',
      img,
      listeners: typeof onLoad === 'function' ? [onLoad] : []
    };
    CelSpriteAtlas._customImageCache.set(textureUrl, entry);

    img.onload = () => {
      entry.status = 'loaded';
      for (let i = 0; i < entry.listeners.length; i++) {
        try {
          entry.listeners[i](img);
        } catch (_e) {
          // Ignorar errores en listeners de UI desacoplados
        }
      }
      entry.listeners.length = 0;
    };

    img.onerror = () => {
      entry.status = 'error';
      entry.listeners.length = 0;
    };

    img.src = textureUrl;
    if (img.complete && img.naturalWidth > 0) {
      entry.status = 'loaded';
      entry.listeners.length = 0;
      return img;
    }

    return null;
  }

  /**
   * Genera un sprite pedestal/prototipo pixel-art reutilizable para objetos de ambiente
   * personalizados que aún no tienen textura asignada o cuya textura está cargando.
   * @param {number} [width=64] - Ancho del lienzo en píxeles
   * @param {number} [height=64] - Alto del lienzo en píxeles
   * @param {string} [tintColor='#a855f7'] - Color guía para bordes y runa central
   * @returns {HTMLCanvasElement}
   */
  static getCustomPropPlaceholderSprite(width = 64, height = 64, tintColor = '#a855f7') {
    const w = Math.max(16, Math.min(384, Math.round(width) || 64));
    const h = Math.max(16, Math.min(384, Math.round(height) || 64));
    const color = tintColor || '#a855f7';
    return CelSpriteAtlas.getOrBake(`custom_prop_placeholder_${w}_${h}_${color}`, w, h, (ctx) => {
      // Marco exterior pixel-art con bisel superior y fondo pizarra
      CelSpriteAtlas._inkRoundRect(ctx, 2, 2, w - 4, h - 4, 4, '#1e293b', INK, 1);
      ctx.fillStyle = '#334155';
      ctx.fillRect(4, 4, Math.max(4, w - 8), Math.max(2, Math.floor((h - 8) * 0.3)));

      // Esquinas biseladas en color guía
      const corner = Math.max(3, Math.min(7, Math.floor(Math.min(w, h) * 0.14)));
      ctx.fillStyle = color;
      ctx.fillRect(3, 3, corner, 2);
      ctx.fillRect(3, 3, 2, corner);
      ctx.fillRect(w - 3 - corner, 3, corner, 2);
      ctx.fillRect(w - 5, 3, 2, corner);
      ctx.fillRect(3, h - 5, corner, 2);
      ctx.fillRect(3, h - 3 - corner, 2, corner);
      ctx.fillRect(w - 3 - corner, h - 5, corner, 2);
      ctx.fillRect(w - 5, h - 3 - corner, 2, corner);

      // Emblema rúnico central
      const cx = Math.floor(w * 0.5);
      const cy = Math.floor(h * 0.5);
      const r = Math.max(4, Math.min(14, Math.floor(Math.min(w, h) * 0.22)));
      CelSpriteAtlas._inkEllipse(ctx, cx, cy, r, r, '#0f172a', color, 1);
      CelSpriteAtlas._drawSparkle(ctx, cx, cy, Math.max(2, Math.floor(r * 0.55)), color);
    });
  }

  /**
   * Obtiene o hornea el pedestal de piedra base para los Núcleos Elementales (56x68 px).
   * @param {number} [width=56]
   * @param {number} [height=68]
   * @returns {HTMLCanvasElement}
   */
  static getRelicPedestalSprite(width = 56, height = 68) {
    return CelSpriteAtlas.getOrBake('prop_relic_pedestal_v2', width, height, (sctx) => {
      CelSpriteAtlas._inkRoundRect(sctx, 8, 48, 40, 13, 2, '#475569', '#050811', 1);
      CelSpriteAtlas._inkRoundRect(sctx, 14, 32, 28, 18, 2, '#64748b', '#050811', 1);
      sctx.fillStyle = '#94a3b8';
      sctx.fillRect(16, 33, 24, 3);
      sctx.fillRect(10, 49, 36, 2);
      sctx.fillStyle = '#334155';
      sctx.fillRect(16, 45, 24, 3);
      sctx.fillStyle = '#facc15';
      sctx.fillRect(26, 38, 4, 5);
    });
  }

  /**
   * Obtiene o hornea el Orbe Elemental flotante centrado sobre el pedestal (24x24 px).
   * @param {'fire'|'roots'|'kin'|'ether'} [orbTag='fire']
   * @returns {HTMLCanvasElement}
   */
  static getRelicOrbSprite(orbTag = 'fire') {
    const tag = (orbTag === 'roots' || orbTag === 'kin' || orbTag === 'ether') ? orbTag : 'fire';
    const orbMain = tag === 'roots' ? '#22c55e' : tag === 'kin' ? '#06b6d4' : tag === 'ether' ? '#a855f7' : '#f97316';
    const orbHi = tag === 'roots' ? '#86efac' : tag === 'kin' ? '#67e8f9' : tag === 'ether' ? '#e879f9' : '#fb923c';
    return CelSpriteAtlas.getOrBake(`prop_relic_orb_${tag}_v2_centered`, 24, 24, (octx) => {
      CelSpriteAtlas._inkEllipse(octx, 12, 12, 9, 9, orbMain, '#050811', 1);
      octx.fillStyle = orbHi;
      octx.fillRect(8, 8, 8, 8);
      octx.fillStyle = '#fef08a';
      octx.fillRect(10, 10, 4, 4);
      octx.fillStyle = '#ffffff';
      octx.fillRect(11, 10, 2, 2);
    });
  }

  /**
   * Obtiene o hornea la estela del Altar del Santuario cubierto de musgo y runas (76x102 px).
   * @param {number} [width=76]
   * @param {number} [height=102]
   * @returns {HTMLCanvasElement}
   */
  static getSanctuaryAltarSprite(width = 76, height = 102) {
    return CelSpriteAtlas.getOrBake('prop_sanctuary_altar_v2', width, height, (sctx) => {
      CelSpriteAtlas._inkEllipse(sctx, 38, 86, 30, 9, '#475569', '#050811', 1);
      sctx.fillStyle = '#64748b';
      sctx.fillRect(14, 81, 48, 3);

      CelSpriteAtlas._inkRoundRect(sctx, 22, 16, 32, 69, 6, '#64748b', '#050811', 1);
      sctx.fillStyle = '#475569';
      sctx.fillRect(45, 24, 7, 58);
      sctx.fillStyle = '#94a3b8';
      sctx.fillRect(25, 22, 4, 56);

      CelSpriteAtlas._inkEllipse(sctx, 38, 22, 15, 11, '#1d5c38', '#050811', 1);
      sctx.fillStyle = '#6ebd30';
      sctx.fillRect(27, 15, 22, 7);
      sctx.fillStyle = '#b6e345';
      sctx.fillRect(30, 14, 14, 3);
      sctx.fillStyle = '#1d5c38';
      sctx.fillRect(25, 31, 3, 6);
      sctx.fillRect(47, 30, 3, 8);
    });
  }

  /**
   * Obtiene o hornea el pilar de obsidiana de la Estela/Tótem de Hordas (56x78 px).
   * @param {number} [width=56]
   * @param {number} [height=78]
   * @returns {HTMLCanvasElement}
   */
  static getHordeTotemSprite(width = 56, height = 78) {
    return CelSpriteAtlas.getOrBake('prop_horde_totem_v2', width, height, (sctx) => {
      sctx.fillStyle = '#1e293b';
      sctx.fillRect(15, 18, 26, 48);
      sctx.fillRect(19, 13, 18, 6);
      sctx.fillRect(23, 8, 10, 6);
      sctx.fillStyle = '#334155';
      sctx.fillRect(17, 19, 6, 44);
      sctx.fillStyle = '#b45309';
      sctx.fillRect(15, 58, 26, 4);
      sctx.fillStyle = '#facc15';
      sctx.fillRect(17, 59, 22, 1);
    });
  }

  /**
   * Pre-hornea o recupera de caché una insignia contextual (`[E] HABLAR`, `[E] FORJAR`, etc.)
   * para dibujarla con un único `ctx.drawImage()` sin `roundRect`/`fillText` en caliente.
   * @param {string} label
   * @param {string} [borderColor='#facc15']
   * @param {string} [textColor='#fef08a']
   * @returns {HTMLCanvasElement|null}
   */
  static getBadgeSprite(label, borderColor = '#facc15', textColor = '#fef08a') {
    if (typeof document === 'undefined' || !label) return null;
    const key = `badge_v1_${label}_${borderColor}_${textColor}`;
    const cached = CelSpriteAtlas._cache.get(key);
    if (cached) {
      cached._lastUse = ++CelSpriteAtlas._useClock;
      return cached;
    }

    if (!CelSpriteAtlas._badgeMeasureCtx) {
      const mCanvas = document.createElement('canvas');
      mCanvas.width = 4;
      mCanvas.height = 4;
      CelSpriteAtlas._badgeMeasureCtx = mCanvas.getContext('2d');
    }
    const mCtx = CelSpriteAtlas._badgeMeasureCtx;
    let textW = label.length * 6;
    if (mCtx) {
      mCtx.font = '800 9px Outfit, sans-serif';
      textW = mCtx.measureText(label).width;
    }
    const w = Math.max(48, Math.ceil(textW + 14));
    const h = 18;
    const canvasW = w + 2;

    return CelSpriteAtlas.getOrBake(key, canvasW, h, (sctx) => {
      sctx.font = '800 9px Outfit, sans-serif';
      sctx.fillStyle = 'rgba(11, 16, 29, 0.92)';
      sctx.strokeStyle = borderColor;
      sctx.lineWidth = 1.5;
      sctx.beginPath();
      if (typeof sctx.roundRect === 'function') {
        sctx.roundRect(1, 1, w, 16, 5);
      } else {
        sctx.rect(1, 1, w, 16);
      }
      sctx.fill();
      sctx.stroke();

      sctx.fillStyle = textColor;
      sctx.textAlign = 'center';
      sctx.textBaseline = 'middle';
      sctx.fillText(label, canvasW * 0.5, 9.5);
    }, true);
  }

  /**
   * Tira SpriteSheet única (192x48 = 4 fotogramas de 48x48) para la Fogata del Tiempo.
   * Sombreado de 4 tonos con brillo cálido interno en las piedras y lenguas de fuego orgánicas.
   * @returns {HTMLCanvasElement|null}
   */
  static getCampfireStrip() {
    if (typeof document === 'undefined') return null;
    return CelSpriteAtlas.getOrBake('campfire_strip_v2', 192, 48, (ctx) => {
      const stones = [[7, 29], [15, 34], [25, 34], [33, 29], [31, 21], [9, 21]];
      const tips = [
        [21, 8, 6, 15, 22, 6, 2, 3],
        [20, 9, 8, 14, 24, 7, 2, 3],
        [22, 7, 6, 16, 20, 9, 2, 3],
        [21, 9, 7, 14, 23, 6, 3, 3]
      ];
      for (let f = 0; f < 4; f++) {
        const ox = f * 48;
        // Sombra suave elíptica pixelada
        ctx.fillStyle = 'rgba(13, 19, 28, 0.42)';
        ctx.fillRect(ox + 6, 33, 36, 9);
        ctx.fillRect(ox + 10, 31, 28, 13);
        // Cama de ceniza oscura y rescoldos
        ctx.fillStyle = '#192330';
        ctx.fillRect(ox + 13, 24, 22, 11);
        ctx.fillStyle = '#7C2D12';
        ctx.fillRect(ox + 16, 26, 16, 7);
        // Anillo de piedras con rebote cálido hacia el fuego
        for (let s = 0; s < stones.length; s++) {
          const sx = ox + stones[s][0];
          const sy = stones[s][1];
          ctx.fillStyle = INK;
          ctx.fillRect(sx, sy, 8, 7);
          ctx.fillStyle = '#334155';
          ctx.fillRect(sx + 1, sy + 1, 6, 5);
          ctx.fillStyle = '#64748B';
          ctx.fillRect(sx + 1, sy + 1, 4, 2);
          // Rebote cálido del fuego en el borde interno de la piedra
          ctx.fillStyle = '#B45309';
          ctx.fillRect(sx + (s < 3 ? 2 : 1), sy + (s === 1 || s === 2 ? 1 : 4), 4, 1);
        }
        // Troncos cruzados de roble con veta
        ctx.fillStyle = INK;
        ctx.fillRect(ox + 12, 25, 24, 6);
        ctx.fillRect(ox + 15, 22, 18, 8);
        ctx.fillStyle = '#633D20';
        ctx.fillRect(ox + 13, 26, 22, 4);
        ctx.fillStyle = '#8A5A32';
        ctx.fillRect(ox + 15, 26, 16, 2);
        // Rescoldos vivos sobre el tronco
        ctx.fillStyle = (f & 1) === 0 ? '#E06D3B' : '#EA580C';
        ctx.fillRect(ox + 18, 25, 12, 3);
        ctx.fillStyle = '#D4A349';
        ctx.fillRect(ox + 20, 26, 8, 2);
        // Llama orgánica de 4 tonos (rojo brasa -> naranja -> oro mate -> núcleo crema)
        const [fx, fy, fw, fh, lx, ly, lw, lh] = tips[f];
        ctx.fillStyle = '#C2410C';
        ctx.fillRect(ox + 17, 16, 14, 10);
        ctx.fillRect(ox + fx - 1, fy + 2, fw + 2, fh - 2);
        ctx.fillStyle = '#F97316';
        ctx.fillRect(ox + 18, 14, 12, 11);
        ctx.fillRect(ox + fx, fy, fw, fh);
        ctx.fillRect(ox + lx, ly, lw, lh);
        ctx.fillStyle = '#D4A349';
        ctx.fillRect(ox + 20, 13 + (f & 1), 8, 11);
        ctx.fillStyle = '#FFF7E0';
        ctx.fillRect(ox + 22, 17 + ((f + 1) & 1), 4, 7);
      }
    }, true);
  }

  /**
   * Horneado limpio Cel-Shaded de la Fogata del Tiempo (`campfire_clock`, 48x48).
   * @param {boolean} [lit=true]
   * @returns {HTMLCanvasElement|null}
   */
  static getCampfireSprite(lit = true) {
    if (typeof document === 'undefined') return null;
    const key = `campfire_clock_v1_${lit ? 'lit' : 'dim'}`;
    return CelSpriteAtlas.getOrBake(key, 48, 48, (ctx) => {
      // Sombra base
      ctx.fillStyle = 'rgba(13, 19, 28, 0.36)';
      ctx.fillRect(6, 30, 36, 12);
      // Anillo de piedras
      const stones = [[8, 28], [16, 33], [26, 33], [34, 28], [32, 20], [10, 20]];
      for (const [sx, sy] of stones) {
        ctx.fillStyle = INK;
        ctx.fillRect(sx, sy, 8, 7);
        ctx.fillStyle = '#475569';
        ctx.fillRect(sx + 1, sy + 1, 6, 4);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(sx + 1, sy + 1, 4, 2);
      }
      // Troncos cruzados
      ctx.fillStyle = INK;
      ctx.fillRect(14, 23, 20, 6);
      ctx.fillStyle = '#78350f';
      ctx.fillRect(15, 24, 18, 4);
      ctx.fillStyle = '#92400e';
      ctx.fillRect(17, 24, 14, 2);
      // Brasas y llama estilizada
      if (lit) {
        ctx.fillStyle = '#c2410c';
        ctx.fillRect(18, 16, 12, 10);
        ctx.fillStyle = '#f97316';
        ctx.fillRect(19, 13, 10, 12);
        ctx.fillStyle = '#D4A349';
        ctx.fillRect(21, 10, 6, 13);
        ctx.fillStyle = '#fef3c7';
        ctx.fillRect(22, 16, 4, 7);
      } else {
        ctx.fillStyle = '#334155';
        ctx.fillRect(20, 22, 8, 4);
      }
    }, true);
  }

  /**
   * Horneado limpio Cel-Shaded del Sello Solar (`solar_seal`, 48x56).
   * @param {boolean} [activated=false]
   * @param {string} [accent='#D4A349']
   * @returns {HTMLCanvasElement|null}
   */
  static getSolarSealSprite(activated = false, accent = '#D4A349') {
    if (typeof document === 'undefined') return null;
    const key = `solar_seal_v1_${activated ? 'on' : 'off'}_${accent}`;
    return CelSpriteAtlas.getOrBake(key, 48, 56, (ctx) => {
      ctx.fillStyle = 'rgba(13, 19, 28, 0.34)';
      ctx.fillRect(6, 44, 36, 8);
      // Pedestal pizarra
      ctx.fillStyle = INK;
      ctx.fillRect(8, 36, 32, 14);
      ctx.fillStyle = '#192330';
      ctx.fillRect(9, 37, 30, 12);
      ctx.fillStyle = '#2F4054';
      ctx.fillRect(10, 37, 28, 4);
      // Disco rúnico solar
      ctx.fillStyle = INK;
      ctx.fillRect(10, 8, 28, 30);
      ctx.fillStyle = activated ? '#2F4054' : '#1e293b';
      ctx.fillRect(12, 10, 24, 26);
      ctx.fillStyle = activated ? accent : '#475569';
      ctx.fillRect(18, 14, 12, 18);
      ctx.fillStyle = activated ? '#fef3c7' : '#64748b';
      ctx.fillRect(21, 18, 6, 10);
      // Rayos geométricos cardinales
      ctx.fillStyle = activated ? accent : '#334155';
      ctx.fillRect(22, 4, 4, 5);
      ctx.fillRect(22, 37, 4, 4);
      ctx.fillRect(6, 21, 5, 4);
      ctx.fillRect(37, 21, 5, 4);
    }, true);
  }

  /**
   * Horneado limpio Cel-Shaded del Mural Antiguo (`ancient_mural`, 56x56).
   * @param {boolean} [examined=false]
   * @param {string} [accent='#D4A349']
   * @returns {HTMLCanvasElement|null}
   */
  static getAncientMuralSprite(examined = false, accent = '#D4A349') {
    if (typeof document === 'undefined') return null;
    const key = `ancient_mural_v1_${examined ? 'read' : 'new'}_${accent}`;
    return CelSpriteAtlas.getOrBake(key, 56, 56, (ctx) => {
      ctx.fillStyle = 'rgba(13, 19, 28, 0.36)';
      ctx.fillRect(4, 46, 48, 8);
      // Estela de piedra tallada
      ctx.fillStyle = INK;
      ctx.fillRect(6, 6, 44, 44);
      ctx.fillStyle = '#192330';
      ctx.fillRect(8, 8, 40, 40);
      ctx.fillStyle = '#2F4054';
      ctx.fillRect(10, 10, 36, 36);
      // Marco interior y relieve geométrico
      ctx.fillStyle = '#0D131C';
      ctx.fillRect(14, 14, 28, 28);
      ctx.fillStyle = examined ? accent : '#64748b';
      ctx.fillRect(26, 16, 4, 24);
      ctx.fillRect(16, 26, 24, 4);
      ctx.fillRect(22, 22, 12, 12);
      ctx.fillStyle = examined ? '#fef3c7' : '#94a3b8';
      ctx.fillRect(25, 25, 6, 6);
      // Base musgosa
      ctx.fillStyle = '#334155';
      ctx.fillRect(6, 44, 44, 6);
    }, true);
  }

  /**
   * Horneado limpio Cel-Shaded del Poste Indicador (`signpost`, 40x52).
   * @returns {HTMLCanvasElement|null}
   */
  static getSignpostSprite() {
    if (typeof document === 'undefined') return null;
    return CelSpriteAtlas.getOrBake('signpost_v1', 40, 52, (ctx) => {
      ctx.fillStyle = 'rgba(13, 19, 28, 0.34)';
      ctx.fillRect(10, 44, 20, 6);
      ctx.fillStyle = INK;
      ctx.fillRect(16, 10, 8, 38);
      ctx.fillStyle = '#6B4423';
      ctx.fillRect(17, 11, 6, 36);
      ctx.fillStyle = '#8A5A32';
      ctx.fillRect(18, 12, 3, 34);
      // Tabla derecha
      ctx.fillStyle = INK;
      ctx.fillRect(12, 13, 24, 10);
      ctx.fillStyle = '#9A6B41';
      ctx.fillRect(13, 14, 20, 8);
      ctx.fillStyle = '#C8A25A';
      ctx.fillRect(29, 17, 3, 2);
      // Tabla izquierda
      ctx.fillStyle = INK;
      ctx.fillRect(4, 25, 24, 10);
      ctx.fillStyle = '#825733';
      ctx.fillRect(6, 26, 21, 8);
      ctx.fillStyle = '#E6D3A3';
      ctx.fillRect(8, 29, 3, 2);
    }, true);
  }

  /**
   * Horneado limpio del mástil para Estandarte ondeante (`banner_pole`, 36x76).
   * @returns {HTMLCanvasElement|null}
   */
  static getBannerPoleSprite() {
    if (typeof document === 'undefined') return null;
    return CelSpriteAtlas.getOrBake('banner_pole_v1', 36, 76, (ctx) => {
      ctx.fillStyle = 'rgba(13, 19, 28, 0.34)';
      ctx.fillRect(8, 66, 20, 6);
      ctx.fillStyle = INK;
      ctx.fillRect(12, 6, 6, 66);
      ctx.fillStyle = '#475569';
      ctx.fillRect(13, 7, 4, 64);
      ctx.fillStyle = '#C8A25A';
      ctx.fillRect(11, 4, 8, 5);
    }, true);
  }

  /**
   * Horneado limpio del Farol de Piedra (`stone_lantern`, 36x64).
   * @param {boolean} [lit=false]
   * @returns {HTMLCanvasElement|null}
   */
  static getStoneLanternSprite(lit = false) {
    if (typeof document === 'undefined') return null;
    const key = `stone_lantern_v1_${lit ? 'lit' : 'off'}`;
    return CelSpriteAtlas.getOrBake(key, 36, 64, (ctx) => {
      ctx.fillStyle = 'rgba(13, 19, 28, 0.32)';
      ctx.fillRect(8, 54, 20, 6);
      ctx.fillStyle = INK;
      ctx.fillRect(10, 48, 16, 10);
      ctx.fillRect(14, 26, 8, 24);
      ctx.fillRect(8, 12, 20, 16);
      ctx.fillRect(6, 6, 24, 8);
      ctx.fillStyle = '#475569';
      ctx.fillRect(11, 49, 14, 8);
      ctx.fillRect(15, 27, 6, 22);
      ctx.fillStyle = '#64748B';
      ctx.fillRect(7, 7, 22, 6);
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(10, 14, 16, 12);
      ctx.fillStyle = lit ? '#E6D3A3' : '#334155';
      ctx.fillRect(13, 16, 10, 8);
      if (lit) {
        ctx.fillStyle = '#C8A25A';
        ctx.fillRect(15, 18, 6, 4);
      }
    }, true);
  }

  /**
   * Horneado limpio de la Fuente de Agua (`water_fountain`, 64x64).
   * @returns {HTMLCanvasElement|null}
   */
  static getWaterFountainSprite() {
    if (typeof document === 'undefined') return null;
    return CelSpriteAtlas.getOrBake('water_fountain_v1', 64, 64, (ctx) => {
      ctx.fillStyle = 'rgba(13, 19, 28, 0.34)';
      ctx.fillRect(4, 48, 56, 12);
      ctx.fillStyle = INK;
      ctx.fillRect(4, 18, 56, 36);
      ctx.fillStyle = '#475569';
      ctx.fillRect(6, 20, 52, 32);
      ctx.fillStyle = '#64748B';
      ctx.fillRect(8, 20, 48, 6);
      // Agua base
      ctx.fillStyle = '#1D5E78';
      ctx.fillRect(10, 26, 44, 20);
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(14, 28, 36, 14);
      // Columna central
      ctx.fillStyle = INK;
      ctx.fillRect(25, 10, 14, 26);
      ctx.fillStyle = '#64748B';
      ctx.fillRect(27, 12, 10, 22);
      ctx.fillStyle = '#94A3B8';
      ctx.fillRect(28, 12, 4, 20);
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(26, 8, 12, 4);
    }, true);
  }

  /**
   * Tira SpriteSheet única de 5 fotogramas (240x48 = 5 frames de 48x48) del Cofre del Tesoro.
   * Kit de Carpintería de 4 tonos + bandas y remaches en latón antiguo `#C8A25A` (cero amarillo neón):
   * - F0: Cerrado con tapa abovedada y cerradura brillante.
   * - F1: Anticipación (compresión 1px) + salto del pestillo con destello.
   * - F2: Tapa levantándose a 45° revelando interior y haz dorado cálido.
   * - F3: Overshoot a 105° con chispas finas saliendo del interior forrado.
   * - F4: Reposo abierto a 90° persistente.
   * @returns {HTMLCanvasElement|null}
   */
  static getTreasureChestStrip() {
    if (typeof document === 'undefined') return null;
    return CelSpriteAtlas.getOrBake('treasure_chest_strip_v2', 240, 48, (ctx) => {
      const drawBaseBox = (ox, oy) => {
        // Sombra proyectada en el suelo
        ctx.fillStyle = 'rgba(13, 19, 28, 0.40)';
        ctx.fillRect(ox + 5, 39, 38, 6);
        ctx.fillRect(ox + 8, 37, 32, 9);
        // Contorno principal del cajón inferior
        ctx.fillStyle = INK;
        ctx.fillRect(ox + 7, oy + 23, 34, 18);
        // Madera de 4 tonos con tablas horizontales
        ctx.fillStyle = '#633D20';
        ctx.fillRect(ox + 9, oy + 25, 30, 14);
        ctx.fillStyle = '#8A5A32';
        ctx.fillRect(ox + 9, oy + 25, 28, 4);
        ctx.fillRect(ox + 9, oy + 31, 28, 3);
        ctx.fillStyle = '#3B2313';
        ctx.fillRect(ox + 9, oy + 29, 30, 1);
        ctx.fillRect(ox + 9, oy + 35, 30, 1);
        ctx.fillRect(ox + 9, oy + 37, 30, 2);
        // Bandas metálicas de latón envejecido + remaches
        for (const bx of [12, 32]) {
          ctx.fillStyle = '#7C5A24';
          ctx.fillRect(ox + bx, oy + 25, 4, 14);
          ctx.fillStyle = '#C8A25A';
          ctx.fillRect(ox + bx, oy + 25, 3, 13);
          ctx.fillStyle = '#E6D3A3';
          ctx.fillRect(ox + bx + 1, oy + 27, 1, 2);
          ctx.fillRect(ox + bx + 1, oy + 35, 1, 2);
        }
      };

      // Frame 0: Cerrado abovedado
      {
        const ox = 0;
        drawBaseBox(ox, 0);
        ctx.fillStyle = INK;
        ctx.fillRect(ox + 8, 13, 32, 12);
        ctx.fillRect(ox + 10, 11, 28, 3);
        ctx.fillStyle = '#8A5A32';
        ctx.fillRect(ox + 10, 14, 28, 9);
        ctx.fillStyle = '#B07D4F';
        ctx.fillRect(ox + 11, 13, 26, 4);
        ctx.fillStyle = '#633D20';
        ctx.fillRect(ox + 10, 20, 28, 3);
        for (const bx of [12, 32]) {
          ctx.fillStyle = '#C8A25A';
          ctx.fillRect(ox + bx, 13, 3, 10);
          ctx.fillStyle = '#E6D3A3';
          ctx.fillRect(ox + bx, 13, 2, 3);
        }
        // Cerradura frontal de latón
        ctx.fillStyle = INK;
        ctx.fillRect(ox + 20, 20, 8, 9);
        ctx.fillStyle = '#C8A25A';
        ctx.fillRect(ox + 21, 21, 6, 7);
        ctx.fillStyle = '#E6D3A3';
        ctx.fillRect(ox + 22, 22, 3, 2);
        ctx.fillStyle = INK;
        ctx.fillRect(ox + 23, 24, 2, 3);
      }

      // Frame 1: Compresión 1px + pestillo saltando
      {
        const ox = 48;
        drawBaseBox(ox, 1);
        ctx.fillStyle = INK;
        ctx.fillRect(ox + 7, 14, 34, 12);
        ctx.fillRect(ox + 9, 12, 30, 3);
        ctx.fillStyle = '#8A5A32';
        ctx.fillRect(ox + 9, 15, 30, 9);
        ctx.fillStyle = '#B07D4F';
        ctx.fillRect(ox + 10, 14, 28, 4);
        for (const bx of [12, 32]) {
          ctx.fillStyle = '#C8A25A';
          ctx.fillRect(ox + bx, 14, 3, 10);
        }
        // Pestillo saltando hacia arriba con brillo
        ctx.fillStyle = INK;
        ctx.fillRect(ox + 20, 17, 8, 8);
        ctx.fillStyle = '#E6D3A3';
        ctx.fillRect(ox + 21, 18, 6, 6);
        ctx.fillStyle = '#FFF7E0';
        ctx.fillRect(ox + 23, 14, 2, 3);
        ctx.fillRect(ox + 18, 17, 2, 2);
        ctx.fillRect(ox + 28, 17, 2, 2);
      }

      // Frame 2: Tapa abriéndose a 45° + haz cálido saliendo
      {
        const ox = 96;
        drawBaseBox(ox, -1);
        // Interior oscuro con reborde
        ctx.fillStyle = INK;
        ctx.fillRect(ox + 8, 16, 32, 9);
        ctx.fillStyle = '#1E140E';
        ctx.fillRect(ox + 10, 18, 28, 6);
        // Tapa inclinada atrás
        ctx.fillStyle = INK;
        ctx.fillRect(ox + 8, 8, 32, 10);
        ctx.fillStyle = '#633D20';
        ctx.fillRect(ox + 10, 10, 28, 7);
        ctx.fillStyle = '#B07D4F';
        ctx.fillRect(ox + 11, 10, 26, 3);
        for (const bx of [12, 32]) {
          ctx.fillStyle = '#C8A25A';
          ctx.fillRect(ox + bx, 10, 3, 7);
        }
        // Haz cálido interior en oro mate
        ctx.fillStyle = '#D4A349';
        ctx.fillRect(ox + 14, 17, 20, 6);
        ctx.fillStyle = '#FFF7E0';
        ctx.fillRect(ox + 18, 15, 12, 7);
        ctx.fillRect(ox + 22, 11, 4, 4);
      }

      // Frame 3: Overshoot 105° + destello fino
      {
        const ox = 144;
        drawBaseBox(ox, -1);
        // Tapa rebatida arriba en overshoot
        ctx.fillStyle = INK;
        ctx.fillRect(ox + 7, 4, 34, 14);
        ctx.fillStyle = '#3B2313';
        ctx.fillRect(ox + 9, 6, 30, 11);
        ctx.fillStyle = '#8A5A32';
        ctx.fillRect(ox + 9, 6, 30, 3);
        for (const bx of [12, 32]) {
          ctx.fillStyle = '#C8A25A';
          ctx.fillRect(ox + bx, 6, 3, 11);
        }
        // Interior forrado iluminado
        ctx.fillStyle = INK;
        ctx.fillRect(ox + 8, 17, 32, 7);
        ctx.fillStyle = '#2B1B12';
        ctx.fillRect(ox + 10, 18, 28, 5);
        ctx.fillStyle = '#E6D3A3';
        ctx.fillRect(ox + 15, 19, 18, 3);
        // Chispas pixeladas discretas
        ctx.fillStyle = '#FFF7E0';
        ctx.fillRect(ox + 16, 11, 2, 2);
        ctx.fillRect(ox + 29, 9, 2, 2);
        ctx.fillRect(ox + 23, 3, 2, 3);
      }

      // Frame 4: Reposo abierto 90° persistente
      {
        const ox = 192;
        drawBaseBox(ox, 0);
        // Tapa apoyada verticalmente atrás
        ctx.fillStyle = INK;
        ctx.fillRect(ox + 8, 7, 32, 12);
        ctx.fillStyle = '#3B2313';
        ctx.fillRect(ox + 10, 9, 28, 9);
        ctx.fillStyle = '#633D20';
        ctx.fillRect(ox + 10, 9, 28, 3);
        for (const bx of [12, 32]) {
          ctx.fillStyle = '#8F6A2E';
          ctx.fillRect(ox + bx, 9, 3, 9);
        }
        // Interior vacío sombreado
        ctx.fillStyle = INK;
        ctx.fillRect(ox + 8, 18, 32, 7);
        ctx.fillStyle = '#19110D';
        ctx.fillRect(ox + 10, 19, 28, 5);
        ctx.fillStyle = '#2B1B12';
        ctx.fillRect(ox + 12, 21, 24, 2);
      }
    }, true);
  }

  /**
   * Horneado limpio del Cofre del Tesoro (`treasure_chest`, 48x48) usando el nuevo SpriteSheet.
   * @param {boolean} [opened=false]
   * @returns {HTMLCanvasElement|null}
   */
  static getTreasureChestSprite(opened = false) {
    if (typeof document === 'undefined') return null;
    const key = `treasure_chest_v2_${opened ? 'open' : 'closed'}`;
    return CelSpriteAtlas.getOrBake(key, 48, 48, (ctx) => {
      const strip = CelSpriteAtlas.getTreasureChestStrip();
      if (strip) ctx.drawImage(strip, opened ? 192 : 0, 0, 48, 48, 0, 0, 48, 48);
    }, true);
  }

  /**
   * Familia de Cristales Físicos de Esencia (3 tallas: 0=mota, 1=lasca, 2=cristal puro, 16x16).
   * @param {0|1|2} [tier=0]
   * @returns {HTMLCanvasElement|null}
   */
  static getEssenceCrystalSprite(tier = 0) {
    if (typeof document === 'undefined') return null;
    const t = Math.max(0, Math.min(2, tier | 0));
    return CelSpriteAtlas.getOrBake(`essence_crystal_v1_${t}`, 16, 16, (ctx) => {
      if (t === 0) {
        // Mota pequeña (valor 1-2)
        ctx.fillStyle = INK;
        ctx.fillRect(6, 4, 4, 8);
        ctx.fillRect(5, 6, 6, 4);
        ctx.fillStyle = '#D4A349';
        ctx.fillRect(6, 6, 4, 4);
        ctx.fillStyle = '#FFF7E0';
        ctx.fillRect(7, 5, 2, 3);
      } else if (t === 1) {
        // Lasca facetada (valor 3-8)
        ctx.fillStyle = INK;
        ctx.fillRect(6, 2, 4, 12);
        ctx.fillRect(4, 5, 8, 6);
        ctx.fillStyle = '#8B6220';
        ctx.fillRect(8, 5, 3, 6);
        ctx.fillStyle = '#D4A349';
        ctx.fillRect(5, 5, 4, 6);
        ctx.fillStyle = '#E6D3A3';
        ctx.fillRect(6, 3, 3, 5);
        ctx.fillStyle = '#FFF7E0';
        ctx.fillRect(7, 4, 1, 3);
      } else {
        // Cristal puro grande (valor >= 10)
        ctx.fillStyle = INK;
        ctx.fillRect(6, 1, 4, 14);
        ctx.fillRect(4, 3, 8, 10);
        ctx.fillRect(3, 5, 10, 6);
        ctx.fillStyle = '#8B6220';
        ctx.fillRect(8, 4, 4, 8);
        ctx.fillStyle = '#D4A349';
        ctx.fillRect(4, 4, 5, 8);
        ctx.fillStyle = '#E6D3A3';
        ctx.fillRect(5, 2, 4, 6);
        ctx.fillStyle = '#FFF7E0';
        ctx.fillRect(6, 3, 2, 4);
      }
    }, true);
  }

  /**
   * Tira SpriteSheet de Antorcha Portátil de Expedición (48x16 = 4 frames de 12x16).
   * @returns {HTMLCanvasElement|null}
   */
  static getTorchFlameStrip() {
    if (typeof document === 'undefined') return null;
    return CelSpriteAtlas.getOrBake('torch_strip_v1', 48, 16, (ctx) => {
      const fOff = [0, -1, 1, 0];
      for (let f = 0; f < 4; f++) {
        const ox = f * 12;
        // Mango de madera y aro de hierro
        ctx.fillStyle = INK;
        ctx.fillRect(ox + 4, 7, 4, 8);
        ctx.fillStyle = '#633D20';
        ctx.fillRect(ox + 5, 8, 2, 6);
        ctx.fillStyle = '#64748B';
        ctx.fillRect(ox + 4, 7, 4, 2);
        // Llama de 3 tonos
        const dx = fOff[f];
        ctx.fillStyle = '#C2410C';
        ctx.fillRect(ox + 3 + dx, 2, 6, 5);
        ctx.fillStyle = '#F97316';
        ctx.fillRect(ox + 4 + dx, 1 + (f & 1), 4, 5);
        ctx.fillStyle = '#FFF7E0';
        ctx.fillRect(ox + 5, 3, 2, 3);
      }
    }, true);
  }

  /**
   * Estalactita colgante de caverna (32x48) y Estalagmita (32x40) por bioma subterráneo.
   * @param {string} [biome='cave_grotto']
   * @param {boolean} [isStalagmite=false]
   * @returns {HTMLCanvasElement|null}
   */
  static getCaveFormationSprite(biome = 'cave_grotto', isStalagmite = false) {
    if (typeof document === 'undefined') return null;
    const pal = {
      cave_mycelium: { rock: '#2B3E44', hi: '#4A6870', sh: '#152228', vein: '#34D399' },
      cave_basalt: { rock: '#3B2F30', hi: '#5C4848', sh: '#1A1415', vein: '#38BDF8' },
      cave_astral: { rock: '#333654', hi: '#515780', sh: '#17192E', vein: '#A855F7' }
    }[biome] || { rock: '#3B4654', hi: '#5C6B7E', sh: '#192330', vein: '#D4A349' };
    const key = `cave_form_v1_${biome}_${isStalagmite ? 'up' : 'dn'}`;
    return CelSpriteAtlas.getOrBake(key, 32, isStalagmite ? 40 : 48, (ctx) => {
      if (!isStalagmite) {
        // Estalactita colgando de cornisa norte
        const bands = [[0, 6, 4, 24], [7, 15, 7, 18], [16, 25, 10, 12], [26, 35, 12, 8], [36, 42, 14, 4]];
        CelSpriteAtlas._fillRowBands(ctx, bands, pal.rock, INK);
        ctx.fillStyle = pal.hi;
        ctx.fillRect(6, 2, 8, 12);
        ctx.fillRect(11, 14, 4, 16);
        ctx.fillStyle = pal.sh;
        ctx.fillRect(19, 4, 6, 12);
        ctx.fillRect(16, 18, 4, 12);
        // Veta mineral sutil
        ctx.fillStyle = pal.vein;
        ctx.fillRect(14, 22, 2, 5);
        ctx.fillRect(15, 31, 2, 4);
      } else {
        // Estalagmita brotando del suelo con sombra basal
        ctx.fillStyle = 'rgba(13, 19, 28, 0.42)';
        ctx.fillRect(4, 33, 24, 6);
        const bands = [[6, 11, 14, 4], [12, 19, 12, 8], [20, 27, 9, 14], [28, 35, 6, 20]];
        CelSpriteAtlas._fillRowBands(ctx, bands, pal.rock, INK);
        ctx.fillStyle = pal.hi;
        ctx.fillRect(11, 14, 4, 16);
        ctx.fillRect(8, 28, 6, 6);
        ctx.fillStyle = pal.vein;
        ctx.fillRect(14, 16, 2, 6);
      }
    }, true);
  }

  /**
   * Bloque rúnico empujable (`push_block`, 40x40) y Caja/Barril rompible (`breakable_crate`, 36x36).
   * @param {'push_block'|'breakable_crate'} kind
   * @param {boolean} [solved=false]
   * @returns {HTMLCanvasElement|null}
   */
  static getInteractiveWorldPropSprite(kind = 'push_block', solved = false) {
    if (typeof document === 'undefined') return null;
    if (kind === 'breakable_crate') {
      return CelSpriteAtlas.getOrBake('breakable_crate_v1', 36, 36, (ctx) => {
        ctx.fillStyle = 'rgba(13, 19, 28, 0.36)';
        ctx.fillRect(4, 28, 28, 6);
        ctx.fillStyle = INK;
        ctx.fillRect(5, 6, 26, 25);
        ctx.fillStyle = '#633D20';
        ctx.fillRect(7, 8, 22, 21);
        ctx.fillStyle = '#8A5A32';
        ctx.fillRect(7, 8, 22, 5);
        ctx.fillRect(9, 15, 18, 11);
        // Travesaños diagonales y clavos de latón
        ctx.fillStyle = '#3B2313';
        ctx.fillRect(7, 13, 22, 2);
        ctx.fillRect(7, 25, 22, 2);
        ctx.fillStyle = '#B07D4F';
        for (let i = 0; i < 10; i++) ctx.fillRect(10 + i * 1.4, 15 + i, 3, 2);
        ctx.fillStyle = '#C8A25A';
        ctx.fillRect(8, 9, 2, 2);
        ctx.fillRect(26, 9, 2, 2);
        ctx.fillRect(8, 26, 2, 2);
        ctx.fillRect(26, 26, 2, 2);
      }, true);
    }
    return CelSpriteAtlas.getOrBake(`push_block_v1_${solved ? 'on' : 'off'}`, 40, 40, (ctx) => {
      ctx.fillStyle = 'rgba(13, 19, 28, 0.40)';
      ctx.fillRect(4, 32, 32, 6);
      ctx.fillStyle = INK;
      ctx.fillRect(4, 4, 32, 31);
      ctx.fillStyle = '#2F4054';
      ctx.fillRect(6, 6, 28, 27);
      ctx.fillStyle = '#475569';
      ctx.fillRect(6, 6, 28, 9);
      ctx.fillStyle = '#192330';
      ctx.fillRect(10, 12, 20, 16);
      // Glifo central cinético
      ctx.fillStyle = solved ? '#38BDF8' : '#C8A25A';
      ctx.fillRect(18, 14, 4, 12);
      ctx.fillRect(14, 18, 12, 4);
      ctx.fillStyle = solved ? '#E0F2FE' : '#E6D3A3';
      ctx.fillRect(19, 19, 2, 2);
    }, true);
  }

  /**
   * Horneado arquitectónico de entradas a interiores/cuevas (`door_portal`):
   * - `cave_entrance` (80x68): arco rocoso escalonado para encastrar al ras de un acantilado norte (`tile=2`).
   * - `house_threshold` / `house_door` (56x56): felpudo/umbral plano bajo la puerta real pintada en `House`.
   * - `exit_mat` (56x56): tapete de salida dentro de una cabaña o cueva.
   * @param {'house_door'|'house_threshold'|'cave_entrance'|'exit_mat'} [style='cave_entrance']
   * @param {string} [biome='cave_exit_intro']
   * @returns {HTMLCanvasElement|null}
   */
  static getDoorPortalSprite(style = 'cave_entrance', biome = 'cave_exit_intro') {
    if (typeof document === 'undefined') return null;
    if (style === 'exit_mat') {
      return CelSpriteAtlas.getOrBake('door_portal_v3_exit_mat', 56, 56, (ctx) => {
        // Tapete tejido de salida junto al umbral de madera inferior (se dibuja bajo el jugador)
        ctx.fillStyle = 'rgba(11, 16, 29, 0.24)';
        ctx.fillRect(7, 29, 42, 18);
        ctx.fillStyle = '#4B2E1E';
        ctx.fillRect(8, 27, 40, 18);
        ctx.fillStyle = '#7A3E36';
        ctx.fillRect(10, 29, 36, 14);
        ctx.fillStyle = '#C8A25A';
        ctx.fillRect(12, 31, 32, 10);
        ctx.fillStyle = '#8C4B41';
        ctx.fillRect(14, 33, 28, 6);
        // Flecha sutil de salida hacia el sur
        ctx.fillStyle = '#EAE2D3';
        ctx.fillRect(26, 35, 4, 2);
        ctx.fillRect(27, 37, 2, 1);
      }, true);
    }
    if (style === 'house_threshold' || style === 'house_door') {
      return CelSpriteAtlas.getOrBake('door_portal_v3_house_threshold', 56, 56, (ctx) => {
        // Felpudo cálido y laja discreta pegados al umbral real de la puerta
        ctx.fillStyle = 'rgba(11, 16, 29, 0.22)';
        ctx.fillRect(12, 30, 32, 12);
        ctx.fillStyle = '#3B2F28';
        ctx.fillRect(13, 28, 30, 12);
        ctx.fillStyle = '#7D5436';
        ctx.fillRect(15, 30, 26, 8);
        ctx.fillStyle = '#C8A25A';
        ctx.fillRect(15, 30, 26, 1);
        ctx.fillRect(15, 37, 26, 1);
        ctx.fillStyle = '#9A6B45';
        ctx.fillRect(18, 32, 20, 4);
      }, true);
    }
    // cave_entrance (80x68): arco de roca escalonado por bioma
    const pal = {
      marsh_of_spores: { rock: '#334155', hi: '#475569', moss: '#2E6F5E', accent: '#34D399' },
      ash_caldera: { rock: '#3F3332', hi: '#5C4642', moss: '#4B3734', accent: '#E06D3B' },
      astral_citadel: { rock: '#3A3E59', hi: '#565D82', moss: '#3B4268', accent: '#A855F7' }
    }[biome] || { rock: '#475569', hi: '#64748B', moss: '#3D6B4F', accent: '#D4A349' };
    const key = `door_portal_v2_cave_${biome || 'cave_exit_intro'}`;
    return CelSpriteAtlas.getOrBake(key, 80, 68, (ctx) => {
      // Sombra de apoyo sobre la losa de entrada
      ctx.fillStyle = 'rgba(13, 19, 28, 0.36)';
      ctx.fillRect(6, 56, 68, 10);
      // Macizo rocoso escalonado para fundirse con el muro norte (tile === 2)
      const rockBands = [
        [2, 9, 14, 52],
        [10, 19, 8, 64],
        [20, 35, 4, 72],
        [36, 59, 2, 76]
      ];
      CelSpriteAtlas._fillRowBands(ctx, rockBands, pal.rock, INK);
      // Relieves superiores y juntas de piedra
      ctx.fillStyle = pal.hi;
      ctx.fillRect(16, 4, 48, 8);
      ctx.fillRect(10, 12, 60, 6);
      ctx.fillRect(6, 22, 16, 10);
      ctx.fillRect(58, 22, 16, 10);
      // Musgo/liquen en hombros superiores y base
      ctx.fillStyle = pal.moss;
      ctx.fillRect(14, 2, 18, 4);
      ctx.fillRect(48, 2, 16, 4);
      ctx.fillRect(4, 52, 16, 7);
      ctx.fillRect(60, 52, 16, 7);
      // Boca oscura arqueada con peldaños descendentes
      const archBands = [
        [22, 27, 28, 24],
        [28, 35, 22, 36],
        [36, 61, 18, 44]
      ];
      CelSpriteAtlas._fillRowBands(ctx, archBands, '#0D131C', '#192330');
      ctx.fillStyle = '#192330';
      ctx.fillRect(20, 53, 40, 4);
      ctx.fillStyle = '#243242';
      ctx.fillRect(22, 57, 36, 4);
      ctx.fillRect(24, 61, 32, 3);
      // Faroles/marcas rúnicas contenidas en las jambas
      ctx.fillStyle = INK;
      ctx.fillRect(8, 36, 8, 12);
      ctx.fillRect(64, 36, 8, 12);
      ctx.fillStyle = pal.accent;
      ctx.fillRect(10, 39, 4, 6);
      ctx.fillRect(66, 39, 4, 6);
    }, true);
  }

  /**
   * Pre-hornea mobiliario arquitectónico 3/4 para interiores reales de casas y talleres.
   * @param {'wooden_table'|'bookshelf'|'cozy_bed'|'hearth_fireplace'|'forge_anvil_station'|'woven_rug'|'weapon_rack'} kind
   * @param {string} [biome='interior_wood']
   * @returns {HTMLCanvasElement|null}
   */
  static getInteriorFurnitureSprite(kind, biome = 'interior_wood') {
    if (typeof document === 'undefined') return null;
    const isForge = biome === 'interior_forge';
    const rugPalettes = {
      interior_forge:      { edge: '#4A3128', trim: '#C96A42', body: '#352D2B', gem: '#C96A42', fringe: '#9A8C84' },
      interior_library:    { edge: '#4A1F25', trim: '#D4A349', body: '#692A31', gem: '#E6ECF2', fringe: '#D4A349' },
      interior_apothecary: { edge: '#1C3530', trim: '#D4A349', body: '#274C44', gem: '#6EE7B7', fringe: '#94A3B8' },
      interior_inn:        { edge: '#5A2A22', trim: '#D4A349', body: '#7A3E36', gem: '#EAE2D3', fringe: '#DFD5C3' },
      interior_study:      { edge: '#1B2838', trim: '#D4A349', body: '#25394F', gem: '#94A3B8', fringe: '#CBD5E1' },
      interior_shrine:     { edge: '#162230', trim: '#D4A349', body: '#1F3247', gem: '#38BDF8', fringe: '#CBD5E1' },
      interior_wood:       { edge: '#6B2A26', trim: '#C8A25A', body: '#8C3B34', gem: '#EAE2D3', fringe: '#DFD5C3' }
    };
    const rp = rugPalettes[biome] || rugPalettes.interior_wood;
    const key = `furn_v2_${kind}_${biome}`;

    if (kind === 'woven_rug') {
      return CelSpriteAtlas.getOrBake(key, 96, 64, (ctx) => {
        ctx.fillStyle = rp.edge;
        ctx.fillRect(4, 4, 88, 56);
        ctx.fillStyle = rp.trim;
        ctx.fillRect(6, 6, 84, 52);
        ctx.fillStyle = rp.body;
        ctx.fillRect(9, 9, 78, 46);
        ctx.fillStyle = rp.trim;
        ctx.fillRect(14, 14, 68, 2);
        ctx.fillRect(14, 48, 68, 2);
        ctx.fillRect(14, 14, 2, 36);
        ctx.fillRect(80, 14, 2, 36);
        // Medallón geométrico central
        ctx.fillStyle = rp.gem;
        ctx.fillRect(42, 26, 12, 12);
        ctx.fillStyle = rp.trim;
        ctx.fillRect(45, 29, 6, 6);
        // Flecos laterales
        ctx.fillStyle = rp.fringe;
        for (let y = 6; y < 58; y += 4) {
          ctx.fillRect(1, y, 3, 2);
          ctx.fillRect(92, y, 3, 2);
        }
      }, true);
    }

    if (kind === 'wooden_table') {
      return CelSpriteAtlas.getOrBake(key, 64, 48, (ctx) => {
        ctx.fillStyle = 'rgba(11, 16, 29, 0.30)';
        ctx.fillRect(6, 36, 52, 8);
        // Patas
        CelSpriteAtlas._inkRoundRect(ctx, 10, 26, 6, 14, 1, '#4A2F1C', INK, 1.5);
        CelSpriteAtlas._inkRoundRect(ctx, 48, 26, 6, 14, 1, '#4A2F1C', INK, 1.5);
        // Tablero 3/4
        CelSpriteAtlas._inkRoundRect(ctx, 6, 10, 52, 20, 2, '#8A5A32', INK, 2);
        ctx.fillStyle = '#A67244';
        ctx.fillRect(8, 12, 48, 12);
        ctx.fillStyle = '#6B4423';
        ctx.fillRect(8, 24, 48, 4);
        // Camino de mesa y libro/vela encima
        ctx.fillStyle = isForge ? '#64748B' : '#EAE2D3';
        ctx.fillRect(24, 11, 16, 15);
        ctx.fillStyle = '#C8A25A';
        ctx.fillRect(13, 14, 8, 7);
        ctx.fillStyle = '#FDE047';
        ctx.fillRect(46, 12, 3, 4);
        ctx.fillStyle = '#EAE2D3';
        ctx.fillRect(46, 16, 3, 5);
      }, true);
    }

    if (kind === 'bookshelf') {
      return CelSpriteAtlas.getOrBake(key, 64, 56, (ctx) => {
        ctx.fillStyle = 'rgba(11, 16, 29, 0.32)';
        ctx.fillRect(5, 46, 54, 7);
        CelSpriteAtlas._inkRoundRect(ctx, 6, 4, 52, 46, 2, '#5C3B22', INK, 2);
        ctx.fillStyle = '#3B2414';
        ctx.fillRect(10, 10, 44, 10);
        ctx.fillRect(10, 24, 44, 10);
        ctx.fillRect(10, 38, 44, 7);
        const bookCols = ['#B45309', '#2E6F5E', '#7A3E36', '#475569', '#C8A25A', '#3B82F6'];
        for (let rowY of [11, 25]) {
          for (let i = 0; i < 7; i++) {
            ctx.fillStyle = bookCols[(i + rowY) % bookCols.length];
            ctx.fillRect(12 + i * 6, rowY, 5, 8);
            ctx.fillStyle = 'rgba(255,255,255,0.22)';
            ctx.fillRect(13 + i * 6, rowY + 1, 1, 6);
          }
        }
        // Pergaminos en balda inferior
        ctx.fillStyle = '#EAE2D3';
        ctx.fillRect(14, 39, 12, 4);
        ctx.fillRect(30, 39, 10, 4);
      }, true);
    }

    if (kind === 'cozy_bed') {
      return CelSpriteAtlas.getOrBake(key, 56, 72, (ctx) => {
        ctx.fillStyle = 'rgba(11, 16, 29, 0.32)';
        ctx.fillRect(5, 60, 46, 8);
        // Cabecero y marco
        CelSpriteAtlas._inkRoundRect(ctx, 6, 6, 44, 60, 3, '#6B4423', INK, 2);
        ctx.fillStyle = '#8A5A32';
        ctx.fillRect(9, 8, 38, 10);
        // Sábana y almohada
        ctx.fillStyle = '#EAE2D3';
        ctx.fillRect(10, 18, 36, 16);
        CelSpriteAtlas._inkRoundRect(ctx, 13, 19, 30, 10, 2, '#F5EFE2', '#8A6F52', 1);
        // Edredón cálido
        CelSpriteAtlas._inkRoundRect(ctx, 9, 32, 38, 30, 2, '#7A3E36', INK, 1.5);
        ctx.fillStyle = '#C8A25A';
        ctx.fillRect(11, 34, 34, 3);
        ctx.fillStyle = '#944E45';
        ctx.fillRect(12, 40, 32, 18);
      }, true);
    }

    if (kind === 'hearth_fireplace') {
      return CelSpriteAtlas.getOrBake(key, 72, 64, (ctx) => {
        ctx.fillStyle = 'rgba(11, 16, 29, 0.35)';
        ctx.fillRect(6, 52, 60, 8);
        CelSpriteAtlas._inkRoundRect(ctx, 8, 6, 56, 50, 2, '#475569', INK, 2);
        ctx.fillStyle = '#64748B';
        ctx.fillRect(10, 8, 52, 6);
        // Repisa de madera
        CelSpriteAtlas._inkRoundRect(ctx, 5, 22, 62, 6, 1, '#6B4423', INK, 1.5);
        // Hogar oscuro con leños
        CelSpriteAtlas._inkRoundRect(ctx, 18, 30, 36, 24, 3, '#111827', INK, 2);
        ctx.fillStyle = '#4B2E1E';
        ctx.fillRect(24, 46, 24, 5);
        // Resplandor base
        ctx.fillStyle = '#EA580C';
        ctx.fillRect(28, 40, 16, 8);
        ctx.fillStyle = '#FACC15';
        ctx.fillRect(32, 42, 8, 5);
      }, true);
    }

    if (kind === 'forge_anvil_station') {
      return CelSpriteAtlas.getOrBake(key, 72, 56, (ctx) => {
        ctx.fillStyle = 'rgba(11, 16, 29, 0.34)';
        ctx.fillRect(6, 44, 60, 8);
        // Tocón + yunque
        CelSpriteAtlas._inkRoundRect(ctx, 10, 26, 22, 22, 2, '#5C3B22', INK, 2);
        CelSpriteAtlas._inkRoundRect(ctx, 7, 16, 28, 12, 2, '#64748B', INK, 2);
        ctx.fillStyle = '#CBD5E1';
        ctx.fillRect(10, 18, 22, 3);
        // Barril de temple con agua azul
        CelSpriteAtlas._inkRoundRect(ctx, 42, 20, 22, 28, 3, '#6B4423', INK, 2);
        ctx.fillStyle = '#38BDF8';
        ctx.fillRect(45, 22, 16, 7);
        ctx.fillStyle = '#1E293B';
        ctx.fillRect(42, 30, 22, 3);
        ctx.fillRect(42, 40, 22, 3);
      }, true);
    }

    // weapon_rack
    return CelSpriteAtlas.getOrBake(key, 56, 56, (ctx) => {
      ctx.fillStyle = 'rgba(11, 16, 29, 0.30)';
      ctx.fillRect(6, 46, 44, 6);
      CelSpriteAtlas._inkRoundRect(ctx, 8, 10, 40, 38, 2, '#4A2F1C', INK, 2);
      ctx.fillStyle = '#6B4423';
      ctx.fillRect(10, 12, 36, 4);
      ctx.fillRect(10, 36, 36, 4);
      // Espadas y escudo colgados
      ctx.fillStyle = '#CBD5E1';
      ctx.fillRect(16, 14, 3, 24);
      ctx.fillRect(26, 14, 3, 24);
      ctx.fillStyle = '#C8A25A';
      ctx.fillRect(14, 18, 7, 2);
      ctx.fillRect(24, 18, 7, 2);
      CelSpriteAtlas._inkRoundRect(ctx, 34, 16, 10, 14, 2, '#3B82F6', INK, 1.5);
    }, true);
  }

  /**
   * Retrato pixel-art de primer plano (96×112 px) de Santi sosteniendo la Espada del Alba
   * o alzando la Égida, con evolución visual por nivel y acabado reactivo al Karma en Nv. 9.
   * @param {Object} [opts]
   * @returns {HTMLCanvasElement|null}
   */
  static getSantiForgeCloseup(opts = {}) {
    if (typeof document === 'undefined') return null;
    const mode = opts.mode || 'weapon';
    const wLvl = opts.weaponLevel || 1;
    const sLvl = opts.shieldLevel || 1;
    const enchant = opts.enchantColor || '#38BDF8';
    const karma = opts.karmaLevel || 0;
    const blink = opts.blink ? 1 : 0;
    const breath = opts.breathFrame ? 1 : 0;
    const kTag = wLvl >= 9 ? (karma >= 5 ? 'gold' : karma <= -5 ? 'eclipse' : 'std') : 'std';
    const key = `santi_closeup_${mode}_${wLvl}_${sLvl}_${enchant}_${kTag}_${blink}_${breath}`;
    if (CelSpriteAtlas._cache.has(key)) return CelSpriteAtlas._cache.get(key);

    const c = document.createElement('canvas');
    c.width = 96;
    c.height = 112;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.imageSmoothingEnabled = false;
      const by = breath;
      // Capa y torso
      ctx.fillStyle = INK;
      ctx.fillRect(26, 54 + by, 44, 54);
      ctx.fillStyle = '#192330';
      ctx.fillRect(28, 56 + by, 40, 50);
      ctx.fillStyle = '#2F4054';
      ctx.fillRect(34, 58 + by, 28, 12);
      ctx.fillStyle = '#D4A349';
      ctx.fillRect(42, 62 + by, 12, 4);

      // Cabeza y cabello de Santi
      ctx.fillStyle = INK;
      ctx.fillRect(30, 18 + by, 36, 38);
      ctx.fillStyle = '#E8C3A3';
      ctx.fillRect(34, 26 + by, 28, 28);
      ctx.fillStyle = '#3B2820';
      ctx.fillRect(28, 16 + by, 40, 14);
      ctx.fillRect(28, 22 + by, 8, 18);
      ctx.fillRect(60, 22 + by, 8, 14);
      // Ojos / parpadeo
      ctx.fillStyle = '#0D131C';
      if (blink) {
        ctx.fillRect(38, 39 + by, 6, 2);
        ctx.fillRect(52, 39 + by, 6, 2);
      } else {
        ctx.fillRect(39, 36 + by, 5, 6);
        ctx.fillRect(53, 36 + by, 5, 6);
        ctx.fillStyle = '#E6ECF2';
        ctx.fillRect(40, 37 + by, 2, 2);
        ctx.fillRect(54, 37 + by, 2, 2);
      }

      if (mode === 'shield') {
        // Égida alzada en primer plano
        const shCol = sLvl >= 7 ? '#A855F7' : sLvl >= 5 ? '#334155' : sLvl >= 3 ? '#9CB3C9' : '#7A4E2D';
        ctx.fillStyle = INK;
        ctx.fillRect(10, 48 + by, 40, 48);
        ctx.fillStyle = shCol;
        ctx.fillRect(13, 51 + by, 34, 42);
        ctx.fillStyle = '#D4A349';
        ctx.fillRect(18, 56 + by, 24, 4);
        ctx.fillRect(28, 60 + by, 4, 26);
      } else {
        // Espada del Alba en diagonal
        const bladeCol = kTag === 'gold' ? '#D4A349' : kTag === 'eclipse' ? '#475569' : '#CBD5E1';
        ctx.save();
        ctx.translate(22, 76 + by);
        ctx.rotate(-0.62);
        // Empuñadura y guarda
        ctx.fillStyle = '#5C381E';
        ctx.fillRect(-10, -3, 12, 6);
        ctx.fillStyle = wLvl >= 2 ? '#D4A349' : '#64748B';
        ctx.fillRect(0, -9, 6, 18);
        // Hoja + filo elemental
        ctx.fillStyle = INK;
        ctx.fillRect(6, -6, 62, 12);
        ctx.fillStyle = bladeCol;
        ctx.fillRect(6, -4, 58, 8);
        ctx.fillStyle = enchant;
        ctx.fillRect(12, -1, 44, 2);
        ctx.restore();
      }
    }
    CelSpriteAtlas._cache.set(key, c);
    return c;
  }

  /**
   * Pre-hornea los 4 fotogramas base de Santi al iniciar la aventura y encola
   * sus variantes despiertas junto con proyectiles comunes para eliminar horneados en combate.
   */
  static prewarm() {
    if (typeof document === 'undefined') return;
    const dirs = ['down', 'up', 'left', 'right'];
    for (const dir of dirs) {
      CelSpriteAtlas.getSantiSprite(dir, 0, '#64748b', false);
    }
    const projKeys = ['fire_orb', 'poison_orb', 'enemy_fire_orb', 'kinetic_bolt', 'ether_orb', 'astral_orb', 'reflected_gold', 'blade_wave'];
    for (const pk of projKeys) {
      CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getProjectileSprite(pk), true);
    }
    const relicColors = ['#fb923c', '#4ade80', '#38bdf8', '#c084fc'];
    for (const dir of dirs) {
      CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getSantiSprite(dir, 0, '#64748b', true), false);
      for (const col of relicColors) {
        CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getSantiSprite(dir, 0, col, true), false);
      }
    }
  }
}
