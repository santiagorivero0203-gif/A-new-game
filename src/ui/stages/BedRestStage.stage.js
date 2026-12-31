/**
 * @module BedRestStage
 * @description Diorama interactivo `320×190` de descanso profundo: ventana interior que rota
 * cielo y luz en 1.6 s al elegir hora de despertar (Alba, Ocaso o Noche).
 */
import { BasePixelStage } from './BasePixelStage.js';
import { drawPixelText, drawPixelBevelPanel } from '../../render/PixelStageCanvas.js';
import { expApproach } from '../../render/EasingLut.js';

const PHASES = [
  { id: 'day', label: 'ALBA', sky: '#2C4A6E', sunCol: '#E6D3A3', target: 0.14 },
  { id: 'dusk', label: 'OCASO', sky: '#4A2C3B', sunCol: '#E09F6B', target: 0.62 },
  { id: 'night', label: 'NOCHE', sky: '#0F172A', sunCol: '#CBD5E1', target: 0.86 }
];

export class BedRestStage extends BasePixelStage {
  constructor(host, cfg) {
    super(host, cfg);
    this.selectedIdx = Math.max(0, Math.min(2, cfg.phaseIndex || 0));
    this.transitionProgress = 1;
    this.celestialY = 38;
  }

  selectPhase(idx) {
    this.selectedIdx = Math.max(0, Math.min(2, idx));
    this.transitionProgress = 0;
    this.audioManager?.playClothRustle?.();
  }

  onPointerDown(x, y) {
    if (y >= 112 && y <= 146) {
      if (x < 120) this.selectPhase(0);
      else if (x < 200) this.selectPhase(1);
      else this.selectPhase(2);
    }
  }

  onKeyDown(code) {
    if (code === 'ArrowLeft' || code === 'KeyA') this.selectPhase((this.selectedIdx + 2) % 3);
    if (code === 'ArrowRight' || code === 'KeyD') this.selectPhase((this.selectedIdx + 1) % 3);
  }

  update(dt) {
    super.update(dt);
    this.transitionProgress = Math.min(1, this.transitionProgress + dt / 1.6);
    const targetY = this.selectedIdx === 0 ? 38 : this.selectedIdx === 1 ? 66 : 36;
    this.celestialY = expApproach(this.celestialY, targetY, 3.2, dt);
  }

  render(ctx, w, h) {
    const phase = PHASES[this.selectedIdx];
    ctx.fillStyle = '#0D131C';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#1D222B';
    ctx.fillRect(0, 0, w, 122);
    ctx.fillStyle = '#2B221D';
    ctx.fillRect(0, 122, w, h - 122);

    // Ventana interior con cielo vivo
    drawPixelBevelPanel(ctx, 86, 16, 148, 86, { bg: phase.sky, hi: '#4A3A35', sh: '#0D131C', rivet: '#C8A25A' });
    const sx = 160 + (this.selectedIdx - 1) * 32;
    ctx.fillStyle = phase.sunCol;
    ctx.fillRect(Math.round(sx) - 8, Math.round(this.celestialY) - 8, 16, 16);
    ctx.fillStyle = '#0D131C';
    ctx.fillRect(158, 18, 4, 82);
    ctx.fillRect(88, 57, 144, 4);

    // Haz de luz suave desde la ventana
    ctx.globalAlpha = 0.14;
    ctx.fillStyle = phase.sunCol;
    ctx.beginPath();
    ctx.moveTo(92, 102);
    ctx.lineTo(228, 102);
    ctx.lineTo(256, 178);
    ctx.lineTo(64, 178);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;

    // Cama acogedora a la izquierda
    ctx.fillStyle = '#0D131C';
    ctx.fillRect(18, 118, 60, 42);
    ctx.fillStyle = '#5C381E';
    ctx.fillRect(20, 120, 56, 38);
    ctx.fillStyle = '#E6ECF2';
    ctx.fillRect(24, 124, 16, 12);
    ctx.fillStyle = '#334155';
    ctx.fillRect(42, 124, 30, 28);

    // Selectores interactivos Alba / Ocaso / Noche
    for (let i = 0; i < PHASES.length; i++) {
      const bx = 92 + i * 72;
      const active = i === this.selectedIdx;
      drawPixelBevelPanel(ctx, bx, 116, 64, 24, {
        bg: active ? '#223041' : '#121A24',
        hi: active ? '#D4A349' : '#2F4054',
        sh: '#0D131C',
        rivet: active ? '#D4A349' : null
      });
      drawPixelText(ctx, PHASES[i].label, bx + 32, 124, active ? '#D4A349' : '#94A3B8', 1, '#0D131C', 'center');
    }

    drawPixelText(ctx, this.cfg.title || 'DESCANSO PROFUNDO', 160, 152, '#E6ECF2', 1, '#0D131C', 'center');
    drawPixelText(ctx, 'ELIGE HORA DE DESPERTAR', 160, 166, '#94A3B8', 1, '#0D131C', 'center');
  }
}
