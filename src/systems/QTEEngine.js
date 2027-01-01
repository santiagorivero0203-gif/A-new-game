/**
 * @module QTEEngine
 * @description Motor unificado de Quick Time Events v2 para *Be a Legend*:
 * - **5 gramáticas físicas reutilizables**:
 *   1. `tap_rhythm`: pulso único (`gold ±95ms`, `silver ±180ms`, `bronze ±260ms`).
 *   2. `hold_charge_release`: carga sostenida `0.9–1.4s`, franja óptima `[0.72..0.86]`.
 *   3. `dynamic_balance`: banda móvil sostenida con inercia/gravedad durante `3.2–4.5s` (`±16%`, asistencia `±22%`).
 *   4. `directional_trace`: vector/trazo direccional por puntero/touch o WASD/flechas (`±28°`).
 *   5. `feint_cadence`: curva no lineal `easeInCubic` con pre-aviso acústico `220 ms` antes de la zona dulce.
 * - **Máquina de estados determinista**: `IDLE -> TELEGRAPH (0.28s) -> ACTIVE -> HITSTOP (0.075s) -> RESOLVE -> COOLDOWN`.
 * - **Combate Diegético en Vivo (`#main-canvas`)**: Choque de Hojas / Remate contra Élites y Jefes (máx. 1 cada 12s).
 * - **Accesibilidad obligatoria**: `assistEnabled` (`1.4×` ventanas, `-25%` velocidad en `dynamic_balance`),
 *   `prefers-reduced-motion`, y cero fallos punitivos fatales.
 * @author Be a Legend Team
 * @version 2.0.0
 */

const QTE_ASSIST_KEY = 'be_a_legend_qte_assist_v1';

export const QTE_MODES = Object.freeze([
  'tap_rhythm',
  'hold_charge_release',
  'dynamic_balance',
  'directional_trace',
  'feint_cadence'
]);

export const QTE_STATES = Object.freeze({
  IDLE: 'IDLE',
  TELEGRAPH: 'TELEGRAPH',
  ACTIVE: 'ACTIVE',
  HITSTOP: 'HITSTOP',
  RESOLVE: 'RESOLVE',
  COOLDOWN: 'COOLDOWN'
});

export class QTEEngine {
  constructor() {
    /** @type {boolean} Activa ventanas +40% más amplias para accesibilidad */
    this.assistEnabled = this._loadAssistSetting();
    /** @type {boolean} Respeta `prefers-reduced-motion: reduce` */
    this.reducedMotion = this._detectReducedMotion();
    /** @type {number} Cooldown mínimo entre QTEs de combate (12 s) */
    this.combatCooldown = 0;
    /** @type {Object|null} QTE diegético activo en el mundo */
    this.activeCombatQte = null;
    this._lastResolvedGrade = null;

    /** @type {string} Estado actual de la FSM interactiva de minijuegos/rituales */
    this.sessionState = QTE_STATES.IDLE;
    /** @type {Object|null} Sesión interactiva activa para stages/minijuegos */
    this.session = null;
  }

  /** @private */
  _loadAssistSetting() {
    try {
      if (typeof localStorage === 'undefined') return false;
      return localStorage.getItem(QTE_ASSIST_KEY) === '1';
    } catch (err) {
      console.warn('[QTEEngine] No se pudo leer preferencia QTE:', err?.message || err);
      return false;
    }
  }

  /** @private */
  _detectReducedMotion() {
    try {
      if (typeof window === 'undefined' || !window.matchMedia) return false;
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch (err) {
      console.warn('[QTEEngine] No se pudo detectar prefers-reduced-motion:', err?.message || err);
      return false;
    }
  }

  /**
   * Enlaza el nuevo motor determinista `QTEViewModel` para ejecutar los QTEs de combate
   * con anticipación de 1.0 s, ventana de 1.5 s, input buffering y reglas XAG v3.2.
   * @param {import('./QTEViewModel.js').QTEViewModel|null} viewModel
   */
  setViewModel(viewModel) {
    this._qteViewModel = viewModel || null;
  }

  /**
   * Activa o desactiva la Asistencia QTE (+40% tolerancia en todas las ventanas).
   * @param {boolean} enabled
   */
  setAssistEnabled(enabled) {
    this.assistEnabled = Boolean(enabled);
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(QTE_ASSIST_KEY, this.assistEnabled ? '1' : '0');
      }
    } catch (err) {
      console.warn('[QTEEngine] No se pudo guardar preferencia QTE:', err?.message || err);
    }
  }

  /**
   * Escala una ventana de tolerancia aplicando el bono de Asistencia QTE si está activo.
   * @param {number} baseHalfWidth
   * @returns {number}
   */
  getEffectiveWindow(baseHalfWidth) {
    return this.assistEnabled ? baseHalfWidth * 1.4 : baseHalfWidth;
  }

  /**
   * Retorna el multiplicador de velocidad de oscilación (25% más lento con asistencia).
   * @returns {number}
   */
  getBalanceSpeedMult() {
    return this.assistEnabled ? 0.75 : 1.0;
  }

  /**
   * Evalúa un acierto graduado por error absoluto `absError` respecto a la ventana objetivo.
   * Nunca produce resultado fatal: en el peor caso devuelve `'miss'` o `'bronze'`.
   * @param {number} absError
   * @param {number} perfectHalf
   * @param {number} goodHalf
   * @param {number} [okHalf=0]
   * @returns {'gold'|'silver'|'bronze'|'miss'}
   */
  evaluateTiming(absError, perfectHalf, goodHalf, okHalf = 0) {
    const mult = this.assistEnabled ? 1.4 : 1.0;
    if (absError <= perfectHalf * mult) return 'gold';
    if (absError <= goodHalf * mult) return 'silver';
    if (okHalf > 0 && absError <= okHalf * mult) return 'bronze';
    return 'miss';
  }

  /**
   * Evalúa un `tap_rhythm` en milisegundos con las tolerancias exactas de diseño.
   * @param {number} absErrorMs
   * @returns {'gold'|'silver'|'bronze'|'miss'}
   */
  evaluateTapMs(absErrorMs) {
    return this.evaluateTiming(Math.abs(absErrorMs), 95, 180, 260);
  }

  /**
   * Evalúa un `hold_charge_release` en progreso normalizado `[0..1]`.
   * Franja dulce base `[0.72..0.86]`, expandida automáticamente con `assistEnabled`.
   * @param {number} charge01
   * @returns {'gold'|'silver'|'bronze'}
   */
  evaluateHoldRelease(charge01) {
    const center = 0.79;
    const err = Math.abs(charge01 - center);
    const g = this.evaluateTiming(err, 0.07, 0.14, 0.24);
    return g === 'miss' ? 'bronze' : g;
  }

  /**
   * Evalúa un `directional_trace` comparando el ángulo del gesto con el vector esperado (grados).
   * Tolerancia base `±28°`.
   * @param {number} dx
   * @param {number} dy
   * @param {number} targetRad
   * @returns {'gold'|'silver'|'bronze'|'miss'}
   */
  evaluateDirectionalTrace(dx, dy, targetRad) {
    if (dx * dx + dy * dy < 64) return 'miss';
    const angle = Math.atan2(dy, dx);
    let diff = Math.abs(angle - targetRad);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    const diffDeg = (diff * 180) / Math.PI;
    return this.evaluateTiming(diffDeg, 18, 28, 42);
  }

  /**
   * Evalúa un `dynamic_balance` por porcentaje de tiempo dentro de banda estable `[0..1]`.
   * @param {number} ratioInBand
   * @returns {'gold'|'silver'|'bronze'}
   */
  evaluateBalanceRatio(ratioInBand) {
    if (ratioInBand >= (this.assistEnabled ? 0.62 : 0.72)) return 'gold';
    if (ratioInBand >= (this.assistEnabled ? 0.40 : 0.48)) return 'silver';
    return 'bronze';
  }

  /**
   * Inicia una sesión FSM de cualquiera de las 5 gramáticas físicas para minijuegos o rituales.
   * @param {{ mode: string, duration?: number, audioManager?: Object, onResolve?: (grade: string) => void }} cfg
   */
  startSession(cfg = {}) {
    const mode = QTE_MODES.includes(cfg.mode) ? cfg.mode : 'tap_rhythm';
    this.sessionState = QTE_STATES.TELEGRAPH;
    this.session = {
      mode,
      elapsed: 0,
      stateTimer: 0.28,
      duration: cfg.duration || (mode === 'dynamic_balance' ? 3.4 : mode === 'hold_charge_release' ? 1.15 : 1.0),
      telegraphPlayed: false,
      grade: 'bronze',
      audioManager: cfg.audioManager || null,
      onResolve: typeof cfg.onResolve === 'function' ? cfg.onResolve : null
    };
  }

  /**
   * Avanza la máquina de estados determinista de la sesión activa.
   * @param {number} dt
   * @returns {string} Estado actual
   */
  stepSession(dt) {
    const s = this.session;
    if (!s) return QTE_STATES.IDLE;
    s.stateTimer -= dt;
    if (this.sessionState === QTE_STATES.TELEGRAPH) {
      if (s.stateTimer <= 0) {
        this.sessionState = QTE_STATES.ACTIVE;
        s.elapsed = 0;
      }
    } else if (this.sessionState === QTE_STATES.ACTIVE) {
      s.elapsed += dt;
      if (s.mode === 'feint_cadence' && !s.telegraphPlayed && s.elapsed >= Math.max(0.1, s.duration * 0.62 - 0.22)) {
        s.telegraphPlayed = true;
        if (s.audioManager && typeof s.audioManager.playQteTelegraph === 'function') {
          s.audioManager.playQteTelegraph();
        }
      }
    } else if (this.sessionState === QTE_STATES.HITSTOP) {
      if (s.stateTimer <= 0) {
        this.sessionState = QTE_STATES.RESOLVE;
        s.stateTimer = 0.08;
        if (s.onResolve) s.onResolve(s.grade);
      }
    } else if (this.sessionState === QTE_STATES.RESOLVE) {
      if (s.stateTimer <= 0) {
        this.sessionState = QTE_STATES.COOLDOWN;
        s.stateTimer = 0.16;
      }
    } else if (this.sessionState === QTE_STATES.COOLDOWN) {
      if (s.stateTimer <= 0) {
        this.session = null;
        this.sessionState = QTE_STATES.IDLE;
      }
    }
    return this.sessionState;
  }

  /**
   * Resuelve la sesión activa con *HitStop* de 75 ms y sin fallos punitivos fatales.
   * @param {'gold'|'silver'|'bronze'|'miss'} grade
   */
  resolveSession(grade = 'bronze') {
    if (!this.session) return;
    this.session.grade = grade || 'bronze';
    this._lastResolvedGrade = this.session.grade;
    this.sessionState = QTE_STATES.HITSTOP;
    this.session.stateTimer = this.reducedMotion ? 0.02 : 0.075;
  }

  /**
   * Cancela limpiamente cualquier sesión interactiva en curso.
   */
  cancelSession() {
    this.session = null;
    this.sessionState = QTE_STATES.IDLE;
  }

  /**
   * Lanza un QTE diegético de combate directo en el mundo (Choque de Hojas o Remate de Ruptura)
   * solo contra Élites/Jefes y respetando el enfriamiento de 12 s.
   * @param {{ kind: 'stagger_finisher'|'blade_clash', target: Object, player: Object, onResolve: (grade: string) => void }} cfg
   * @returns {boolean}
   */
  tryStartCombatQte({ kind = 'stagger_finisher', target, player, onResolve }) {
    if (this.activeCombatQte || this.combatCooldown > 0 || !target || target.isDead || !player || player.isDead) {
      return false;
    }
    const isHighTier = Boolean(target.isBoss || target.isMiniBoss || (target.maxHealth && target.maxHealth >= 120));
    if (!isHighTier) return false;

    const duration = this.assistEnabled ? 0.78 : 0.58;
    if (this._qteViewModel) {
      this._qteViewModel.start({
        id: `combat_${kind}_${Date.now()}`,
        action: kind === 'blade_clash' ? 'parry' : 'attack',
        mode: 'tap',
        direction: '▲',
        worldTarget: target.pos ? { x: target.pos.x + (target.width || 0) * 0.5, y: target.pos.y } : null,
        failureConsequence: 'tactical_damage',
        onComplete: (outcome) => {
          this._lastResolvedGrade = outcome?.grade || 'miss';
          if (typeof onResolve === 'function') onResolve(this._lastResolvedGrade);
        }
      });
    }
    this.activeCombatQte = {
      kind,
      target,
      player,
      elapsed: 0,
      duration,
      sweetCenter: 0.68,
      viaViewModel: Boolean(this._qteViewModel),
      onResolve: typeof onResolve === 'function' ? onResolve : null
    };
    this.combatCooldown = 12.0;
    return true;
  }

  /**
   * Procesa el reloj real del QTE diegético de combate y escucha pulso de ataque/interacción.
   * @param {number} rawDt
   * @param {Object} context
   */
  update(rawDt, context) {
    if (this.combatCooldown > 0) {
      this.combatCooldown = Math.max(0, this.combatCooldown - rawDt);
    }

    const q = this.activeCombatQte;
    if (!q) return;

    if (!q.target || q.target.isDead || !q.player || q.player.isDead) {
      if (q.viaViewModel && this._qteViewModel) this._qteViewModel.skip();
      this._endCombatQte(context, 'miss');
      return;
    }

    if (context?.camera && typeof context.camera.setShakeSuppressed === 'function') {
      context.camera.setShakeSuppressed(true);
    }
    if (context?.engine && context.engine.hitStopTimer <= 0) {
      context.engine.setTimeScale(0.24);
    }
    if (context?.camera) {
      context.camera.targetZoomBoost = Math.max(context.camera.targetZoomBoost || 0, 0.16);
    }

    // FIX HITO 0: `_gameContext` expone `context.input` (no `context.inputManager`)
    const inp = context?.input || context?.inputManager;
    const triggered = Boolean(
      inp && (
        inp.isAttackPressed ||
        inp.isDashPressed ||
        inp.isKeyPressed?.('KeyJ') ||
        inp.isKeyPressed?.('KeyK') ||
        inp.isKeyPressed?.('KeyE') ||
        inp.isKeyPressed?.('Space')
      )
    );

    if (q.viaViewModel && this._qteViewModel) {
      const vmSnap = this._qteViewModel.getSnapshot();
      if (triggered && vmSnap.active && vmSnap.action) {
        this._qteViewModel.handleActionDown(vmSnap.action);
      }
      this._qteViewModel.step(rawDt);
      if (!this._qteViewModel.getSnapshot().active) {
        this._endCombatQte(context, this._lastResolvedGrade || 'bronze', true);
      }
      return;
    }

    q.elapsed += rawDt;

    if (triggered && q.elapsed >= 0.08) {
      const p = q.elapsed / q.duration;
      const err = Math.abs(p - q.sweetCenter);
      const grade = this.evaluateTiming(err, 0.11, 0.22, 0.30);
      this._endCombatQte(context, grade);
      return;
    }

    if (q.elapsed >= q.duration) {
      this._endCombatQte(context, 'miss');
    }
  }

  /** @private */
  _endCombatQte(context, grade, alreadyResolved = false) {
    const q = this.activeCombatQte;
    this.activeCombatQte = null;
    this._lastResolvedGrade = grade;
    if (context?.engine) {
      context.engine.setTimeScale(1.0);
    }
    if (context?.camera) {
      context.camera.targetZoomBoost = 0;
      if (typeof context.camera.setShakeSuppressed === 'function') {
        context.camera.setShakeSuppressed(false);
      }
    }
    if (!alreadyResolved && q && q.onResolve) {
      q.onResolve(grade);
    }
  }

  /**
   * Dibuja el anillo rúnico pixel-art de latón contrayéndose sobre el enemigo en `#main-canvas`.
   * Cuando `QTEViewModel` + `QTEOverlayView` están enlazados, el render lo realiza SVG/GPU.
   * @param {CanvasRenderingContext2D} ctx
   */
  renderCombatOverlay(ctx) {
    const q = this.activeCombatQte;
    if (!q || q.viaViewModel || !ctx || !q.target) return;

    const cx = Math.round(q.target.pos.x + q.target.width * 0.5);
    const cy = Math.round(q.target.pos.y + q.target.height * 0.45);
    const p = Math.min(1, q.elapsed / q.duration);
    const outerR = Math.round(38 - p * 26);
    const targetR = Math.round(38 - q.sweetCenter * 26);
    const inZone = Math.abs(p - q.sweetCenter) <= this.getEffectiveWindow(0.16);

    ctx.save();
    ctx.strokeStyle = '#0D131C';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, targetR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = inZone ? (this.reducedMotion ? '#D4A349' : '#FFF7E0') : '#D4A349';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, targetR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = inZone ? (this.reducedMotion ? '#D4A349' : '#FFF7E0') : '#D4A349';
    ctx.fillRect(cx - 1, cy - targetR - 4, 3, 4);
    ctx.fillRect(cx - 1, cy + targetR + 1, 3, 4);
    ctx.fillRect(cx - targetR - 4, cy - 1, 4, 3);
    ctx.fillRect(cx + targetR + 1, cy - 1, 4, 3);

    ctx.strokeStyle = inZone ? '#34D399' : '#E6ECF2';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(4, outerR), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}
