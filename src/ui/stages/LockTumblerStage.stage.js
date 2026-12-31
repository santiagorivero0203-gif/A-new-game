/**
 * @module LockTumblerStage
 * @description Diorama interactivo `320×190` para cofres rúnicos: encaje táctil de 3 pernos (`tap_rhythm`).
 */
import { BasePixelStage } from './BasePixelStage.js';
import { drawPixelText, drawPixelBevelPanel } from '../../render/PixelStageCanvas.js';

export class LockTumblerStage extends BasePixelStage {
  constructor(host, cfg) {
    super(host, cfg);
    this.activePin = 0;
    this.pins = [0.2, 0.5, 0.8];
    this.dirs = [1, -1, 1];
    this.locked = [false, false, false];
    this.completed = false;
  }

  _attemptLock() {
    if (this.completed) return;
    const i = this.activePin;
    const err = Math.abs(this.pins[i] - 0.5);
    const win = this.qteEngine ? this.qteEngine.getEffectiveWindow(0.16) : 0.16;
    if (err <= win) {
      this.locked[i] = true;
      this.pins[i] = 0.5;
      this.activePin++;
      this.audioManager?.playLockClick?.();
      if (this.activePin >= 3) {
        this.completed = true;
        if (typeof this.cfg.onStageComplete === 'function') this.cfg.onStageComplete('gold');
      }
    } else {
      this.host?.pixelStage?.triggerShake?.(2, 0.12);
    }
  }

  onPointerDown() {
    this._attemptLock();
  }

  onKeyDown(code) {
    if (code === 'Space' || code === 'Enter') this._attemptLock();
  }

  update(dt) {
    super.update(dt);
    const spdMult = this.qteEngine ? this.qteEngine.getBalanceSpeedMult() : 1.0;
    for (let i = 0; i < 3; i++) {
      if (this.locked[i]) continue;
      this.pins[i] += this.dirs[i] * (0.85 + i * 0.25) * spdMult * dt;
      if (this.pins[i] >= 0.92) { this.pins[i] = 0.92; this.dirs[i] = -1; }
      if (this.pins[i] <= 0.08) { this.pins[i] = 0.08; this.dirs[i] = 1; }
    }
  }

  render(ctx, w, h) {
    ctx.fillStyle = '#0D131C';
    ctx.fillRect(0, 0, w, h);
    drawPixelBevelPanel(ctx, 40, 20, w - 80, h - 40, { bg: '#192330', hi: '#2F4054', sh: '#0D131C', rivet: '#D4A349' });
    drawPixelText(ctx, this.cfg.title || 'CERRADURA RUNICA', w * 0.5, 30, '#D4A349', 1, '#0D131C', 'center');

    // Línea objetivo horizontal
    ctx.fillStyle = '#34D399';
    ctx.fillRect(72, 94, 176, 4);

    for (let i = 0; i < 3; i++) {
      const px = 104 + i * 56;
      ctx.fillStyle = '#121A24';
      ctx.fillRect(px - 12, 48, 24, 96);
      const pinY = Math.round(52 + this.pins[i] * 78);
      ctx.fillStyle = this.locked[i] ? '#D4A349' : (i === this.activePin ? '#E6ECF2' : '#64748B');
      ctx.fillRect(px - 8, pinY - 6, 16, 12);
    }

    drawPixelText(ctx, this.completed ? 'COFRE ABIERTO' : 'CLIC O [ESPACIO] EN LA LINEA VERDE', w * 0.5, 154, this.completed ? '#6EE7B7' : '#94A3B8', 1, '#0D131C', 'center');
  }
}
