import { Entity } from './Entity.js';
import { CelSpriteAtlas } from '../render/CelSpriteAtlas.js';

/**
 * @module House
 * @description Entidad arquitectónica regional con 4 estilos por bioma × 4 oficios
 * (`cottage`, `forge`, `alchemist`, `civic`), animaciones ambientales vivas Zero-GC
 * (humo ascendente de chimeneas, brasas de herrería, burbujas alquímicas, estandartes
 * y cristales estelares) y Y-Sorting estricto restringido a los cimientos.
 * @author Be a Legend Team
 * @version 2.0.0
 */
export class House extends Entity {
  /**
   * @param {number} x - Posición X de la esquina superior izquierda
   * @param {number} y - Posición Y de la esquina superior izquierda
   * @param {HTMLImageElement|HTMLCanvasElement|Object|null} [spriteOrConfig=null]
   */
  constructor(x, y, spriteOrConfig = null) {
    super(x, y, 168, 152);
    const isCfg = spriteOrConfig && typeof spriteOrConfig === 'object'
      && typeof spriteOrConfig.getContext !== 'function'
      && !('naturalWidth' in spriteOrConfig);

    this.sprite = isCfg ? (spriteOrConfig.sprite || null) : spriteOrConfig;
    this.biome = isCfg ? (spriteOrConfig.biome || 'cave_exit_intro') : 'cave_exit_intro';
    this.buildingType = isCfg ? (spriteOrConfig.buildingType || 'cottage') : 'cottage';
    this.label = isCfg ? (spriteOrConfig.label || null) : null;
    // Perfil real de altura arquitectónica 2.5D (cottage baja, talleres medios, cívicas altas de 2 pisos)
    const autoProfile = this.buildingType === 'civic' ? 'tall' : (this.buildingType === 'cottage' ? 'low' : 'standard');
    this.storyProfile = (isCfg && spriteOrConfig.storyProfile) ? spriteOrConfig.storyProfile : autoProfile;
    const targetW = this.storyProfile === 'tall' ? 176 : (this.storyProfile === 'low' ? 156 : 168);
    const targetH = this.storyProfile === 'tall' ? 186 : (this.storyProfile === 'low' ? 136 : 152);
    this.pos.x = x - Math.round((targetW - 168) * 0.5);
    this.pos.y = y - (targetH - 152);
    this.width = targetW;
    this.height = targetH;
    this._phase = ((Math.abs(x) * 13 + Math.abs(y) * 7) % 100) * 0.0628;

    this.tags.push('solid');
    this.tags.push('prop');
    this.tags.push('house');

    /**
     * Hitbox restringida ÚNICAMENTE a los cimientos y muros de la base (anclada al suelo real).
     */
    const hbW = Math.round(targetW - 28);
    const hbH = 54;
    this.hitbox = {
      offsetX: 14,
      offsetY: targetH - hbH - 6,
      width: hbW,
      height: hbH
    };

    this._hitboxCache.width = this.hitbox.width;
    this._hitboxCache.height = this.hitbox.height;
  }

  /**
   * Asigna textura o configuración de bioma/tipo arquitectónico.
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
      if (spriteOrConfig.buildingType) this.buildingType = spriteOrConfig.buildingType;
      this.sprite = spriteOrConfig.sprite || null;
      return;
    }
    this.sprite = spriteOrConfig;
  }

  /**
   * Encola en segundo plano el horneado de la fachada de este edificio antes de que entre en cámara.
   */
  warmSprites() {
    if (this.sprite) return;
    const biome = this.biome;
    const buildingType = this.buildingType;
    CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getHouseSprite(biome, buildingType), true);
  }

  /**
   * Renderiza el edificio regional horneado y anima chimeneas, fraguas, calderos y estandartes.
   * @param {CanvasRenderingContext2D} ctx
   */
  draw(ctx) {
    const x = Math.round(this.pos.x);
    const y = Math.round(this.pos.y);
    const t = CelSpriteAtlas.renderClockSec + this._phase;

    const img = this.sprite || CelSpriteAtlas.getHouseSprite(this.biome, this.buildingType);
    if (img) {
      ctx.drawImage(img, x, y, this.width, this.height);
    }

    // Escala proporcional respecto al plano base 168x152 para alinear ventanas/chimeneas en perfiles low/tall
    const sx = this.width / 168;
    const sy = this.height / 152;

    // 1. Calidez pulsante en ventanas y buhardillas (Zero-GC hex + globalAlpha)
    const winAlpha = 0.14 + Math.sin(t * 2.6) * 0.08;
    ctx.fillStyle = this.biome === 'marsh_of_spores'
      ? '#5eead4'
      : this.biome === 'astral_citadel'
        ? '#e879f9'
        : '#fde047';
    ctx.globalAlpha = winAlpha;
    if (this.buildingType === 'civic') {
      ctx.fillRect(Math.round(x + 38 * sx), Math.round(y + 90 * sy), Math.round(18 * sx), Math.round(18 * sy));
      ctx.fillRect(Math.round(x + 112 * sx), Math.round(y + 90 * sy), Math.round(18 * sx), Math.round(18 * sy));
    } else if (this.buildingType === 'forge') {
      ctx.fillRect(Math.round(x + 76 * sx), Math.round(y + 90 * sy), Math.round(24 * sx), Math.round(18 * sy));
    } else {
      ctx.fillRect(Math.round(x + 98 * sx), Math.round(y + 90 * sy), Math.round(28 * sx), Math.round(18 * sy));
      if (this.buildingType === 'cottage') {
        ctx.fillRect(Math.round(x + 78 * sx), Math.round(y + 44 * sy), Math.round(12 * sx), Math.round(10 * sy));
      } else if (this.buildingType === 'alchemist') {
        ctx.fillRect(Math.round(x + 75 * sx), Math.round(y + 38 * sy), Math.round(18 * sx), Math.round(14 * sy));
      }
    }

    // 2. Volutas de humo o vapor alquímico desde chimeneas integradas
    if (this.buildingType === 'cottage' || this.buildingType === 'forge' || this.buildingType === 'alchemist') {
      const chimX = x + Math.round((this.buildingType === 'forge' ? 130 : this.buildingType === 'alchemist' ? 127 : 125) * sx);
      const chimY = y + Math.round((this.buildingType === 'forge' ? 4 : this.buildingType === 'alchemist' ? 7 : 6) * sy);
      for (let i = 0; i < 3; i++) {
        const cycle = (t * 0.55 + i * 0.33) % 1;
        const px = Math.round(chimX + Math.sin(cycle * 6.28 + i) * 3.2);
        const py = Math.round(chimY - cycle * 18);
        const size = cycle < 0.4 ? 4 : cycle < 0.75 ? 5 : 3;
        ctx.globalAlpha = (1 - cycle) * 0.52;
        if (this.buildingType === 'alchemist') {
          ctx.fillStyle = this.biome === 'ash_caldera' ? '#fb923c' : '#5eead4';
        } else {
          ctx.fillStyle = '#e2e8f0';
        }
        ctx.fillRect(px, py, size, size);
      }
    }

    // 3. Animaciones vivas específicas de oficio o bioma
    if (this.buildingType === 'forge') {
      const sparkOn = Math.floor(t * 5) % 2 === 0;
      ctx.globalAlpha = 1;
      ctx.fillStyle = sparkOn ? '#fde047' : '#f97316';
      ctx.fillRect(Math.round(x + 124 * sx), Math.round(y + 11 * sy), Math.round(14 * sx), 3);
      ctx.globalAlpha = 0.22 + Math.sin(t * 4.2) * 0.1;
      ctx.fillStyle = '#fb923c';
      ctx.fillRect(Math.round(x + 122 * sx), Math.round(y + 104 * sy), Math.round(22 * sx), Math.round(24 * sy));
      for (let s = 0; s < 2; s++) {
        const sc = (t * 1.4 + s * 0.5) % 1;
        const px = Math.round(x + 133 * sx + Math.cos(s * 2 + sc * 3) * 7 * sc);
        const py = Math.round(y + 122 * sy - sc * 14);
        ctx.globalAlpha = 1 - sc;
        ctx.fillStyle = '#fde047';
        ctx.fillRect(px, py, 2, 2);
      }
    } else if (this.buildingType === 'alchemist') {
      const swing = Math.round(Math.sin(t * 3.1) * 1.5);
      ctx.globalAlpha = 1;
      ctx.fillStyle = this.biome === 'astral_citadel' ? '#e879f9' : '#4ade80';
      ctx.fillRect(Math.round(x + 81 * sx) + swing, Math.round(y + 83 * sy), 6, 4);
      const bub = (t * 0.9) % 1;
      ctx.globalAlpha = 1 - bub;
      ctx.fillStyle = '#a855f7';
      ctx.fillRect(Math.round(x + 83 * sx), Math.round(y + 76 * sy - bub * 10), 2, 2);
    } else if (this.buildingType === 'civic') {
      const wave = Math.round(Math.sin(t * 3.6) * 1.5);
      const bannerColor = this.biome === 'ash_caldera' ? '#f97316'
        : this.biome === 'marsh_of_spores' ? '#2dd4bf'
          : this.biome === 'astral_citadel' ? '#a855f7' : '#b45309';
      ctx.globalAlpha = 1;
      ctx.fillStyle = bannerColor;
      ctx.fillRect(Math.round(x + 25 * sx) + wave, Math.round(y + 77 * sy), 6, Math.round(16 * sy));
      ctx.fillRect(Math.round(x + 137 * sx) + wave, Math.round(y + 77 * sy), 6, Math.round(16 * sy));
      ctx.fillStyle = '#fde047';
      ctx.fillRect(Math.round(x + 26 * sx) + wave, Math.round(y + 91 * sy), 4, 2);
      ctx.fillRect(Math.round(x + 138 * sx) + wave, Math.round(y + 91 * sy), 4, 2);
    }

    if (this.biome === 'astral_citadel') {
      const floatY = Math.round(Math.sin(t * 2.4) * 2.2);
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#e879f9';
      ctx.fillRect(Math.round(x + 82 * sx), Math.round(y + 5 * sy) + floatY, 4, 7);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(Math.round(x + 83 * sx), Math.round(y + 7 * sy) + floatY, 2, 3);
    }

    ctx.globalAlpha = 1;
  }
}
