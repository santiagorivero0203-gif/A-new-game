/**
 * @module CaveMinigameOverlay
 * @description 4 minijuegos / QuickTime Events (QTE) interactivos a pantalla completa, uno por cada
 * mazmorra subterránea (`cave_ember_grotto`, `cave_mycelium_hollow`, `cave_basalt_vault`, `cave_astral_sanctum`).
 * Sustituyen la interacción plana por mecánicas visuales temáticas en tiempo real compatibles con ratón y táctil.
 * @author Be a Legend Team
 * @version 1.0.0
 */

const CAVE_CONFIGS = {
  cave_ember_grotto: {
    mode: 'ember_forge',
    eyebrow: 'MAZMORRA DE BRASAS · QTE DE TEMPLE',
    title: 'EL YUNQUE DE LAS BRASAS',
    accent: '#FB923C',
    instruction: 'Pulsa GOLPEAR o toca el yunque cuando la chispa cruce el centro dorado (4 sellos).'
  },
  cave_mycelium_hollow: {
    mode: 'spore_purge',
    eyebrow: 'MAZMORRA MICELAR · PURGA BOTÁNICA',
    title: 'CORAZÓN DE ESPORAS',
    accent: '#34D399',
    instruction: 'Toca o haz clic sobre los 6 nódulos bioluminiscentes antes de que se disipen.'
  },
  cave_basalt_vault: {
    mode: 'basalt_fracture',
    eyebrow: 'BÓVEDA DE BASALTO · FRACTURA SÍSMICA',
    title: 'MONOLITO DE OBSIDIANA',
    accent: '#38BDF8',
    instruction: 'Golpea rápidamente las juntas brillantes del monolito para partir el sello en 3 fases.'
  },
  cave_astral_sanctum: {
    mode: 'astral_align',
    eyebrow: 'OBSERVATORIO ASTRAL · ALINEACIÓN DE ÓRBITA',
    title: 'ASTROLABIO DEL ECLIPSE',
    accent: '#C084FC',
    instruction: 'Toca FIJAR ANILLO cuando cada estrella orbital entre en el portal superior.'
  }
};

export class CaveMinigameOverlay {
  constructor() {
    this.backdrop = null;
    this.stageEl = null;
    this.isOpen = false;
    this._rafId = null;
    this._onComplete = null;
    this._audioManager = null;
    this._state = null;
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
        <div class="cmg-card">
          <div class="cmg-header">
            <div>
              <div id="cmg-eyebrow" class="cmg-eyebrow">PRUEBA DE MAZMORRA</div>
              <h2 id="cmg-title" class="cmg-title">SELLO ANTIGUO</h2>
            </div>
            <button type="button" id="cmg-abort-btn" class="cmg-abort-btn" aria-label="Retirarse">SALIR</button>
          </div>
          <p id="cmg-instruction" class="cmg-instruction"></p>
          <div id="cmg-progress-row" class="cmg-progress-row"></div>
          <div id="cmg-stage" class="cmg-stage"></div>
          <div id="cmg-status" class="cmg-status">Prepárate...</div>
        </div>
      `;
      const container = document.getElementById('ui-overlay') || document.body;
      container.appendChild(el);
    }
    this.backdrop = el;
    this.stageEl = el.querySelector('#cmg-stage');
    el.querySelector('#cmg-abort-btn')?.addEventListener('click', () => this.close(false));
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
   * Inicia el minijuego específico de la cueva actual.
   * @param {{ caveId: string, audioManager?: Object, isMobile?: boolean, onComplete: (success: boolean) => void }} opts
   */
  start({ caveId, audioManager = null, isMobile = false, onComplete }) {
    if (!this.backdrop) this._ensureDOM();
    const cfg = CAVE_CONFIGS[caveId] || CAVE_CONFIGS.cave_ember_grotto;
    this._audioManager = audioManager;
    this._onComplete = typeof onComplete === 'function' ? onComplete : null;
    this.backdrop.style.setProperty('--cmg-accent', cfg.accent);

    this.backdrop.querySelector('#cmg-eyebrow').textContent = cfg.eyebrow;
    this.backdrop.querySelector('#cmg-title').textContent = cfg.title;
    this.backdrop.querySelector('#cmg-instruction').textContent = cfg.instruction;
    this.backdrop.querySelector('#cmg-status').textContent = isMobile
      ? 'Toca en el momento justo'
      : 'Haz clic o pulsa [Espacio] en el momento justo';

    this.isOpen = true;
    this.backdrop.classList.remove('hidden');
    if (this._rafId) cancelAnimationFrame(this._rafId);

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
  _finish(success) {
    if (this._rafId) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
    const statusEl = this.backdrop?.querySelector('#cmg-status');
    if (statusEl) {
      statusEl.textContent = success ? '¡SELLO PURIFICADO!' : 'Intento interrumpido';
    }
    setTimeout(() => {
      this.close(success);
    }, success ? 650 : 120);
  }

  /** Minijuego 1: Cueva de Brasas — Temple rítmico sobre el yunque */
  _initEmberForge() {
    const total = 4;
    let hits = 0;
    let pos = 0.1;
    let dir = 1;
    let lastTs = performance.now();
    this._renderProgressDots(0, total);

    this.stageEl.innerHTML = `
      <div class="cmg-forge-anvil">
        <div class="cmg-forge-rune" id="cmg-forge-rune">SELLO ${hits + 1} / ${total}</div>
        <div class="cmg-timing-track">
          <div class="cmg-timing-sweet"></div>
          <div class="cmg-timing-cursor" id="cmg-cursor"></div>
        </div>
        <button type="button" id="cmg-strike-btn" class="cmg-action-btn">GOLPEAR YUNQUE</button>
      </div>
    `;
    const cursorEl = this.stageEl.querySelector('#cmg-cursor');
    const runeEl = this.stageEl.querySelector('#cmg-forge-rune');
    const statusEl = this.backdrop.querySelector('#cmg-status');

    const strike = () => {
      if (!this.isOpen) return;
      if (pos >= 0.37 && pos <= 0.63) {
        hits++;
        this._renderProgressDots(hits, total);
        if (this._audioManager?.playParry) this._audioManager.playParry();
        if (runeEl) runeEl.textContent = hits >= total ? '¡HOJA TEMPLADA!' : `SELLO ${hits + 1} / ${total}`;
        if (statusEl) statusEl.textContent = '¡Golpe perfecto en la zona de temple!';
        if (hits >= total) {
          this._state.actionFn = null;
          this._finish(true);
        }
      } else {
        if (this._audioManager?.playHitImpact) this._audioManager.playHitImpact('shield_bounce');
        if (statusEl) statusEl.textContent = 'Demasiado pronto o tarde — espera al centro dorado';
      }
    };

    this._state = { actionFn: strike };
    this.stageEl.querySelector('#cmg-strike-btn')?.addEventListener('click', strike);

    const tick = (now) => {
      if (!this.isOpen) return;
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      const speed = 1.05 + hits * 0.24;
      pos += dir * speed * dt;
      if (pos >= 0.96) { pos = 0.96; dir = -1; }
      if (pos <= 0.04) { pos = 0.04; dir = 1; }
      if (cursorEl) cursorEl.style.left = `${(pos * 100).toFixed(1)}%`;
      this._rafId = requestAnimationFrame(tick);
    };
    this._rafId = requestAnimationFrame(tick);
  }

  /** Minijuego 2: Caverna Micelar — Purga de nódulos bioluminiscentes */
  _initSporePurge() {
    const total = 6;
    let purged = 0;
    this._renderProgressDots(0, total);
    this.stageEl.innerHTML = `<div class="cmg-arena-field" id="cmg-spore-field"></div>`;
    const field = this.stageEl.querySelector('#cmg-spore-field');
    const statusEl = this.backdrop.querySelector('#cmg-status');

    const spawnNode = () => {
      if (!this.isOpen || !field) return;
      field.innerHTML = '';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cmg-spore-node';
      btn.style.left = `${16 + Math.random() * 68}%`;
      btn.style.top = `${18 + Math.random() * 62}%`;
      btn.innerHTML = `<span>✦</span>`;
      const hitNode = (e) => {
        if (e) { e.preventDefault(); e.stopPropagation(); }
        purged++;
        this._renderProgressDots(purged, total);
        if (this._audioManager?.playHeal) this._audioManager.playHeal();
        if (statusEl) statusEl.textContent = `Esporas purificadas: ${purged} / ${total}`;
        if (purged >= total) {
          field.innerHTML = '';
          this._finish(true);
        } else {
          spawnNode();
        }
      };
      btn.addEventListener('click', hitNode);
      btn.addEventListener('touchend', hitNode, { passive: false });
      field.appendChild(btn);
    };

    this._state = { actionFn: null };
    spawnNode();
  }

  /** Minijuego 3: Bóveda de Basalto — Fractura sísmica de fallas del monolito */
  _initBasaltFracture() {
    const totalJoints = 5;
    let broken = 0;
    this._renderProgressDots(0, totalJoints);
    this.stageEl.innerHTML = `
      <div class="cmg-monolith-box">
        <div class="cmg-monolith-slab" id="cmg-slab">
          <div class="cmg-crack-line" id="cmg-crack"></div>
        </div>
      </div>
    `;
    const slab = this.stageEl.querySelector('#cmg-slab');
    const crack = this.stageEl.querySelector('#cmg-crack');
    const statusEl = this.backdrop.querySelector('#cmg-status');

    const spawnJoint = () => {
      if (!this.isOpen || !slab) return;
      slab.querySelectorAll('.cmg-joint-target').forEach((n) => n.remove());
      const jt = document.createElement('button');
      jt.type = 'button';
      jt.className = 'cmg-joint-target';
      jt.style.left = `${22 + Math.random() * 56}%`;
      jt.style.top = `${18 + Math.random() * 64}%`;
      jt.textContent = '◆';
      const hitJoint = (e) => {
        if (e) { e.preventDefault(); e.stopPropagation(); }
        broken++;
        this._renderProgressDots(broken, totalJoints);
        if (this._audioManager?.playExplosion) this._audioManager.playExplosion();
        if (crack) crack.style.opacity = String(broken / totalJoints);
        slab.classList.remove('is-shaking');
        void slab.offsetWidth;
        slab.classList.add('is-shaking');
        if (statusEl) statusEl.textContent = `Fisuras fracturadas: ${broken} / ${totalJoints}`;
        if (broken >= totalJoints) {
          jt.remove();
          this._finish(true);
        } else {
          spawnJoint();
        }
      };
      jt.addEventListener('click', hitJoint);
      jt.addEventListener('touchend', hitJoint, { passive: false });
      slab.appendChild(jt);
    };

    this._state = { actionFn: null };
    spawnJoint();
  }

  /** Minijuego 4: Gruta del Observatorio — Alineación orbital del Astrolabio */
  _initAstralAlign() {
    const total = 3;
    let locked = 0;
    let angle = 0;
    let lastTs = performance.now();
    this._renderProgressDots(0, total);

    this.stageEl.innerHTML = `
      <div class="cmg-astrolabe-wrap">
        <div class="cmg-astro-ring">
          <div class="cmg-astro-gate"></div>
          <div class="cmg-astro-orb" id="cmg-astro-orb">★</div>
        </div>
        <button type="button" id="cmg-align-btn" class="cmg-action-btn">FIJAR ÓRBITA (${locked + 1}/${total})</button>
      </div>
    `;
    const orbEl = this.stageEl.querySelector('#cmg-astro-orb');
    const btnEl = this.stageEl.querySelector('#cmg-align-btn');
    const statusEl = this.backdrop.querySelector('#cmg-status');

    const lockOrb = () => {
      if (!this.isOpen) return;
      // Portal superior alrededor de -90 deg (270 deg)
      const norm = ((angle % 360) + 360) % 360;
      const distTop = Math.min(Math.abs(norm - 270), 360 - Math.abs(norm - 270));
      if (distTop <= 36) {
        locked++;
        this._renderProgressDots(locked, total);
        if (this._audioManager?.playCoreAwakening) this._audioManager.playCoreAwakening('Éter');
        if (btnEl) btnEl.textContent = locked >= total ? 'ÓRBITA SELLADA' : `FIJAR ÓRBITA (${locked + 1}/${total})`;
        if (statusEl) statusEl.textContent = '¡Estrella alineada con el Cenit!';
        if (locked >= total) {
          this._state.actionFn = null;
          this._finish(true);
        }
      } else {
        if (this._audioManager?.playHitImpact) this._audioManager.playHitImpact('shield_bounce');
        if (statusEl) statusEl.textContent = 'Espera a que la estrella cruce el portal superior dorado';
      }
    };

    this._state = { actionFn: lockOrb };
    btnEl?.addEventListener('click', lockOrb);

    const tick = (now) => {
      if (!this.isOpen) return;
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      angle = (angle + (155 + locked * 55) * dt) % 360;
      const rad = (angle * Math.PI) / 180;
      const rx = 50 + Math.cos(rad) * 42;
      const ry = 50 + Math.sin(rad) * 42;
      if (orbEl) {
        orbEl.style.left = `${rx.toFixed(1)}%`;
        orbEl.style.top = `${ry.toFixed(1)}%`;
      }
      this._rafId = requestAnimationFrame(tick);
    };
    this._rafId = requestAnimationFrame(tick);
  }

  close(success = false) {
    if (!this.isOpen) return;
    this.isOpen = false;
    if (this._rafId) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
    this._state = null;
    if (this.backdrop) this.backdrop.classList.add('hidden');
    const cb = this._onComplete;
    this._onComplete = null;
    if (cb) cb(Boolean(success));
  }
}
