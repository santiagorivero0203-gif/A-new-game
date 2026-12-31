/**
 * @module RackInspectStage
 * @description Diorama interactivo `320×190` para `weapon_rack` y `weapon_shrine` con barrido de luz.
 */
import { BasePixelStage } from './BasePixelStage.js';
import { drawPixelText, wrapPixelText, drawPixelBevelPanel } from '../../render/PixelStageCanvas.js';

export class RackInspectStage extends BasePixelStage {
  constructor(host, cfg) {
    super(host, cfg);
    this.sweep = 0;
  }

  onPointerDown() {
    this.sweep = 0;
    this.audioManager?.playForgeHammer?.(1.06);
  }

  update(dt) {
    super.update(dt);
    this.sweep = (this.sweep + dt * 0.85) % 1;
  }

  render(ctx, w, h) {
    const c = this.cfg;
    ctx.fillStyle = '#0D131C';
    ctx.fillRect(0, 0, w, h);
    drawPixelBevelPanel(ctx, 26, 18, w - 52, h - 36, { bg: '#1B2027', hi: '#9CB3C9', sh: '#0D131C', rivet: '#D4A349' });

    // Hoja de exhibición en soporte horizontal
    ctx.fillStyle = '#4A3A35';
    ctx.fillRect(88, 66, 8, 22);
    ctx.fillRect(224, 66, 8, 22);
    ctx.fillStyle = '#0D131C';
    ctx.fillRect(72, 54, 176, 16);
    ctx.fillStyle = '#9CB3C9';
    ctx.fillRect(74, 56, 172, 12);
    // Empuñadura y guarda
    ctx.fillStyle = '#D4A349';
    ctx.fillRect(102, 50, 8, 24);
    ctx.fillStyle = '#5C381E';
    ctx.fillRect(76, 58, 26, 8);
    // Barrido de luz especular
    const sheenX = Math.round(112 + this.sweep * 124);
    ctx.fillStyle = '#FFF7E0';
    ctx.fillRect(sheenX, 56, 10, 12);

    drawPixelText(ctx, c.title || 'ARMERO', w * 0.5, 28, '#D4A349', 1, '#0D131C', 'center');
    const lines = wrapPixelText(c.plainText || 'Acero templado y equilibrado en el soporte.', w - 88, 1).slice(0, 3);
    for (let i = 0; i < lines.length; i++) {
      drawPixelText(ctx, lines[i], w * 0.5, 104 + i * 12, '#E6ECF2', 1, '#0D131C', 'center');
    }
  }
}
