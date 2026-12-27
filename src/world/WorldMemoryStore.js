/**
 * @module WorldMemoryStore
 * @description Almacén ligero desacoplado de memoria persistente entre escenarios/biomas y sesiones.
 * Conserva únicamente los registros compactos de entidades mutadas (`[uid, state]`) y la máscara
 * binaria de Niebla de Guerra (`Uint32Array`, ~48-80 bytes por mundo) sincronizada con `localStorage`,
 * permitiendo regresar entre mundos o recargar el navegador sin perder cartografía ni monumentos.
 * Cero dependencias con otras clases del motor.
 * @author Be a Legend Team
 * @version 2.0.0
 */

const STORAGE_KEY = 'be_a_legend_world_memory_v1';

export class WorldMemoryStore {
  constructor() {
    /** @type {Map<string, Array<[string, Object]>>} */
    this._worlds = new Map();
    /** @type {Map<string, Uint32Array>} */
    this._minimapMasks = new Map();
    /** @type {Map<string, Record<string, any>>} Banderas persistentes por mundo (braseros, restauraciones, cofres) */
    this._worldFlags = new Map();
    /** @type {Record<string, any>} Metadatos globales y versión de migración */
    this._meta = { schemaVersion: 3 };
    /** @type {number|null} Handle de persistencia diferida */
    this._saveTimer = null;

    this._loadFromStorage();
  }

  /**
   * Restaura deltas compactos y máscaras de exploración desde `localStorage` si existen.
   * @private
   */
  _loadFromStorage() {
    if (typeof localStorage === 'undefined') return;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return;

      if (parsed.worlds && typeof parsed.worlds === 'object') {
        for (const [worldId, entries] of Object.entries(parsed.worlds)) {
          if (Array.isArray(entries)) {
            this._worlds.set(worldId, entries);
          }
        }
      }

      if (parsed.masks && typeof parsed.masks === 'object') {
        for (const [worldId, arr] of Object.entries(parsed.masks)) {
          if (Array.isArray(arr) && arr.length > 0) {
            const typed = new Uint32Array(arr.length);
            for (let i = 0; i < arr.length; i++) {
              typed[i] = arr[i] >>> 0;
            }
            this._minimapMasks.set(worldId, typed);
          }
        }
      }

      if (parsed.flags && typeof parsed.flags === 'object') {
        for (const [worldId, flagMap] of Object.entries(parsed.flags)) {
          if (flagMap && typeof flagMap === 'object') {
            this._worldFlags.set(worldId, { ...flagMap });
          }
        }
      }
      if (parsed.meta && typeof parsed.meta === 'object') {
        this._meta = { schemaVersion: 3, ...parsed.meta };
      }
    } catch (_) {
      // Ignorar fallos de almacenamiento en entornos restringidos
    }
  }

  /**
   * Programa una serialización diferida (debounce 450 ms) para evitar I/O síncrono en ráfagas.
   * @private
   */
  _schedulePersist() {
    if (typeof localStorage === 'undefined' || this._saveTimer !== null) return;
    this._saveTimer = setTimeout(() => {
      this._saveTimer = null;
      this.persistNow();
    }, 450);
  }

  /**
   * Escribe inmediatamente el estado compacto de mundos y Niebla de Guerra en `localStorage`.
   */
  persistNow() {
    if (this._saveTimer !== null) {
      clearTimeout(this._saveTimer);
      this._saveTimer = null;
    }
    if (typeof localStorage === 'undefined') return;
    try {
      const worldsObj = {};
      for (const [worldId, entries] of this._worlds.entries()) {
        worldsObj[worldId] = entries;
      }
      const masksObj = {};
      for (const [worldId, mask] of this._minimapMasks.entries()) {
        masksObj[worldId] = Array.from(mask);
      }
      const flagsObj = {};
      for (const [worldId, flagMap] of this._worldFlags.entries()) {
        flagsObj[worldId] = flagMap;
      }
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        v: 3,
        worlds: worldsObj,
        masks: masksObj,
        flags: flagsObj,
        meta: this._meta
      }));
    } catch (_) {
      // Evitar interrupciones por cuota llena o modo privado
    }
  }

  /**
   * Guarda una copia compacta de estados mutados para un escenario concreto.
   * @param {string} worldId
   * @param {Array<[string, Object]>} entries
   */
  save(worldId, entries) {
    if (!worldId || !Array.isArray(entries)) return;
    this._worlds.set(worldId, entries);
    this._schedulePersist();
  }

  /**
   * Recupera los estados recordados de un escenario si ya fue visitado antes.
   * @param {string} worldId
   * @returns {Array<[string, Object]>|null}
   */
  restore(worldId) {
    return this._worlds.get(worldId) || null;
  }

  /**
   * Guarda la máscara binaria de chunks explorados del minimapa (~48-80 bytes).
   * @param {string} worldId
   * @param {Uint32Array|null} mask
   */
  saveMinimapMask(worldId, mask) {
    if (!worldId || !mask) return;
    this._minimapMasks.set(worldId, new Uint32Array(mask));
    this._schedulePersist();
  }

  /**
   * Recupera la máscara de exploración de Niebla de Guerra del minimapa para `worldId`.
   * @param {string} worldId
   * @returns {Uint32Array|null}
   */
  restoreMinimapMask(worldId) {
    const saved = this._minimapMasks.get(worldId);
    return saved ? new Uint32Array(saved) : null;
  }

  /**
   * Guarda una bandera persistente de estado del mundo (brasero encendido, puente restaurado, puzle).
   * @param {string} worldId
   * @param {string} key
   * @param {any} value
   */
  setWorldFlag(worldId, key, value = true) {
    if (!worldId || !key) return;
    let map = this._worldFlags.get(worldId);
    if (!map) {
      map = {};
      this._worldFlags.set(worldId, map);
    }
    if (map[key] === value) return;
    map[key] = value;
    this._schedulePersist();
  }

  /**
   * Consulta una bandera persistente de estado del mundo.
   * @param {string} worldId
   * @param {string} key
   * @param {any} [fallback=false]
   * @returns {any}
   */
  getWorldFlag(worldId, key, fallback = false) {
    const map = this._worldFlags.get(worldId);
    return (map && key in map) ? map[key] : fallback;
  }

  /**
   * Lee o escribe metadatos globales (ej. versión de migración económica).
   * @param {string} key
   * @param {any} [fallback=null]
   * @returns {any}
   */
  getMeta(key, fallback = null) {
    return (this._meta && key in this._meta) ? this._meta[key] : fallback;
  }

  /**
   * @param {string} key
   * @param {any} value
   */
  setMeta(key, value) {
    if (!key) return;
    this._meta[key] = value;
    this._schedulePersist();
  }

  /**
   * Limpia toda la memoria entre mundos tanto en RAM como en `localStorage` (ej. nueva campaña).
   */
  clear() {
    if (this._saveTimer !== null) {
      clearTimeout(this._saveTimer);
      this._saveTimer = null;
    }
    this._worlds.clear();
    this._minimapMasks.clear();
    this._worldFlags.clear();
    this._meta = { schemaVersion: 3 };
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch (_) {}
    }
  }
}
