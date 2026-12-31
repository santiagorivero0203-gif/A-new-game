/**
 * @module VowSteleStage
 * @description Diorama interactivo `320×190` de Estela de Pizarra (Votos, Obeliscos, Desafíos y Altares).
 */
import { BasePixelStage } from './BasePixelStage.js';
import { drawPixelText, wrapPixelText, drawPixelBevelPanel } from '../../render/PixelStageCanvas.js';
import { expApproach, easeOutBack } from '../../render/EasingLut.js';

export class VowSteleStage extends BasePixelStage {
  constructor(host, cfg) {
    super(host, cfg);
    this.vowPulse = cfg.isActivated ? 1.0 : 0.25;
  }

  triggerPulse() {
    this.vowPulse = 1.0;
    this.audioManager?.playLockClick?.();
  }

  onPointerDown() {
    this.triggerPulse();
  }

  update(dt) {
    super.update(dt);
    this.vowPulse = expApproach(this.vowPulse, this.cfg.isActivated ? 1.0 : 0.35, 4.5, dt);
  }

  render(ctx, w, h) {
    const c = this.cfg;
    ctx.fillStyle = '#0D131C';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#121A24';
    ctx.fillRect(0, 138, w, h - 138);
    ctx.fillStyle = '#16202C';
    ctx.fillRect(10, 12, 20, 130);
    ctx.fillRect(w - 30, 12, 20, 130);

    const popY = Math.round((1 - easeOutBack(this.openAnim)) * 14);
    const sx = 28;
    const sy = 14 + popY;
    const sw = w - 56;
    const sh = 160;
    drawPixelBevelPanel(ctx, sx, sy, sw, sh, { bg: '#192330', hi: '#3B4D63', sh: '#0D131C', rivet: '#C8A25A' });

    ctx.fillStyle = '#0D131C';
    ctx.fillRect(sx + 10, sy + 36, sw - 20, 2);
    ctx.fillStyle = '#2E5A4C';
    ctx.fillRect(sx + 6, sy + sh - 8, 22, 4);
    ctx.fillRect(sx + sw - 34, sy + sh - 7, 26, 3);

    const glow = 0.45 + this.vowPulse * 0.45 + Math.sin(this.clock * 3.0) * 0.1;
    const rcx = Math.round(w * 0.5);
    const rcy = sy + 20;
    this.drawSteppedGlow(ctx, rcx, rcy, 22, c.accent || '#D4A349', Math.min(0.45, glow * 0.35));
    ctx.fillStyle = '#0D131C';
    ctx.fillRect(rcx - 10, rcy - 8, 20, 16);
    ctx.fillStyle = '#2F4054';
    ctx.fillRect(rcx - 8, rcy - 6, 16, 12);
    ctx.fillStyle = c.accent || '#D4A349';
    ctx.fillRect(rcx - 2, rcy - 5, 4, 10);
    ctx.fillRect(rcx - 5, rcy - 2, 10, 4);
    ctx.fillStyle = '#FFF7E0';
    ctx.fillRect(rcx - 1, rcy - 1, 2, 2);

    drawPixelText(ctx, c.title || 'ESTELA ANTIGUA', w * 0.5, sy + 44, '#E6D3A3', 1, '#0D131C', 'center');

    const lore = String(c.plainText || '').replace(c.effectText || '', '').trim();
    const lines = wrapPixelText(lore, sw - 28, 1).slice(0, 5);
    for (let i = 0; i < lines.length; i++) {
      drawPixelText(ctx, lines[i], w * 0.5, sy + 62 + i * 12, '#CBD5E1', 1, '#0D131C', 'center');
    }

    if (c.effectText) {
      ctx.fillStyle = '#121A24';
      ctx.fillRect(sx + 10, sy + sh - 36, sw - 20, 26);
      ctx.fillStyle = '#2F4054';
      ctx.fillRect(sx + 10, sy + sh - 36, sw - 20, 1);
      const effLines = wrapPixelText(c.effectText, sw - 32, 1).slice(0, 2);
      for (let i = 0; i < effLines.length; i++) {
        drawPixelText(ctx, effLines[i], w * 0.5, sy + sh - 31 + i * 10, c.accent || '#D4A349', 1, '#0D131C', 'center');
      }
    }
  }
}
