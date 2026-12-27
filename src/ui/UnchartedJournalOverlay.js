/**
 * @module UnchartedJournalOverlay
 * @description Diario de Campo a pantalla completa estilo *Uncharted* para *Be a Legend*:
 * pergamino limpio sin clutter ni IDs técnicos, garabatos vectoriales que se dibujan
 * trazo a trazo sobre la página, historia paralela secuencial, e interfaz adaptativa:
 * - PC: flechas laterales y teclas [←] / [→] + [Esc]/[O].
 * - Móvil: deslizamiento táctil (swipe) y zonas laterales de paso de página.
 * @author Be a Legend Team
 * @version 1.0.0
 */

import { formatJournalWorldName } from '../systems/JournalSystem.js';

const JOURNAL_SKETCH_MAP = {
  relic_arch: '/assets/journal/relic_arch.png',
  root_spiral: '/assets/journal/root_spiral.png',
  forge_crown: '/assets/journal/forge_crown.png',
  sun_seal: '/assets/journal/sun_seal.png'
};

/**
 * Garabatos vectoriales animados que se dibujan trazo a trazo (`stroke-dashoffset`)
 * sobre el pergamino en el estilo editorial de las cinemáticas iniciales.
 */
const DOODLE_PATHS = {
  arch: `
    <path class="uj-doodle-path d1" d="M34 128 L34 62 Q34 22 70 22 Q106 22 106 62 L106 128" />
    <path class="uj-doodle-path d2" d="M46 128 L46 66 Q46 36 70 36 Q94 36 94 66 L94 128" />
    <path class="uj-doodle-path d3" d="M70 50 L82 72 L70 94 L58 72 Z" />
    <path class="uj-doodle-path d4" d="M22 128 L118 128 M56 44 L44 30 M84 44 L96 30" />
  `,
  flame: `
    <path class="uj-doodle-path d1" d="M70 20 C52 44 42 64 42 86 A28 28 0 0 0 98 86 C98 62 84 44 70 20 Z" />
    <path class="uj-doodle-path d2" d="M70 54 C60 68 56 78 56 90 A14 14 0 0 0 84 90 C84 78 78 66 70 54 Z" />
    <path class="uj-doodle-path d3" d="M34 122 Q70 112 106 122 M44 34 L52 42 M96 34 L88 42" />
  `,
  spiral: `
    <path class="uj-doodle-path d1" d="M70 76 C70 64 84 64 84 76 C84 94 56 94 56 74 C56 48 98 48 98 76 C98 110 40 110 40 72 C40 34 108 32 110 74" />
    <path class="uj-doodle-path d2" d="M34 124 Q54 104 70 116 Q86 128 108 106" />
    <path class="uj-doodle-path d3" d="M52 28 Q62 20 72 28 M82 24 Q92 18 100 28" />
  `,
  anvil: `
    <path class="uj-doodle-path d1" d="M26 62 L114 62 L100 84 L84 84 L88 116 L52 116 L56 84 L40 84 Z" />
    <path class="uj-doodle-path d2" d="M36 116 L104 116 M60 44 L80 28 M70 24 L70 46" />
    <path class="uj-doodle-path d3" d="M46 36 L52 44 M94 36 L88 44" />
  `,
  astrolabe: `
    <circle class="uj-doodle-path d1" cx="70" cy="74" r="44" />
    <circle class="uj-doodle-path d2" cx="70" cy="74" r="28" />
    <path class="uj-doodle-path d3" d="M70 20 L70 128 M16 74 L124 74 M42 46 L98 102 M98 46 L42 102" />
    <circle class="uj-doodle-path d4" cx="70" cy="74" r="7" />
  `
};

export class UnchartedJournalOverlay {
  constructor() {
    this.backdrop = null;
    this.bookEl = null;
    this.isOpen = false;
    this.pages = [];
    this.pageIndex = 0;
    this._isMobile = false;
    this._onCloseCb = null;
    this._audioManager = null;
    this._touchStartX = 0;
    this._touchStartY = 0;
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
            <button type="button" id="uj-close-btn" class="uj-close-btn" aria-label="Cerrar Diario">
              <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
              <span id="uj-close-label">CERRAR [O]</span>
            </button>
          </div>

          <div class="uj-stage-row">
            <button type="button" id="uj-prev-btn" class="uj-nav-arrow prev" aria-label="Página Anterior">
              <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
            </button>

            <div id="uj-book" class="uj-book">
              <div class="uj-page uj-page-left">
                <div id="uj-chapter-tag" class="uj-chapter-tag">CRÓNICA DE EXPEDICIÓN</div>
                <h2 id="uj-entry-title" class="uj-entry-title">El Despertar del Brazalete</h2>
                <div id="uj-world-tag" class="uj-world-tag">Claro de las Reliquias</div>
                <p id="uj-entry-body" class="uj-entry-body"></p>
                <div id="uj-margin-note" class="uj-margin-note"></div>
              </div>
              <div class="uj-page uj-page-right">
                <div class="uj-sketch-header">
                  <span id="uj-sketch-label">BOCETO A LÁPIZ</span>
                  <span id="uj-phase-label">ALBA</span>
                </div>
                <div class="uj-doodle-canvas-box">
                  <svg id="uj-doodle-svg" class="uj-doodle-svg" viewBox="0 0 140 140" fill="none" xmlns="http://www.w3.org/2000/svg"></svg>
                  <img id="uj-sketch-img" class="uj-sketch-img" src="/assets/journal/relic_arch.png" alt="Boceto del Diario" />
                </div>
                <div id="uj-sketch-caption" class="uj-sketch-caption">Apunte trazado sobre pergamino.</div>
              </div>
            </div>

            <button type="button" id="uj-next-btn" class="uj-nav-arrow next" aria-label="Página Siguiente">
              <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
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

    el.querySelector('#uj-close-btn')?.addEventListener('click', () => this.close());
    el.querySelector('#uj-prev-btn')?.addEventListener('click', () => this.turnPage(-1));
    el.querySelector('#uj-next-btn')?.addEventListener('click', () => this.turnPage(1));

    // Soporte táctil por deslizamiento lateral (swipe)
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

  /**
   * Construye la lista unificada de páginas del Diario (Historia Paralela + Crónica + Bocetos + Reliquias).
   * @private
   */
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
          doodleKind: c.doodleKind || (c.worldId === 'marsh_of_spores' ? 'spiral' : c.worldId === 'ash_caldera' ? 'anvil' : c.worldId === 'astral_citadel' ? 'astrolabe' : 'arch'),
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
          doodleKind: s.svgKind === 'root_spiral' ? 'spiral' : s.svgKind === 'forge_crown' ? 'anvil' : s.svgKind === 'sun_seal' ? 'astrolabe' : 'arch',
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
          doodleKind: 'astrolabe',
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
        doodleKind: 'arch',
        sketchImg: JOURNAL_SKETCH_MAP.relic_arch,
        caption: 'Brazalete del Vínculo · Boceto inicial'
      });
    }
    return out;
  }

  /**
   * Abre el Diario en pantalla completa, opcionalmente apuntando a una página concreta por título/índice.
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
        : 'Usa [←] / [→] o las flechas laterales para pasar página · [Esc] para volver';
    }

    this.isOpen = true;
    this.backdrop.classList.remove('hidden');
    this.backdrop.classList.toggle('is-mobile', this._isMobile);
    this._renderPage();
    if (this._audioManager && typeof this._audioManager.playPageTurn === 'function') {
      this._audioManager.playPageTurn();
    }
  }

  turnPage(delta) {
    if (!this.isOpen || this.pages.length <= 1) return;
    const next = Math.max(0, Math.min(this.pages.length - 1, this.pageIndex + delta));
    if (next === this.pageIndex) return;
    this.pageIndex = next;
    this._renderPage();
    if (this._audioManager && typeof this._audioManager.playPageTurn === 'function') {
      this._audioManager.playPageTurn();
    }
  }

  /** @private */
  _renderPage() {
    const p = this.pages[this.pageIndex] || this.pages[0];
    if (!p || !this.backdrop) return;

    const setText = (sel, txt) => {
      const n = this.backdrop.querySelector(sel);
      if (n) n.textContent = txt;
    };
    setText('#uj-page-counter', `LÁMINA ${this.pageIndex + 1} / ${this.pages.length}`);
    setText('#uj-chapter-tag', p.tag);
    setText('#uj-entry-title', p.title);
    setText('#uj-world-tag', p.worldLabel);
    setText('#uj-entry-body', p.body);
    setText('#uj-margin-note', p.note);
    setText('#uj-sketch-caption', p.caption);

    const imgEl = this.backdrop.querySelector('#uj-sketch-img');
    if (imgEl && p.sketchImg) {
      imgEl.src = p.sketchImg;
      imgEl.alt = p.caption;
    }

    // Reiniciar animación de garabato dibujándose trazo por trazo sobre la página
    const doodleEl = this.backdrop.querySelector('#uj-doodle-svg');
    if (doodleEl) {
      doodleEl.innerHTML = DOODLE_PATHS[p.doodleKind] || DOODLE_PATHS.arch;
      doodleEl.classList.remove('is-drawing');
      void doodleEl.offsetWidth;
      doodleEl.classList.add('is-drawing');
    }

    if (this.bookEl) {
      this.bookEl.classList.remove('is-turning');
      void this.bookEl.offsetWidth;
      this.bookEl.classList.add('is-turning');
    }

    const prevBtn = this.backdrop.querySelector('#uj-prev-btn');
    const nextBtn = this.backdrop.querySelector('#uj-next-btn');
    if (prevBtn) prevBtn.disabled = this.pageIndex <= 0;
    if (nextBtn) nextBtn.disabled = this.pageIndex >= this.pages.length - 1;
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    if (this.backdrop) this.backdrop.classList.add('hidden');
    const cb = this._onCloseCb;
    this._onCloseCb = null;
    if (cb) cb();
  }
}
