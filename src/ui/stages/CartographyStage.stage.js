/**
 * @module CartographyStage
 * @description Diorama interactivo `320×190` para `cartography_table`, `monument_rubbing_desk` y `astrolabe_stand`.
 * Calco manual arrastrando carboncillo (`directional_trace`) para revelar la triangulación.
 */
import { BasePixelStage } from './BasePixelStage.js';
import { drawPixelText, drawPixelBevelPanel } from '../../render/PixelStageCanvas.js';

export class CartographyStage extends BasePixelStage {
  constructor(host, cfg) {
    super(host, cfg);
    this.progress = 0;
    this.rubbing = false;
    this.lastX = 0;
    this.lastY = 0;
    this.completed = false;
  }

  onPointerDown(x, y) {
    this.rubbing = true;
    this.lastX = x;
    this.lastY = y;
  }

  onPointerMove(x, y) {
    if (!this.rubbing || this.completed) return;
    const dist = Math.hypot(x - this.lastX, y - this.lastY);
    this.lastX = x;
    this.lastY = y;
    const gain = this.qteEngine?.assistEnabled ? 0.011 : 0.0075;
    this.progress = Math.min(1, this.progress + dist * gain);
    if (this.progress >= 1 && !this.completed) {
      this.completed = true;
      this.audioManager?.playPaperTurn?.();
      if (typeof this.cfg.onStageComplete === 'function') this.cfg.onStageComplete('gold');
    }
  }

  onPointerUp() {
    this.rubbing = false;
  }

  onKeyDown(code) {
    if (code === 'Space' || code === 'KeyE') {
      this.progress = Math.min(1, this.progress + 0.25);
      this.audioManager?.playPaperTurn?.();
      if (this.progress >= 1 && !this.completed) {
        this.completed = true;
        if (typeof this.cfg.onStageComplete === 'function') this.cfg.onStageComplete('silver');
      }
    }
  }

  render(ctx, w, h) {
    ctx.fillStyle = '#0D131C';
    ctx.fillRect(0, 0, w, h);
    drawPixelBevelPanel(ctx, 20, 14, w - 40, h - 28, { bg: '#141D26', hi: '#2F4054', sh: '#0D131C', rivet: '#D4A349' });

    // Rejilla topográfica fría
    ctx.fillStyle = '#1E2A38';
    for (let gx = 40; gx < w - 30; gx += 24) ctx.fillRect(gx, 28, 1, h - 56);
    for (let gy = 36; gy < h - 30; gy += 24) ctx.fillRect(30, gy, w - 60, 1);

    // Triangulación revelada progresivamente
    ctx.globalAlpha = 0.2 + this.progress * 0.8;
    ctx.strokeStyle = '#D4A349';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(96, 128);
    ctx.lineTo(160, 48);
    ctx.lineTo(224, 128);
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(92, 124, 8, 8);
    ctx.fillRect(156, 44, 8, 8);
    ctx.fillRect(220, 124, 8, 8);
    ctx.globalAlpha = 1;

    // Velo de polvo / grafito pendiente
    if (this.progress < 1) {
      ctx.globalAlpha = (1 - this.progress) * 0.55;
      ctx.fillStyle = '#192330';
      ctx.fillRect(60, 36, 200, 108);
      ctx.globalAlpha = 1;
    }

    drawPixelText(ctx, this.cfg.title || 'MESA CARTOGRAFICA', w * 0.5, 22, '#E6ECF2', 1, '#0D131C', 'center');
    const msg = this.completed
      ? 'TRIANGULACION CALCA CON EXITO'
      : `ARRASTRA O [ESPACIO] · ${Math.round(this.progress * 100)}%`;
    drawPixelText(ctx, msg, w * 0.5, 152, this.completed ? '#6EE7B7' : '#D4A349', 1, '#0D131C', 'center');
  }
}
