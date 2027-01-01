/**
 * @module ScreenStack
 * @description Pila centralizada de pantallas y modales (Critical Human-Review Path B).
 * Unifica el ciclo de vida, el retorno consistente (`Esc` / `B` / `Círculo`), el puente
 * con `FocusScopeStack` y los anunciadores `aria-live` fuera de subárboles `inert`.
 * @version 1.0.0
 */

export class ScreenStack {
  /**
   * @param {Object} [options]
   * @param {import('./FocusScopeStack.js').FocusScopeStack|null} [options.focusStack]
   * @param {HTMLElement|null} [options.politeRegion]
   * @param {HTMLElement|null} [options.assertiveRegion]
   * @param {((hasBlocking: boolean) => void)|null} [options.onBlockingChange]
   */
  constructor({
    focusStack = null,
    politeRegion = null,
    assertiveRegion = null,
    onBlockingChange = null
  } = {}) {
    this.focusStack = focusStack;
    this.politeRegion = politeRegion;
    this.assertiveRegion = assertiveRegion;
    this._onBlockingChange = onBlockingChange;
    /** @type {Array<Object>} */
    this.screens = [];
    this._listeners = new Set();
  }

  /** @returns {Object|null} */
  getTopScreen() {
    return this.screens.length > 0 ? this.screens[this.screens.length - 1] : null;
  }

  /** @returns {boolean} True si existe al menos una pantalla/modal que bloquea input de gameplay. */
  hasBlockingScreen() {
    return this.screens.some((s) => s.blocksGameplay !== false);
  }

  /** @param {string} id @returns {boolean} */
  isOpen(id) {
    return this.screens.some((s) => s.id === id);
  }

  /**
   * Abre o promueve una pantalla/modal al tope de la pila.
   * @param {Object} screen
   * @param {string} screen.id
   * @param {HTMLElement} [screen.containerEl]
   * @param {'linear'|'grid'} [screen.navMode='linear']
   * @param {boolean} [screen.loop]
   * @param {boolean} [screen.modal=true]
   * @param {boolean} [screen.blocksGameplay=true]
   * @param {boolean} [screen.allowBack=true]
   * @param {string|null} [screen.initialFocusSelector=null]
   * @param {HTMLElement|null} [screen.returnFocusEl=null]
   * @param {(() => void)|null} [screen.onMount]
   * @param {(() => void)|null} [screen.onUnmount]
   * @param {(() => boolean|void)|null} [screen.onRequestClose]
   */
  pushScreen(screen) {
    if (!screen || !screen.id) return null;
    if (this.isOpen(screen.id)) {
      return this.screens.find((s) => s.id === screen.id);
    }

    const entry = {
      id: screen.id,
      containerEl: screen.containerEl || null,
      navMode: screen.navMode || 'linear',
      loop: screen.loop,
      modal: screen.modal !== false,
      blocksGameplay: screen.blocksGameplay !== false,
      allowBack: screen.allowBack !== false,
      initialFocusSelector: screen.initialFocusSelector || null,
      returnFocusEl: screen.returnFocusEl || null,
      onMount: screen.onMount || null,
      onUnmount: screen.onUnmount || null,
      onRequestClose: screen.onRequestClose || null
    };

    const wasBlocking = this.hasBlockingScreen();
    this.screens.push(entry);
    if (typeof entry.onMount === 'function') entry.onMount();
    if (entry.containerEl && this.focusStack) {
      this.focusStack.pushScope({
        id: entry.id,
        containerEl: entry.containerEl,
        navMode: entry.navMode,
        loop: entry.loop,
        modal: entry.modal,
        initialFocusSelector: entry.initialFocusSelector,
        returnFocusEl: entry.returnFocusEl
      });
    }
    const nowBlocking = this.hasBlockingScreen();
    if (wasBlocking !== nowBlocking && this._onBlockingChange) {
      this._onBlockingChange(nowBlocking);
    }
    this._emit();
    return entry;
  }

  /**
   * Cierra una pantalla (por `id` o la superior) y restaura foco previo.
   * @param {string} [id]
   * @returns {Object|null}
   */
  popScreen(id) {
    if (this.screens.length === 0) return null;
    const idx = id ? this.screens.findIndex((s) => s.id === id) : this.screens.length - 1;
    if (idx === -1) return null;

    const wasBlocking = this.hasBlockingScreen();
    const [removed] = this.screens.splice(idx, 1);
    if (this.focusStack) {
      this.focusStack.popScope(removed.id);
    }
    if (typeof removed.onUnmount === 'function') removed.onUnmount();

    const nowBlocking = this.hasBlockingScreen();
    if (wasBlocking !== nowBlocking && this._onBlockingChange) {
      this._onBlockingChange(nowBlocking);
    }
    this._emit();
    return removed;
  }

  /**
   * Reemplaza la pantalla superior por una nueva manteniendo pila limpia.
   * @param {Object} nextScreen
   */
  replaceScreen(nextScreen) {
    const top = this.getTopScreen();
    if (top) this.popScreen(top.id);
    return this.pushScreen(nextScreen);
  }

  /**
   * Ruta única de retorno (`Escape` / `B` / `Círculo`).
   * @returns {boolean} True si consumió el evento.
   */
  handleBackAction() {
    const top = this.getTopScreen();
    if (!top) return false;
    if (!top.allowBack) return true;
    if (typeof top.onRequestClose === 'function') {
      const handled = top.onRequestClose();
      if (handled === false) return true;
      if (this.isOpen(top.id)) {
        this.popScreen(top.id);
      }
      return true;
    }
    this.popScreen(top.id);
    return true;
  }

  /**
   * Delega movimiento direccional de teclado o mando a `FocusScopeStack`.
   * @param {'up'|'down'|'left'|'right'} direction
   * @param {KeyboardEvent|null} [event]
   * @returns {boolean}
   */
  handleDirectionalInput(direction, event = null) {
    if (!this.focusStack || !this.getTopScreen()) return false;
    return this.focusStack.moveFocus(direction, event);
  }

  /**
   * Activa el elemento con foco actual (ej. pulsando botón A / Cruz en mando).
   * @param {Document} [doc]
   * @returns {boolean}
   */
  handleConfirmAction(doc = typeof document !== 'undefined' ? document : null) {
    const top = this.getTopScreen();
    if (!top || !doc) return false;
    const active = doc.activeElement;
    if (active && top.containerEl?.contains?.(active) && typeof active.click === 'function') {
      if (active.getAttribute?.('aria-disabled') === 'true') return true;
      active.click();
      return true;
    }
    return false;
  }

  /**
   * Anuncia un mensaje accesible en una región `aria-live` centralizada fuera de `inert`.
   * @param {string} message
   * @param {'polite'|'assertive'} [urgency='polite']
   */
  announce(message, urgency = 'polite') {
    const region = urgency === 'assertive' ? this.assertiveRegion : this.politeRegion;
    if (!region) return;
    region.textContent = '';
    const apply = () => { region.textContent = String(message || ''); };
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(apply);
    } else {
      apply();
    }
  }

  /** Vacía la pila de pantallas limpiamente. */
  clear() {
    const wasBlocking = this.hasBlockingScreen();
    while (this.screens.length > 0) {
      const s = this.screens.pop();
      if (typeof s.onUnmount === 'function') s.onUnmount();
    }
    if (this.focusStack) this.focusStack.clear();
    if (wasBlocking && this._onBlockingChange) this._onBlockingChange(false);
    this._emit();
  }

  /** @param {() => void} cb @returns {() => void} */
  subscribe(cb) {
    this._listeners.add(cb);
    return () => this._listeners.delete(cb);
  }

  /** @private */
  _emit() {
    for (const cb of this._listeners) cb(this.getTopScreen());
  }
}
