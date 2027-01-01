/**
 * @module MainMenuViewModel
 * @description ViewModel MVVM puro del Menú Principal de Be a Legend.
 * Gestiona estado de partida guardada, perfiles largos (hasta 32 caracteres),
 * errores de almacenamiento, funciones bloqueadas, confirmaciones destructivas
 * y estado de carga con bloqueo de doble envío. Sin dependencias de DOM.
 * @version 1.0.0
 */

export class MainMenuViewModel {
  /**
   * @param {Object} deps
   * @param {() => Object} deps.readSaveSummary
   * @param {() => Promise<void>|void} deps.onPlayOrContinue
   * @param {() => Promise<void>|void} deps.onNewGame
   * @param {() => void} deps.onOpenSettings
   * @param {() => void} deps.onOpenQteArena
   * @param {() => void} deps.onOpenLevelEditor
   * @param {import('../../core/SettingsStore.js').SettingsStore|null} [deps.settingsStore]
   */
  constructor(deps) {
    this._deps = deps;
    this._listeners = new Set();
    this._launching = false;
    this.state = {
      screenPhase: 'title',
      hasSave: false,
      profileName: '',
      locationName: '',
      coresCount: 0,
      saveError: null,
      isLoading: false,
      archonUnlocked: false,
      wireframeMode: Boolean(deps.settingsStore?.get?.('wireframePreview'))
    };
    this.refresh();
    if (deps.settingsStore) {
      this._unsubSettings = deps.settingsStore.subscribe((snap) => {
        if (this.state.wireframeMode !== snap.wireframePreview) {
          this.state = { ...this.state, wireframeMode: snap.wireframePreview };
          this._emit();
        }
      });
    }
  }

  /** Relee el resumen de campaña sin arrojar excepciones silenciadas. */
  refresh() {
    try {
      const info = this._deps.readSaveSummary?.() || {};
      const profileName = String(info.profileName || '').slice(0, 32);
      const locationName = String(info.locationName || '').slice(0, 48);
      const coresCount = Math.max(0, Math.min(4, Number(info.coresCount) || 0));
      this.state = {
        ...this.state,
        hasSave: Boolean(info.hasSave),
        profileName,
        locationName,
        coresCount,
        saveError: info.error || null,
        archonUnlocked: coresCount >= 4
      };
    } catch (err) {
      console.warn('[MainMenuViewModel] Error al leer resumen de partida:', err);
      this.state = {
        ...this.state,
        saveError: String(err?.message || 'Error inesperado al leer el progreso guardado.')
      };
    }
    this._emit();
  }

  getSnapshot() {
    return Object.freeze({ ...this.state });
  }

  retryLoad() {
    this.refresh();
  }

  /** Avanza de la pantalla de título minimalista a las 3 opciones principales. */
  enterMenu() {
    if (this.state.screenPhase === 'menu') return;
    this.state = { ...this.state, screenPhase: 'menu' };
    this._emit();
  }

  /** Vuelve de las opciones principales a la pantalla de título minimalista. */
  returnToTitle() {
    if (this.state.screenPhase === 'title') return;
    this.state = { ...this.state, screenPhase: 'title' };
    this._emit();
  }

  async playOrContinue() {
    if (this._launching) return;
    this._launching = true;
    this.state = { ...this.state, isLoading: true };
    this._emit();
    try {
      await this._deps.onPlayOrContinue?.();
    } catch (err) {
      console.warn('[MainMenuViewModel] Fallo al iniciar partida:', err);
      this.state = { ...this.state, saveError: String(err?.message || 'No se pudo iniciar la partida.') };
    } finally {
      this._launching = false;
      this.state = { ...this.state, isLoading: false };
      this._emit();
    }
  }

  async startNewGame() {
    if (this._launching) return;
    this._launching = true;
    this.state = { ...this.state, isLoading: true };
    this._emit();
    try {
      await this._deps.onNewGame?.();
    } catch (err) {
      console.warn('[MainMenuViewModel] Fallo al iniciar nueva partida:', err);
      this.state = { ...this.state, saveError: String(err?.message || 'No se pudo reiniciar la campaña.') };
    } finally {
      this._launching = false;
      this.state = { ...this.state, isLoading: false };
      this._emit();
    }
  }

  openSettings() { this._deps.onOpenSettings?.(); }
  openQteArena() { this._deps.onOpenQteArena?.(); }
  openLevelEditor() { this._deps.onOpenLevelEditor?.(); }

  subscribe(cb) {
    this._listeners.add(cb);
    return () => this._listeners.delete(cb);
  }

  _emit() {
    const snap = this.getSnapshot();
    for (const cb of this._listeners) cb(snap);
  }

  destroy() {
    this._unsubSettings?.();
    this._listeners.clear();
  }
}
