/**
 * @module OverlayController
 * @description Contrato centralizado para el ciclo de vida de pantallas superpuestas
 * (Postes, Altares, Fogatas, Minijuegos QTE, Clímax de Jefes, Diario 3D y Showcase).
 * Garantiza:
 * 1. Pausa limpia del `Engine` y aislamiento total de `InputManager` mientras el overlay está activo.
 * 2. Bloqueo de aperturas solapadas y supresión del tutorial automático durante modales.
 * 3. Recuperación segura en `finally` para impedir pantallas negras o motores congelados.
 * @author Be a Legend Team
 * @version 1.0.0
 */

export class OverlayController {
  /**
   * @param {Object} deps
   * @param {import('../core/Engine.js').Engine|null} [deps.engine=null]
   * @param {import('../core/StateManager.js').StateManager|null} [deps.stateManager=null]
   * @param {import('../core/InputManager.js').InputManager|null} [deps.inputManager=null]
   * @param {import('./UIManager.js').UIManager|null} [deps.uiManager=null]
   */
  constructor({ engine = null, stateManager = null, inputManager = null, uiManager = null } = {}) {
    this.engine = engine;
    this.stateManager = stateManager;
    this.inputManager = inputManager;
    this.uiManager = uiManager;

    /** @type {Set<string>} Claves de overlays abiertos simultáneamente */
    this._activeOverlays = new Set();
    /** @type {boolean} Indica si el motor estaba corriendo antes del primer overlay */
    this._shouldResumeOnClear = false;
  }

  /**
   * Vincula o actualiza referencias del motor una vez inicializados.
   * @param {Object} deps
   */
  bind(deps = {}) {
    if (deps.engine) this.engine = deps.engine;
    if (deps.stateManager) this.stateManager = deps.stateManager;
    if (deps.inputManager) this.inputManager = deps.inputManager;
    if (deps.uiManager) this.uiManager = deps.uiManager;
  }

  /**
   * Indica si existe al menos un overlay modal activo controlando el foco.
   * @returns {boolean}
   */
  hasActiveOverlay() {
    return this._activeOverlays.size > 0;
  }

  /**
   * Adquiere el foco para un overlay identificado por `key`, pausando el motor y limpiando entradas.
   * @param {string} key
   * @param {boolean} [drawFreezeFrame=false]
   */
  acquire(key, drawFreezeFrame = false) {
    if (!key) return;
    const wasEmpty = this._activeOverlays.size === 0;
    this._activeOverlays.add(key);

    if (this.inputManager) {
      if (typeof this.inputManager.resetTouchSprint === 'function') {
        this.inputManager.resetTouchSprint();
      }
      if (typeof this.inputManager.clearTransientInputs === 'function') {
        this.inputManager.clearTransientInputs();
      }
    }

    if (wasEmpty && this.engine) {
      const st = this.stateManager ? this.stateManager.get('game_state') : 'STATE_PLAYING';
      this._shouldResumeOnClear = (st === 'STATE_PLAYING' && !this.engine.isPaused);
      this.engine.pause(Boolean(drawFreezeFrame));
    }
  }

  /**
   * Libera el foco de un overlay y reanuda el motor de forma segura si ya no queda ninguno abierto.
   * @param {string} key
   */
  release(key) {
    if (!key) return;
    this._activeOverlays.delete(key);
    if (this._activeOverlays.size > 0) return;

    const st = this.stateManager ? this.stateManager.get('game_state') : 'STATE_PLAYING';
    if (this._shouldResumeOnClear && this.engine && st === 'STATE_PLAYING') {
      this.engine.resume();
    }
    this._shouldResumeOnClear = false;
  }

  /**
   * Limpieza de emergencia (ej. al volver al menú principal o reiniciar campaña).
   */
  releaseAll() {
    this._activeOverlays.clear();
    this._shouldResumeOnClear = false;
  }
}
