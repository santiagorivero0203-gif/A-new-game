/**
 * @module CinematicDirector
 * @description Director cinemático in-engine Zero-GC encargado de modular momentos clave de jefes:
 * cámara lenta en el Primer Parry Perfecto (`triggerFirstParryCinematic`), viñeta sutil en desfiladeros
 * y el remate definitivo estilo Super Smash Bros (`triggerSmashKO`) en el golpe mortal.
 * Conserva `zoomBoost = 0` para preservar nitidez 1:1 en todo momento.
 * @author Be a Legend Team
 * @version 2.0.0
 */

const ELEM_KO_COLORS = {
  fuego: { bolt: '#fb923c', flash: '#fef08a', core: '#ea580c' },
  plantas: { bolt: '#4ade80', flash: '#fef08a', core: '#16a34a' },
  raices: { bolt: '#4ade80', flash: '#fef08a', core: '#16a34a' },
  kinetic: { bolt: '#38bdf8', flash: '#ffffff', core: '#0284c7' },
  astral: { bolt: '#e879f9', flash: '#f5d0fe', core: '#9333ea' },
  eter: { bolt: '#e879f9', flash: '#f5d0fe', core: '#9333ea' }
};

export class CinematicDirector {
  constructor() {
    /** @type {boolean} Verdadero cuando el jugador atraviesa un desfiladero estrecho */
    this.narrowCorridorActive = false;
    this.corridorLabel = '';
    this._corridorVignetteAlpha = 0;

    /** Estado del KO estilo Super Smash Bros (solo golpe mortal definitivo) */
    this.koState = {
      active: false,
      elapsed: 0,
      duration: 1.9,
      isBoss: true,
      enemyName: '',
      angle: -0.45,
      color: '#fb923c',
      flashColor: '#fef08a',
      midX: 0,
      midY: 0,
      revealX: null,
      revealY: null
    };

    /** Estado de mini-cinemática en el Primer Parry Perfecto contra Jefe o Mini-Jefe */
    this.parryState = {
      active: false,
      elapsed: 0,
      duration: 0.72,
      enemyName: '',
      color: '#D4A349',
      midX: 0,
      midY: 0
    };

    /** Cache reutilizable Zero-GC para target cinemático de cámara */
    this._camTargetCache = { x: 0, y: 0 };

    /** Micro-cinemática sin corte (`triggerSeamlessBeat`) para atajos y puzles lejanos */
    this.seamlessBeat = {
      active: false,
      elapsed: 0,
      duration: 1.4,
      targetX: 0,
      targetY: 0,
      label: ''
    };
    this.activeVolumeType = null;

    /** Estado reservado (deshabilitado para evitar intros por cercanía) */
    this.introState = {
      active: false,
      elapsed: 0,
      duration: 0,
      enemyName: '',
      subtitle: '',
      color: '#fb923c',
      targetX: 0,
      targetY: 0
    };
  }

  /**
   * Restaura cámara, escala temporal y overlays al cambiar o reiniciar mundo.
   * @param {Object} [context=null]
   */
  reset(context = null) {
    this.koState.active = false;
    this.koState.elapsed = 0;
    this.parryState.active = false;
    this.parryState.elapsed = 0;
    this.introState.active = false;
    this.introState.elapsed = 0;
    this.seamlessBeat.active = false;
    this.seamlessBeat.elapsed = 0;
    this.activeVolumeType = null;
    this.narrowCorridorActive = false;
    this.corridorLabel = '';
    this._corridorVignetteAlpha = 0;

    if (context && context.engine && typeof context.engine.setTimeScale === 'function') {
      context.engine.setTimeScale(1.0);
    }
    if (context && context.camera) {
      context.camera.targetZoomBoost = 0;
      context.camera.zoomBoost = 0;
      context.camera.cinematicTarget = null;
    }
    if (context && context.player) {
      context.player.inNarrowCorridor = false;
    }
  }

  /**
   * Dispara la mini-cinemática de Primer Parry Perfecto contra un Jefe o Mini-Jefe.
   * Solo se ejecuta una vez por jefe (`enemy._firstParryCinematicShown`).
   * @param {Object} enemy
   * @param {Object|null} [context=null]
   */
  triggerFirstParryCinematic(enemy, context = null) {
    if (!enemy || enemy._firstParryCinematicShown) return;
    if (!enemy.isBoss && !enemy.isMiniBoss) return;
    if (this.koState.active) return;

    enemy._firstParryCinematicShown = true;
    const ex = enemy.pos.x + (enemy.width || 32) * 0.5;
    const ey = enemy.pos.y + (enemy.height || 32) * 0.5;
    const pl = context ? context.player : null;
    const px = pl ? pl.pos.x + pl.width * 0.5 : ex;
    const py = pl ? pl.pos.y + pl.height * 0.5 : ey;

    this.introState.active = false;
    this.parryState.active = true;
    this.parryState.elapsed = 0;
    this.parryState.duration = 0.72;
    this.parryState.enemyName = (enemy.name || 'GUARDIÁN').toUpperCase();
    this.parryState.color = '#D4A349';
    this.parryState.midX = Math.round((px + ex) * 0.5);
    this.parryState.midY = Math.round((py + ey) * 0.5);

    if (context && context.engine && typeof context.engine.setTimeScale === 'function') {
      context.engine.setTimeScale(0.12);
    }
    if (context && context.camera) {
      context.camera.targetZoomBoost = 0;
      this._camTargetCache.x = this.parryState.midX;
      this._camTargetCache.y = this.parryState.midY;
      context.camera.cinematicTarget = this._camTargetCache;
      context.camera.shake(0.58, 0.24);
    }
  }

  /**
   * Dispara la secuencia dramática estilo Super Smash Bros al derrotar definitivamente
   * a un Jefe o Mini-Jefe (solo en el golpe mortal): congelación breve, destello diagonal,
   * líneas de impacto y paneo hacia el sello o portal liberado sin distorsión de píxeles.
   * @param {Object} enemy
   * @param {Object|null} attack
   * @param {Object} context
   */
  triggerSmashKO(enemy, attack = null, context = null) {
    if (!enemy) return;
    const ex = enemy.pos.x + (enemy.width || 32) * 0.5;
    const ey = enemy.pos.y + (enemy.height || 32) * 0.5;
    const pl = context ? context.player : null;
    const px = pl ? pl.pos.x + pl.width * 0.5 : ex;
    const py = pl ? pl.pos.y + pl.height * 0.5 : ey;

    const dx = ex - px;
    const dy = ey - py;
    const angle = (attack && typeof attack.aimAngle === 'number')
      ? attack.aimAngle
      : (Math.hypot(dx, dy) > 1 ? Math.atan2(dy, dx) : -0.45);

    const pal = ELEM_KO_COLORS[enemy.elementalAffinity] || ELEM_KO_COLORS.fuego;
    const isBoss = Boolean(enemy.isBoss);

    this.introState.active = false;
    this.parryState.active = false;
    this.koState.active = true;
    this.koState.elapsed = 0;
    this.koState.duration = isBoss ? 1.95 : 1.55;
    this.koState.isBoss = isBoss;
    this.koState.enemyName = (enemy.name || 'GUARDIÁN').toUpperCase();
    this.koState.angle = angle;
    this.koState.color = pal.bolt;
    this.koState.flashColor = pal.flash;
    this.koState.midX = Math.round((px + ex * 2) / 3);
    this.koState.midY = Math.round((py + ey * 2) / 3);
    this.koState.revealX = null;
    this.koState.revealY = null;

    if (context && context.entityManager && (enemy.bossId || enemy.linkId)) {
      const unlockId = enemy.linkId || enemy.bossId;
      const props = context.entityManager.getByTag('prop');
      for (let i = 0; i < props.length; i++) {
        const p = props[i];
        if (p && Array.isArray(p.sealedBy) && p.sealedBy.includes(unlockId)) {
          this.koState.revealX = Math.round(p.pos.x + (p.width || 64) * 0.5);
          this.koState.revealY = Math.round(p.pos.y + (p.height || 64) * 0.5);
          break;
        }
      }
    }

    if (context && context.engine) {
      if (typeof context.engine.hitStopTimer === 'number') {
        context.engine.hitStopTimer = 0;
      }
      if (typeof context.engine.setTimeScale === 'function') {
        context.engine.setTimeScale(0.05);
      }
    }
    if (context && context.camera) {
      context.camera.targetZoomBoost = 0;
      this._camTargetCache.x = this.koState.midX;
      this._camTargetCache.y = this.koState.midY;
      context.camera.cinematicTarget = this._camTargetCache;
      context.camera.shake(isBoss ? 0.9 : 0.65, 0.38);
    }
    if (context && context.audioManager && typeof context.audioManager.playSmashKOFinish === 'function') {
      context.audioManager.playSmashKOFinish(isBoss);
    }
  }

  /**
   * Reservado: ya no dispara cinemáticas por cercanía; se mantiene firma por compatibilidad.
   */
  checkArenaIntros() {
    // Las cinemáticas de jefes ahora ocurren exclusivamente en Primer Parry y Golpe Final.
  }

  /**
   * Evalúa si el jugador camina por un desfiladero estrecho para ajustar ritmo y viñeta sutil sin zoom borroso.
   * @param {Object} player
   * @param {Array<Object>|null} corridorZones
   * @param {Object} camera
   * @param {number} [rawDt=0.016]
   */
  updateCorridorZones(player, corridorZones, camera, rawDt = 0.016) {
    let inside = false;
    let label = '';
    if (player && Array.isArray(corridorZones) && corridorZones.length > 0) {
      const cx = player.pos.x + player.width * 0.5;
      const cy = player.pos.y + player.height * 0.5;
      for (let i = 0; i < corridorZones.length; i++) {
        const z = corridorZones[i];
        if (!z) continue;
        if (cx >= z.x && cx <= z.x + z.width && cy >= z.y && cy <= z.y + z.height) {
          inside = true;
          label = z.label || '';
          break;
        }
      }
    }

    this.narrowCorridorActive = inside;
    this.corridorLabel = label;
    if (player) {
      player.inNarrowCorridor = inside;
    }

    const targetVignette = inside ? 1 : 0;
    this._corridorVignetteAlpha += (targetVignette - this._corridorVignetteAlpha) * Math.min(1, rawDt * 6);

    if (camera) {
      camera.targetZoomBoost = 0;
    }
  }

  /**
   * Ejecuta un paneo suave sin corte ni barras negras hacia un mecanismo/compuerta recién activada.
   * @param {number} targetX
   * @param {number} targetY
   * @param {number} [duration=1.35]
   * @param {string} [label='']
   * @param {Object|null} [context=null]
   */
  triggerSeamlessBeat(targetX, targetY, duration = 1.35, label = '', context = null) {
    if (this.koState.active || this.parryState.active) return;
    this.seamlessBeat.active = true;
    this.seamlessBeat.elapsed = 0;
    this.seamlessBeat.duration = Math.max(0.6, Math.min(2.6, duration));
    this.seamlessBeat.targetX = targetX;
    this.seamlessBeat.targetY = targetY;
    this.seamlessBeat.label = label || '';
    if (context && context.camera) {
      this._camTargetCache.x = targetX;
      this._camTargetCache.y = targetY;
      context.camera.cinematicTarget = this._camTargetCache;
    }
  }

  /**
   * Evalúa los `cameraVolumes` (`vista` / `corridor` / `arena`) sin quitar el control al jugador.
   * @param {Object} player
   * @param {Array<Object>|null} cameraVolumes
   * @param {Object} camera
   * @param {number} [rawDt=0.016]
   */
  updateCameraVolumes(player, cameraVolumes, camera, rawDt = 0.016) {
    if (!camera || typeof camera.setVolumeOffset !== 'function') return;
    let volType = null;
    let ox = 0;
    let oy = 0;
    let insideCorridor = false;

    if (player && Array.isArray(cameraVolumes) && cameraVolumes.length > 0) {
      const cx = player.pos.x + player.width * 0.5;
      const cy = player.pos.y + player.height * 0.5;
      for (let i = 0; i < cameraVolumes.length; i++) {
        const v = cameraVolumes[i];
        if (!v) continue;
        const x1 = v.x1 ?? v.x ?? 0;
        const y1 = v.y1 ?? v.y ?? 0;
        const x2 = v.x2 ?? (x1 + (v.width || 0));
        const y2 = v.y2 ?? (y1 + (v.height || 0));
        if (cx >= x1 && cx <= x2 && cy >= y1 && cy <= y2) {
          volType = v.type || v.kind || 'vista';
          if (volType === 'vista') {
            ox = v.offsetX || 0;
            oy = v.offsetY || 0;
          } else if (volType === 'corridor') {
            insideCorridor = true;
          }
          break;
        }
      }
    }

    this.activeVolumeType = volType;
    camera.setVolumeOffset(ox, oy);
    if (insideCorridor && !this.narrowCorridorActive) {
      this._corridorVignetteAlpha += (1 - this._corridorVignetteAlpha) * Math.min(1, rawDt * 6);
    }
  }

  /**
   * Avanza el estado de las secuencias cinemáticas in-engine usando tiempo real sin escalar.
   * @param {number} rawDt
   * @param {Object} context
   */
  update(rawDt, context = null) {
    const dt = rawDt || 0.016;
    const engine = context ? context.engine : null;
    const camera = context ? context.camera : null;

    if (this.koState.active) {
      this.koState.elapsed += dt;
      const t = this.koState.elapsed;
      const dur = this.koState.duration;

      if (t < 0.30) {
        if (engine && typeof engine.setTimeScale === 'function') engine.setTimeScale(0.05);
      } else if (t < 1.05) {
        const ramp = 0.18 + ((t - 0.30) / 0.75) * 0.82;
        if (engine && typeof engine.setTimeScale === 'function') engine.setTimeScale(ramp);
      } else if (t < dur) {
        if (engine && typeof engine.setTimeScale === 'function') engine.setTimeScale(1.0);
        if (camera) {
          if (this.koState.revealX !== null && t < dur - 0.32) {
            this._camTargetCache.x = this.koState.revealX;
            this._camTargetCache.y = this.koState.revealY;
            camera.cinematicTarget = this._camTargetCache;
          } else {
            camera.cinematicTarget = null;
          }
        }
      } else {
        this.koState.active = false;
        if (engine && typeof engine.setTimeScale === 'function') engine.setTimeScale(1.0);
        if (camera) {
          camera.cinematicTarget = null;
          camera.targetZoomBoost = 0;
        }
      }
      return;
    }

    if (this.parryState.active) {
      this.parryState.elapsed += dt;
      const t = this.parryState.elapsed;
      const dur = this.parryState.duration;
      if (t < 0.24) {
        if (engine && typeof engine.setTimeScale === 'function') engine.setTimeScale(0.12);
      } else if (t < dur) {
        const ramp = 0.28 + ((t - 0.24) / Math.max(0.01, dur - 0.24)) * 0.72;
        if (engine && typeof engine.setTimeScale === 'function') engine.setTimeScale(Math.min(1.0, ramp));
        if (t > dur * 0.65 && camera) {
          camera.cinematicTarget = null;
        }
      } else {
        this.parryState.active = false;
        if (engine && typeof engine.setTimeScale === 'function') engine.setTimeScale(1.0);
        if (camera) {
          camera.cinematicTarget = null;
          camera.targetZoomBoost = 0;
        }
      }
      return;
    }

    if (this.seamlessBeat.active) {
      this.seamlessBeat.elapsed += dt;
      if (this.seamlessBeat.elapsed >= this.seamlessBeat.duration) {
        this.seamlessBeat.active = false;
        if (camera) camera.cinematicTarget = null;
      } else if (camera) {
        this._camTargetCache.x = this.seamlessBeat.targetX;
        this._camTargetCache.y = this.seamlessBeat.targetY;
        camera.cinematicTarget = this._camTargetCache;
      }
    }
  }

  /**
   * Dibuja en espacio de pantalla (`#main-canvas`) los overlays de Primer Parry, KO estilo Smash Bros
   * y estrechamiento atmosférico de desfiladeros.
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} width
   * @param {number} height
   */
  renderScreenOverlay(ctx, width, height) {
    if (!ctx || width <= 0 || height <= 0) return;

    // 1. Viñeta estrecha sutil en desfiladeros (Zero-GC hex + globalAlpha)
    if (this._corridorVignetteAlpha > 0.02) {
      const a = 0.28 * this._corridorVignetteAlpha;
      const barW = Math.round(width * 0.06);
      ctx.save();
      ctx.fillStyle = '#0D131C';
      ctx.globalAlpha = a;
      ctx.fillRect(0, 0, barW, height);
      ctx.fillRect(width - barW, 0, barW, height);
      ctx.restore();
    }

    // 2. Mini-cinemática de Primer Parry Perfecto ante Jefe o Mini-Jefe
    if (this.parryState.active) {
      const t = this.parryState.elapsed;
      const dur = this.parryState.duration;
      const p = Math.min(1, t / dur);
      ctx.save();
      if (t < 0.28) {
        const fp = 1 - t / 0.28;
        ctx.fillStyle = '#0D131C';
        ctx.globalAlpha = 0.35 * fp;
        ctx.fillRect(0, 0, width, height);

        const cx = width * 0.5;
        const cy = height * 0.5;
        const ringR = Math.round(18 + p * Math.min(width, height) * 0.42);
        ctx.strokeStyle = '#D4A349';
        ctx.lineWidth = 3;
        ctx.globalAlpha = 0.85 * fp;
        ctx.beginPath();
        ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
        ctx.stroke();

        // Destello en cruz bronce mate
        ctx.fillStyle = '#FEF08A';
        ctx.globalAlpha = 0.78 * fp;
        ctx.fillRect(cx - ringR, cy - 2, ringR * 2, 4);
        ctx.fillRect(cx - 2, cy - Math.round(ringR * 0.65), 4, Math.round(ringR * 1.3));
      }

      const barH = Math.round(height * 0.085 * (p < 0.2 ? p / 0.2 : p > 0.78 ? (1 - p) / 0.22 : 1));
      if (barH > 2) {
        ctx.globalAlpha = 0.92;
        ctx.fillStyle = '#0D131C';
        ctx.fillRect(0, 0, width, barH);
        ctx.fillRect(0, height - barH, width, barH);
      }

      if (t < dur * 0.92) {
        const alpha = p > 0.72 ? Math.max(0, 1 - (p - 0.72) / 0.20) : 1;
        ctx.globalAlpha = alpha;
        const bw = Math.min(264, width - 32);
        const bx = Math.round((width - bw) * 0.5);
        const by = Math.round(height * 0.14);
        ctx.fillStyle = 'rgba(13, 19, 28, 0.92)';
        ctx.fillRect(bx, by, bw, 30);
        ctx.strokeStyle = '#D4A349';
        ctx.lineWidth = 2;
        ctx.strokeRect(bx, by, bw, 30);
        ctx.fillStyle = '#D4A349';
        ctx.textAlign = 'center';
        ctx.font = '900 10px Outfit, sans-serif';
        ctx.fillText('¡PARRY IMPECABLE · APERTURA!', width * 0.5, by + 12);
        ctx.fillStyle = '#E6ECF2';
        ctx.font = '900 11px Outfit, sans-serif';
        ctx.fillText(this.parryState.enemyName, width * 0.5, by + 25);
      }
      ctx.restore();
    }

    // 3. Remate estilo Super Smash Bros (destello + relámpago diagonal + líneas radiales + placa)
    if (this.koState.active) {
      const t = this.koState.elapsed;
      ctx.save();

      if (t < 0.34) {
        const flashP = 1 - t / 0.34;
        if (t < 0.14) {
          ctx.fillStyle = '#0D131C';
          ctx.globalAlpha = 0.55 * (1 - t / 0.14);
          ctx.fillRect(0, 0, width, height);
        }

        const cx = width * 0.5;
        const cy = height * 0.5;
        ctx.strokeStyle = this.koState.flashColor;
        ctx.lineWidth = 2;
        ctx.globalAlpha = 0.78 * flashP;
        for (let i = 0; i < 12; i++) {
          const ang = (Math.PI * 2 * i) / 12 + 0.15;
          const rIn = Math.min(width, height) * 0.22;
          const rOut = Math.max(width, height) * 0.65;
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(ang) * rIn, cy + Math.sin(ang) * rIn);
          ctx.lineTo(cx + Math.cos(ang) * rOut, cy + Math.sin(ang) * rOut);
          ctx.stroke();
        }

        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(this.koState.angle);
        ctx.globalAlpha = 0.92 * flashP;
        ctx.fillStyle = this.koState.color;
        ctx.fillRect(-width, -9, width * 2, 18);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-width, -3, width * 2, 6);
        ctx.restore();
      }

      if (t < 1.15) {
        const bannerAlpha = t < 0.85 ? 1 : Math.max(0, 1 - (t - 0.85) / 0.30);
        ctx.globalAlpha = bannerAlpha;
        const bw = Math.min(270, width - 32);
        const bx = Math.round((width - bw) * 0.5);
        const by = Math.round(height * 0.16);
        ctx.fillStyle = 'rgba(13, 19, 28, 0.92)';
        ctx.fillRect(bx, by, bw, 32);
        ctx.strokeStyle = this.koState.color;
        ctx.lineWidth = 2;
        ctx.strokeRect(bx, by, bw, 32);
        ctx.fillStyle = this.koState.flashColor;
        ctx.textAlign = 'center';
        ctx.font = '900 10px Outfit, sans-serif';
        ctx.fillText(this.koState.isBoss ? '¡SELLO QUEBRADO!' : '¡GOLPE DECISIVO!', width * 0.5, by + 13);
        ctx.fillStyle = '#E6ECF2';
        ctx.font = '900 12px Outfit, sans-serif';
        ctx.fillText(this.koState.enemyName, width * 0.5, by + 26);
      }

      ctx.restore();
    }
  }
}
