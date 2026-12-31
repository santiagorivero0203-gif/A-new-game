/**
 * @module CaveMinigameOverlay
 * @description 4 minijuegos de mazmorra reconstruidos por completo sobre `PixelStageCanvas`
 * (`320x190` pixel-art real a 60 FPS) con física de partículas `SoAParticlePool`,
 * curvas de impacto de `EasingLut` y ventanas adaptativas de `QTEEngine`:
 * 1. `cave_ember_grotto`: El Yunque de las Brasas (martillo físico articulado, acero térmico y chispas balísticas).
 * 2. `cave_mycelium_hollow`: Corazón de Esporas (bulbos orgánicos de 4 fases brotando sobre raíces vivas).
 * 3. `cave_basalt_vault`: Monolito de Obsidiana (grietas acumulativas, escombros con gravedad y ruptura en 2 mitades).
 * 4. `cave_astral_sanctum`: Astrolabio del Eclipse (3 anillos dentados de latón girando con encaje mecánico).
 * @author Be a Legend Team
 * @version 2.0.0
 */

import { PixelStageCanvas, drawPixelText } from '../render/PixelStageCanvas.js';
import { SoAParticlePool, POOL_STATE } from '../render/SoAParticlePool.js';
import { CelSpriteAtlas } from '../render/CelSpriteAtlas.js';
import { easeInQuad, easeInCubic, expApproach } from '../render/EasingLut.js';

const CAVE_CONFIGS = {
  cave_ember_grotto: {
    mode: 'ember_forge',
    eyebrow: 'MAZMORRA DE BRASAS · FORJA RÍTMICA',
    title: 'EL YUNQUE DE LAS BRASAS',
    accent: '#E06D3B',
    instruction: 'Golpea el yunque cuando el fulgor cruce el corazón dorado de la hoja (4 temples).'
  },
  cave_mycelium_hollow: {
    mode: 'spore_purge',
    eyebrow: 'MAZMORRA MICELAR · PURGA BOTÁNICA',
    title: 'CORAZÓN DE ESPORAS',
    accent: '#34D399',
    instruction: 'Toca o haz clic sobre los 6 bulbos maduros antes de que se marchiten.'
  },
  cave_basalt_vault: {
    mode: 'basalt_fracture',
    eyebrow: 'BÓVEDA DE BASALTO · FRACTURA SÍSMICA',
    title: 'MONOLITO DE OBSIDIANA',
    accent: '#38BDF8',
    instruction: 'Golpea las 5 vetas sísmicas luminosas para partir el monolito en dos.'
  },
  cave_astral_sanctum: {
    mode: 'astral_align',
    eyebrow: 'OBSERVATORIO ASTRAL · RELOJERÍA CELESTE',
    title: 'ASTROLABIO DEL ECLIPSE',
    accent: '#A855F7',
    instruction: 'Fija cada uno de los 3 anillos cuando su estrella entre en el haz cenital.'
  }
};

export class CaveMinigameOverlay {
  constructor() {
    this.backdrop = null;
    this.canvasEl = null;
    this.pixelStage = null;
    this.actionBtn = null;
    this.isOpen = false;
    this._onComplete = null;
    this._audioManager = null;
    this._qteEngine = null;
    this._state = null;
    this._particles = new SoAParticlePool(96);
    this._ensureDOM();
  }

  /** @private */
  _ensureDOM() {
    if (typeof document === 'undefined') return;
    let el = document.getElementById('cave-minigame-overlay');
    if (!el) {
      el = document.createElement('div');
      el.id = 'cave-minigame-overlay';
      el.className = 'cave-minigame-overlay hidden';
      el.setAttribute('role', 'dialog');
      el.setAttribute('aria-modal', 'true');
      el.innerHTML = `
        <div class="cmg-card cmg-pixel-card">
          <div class="cmg-header">
            <div>
              <div id="cmg-eyebrow" class="cmg-eyebrow">PRUEBA DE MAZMORRA</div>
              <h2 id="cmg-title" class="cmg-title">SELLO ANTIGUO</h2>
            </div>
            <button type="button" id="cmg-abort-btn" class="cmg-abort-btn" aria-label="Retirarse">SALIR</button>
          </div>
          <p id="cmg-instruction" class="cmg-instruction"></p>
          <div id="cmg-progress-row" class="cmg-progress-row"></div>
          <div id="cmg-stage" class="cmg-stage cmg-pixel-stage">
            <canvas id="cmg-pixel-canvas" class="cmg-pixel-canvas" width="320" height="190"></canvas>
          </div>
          <div class="cmg-footer-row">
            <div id="cmg-status" class="cmg-status">Prepárate...</div>
            <button type="button" id="cmg-primary-action" class="cmg-action-btn hidden">GOLPEAR</button>
          </div>
        </div>
      `;
      const container = document.getElementById('ui-overlay') || document.body;
      container.appendChild(el);
    }
    this.backdrop = el;
    this.canvasEl = el.querySelector('#cmg-pixel-canvas');
    this.actionBtn = el.querySelector('#cmg-primary-action');
    if (this.canvasEl) {
      this.pixelStage = new PixelStageCanvas(this.canvasEl, 320, 190);
    }

    el.querySelector('#cmg-abort-btn')?.addEventListener('click', () => this.close(false));
    this.actionBtn?.addEventListener('click', () => {
      if (this.isOpen && this._state?.actionFn) this._state.actionFn();
    });

    const onStagePointer = (clientX, clientY) => {
      if (!this.isOpen || !this._state || !this.pixelStage) return;
      const pt = this.pixelStage.clientToLogical(clientX, clientY);
      if (typeof this._state.pointerFn === 'function') {
        this._state.pointerFn(pt.x, pt.y);
      } else if (typeof this._state.actionFn === 'function') {
        this._state.actionFn();
      }
    };
    this.canvasEl?.addEventListener('mousedown', (e) => {
      e.preventDefault();
      onStagePointer(e.clientX, e.clientY);
    });
    this.canvasEl?.addEventListener('touchstart', (e) => {
      e.preventDefault();
      const t = e.changedTouches?.[0];
      if (t) onStagePointer(t.clientX, t.clientY);
    }, { passive: false });

    window.addEventListener('keydown', (e) => {
      if (!this.isOpen) return;
      if (e.code === 'Escape') {
        e.preventDefault();
        this.close(false);
      } else if ((e.code === 'Space' || e.code === 'Enter') && this._state?.actionFn) {
        e.preventDefault();
        this._state.actionFn();
      }
    });
  }

  /**
   * Inicia el minijuego pixel-art temático de la cueva actual.
   * @param {{ caveId: string, audioManager?: Object, qteEngine?: Object, isMobile?: boolean, onComplete: (success: boolean, grade?: string) => void }} opts
   */
  start({ caveId, audioManager = null, qteEngine = null, isMobile = false, onComplete }) {
    if (!this.backdrop) this._ensureDOM();
    const cfg = CAVE_CONFIGS[caveId] || CAVE_CONFIGS.cave_ember_grotto;
    this._audioManager = audioManager;
    this._qteEngine = qteEngine;
    this._onComplete = typeof onComplete === 'function' ? onComplete : null;
    this._particles.clear();
    this.backdrop.style.setProperty('--cmg-accent', cfg.accent);

    this.backdrop.querySelector('#cmg-eyebrow').textContent = cfg.eyebrow;
    this.backdrop.querySelector('#cmg-title').textContent = cfg.title;
    this.backdrop.querySelector('#cmg-instruction').textContent = cfg.instruction;
    this.backdrop.querySelector('#cmg-status').textContent = isMobile
      ? 'Toca la escena en el momento justo'
      : 'Clic en la escena o [Espacio] en el momento justo';

    this.isOpen = true;
    this.backdrop.classList.remove('hidden');

    if (cfg.mode === 'ember_forge') this._initEmberForge();
    else if (cfg.mode === 'spore_purge') this._initSporePurge();
    else if (cfg.mode === 'basalt_fracture') this._initBasaltFracture();
    else this._initAstralAlign();
  }

  /** @private */
  _renderProgressDots(done, total) {
    const row = this.backdrop?.querySelector('#cmg-progress-row');
    if (!row) return;
    row.innerHTML = '';
    for (let i = 0; i < total; i++) {
      const dot = document.createElement('span');
      dot.className = `cmg-dot ${i < done ? 'is-done' : ''}`;
      row.appendChild(dot);
    }
  }

  /** @private */
  _setStatus(text) {
    const el = this.backdrop?.querySelector('#cmg-status');
    if (el) el.textContent = text;
  }

  /** @private */
  _finish(success, grade = 'gold') {
    if (this._state) {
      this._state.actionFn = null;
      this._state.pointerFn = null;
      this._state.done = true;
    }
    this._setStatus(success ? '¡SELLO PURIFICADO!' : 'Intento interrumpido');
    setTimeout(() => {
      this.close(success, grade);
    }, success ? 720 : 120);
  }

  /**
   * Minijuego 1: El Yunque de las Brasas — Martillo físico articulado, hoja térmica y chispas balísticas.
   * @private
   */
  _initEmberForge() {
    const total = 4;
    const st = {
      hits: 0,
      misses: 0,
      clock: 0,
      cursor: 0.12,
      dir: 1,
      hammerPhase: 0, // 0=reposo arriba, >0 ejecutando golpe
      hammerState: 'idle', // 'idle'|'down'|'hitstop'|'recover'
      hitstopTimer: 0,
      flash: 0,
      done: false
    };
    this._renderProgressDots(0, total);
    if (this.actionBtn) {
      this.actionBtn.textContent = 'GOLPEAR YUNQUE';
      this.actionBtn.classList.remove('hidden');
    }

    const strike = () => {
      if (!this.isOpen || st.done || st.hammerState === 'down' || st.hammerState === 'hitstop') return;
      st.hammerState = 'down';
      st.hammerPhase = 0;
    };

    st.actionFn = strike;
    this._state = st;

    const resolveImpact = () => {
      const err = Math.abs(st.cursor - 0.5);
      const win = this._qteEngine ? this._qteEngine.getEffectiveWindow(0.14) : 0.14;
      if (err <= win) {
        st.hits++;
        st.flash = 1.0;
        st.hitstopTimer = 0.038;
        st.hammerState = 'hitstop';
        this.pixelStage.triggerShake(3.2, 0.20);
        this._renderProgressDots(st.hits, total);
        const pitchMult = st.hits === 1 ? 1.0 : st.hits === 2 ? 1.06 : 1.14;
        if (this._audioManager?.playForgeHammer) this._audioManager.playForgeHammer(pitchMult);
        else if (this._audioManager?.playBlacksmithForge) this._audioManager.playBlacksmithForge();
        else if (this._audioManager?.playParry) this._audioManager.playParry();
        // 22 chispas balísticas rebotando en el yunque
        for (let k = 0; k < 22; k++) {
          const a = -Math.PI * (0.1 + Math.random() * 0.8);
          const sp = 55 + Math.random() * 115;
          this._particles.spawn(160, 114, 18, Math.cos(a) * sp, Math.sin(a) * sp * 0.3, 90 + Math.random() * 110, 0.65, 0, k % 3, 0, 2, POOL_STATE.BALLISTIC);
        }
        this._setStatus(st.hits >= total ? '¡HOJA TEMPLADA A LA PERFECCIÓN!' : `¡Temple ${st.hits}/${total} — acero encendido!`);
        if (st.hits >= total) {
          const grade = st.misses === 0 ? 'gold' : (st.misses <= 1 ? 'silver' : 'bronze');
          this._finish(true, grade);
        }
      } else {
        st.misses++;
        st.hammerState = 'recover';
        st.hammerPhase = 0;
        this.pixelStage.triggerShake(1.5, 0.12);
        if (this._audioManager?.playHitImpact) this._audioManager.playHitImpact('shield_bounce');
        this._setStatus('Fuera de punto — golpea cuando el fulgor cruce el centro dorado');
      }
    };

    this.pixelStage.start((ctx, dt, w, h) => {
      st.clock += dt;
      if (st.flash > 0) st.flash = Math.max(0, st.flash - dt * 4.5);
      this._particles.stepBallistics(dt, { gravity: 480, airDrag: 1.8, restitution: 0.48, expireOnMaxAge: true });

      if (st.hammerState === 'hitstop') {
        st.hitstopTimer -= dt;
        if (st.hitstopTimer <= 0) {
          st.hammerState = 'recover';
          st.hammerPhase = 0;
        }
      } else {
        if (!st.done) {
          const speed = 0.92 + st.hits * 0.22;
          st.cursor += st.dir * speed * dt;
          if (st.cursor >= 0.94) { st.cursor = 0.94; st.dir = -1; }
          if (st.cursor <= 0.06) { st.cursor = 0.06; st.dir = 1; }
        }
        if (st.hammerState === 'down') {
          st.hammerPhase += dt * 9.5;
          if (st.hammerPhase >= 1) {
            st.hammerPhase = 1;
            resolveImpact();
          }
        } else if (st.hammerState === 'recover') {
          st.hammerPhase += dt * 4.2;
          if (st.hammerPhase >= 1) {
            st.hammerPhase = 0;
            st.hammerState = 'idle';
          }
        }
      }

      // 1. Fondo de caverna de forja (3 planos oscuros)
      ctx.fillStyle = '#0D131C';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#181416';
      ctx.fillRect(0, 0, w, 134);
      // Arco de la fragua encendida al fondo
      ctx.fillStyle = '#261D1C';
      ctx.fillRect(72, 16, 176, 118);
      ctx.fillStyle = '#0D131C';
      ctx.fillRect(92, 30, 136, 94);
      const fireStrip = CelSpriteAtlas.getCampfireStrip();
      const fIdx = Math.floor(st.clock * 8) & 3;
      if (fireStrip) {
        ctx.drawImage(fireStrip, fIdx * 48, 0, 48, 48, 112, 34, 96, 96);
      }
      // Suelo de piedra de forja
      ctx.fillStyle = '#192330';
      ctx.fillRect(0, 134, w, h - 134);
      ctx.fillStyle = '#2F4054';
      ctx.fillRect(0, 134, w, 2);

      // 2. Yunque pixel-art de hierro forjado (4 tonos)
      ctx.fillStyle = '#0D131C';
      ctx.fillRect(96, 112, 128, 22);
      ctx.fillRect(114, 134, 92, 18);
      ctx.fillRect(102, 148, 116, 10);
      ctx.fillStyle = '#334155';
      ctx.fillRect(98, 114, 124, 18);
      ctx.fillStyle = '#475569';
      ctx.fillRect(100, 114, 120, 6);
      ctx.fillStyle = '#64748B';
      ctx.fillRect(102, 114, 114, 2);
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(116, 134, 88, 14);
      ctx.fillStyle = '#2F4054';
      ctx.fillRect(104, 150, 112, 6);
      // Cuerno del yunque a la izquierda
      ctx.fillStyle = '#0D131C';
      ctx.fillRect(76, 116, 22, 12);
      ctx.fillStyle = '#475569';
      ctx.fillRect(78, 118, 20, 6);

      // 3. Hoja incandescente sobre el yunque (cambia de color por temple + pulso térmico móvil)
      const bladeCols = ['#B91C1C', '#E06D3B', '#D4A349', '#E6D3A3', '#CBD5E1'];
      const bCol = bladeCols[Math.min(4, st.hits)];
      ctx.fillStyle = '#0D131C';
      ctx.fillRect(104, 104, 112, 10);
      ctx.fillStyle = bCol;
      ctx.fillRect(106, 106, 108, 6);
      // Zona dulce dorada grabada en el centro de la hoja (con muescas de forma para daltonismo)
      const winPx = Math.round((this._qteEngine ? this._qteEngine.getEffectiveWindow(0.14) : 0.14) * 108);
      ctx.fillStyle = '#D4A349';
      ctx.fillRect(160 - winPx, 102, winPx * 2, 2);
      ctx.fillRect(160 - winPx, 114, winPx * 2, 2);
      ctx.fillStyle = '#FFF7E0';
      ctx.fillRect(159, 100, 2, 16);
      // Fulgor térmico deslizándose a lo largo del acero
      const glowX = Math.round(106 + st.cursor * 108);
      ctx.fillStyle = '#FFF7E0';
      ctx.fillRect(glowX - 3, 105, 6, 8);
      ctx.fillStyle = '#E06D3B';
      ctx.fillRect(glowX - 6, 106, 3, 6);
      ctx.fillRect(glowX + 3, 106, 3, 6);

      // 4. Martillo físico articulado en pivote entero (derecha -> centro)
      let ang = -0.82 + Math.sin(st.clock * 2.5) * 0.06;
      if (st.hammerState === 'down') {
        ang = -0.82 + easeInCubic(st.hammerPhase) * 0.86;
      } else if (st.hammerState === 'hitstop') {
        ang = 0.04;
      } else if (st.hammerState === 'recover') {
        ang = 0.04 - easeInQuad(st.hammerPhase) * 0.86;
      }
      ctx.save();
      ctx.translate(226, 110);
      ctx.rotate(ang);
      // Mango de fresno
      ctx.fillStyle = '#0D131C';
      ctx.fillRect(-68, -5, 68, 10);
      ctx.fillStyle = '#7A4E2D';
      ctx.fillRect(-66, -3, 64, 6);
      ctx.fillStyle = '#B07D4F';
      ctx.fillRect(-64, -3, 60, 2);
      // Cabeza pesada de hierro + remate de latón
      ctx.fillStyle = '#0D131C';
      ctx.fillRect(-78, -15, 22, 30);
      ctx.fillStyle = '#334155';
      ctx.fillRect(-76, -13, 18, 26);
      ctx.fillStyle = '#64748B';
      ctx.fillRect(-76, -13, 18, 7);
      ctx.fillStyle = '#C8A25A';
      ctx.fillRect(-76, 8, 18, 5);
      ctx.restore();

      // Destello blanco de impacto de 1-2 frames
      if (st.flash > 0.2) {
        ctx.globalAlpha = st.flash * 0.65;
        ctx.fillStyle = '#FFF7E0';
        ctx.fillRect(142, 92, 36, 26);
        ctx.globalAlpha = 1;
      }

      // 5. Chispas balísticas SoA
      const p = this._particles;
      for (let i = 0; i < p.count; i++) {
        const px = Math.round(p.x[i]);
        const py = Math.round(p.y[i] - p.z[i] * 0.5);
        ctx.fillStyle = p.kind[i] === 0 ? '#FFF7E0' : (p.kind[i] === 1 ? '#D4A349' : '#E06D3B');
        ctx.fillRect(px, py, 2, 2);
      }

      drawPixelText(ctx, `TEMPLE ${st.hits}/${total}`, 160, 170, '#E6D3A3', 1, '#0D131C', 'center');
    });
  }

  /**
   * Minijuego 2: Corazón de Esporas — Bulbos pixel-art orgánicos en 4 etapas brotando sobre raíces.
   * @private
   */
  _initSporePurge() {
    const total = 6;
    const st = { purged: 0, clock: 0, bulbs: [], spawnTimer: 0.1, done: false };
    this._renderProgressDots(0, total);
    if (this.actionBtn) this.actionBtn.classList.add('hidden');

    const spawnBulb = () => {
      if (st.done || st.bulbs.length >= 2) return;
      const bx = 54 + Math.random() * 212;
      const by = 44 + Math.random() * 98;
      st.bulbs.push({ x: bx, y: by, age: 0, life: this._qteEngine?.assistEnabled ? 3.8 : 2.6, popped: false });
    };

    st.pointerFn = (px, py) => {
      if (st.done) return;
      for (let i = st.bulbs.length - 1; i >= 0; i--) {
        const b = st.bulbs[i];
        if (Math.hypot(px - b.x, py - b.y) <= 24) {
          st.bulbs.splice(i, 1);
          st.purged++;
          this._renderProgressDots(st.purged, total);
          this.pixelStage.triggerShake(1.8, 0.12);
          if (this._audioManager?.playHeal) this._audioManager.playHeal();
          for (let k = 0; k < 14; k++) {
            const a = (Math.PI * 2 * k) / 14;
            const sp = 35 + Math.random() * 65;
            this._particles.spawn(b.x, b.y, 8, Math.cos(a) * sp, Math.sin(a) * sp * 0.7, 50 + Math.random() * 60, 0.7, 0, k % 2, 0, 2, POOL_STATE.BALLISTIC);
          }
          this._setStatus(`Bulbos purificados: ${st.purged} / ${total}`);
          if (st.purged >= total) this._finish(true, 'gold');
          else spawnBulb();
          return;
        }
      }
    };
    this._state = st;
    spawnBulb();

    this.pixelStage.start((ctx, dt, w, h) => {
      st.clock += dt;
      this._particles.stepBallistics(dt, { gravity: 180, airDrag: 2.0, restitution: 0.3, expireOnMaxAge: true });
      if (!st.done) {
        st.spawnTimer -= dt;
        if (st.spawnTimer <= 0 && st.bulbs.length < 2) {
          spawnBulb();
          st.spawnTimer = 0.85;
        }
        for (let i = st.bulbs.length - 1; i >= 0; i--) {
          st.bulbs[i].age += dt;
          if (st.bulbs[i].age >= st.bulbs[i].life) st.bulbs.splice(i, 1);
        }
      }

      // Cámara micelar profunda con venas de raíces pulsantes
      ctx.fillStyle = '#0B161A';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#122429';
      ctx.fillRect(8, 8, w - 16, h - 16);
      // Raíces entrelazadas
      ctx.fillStyle = '#1B3A3B';
      for (let r = 0; r < 5; r++) {
        const ry = 26 + r * 34 + Math.round(Math.sin(st.clock * 1.6 + r) * 2);
        ctx.fillRect(10, ry, w - 20, 4);
      }

      // Dibujar bulbos orgánicos pixel-art en 4 etapas de madurez
      for (let i = 0; i < st.bulbs.length; i++) {
        const b = st.bulbs[i];
        const p = b.age / b.life;
        const rad = p < 0.18 ? 7 : p < 0.78 ? 13 : 9;
        const pulse = Math.round(Math.sin(st.clock * 8 + i) * 1.5);
        const bx = Math.round(b.x);
        const by = Math.round(b.y);
        // Sombra y tallo radicular
        ctx.fillStyle = '#0D131C';
        ctx.fillRect(bx - rad - 2, by - rad - 2, (rad + 2) * 2, (rad + 2) * 2);
        ctx.fillStyle = '#14532D';
        ctx.fillRect(bx - rad, by - rad, rad * 2, rad * 2);
        ctx.fillStyle = p > 0.78 ? '#64748B' : '#34D399';
        ctx.fillRect(bx - rad + 2, by - rad + 2, rad * 2 - 4, rad * 2 - 4);
        ctx.fillStyle = '#D1FAE5';
        ctx.fillRect(bx - 3, by - 3 + pulse, 6, 6);
        // Anillo de vida restante
        ctx.strokeStyle = '#34D399';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(bx, by, rad + 5, -Math.PI * 0.5, -Math.PI * 0.5 + (1 - p) * Math.PI * 2);
        ctx.stroke();
      }

      const pt = this._particles;
      for (let i = 0; i < pt.count; i++) {
        ctx.fillStyle = pt.kind[i] === 0 ? '#D1FAE5' : '#34D399';
        ctx.fillRect(Math.round(pt.x[i]), Math.round(pt.y[i] - pt.z[i] * 0.3), 2, 2);
      }

      drawPixelText(ctx, `ESPORAS ${st.purged}/${total}`, 160, 172, '#6EE7B7', 1, '#0D131C', 'center');
    });
  }

  /**
   * Minijuego 3: Monolito de Obsidiana — Grietas acumulativas pixel-art, escombros con gravedad y ruptura en 2 mitades.
   * @private
   */
  _initBasaltFracture() {
    const total = 5;
    const st = { broken: 0, clock: 0, splitAnim: 0, cracks: [], target: null, done: false };
    this._renderProgressDots(0, total);
    if (this.actionBtn) this.actionBtn.classList.add('hidden');

    const spawnJoint = () => {
      st.target = {
        x: 122 + Math.random() * 76,
        y: 44 + Math.random() * 88
      };
    };

    st.pointerFn = (px, py) => {
      if (st.done || !st.target) return;
      if (Math.hypot(px - st.target.x, py - st.target.y) <= 24) {
        st.cracks.push({ x: st.target.x, y: st.target.y });
        st.broken++;
        this._renderProgressDots(st.broken, total);
        this.pixelStage.triggerShake(3.0, 0.20);
        if (this._audioManager?.playExplosion) this._audioManager.playExplosion();
        for (let k = 0; k < 18; k++) {
          const a = Math.random() * Math.PI * 2;
          const sp = 35 + Math.random() * 90;
          this._particles.spawn(st.target.x, st.target.y, 12, Math.cos(a) * sp, Math.sin(a) * sp * 0.4, 80 + Math.random() * 90, 0.9, 0, k % 3, 0, 3, POOL_STATE.BALLISTIC);
        }
        this._setStatus(`Fisuras abiertas: ${st.broken} / ${total}`);
        if (st.broken >= total) {
          st.target = null;
          this._finish(true, 'gold');
        } else {
          spawnJoint();
        }
      }
    };
    this._state = st;
    spawnJoint();

    this.pixelStage.start((ctx, dt, w, h) => {
      st.clock += dt;
      if (st.done) st.splitAnim = expApproach(st.splitAnim, 1, 6, dt);
      this._particles.stepBallistics(dt, { gravity: 560, airDrag: 1.2, restitution: 0.35, expireOnMaxAge: true });

      ctx.fillStyle = '#110E10';
      ctx.fillRect(0, 0, w, h);
      // Resplandor volcánico inferior
      ctx.fillStyle = '#2B1614';
      ctx.fillRect(0, 146, w, 44);
      ctx.fillStyle = '#9A3412';
      ctx.fillRect(0, 168, w, 22);

      // Núcleo cinético detrás del monolito (visible al abrirse)
      if (st.splitAnim > 0.05) {
        ctx.fillStyle = '#38BDF8';
        ctx.fillRect(150, 72, 20, 44);
        ctx.fillStyle = '#E0F2FE';
        ctx.fillRect(155, 78, 10, 32);
      }

      // Dos mitades del Monolito de Basalto (se separan al completarse)
      const sep = Math.round(st.splitAnim * 26);
      const drawHalf = (side) => {
        ctx.save();
        ctx.translate(160 + side * sep, 92);
        ctx.rotate(side * st.splitAnim * 0.16);
        const x0 = side < 0 ? -52 : 0;
        ctx.fillStyle = '#0D131C';
        ctx.fillRect(x0 - 2, -66, 54, 128);
        ctx.fillStyle = '#2A252B';
        ctx.fillRect(x0, -64, 50, 124);
        ctx.fillStyle = '#47424D';
        ctx.fillRect(x0 + (side < 0 ? 2 : 0), -64, 20, 124);
        ctx.fillStyle = '#19161B';
        ctx.fillRect(x0 + (side < 0 ? 32 : 28), -62, 18, 120);
        ctx.restore();
      };
      drawHalf(-1);
      drawHalf(1);

      // Grietas pixeladas acumulativas
      if (st.splitAnim < 0.25) {
        for (let i = 0; i < st.cracks.length; i++) {
          const c = st.cracks[i];
          ctx.fillStyle = '#0D131C';
          ctx.fillRect(Math.round(c.x - 10), Math.round(c.y - 2), 20, 4);
          ctx.fillStyle = '#38BDF8';
          ctx.fillRect(Math.round(c.x - 8), Math.round(c.y - 1), 16, 2);
          ctx.fillRect(Math.round(c.x - 1), Math.round(c.y - 8), 2, 16);
        }
      }

      // Junta sísmica objetivo palpitante
      if (st.target) {
        const tx = Math.round(st.target.x);
        const ty = Math.round(st.target.y);
        const pulse = Math.round(Math.sin(st.clock * 9) * 2);
        ctx.fillStyle = '#0D131C';
        ctx.fillRect(tx - 10 - pulse, ty - 10 - pulse, 20 + pulse * 2, 20 + pulse * 2);
        ctx.fillStyle = '#38BDF8';
        ctx.fillRect(tx - 7, ty - 7, 14, 14);
        ctx.fillStyle = '#E0F2FE';
        ctx.fillRect(tx - 3, ty - 3, 6, 6);
      }

      // Escombros de roca cayendo con gravedad
      const p = this._particles;
      for (let i = 0; i < p.count; i++) {
        ctx.fillStyle = p.kind[i] === 0 ? '#38BDF8' : (p.kind[i] === 1 ? '#64748B' : '#334155');
        ctx.fillRect(Math.round(p.x[i]), Math.round(p.y[i] - p.z[i] * 0.4), 3, 3);
      }

      drawPixelText(ctx, `FRACTURA ${st.broken}/${total}`, 160, 174, '#7DD3FC', 1, '#0D131C', 'center');
    });
  }

  /**
   * Minijuego 4: Astrolabio del Eclipse — 3 anillos dentados mecánicos concéntricos en latón.
   * @private
   */
  _initAstralAlign() {
    const total = 3;
    const st = {
      locked: 0,
      misses: 0,
      clock: 0,
      rings: [
        { r: 58, angle: 0.4, speed: 1.85, locked: false },
        { r: 42, angle: 2.1, speed: -2.45, locked: false },
        { r: 26, angle: 4.0, speed: 3.10, locked: false }
      ],
      done: false
    };
    this._renderProgressDots(0, total);
    if (this.actionBtn) {
      this.actionBtn.textContent = 'FIJAR ANILLO (1/3)';
      this.actionBtn.classList.remove('hidden');
    }

    const lockRing = () => {
      if (!this.isOpen || st.done) return;
      const ring = st.rings[st.locked];
      if (!ring) return;
      // Cenit en -PI/2 (270 deg)
      const norm = ((ring.angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      const target = Math.PI * 1.5;
      const err = Math.min(Math.abs(norm - target), Math.PI * 2 - Math.abs(norm - target));
      const win = this._qteEngine ? this._qteEngine.getEffectiveWindow(0.46) : 0.46;
      if (err <= win) {
        ring.locked = true;
        ring.angle = target;
        st.locked++;
        this._renderProgressDots(st.locked, total);
        this.pixelStage.triggerShake(2.2, 0.16);
        if (this._audioManager?.playCoreAwakening) this._audioManager.playCoreAwakening('Éter');
        for (let k = 0; k < 16; k++) {
          const a = (Math.PI * 2 * k) / 16;
          this._particles.spawn(160, 96 - ring.r, 6, Math.cos(a) * 65, Math.sin(a) * 65, 45, 0.7, 0, k % 2, 0, 2, POOL_STATE.BALLISTIC);
        }
        if (this.actionBtn) {
          this.actionBtn.textContent = st.locked >= total ? 'ÓRBITA SELLADA' : `FIJAR ANILLO (${st.locked + 1}/3)`;
        }
        this._setStatus('¡Anillo encajado en el Cenit!');
        if (st.locked >= total) {
          const grade = st.misses === 0 ? 'gold' : (st.misses <= 1 ? 'silver' : 'bronze');
          this._finish(true, grade);
        }
      } else {
        st.misses++;
        this.pixelStage.triggerShake(1.4, 0.10);
        if (this._audioManager?.playHitImpact) this._audioManager.playHitImpact('shield_bounce');
        this._setStatus('Espera a que la estrella activa cruce el haz vertical superior');
      }
    };

    st.actionFn = lockRing;
    this._state = st;

    this.pixelStage.start((ctx, dt, w, h) => {
      st.clock += dt;
      this._particles.stepBallistics(dt, { gravity: 90, airDrag: 2.2, restitution: 0.2, expireOnMaxAge: true });
      for (let i = 0; i < st.rings.length; i++) {
        const rg = st.rings[i];
        if (rg.locked) continue;
        // Anillo 3 usa feint_cadence con pre-aviso acústico antes de cruzar el cenit
        let spd = rg.speed;
        if (i === 2) {
          const norm = ((rg.angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
          const distZenith = Math.min(Math.abs(norm - Math.PI * 1.5), Math.PI * 2 - Math.abs(norm - Math.PI * 1.5));
          if (distZenith < 0.85 && distZenith > 0.35) {
            spd *= 0.62;
            if (!rg._telegraphed) {
              rg._telegraphed = true;
              this._audioManager?.playQteTelegraph?.();
            }
          } else if (distZenith >= 1.2) {
            rg._telegraphed = false;
          }
        }
        rg.angle += spd * (this._qteEngine?.getBalanceSpeedMult?.() || 1.0) * dt;
      }

      // Cúpula astral profunda
      ctx.fillStyle = '#0D101D';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#15192E';
      ctx.fillRect(10, 10, w - 20, h - 20);
      // Haz vertical de alineación en el cenit
      const beamW = 12 + st.locked * 4;
      ctx.fillStyle = 'rgba(212, 163, 73, 0.16)';
      ctx.fillRect(160 - Math.floor(beamW * 0.5), 14, beamW, 84);
      ctx.fillStyle = '#D4A349';
      ctx.fillRect(159, 14, 2, 82);

      const cx = 160;
      const cy = 96;
      // 3 anillos mecánicos dentados concéntricos
      for (let i = 0; i < st.rings.length; i++) {
        const rg = st.rings[i];
        const isActive = i === st.locked && !st.done;
        ctx.strokeStyle = rg.locked ? '#D4A349' : (isActive ? '#A855F7' : '#2F4054');
        ctx.lineWidth = isActive ? 3 : 2;
        ctx.beginPath();
        ctx.arc(cx, cy, rg.r, 0, Math.PI * 2);
        ctx.stroke();

        // Dientes de engranaje pixelados rotando con el anillo
        ctx.fillStyle = rg.locked ? '#C8A25A' : '#475569';
        for (let t = 0; t < 12; t++) {
          const ta = rg.angle + (t * Math.PI * 2) / 12;
          const tx = Math.round(cx + Math.cos(ta) * (rg.r + 3));
          const ty = Math.round(cy + Math.sin(ta) * (rg.r + 3));
          ctx.fillRect(tx - 1, ty - 1, 2, 2);
        }

        // Estrella/gema principal del anillo
        const ox = Math.round(cx + Math.cos(rg.angle) * rg.r);
        const oy = Math.round(cy + Math.sin(rg.angle) * rg.r);
        ctx.fillStyle = '#0D131C';
        ctx.fillRect(ox - 5, oy - 5, 10, 10);
        ctx.fillStyle = rg.locked ? '#D4A349' : (isActive ? '#C084FC' : '#64748B');
        ctx.fillRect(ox - 4, oy - 4, 8, 8);
        ctx.fillStyle = '#FFF7E0';
        ctx.fillRect(ox - 2, oy - 2, 4, 4);
      }

      // Núcleo del astrolabio
      ctx.fillStyle = '#0D131C';
      ctx.fillRect(cx - 7, cy - 7, 14, 14);
      ctx.fillStyle = st.locked === 3 ? '#D4A349' : '#2F4054';
      ctx.fillRect(cx - 5, cy - 5, 10, 10);

      const p = this._particles;
      for (let i = 0; i < p.count; i++) {
        ctx.fillStyle = p.kind[i] === 0 ? '#FFF7E0' : '#C084FC';
        ctx.fillRect(Math.round(p.x[i]), Math.round(p.y[i]), 2, 2);
      }

      drawPixelText(ctx, `ÓRBITAS ${st.locked}/${total}`, 160, 174, '#DDD6FE', 1, '#0D131C', 'center');
    });
  }

  close(success = false, grade = 'silver') {
    if (!this.isOpen) return;
    this.isOpen = false;
    if (this.pixelStage) this.pixelStage.stop();
    this._state = null;
    if (this.backdrop) this.backdrop.classList.add('hidden');
    const cb = this._onComplete;
    this._onComplete = null;
    if (cb) cb(Boolean(success), grade);
  }
}
