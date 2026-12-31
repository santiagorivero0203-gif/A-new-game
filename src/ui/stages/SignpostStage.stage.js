/**
 * @module SignpostStage
 * @description Diorama interactivo `320×190` de Poste de Rutas en madera tallada con hojas al viento.
 */
import { BasePixelStage } from './BasePixelStage.js';
import { drawPixelText, wrapPixelText } from '../../render/PixelStageCanvas.js';
import { easeOutBack } from '../../render/EasingLut.js';

export class SignpostStage extends BasePixelStage {
  constructor(host, cfg) {
    super(host, cfg);
    this.swayImpulse = 0;
  }

  onPointerDown() {
    this.swayImpulse = 3.2;
    this.audioManager?.playWoodCreak?.();
  }

  update(dt) {
    super.update(dt);
    if (this.swayImpulse > 0) this.swayImpulse = Math.max(0, this.swayImpulse - dt * 4.5);
  }

  render(ctx, w, h) {
    const c = this.cfg;
    ctx.fillStyle = '#0D131C';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#121D2B';
    ctx.fillRect(0, 0, w, 124);
    ctx.fillStyle = '#182738';
    ctx.fillRect(0, 74, w, 50);
    ctx.fillStyle = '#14202D';
    for (let x = 0; x < w; x += 18) {
      const hillH = 14 + ((x * 7) % 18);
      ctx.fillRect(x, 124 - hillH, 20, hillH);
    }
    ctx.fillStyle = '#25352E';
    ctx.fillRect(0, 124, w, h - 124);
    ctx.fillStyle = '#3A2E25';
    ctx.fillRect(0, 148, w, 42);
    ctx.fillStyle = '#4B3B2E';
    ctx.fillRect(0, 152, w, 14);

    const popY = Math.round((1 - easeOutBack(this.openAnim)) * 18);
    const sway = Math.round(Math.sin(this.clock * (1.4 + this.swayImpulse * 2)) * (1 + this.swayImpulse * 0.7));
    const postX = 148 + sway;

    ctx.fillStyle = 'rgba(8, 12, 18, 0.55)';
    ctx.fillRect(postX - 18, 168, 60, 10);
    ctx.fillStyle = '#0D131C';
    ctx.fillRect(postX - 8, 160, 40, 14);
    ctx.fillStyle = '#334155';
    ctx.fillRect(postX - 6, 162, 14, 10);
    ctx.fillRect(postX + 16, 163, 14, 9);

    ctx.fillStyle = '#0D131C';
    ctx.fillRect(postX, 14 + popY, 24, 154);
    ctx.fillStyle = '#5C381E';
    ctx.fillRect(postX + 2, 16 + popY, 20, 150);
    ctx.fillStyle = '#7A4E2D';
    ctx.fillRect(postX + 3, 16 + popY, 10, 150);
    ctx.fillStyle = '#9E6B40';
    ctx.fillRect(postX + 4, 17 + popY, 3, 148);
    ctx.fillStyle = '#C8A25A';
    ctx.fillRect(postX, 13 + popY, 24, 3);

    const topW = 224;
    const topX = Math.round((w - topW) * 0.5) + sway;
    this._drawWoodPlank(ctx, topX, 22 + popY, topW, 24, 0);
    drawPixelText(ctx, c.title || 'POSTE DE RUTAS', w * 0.5 + sway, 30 + popY, '#F5E8CE', 1, '#2B190D', 'center');

    const routes = (c.routeLines || []).slice(0, 3);
    for (let i = 0; i < routes.length; i++) {
      const line = routes[i];
      const py = 54 + popY + i * 33;
      const dir = line.includes('←') ? -1 : (line.includes('→') ? 1 : 0);
      const pw = 266;
      const px = Math.round((w - pw) * 0.5) + dir * 6 + sway;
      this._drawWoodPlank(ctx, px, py, pw, 28, dir);
      const wrapped = wrapPixelText(line, pw - 26, 1).slice(0, 2);
      if (wrapped.length === 1) {
        drawPixelText(ctx, wrapped[0], px + pw * 0.5, py + 11, '#F5E8CE', 1, '#2B190D', 'center');
      } else {
        drawPixelText(ctx, wrapped[0], px + pw * 0.5, py + 6, '#F5E8CE', 1, '#2B190D', 'center');
        drawPixelText(ctx, wrapped[1], px + pw * 0.5, py + 16, '#E6D3A3', 1, '#2B190D', 'center');
      }
    }

    // Hojas / polen al viento
    ctx.fillStyle = '#D4A349';
    for (let i = 0; i < 6; i++) {
      const mx = Math.round(((i * 59 + this.clock * 14) % (w - 12)) + 6);
      const my = Math.round(28 + ((i * 37) % 120) + Math.sin(this.clock * 1.8 + i) * 5);
      ctx.fillRect(mx, my, 2, 2);
    }
  }

  _drawWoodPlank(ctx, x, y, w, h, dir = 0) {
    const rx = Math.round(x);
    const ry = Math.round(y);
    ctx.fillStyle = 'rgba(8, 12, 18, 0.48)';
    ctx.fillRect(rx + 2, ry + 3, w, h);
    ctx.fillStyle = '#0D131C';
    ctx.fillRect(rx, ry, w, h);
    if (dir > 0) {
      ctx.fillRect(rx + w, ry + 4, 4, h - 8);
      ctx.fillRect(rx + w + 4, ry + 8, 4, h - 16);
    } else if (dir < 0) {
      ctx.fillRect(rx - 4, ry + 4, 4, h - 8);
      ctx.fillRect(rx - 8, ry + 8, 4, h - 16);
    }
    ctx.fillStyle = '#6B4223';
    ctx.fillRect(rx + 2, ry + 2, w - 4, h - 4);
    ctx.fillStyle = '#8A5A32';
    ctx.fillRect(rx + 2, ry + 2, w - 4, 6);
    ctx.fillStyle = '#B07D4F';
    ctx.fillRect(rx + 3, ry + 2, w - 6, 2);
    ctx.fillStyle = '#4B2D17';
    ctx.fillRect(rx + 2, ry + h - 5, w - 4, 3);
    ctx.fillStyle = '#C8A25A';
    ctx.fillRect(rx + 6, ry + Math.floor(h * 0.5) - 1, 2, 2);
    ctx.fillRect(rx + w - 8, ry + Math.floor(h * 0.5) - 1, 2, 2);
  }
}
