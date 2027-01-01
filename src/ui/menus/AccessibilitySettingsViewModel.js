/**
 * @module AccessibilitySettingsViewModel
 * @description ViewModel MVVM puro del menú de Accesibilidad y Ajustes.
 * Conecta directamente con `SettingsStore`, `I18nService` y `InputDeviceTracker`.
 * @version 1.0.0
 */

export const SETTINGS_TABS = Object.freeze(['visual', 'qte', 'controls', 'system']);

export class AccessibilitySettingsViewModel {
  /**
   * @param {Object} deps
   * @param {import('../../core/SettingsStore.js').SettingsStore} deps.settingsStore
   * @param {import('../../i18n/I18nService.js').I18nService} deps.i18n
   * @param {import('../../core/InputDeviceTracker.js').InputDeviceTracker} deps.deviceTracker
   * @param {import('../../core/PwaInstaller.js').PwaInstaller|null} [deps.pwaInstaller]
   * @param {() => void} [deps.onOpenQteArena]
   * @param {() => void} [deps.onReplayTutorial]
   * @param {() => boolean|Promise<boolean>} [deps.onClearSaveData]
   * @param {string} [deps.buildVersion='v·dev']
   */
  constructor({
    settingsStore,
    i18n,
    deviceTracker,
    pwaInstaller = null,
    onOpenQteArena = () => {},
    onReplayTutorial = () => {},
    onClearSaveData = () => true,
    buildVersion = 'v·dev'
  }) {
    this.store = settingsStore;
    this.i18n = i18n;
    this.deviceTracker = deviceTracker;
    this._pwaInstaller = pwaInstaller;
    this._onOpenQteArena = onOpenQteArena;
    this._onReplayTutorial = onReplayTutorial;
    this._onClearSaveData = onClearSaveData;
    this.buildVersion = buildVersion;
    this.activeTab = 'visual';
    this._statusMessage = '';
    this._listeners = new Set();

    this._unsubStore = this.store.subscribe((snap, changedKey) => {
      if (changedKey === 'pseudoloc' || changedKey === '*') {
        this.i18n.setPseudoloc(snap.pseudoloc);
      }
      if (changedKey === 'glyphFamily' || changedKey === '*') {
        this.deviceTracker.setOverrideFamily(snap.glyphFamily);
      }
      if (changedKey === 'vibrationMode' || changedKey === '*') {
        this.deviceTracker.setVibrationMode(snap.vibrationMode);
      }
      this._emit();
    });
    this._unsubErr = this.store.onError(() => this._emit());
    this._unsubPwa = this._pwaInstaller?.subscribe?.(() => this._emit()) || null;
  }

  setTab(tab) {
    if (!SETTINGS_TABS.includes(tab) || this.activeTab === tab) return;
    this.activeTab = tab;
    this._emit();
  }

  updateSetting(key, value) {
    const ok = this.store.set(key, value);
    this._statusMessage = ok ? this.i18n.t('settings.savedNotice') : '';
    this._emit();
    return ok;
  }

  retryPersist() {
    const ok = this.store.persist();
    this._statusMessage = ok ? this.i18n.t('settings.savedNotice') : '';
    this._emit();
    return ok;
  }

  resetDefaults() {
    const ok = this.store.resetToDefaults();
    this._statusMessage = ok ? this.i18n.t('settings.savedNotice') : '';
    this._emit();
    return ok;
  }

  openQteArena() { this._onOpenQteArena(); }
  replayTutorial() { this._onReplayTutorial(); }
  async clearSaveData() { return await this._onClearSaveData(); }
  async installApp() { return this._pwaInstaller?.promptInstall?.(); }

  getSnapshot() {
    return Object.freeze({
      activeTab: this.activeTab,
      settings: this.store.getSnapshot(),
      error: this.store.lastError,
      statusMessage: this._statusMessage,
      buildVersion: this.buildVersion,
      pwa: this._pwaInstaller?.getSnapshot?.() || {
        platform: 'desktop',
        isInAppBrowser: false,
        canInstall: false,
        isInstalled: false,
        isInstalling: false,
        installGuideKey: 'desktop_manual'
      }
    });
  }

  subscribe(cb) {
    this._listeners.add(cb);
    return () => this._listeners.delete(cb);
  }

  _emit() {
    const snap = this.getSnapshot();
    for (const cb of this._listeners) cb(snap);
  }

  destroy() {
    this._unsubStore?.();
    this._unsubErr?.();
    this._unsubPwa?.();
    this._listeners.clear();
  }
}
