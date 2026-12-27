/**
 * @module BossClimaxOverlay
 * @description Secuencia interactiva de clímax en Primera Persona (estilo *Point-and-Click* / Táctil)
 * al cambiar de fase un Guardián Regional: caída vertiginosa hacia el abismo/arena donde el jugador
 * debe hacer clic o tocar rocas, orbes y puntos débiles que se aproximan hacia la pantalla
 * para asestar un impacto devastador al Jefe.
 * @author Be a Legend Team
 * @version 1.0.0
 */

export class BossClimaxOverlay {
  constructor() {
    this.backdrop = null;
    this.canvas = null;
    this.ctx = null;
    this.isOpen = false;
    this._rafId = null;
    this._onFinish = null;
    this._audioManager = null;
    this._state = null;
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
        <canvas id="bco-canvas" class="bco-canvas"></canvas>
        <div class="bco-hud-top">
          <div class="bco-title-wrap">
            <span id="bco-eyebrow" class="bco-eyebrow">CLÍMAX EN PRIMERA PERSONA</span>
            <strong id="bco-boss-name" class="bco-boss-name">GUARDIÁN REGIONAL</strong>
          </div>
          <div class="bco-meters">
            <div class="bco-pill"><span>GOLPES</span><strong id="bco-hits-val">0</strong></div>
            <div class="bco-pill"><span>TIEMPO</span><strong id="bco-time-val">9.0s</strong></div>
          </div>
        </div>
        <div id="bco-prompt" class="bco-prompt">¡TOCA O HAZ CLIC SOBRE LOS OBJETIVOS PARA ROMPER EL SELLO DEL JEFE!</div>
      `;
      const container = document.getElementById('ui-overlay') || document.body;
      container.appendChild(el);
    }
    this.backdrop = el;
    this.canvas = el.querySelector('#bco-canvas');
    this.ctx = this.canvas ? this.canvas.getContext('2d') : null;

    const handlePointer = (clientX, clientY) => {
      if (!this.isOpen || !this.canvas || !this._state) return;
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const x = ((clientX - rect.left) / rect.width) * this.canvas.width;
      const y = ((clientY - rect.top) / rect.height) * this.canvas.height;
      this._hitTest(x, y);
    };

    if (this.canvas) {
      this.canvas.addEventListener('mousedown', (e) => {
        e.preventDefault();
        handlePointer(e.clientX, e.clientY);
      });
      this.canvas.addEventListener('touchstart', (e) => {
        e.preventDefault();
        for (let i = 0; i < e.changedTouches.length; i++) {
          handlePointer(e.changedTouches[i].clientX, e.changedTouches[i].clientY);
        }
      }, { passive: false });
    }
  }

  /**
   * Lanza la secuencia de primera persona durante la transición de Fase II de un jefe.
   * @param {{ bossName: string, accent?: string, audioManager?: Object, isMobile?: boolean, onFinish: (result: { hits: number, missed: number }) => void }} opts
   */
  start({ bossName = 'Guardián', accent = '#FB923C', audioManager = null, isMobile = false, onFinish }) {
    if (!this.backdrop) this._ensureDOM();
    this._audioManager = audioManager;
    this._onFinish = typeof onFinish === 'function' ? onFinish : null;

    if (this.canvas) {
      this.canvas.width = Math.max(640, Math.min(1280, window.innerWidth || 960));
      this.canvas.height = Math.max(360, Math.min(720, window.innerHeight || 540));
    }

    this.backdrop.style.setProperty('--bco-accent', accent);
    this.backdrop.querySelector('#bco-boss-name').textContent = String(bossName).toUpperCase();
    this.backdrop.querySelector('#bco-prompt').textContent = isMobile
      ? '¡TOCA LOS ESCOMBROS Y NÚCLEOS ANTES DE QUE IMPACTEN!'
      : '¡HAZ CLIC EN LOS ESCOMBROS Y NÚCLEOS ANTES DE QUE IMPACTEN!';

    this._state = {
      duration: 8.5,
      elapsed: 0,
      spawnTimer: 0.25,
      hits: 0,
      missed: 0,
      accent,
      targets: [],
      sparks: [],
      shake: 0,
      lastTs: performance.now()
    };

    this.isOpen = true;
    this.backdrop.classList.remove('hidden');
    if (this._rafId) cancelAnimationFrame(this._rafId);
    this._rafId = requestAnimationFrame((t) => this._loop(t));
  }

  /** @private */
  _spawnTarget() {
    const st = this._state;
    if (!st || !this.canvas) return;
    const isCore = st.targets.length % 3 === 2;
    const angle = Math.random() * Math.PI * 2;
    const spread = 0.28 + Math.random() * 0.55;
    st.targets.push({
      nx: Math.cos(angle) * spread,
      ny: Math.sin(angle) * spread,
      z: 1.0, // 1.0 = lejos en el horizonte, 0.05 = encima de la cámara
      speed: isCore ? 0.52 : 0.44,
      kind: isCore ? 'core' : 'rock',
      alive: true
    });
  }

  /** @private */
  _hitTest(px, py) {
    const st = this._state;
    if (!st || !this.canvas) return;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const cx = w * 0.5;
    const cy = h * 0.5;

    for (let i = st.targets.length - 1; i >= 0; i--) {
      const t = st.targets[i];
      if (!t.alive) continue;
      const scale = 1 / Math.max(0.14, t.z);
      const sx = cx + t.nx * (w * 0.28) * scale;
      const sy = cy + t.ny * (h * 0.28) * scale;
      const radius = (t.kind === 'core' ? 28 : 34) * Math.min(2.6, scale * 0.65);

      if (Math.hypot(px - sx, py - sy) <= radius + 16) {
        t.alive = false;
        st.hits++;
        st.shake = 0.22;
        if (this._audioManager?.playParry) this._audioManager.playParry();
        for (let k = 0; k < 10; k++) {
          const ang = (Math.PI * 2 * k) / 10;
          st.sparks.push({
            x: sx,
            y: sy,
            vx: Math.cos(ang) * (140 + Math.random() * 140),
            vy: Math.sin(ang) * (140 + Math.random() * 140),
            life: 0.36,
            color: t.kind === 'core' ? '#FEF08A' : st.accent
          });
        }
        return;
      }
    }
  }

  /** @private */
  _loop(now) {
    if (!this.isOpen || !this._state || !this.canvas || !this.ctx) return;
    const st = this._state;
    const dt = Math.min(0.05, Math.max(0.001, (now - st.lastTs) / 1000));
    st.lastTs = now;
    st.elapsed += dt;
    st.shake = Math.max(0, st.shake - dt);

    st.spawnTimer -= dt;
    if (st.spawnTimer <= 0 && st.elapsed < st.duration - 1.0) {
      this._spawnTarget();
      st.spawnTimer = 0.62;
    }

    for (let i = st.targets.length - 1; i >= 0; i--) {
      const t = st.targets[i];
      if (!t.alive) {
        st.targets.splice(i, 1);
        continue;
      }
      t.z -= t.speed * dt;
      if (t.z <= 0.12) {
        t.alive = false;
        st.missed++;
        st.shake = 0.32;
        if (this._audioManager?.playHitImpact) this._audioManager.playHitImpact('shield_bounce');
        st.targets.splice(i, 1);
      }
    }

    for (let i = st.sparks.length - 1; i >= 0; i--) {
      const sp = st.sparks[i];
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.life -= dt;
      if (sp.life <= 0) st.sparks.splice(i, 1);
    }

    const hitsEl = this.backdrop.querySelector('#bco-hits-val');
    const timeEl = this.backdrop.querySelector('#bco-time-val');
    if (hitsEl) hitsEl.textContent = String(st.hits);
    if (timeEl) timeEl.textContent = `${Math.max(0, st.duration - st.elapsed).toFixed(1)}s`;

    this._render();

    if (st.elapsed >= st.duration) {
      this._finish();
      return;
    }
    this._rafId = requestAnimationFrame((t) => this._loop(t));
  }

  /** @private */
  _render() {
    const st = this._state;
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const sxOff = st.shake > 0 ? (Math.random() - 0.5) * 14 : 0;
    const syOff = st.shake > 0 ? (Math.random() - 0.5) * 14 : 0;

    ctx.save();
    ctx.translate(sxOff, syOff);
    ctx.fillStyle = '#0D131C';
    ctx.fillRect(-20, -20, w + 40, h + 40);

    const cx = w * 0.5;
    const cy = h * 0.5;

    // Anillos de túnel de caída libre en perspectiva primera persona
    for (let r = 0; r < 7; r++) {
      const phase = ((st.elapsed * 1.6 + r / 7) % 1);
      const rad = phase * Math.max(w, h) * 0.72;
      ctx.strokeStyle = r % 2 === 0 ? 'rgba(148, 163, 184, 0.22)' : st.accent;
      ctx.globalAlpha = (1 - phase) * 0.42;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Líneas radiales de velocidad
    ctx.globalAlpha = 0.26;
    ctx.strokeStyle = '#E6ECF2';
    ctx.lineWidth = 1.5;
    for (let a = 0; a < 16; a++) {
      const ang = (Math.PI * 2 * a) / 16 + st.elapsed * 0.2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * 48, cy + Math.sin(ang) * 48);
      ctx.lineTo(cx + Math.cos(ang) * w * 0.68, cy + Math.sin(ang) * h * 0.68);
      ctx.stroke();
    }

    // Silueta central del Guardián al fondo del abismo
    ctx.globalAlpha = 0.78;
    ctx.fillStyle = '#192330';
    ctx.strokeStyle = st.accent;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 58);
    ctx.lineTo(cx + 46, cy);
    ctx.lineTo(cx, cy + 58);
    ctx.lineTo(cx - 46, cy);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Objetivos interactivos ordenados de lejano a cercano
    ctx.globalAlpha = 1;
    const sorted = [...st.targets].sort((a, b) => b.z - a.z);
    for (const t of sorted) {
      const scale = 1 / Math.max(0.14, t.z);
      const tx = cx + t.nx * (w * 0.28) * scale;
      const ty = cy + t.ny * (h * 0.28) * scale;
      const rad = (t.kind === 'core' ? 24 : 30) * Math.min(2.6, scale * 0.65);

      ctx.fillStyle = t.kind === 'core' ? '#FEF08A' : '#223041';
      ctx.strokeStyle = t.kind === 'core' ? st.accent : '#E06D3B';
      ctx.lineWidth = 3;
      ctx.beginPath();
      if (t.kind === 'core') {
        ctx.arc(tx, ty, rad, 0, Math.PI * 2);
      } else {
        ctx.moveTo(tx - rad, ty - rad * 0.4);
        ctx.lineTo(tx + rad * 0.2, ty - rad);
        ctx.lineTo(tx + rad, ty + rad * 0.3);
        ctx.lineTo(tx - rad * 0.3, ty + rad);
        ctx.closePath();
      }
      ctx.fill();
      ctx.stroke();

      // Retícula de mira pulsante
      ctx.strokeStyle = '#FEF08A';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(tx, ty, rad + 6 + Math.sin(st.elapsed * 12) * 3, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Chispas de impacto
    for (const sp of st.sparks) {
      ctx.globalAlpha = Math.max(0, sp.life / 0.36);
      ctx.fillStyle = sp.color;
      ctx.fillRect(sp.x - 3, sp.y - 3, 6, 6);
    }

    ctx.restore();
  }

  /** @private */
  _finish() {
    if (!this.isOpen) return;
    const result = { hits: this._state?.hits || 0, missed: this._state?.missed || 0 };
    this.isOpen = false;
    if (this._rafId) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
    this._state = null;
    if (this.backdrop) this.backdrop.classList.add('hidden');
    const cb = this._onFinish;
    this._onFinish = null;
    if (cb) cb(result);
  }
}
