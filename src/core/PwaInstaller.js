/**
 * @module PwaInstaller
 * @description Controlador modular de instalación PWA (Android WebAPK, iOS Safari y Escritorio):
 * - Registra `/sw.js` con `updateViaCache: 'none'` en orígenes seguros (HTTPS / localhost).
 * - Detecta la plataforma del usuario (`android` | `ios` | `desktop`) y visores internos (WhatsApp,
 *   Instagram, WebView) para ofrecer instalación directa o una guía paso a paso en Ajustes.
 * - Captura `beforeinstallprompt` y detecta modo instalado (`display-mode: standalone` / `fullscreen`).
 * - Totalmente inyectable (`win`, `nav`) para pruebas unitarias deterministas sin navegador.
 * @version 1.1.0
 */

/**
 * Detecta la plataforma del navegador a partir del User-Agent y capacidades táctiles.
 * @param {Navigator|null} nav
 * @returns {{ platform: 'android'|'ios'|'desktop', isInAppBrowser: boolean }}
 */
export function detectPwaPlatform(nav) {
  const ua = String(nav?.userAgent || '');
  const plat = String(nav?.platform || '');
  const maxTouch = Number(nav?.maxTouchPoints || 0);

  const isInAppBrowser = /FBAN|FBAV|Instagram|Line\/|WhatsApp|Telegram|TikTok|Snapchat|; wv\)/i.test(ua);
  const isIOS = /iPad|iPhone|iPod/i.test(ua) || (plat === 'MacIntel' && maxTouch > 1);
  if (isIOS) return { platform: 'ios', isInAppBrowser };
  if (/Android/i.test(ua)) return { platform: 'android', isInAppBrowser };
  return { platform: 'desktop', isInAppBrowser };
}

export class PwaInstaller {
  /**
   * @param {Object} [options]
   * @param {Window|null} [options.win]
   * @param {Navigator|null} [options.nav]
   * @param {string} [options.swPath='/sw.js']
   */
  constructor({
    win = typeof window !== 'undefined' ? window : null,
    nav = typeof navigator !== 'undefined' ? navigator : null,
    swPath = '/sw.js'
  } = {}) {
    this._win = win;
    this._nav = nav;
    this._swPath = swPath;
    this._deferredPrompt = null;
    this._listeners = new Set();

    const { platform, isInAppBrowser } = detectPwaPlatform(nav);
    this._state = {
      platform,
      isInAppBrowser,
      canInstall: false,
      isInstalled: this._detectInstalled(),
      isInstalling: false,
      swRegistered: false
    };

    this._onBeforeInstallPrompt = (e) => {
      if (typeof e?.preventDefault === 'function') e.preventDefault();
      this._deferredPrompt = e;
      this._setState({ canInstall: !this._state.isInstalled });
    };

    this._onAppInstalled = () => {
      this._deferredPrompt = null;
      this._setState({ canInstall: false, isInstalled: true, isInstalling: false });
    };

    if (this._win && typeof this._win.addEventListener === 'function') {
      this._win.addEventListener('beforeinstallprompt', this._onBeforeInstallPrompt);
      this._win.addEventListener('appinstalled', this._onAppInstalled);
    }
  }

  _detectInstalled() {
    if (!this._win) return false;
    try {
      const standaloneMedia = this._win.matchMedia?.('(display-mode: standalone)')?.matches;
      const fullscreenMedia = this._win.matchMedia?.('(display-mode: fullscreen)')?.matches;
      const iosStandalone = Boolean(this._nav?.standalone);
      return Boolean(standaloneMedia || fullscreenMedia || iosStandalone);
    } catch (err) {
      console.warn('[PwaInstaller] No se pudo consultar display-mode:', err);
      return false;
    }
  }

  _isSecureOrigin() {
    const loc = this._win?.location;
    if (!loc) return false;
    return loc.protocol === 'https:' || loc.hostname === 'localhost' || loc.hostname === '127.0.0.1';
  }

  /**
   * Resuelve la clave de estado/tutorial contextual para mostrar en Ajustes.
   * @returns {'installed'|'in_app'|'prompt_ready'|'ios_manual'|'android_manual'|'desktop_manual'}
   */
  _resolveGuideKey() {
    if (this._state.isInstalled) return 'installed';
    if (this._state.isInAppBrowser) return 'in_app';
    if (this._state.canInstall) return 'prompt_ready';
    if (this._state.platform === 'ios') return 'ios_manual';
    if (this._state.platform === 'android') return 'android_manual';
    return 'desktop_manual';
  }

  /**
   * Registra el Service Worker en orígenes seguros para habilitar WebAPK en Android.
   * @returns {Promise<ServiceWorkerRegistration|null>}
   */
  async registerServiceWorker() {
    const sw = this._nav?.serviceWorker;
    if (!sw || typeof sw.register !== 'function' || !this._isSecureOrigin()) {
      return null;
    }
    try {
      const reg = await sw.register(this._swPath, { scope: '/', updateViaCache: 'none' });
      this._setState({ swRegistered: true });
      return reg;
    } catch (err) {
      console.warn('[PwaInstaller] Error registrando Service Worker:', err);
      return null;
    }
  }

  /**
   * Dispara el diálogo nativo de instalación del navegador cuando esté disponible.
   * @returns {Promise<{ outcome: 'accepted'|'dismissed'|'unavailable' }>}
   */
  async promptInstall() {
    if (!this._deferredPrompt || this._state.isInstalling) {
      return { outcome: 'unavailable' };
    }
    this._setState({ isInstalling: true });
    const promptEvent = this._deferredPrompt;
    this._deferredPrompt = null;
    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      const outcome = choice?.outcome === 'accepted' ? 'accepted' : 'dismissed';
      this._setState({
        canInstall: false,
        isInstalling: false,
        isInstalled: outcome === 'accepted' ? true : this._state.isInstalled
      });
      return { outcome };
    } catch (err) {
      console.warn('[PwaInstaller] Error al ejecutar prompt de instalación:', err);
      this._setState({ canInstall: false, isInstalling: false });
      return { outcome: 'dismissed' };
    }
  }

  getSnapshot() {
    return Object.freeze({
      ...this._state,
      installGuideKey: this._resolveGuideKey()
    });
  }

  subscribe(cb) {
    this._listeners.add(cb);
    return () => this._listeners.delete(cb);
  }

  _setState(patch) {
    this._state = { ...this._state, ...patch };
    const snap = this.getSnapshot();
    for (const cb of this._listeners) cb(snap);
  }

  destroy() {
    if (this._win && typeof this._win.removeEventListener === 'function') {
      this._win.removeEventListener('beforeinstallprompt', this._onBeforeInstallPrompt);
      this._win.removeEventListener('appinstalled', this._onAppInstalled);
    }
    this._listeners.clear();
  }
}
