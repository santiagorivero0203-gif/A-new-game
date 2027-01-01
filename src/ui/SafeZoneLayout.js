/**
 * @module SafeZoneLayout
 * @description Layout dual Edge Layer + Safe Zone Layer para Be a Legend:
 * - **Edge Layer:** Fondos a pantalla completa sin distorsión (100% viewport).
 * - **Safe Zone Layer:** Acota menús/HUD críticos a un máximo centrado de 16:9
 *   en monitores ultrawide (21:9, 32:9), aplica el margen interior Title-Safe (90% por
 *   defecto, deslizador 85%–100%) y respeta safe-area insets móviles/portátiles.
 * @version 1.0.0
 */

const ASPECT_16_9 = 16 / 9;

/**
 * Calcula el rectángulo exacto de la capa Safe Zone (función pura, testeable sin DOM).
 * @param {number} viewportW
 * @param {number} viewportH
 * @param {Object} [opts]
 * @param {number} [opts.safeZoneScale=0.9] - Proporción decimal interior (0.85..1.0).
 * @param {{ top?: number, right?: number, bottom?: number, left?: number }} [opts.insets]
 * @param {number} [opts.maxAspect=16/9]
 * @returns {{
 *   edgeWidth: number,
 *   edgeHeight: number,
 *   frameX: number,
 *   frameY: number,
 *   frameWidth: number,
 *   frameHeight: number,
 *   safeX: number,
 *   safeY: number,
 *   safeWidth: number,
 *   safeHeight: number,
 *   isUltrawide: boolean,
 *   isPortrait: boolean,
 *   aspect: number
 * }}
 */
export function computeSafeZoneRect(viewportW, viewportH, opts = {}) {
  const vw = Math.max(1, Number(viewportW) || 1920);
  const vh = Math.max(1, Number(viewportH) || 1080);
  const scale = Math.max(0.85, Math.min(1.0, Number(opts.safeZoneScale) || 0.9));
  const maxAspect = Math.max(1.0, Number(opts.maxAspect) || ASPECT_16_9);
  const insets = opts.insets || {};
  const insetTop = Math.max(0, Number(insets.top) || 0);
  const insetRight = Math.max(0, Number(insets.right) || 0);
  const insetBottom = Math.max(0, Number(insets.bottom) || 0);
  const insetLeft = Math.max(0, Number(insets.left) || 0);

  const availW = Math.max(1, vw - insetLeft - insetRight);
  const availH = Math.max(1, vh - insetTop - insetBottom);
  const aspect = vw / vh;
  const isUltrawide = aspect > maxAspect + 0.01;
  const isPortrait = vh > vw;

  // Acotar a 16:9 centrado cuando la pantalla supera 16:9 (21:9, 32:9)
  const frameWidth = isUltrawide ? Math.min(availW, availH * maxAspect) : availW;
  const frameHeight = availH;
  const frameX = insetLeft + (availW - frameWidth) * 0.5;
  const frameY = insetTop;

  // Aplicar margen interior Title-Safe (ej. 0.90 = 5% margen por lado)
  const marginX = frameWidth * (1 - scale) * 0.5;
  const marginY = frameHeight * (1 - scale) * 0.5;
  const safeX = frameX + marginX;
  const safeY = frameY + marginY;
  const safeWidth = Math.max(1, frameWidth - marginX * 2);
  const safeHeight = Math.max(1, frameHeight - marginY * 2);

  return {
    edgeWidth: vw,
    edgeHeight: vh,
    frameX: Math.round(frameX),
    frameY: Math.round(frameY),
    frameWidth: Math.round(frameWidth),
    frameHeight: Math.round(frameHeight),
    safeX: Math.round(safeX),
    safeY: Math.round(safeY),
    safeWidth: Math.round(safeWidth),
    safeHeight: Math.round(safeHeight),
    isUltrawide,
    isPortrait,
    aspect
  };
}

/**
 * Restringe un punto (ej. ancla de un anillo QTE) dentro de la zona segura activa.
 * @param {number} x
 * @param {number} y
 * @param {ReturnType<typeof computeSafeZoneRect>} rect
 * @param {number} [paddingPx=48]
 * @returns {{ x: number, y: number }}
 */
export function clampPointToSafeZone(x, y, rect, paddingPx = 48) {
  const minX = rect.safeX + paddingPx;
  const maxX = Math.max(minX, rect.safeX + rect.safeWidth - paddingPx);
  const minY = rect.safeY + paddingPx;
  const maxY = Math.max(minY, rect.safeY + rect.safeHeight - paddingPx);
  return {
    x: Math.max(minX, Math.min(maxX, x)),
    y: Math.max(minY, Math.min(maxY, y))
  };
}

export class SafeZoneLayout {
  /**
   * @param {Object} [options]
   * @param {HTMLElement|null} [options.safeZoneEl]
   * @param {number} [options.safeZoneScale=0.9]
   * @param {Window|null} [options.win]
   */
  constructor({ safeZoneEl = null, safeZoneScale = 0.9, win = typeof window !== 'undefined' ? window : null } = {}) {
    this.safeZoneEl = safeZoneEl;
    this.safeZoneScale = safeZoneScale;
    this._win = win;
    this.rect = computeSafeZoneRect(win?.innerWidth || 1920, win?.innerHeight || 1080, { safeZoneScale });
    this._listeners = new Set();
    this._onResize = () => this.refresh();
    if (this._win && typeof this._win.addEventListener === 'function') {
      this._win.addEventListener('resize', this._onResize, { passive: true });
      this._win.addEventListener('orientationchange', this._onResize, { passive: true });
    }
    this.refresh();
  }

  /** @param {HTMLElement|null} el */
  attachElement(el) {
    this.safeZoneEl = el;
    this.refresh();
  }

  /** @param {number} scale */
  setSafeZoneScale(scale) {
    this.safeZoneScale = Math.max(0.85, Math.min(1.0, Number(scale) || 0.9));
    this.refresh();
  }

  /** Recalcula la geometría y actualiza CSS custom properties de la capa Safe Zone. */
  refresh() {
    const w = this._win?.innerWidth || 1920;
    const h = this._win?.innerHeight || 1080;
    const insets = this._readSafeAreaInsets();
    this.rect = computeSafeZoneRect(w, h, { safeZoneScale: this.safeZoneScale, insets });

    if (this.safeZoneEl && this.safeZoneEl.style) {
      this.safeZoneEl.style.setProperty('--sz-left', `${this.rect.safeX}px`);
      this.safeZoneEl.style.setProperty('--sz-top', `${this.rect.safeY}px`);
      this.safeZoneEl.style.setProperty('--sz-width', `${this.rect.safeWidth}px`);
      this.safeZoneEl.style.setProperty('--sz-height', `${this.rect.safeHeight}px`);
      this.safeZoneEl.dataset.ultrawide = this.rect.isUltrawide ? 'true' : 'false';
      this.safeZoneEl.dataset.portrait = this.rect.isPortrait ? 'true' : 'false';
    }
    for (const cb of this._listeners) cb(this.rect);
    return this.rect;
  }

  /** @private */
  _readSafeAreaInsets() {
    if (!this._win || typeof this._win.getComputedStyle !== 'function' || !this._win.document?.documentElement) {
      return { top: 0, right: 0, bottom: 0, left: 0 };
    }
    const cs = this._win.getComputedStyle(this._win.document.documentElement);
    const num = (prop) => parseFloat(cs.getPropertyValue(prop)) || 0;
    return {
      top: num('--safe-area-inset-top'),
      right: num('--safe-area-inset-right'),
      bottom: num('--safe-area-inset-bottom'),
      left: num('--safe-area-inset-left')
    };
  }

  /** @param {(rect: Object) => void} cb @returns {() => void} */
  subscribe(cb) {
    this._listeners.add(cb);
    return () => this._listeners.delete(cb);
  }

  destroy() {
    if (this._win && typeof this._win.removeEventListener === 'function') {
      this._win.removeEventListener('resize', this._onResize);
      this._win.removeEventListener('orientationchange', this._onResize);
    }
  }
}
