import { Entity } from './Entity.js';
import { CelSpriteAtlas } from '../render/CelSpriteAtlas.js';

/**
 * @module Tree
 * @description Entidad arbórea regional con 4 estilos por bioma, separación tronco/copa para
 * balanceo orgánico independiente del viento en las hojas sin mover las raíces y motas vivas.
 * La hitbox sólida permanece estrictamente en el tronco inferior.
 * @author Be a Legend Team
 * @version 2.0.0
 */
export class Tree extends Entity {
  /**
   * @param {number} x - Posición X de la esquina superior izquierda del sprite
   * @param {number} y - Posición Y de la esquina superior izquierda del sprite
   * @param {HTMLImageElement|HTMLCanvasElement|Object|null} [spriteOrConfig=null]
   */
  constructor(x, y, spriteOrConfig = null) {
    super(x, y, 84, 98);
    const isCfg = spriteOrConfig && typeof spriteOrConfig === 'object'
      && typeof spriteOrConfig.getContext !== 'function'
      && !('naturalWidth' in spriteOrConfig);

    this.sprite = isCfg ? (spriteOrConfig.sprite || null) : spriteOrConfig;
    this.biome = isCfg ? (spriteOrConfig.biome || 'cave_exit_intro') : 'cave_exit_intro';
    this.variant = isCfg && typeof spriteOrConfig.variant === 'number'
      ? (spriteOrConfig.variant & 3)
      : (Math.abs(Math.round(x / 32) + Math.round(y / 32) * 3) & 3);
    this._windSeed = ((Math.abs(x) * 0.037) + (Math.abs(y) * 0.023)) % (Math.PI * 2);
    this._occludeAlpha = 1.0;

    this.tags.push('solid');
    this.tags.push('prop');
    this.tags.push('tree');

    /**
     * Hitbox restringida ÚNICAMENTE a la base del tronco inferior.
     * Tronco de 24x18 px centrado horizontalmente en la base del sprite.
     */
    this.hitbox = {
      offsetX: 30,
      offsetY: 78,
      width: 24,
      height: 18
    };

    this._hitboxCache.width = this.hitbox.width;
    this._hitboxCache.height = this.hitbox.height;
  }

  /**
   * Asigna textura externa opcional o configuración regional de bioma/variante.
   * @param {HTMLImageElement|HTMLCanvasElement|Object|null} spriteOrConfig
   */
  setSprite(spriteOrConfig) {
    if (
      spriteOrConfig &&
      typeof spriteOrConfig === 'object' &&
      typeof spriteOrConfig.getContext !== 'function' &&
      !('naturalWidth' in spriteOrConfig)
    ) {
      if (spriteOrConfig.biome) this.biome = spriteOrConfig.biome;
      if (typeof spriteOrConfig.variant === 'number') this.variant = spriteOrConfig.variant;
      this.sprite = spriteOrConfig.sprite || null;
      return;
    }
    this.sprite = spriteOrConfig;
  }

  /**
   * Encola en segundo plano el horneado de tronco, trasfondo de copa y copa frontal antes de entrar en cámara.
   */
  warmSprites() {
    if (this.sprite) return;
    const biome = this.biome;
    const variant = this.variant;
    CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getTreeTrunkSprite(biome, variant), true);
    CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getTreeCanopyBackSprite(biome, variant), true);
    CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getTreeCanopySprite(biome, variant), true);
  }

  /**
   * Renderiza el árbol con tronco anclado, trasfondo de ramas y copa superior con desfase de fase al viento.
   * Aplica desvanecimiento suave (`alpha fade`) sobre la copa si Santi camina detrás del dosel.
   * @param {CanvasRenderingContext2D} ctx
   * @param {{x: number, y: number}|null} [playerCenter=null]
   */
  draw(ctx, playerCenter = null) {
    const x = Math.round(this.pos.x);
    const y = Math.round(this.pos.y);
    const t = CelSpriteAtlas.renderClockSec + this._windSeed;
    const backSwayX = Math.round(Math.sin(t * 1.15) * 1.15);
    const backSwayY = Math.round(Math.cos(t * 1.6) * 0.4);
    const frontSwayX = Math.round(Math.sin((t - 0.55) * 1.15 + Math.sin(t * 2.3) * 0.35) * 2.1);
    const frontSwayY = Math.round(Math.cos((t - 0.4) * 1.85) * 0.8);

    // Desvanecimiento suave monumental al entrar en la zona de oclusión detrás de la copa
    const behindCanopy = Boolean(
      playerCenter &&
      playerCenter.x >= x + 8 &&
      playerCenter.x <= x + 76 &&
      playerCenter.y >= y + 4 &&
      playerCenter.y <= y + 78
    );
    const targetAlpha = behindCanopy ? 0.42 : 1.0;
    if (Math.abs(this._occludeAlpha - targetAlpha) > 0.01) {
      this._occludeAlpha += (targetAlpha - this._occludeAlpha) * 0.18;
    } else {
      this._occludeAlpha = targetAlpha;
    }

    if (this.sprite) {
      if (this._occludeAlpha < 0.99) ctx.globalAlpha = this._occludeAlpha;
      ctx.drawImage(this.sprite, x, y, this.width, this.height);
      if (this._occludeAlpha < 0.99) ctx.globalAlpha = 1;
      return;
    }

    const trunk = CelSpriteAtlas.getTreeTrunkSprite(this.biome, this.variant);
    const backCanopy = CelSpriteAtlas.getTreeCanopyBackSprite(this.biome, this.variant);
    const frontCanopy = CelSpriteAtlas.getTreeCanopySprite(this.biome, this.variant);
    if (trunk) ctx.drawImage(trunk, x, y, this.width, this.height);
    if (this._occludeAlpha < 0.99) ctx.globalAlpha = this._occludeAlpha;
    if (backCanopy) ctx.drawImage(backCanopy, x + backSwayX, y + backSwayY, this.width, this.height);
    if (frontCanopy) ctx.drawImage(frontCanopy, x + frontSwayX, y + frontSwayY, this.width, this.height);
    if (this._occludeAlpha < 0.99) ctx.globalAlpha = 1;

    // Partícula viva ocasional desprendiéndose suavemente según especie y bioma
    const v = this.variant & 3;
    const dropCycle = (t * 0.34) % 1;
    const dropColor = this.biome === 'ash_caldera'
      ? (v === 1 ? '#fde047' : '#fb923c')
      : this.biome === 'marsh_of_spores'
        ? (v === 1 ? '#e879f9' : '#5eead4')
        : this.biome === 'astral_citadel'
          ? (v === 1 ? '#38bdf8' : '#e879f9')
          : (v === 1 ? '#fbbf24' : v === 2 ? '#34d399' : v === 3 ? '#fda4af' : '#94db4f');
    const px = Math.round(x + 28 + Math.sin(dropCycle * 6.28 + this._windSeed) * 12);
    const py = Math.round(y + 42 + dropCycle * 44);
    ctx.fillStyle = dropColor;
    ctx.globalAlpha = 0.72 * (1 - dropCycle);
    ctx.fillRect(px, py, 2, 2);
    ctx.globalAlpha = 1;
  }
}
