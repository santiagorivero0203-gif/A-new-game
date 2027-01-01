/**
 * @module SettingsStore
 * @description Persistencia unificada y versionada (v2) de ajustes de accesibilidad,
 * UI, entrada y QTEs para Be a Legend.
 * - Migración no destructiva desde claves heredadas (`be_a_legend_audio_muted`,
 *   `be_a_legend_ui_prefs_v1`, `be_a_legend_qte_assist_v1`).
 * - Cero errores silenciados: captura, registra y expone cualquier fallo de lectura
 *   o cuota (`lastError`) para que la UI muestre el unhappy path correspondiente.
 * @version 2.0.0
 */

export const SETTINGS_STORAGE_KEY = 'be_a_legend_settings_v2';
export const LEGACY_KEYS = Object.freeze({
  AUDIO_MUTED: 'be_a_legend_audio_muted',
  UI_PREFS: 'be_a_legend_ui_prefs_v1',
  QTE_ASSIST: 'be_a_legend_qte_assist_v1'
});

const VALID_THEMES = new Set(['default', 'high-contrast', 'colorblind-safe']);
const VALID_DENSITIES = new Set(['desktop', 'tv']);
const VALID_QTE_MULTS = new Set([1.0, 1.5, 2.0, 'unlimited']);
const VALID_QTE_POS = new Set(['anchored', 'fixed']);
const VALID_QTE_SCRIMS = new Set(['light', 'medium', 'dark']);
const VALID_QTE_SIZES = new Set(['s', 'm', 'l', 'xl']);
const VALID_VIBRATION = new Set(['experiential', 'functional', 'off']);
const VALID_GLYPHS = new Set(['auto', 'kbm', 'xbox', 'playstation', 'switch', 'touch']);

function clampNum(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n * 100) / 100));
}

/**
 * Crea la configuración por defecto respetando preferencias del sistema si existen.
 * @param {Window|null} [win]
 * @returns {Object}
 */
export function createDefaultSettings(win = typeof window !== 'undefined' ? window : null) {
  let prefersReduced = false;
  let urlPseudoloc = false;
  if (win && typeof win.matchMedia === 'function') {
    prefersReduced = Boolean(win.matchMedia('(prefers-reduced-motion: reduce)')?.matches);
  }
  if (win && win.location && typeof win.location.search === 'string') {
    urlPseudoloc = win.location.search.includes('pseudoloc=1');
  }
  return {
    version: 2,
    theme: 'default',
    textScale: 1.0,
    displayPreset: 'desktop',
    safeZoneScale: 0.9,
    reducedMotion: prefersReduced,
    wireframePreview: false,
    pseudoloc: urlPseudoloc,
    qteWindowMultiplier: 1.0,
    qtePositionMode: 'anchored',
    qteScrim: 'medium',
    qteGlyphSize: 'm',
    qteConvertMashToHold: true,
    qteConvertHoldToToggle: false,
    qteAutoComplete: false,
    gameSpeed: 1.0,
    vibrationMode: 'functional',
    glyphFamily: 'auto',
    audioMuted: false,
    audioVolume: 0.55,
    forceTouchControls: false,
    minimapCollapsed: false
  };
}

/**
 * Normaliza y acota un objeto de ajustes parcial o corrupto al esquema v2.
 * @param {Object} raw
 * @param {Object} defaults
 * @returns {Object}
 */
export function sanitizeSettings(raw = {}, defaults = createDefaultSettings()) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const qteMultRaw = src.qteWindowMultiplier === 'unlimited' ? 'unlimited' : Number(src.qteWindowMultiplier);
  return {
    version: 2,
    theme: VALID_THEMES.has(src.theme) ? src.theme : defaults.theme,
    textScale: clampNum(src.textScale, 1.0, 2.0, defaults.textScale),
    displayPreset: VALID_DENSITIES.has(src.displayPreset) ? src.displayPreset : defaults.displayPreset,
    safeZoneScale: clampNum(src.safeZoneScale, 0.85, 1.0, defaults.safeZoneScale),
    reducedMotion: typeof src.reducedMotion === 'boolean' ? src.reducedMotion : defaults.reducedMotion,
    wireframePreview: typeof src.wireframePreview === 'boolean' ? src.wireframePreview : defaults.wireframePreview,
    pseudoloc: typeof src.pseudoloc === 'boolean' ? src.pseudoloc : defaults.pseudoloc,
    qteWindowMultiplier: VALID_QTE_MULTS.has(qteMultRaw) ? qteMultRaw : defaults.qteWindowMultiplier,
    qtePositionMode: VALID_QTE_POS.has(src.qtePositionMode) ? src.qtePositionMode : defaults.qtePositionMode,
    qteScrim: VALID_QTE_SCRIMS.has(src.qteScrim) ? src.qteScrim : defaults.qteScrim,
    qteGlyphSize: VALID_QTE_SIZES.has(src.qteGlyphSize) ? src.qteGlyphSize : defaults.qteGlyphSize,
    qteConvertMashToHold: typeof src.qteConvertMashToHold === 'boolean' ? src.qteConvertMashToHold : defaults.qteConvertMashToHold,
    qteConvertHoldToToggle: typeof src.qteConvertHoldToToggle === 'boolean' ? src.qteConvertHoldToToggle : defaults.qteConvertHoldToToggle,
    qteAutoComplete: typeof src.qteAutoComplete === 'boolean' ? src.qteAutoComplete : defaults.qteAutoComplete,
    gameSpeed: clampNum(src.gameSpeed, 0.5, 1.0, defaults.gameSpeed),
    vibrationMode: VALID_VIBRATION.has(src.vibrationMode) ? src.vibrationMode : defaults.vibrationMode,
    glyphFamily: VALID_GLYPHS.has(src.glyphFamily) ? src.glyphFamily : defaults.glyphFamily,
    audioMuted: typeof src.audioMuted === 'boolean' ? src.audioMuted : defaults.audioMuted,
    audioVolume: clampNum(src.audioVolume, 0.0, 1.0, defaults.audioVolume),
    forceTouchControls: typeof src.forceTouchControls === 'boolean' ? src.forceTouchControls : defaults.forceTouchControls,
    minimapCollapsed: typeof src.minimapCollapsed === 'boolean' ? src.minimapCollapsed : defaults.minimapCollapsed
  };
}

export class SettingsStore {
  /**
   * @param {Object} [options]
   * @param {Storage|null} [options.storage] - Adaptador inyectable para pruebas deterministas.
   * @param {Window|null} [options.win]
   * @param {Console|null} [options.logger]
   */
  constructor(options = {}) {
    this._win = options.win !== undefined ? options.win : (typeof window !== 'undefined' ? window : null);
    this._logger = options.logger !== undefined ? options.logger : console;
    this._storage = options.storage !== undefined ? options.storage : this._resolveDefaultStorage();
    this._defaults = createDefaultSettings(this._win);
    /** @type {Object} */
    this.state = { ...this._defaults };
    /** @type {{ code: string, message: string, cause: unknown }|null} */
    this.lastError = null;
    /** @type {boolean} */
    this.migratedFromLegacy = false;
    /** @type {Set<(state: Object, changedKey: string|null) => void>} */
    this._listeners = new Set();
    /** @type {Set<(err: Object|null) => void>} */
    this._errorListeners = new Set();

    this.load();
  }

  /** @private */
  _resolveDefaultStorage() {
    try {
      if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
        return globalThis.localStorage;
      }
      return null;
    } catch (err) {
      this._recordError('STORAGE_UNAVAILABLE', 'El almacenamiento local no está disponible en este entorno.', err);
      return null;
    }
  }

  /** @private */
  _recordError(code, message, cause = null) {
    this.lastError = { code, message, cause };
    if (this._logger && typeof this._logger.warn === 'function') {
      this._logger.warn(`[SettingsStore:${code}] ${message}`, cause || '');
    }
    for (const cb of this._errorListeners) {
      cb(this.lastError);
    }
  }

  /** Limpia el último error visible (ej. tras reintentar con éxito o descartar aviso). */
  clearError() {
    if (!this.lastError) return;
    this.lastError = null;
    for (const cb of this._errorListeners) {
      cb(null);
    }
  }

  /** Carga ajustes v2 desde almacenamiento o migra de claves legacy de forma segura. */
  load() {
    if (!this._storage) {
      this._recordError('STORAGE_UNAVAILABLE', 'Almacenamiento no disponible; se usan ajustes temporales en memoria.');
      this.state = { ...this._defaults };
      return this.getSnapshot();
    }

    let rawV2 = null;
    try {
      rawV2 = this._storage.getItem(SETTINGS_STORAGE_KEY);
    } catch (err) {
      this._recordError('STORAGE_READ_ERROR', 'No se pudo leer la configuración guardada.', err);
      this.state = { ...this._defaults };
      return this.getSnapshot();
    }

    if (rawV2) {
      try {
        const parsed = JSON.parse(rawV2);
        this.state = sanitizeSettings(parsed, this._defaults);
        // Flag de URL tiene prioridad en sesiones de QA de pseudolocalización
        if (this._win?.location?.search?.includes('pseudoloc=1')) {
          this.state.pseudoloc = true;
        }
        return this.getSnapshot();
      } catch (err) {
        this._recordError('STORAGE_CORRUPT_JSON', 'El archivo de ajustes está dañado; se restauraron los valores seguros.', err);
        this.state = { ...this._defaults };
        return this.getSnapshot();
      }
    }

    // Migración no destructiva desde claves heredadas
    const migrated = { ...this._defaults };
    let touchedLegacy = false;
    try {
      const legacyMuted = this._storage.getItem(LEGACY_KEYS.AUDIO_MUTED);
      if (legacyMuted === 'true' || legacyMuted === 'false') {
        migrated.audioMuted = legacyMuted === 'true';
        touchedLegacy = true;
      }
      const legacyAssist = this._storage.getItem(LEGACY_KEYS.QTE_ASSIST);
      if (legacyAssist === '1') {
        migrated.qteWindowMultiplier = 1.5;
        touchedLegacy = true;
      }
      const legacyUi = this._storage.getItem(LEGACY_KEYS.UI_PREFS);
      if (legacyUi) {
        const parsedUi = JSON.parse(legacyUi);
        if (typeof parsedUi?.minimapCollapsed === 'boolean') {
          migrated.minimapCollapsed = parsedUi.minimapCollapsed;
          touchedLegacy = true;
        }
      }
    } catch (err) {
      this._recordError('STORAGE_MIGRATION_ERROR', 'Error parcial al migrar preferencias anteriores.', err);
    }

    this.state = sanitizeSettings(migrated, this._defaults);
    if (touchedLegacy) {
      this.migratedFromLegacy = true;
      this.persist();
    }
    return this.getSnapshot();
  }

  /** @returns {Object} Copia inmutable del estado actual. */
  getSnapshot() {
    return Object.freeze({ ...this.state });
  }

  /** @param {string} key @returns {*} */
  get(key) {
    return this.state[key];
  }

  /**
   * Actualiza uno o varios ajustes, valida el esquema, persiste y notifica suscriptores.
   * @param {string} key
   * @param {*} value
   * @returns {boolean} True si persistió correctamente en almacenamiento.
   */
  set(key, value) {
    if (!Object.prototype.hasOwnProperty.call(this._defaults, key)) {
      throw new Error(`Unknown setting key: "${key}"`);
    }
    const next = sanitizeSettings({ ...this.state, [key]: value }, this._defaults);
    if (next[key] === this.state[key]) return true;
    this.state = next;
    const ok = this.persist();
    this._emit(key);
    return ok;
  }

  /**
   * Restablece todos los ajustes al estado por defecto.
   * @returns {boolean}
   */
  resetToDefaults() {
    this.state = { ...this._defaults };
    const ok = this.persist();
    this._emit('*');
    return ok;
  }

  /**
   * Persiste la versión v2 y mantiene sincronizadas las claves legacy consumidas por sistemas antiguos.
   * @returns {boolean} True si se guardó sin errores.
   */
  persist() {
    if (!this._storage) {
      this._recordError('STORAGE_UNAVAILABLE', 'No se pudo guardar: almacenamiento local no disponible.');
      return false;
    }
    try {
      this._storage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(this.state));
      // Mantener compatibilidad con módulos heredados
      this._storage.setItem(LEGACY_KEYS.AUDIO_MUTED, String(this.state.audioMuted));
      this._storage.setItem(LEGACY_KEYS.UI_PREFS, JSON.stringify({ minimapCollapsed: this.state.minimapCollapsed }));
      this._storage.setItem(LEGACY_KEYS.QTE_ASSIST, this.state.qteWindowMultiplier !== 1.0 ? '1' : '0');
      this.clearError();
      return true;
    } catch (err) {
      const isQuota = Boolean(
        err && (err.name === 'QuotaExceededError' || err.code === 22 || String(err.message || '').toLowerCase().includes('quota'))
      );
      this._recordError(
        isQuota ? 'STORAGE_QUOTA_EXCEEDED' : 'STORAGE_WRITE_ERROR',
        isQuota
          ? 'No hay espacio disponible para guardar los ajustes. Libera almacenamiento e inténtalo de nuevo.'
          : 'No se pudieron guardar los ajustes en este navegador.',
        err
      );
      return false;
    }
  }

  /** @private */
  _emit(changedKey) {
    const snap = this.getSnapshot();
    for (const cb of this._listeners) {
      cb(snap, changedKey);
    }
  }

  /**
   * Suscribe un callback a cambios de ajustes.
   * @param {(state: Object, changedKey: string|null) => void} cb
   * @returns {() => void} Función para desuscribir.
   */
  subscribe(cb) {
    this._listeners.add(cb);
    return () => this._listeners.delete(cb);
  }

  /**
   * Suscribe un callback a errores de almacenamiento.
   * @param {(err: Object|null) => void} cb
   * @returns {() => void}
   */
  onError(cb) {
    this._errorListeners.add(cb);
    return () => this._errorListeners.delete(cb);
  }

  /**
   * Aplica los atributos de tema, densidad, wireframe, escala de texto y Safe Zone al documento.
   * @param {Document} [doc]
   */
  applyToDocument(doc = typeof document !== 'undefined' ? document : null) {
    if (!doc || !doc.documentElement) return;
    const root = doc.documentElement;
    root.setAttribute('data-ui-theme', this.state.theme);
    root.setAttribute('data-ui-density', this.state.displayPreset);
    root.setAttribute('data-ui-wireframe', this.state.wireframePreview ? 'true' : 'false');
    root.setAttribute('data-reduced-motion', this.state.reducedMotion ? 'true' : 'false');
    root.style.setProperty('--ui-text-scale', String(this.state.textScale));
    root.style.setProperty('--ui-safe-zone-scale', String(this.state.safeZoneScale));

    const scrimMap = { light: '0.52', medium: '0.72', dark: '0.88' };
    const sizeMap = { s: '0.85', m: '1', l: '1.25', xl: '1.5' };
    root.style.setProperty('--ui-qte-scrim-opacity', scrimMap[this.state.qteScrim] || '0.72');
    root.style.setProperty('--ui-qte-glyph-scale', sizeMap[this.state.qteGlyphSize] || '1');
  }
}
