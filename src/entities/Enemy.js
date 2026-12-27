import { Entity } from './Entity.js';
import { Vector2 } from '../utils/Vector2.js';
import { CelSpriteAtlas } from '../render/CelSpriteAtlas.js';
import { ECHO_CHAMPIONS } from '../data/monumentVows.js';
import { resolveArchetypeStyle, evaluateDirective, broadcastSquadAlert } from '../ai/CombatDirectives.js';

/**
 * Configuraciones data-driven de los arquetipos enemigos del Lore de 'Be a Legend'.
 */
export const ENEMY_ARCHETYPES = {
  hound: {
    maxHealth: 75,
    speed: 112,
    aggroRange: 136,
    attackRange: 88,
    telegraphTime: 0.40,
    attackDuration: 0.24,
    cooldownTime: 1.35,
    lungeSpeed: 305,
    postureDamage: 24,
    essenceReward: 3
  },
  artillery: {
    maxHealth: 70,
    speed: 86,
    aggroRange: 164,
    preferredMinDist: 88,
    attackRange: 168,
    telegraphTime: 0.48,
    attackDuration: 0.18,
    cooldownTime: 1.85,
    projectileSpeed: 225,
    postureDamage: 22,
    essenceReward: 4
  },
  tank: {
    maxHealth: 135,
    speed: 62,
    aggroRange: 128,
    attackRange: 52,
    telegraphTime: 0.56,
    attackDuration: 0.26,
    cooldownTime: 1.75,
    lungeSpeed: 190,
    postureDamage: 48,
    hasWoodenShield: true,
    essenceReward: 6
  },
  duelist: {
    maxHealth: 110,
    speed: 104,
    aggroRange: 148,
    attackRange: 112,
    telegraphTime: 0.42,
    attackDuration: 0.22,
    cooldownTime: 1.45,
    lungeSpeed: 365,
    postureDamage: 32,
    essenceReward: 5
  },
  slime: {
    maxHealth: 80,
    speed: 82,
    aggroRange: 120,
    attackRange: 76,
    telegraphTime: 0.45,
    attackDuration: 0.24,
    cooldownTime: 1.60,
    lungeSpeed: 250,
    postureDamage: 20,
    essenceReward: 2
  },
  sentinel_ether: {
    maxHealth: 115,
    speed: 92,
    aggroRange: 170,
    preferredMinDist: 96,
    attackRange: 185,
    telegraphTime: 0.46,
    attackDuration: 0.20,
    cooldownTime: 1.70,
    projectileSpeed: 245,
    projectileAltitude: 'high',
    postureDamage: 26,
    essenceReward: 6
  },
  stalker_ambusher: {
    maxHealth: 85,
    speed: 124,
    aggroRange: 162,
    attackRange: 96,
    telegraphTime: 0.36,
    attackDuration: 0.22,
    cooldownTime: 1.25,
    lungeSpeed: 345,
    postureDamage: 26,
    essenceReward: 4
  },
  spore_alchemist: {
    maxHealth: 90,
    speed: 88,
    aggroRange: 170,
    preferredMinDist: 92,
    attackRange: 175,
    telegraphTime: 0.44,
    attackDuration: 0.20,
    cooldownTime: 1.65,
    projectileSpeed: 230,
    projectileAltitude: 'high',
    postureDamage: 24,
    essenceReward: 5
  },
  pyro_smith: {
    maxHealth: 145,
    speed: 72,
    aggroRange: 145,
    attackRange: 74,
    telegraphTime: 0.54,
    attackDuration: 0.26,
    cooldownTime: 1.65,
    lungeSpeed: 220,
    postureDamage: 46,
    hasMetalArmor: true,
    essenceReward: 6
  },
  void_blinker: {
    maxHealth: 125,
    speed: 112,
    aggroRange: 175,
    attackRange: 122,
    telegraphTime: 0.38,
    attackDuration: 0.22,
    cooldownTime: 1.35,
    lungeSpeed: 380,
    postureDamage: 34,
    essenceReward: 6
  },
  rival_roots: {
    maxHealth: 155,
    speed: 108,
    aggroRange: 215,
    preferredMinDist: 72,
    attackRange: 170,
    telegraphTime: 0.42,
    attackDuration: 0.22,
    cooldownTime: 1.35,
    lungeSpeed: 325,
    projectileSpeed: 235,
    projectileAltitude: 'high',
    postureDamage: 30,
    essenceReward: 12
  },
  rival_kinetic: {
    maxHealth: 190,
    speed: 104,
    aggroRange: 220,
    attackRange: 138,
    telegraphTime: 0.46,
    attackDuration: 0.26,
    cooldownTime: 1.30,
    lungeSpeed: 405,
    postureDamage: 46,
    hasMetalArmor: true,
    essenceReward: 15
  },
  rival_ether: {
    maxHealth: 215,
    speed: 114,
    aggroRange: 225,
    preferredMinDist: 82,
    attackRange: 185,
    telegraphTime: 0.40,
    attackDuration: 0.22,
    cooldownTime: 1.25,
    lungeSpeed: 360,
    projectileSpeed: 250,
    projectileAltitude: 'high',
    postureDamage: 36,
    essenceReward: 18
  },
  miniboss_stag: {
    maxHealth: 210,
    speed: 94,
    aggroRange: 195,
    attackRange: 92,
    telegraphTime: 0.46,
    attackDuration: 0.26,
    cooldownTime: 1.35,
    lungeSpeed: 310,
    postureDamage: 42,
    isMiniBoss: true,
    essenceReward: 20
  },
  miniboss_weaver: {
    maxHealth: 255,
    speed: 92,
    aggroRange: 210,
    preferredMinDist: 88,
    attackRange: 190,
    telegraphTime: 0.46,
    attackDuration: 0.22,
    cooldownTime: 1.45,
    projectileSpeed: 240,
    projectileAltitude: 'high',
    postureDamage: 36,
    isMiniBoss: true,
    essenceReward: 24
  },
  miniboss_warden: {
    maxHealth: 310,
    speed: 80,
    aggroRange: 205,
    attackRange: 84,
    telegraphTime: 0.52,
    attackDuration: 0.28,
    cooldownTime: 1.40,
    lungeSpeed: 255,
    postureDamage: 50,
    hasMetalArmor: true,
    isMiniBoss: true,
    essenceReward: 28
  },
  miniboss_reaver: {
    maxHealth: 360,
    speed: 116,
    aggroRange: 220,
    attackRange: 145,
    telegraphTime: 0.40,
    attackDuration: 0.22,
    cooldownTime: 1.25,
    lungeSpeed: 375,
    projectileSpeed: 250,
    projectileAltitude: 'high',
    postureDamage: 42,
    isMiniBoss: true,
    essenceReward: 34
  },
  boss_bramble: {
    maxHealth: 340,
    speed: 78,
    aggroRange: 210,
    attackRange: 76,
    telegraphTime: 0.54,
    attackDuration: 0.28,
    cooldownTime: 1.45,
    lungeSpeed: 245,
    postureDamage: 42,
    hasWoodenShield: true,
    isBoss: true,
    essenceReward: 40
  },
  boss_spore: {
    maxHealth: 380,
    speed: 84,
    aggroRange: 225,
    preferredMinDist: 92,
    attackRange: 205,
    telegraphTime: 0.50,
    attackDuration: 0.24,
    cooldownTime: 1.55,
    projectileSpeed: 235,
    projectileAltitude: 'high',
    postureDamage: 34,
    isBoss: true,
    essenceReward: 48
  },
  boss_forge: {
    maxHealth: 440,
    speed: 74,
    aggroRange: 215,
    attackRange: 80,
    telegraphTime: 0.58,
    attackDuration: 0.30,
    cooldownTime: 1.50,
    lungeSpeed: 265,
    postureDamage: 50,
    hasMetalArmor: true,
    isBoss: true,
    essenceReward: 56
  },
  boss_astral: {
    maxHealth: 520,
    speed: 108,
    aggroRange: 230,
    attackRange: 160,
    telegraphTime: 0.44,
    attackDuration: 0.24,
    cooldownTime: 1.30,
    lungeSpeed: 350,
    projectileSpeed: 255,
    projectileAltitude: 'high',
    postureDamage: 40,
    isBoss: true,
    essenceReward: 65
  }
};

/**
 * @module Enemy
 * @description Sistema modular y escalable de IA Enemiga para 'Be a Legend'.
 * Soporta los 4 arquetipos tácticos de las facciones del Lore:
 * - `hound` (Sabueso de Zarzas): Flanqueo veloz y embestida en salto.
 * - `artillery` (Esporífero Artillero): Posicionamiento a distancia (Kiting) y proyectiles deflectables con Parry.
 * - `tank` (Centinela Pavés): Escudo de roble frontal (destructible permanentemente con Fuego) y golpe sísmico.
 * - `duelist` (Duelista Implacable): Esgrima orbital, amagues y estocadas relámpago para duelos de Parry/Dash-Cancel.
 * Incluye telegrafía visual/sonora AAA, estados alterados, Squash & Stretch y recompensas de Esencia Ancestral.
 * @author Be a Legend Team
 * @version 3.0.0
 */
export class Enemy extends Entity {
  /**
   * @param {number} x - Posición X inicial
   * @param {number} y - Posición Y inicial
   * @param {string} [elementalAffinity='plantas'] - 'plantas' | 'fuego' | 'kinetic'
   * @param {string} [name='Enemigo Corrompido'] - Nombre descriptivo
   * @param {string} [archetype='hound'] - 'hound' | 'artillery' | 'tank' | 'duelist' | 'slime'
   */
  constructor(x, y, elementalAffinity = 'plantas', name = 'Slime Elemental', archetype = null) {
    // Inferir arquetipo automáticamente si no se especificó en niveles heredados
    if (!archetype) {
      if (elementalAffinity === 'kinetic') archetype = 'duelist';
      else if (elementalAffinity === 'fuego') archetype = 'artillery';
      else if (elementalAffinity === 'astral' || elementalAffinity === 'eter') archetype = 'sentinel_ether';
      else archetype = 'hound';
    }
    const resolvedArchetype = ENEMY_ARCHETYPES[archetype] ? archetype : 'slime';
    const cfg = ENEMY_ARCHETYPES[resolvedArchetype];
    const size = cfg.isBoss ? 44 : (cfg.isMiniBoss ? 38 : 32);

    super(x, y, size, size);
    this.elementalAffinity = elementalAffinity;
    this.name = name;
    this.archetype = resolvedArchetype;
    this.config = cfg;
    /** @type {Readonly<Object>} Estilo táctico combinable de IA (`Predator|Phalanx|Skirmisher|Zealot`) */
    this.aiStyle = resolveArchetypeStyle(resolvedArchetype);
    this._directiveTimer = Math.random() * 0.25;
    this._directiveCache = {
      approachWeight: this.aiStyle.approachWeight,
      strafeWeight: this.aiStyle.strafeWeight,
      aggroRangeMult: this.aiStyle.aggroRangeMult,
      speedMult: 1.0,
      preferHighGround: Boolean(this.aiStyle.preferHighGround)
    };
    this._journalSeenRecorded = false;
    this.isBoss = Boolean(cfg.isBoss);
    this.isMiniBoss = Boolean(cfg.isMiniBoss);
    this.phase = 1;
    this.bossId = null;
    this.linkId = null;
    this.worldSeal = false;
    this.rewardWeapon = null;
    this.rewardShield = null;
    this.canSplit = false;
    this._bossVolleyToggle = 0;

    this.tags.push('enemy');
    this._isEnemy = true;
    this.tags.push('solid');
    this.tags.push(`elem_${elementalAffinity}`);
    if (this.isBoss) {
      this.tags.push('boss');
    } else if (this.isMiniBoss) {
      this.tags.push('miniboss');
    }

    /** @type {boolean} Escudo pesado de roble (destructible permanentemente con Fuego) */
    this.hasWoodenShield = !!this.config.hasWoodenShield;
    this._initialWoodenShield = this.hasWoodenShield;
    if (this.hasWoodenShield) {
      this.tags.push('wooden_shield');
    }

    /** @type {boolean} Coraza volcánica pesada (quebrable con Cinética o Éter) */
    this.hasMetalArmor = !!this.config.hasMetalArmor;
    this._initialMetalArmor = this.hasMetalArmor;
    if (this.hasMetalArmor) {
      this.tags.push('metal_armor');
    }

    this.health = this.config.maxHealth;
    this.max_health = this.config.maxHealth;

    // --- Máquina de Estados de IA (FSM) ---
    /** @type {'IDLE'|'PATROL'|'CHASE'|'TELEGRAPH'|'ATTACK'|'COOLDOWN'} */
    this.aiState = 'IDLE';
    this.aiTimer = 0.5 + Math.random() * 0.8;
    this.facing = 'down';
    this.aimDir = new Vector2(0, 1);
    this.attackVector = new Vector2(0, 1);
    this.strafeSign = Math.random() > 0.5 ? 1 : -1;
    this.patrolTarget = new Vector2(x, y);

    // --- Temporizadores de Estado, Quemadura, Espinas, Éter y Reaparición ---
    this.hurtTimer = 0;
    this.burnTickTimer = 0;
    this.thornTickTimer = 0;
    this.etherTickTimer = 0;
    this._hasGrantedKillEssence = false;
    this._parryEssenceGranted = false;
    this.initialX = x;
    this.initialY = y;
    this.respawnTimer = 0;
    this.isDead = false;

    // --- Escáner de Sigilo Opcional (archivado e inactivo salvo que StealthSystem esté habilitado) ---
    this.stealthVisionRange = this.config.stealthVisionRange || 112;
    this.stealthHalfAngle = this.config.stealthHalfAngle || (Math.PI / 6);
    this._stealthScanTimer = Math.random() * 0.12;
    this.isAlerted = false;
    /** @type {number} Sospecha acumulada (0-100) reciclable por StealthSystem */
    this.suspicion = 0;
    this.loseAggroTimer = 0;
    /** @type {number} Distancia cuadrada al jugador cacheadas del frame actual para evitar recalcular en main/HUD */
    this._lastPlayerDistSq = Infinity;

    // --- Animación Procedural Viva, KO Launch y Habilidades Regionales ---
    this.animClock = 0;
    this._walkPhase = Math.random() * Math.PI * 2;
    this.bobPhase = Math.random() * Math.PI * 2;
    this.scaleX = 1.0;
    this.scaleY = 1.0;
    this.koLaunchTimer = 0;
    this.koVelX = 0;
    this.koVelY = 0;
    this.koSpinAngle = 0;
    this.introRoarTimer = 0;
    this._introShown = false;
    this._firstParryCinematicShown = false;
    this._lastHitAttack = null;
    this._blinkCooldown = 0;
    /** @type {number} Rastro suavizado de daño [0..1] para la barra de vida flotante sobre el enemigo */
    this._ghostHealthPct = 1.0;

    // Hitbox precisa en la base para colisiones y Y-Sorting
    this.hitbox = this.isBoss
      ? { offsetX: 8, offsetY: 20, width: 28, height: 22 }
      : this.isMiniBoss
        ? { offsetX: 7, offsetY: 16, width: 24, height: 18 }
        : { offsetX: 5, offsetY: 14, width: 22, height: 16 };
    this._hitboxCache.width = this.hitbox.width;
    this._hitboxCache.height = this.hitbox.height;
  }

  /**
   * Equipa la Coraza Volcánica reemplazando opcionalmente el escudo de roble heredado del arquetipo.
   * @param {boolean} [replaceWoodenShield=true]
   */
  equipMetalArmor(replaceWoodenShield = true) {
    this.hasMetalArmor = true;
    this._initialMetalArmor = true;
    if (!this.tags.includes('metal_armor')) {
      this.tags.push('metal_armor');
    }
    if (replaceWoodenShield) {
      this.hasWoodenShield = false;
      this._initialWoodenShield = false;
      if (this.tags.includes('wooden_shield')) {
        this.tags = this.tags.filter((t) => t !== 'wooden_shield');
      }
    }
  }

  /**
   * Quebra de forma permanente la Coraza Volcánica del enemigo al recibir Cinética o Éter.
   * @param {Object} context
   */
  shatterMetalArmor(context) {
    this.hasMetalArmor = false;
    this._initialMetalArmor = false;
    this.tags = this.tags.filter((t) => t !== 'metal_armor');
    this.activeEffects.delete('metal_armor');
    this.applyEffect('armor_break', 4.5);
    this.applyEffect('staggered', 2.0);
    this.scaleX = 0.78;
    this.scaleY = 1.24;
  }

  /**
   * Aplica un escalado moderado de World-State Tiering según hitos del Brazalete.
   * @param {number} [mult=1.0]
   */
  applyTierScaling(mult = 1.0) {
    const m = Math.max(1.0, Math.min(1.4, Number(mult) || 1.0));
    if (m <= 1.01) return;
    const prevMax = this.max_health || this.config.maxHealth;
    const nextMax = Math.round(prevMax * m);
    this.max_health = nextMax;
    this.health = Math.min(nextMax, Math.round(this.health * m));
  }

  /**
   * Incinera y destruye de forma permanente el escudo de roble del Centinela Pavés.
   * @param {Object} context
   */
  burnWoodenShield(context) {
    this.hasWoodenShield = false;
    this._initialWoodenShield = false;
    this.tags = this.tags.filter(t => t !== 'wooden_shield');
    this.activeEffects.delete('wooden_shield');
    this.applyEffect('staggered', 2.4);
    this.scaleX = 0.78;
    this.scaleY = 1.24;
  }

  /**
   * Recibe daño, aplica deformación elástica, textos flotantes y otorga Esencia Ancestral al morir.
   * @param {number} amount
   * @param {Object} attack
   * @param {Object} context
   * @param {boolean} [isCritical=false]
   */
  takeDamage(amount, attack, context, isCritical = false) {
    if (this.isDead) return;

    this._lastHitAttack = attack || null;
    const safeAmount = Number.isFinite(amount) ? amount : 0;
    this.health = Math.max(0, this.health - safeAmount);
    this.hurtTimer = 0.20;
    this.scaleX = 1.28;
    this.scaleY = 0.76;

    // Interrumpir telegrafía si recibe un golpe crítico, Finisher o súper efectivo
    const atkElem = attack ? attack.element : 'physical';
    const defElem = this.elementalAffinity;
    const isSuper = (
      (atkElem === 'fuego' && (defElem === 'plantas' || defElem === 'raices' || defElem === 'tierra')) ||
      ((atkElem === 'plantas' || atkElem === 'tierra') && defElem === 'kinetic') ||
      (atkElem === 'kinetic' && defElem === 'fuego') ||
      (atkElem === 'eter' && (defElem === 'astral' || (defElem === 'kinetic' && this.hasMetalArmor)))
    );
    const isResist = (
      ((atkElem === 'plantas' || atkElem === 'tierra') && defElem === 'fuego') ||
      (atkElem === 'kinetic' && (defElem === 'plantas' || defElem === 'raices' || defElem === 'tierra')) ||
      (atkElem === 'fuego' && defElem === 'kinetic')
    );

    const isCriticalOrStealth = Boolean(isCritical || (attack && attack.isStealthStrike));

    if (isCriticalOrStealth || isSuper || (attack && attack.isFinisher)) {
      if (this.aiState === 'TELEGRAPH') {
        this.aiState = 'COOLDOWN';
        this.aiTimer = 0.75;
      }
    }

    let color = '#f8fafc';
    let label = String(Math.round(amount));
    if (isCriticalOrStealth) {
      color = '#fde047';
      label = `¡${Math.round(amount)}!`;
    } else if (isSuper) {
      color = '#fb923c';
      label = `${Math.round(amount)} ✦`;
    } else if (isResist) {
      color = '#94a3b8';
    } else if (attack && attack.isFinisher) {
      color = '#38bdf8';
    }

    if (context && context.uiManager && context.camera) {
      context.uiManager.spawnDamageNumber(this.pos.x + this.width / 2, this.pos.y - 2, label, color);
    }

    // Transición a Fase II para Guardianes Regionales y Mini-Jefes al llegar al 50% de vida
    if ((this.isBoss || this.isMiniBoss) && this.phase === 1 && this.health > 0 && this.health <= this.max_health * 0.5) {
      this.phase = 2;
      this.config = {
        ...this.config,
        cooldownTime: Math.max(0.75, (this.config.cooldownTime || 1.4) * (this.isBoss ? 0.78 : 0.85))
      };
      const bcx = this.pos.x + this.width * 0.5;
      const bcy = this.pos.y + this.height * 0.5;
      if (context && context.engine) context.engine.hitStop(this.isBoss ? 0.045 : 0.030);
      if (context && context.camera) context.camera.shake(this.isBoss ? 0.6 : 0.38, 0.30);
      if (context && context.audioManager) context.audioManager.playExplosion();
      if (context && context.vfxRenderer) {
        const fxType = (this.elementalAffinity === 'astral' || this.elementalAffinity === 'eter')
          ? 'ether_burst'
          : this.elementalAffinity === 'fuego' ? 'fire_burst' : 'wood_explosion';
        context.vfxRenderer.spawnImpact(fxType, bcx, bcy, { radius: this.isBoss ? 64 : 48, duration: 0.42 });
      }
      if (this.isBoss && !this._climaxTriggered && context && typeof context.triggerBossClimax === 'function') {
        this._climaxTriggered = true;
        const accent = (this.elementalAffinity === 'astral' || this.elementalAffinity === 'eter')
          ? '#C084FC'
          : this.elementalAffinity === 'fuego' ? '#FB923C' : '#4ADE80';
        context.triggerBossClimax(this, accent, (res) => {
          const hits = res?.hits || 0;
          if (hits > 0 && !this.isDead) {
            const breachDmg = Math.min(Math.round(this.max_health * 0.22), hits * 14);
            this.health = Math.max(1, this.health - breachDmg);
            this.stunTimer = Math.max(this.stunTimer || 0, 1.4);
            if (context.uiManager && typeof context.uiManager.pushRewardFeed === 'function') {
              context.uiManager.pushRewardFeed({
                id: 'climax_breach',
                label: '¡RUPTURA EN 1ª PERSONA!',
                text: `-${breachDmg} HP`,
                accent
              });
            }
          }
        });
      } else if (this.isBoss && context && context.state) {
        context.state.set('active_dialogue', {
          speaker: (this.name || 'GUARDIÁN').toUpperCase(),
          text: '¡FASE II! ¡La corrupción de la Reliquia desata su verdadera furia!',
          timer: 3.4
        });
      }
    }

    // Muerte, explosión de partículas, recompensa de Esencia Ancestral y programación de Respawn
    if (this.health <= 0) {
      this._handleDefeat(context);
    } else if (this.aiState === 'IDLE' || this.aiState === 'PATROL') {
      // Cualquier impacto recibido fuera del cono de visión despierta de inmediato al enemigo
      this.aiState = 'CHASE';
      this.isAlerted = true;
      this.loseAggroTimer = 4.0;
      const attacker = (context && context.player) || (attack && attack.owner);
      if (attacker && attacker.pos) {
        const ax = (attacker.pos.x + (attacker.width || 32) * 0.5) - (this.pos.x + this.width * 0.5);
        const ay = (attacker.pos.y + (attacker.height || 32) * 0.5) - (this.pos.y + this.height * 0.5);
        this._faceVector(ax, ay, 1.0);
      } else if (attack && typeof attack.originX === 'number' && typeof attack.originY === 'number') {
        const ax = attack.originX - (this.pos.x + this.width * 0.5);
        const ay = attack.originY - (this.pos.y + this.height * 0.5);
        this._faceVector(ax, ay, 1.0);
      }
    }
  }

  /**
   * Gestiona la derrota del enemigo, liberando Esencia Ancestral y limpiando ataques activos.
   * @private
   */
  _handleDefeat(context) {
    this.isDead = true;
    this.respawnTimer = (this.noRespawn || this.hasTag('no_respawn')) ? 999999 : 14.0;
    this.tags = this.tags.filter(t => t !== 'solid');
    if (context && context.entityManager) {
      context.entityManager._solidsCache = null;
      if (context.entityManager.solidGrid) {
        context.entityManager.solidGrid.remove(this);
      }
    }
    if (context && context.combatManager) {
      context.combatManager.cancelAttacksFrom(this);
    }

    const cx = this.pos.x + this.width / 2;
    const cy = this.pos.y + this.height / 2;

    // Remate dramático estilo Super Smash Bros para Jefes Regionales y Mini-Jefes
    if (this.isBoss || this.isMiniBoss) {
      const pl = context ? context.player : null;
      const ldx = pl ? (cx - (pl.pos.x + pl.width * 0.5)) : 1;
      const ldy = pl ? (cy - (pl.pos.y + pl.height * 0.5)) : -0.4;
      const len = Math.hypot(ldx, ldy) || 1;
      this.koLaunchTimer = this.isBoss ? 0.85 : 0.65;
      this.koVelX = (ldx / len) * (this.isBoss ? 195 : 165);
      this.koVelY = (ldy / len) * (this.isBoss ? 195 : 165) - 35;
      this.koSpinAngle = 0;
      if (context && context.cinematicDirector && typeof context.cinematicDirector.triggerSmashKO === 'function') {
        context.cinematicDirector.triggerSmashKO(this, this._lastHitAttack, context);
      }
    }

    if (context && context.vfxRenderer) {
      context.vfxRenderer.spawnImpact('fire_burst', cx, cy, { radius: 34, duration: 0.42 });
      for (let i = 0; i < 10; i++) {
        const ang = (Math.PI * 2 * i) / 10;
        context.vfxRenderer.addParticle({
          x: cx,
          y: cy,
          vx: Math.cos(ang) * (60 + Math.random() * 50),
          vy: Math.sin(ang) * (60 + Math.random() * 50),
          size: 3.5,
          life: 0.45,
          color: '#facc15'
        });
      }
    }

    const baseReward = this._echoEssenceReward || this.config.essenceReward || 6;
    const reward = this._hasGrantedKillEssence ? 1 : baseReward;
    this._hasGrantedKillEssence = true;
    if (context && context.journalSystem && typeof context.journalSystem.recordEnemy === 'function') {
      context.journalSystem.recordEnemy(
        this.archetype,
        this.name,
        this.elementalAffinity,
        this.aiStyle?.id || 'Zealot',
        true
      );
      this._journalSeenRecorded = true;
    }
    if (context && context.skillTreeManager) {
      if (context.essenceOrbSystem && typeof context.essenceOrbSystem.spawnBurst === 'function') {
        context.essenceOrbSystem.spawnBurst(
          this.pos.x + this.width * 0.5,
          this.pos.y + this.height * 0.5,
          reward,
          { applyResonance: true, sourceLabel: this.isBoss || this.isMiniBoss ? this.name : 'Esencia Ancestral' }
        );
      } else {
        context.skillTreeManager.addEssence(reward);
        if (context.uiManager && typeof context.uiManager.pushRewardFeed === 'function') {
          context.uiManager.pushRewardFeed({
            id: 'essence_gain',
            label: 'Esencia Ancestral',
            amount: reward,
            accent: '#C8A25A'
          });
        }
      }
      // Otorgar Sello de Maestría único por derrota de Subjefe, Jefe Regional o Eco de Acero
      if (!this._sealGranted && (this.isMiniBoss || this.isBoss || this.hasTag('echo_champion'))) {
        this._sealGranted = true;
        const sealId = this.bossId || this.linkId || this._echoId || this.name;
        const prog = context.progressionManager;
        const alreadyClaimed = prog && prog.resolvedLinks && prog.resolvedLinks.has(`seal:${sealId}`);
        if (!alreadyClaimed) {
          if (prog && prog.resolvedLinks) {
            prog.resolvedLinks.add(`seal:${sealId}`);
            if (typeof prog._scheduleSave === 'function') prog._scheduleSave();
          }
          if (typeof context.skillTreeManager.addMasterySeals === 'function') {
            const seals = this._echoSealReward || 1;
            context.skillTreeManager.addMasterySeals(seals);
            if (context.uiManager && typeof context.uiManager.pushRewardFeed === 'function') {
              context.uiManager.pushRewardFeed({
                id: 'mastery_seal',
                label: this.hasTag('echo_champion') ? 'Eco Conquistado · Sello' : 'Sello de Maestría',
                amount: seals,
                accent: '#D4A349'
              });
            }
          }
        }
      }
    }
    if (this._echoSourceProp) {
      this._echoSourceProp.isConsumed = true;
      this._echoSourceProp.isActivated = true;
      this._echoSourceProp._echoActive = false;
    }
    if (context && context.uiManager && context.camera) {
      context.uiManager.spawnDamageNumber(cx, this.pos.y - 12, `+${reward} ✦`, '#facc15');
    }

    // Estallido final de Slime mutagénico (si posee canSplit)
    if (this.canSplit && context) {
      if (context.vfxRenderer) {
        context.vfxRenderer.spawnImpact('earth_root', cx, cy, { radius: 46, duration: 0.4 });
      }
      const pl = context.player;
      if (pl && !pl.isDead && !pl.hasTag('iframe')) {
        const px = pl.pos.x + pl.width * 0.5;
        const py = pl.pos.y + pl.height * 0.5;
        if ((px - cx) * (px - cx) + (py - cy) * (py - cy) <= 30 * 30 && typeof pl.takeDamage === 'function') {
          pl.takeDamage(1, { heartDamage: 1, hitbox: { x: cx - 16, y: cy - 16, width: 32, height: 32 } }, context);
        }
      }
    }

    // Desbloqueo de equipo otorgado por enemigos únicos / guardianes
    if (context && context.equipmentManager) {
      if (this.rewardWeapon) context.equipmentManager.unlockWeapon(this.rewardWeapon);
      if (this.rewardShield) context.equipmentManager.unlockShield(this.rewardShield);
    }

    // Enlace lógico al morir (desbloquea compuertas o portales sellados)
    if ((this.bossId || this.linkId) && context && context.progressionManager) {
      const worldId = context.state ? context.state.get('current_world') : null;
      if (worldId) {
        context.progressionManager.registerLinkEvent(worldId, this.linkId || this.bossId, context, { x: cx, y: cy });
      }
    }

    // Conquista de Sello Regional (desbloquea el siguiente mundo o el Altar de la Unificación final)
    if (this.worldSeal && context && context.progressionManager) {
      const worldId = context.state ? context.state.get('current_world') : null;
      if (worldId) {
        const newlyCompleted = context.progressionManager.completeWorld(worldId, context.state);
        if (newlyCompleted && context.state) {
          const isFinalWorld = worldId === 'astral_citadel';
          context.state.set('horde_victory_announcement', {
            title: isFinalWorld ? '¡ARCONTE DEL ECLIPSE DERROTADO!' : 'SELLO REGIONAL LIBERADO',
            rewardText: isFinalWorld
              ? 'El Altar de la Unificación del Cenit resplandece. Cruza el umbral final para culminar tu leyenda.'
              : `${this.name} derrotado • El portal al siguiente mundo resplandece.`
          });
          if (isFinalWorld) {
            context.state.set('level_objective', 'Cruza el Altar de la Unificación en el extremo este para completar la Reliquia');
          }
        }
      }
    }
  }

  /**
   * Orienta al enemigo hacia un vector direccional.
   * @private
   */
  _faceVector(dx, dy, maxTurnLerp = 1.0) {
    const len = Math.hypot(dx, dy) || 1;
    const nx = dx / len;
    const ny = dy / len;

    this.aimDir.x += (nx - this.aimDir.x) * maxTurnLerp;
    this.aimDir.y += (ny - this.aimDir.y) * maxTurnLerp;
    const aLen = Math.hypot(this.aimDir.x, this.aimDir.y) || 1;
    this.aimDir.x /= aLen;
    this.aimDir.y /= aLen;

    if (Math.abs(this.aimDir.x) >= Math.abs(this.aimDir.y)) {
      this.facing = this.aimDir.x >= 0 ? 'right' : 'left';
    } else {
      this.facing = this.aimDir.y >= 0 ? 'down' : 'up';
    }
  }

  /**
   * Desplaza al enemigo de forma segura usando PhysicsSystem.
   * @private
   */
  _moveSafe(vx, vy, dt, physics) {
    const slowMult = (this.hasTag('enredado_espinas') ? 0.52 : 1.0) * (this.hasTag('sobrecarga_eter') ? 0.68 : 1.0);
    const targetX = this.pos.x + vx * slowMult * dt;
    const targetY = this.pos.y + vy * slowMult * dt;
    if (physics && typeof physics.moveWithCollisions === 'function') {
      const safe = physics.moveWithCollisions(this, targetX, targetY);
      this.pos.set(safe.x, safe.y);
    } else {
      this.pos.set(targetX, targetY);
    }
  }

  /**
   * Ejecuta la acción ofensiva correspondiente al arquetipo tras finalizar la telegrafía.
   * @private
   */
  _launchArchetypeAttack(context) {
    const combat = context.combatManager;
    const projSys = context.projectileSystem;
    if (!combat && !projSys) return;

    const cx = this.pos.x + this.width / 2;
    const cy = this.pos.y + this.height / 2;
    const dx = this.attackVector.x;
    const dy = this.attackVector.y;

    this.scaleX = 1.26;
    this.scaleY = 0.78;

    // Retadores Espejo de Poderes (Raíces, Embestida, Éter)
    if (this.archetype === 'rival_roots') {
      this._bossVolleyToggle = (this._bossVolleyToggle + 1) % 2;
      if (this._bossVolleyToggle === 0 && (projSys || combat)) {
        const baseAng = Math.atan2(dy, dx);
        for (const off of [-0.18, 0.18]) {
          const ang = baseAng + off;
          const odx = Math.cos(ang);
          const ody = Math.sin(ang);
          if (projSys && typeof projSys.spawn === 'function') {
            projSys.spawn({
              owner: this,
              type: 'projectile',
              element: 'plantas',
              spriteKey: 'poison_orb',
              isFriendly: false,
              reflectable: true,
              damage: 20,
              postureDamage: 26,
              duration: 1.9,
              x: cx + odx * 16,
              y: cy + ody * 16,
              dx: odx,
              dy: ody,
              speed: this.config.projectileSpeed || 235,
              radius: 8,
              altitude: 'high',
              destroyOnHit: true,
              applyEffect: { tag: 'inmovilizado_raices', duration: 0.9 }
            });
          }
        }
        return;
      }
    } else if (this.archetype === 'rival_ether') {
      if (projSys && typeof projSys.spawn === 'function') {
        const baseAng = Math.atan2(dy, dx);
        for (const off of [-0.22, 0.22]) {
          const ang = baseAng + off;
          const odx = Math.cos(ang);
          const ody = Math.sin(ang);
          projSys.spawn({
            owner: this,
            type: 'projectile',
            element: 'eter',
            spriteKey: 'ether_orb',
            isFriendly: false,
            reflectable: true,
            damage: 22,
            postureDamage: 30,
            duration: 2.0,
            x: cx + odx * 16,
            y: cy + ody * 16,
            dx: odx,
            dy: ody,
            speed: this.config.projectileSpeed || 250,
            radius: 8,
            altitude: 'high',
            destroyOnHit: true,
            applyEffect: { tag: 'sobrecarga_eter', duration: 2.2 }
          });
        }
        return;
      }
    } else if (this.archetype === 'rival_kinetic' && combat) {
      if (context && context.vfxRenderer) {
        context.vfxRenderer.spawnImpact('kinetic_impact', cx + dx * 20, cy + dy * 20, { radius: 44, duration: 0.34 });
      }
    }

    const isRangedKiter = (
      this.archetype === 'artillery' ||
      this.archetype === 'sentinel_ether' ||
      this.archetype === 'spore_alchemist' ||
      this.archetype === 'miniboss_weaver' ||
      this.archetype === 'boss_spore'
    );
    if (isRangedKiter) {
      const pSpeed = this.config.projectileSpeed || 225;
      const projElem = (this.archetype === 'sentinel_ether' || this.archetype === 'miniboss_reaver')
        ? 'eter'
        : this.elementalAffinity;
      const spriteKey = this.archetype === 'sentinel_ether'
        ? 'ether_orb'
        : (this.archetype === 'spore_alchemist' || this.archetype === 'miniboss_weaver')
          ? 'poison_orb'
          : undefined;
      const spawnBossOrb = (angOffset, speedMult = 1.0) => {
        const baseAng = Math.atan2(dy, dx) + angOffset;
        const odx = Math.cos(baseAng);
        const ody = Math.sin(baseAng);
        const sx = cx + odx * 16;
        const sy = cy + ody * 16;
        if (projSys && typeof projSys.spawn === 'function') {
          projSys.spawn({
            owner: this,
            type: 'projectile',
            element: projElem,
            spriteKey,
            isFriendly: false,
            reflectable: true,
            damage: 22,
            postureDamage: this.config.postureDamage,
            duration: 2.3,
            x: sx,
            y: sy,
            dx: odx,
            dy: ody,
            speed: pSpeed * speedMult,
            radius: 8,
            altitude: this.config.projectileAltitude || 'high',
            destroyOnHit: true
          });
        } else if (combat) {
          combat.addAttack({
            owner: this,
            type: 'projectile',
            isProjectile: true,
            element: projElem,
            damage: 22,
            postureDamage: this.config.postureDamage,
            duration: 2.3,
            x: sx,
            y: sy,
            dx: odx,
            dy: ody,
            speed: pSpeed * speedMult,
            destroyOnHit: true,
            hitbox: { x: sx - 8, y: sy - 8, width: 16, height: 16 },
            update: function (dt) {
              this.x += this.dx * this.speed * dt;
              this.y += this.dy * this.speed * dt;
              this.hitbox.x = this.x - 8;
              this.hitbox.y = this.y - 8;
            }
          });
        }
      };

      if (this.archetype === 'boss_spore' || this.archetype === 'miniboss_weaver') {
        spawnBossOrb(-0.32, 1.0);
        spawnBossOrb(0, 1.05);
        spawnBossOrb(0.32, 1.0);
        if (this.phase >= 2 && this.archetype === 'boss_spore') {
          this._bossVolleyToggle = (this._bossVolleyToggle + 1) % 2;
          if (this._bossVolleyToggle === 0) {
            for (let k = 0; k < 6; k++) {
              spawnBossOrb((k * Math.PI * 2) / 6, 0.85);
            }
          }
        }
      } else {
        spawnBossOrb(0, 1.0);
      }
      return;
    }

    if (this.archetype === 'boss_astral' || this.archetype === 'miniboss_reaver') {
      this._bossVolleyToggle = (this._bossVolleyToggle + 1) % 2;
      if (this._bossVolleyToggle === 0 && (projSys || combat)) {
        const pSpeed = this.config.projectileSpeed || 255;
        const baseAng = Math.atan2(dy, dx);
        const offsets = this.phase >= 2 ? [-0.42, -0.14, 0.14, 0.42] : [-0.26, 0, 0.26];
        for (let i = 0; i < offsets.length; i++) {
          const ang = baseAng + offsets[i];
          const odx = Math.cos(ang);
          const ody = Math.sin(ang);
          const sx = cx + odx * 16;
          const sy = cy + ody * 16;
          if (projSys && typeof projSys.spawn === 'function') {
            projSys.spawn({
              owner: this,
              type: 'projectile',
              element: 'eter',
              spriteKey: 'astral_orb',
              isFriendly: false,
              reflectable: true,
              damage: 24,
              postureDamage: this.config.postureDamage,
              duration: 2.2,
              x: sx,
              y: sy,
              dx: odx,
              dy: ody,
              speed: pSpeed,
              radius: 9,
              altitude: 'high',
              destroyOnHit: true
            });
          }
        }
        return;
      }
    }

    if (!combat) return;

    // Ataque cuerpo a cuerpo en embestida (incluye arquetipos regionales y Mini-Jefes melee)
    const dur = this.config.attackDuration || 0.24;
    const boxSize = (this.archetype === 'boss_forge' || this.archetype === 'miniboss_warden') ? 48
      : (this.archetype === 'boss_bramble' || this.archetype === 'miniboss_stag') ? 44
        : (this.archetype === 'tank' || this.archetype === 'pyro_smith') ? 42 : 30;
    const reach = (
      this.archetype === 'duelist' ||
      this.archetype === 'void_blinker' ||
      this.archetype === 'boss_astral' ||
      this.archetype === 'miniboss_reaver'
    ) ? 26 : 18;
    const self = this;

    combat.addAttack({
      owner: this,
      type: (this.archetype === 'tank' || this.archetype === 'pyro_smith' || this.archetype === 'boss_bramble' || this.archetype === 'boss_forge' || this.archetype === 'miniboss_warden') ? 'strong' : 'weak',
      element: this.elementalAffinity,
      damage: this.isBoss ? 26 : (this.isMiniBoss ? 25 : 24),
      postureDamage: this.config.postureDamage || 24,
      duration: dur,
      destroyOnHit: false,
      hitEntities: new Set(),
      hitbox: {
        x: cx + dx * reach - boxSize / 2,
        y: cy + dy * reach - boxSize / 2,
        width: boxSize,
        height: boxSize
      },
      update: function() {
        const curX = self.pos.x + self.width / 2;
        const curY = self.pos.y + self.height / 2;
        this.hitbox.x = curX + dx * reach - boxSize / 2;
        this.hitbox.y = curY + dy * reach - boxSize / 2;
      }
    });

    // Ataques especiales de Fase II para Guardianes Cuerpo a Cuerpo
    if (this.archetype === 'boss_bramble' && this.phase >= 2 && projSys && typeof projSys.spawn === 'function') {
      const baseAng = Math.atan2(dy, dx);
      const offsets = [-0.28, 0, 0.28];
      for (let i = 0; i < offsets.length; i++) {
        const ang = baseAng + offsets[i];
        projSys.spawn({
          owner: this,
          type: 'projectile',
          element: 'plantas',
          spriteKey: 'poison_orb',
          isFriendly: false,
          reflectable: true,
          damage: 20,
          postureDamage: 24,
          duration: 1.9,
          x: cx + Math.cos(ang) * 18,
          y: cy + Math.sin(ang) * 18,
          dx: Math.cos(ang),
          dy: Math.sin(ang),
          speed: 215,
          radius: 8,
          altitude: 'high',
          destroyOnHit: true
        });
      }
    } else if ((this.archetype === 'boss_forge' || this.archetype === 'miniboss_warden') && this.phase >= 2) {
      const magmaR = this.isBoss ? 62 : 48;
      combat.addAttack({
        owner: this,
        type: 'zone',
        isMagmaZone: true,
        element: 'fuego',
        damage: 1,
        heartDamage: 1,
        postureDamage: 28,
        duration: 1.8,
        maxDuration: 1.8,
        originX: cx,
        originY: cy,
        radius: magmaR,
        hitEntities: new Set(),
        hitbox: { x: cx - magmaR, y: cy - magmaR, width: magmaR * 2, height: magmaR * 2 }
      });
    }
  }

  /**
   * Evalúa la detección del jugador de forma ultra ligera (O(1)).
   * Cuando `stealthSystem` está desactivado (comportamiento estándar), usa aggro directo por radio
   * sin lanzar rayos ni evaluar conos de visión cada fotograma.
   * Si `stealthSystem.enabled === true`, delega al módulo compacto de detección y sigilo.
   * @param {Object} player
   * @param {number} distSq - Distancia al cuadrado entre enemigo y jugador
   * @param {number} toPlayerX
   * @param {number} toPlayerY
   * @param {Object} physics
   * @param {import('../systems/StealthSystem.js').StealthSystem|null} [stealthSystem=null]
   * @param {number} [dt=0.016]
   * @returns {boolean}
   */
  checkPlayerDetection(player, distSq, toPlayerX, toPlayerY, physics, stealthSystem = null, dt = 0.016) {
    if (!player || player.health <= 0 || player.isDead) return false;

    if (stealthSystem && stealthSystem.enabled) {
      return stealthSystem.checkEnemyDetection(this, player, distSq, toPlayerX, toPlayerY, physics, dt);
    }

    const aggroRange = (this.config && this.config.aggroRange) ? this.config.aggroRange : 136;
    const dirMult = (this._directiveCache && this._directiveCache.aggroRangeMult) ? this._directiveCache.aggroRangeMult : 1.0;
    const effectiveRange = (this.hasTag('wave_enemy') ? Math.max(aggroRange * 1.45, 215) : aggroRange) * dirMult;
    return distSq <= effectiveRange * effectiveRange;
  }

  /**
   * Captura un registro compacto del estado persistente de este enemigo al descargar su chunk.
   * @param {number} [clockSec=0]
   * @returns {Object}
   */
  serializeChunkState(clockSec = 0) {
    return {
      isDead: Boolean(this.isDead),
      health: this.health,
      hasWoodenShield: Boolean(this.hasWoodenShield),
      hasMetalArmor: Boolean(this.hasMetalArmor),
      phase: this.phase || 1,
      grantedKillEssence: Boolean(this._hasGrantedKillEssence),
      parryEssenceGranted: Boolean(this._parryEssenceGranted),
      respawnRemaining: this.isDead ? Math.max(0, this.respawnTimer || 0) : 0,
      unloadedAtSec: clockSec,
      x: this.isDead ? this.initialX : Math.round(this.pos.x),
      y: this.isDead ? this.initialY : Math.round(this.pos.y)
    };
  }

  /**
   * Restaura el estado recordado del enemigo al recargar su chunk, descontando tiempo transcurrido.
   * @param {Object} state
   * @param {number} [clockSec=0]
   */
  restoreChunkState(state, clockSec = 0) {
    if (!state) return;
    this._hasGrantedKillEssence = Boolean(state.grantedKillEssence);
    this._parryEssenceGranted = Boolean(state.parryEssenceGranted);

    if (typeof state.hasWoodenShield === 'boolean') {
      this._initialWoodenShield = state.hasWoodenShield;
      if (state.hasWoodenShield !== this.hasWoodenShield) {
        this.hasWoodenShield = state.hasWoodenShield;
        if (!this.hasWoodenShield) {
          this.tags = this.tags.filter((t) => t !== 'wooden_shield');
        }
      }
    }

    if (typeof state.hasMetalArmor === 'boolean') {
      this._initialMetalArmor = state.hasMetalArmor;
      if (state.hasMetalArmor !== this.hasMetalArmor) {
        this.hasMetalArmor = state.hasMetalArmor;
        if (!this.hasMetalArmor) {
          this.tags = this.tags.filter((t) => t !== 'metal_armor');
        }
      }
    }

    if (typeof state.phase === 'number' && state.phase >= 2) {
      this.phase = state.phase;
      // Reaplicar la cadencia acelerada de Fase II al remontar el chunk
      this.config = {
        ...this.config,
        cooldownTime: Math.max(0.75, (this.config.cooldownTime || 1.4) * (this.isBoss ? 0.78 : 0.85))
      };
    }

    if (state.isDead) {
      if (this.noRespawn || this.hasTag('no_respawn')) {
        this.isDead = true;
        this.health = 0;
        this.respawnTimer = 999999;
        this.tags = this.tags.filter((t) => t !== 'solid');
        return;
      }

      const elapsed = Math.max(0, clockSec - (state.unloadedAtSec || 0));
      const remaining = (state.respawnRemaining || 0) - elapsed;
      if (remaining > 0) {
        this.isDead = true;
        this.health = 0;
        this.respawnTimer = remaining;
        this.tags = this.tags.filter((t) => t !== 'solid');
      } else {
        this.isDead = false;
        this.health = this.max_health;
        this.respawnTimer = 0;
        this.pos.set(this.initialX, this.initialY);
      }
      return;
    }

    if (typeof state.health === 'number') {
      this.health = Math.max(1, Math.min(this.max_health, state.health));
    }
    if (typeof state.x === 'number' && typeof state.y === 'number') {
      this.pos.set(state.x, state.y);
    }
  }

  /**
   * Ciclo principal de actualización de IA, físicas y estados alterados.
   * @param {Object} context
   */
  update(context) {
    super.update(context);
    const dt = context.deltaTime || 0.016;
    const physics = context.physics || null;
    const player = context.player || null;

    // Relajar Squash & Stretch hacia (1, 1)
    const relax = Math.min(1, dt * 12);
    this.scaleX += (1.0 - this.scaleX) * relax;
    this.scaleY += (1.0 - this.scaleY) * relax;

    if (this.hurtTimer > 0) this.hurtTimer -= dt;

    // 1. Gestión de Muerte, vuelo KO estilo Smash Bros y Reaparición limpia
    if (this.isDead) {
      if (this.koLaunchTimer > 0) {
        this.koLaunchTimer = Math.max(0, this.koLaunchTimer - dt);
        this.koSpinAngle += dt * 13.0;
        const nextKx = this.pos.x + this.koVelX * dt;
        const nextKy = this.pos.y + this.koVelY * dt;
        if (physics && typeof physics.moveWithCollisions === 'function') {
          const safe = physics.moveWithCollisions(this, nextKx, nextKy);
          this.pos.set(safe.x, safe.y);
        } else {
          this.pos.set(nextKx, nextKy);
        }
        this.koVelX *= (1 - Math.min(0.9, dt * 2.2));
        this.koVelY *= (1 - Math.min(0.9, dt * 2.2));
        if (context.vfxRenderer && Math.random() < 0.7) {
          context.vfxRenderer.addParticle({
            x: this.pos.x + this.width * 0.5,
            y: this.pos.y + this.height * 0.5,
            vx: (Math.random() - 0.5) * 45,
            vy: (Math.random() - 0.5) * 45,
            size: 3.5,
            life: 0.35,
            color: this.isBoss ? '#fde047' : '#fb923c'
          });
        }
      }
      this._lastPlayerDistSq = Infinity;
      this.suspicion = 0;
      // Enemigos sin reaparición (jefes/minibosses) no deben mantener el temporizador activo.
      if (this.noRespawn || this.hasTag('no_respawn')) {
        this.respawnTimer = 0;
        return;
      }
      this.respawnTimer -= dt;
      if (this.respawnTimer <= 0) {
        this.isDead = false;
        this.health = this.max_health;
        this._ghostHealthPct = 1.0;
        this.aiState = 'IDLE';
        this.aiTimer = 0.8;
        this.pos.set(this.initialX, this.initialY);
        if (!this.tags.includes('solid')) this.tags.push('solid');
        if (this._initialWoodenShield) {
          this.hasWoodenShield = true;
          if (!this.tags.includes('wooden_shield')) this.tags.push('wooden_shield');
        }
        if (this._initialMetalArmor) {
          this.hasMetalArmor = true;
          if (!this.tags.includes('metal_armor')) this.tags.push('metal_armor');
        }
        if (context.entityManager) context.entityManager._solidsCache = null;
        if (context.vfxRenderer) {
          context.vfxRenderer.spawnImpact('parry_spark', this.pos.x + 16, this.pos.y + 16, { radius: 24, duration: 0.35 });
        }
      }
      return;
    }

    this.animClock = (this.animClock || 0) + dt;
    this.bobPhase += dt * 4.2;
    const walkMul = (this.aiState === 'ATTACK') ? 11.5 : (this.aiState === 'CHASE' ? 7.8 : (this.aiState === 'PATROL' ? 4.4 : 2.2));
    this._walkPhase += dt * walkMul;
    if (this._blinkCooldown > 0) this._blinkCooldown = Math.max(0, this._blinkCooldown - dt);
    if (this.introRoarTimer > 0) {
      this.introRoarTimer = Math.max(0, this.introRoarTimer - dt);
      this.scaleX = 1.12 + Math.sin(this.animClock * 18) * 0.06;
      this.scaleY = 0.90;
      return;
    }
    const targetHpPct = this.max_health > 0 ? Math.max(0, Math.min(1, this.health / this.max_health)) : 0;
    if (this._ghostHealthPct > targetHpPct) {
      this._ghostHealthPct = Math.max(targetHpPct, this._ghostHealthPct - dt * 1.35);
    } else {
      this._ghostHealthPct = targetHpPct;
    }

    // 2. Daño periódico por Quemadura Ígnea y Espinas Sifón (DoT)
    if (this.hasTag('quemadura_ignea')) {
      this.burnTickTimer += dt;
      if (this.burnTickTimer >= 0.85) {
        this.burnTickTimer = 0;
        this.takeDamage(6, { element: 'fuego' }, context, false);
        if (this.isDead) return;
      }
    } else {
      this.burnTickTimer = 0;
    }

    if (this.hasTag('sangrado_espinas')) {
      this.thornTickTimer += dt;
      if (this.thornTickTimer >= 0.75) {
        this.thornTickTimer = 0;
        this.takeDamage(5, { element: 'plantas' }, context, false);
        if (this.isDead) return;
      }
    } else {
      this.thornTickTimer = 0;
    }

    if (this.hasTag('sobrecarga_eter')) {
      this.etherTickTimer += dt;
      if (this.etherTickTimer >= 0.90) {
        this.etherTickTimer = 0;
        this.takeDamage(5, { element: 'eter' }, context, false);
        if (this.isDead) return;
      }
    } else {
      this.etherTickTimer = 0;
    }

    // 3. Parálisis si está Aturdido (Staggered por Parry) o atrapado en Prisión Selvática
    const isStaggered = this.hasTag('staggered');
    const isRooted = this.hasTag('inmovilizado_raices');
    if (isStaggered) {
      if (this.aiState === 'TELEGRAPH' || this.aiState === 'ATTACK') {
        if (context.combatManager) context.combatManager.cancelAttacksFrom(this);
        this.aiState = 'COOLDOWN';
        this.aiTimer = 0.5;
      }
      // Ofrecer Remate QTE diegético al quebrar postura de un Élite/Jefe (máx. 1 cada 12s)
      if (!this._staggerQteOffered && context?.qteEngine && context?.player) {
        this._staggerQteOffered = true;
        const self = this;
        context.qteEngine.tryStartCombatQte({
          kind: 'stagger_finisher',
          target: self,
          player: context.player,
          onResolve: (grade) => {
            if (!self || self.isDead) return;
            if (grade === 'gold' || grade === 'silver') {
              const bonusDmg = grade === 'gold' ? 38 : 22;
              self.takeDamage(bonusDmg, { element: context.player.currentAbility || 'physical', isFriendlySynergy: true }, context, false);
              context.essenceOrbSystem?.addResonance?.(grade === 'gold' ? 2 : 1, context.state || null);
              context.audioManager?.playParry?.();
              context.vfxRenderer?.spawnImpact?.('parry_spark', self.pos.x + self.width * 0.5, self.pos.y + self.height * 0.4, { radius: 44, duration: 0.4 });
              context.uiManager?.spawnDamageNumber?.(self.pos.x + self.width * 0.5, self.pos.y - 8, grade === 'gold' ? '¡REMATE ORO!' : '¡REMATE!', '#D4A349');
            }
          }
        });
      }
      return;
    }
    this._staggerQteOffered = false;

    if (isRooted) {
      // Inmovilizado en su sitio (aunque el Artillero aún puede orientarse lentamente)
      if (this.aiState === 'ATTACK' && this.archetype !== 'artillery') {
        if (context.combatManager) context.combatManager.cancelAttacksFrom(this);
        this.aiState = 'COOLDOWN';
        this.aiTimer = 0.6;
      }
      return;
    }

    if (!player) return;

    const stealthSystem = context.stealthSystem || null;
    const myX = this.pos.x + this.width * 0.5;
    const myY = this.pos.y + this.height * 0.5;
    const plX = player.pos.x + player.width * 0.5;
    const plY = player.pos.y + player.height * 0.5;
    const toPlayerX = plX - myX;
    const toPlayerY = plY - myY;
    const distSq = toPlayerX * toPlayerX + toPlayerY * toPlayerY;
    this._lastPlayerDistSq = distSq;

    // Ahorro de CPU: enemigos lejanos en reposo/patrulla (> 340 px) no procesan IA fuera de escena
    if (distSq > 115600 && (this.aiState === 'IDLE' || this.aiState === 'PATROL') && !this.hasTag('wave_enemy')) {
      return;
    }

    const distToPlayer = Math.sqrt(distSq);
    const homeDx = myX - this.initialX;
    const homeDy = myY - this.initialY;
    const distFromHomeSq = homeDx * homeDx + homeDy * homeDy;

    // Evaluar directrices dinámicas Zero-GC cada 0.25s (WorldClock, elevación 2.5D y salud baja)
    this._directiveTimer -= dt;
    if (this._directiveTimer <= 0) {
      this._directiveTimer = 0.25;
      evaluateDirective(this, context, this._directiveCache);
    }
    const dirSpeedMult = this._directiveCache ? this._directiveCache.speedMult : 1.0;
    const dirAggroMult = this._directiveCache ? this._directiveCache.aggroRangeMult : 1.0;
    const effSpeed = this.config.speed * dirSpeedMult;
    const effAggro = this.config.aggroRange * dirAggroMult;

    // 4. Máquina de Estados Táctica por Arquetipo
    switch (this.aiState) {
      case 'IDLE': {
        this.aiTimer -= dt;
        if (this.checkPlayerDetection(player, distSq, toPlayerX, toPlayerY, physics, stealthSystem, dt)) {
          this.aiState = 'CHASE';
          this.loseAggroTimer = 2.0;
          if (!this.isAlerted) {
            this.isAlerted = true;
            if (!this._journalSeenRecorded && context.journalSystem && typeof context.journalSystem.recordEnemy === 'function') {
              this._journalSeenRecorded = true;
              context.journalSystem.recordEnemy(this.archetype, this.name, this.elementalAffinity, this.aiStyle?.id || 'Zealot', false);
            }
            broadcastSquadAlert(this, 200, context);
            if (context.uiManager && context.camera) {
              context.uiManager.spawnDamageNumber(this.pos.x + 16, this.pos.y - 12, '¡!', '#facc15');
            }
          }
          break;
        }
        if (this.aiTimer <= 0) {
          const ang = Math.random() * Math.PI * 2;
          const r = 24 + Math.random() * 36;
          this.patrolTarget.set(this.initialX + Math.cos(ang) * r, this.initialY + Math.sin(ang) * r);
          this.aiState = 'PATROL';
          this.aiTimer = 1.4 + Math.random();
        }
        break;
      }

      case 'PATROL': {
        if (this.checkPlayerDetection(player, distSq, toPlayerX, toPlayerY, physics, stealthSystem, dt)) {
          this.aiState = 'CHASE';
          this.loseAggroTimer = 2.0;
          if (!this.isAlerted) {
            this.isAlerted = true;
            if (!this._journalSeenRecorded && context.journalSystem && typeof context.journalSystem.recordEnemy === 'function') {
              this._journalSeenRecorded = true;
              context.journalSystem.recordEnemy(this.archetype, this.name, this.elementalAffinity, this.aiStyle?.id || 'Zealot', false);
            }
            broadcastSquadAlert(this, 200, context);
            if (context.uiManager && context.camera) {
              context.uiManager.spawnDamageNumber(this.pos.x + 16, this.pos.y - 12, '¡!', '#facc15');
            }
          }
          break;
        }
        this.aiTimer -= dt;
        const dx = this.patrolTarget.x - this.pos.x;
        const dy = this.patrolTarget.y - this.pos.y;
        const dSq = dx * dx + dy * dy;
        if (dSq < 64 || this.aiTimer <= 0) {
          this.aiState = 'IDLE';
          this.aiTimer = 1.0 + Math.random() * 1.2;
        } else {
          const d = Math.sqrt(dSq);
          this._faceVector(dx, dy, 0.25);
          this._moveSafe((dx / d) * effSpeed * 0.45, (dy / d) * effSpeed * 0.45, dt, physics);
        }
        break;
      }

      case 'CHASE': {
        const stealthActive = Boolean(stealthSystem && stealthSystem.enabled);
        // Pérdida de agresividad si el sigilo está activo y se oculta o si se aleja demasiado
        if ((stealthActive && player.isStealthHidden) || (!this.hasTag('wave_enemy') && distToPlayer > effAggro * 1.4)) {
          this.loseAggroTimer -= dt;
          if (this.loseAggroTimer <= 0) {
            this.aiState = 'PATROL';
            this.isAlerted = false;
            this.patrolTarget.set(this.initialX, this.initialY);
            this.aiTimer = 2.0;
            break;
          }
        } else {
          this.loseAggroTimer = 2.0;
        }

        // Correa territorial (Leash) para no perseguir infinitamente fuera de su zona (> 200 px)
        if (!this.hasTag('wave_enemy') && distToPlayer > effAggro * 1.25 && distFromHomeSq > 40000) {
          this.patrolTarget.set(this.initialX, this.initialY);
          this.aiState = 'PATROL';
          this.isAlerted = false;
          this.aiTimer = 2.5;
          break;
        }

        const nx = toPlayerX / (distToPlayer || 1);
        const ny = toPlayerY / (distToPlayer || 1);

        // El Tanque gira un poco más lento para premiar flanqueos con Dash
        const turnRate = this.archetype === 'tank' ? Math.min(1, dt * 4.2) : Math.min(1, dt * 10);
        this._faceVector(nx, ny, turnRate);

        // Fuerza de Separación Zero-GC: cubeta directa en escenas ligeras o SpatialGrid O(1) en hordas
        let sepX = 0;
        let sepY = 0;
        const myCx = this.pos.x + this.width * 0.5;
        const myCy = this.pos.y + this.height * 0.5;
        let nearbyEnts = null;
        if (context && context.entityManager) {
          if (typeof context.entityManager.queryNearby === 'function' && context.entityManager.entities.length >= 48) {
            if (!Enemy._sepQueryBuf) Enemy._sepQueryBuf = [];
            nearbyEnts = context.entityManager.queryNearby(
              myCx - 48, myCy - 48, myCx + 48, myCy + 48, Enemy._sepQueryBuf
            );
          } else {
            nearbyEnts = context.entityManager.getByTag('enemy');
          }
        } else if (context) {
          nearbyEnts = context.entities;
        }
        if (nearbyEnts) {
          for (let i = 0; i < nearbyEnts.length; i++) {
            const other = nearbyEnts[i];
            if (!other || other === this || other.isDead) continue;
            if (!other.hasTag('enemy')) continue;
            const dx = myCx - (other.pos.x + other.width * 0.5);
            const dy = myCy - (other.pos.y + other.height * 0.5);
            const dSq = dx * dx + dy * dy;
            if (dSq > 0.01 && dSq < 2304) { // Radio < 48px
              const d = Math.sqrt(dSq);
              const strength = (48 - d) / 48;
              sepX += (dx / d) * strength;
              sepY += (dy / d) * strength;
            }
          }
        }
        const sepWeight = (this.config.speed || 90) * 0.85;
        const repulseX = sepX * sepWeight;
        const repulseY = sepY * sepWeight;

        if (
          this.archetype === 'artillery' ||
          this.archetype === 'sentinel_ether' ||
          this.archetype === 'spore_alchemist' ||
          this.archetype === 'rival_roots' ||
          this.archetype === 'miniboss_weaver' ||
          this.archetype === 'boss_spore'
        ) {
          // Kiting: se aleja si te pegas demasiado, se acerca si estás lejos, dispara en banda óptima
          if (distToPlayer < this.config.preferredMinDist) {
            this._moveSafe(-nx * effSpeed + repulseX, -ny * effSpeed + repulseY, dt, physics);
          } else if (distToPlayer > this.config.attackRange * 0.88) {
            this._moveSafe(nx * effSpeed + repulseX, ny * effSpeed + repulseY, dt, physics);
          } else {
            // Orbitar levemente antes de disparar
            this._moveSafe(-ny * this.strafeSign * effSpeed * 0.5 + repulseX, nx * this.strafeSign * effSpeed * 0.5 + repulseY, dt, physics);
          }

          this.aiTimer -= dt;
          if (distToPlayer <= this.config.attackRange && this.aiTimer <= 0) {
            this._enterTelegraph(nx, ny, context);
          }
        } else if (
          this.archetype === 'duelist' ||
          this.archetype === 'void_blinker' ||
          this.archetype === 'rival_kinetic' ||
          this.archetype === 'rival_ether' ||
          this.archetype === 'miniboss_reaver' ||
          this.archetype === 'boss_astral'
        ) {
          // Paso dimensional lateral (Blink) en void_blinker / rival_ether / miniboss_reaver antes de estocar
          if (
            (this.archetype === 'void_blinker' || this.archetype === 'rival_ether' || this.archetype === 'miniboss_reaver') &&
            this._blinkCooldown <= 0 &&
            distToPlayer >= 72 &&
            distToPlayer <= 165
          ) {
            this._blinkCooldown = this.archetype === 'miniboss_reaver' ? 3.2 : 4.0;
            this.strafeSign *= -1;
            const bx = this.pos.x + (-ny * this.strafeSign * 44) + nx * 16;
            const by = this.pos.y + (nx * this.strafeSign * 44) + ny * 16;
            if (physics && typeof physics.moveWithCollisions === 'function') {
              const safeB = physics.moveWithCollisions(this, bx, by);
              this.pos.set(safeB.x, safeB.y);
            }
            if (context && context.vfxRenderer) {
              context.vfxRenderer.spawnImpact('ether_arc', this.pos.x + 16, this.pos.y + 16, { radius: 26, duration: 0.25 });
            }
          }
          // Esgrima orbital elegante antes de estocar
          const perpX = -ny * this.strafeSign;
          const perpY = nx * this.strafeSign;
          const approachFactor = distToPlayer > 95 ? 0.75 : (distToPlayer < 65 ? -0.35 : 0.15);
          const vx = (nx * approachFactor + perpX * 0.75) * effSpeed + repulseX;
          const vy = (ny * approachFactor + perpY * 0.75) * effSpeed + repulseY;
          this._moveSafe(vx, vy, dt, physics);

          this.aiTimer -= dt;
          if (distToPlayer <= this.config.attackRange && this.aiTimer <= 0) {
            this.strafeSign *= -1;
            this._enterTelegraph(nx, ny, context);
          }
        } else if (this.archetype === 'hound' || this.archetype === 'stalker_ambusher' || this.archetype === 'miniboss_stag') {
          if (this.aiTimer > 0) {
            // En espera de token de ataque: amague orbital alrededor de Santi
            this.aiTimer -= dt;
            this._moveSafe(
              -ny * this.strafeSign * effSpeed * 0.78 + repulseX,
              nx * this.strafeSign * effSpeed * 0.78 + repulseY,
              dt,
              physics
            );
          } else {
            // Sabueso: aproximación diagonal veloz de flanqueo
            const flankX = nx * 0.85 + (-ny * this.strafeSign) * 0.42;
            const flankY = ny * 0.85 + (nx * this.strafeSign) * 0.42;
            this._moveSafe(flankX * effSpeed + repulseX, flankY * effSpeed + repulseY, dt, physics);

            if (distToPlayer <= this.config.attackRange) {
              this._enterTelegraph(nx, ny, context);
            }
          }
        } else {
          if (this.aiTimer > 0) {
            // Tanque / Slime en espera de token: rodea manteniendo presión frontal
            this.aiTimer -= dt;
            this._moveSafe(
              -ny * this.strafeSign * effSpeed * 0.6 + repulseX,
              nx * this.strafeSign * effSpeed * 0.6 + repulseY,
              dt,
              physics
            );
          } else {
            // Tank / Slime: avance frontal implacable con separación en abanico
            this._moveSafe(nx * effSpeed + repulseX, ny * effSpeed + repulseY, dt, physics);
            if (distToPlayer <= this.config.attackRange) {
              this._enterTelegraph(nx, ny, context);
            }
          }
        }
        break;
      }

      case 'TELEGRAPH': {
        // Comprimir postura mostrando intención clara al jugador
        this.scaleX = 1.18;
        this.scaleY = 0.82;

        // Seguimiento ligero en la primera mitad de la telegrafía, luego bloquea ángulo para esquiva justa
        if (this.aiTimer > this.config.telegraphTime * 0.45) {
          const nx = toPlayerX / (distToPlayer || 1);
          const ny = toPlayerY / (distToPlayer || 1);
          this.attackVector.set(nx, ny);
          this._faceVector(nx, ny, 0.35);
        }

        this.aiTimer -= dt;
        if (this.aiTimer <= 0) {
          this.aiState = 'ATTACK';
          this.aiTimer = this.config.attackDuration;
          this._launchArchetypeAttack(context);
        }
        break;
      }

      case 'ATTACK': {
        this.aiTimer -= dt;
        const isStaticRanged = (
          this.archetype === 'artillery' ||
          this.archetype === 'sentinel_ether' ||
          this.archetype === 'spore_alchemist' ||
          this.archetype === 'miniboss_weaver' ||
          this.archetype === 'boss_spore'
        );
        if (!isStaticRanged && this.config.lungeSpeed) {
          this._moveSafe(
            this.attackVector.x * this.config.lungeSpeed,
            this.attackVector.y * this.config.lungeSpeed,
            dt,
            physics
          );
        }
        if (this.aiTimer <= 0) {
          if (context && context.combatManager && typeof context.combatManager.releaseAttackToken === 'function') {
            context.combatManager.releaseAttackToken(this);
          }
          this.aiState = 'COOLDOWN';
          this.aiTimer = this.config.cooldownTime * (0.85 + Math.random() * 0.3);
        }
        break;
      }

      case 'COOLDOWN': {
        this.aiTimer -= dt;
        if (distToPlayer > 0) {
          const nx = toPlayerX / distToPlayer;
          const ny = toPlayerY / distToPlayer;
          const turnRate = this.archetype === 'tank' ? Math.min(1, dt * 3.0) : Math.min(1, dt * 6.0);
          this._faceVector(nx, ny, turnRate);

          // Duelista y Artillero mantienen distancia táctica durante recuperación
          if ((this.archetype === 'duelist' || this.archetype === 'artillery') && distToPlayer < 85) {
            this._moveSafe(-nx * this.config.speed * 0.55, -ny * this.config.speed * 0.55, dt, physics);
          }
        }
        if (this.aiTimer <= 0) {
          this.aiState = 'CHASE';
          this.aiTimer = 0.25;
        }
        break;
      }
    }
  }

  /**
   * Inicia la fase de Telegrafía AAA con señal sonora y visual de ataque inminente.
   * @private
   */
  _enterTelegraph(nx, ny, context) {
    // Coordinación táctica de tokens cuerpo a cuerpo (máximo 2 atacantes simultáneos para Parry justo)
    const isRangedAttacker = (
      this.archetype === 'artillery' ||
      this.archetype === 'sentinel_ether' ||
      this.archetype === 'spore_alchemist' ||
      this.archetype === 'miniboss_weaver' ||
      this.archetype === 'boss_spore'
    );
    if (
      !isRangedAttacker &&
      context &&
      context.combatManager &&
      typeof context.combatManager.requestAttackToken === 'function'
    ) {
      if (!context.combatManager.requestAttackToken(this)) {
        // Sin token libre: esperar brevemente en órbita sin apilar telegrafías
        this.strafeSign *= -1;
        this.aiTimer = 0.30;
        return;
      }
    }

    this.aiState = 'TELEGRAPH';
    this.aiTimer = this.config.telegraphTime;
    this.attackVector.set(nx, ny);
    if (context && context.audioManager) {
      context.audioManager.playTelegraph();
    }
  }

  /**
   * Asigna textura opcional de sprite externo.
   * @param {HTMLImageElement|HTMLCanvasElement} sprite
   */
  setSprite(sprite) {
    this.sprite = sprite;
  }

  /**
   * Renderiza el cono de visión compacto únicamente cuando StealthSystem está activado.
   * @param {CanvasRenderingContext2D} ctx
   * @param {import('../systems/StealthSystem.js').StealthSystem|null} [stealthSystem=null]
   * @param {((key: string) => HTMLCanvasElement|null)|null} [getConeSpriteFn=null]
   */
  drawVisionCone(ctx, stealthSystem = null, getConeSpriteFn = null) {
    if (!stealthSystem || !stealthSystem.enabled) return;
    stealthSystem.drawCompactVisionCone(ctx, this, getConeSpriteFn);
  }

  /**
   * Encola en segundo plano el horneado de los 3 fotogramas normales y de impacto (herido/KO) de este enemigo
   * para que ningún sprite se hornee en el frame en que entra en cámara (evita picos de 15-28 ms).
   * Llamado desde `ChunkManager._mountChunk` (≈1 s antes de que la entidad sea visible).
   */
  warmSprites() {
    const archetype = this.archetype;
    const element = this.elementalAffinity;
    // Priorizar el fotograma de reposo (frame 0) sobre animaciones secundarias y daño
    CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getEnemySprite(archetype, element, false, 0), true);
    for (let f = 1; f < 3; f++) {
      CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getEnemySprite(archetype, element, false, f), false);
    }
    for (let f = 0; f < 3; f++) {
      CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getEnemySprite(archetype, element, true, f), false);
    }
  }

  /**
   * Renderizado estilizado 32-bit diferenciado por Arquetipo + Telegrafía + Estados Alterados.
   * @param {CanvasRenderingContext2D} ctx
   */
  draw(ctx) {
    if (this.isDead && this.koLaunchTimer <= 0) return;

    const x = Math.round(this.pos.x);
    const y = Math.round(this.pos.y);
    const cx = x + Math.round(this.width * 0.5);
    const cy = y + Math.round(this.height * 0.5);

    // Vuelo en cámara lenta de KO estilo Super Smash Bros al ser derrotado
    if (this.isDead && this.koLaunchTimer > 0) {
      const celKO = CelSpriteAtlas.getEnemySprite(this.archetype, this.elementalAffinity, true, 1);
      if (celKO) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(this.koSpinAngle);
        ctx.globalAlpha = Math.max(0.25, Math.min(1, this.koLaunchTimer * 1.4));
        ctx.drawImage(celKO, -celKO.width * 0.5, -celKO.height * 0.5);
        ctx.restore();
      }
      return;
    }

    // 0. Línea / Anillo de Telegrafía Táctica antes de atacar (destello dorado de Parry en último tramo >= 75%)
    if (this.aiState === 'TELEGRAPH') {
      const progress = 1 - Math.max(0, this.aiTimer / this.config.telegraphTime);
      const isParryPeak = progress >= 0.75;
      const isRangedTele = (
        this.archetype === 'artillery' ||
        this.archetype === 'sentinel_ether' ||
        this.archetype === 'spore_alchemist' ||
        this.archetype === 'miniboss_weaver' ||
        this.archetype === 'boss_spore' ||
        this.archetype === 'rival_roots' ||
        this.archetype === 'rival_ether'
      );
      ctx.save();
      ctx.strokeStyle = isParryPeak ? '#D4A349' : '#ef4444';
      ctx.globalAlpha = 0.35 + progress * 0.55;
      ctx.lineWidth = isParryPeak ? 2.5 : 2;
      if (!isRangedTele) {
        const reach = (this.archetype === 'duelist' || this.archetype === 'void_blinker' || this.archetype === 'boss_astral' || this.archetype === 'miniboss_reaver')
          ? 76 : (this.archetype === 'hound' || this.archetype === 'stalker_ambusher' || this.archetype === 'miniboss_stag') ? 68 : 48;
        const baseY = y + this.height - 8;
        const dxReach = this.attackVector.x * reach;
        const dyReach = this.attackVector.y * reach;
        // 4 segmentos precalculados (evita rasterizar setLineDash en GPU/CPU cada fotograma)
        ctx.beginPath();
        for (let seg = 0; seg < 4; seg++) {
          const t0 = seg * 0.25;
          const t1 = t0 + 0.16;
          ctx.moveTo(Math.round(cx + dxReach * t0), Math.round(baseY + dyReach * t0));
          ctx.lineTo(Math.round(cx + dxReach * t1), Math.round(baseY + dyReach * t1));
        }
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(cx, cy, Math.round(18 * (1 - progress * 0.4)), 0, Math.PI * 2);
        ctx.stroke();
      }
      if (isParryPeak) {
        // Destello rítmico de cruz sobre el enemigo para alinear visualmente la ventana de Parry
        ctx.globalAlpha = 0.94;
        ctx.fillStyle = '#D4A349';
        ctx.fillRect(cx - 5, y - 7, 10, 2);
        ctx.fillRect(cx - 1, y - 11, 2, 10);
        ctx.fillStyle = '#FEF08A';
        ctx.fillRect(cx - 3, y - 6, 6, 1);
        ctx.fillRect(cx, y - 9, 1, 6);
      }
      ctx.restore();
    }

    if (this.sprite) {
      ctx.drawImage(this.sprite, x, y, this.width, this.height);
      return;
    }

    // Aura dorada/carmesí de Fase II para Guardianes Regionales y Mini-Jefes
    if ((this.isBoss || this.isMiniBoss) && this.phase >= 2) {
      const auraPulse = 0.25 + Math.sin((this.animClock || 0) * 8) * 0.12;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = this.elementalAffinity === 'astral' ? '#e879f9' : '#fb923c';
      ctx.globalAlpha = auraPulse;
      ctx.lineWidth = this.isBoss ? 2.5 : 2.0;
      ctx.beginPath();
      ctx.arc(cx, cy, this.isBoss ? 26 : 22, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 1. Sombra pixel-art escalonada en el suelo (sin borrosidad ni duplicación desde Renderer)
    ctx.fillStyle = 'rgba(11, 16, 29, 0.30)';
    if (this.isBoss) {
      ctx.fillRect(cx - 16, y + this.height - 6, 32, 5);
      ctx.fillRect(cx - 19, y + this.height - 4, 38, 2);
    } else if (this.isMiniBoss) {
      ctx.fillRect(cx - 13, y + this.height - 5, 26, 4);
      ctx.fillRect(cx - 16, y + this.height - 3, 32, 2);
    } else {
      ctx.fillRect(cx - 10, y + 27, 20, 4);
      ctx.fillRect(cx - 12, y + 28, 24, 2);
    }

    const bob = (this.aiState === 'CHASE' || this.aiState === 'PATROL')
      ? Math.round(Math.sin(this.bobPhase * 2) * 1.5)
      : Math.round(Math.sin(this.bobPhase) * 1);

    const animFrame = (this.aiState === 'ATTACK' || this.aiState === 'TELEGRAPH')
      ? 1
      : (this.aiState === 'CHASE' || this.aiState === 'PATROL')
        ? (Math.floor(this._walkPhase) % 3)
        : 0;
    const flipX = this.aimDir.x < -0.15 ? -1 : 1;

    ctx.save();
    ctx.translate(cx, y + this.height);
    ctx.scale(flipX * this.scaleX, this.scaleY);
    ctx.translate(-cx, -(y + this.height));
    ctx.translate(0, bob);

    // 2. Sprite 2D Cel-Shaded multi-frame con Squash & Stretch real
    const atlasArchetype = this.archetype;
    const celSprite = CelSpriteAtlas.getEnemySprite(atlasArchetype, this.elementalAffinity, this.hurtTimer > 0, animFrame);
    if (celSprite) {
      if (this.isBoss) {
        ctx.drawImage(celSprite, x - 6, y - 10);
      } else if (this.isMiniBoss) {
        ctx.drawImage(celSprite, x - 6, y - 9);
      } else {
        ctx.drawImage(celSprite, x - 6, y - 8);
      }
    }

    // Legibilidad garantizada en cuevas oscuras: ojos luminosos contenidos para leer enemigos en penumbra
    if (CelSpriteAtlas.isDarkCave && !this.isDead) {
      ctx.fillStyle = this.elementalAffinity === 'plantas' ? '#6EE7B7' : (this.elementalAffinity === 'eter' ? '#DDD6FE' : '#FDBA74');
      const eyeY = Math.round(y + (this.isBoss ? 12 : 9));
      ctx.fillRect(Math.round(cx - 4), eyeY, 2, 2);
      ctx.fillRect(Math.round(cx + 2), eyeY, 2, 2);
    }

    // Accesorios tácticos dinámicos orientados hacia `aimDir` (deshacen mirror horizontal para apuntar real)
    if (flipX < 0) {
      ctx.translate(cx, 0);
      ctx.scale(-1, 1);
      ctx.translate(-cx, 0);
    }
    if (this.hasWoodenShield) {
      // Gran Pavés de Roble Frontal (destructible con Fuego)
      const sx = Math.round(cx + this.aimDir.x * (this.isBoss ? 14 : 11) - 10);
      const sy = Math.round(cy + this.aimDir.y * (this.isBoss ? 10 : 8) - 7);
      ctx.fillStyle = '#78350f';
      ctx.strokeStyle = '#0b101d';
      ctx.lineWidth = 2;
      ctx.fillRect(sx, sy, 20, 17);
      ctx.strokeRect(sx, sy, 20, 17);
      ctx.fillStyle = '#d97706';
      ctx.fillRect(sx + 2, sy + 2, 16, 4);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(sx + 8, sy + 7, 4, 4);
    } else if (this.hasMetalArmor) {
      // Placa de Coraza Volcánica (quebrable con Cinética o Éter)
      const ax = Math.round(cx + this.aimDir.x * 11 - 9);
      const ay = Math.round(cy + this.aimDir.y * 8 - 7);
      ctx.fillStyle = '#475569';
      ctx.strokeStyle = '#0b101d';
      ctx.lineWidth = 2;
      ctx.fillRect(ax, ay, 18, 14);
      ctx.strokeRect(ax, ay, 18, 14);
      ctx.fillStyle = '#fb923c';
      ctx.fillRect(ax + 3, ay + 5, 12, 3);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(ax + 2, ay + 2, 14, 2);
    } else if (
      this.archetype === 'duelist' ||
      this.archetype === 'void_blinker' ||
      this.archetype === 'boss_astral' ||
      this.archetype === 'miniboss_reaver'
    ) {
      // Estoque cel-shaded apuntando hacia el jugador
      const bladeReach = this.isBoss ? 29 : 23;
      ctx.strokeStyle = '#0b101d';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(cx + this.aimDir.x * 6, cy + this.aimDir.y * 6);
      ctx.lineTo(cx + this.aimDir.x * bladeReach, cy + this.aimDir.y * bladeReach);
      ctx.stroke();

      ctx.strokeStyle = this.aiState === 'TELEGRAPH' ? '#fde047' : (this.isBoss ? '#e879f9' : '#f8fafc');
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx + this.aimDir.x * 6, cy + this.aimDir.y * 6);
      ctx.lineTo(cx + this.aimDir.x * bladeReach, cy + this.aimDir.y * bladeReach);
      ctx.stroke();
    }

    ctx.restore();

    // Estela de tajo (Slash Smear) durante embestida cuerpo a cuerpo
    if (this.aiState === 'ATTACK' && this.config.lungeSpeed) {
      const ang = Math.atan2(this.attackVector.y, this.attackVector.x);
      ctx.save();
      ctx.strokeStyle = this.isBoss || this.isMiniBoss ? '#fde047' : '#fef3c7';
      ctx.lineWidth = this.isBoss ? 4 : 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(cx, cy, this.isBoss ? 28 : (this.isMiniBoss ? 24 : 19), ang - 0.85, ang + 0.85);
      ctx.stroke();
      ctx.restore();
    }

    // 3. Señal de Exclamación Roja/Dorada durante Telegrafía (elevada sobre la barra de vida)
    if (this.aiState === 'TELEGRAPH') {
      const exY = this.isBoss ? y - 34 : y - 27;
      ctx.save();
      ctx.fillStyle = '#050811';
      ctx.fillRect(cx - 3, exY - 1, 6, 13);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(cx - 2, exY, 4, 7);
      ctx.fillRect(cx - 2, exY + 8, 4, 3);
      ctx.restore();
    }

    // 4. Efectos Visuales de Estados Alterados
    // 4.1 Prisión Selvática (Raíces)
    if (this.hasTag('inmovilizado_raices')) {
      ctx.strokeStyle = '#15803d';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(x + 4, y + 27);
      ctx.lineTo(x + 10, y + 11);
      ctx.lineTo(x + 16, y + 27);
      ctx.lineTo(x + 22, y + 12);
      ctx.lineTo(x + 28, y + 27);
      ctx.stroke();
    }

    // 4.2 Quemadura Ígnea (píxeles deterministas usando animClock)
    if (this.hasTag('quemadura_ignea')) {
      const fPulse = Math.round(Math.sin((this.animClock || 0) * 12.5) * 2);
      ctx.fillStyle = 'rgba(249, 115, 22, 0.85)';
      ctx.fillRect(x + 8, y + 10 + fPulse, 4, 5);
      ctx.fillRect(x + 20, y + 12 - fPulse, 4, 4);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(x + 9, y + 11 + fPulse, 2, 2);
      ctx.fillRect(x + 21, y + 13 - fPulse, 2, 2);
    }

    // 4.3 Armadura Rota (Cinético)
    if (this.hasTag('armor_break')) {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 6, y + 8, this.width - 12, this.height - 14);
    }

    // 4.35 Sobrecarga de Éter Magnético (chispas violeta/cian deterministas)
    if (this.hasTag('sobrecarga_eter')) {
      const ep = Math.round(Math.cos((this.animClock || 0) * 16) * 2);
      ctx.strokeStyle = '#c084fc';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x + 4, cy + ep);
      ctx.lineTo(cx, cy - 6 - ep);
      ctx.lineTo(x + this.width - 4, cy + ep);
      ctx.stroke();
    }

    // 4.4 Estrellas Doradas de Stagger (Ventana abierta para Riposte Crítico x3.0)
    if (this.hasTag('staggered')) {
      const t = (this.animClock || 0) * 6.25;
      for (let i = 0; i < 3; i++) {
        const ang = t + (i * Math.PI * 2 / 3);
        const sx = Math.round(cx + Math.cos(ang) * 12);
        const sy = Math.round(y - 2 + Math.sin(ang) * 4);
        ctx.fillStyle = '#fde047';
        ctx.fillRect(sx - 2, sy - 2, 4, 4);
      }
    }

    // 5. Barra de Salud Cel-Shaded Flotante sobre el Enemigo (con rastro de daño e indicador de escudo/coraza/fase)
    const barW = this.isBoss ? 52 : (this.isMiniBoss ? 42 : 32);
    const barH = this.isBoss ? 6 : (this.isMiniBoss ? 5 : 4);
    const barX = Math.round(cx - barW / 2);
    const barY = this.isBoss ? y - 16 : (this.isMiniBoss ? y - 15 : y - 13);

    // Borde de tinta #050811 y fondo oscuro
    ctx.fillStyle = '#050811';
    ctx.fillRect(barX - 2, barY - 2, barW + 4, barH + 4);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(barX, barY, barW, barH);

    // Rastro dorado de daño reciente (ghost trail)
    const healthPct = this.max_health > 0 ? Math.max(0, Math.min(1, this.health / this.max_health)) : 0;
    const ghostPct = Math.max(healthPct, Math.min(1, this._ghostHealthPct || healthPct));
    if (ghostPct > healthPct) {
      ctx.fillStyle = '#fde047';
      ctx.fillRect(barX, barY, Math.round(barW * ghostPct), barH);
    }

    // Relleno principal de vitalidad
    const fillW = Math.round(barW * healthPct);
    if (fillW > 0) {
      ctx.fillStyle = this.hasTag('staggered')
        ? '#fde047'
        : this.isBoss
          ? (this.phase >= 2 ? '#e879f9' : '#f97316')
          : (healthPct > 0.5 ? '#22c55e' : healthPct > 0.25 ? '#f59e0b' : '#ef4444');
      ctx.fillRect(barX, barY, fillW, barH);

      // Brillo especular superior de 1px
      ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
      ctx.fillRect(barX, barY, fillW, 1);
    }

    // Muesca central al 50% en jefes (umbral de Fase II)
    if (this.isBoss) {
      ctx.fillStyle = '#050811';
      ctx.fillRect(barX + Math.round(barW * 0.5), barY, 1, barH);
    }

    // Insignia lateral de defensa activa (Escudo de Roble dorado / Coraza Volcánica cian)
    if (this.hasWoodenShield || this.hasMetalArmor) {
      const pipColor = this.hasMetalArmor ? '#38bdf8' : '#f59e0b';
      ctx.fillStyle = '#050811';
      ctx.fillRect(barX - 7, barY - 2, 6, barH + 4);
      ctx.fillStyle = pipColor;
      ctx.fillRect(barX - 6, barY - 1, 4, barH + 2);
    }
  }

  /**
   * Genera un enemigo retador con habilidades afines al nuevo poder elemental despertado
   * (Raíces, Embestida o Éter; excluye Fuego por diseño de prólogo).
   * @param {string} displayElem - 'Raíces' | 'Embestida' | 'Éter'
   * @param {number} originX - Centro X del pedestal reclamado
   * @param {number} originY - Centro Y del pedestal reclamado
   * @param {Object|null} context
   * @returns {Enemy|null}
   */
  static spawnMirrorRivalForElement(displayElem, originX, originY, context = null) {
    if (!displayElem || displayElem === 'Fuego' || displayElem === 'Dormido') return null;

    const norm = String(displayElem).toLowerCase();
    let cfg = null;
    if (norm.includes('raí') || norm.includes('rai') || norm.includes('plant')) {
      cfg = { archetype: 'rival_roots', element: 'plantas', name: 'Acechador de Raíces', fx: 'earth_root' };
    } else if (norm.includes('embest') || norm.includes('kinet') || norm.includes('cin')) {
      cfg = { archetype: 'rival_kinetic', element: 'kinetic', name: 'Rompemuros Cinético', fx: 'kinetic_impact' };
    } else if (norm.includes('éter') || norm.includes('eter') || norm.includes('astral')) {
      cfg = { archetype: 'rival_ether', element: 'astral', name: 'Espectro de Polaridad', fx: 'ether_arc' };
    }
    if (!cfg) return null;

    const tilemap = context && context.tilemap ? context.tilemap : null;
    const physics = context && context.physics ? context.physics : null;
    const offsets = [
      [0, 86], [86, 0], [-86, 0], [0, -86],
      [74, 62], [-74, 62], [74, -62], [-74, -62]
    ];

    let spawnX = Math.round(originX - 16);
    let spawnY = Math.round(originY + 64);

    for (let i = 0; i < offsets.length; i++) {
      const candX = Math.round(originX + offsets[i][0] - 16);
      const candY = Math.round(originY + offsets[i][1] - 16);
      if (tilemap && typeof tilemap.getTile === 'function') {
        const col = Math.floor((candX + 16) / (tilemap.tileSize || 32));
        const row = Math.floor((candY + 20) / (tilemap.tileSize || 32));
        const t = tilemap.getTile(col, row);
        if (t !== 0 && t !== 1 && t !== 4 && t !== 5) continue;
      }
      spawnX = candX;
      spawnY = candY;
      break;
    }

    const rival = new Enemy(spawnX, spawnY, cfg.element, cfg.name, cfg.archetype);
    rival.noRespawn = true;
    rival.tags.push('no_respawn');
    rival.tags.push('power_rival');
    rival.isAlerted = true;
    rival.aiState = 'CHASE';
    rival.aiTimer = 1.05;
    rival.warmSprites();

    if (physics && typeof physics.moveWithCollisions === 'function') {
      const safe = physics.moveWithCollisions(rival, spawnX, spawnY);
      rival.pos.set(safe.x, safe.y);
      rival.initialX = safe.x;
      rival.initialY = safe.y;
    }

    if (context && context.entityManager && typeof context.entityManager.addEntity === 'function') {
      context.entityManager.addEntity(rival);
    }
    if (context && context.vfxRenderer) {
      context.vfxRenderer.spawnImpact(cfg.fx, rival.pos.x + 16, rival.pos.y + 16, { radius: 42, duration: 0.45 });
    }
    if (context && context.state && typeof context.state.set === 'function') {
      context.state.set('active_dialogue', {
        speaker: cfg.name.toUpperCase(),
        text: `¡Un portador afín a ${displayElem} emerge para poner a prueba tu nuevo poder!`,
        timer: 3.4
      });
    }

    return rival;
  }

  /**
   * Invoca un **Eco del Campeón Caído** (Duelo de Acero 1v1 opcional) junto a un Mandoble
   * Oxidado (`rusted_greatsword`). No bloquea rutas si el jugador se aleja, y premia con
   * Esencia calibrada + 1 Sello de Maestría al derrotarlo.
   * @param {string} worldId
   * @param {number} originX
   * @param {number} originY
   * @param {Object|null} [context=null]
   * @param {Object|null} [sourceProp=null]
   * @returns {Enemy|null}
   */
  static spawnEchoChampionForWorld(worldId, originX, originY, context = null, sourceProp = null) {
    const cfg = ECHO_CHAMPIONS[worldId] || ECHO_CHAMPIONS.cave_exit_intro;
    if (!cfg) return null;

    const tilemap = context && context.tilemap ? context.tilemap : null;
    const physics = context && context.physics ? context.physics : null;
    const offsets = [[0, 72], [72, 0], [-72, 0], [0, -72], [58, 58], [-58, 58]];
    let spawnX = Math.round(originX - 16);
    let spawnY = Math.round(originY + 58);

    for (let i = 0; i < offsets.length; i++) {
      const candX = Math.round(originX + offsets[i][0] - 16);
      const candY = Math.round(originY + offsets[i][1] - 16);
      if (tilemap && typeof tilemap.getTile === 'function') {
        const col = Math.floor((candX + 16) / (tilemap.tileSize || 32));
        const row = Math.floor((candY + 20) / (tilemap.tileSize || 32));
        const t = tilemap.getTile(col, row);
        if (t !== 0 && t !== 1 && t !== 4 && t !== 5) continue;
      }
      spawnX = candX;
      spawnY = candY;
      break;
    }

    const echo = new Enemy(spawnX, spawnY, cfg.element, cfg.name, cfg.archetype);
    echo.max_health = Math.round(echo.max_health * (cfg.hpScale || 1.2));
    echo.health = echo.max_health;
    echo.noRespawn = true;
    echo.tags.push('no_respawn');
    echo.tags.push('echo_champion');
    echo._echoId = `${worldId}:${cfg.id}`;
    echo._echoEssenceReward = cfg.essenceReward;
    echo._echoSealReward = cfg.sealReward || 1;
    echo._echoSourceProp = sourceProp;
    echo.isAlerted = true;
    echo.aiState = 'CHASE';
    echo.aiTimer = 0.85;
    echo.warmSprites();

    if (physics && typeof physics.moveWithCollisions === 'function') {
      const safe = physics.moveWithCollisions(echo, spawnX, spawnY);
      echo.pos.set(safe.x, safe.y);
      echo.initialX = safe.x;
      echo.initialY = safe.y;
    }

    if (context && context.entityManager && typeof context.entityManager.addEntity === 'function') {
      context.entityManager.addEntity(echo);
    }
    if (context && context.vfxRenderer) {
      context.vfxRenderer.spawnImpact('parry_spark', echo.pos.x + 16, echo.pos.y + 16, { radius: 48, duration: 0.5 });
    }
    if (context && context.state && typeof context.state.set === 'function') {
      context.state.set('active_dialogue', {
        speaker: cfg.name.toUpperCase(),
        text: cfg.introLine,
        timer: 3.8
      });
    }

    return echo;
  }
}
