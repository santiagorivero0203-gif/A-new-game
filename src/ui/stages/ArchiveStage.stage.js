/**
 * @module ArchiveStage
 * @description Diorama interactivo `320×190` para `bookshelf`, `wooden_table`, `elixir_shelf` y `rumor_board`.
 * Permite seleccionar lomos/notas clavadas con clic/touch/teclado.
 */
import { BasePixelStage } from './BasePixelStage.js';
import { drawPixelText, wrapPixelText, drawPixelBevelPanel } from '../../render/PixelStageCanvas.js';

export class ArchiveStage extends BasePixelStage {
  constructor(host, cfg) {
    super(host, cfg);
    this.selected = 0;
    const baseText = cfg.plainText || 'Notas antiguas y registros de la región.';
    this.items = Array.isArray(cfg.entries) && cfg.entries.length > 0
      ? cfg.entries
      : [
          { label: 'TOMO I', text: baseText },
          { label: 'NOTAS', text: 'Las cuatro grutas custodian minerales para templar la Espada del Alba.' },
          { label: 'MAPA', text: 'Consulta las atalayas y obeliscos para revelar pasos ocultos.' }
        ];
  }

  onPointerDown(x, y) {
    if (y >= 26 && y <= 84) {
      const idx = Math.floor((x - 28) / 88);
      if (idx >= 0 && idx < this.items.length) {
        this.selected = idx;
        this.audioManager?.playPaperTurn?.();
      }
    }
  }

  onKeyDown(code) {
    if (code === 'ArrowLeft' || code === 'KeyA') {
      this.selected = (this.selected + this.items.length - 1) % this.items.length;
      this.audioManager?.playPaperTurn?.();
    } else if (code === 'ArrowRight' || code === 'KeyD') {
      this.selected = (this.selected + 1) % this.items.length;
      this.audioManager?.playPaperTurn?.();
    }
  }

  render(ctx, w, h) {
    ctx.fillStyle = '#0D131C';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#1B1815';
    ctx.fillRect(10, 10, w - 20, h - 20);
    drawPixelText(ctx, this.cfg.title || 'ARCHIVO', w * 0.5, 16, '#D4A349', 1, '#0D131C', 'center');

    const count = Math.min(3, this.items.length);
    for (let i = 0; i < count; i++) {
      const bx = 28 + i * 90;
      const active = i === this.selected;
      drawPixelBevelPanel(ctx, bx, 30, 82, 48, {
        bg: active ? '#2C2422' : '#192330',
        hi: active ? '#D4A349' : '#2F4054',
        sh: '#0D131C',
        rivet: '#C8A25A'
      });
      drawPixelText(ctx, this.items[i].label, bx + 41, 50, active ? '#D4A349' : '#94A3B8', 1, '#0D131C', 'center');
    }

    drawPixelBevelPanel(ctx, 24, 92, w - 48, 78, { bg: '#EAE2D3', hi: '#FFF7E0', sh: '#2B241D', rivet: '#C8A25A' });
    const entry = this.items[this.selected] || this.items[0];
    const lines = wrapPixelText(entry.text, w - 76, 1).slice(0, 5);
    for (let i = 0; i < lines.length; i++) {
      drawPixelText(ctx, lines[i], 38, 104 + i * 12, '#2B241D', 1, null, 'left');
    }
  }
}
