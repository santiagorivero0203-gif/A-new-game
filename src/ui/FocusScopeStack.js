/**
 * @module FocusScopeStack
 * @description Pila determinista de ámbitos de foco modal (Critical Human-Review Path B):
 * - Al abrir un modal, guarda el elemento con foco previo, marca como `inert` las capas de fondo
 *   y mueve el foco automáticamente al primer control interactivo (o al `initialFocusSelector`,
 *   ej. el botón seguro Cancelar en diálogos destructivos).
 * - Atrapa `Tab` / `Shift+Tab` dentro del ámbito superior (*modal focus trapping*).
 * - Navegación direccional (flechas / D-Pad):
 *   - `'linear'` (`loop: true`): bucle cíclico en listas lineales simples.
 *   - `'grid'` (`loop: false`): sin bucle cíclico; selección espacial por bordes reales
 *     (`getBoundingClientRect()`) conforme a las guías modernas de navegación espacial.
 * - Al cerrar, restaura `inert` y devuelve el foco exactamente al elemento previo.
 * @version 1.0.0
 */

const FOCUSABLE_SELECTOR = [
  'button:not([disabled])',
  'a[href]',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])'
].join(', ');

/**
 * Comprueba si un elemento es realmente visible y operable en foco secuencial.
 * @param {HTMLElement} el
 * @returns {boolean}
 */
export function isElementFocusable(el) {
  if (!el || typeof el.focus !== 'function') return false;
  if (el.disabled || el.hidden || el.getAttribute?.('hidden') !== null && el.getAttribute?.('hidden') !== undefined && el.getAttribute?.('hidden') !== false) {
    return false;
  }
  if (el.getAttribute?.('tabindex') === '-1') return false;
  if (typeof el.checkVisibility === 'function' && !el.checkVisibility()) return false;
  if (typeof el.closest === 'function' && el.closest('[hidden], .hidden, [inert]')) return false;
  return true;
}

/**
 * Devuelve los controles enfocables dentro de un contenedor en orden DOM.
 * @param {HTMLElement|null} container
 * @returns {HTMLElement[]}
 */
export function getFocusableElements(container) {
  if (!container || typeof container.querySelectorAll !== 'function') return [];
  const raw = Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR));
  return raw.filter((el) => isElementFocusable(el));
}

/**
 * Selección espacial basada en bordes reales (`getBoundingClientRect()`) para grillas 2D sin bucle.
 * @param {HTMLElement} currentEl
 * @param {HTMLElement[]} candidates
 * @param {'up'|'down'|'left'|'right'} direction
 * @param {number} [tolerance=4]
 * @returns {HTMLElement|null}
 */
export function pickSpatialCandidate(currentEl, candidates, direction, tolerance = 4) {
  if (!currentEl || typeof currentEl.getBoundingClientRect !== 'function') return null;
  const cur = currentEl.getBoundingClientRect();
  const curCx = (cur.left + cur.right) * 0.5;
  const curCy = (cur.top + cur.bottom) * 0.5;

  const aligned = [];
  const fallback = [];

  for (const cand of candidates) {
    if (!cand || cand === currentEl || typeof cand.getBoundingClientRect !== 'function') continue;
    const r = cand.getBoundingClientRect();
    let inDir = false;
    let gap = Infinity;
    let overlapsPerp = false;
    let perpOffset = 0;

    if (direction === 'right') {
      inDir = r.left >= cur.right - tolerance;
      gap = Math.max(0, r.left - cur.right);
      overlapsPerp = r.bottom > cur.top + tolerance && r.top < cur.bottom - tolerance;
      perpOffset = Math.abs((r.top + r.bottom) * 0.5 - curCy);
    } else if (direction === 'left') {
      inDir = r.right <= cur.left + tolerance;
      gap = Math.max(0, cur.left - r.right);
      overlapsPerp = r.bottom > cur.top + tolerance && r.top < cur.bottom - tolerance;
      perpOffset = Math.abs((r.top + r.bottom) * 0.5 - curCy);
    } else if (direction === 'down') {
      inDir = r.top >= cur.bottom - tolerance;
      gap = Math.max(0, r.top - cur.bottom);
      overlapsPerp = r.right > cur.left + tolerance && r.left < cur.right - tolerance;
      perpOffset = Math.abs((r.left + r.right) * 0.5 - curCx);
    } else if (direction === 'up') {
      inDir = r.bottom <= cur.top + tolerance;
      gap = Math.max(0, cur.top - r.bottom);
      overlapsPerp = r.right > cur.left + tolerance && r.left < cur.right - tolerance;
      perpOffset = Math.abs((r.left + r.right) * 0.5 - curCx);
    }

    if (!inDir) continue;
    if (overlapsPerp) {
      aligned.push({ cand, gap, perpOffset });
    } else {
      fallback.push({ cand, score: gap + 2.2 * perpOffset });
    }
  }

  if (aligned.length > 0) {
    aligned.sort((a, b) => (a.gap - b.gap) || (a.perpOffset - b.perpOffset));
    return aligned[0].cand;
  }
  if (fallback.length > 0) {
    fallback.sort((a, b) => a.score - b.score);
    return fallback[0].cand;
  }
  return null;
}

/**
 * Comprueba si un elemento consume flechas de forma nativa (slider, input editable, select).
 * @param {HTMLElement|null} el
 * @returns {boolean}
 */
function consumesArrowsNatively(el) {
  if (!el) return false;
  const tag = String(el.tagName || '').toLowerCase();
  if (tag === 'select' || tag === 'textarea') return true;
  if (tag === 'input') {
    const t = String(el.type || 'text').toLowerCase();
    return t === 'range' || t === 'text' || t === 'search' || t === 'number' || t === 'password' || t === 'email';
  }
  return el.getAttribute?.('role') === 'slider';
}

export class FocusScopeStack {
  /**
   * @param {Object} [options]
   * @param {Document|null} [options.doc]
   * @param {() => void} [options.onFocusMoved]
   */
  constructor({ doc = typeof document !== 'undefined' ? document : null, onFocusMoved = null } = {}) {
    this._doc = doc;
    this._onFocusMoved = onFocusMoved;
    /** @type {Array<Object>} */
    this.scopes = [];
    /** @type {Set<HTMLElement>} Capas de fondo marcadas como inert cuando hay un modal encima */
    this._backgroundRoots = new Set();
    /** @type {Map<string, Array<{ el: HTMLElement, prevInert: boolean }>>} */
    this._inertSnapshots = new Map();
  }

  /**
   * Registra un contenedor de fondo (ej. el HUD del juego) que debe quedar `inert`
   * mientras exista al menos un ámbito modal en la pila.
   * @param {HTMLElement|null} el
   */
  registerBackgroundRoot(el) {
    if (el) this._backgroundRoots.add(el);
  }

  /** @returns {Object|null} */
  getTopScope() {
    return this.scopes.length > 0 ? this.scopes[this.scopes.length - 1] : null;
  }

  /**
   * Empuja un nuevo ámbito de foco, atrapa foco en su interior y guarda el foco anterior.
   * @param {Object} cfg
   * @param {string} cfg.id
   * @param {HTMLElement} cfg.containerEl
   * @param {'linear'|'grid'} [cfg.navMode='linear']
   * @param {boolean} [cfg.loop] - Por defecto true en 'linear', false en 'grid'.
   * @param {string|null} [cfg.initialFocusSelector=null]
   * @param {HTMLElement|null} [cfg.returnFocusEl=null]
   * @param {boolean} [cfg.modal=true]
   */
  pushScope(cfg) {
    if (!cfg || !cfg.id || !cfg.containerEl) return null;
    // Evitar duplicados: si ya existe en la pila, retirarlo primero sin restaurar foco
    const existingIdx = this.scopes.findIndex((s) => s.id === cfg.id);
    if (existingIdx !== -1) {
      this.scopes.splice(existingIdx, 1);
    }

    const prevScope = this.getTopScope();
    const docActive = this._doc?.activeElement || null;
    const savedReturn = cfg.returnFocusEl || docActive;
    const navMode = cfg.navMode === 'grid' ? 'grid' : 'linear';
    const loop = typeof cfg.loop === 'boolean' ? cfg.loop : navMode === 'linear';
    const modal = cfg.modal !== false;

    const scope = {
      id: cfg.id,
      containerEl: cfg.containerEl,
      navMode,
      loop,
      modal,
      initialFocusSelector: cfg.initialFocusSelector || null,
      returnFocusEl: savedReturn
    };

    // Marcar `inert` sobre el ámbito anterior y raíces de fondo cuando el nuevo ámbito es modal
    if (modal) {
      const snapshot = [];
      if (prevScope?.containerEl && prevScope.containerEl !== cfg.containerEl) {
        snapshot.push({ el: prevScope.containerEl, prevInert: Boolean(prevScope.containerEl.inert) });
        prevScope.containerEl.inert = true;
      }
      if (!prevScope) {
        for (const bg of this._backgroundRoots) {
          if (bg && bg !== cfg.containerEl && !bg.contains?.(cfg.containerEl)) {
            snapshot.push({ el: bg, prevInert: Boolean(bg.inert) });
            bg.inert = true;
          }
        }
      }
      this._inertSnapshots.set(cfg.id, snapshot);
      cfg.containerEl.inert = false;
    }

    this.scopes.push(scope);
    this.focusInitial(scope);
    return scope;
  }

  /**
   * Coloca el foco en el primer control apropiado del ámbito.
   * @param {Object} scope
   */
  focusInitial(scope) {
    if (!scope?.containerEl) return;
    let target = null;
    if (scope.initialFocusSelector && typeof scope.containerEl.querySelector === 'function') {
      const candidate = scope.containerEl.querySelector(scope.initialFocusSelector);
      if (candidate && isElementFocusable(candidate)) {
        target = candidate;
      }
    }
    if (!target) {
      const items = getFocusableElements(scope.containerEl);
      target = items[0] || null;
    }
    if (target && typeof target.focus === 'function') {
      target.focus({ preventScroll: true });
    }
  }

  /**
   * Cierra un ámbito (o el superior si no se indica `id`), restaura `inert` y devuelve
   * el foco exactamente al elemento previo.
   * @param {string} [id]
   * @returns {Object|null}
   */
  popScope(id) {
    if (this.scopes.length === 0) return null;
    const idx = id ? this.scopes.findIndex((s) => s.id === id) : this.scopes.length - 1;
    if (idx === -1) return null;

    const [removed] = this.scopes.splice(idx, 1);

    // Restaurar `inert` del snapshot exacto
    const snap = this._inertSnapshots.get(removed.id);
    if (snap) {
      for (const entry of snap) {
        if (entry.el) entry.el.inert = entry.prevInert;
      }
      this._inertSnapshots.delete(removed.id);
    }

    // Restaurar el foco al elemento previo solo si era el ámbito superior
    if (idx === this.scopes.length) {
      const target = removed.returnFocusEl;
      if (target && typeof target.focus === 'function' && isElementFocusable(target)) {
        target.focus({ preventScroll: true });
      } else {
        const nextTop = this.getTopScope();
        if (nextTop) this.focusInitial(nextTop);
      }
    }
    return removed;
  }

  /**
   * Procesa `Tab` / `Shift+Tab` para atrapar el foco dentro del ámbito modal activo.
   * @param {KeyboardEvent} e
   * @returns {boolean} True si se manejó el evento.
   */
  handleTabKey(e) {
    const scope = this.getTopScope();
    if (!scope || !scope.modal) return false;
    const items = getFocusableElements(scope.containerEl);
    if (items.length === 0) {
      e.preventDefault?.();
      return true;
    }
    const active = this._doc?.activeElement || null;
    const curIdx = items.indexOf(active);
    if (e.shiftKey) {
      if (curIdx <= 0) {
        e.preventDefault?.();
        items[items.length - 1].focus?.();
        this._onFocusMoved?.();
        return true;
      }
    } else if (curIdx === -1 || curIdx >= items.length - 1) {
      e.preventDefault?.();
      items[0].focus?.();
      this._onFocusMoved?.();
      return true;
    }
    return false;
  }

  /**
   * Navegación direccional unificada para teclado (Flechas) y Gamepad (D-Pad/Stick).
   * @param {'up'|'down'|'left'|'right'} direction
   * @param {KeyboardEvent|null} [event=null]
   * @returns {boolean} True si el foco se movió.
   */
  moveFocus(direction, event = null) {
    const scope = this.getTopScope();
    if (!scope) return false;
    const active = this._doc?.activeElement || null;
    if (event && consumesArrowsNatively(active) && (direction === 'left' || direction === 'right')) {
      return false;
    }
    const items = getFocusableElements(scope.containerEl);
    if (items.length === 0) return false;

    if (!active || !items.includes(active)) {
      event?.preventDefault?.();
      items[0].focus?.();
      items[0].scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
      this._onFocusMoved?.();
      return true;
    }

    if (scope.navMode === 'grid') {
      // Grillas 2D: bucle cíclico DESACTIVADO por contrato de arquitectura
      const next = pickSpatialCandidate(active, items, direction);
      if (!next) return false;
      event?.preventDefault?.();
      next.focus?.();
      next.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
      this._onFocusMoved?.();
      return true;
    }

    // Listas lineales 1D: bucle cíclico opcional (true por defecto)
    const curIdx = items.indexOf(active);
    const delta = (direction === 'down' || direction === 'right') ? 1 : -1;
    let nextIdx = curIdx + delta;
    if (nextIdx < 0) {
      nextIdx = scope.loop ? items.length - 1 : 0;
    } else if (nextIdx >= items.length) {
      nextIdx = scope.loop ? 0 : items.length - 1;
    }
    if (nextIdx === curIdx) return false;

    event?.preventDefault?.();
    items[nextIdx].focus?.();
    items[nextIdx].scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    this._onFocusMoved?.();
    return true;
  }

  /** Limpia todos los ámbitos y restaura `inert` en todas las raíces registradas. */
  clear() {
    while (this.scopes.length > 0) {
      const s = this.scopes.pop();
      const snap = this._inertSnapshots.get(s.id);
      if (snap) {
        for (const entry of snap) {
          if (entry.el) entry.el.inert = entry.prevInert;
        }
        this._inertSnapshots.delete(s.id);
      }
    }
    for (const bg of this._backgroundRoots) {
      if (bg) bg.inert = false;
    }
  }
}
