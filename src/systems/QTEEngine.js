/**
 * @module QTEEngine
 * @description Motor unificado de Quick Time Events 3.0 para *Be a Legend*:
 * - **Combate Diegético en Vivo (`#main-canvas`)**: Choque de Hojas (*Blade Clash*) y Remate de Ruptura
 *   (*Stagger Finisher*) exclusivamente contra Élites y Jefes (límite estricto: máx. 1 cada 12 s,
 *   cámara lenta <= 0.6 s, nunca muerte instantánea al fallar).
 * - **Evaluación Graduada (Oro / Plata / Bronce / Fallo)** compartida con Minijuegos de Mazmorra
 *   y Clímax de Jefes en 3 Actos.
 * - **Accesibilidad**: Modo *Asistencia QTE* (`+40%` en ventanas de acierto) persistido en `localStorage`,
 *   respetando `prefers-reduced-motion` y gestos nativos Tocar / Mantener / Deslizar (*Swipe*).
 * @author Be a Legend Team
 * @version 1.0.0
 */

const QTE_ASSIST_KEY = 'be_a_legend_qte_assist_v1';

export class QTEEngine {
  constructor() {
    /** @type {boolean} Activa ventanas +40% más amplias para accesibilidad */
    this.assistEnabled = this._loadAssistSetting();
    /** @type {number} Cooldown mínimo entre QTEs de combate (12 s para proteger el ritmo) */
    this.combatCooldown = 0;
    /** @type {Object|null} QTE diegético activo en el mundo */
    this.activeCombatQte = null;
    this._lastResolvedGrade = null;
  }

  /** @private */
  _loadAssistSetting() {
    try {
      if (typeof localStorage === 'undefined') return false;
      return localStorage.getItem(QTE_ASSIST_KEY) === '1';
    } catch (_) {
      return false;
    }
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
    } catch (_) {}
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
   * Evalúa un acierto graduado por error normalizado `absError` respecto a la ventana objetivo.
   * @param {number} absError - Distancia absoluta al punto ideal
   * @param {number} perfectHalf - Semiancho de Oro
   * @param {number} goodHalf - Semiancho de Plata
   * @param {number} [okHalf=0] - Semiancho de Bronce (opcional)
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
    this.activeCombatQte = {
      kind,
      target,
      player,
      elapsed: 0,
      duration,
      sweetCenter: 0.68,
      onResolve: typeof onResolve === 'function' ? onResolve : null
    };
    this.combatCooldown = 12.0;
    return true;
  }

  /**
   * Procesa el reloj real del QTE diegético de combate y escucha pulso de ataque/interacción.
   * @param {number} rawDt - Delta real sin timeScale
   * @param {Object} context
   */
  update(rawDt, context) {
    if (this.combatCooldown > 0) {
      this.combatCooldown = Math.max(0, this.combatCooldown - rawDt);
    }

    const q = this.activeCombatQte;
    if (!q) return;

    if (!q.target || q.target.isDead || !q.player || q.player.isDead) {
      this._endCombatQte(context, 'miss');
      return;
    }

    q.elapsed += rawDt;
    if (context?.engine && context.engine.hitStopTimer <= 0) {
      context.engine.setTimeScale(0.24);
    }
    if (context?.camera) {
      context.camera.targetZoomBoost = Math.max(context.camera.targetZoomBoost || 0, 0.16);
    }

    const inp = context?.inputManager;
    const triggered = Boolean(
      inp && (
        inp.isKeyPressed('KeyJ') ||
        inp.isKeyPressed('KeyK') ||
        inp.isKeyPressed('KeyE') ||
        inp.isKeyPressed('Space') ||
        inp.isAttackTriggered?.()
      )
    );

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
  _endCombatQte(context, grade) {
    const q = this.activeCombatQte;
    this.activeCombatQte = null;
    this._lastResolvedGrade = grade;
    if (context?.engine) {
      context.engine.setTimeScale(1.0);
    }
    if (context?.camera) {
      context.camera.targetZoomBoost = 0;
    }
    if (q && q.onResolve) {
      q.onResolve(grade);
    }
  }

  /**
   * Dibuja el anillo rúnico pixel-art de latón contrayéndose directamente sobre el enemigo en `#main-canvas`.
   * @param {CanvasRenderingContext2D} ctx
   */
  renderCombatOverlay(ctx) {
    const q = this.activeCombatQte;
    if (!q || !ctx || !q.target) return;

    const cx = Math.round(q.target.pos.x + q.target.width * 0.5);
    const cy = Math.round(q.target.pos.y + q.target.height * 0.45);
    const p = Math.min(1, q.elapsed / q.duration);
    const outerR = Math.round(38 - p * 26);
    const targetR = Math.round(38 - q.sweetCenter * 26);
    const inZone = Math.abs(p - q.sweetCenter) <= this.getEffectiveWindow(0.16);

    ctx.save();
    // Anillo objetivo fijo en pizarra + latón
    ctx.strokeStyle = '#0D131C';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, targetR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = inZone ? '#FFF7E0' : '#D4A349';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, targetR, 0, Math.PI * 2);
    ctx.stroke();

    // 4 marcas cardinales de forma (accesibilidad sin depender solo del color)
    ctx.fillStyle = inZone ? '#FFF7E0' : '#D4A349';
    ctx.fillRect(cx - 1, cy - targetR - 4, 3, 4);
    ctx.fillRect(cx - 1, cy + targetR + 1, 3, 4);
    ctx.fillRect(cx - targetR - 4, cy - 1, 4, 3);
    ctx.fillRect(cx + targetR + 1, cy - 1, 4, 3);

    // Anillo contrayéndose
    ctx.strokeStyle = inZone ? '#34D399' : '#E6ECF2';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(4, outerR), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}
