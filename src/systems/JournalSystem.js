/**
 * @module JournalSystem
 * @description Diario interactivo de Santi (*Crónica, Bocetos de Campo, Bestiario Vivo y Reliquias*)
 * inspirado en *Uncharted*, *Hollow Knight* y *Tunic*. Persiste automáticamente en `localStorage`
 * (`be_a_legend_journal_v1`) y emite notificaciones discretas sin interrumpir el combate.
 * @author Be a Legend Team
 * @version 1.0.0
 */

const STORAGE_KEY = 'be_a_legend_journal_v1';

/**
 * Capítulos secuenciales de la historia paralela del Diario (expedición de Caelus, Vortigern y el Primer Portador).
 * Se desbloquean orgánicamente al explorar cabañas, cuevas, murales y guardianes.
 */
export const PARALLEL_JOURNAL_CHAPTERS = [
  {
    id: 'parallel_ch1_threshold',
    chapter: 'CAPÍTULO I · LA GRIETA DEL ALBA',
    title: 'Los Dos Hermanos del Brazalete',
    worldId: 'cave_exit_intro',
    sketchKind: 'relic_arch',
    doodleKind: 'arch',
    text: 'Entre las notas borrosas de Tarak hallé un nombre tachado: Caelus. Antes de que la Reliquia se fracturara en cuatro núcleos, dos portadores compartían su peso. Cuando uno temió al Eclipse, el otro ocultó los sellos bajo tierra.',
    note: '«Si encuentras las cuatro grutas ocultas, verás lo que no quisieron grabar en las plazas.» — Margen de Tarak'
  },
  {
    id: 'parallel_ch2_embers',
    chapter: 'CAPÍTULO II · CENIZAS BAJO EL CLARO',
    title: 'El Pacto de la Gruta de Brasas',
    worldId: 'cave_ember_grotto',
    sketchKind: 'sun_seal',
    doodleKind: 'flame',
    text: 'La piedra fundida de la gruta conserva marcas de un yunque anterior a la aldea. Aquí forjaron la primera guarda contra la Zarza. Quien templó esta cámara no huyó del fuego: lo encerró para que solo un portador digno pudiera despertarlo.',
    note: 'Garabato lateral: tres chispas rodeando una corona rota.'
  },
  {
    id: 'parallel_ch3_spores',
    chapter: 'CAPÍTULO III · RAÍCES QUE RECUERDAN',
    title: 'La Red del Pantano Silente',
    worldId: 'marsh_of_spores',
    sketchKind: 'root_spiral',
    doodleKind: 'spiral',
    text: 'Las esporas no nacieron de la corrupción: fueron el archivo vivo del pantano. Cada raíz guarda ecos de la voz de Lira intentando contener el desborde de energía cinética antes de que partiera los canales.',
    note: '«La naturaleza no olvida el equilibrio, solo espera que alguien cierre la herida.»'
  },
  {
    id: 'parallel_ch4_caldera',
    chapter: 'CAPÍTULO IV · EL CRISOL DIVIDIDO',
    title: 'La Caída del Martillo de Basalto',
    worldId: 'ash_caldera',
    sketchKind: 'forge_crown',
    doodleKind: 'anvil',
    text: 'En las bóvedas del volcán descubrí por qué Vortigern selló la Caldera: la Embestida Cinética podía demoler montañas, pero también desestabilizó la corteza entera. Los herreros sellaron las bóvedas desde dentro.',
    note: 'Boceto de una fisura diagonal partiendo un monolito en dos.'
  },
  {
    id: 'parallel_ch5_zenith',
    chapter: 'CAPÍTULO V · EL OBSERVATORIO DEL ECLIPSE',
    title: 'La Última Órbita del Prisma',
    worldId: 'astral_citadel',
    sketchKind: 'sun_seal',
    doodleKind: 'astrolabe',
    text: 'Cuatro núcleos, cuatro cámaras subterráneas y una sola órbita. La Ciudadela no fue construida para rechazar al mundo inferior, sino como faro para reunir las cuatro afinidades cuando el Eclipse volviera a alzarse.',
    note: '«Cuando las cuatro líneas se cierren, el Brazalete dejará de ser una carga.»'
  }
];

const WORLD_DISPLAY_NAMES = {
  cave_exit_intro: 'Claro de las Reliquias',
  marsh_of_spores: 'Pantano de Esporas',
  ash_caldera: 'Caldera de Ceniza',
  astral_citadel: 'Ciudadela Astral',
  interior_tarak_cabin: 'Cabaña de Tarak',
  interior_forge_workshop: 'Taller del Herrero',
  cave_ember_grotto: 'Mazmorra · Gruta de Brasas',
  cave_mycelium_hollow: 'Mazmorra · Caverna Micelar',
  cave_basalt_vault: 'Mazmorra · Bóveda de Basalto',
  cave_astral_sanctum: 'Mazmorra · Gruta del Observatorio'
};

export function formatJournalWorldName(worldId) {
  if (!worldId) return 'Travesía';
  return WORLD_DISPLAY_NAMES[worldId] || String(worldId).replace(/_/g, ' ');
}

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
        worldId: 'cave_exit_intro',
        doodleKind: 'arch'
      });
    }
    // Sembrar siempre el Capítulo I de la historia paralela para que el Diario tenga contenido inmediato estilo Uncharted
    this.unlockParallelChapter('parallel_ch1_threshold', true);
  }

  /**
   * Desbloquea un capítulo de la historia paralela por ID (idempotente).
   * @param {string} chapterId
   * @param {boolean} [silent=false]
   * @returns {boolean}
   */
  unlockParallelChapter(chapterId, silent = false) {
    const ch = PARALLEL_JOURNAL_CHAPTERS.find((c) => c.id === chapterId);
    if (!ch) return false;
    if (this.chronicle.some((c) => c.id === ch.id)) return false;
    this.chronicle.push({
      id: ch.id,
      chapter: ch.chapter,
      title: ch.title,
      text: ch.text,
      note: ch.note,
      worldId: ch.worldId,
      sketchKind: ch.sketchKind,
      doodleKind: ch.doodleKind,
      isParallel: true
    });
    if (!silent) {
      this.unreadCount++;
      if (this.onEntryAdded) this.onEntryAdded(`Diario · ${ch.title}`, 'chronicle');
    }
    this._save();
    return true;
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
