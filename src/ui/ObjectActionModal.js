/**
 * @module ObjectActionModal
 * @description Presentación diegética en pixel-art (`PixelStageCanvas 320x190`) para objetos
 * interactivos del mundo (Poste de Rutas en madera tallada, Altar de Voto en estela de pizarra,
 * Fogata del Campamento con disco solar animado y Ofrenda de Llama).
 * Erradica por completo los carteles blancos/crema redondeados de aspecto genérico.
 * @author Be a Legend Team
 * @version 2.0.0
 */

import {
  PixelStageCanvas,
  drawPixelText,
  wrapPixelText,
  drawPixelBevelPanel
} from '../render/PixelStageCanvas.js';
import { CelSpriteAtlas } from '../render/CelSpriteAtlas.js';
import { expApproach, easeOutBack } from '../render/EasingLut.js';

export class ObjectActionModal {
  constructor() {
    this.backdrop = null;
    this.stageCanvas = null;
    this.pixelStage = null;
    this.isOpen = false;
    this._onCloseCb = null;
    this._cfg = null;
    this._clock = 0;
    this._openAnim = 0;
    this._vowPulse = 0;
    this._dialAngle = 0;
    this._dialTargetAngle = 0;
    this._ensureDOM();
  }

  /** @private */
  _ensureDOM() {
    if (typeof document === 'undefined') return;
    let el = document.getElementById('object-action-modal');
    if (!el) {
      el = document.createElement('div');
      el.id = 'object-action-modal';
      el.className = 'object-action-modal hidden';
      el.setAttribute('role', 'dialog');
      el.setAttribute('aria-modal', 'true');
      el.innerHTML = `
        <div class="oam-pixel-shell">
          <div class="oam-stage-wrap">
            <canvas id="oam-pixel-canvas" class="oam-pixel-canvas" width="320" height="190"></canvas>
            <button type="button" id="oam-close-btn" class="oam-close-btn" aria-label="Cerrar">
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
          </div>
          <div id="oam-subtitle-bar" class="oam-subtitle-bar"></div>
          <div id="oam-actions" class="oam-actions"></div>
        </div>
      `;
      const container = document.getElementById('ui-overlay') || document.body;
      container.appendChild(el);
    }
    this.backdrop = el;
    this.stageCanvas = el.querySelector('#oam-pixel-canvas');
    if (this.stageCanvas) {
      this.pixelStage = new PixelStageCanvas(this.stageCanvas, 320, 190);
    }

    el.addEventListener('click', (e) => {
      if (e.target === el) this.close();
    });
    el.querySelector('#oam-close-btn')?.addEventListener('click', () => this.close());
    window.addEventListener('keydown', (e) => {
      if (this.isOpen && e.code === 'Escape') {
        e.preventDefault();
        this.close();
      }
    });
  }

  /**
   * Extrae texto plano limpio del cuerpo HTML o arreglo de rutas para tallarlo en pixel-art.
   * @private
   */
  _extractPlainText(htmlOrText) {
    if (!htmlOrText) return '';
    return String(htmlOrText)
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/p>|<\/div>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&laquo;/g, '«')
      .replace(/&raquo;/g, '»')
      .replace(/&nbsp;/g, ' ')
      .replace(/\s+\n/g, '\n')
      .replace(/\n+/g, '\n')
      .replace(/[ \t]{2,}/g, ' ')
      .trim();
  }

  /**
   * Inferencia automática de variante material si no se pasa `variant` explícito.
   * @private
   */
  _resolveVariant(cfg) {
    if (cfg.variant) return cfg.variant;
    const eb = String(cfg.eyebrow || '').toUpperCase();
    if (eb.includes('SEÑAL') || eb.includes('POSTE') || eb.includes('RUTA')) return 'signpost';
    if (eb.includes('ALTAR') || eb.includes('VOTO') || eb.includes('CENTINELA')) return 'vow_stele';
    if (eb.includes('FOGATA') || eb.includes('HOGUERA') || eb.includes('CAMPAMENTO')) return 'campfire';
    return 'vow_stele';
  }

  /**
   * Abre el escenario pixel-art interactivo para un objeto del mundo.
   * @param {{ variant?: 'signpost'|'vow_stele'|'campfire', eyebrow: string, title: string, accent?: string, bodyHtml?: string, lines?: string[], effectText?: string, isActivated?: boolean, phaseIndex?: number, actions: Array<{ label: string, primary?: boolean, onClick: Function }>, onClose?: Function }} cfg
   */
  open(cfg = {}) {
    if (!this.backdrop) this._ensureDOM();
    this._onCloseCb = typeof cfg.onClose === 'function' ? cfg.onClose : null;
    const variant = this._resolveVariant(cfg);
    const plain = this._extractPlainText(cfg.bodyHtml || '');
    const routeLines = Array.isArray(cfg.lines) && cfg.lines.length > 0
      ? cfg.lines
      : plain.split(/[·\n]+/).map((s) => s.trim()).filter(Boolean);

    this._cfg = {
      variant,
      eyebrow: cfg.eyebrow || 'OBJETO',
      title: cfg.title || 'Interacción',
      accent: cfg.accent || '#D4A349',
      plainText: plain,
      routeLines,
      effectText: cfg.effectText || '',
      isActivated: Boolean(cfg.isActivated),
      phaseIndex: typeof cfg.phaseIndex === 'number' ? cfg.phaseIndex : 0
    };
    this._clock = 0;
    this._openAnim = 0;
    this._vowPulse = cfg.isActivated ? 1 : 0.15;
    this._dialTargetAngle = (this._cfg.phaseIndex / 3) * Math.PI * 2;
    this._dialAngle = this._dialTargetAngle;

    this.backdrop.style.setProperty('--oam-accent', this._cfg.accent);
    this.backdrop.dataset.variant = variant;

    const subBar = this.backdrop.querySelector('#oam-subtitle-bar');
    if (subBar) {
      if (variant === 'signpost' || variant === 'vow_stele') {
        subBar.textContent = '';
        subBar.classList.add('hidden');
      } else if (cfg.effectText) {
        subBar.textContent = cfg.effectText;
        subBar.classList.remove('hidden');
      } else {
        subBar.textContent = '';
        subBar.classList.add('hidden');
      }
    }

    const actionsEl = this.backdrop.querySelector('#oam-actions');
    if (actionsEl) {
      actionsEl.innerHTML = '';
      for (const act of (cfg.actions || [])) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `oam-btn ${act.primary ? 'is-primary' : 'is-secondary'}`;
        btn.textContent = act.label;
        btn.addEventListener('click', () => {
          if (variant === 'vow_stele') this._vowPulse = 1.0;
          if (variant === 'campfire') this._dialTargetAngle += (Math.PI * 2) / 3;
          const keepOpen = act.onClick && act.onClick() === true;
          if (!keepOpen) this.close();
        });
        actionsEl.appendChild(btn);
      }
    }

    this.isOpen = true;
    this.backdrop.classList.remove('hidden');

    if (this.pixelStage) {
      this.pixelStage.start((ctx, dt, w, h) => this._renderScene(ctx, dt, w, h));
    }
  }

  /** @private */
  _renderScene(ctx, dt, w, h) {
    this._clock += dt;
    this._openAnim = Math.min(1, this._openAnim + dt * 4.2);
    const c = this._cfg;
    if (!c) return;

    if (c.variant === 'signpost') {
      this._drawSignpostDiorama(ctx, w, h, c);
    } else if (c.variant === 'campfire') {
      this._drawCampfireDiorama(ctx, dt, w, h, c);
    } else {
      this._drawVowSteleDiorama(ctx, dt, w, h, c);
    }
  }

  /**
   * Diorama pixel-art de Poste de Madera Tallada: el texto de las rutas va inscrito
   * directamente sobre tablones biselados con veta, clavos de latón y balanceo sutil.
   * @private
   */
  _drawSignpostDiorama(ctx, w, h, c) {
    // 1. Fondo atmosférico frío de pradera/bosque al fondo (3 planos)
    ctx.fillStyle = '#0D131C';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#121D2B';
    ctx.fillRect(0, 0, w, 124);
    ctx.fillStyle = '#182738';
    ctx.fillRect(0, 74, w, 50);
    // Silueta lejana de colinas y pinos en píxeles
    ctx.fillStyle = '#14202D';
    for (let x = 0; x < w; x += 18) {
      const hillH = 14 + ((x * 7) % 18);
      ctx.fillRect(x, 124 - hillH, 20, hillH);
    }
    // Suelo de sendero y césped oscuro
    ctx.fillStyle = '#25352E';
    ctx.fillRect(0, 124, w, h - 124);
    ctx.fillStyle = '#3A2E25';
    ctx.fillRect(0, 148, w, 42);
    ctx.fillStyle = '#4B3B2E';
    ctx.fillRect(0, 152, w, 14);

    // 2. Mástil vertical de roble clavado en piedra y césped
    const popY = Math.round((1 - easeOutBack(this._openAnim)) * 18);
    const sway = Math.round(Math.sin(this._clock * 1.4) * 1);
    const postX = 148 + sway;

    // Sombra basal del poste
    ctx.fillStyle = 'rgba(8, 12, 18, 0.55)';
    ctx.fillRect(postX - 18, 168, 60, 10);
    // Piedras sujetando la base
    ctx.fillStyle = '#0D131C';
    ctx.fillRect(postX - 8, 160, 40, 14);
    ctx.fillStyle = '#334155';
    ctx.fillRect(postX - 6, 162, 14, 10);
    ctx.fillRect(postX + 16, 163, 14, 9);
    ctx.fillStyle = '#475569';
    ctx.fillRect(postX - 5, 162, 10, 4);
    ctx.fillRect(postX + 17, 163, 10, 4);

    // Poste central de 4 tonos de madera
    ctx.fillStyle = '#0D131C';
    ctx.fillRect(postX, 14 + popY, 24, 154);
    ctx.fillStyle = '#5C381E';
    ctx.fillRect(postX + 2, 16 + popY, 20, 150);
    ctx.fillStyle = '#7A4E2D';
    ctx.fillRect(postX + 3, 16 + popY, 10, 150);
    ctx.fillStyle = '#9E6B40';
    ctx.fillRect(postX + 4, 17 + popY, 3, 148);
    // Remate de madera tallado arriba
    ctx.fillStyle = '#0D131C';
    ctx.fillRect(postX - 2, 12 + popY, 28, 6);
    ctx.fillStyle = '#C8A25A';
    ctx.fillRect(postX, 13 + popY, 24, 3);

    // 3. Tablilla superior con título del poste
    const topW = 224;
    const topX = Math.round((w - topW) * 0.5) + sway;
    this._drawWoodPlank(ctx, topX, 22 + popY, topW, 24, 0);
    drawPixelText(ctx, c.title, w * 0.5 + sway, 30 + popY, '#F5E8CE', 1, '#2B190D', 'center');

    // 4. Tablones direccionales individuales con cada ruta tallada sobre la madera
    const routes = c.routeLines.slice(0, 3);
    const startY = 54 + popY;
    for (let i = 0; i < routes.length; i++) {
      const line = routes[i];
      const py = startY + i * 33;
      const dirHint = line.includes('←') ? -1 : (line.includes('→') ? 1 : 0);
      const plankW = 266;
      const px = Math.round((w - plankW) * 0.5) + dirHint * 6 + sway;
      this._drawWoodPlank(ctx, px, py, plankW, 28, dirHint);

      const wrapped = wrapPixelText(line, plankW - 26, 1).slice(0, 2);
      if (wrapped.length === 1) {
        drawPixelText(ctx, wrapped[0], px + plankW * 0.5, py + 11, '#F5E8CE', 1, '#2B190D', 'center');
      } else {
        drawPixelText(ctx, wrapped[0], px + plankW * 0.5, py + 6, '#F5E8CE', 1, '#2B190D', 'center');
        drawPixelText(ctx, wrapped[1], px + plankW * 0.5, py + 16, '#E6D3A3', 1, '#2B190D', 'center');
      }
    }

    // 5. Motas de polen flotando suavemente
    ctx.fillStyle = '#D4A349';
    for (let i = 0; i < 6; i++) {
      const mx = Math.round(((i * 59 + this._clock * 11) % (w - 12)) + 6);
      const my = Math.round(28 + ((i * 37) % 120) + Math.sin(this._clock * 1.8 + i) * 5);
      ctx.fillRect(mx, my, 2, 2);
    }
  }

  /**
   * Dibuja un tablón pixel-art de madera de 4 tonos con punta direccional opcional y clavos de latón.
   * @private
   */
  _drawWoodPlank(ctx, x, y, w, h, dir = 0) {
    const rx = Math.round(x);
    const ry = Math.round(y);
    // Sombra proyectada
    ctx.fillStyle = 'rgba(8, 12, 18, 0.48)';
    ctx.fillRect(rx + 2, ry + 3, w, h);
    // Borde tinta oscuro
    ctx.fillStyle = '#0D131C';
    ctx.fillRect(rx, ry, w, h);
    // Punta triangular pixelada a izquierda o derecha si es flecha
    if (dir > 0) {
      ctx.fillRect(rx + w, ry + 4, 4, h - 8);
      ctx.fillRect(rx + w + 4, ry + 8, 4, h - 16);
    } else if (dir < 0) {
      ctx.fillRect(rx - 4, ry + 4, 4, h - 8);
      ctx.fillRect(rx - 8, ry + 8, 4, h - 16);
    }
    // Cuerpo de madera sombreada 4 tonos + veta horizontal
    ctx.fillStyle = '#6B4223';
    ctx.fillRect(rx + 2, ry + 2, w - 4, h - 4);
    ctx.fillStyle = '#8A5A32';
    ctx.fillRect(rx + 2, ry + 2, w - 4, 6);
    ctx.fillStyle = '#B07D4F';
    ctx.fillRect(rx + 3, ry + 2, w - 6, 2);
    ctx.fillStyle = '#4B2D17';
    ctx.fillRect(rx + 2, ry + h - 5, w - 4, 3);
    // Líneas de veta discretas
    ctx.fillStyle = '#59361C';
    ctx.fillRect(rx + 18, ry + 9, 44, 1);
    ctx.fillRect(rx + w - 70, ry + 18, 46, 1);
    if (dir > 0) {
      ctx.fillStyle = '#8A5A32';
      ctx.fillRect(rx + w - 1, ry + 6, 4, h - 12);
      ctx.fillStyle = '#B07D4F';
      ctx.fillRect(rx + w + 3, ry + 10, 3, h - 20);
    } else if (dir < 0) {
      ctx.fillStyle = '#8A5A32';
      ctx.fillRect(rx - 3, ry + 6, 4, h - 12);
      ctx.fillStyle = '#B07D4F';
      ctx.fillRect(rx - 6, ry + 10, 3, h - 20);
    }
    // Clavos de latón envejecido en los extremos
    ctx.fillStyle = '#0D131C';
    ctx.fillRect(rx + 5, ry + Math.floor(h * 0.5) - 2, 4, 4);
    ctx.fillRect(rx + w - 9, ry + Math.floor(h * 0.5) - 2, 4, 4);
    ctx.fillStyle = '#C8A25A';
    ctx.fillRect(rx + 6, ry + Math.floor(h * 0.5) - 1, 2, 2);
    ctx.fillRect(rx + w - 8, ry + Math.floor(h * 0.5) - 1, 2, 2);
  }

  /**
   * Diorama pixel-art de Estela de Piedra Pizarra (Altar de Voto del Centinela):
   * runas incisas que se iluminan con latón mate `#D4A349` y texto grabado en la piedra.
   * @private
   */
  _drawVowSteleDiorama(ctx, dt, w, h, c) {
    this._vowPulse = expApproach(this._vowPulse, c.isActivated ? 1.0 : 0.35, 4.5, dt);

    // Fondo de santuario frío
    ctx.fillStyle = '#0D131C';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#121A24';
    ctx.fillRect(0, 138, w, h - 138);
    // Pilares laterales tenues
    ctx.fillStyle = '#16202C';
    ctx.fillRect(10, 12, 20, 130);
    ctx.fillRect(w - 30, 12, 20, 130);

    // Estela central monolítica biselada
    const popY = Math.round((1 - easeOutBack(this._openAnim)) * 14);
    const sx = 28;
    const sy = 14 + popY;
    const sw = w - 56;
    const sh = 160;
    drawPixelBevelPanel(ctx, sx, sy, sw, sh, {
      bg: '#192330',
      hi: '#3B4D63',
      sh: '#0D131C',
      rivet: '#C8A25A'
    });

    // Grietas talladas y musgo sobrio en la base
    ctx.fillStyle = '#0D131C';
    ctx.fillRect(sx + 10, sy + 36, sw - 20, 2);
    ctx.fillRect(sx + 14, sy + 12, 1, 14);
    ctx.fillRect(sx + sw - 18, sy + 118, 12, 1);
    ctx.fillStyle = '#2E5A4C';
    ctx.fillRect(sx + 6, sy + sh - 8, 22, 4);
    ctx.fillRect(sx + sw - 34, sy + sh - 7, 26, 3);

    // Emblema rúnico superior con pulso animado
    const glow = 0.45 + this._vowPulse * 0.45 + Math.sin(this._clock * 3.0) * 0.1;
    const rcx = Math.round(w * 0.5);
    const rcy = sy + 20;
    ctx.fillStyle = '#0D131C';
    ctx.fillRect(rcx - 10, rcy - 8, 20, 16);
    ctx.fillStyle = '#2F4054';
    ctx.fillRect(rcx - 8, rcy - 6, 16, 12);
    const prevA = ctx.globalAlpha;
    ctx.globalAlpha = Math.min(1, glow);
    ctx.fillStyle = c.accent || '#D4A349';
    ctx.fillRect(rcx - 2, rcy - 5, 4, 10);
    ctx.fillRect(rcx - 5, rcy - 2, 10, 4);
    ctx.fillStyle = '#FFF7E0';
    ctx.fillRect(rcx - 1, rcy - 1, 2, 2);
    ctx.globalAlpha = prevA;

    // Título cincelado en la losa
    drawPixelText(ctx, c.title, w * 0.5, sy + 44, '#E6D3A3', 1, '#0D131C', 'center');

    // Cuerpo grabado en piedra (hasta 5 líneas limpias)
    const lore = c.plainText.replace(c.effectText || '', '').trim();
    const lines = wrapPixelText(lore, sw - 28, 1).slice(0, 5);
    for (let i = 0; i < lines.length; i++) {
      drawPixelText(ctx, lines[i], w * 0.5, sy + 62 + i * 12, '#CBD5E1', 1, '#0D131C', 'center');
    }

    // Placa inferior de efecto activo del voto
    if (c.effectText) {
      ctx.fillStyle = '#121A24';
      ctx.fillRect(sx + 10, sy + sh - 36, sw - 20, 26);
      ctx.fillStyle = '#2F4054';
      ctx.fillRect(sx + 10, sy + sh - 36, sw - 20, 1);
      const effLines = wrapPixelText(c.effectText, sw - 32, 1).slice(0, 2);
      for (let i = 0; i < effLines.length; i++) {
        drawPixelText(ctx, effLines[i], w * 0.5, sy + sh - 31 + i * 10, c.accent || '#D4A349', 1, '#0D131C', 'center');
      }
    }
  }

  /**
   * Diorama pixel-art de Fogata del Campamento + Disco Solar Mecánico giratorio.
   * @private
   */
  _drawCampfireDiorama(ctx, dt, w, h, c) {
    this._dialAngle = expApproach(this._dialAngle, this._dialTargetAngle, 9.5, dt);

    // Cielo nocturno/crepúsculo pixel-art
    ctx.fillStyle = '#0D131C';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#131D2B';
    ctx.fillRect(0, 0, w, 126);
    // Estrellas sutiles
    ctx.fillStyle = '#94A3B8';
    for (let i = 0; i < 14; i++) {
      const sx = (i * 47 + 19) % w;
      const sy = 10 + ((i * 23) % 72);
      if (Math.sin(this._clock * 2 + i) > -0.3) ctx.fillRect(sx, sy, 1, 1);
    }
    // Suelo de campamento
    ctx.fillStyle = '#1E2733';
    ctx.fillRect(0, 126, w, h - 126);
    ctx.fillStyle = '#2A3442';
    ctx.fillRect(0, 126, w, 4);

    // Resplandor radial cálido de la fogata (sin bordes cuadrados)
    const cx = 104;
    const cy = 128;
    const rad = 62 + Math.sin(this._clock * 5.2) * 4;
    const grad = ctx.createRadialGradient(cx, cy - 8, 6, cx, cy - 8, rad);
    grad.addColorStop(0, 'rgba(224, 109, 59, 0.34)');
    grad.addColorStop(0.55, 'rgba(212, 163, 73, 0.14)');
    grad.addColorStop(1, 'rgba(13, 19, 28, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(cx - rad, cy - rad - 8, rad * 2, rad * 2);

    // SpriteSheet animado de la fogata escalado 2x entero (96x96)
    const strip = CelSpriteAtlas.getCampfireStrip();
    const fIdx = Math.floor(this._clock * 8) & 3;
    if (strip) {
      ctx.drawImage(strip, fIdx * 48, 0, 48, 48, cx - 48, cy - 58, 96, 96);
    }
    // Chispas ascendentes
    for (let i = 0; i < 8; i++) {
      const p = (this._clock * (0.45 + (i % 3) * 0.15) + i * 0.19) % 1;
      const ex = Math.round(cx + Math.sin(this._clock * 3.1 + i * 1.7) * (8 + p * 14));
      const ey = Math.round(cy - 18 - p * 66);
      ctx.fillStyle = i % 2 === 0 ? '#FFF7E0' : '#E06D3B';
      ctx.fillRect(ex, ey, 2, 2);
    }

    // Disco Solar Mecánico de latón antiguo a la derecha
    const dx = 236;
    const dy = 92;
    drawPixelBevelPanel(ctx, dx - 54, 24, 108, 138, { bg: '#151E2A', hi: '#2F4054', sh: '#0D131C', rivet: '#C8A25A' });
    drawPixelText(ctx, 'RELOJ SOLAR', dx, 33, '#D4A349', 1, '#0D131C', 'center');

    // Aro dentado rotando en píxeles
    ctx.strokeStyle = '#2F4054';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(dx, dy, 30, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#C8A25A';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(dx, dy, 24, 0, Math.PI * 2);
    ctx.stroke();

    // 3 cuerpos celestes girando sobre el anillo (Sol, Ocaso, Luna)
    const icons = [
      { off: -Math.PI * 0.5, col: '#E6D3A3' },
      { off: Math.PI / 6, col: '#E06D3B' },
      { off: (Math.PI * 5) / 6, col: '#93C5FD' }
    ];
    for (let i = 0; i < icons.length; i++) {
      const a = icons[i].off - this._dialAngle;
      const ix = Math.round(dx + Math.cos(a) * 24);
      const iy = Math.round(dy + Math.sin(a) * 24);
      ctx.fillStyle = '#0D131C';
      ctx.fillRect(ix - 4, iy - 4, 8, 8);
      ctx.fillStyle = icons[i].col;
      ctx.fillRect(ix - 3, iy - 3, 6, 6);
    }
    // Puntero superior fijo
    ctx.fillStyle = '#FFF7E0';
    ctx.fillRect(dx - 2, dy - 35, 4, 6);

    // Título e info inferior
    drawPixelText(ctx, c.title, 104, 20, '#E6D3A3', 1, '#0D131C', 'center');
    const infoLines = wrapPixelText(c.plainText, 96, 1).slice(0, 2);
    for (let i = 0; i < infoLines.length; i++) {
      drawPixelText(ctx, infoLines[i], dx, 134 + i * 10, '#CBD5E1', 1, '#0D131C', 'center');
    }
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    if (this.pixelStage) this.pixelStage.stop();
    if (this.backdrop) this.backdrop.classList.add('hidden');
    const cb = this._onCloseCb;
    this._onCloseCb = null;
    if (cb) cb();
  }
}
