/**
 * @module PixelStageCanvas
 * @description Motor ligero de escenario pixel-art de resolución lógica entera (`320x190` por defecto,
 * escalado con `image-rendering: pixelated`) compartido por modales de objetos interactivos,
 * los 4 minijuegos de cueva, el Showcase de hitos y el Diario 3D.
 * Incluye tipografía bitmap pixel-art integrada (5x7 con acentos españoles y flechas direccionales)
 * para garantizar legibilidad perfecta 100% offline sobre madera, piedra o pergamino.
 * @author Be a Legend Team
 * @version 1.0.0
 */

/**
 * Mapa compacto de glifos pixel-art 5x7 (cada cadena tiene 7 filas de 5 bits).
 * Incluye caracteres españoles (`ÁÉÍÓÚÑÜ¡¿`), puntuación y flechas (`←↑→↓`).
 * @constant {Record<string, string[]>}
 */
const PIXEL_FONT_5X7 = {
  'A': ['01110','10001','10001','11111','10001','10001','10001'],
  'B': ['11110','10001','10001','11110','10001','10001','11110'],
  'C': ['01110','10001','10000','10000','10000','10001','01110'],
  'D': ['11100','10010','10001','10001','10001','10010','11100'],
  'E': ['11111','10000','10000','11110','10000','10000','11111'],
  'F': ['11111','10000','10000','11110','10000','10000','10000'],
  'G': ['01110','10001','10000','10111','10001','10001','01110'],
  'H': ['10001','10001','10001','11111','10001','10001','10001'],
  'I': ['01110','00100','00100','00100','00100','00100','01110'],
  'J': ['00111','00010','00010','00010','10010','10010','01100'],
  'K': ['10001','10010','10100','11000','10100','10010','10001'],
  'L': ['10000','10000','10000','10000','10000','10000','11111'],
  'M': ['10001','11011','10101','10101','10001','10001','10001'],
  'N': ['10001','11001','10101','10011','10001','10001','10001'],
  'O': ['01110','10001','10001','10001','10001','10001','01110'],
  'P': ['11110','10001','10001','11110','10000','10000','10000'],
  'Q': ['01110','10001','10001','10001','10101','10010','01101'],
  'R': ['11110','10001','10001','11110','10100','10010','10001'],
  'S': ['01111','10000','10000','01110','00001','00001','11110'],
  'T': ['11111','00100','00100','00100','00100','00100','00100'],
  'U': ['10001','10001','10001','10001','10001','10001','01110'],
  'V': ['10001','10001','10001','10001','10001','01010','00100'],
  'W': ['10001','10001','10001','10101','10101','11011','10001'],
  'X': ['10001','10001','01010','00100','01010','10001','10001'],
  'Y': ['10001','10001','01010','00100','00100','00100','00100'],
  'Z': ['11111','00001','00010','00100','01000','10000','11111'],
  '0': ['01110','10011','10101','10101','11001','10001','01110'],
  '1': ['00100','01100','00100','00100','00100','00100','01110'],
  '2': ['01110','10001','00001','00110','01000','10000','11111'],
  '3': ['11110','00001','00001','01110','00001','00001','11110'],
  '4': ['00010','00110','01010','10010','11111','00010','00010'],
  '5': ['11111','10000','11110','00001','00001','10001','01110'],
  '6': ['01110','10000','11110','10001','10001','10001','01110'],
  '7': ['11111','00001','00010','00100','01000','01000','01000'],
  '8': ['01110','10001','10001','01110','10001','10001','01110'],
  '9': ['01110','10001','10001','01111','00001','00001','01110'],
  'Á': ['00110','01110','10001','11111','10001','10001','10001'],
  'É': ['00110','11111','10000','11110','10000','10000','11111'],
  'Í': ['00110','01110','00100','00100','00100','00100','01110'],
  'Ó': ['00110','01110','10001','10001','10001','10001','01110'],
  'Ú': ['00110','10001','10001','10001','10001','10001','01110'],
  'Ñ': ['01110','00000','10001','11001','10101','10011','10001'],
  'Ü': ['01010','00000','10001','10001','10001','10001','01110'],
  '.': ['00000','00000','00000','00000','00000','01100','01100'],
  ',': ['00000','00000','00000','00000','00100','00100','01000'],
  ':': ['00000','00100','00100','00000','00100','00100','00000'],
  ';': ['00000','00100','00100','00000','00100','00100','01000'],
  '!': ['00100','00100','00100','00100','00100','00000','00100'],
  '¡': ['00100','00000','00100','00100','00100','00100','00100'],
  '?': ['01110','10001','00010','00100','00100','00000','00100'],
  '¿': ['00100','00000','00100','01000','10001','10001','01110'],
  '-': ['00000','00000','00000','11111','00000','00000','00000'],
  '+': ['00000','00100','00100','11111','00100','00100','00000'],
  '%': ['11001','11010','00100','01000','10110','00110','00000'],
  '/': ['00001','00010','00010','00100','01000','01000','10000'],
  '(': ['00010','00100','01000','01000','01000','00100','00010'],
  ')': ['01000','00100','00010','00010','00010','00100','01000'],
  '·': ['00000','00000','00000','00100','00000','00000','00000'],
  '«': ['00000','00101','01010','10100','01010','00101','00000'],
  '»': ['00000','10100','01010','00101','01010','10100','00000'],
  '←': ['00000','00100','01000','11111','01000','00100','00000'],
  '→': ['00000','00100','00010','11111','00010','00100','00000'],
  '↑': ['00100','01110','10101','00100','00100','00100','00000'],
  '↓': ['00100','00100','00100','10101','01110','00100','00000'],
  '<': ['00010','00100','01000','10000','01000','00100','00010'],
  '>': ['01000','00100','00010','00001','00010','00100','01000'],
  '^': ['00100','01010','10001','00000','00000','00000','00000'],
  ' ': ['00000','00000','00000','00000','00000','00000','00000']
};

/**
 * Mide el ancho en píxeles lógicos de una línea de texto en la fuente bitmap 5x7.
 * @param {string} text
 * @param {number} [scale=1]
 * @returns {number}
 */
export function measurePixelText(text, scale = 1) {
  const s = String(text || '');
  if (!s.length) return 0;
  return (s.length * 6 - 1) * scale;
}

/**
 * Dibuja texto pixel-art nítido 1:1 (con sombra de relieve opcional de 1 px) sin suavizado ni CDN.
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} text
 * @param {number} x
 * @param {number} y
 * @param {string} [color='#E6ECF2']
 * @param {number} [scale=1]
 * @param {string|null} [shadowColor='rgba(13, 19, 28, 0.85)']
 * @param {'left'|'center'|'right'} [align='left']
 */
export function drawPixelText(ctx, text, x, y, color = '#E6ECF2', scale = 1, shadowColor = 'rgba(13, 19, 28, 0.85)', align = 'left') {
  if (!ctx || !text) return;
  const upper = String(text).toUpperCase();
  const totalW = measurePixelText(upper, scale);
  let startX = Math.round(x);
  if (align === 'center') startX = Math.round(x - totalW * 0.5);
  else if (align === 'right') startX = Math.round(x - totalW);
  const startY = Math.round(y);
  const step = 6 * scale;

  for (let pass = shadowColor ? 0 : 1; pass < 2; pass++) {
    ctx.fillStyle = pass === 0 ? shadowColor : color;
    const ox = pass === 0 ? scale : 0;
    const oy = pass === 0 ? scale : 0;
    for (let i = 0; i < upper.length; i++) {
      const ch = upper[i];
      const glyph = PIXEL_FONT_5X7[ch] || PIXEL_FONT_5X7[' '];
      const gx = startX + i * step + ox;
      for (let r = 0; r < 7; r++) {
        const rowBits = glyph[r];
        for (let c = 0; c < 5; c++) {
          if (rowBits[c] === '1') {
            ctx.fillRect(gx + c * scale, startY + r * scale + oy, scale, scale);
          }
        }
      }
    }
  }
}

/**
 * Envuelve texto largo en líneas ajustadas a un ancho máximo en píxeles lógicos.
 * @param {string} text
 * @param {number} maxWidthPx
 * @param {number} [scale=1]
 * @returns {string[]}
 */
export function wrapPixelText(text, maxWidthPx, scale = 1) {
  const words = String(text || '').trim().split(/\s+/);
  const lines = [];
  let cur = '';
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const cand = cur ? `${cur} ${w}` : w;
    if (measurePixelText(cand, scale) <= maxWidthPx || !cur) {
      cur = cand;
    } else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

/**
 * Dibuja un marco arquitectónico pixel-art escalonado (bordes 2px `#0D131C`, filete `#2F4054`,
 * remaches en latón mate `#C8A25A`), erradicando bordes redondeados SaaS.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {Object} [pal]
 */
export function drawPixelBevelPanel(ctx, x, y, w, h, pal = {}) {
  const bg = pal.bg || '#192330';
  const hi = pal.hi || '#2F4054';
  const sh = pal.sh || '#0D131C';
  const rivet = pal.rivet || '#C8A25A';
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);

  // Sombra exterior
  ctx.fillStyle = 'rgba(8, 12, 18, 0.55)';
  ctx.fillRect(rx + 2, ry + 3, rw, rh);
  // Contorno pixel escalonado (esquinas recortadas 1px)
  ctx.fillStyle = sh;
  ctx.fillRect(rx + 1, ry, rw - 2, rh);
  ctx.fillRect(rx, ry + 1, rw, rh - 2);
  // Cuerpo interior
  ctx.fillStyle = bg;
  ctx.fillRect(rx + 2, ry + 2, rw - 4, rh - 4);
  // Bisel superior-izquierdo (luz 35°) y sombra inferior-derecha
  ctx.fillStyle = hi;
  ctx.fillRect(rx + 2, ry + 2, rw - 4, 2);
  ctx.fillRect(rx + 2, ry + 2, 2, rh - 4);
  ctx.fillStyle = sh;
  ctx.fillRect(rx + 3, ry + rh - 3, rw - 5, 1);
  ctx.fillRect(rx + rw - 3, ry + 3, 1, rh - 5);
  // Remaches en las 4 esquinas
  if (rivet) {
    ctx.fillStyle = rivet;
    ctx.fillRect(rx + 4, ry + 4, 2, 2);
    ctx.fillRect(rx + rw - 6, ry + 4, 2, 2);
    ctx.fillRect(rx + 4, ry + rh - 6, 2, 2);
    ctx.fillRect(rx + rw - 6, ry + rh - 6, 2, 2);
  }
}

export class PixelStageCanvas {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {number} [logicalW=320]
   * @param {number} [logicalH=190]
   */
  constructor(canvas, logicalW = 320, logicalH = 190) {
    this.canvas = canvas;
    this.width = logicalW;
    this.height = logicalH;
    if (this.canvas) {
      this.canvas.width = logicalW;
      this.canvas.height = logicalH;
      this.canvas.style.imageRendering = 'pixelated';
    }
    this.ctx = this.canvas ? this.canvas.getContext('2d', { alpha: false }) : null;
    if (this.ctx) {
      this.ctx.imageSmoothingEnabled = false;
    }
    this.shakeTimer = 0;
    this.shakeAmp = 0;
    this._rafId = null;
    this._lastTs = 0;
    this._running = false;
    this._renderFn = null;
  }

  /**
   * Aplica una sacudida entera en píxeles lógicos al escenario.
   * @param {number} [amp=2.5]
   * @param {number} [durationSec=0.18]
   */
  triggerShake(amp = 2.5, durationSec = 0.18) {
    this.shakeAmp = Math.max(this.shakeAmp, amp);
    this.shakeTimer = Math.max(this.shakeTimer, durationSec);
  }

  /**
   * Inicia el bucle `requestAnimationFrame` propio del modal (se detiene al cerrar).
   * @param {(ctx: CanvasRenderingContext2D, dt: number, w: number, h: number) => void} renderFn
   */
  start(renderFn) {
    this.stop();
    this._renderFn = renderFn;
    this._running = true;
    this._lastTs = performance.now();
    const step = (now) => {
      if (!this._running) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - this._lastTs) / 1000));
      this._lastTs = now;
      this.drawFrame(dt);
      this._rafId = requestAnimationFrame(step);
    };
    this._rafId = requestAnimationFrame(step);
  }

  /**
   * Dibuja un único fotograma aplicando sacudida entera y asegurando `imageSmoothingEnabled = false`.
   * @param {number} dt
   */
  drawFrame(dt) {
    if (!this.ctx || !this._renderFn) return;
    const ctx = this.ctx;
    ctx.imageSmoothingEnabled = false;
    let ox = 0;
    let oy = 0;
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      const decay = this.shakeAmp * (this.shakeTimer / 0.18);
      ox = Math.round((Math.random() * 2 - 1) * decay);
      oy = Math.round((Math.random() * 2 - 1) * decay);
      if (this.shakeTimer === 0) this.shakeAmp = 0;
    }
    ctx.save();
    if (ox !== 0 || oy !== 0) ctx.translate(ox, oy);
    this._renderFn(ctx, dt, this.width, this.height);
    ctx.restore();
  }

  /**
   * Detiene inmediatamente el bucle de animación para ahorrar 100% de CPU/GPU cuando el modal cierra.
   */
  stop() {
    this._running = false;
    if (this._rafId !== null) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
    this._renderFn = null;
  }

  /**
   * Convierte coordenadas de evento de ratón/toque a píxeles lógicos internos del escenario.
   * @param {number} clientX
   * @param {number} clientY
   * @param {{x: number, y: number}} [out]
   * @returns {{x: number, y: number}}
   */
  clientToLogical(clientX, clientY, out = { x: 0, y: 0 }) {
    if (!this.canvas) return out;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return out;
    out.x = ((clientX - rect.left) / rect.width) * this.width;
    out.y = ((clientY - rect.top) / rect.height) * this.height;
    return out;
  }
}
