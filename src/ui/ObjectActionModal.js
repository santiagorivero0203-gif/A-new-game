/**
 * @module ObjectActionModal
 * @description Contenedor híbrido a pantalla completa v5 (cero recuadros anidados):
 * - **BedRestStage** (Camas): `/assets/ui/bed_room_frame.png` (ventana transparente) + cielo vivo en `<canvas>`
 *   (Alba, Ocaso, Noche con sol/luna/estrellas/nubes) + botones HTML reales + `playBedDrop()`.
 * - **CampfireStage** (Fogatas): `/assets/ui/scene_campfire.jpg` + llamas animadas, halo de calor y brasas en `<canvas>`
 *   + botones HTML reales.
 * - **SignpostStage** (Postes de ruta): `/assets/ui/scene_signpost.jpg` + hojas/luciérnagas al viento en `<canvas>`
 *   + carteles de ruta HTML legibles + `playWoodCreak()`.
 * - **VowSteleStage / ArchiveStage / CartographyStage / MuralCleanStage / RackInspectStage**:
 *   `/assets/ui/scene_stele.jpg` + partículas rúnicas suaves en `<canvas>` + texto/lore y botones HTML reales
 *   + sonido contextual (`playPaperTurn`, `playLockClick`, `playItemInspect`).
 * - **Minijuegos interactivos (`ExtractionStage`, `LockTumblerStage`)**: diorama limpio sin doble marco.
 * @version 5.0.0
 */

import { PixelStageCanvas } from '../render/PixelStageCanvas.js';
import { SignpostStage } from './stages/SignpostStage.stage.js';
import { VowSteleStage } from './stages/VowSteleStage.stage.js';
import { CampfireStage } from './stages/CampfireStage.stage.js';
import { BedRestStage } from './stages/BedRestStage.stage.js';
import { ArchiveStage } from './stages/ArchiveStage.stage.js';
import { CartographyStage } from './stages/CartographyStage.stage.js';
import { MuralCleanStage } from './stages/MuralCleanStage.stage.js';
import { LockTumblerStage } from './stages/LockTumblerStage.stage.js';
import { RackInspectStage } from './stages/RackInspectStage.stage.js';
import { ExtractionStage } from './stages/ExtractionStage.stage.js';

const STAGE_MAP = {
  signpost: SignpostStage,
  SignpostStage,
  vow_stele: VowSteleStage,
  VowSteleStage,
  campfire: CampfireStage,
  CampfireStage,
  BedRestStage,
  ArchiveStage,
  CartographyStage,
  MuralCleanStage,
  LockTumblerStage,
  RackInspectStage,
  ExtractionStage
};

const CANVAS_MINIGAME_STAGES = new Set([LockTumblerStage, ExtractionStage]);

const BED_PHASES = Object.freeze([
  {
    id: 'day', label: 'Alba',
    topColor: '#2A4E78', midColor: '#6D92B3', horizonColor: '#E8B884',
    celestialY: 0.34, celestialX: 0.44, isMoon: false, starsAlpha: 0.0,
    cloudColor: 'rgba(255, 240, 218, 0.38)'
  },
  {
    id: 'dusk', label: 'Ocaso',
    topColor: '#23203B', midColor: '#6C3D52', horizonColor: '#D98456',
    celestialY: 0.49, celestialX: 0.50, isMoon: false, starsAlpha: 0.32,
    cloudColor: 'rgba(240, 178, 134, 0.30)'
  },
  {
    id: 'night', label: 'Noche',
    topColor: '#070B14', midColor: '#0F1B30', horizonColor: '#1E314D',
    celestialY: 0.30, celestialX: 0.56, isMoon: true, starsAlpha: 1.0,
    cloudColor: 'rgba(130, 158, 194, 0.14)'
  }
]);

const STAR_SEEDS = Array.from({ length: 42 }, (_, i) => ({
  x: ((i * 73 + 19) % 100) / 100,
  y: ((i * 41 + 11) % 58) / 100,
  r: i % 5 === 0 ? 2.1 : 1.3,
  phase: i * 1.17
}));

const MOTE_SEEDS = Array.from({ length: 24 }, (_, i) => ({
  x: ((i * 61 + 13) % 100) / 100,
  y: ((i * 37 + 7) % 100) / 100,
  speed: 8 + (i % 5) * 4,
  size: i % 3 === 0 ? 2.6 : 1.7,
  phase: i * 0.91
}));

export class ObjectActionModal {
  constructor() {
    this.backdrop = null;
    this.stageCanvas = null;
    this.pixelStage = null;
    this.activeStage = null;
    this.isOpen = false;
    this._onCloseCb = null;
    this._cfg = null;
    this._hybridKind = null; // 'bed' | 'campfire' | 'signpost' | 'stele' | null
    this._fxRafId = null;
    this._fxLastTs = 0;
    this._fxClock = 0;
    this._bedSelectedIdx = 0;
    this._fxCanvas = null;
    this._fxCtx = null;
    this._bedCelX = 0.5;
    this._bedCelY = 0.34;
    this._hybridRoot = null;
    this._onResizeBound = null;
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
        <div class="oam-pixel-shell" id="oam-standard-shell">
          <div class="oam-stage-wrap">
            <canvas id="oam-pixel-canvas" class="oam-pixel-canvas" width="320" height="190"></canvas>
            <button type="button" id="oam-close-btn" class="oam-close-btn" aria-label="Cerrar">
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
          </div>
          <div id="oam-subtitle-bar" class="oam-subtitle-bar"></div>
          <div id="oam-actions" class="oam-actions"></div>
        </div>
        <div id="oam-hybrid-fullscreen" class="oam-bed-fullscreen hidden"></div>
      `;
      const container = document.getElementById('ui-overlay') || document.body;
      container.appendChild(el);
    }
    this.backdrop = el;
    this.stageCanvas = el.querySelector('#oam-pixel-canvas');
    this._hybridRoot = el.querySelector('#oam-hybrid-fullscreen');
    if (this.stageCanvas) {
      this.pixelStage = new PixelStageCanvas(this.stageCanvas, 320, 190);
      this.stageCanvas.addEventListener('pointerdown', (e) => {
        if (!this.isOpen || this._hybridKind || !this.activeStage || !this.pixelStage) return;
        const pt = this.pixelStage.clientToLogical(e.clientX, e.clientY);
        this.activeStage.onPointerDown(pt.x, pt.y);
      });
      this.stageCanvas.addEventListener('pointermove', (e) => {
        if (!this.isOpen || this._hybridKind || !this.activeStage || !this.pixelStage) return;
        const pt = this.pixelStage.clientToLogical(e.clientX, e.clientY);
        this.activeStage.onPointerMove(pt.x, pt.y);
      });
      window.addEventListener('pointerup', (e) => {
        if (!this.isOpen || this._hybridKind || !this.activeStage || !this.pixelStage) return;
        const pt = this.pixelStage.clientToLogical(e.clientX, e.clientY);
        this.activeStage.onPointerUp(pt.x, pt.y);
      });
    }

    el.addEventListener('click', (e) => {
      if (e.target === el) this.close();
    });
    el.querySelector('#oam-close-btn')?.addEventListener('click', () => this.close());
    window.addEventListener('keydown', (e) => {
      if (!this.isOpen) return;
      if (e.code === 'Escape') {
        e.preventDefault();
        this.close();
        return;
      }
      if (this._hybridKind === 'bed') {
        if (e.code === 'ArrowLeft' || e.code === 'KeyA') this._selectBedPhase((this._bedSelectedIdx + 2) % 3);
        else if (e.code === 'ArrowRight' || e.code === 'KeyD') this._selectBedPhase((this._bedSelectedIdx + 1) % 3);
        return;
      }
      if (!this._hybridKind) this.activeStage?.onKeyDown(e.code);
    });
    window.addEventListener('keyup', (e) => {
      if (this.isOpen && !this._hybridKind) this.activeStage?.onKeyUp(e.code);
    });
  }

  /** @private */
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

  /** @private */
  _resolveStageClass(cfg) {
    if (cfg.stageModule && STAGE_MAP[cfg.stageModule]) return STAGE_MAP[cfg.stageModule];
    if (cfg.variant && STAGE_MAP[cfg.variant]) return STAGE_MAP[cfg.variant];
    const eb = String(cfg.eyebrow || '').toUpperCase();
    if (eb.includes('SEÑAL') || eb.includes('POSTE') || eb.includes('RUTA')) return SignpostStage;
    if (eb.includes('FOGATA') || eb.includes('HOGUERA') || eb.includes('CAMPAMENTO')) return CampfireStage;
    return VowSteleStage;
  }

  /** @private */
  _resolveHybridKind(StageClass) {
    if (StageClass === BedRestStage) return 'bed';
    if (StageClass === CampfireStage) return 'campfire';
    if (StageClass === SignpostStage) return 'signpost';
    if (CANVAS_MINIGAME_STAGES.has(StageClass)) return null;
    return 'stele';
  }

  /** @private */
  _makeCloseButton() {
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.id = 'oam-hybrid-close-btn';
    closeBtn.className = 'oam-bed-close-btn';
    closeBtn.setAttribute('aria-label', 'Cerrar');
    closeBtn.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
    closeBtn.addEventListener('click', () => this.close());
    return closeBtn;
  }

  /** @private */
  _openHybridScene(kind, StageClass, cfg) {
    this._hybridKind = kind;
    const stdShell = this.backdrop.querySelector('#oam-standard-shell');
    if (stdShell) stdShell.classList.add('hidden');
    if (!this._hybridRoot) return;

    this._hybridRoot.innerHTML = '';
    this._hybridRoot.dataset.scene = kind;
    this._hybridRoot.style.setProperty('--oam-accent', cfg.accent || '#D4A349');
    this._hybridRoot.classList.remove('hidden');

    // Capa de canvas para efectos vivos (cielo/sol/luna, llamas/brasas, hojas, runas)
    const fxCanvas = document.createElement('canvas');
    fxCanvas.className = kind === 'bed' ? 'oam-bed-sky-canvas' : 'oam-hybrid-fx-canvas';
    fxCanvas.setAttribute('aria-hidden', 'true');
    this._fxCanvas = fxCanvas;
    this._fxCtx = fxCanvas.getContext('2d');

    // Capa de arte ilustrado mate
    const bgImg = document.createElement('img');
    bgImg.className = kind === 'bed' ? 'oam-bed-room-img' : 'oam-hybrid-bg-img';
    bgImg.alt = '';
    bgImg.draggable = false;
    if (kind === 'bed') bgImg.src = '/assets/ui/bed_room_frame.png';
    else if (kind === 'campfire') bgImg.src = '/assets/ui/scene_campfire.jpg';
    else if (kind === 'signpost') bgImg.src = '/assets/ui/scene_signpost.jpg';
    else bgImg.src = '/assets/ui/scene_stele.jpg';

    const scrim = document.createElement('div');
    scrim.className = 'oam-bed-scrim';
    scrim.setAttribute('aria-hidden', 'true');

    const closeBtn = this._makeCloseButton();

    const header = document.createElement('header');
    header.className = 'oam-bed-header';
    const eyebrow = document.createElement('span');
    eyebrow.className = 'oam-bed-eyebrow';
    eyebrow.textContent = cfg.eyebrow || 'ESCENA';
    const title = document.createElement('h2');
    title.className = 'oam-bed-title';
    title.textContent = cfg.title || 'Interacción';
    header.append(eyebrow, title);

    const centerContent = document.createElement('div');
    centerContent.className = 'oam-hybrid-center';

    const dock = document.createElement('div');
    dock.className = 'oam-bed-dock';

    // Sonido contextual de entrada + contenido específico por escena
    if (kind === 'bed') {
      this._bedSelectedIdx = Math.max(0, Math.min(2, cfg.phaseIndex || 0));
      const initialPhase = BED_PHASES[this._bedSelectedIdx];
      this._bedCelX = initialPhase.celestialX;
      this._bedCelY = initialPhase.celestialY;
      const subtitle = document.createElement('p');
      subtitle.className = 'oam-bed-subtitle';
      subtitle.textContent = 'Elige la hora de despertar';
      header.appendChild(subtitle);

      const phaseGroup = document.createElement('div');
      phaseGroup.className = 'oam-bed-phase-group';
      phaseGroup.setAttribute('role', 'group');
      phaseGroup.setAttribute('aria-label', 'Hora de despertar');
      this._bedPhaseButtons = BED_PHASES.map((ph, idx) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'oam-bed-phase-btn';
        b.setAttribute('aria-pressed', idx === this._bedSelectedIdx ? 'true' : 'false');
        b.textContent = ph.label;
        b.addEventListener('click', () => this._selectBedPhase(idx));
        phaseGroup.appendChild(b);
        return b;
      });
      const sleepAction = (cfg.actions || [])[0] || null;
      const sleepBtn = document.createElement('button');
      sleepBtn.type = 'button';
      sleepBtn.id = 'oam-bed-sleep-btn';
      sleepBtn.className = 'oam-bed-sleep-btn';
      sleepBtn.textContent = `Dormir hasta ${initialPhase.label}`;
      sleepBtn.addEventListener('click', () => {
        this._cfg?.audioManager?.playBedDrop?.();
        const keepOpen = sleepAction?.onClick?.({ selectedIdx: this._bedSelectedIdx }) === true;
        if (!keepOpen) this.close();
      });
      this._bedSleepBtn = sleepBtn;
      dock.append(phaseGroup, sleepBtn);
    } else if (kind === 'signpost') {
      cfg.audioManager?.playWoodCreak?.();
      const routes = (cfg.routeLines || []).slice(0, 4);
      if (routes.length > 0) {
        const list = document.createElement('div');
        list.className = 'oam-signpost-routes';
        for (const r of routes) {
          const plank = document.createElement('div');
          plank.className = 'oam-signpost-plank';
          plank.textContent = r;
          list.appendChild(plank);
        }
        centerContent.appendChild(list);
      }
    } else if (kind === 'campfire') {
      cfg.audioManager?.playClothRustle?.();
      if (cfg.effectText) {
        const eff = document.createElement('p');
        eff.className = 'oam-bed-subtitle';
        eff.textContent = cfg.effectText;
        header.appendChild(eff);
      }
    } else {
      // Estela / Archivo / Cartografía / Mural / Armero
      if (StageClass === ArchiveStage || StageClass === CartographyStage) {
        cfg.audioManager?.playPaperTurn?.();
      } else if (StageClass === RackInspectStage) {
        cfg.audioManager?.playItemInspect?.();
      } else {
        cfg.audioManager?.playLockClick?.();
      }
      const lore = String(cfg.plainText || '').replace(cfg.effectText || '', '').trim();
      if (lore) {
        const p = document.createElement('p');
        p.className = 'oam-hybrid-lore';
        p.textContent = lore;
        centerContent.appendChild(p);
      }
      if (cfg.effectText) {
        const eff = document.createElement('div');
        eff.className = 'oam-hybrid-effect';
        eff.textContent = cfg.effectText;
        centerContent.appendChild(eff);
      }
    }

    // Acciones HTML reales (para fogata, estela, archivo, cartel, etc.)
    if (kind !== 'bed' && Array.isArray(cfg.actions) && cfg.actions.length > 0) {
      const btnRow = document.createElement('div');
      btnRow.className = 'oam-hybrid-actions';
      for (const act of cfg.actions) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = act.primary ? 'oam-bed-sleep-btn oam-hybrid-btn' : 'oam-bed-phase-btn oam-hybrid-btn';
        btn.textContent = act.label;
        btn.addEventListener('click', () => {
          if (kind === 'campfire') this._cfg?.audioManager?.playForgeAmbienceFocus?.();
          else this._cfg?.audioManager?.playLockClick?.();
          const keepOpen = act.onClick && act.onClick({ selectedIdx: this._bedSelectedIdx }) === true;
          if (!keepOpen) this.close();
        });
        btnRow.appendChild(btn);
      }
      dock.appendChild(btnRow);
    }

    if (kind === 'bed') {
      // Cielo detrás del PNG con ventana transparente
      this._hybridRoot.append(fxCanvas, bgImg, scrim, closeBtn, header, dock);
    } else {
      // PNG de fondo + FX vivos encima (llamas, brasas, hojas, motas rúnicas) + UI real
      this._hybridRoot.append(bgImg, fxCanvas, scrim, closeBtn, header, centerContent, dock);
    }

    this.backdrop.classList.add('is-fullscreen-hybrid');
    this.isOpen = true;
    this.backdrop.classList.remove('hidden');
    closeBtn.focus?.({ preventScroll: true });

    this._resizeFxCanvas();
    this._onResizeBound = () => this._resizeFxCanvas();
    window.addEventListener('resize', this._onResizeBound);

    this._fxClock = 0;
    this._fxLastTs = performance.now();
    const tick = (now) => {
      if (!this.isOpen || !this._hybridKind) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - this._fxLastTs) / 1000));
      this._fxLastTs = now;
      this._fxClock += dt;
      this._renderHybridFx(dt);
      this._fxRafId = requestAnimationFrame(tick);
    };
    this._fxRafId = requestAnimationFrame(tick);
  }

  /** @private */
  _selectBedPhase(idx) {
    this._bedSelectedIdx = Math.max(0, Math.min(BED_PHASES.length - 1, idx));
    const phase = BED_PHASES[this._bedSelectedIdx];
    this._cfg?.audioManager?.playClothRustle?.();
    if (Array.isArray(this._bedPhaseButtons)) {
      this._bedPhaseButtons.forEach((b, i) => {
        b.setAttribute('aria-pressed', i === this._bedSelectedIdx ? 'true' : 'false');
      });
    }
    if (this._bedSleepBtn) {
      this._bedSleepBtn.textContent = `Dormir hasta ${phase.label}`;
    }
  }

  /** @private */
  _resizeFxCanvas() {
    if (!this._fxCanvas) return;
    const w = Math.max(320, Math.round(window.innerWidth));
    const h = Math.max(200, Math.round(window.innerHeight));
    if (this._fxCanvas.width !== w || this._fxCanvas.height !== h) {
      this._fxCanvas.width = w;
      this._fxCanvas.height = h;
    }
  }

  /** @private */
  _renderHybridFx(dt) {
    const ctx = this._fxCtx;
    const canvas = this._fxCanvas;
    if (!ctx || !canvas) return;
    const w = canvas.width;
    const h = canvas.height;

    if (this._hybridKind === 'bed') {
      const phase = BED_PHASES[this._bedSelectedIdx];
      const lerp = Math.min(1, dt * 4.5);
      this._bedCelX += (phase.celestialX - this._bedCelX) * lerp;
      this._bedCelY += (phase.celestialY - this._bedCelY) * lerp;

      const grad = ctx.createLinearGradient(0, 0, 0, h * 0.72);
      grad.addColorStop(0, phase.topColor);
      grad.addColorStop(0.55, phase.midColor);
      grad.addColorStop(1, phase.horizonColor);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      if (phase.starsAlpha > 0.02) {
        for (const s of STAR_SEEDS) {
          const twinkle = 0.55 + 0.45 * Math.sin(this._fxClock * 2.1 + s.phase);
          ctx.fillStyle = `rgba(230, 236, 242, ${(phase.starsAlpha * twinkle).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      const cx = this._bedCelX * w;
      const cy = this._bedCelY * h;
      const radius = Math.max(20, Math.min(w, h) * 0.055);
      const halo = ctx.createRadialGradient(cx, cy, radius * 0.4, cx, cy, radius * 2.8);
      if (phase.isMoon) {
        halo.addColorStop(0, 'rgba(226, 232, 240, 0.36)');
        halo.addColorStop(1, 'rgba(15, 27, 48, 0)');
      } else {
        halo.addColorStop(0, 'rgba(243, 210, 122, 0.48)');
        halo.addColorStop(1, 'rgba(217, 132, 86, 0)');
      }
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 2.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = phase.isMoon ? '#E2E8F0' : '#F3D27A';
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();
      if (phase.isMoon) {
        ctx.fillStyle = phase.midColor;
        ctx.beginPath();
        ctx.arc(cx + radius * 0.36, cy - radius * 0.16, radius * 0.84, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = phase.cloudColor;
      for (let i = 0; i < 4; i++) {
        const drift = ((this._fxClock * (6 + i * 2) + i * w * 0.28) % (w + 260)) - 130;
        const cyCloud = h * (0.28 + (i % 3) * 0.09);
        const cw = 90 + (i % 2) * 52;
        const ch = 18 + (i % 2) * 6;
        ctx.beginPath();
        ctx.roundRect(drift, cyCloud, cw, ch, ch * 0.5);
        ctx.fill();
      }
      return;
    }

    ctx.clearRect(0, 0, w, h);

    if (this._hybridKind === 'campfire') {
      // Llamas vivas, halo cálido y brasas ascendentes centradas en el anillo de piedra
      const cx = w * 0.5;
      const cy = h * 0.80;
      const pulse = Math.sin(this._fxClock * 6.5) * 8 + Math.sin(this._fxClock * 11.2) * 4;
      const glowR = Math.max(90, Math.min(w, h) * 0.34) + pulse;
      const glow = ctx.createRadialGradient(cx, cy - 18, 12, cx, cy - 18, glowR);
      glow.addColorStop(0, 'rgba(243, 168, 76, 0.42)');
      glow.addColorStop(0.45, 'rgba(224, 109, 59, 0.18)');
      glow.addColorStop(1, 'rgba(13, 19, 28, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(cx - glowR, cy - glowR - 18, glowR * 2, glowR * 2);

      // Siluetas de llamas animadas
      for (let i = 0; i < 3; i++) {
        const sway = Math.sin(this._fxClock * (5.2 + i * 1.4) + i * 2) * (6 + i * 2);
        const fh = (52 - i * 10) + Math.sin(this._fxClock * (7.4 + i) + i) * 7;
        const fw = 24 - i * 5;
        ctx.fillStyle = i === 0 ? 'rgba(224, 109, 59, 0.90)' : i === 1 ? 'rgba(240, 169, 76, 0.92)' : 'rgba(255, 244, 210, 0.92)';
        ctx.beginPath();
        ctx.moveTo(cx - fw, cy);
        ctx.quadraticCurveTo(cx - fw * 0.4 + sway, cy - fh * 0.65, cx + sway * 0.6, cy - fh);
        ctx.quadraticCurveTo(cx + fw * 0.4 + sway * 0.4, cy - fh * 0.6, cx + fw, cy);
        ctx.closePath();
        ctx.fill();
      }

      // Brasas ascendentes
      for (let i = 0; i < 16; i++) {
        const p = (this._fxClock * (0.28 + (i % 4) * 0.09) + i * 0.17) % 1;
        const ex = cx + Math.sin(this._fxClock * 2.4 + i * 1.9) * (20 + p * 54);
        const ey = cy - 28 - p * h * 0.48;
        ctx.fillStyle = i % 2 === 0
          ? `rgba(255, 236, 179, ${(1 - p) * 0.85})`
          : `rgba(224, 109, 59, ${(1 - p) * 0.8})`;
        ctx.beginPath();
        ctx.arc(ex, ey, 2.2 - p * 1.0, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (this._hybridKind === 'signpost') {
      // Hojas y motas cálidas derivando suavemente en el crepúsculo
      for (const m of MOTE_SEEDS) {
        const x = ((m.x * w + this._fxClock * m.speed * 1.6) % (w + 30)) - 15;
        const y = m.y * h * 0.72 + Math.sin(this._fxClock * 1.5 + m.phase) * 16;
        const alpha = 0.28 + 0.32 * Math.sin(this._fxClock * 1.8 + m.phase);
        ctx.fillStyle = `rgba(212, 163, 73, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(x, y, m.size, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // Santuario / Estela: halo sutil y polvo iluminado flotando hacia arriba
      const cx = w * 0.5;
      const cy = h * 0.34;
      const r = Math.min(w, h) * 0.32;
      const halo = ctx.createRadialGradient(cx, cy, 10, cx, cy, r);
      halo.addColorStop(0, 'rgba(212, 163, 73, 0.14)');
      halo.addColorStop(1, 'rgba(13, 19, 28, 0)');
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, w, h);

      for (const m of MOTE_SEEDS) {
        const p = (m.y + (this._fxClock * 0.03 * (m.speed / 10))) % 1;
        const x = m.x * w + Math.sin(this._fxClock * 0.9 + m.phase) * 14;
        const y = (1 - p) * h;
        const alpha = Math.sin(p * Math.PI) * 0.45;
        ctx.fillStyle = `rgba(230, 236, 242, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(x, y, m.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  /**
   * Abre una escena híbrida a pantalla completa o el minijuego en canvas limpio.
   * @param {Object} cfg
   */
  open(cfg = {}) {
    if (!this.backdrop) this._ensureDOM();
    this._onCloseCb = typeof cfg.onClose === 'function' ? cfg.onClose : null;
    const plain = this._extractPlainText(cfg.bodyHtml || cfg.plainText || '');
    const routeLines = Array.isArray(cfg.lines) && cfg.lines.length > 0
      ? cfg.lines
      : plain.split(/[·\n]+/).map((s) => s.trim()).filter(Boolean);

    this._cfg = {
      ...cfg,
      eyebrow: cfg.eyebrow || 'OBJETO',
      title: cfg.title || 'Interacción',
      accent: cfg.accent || '#D4A349',
      plainText: plain,
      routeLines,
      effectText: cfg.effectText || '',
      isActivated: Boolean(cfg.isActivated),
      phaseIndex: typeof cfg.phaseIndex === 'number' ? cfg.phaseIndex : 0
    };

    const StageClass = this._resolveStageClass(this._cfg);
    const hybridKind = this._resolveHybridKind(StageClass);
    if (hybridKind) {
      this._openHybridScene(hybridKind, StageClass, this._cfg);
      return;
    }

    // Minijuegos interactivos (`LockTumblerStage`, `ExtractionStage`)
    this._hybridKind = null;
    this.backdrop.classList.remove('is-fullscreen-hybrid');
    if (this._hybridRoot) {
      this._hybridRoot.classList.add('hidden');
      this._hybridRoot.innerHTML = '';
    }
    const stdShell = this.backdrop.querySelector('#oam-standard-shell');
    if (stdShell) stdShell.classList.remove('hidden');

    if (this.activeStage) this.activeStage.destroy();
    this.activeStage = new StageClass(this, this._cfg);
    this.activeStage.init();

    this.backdrop.style.setProperty('--oam-accent', this._cfg.accent);
    this.backdrop.dataset.variant = cfg.stageModule || cfg.variant || 'vow_stele';

    const subBar = this.backdrop.querySelector('#oam-subtitle-bar');
    if (subBar) {
      subBar.textContent = '';
      subBar.classList.add('hidden');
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
          if (typeof this.activeStage?.triggerPulse === 'function') this.activeStage.triggerPulse();
          if (typeof this.activeStage?.rotateDial === 'function') this.activeStage.rotateDial();
          const keepOpen = act.onClick && act.onClick(this.activeStage) === true;
          if (!keepOpen) this.close();
        });
        actionsEl.appendChild(btn);
      }
    }

    this.isOpen = true;
    this.backdrop.classList.remove('hidden');

    if (this.pixelStage) {
      this.pixelStage.start((ctx, dt, w, h) => {
        if (!this.activeStage) return;
        this.activeStage.update(dt);
        this.activeStage.render(ctx, w, h);
      });
    }
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    if (this._fxRafId !== null) {
      cancelAnimationFrame(this._fxRafId);
      this._fxRafId = null;
    }
    if (this._onResizeBound) {
      window.removeEventListener('resize', this._onResizeBound);
      this._onResizeBound = null;
    }
    if (this._hybridRoot) {
      this._hybridRoot.classList.add('hidden');
      this._hybridRoot.innerHTML = '';
    }
    this._fxCanvas = null;
    this._fxCtx = null;
    this._bedPhaseButtons = null;
    this._bedSleepBtn = null;
    this._hybridKind = null;

    if (this.pixelStage) this.pixelStage.stop();
    if (this.activeStage) {
      this.activeStage.destroy();
      this.activeStage = null;
    }
    if (this.backdrop) {
      this.backdrop.classList.remove('is-fullscreen-hybrid');
      this.backdrop.classList.add('hidden');
    }
    const cb = this._onCloseCb;
    this._onCloseCb = null;
    if (cb) cb();
  }
}
