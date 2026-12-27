/**
 * @module BossClimaxOverlay
 * @description Secuencia QTE cinematográfica de 3 Actos en pixel-art (`320x190` escalado 1:1)
 * al cambiar de fase un Guardián Regional:
 * - Acto I (Corte Direccional): Desliza o toca los proyectiles/escombros pixel-art del bioma antes del impacto.
 * - Acto II (Ráfaga al Núcleo): Quebra los 3 sellos expuestos del Guardián en cadena rápida.
 * - Acto III (Golpe de Gracia Rítmico): Impacto de precisión cuando el anillo de latón converge en el núcleo.
 * Emite calificación graduada (`gold` / `silver` / `bronze`) para modular daño y Esencia física.
 * @author Be a Legend Team
 * @version 2.0.0
 */

import { PixelStageCanvas, drawPixelText } from '../render/PixelStageCanvas.js';
import { SoAParticlePool, POOL_STATE } from '../render/SoAParticlePool.js';

export class BossClimaxOverlay {
  constructor() {
    this.backdrop = null;
    this.canvas = null;
    this.pixelStage = null;
    this.isOpen = false;
    this._onFinish = null;
    this._audioManager = null;
    this._qteEngine = null;
    this._state = null;
    this._particles = new SoAParticlePool(96);
    this._slashTrail = [];
    this._ensureDOM();
  }

  /** @private */
  _ensureDOM() {
    if (typeof document === 'undefined') return;
    let el = document.getElementById('boss-climax-overlay');
    if (!el) {
      el = document.createElement('div');
      el.id = 'boss-climax-overlay';
      el.className = 'boss-climax-overlay hidden';
      el.setAttribute('role', 'dialog');
      el.setAttribute('aria-modal', 'true');
      el.innerHTML = `
        <canvas id="bco-canvas" class="bco-canvas bco-pixel-canvas" width="320" height="190"></canvas>
        <div class="bco-hud-top">
          <div class="bco-title-wrap">
            <span id="bco-eyebrow" class="bco-eyebrow">CLÍMAX DE GUARDIÁN · ACTO I / III</span>
            <strong id="bco-boss-name" class="bco-boss-name">GUARDIÁN REGIONAL</strong>
          </div>
          <div class="bco-meters">
            <div class="bco-pill"><span>ACIERTOS</span><strong id="bco-hits-val">0</strong></div>
            <div class="bco-pill"><span>TIEMPO</span><strong id="bco-time-val">9.0s</strong></div>
          </div>
        </div>
        <div id="bco-prompt" class="bco-prompt">¡CORTA LOS ESCOMBROS QUE SE APROXIMAN!</div>
      `;
      const container = document.getElementById('ui-overlay') || document.body;
      container.appendChild(el);
    }
    this.backdrop = el;
    this.canvas = el.querySelector('#bco-canvas');
    if (this.canvas) {
      this.pixelStage = new PixelStageCanvas(this.canvas, 320, 190);
    }

    const handlePoint = (clientX, clientY) => {
      if (!this.isOpen || !this.pixelStage || !this._state) return;
      const pt = this.pixelStage.clientToLogical(clientX, clientY);
      this._slashTrail.push({ x: pt.x, y: pt.y, life: 0.22 });
      if (this._slashTrail.length > 10) this._slashTrail.shift();
      this._handleInput(pt.x, pt.y);
    };

    if (this.canvas) {
      let dragging = false;
      this.canvas.addEventListener('mousedown', (e) => {
        e.preventDefault();
        dragging = true;
        handlePoint(e.clientX, e.clientY);
      });
      this.canvas.addEventListener('mousemove', (e) => {
        if (dragging) handlePoint(e.clientX, e.clientY);
      });
      window.addEventListener('mouseup', () => { dragging = false; });
      this.canvas.addEventListener('touchstart', (e) => {
        e.preventDefault();
        for (let i = 0; i < e.changedTouches.length; i++) {
          handlePoint(e.changedTouches[i].clientX, e.changedTouches[i].clientY);
        }
      }, { passive: false });
      this.canvas.addEventListener('touchmove', (e) => {
        e.preventDefault();
        for (let i = 0; i < e.changedTouches.length; i++) {
          handlePoint(e.changedTouches[i].clientX, e.changedTouches[i].clientY);
        }
      }, { passive: false });
    }

    window.addEventListener('keydown', (e) => {
      if (!this.isOpen || !this._state) return;
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        this._handleKeyStrike();
      }
    });
  }

  /**
   * Inicia la secuencia QTE en 3 actos.
   * @param {{ bossName: string, accent?: string, audioManager?: Object, qteEngine?: Object, isMobile?: boolean, onFinish: (result: { hits: number, missed: number, grade: string }) => void }} opts
   */
  start({ bossName = 'Guardián', accent = '#E06D3B', audioManager = null, qteEngine = null, isMobile = false, onFinish }) {
    if (!this.backdrop) this._ensureDOM();
    this._audioManager = audioManager;
    this._qteEngine = qteEngine;
    this._onFinish = typeof onFinish === 'function' ? onFinish : null;
    this._particles.clear();
    this._slashTrail.length = 0;

    this.backdrop.style.setProperty('--bco-accent', accent);
    this.backdrop.querySelector('#bco-boss-name').textContent = String(bossName).toUpperCase();

    this._state = {
      act: 1, // 1 = Debris Slash, 2 = Core Seal Burst, 3 = Final Precision Strike
      elapsed: 0,
      maxDuration: 10.5,
      actTimer: 0,
      spawnTimer: 0.15,
      act1Hits: 0,
      act1Goal: 4,
      hits: 0,
      missed: 0,
      accent,
      isMobile,
      debris: [],
      seals: [],
      finalRingP: 0,
      finalGrade: null,
      flash: 0
    };

    this._syncActLabels();
    this.isOpen = true;
    this.backdrop.classList.remove('hidden');

    if (this.pixelStage) {
      this.pixelStage.start((ctx, dt, w, h) => this._tick(ctx, dt, w, h));
    }
  }

  /** @private */
  _syncActLabels() {
    const st = this._state;
    if (!st || !this.backdrop) return;
    const eb = this.backdrop.querySelector('#bco-eyebrow');
    const pr = this.backdrop.querySelector('#bco-prompt');
    if (st.act === 1) {
      if (eb) eb.textContent = 'CLÍMAX DE GUARDIÁN · ACTO I / III';
      if (pr) pr.textContent = st.isMobile ? '¡DESLIZA O TOCA LOS ESCOMBROS AL VUELO!' : '¡CORTA LOS ESCOMBROS CON EL RATÓN O [ESPACIO]!';
    } else if (st.act === 2) {
      if (eb) eb.textContent = 'CLÍMAX DE GUARDIÁN · ACTO II / III';
      if (pr) pr.textContent = '¡DESTRUYE LOS 3 SELLOS EXPUESTOS DEL GUARDIÁN!';
    } else {
      if (eb) eb.textContent = 'CLÍMAX DE GUARDIÁN · ACTO III / III';
      if (pr) pr.textContent = st.isMobile ? '¡TOCA EL NÚCLEO CUANDO EL ANILLO DORADO CONVERJA!' : '¡PULSA [ESPACIO] O CLIC AL CONVERGER EL ANILLO DORADO!';
    }
  }

  /** @private */
  _advanceToAct2() {
    const st = this._state;
    if (!st || st.act >= 2) return;
    st.act = 2;
    st.actTimer = 0;
    st.debris.length = 0;
    st.seals = [
      { x: 96, y: 84, alive: true },
      { x: 160, y: 62, alive: true },
      { x: 224, y: 84, alive: true }
    ];
    this._syncActLabels();
  }

  /** @private */
  _advanceToAct3() {
    const st = this._state;
    if (!st || st.act >= 3) return;
    st.act = 3;
    st.actTimer = 0;
    st.finalRingP = 0;
    this._syncActLabels();
  }

  /** @private */
  _handleKeyStrike() {
    const st = this._state;
    if (!st) return;
    if (st.act === 1 && st.debris.length > 0) {
      const closest = st.debris.reduce((a, b) => (a.z < b.z ? a : b));
      this._destroyDebris(closest);
    } else if (st.act === 2) {
      const s = st.seals.find((x) => x.alive);
      if (s) this._destroySeal(s);
    } else if (st.act === 3) {
      this._resolveFinalStrike();
    }
  }

  /** @private */
  _handleInput(px, py) {
    const st = this._state;
    if (!st) return;
    if (st.act === 1) {
      for (let i = st.debris.length - 1; i >= 0; i--) {
        const d = st.debris[i];
        if (!d.alive) continue;
        const pos = this._projectDebris(d);
        if (Math.hypot(px - pos.x, py - pos.y) <= pos.r + 14) {
          this._destroyDebris(d);
          return;
        }
      }
    } else if (st.act === 2) {
      for (let i = 0; i < st.seals.length; i++) {
        const s = st.seals[i];
        if (s.alive && Math.hypot(px - s.x, py - s.y) <= 24) {
          this._destroySeal(s);
          return;
        }
      }
    } else if (st.act === 3) {
      this._resolveFinalStrike();
    }
  }

  /** @private */
  _destroyDebris(d) {
    const st = this._state;
    if (!d || !d.alive) return;
    d.alive = false;
    st.hits++;
    st.act1Hits++;
    st.flash = 0.45;
    const pos = this._projectDebris(d);
    this.pixelStage.triggerShake(2.2, 0.14);
    if (this._audioManager?.playParry) this._audioManager.playParry();
    for (let k = 0; k < 12; k++) {
      const a = (Math.PI * 2 * k) / 12;
      this._particles.spawn(pos.x, pos.y, 6, Math.cos(a) * 85, Math.sin(a) * 65, 70, 0.55, 0, k % 2, 0, 2, POOL_STATE.BALLISTIC);
    }
    if (st.act1Hits >= st.act1Goal) this._advanceToAct2();
  }

  /** @private */
  _destroySeal(s) {
    const st = this._state;
    if (!s || !s.alive) return;
    s.alive = false;
    st.hits++;
    st.flash = 0.6;
    this.pixelStage.triggerShake(2.8, 0.18);
    if (this._audioManager?.playExplosion) this._audioManager.playExplosion();
    for (let k = 0; k < 16; k++) {
      const a = (Math.PI * 2 * k) / 16;
      this._particles.spawn(s.x, s.y, 10, Math.cos(a) * 95, Math.sin(a) * 70, 90, 0.65, 0, k % 2, 0, 3, POOL_STATE.BALLISTIC);
    }
    if (st.seals.every((x) => !x.alive)) this._advanceToAct3();
  }

  /** @private */
  _resolveFinalStrike() {
    const st = this._state;
    if (!st || st.finalGrade) return;
    const err = Math.abs(st.finalRingP - 0.72);
    const win = this._qteEngine ? this._qteEngine.getEffectiveWindow(0.16) : 0.16;
    if (err <= win * 0.65) {
      st.hits += 3;
      st.finalGrade = 'gold';
    } else if (err <= win * 1.25) {
      st.hits += 2;
      st.finalGrade = 'silver';
    } else {
      st.missed++;
      st.finalGrade = 'bronze';
    }
    st.flash = 1.0;
    this.pixelStage.triggerShake(4.0, 0.25);
    if (this._audioManager?.playCoreAwakening) this._audioManager.playCoreAwakening('Fuego');
    for (let k = 0; k < 28; k++) {
      const a = (Math.PI * 2 * k) / 28;
      this._particles.spawn(160, 96, 10, Math.cos(a) * 120, Math.sin(a) * 85, 110, 0.85, 0, k % 2, 0, 3, POOL_STATE.BALLISTIC);
    }
    setTimeout(() => this._complete(), 420);
  }

  /** @private */
  _projectDebris(d) {
    const scale = 1 / Math.max(0.18, d.z);
    return {
      x: 160 + d.nx * 74 * scale,
      y: 96 + d.ny * 44 * scale,
      r: Math.min(24, Math.max(7, Math.round(9 * scale * 0.65)))
    };
  }

  /** @private */
  _tick(ctx, dt, w, h) {
    const st = this._state;
    if (!st) return;
    st.elapsed += dt;
    st.actTimer += dt;
    if (st.flash > 0) st.flash = Math.max(0, st.flash - dt * 3.5);
    this._particles.stepBallistics(dt, { gravity: 320, airDrag: 1.5, restitution: 0.4, expireOnMaxAge: true });
    for (let i = this._slashTrail.length - 1; i >= 0; i--) {
      this._slashTrail[i].life -= dt;
      if (this._slashTrail[i].life <= 0) this._slashTrail.splice(i, 1);
    }

    if (st.act === 1) {
      st.spawnTimer -= dt;
      if (st.spawnTimer <= 0 && st.debris.length < 4) {
        st.spawnTimer = 0.62;
        const a = Math.random() * Math.PI * 2;
        st.debris.push({ nx: Math.cos(a) * 0.55, ny: Math.sin(a) * 0.5, z: 1.0, speed: 0.44, alive: true });
      }
      for (let i = st.debris.length - 1; i >= 0; i--) {
        const d = st.debris[i];
        if (!d.alive) { st.debris.splice(i, 1); continue; }
        d.z -= d.speed * dt;
        if (d.z <= 0.14) {
          d.alive = false;
          st.missed++;
          this.pixelStage.triggerShake(2.6, 0.16);
        }
      }
      if (st.actTimer >= 4.2) this._advanceToAct2();
    } else if (st.act === 2) {
      if (st.actTimer >= 3.6) this._advanceToAct3();
    } else if (st.act === 3 && !st.finalGrade) {
      st.finalRingP += dt * (this._qteEngine?.assistEnabled ? 0.52 : 0.72);
      if (st.finalRingP >= 1.05) {
        st.missed++;
        st.finalGrade = 'bronze';
        this._complete();
        return;
      }
    }

    const hitsEl = this.backdrop?.querySelector('#bco-hits-val');
    const timeEl = this.backdrop?.querySelector('#bco-time-val');
    if (hitsEl) hitsEl.textContent = String(st.hits);
    if (timeEl) timeEl.textContent = `${Math.max(0, st.maxDuration - st.elapsed).toFixed(1)}s`;
    if (st.elapsed >= st.maxDuration && !st.finalGrade) {
      this._complete();
      return;
    }

    // --- Render Pixel-Art 320x190 ---
    ctx.fillStyle = '#0B101A';
    ctx.fillRect(0, 0, w, h);
    // Líneas de velocidad radiales hacia el horizonte
    ctx.strokeStyle = '#192330';
    ctx.lineWidth = 1;
    for (let k = 0; k < 12; k++) {
      const a = (Math.PI * 2 * k) / 12 + st.elapsed * 0.35;
      ctx.beginPath();
      ctx.moveTo(160 + Math.cos(a) * 18, 96 + Math.sin(a) * 12);
      ctx.lineTo(160 + Math.cos(a) * 180, 96 + Math.sin(a) * 120);
      ctx.stroke();
    }

    // Silueta pixel-art del Guardián en el fondo
    const gBob = Math.round(Math.sin(st.elapsed * 4) * 3);
    ctx.fillStyle = '#141D2B';
    ctx.fillRect(112, 46 + gBob, 96, 98);
    ctx.fillStyle = '#223041';
    ctx.fillRect(122, 54 + gBob, 76, 82);
    // Ojos y núcleo del Guardián
    ctx.fillStyle = st.accent;
    ctx.fillRect(138, 72 + gBob, 12, 6);
    ctx.fillRect(170, 72 + gBob, 12, 6);
    ctx.fillRect(150, 92 + gBob, 20, 20);
    ctx.fillStyle = '#FFF7E0';
    ctx.fillRect(155, 97 + gBob, 10, 10);

    // Acto I: Escombros rocosos pixel-art volando hacia cámara
    for (let i = 0; i < st.debris.length; i++) {
      const d = st.debris[i];
      if (!d.alive) continue;
      const p = this._projectDebris(d);
      const rx = Math.round(p.x - p.r);
      const ry = Math.round(p.y - p.r);
      const sz = p.r * 2;
      ctx.fillStyle = '#0D131C';
      ctx.fillRect(rx - 2, ry - 2, sz + 4, sz + 4);
      ctx.fillStyle = '#475569';
      ctx.fillRect(rx, ry, sz, sz);
      ctx.fillStyle = '#64748B';
      ctx.fillRect(rx + 2, ry + 2, Math.max(2, sz - 6), Math.max(2, Math.floor(sz * 0.4)));
      ctx.fillStyle = st.accent;
      ctx.fillRect(Math.round(p.x - 2), Math.round(p.y - 2), 4, 4);
    }

    // Acto II: 3 Sellos del Guardián
    for (let i = 0; i < st.seals.length; i++) {
      const s = st.seals[i];
      if (!s.alive) continue;
      const pulse = Math.round(Math.sin(st.elapsed * 10 + i) * 2);
      ctx.fillStyle = '#0D131C';
      ctx.fillRect(s.x - 14 - pulse, s.y - 14 - pulse, 28 + pulse * 2, 28 + pulse * 2);
      ctx.fillStyle = '#D4A349';
      ctx.fillRect(s.x - 11, s.y - 11, 22, 22);
      ctx.fillStyle = st.accent;
      ctx.fillRect(s.x - 7, s.y - 7, 14, 14);
      ctx.fillStyle = '#FFF7E0';
      ctx.fillRect(s.x - 3, s.y - 3, 6, 6);
    }

    // Acto III: Anillo convergente de latón sobre el núcleo
    if (st.act === 3 && !st.finalGrade) {
      const targetR = Math.round(56 * (1 - 0.72) + 12);
      const curR = Math.max(6, Math.round(56 * (1 - st.finalRingP) + 12));
      const inSweet = Math.abs(st.finalRingP - 0.72) <= 0.16;
      ctx.strokeStyle = inSweet ? '#FFF7E0' : '#D4A349';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(160, 100, targetR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = inSweet ? '#34D399' : '#E6ECF2';
      ctx.beginPath();
      ctx.arc(160, 100, curR, 0, Math.PI * 2);
      ctx.stroke();
      drawPixelText(ctx, '¡GOLPE FINAL!', 160, 166, inSweet ? '#FFF7E0' : '#D4A349', 1, '#0D131C', 'center');
    }

    // Estela de corte de espada del jugador
    if (this._slashTrail.length >= 2) {
      ctx.strokeStyle = '#FFF7E0';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(Math.round(this._slashTrail[0].x), Math.round(this._slashTrail[0].y));
      for (let i = 1; i < this._slashTrail.length; i++) {
        ctx.lineTo(Math.round(this._slashTrail[i].x), Math.round(this._slashTrail[i].y));
      }
      ctx.stroke();
    }

    // Partículas SoA
    const pt = this._particles;
    for (let i = 0; i < pt.count; i++) {
      ctx.fillStyle = pt.kind[i] === 0 ? '#FFF7E0' : st.accent;
      ctx.fillRect(Math.round(pt.x[i]), Math.round(pt.y[i] - pt.z[i] * 0.35), 2, 2);
    }

    if (st.flash > 0.1) {
      ctx.globalAlpha = st.flash * 0.35;
      ctx.fillStyle = '#FFF7E0';
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = 1;
    }
  }

  /** @private */
  _complete() {
    if (!this.isOpen) return;
    const st = this._state || { hits: 0, missed: 0, finalGrade: 'bronze' };
    const grade = st.finalGrade || (st.hits >= 7 ? 'gold' : st.hits >= 4 ? 'silver' : 'bronze');
    const result = { hits: st.hits, missed: st.missed, grade };
    this.isOpen = false;
    if (this.pixelStage) this.pixelStage.stop();
    if (this.backdrop) this.backdrop.classList.add('hidden');
    this._state = null;
    const cb = this._onFinish;
    this._onFinish = null;
    if (cb) cb(result);
  }
}
