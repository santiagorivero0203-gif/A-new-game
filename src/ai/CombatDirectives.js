/**
 * @module CombatDirectives
 * @description Arquitectura modular de IA basada en Estilos combinables (`Predator`, `Phalanx`,
 * `Skirmisher`, `Zealot`), evaluación de Utilidad dependiente del contexto (`WorldClock`, elevación
 * 2.5D, salud) y propagación física de alerta de escuadrón (`broadcastSquadAlert`).
 * Reutiliza buffers Zero-GC sin crear objetos por fotograma.
 * @author Be a Legend Team
 * @version 1.0.0
 */

export const AI_STYLES = Object.freeze({
  Predator: Object.freeze({
    id: 'Predator',
    label: 'Acechador',
    approachWeight: 0.85,
    strafeWeight: 0.65,
    aggroRangeMult: 1.0,
    preferHighGround: false,
    lowHpEnrage: 1.08,
    alertRadius: 170
  }),
  Phalanx: Object.freeze({
    id: 'Phalanx',
    label: 'Formación',
    approachWeight: 1.0,
    strafeWeight: 0.25,
    aggroRangeMult: 0.92,
    preferHighGround: false,
    lowHpEnrage: 1.0,
    alertRadius: 210
  }),
  Skirmisher: Object.freeze({
    id: 'Skirmisher',
    label: 'Hostigador',
    approachWeight: 0.6,
    strafeWeight: 0.85,
    aggroRangeMult: 1.08,
    preferHighGround: true,
    lowHpEnrage: 1.04,
    alertRadius: 220
  }),
  Zealot: Object.freeze({
    id: 'Zealot',
    label: 'Ferviente',
    approachWeight: 1.15,
    strafeWeight: 0.35,
    aggroRangeMult: 1.05,
    preferHighGround: false,
    lowHpEnrage: 1.20,
    alertRadius: 230
  })
});

/**
 * Resuelve el estilo táctico de IA combinable a partir del arquetipo del enemigo.
 * @param {string} archetype
 * @returns {Readonly<Object>}
 */
export function resolveArchetypeStyle(archetype) {
  switch (archetype) {
    case 'hound':
    case 'stalker_ambusher':
    case 'void_blinker':
    case 'rival_roots':
    case 'miniboss_stag':
      return AI_STYLES.Predator;
    case 'tank':
    case 'pyro_smith':
    case 'miniboss_warden':
    case 'boss_forge':
      return AI_STYLES.Phalanx;
    case 'artillery':
    case 'spore_alchemist':
    case 'sentinel_ether':
    case 'rival_ether':
    case 'miniboss_weaver':
    case 'boss_spore':
      return AI_STYLES.Skirmisher;
    case 'duelist':
    case 'rival_kinetic':
    case 'miniboss_reaver':
    case 'boss_bramble':
    case 'boss_astral':
    default:
      return AI_STYLES.Zealot;
  }
}

/**
 * Calcula directrices dinámicas Zero-GC mutando `out` (o `enemy._directiveCache`)
 * según estilo, fase de `WorldClock`, elevación y salud restante.
 * @param {Object} enemy
 * @param {Object|null} context
 * @param {Object} [out=null]
 * @returns {{approachWeight: number, strafeWeight: number, aggroRangeMult: number, speedMult: number, preferHighGround: boolean}}
 */
export function evaluateDirective(enemy, context = null, out = null) {
  const style = (enemy && enemy.aiStyle) ? enemy.aiStyle : resolveArchetypeStyle(enemy?.archetype);
  const res = out || (enemy && enemy._directiveCache) || {
    approachWeight: 1,
    strafeWeight: 0.4,
    aggroRangeMult: 1,
    speedMult: 1,
    preferHighGround: false
  };

  let aggroMult = style.aggroRangeMult || 1.0;
  let speedMult = 1.0;

  const phaseInfo = context && context.worldClock && typeof context.worldClock.getPhaseInfo === 'function'
    ? context.worldClock.getPhaseInfo()
    : null;
  if (phaseInfo && phaseInfo.modifiers) {
    if (typeof phaseInfo.modifiers.enemyVisionMult === 'number') {
      aggroMult *= phaseInfo.modifiers.enemyVisionMult;
    }
    if (typeof phaseInfo.modifiers.enemyAggroMult === 'number') {
      aggroMult *= phaseInfo.modifiers.enemyAggroMult;
      speedMult *= 1.08;
    }
  }

  // Reacción por salud baja (ej. Zealot / Predator presionan más al estar heridos)
  if (enemy && enemy.max_health > 0 && enemy.health > 0 && (enemy.health / enemy.max_health) <= 0.42) {
    speedMult *= (style.lowHpEnrage || 1.0);
  }

  // Ventaja de elevación 2.5D para Skirmisher
  if (style.preferHighGround && context && context.tilemap && enemy && context.player && typeof context.tilemap.getElevationAtWorld === 'function') {
    const eElev = context.tilemap.getElevationAtWorld(enemy.pos.x + (enemy.width || 32) * 0.5, enemy.pos.y + (enemy.height || 32) * 0.5);
    const pElev = context.tilemap.getElevationAtWorld(context.player.pos.x + (context.player.width || 32) * 0.5, context.player.pos.y + (context.player.height || 32) * 0.5);
    if (eElev > pElev) {
      aggroMult *= 1.12;
    }
  }

  res.approachWeight = style.approachWeight;
  res.strafeWeight = style.strafeWeight;
  res.aggroRangeMult = Math.max(0.55, Math.min(1.35, aggroMult));
  res.speedMult = Math.max(0.8, Math.min(1.32, speedMult));
  res.preferHighGround = Boolean(style.preferHighGround);
  return res;
}

const _alertQueryBuf = [];

/**
 * Propaga físicamente el estado de alerta a aliados dentro de un radio usando `SpatialGrid`
 * en lugar de alertar mágicamente a todo el mapa.
 * @param {Object} originEnemy
 * @param {number} [radius=200]
 * @param {Object|null} [context=null]
 */
export function broadcastSquadAlert(originEnemy, radius = 200, context = null) {
  if (!originEnemy || !context || !context.entityManager) return;
  const cx = originEnemy.pos.x + (originEnemy.width || 32) * 0.5;
  const cy = originEnemy.pos.y + (originEnemy.height || 32) * 0.5;
  const r = Math.max(64, originEnemy.aiStyle?.alertRadius || radius);
  const rSq = r * r;

  const em = context.entityManager;
  const candidates = typeof em.queryNearby === 'function'
    ? em.queryNearby(cx - r, cy - r, cx + r, cy + r, _alertQueryBuf)
    : em.getByTag('enemy');

  for (let i = 0; i < candidates.length; i++) {
    const ally = candidates[i];
    if (!ally || ally === originEnemy || ally.isDead || !ally._isEnemy) continue;
    if (ally.aiState !== 'IDLE' && ally.aiState !== 'PATROL') continue;
    const ax = ally.pos.x + (ally.width || 32) * 0.5;
    const ay = ally.pos.y + (ally.height || 32) * 0.5;
    const dSq = (ax - cx) * (ax - cx) + (ay - cy) * (ay - cy);
    if (dSq <= rSq) {
      ally.aiState = 'CHASE';
      ally.isAlerted = true;
      ally.loseAggroTimer = 2.6;
    }
  }

  if (context.vfxRenderer && typeof context.vfxRenderer.spawnImpact === 'function') {
    context.vfxRenderer.spawnImpact('parry_spark', cx, cy - 10, { radius: 24, duration: 0.28 });
  }
}
