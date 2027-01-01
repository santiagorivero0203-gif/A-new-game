/**
 * @module I18nService
 * @description Servicio de internacionalización con soporte **ICU Message Format**
 * (variables nombradas `{name}` y pluralización `{count, plural, =0 {...} one {...} other {...}}`)
 * y **Modo de Pseudolocalización para Dev** (+35% a +40% de expansión, etiquetas cortas ampliadas,
 * caracteres acentuados y delimitadores `[...]` preservando `{placeholders}`).
 * @version 1.0.0
 */

const PSEUDO_MAP = Object.freeze({
  a: 'à', b: 'ƀ', c: 'ç', d: 'ď', e: 'é', f: 'ƒ', g: 'ğ', h: 'ĥ',
  i: 'î', j: 'ĵ', k: 'ķ', l: 'ļ', m: 'ḿ', n: 'ñ', o: 'õ', p: 'ṕ',
  q: 'ɋ', r: 'ř', s: 'š', t: 'ŧ', u: 'ü', v: 'ṽ', w: 'ŵ', x: 'ẋ',
  y: 'ý', z: 'ž',
  A: 'À', B: 'Ɓ', C: 'Ç', D: 'Ď', E: 'É', F: 'Ƒ', G: 'Ğ', H: 'Ĥ',
  I: 'Î', J: 'Ĵ', K: 'Ķ', L: 'Ļ', M: 'Ḿ', N: 'Ñ', O: 'Õ', P: 'Ṕ',
  Q: 'Ɋ', R: 'Ř', S: 'Š', T: 'Ŧ', U: 'Ü', V: 'Ṽ', W: 'Ŵ', X: 'Ẋ',
  Y: 'Ý', Z: 'Ž'
});

const VOWELS = new Set(['a', 'e', 'i', 'o', 'u', 'A', 'E', 'I', 'O', 'U']);

/**
 * Encuentra el cierre de llave `}` balanceado desde `startIdx` (que apunta a `{`).
 * @param {string} str
 * @param {number} startIdx
 * @returns {number}
 */
function findMatchingBrace(str, startIdx) {
  let depth = 0;
  for (let i = startIdx; i < str.length; i++) {
    if (str[i] === '{') depth++;
    else if (str[i] === '}') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

/**
 * Parsea ramas `=0 {...} one {...} other {...}` dentro de un bloque ICU `plural`.
 * @param {string} body
 * @returns {Object.<string, string>}
 */
function parsePluralBranches(body) {
  const branches = {};
  let i = 0;
  while (i < body.length) {
    while (i < body.length && /\s/.test(body[i])) i++;
    if (i >= body.length) break;
    const keyStart = i;
    while (i < body.length && !/[\s{]/.test(body[i])) i++;
    const key = body.slice(keyStart, i).trim();
    while (i < body.length && /\s/.test(body[i])) i++;
    if (body[i] !== '{') break;
    const end = findMatchingBrace(body, i);
    if (end === -1) break;
    branches[key] = body.slice(i + 1, end);
    i = end + 1;
  }
  return branches;
}

/**
 * Formatea una plantilla ICU con variables nombradas y pluralización.
 * @param {string} template
 * @param {Object} [params]
 * @param {string} [locale='es']
 * @returns {string}
 */
export function formatIcuMessage(template, params = {}, locale = 'es') {
  if (typeof template !== 'string') return String(template ?? '');
  let result = '';
  let i = 0;
  while (i < template.length) {
    const ch = template[i];
    if (ch !== '{') {
      result += ch;
      i++;
      continue;
    }
    const end = findMatchingBrace(template, i);
    if (end === -1) {
      result += ch;
      i++;
      continue;
    }
    const expr = template.slice(i + 1, end);
    const commaIdx = expr.indexOf(',');
    if (commaIdx === -1) {
      const varName = expr.trim();
      result += Object.prototype.hasOwnProperty.call(params, varName) ? String(params[varName]) : `{${varName}}`;
    } else {
      const parts = expr.split(',');
      const varName = parts[0].trim();
      const kind = (parts[1] || '').trim();
      if (kind === 'plural') {
        const restStart = expr.indexOf(',', commaIdx + 1);
        const branchBody = restStart >= 0 ? expr.slice(restStart + 1) : '';
        const branches = parsePluralBranches(branchBody);
        const numVal = Number(params[varName] ?? 0);
        const exactKey = `=${numVal}`;
        let chosen = branches[exactKey];
        if (chosen === undefined) {
          let category = 'other';
          try {
            category = new Intl.PluralRules(locale).select(numVal);
          } catch (err) {
            category = numVal === 1 ? 'one' : 'other';
          }
          chosen = branches[category] ?? branches.other ?? '';
        }
        const replacedHash = chosen.replace(/#/g, String(numVal));
        result += formatIcuMessage(replacedHash, params, locale);
      } else {
        result += Object.prototype.hasOwnProperty.call(params, varName) ? String(params[varName]) : `{${varName}}`;
      }
    }
    i = end + 1;
  }
  return result;
}

/**
 * Transforma un texto en cadena pseudolocalizada:
 * - Expande longitud ~+38% (etiquetas cortas <= 8 chars pueden crecer hasta ~150% con guiones bajos).
 * - Sustituye letras latinas ASCII por variantes acentuadas.
 * - Envuelve en delimitadores `[...]` y conserva `{placeholders}` y bloques ICU intactos.
 * @param {string} text
 * @returns {string}
 */
export function pseudolocalizeString(text) {
  if (typeof text !== 'string' || text.length === 0) return '[]';
  let core = '';
  let plainLen = 0;
  let i = 0;

  while (i < text.length) {
    if (text[i] === '{') {
      const end = findMatchingBrace(text, i);
      if (end !== -1) {
        core += text.slice(i, end + 1);
        i = end + 1;
        continue;
      }
    }
    const ch = text[i];
    const mapped = PSEUDO_MAP[ch] ?? ch;
    core += mapped;
    plainLen++;
    if (VOWELS.has(ch) && plainLen % 2 === 1) {
      core += mapped;
    }
    i++;
  }

  // Garantizar expansión mínima +35%–40% (etiquetas cortas crecen más para detectar cortes tempranos)
  const targetExtra = plainLen <= 8
    ? Math.max(3, Math.ceil(plainLen * 0.75))
    : Math.max(2, Math.ceil(plainLen * 0.38));
  const currentExtra = core.length - plainLen - (text.length - plainLen);
  const padNeeded = Math.max(0, targetExtra - Math.max(0, currentExtra));
  const pad = padNeeded > 0 ? '_'.repeat(padNeeded) : '';
  return `[${core}${pad}]`;
}

export class I18nService {
  /**
   * @param {Object} [options]
   * @param {string} [options.locale='es']
   * @param {Object.<string, Object.<string, string>>} [options.catalogs]
   * @param {boolean} [options.pseudoloc=false]
   */
  constructor({ locale = 'es', catalogs = {}, pseudoloc = false } = {}) {
    this.locale = locale;
    this.catalogs = { ...catalogs };
    this.pseudoloc = Boolean(pseudoloc);
    /** @type {Set<() => void>} */
    this._listeners = new Set();
  }

  /**
   * Registra o reemplaza el diccionario de un idioma.
   * @param {string} locale
   * @param {Object.<string, string>} messages
   */
  registerLocale(locale, messages) {
    this.catalogs[locale] = { ...(this.catalogs[locale] || {}), ...messages };
  }

  /**
   * Activa o desactiva el modo de pseudolocalización para QA visual.
   * @param {boolean} enabled
   */
  setPseudoloc(enabled) {
    const next = Boolean(enabled);
    if (this.pseudoloc === next) return;
    this.pseudoloc = next;
    for (const cb of this._listeners) cb();
  }

  /**
   * Resuelve una clave externa con formato ICU y pseudolocalización opcional.
   * Si falta la clave devuelve el marcador visible `⟦key⟧` para detectar errores de inmediato.
   * @param {string} key
   * @param {Object} [params]
   * @returns {string}
   */
  t(key, params = {}) {
    const dict = this.catalogs[this.locale] || {};
    const template = dict[key];
    if (typeof template !== 'string') {
      return `⟦${key}⟧`;
    }
    const formatted = formatIcuMessage(template, params, this.locale);
    if (!this.pseudoloc) return formatted;
    // Evitar corchetes anidados cuando un parámetro proviene de otro t() en modo pseudoloc.
    const cleanParams = {};
    for (const [k, v] of Object.entries(params)) {
      if (typeof v === 'string' && v.startsWith('[') && v.endsWith(']') && v.length >= 2) {
        cleanParams[k] = v.slice(1, -1);
      } else {
        cleanParams[k] = v;
      }
    }
    // Pseudolocalizar el resultado preservando números/valores ya formateados: aplicar a plantilla
    // no-plural directa o al texto formateado cuando contiene ramas plurales.
    if (template.includes('plural,')) {
      return pseudolocalizeString(formatIcuMessage(template, cleanParams, this.locale));
    }
    return formatIcuMessage(pseudolocalizeString(template), cleanParams, this.locale);
  }

  /** @param {() => void} cb @returns {() => void} */
  subscribe(cb) {
    this._listeners.add(cb);
    return () => this._listeners.delete(cb);
  }
}
