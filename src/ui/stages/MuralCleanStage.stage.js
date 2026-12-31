/**
 * @module MuralCleanStage
 * @description Diorama interactivo `320×190` para `ancient_mural`, `broken_statue` y `restoration_site`.
 * Retirar polvo/musgo deslizando (`directional_trace`) revela el grabado progresivamente.
 */
import { BasePixelStage } from './BasePixelStage.js';
import { drawPixelText, wrapPixelText, drawPixelBevelPanel } from '../../render/PixelStageCanvas.js';

export class MuralCleanStage extends BasePixelStage {
  constructor(host, cfg) {
    super(host, cfg);
    this.cleaned = 0;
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
    const gain = this.qteEngine?.assistEnabled ? 0.012 : 0.008;
    this.cleaned = Math.min(1, this.cleaned + dist * gain);
    if (this.cleaned >= 1 && !this.completed) {
      this.completed = true;
      this.audioManager?.playClothRustle?.();
      if (typeof this.cfg.onStageComplete === 'function') this.cfg.onStageComplete('gold');
    }
  }

  onPointerUp() {
    this.rubbing = false;
  }

  onKeyDown(code) {
    if (code === 'Space' || code === 'KeyE') {
      this.cleaned = Math.min(1, this.cleaned + 0.28);
      this.audioManager?.playClothRustle?.();
      if (this.cleaned >= 1 && !this.completed) {
        this.completed = true;
        if (typeof this.cfg.onStageComplete === 'function') this.cfg.onStageComplete('silver');
      }
    }
  }

  render(ctx, w, h) {
    const c = this.cfg;
    ctx.fillStyle = '#0D131C';
    ctx.fillRect(0, 0, w, h);
    drawPixelBevelPanel(ctx, 26, 16, w - 52, h - 32, { bg: '#192330', hi: '#2F4054', sh: '#0D131C', rivet: '#C8A25A' });

    // Grabado subyacente
    const accent = c.accent || '#D4A349';
    ctx.fillStyle = accent;
    ctx.fillRect(156, 36, 8, 42);
    ctx.fillRect(136, 54, 48, 6);
    drawPixelText(ctx, c.title || 'MURAL ANTIGUO', w * 0.5, 86, '#E6ECF2', 1, '#0D131C', 'center');
    const lines = wrapPixelText(c.plainText || 'Relieve grabado en piedra antigua.', w - 84, 1).slice(0, 3);
    for (let i = 0; i < lines.length; i++) {
      drawPixelText(ctx, lines[i], w * 0.5, 102 + i * 12, '#CBD5E1', 1, '#0D131C', 'center');
    }

    // Capa de polvo y musgo retirándose
    if (this.cleaned < 1) {
      const alpha = (1 - this.cleaned) * 0.85;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#2E433B';
      ctx.fillRect(36, 26, w - 72, 114);
      ctx.fillStyle = '#3F5249';
      for (let i = 0; i < 8; i++) {
        ctx.fillRect(46 + i * 28, 36 + (i % 3) * 28, 18, 18);
      }
      ctx.globalAlpha = 1;
    }

    const msg = this.completed
      ? 'BOCETO GUARDADO EN EL DIARIO'
      : `DESLIZA PARA LIMPIAR · ${Math.round(this.cleaned * 100)}%`;
    drawPixelText(ctx, msg, w * 0.5, 150, this.completed ? '#6EE7B7' : '#D4A349', 1, '#0D131C', 'center');
  }
}
