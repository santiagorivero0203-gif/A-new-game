/**
 * @module ObjectActionModal
 * @description Menús personalizados con paleta clara y legible por tipo de objeto interactivo
 * (Hoguera de Campamento, Altar de Voto Centinela, Poste de Rutas), sustituyendo cuadros de diálogo genéricos.
 * @author Be a Legend Team
 * @version 1.0.0
 */

export class ObjectActionModal {
  constructor() {
    this.backdrop = null;
    this.isOpen = false;
    this._onCloseCb = null;
    this._ensureDOM();
  }

  /** @private */
  _ensureDOM() {
    if (typeof document === 'undefined') return;
    let el = document.getElementById('object-action-modal');
    if (!el) {
      el = document.createElement('div');
      el.id = 'object-action-modal';
      el.className = 'object-action-modal hidden';
      el.setAttribute('role', 'dialog');
      el.setAttribute('aria-modal', 'true');
      el.innerHTML = `
        <div class="oam-card">
          <div class="oam-header">
            <div class="oam-header-copy">
              <span id="oam-eyebrow" class="oam-eyebrow">OBJETO</span>
              <h3 id="oam-title" class="oam-title">Interacción</h3>
            </div>
            <button type="button" id="oam-close-btn" class="oam-close-btn" aria-label="Cerrar">
              <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
          </div>
          <div id="oam-body" class="oam-body"></div>
          <div id="oam-actions" class="oam-actions"></div>
        </div>
      `;
      const container = document.getElementById('ui-overlay') || document.body;
      container.appendChild(el);
    }
    this.backdrop = el;

    el.addEventListener('click', (e) => {
      if (e.target === el) this.close();
    });
    el.querySelector('#oam-close-btn')?.addEventListener('click', () => this.close());
    window.addEventListener('keydown', (e) => {
      if (this.isOpen && e.code === 'Escape') {
        e.preventDefault();
        this.close();
      }
    });
  }

  /**
   * Abre un menú personalizado para un objeto del mundo con botones de acción concretos.
   * @param {{ eyebrow: string, title: string, accent?: string, bodyHtml: string, actions: Array<{ label: string, primary?: boolean, onClick: Function }>, onClose?: Function }} cfg
   */
  open(cfg = {}) {
    if (!this.backdrop) this._ensureDOM();
    this._onCloseCb = typeof cfg.onClose === 'function' ? cfg.onClose : null;
    this.backdrop.style.setProperty('--oam-accent', cfg.accent || '#D4A349');

    const eyebrowEl = this.backdrop.querySelector('#oam-eyebrow');
    const titleEl = this.backdrop.querySelector('#oam-title');
    const bodyEl = this.backdrop.querySelector('#oam-body');
    const actionsEl = this.backdrop.querySelector('#oam-actions');

    if (eyebrowEl) eyebrowEl.textContent = cfg.eyebrow || 'OBJETO';
    if (titleEl) titleEl.textContent = cfg.title || 'Interacción';
    if (bodyEl) bodyEl.innerHTML = cfg.bodyHtml || '';
    if (actionsEl) {
      actionsEl.innerHTML = '';
      for (const act of (cfg.actions || [])) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `oam-btn ${act.primary ? 'is-primary' : 'is-secondary'}`;
        btn.textContent = act.label;
        btn.addEventListener('click', () => {
          const keepOpen = act.onClick && act.onClick() === true;
          if (!keepOpen) this.close();
        });
        actionsEl.appendChild(btn);
      }
    }

    this.isOpen = true;
    this.backdrop.classList.remove('hidden');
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
