# ⚔️ Sistema de Combate, Entidades e Inteligencia Artificial

> **Resumen Técnico:** Sistema de combate fluido y de alto impacto (*Push-Forward* y *Risk/Reward*), con gestión de postura, parries perfectos, combos rítmicos, IA enemiga por arquetipos y sinergias elementales reactivas.

---

## 1. El Ciclo de Vida de las Entidades (`Entity.js`)

Todas las entidades (`Player`, `Enemy`, `NPC`, `InteractableProp`, `House`, `Tree`) heredan de `Entity`.

### Hitbox y Colisiones
* **Hitbox en los Pies:** Las colisiones físicas y el Y-sorting se calculan en la base del personaje (`hitbox.offsetY`), permitiendo que las cabezas y torsos se superpongan de manera creíble a muros y follaje.
* **Cero Alocación:** `entity.getHitbox()` muta y devuelve `this._hitboxCache` sin crear `{ x, y, width, height }` nuevos.

### Etiquetas y Estados Alterados Unificados (`hasTag`)
El método `hasTag(tag)` verifica simultáneamente:
1. **Etiquetas Permanentes (`this.tags`):** `'player'`, `'enemy'`, `'solid'`, `'wooden_shield'`, `'destructible_prop'`, `'elem_fuego'`, etc.
2. **Estados Temporales (`this.activeEffects` - `Map<string, number>`):**
   * `'iframe'`: Inmunidad al daño (tras recibir golpe o durante dash).
   * `'staggered'`: Guardia rota / aturdido; recibe golpes críticos Riposte (daño x2.5).
   * `'inmovilizado_raices'`: Atrapado por raíces del elemento Tierra.
   * `'quemadura_ignea'`: Daño periódico por fuego (Tick cada 0.5s).
   * `'vitality_shield'`: Escudo rúnico que absorbe un impacto letal.

---

## 2. El Jugador: Habilidades y FSM (`Player.js`)

### Máquina de Estados del Jugador (`fsmState`)
* `'STATE_IDLE'`: En reposo, listo para moverse o iniciar acciones.
* `'STATE_MOVE'`: Desplazamiento omnidireccional calibrado (`168 px/s` base, `1.38x` en sprint) con *bobbing* procedural y rotación fluida.
* `'STATE_ATTACK_WEAK'` / `'STATE_ATTACK_STRONG'`: Ejecutando uno de los tajos de la cadena rítmica de la **Espada del Alba**.
* `'STATE_DASH'`: Desplazamiento balístico controlado (`365 px/s`, `0.20s`; `300 px/s` en slide y `405 px/s` en dive) con *iframes*.
* `'STATE_DEFEND'`: Alza de la Égida Rúnica; ventana activa de desvío perfecto (`0.16s - 0.26s`).
* `'STATE_GUARD_BREAK'`: Rotura total de postura (`1.8s`) al agotar el *Guard Meter*.

### Mecánicas Núcleo de Combate y Progresión de la Espada del Alba
1. **Inicio Latente Estricto y Adquisición Estilo *The Legend of Zelda*:**
   * Al emerger de la Cueva Hendida (`startDormant: true`), Santi inicia con `hasSword = false` y `unlockedElements` vacío (`currentAbility = null`), impidiendo usar la espada o el Fuego antes de obtenerlos físicamente en el mapa (`radio <= 38–42 px`).
   * Reclamar la **Espada del Alba** (`starter_sword`), un **Núcleo Elemental** (`relic_pedestal`) o un **Encantamiento / Égida** (`weapon_shrine` / rescate de NPC) dispara `player.triggerItemGetAnimation(...)` y `audioManager.playZeldaItemFanfare(...)`: Santi se gira al frente, alza la reliquia sobre su cabeza con haces solares giratorios, cinta flotante e inmunidad temporal al daño.
2. **Encantamientos Progresivos de la Espada del Alba (`src/data/weapons.js`):**
   * En lugar de reemplazar la espada principal por armas genéricas, los 4 niveles (`training_sword`, `thorn_saber`, `forge_claymore`, `relic_blade`) son **Encantamientos y Temples de la Espada del Alba** (*Filo Despierto*, *Encantamiento de Zarza*, *Temple de Magma*, *Cenit Astral*) que tiñen el canal rúnico de la hoja (`activeSwordTint`) y escalan daño, recarga elemental y efectos de remate (`finisherEffect`).
3. **Cadena Rítmica de 3 Golpes (Espada del Alba):**
   * *Golpe 1:* Tajo diestro rápido (`comboStep = 0`).
   * *Golpe 2:* Revés cruzado ascendente (`comboStep = 1`).
   * *Golpe 3 (Finisher):* Tajo sacro circular 360° con gran retroceso y screen shake (`comboStep = 2`).
   * *Micro-Recarga Post-Swing y Pre-Buffer (`queuedActionTimer`):* `swordCooldown` comienza a descontarse únicamente al finalizar `attackTimer` (`75 ms` base en golpes 1–2 y `95–130 ms` en el 3er golpe), evitando spam en 0 ms mientras la cola de pre-entrada (`queuedAction`, activa durante fin de swing, `swordCooldown > 0` y dash con `0.22s` de margen) encadena la entrada siguiente. Los golpes conectados en **Tempo Perfecto** muestran destello dorado (`parry_spark`) y etiqueta `✦ TEMPO`.
4. **Recarga Activa de Energía e Inmunidad de Portal / Adquisición:** Cada tajo conectado con la espada restaura automáticamente **+2 a +6 de Energía Elemental** (según el encantamiento activo), y `takeDamage()` ignora impactos mientras `player.teleportState` o `player.itemGetTimer > 0` estén activos.
5. **Inmovilidad de Props Frente a Poderes:** `KineticAbility` (Embestida/Taladro) y `EarthAbility` (Látigo de Espinas) filtran explícitamente `!ent.hasTag('prop') && !ent.hasTag('solid')` para arrastrar solo enemigos móviles sin desplazar rocas ni tótems sobre el jugador.
6. **Defensa, Guardia, Destello de Telegrafía y Parry Deportivo:**
   * Mantener Bloqueo absorbe daño físico a costa de *Guard Meter*.
   * Durante `TELEGRAPH` (`Enemy.js`), los rivales y lanzadores a distancia muestran anillo convergente y, al alcanzar `>= 75%` de carga (`isParryPeak`), emiten un destello dorado (`#D4A349`) sincronizado con la ventana de **Parry Perfecto** (**0.16s base** hasta **0.28s** con talento): 0 daño recibido, *HitStop*, desvío de proyectiles enemigos de vuelta a su emisor, y aturdimiento `'staggered'`. (`aegis_counter` alinea su hitbox exactamente a `burstRadius * 2`).

---

## 3. Arquetipos de IA Enemiga (`Enemy.js`)

Los enemigos utilizan una Máquina de Estados Finita:
`IDLE` ➔ `PATROL` ➔ `CHASE` ➔ `TELEGRAPH` ➔ `ATTACK` ➔ `COOLDOWN`.

```mermaid
stateDiagram-v2
  [*] --> IDLE
  IDLE --> PATROL: Temporizador
  PATROL --> CHASE: Jugador en aggroRange
  CHASE --> TELEGRAPH: En attackRange
  TELEGRAPH --> ATTACK: Fin de telegrafía
  ATTACK --> COOLDOWN: Golpe emitido
  COOLDOWN --> CHASE: Cooldown finalizado
  CHASE --> IDLE: Jugador fuera de rango
```

### Tabla de Arquetipos Data-Driven (`ENEMY_ARCHETYPES`)

| Arquetipo | Vida Base | Velocidad | Rango Ataque | Telegrafía | Daño Postura | Comportamiento Táctico |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`hound` (Sabueso de Zarzas)** | 75 HP | 112 px/s | 105 px | 0.40s | 24 | Flanqueo rápido en jauría, salto/lunge balístico a 305 px/s. |
| **`artillery` (Esporífero Artillero)** | 70 HP | 86 px/s | 250 px | 0.48s | 22 | Kiting (mantiene distancia mínima 110 px), proyectiles deflectables con Parry. |
| **`tank` (Centinela Pavés)** | 135 HP | 62 px/s | 56 px | 0.56s | 48 | Escudo de roble frontal (`wooden_shield`) que anula ataques débiles. Vulnerable a Fuego. |
| **`duelist` (Duelista Implacable)** | 110 HP | 104 px/s | 128 px | 0.42s | 32 | Esgrima con amagues orbitales, estocada relámpago a 365 px/s para castigar parries tardíos. |
| **`slime` (Babosa Primordial)** | 80 HP | 82 px/s | 76 px | 0.45s | 20 | Desplazamiento con compresión procedural; soporta `canSplit` en el Pantano de Esporas. |
| **`sentinel_ether` (Centinela de Éter)** | 115 HP | 92 px/s | 185 px | 0.46s | 26 | Kiting a media/larga distancia; dispara orbes astrales altos (`altitude: 'high'`). |
| **`stalker_ambusher` / `spore_alchemist` / `pyro_smith` / `void_blinker`** | 86–128 HP | 82–126 px/s | 118–260 px | 0.36–0.46s | 24–34 | Arquetipos regionales específicos: emboscador rápido de Garganta, artillero de esporas, forjador blindado de magma y telépata estelar (`void_blinker` con paso estelar en rango cercano). |
| **`rival_roots` / `rival_kinetic` / `rival_ether`** | 155–215 HP | 104–114 px/s | 138–185 px | 0.40–0.46s | 30–46 | **Retadores Espejo de Poder** generados por `Enemy.spawnMirrorRivalForElement` al despertar Raíces, Embestida o Éter (excluye Fuego). Castigan con esporas enraizantes, embestidas con onda cinética o teletransporte y orbes de polaridad. |
| **`miniboss_stag` / `miniboss_weaver` / `miniboss_warden` / `miniboss_reaver`** | 235–340 HP | 78–108 px/s | 96–195 px | 0.40–0.48s | 32–42 | **Subjefes Regionales** dispersos en alas dedicadas Norte/Sur (`isMiniBoss: true`, sprite `50×50`, Fase II al `50% HP`). Mini-cinemática únicamente en el **Primer Parry Perfecto** (`triggerFirstParryCinematic`) y **KO definitivo tipo Smash Bros** al caer (`triggerSmashKO` con `targetZoomBoost = 0`). |
| **`boss_bramble` / `boss_spore` / `boss_forge` / `boss_astral`** | 340–520 HP | 74–108 px/s | 76–205 px | 0.44–0.58s | 34–50 | Guardianes Regionales (`44×44`, `56×56` sprite). Transicionan a **Fase II** al caer a `<= 50% HP`, muestran mini-cinemática en Primer Parry y KO definitivo en el golpe mortal (`_handleDefeat`), liberando `worldSeal` + `bossId`. |

---

## 4. El Patrón Descriptor de Ataque (`CombatManager.js`)

Cualquier ataque (físico, mágico, proyectil o trampa) se registra llamando a:
`context.combatManager.addAttack(attackDescriptor)`

```js
// Estructura canónica de un Descriptor de Ataque:
{
  owner: 'player',                  // 'player' | 'enemy'
  element: 'fuego',                 // 'physical' | 'fuego' | 'kinetic' | 'plantas'
  damage: 24,                       // Daño numérico base
  postureDamage: 18,                // Daño al medidor de guardia/postura
  duration: 0.20,                   // Tiempo activo en segundos
  hitbox: { x, y, width, height },  // Caja de colisión en coordenadas de mundo
  destroyOnHit: false,              // true para proyectiles que mueren al impactar
  hitEntities: new Set(),           // Deduplicación automática de impactos por frame
  isFinisher: false,                // Si dispara vibración y screen shake pesado
  applyEffect: 'quemadura_ignea',    // Efecto de estado opcional a aplicar
  effectDuration: 3.0,              // Duración del efecto de estado
  update: function(dt) { ... }      // Callback opcional de movimiento por fotograma
}
```

---

## 5. Matriz de Interacciones y Sinergias Elementales

```
                 [🔥 FUEGO]
                /          \
  (Quema Escudos/Zarzas)  (Detona Raíces: Sinergia Explosiva)
              /              \
    [🌿 TIERRA / PLANTAS] ──── [⚡ CINÉTICA]
      (Inmoviliza / Absorbe)     (Reflejo / Empuje / Onda)
```

1. **🔥 Fuego vs 🌿 Tierra / Madera:**
   * **Incineración de Escudos:** Si un proyectil o ataque de fuego impacta al Centinela Pavés (`hasWoodenShield = true`), se ejecuta `enemy.burnWoodenShield()`, destruyendo permanentemente su escudo y dejándolo en estado *Staggered* (2.4s).
   * **Zarzas del Mundo:** Los obstáculos y barreras de zarzas (`InteractableProp`) se queman al contacto con ataques de fuego, abriendo atajos diegéticos.
2. **🔥 Fuego + 🌿 Raíces = ¡Sinergia Explosiva!**
   * Si un ataque de fuego impacta a un enemigo en estado `'inmovilizado_raices'`:
     * Se remueve el efecto de inmovilización.
     * Se genera una explosión en área de 58 px de radio.
     * Causa daño masivo adicional, pausa *HitStop* (45ms), screen shake y número de daño crítico flotante naranja.
3. **⚡ Cinética (Embestida / Repulsión) y Coraza Volcánica:**
   * Demuele `kinetic_barrier` y activa `kinetic_pillar`.
   * Destruye la **Coraza Volcánica (`hasMetalArmor`)** (`equipMetalArmor()` / `shatterMetalArmor()`), que de otro modo mitiga el `50%` del daño físico/fuego y resiste embates simples.
4. **✨ Éter Magnético (`EtherAbility.js`) y sus 3 Sinergias Cruzadas:**
   * **Débil (*Pulso de Polaridad*):** Refleja proyectiles hostiles cercanos (radio 84 px), emite pulso frontal con `sobrecarga_eter`, encadena arcos eléctricos y dispara un orbe `ether_orb`.
   * **Fuerte (*Singularidad Magnética*):** Vórtice gravitacional (2.3 s) que atrae enemigos al centro aplicando `sobrecarga_eter` + `armor_break` antes de detonar `staggered`.
   * **Sinergias Cruzadas (`CombatManager.js`):**
     * **Éter + Fuego (`triggerPlasmaOverload`):** Explosión de Sobrecarga de Plasma sobre enemigos quemados.
     * **Cinética + Éter (`triggerMagneticAccelerator`):** Acelerador Magnético sobre enemigos sobrecargados.
     * **Éter + Raíces (`triggerBioElectricStorm`):** Tormenta Bioeléctrica sobre enemigos enredados.

---

## 6. Monumentos 2.0, Campeones de Eco, Pruebas de Bioma y Equilibrio v5.0

1. **Votos de Centinela (`broken_statue` + [`monumentVows.js`](file:///c:/Users/user/Desktop/video%20proyectos/Be%20a%20legend/src/data/monumentVows.js))**: Cada mundo consagra un Pacto pasivo único (`vow_dawn`, `vow_mycelium`, `vow_crucible`, `vow_zenith`) intercambiable sin coste al re-examinar estatuas.
2. **Campeones de Eco (`rusted_greatsword`)**: Duelos 1v1 curados (`Enemy.spawnEchoChampionForWorld`) que recompensan `+1` **Sello de Maestría** (`reqMasterySeal: 1` en Tier 3).
3. **Triangulación 3/3 (`runic_obelisk`)**: Los 4 mundos contienen exactamente `3` obeliscos rúnicos (`OBELISK_TRIANGULATION`) cuya activación proyecta haces guía y desbloquea bonos permanentes de región al completar `3/3`.
4. **Pruebas de Bioma 2.0 (`WaveManager.js` + [`biomeTrials.js`](file:///c:/Users/user/Desktop/video%20proyectos/Be%20a%20legend/src/data/biomeTrials.js))**: Reemplazan hordas genéricas por 3 oleadas temáticas evaluadas por tiempo e impactos (`Oro`, `Plata`, `Bronce`), Sello de Maestría en el primer Oro y factor `0.15x` en reintentos.
5. **Puzles de 2da Generación y Ventilas (`InteractableProp.js`)**: Interruptores soportan `timedGroup`/`decaySec`, `sequenceGroup`/`sequenceOrder` y `requiredSynergy`; `hazard_vent` daña enemigos durante la erupción y reacciona bidireccionalmente a Fuego, Raíces, Cinética y Éter.
6. **Techos de Daño y Mitigación (`Player.js` + `CombatManager.js`)**: Ventana de parry acotada (`<= 0.30 s`), multiplicador de coste energético (`>= 0.65`), suelo de mitigación en bloqueo (`>= 40%`), suma aditiva con rendimientos decrecientes encima de `+75%` y techo del `22%` de vida máxima por impacto contra Guardianes Regionales.

---

## 7. Directrices Tácticas Zero-GC (`CombatDirectives.js`) y Vida Ambiental

* **Estilos Combinables (`AI_STYLES`):** Cada arquetipo resuelve un estilo (`Predator`, `Phalanx`, `Skirmisher`, `Zealot`) con evaluación periódica Zero-GC (`0.25 s`) dependiente de la fase de `WorldClock`, elevación 2.5D y salud restante.
* **Alerta Física de Escuadrón (`broadcastSquadAlert`):** Al detectar a Santi por primera vez, el enemigo propaga la alerta en radio físico usando `SpatialGrid`, registra el encuentro en `JournalSystem.recordEnemy()` y activa las consultas del Bestiario Vivo.
* **Ventaja de Altura (`CombatManager.handleHit()`):** Atacar desde una elevación mayor (`attElev > defElev`) otorga `+15%` de bonificación táctica.
* **NPCs Reactivos (`NPC.js`):** Portan farol cálido diegético durante fases nocturnas, de eclipse o fragua (`WorldClock`) y añaden prefijos contextuales ante salud crítica, fase nocturna o jefe regional derrotado.


