/**
 * @module UnchartedJournalOverlay
 * @description Diario de Campo 3D Pixel-Art de Santi (*Be a Legend*):
 * - Marco de libro pixel-art con cubierta de cuero cosido, esquinas en latón `#C8A25A`,
 *   lomo central sombreado y grosor real de páginas apiladas.
 * - Paso de página 3D animado (`380 ms`) con sombra dinámica en el pliegue central.
 * - **Revelado progresivo a lápiz sobre `<canvas>` (`1 500 ms`)**: procesa cada lámina real
 *   (`public/assets/journal/*.png`) extrayendo puro trazo de grafito sepia `#2B241D` en canal alfa
 *   transparente (sin recuadros blancos pegados ni garabatos SVG primitivos) y la traza progresivamente
 *   (primero contornos oscuros, luego sombreado) seguida por una **punta de lápiz pixel-art animada**.
 * @author Be a Legend Team
 * @version 2.0.0
 */

import { formatJournalWorldName } from '../systems/JournalSystem.js';
import { easeInOutCubic } from '../render/EasingLut.js';

const JOURNAL_SKETCH_MAP = {
  relic_arch: '/assets/journal/relic_arch.png',
  root_spiral: '/assets/journal/root_spiral.png',
  forge_crown: '/assets/journal/forge_crown.png',
  sun_seal: '/assets/journal/sun_seal.png',
  bestiary_hound: '/assets/journal/bestiary_hound.png',
  bestiary_tank: '/assets/journal/bestiary_tank.png',
  bestiary_artillery: '/assets/journal/bestiary_artillery.png',
  bestiary_boss: '/assets/journal/bestiary_boss.png'
};

/** Caché en memoria de capas de grafito pre-extraídas (contorno + sombreado) por URL */
const _graphiteLayersCache = new Map();

export class UnchartedJournalOverlay {
  constructor() {
    this.backdrop = null;
    this.bookEl = null;
    this.sketchCanvas = null;
    this.sketchCtx = null;
    this.isOpen = false;
    this.pages = [];
    this.pageIndex = 0;
    this._isMobile = false;
    this._onCloseCb = null;
    this._audioManager = null;
    this._touchStartX = 0;
    this._touchStartY = 0;
    this._rafId = null;
    this._revealT = 0;
    this._activeLayers = null;
    this._flipTimer = null;
    this._ensureDOM();
  }

  /** @private */
  _ensureDOM() {
    if (typeof document === 'undefined') return;
    let el = document.getElementById('uncharted-journal-overlay');
    if (!el) {
      el = document.createElement('div');
      el.id = 'uncharted-journal-overlay';
      el.className = 'uncharted-journal-overlay hidden';
      el.setAttribute('role', 'dialog');
      el.setAttribute('aria-modal', 'true');
      el.setAttribute('aria-label', 'Diario de Campo de Santi');
      el.innerHTML = `
        <div class="uj-desk-backdrop">
          <div class="uj-topbar">
            <div class="uj-topbar-title">
              <span class="uj-eyebrow">DIARIO DE CAMPO</span>
              <strong id="uj-page-counter">LÁMINA 1 / 1</strong>
            </div>
            <div class="uj-topbar-actions">
              <button type="button" id="uj-redraw-btn" class="uj-redraw-btn" title="Volver a trazar boceto">
                <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
                <span>TRAZAR</span>
              </button>
              <button type="button" id="uj-close-btn" class="uj-close-btn" aria-label="Cerrar Diario">
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                <span id="uj-close-label">CERRAR [O]</span>
              </button>
            </div>
          </div>

          <div class="uj-stage-row">
            <button type="button" id="uj-prev-btn" class="uj-nav-arrow prev" aria-label="Página Anterior">
              <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
            </button>

            <div class="uj-book-3d-frame">
              <div class="uj-leather-corner tl" aria-hidden="true"></div>
              <div class="uj-leather-corner tr" aria-hidden="true"></div>
              <div class="uj-leather-corner bl" aria-hidden="true"></div>
              <div class="uj-leather-corner br" aria-hidden="true"></div>
              <div class="uj-page-stack-left" aria-hidden="true"></div>
              <div class="uj-page-stack-right" aria-hidden="true"></div>
              <div class="uj-ribbon-bookmark" aria-hidden="true"></div>

              <div id="uj-book" class="uj-book uj-pixel-book">
                <div class="uj-page uj-page-left">
                  <div id="uj-chapter-tag" class="uj-chapter-tag">CRÓNICA DE EXPEDICIÓN</div>
                  <h2 id="uj-entry-title" class="uj-entry-title">El Despertar del Brazalete</h2>
                  <div id="uj-world-tag" class="uj-world-tag">Claro de las Reliquias</div>
                  <p id="uj-entry-body" class="uj-entry-body"></p>
                  <div id="uj-margin-note" class="uj-margin-note"></div>
                </div>
                <div class="uj-spine-shadow" aria-hidden="true"></div>
                <div class="uj-page uj-page-right">
                  <div class="uj-sketch-header">
                    <span id="uj-sketch-label">ESTUDIO A GRAFITO</span>
                    <span id="uj-phase-label">ALBA</span>
                  </div>
                  <div class="uj-pencil-stage">
                    <canvas id="uj-pencil-canvas" class="uj-pencil-canvas" width="280" height="240"></canvas>
                    <img id="uj-sketch-img" class="uj-sketch-img-hidden" src="/assets/journal/relic_arch.png" alt="Boceto del Diario" />
                  </div>
                  <div id="uj-sketch-caption" class="uj-sketch-caption">Apunte trazado sobre pergamino.</div>
                </div>
              </div>
            </div>

            <button type="button" id="uj-next-btn" class="uj-nav-arrow next" aria-label="Página Siguiente">
              <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
            </button>
          </div>

          <div id="uj-footer-hint" class="uj-footer-hint">Usa [←] / [→] o las flechas laterales para pasar página</div>
        </div>
      `;
      const container = document.getElementById('ui-overlay') || document.body;
      container.appendChild(el);
    }

    this.backdrop = el;
    this.bookEl = el.querySelector('#uj-book');
    this.sketchCanvas = el.querySelector('#uj-pencil-canvas');
    this.sketchCtx = this.sketchCanvas ? this.sketchCanvas.getContext('2d') : null;

    el.querySelector('#uj-close-btn')?.addEventListener('click', () => this.close());
    el.querySelector('#uj-prev-btn')?.addEventListener('click', () => this.turnPage(-1));
    el.querySelector('#uj-next-btn')?.addEventListener('click', () => this.turnPage(1));
    el.querySelector('#uj-redraw-btn')?.addEventListener('click', () => this._startPencilReveal(true));

    if (this.bookEl) {
      this.bookEl.addEventListener('touchstart', (e) => {
        if (!this.isOpen || !e.changedTouches?.[0]) return;
        this._touchStartX = e.changedTouches[0].clientX;
        this._touchStartY = e.changedTouches[0].clientY;
      }, { passive: true });
      this.bookEl.addEventListener('touchend', (e) => {
        if (!this.isOpen || !e.changedTouches?.[0]) return;
        const dx = e.changedTouches[0].clientX - this._touchStartX;
        const dy = e.changedTouches[0].clientY - this._touchStartY;
        if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.2) {
          this.turnPage(dx < 0 ? 1 : -1);
        }
      }, { passive: true });
    }

    window.addEventListener('keydown', (e) => {
      if (!this.isOpen) return;
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        e.preventDefault();
        this.turnPage(-1);
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        e.preventDefault();
        this.turnPage(1);
      } else if (e.code === 'Escape' || e.code === 'KeyO') {
        e.preventDefault();
        this.close();
      }
    });
  }

  /** @private */
  _buildPages(journalSystem) {
    const out = [];
    if (journalSystem) {
      for (const c of (journalSystem.chronicle || [])) {
        out.push({
          tag: c.chapter || (c.isParallel ? 'HISTORIA PARALELA' : 'CRÓNICA DE CAMPO'),
          title: c.title,
          worldLabel: formatJournalWorldName(c.worldId),
          body: c.text,
          note: c.note || 'Apunte manuscrito al margen durante la travesía.',
          sketchImg: JOURNAL_SKETCH_MAP[c.sketchKind] || (c.worldId === 'marsh_of_spores' ? JOURNAL_SKETCH_MAP.root_spiral : c.worldId === 'ash_caldera' ? JOURNAL_SKETCH_MAP.forge_crown : JOURNAL_SKETCH_MAP.relic_arch),
          caption: `${formatJournalWorldName(c.worldId)} · Estudio a grafito`
        });
      }
      for (const s of (journalSystem.sketches || [])) {
        out.push({
          tag: 'BOCETO DE MURAL',
          title: s.title,
          worldLabel: formatJournalWorldName(s.worldId),
          body: s.hint || 'Inscripción antigua copiada directamente de la piedra tallada.',
          note: '«La geometría de los murales coincide con las ranuras del Brazalete.»',
          sketchImg: JOURNAL_SKETCH_MAP[s.svgKind] || JOURNAL_SKETCH_MAP.sun_seal,
          caption: `Lámina copiada · ${s.title}`
        });
      }
      for (const r of (journalSystem.relics || [])) {
        out.push({
          tag: 'RELIQUIA & VOTO',
          title: r.title,
          worldLabel: 'Legado del Vínculo',
          body: r.text,
          note: 'Sello grabado a tinta en la contraportada.',
          sketchImg: JOURNAL_SKETCH_MAP.sun_seal,
          caption: r.title
        });
      }
    }
    if (out.length === 0) {
      out.push({
        tag: 'DIARIO DE CAMPO',
        title: 'El Despertar del Brazalete',
        worldLabel: 'Claro de las Reliquias',
        body: 'Explora cabañas, murales antiguos y cámaras subterráneas para completar la historia paralela del Vínculo.',
        note: '«Cada trazo en este cuaderno guarda una pista olvidada.»',
        sketchImg: JOURNAL_SKETCH_MAP.relic_arch,
        caption: 'Brazalete del Vínculo · Boceto inicial'
      });
    }
    return out;
  }

  /**
   * Extrae dos capas limpias de grafito sepia (`#2B241D`) con fondo 100% transparente
   * a partir del PNG real: capa 1 (trazos oscuros de contorno) y capa 2 (sombreado fino).
   * Elimina cualquier borde cuadrado blanco/crema de la imagen fuente.
   * @private
   */
  _extractGraphiteLayers(img, targetW, targetH) {
    const key = `${img.src}_${targetW}x${targetH}`;
    if (_graphiteLayersCache.has(key)) return _graphiteLayersCache.get(key);

    const pad = 16;
    const drawW = targetW - pad * 2;
    const drawH = targetH - pad * 2;
    const iw = img.naturalWidth || 256;
    const ih = img.naturalHeight || 256;
    const scale = Math.min(drawW / iw, drawH / ih);
    const rw = Math.max(1, Math.round(iw * scale));
    const rh = Math.max(1, Math.round(ih * scale));
    const ox = Math.round((targetW - rw) * 0.5);
    const oy = Math.round((targetH - rh) * 0.5);

    const tmp = document.createElement('canvas');
    tmp.width = targetW;
    tmp.height = targetH;
    const tctx = tmp.getContext('2d', { willReadFrequently: true });
    tctx.fillStyle = '#FFFFFF';
    tctx.fillRect(0, 0, targetW, targetH);
    tctx.drawImage(img, ox, oy, rw, rh);

    const srcData = tctx.getImageData(0, 0, targetW, targetH).data;
    const outlineCanvas = document.createElement('canvas');
    outlineCanvas.width = targetW;
    outlineCanvas.height = targetH;
    const octx = outlineCanvas.getContext('2d');
    const oImg = octx.createImageData(targetW, targetH);

    const shadeCanvas = document.createElement('canvas');
    shadeCanvas.width = targetW;
    shadeCanvas.height = targetH;
    const sctx = shadeCanvas.getContext('2d');
    const sImg = sctx.createImageData(targetW, targetH);

    // Extraer grafito por luminancia normalizada al tono sepia #2B241D (43, 36, 29)
    for (let i = 0; i < srcData.length; i += 4) {
      const lum = (srcData[i] * 0.299 + srcData[i + 1] * 0.587 + srcData[i + 2] * 0.114) / 255;
      // Descartar papel de fondo (lum > 0.87) para transparencia limpia
      if (lum >= 0.87) continue;
      const darkness = Math.min(1, (0.87 - lum) / 0.62);
      if (lum < 0.56) {
        oImg.data[i] = 43;
        oImg.data[i + 1] = 36;
        oImg.data[i + 2] = 29;
        oImg.data[i + 3] = Math.round(Math.min(1, darkness * 1.15) * 245);
      } else {
        sImg.data[i] = 62;
        sImg.data[i + 1] = 52;
        sImg.data[i + 2] = 42;
        sImg.data[i + 3] = Math.round(darkness * 195);
      }
    }
    octx.putImageData(oImg, 0, 0);
    sctx.putImageData(sImg, 0, 0);

    const result = { outline: outlineCanvas, shade: shadeCanvas, ox, oy, rw, rh };
    _graphiteLayersCache.set(key, result);
    return result;
  }

  /**
   * Inicia el revelado progresivo a lápiz sobre `#uj-pencil-canvas` (`1 500 ms`).
   * Respeta `prefers-reduced-motion` mostrando el boceto limpio al instante.
   * @private
   */
  _startPencilReveal(forceAnimate = false) {
    if (this._rafId) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
    const reduced = !forceAnimate && typeof window !== 'undefined'
      && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this._revealT = reduced ? 1 : 0;

    if (reduced) {
      this._drawPencilFrame(1);
      return;
    }

    let lastTs = performance.now();
    const duration = 1.55;
    const tick = (now) => {
      if (!this.isOpen) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      this._revealT = Math.min(1, this._revealT + dt / duration);
      this._drawPencilFrame(this._revealT);
      if (this._revealT < 1) {
        this._rafId = requestAnimationFrame(tick);
      } else {
        this._rafId = null;
      }
    };
    this._rafId = requestAnimationFrame(tick);
  }

  /**
   * Dibuja un fotograma del revelado a lápiz: primero líneas de contorno (`0..0.62`),
   * luego sombreado (`0.32..1.0`) con barrido diagonal y punta de lápiz pixel-art animada.
   * @private
   */
  _drawPencilFrame(t) {
    const ctx = this.sketchCtx;
    const canvas = this.sketchCanvas;
    if (!ctx || !canvas) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Rejilla sutil de cuaderno de campo (líneas tenues sepia)
    ctx.fillStyle = 'rgba(139, 112, 82, 0.10)';
    for (let gx = 16; gx < w; gx += 16) ctx.fillRect(gx, 8, 1, h - 16);
    for (let gy = 16; gy < h; gy += 16) ctx.fillRect(8, gy, w - 16, 1);

    // Esquinas de encuadre dibujadas a regla
    ctx.fillStyle = 'rgba(110, 86, 62, 0.35)';
    ctx.fillRect(10, 10, 12, 1); ctx.fillRect(10, 10, 1, 12);
    ctx.fillRect(w - 22, 10, 12, 1); ctx.fillRect(w - 11, 10, 1, 12);
    ctx.fillRect(10, h - 11, 12, 1); ctx.fillRect(10, h - 22, 1, 12);
    ctx.fillRect(w - 22, h - 11, 12, 1); ctx.fillRect(w - 11, h - 22, 1, 12);

    const layers = this._activeLayers;
    if (!layers) return;

    const pOut = Math.min(1, easeInOutCubic(t / 0.65));
    const pShade = Math.max(0, Math.min(1, (t - 0.30) / 0.70));

    // 1. Capa de contornos (barrido diagonal orgánico u + 0.35v)
    if (pOut > 0) {
      ctx.save();
      ctx.beginPath();
      const diag = (w + h * 0.45) * pOut;
      ctx.moveTo(0, 0);
      ctx.lineTo(diag, 0);
      ctx.lineTo(diag - h * 0.45, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(layers.outline, 0, 0);
      ctx.restore();
    }

    // 2. Capa de sombreado grafito progresivo
    if (pShade > 0) {
      ctx.save();
      ctx.beginPath();
      const diagS = (w + h * 0.45) * easeInOutCubic(pShade);
      ctx.moveTo(0, 0);
      ctx.lineTo(diagS, 0);
      ctx.lineTo(diagS - h * 0.45, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.clip();
      ctx.globalAlpha = 0.35 + pShade * 0.65;
      ctx.drawImage(layers.shade, 0, 0);
      ctx.restore();
    }

    // 3. Punta de lápiz pixel-art animada siguiendo la frontera activa del trazo (desaparece al terminar)
    if (t > 0.01 && t < 0.98) {
      const activeP = t < 0.64 ? pOut : easeInOutCubic(pShade);
      const osc = Math.sin(t * Math.PI * 2 * 11.5);
      const tipX = Math.round(layers.ox + activeP * layers.rw + osc * 9);
      const tipY = Math.round(layers.oy + (0.18 + (1 - Math.abs(osc)) * 0.62) * layers.rh + Math.cos(t * 28) * 6);
      const cx = Math.max(16, Math.min(w - 28, tipX));
      const cy = Math.max(24, Math.min(h - 16, tipY));

      // Pequeña traza de grafito recién depositada bajo la punta
      ctx.fillStyle = 'rgba(43, 36, 29, 0.55)';
      ctx.fillRect(cx - 3, cy + 1, 4, 1);
      ctx.fillRect(cx - 1, cy - 1, 2, 2);

      // Lápiz de madera pixel-art inclinado a 45° hacia arriba-derecha
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-0.78);
      // Punta grafito
      ctx.fillStyle = '#1E1A16';
      ctx.fillRect(0, -1, 4, 2);
      // Cono de madera afilada
      ctx.fillStyle = '#D9B98B';
      ctx.fillRect(4, -3, 6, 6);
      // Cuerpo hexagonal de madera oscura/latón
      ctx.fillStyle = '#0D131C';
      ctx.fillRect(10, -4, 34, 8);
      ctx.fillStyle = '#6B4423';
      ctx.fillRect(11, -3, 32, 6);
      ctx.fillStyle = '#9E6B40';
      ctx.fillRect(11, -3, 32, 2);
      // Casquillo de latón y borrador
      ctx.fillStyle = '#C8A25A';
      ctx.fillRect(41, -3, 5, 6);
      ctx.fillStyle = '#B8734B';
      ctx.fillRect(46, -3, 4, 6);
      ctx.restore();
    }
  }

  /**
   * Abre el Diario 3D en pantalla completa.
   */
  open({ journalSystem, worldClock, isMobile = false, audioManager = null, targetId = null, startAtEnd = false, onClose = null } = {}) {
    if (!this.backdrop) this._ensureDOM();
    this._isMobile = Boolean(isMobile);
    this._audioManager = audioManager;
    this._onCloseCb = typeof onClose === 'function' ? onClose : null;

    if (journalSystem && typeof journalSystem.markAllRead === 'function') {
      journalSystem.markAllRead();
    }

    this.pages = this._buildPages(journalSystem);
    if (targetId && journalSystem) {
      const idx = this.pages.findIndex((p) => p.title === targetId);
      this.pageIndex = idx >= 0 ? idx : 0;
    } else if (startAtEnd) {
      this.pageIndex = Math.max(0, this.pages.length - 1);
    } else {
      this.pageIndex = Math.max(0, Math.min(this.pages.length - 1, this.pageIndex || 0));
    }

    const phaseLabel = worldClock?.getPhaseInfo?.()?.label || 'Alba';
    const phaseEl = this.backdrop.querySelector('#uj-phase-label');
    if (phaseEl) phaseEl.textContent = String(phaseLabel).toUpperCase();

    const closeLbl = this.backdrop.querySelector('#uj-close-label');
    if (closeLbl) closeLbl.textContent = this._isMobile ? 'CERRAR' : 'CERRAR [O]';

    const hintEl = this.backdrop.querySelector('#uj-footer-hint');
    if (hintEl) {
      hintEl.textContent = this._isMobile
        ? 'Desliza la página o toca las flechas laterales para avanzar'
        : 'Usa [←] / [→] o las flechas laterales para pasar página';
    }

    this.isOpen = true;
    this.backdrop.classList.remove('hidden');
    this._renderCurrentPage(0);
    if (this._audioManager && typeof this._audioManager.playPageTurn === 'function') {
      this._audioManager.playPageTurn();
    }
  }

  /**
   * Pasa de página con animación 3D de giro (`380 ms`) y relanza el trazado a lápiz.
   * @param {number} dir - `-1` anterior, `+1` siguiente
   */
  turnPage(dir) {
    if (!this.isOpen || this.pages.length <= 1) return;
    const next = Math.max(0, Math.min(this.pages.length - 1, this.pageIndex + dir));
    if (next === this.pageIndex) return;
    this.pageIndex = next;
    if (this._audioManager && typeof this._audioManager.playPageTurn === 'function') {
      this._audioManager.playPageTurn();
    }
    this._renderCurrentPage(dir);
  }

  /** @private */
  _renderCurrentPage(turnDir = 0) {
    const page = this.pages[this.pageIndex] || this.pages[0];
    if (!page || !this.backdrop) return;

    const counter = this.backdrop.querySelector('#uj-page-counter');
    if (counter) counter.textContent = `LÁMINA ${this.pageIndex + 1} / ${this.pages.length}`;

    const setText = (sel, txt) => {
      const n = this.backdrop.querySelector(sel);
      if (n) n.textContent = txt || '';
    };
    setText('#uj-chapter-tag', page.tag);
    setText('#uj-entry-title', page.title);
    setText('#uj-world-tag', page.worldLabel);
    setText('#uj-entry-body', page.body);
    setText('#uj-margin-note', page.note);
    setText('#uj-sketch-caption', page.caption);

    const prevBtn = this.backdrop.querySelector('#uj-prev-btn');
    const nextBtn = this.backdrop.querySelector('#uj-next-btn');
    if (prevBtn) prevBtn.disabled = this.pageIndex <= 0;
    if (nextBtn) nextBtn.disabled = this.pageIndex >= this.pages.length - 1;

    // Animación 3D de giro de página
    if (this.bookEl && turnDir !== 0) {
      this.bookEl.classList.remove('is-turning-next', 'is-turning-prev');
      void this.bookEl.offsetWidth;
      this.bookEl.classList.add(turnDir > 0 ? 'is-turning-next' : 'is-turning-prev');
      clearTimeout(this._flipTimer);
      this._flipTimer = setTimeout(() => {
        this.bookEl?.classList.remove('is-turning-next', 'is-turning-prev');
      }, 390);
    }

    // Cargar lámina real, extraer grafito transparente y lanzar trazado a lápiz
    const imgEl = this.backdrop.querySelector('#uj-sketch-img');
    const targetSrc = page.sketchImg || JOURNAL_SKETCH_MAP.relic_arch;
    this._activeLayers = null;

    const beginWithImg = (loadedImg) => {
      if (!this.isOpen || !this.sketchCanvas) return;
      try {
        this._activeLayers = this._extractGraphiteLayers(loadedImg, this.sketchCanvas.width, this.sketchCanvas.height);
      } catch (_) {
        this._activeLayers = null;
      }
      this._startPencilReveal(false);
    };

    if (imgEl) {
      imgEl.onload = () => beginWithImg(imgEl);
      if (imgEl.getAttribute('src') === targetSrc && imgEl.complete && imgEl.naturalWidth > 0) {
        beginWithImg(imgEl);
      } else {
        imgEl.setAttribute('src', targetSrc);
        if (imgEl.complete && imgEl.naturalWidth > 0) beginWithImg(imgEl);
      }
    }
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    if (this._rafId) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
    clearTimeout(this._flipTimer);
    if (this.backdrop) this.backdrop.classList.add('hidden');
    const cb = this._onCloseCb;
    this._onCloseCb = null;
    if (cb) cb();
  }
}
