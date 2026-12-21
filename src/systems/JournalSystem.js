/**
 * @module JournalSystem
 * @description Diario interactivo de Santi (*Crónica, Bocetos de Campo, Bestiario Vivo y Reliquias*)
 * inspirado en *Uncharted*, *Hollow Knight* y *Tunic*. Persiste automáticamente en `localStorage`
 * (`be_a_legend_journal_v1`) y emite notificaciones discretas sin interrumpir el combate.
 * @author Be a Legend Team
 * @version 1.0.0
 */

const STORAGE_KEY = 'be_a_legend_journal_v1';

export class JournalSystem {
  /**
   * @param {Object} [opts={}]
   * @param {((title: string, category: string) => void)|null} [opts.onEntryAdded=null]
   */
  constructor(opts = {}) {
    /** @type {Array<{id: string, title: string, text: string, worldId: string}>} */
    this.chronicle = [];
    /** @type {Array<{id: string, title: string, svgKind: string, hint: string, worldId: string}>} */
    this.sketches = [];
    /** @type {Record<string, {archetype: string, name: string, element: string, style: string, seen: number, defeated: number}>} */
    this.bestiary = {};
    /** @type {Array<{id: string, title: string, text: string, color: string}>} */
    this.relics = [];
    /** @type {number} Contador de entradas nuevas sin leer */
    this.unreadCount = 0;
    /** @type {((title: string, category: string) => void)|null} */
    this.onEntryAdded = typeof opts.onEntryAdded === 'function' ? opts.onEntryAdded : null;

    this._load();
    this._seedDefaultEntry();
  }

  _seedDefaultEntry() {
    if (this.chronicle.length === 0) {
      this.chronicle.push({
        id: 'intro_awakening',
        title: 'El Despertar del Brazalete',
        text: 'Desperté frente a la Cueva Hendida con el Brazalete del Vínculo latente. Si quiero entender las cicatrices de Caelus y Vortigern, debo explorar cada región y anotar lo que descubra.',
        worldId: 'cave_exit_intro'
      });
    }
  }

  _load() {
    if (typeof localStorage === 'undefined') return;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const p = JSON.parse(raw);
      if (!p || typeof p !== 'object') return;
      if (Array.isArray(p.chronicle)) this.chronicle = p.chronicle;
      if (Array.isArray(p.sketches)) this.sketches = p.sketches;
      if (p.bestiary && typeof p.bestiary === 'object') this.bestiary = p.bestiary;
      if (Array.isArray(p.relics)) this.relics = p.relics;
      if (typeof p.unreadCount === 'number') this.unreadCount = p.unreadCount;
    } catch (_) {}
  }

  _save() {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        chronicle: this.chronicle,
        sketches: this.sketches,
        bestiary: this.bestiary,
        relics: this.relics,
        unreadCount: this.unreadCount
      }));
    } catch (_) {}
  }

  /**
   * Añade una nota de crónica en primera persona (idempotente por `id`).
   * @returns {boolean} True si fue nueva
   */
  addChronicle(id, title, text, worldId = 'cave_exit_intro') {
    if (!id || this.chronicle.some((c) => c.id === id)) return false;
    this.chronicle.unshift({ id, title: title || 'Nota de Viaje', text: text || '', worldId });
    this.unreadCount++;
    this._save();
    if (this.onEntryAdded) this.onEntryAdded(title || 'Crónica actualizada', 'chronicle');
    return true;
  }

  /**
   * Desbloquea un boceto ilustrado (SVG) al examinar un mural o enigma antiguo.
   * @returns {boolean} True si fue nuevo
   */
  unlockSketch(id, title, svgKind = 'sun_seal', hint = '', worldId = 'cave_exit_intro') {
    if (!id || this.sketches.some((s) => s.id === id)) return false;
    this.sketches.push({ id, title: title || 'Boceto Antiguo', svgKind, hint, worldId });
    this.unreadCount++;
    this._save();
    if (this.onEntryAdded) this.onEntryAdded(`Boceto: ${title}`, 'sketches');
    return true;
  }

  /**
   * Registra un enemigo en el Bestiario Vivo (avistamiento o derrota).
   */
  recordEnemy(archetype, name, element = 'plantas', style = 'Zealot', defeated = false) {
    if (!archetype) return false;
    let entry = this.bestiary[archetype];
    let isNew = false;
    if (!entry) {
      entry = { archetype, name: name || archetype, element, style, seen: 0, defeated: 0 };
      this.bestiary[archetype] = entry;
      isNew = true;
    }
    entry.seen++;
    if (defeated) entry.defeated++;
    if (isNew) {
      this.unreadCount++;
      if (this.onEntryAdded) this.onEntryAdded(`Bestiario: ${entry.name}`, 'bestiary');
    }
    if (isNew || defeated) this._save();
    return isNew;
  }

  /**
   * Registra una reliquia, núcleo o voto en el apartado de Reliquias del Diario.
   */
  recordRelic(id, title, text, color = '#D4A349') {
    if (!id || this.relics.some((r) => r.id === id)) return false;
    this.relics.push({ id, title: title || 'Reliquia', text: text || '', color });
    this.unreadCount++;
    this._save();
    if (this.onEntryAdded) this.onEntryAdded(`Reliquia: ${title}`, 'relics');
    return true;
  }

  /** Marca todas las entradas como leídas al abrir el Diario. */
  markAllRead() {
    if (this.unreadCount === 0) return;
    this.unreadCount = 0;
    this._save();
  }

  /** Reinicia por completo el Diario (Nueva Campaña). */
  reset() {
    this.chronicle = [];
    this.sketches = [];
    this.bestiary = {};
    this.relics = [];
    this.unreadCount = 0;
    this._seedDefaultEntry();
    if (typeof localStorage !== 'undefined') {
      try { localStorage.removeItem(STORAGE_KEY); } catch (_) {}
    }
  }
}
