/**
 * @module CampfireStage
 * @description Diorama interactivo `320×190` de Fogata del Campamento con disco solar y
 * `hold_charge_release` opcional para avivar brasas (bono de +10% regen energía en `gold`).
 */
import { BasePixelStage } from './BasePixelStage.js';
import { drawPixelText, wrapPixelText, drawPixelBevelPanel } from '../../render/PixelStageCanvas.js';
import { CelSpriteAtlas } from '../../render/CelSpriteAtlas.js';
import { expApproach } from '../../render/EasingLut.js';

export class CampfireStage extends BasePixelStage {
  constructor(host, cfg) {
    super(host, cfg);
    this.dialAngle = ((cfg.phaseIndex || 0) / 3) * Math.PI * 2;
    this.dialTargetAngle = this.dialAngle;
    this.holding = false;
    this.charge = 0;
    this.lastGrade = null;
  }

  rotateDial() {
    this.dialTargetAngle += (Math.PI * 2) / 3;
  }

  onPointerDown(x) {
    if (x < 175) {
      this.holding = true;
      this.charge = 0;
    } else {
      this.rotateDial();
      this.audioManager?.playLockClick?.();
    }
  }

  onPointerUp() {
    if (!this.holding) return;
    this.holding = false;
    const grade = this.qteEngine ? this.qteEngine.evaluateHoldRelease(this.charge) : (this.charge >= 0.7 && this.charge <= 0.88 ? 'gold' : 'silver');
    this.lastGrade = grade;
    this.audioManager?.playForgeAmbienceFocus?.();
    if (typeof this.cfg.onStokeResult === 'function') this.cfg.onStokeResult(grade);
    this.charge = 0;
  }

  onKeyDown(code) {
    if (code === 'Space') {
      if (!this.holding) {
        this.holding = true;
        this.charge = 0;
      }
    }
  }

  onKeyUp(code) {
    if (code === 'Space') this.onPointerUp();
  }

  update(dt) {
    super.update(dt);
    this.dialAngle = expApproach(this.dialAngle, this.dialTargetAngle, 9.5, dt);
    if (this.holding) {
      this.charge = Math.min(1, this.charge + dt * 0.92);
    }
  }

  render(ctx, w, h) {
    ctx.fillStyle = '#0D131C';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#131D2B';
    ctx.fillRect(0, 0, w, 126);
    ctx.fillStyle = '#94A3B8';
    for (let i = 0; i < 14; i++) {
      const sx = (i * 47 + 19) % w;
      const sy = 10 + ((i * 23) % 72);
      if (Math.sin(this.clock * 2 + i) > -0.3) ctx.fillRect(sx, sy, 1, 1);
    }
    ctx.fillStyle = '#1E2733';
    ctx.fillRect(0, 126, w, h - 126);
    ctx.fillStyle = '#2A3442';
    ctx.fillRect(0, 126, w, 4);

    const cx = 104;
    const cy = 128;
    const rad = 58 + Math.sin(this.clock * 5.2) * 4 + this.charge * 18;
    // Halo radial cuantizado Zero-GC (sin createRadialGradient)
    this.drawSteppedGlow(ctx, cx, cy - 8, rad, '#E06D3B', 0.24 + this.charge * 0.14);

    const strip = CelSpriteAtlas.getCampfireStrip();
    const fIdx = Math.floor(this.clock * (8 + this.charge * 8)) & 3;
    if (strip) {
      ctx.drawImage(strip, fIdx * 48, 0, 48, 48, cx - 48, cy - 58, 96, 96);
    }
    for (let i = 0; i < 8; i++) {
      const p = (this.clock * (0.45 + (i % 3) * 0.15) + i * 0.19) % 1;
      const ex = Math.round(cx + Math.sin(this.clock * 3.1 + i * 1.7) * (8 + p * 14));
      const ey = Math.round(cy - 18 - p * (60 + this.charge * 22));
      ctx.fillStyle = i % 2 === 0 ? '#FFF7E0' : '#E06D3B';
      ctx.fillRect(ex, ey, 2, 2);
    }

    // Barra de avivado hold_charge_release
    const bx = 38;
    const by = 152;
    const bw = 132;
    ctx.fillStyle = '#0D131C';
    ctx.fillRect(bx, by, bw, 10);
    ctx.fillStyle = '#192330';
    ctx.fillRect(bx + 1, by + 1, bw - 2, 8);
    // Zona dulce [0.72..0.86] expandida con asistencia
    const halfW = this.qteEngine ? this.qteEngine.getEffectiveWindow(0.07) : 0.07;
    const swX = Math.round(bx + 1 + (0.79 - halfW) * (bw - 2));
    const swW = Math.round(halfW * 2 * (bw - 2));
    ctx.fillStyle = '#34D399';
    ctx.fillRect(swX, by + 1, Math.max(6, swW), 8);
    if (this.charge > 0) {
      ctx.fillStyle = '#D4A349';
      ctx.fillRect(bx + 1, by + 2, Math.round(this.charge * (bw - 2)), 6);
    }
    const hint = this.lastGrade === 'gold'
      ? 'BRASAS AL MAX (+10% ENERGIA)'
      : 'MANTEN FOGATA PARA AVIVAR';
    drawPixelText(ctx, hint, cx, 168, this.lastGrade === 'gold' ? '#6EE7B7' : '#94A3B8', 1, '#0D131C', 'center');

    // Disco solar mecánico a la derecha
    const dx = 236;
    const dy = 92;
    drawPixelBevelPanel(ctx, dx - 54, 24, 108, 138, { bg: '#151E2A', hi: '#2F4054', sh: '#0D131C', rivet: '#C8A25A' });
    drawPixelText(ctx, 'RELOJ SOLAR', dx, 33, '#D4A349', 1, '#0D131C', 'center');
    ctx.strokeStyle = '#2F4054';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(dx, dy, 30, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#C8A25A';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(dx, dy, 24, 0, Math.PI * 2);
    ctx.stroke();

    const icons = [
      { off: -Math.PI * 0.5, col: '#E6D3A3' },
      { off: Math.PI / 6, col: '#E06D3B' },
      { off: (Math.PI * 5) / 6, col: '#93C5FD' }
    ];
    for (let i = 0; i < icons.length; i++) {
      const a = icons[i].off - this.dialAngle;
      const ix = Math.round(dx + Math.cos(a) * 24);
      const iy = Math.round(dy + Math.sin(a) * 24);
      ctx.fillStyle = '#0D131C';
      ctx.fillRect(ix - 4, iy - 4, 8, 8);
      ctx.fillStyle = icons[i].col;
      ctx.fillRect(ix - 3, iy - 3, 6, 6);
    }
    ctx.fillStyle = '#FFF7E0';
    ctx.fillRect(dx - 2, dy - 35, 4, 6);

    drawPixelText(ctx, this.cfg.title || 'HOGUERA', cx, 20, '#E6D3A3', 1, '#0D131C', 'center');
    const infoLines = wrapPixelText(this.cfg.plainText || '', 96, 1).slice(0, 2);
    for (let i = 0; i < infoLines.length; i++) {
      drawPixelText(ctx, infoLines[i], dx, 134 + i * 10, '#CBD5E1', 1, '#0D131C', 'center');
    }
  }
}
