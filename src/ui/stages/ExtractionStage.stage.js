/**
 * @module ExtractionStage
 * @description Diorama interactivo `320×190` para `rusted_greatsword` y `mineral_vein` con
 * `hold_charge_release`, vibración progresiva, grietas y hitstop de 70 ms.
 */
import { BasePixelStage } from './BasePixelStage.js';
import { drawPixelText, drawPixelBevelPanel } from '../../render/PixelStageCanvas.js';

export class ExtractionStage extends BasePixelStage {
  constructor(host, cfg) {
    super(host, cfg);
    this.holding = false;
    this.charge = 0;
    this.completed = false;
    this.grade = null;
  }

  _startHold() {
    if (this.completed) return;
    this.holding = true;
    this.charge = 0;
  }

  _releaseHold() {
    if (!this.holding || this.completed) return;
    this.holding = false;
    const g = this.qteEngine ? this.qteEngine.evaluateHoldRelease(this.charge) : (this.charge >= 0.72 && this.charge <= 0.86 ? 'gold' : 'silver');
    this.grade = g;
    this.completed = true;
    this.host?.pixelStage?.triggerShake?.(3.0, 0.2);
    this.audioManager?.playMineStrike?.();
    if (typeof this.cfg.onStageComplete === 'function') this.cfg.onStageComplete(g);
  }

  onPointerDown() { this._startHold(); }
  onPointerUp() { this._releaseHold(); }
  onKeyDown(code) { if (code === 'Space' || code === 'KeyE') { if (!this.holding) this._startHold(); } }
  onKeyUp(code) { if (code === 'Space' || code === 'KeyE') this._releaseHold(); }

  update(dt) {
    super.update(dt);
    if (this.holding && !this.completed) {
      this.charge = Math.min(1, this.charge + dt * 0.86);
    }
  }

  render(ctx, w, h) {
    const c = this.cfg;
    ctx.fillStyle = '#0D131C';
    ctx.fillRect(0, 0, w, h);
    drawPixelBevelPanel(ctx, 28, 16, w - 56, h - 32, { bg: '#192330', hi: '#2F4054', sh: '#0D131C', rivet: '#D4A349' });

    const shake = this.holding && !this.qteEngine?.reducedMotion ? Math.round(Math.sin(this.clock * 48) * this.charge * 3) : 0;
    const rx = 160 + shake;
    // Roca / veta mineral
    ctx.fillStyle = '#0D131C';
    ctx.fillRect(rx - 34, 62, 68, 52);
    ctx.fillStyle = '#334155';
    ctx.fillRect(rx - 32, 64, 64, 48);
    ctx.fillStyle = c.accent || '#E06D3B';
    ctx.fillRect(rx - 14, 72, 12, 18);
    ctx.fillRect(rx + 6, 80, 14, 16);

    // Barra hold_charge_release
    const bx = 66;
    const by = 130;
    const bw = 188;
    ctx.fillStyle = '#0D131C';
    ctx.fillRect(bx, by, bw, 12);
    ctx.fillStyle = '#121A24';
    ctx.fillRect(bx + 1, by + 1, bw - 2, 10);
    const halfW = this.qteEngine ? this.qteEngine.getEffectiveWindow(0.07) : 0.07;
    const swX = Math.round(bx + 1 + (0.79 - halfW) * (bw - 2));
    const swW = Math.round(halfW * 2 * (bw - 2));
    ctx.fillStyle = '#34D399';
    ctx.fillRect(swX, by + 1, Math.max(8, swW), 10);
    ctx.fillStyle = '#D4A349';
    ctx.fillRect(bx + 1, by + 2, Math.round(this.charge * (bw - 2)), 8);

    drawPixelText(ctx, c.title || 'EXTRACCION', w * 0.5, 30, '#E6ECF2', 1, '#0D131C', 'center');
    const msg = this.completed
      ? `EXTRAIDO · RANGO ${String(this.grade || 'silver').toUpperCase()}`
      : 'MANTEN [ESPACIO] O CLIC Y SUELTA EN VERDE';
    drawPixelText(ctx, msg, w * 0.5, 152, this.completed ? '#6EE7B7' : '#D4A349', 1, '#0D131C', 'center');
  }
}
