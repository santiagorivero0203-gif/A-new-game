/**
 * @module InputGlyphResolver
 * @description Capa pura `Acción -> Dispositivo Activo -> Glifo SVG`.
 * Soporta `kbm`, `xbox`, `playstation`, `switch` y `touch` con terminología estricta
 * por plataforma (sin mezclar nombres de botones) e iconografía SVG matemática limpia.
 * @version 1.0.0
 */

export const GLYPH_FAMILIES = Object.freeze(['kbm', 'xbox', 'playstation', 'switch', 'touch']);

const GLYPH_TABLE = Object.freeze({
  kbm: {
    confirm:  { label: 'Enter',   aria: 'Tecla Enter',    shape: 'key' },
    back:     { label: 'Esc',     aria: 'Tecla Escape',   shape: 'key' },
    navigate: { label: '↑↓',      aria: 'Teclas de flecha', shape: 'key' },
    pause:    { label: 'Esc',     aria: 'Tecla Escape',   shape: 'key' },
    tabPrev:  { label: 'Q',       aria: 'Tecla Q',        shape: 'key' },
    tabNext:  { label: 'E',       aria: 'Tecla E',        shape: 'key' },
    attack:   { label: 'J',       aria: 'Tecla J',        shape: 'key' },
    dodge:    { label: 'Espacio', aria: 'Barra espaciadora', shape: 'wideKey' },
    parry:    { label: 'Shift',   aria: 'Tecla Shift',    shape: 'wideKey' },
    interact: { label: 'E',       aria: 'Tecla E',        shape: 'key' },
    ability:  { label: 'K',       aria: 'Tecla K',        shape: 'key' }
  },
  xbox: {
    confirm:  { label: 'A',  aria: 'Botón A de Xbox',     shape: 'circle' },
    back:     { label: 'B',  aria: 'Botón B de Xbox',     shape: 'circle' },
    navigate: { label: '✚',  aria: 'Cruceta de Xbox',     shape: 'dpad' },
    pause:    { label: '≡',  aria: 'Botón Menú de Xbox',  shape: 'pill' },
    tabPrev:  { label: 'LB', aria: 'Botón LB de Xbox',    shape: 'bumper' },
    tabNext:  { label: 'RB', aria: 'Botón RB de Xbox',    shape: 'bumper' },
    attack:   { label: 'X',  aria: 'Botón X de Xbox',     shape: 'circle' },
    dodge:    { label: 'A',  aria: 'Botón A de Xbox',     shape: 'circle' },
    parry:    { label: 'LT', aria: 'Gatillo LT de Xbox',  shape: 'bumper' },
    interact: { label: 'RT', aria: 'Gatillo RT de Xbox',  shape: 'bumper' },
    ability:  { label: 'Y',  aria: 'Botón Y de Xbox',     shape: 'circle' }
  },
  playstation: {
    confirm:  { label: 'Cruz',      aria: 'Botón Cruz de PlayStation',      shape: 'psCross' },
    back:     { label: 'Círculo',   aria: 'Botón Círculo de PlayStation',   shape: 'psCircle' },
    navigate: { label: 'D-Pad',     aria: 'Botones direccionales DualSense', shape: 'dpad' },
    pause:    { label: 'Options',   aria: 'Botón Options de PlayStation',   shape: 'pill' },
    tabPrev:  { label: 'L1',        aria: 'Botón L1 de PlayStation',        shape: 'bumper' },
    tabNext:  { label: 'R1',        aria: 'Botón R1 de PlayStation',        shape: 'bumper' },
    attack:   { label: 'Cuadrado',  aria: 'Botón Cuadrado de PlayStation',  shape: 'psSquare' },
    dodge:    { label: 'Cruz',      aria: 'Botón Cruz de PlayStation',      shape: 'psCross' },
    parry:    { label: 'L2',        aria: 'Gatillo L2 de PlayStation',      shape: 'bumper' },
    interact: { label: 'R2',        aria: 'Gatillo R2 de PlayStation',      shape: 'bumper' },
    ability:  { label: 'Triángulo', aria: 'Botón Triángulo de PlayStation', shape: 'psTriangle' }
  },
  switch: {
    confirm:  { label: 'A', aria: 'Botón A de Switch',     shape: 'circle' },
    back:     { label: 'B', aria: 'Botón B de Switch',     shape: 'circle' },
    navigate: { label: '✚', aria: 'Botones direccionales Switch', shape: 'dpad' },
    pause:    { label: '+', aria: 'Botón Más de Switch',   shape: 'circle' },
    tabPrev:  { label: 'L', aria: 'Botón L de Switch',     shape: 'bumper' },
    tabNext:  { label: 'R', aria: 'Botón R de Switch',     shape: 'bumper' },
    attack:   { label: 'Y', aria: 'Botón Y de Switch',     shape: 'circle' },
    dodge:    { label: 'B', aria: 'Botón B de Switch',     shape: 'circle' },
    parry:    { label: 'ZL', aria: 'Gatillo ZL de Switch', shape: 'bumper' },
    interact: { label: 'ZR', aria: 'Gatillo ZR de Switch', shape: 'bumper' },
    ability:  { label: 'X', aria: 'Botón X de Switch',     shape: 'circle' }
  },
  touch: {
    confirm:  { label: 'TOCAR',   aria: 'Tocar en pantalla',    shape: 'touch' },
    back:     { label: 'VOLVER',  aria: 'Botón Volver táctil',  shape: 'touch' },
    navigate: { label: 'DESLIZAR', aria: 'Deslizar en pantalla', shape: 'touch' },
    pause:    { label: 'PAUSA',   aria: 'Botón Pausa táctil',   shape: 'touch' },
    tabPrev:  { label: '◀',       aria: 'Pestaña anterior',     shape: 'touch' },
    tabNext:  { label: '▶',       aria: 'Pestaña siguiente',    shape: 'touch' },
    attack:   { label: 'ESPADA',  aria: 'Botón Espada táctil',  shape: 'touch' },
    dodge:    { label: 'DASH',    aria: 'Botón Dash táctil',    shape: 'touch' },
    parry:    { label: 'GUARDIA', aria: 'Botón Guardia táctil', shape: 'touch' },
    interact: { label: 'USAR',    aria: 'Botón Usar táctil',    shape: 'touch' },
    ability:  { label: 'PODER',   aria: 'Botón Poder táctil',   shape: 'touch' }
  }
});

function buildSvgMarkup(shape, shortLabel) {
  const base = 'xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"';
  switch (shape) {
    case 'psCross':
      return `<svg ${base}><circle cx="12" cy="12" r="9"/><path d="M8.5 8.5l7 7M15.5 8.5l-7 7"/></svg>`;
    case 'psCircle':
      return `<svg ${base}><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.5"/></svg>`;
    case 'psSquare':
      return `<svg ${base}><circle cx="12" cy="12" r="9"/><rect x="8.5" y="8.5" width="7" height="7" rx="1"/></svg>`;
    case 'psTriangle':
      return `<svg ${base}><circle cx="12" cy="12" r="9"/><polygon points="12,7.5 16.5,15.5 7.5,15.5"/></svg>`;
    case 'dpad':
      return `<svg ${base}><path d="M10 3h4v7h7v4h-7v7h-4v-7H3v-4h7z"/></svg>`;
    case 'bumper':
      return `<svg ${base}><path d="M4 15V9a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/></svg>`;
    case 'touch':
      return `<svg ${base}><circle cx="12" cy="10" r="3"/><path d="M12 3v1M5 10h1M18 10h1M7 5l.8.8M17 5l-.8.8M12 13v8"/></svg>`;
    case 'circle':
      return `<svg ${base}><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="1" fill="currentColor" stroke="none"/></svg>`;
    default: {
      const rx = shape === 'pill' ? '9' : '4';
      const charTag = shortLabel.length <= 2 ? shortLabel : '';
      if (charTag) {
        return `<svg ${base}><rect x="3" y="4" width="18" height="16" rx="${rx}"/><path d="M6 17h12"/></svg>`;
      }
      return `<svg ${base}><rect x="2.5" y="5" width="19" height="14" rx="${rx}"/><path d="M6 16h12"/></svg>`;
    }
  }
}

export class InputGlyphResolver {
  /**
   * @param {import('../core/InputDeviceTracker.js').InputDeviceTracker|null} [deviceTracker=null]
   */
  constructor(deviceTracker = null) {
    this.deviceTracker = deviceTracker;
  }

  /**
   * Resuelve una acción lógica al descriptor y glifo SVG del dispositivo activo.
   * @param {string} action - 'confirm'|'back'|'navigate'|'pause'|'tabPrev'|'tabNext'|'attack'|'dodge'|'parry'|'interact'|'ability'
   * @param {string} [forcedFamily]
   * @returns {{ family: string, action: string, label: string, ariaLabel: string, svgMarkup: string, isIconOnly: boolean }}
   */
  resolve(action, forcedFamily = undefined) {
    const rawFam = forcedFamily || this.deviceTracker?.getActiveFamily?.() || 'kbm';
    const family = GLYPH_FAMILIES.includes(rawFam) ? rawFam : 'kbm';
    const table = GLYPH_TABLE[family] || GLYPH_TABLE.kbm;
    const entry = table[action] || table.confirm;
    return {
      family,
      action,
      label: entry.label,
      ariaLabel: entry.aria,
      svgMarkup: buildSvgMarkup(entry.shape, entry.label),
      isIconOnly: entry.shape === 'dpad'
    };
  }

  /**
   * Renderiza una insignia HTML compacta con SVG geométrico + texto vivo del botón.
   * @param {string} action
   * @param {string} [forcedFamily]
   * @returns {string}
   */
  renderBadgeHtml(action, forcedFamily = undefined) {
    const g = this.resolve(action, forcedFamily);
    return `<span class="ui-glyph-badge" data-glyph-family="${g.family}" aria-label="${g.ariaLabel}">${g.svgMarkup}<span class="ui-glyph-label">${g.label}</span></span>`;
  }
}
