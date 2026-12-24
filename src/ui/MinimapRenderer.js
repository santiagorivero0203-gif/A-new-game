/**
 * @module MinimapRenderer
 * @description Renderizador de Minimapa táctico autónomo (Zero-Coupling) con horneado estático
 * 1px/tile, Niebla de Guerra comprimida en Bitset `Uint32Array` y actualización dosificada (~12 Hz).
 *
 * Principios de arquitectura:
 * - No importa Tilemap, Player, Enemy, ChunkManager ni WorldMemoryStore.
 * - Recibe datos planos (`grid`, dimensiones, paleta opcional) y una lista reciclada de marcadores.
 * - Soporta colapso por toque/clic (`toggleCollapsed`) para pantallas móviles reducidas.
 *
 * @author Be a Legend Team
 * @version 1.0.0
 */
export class MinimapRenderer {
  /**
   * @param {HTMLCanvasElement|null} [canvas=null] - Elemento `<canvas>` del HUD
   * @param {HTMLElement|null} [wrapperEl=null] - Contenedor DOM interactivo para colapsar
   * @param {Object} [options]
   * @param {number} [options.refreshInterval=0.082] - Intervalo de refresco (~12 Hz)
   * @param {number} [options.chunkSize=8] - Tiles por chunk de Niebla de Guerra
   * @param {number} [options.viewRadiusTiles=26] - Radio de tiles visibles alrededor del jugador
   */
  constructor(canvas = null, wrapperEl = null, options = {}) {
    this.canvas = canvas;
    this.ctx = (canvas && typeof canvas.getContext === 'function') ? canvas.getContext('2d') : null;
    this.wrapperEl = wrapperEl;
    this.refreshInterval = options.refreshInterval ?? 0.165;
    this.chunkSize = options.chunkSize ?? 8;
    this.viewRadiusTiles = options.viewRadiusTiles ?? 26;

    this.cols = 0;
    this.rows = 0;
    this.tileSize = 32;
    this.chunkCols = 0;
    this.chunkRows = 0;
    /** @type {Uint32Array|null} Bitset comprimido de chunks explorados */
    this.exploredBitset = null;

    this._terrainCanvas = null;
    this._terrainCtx = null;
    this._renderAccum = 0;
    this._dirty = true;
    this._lastRevealTileX = -9999;
    this._lastRevealTileY = -9999;
    this.collapsed = false;
    this.disableClickCollapse = Boolean(options.disableClickCollapse);

    if (this.wrapperEl && typeof this.wrapperEl.addEventListener === 'function' && !this.disableClickCollapse) {
      this._onToggleClick = (e) => {
        e.stopPropagation();
        this.toggleCollapsed();
      };
      this.wrapperEl.addEventListener('click', this._onToggleClick);
      this.wrapperEl.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
    }
  }

  /**
   * Alterna entre modo expandido (radar visual) y modo compacto en móvil.
   * @param {boolean} [forceState]
   */
  toggleCollapsed(forceState) {
    this.collapsed = forceState !== undefined ? Boolean(forceState) : !this.collapsed;
    if (this.wrapperEl && this.wrapperEl.classList) {
      this.wrapperEl.classList.toggle('is-collapsed', this.collapsed);
    }
    if (!this.collapsed) {
      this._dirty = true;
    }
  }

  /**
   * Convierte un color `#rrggbb` en tupla `[r, g, b]` sin asignaciones en bucle.
   * @private
   */
  _hexToRgb(hex, fallback) {
    if (typeof hex !== 'string' || hex[0] !== '#' || (hex.length !== 7 && hex.length !== 4)) {
      return fallback;
    }
    if (hex.length === 4) {
      return [
        parseInt(hex[1] + hex[1], 16),
        parseInt(hex[2] + hex[2], 16),
        parseInt(hex[3] + hex[3], 16)
      ];
    }
    return [
      parseInt(hex.slice(1, 3), 16),
      parseInt(hex.slice(3, 5), 16),
      parseInt(hex.slice(5, 7), 16)
    ];
  }

  /**
   * Construye una tabla LUT plana de colores (tiles 0..6) reciclando la paleta activa del bioma.
   * @private
   */
  _buildPaletteLut(palette = null) {
    const pal = palette || {};
    return [
      this._hexToRgb(pal.grassBase, [46, 138, 66]),   // 0: Césped / Suelo bioma
      this._hexToRgb(pal.dirtBase, [154, 102, 66]),   // 1: Sendero / Tierra / Ceniza
      this._hexToRgb(pal.cliffFace, [51, 65, 85]),    // 2: Acantilado / Muro sólido
      this._hexToRgb(pal.waterBase, [14, 116, 194]),  // 3: Agua / Magma / Vacío
      this._hexToRgb(pal.bridgeBase, [146, 64, 14]),  // 4: Puente / Pasarela
      this._hexToRgb(pal.plazaBase, [148, 163, 184]), // 5: Plaza / Cristal
      this._hexToRgb(pal.plazaGold, [212, 163, 73])   // 6: Escalinata / Rampa 2.5D
    ];
  }

  /**
   * Hornea una sola vez el bitmap estático del terreno (1 píxel por tile) con relieve topográfico 2.5D
   * e inicializa la Niebla de Guerra.
   * @param {Array<Array<number>>} grid - Matriz 2D de tiles
   * @param {number} cols
   * @param {number} rows
   * @param {number} [tileSize=32]
   * @param {Object|null} [palette=null] - Paleta plana reciclada (`Tilemap.getActivePalette()`)
   * @param {Uint32Array|Array<number>|null} [restoredMask=null]
   * @param {Uint8Array|null} [elevationGrid=null] - Capa opcional de alturas 2.5D (`0..3`) para sombreado topográfico
   */
  setMapData(grid, cols, rows, tileSize = 32, palette = null, restoredMask = null, elevationGrid = null) {
    this.cols = Math.max(1, cols | 0);
    this.rows = Math.max(1, rows | 0);
    this.tileSize = Math.max(8, tileSize || 32);

    this.chunkCols = Math.ceil(this.cols / this.chunkSize);
    this.chunkRows = Math.ceil(this.rows / this.chunkSize);
    const totalChunks = this.chunkCols * this.chunkRows;
    const neededWords = Math.max(1, Math.ceil(totalChunks / 32));
    this.exploredBitset = new Uint32Array(neededWords);

    if (restoredMask && restoredMask.length === neededWords) {
      this.exploredBitset.set(restoredMask);
    }

    if (typeof document !== 'undefined') {
      if (!this._terrainCanvas) {
        this._terrainCanvas = document.createElement('canvas');
        this._terrainCtx = this._terrainCanvas.getContext('2d');
      }
      this._terrainCanvas.width = this.cols;
      this._terrainCanvas.height = this.rows;

      if (this._terrainCtx && Array.isArray(grid) && typeof this._terrainCtx.createImageData === 'function') {
        const lut = this._buildPaletteLut(palette);
        const img = this._terrainCtx.createImageData(this.cols, this.rows);
        const data = img.data;
        const hasElev = Boolean(elevationGrid && elevationGrid.length === this.cols * this.rows);
        for (let r = 0; r < this.rows; r++) {
          const rowArr = grid[r];
          for (let c = 0; c < this.cols; c++) {
            const tileId = rowArr ? (rowArr[c] ?? 0) : 0;
            const rgb = lut[tileId] || lut[0];
            let boost = 0;
            if (hasElev && tileId !== 2 && tileId !== 3 && tileId !== 6) {
              const e = elevationGrid[r * this.cols + c];
              if (e === 2) boost = 18;
              else if (e >= 3) boost = 34;
              // Oscurecer borde sur del desnivel para lectura topográfica instantánea
              if (e >= 2 && r < this.rows - 1 && elevationGrid[(r + 1) * this.cols + c] < e) {
                boost = -22;
              }
            }
            const idx = (r * this.cols + c) * 4;
            data[idx] = Math.max(0, Math.min(255, rgb[0] + boost));
            data[idx + 1] = Math.max(0, Math.min(255, rgb[1] + boost));
            data[idx + 2] = Math.max(0, Math.min(255, rgb[2] + boost));
            data[idx + 3] = 255;
          }
        }
        this._terrainCtx.putImageData(img, 0, 0);
      }
    }

    this._renderAccum = this.refreshInterval;
    this._dirty = true;
    this._lastRevealTileX = -9999;
    this._lastRevealTileY = -9999;
  }

  /**
   * Comprueba en O(1) si este frame toca actualizar el buffer del minimapa sin escanear marcadores antes de tiempo.
   * @param {number} dt
   * @returns {boolean}
   */
  shouldUpdate(dt = 0) {
    if (this.collapsed || !this.canvas || !this.ctx || this.cols <= 0 || this.rows <= 0) return false;
    return this._dirty || (this._renderAccum + dt >= this.refreshInterval);
  }

  /**
   * Solo actualiza la Niebla de Guerra cuando el jugador cambia de loseta (descarte instantáneo en 98% de frames).
   * @param {number} worldX
   * @param {number} worldY
   * @param {number} [radiusTiles=6]
   * @returns {boolean}
   */
  revealIfMovedTile(worldX, worldY, radiusTiles = 6) {
    if (this.cols <= 0 || this.tileSize <= 0) return false;
    const tx = Math.floor(worldX / this.tileSize);
    const ty = Math.floor(worldY / this.tileSize);
    if (tx === this._lastRevealTileX && ty === this._lastRevealTileY) {
      return false;
    }
    this._lastRevealTileX = tx;
    this._lastRevealTileY = ty;
    return this.revealAroundWorldPos(worldX, worldY, radiusTiles);
  }

  /**
   * Compone el minimapa offscreen directamente sobre `#main-canvas` en una sola copia GPU
   * evitando mantener un segundo `<canvas>` visible en el DOM Overlay.
   * @param {CanvasRenderingContext2D} targetCtx
   * @param {number} rightEdgeX
   * @param {number} topY
   * @param {number} [drawSize=64]
   */
  compositeTo(targetCtx, rightEdgeX, topY, drawSize = 64) {
    if (this.collapsed || !targetCtx || !this.canvas || this.cols <= 0 || this.rows <= 0) return;
    const dx = Math.round(rightEdgeX - drawSize);
    const dy = Math.round(topY);
    targetCtx.fillStyle = '#050811';
    targetCtx.fillRect(dx - 2, dy - 2, drawSize + 4, drawSize + 4);
    targetCtx.fillStyle = '#334155';
    targetCtx.fillRect(dx - 1, dy - 1, drawSize + 2, drawSize + 2);
    targetCtx.drawImage(this.canvas, dx, dy, drawSize, drawSize);
  }

  /**
   * Exporta una copia compacta de los bits de Niebla de Guerra explorados para `WorldMemoryStore`.
   * @returns {Uint32Array|null}
   */
  exportExploredMask() {
    return this.exploredBitset ? new Uint32Array(this.exploredBitset) : null;
  }

  /**
   * Marca como explorados los chunks de Niebla de Guerra alrededor de `(worldX, worldY)`.
   * @param {number} worldX
   * @param {number} worldY
   * @param {number} [radiusTiles=6]
   * @returns {boolean} True si se reveló al menos un chunk nuevo
   */
  revealAroundWorldPos(worldX, worldY, radiusTiles = 6) {
    if (!this.exploredBitset || this.chunkCols <= 0 || this.chunkRows <= 0) return false;

    const tx = Math.floor(worldX / this.tileSize);
    const ty = Math.floor(worldY / this.tileSize);
    const minC = Math.max(0, Math.floor((tx - radiusTiles) / this.chunkSize));
    const maxC = Math.min(this.chunkCols - 1, Math.floor((tx + radiusTiles) / this.chunkSize));
    const minR = Math.max(0, Math.floor((ty - radiusTiles) / this.chunkSize));
    const maxR = Math.min(this.chunkRows - 1, Math.floor((ty + radiusTiles) / this.chunkSize));

    let changed = false;
    for (let cr = minR; cr <= maxR; cr++) {
      for (let cc = minC; cc <= maxC; cc++) {
        const bitIdx = cr * this.chunkCols + cc;
        const wordIdx = bitIdx >>> 5;
        const mask = 1 << (bitIdx & 31);
        if ((this.exploredBitset[wordIdx] & mask) === 0) {
          this.exploredBitset[wordIdx] |= mask;
          changed = true;
        }
      }
    }
    if (changed) this._dirty = true;
    return changed;
  }

  /**
   * Indica si un chunk `(cc, cr)` ya ha sido explorado.
   * @param {number} cc
   * @param {number} cr
   * @returns {boolean}
   */
  isChunkExplored(cc, cr) {
    if (!this.exploredBitset) return true;
    if (cc < 0 || cr < 0 || cc >= this.chunkCols || cr >= this.chunkRows) return false;
    const bitIdx = cr * this.chunkCols + cc;
    return (this.exploredBitset[bitIdx >>> 5] & (1 << (bitIdx & 31))) !== 0;
  }

  /**
   * Renderiza el minimapa con limitador de frecuencia (~12 Hz).
   * @param {number} dt
   * @param {number} playerX - Posición X en mundo del jugador
   * @param {number} playerY - Posición Y en mundo del jugador
   * @param {Array<{x: number, y: number, kind: string}>} [markers=[]] - Lista reciclada de marcadores
   * @param {boolean} [force=false]
   * @returns {boolean} True si redibujó este frame
   */
  render(dt, playerX, playerY, markers = [], force = false) {
    if (this.collapsed || !this.canvas || !this.ctx || this.cols <= 0 || this.rows <= 0) {
      return false;
    }

    this._renderAccum += dt;
    if (!force && !this._dirty && this._renderAccum < this.refreshInterval) {
      return false;
    }
    this._renderAccum = 0;
    this._dirty = false;

    const ctx = this.ctx;
    const cw = this.canvas.width;
    const ch = this.canvas.height;
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#070b14';
    ctx.fillRect(0, 0, cw, ch);

    const pTileX = playerX / this.tileSize;
    const pTileY = playerY / this.tileSize;
    const spanTiles = this.viewRadiusTiles * 2;
    const srcW = Math.min(this.cols, spanTiles);
    const srcH = Math.min(this.rows, spanTiles);

    const camMinTileX = Math.max(0, Math.min(this.cols - srcW, pTileX - srcW * 0.5));
    const camMinTileY = Math.max(0, Math.min(this.rows - srcH, pTileY - srcH * 0.5));
    const scaleX = cw / srcW;
    const scaleY = ch / srcH;

    // 1. Terreno pre-horneado 1px/tile escalado en una sola llamada
    if (this._terrainCanvas) {
      ctx.drawImage(this._terrainCanvas, camMinTileX, camMinTileY, srcW, srcH, 0, 0, cw, ch);
    }

    // 2. Ocultar chunks no explorados (Niebla de Guerra por Bitset)
    if (this.exploredBitset) {
      const startCC = Math.max(0, Math.floor(camMinTileX / this.chunkSize));
      const endCC = Math.min(this.chunkCols - 1, Math.floor((camMinTileX + srcW) / this.chunkSize));
      const startCR = Math.max(0, Math.floor(camMinTileY / this.chunkSize));
      const endCR = Math.min(this.chunkRows - 1, Math.floor((camMinTileY + srcH) / this.chunkSize));

      ctx.fillStyle = 'rgba(6, 10, 18, 0.88)';
      for (let cr = startCR; cr <= endCR; cr++) {
        for (let cc = startCC; cc <= endCC; cc++) {
          if (this.isChunkExplored(cc, cr)) continue;
          const rx = Math.floor((cc * this.chunkSize - camMinTileX) * scaleX);
          const ry = Math.floor((cr * this.chunkSize - camMinTileY) * scaleY);
          const rw = Math.ceil(this.chunkSize * scaleX) + 1;
          const rh = Math.ceil(this.chunkSize * scaleY) + 1;
          ctx.fillRect(rx, ry, rw, rh);
        }
      }
    }

    // 3. Marcadores dinámicos reciclados
    const invTile = 1 / this.tileSize;
    for (let i = 0; i < markers.length; i++) {
      const m = markers[i];
      if (!m) continue;
      const mx = (m.x * invTile - camMinTileX) * scaleX;
      const my = (m.y * invTile - camMinTileY) * scaleY;

      if (m.kind === 'objective') {
        // Sujetar al borde interior del radar cuando el objetivo activo queda fuera de alcance visual
        const ox = Math.max(3, Math.min(cw - 4, Math.round(mx)));
        const oy = Math.max(3, Math.min(ch - 4, Math.round(my)));
        ctx.fillStyle = '#050811';
        ctx.fillRect(ox - 3, oy - 3, 6, 6);
        ctx.fillStyle = m.color || '#fde047';
        ctx.fillRect(ox - 2, oy - 2, 4, 4);
        continue;
      }

      if (mx < -2 || mx > cw + 2 || my < -2 || my > ch + 2) continue;

      if (m.kind === 'boss') {
        ctx.fillStyle = '#f97316';
        ctx.fillRect(Math.round(mx - 2.5), Math.round(my - 2.5), 5, 5);
      } else if (m.kind === 'alerted') {
        ctx.fillStyle = '#facc15';
        ctx.fillRect(Math.round(mx - 1.5), Math.round(my - 1.5), 3, 3);
      } else if (m.kind === 'enemy') {
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(Math.round(mx - 1.5), Math.round(my - 1.5), 3, 3);
      } else if (m.kind === 'portal') {
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(Math.round(mx - 2), Math.round(my - 2), 4, 4);
      } else if (m.kind === 'watchtower' || m.kind === 'watchtower_active') {
        ctx.fillStyle = m.kind === 'watchtower_active' ? '#D4A349' : '#94A3B8';
        ctx.fillRect(Math.round(mx - 2), Math.round(my - 2), 4, 4);
      } else if (m.kind === 'altar' || m.kind === 'rel_sanctuary') {
        ctx.fillStyle = '#fde047';
        ctx.fillRect(Math.round(mx - 1.5), Math.round(my - 1.5), 3, 3);
      } else if (m.kind === 'npc') {
        ctx.fillStyle = '#4ade80';
        ctx.fillRect(Math.round(mx - 1.5), Math.round(my - 1.5), 3, 3);
      }
    }

    // 4. Jugador centrado encima de todo
    const px = Math.round((pTileX - camMinTileX) * scaleX);
    const py = Math.round((pTileY - camMinTileY) * scaleY);
    ctx.fillStyle = '#0b101d';
    ctx.fillRect(px - 3, py - 3, 6, 6);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(px - 2, py - 2, 4, 4);

    return true;
  }

  /**
   * Calcula estadísticas globales de cartografía para el Mapa Regional Completo.
   * @returns {{ exploredChunks: number, totalChunks: number, exploredPct: number }}
   */
  getExplorationStats() {
    const totalChunks = Math.max(1, this.chunkCols * this.chunkRows);
    if (!this.exploredBitset) {
      return { exploredChunks: totalChunks, totalChunks, exploredPct: 100 };
    }
    let exploredChunks = 0;
    for (let cr = 0; cr < this.chunkRows; cr++) {
      for (let cc = 0; cc < this.chunkCols; cc++) {
        if (this.isChunkExplored(cc, cr)) exploredChunks++;
      }
    }
    const exploredPct = Math.min(100, Math.round((exploredChunks / totalChunks) * 100));
    return { exploredChunks, totalChunks, exploredPct };
  }

  /**
   * Renderiza el Mapa Regional en Tamaño Completo sobre un `<canvas>` modal dedicado,
   * soportando zoom, paneo, Niebla de Guerra cartográfica y selección interactiva de POIs.
   * @param {HTMLCanvasElement} targetCanvas
   * @param {Object} [opts={}]
   * @returns {{ exploredChunks: number, totalChunks: number, exploredPct: number, scale: number, originX: number, originY: number, drawW: number, drawH: number }}
   */
  renderFullMap(targetCanvas, opts = {}) {
    const stats = this.getExplorationStats();
    if (!targetCanvas || typeof targetCanvas.getContext !== 'function' || this.cols <= 0 || this.rows <= 0) {
      return { ...stats, scale: 1, originX: 0, originY: 0, drawW: 0, drawH: 0 };
    }
    const ctx = targetCanvas.getContext('2d');
    if (!ctx) {
      return { ...stats, scale: 1, originX: 0, originY: 0, drawW: 0, drawH: 0 };
    }

    const cw = targetCanvas.width;
    const ch = targetCanvas.height;
    const zoom = Math.max(1.0, Math.min(3.2, Number(opts.zoom) || 1.0));
    const panX = Number(opts.panX) || 0;
    const panY = Number(opts.panY) || 0;
    const playerX = Number(opts.playerX) || 0;
    const playerY = Number(opts.playerY) || 0;
    const playerFacing = opts.playerFacing || 'down';
    const markers = Array.isArray(opts.markers) ? opts.markers : [];
    const subRegions = Array.isArray(opts.subRegions) ? opts.subRegions : [];
    const filterCategory = typeof opts.filterCategory === 'string' ? opts.filterCategory : 'all';
    const selectedIndex = typeof opts.selectedIndex === 'number' ? opts.selectedIndex : -1;

    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#0D131C';
    ctx.fillRect(0, 0, cw, ch);

    const pad = 20;
    const availW = Math.max(64, cw - pad * 2);
    const availH = Math.max(64, ch - pad * 2);
    const fitScale = Math.min(availW / this.cols, availH / this.rows) * zoom;
    const drawW = this.cols * fitScale;
    const drawH = this.rows * fitScale;
    const originX = (cw - drawW) * 0.5 + panX;
    const originY = (ch - drawH) * 0.5 + panY;

    // Marco exterior del mapa regional
    ctx.fillStyle = '#121A24';
    ctx.fillRect(Math.round(originX - 2), Math.round(originY - 2), Math.round(drawW + 4), Math.round(drawH + 4));

    // 1. Terreno pre-horneado completo
    if (this._terrainCanvas) {
      ctx.drawImage(this._terrainCanvas, originX, originY, drawW, drawH);
    }

    // 2. Cuadrícula cartográfica sutil por chunk (8x8 losetas)
    ctx.strokeStyle = 'rgba(47, 64, 84, 0.34)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    const chunkScreenPx = this.chunkSize * fitScale;
    for (let cc = 1; cc < this.chunkCols; cc++) {
      const gx = Math.round(originX + cc * chunkScreenPx) + 0.5;
      ctx.moveTo(gx, originY);
      ctx.lineTo(gx, originY + drawH);
    }
    for (let cr = 1; cr < this.chunkRows; cr++) {
      const gy = Math.round(originY + cr * chunkScreenPx) + 0.5;
      ctx.moveTo(originX, gy);
      ctx.lineTo(originX + drawW, gy);
    }
    ctx.stroke();

    // 3. Niebla de Guerra cartográfica por chunk no explorado
    if (this.exploredBitset) {
      ctx.fillStyle = 'rgba(9, 14, 22, 0.80)';
      for (let cr = 0; cr < this.chunkRows; cr++) {
        for (let cc = 0; cc < this.chunkCols; cc++) {
          if (this.isChunkExplored(cc, cr)) continue;
          const rx = originX + cc * this.chunkSize * fitScale;
          const ry = originY + cr * this.chunkSize * fitScale;
          const rw = Math.min(originX + drawW, originX + (cc + 1) * this.chunkSize * fitScale) - rx;
          const rh = Math.min(originY + drawH, originY + (cr + 1) * this.chunkSize * fitScale) - ry;
          if (rw > 0 && rh > 0) {
            ctx.fillRect(Math.floor(rx), Math.floor(ry), Math.ceil(rw) + 1, Math.ceil(rh) + 1);
          }
        }
      }
    }

    ctx.strokeStyle = '#2F4054';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(Math.round(originX) + 0.5, Math.round(originY) + 0.5, Math.round(drawW), Math.round(drawH));

    // Coordenadas de Santi en mapa completo
    const invTile = 1 / this.tileSize;
    const px = originX + playerX * invTile * fitScale;
    const py = originY + playerY * invTile * fitScale;

    // 3.5 Etiquetas cartográficas sutiles para sub-regiones exploradas
    if (subRegions.length > 0) {
      ctx.save();
      ctx.font = '800 10px Outfit, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < subRegions.length; i++) {
        const sr = subRegions[i];
        if (!sr || !sr.name) continue;
        const cxWorld = ((Number(sr.x1) || 0) + (Number(sr.x2) || 0)) * 0.5;
        const cyWorld = ((Number(sr.y1) || 0) + (Number(sr.y2) || 0)) * 0.5;
        const cCol = Math.floor((cxWorld * invTile) / this.chunkSize);
        const cRow = Math.floor((cyWorld * invTile) / this.chunkSize);
        if (!this.isChunkExplored(cCol, cRow)) continue;
        const sx = Math.round(originX + cxWorld * invTile * fitScale);
        const sy = Math.round(originY + cyWorld * invTile * fitScale);
        ctx.globalAlpha = 0.72;
        ctx.fillStyle = '#0D131C';
        ctx.fillText(sr.name.toUpperCase(), sx + 1, sy + 1);
        ctx.fillStyle = '#94A3B8';
        ctx.fillText(sr.name.toUpperCase(), sx, sy);
      }
      ctx.restore();
    }

    // 4. Línea de rumbo punteada hacia el objetivo principal y baliza personalizada
    for (let i = 0; i < markers.length; i++) {
      const m = markers[i];
      if (!m || (m.kind !== 'objective' && m.kind !== 'custom_pin')) continue;
      const ox = originX + m.x * invTile * fitScale;
      const oy = originY + m.y * invTile * fitScale;
      ctx.save();
      ctx.strokeStyle = m.kind === 'custom_pin' ? '#EAB308' : (m.color || '#D4A349');
      ctx.globalAlpha = m.kind === 'custom_pin' ? 0.65 : 0.55;
      ctx.lineWidth = 1.5;
      ctx.setLineDash(m.kind === 'custom_pin' ? [3, 4] : [5, 5]);
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(ox, oy);
      ctx.stroke();
      ctx.restore();
    }

    // 5. Iconos tácticos de Puntos de Interés (guarda posición en pantalla para clic/inspección)
    for (let i = 0; i < markers.length; i++) {
      const m = markers[i];
      if (!m) continue;
      const mx = originX + m.x * invTile * fitScale;
      const my = originY + m.y * invTile * fitScale;
      m.sx = mx;
      m.sy = my;
      m.hitRadius = 14;

      if (
        filterCategory !== 'all' &&
        m.category &&
        m.category !== filterCategory &&
        m.kind !== 'objective' &&
        m.kind !== 'custom_pin'
      ) {
        m.hitRadius = 0;
        continue;
      }

      const tCol = Math.floor((m.x * invTile) / this.chunkSize);
      const tRow = Math.floor((m.y * invTile) / this.chunkSize);
      const explored = this.isChunkExplored(tCol, tRow);
      // Ocultar entidades menores, artesanos y monumentos sin descubrir en sectores cubiertos por niebla
      if (
        !explored &&
        (m.kind === 'enemy' ||
          m.kind === 'alerted' ||
          m.kind === 'npc' ||
          m.kind === 'artisan' ||
          m.kind === 'monument_pending')
      ) {
        m.hitRadius = 0;
        continue;
      }

      const rx = Math.round(mx);
      const ry = Math.round(my);

      if (i === selectedIndex) {
        ctx.save();
        ctx.strokeStyle = '#0D131C';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(rx, ry, 12, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#EAB308';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(rx, ry, 12, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      if (m.kind === 'portal') {
        ctx.fillStyle = '#0D131C';
        ctx.beginPath();
        ctx.arc(rx, ry, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = m.color || '#38BDF8';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(rx, ry, 5, 0, Math.PI * 2);
        ctx.stroke();
      } else if (m.kind === 'watchtower' || m.kind === 'watchtower_active') {
        const act = m.kind === 'watchtower_active';
        if (act) {
          ctx.save();
          ctx.strokeStyle = m.canFastTravel ? 'rgba(212, 163, 73, 0.65)' : 'rgba(212, 163, 73, 0.45)';
          ctx.lineWidth = m.canFastTravel ? 1.4 : 1;
          if (m.canFastTravel) ctx.setLineDash([2, 2]);
          ctx.beginPath();
          ctx.arc(rx, ry, m.canFastTravel ? 11 : 10, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
        ctx.fillStyle = '#0D131C';
        ctx.fillRect(rx - 5, ry - 7, 10, 14);
        ctx.fillStyle = act ? '#D4A349' : '#64748B';
        ctx.fillRect(rx - 3, ry - 5, 6, 10);
        ctx.fillStyle = act ? '#FEF08A' : '#94A3B8';
        ctx.fillRect(rx - 4, ry - 7, 8, 3);
      } else if (m.kind === 'rel_sanctuary') {
        ctx.fillStyle = '#0D131C';
        ctx.beginPath();
        ctx.moveTo(rx, ry - 8);
        ctx.lineTo(rx + 8, ry);
        ctx.lineTo(rx, ry + 8);
        ctx.lineTo(rx - 8, ry);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#38BDF8';
        ctx.beginPath();
        ctx.moveTo(rx, ry - 6);
        ctx.lineTo(rx + 6, ry);
        ctx.lineTo(rx, ry + 6);
        ctx.lineTo(rx - 6, ry);
        ctx.closePath();
        ctx.fill();
      } else if (m.kind === 'altar') {
        if (m.canFastTravel) {
          ctx.save();
          ctx.strokeStyle = 'rgba(212, 163, 73, 0.6)';
          ctx.lineWidth = 1.3;
          ctx.setLineDash([2, 2]);
          ctx.beginPath();
          ctx.arc(rx, ry, 10, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
        ctx.fillStyle = '#0D131C';
        ctx.fillRect(rx - 5, ry - 5, 10, 10);
        ctx.fillStyle = '#D4A349';
        ctx.fillRect(rx - 3.5, ry - 3.5, 7, 7);
      } else if (m.kind === 'monument_pending' || m.kind === 'monument_done') {
        const done = m.kind === 'monument_done';
        ctx.fillStyle = '#0D131C';
        ctx.beginPath();
        ctx.moveTo(rx, ry - 7.5);
        ctx.lineTo(rx + 6, ry + 5.5);
        ctx.lineTo(rx - 6, ry + 5.5);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = done ? '#34D399' : (m.color || '#D4A349');
        ctx.beginPath();
        ctx.moveTo(rx, ry - 5.5);
        ctx.lineTo(rx + 4, ry + 4);
        ctx.lineTo(rx - 4, ry + 4);
        ctx.closePath();
        ctx.fill();
      } else if (m.kind === 'trial_pending' || m.kind === 'trial_done') {
        const done = m.kind === 'trial_done';
        ctx.fillStyle = '#0D131C';
        ctx.beginPath();
        ctx.arc(rx, ry, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = done ? '#34D399' : '#FB923C';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(rx - 4, ry - 4);
        ctx.lineTo(rx + 4, ry + 4);
        ctx.moveTo(rx + 4, ry - 4);
        ctx.lineTo(rx - 4, ry + 4);
        ctx.stroke();
      } else if (
        m.kind === 'lock_fuego' ||
        m.kind === 'lock_raices' ||
        m.kind === 'lock_kinetic' ||
        m.kind === 'lock_eter'
      ) {
        const lockCol = m.kind === 'lock_fuego'
          ? '#F97316'
          : m.kind === 'lock_raices'
            ? '#22C55E'
            : m.kind === 'lock_kinetic'
              ? '#38BDF8'
              : '#A855F7';
        ctx.fillStyle = '#0D131C';
        ctx.fillRect(rx - 5.5, ry - 5.5, 11, 11);
        ctx.strokeStyle = lockCol;
        ctx.lineWidth = 1.6;
        ctx.strokeRect(rx - 4, ry - 4, 8, 8);
        ctx.fillStyle = lockCol;
        ctx.fillRect(rx - 1.5, ry - 1.5, 3, 3);
      } else if (m.kind === 'rumor') {
        ctx.fillStyle = '#0D131C';
        ctx.beginPath();
        ctx.moveTo(rx, ry - 8);
        ctx.lineTo(rx + 7, ry);
        ctx.lineTo(rx, ry + 8);
        ctx.lineTo(rx - 7, ry);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#D4A349';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = '#FEF08A';
        ctx.font = '900 9px Outfit, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('?', rx, ry + 0.5);
      } else if (m.kind === 'custom_pin') {
        ctx.save();
        ctx.strokeStyle = 'rgba(234, 179, 8, 0.72)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(rx, ry, 10, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#0D131C';
        ctx.beginPath();
        ctx.moveTo(rx, ry - 8);
        ctx.lineTo(rx + 6.5, ry);
        ctx.lineTo(rx, ry + 8);
        ctx.lineTo(rx - 6.5, ry);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#EAB308';
        ctx.beginPath();
        ctx.moveTo(rx, ry - 5.5);
        ctx.lineTo(rx + 4, ry);
        ctx.lineTo(rx, ry + 5.5);
        ctx.lineTo(rx - 4, ry);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else if (m.kind === 'gate_locked') {
        ctx.fillStyle = '#0D131C';
        ctx.fillRect(rx - 5, ry - 5, 10, 10);
        ctx.strokeStyle = '#E11D48';
        ctx.lineWidth = 2;
        ctx.strokeRect(rx - 4, ry - 4, 8, 8);
      } else if (m.kind === 'boss' || m.kind === 'miniboss') {
        const r = m.kind === 'boss' ? 7 : 5.5;
        ctx.fillStyle = '#0D131C';
        ctx.beginPath();
        ctx.arc(rx, ry, r + 1.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = m.kind === 'boss' ? '#E11D48' : '#FB923C';
        ctx.beginPath();
        ctx.arc(rx, ry, r, 0, Math.PI * 2);
        ctx.fill();
      } else if (m.kind === 'objective') {
        ctx.strokeStyle = m.color || '#EAB308';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(rx, ry, 8, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = m.color || '#EAB308';
        ctx.fillRect(rx - 2, ry - 2, 4, 4);
      } else if (m.kind === 'artisan') {
        ctx.fillStyle = '#0D131C';
        ctx.fillRect(rx - 4, ry - 4, 8, 8);
        ctx.fillStyle = '#D4A349';
        ctx.fillRect(rx - 2.5, ry - 2.5, 5, 5);
      } else if (m.kind === 'npc') {
        ctx.fillStyle = '#0D131C';
        ctx.beginPath();
        ctx.arc(rx, ry, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#34D399';
        ctx.beginPath();
        ctx.arc(rx, ry, 3, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = m.kind === 'alerted' ? '#FACC15' : '#EF4444';
        ctx.fillRect(rx - 2, ry - 2, 4, 4);
      }
    }

    // 5.5 Etiqueta flotante limpia sobre el POI seleccionado para lectura directa en el mapa
    if (selectedIndex >= 0 && selectedIndex < markers.length) {
      const sel = markers[selectedIndex];
      if (sel && sel.hitRadius > 0 && sel.title) {
        ctx.save();
        ctx.font = '800 11px Outfit, sans-serif';
        const label = sel.title;
        const tw = Math.min(cw - 24, Math.ceil(ctx.measureText(label).width) + 16);
        const bx = Math.max(8, Math.min(cw - tw - 8, Math.round(sel.sx - tw * 0.5)));
        const preferTop = sel.sy >= 42;
        const by = preferTop ? Math.round(sel.sy - 34) : Math.round(sel.sy + 16);
        ctx.fillStyle = 'rgba(13, 19, 28, 0.94)';
        ctx.fillRect(bx, by, tw, 20);
        ctx.strokeStyle = '#D4A349';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(bx + 0.5, by + 0.5, tw - 1, 19);
        ctx.fillStyle = '#E6ECF2';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, bx + tw * 0.5, by + 10.5, tw - 10);
        ctx.restore();
      }
    }

    // 6. Marcador direccional de Santi encima de todas las capas
    const ang = playerFacing === 'right' ? 0
      : playerFacing === 'down' ? Math.PI * 0.5
        : playerFacing === 'left' ? Math.PI
          : -Math.PI * 0.5;
    ctx.save();
    ctx.translate(Math.round(px), Math.round(py));
    ctx.rotate(ang);
    ctx.fillStyle = '#0D131C';
    ctx.beginPath();
    ctx.moveTo(9, 0);
    ctx.lineTo(-6, -6.5);
    ctx.lineTo(-3, 0);
    ctx.lineTo(-6, 6.5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#E6ECF2';
    ctx.beginPath();
    ctx.moveTo(7.5, 0);
    ctx.lineTo(-4.5, -4.8);
    ctx.lineTo(-2.2, 0);
    ctx.lineTo(-4.5, 4.8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    return { ...stats, scale: fitScale, originX, originY, drawW, drawH };
  }
}
