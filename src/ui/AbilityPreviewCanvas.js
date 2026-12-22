/**
 * @module AbilityPreviewCanvas
 * @description Mini-visor Canvas 2D animado para demostrar en bucle cómo funciona cada habilidad,
 * poder elemental o técnica del Árbol de Habilidades y Arsenal (Zero-CPU cuando está cerrado).
 * Renderiza pixel-art nítido con mini-Santi y un maniquí de práctica sobre suelo de pizarra mate.
 * @author Be a Legend Team
 * @version 1.0.0
 */

const MODE_META = {
  sword_combo: { duration: 2.6, color: '#CBD5E1', label: 'Combo de Espada' },
  blade_wave: { duration: 2.8, color: '#38BDF8', label: 'Onda de Filo' },
  heavy_strike: { duration: 2.8, color: '#E06D3B', label: 'Golpe Pesado' },
  aegis_parry: { duration: 2.8, color: '#D4A349', label: 'Desvío Perfecto' },
  aegis_block: { duration: 2.6, color: '#9CB3C9', label: 'Guardia Firme' },
  dash_strike: { duration: 2.4, color: '#38BDF8', label: 'Esquiva y Corte' },
  fire_orb: { duration: 2.8, color: '#E06D3B', label: 'Bola Ígnea' },
  roots_snare: { duration: 3.0, color: '#34D399', label: 'Prisión de Raíces' },
  kinetic_ram: { duration: 2.6, color: '#38BDF8', label: 'Embestida Cinética' },
  ether_pulse: { duration: 2.8, color: '#A855F7', label: 'Pulso de Éter' },
  ether_singularity: { duration: 3.2, color: '#A855F7', label: 'Singularidad' },
  vow_aura: { duration: 2.8, color: '#D4A349', label: 'Aura de Maestría' },
  heal_regen: { duration: 2.8, color: '#34D399', label: 'Vitalidad y Energía' }
};

/**
 * Resuelve el modo de animación a partir del objeto habilidad o clave elemental.
 * @param {Object|string} skillOrElement
 * @returns {string}
 */
export function resolvePreviewMode(skillOrElement) {
  if (!skillOrElement) return 'sword_combo';
  if (typeof skillOrElement === 'string') {
    const s = skillOrElement.toLowerCase();
    if (s.includes('fuego') || s.includes('fire')) return 'fire_orb';
    if (s.includes('raí') || s.includes('rai') || s.includes('plant')) return 'roots_snare';
    if (s.includes('embest') || s.includes('kinet') || s.includes('cin')) return 'kinetic_ram';
    if (s.includes('éter') || s.includes('eter') || s.includes('astral')) return 'ether_pulse';
    if (s.includes('escud') || s.includes('shield') || s.includes('aegis')) return 'aegis_parry';
    return 'sword_combo';
  }

  const id = String(skillOrElement.id || '').toLowerCase();
  const txt = `${id} ${skillOrElement.name || ''} ${skillOrElement.description || ''}`.toLowerCase();

  if (id.includes('blade_wave') || txt.includes('onda de filo') || txt.includes('onda')) return 'blade_wave';
  if (id.includes('singularity') || txt.includes('singularidad') || txt.includes('vórtice')) return 'ether_singularity';
  if (id.includes('ether') || txt.includes('éter') || txt.includes('polaridad')) return 'ether_pulse';
  if (id.includes('fire') || id.includes('burn') || id.includes('flame') || txt.includes('ígne') || txt.includes('quemad')) return 'fire_orb';
  if (id.includes('root') || id.includes('thorn') || id.includes('siphon') || txt.includes('raíz') || txt.includes('espin')) return 'roots_snare';
  if (id.includes('kinetic') || id.includes('ram') || id.includes('armor_break') || txt.includes('embest') || txt.includes('cinét')) return 'kinetic_ram';
  if (id.includes('parry') || id.includes('rip') || id.includes('deflect') || txt.includes('desví') || txt.includes('parry')) return 'aegis_parry';
  if (id.includes('guard') || id.includes('posture') || id.includes('block') || txt.includes('postura') || txt.includes('escudo')) return 'aegis_block';
  if (id.includes('dash') || id.includes('evade') || id.includes('step') || id.includes('speed') || txt.includes('esquiv')) return 'dash_strike';
  if (id.includes('health') || id.includes('heal') || id.includes('regen') || id.includes('energy') || txt.includes('regener') || txt.includes('vital')) return 'heal_regen';
  if (id.includes('heavy') || id.includes('crit') || id.includes('finisher') || txt.includes('remate') || txt.includes('crít')) return 'heavy_strike';
  if (skillOrElement.tree === 'aegis') return 'aegis_block';
  if (skillOrElement.tree === 'relic') return 'vow_aura';
  return 'sword_combo';
}

export class AbilityPreviewCanvas {
  /**
   * @param {HTMLCanvasElement|null} canvas
   */
  constructor(canvas = null) {
    /** @type {HTMLCanvasElement|null} */
    this.canvas = canvas;
    this.ctx = canvas ? canvas.getContext('2d') : null;
    this.mode = 'sword_combo';
    this.running = false;
    this._raf = 0;
    this._lastTs = 0;
    this._elapsed = 0;
  }

  /** Reasigna el `<canvas>` si el DOM se reconstruyó al abrir una pestaña. */
  attach(canvas) {
    if (this.canvas === canvas) return;
    this.canvas = canvas;
    this.ctx = canvas ? canvas.getContext('2d') : null;
  }

  /** Inicia o cambia la animación en bucle para el modo especificado. */
  start(skillOrMode) {
    this.mode = MODE_META[skillOrMode] ? skillOrMode : resolvePreviewMode(skillOrMode);
    if (!this.canvas || !this.ctx) return;
    this._elapsed = 0;
    if (this.running) return;
    this.running = true;
    this._lastTs = typeof performance !== 'undefined' ? performance.now() : 0;
    const tick = (ts) => {
      if (!this.running || !this.canvas || !this.ctx) return;
      const dt = Math.min(0.05, Math.max(0.001, (ts - this._lastTs) / 1000));
      this._lastTs = ts;
      this._elapsed += dt;
      this.renderFrame();
      this._raf = requestAnimationFrame(tick);
    };
    this._raf = requestAnimationFrame(tick);
  }

  /** Detiene por completo el bucle `rAF` (0% consumo fuera del modal). */
  stop() {
    this.running = false;
    if (this._raf) {
      cancelAnimationFrame(this._raf);
      this._raf = 0;
    }
  }

  /** Dibuja un fotograma nítido de demostración (útil también en tests unitarios). */
  renderFrame() {
    const ctx = this.ctx;
    if (!ctx || !this.canvas) return;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const meta = MODE_META[this.mode] || MODE_META.sword_combo;
    const p = (this._elapsed % meta.duration) / meta.duration;
    ctx.imageSmoothingEnabled = false;

    // 1. Fondo arquitectónico sobrio (sin neón negro/amarillo)
    ctx.fillStyle = '#121A24';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#182230';
    ctx.fillRect(0, h - 42, w, 42);
    ctx.fillStyle = '#243244';
    ctx.fillRect(0, h - 42, w, 2);

    // Ladrillos de suelo sutiles
    ctx.fillStyle = '#1E2A3A';
    for (let gx = 12; gx < w; gx += 36) {
      ctx.fillRect(gx, h - 30, 18, 2);
      ctx.fillRect(gx + 14, h - 14, 14, 2);
    }

    const groundY = h - 36;
    let heroX = 68;
    let heroY = groundY;
    let heroTint = meta.color;
    let dummyX = w - 76;
    let dummyHit = 0;
    let dummyShield = false;
    let dummyRooted = false;
    let showShield = false;
    let showSwordSlash = 0;

    // 2. Coreografía específica por técnica
    switch (this.mode) {
      case 'sword_combo': {
        if (p < 0.25) {
          heroX = 68 + p * 260;
        } else if (p < 0.72) {
          heroX = 133 + Math.sin(p * Math.PI * 6) * 14;
          showSwordSlash = ((p - 0.25) * 4) % 1;
          if (showSwordSlash > 0.25 && showSwordSlash < 0.75) dummyHit = 1;
        } else {
          heroX = 133 - ((p - 0.72) / 0.28) * 65;
        }
        break;
      }
      case 'blade_wave': {
        heroX = 70;
        if (p > 0.22 && p < 0.42) showSwordSlash = (p - 0.22) / 0.2;
        if (p > 0.28 && p < 0.85) {
          const wp = (p - 0.28) / 0.57;
          const wx = 104 + wp * (dummyX - 96);
          ctx.fillStyle = '#38BDF8';
          ctx.fillRect(wx, groundY - 34, 8, 26);
          ctx.fillStyle = '#E0F2FE';
          ctx.fillRect(wx + 4, groundY - 30, 4, 18);
          if (wp > 0.85) dummyHit = 1;
        }
        break;
      }
      case 'heavy_strike': {
        if (p < 0.42) {
          heroX = 88 - p * 20;
          heroY = groundY - Math.sin((p / 0.42) * Math.PI) * 4;
        } else if (p < 0.58) {
          heroX = 136;
          showSwordSlash = (p - 0.42) / 0.16;
          dummyHit = 1;
          // Onda expansiva
          const r = 10 + ((p - 0.42) / 0.16) * 28;
          ctx.strokeStyle = '#E06D3B';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(dummyX, groundY - 12, r, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          heroX = 136 - ((p - 0.58) / 0.42) * 48;
        }
        break;
      }
      case 'aegis_parry': {
        heroX = 78;
        showShield = p > 0.34 && p < 0.72;
        if (p < 0.48) {
          const op = p / 0.48;
          const ox = dummyX - 18 - op * (dummyX - 18 - (heroX + 20));
          ctx.fillStyle = '#E06D3B';
          ctx.beginPath();
          ctx.arc(ox, groundY - 18, 6, 0, Math.PI * 2);
          ctx.fill();
        } else if (p < 0.90) {
          const rp = (p - 0.48) / 0.42;
          const ox = heroX + 20 + rp * (dummyX - (heroX + 20));
          ctx.fillStyle = '#D4A349';
          ctx.beginPath();
          ctx.arc(ox, groundY - 18, 7, 0, Math.PI * 2);
          ctx.fill();
          if (rp < 0.25) {
            ctx.strokeStyle = '#FDE68A';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(heroX + 20, groundY - 18, 8 + rp * 80, 0, Math.PI * 2);
            ctx.stroke();
          }
          if (rp > 0.85) dummyHit = 1;
        }
        break;
      }
      case 'aegis_block': {
        heroX = 96;
        showShield = p > 0.15 && p < 0.85;
        if (p > 0.4 && p < 0.65) {
          ctx.strokeStyle = '#9CB3C9';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(heroX + 18, groundY - 18, 12 + (p - 0.4) * 40, -Math.PI * 0.4, Math.PI * 0.4);
          ctx.stroke();
        }
        break;
      }
      case 'dash_strike': {
        if (p < 0.4) {
          heroX = 62 + (p / 0.4) * 108;
          // Estela de esquiva
          for (let i = 1; i <= 3; i++) {
            ctx.fillStyle = `rgba(56, 189, 248, ${0.35 - i * 0.09})`;
            ctx.fillRect(heroX - i * 16 - 9, groundY - 30, 18, 28);
          }
        } else if (p < 0.65) {
          heroX = 170;
          showSwordSlash = (p - 0.4) / 0.25;
          dummyHit = 1;
        } else {
          heroX = 170 - ((p - 0.65) / 0.35) * 108;
        }
        break;
      }
      case 'fire_orb': {
        heroX = 68;
        dummyShield = p < 0.58;
        if (p > 0.18 && p < 0.58) {
          const fp = (p - 0.18) / 0.4;
          const fx = heroX + 20 + fp * (dummyX - 18 - (heroX + 20));
          ctx.fillStyle = '#E06D3B';
          ctx.beginPath();
          ctx.arc(fx, groundY - 18, 8, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FCD34D';
          ctx.beginPath();
          ctx.arc(fx + 2, groundY - 19, 4, 0, Math.PI * 2);
          ctx.fill();
        } else if (p >= 0.58 && p < 0.88) {
          dummyHit = 1;
          const bp = (p - 0.58) / 0.3;
          ctx.strokeStyle = '#E06D3B';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(dummyX, groundY - 18, 8 + bp * 30, 0, Math.PI * 2);
          ctx.stroke();
        }
        break;
      }
      case 'roots_snare': {
        heroX = 68;
        if (p > 0.25 && p < 0.85) {
          dummyRooted = true;
          dummyHit = p > 0.4 ? 1 : 0;
          const grow = Math.min(1, (p - 0.25) / 0.2);
          ctx.fillStyle = '#34D399';
          ctx.fillRect(dummyX - 14, groundY - Math.round(28 * grow), 5, Math.round(28 * grow));
          ctx.fillRect(dummyX + 9, groundY - Math.round(26 * grow), 5, Math.round(26 * grow));
          ctx.fillStyle = '#15803D';
          ctx.fillRect(dummyX - 10, groundY - 6, 20, 4);
        }
        break;
      }
      case 'kinetic_ram': {
        if (p < 0.55) {
          const kp = Math.max(0, (p - 0.12) / 0.43);
          heroX = 62 + kp * (dummyX - 96);
          ctx.strokeStyle = '#38BDF8';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(heroX - 24, groundY - 22);
          ctx.lineTo(heroX, groundY - 22);
          ctx.moveTo(heroX - 20, groundY - 10);
          ctx.lineTo(heroX, groundY - 10);
          ctx.stroke();
        } else {
          heroX = dummyX - 34;
          dummyX = w - 76 + Math.sin((p - 0.55) * Math.PI) * 26;
          dummyHit = 1;
        }
        break;
      }
      case 'ether_pulse': {
        heroX = 90;
        const r = p * 82;
        ctx.strokeStyle = `rgba(168, 85, 247, ${Math.max(0, 1 - p)})`;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(heroX + 8, groundY - 18, r, 0, Math.PI * 2);
        ctx.stroke();
        if (r > 65 && p < 0.92) dummyHit = 1;
        break;
      }
      case 'ether_singularity': {
        heroX = 68;
        const vx = w * 0.62;
        const vy = groundY - 22;
        const pull = Math.sin(p * Math.PI);
        dummyX = w - 62 - pull * 42;
        if (pull > 0.7) dummyHit = 1;
        ctx.strokeStyle = '#A855F7';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(vx, vy, 12 + (1 - pull) * 18, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#2E1065';
        ctx.beginPath();
        ctx.arc(vx, vy, 9, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'heal_regen':
      case 'vow_aura': {
        heroX = w * 0.5;
        const pulse = (Math.sin(p * Math.PI * 2) + 1) * 0.5;
        ctx.strokeStyle = heroTint;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(heroX, groundY - 16, 18 + pulse * 10, 0, Math.PI * 2);
        ctx.stroke();
        for (let i = 0; i < 4; i++) {
          const py = groundY - 8 - (((p + i * 0.25) % 1) * 34);
          const px = heroX - 16 + i * 11;
          ctx.fillStyle = heroTint;
          ctx.fillRect(px, py, 3, 3);
        }
        dummyX = -999; // Solo aura del portador
        break;
      }
    }

    // 3. Dibujar Maniquí enemigo
    if (dummyX > 0) {
      const shakeX = dummyHit ? Math.round(Math.sin(this._elapsed * 55) * 2) : 0;
      const dx = Math.round(dummyX + shakeX);
      ctx.fillStyle = 'rgba(0,0,0,0.32)';
      ctx.fillRect(dx - 11, groundY - 2, 22, 5);
      ctx.fillStyle = '#0D131C';
      ctx.fillRect(dx - 11, groundY - 30, 22, 28);
      ctx.fillStyle = dummyHit ? '#E6ECF2' : (dummyRooted ? '#2F5D4E' : '#475569');
      ctx.fillRect(dx - 9, groundY - 28, 18, 24);
      ctx.fillStyle = dummyHit ? '#E06D3B' : '#64748B';
      ctx.fillRect(dx - 7, groundY - 26, 14, 9);
      if (dummyShield) {
        ctx.fillStyle = '#78350F';
        ctx.fillRect(dx - 17, groundY - 26, 7, 22);
        ctx.fillStyle = '#B45309';
        ctx.fillRect(dx - 16, groundY - 25, 5, 20);
      }
    }

    // 4. Dibujar mini-Santi
    const hx = Math.round(heroX);
    const hy = Math.round(heroY);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(hx - 10, groundY - 2, 20, 5);
    // Cuerpo
    ctx.fillStyle = '#0D131C';
    ctx.fillRect(hx - 9, hy - 30, 18, 28);
    ctx.fillStyle = '#2563EB';
    ctx.fillRect(hx - 7, hy - 19, 14, 14);
    // Cabeza y cabello
    ctx.fillStyle = '#F3C6A5';
    ctx.fillRect(hx - 6, hy - 28, 12, 9);
    ctx.fillStyle = '#6B4423';
    ctx.fillRect(hx - 7, hy - 30, 14, 4);
    // Brazalete activo
    ctx.fillStyle = meta.color;
    ctx.fillRect(hx + 4, hy - 14, 4, 4);

    if (showShield) {
      ctx.fillStyle = '#9CB3C9';
      ctx.fillRect(hx + 10, hy - 24, 6, 18);
      ctx.fillStyle = '#D4A349';
      ctx.fillRect(hx + 12, hy - 22, 2, 14);
    }

    if (showSwordSlash > 0) {
      ctx.save();
      ctx.strokeStyle = meta.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(hx + 12, hy - 18, 18, -Math.PI * 0.45, Math.PI * 0.35);
      ctx.stroke();
      ctx.restore();
    }

    // 5. Etiqueta discreta del movimiento arriba a la izquierda
    ctx.fillStyle = 'rgba(13, 19, 28, 0.72)';
    ctx.fillRect(8, 8, Math.min(w - 16, meta.label.length * 6.8 + 18), 18);
    ctx.fillStyle = '#E6ECF2';
    ctx.font = '700 10px Outfit, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText(meta.label.toUpperCase(), 16, 17);
  }
}
