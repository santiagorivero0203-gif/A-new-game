/**
 * @module SpriteSheetAnimator
 * @description Reproductor determinista Zero-GC de tiras horizontales (SpriteSheets) horneadas
 * en `CelSpriteAtlas`. Soporta duraciones asimétricas por fotograma (`Uint16Array`), modos
 * `loop` / `once` / `pingpong` y eventos por índice de fotograma sin crear closures por frame.
 * @author Be a Legend Team
 * @version 1.0.0
 */

export class SpriteSheetAnimator {
  /**
   * @param {Object} clip
   * @param {number} clip.frameWidth - Ancho de cada fotograma en píxeles
   * @param {number} clip.frameHeight - Alto de cada fotograma en píxeles
   * @param {Array<number>|Uint16Array} clip.durationsMs - Duración en ms de cada fotograma
   * @param {'loop'|'once'|'pingpong'} [clip.mode='loop']
   */
  constructor(clip) {
    this.frameWidth = clip.frameWidth || 48;
    this.frameHeight = clip.frameHeight || 48;
    this.durations = clip.durationsMs instanceof Uint16Array
      ? clip.durationsMs
      : Uint16Array.from(clip.durationsMs || [120]);
    this.frameCount = Math.max(1, this.durations.length);
    this.mode = clip.mode || 'loop';

    this.frameIndex = 0;
    this.elapsedMs = 0;
    this.direction = 1;
    this.finished = false;
    this.playing = true;
    /** @type {number} Índice del último fotograma en el que se disparó un evento (-1 = ninguno) */
    this._lastTriggeredFrame = -1;
  }

  /**
   * Reinicia la reproducción al fotograma inicial.
   * @param {boolean} [autoPlay=true]
   */
  reset(autoPlay = true) {
    this.frameIndex = 0;
    this.elapsedMs = 0;
    this.direction = 1;
    this.finished = false;
    this.playing = Boolean(autoPlay);
    this._lastTriggeredFrame = -1;
  }

  /**
   * Salta directamente a un fotograma fijo (útil para restaurar cofres ya abiertos).
   * @param {number} idx
   */
  setFrame(idx) {
    this.frameIndex = Math.max(0, Math.min(this.frameCount - 1, idx | 0));
    this.elapsedMs = 0;
    this.playing = false;
    this.finished = this.frameIndex === this.frameCount - 1;
    this._lastTriggeredFrame = this.frameIndex;
  }

  /**
   * Avanza el reloj interno y devuelve el índice de fotograma recién alcanzado si cambió (o `-1`).
   * Zero-GC: sin asignaciones ni closures.
   * @param {number} dtSec - Delta de tiempo en segundos
   * @returns {number} Nuevo índice de fotograma si ocurrió transición, o -1
   */
  update(dtSec) {
    if (!this.playing || this.finished || this.frameCount <= 1) return -1;
    const dtMs = Math.min(80, Math.max(0, (dtSec || 0) * 1000));
    this.elapsedMs += dtMs;
    const curDur = this.durations[this.frameIndex] || 100;
    if (this.elapsedMs < curDur) return -1;

    this.elapsedMs -= curDur;
    let next = this.frameIndex + this.direction;

    if (this.mode === 'once') {
      if (next >= this.frameCount) {
        this.frameIndex = this.frameCount - 1;
        this.finished = true;
        this.playing = false;
        return -1;
      }
      this.frameIndex = next;
    } else if (this.mode === 'pingpong') {
      if (next >= this.frameCount) {
        this.direction = -1;
        this.frameIndex = Math.max(0, this.frameCount - 2);
      } else if (next < 0) {
        this.direction = 1;
        this.frameIndex = Math.min(this.frameCount - 1, 1);
      } else {
        this.frameIndex = next;
      }
    } else {
      this.frameIndex = next % this.frameCount;
    }

    if (this.frameIndex !== this._lastTriggeredFrame) {
      this._lastTriggeredFrame = this.frameIndex;
      return this.frameIndex;
    }
    return -1;
  }

  /**
   * Dibuja el fotograma activo desde una tira horizontal (SpriteSheet único) alineado a píxel entero.
   * @param {CanvasRenderingContext2D} ctx
   * @param {HTMLCanvasElement|HTMLImageElement|null} sheet
   * @param {number} dx - Posición destino X
   * @param {number} dy - Posición destino Y
   * @param {number} [scaleX=1]
   * @param {number} [scaleY=1]
   */
  draw(ctx, sheet, dx, dy, scaleX = 1, scaleY = 1) {
    if (!ctx || !sheet) return;
    const fw = this.frameWidth;
    const fh = this.frameHeight;
    const sx = this.frameIndex * fw;
    if (scaleX === 1 && scaleY === 1) {
      ctx.drawImage(sheet, sx, 0, fw, fh, Math.round(dx), Math.round(dy), fw, fh);
      return;
    }
    const dw = Math.max(1, Math.round(fw * scaleX));
    const dh = Math.max(1, Math.round(fh * scaleY));
    const ox = Math.round(dx + (fw - dw) * 0.5);
    const oy = Math.round(dy + (fh - dh));
    ctx.drawImage(sheet, sx, 0, fw, fh, ox, oy, dw, dh);
  }
}
