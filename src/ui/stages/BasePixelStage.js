/**
 * @module BasePixelStage
 * @description Clase base reutilizable para dioramas interactivos pixel-art `320×190`
 * montados dentro de `ObjectActionModal` v3.
 * Proporciona helpers Zero-GC (luz radial cuantizada sin `createRadialGradient`) y
 * hooks unificados de puntero, táctil y teclado.
 * @author Be a Legend Team
 * @version 1.0.0
 */

export class BasePixelStage {
  /**
   * @param {Object} host - Referencia a `ObjectActionModal`
   * @param {Object} cfg - Configuración de escena y dependencias del motor
   */
  constructor(host, cfg = {}) {
    this.host = host;
    this.cfg = cfg;
    this.clock = 0;
    this.openAnim = 0;
    this.qteEngine = cfg.qteEngine || null;
    this.audioManager = cfg.audioManager || null;
  }

  init() {}
  update(dt) {
    this.clock += dt;
    this.openAnim = Math.min(1, this.openAnim + dt * 4.2);
  }
  render(_ctx, _w, _h) {}
  onPointerDown(_x, _y) {}
  onPointerMove(_x, _y) {}
  onPointerUp(_x, _y) {}
  onKeyDown(_code) {}
  onKeyUp(_code) {}
  destroy() {}

  /**
   * Dibuja un halo radial cuantizado en 3 bandas discretas (Zero-GC, sin `createRadialGradient`).
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} cx
   * @param {number} cy
   * @param {number} radius
   * @param {string} color
   * @param {number} [alpha=0.22]
   */
  drawSteppedGlow(ctx, cx, cy, radius, color, alpha = 0.22) {
    const prevA = ctx.globalAlpha;
    ctx.fillStyle = color;
    const rx = Math.round(cx);
    const ry = Math.round(cy);
    const r = Math.round(radius);
    ctx.globalAlpha = alpha * 0.45;
    ctx.beginPath();
    ctx.arc(rx, ry, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = alpha * 0.75;
    ctx.beginPath();
    ctx.arc(rx, ry, Math.round(r * 0.62), 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(rx, ry, Math.round(r * 0.32), 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = prevA;
  }
}
