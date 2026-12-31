/**
 * @module InteriorSpriteAtlas
 * @description Generador y caché Flyweight de sprites pixel-art multi-frame (4 fotogramas)
 * para interiores, muebles, luminarias físicas, vetas minerales, las 5 poses de micro-interacción
 * de Santi y retratos animados de artesanos (`blacksmith`, `alchemist`, `innkeeper`, `archivist`).
 *
 * Respeta estrictamente `art-direction.md`:
 * - Contorno limpio `#0B101D` (anime inking), sombreado de 3–4 tonos, luz fija `top-left 35°`.
 * - Cero rectángulos planos ni neones prohibidos; cero alocaciones en runtime (cacheado en `Map`).
 * @author Be a Legend Team
 * @version 1.0.0
 */

const INK = '#0B101D';
const _stripCache = new Map();
const _poseCache = new Map();
const _artisanCache = new Map();

function makeCanvas(w, h) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (ctx) ctx.imageSmoothingEnabled = false;
  return { c, ctx };
}

function drawBevelBox(ctx, x, y, w, h, base, hi, sh) {
  ctx.fillStyle = INK;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = base;
  ctx.fillRect(x + 1, y + 1, w - 2, h - 2);
  ctx.fillStyle = hi;
  ctx.fillRect(x + 1, y + 1, w - 2, 2);
  ctx.fillRect(x + 1, y + 1, 2, h - 2);
  ctx.fillStyle = sh;
  ctx.fillRect(x + 2, y + h - 3, w - 3, 2);
  ctx.fillRect(x + w - 3, y + 2, 2, h - 3);
}

/**
 * Genera y cachea una tira horizontal de 4 fotogramas para cualquiera de los 20 props
 * arquitectónicos, de oficio o extracción.
 * @param {string} propType
 * @param {string} [biome='interior_wood']
 * @returns {{ canvas: HTMLCanvasElement, frameW: number, frameH: number, frames: number }|null}
 */
export function getModernPropStrip(propType, biome = 'interior_wood') {
  const key = `${propType}:${biome}`;
  if (_stripCache.has(key)) return _stripCache.get(key);

  const dims = {
    quench_trough:       [44, 28],
    alchemy_alembic:     [42, 42],
    herb_drying_rack:    [44, 38],
    elixir_shelf:        [48, 38],
    mortar_station:      [32, 28],
    inn_hearth_pot:      [56, 42],
    rumor_board:         [48, 36],
    inn_counter:         [72, 32],
    cartography_table:   [56, 36],
    monument_rubbing_desk:[44, 32],
    astrolabe_stand:     [36, 44],
    mineral_vein:        [36, 34],
    wall_sconce:         [20, 28],
    wall_window:         [64, 36],
    floor_skylight:      [64, 48],
    stairs_portal:       [48, 44],
    reading_lectern:     [36, 36],
    tall_bookshelf:      [48, 54],
    interior_balustrade: [32, 20],
    interior_arch:       [64, 40]
  };
  const [fw, fh] = dims[propType] || [36, 36];
  const frames = 4;
  const made = makeCanvas(fw * frames, fh);
  if (!made || !made.ctx) return null;
  const { c, ctx } = made;

  for (let f = 0; f < frames; f++) {
    const ox = f * fw;
    ctx.save();
    ctx.translate(ox, 0);
    _drawPropFrame(ctx, propType, fw, fh, f, biome);
    ctx.restore();
  }

  const entry = { canvas: c, frameW: fw, frameH: fh, frames };
  _stripCache.set(key, entry);
  return entry;
}

function _drawPropFrame(ctx, pt, w, h, f, biome) {
  const wave = f % 2 === 0 ? 0 : 1;
  if (pt === 'quench_trough') {
    drawBevelBox(ctx, 2, 4, w - 4, h - 6, '#334155', '#64748B', '#1E293B');
    // Refuerzos de hierro remachados
    ctx.fillStyle = '#0B101D';
    ctx.fillRect(10, 4, 3, h - 6);
    ctx.fillRect(w - 13, 4, 3, h - 6);
    ctx.fillStyle = '#D4A349';
    ctx.fillRect(11, 8, 1, 2);
    ctx.fillRect(w - 12, 8, 1, 2);
    // Agua con ondas animadas 4-frame
    ctx.fillStyle = '#1E3A5F';
    ctx.fillRect(5, 7, w - 10, h - 13);
    ctx.fillStyle = '#2B6E86';
    ctx.fillRect(6, 8, w - 12, h - 15);
    ctx.fillStyle = '#93C5FD';
    ctx.fillRect(8 + f * 3, 10 + wave, 10, 2);
    ctx.fillRect(w - 20 - f * 2, 14 - wave, 8, 1);
    // Vapor sutil ascendente
    ctx.fillStyle = 'rgba(230,236,242,0.55)';
    ctx.fillRect(14 + f * 2, 3 - (f & 1), 2, 3);
    ctx.fillRect(28 - f, 2, 2, 2);
  } else if (pt === 'alchemy_alembic') {
    // Mesa de cedro
    drawBevelBox(ctx, 2, 22, w - 4, h - 24, '#4B3322', '#7A4E2D', '#261810');
    // Hornillo de hierro con brasa salvia
    drawBevelBox(ctx, 11, 17, 20, 9, '#334155', '#64748B', '#1E293B');
    ctx.fillStyle = f % 2 === 0 ? '#4E9F85' : '#6EE7B7';
    ctx.fillRect(16, 20, 10, 4);
    // Matraz esférico de vidrio
    ctx.fillStyle = INK;
    ctx.fillRect(10, 6, 22, 15);
    ctx.fillRect(16, 2, 10, 5);
    ctx.fillStyle = '#1F312D';
    ctx.fillRect(12, 8, 18, 11);
    ctx.fillStyle = '#4E9F85';
    ctx.fillRect(13, 12 + wave, 16, 6 - wave);
    // Burbujas animadas y reflejo de vidrio top-left
    ctx.fillStyle = '#6EE7B7';
    ctx.fillRect(15 + f * 3, 12 - (f & 1) * 2, 3, 3);
    ctx.fillStyle = '#E6ECF2';
    ctx.fillRect(13, 8, 3, 5);
    // Tubo serpentín de latón
    ctx.fillStyle = '#D4A349';
    ctx.fillRect(26, 4, 9, 2);
    ctx.fillRect(33, 4, 2, 14);
    // Gota destilada cayendo
    ctx.fillStyle = '#6EE7B7';
    ctx.fillRect(33, 18 + (f * 2), 2, 2);
  } else if (pt === 'herb_drying_rack') {
    drawBevelBox(ctx, 3, 4, 5, h - 6, '#5C381E', '#7A4E2D', '#261810');
    drawBevelBox(ctx, w - 8, 4, 5, h - 6, '#5C381E', '#7A4E2D', '#261810');
    drawBevelBox(ctx, 2, 5, w - 4, 5, '#6B4223', '#9A6B41', '#3C2719');
    const herbCols = ['#4E9F85', '#34D399', '#6B8E55', '#A38B5A'];
    for (let i = 0; i < 4; i++) {
      const sway = ((f + i) & 1) === 0 ? 0 : 1;
      const hx = 9 + i * 8 + sway;
      ctx.fillStyle = INK;
      ctx.fillRect(hx - 1, 10, 7, 17);
      ctx.fillStyle = herbCols[i];
      ctx.fillRect(hx, 11, 5, 13);
      ctx.fillStyle = '#D4A349';
      ctx.fillRect(hx, 11, 5, 2);
      ctx.fillStyle = '#E6ECF2';
      ctx.fillRect(hx + 1, 15, 2, 2);
    }
  } else if (pt === 'elixir_shelf' || pt === 'tall_bookshelf') {
    const isTall = pt === 'tall_bookshelf';
    drawBevelBox(ctx, 2, 2, w - 4, h - 4, '#3C2719', '#6B4223', '#1E140E');
    const rows = isTall ? 3 : 2;
    const rowH = isTall ? 14 : 13;
    const cols = isTall
      ? ['#5C2A2E', '#2F4054', '#4E9F85', '#7A4E2D', '#4A3A35', '#D4A349']
      : ['#4E9F85', '#38BDF8', '#E06D3B', '#A855F7', '#D4A349', '#6EE7B7'];
    for (let r = 0; r < rows; r++) {
      const ry = 6 + r * (rowH + 2);
      ctx.fillStyle = '#121A24';
      ctx.fillRect(5, ry, w - 10, rowH);
      for (let i = 0; i < 6; i++) {
        const bx = 6 + i * 6;
        ctx.fillStyle = cols[(i + r * 2) % cols.length];
        if (isTall) {
          ctx.fillRect(bx, ry + 2 + (i % 2), 5, rowH - 3 - (i % 2));
          ctx.fillStyle = '#E6ECF2';
          ctx.fillRect(bx + 1, ry + 4, 3, 1);
        } else {
          // Frascos facetados con destello alterno
          ctx.fillRect(bx + 1, ry + 4, 4, rowH - 5);
          ctx.fillStyle = '#E6ECF2';
          if ((f + i + r) % 4 === 0) ctx.fillRect(bx + 2, ry + 5, 1, 2);
          ctx.fillStyle = '#D4A349';
          ctx.fillRect(bx + 2, ry + 2, 2, 2);
        }
      }
    }
    // Remate superior de cornisa
    ctx.fillStyle = '#D4A349';
    ctx.fillRect(4, 3, w - 8, 1);
  } else if (pt === 'mortar_station') {
    drawBevelBox(ctx, 2, 12, w - 4, h - 14, '#4B3322', '#7A4E2D', '#261810');
    drawBevelBox(ctx, 8, 6, 16, 12, '#475569', '#94A3B8', '#1E293B');
    ctx.fillStyle = '#4E9F85';
    ctx.fillRect(10, 8, 12, 5);
    const px = 14 + (f === 1 ? 2 : f === 3 ? -2 : 0);
    ctx.fillStyle = '#D4A349';
    ctx.fillRect(px, 2 + (f & 1), 4, 10);
  } else if (pt === 'inn_hearth_pot') {
    // Chimenea arqueada de piedra
    drawBevelBox(ctx, 2, 2, w - 4, h - 4, '#334155', '#475569', '#1E293B');
    ctx.fillStyle = '#0D131C';
    ctx.fillRect(10, 12, w - 20, h - 16);
    // Fuego 4-frame bajo el caldero
    const flameH = 6 + (f % 3);
    ctx.fillStyle = '#C96A42';
    ctx.fillRect(18, h - 6 - flameH, w - 36, flameH);
    ctx.fillStyle = '#E09F6B';
    ctx.fillRect(22, h - 4 - Math.max(3, flameH - 2), w - 44, Math.max(3, flameH - 2));
    // Caldero de hierro colgando de cadena
    ctx.fillStyle = '#64748B';
    ctx.fillRect(Math.floor(w / 2) - 1, 10, 2, 8);
    drawBevelBox(ctx, 18, 16, 20, 14, '#1E293B', '#475569', '#0B101D');
    ctx.fillStyle = '#E09F6B';
    ctx.fillRect(21, 17, 14, 3);
    // Vapor ascendente animado
    ctx.fillStyle = 'rgba(230,236,242,0.5)';
    ctx.fillRect(23 + wave, 11 - f, 2, 4);
    ctx.fillRect(30 - wave, 9 - (f % 3), 2, 4);
  } else if (pt === 'rumor_board') {
    drawBevelBox(ctx, 2, 2, w - 4, h - 4, '#5C381E', '#7A4E2D', '#261810');
    ctx.fillStyle = '#3C2719';
    ctx.fillRect(5, 5, w - 10, h - 10);
    // Pergaminos clavados con ligero aleteo
    const fl = f & 1;
    ctx.fillStyle = '#EAE2D3';
    ctx.fillRect(7, 7, 13, 14 + fl);
    ctx.fillRect(23, 8, 17, 12);
    ctx.fillRect(14, 21, 15, 9 - fl);
    ctx.fillStyle = '#2B241D';
    ctx.fillRect(9, 11, 9, 1);
    ctx.fillRect(9, 14, 7, 1);
    ctx.fillRect(25, 12, 12, 1);
    ctx.fillStyle = '#D4A349';
    ctx.fillRect(12, 8, 2, 2);
    ctx.fillRect(30, 9, 2, 2);
    ctx.fillRect(20, 22, 2, 2);
  } else if (pt === 'inn_counter') {
    drawBevelBox(ctx, 2, 6, w - 4, h - 8, '#4B3322', '#7A4E2D', '#261810');
    ctx.fillStyle = '#9A6B41';
    ctx.fillRect(3, 6, w - 6, 4);
    // Jarras y vela animada en el mostrador
    drawBevelBox(ctx, 10, 2, 8, 8, '#64748B', '#CBD5E1', '#334155');
    ctx.fillStyle = '#E09F6B';
    ctx.fillRect(34, 1, 3, 5);
    ctx.fillStyle = f % 2 === 0 ? '#FFF7E0' : '#D4A349';
    ctx.fillRect(34 + (f & 1), 0, 2, 2);
    drawBevelBox(ctx, w - 22, 3, 10, 7, '#EAE2D3', '#FFFFFF', '#94A3B8');
  } else if (pt === 'cartography_table' || pt === 'monument_rubbing_desk') {
    drawBevelBox(ctx, 2, 4, w - 4, h - 6, '#2F4054', '#475569', '#141D26');
    ctx.fillStyle = '#EAE2D3';
    ctx.fillRect(7, 7, w - 14, h - 14);
    // Líneas de ruta y brújula en el mapa
    ctx.fillStyle = '#2B241D';
    ctx.fillRect(12, 12, w - 28, 1);
    ctx.fillRect(16, 17, w - 34, 1);
    ctx.fillStyle = '#C96A42';
    ctx.fillRect(18 + f * 3, 12, 2, 2);
    // Vela / tintero de latón
    ctx.fillStyle = '#D4A349';
    ctx.fillRect(w - 14, 9, 4, 4);
  } else if (pt === 'astrolabe_stand') {
    drawBevelBox(ctx, 8, 26, w - 16, h - 28, '#192330', '#475569', '#0D131C');
    const cx = Math.floor(w * 0.5);
    const cy = 15;
    ctx.strokeStyle = '#D4A349';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 11, 0, Math.PI * 2);
    ctx.stroke();
    // Anillo interior girando en 4 pasos
    const ang = (f * Math.PI) / 4;
    const rx = Math.round(Math.cos(ang) * 7);
    const ry = Math.round(Math.sin(ang) * 7);
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(cx + rx - 2, cy + ry - 2, 4, 4);
    ctx.fillStyle = '#FFF7E0';
    ctx.fillRect(cx - 1, cy - 1, 2, 2);
  } else if (pt === 'mineral_vein') {
    const mc = biome.includes('mycelium') || biome.includes('marsh') ? '#34D399'
      : biome.includes('basalt') || biome.includes('ash') ? '#38BDF8'
        : biome.includes('astral') ? '#A855F7'
          : '#E06D3B';
    drawBevelBox(ctx, 3, 8, w - 6, h - 10, '#334155', '#475569', '#1E293B');
    ctx.fillStyle = mc;
    ctx.fillRect(8, 12, 8, 12);
    ctx.fillRect(19, 10, 9, 14);
    ctx.fillRect(14, 6, 5, 8);
    // Destello itinerante de veta
    ctx.fillStyle = '#FFF7E0';
    if (f === 0) ctx.fillRect(9, 13, 3, 3);
    if (f === 1) ctx.fillRect(21, 12, 3, 3);
    if (f === 2) ctx.fillRect(15, 7, 2, 2);
  } else if (pt === 'wall_sconce') {
    // Halo sutil cálido proyectado sobre el muro detrás de la antorcha
    ctx.fillStyle = f % 2 === 0 ? 'rgba(224, 159, 107, 0.24)' : 'rgba(212, 163, 73, 0.18)';
    ctx.fillRect(2, 2, 16, 16);
    // Soporte de hierro forjado y llama viva de 4 fotogramas
    ctx.fillStyle = INK;
    ctx.fillRect(7, 12, 6, 14);
    ctx.fillStyle = '#475569';
    ctx.fillRect(8, 13, 4, 12);
    ctx.fillStyle = '#D4A349';
    ctx.fillRect(6, 12, 8, 3);
    const lh = 5 + (f % 3);
    ctx.fillStyle = '#E06D3B';
    ctx.fillRect(7, 12 - lh, 6, lh);
    ctx.fillStyle = '#FFF7E0';
    ctx.fillRect(8 + (f & 1), 13 - Math.max(3, lh - 1), 3, Math.max(3, lh - 2));
  } else if (pt === 'wall_window') {
    drawBevelBox(ctx, 2, 2, w - 4, h - 6, '#4A3A35', '#7A4E2D', '#192330');
    ctx.fillStyle = '#64748B';
    ctx.fillRect(6, 6, w - 12, h - 14);
    ctx.fillStyle = '#CBD5E1';
    ctx.fillRect(8, 7, w - 18, 12);
    ctx.fillStyle = '#192330';
    ctx.fillRect(Math.floor(w / 2) - 1, 5, 2, h - 12);
    ctx.fillRect(5, 16, w - 10, 2);
    ctx.fillStyle = '#D4A349';
    ctx.fillRect(1, h - 5, w - 2, 2);
  } else if (pt === 'floor_skylight') {
    // Proyección cenital emplomada (4 paneles de luz fría cuantizada sobre el suelo)
    const cx = Math.floor(w / 2);
    const cy = Math.floor(h / 2);
    ctx.globalAlpha = 0.14 + wave * 0.03;
    ctx.fillStyle = '#94A3B8';
    ctx.fillRect(6, 6, w - 12, h - 12);
    ctx.globalAlpha = 0.24 + wave * 0.04;
    ctx.fillStyle = '#CBD5E1';
    ctx.fillRect(10, 9, cx - 12, cy - 11);
    ctx.fillRect(cx + 2, 9, cx - 12, cy - 11);
    ctx.fillRect(10, cy + 2, cx - 12, cy - 11);
    ctx.fillRect(cx + 2, cy + 2, cx - 12, cy - 11);
    // Motas flotantes dentro del haz cenital
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = '#E6ECF2';
    ctx.fillRect(16 + f * 3, 13 + (f & 1) * 5, 2, 2);
    ctx.fillRect(42 - f * 2, 26 - (f & 1) * 4, 2, 2);
    ctx.globalAlpha = 1;
  } else if (pt === 'stairs_portal') {
    // Escalera interior con alfombra y flecha sutil animada
    drawBevelBox(ctx, 2, 2, w - 4, h - 4, '#3C2719', '#7A4E2D', '#1E140E');
    for (let s = 0; s < 5; s++) {
      const sy = 5 + s * 7;
      ctx.fillStyle = '#5C381E';
      ctx.fillRect(6, sy, w - 12, 5);
      ctx.fillStyle = '#7A3E36';
      ctx.fillRect(14, sy, w - 28, 5);
      ctx.fillStyle = '#D4A349';
      ctx.fillRect(13, sy, 1, 5);
      ctx.fillRect(w - 14, sy, 1, 5);
    }
    ctx.fillStyle = f % 2 === 0 ? '#D4A349' : '#FFF7E0';
    ctx.fillRect(Math.floor(w / 2) - 2, 12 - (f & 1) * 2, 4, 4);
  } else if (pt === 'reading_lectern') {
    drawBevelBox(ctx, 10, 16, 16, 18, '#3C2719', '#7A4E2D', '#1E140E');
    drawBevelBox(ctx, 4, 4, w - 8, 16, '#5C381E', '#9A6B41', '#261810');
    ctx.fillStyle = '#EAE2D3';
    ctx.fillRect(7, 7, w - 14, 10);
    ctx.fillStyle = '#2B241D';
    ctx.fillRect(Math.floor(w / 2), 7, 1, 10);
    if (f === 1 || f === 2) {
      ctx.fillStyle = '#D4A349';
      ctx.fillRect(18 + (f - 1) * 2, 8, 5, 8);
    }
  } else if (pt === 'interior_balustrade') {
    drawBevelBox(ctx, 0, 4, w, 6, '#5C381E', '#D4A349', '#261810');
    for (let x = 4; x < w; x += 8) {
      drawBevelBox(ctx, x, 10, 4, 9, '#4B3322', '#7A4E2D', '#261810');
    }
  } else if (pt === 'interior_arch') {
    const isWoodArch = biome === 'interior_wood' || biome === 'interior_inn' || biome === 'interior_library' || biome === 'interior_apothecary';
    const base = isWoodArch ? '#4B3322' : '#2F4054';
    const hi = isWoodArch ? '#7A4E2D' : '#64748B';
    const sh = isWoodArch ? '#261810' : '#121A24';
    const key = biome === 'interior_shrine' ? '#38BDF8' : biome === 'interior_apothecary' ? '#4E9F85' : '#D4A349';
    drawBevelBox(ctx, 0, 0, 10, h, base, hi, sh);
    drawBevelBox(ctx, w - 10, 0, 10, h, base, hi, sh);
    drawBevelBox(ctx, 0, 0, w, 10, base, hi, sh);
    // Ménsulas escalonadas bajo el dintel + clave central
    ctx.fillStyle = base;
    ctx.fillRect(10, 10, 4, 4);
    ctx.fillRect(w - 14, 10, 4, 4);
    ctx.fillStyle = key;
    ctx.fillRect(Math.floor(w / 2) - 4, 2, 8, 5);
    ctx.fillStyle = '#E6ECF2';
    ctx.fillRect(Math.floor(w / 2) - 2, 3, 4, 2);
  }
}

/**
 * Sprites dedicados pixel-art de 4 fotogramas (`32×36`) para las 5 poses de
 * micro-interacción de Santi sobre el lienzo del mundo.
 * @param {'interact_reach'|'kneel_tend'|'pull_heavy'|'inspect_weapon'|'sketch_journal'} pose
 * @param {number} frameIdx
 * @param {string} [facing='down']
 * @param {string} [enchantColor='#38BDF8']
 * @returns {HTMLCanvasElement|null}
 */
export function getSantiInteractionSprite(pose, frameIdx = 0, facing = 'down', enchantColor = '#38BDF8') {
  const f = frameIdx & 3;
  const key = `${pose}:${f}:${facing}:${enchantColor}`;
  if (_poseCache.has(key)) return _poseCache.get(key);

  const made = makeCanvas(32, 36);
  if (!made || !made.ctx) return null;
  const { c, ctx } = made;
  const flip = facing === 'left';
  if (flip) {
    ctx.translate(32, 0);
    ctx.scale(-1, 1);
  }

  const crouch = (pose === 'kneel_tend' || pose === 'pull_heavy') ? 4 : 0;
  const bob = f === 1 || f === 3 ? 1 : 0;
  const by = 4 + crouch + bob;

  // Sombra
  ctx.fillStyle = 'rgba(9,14,24,0.35)';
  ctx.fillRect(8, 30, 16, 4);

  // Piernas / rodillas
  ctx.fillStyle = INK;
  ctx.fillRect(10, by + 18, 12, 8 - crouch);
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(11, by + 19, 4, 6 - crouch);
  ctx.fillRect(17, by + 19, 4, 6 - crouch);

  // Túnica y capa de Santi
  drawBevelBox(ctx, 9, by + 8, 14, 12, '#192330', '#2F4054', '#0D131C');
  ctx.fillStyle = '#D4A349';
  ctx.fillRect(13, by + 11, 6, 2);

  // Cabeza y cabello
  drawBevelBox(ctx, 10, by, 12, 10, '#E8C3A3', '#FFF0E0', '#C69978');
  ctx.fillStyle = '#3B2820';
  ctx.fillRect(9, by - 1, 14, 4);
  ctx.fillStyle = '#0D131C';
  ctx.fillRect(13, by + 5, 2, 2);
  ctx.fillRect(17, by + 5, 2, 2);

  // Brazos y utilería animada según pose
  if (pose === 'kneel_tend') {
    const ext = f === 2 ? 4 : 2;
    ctx.fillStyle = '#E8C3A3';
    ctx.fillRect(21, by + 11 + (f & 1), 4 + ext, 3);
    ctx.fillStyle = enchantColor;
    ctx.fillRect(24 + ext, by + 11, 2, 2);
  } else if (pose === 'interact_reach') {
    const ext = f === 1 || f === 2 ? 5 : 2;
    ctx.fillStyle = '#E8C3A3';
    ctx.fillRect(21, by + 9, 3 + ext, 3);
    ctx.fillStyle = '#D4A349';
    ctx.fillRect(23 + ext, by + 9, 2, 2);
  } else if (pose === 'pull_heavy') {
    const pull = f === 1 || f === 3 ? -2 : 0;
    ctx.fillStyle = '#64748B';
    ctx.fillRect(21 + pull, by + 8, 3, 12);
    ctx.fillStyle = '#D4A349';
    ctx.fillRect(19 + pull, by + 11, 7, 2);
  } else if (pose === 'inspect_weapon') {
    ctx.save();
    ctx.translate(22, by + 10);
    ctx.rotate(-0.65 - (f === 1 || f === 2 ? 0.14 : 0));
    ctx.fillStyle = INK;
    ctx.fillRect(-1, -15, 5, 16);
    ctx.fillStyle = '#CBD5E1';
    ctx.fillRect(0, -14, 3, 14);
    ctx.fillStyle = enchantColor;
    ctx.fillRect(1, -12, 1, 10);
    ctx.restore();
  } else if (pose === 'sketch_journal') {
    drawBevelBox(ctx, 18, by + 10, 9, 8, '#EAE2D3', '#FFFFFF', '#2B241D');
    ctx.fillStyle = '#2B241D';
    ctx.fillRect(20 + (f & 1), by + 13, 3, 1);
    ctx.fillStyle = '#D4A349';
    ctx.fillRect(24, by + 9 + (f & 1), 2, 4);
  }

  _poseCache.set(key, c);
  return c;
}

/**
 * Retratos animados `64×80` (4 fotogramas) para los NPCs principales en los Showcases Tier 3.
 * @param {'blacksmith'|'alchemist'|'innkeeper'|'archivist'} role
 * @param {number} [frameIdx=0]
 * @returns {HTMLCanvasElement|null}
 */
export function getArtisanPortraitSprite(role, frameIdx = 0) {
  const f = frameIdx & 3;
  const key = `${role}:${f}`;
  if (_artisanCache.has(key)) return _artisanCache.get(key);

  const made = makeCanvas(64, 80);
  if (!made || !made.ctx) return null;
  const { c, ctx } = made;
  const bob = f === 1 || f === 2 ? 1 : 0;

  const palettes = {
    blacksmith: { coat: '#4A3A35', hi: '#7A4E2D', hair: '#5C381E', accent: '#C96A42', tool: '#94A3B8' },
    alchemist:  { coat: '#1F312D', hi: '#314E47', hair: '#94A3B8', accent: '#4E9F85', tool: '#6EE7B7' },
    innkeeper:  { coat: '#5C2A2E', hi: '#7A3E36', hair: '#4B3322', accent: '#D4A349', tool: '#E09F6B' },
    archivist:  { coat: '#192330', hi: '#2F4054', hair: '#CBD5E1', accent: '#D4A349', tool: '#EAE2D3' }
  };
  const pal = palettes[role] || palettes.blacksmith;

  // Torso y hombros
  drawBevelBox(ctx, 12, 38 + bob, 40, 40, pal.coat, pal.hi, INK);
  ctx.fillStyle = pal.accent;
  ctx.fillRect(26, 40 + bob, 12, 34);
  // Cabeza
  drawBevelBox(ctx, 18, 12 + bob, 28, 28, '#E8C3A3', '#FFF0E0', '#B68A68');
  ctx.fillStyle = pal.hair;
  ctx.fillRect(16, 10 + bob, 32, 10);
  if (role === 'blacksmith') {
    ctx.fillRect(20, 30 + bob, 24, 14);
  }
  // Ojos + parpadeo
  ctx.fillStyle = INK;
  if (f === 3) {
    ctx.fillRect(24, 26 + bob, 5, 2);
    ctx.fillRect(35, 26 + bob, 5, 2);
  } else {
    ctx.fillRect(24, 24 + bob, 5, 5);
    ctx.fillRect(35, 24 + bob, 5, 5);
    ctx.fillStyle = '#E6ECF2';
    ctx.fillRect(25, 25 + bob, 2, 2);
    ctx.fillRect(36, 25 + bob, 2, 2);
  }
  // Herramienta animada
  const armY = 42 + (f === 1 ? -4 : f === 2 ? 2 : 0);
  drawBevelBox(ctx, 48, armY, 12, 14, pal.tool, '#E6ECF2', '#1E293B');
  if (role === 'alchemist') {
    ctx.fillStyle = '#6EE7B7';
    ctx.fillRect(51, armY + 5, 6, 5);
  }

  _artisanCache.set(key, c);
  return c;
}
