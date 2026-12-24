import { Enemy } from '../entities/Enemy.js';
import { getBiomeTrial, TRIAL_REPLAY_ESSENCE_FACTOR } from '../data/biomeTrials.js';

/**
 * @module WaveManager
 * @description Gestor integral de Pruebas Tácticas de Horda por Bioma (`horde_totem`) v2.0.
 * Cada mundo posee una prueba de **3 oleadas temáticas** calibradas con sus arquetipos,
 * armaduras y sinergias, además de cronómetro de prueba, seguimiento de impactos sufridos
 * y clasificación permanente **Bronce / Plata / Oro** (con Sello de Maestría al alcanzar Oro).
 *
 * @author Be a Legend Team
 * @version 2.0.0
 */
export class WaveManager {
  /**
   * @param {import('../entities/EntityManager.js').EntityManager} entityManager
   * @param {import('../core/StateManager.js').StateManager} stateManager
   */
  constructor(entityManager, stateManager) {
    this.entityManager = entityManager;
    this.stateManager = stateManager;

    /** @type {number} Índice de la oleada actual (1-based) */
    this.currentWaveIndex = 0;

    /** @type {'IDLE'|'SPAWNING'|'ACTIVE'|'INTERMISSION'|'VICTORY'} Estado de la horda */
    this.state = 'IDLE';

    /** @type {number} Temporizador de transición o cuenta regresiva */
    this.timer = 0;

    /** @type {Array<import('../entities/Enemy.js').Enemy>} Enemigos pertenecientes a la oleada activa */
    this.activeWaveEnemies = [];

    /** @type {number} Total de enemigos generados en la oleada actual */
    this.totalWaveEnemies = 0;

    /** @type {boolean} Si la horda ha sido iniciada */
    this.isStarted = false;

    /** @type {boolean} Si debe auto-iniciar al comenzar la partida */
    this.autoStart = false;

    /** @type {{x: number, y: number}} Centro táctico de la arena donde emergen las oleadas */
    this.arenaCenter = { x: 624, y: 600 };

    /** @type {string} Mundo activo de la prueba */
    this.currentWorldId = 'cave_exit_intro';

    /** @type {string|null} Identificador de la Estela de Desafío activa */
    this.activeTotemId = null;

    /** @type {Object|null} Configuración activa de `BIOME_TRIALS` */
    this.activeTrialConfig = getBiomeTrial('cave_exit_intro');

    /** @type {Array<Object>} Oleadas activas del bioma actual */
    this.waveConfigs = this.activeTrialConfig.waves;

    /** @type {number} Tiempo total acumulado en combate activo (s) */
    this.trialElapsedSec = 0;

    /** @type {number} Golpes recibidos por Santi durante la prueba */
    this.trialDamageTaken = 0;

    /** @type {number} Último valor de salud observado para detectar impactos */
    this._lastObservedPlayerHp = -1;
  }

  /**
   * Configura las coordenadas centrales de la arena del Santuario para adaptar las oleadas a cualquier nivel.
   * @param {number} x
   * @param {number} y
   */
  setArenaCenter(x, y) {
    this.arenaCenter = { x, y };
  }

  /**
   * Indica si existe una oleada de horda actualmente activa o invocándose.
   * @returns {boolean}
   */
  get isWaveActive() {
    return Boolean(this.isStarted && (this.state === 'ACTIVE' || this.state === 'SPAWNING' || this.state === 'INTERMISSION'));
  }

  /**
   * Reinicia el gestor de oleadas y limpia enemigos activos al viajar a otro bioma o mundo.
   * @param {{x: number, y: number}|null} [arenaCenter=null]
   * @param {string|null} [worldId=null]
   */
  resetForWorld(arenaCenter = null, worldId = null) {
    this.isStarted = false;
    this.state = 'IDLE';
    this.timer = 0;
    this.currentWaveIndex = 0;
    this.activeTotemId = null;
    this.trialElapsedSec = 0;
    this.trialDamageTaken = 0;
    this._lastObservedPlayerHp = -1;

    if (worldId) {
      this.currentWorldId = worldId;
    } else if (this.stateManager) {
      this.currentWorldId = this.stateManager.get('current_world') || 'cave_exit_intro';
    }
    this.activeTrialConfig = getBiomeTrial(this.currentWorldId);
    this.waveConfigs = this.activeTrialConfig.waves;

    if (this.activeWaveEnemies && this.activeWaveEnemies.length > 0) {
      for (let i = 0; i < this.activeWaveEnemies.length; i++) {
        const enemy = this.activeWaveEnemies[i];
        enemy._despawnedForHorde = true;
        if (this.entityManager) {
          this.entityManager.removeEntity(enemy);
        }
      }
      this.activeWaveEnemies.length = 0;
    }

    if (arenaCenter && typeof arenaCenter.x === 'number' && typeof arenaCenter.y === 'number') {
      this.arenaCenter = { x: arenaCenter.x, y: arenaCenter.y };
    }

    if (this.stateManager) {
      this.stateManager.set('horde_wave_number', 0);
      this.stateManager.set('horde_enemies_remaining', 0);
      this.stateManager.set('horde_enemies_total', 0);
      this.stateManager.set('horde_banner_active', false);
      this.stateManager.set('horde_intermission', null);
    }
  }

  /**
   * Inicia la prueba temática del bioma activo desde la Oleada 1.
   * Limpia temporalmente enemigos estáticos de campo para garantizar orden en la arena.
   * @param {Object} context
   * @param {{ totemId?: string, origin?: { x: number, y: number } }} [opts={}]
   */
  startHorde(context, opts = {}) {
    const worldId = (context?.state && context.state.get('current_world'))
      || (this.stateManager && this.stateManager.get('current_world'))
      || this.currentWorldId
      || 'cave_exit_intro';
    this.currentWorldId = worldId;
    this.activeTrialConfig = getBiomeTrial(worldId);
    this.waveConfigs = this.activeTrialConfig.waves;
    this.activeTotemId = opts.totemId || `totem_${worldId}`;

    if (opts.origin && typeof opts.origin.x === 'number' && typeof opts.origin.y === 'number') {
      // Centrar en arena si la estela está dentro de los límites, o usar arenaCenter configurado si es la estela principal
      if (!this.arenaCenter || Math.hypot(opts.origin.x - this.arenaCenter.x, opts.origin.y - this.arenaCenter.y) > 420) {
        this.arenaCenter = { x: opts.origin.x, y: opts.origin.y + 18 };
      }
    }

    this.isStarted = true;
    this.currentWaveIndex = 0;
    this.trialElapsedSec = 0;
    this.trialDamageTaken = 0;
    const pl = context?.player || (this.stateManager ? this.stateManager.get('player') : null);
    this._lastObservedPlayerHp = pl ? pl.health : -1;

    if (context && context.chunkManager && typeof context.chunkManager.setFieldEnemiesSuppressed === 'function') {
      context.chunkManager.setFieldEnemiesSuppressed(true);
    } else if (this.entityManager) {
      const existingEnemies = this.entityManager.getByTag('enemy');
      existingEnemies.forEach((e) => {
        e._despawnedForHorde = true;
        this.entityManager.removeEntity(e);
      });
    }

    this._startWave(1, context);
  }

  /**
   * Busca una posición segura libre de colisiones sólidas y agua alrededor de `(rawX, rawY)`.
   * @private
   */
  _findSafeSpawnPosition(rawX, rawY, tilemap = null) {
    if (!this.entityManager) return { x: rawX, y: rawY };
    const solids = this.entityManager.getSolids();

    const arenaElev = (tilemap && typeof tilemap.getElevationAtWorld === 'function' && this.arenaCenter)
      ? tilemap.getElevationAtWorld(this.arenaCenter.x, this.arenaCenter.y)
      : null;

    const isClear = (cx, cy) => {
      if (tilemap && typeof tilemap.getTile === 'function') {
        const ts = tilemap.tileSize || 32;
        const c = Math.floor((cx + 16) / ts);
        const r = Math.floor((cy + 20) / ts);
        const t = tilemap.getTile(c, r);
        if (t === 2 || t === 3) return false;
        if (arenaElev !== null && tilemap.elevationGrid && tilemap.getElevation(c, r) !== arenaElev) {
          return false;
        }
      }
      const boxX = cx + 5;
      const boxY = cy + 14;
      const boxW = 22;
      const boxH = 16;
      for (let i = 0; i < solids.length; i++) {
        const s = solids[i];
        const hb = s.getHitbox();
        if (
          boxX < hb.x + hb.width &&
          boxX + boxW > hb.x &&
          boxY < hb.y + hb.height &&
          boxY + boxH > hb.y
        ) {
          return false;
        }
      }
      return true;
    };

    if (isClear(rawX, rawY)) return { x: rawX, y: rawY };

    const radii = [28, 48, 72, 96];
    for (let rIdx = 0; rIdx < radii.length; rIdx++) {
      const r = radii[rIdx];
      for (let step = 0; step < 8; step++) {
        const ang = (step * Math.PI) / 4;
        const tx = Math.round(rawX + Math.cos(ang) * r);
        const ty = Math.round(rawY + Math.sin(ang) * r);
        if (isClear(tx, ty)) {
          return { x: tx, y: ty };
        }
      }
    }

    return { x: this.arenaCenter.x, y: this.arenaCenter.y + 36 };
  }

  /**
   * Inicia una oleada específica de la prueba temática.
   * @private
   */
  _startWave(waveNumber, context) {
    this.currentWaveIndex = waveNumber;
    this.state = 'SPAWNING';
    this.activeWaveEnemies = [];

    const config = this.waveConfigs[waveNumber - 1] || this._generateInfiniteWaveConfig(waveNumber);
    this.totalWaveEnemies = config.enemies.length;

    if (this.stateManager) {
      this.stateManager.set('horde_wave_number', waveNumber);
      this.stateManager.set('horde_wave_title', config.title);
      this.stateManager.set('horde_wave_subtitle', config.subtitle);
      this.stateManager.set('horde_enemies_remaining', this.totalWaveEnemies);
      this.stateManager.set('horde_enemies_total', this.totalWaveEnemies);
      this.stateManager.set('horde_banner_active', true);
      this.stateManager.set('horde_intermission', null);
    }

    if (context && context.audioManager) context.audioManager.playExplosion();
    if (context && context.camera) context.camera.shake(0.42, 0.22);

    const tilemap = context ? context.tilemap : null;
    for (const entData of config.enemies) {
      const rawX = typeof entData.ox === 'number'
        ? (this.arenaCenter.x + entData.ox)
        : (entData.x ?? this.arenaCenter.x);
      const rawY = typeof entData.oy === 'number'
        ? (this.arenaCenter.y + entData.oy)
        : (entData.y ?? this.arenaCenter.y);

      const safeSpawn = this._findSafeSpawnPosition(rawX, rawY, tilemap);
      const enemy = new Enemy(
        safeSpawn.x,
        safeSpawn.y,
        entData.element || 'plantas',
        entData.name || 'Hostil de Prueba',
        entData.archetype || 'hound'
      );

      enemy.tags.push('wave_enemy');
      enemy.noRespawn = true;
      enemy.respawnTimer = 999999;

      if (this.arenaCenter && typeof enemy._faceVector === 'function') {
        enemy._faceVector(this.arenaCenter.x - safeSpawn.x, this.arenaCenter.y - safeSpawn.y, 1.0);
      }
      if (entData.hasWoodenShield) {
        enemy.hasWoodenShield = true;
        if (!enemy.tags.includes('wooden_shield')) enemy.tags.push('wooden_shield');
      }
      if (entData.hasMetalArmor && typeof enemy.equipMetalArmor === 'function') {
        enemy.equipMetalArmor(true);
      }

      this.entityManager.addEntity(enemy);
      this.activeWaveEnemies.push(enemy);

      if (context && context.vfxRenderer) {
        context.vfxRenderer.spawnImpact('parry_spark', safeSpawn.x + 16, safeSpawn.y + 16, {
          radius: 36,
          duration: 0.5
        });
      }
    }

    this.state = 'ACTIVE';
  }

  /**
   * Respaldo dinámico por si una prueba extiende más allá de las 3 oleadas base.
   * @private
   */
  _generateInfiniteWaveConfig(waveNumber) {
    const base = this.waveConfigs[this.waveConfigs.length - 1] || this.waveConfigs[0];
    const sample = base ? base.enemies : [];
    const total = Math.min(8, 3 + waveNumber);
    const enemies = [];
    for (let i = 0; i < total; i++) {
      const tpl = sample[i % Math.max(1, sample.length)] || { archetype: 'hound', element: 'plantas', name: 'Centinela de Prueba' };
      const ang = (i * Math.PI * 2) / total;
      enemies.push({
        archetype: tpl.archetype,
        element: tpl.element,
        name: tpl.name,
        ox: Math.round(Math.cos(ang) * 124),
        oy: Math.round(Math.sin(ang) * 92),
        hasWoodenShield: Boolean(tpl.hasWoodenShield),
        hasMetalArmor: Boolean(tpl.hasMetalArmor)
      });
    }
    return {
      waveNumber,
      title: `OLEADA ${waveNumber} · PRUEBA EXTREMA`,
      subtitle: `${this.activeTrialConfig.trialName} • Intensidad escalada`,
      reward: 12 + waveNumber * 2,
      enemies
    };
  }

  /**
   * Ciclo de actualización por frame: cronometra combate, contabiliza impactos sufridos y evalúa victoria.
   * @param {Object} context
   */
  update(context) {
    const dt = (context && context.deltaTime) || 0.016;

    if (!this.isStarted) {
      if (this.autoStart && this.stateManager && this.stateManager.get('game_state') === 'STATE_PLAYING') {
        this.startHorde(context);
      }
      return;
    }

    const player = (context && context.player) || (this.stateManager ? this.stateManager.get('player') : null);
    if (player) {
      if (this._lastObservedPlayerHp > 0 && player.health < this._lastObservedPlayerHp) {
        this.trialDamageTaken += (this._lastObservedPlayerHp - player.health);
      }
      this._lastObservedPlayerHp = player.health;
    }

    if (this.state === 'ACTIVE') {
      this.trialElapsedSec += dt;
      let aliveCount = 0;
      for (let i = this.activeWaveEnemies.length - 1; i >= 0; i--) {
        const enemy = this.activeWaveEnemies[i];
        if (enemy && !enemy.isDead && enemy.health > 0) {
          aliveCount++;
        }
      }

      if (this.stateManager) {
        this.stateManager.set('horde_enemies_remaining', aliveCount);
      }

      if (aliveCount === 0) {
        this._handleWaveVictory(context);
      }
    } else if (this.state === 'INTERMISSION') {
      this.timer -= dt;
      const secondsLeft = Math.ceil(this.timer);
      if (this.stateManager) {
        this.stateManager.set('horde_intermission', secondsLeft);
      }
      if (this.timer <= 0) {
        for (const deadEnemy of this.activeWaveEnemies) {
          if (this.entityManager) {
            this.entityManager.removeEntity(deadEnemy);
          }
        }
        this.activeWaveEnemies = [];
        this._startWave(this.currentWaveIndex + 1, context);
      }
    }
  }

  /**
   * Calcula la medalla obtenida al cerrar las 3 oleadas temáticas de la Estela.
   * @param {number} elapsedSec
   * @param {number} damageTaken
   * @returns {'gold'|'silver'|'bronze'}
   */
  evaluateMedal(elapsedSec = this.trialElapsedSec, damageTaken = this.trialDamageTaken) {
    const goldT = this.activeTrialConfig?.goldTimeSec || 60;
    const silverT = this.activeTrialConfig?.silverTimeSec || 90;
    if (elapsedSec <= goldT && damageTaken <= 1) return 'gold';
    if (elapsedSec <= silverT) return 'silver';
    return 'bronze';
  }

  /**
   * Celebra el cierre de una oleada o finaliza la prueba de 3 oleadas otorgando medalla y Sello de Maestría.
   * @private
   */
  _handleWaveVictory(context) {
    const prog = context?.progressionManager || null;
    const existingMedal = prog && this.activeTotemId
      ? prog.getTrialMedal(this.currentWorldId, this.activeTotemId)
      : null;

    const config = this.waveConfigs[this.currentWaveIndex - 1];
    const rawWaveReward = config ? config.reward : 14;
    const waveReward = existingMedal
      ? Math.max(2, Math.round(rawWaveReward * TRIAL_REPLAY_ESSENCE_FACTOR))
      : rawWaveReward;

    if (context && context.skillTreeManager && waveReward > 0) {
      context.skillTreeManager.addEssence(waveReward);
    }
    if (context && context.audioManager) context.audioManager.playHeal();
    if (context && context.camera) context.camera.shake(0.3, 0.2);

    const isTrialComplete = this.currentWaveIndex >= this.waveConfigs.length;

    if (!isTrialComplete) {
      this.state = 'INTERMISSION';
      this.timer = 3.5;
      if (this.stateManager) {
        this.stateManager.set('horde_enemies_remaining', 0);
        this.stateManager.set('horde_intermission', 4);
        this.stateManager.set('horde_victory_announcement', {
          title: `¡OLEADA ${this.currentWaveIndex} / ${this.waveConfigs.length} SUPERADA!`,
          rewardText: `+${waveReward} Esencia Ancestral ✦`,
          timer: 3.0
        });
      }
      return;
    }

    // --- FIN DE LA PRUEBA DE 3 OLEADAS ---
    this.isStarted = false;
    this.state = 'VICTORY';
    for (const deadEnemy of this.activeWaveEnemies) {
      if (this.entityManager) this.entityManager.removeEntity(deadEnemy);
    }
    this.activeWaveEnemies = [];
    if (context && context.chunkManager && typeof context.chunkManager.setFieldEnemiesSuppressed === 'function') {
      context.chunkManager.setFieldEnemiesSuppressed(false);
    }

    const medal = this.evaluateMedal(this.trialElapsedSec, this.trialDamageTaken);
    const medalLabel = medal === 'gold' ? 'ORO' : medal === 'silver' ? 'PLATA' : 'BRONCE';
    let bonusSummary = `+${waveReward} ✦`;

    if (prog && this.activeTotemId) {
      const res = prog.recordTrialMedal(this.currentWorldId, this.activeTotemId, medal);
      if (res.isNewGold) {
        const goldEss = this.activeTrialConfig?.goldBonusEssence || 25;
        if (context && context.skillTreeManager) {
          context.skillTreeManager.addEssence(goldEss);
          if (typeof context.skillTreeManager.addMasterySeals === 'function') {
            context.skillTreeManager.addMasterySeals(this.activeTrialConfig?.goldSealReward || 1);
          }
        }
        bonusSummary = `+${waveReward + goldEss} ✦ + 1 Sello de Maestría`;
      }
    }

    if (this.stateManager) {
      this.stateManager.set('horde_enemies_remaining', 0);
      this.stateManager.set('horde_banner_active', false);
      this.stateManager.set('horde_intermission', null);
      this.stateManager.set('horde_victory_announcement', {
        title: `PRUEBA CONQUISTADA · MEDALLA ${medalLabel}`,
        rewardText: `${this.activeTrialConfig.trialName} (${Math.round(this.trialElapsedSec)}s) • ${bonusSummary}`,
        timer: 4.5
      });
      this.stateManager.set('active_dialogue', {
        speaker: 'ESTELA DE DESAFÍO',
        text: `¡${this.activeTrialConfig.trialName} superada con rango ${medalLabel}! (${Math.round(this.trialElapsedSec)}s · ${this.trialDamageTaken} golpes recibidos).`,
        timer: 4.4
      });
    }
  }
}
