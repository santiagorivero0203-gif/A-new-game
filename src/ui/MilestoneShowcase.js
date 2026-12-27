/**
 * @module MilestoneShowcase
 * @description Presentación visual a pantalla completa con fondo atmosférico oscuro (`#0D131C`)
 * y animación SVG/CSS dedicada para hitos e interacciones importantes (Atalayas encendiéndose,
 * Cofres abriéndose con tesoro, Reliquias y Recompensas de Mazmorra) evitando cuadros de diálogo invasivos.
 * @author Be a Legend Team
 * @version 1.0.0
 */

export class MilestoneShowcase {
  constructor() {
    this.backdrop = null;
    this.stageEl = null;
    this.eyebrowEl = null;
    this.titleEl = null;
    this.subEl = null;
    this.hintEl = null;
    this.isOpen = false;
    this._canDismiss = false;
    this._dismissTimer = null;
    this._autoCloseTimer = null;
    this._onCloseCb = null;
    this._ensureDOM();
  }

  /** @private */
  _ensureDOM() {
    if (typeof document === 'undefined') return;
    let el = document.getElementById('milestone-showcase-overlay');
    if (!el) {
      el = document.createElement('div');
      el.id = 'milestone-showcase-overlay';
      el.className = 'milestone-showcase-overlay hidden';
      el.setAttribute('role', 'dialog');
      el.setAttribute('aria-modal', 'true');
      el.innerHTML = `
        <div class="ms-ambient-grid" aria-hidden="true"></div>
        <div class="ms-ambient-glow" aria-hidden="true"></div>
        <div class="ms-content-card">
          <div id="ms-eyebrow" class="ms-eyebrow">HITO DESCUBIERTO</div>
          <div id="ms-stage" class="ms-stage" aria-hidden="true"></div>
          <h2 id="ms-title" class="ms-title">ATALAYA SINCRONIZADA</h2>
          <p id="ms-sub" class="ms-sub"></p>
          <div id="ms-hint" class="ms-hint">Toca o pulsa cualquier tecla para continuar</div>
        </div>
      `;
      const container = document.getElementById('ui-overlay') || document.body;
      container.appendChild(el);
    }
    this.backdrop = el;
    this.stageEl = el.querySelector('#ms-stage');
    this.eyebrowEl = el.querySelector('#ms-eyebrow');
    this.titleEl = el.querySelector('#ms-title');
    this.subEl = el.querySelector('#ms-sub');
    this.hintEl = el.querySelector('#ms-hint');

    const closeHandler = (e) => {
      if (!this.isOpen || !this._canDismiss) return;
      if (e) {
        e.preventDefault();
        e.stopPropagation();
      }
      this.close();
    };
    el.addEventListener('click', closeHandler);
    el.addEventListener('touchend', closeHandler, { passive: false });
    window.addEventListener('keydown', (e) => {
      if (!this.isOpen || !this._canDismiss) return;
      if (['Escape', 'Space', 'Enter', 'KeyE'].includes(e.code)) {
        e.preventDefault();
        this.close();
      }
    });
  }

  /**
   * Construye la escena SVG animada acorde al tipo de objeto interactuado.
   * @private
   */
  _buildArtwork(kind, accent) {
    if (kind === 'watchtower') {
      return `
        <svg class="ms-svg ms-svg-watchtower" viewBox="0 0 220 180" fill="none" xmlns="http://www.w3.org/2000/svg">
          <circle class="ms-pulse-ring r1" cx="110" cy="46" r="22" stroke="${accent}" stroke-width="2" />
          <circle class="ms-pulse-ring r2" cx="110" cy="46" r="38" stroke="${accent}" stroke-width="1.5" />
          <circle class="ms-pulse-ring r3" cx="110" cy="46" r="56" stroke="${accent}" stroke-width="1" />
          <path d="M52 158 H168" stroke="#2F4054" stroke-width="3" stroke-linecap="round" />
          <path class="ms-tower-body" d="M84 156 L92 66 H128 L136 156 Z" fill="#192330" stroke="#94A3B8" stroke-width="2.2" />
          <path d="M80 66 L110 48 L140 66 Z" fill="#223041" stroke="${accent}" stroke-width="2.2" stroke-linejoin="round" />
          <path class="ms-tower-runes" d="M110 144 V82 M100 116 H120 M103 98 H117" stroke="${accent}" stroke-width="2.5" stroke-linecap="round" />
          <circle class="ms-beacon-core" cx="110" cy="44" r="10" fill="${accent}" />
          <circle class="ms-beacon-halo" cx="110" cy="44" r="18" fill="${accent}" opacity="0.28" />
        </svg>
      `;
    }

    if (kind === 'treasure_chest') {
      return `
        <svg class="ms-svg ms-svg-chest" viewBox="0 0 220 180" fill="none" xmlns="http://www.w3.org/2000/svg">
          <ellipse cx="110" cy="148" rx="64" ry="12" fill="rgba(0,0,0,0.45)" />
          <g class="ms-chest-rays">
            <polygon points="110,86 72,22 96,22" fill="${accent}" opacity="0.22" />
            <polygon points="110,86 124,22 148,22" fill="${accent}" opacity="0.22" />
            <polygon points="110,86 100,16 120,16" fill="#FEF08A" opacity="0.34" />
          </g>
          <rect x="64" y="92" width="92" height="52" rx="5" fill="#6B4423" stroke="#0D131C" stroke-width="3" />
          <rect x="70" y="96" width="80" height="12" fill="#1E1510" />
          <rect x="74" y="92" width="8" height="52" fill="#D4A349" />
          <rect x="138" y="92" width="8" height="52" fill="#D4A349" />
          <g class="ms-chest-lid">
            <path d="M62 92 C62 66 158 66 158 92 Z" fill="#8A5A32" stroke="#0D131C" stroke-width="3" />
            <rect x="74" y="74" width="8" height="18" fill="#D4A349" />
            <rect x="138" y="74" width="8" height="18" fill="#D4A349" />
            <rect x="103" y="84" width="14" height="12" rx="2" fill="#FACC15" stroke="#0D131C" stroke-width="2" />
          </g>
          <g class="ms-chest-loot">
            <polygon points="110,42 122,58 110,74 98,58" fill="${accent}" stroke="#FEF08A" stroke-width="2" />
            <circle cx="88" cy="56" r="3" fill="#FEF08A" />
            <circle cx="134" cy="50" r="2.5" fill="#FEF08A" />
          </g>
        </svg>
      `;
    }

    // relic / dungeon_reward / shrine
    return `
      <svg class="ms-svg ms-svg-relic" viewBox="0 0 220 180" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle class="ms-pulse-ring r1" cx="110" cy="90" r="46" stroke="${accent}" stroke-width="1.8" stroke-dasharray="6 5" />
        <circle class="ms-pulse-ring r2" cx="110" cy="90" r="64" stroke="#94A3B8" stroke-width="1.2" />
        <polygon class="ms-relic-gem" points="110,36 146,90 110,144 74,90" fill="#192330" stroke="${accent}" stroke-width="3" />
        <polygon points="110,54 132,90 110,126 88,90" fill="${accent}" opacity="0.28" />
        <circle class="ms-beacon-core" cx="110" cy="90" r="10" fill="${accent}" />
      </svg>
    `;
  }

  /**
   * Abre la presentación animada en pantalla completa.
   * @param {{ kind?: 'watchtower'|'treasure_chest'|'relic', eyebrow?: string, title?: string, subtitle?: string, accent?: string, isMobile?: boolean, autoCloseMs?: number, onClose?: Function }} opts
   */
  show(opts = {}) {
    if (!this.backdrop) this._ensureDOM();
    const kind = opts.kind || 'relic';
    const accent = opts.accent || '#D4A349';

    this.backdrop.style.setProperty('--ms-accent', accent);
    if (this.eyebrowEl) this.eyebrowEl.textContent = opts.eyebrow || 'REVELACIÓN';
    if (this.titleEl) this.titleEl.textContent = opts.title || 'HITO COMPLETADO';
    if (this.subEl) {
      this.subEl.textContent = opts.subtitle || '';
      this.subEl.style.display = opts.subtitle ? '' : 'none';
    }
    if (this.hintEl) {
      this.hintEl.textContent = opts.isMobile
        ? 'Toca para continuar'
        : 'Clic o pulsa [Espacio] / [Esc] para continuar';
    }
    if (this.stageEl) {
      this.stageEl.innerHTML = this._buildArtwork(kind, accent);
    }

    this._onCloseCb = typeof opts.onClose === 'function' ? opts.onClose : null;
    this.isOpen = true;
    this._canDismiss = false;
    this.backdrop.classList.remove('hidden');
    // Reiniciar animaciones SVG
    this.backdrop.classList.remove('is-active');
    void this.backdrop.offsetWidth;
    this.backdrop.classList.add('is-active');

    clearTimeout(this._dismissTimer);
    clearTimeout(this._autoCloseTimer);
    this._dismissTimer = setTimeout(() => {
      this._canDismiss = true;
    }, 480);

    const autoMs = typeof opts.autoCloseMs === 'number' ? opts.autoCloseMs : 3800;
    if (autoMs > 0) {
      this._autoCloseTimer = setTimeout(() => {
        if (this.isOpen) this.close();
      }, autoMs);
    }
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this._canDismiss = false;
    clearTimeout(this._dismissTimer);
    clearTimeout(this._autoCloseTimer);
    if (this.backdrop) {
      this.backdrop.classList.remove('is-active');
      this.backdrop.classList.add('hidden');
    }
    const cb = this._onCloseCb;
    this._onCloseCb = null;
    if (cb) cb();
  }
}
