/**
 * @file main.js
 * @description Punto de entrada principal y orquestador de 'Be a Legend'.
 * Integra el Nivel Introductorio "Umbral de la Cueva Hendida" (`cave_exit_intro.json`) con:
 * - Estética 2D Cel-Shaded Cartoon/Anime cohesiva entre cinemáticas, sprites (`CelSpriteAtlas`) e interfaz.
 * - Progresión sistémica sin disonancia ludonarrativa (Guantelete inicialmente dormido -> Pedestal de Fuego ->
 *   Zarzas del Puente -> Encuentro de Karma Invisible con Valerio -> Altar del Santuario y Prueba de Hordas).
 * - Hub Unificado del Santuario de 4 pestañas (Habilidades, Arsenal, Crónica & Códice, Sistema) libre de solapamientos.
 * @author Be a Legend Team
 * @version 3.0.0
 */

// Bandera de depuración global (false en producción)
window.DEBUG_MODE = false;

import { Engine } from './core/Engine.js';
import { InputManager } from './core/InputManager.js';
import { StateManager } from './core/StateManager.js';
import { ResourceManager } from './core/ResourceManager.js';
import { AudioManager } from './core/AudioManager.js';
import { EntityManager } from './entities/EntityManager.js';
import { Player } from './entities/Player.js';
import { PhysicsSystem } from './systems/PhysicsSystem.js';
import { InteractionSystem } from './systems/InteractionSystem.js';
import { CombatManager } from './systems/CombatManager.js';
import { EquipmentManager } from './systems/EquipmentManager.js';
import { SkillTreeManager } from './systems/SkillTreeManager.js';
import { PLAYER_STATS } from './data/PlayerStats.js';
import { StealthSystem } from './systems/StealthSystem.js';
import { Renderer } from './render/Renderer.js';
import { LightManager } from './render/LightManager.js';
import { Camera } from './render/Camera.js';
import { UIManager } from './ui/UIManager.js';
import { Tilemap } from './world/Tilemap.js';
import { FoliageSystem } from './world/FoliageSystem.js';
import { CinematicManager, PROLOGUE_CUTSCENE } from './cinematics/CinematicManager.js';
import { VFXRenderer } from './render/VFXRenderer.js';
import { WaveManager } from './systems/WaveManager.js';
import { LevelLoader } from './world/LevelLoader.js';
import { ChunkManager } from './world/ChunkManager.js';
import { WorldMemoryStore } from './world/WorldMemoryStore.js';
import { ProgressionManager } from './systems/ProgressionManager.js';
import { MinimapRenderer } from './ui/MinimapRenderer.js';
import { ProjectileSystem } from './systems/ProjectileSystem.js';
import { ArtisanSystem } from './systems/ArtisanSystem.js';
import { CinematicDirector } from './systems/CinematicDirector.js';
import { WorldClock } from './systems/WorldClock.js';
import { JournalSystem } from './systems/JournalSystem.js';
import { MilestoneShowcase } from './ui/MilestoneShowcase.js';
import { UnchartedJournalOverlay } from './ui/UnchartedJournalOverlay.js';
import { ObjectActionModal } from './ui/ObjectActionModal.js';
import { CaveMinigameOverlay } from './ui/CaveMinigameOverlay.js';
import { BossClimaxOverlay } from './ui/BossClimaxOverlay.js';
import { OverlayController } from './ui/OverlayController.js';
import { ShowcaseOverlayController } from './ui/ShowcaseOverlayController.js';
import { ForgeShowcaseStage } from './ui/stages/ForgeShowcaseStage.js';
import { ApothecaryShowcaseStage } from './ui/stages/ApothecaryShowcaseStage.js';
import { InnShowcaseStage } from './ui/stages/InnShowcaseStage.js';
import { ShrineShowcaseStage } from './ui/stages/ShrineShowcaseStage.js';
import { EssenceOrbSystem } from './systems/EssenceOrbSystem.js';
import { CaveAtmosphereSystem } from './systems/CaveAtmosphereSystem.js';
import { EnvironmentAtmosphereSystem } from './systems/EnvironmentAtmosphereSystem.js';
import { PropAnimator } from './systems/PropAnimator.js';
import { RestSystem } from './systems/RestSystem.js';
import { QTEEngine } from './systems/QTEEngine.js';
import { CelSpriteAtlas } from './render/CelSpriteAtlas.js';
import { PerfOverlay } from './render/PerfOverlay.js';
import { WORLDS_CATALOG, INTERIORS_CATALOG, loadWorldData, releaseWorldData, getCustomWorld, pinWorldData } from './data/worlds.js';
import { levelRepository } from './editor/LevelRepository.js';
import { formatControlPrompts } from './utils/textFormatter.js';
import assetsManifest from './data/assets.json';
import initialCaveLevelData from './data/levels/cave_exit_intro.json';
import { bootstrapUiArchitecture } from './ui/bootstrapUiArchitecture.js';

// Fija en memoria el Mundo 1 inicial para garantizar transición instantánea tras el prólogo sin depender de red
pinWorldData('cave_exit_intro', initialCaveLevelData);

// Sincroniza en memoria cualquier zona personalizada guardada localmente para habilitar portales entre zonas
levelRepository.syncAllToEngine();

// Capas de renderizado del Motor
const mainCanvas = document.getElementById('main-canvas');
const lightCanvas = document.getElementById('light-canvas');

// Elementos DOM de Menú de Título y Hub Unificado del Santuario
const mainMenuEl = document.getElementById('main-menu');
const sanctuaryModalEl = document.getElementById('skill-tree-modal');

const btnPlay = document.getElementById('btn-play');
const btnSettings = document.getElementById('btn-settings');
const btnLevelEditor = document.getElementById('btn-level-editor');
const btnEditorReturn = document.getElementById('btn-editor-return');
const btnQuickTalents = document.getElementById('btn-quick-talents');
const btnQuickArsenal = document.getElementById('btn-quick-arsenal');
const btnGuidePulse = document.getElementById('btn-guide-pulse');
const interiorFadeVeil = document.getElementById('interior-fade-veil');
/** Pila de retorno para salir de cabañas y cuevas exactamente frente a la puerta de origen */
const exteriorReturnStack = [];
const btnQuickPause = document.getElementById('btn-quick-pause');
const btnResume = document.getElementById('btn-resume');
const btnToMainMenu = document.getElementById('btn-to-main-menu');
const btnResetCampaign = document.getElementById('btn-reset-campaign');
const btnMenuBack = document.getElementById('btn-menu-back');
const btnClearSaveData = document.getElementById('btn-clear-save-data');
const btnCloseTalents = document.getElementById('btn-close-talents');
const btnCloseTalentsX = document.getElementById('btn-close-talents-x');
const btnNavPrev = document.getElementById('st-nav-prev');
const btnNavNext = document.getElementById('st-nav-next');
const btnToggleAudio = document.getElementById('btn-toggle-audio');
const btnToggleTouchHud = document.getElementById('btn-toggle-touch-hud');
const btnToggleMinimap = document.getElementById('btn-toggle-minimap');
const btnTouchInteract = document.getElementById('touch-btn-interact');
const hudInteractPrompt = document.getElementById('hud-interact-prompt');
const dialogueCardEl = document.getElementById('dialogue-card');
const pressEnterMsg = document.getElementById('press-enter-msg');
const stSystemEyebrow = document.getElementById('st-system-eyebrow');
const stSystemHeading = document.getElementById('st-system-heading');
const stSystemSub = document.getElementById('st-system-sub');
const stIngameActions = document.getElementById('st-ingame-actions');
const stMenuSettingsActions = document.getElementById('st-menu-settings-actions');
const hudMinimapWrap = document.getElementById('hud-minimap-wrap');
const hudMinimapCanvas = document.getElementById('hud-minimap-canvas');
const worldTeleportOverlay = document.getElementById('world-teleport-overlay');
const teleportDestTitle = document.getElementById('teleport-dest-title');
const victoryEpilogueOverlay = document.getElementById('victory-epilogue-overlay');
const victoryEyebrow = document.getElementById('victory-eyebrow');
const victoryTitle = document.getElementById('victory-title');
const victoryDesc = document.getElementById('victory-desc');
const victoryCoresVal = document.getElementById('victory-cores-val');
const victoryWorldsVal = document.getElementById('victory-worlds-val');
const victoryEssenceVal = document.getElementById('victory-essence-val');
const btnVictoryContinue = document.getElementById('btn-victory-continue');
const btnVictoryMenu = document.getElementById('btn-victory-menu');
const tutorialScrimEl = document.getElementById('tutorial-scrim');
const tutorialGuideOverlay = document.getElementById('tutorial-guide-overlay');
const tutorialStepBadge = document.getElementById('tutorial-step-badge');
const tutorialGuideTitle = document.getElementById('tutorial-guide-title');
const tutorialGuideBody = document.getElementById('tutorial-guide-body');
const tutorialStepDots = document.getElementById('tutorial-step-dots');
const btnTutorialNext = document.getElementById('btn-tutorial-next');
const btnTutorialSkipAll = document.getElementById('btn-tutorial-skip-all');
const btnReplayTutorial = document.getElementById('btn-replay-tutorial');
const artisanShopModalEl = document.getElementById('artisan-shop-modal');
const btnCloseArtisan = document.getElementById('btn-close-artisan');
const btnCloseArtisanX = document.getElementById('btn-close-artisan-x');
const worldMapModalEl = document.getElementById('world-map-modal');
const worldMapTitleEl = document.getElementById('world-map-title');
const worldMapSubtitleEl = document.getElementById('world-map-subtitle');
const worldMapExploredPctEl = document.getElementById('world-map-explored-pct');
const worldMapTowersCountEl = document.getElementById('world-map-towers-count');
const worldMapMonumentsCountEl = document.getElementById('world-map-monuments-count');
const worldMapTrialsCountEl = document.getElementById('world-map-trials-count');
const worldMapViewportEl = document.getElementById('world-map-viewport');
const worldMapCanvasEl = document.getElementById('world-map-canvas');
const worldMapFiltersEl = document.getElementById('world-map-filters');
const worldMapPoiInfoEl = document.getElementById('world-map-poi-info');
const btnWorldMapTravel = document.getElementById('btn-world-map-travel');
const btnWorldMapPin = document.getElementById('btn-world-map-pin');
const btnCloseWorldMap = document.getElementById('btn-close-world-map');
const btnCloseWorldMapX = document.getElementById('btn-close-world-map-x');
const btnWorldMapZoomOut = document.getElementById('btn-world-map-zoom-out');
const btnWorldMapReset = document.getElementById('btn-world-map-reset');
const btnWorldMapZoomIn = document.getElementById('btn-world-map-zoom-in');
const btnWorldMapCenter = document.getElementById('btn-world-map-center');
const btnCodexOpenMap = document.getElementById('btn-codex-open-map');

// 1. Instanciación de Sistemas Centrales
const resourceManager = new ResourceManager();
const audioManager = new AudioManager();
const inputManager = new InputManager(mainCanvas);
const stateManager = new StateManager();
const entityManager = new EntityManager();

const physicsSystem = new PhysicsSystem(entityManager);
const interactionSystem = new InteractionSystem(entityManager, inputManager, stateManager);
const equipmentManager = new EquipmentManager();
const progressionManager = new ProgressionManager(stateManager);
const artisanSystem = new ArtisanSystem(progressionManager, equipmentManager);
const cinematicDirector = new CinematicDirector();
const worldClock = new WorldClock(240);
const journalSystem = new JournalSystem({
  onEntryAdded: (title) => {
    if (typeof uiManager !== 'undefined' && uiManager && typeof uiManager.showJournalToast === 'function') {
      uiManager.showJournalToast(title);
    }
  }
});
const combatManager = new CombatManager(equipmentManager);
const skillTreeManager = new SkillTreeManager(stateManager, progressionManager);
artisanSystem.migrateLegacyRanks(skillTreeManager);
const waveManager = new WaveManager(entityManager, stateManager);
// Mecánica modular de detección/sigilo guardada e inactiva por defecto salvo secciones específicas
const stealthSystem = new StealthSystem({ enabled: false });
const projectileSystem = new ProjectileSystem(192);
combatManager.projectileSystem = projectileSystem;
const worldMemoryStore = new WorldMemoryStore();
const essenceOrbSystem = new EssenceOrbSystem(64);
const caveAtmosphereSystem = new CaveAtmosphereSystem();
const envAtmosphereSystem = new EnvironmentAtmosphereSystem();
const propAnimator = new PropAnimator();
const restSystem = new RestSystem();
const qteEngine = new QTEEngine();
const overlayController = new OverlayController({ stateManager, inputManager });
const milestoneShowcase = new MilestoneShowcase();
const unchartedJournalOverlay = new UnchartedJournalOverlay();
const objectActionModal = new ObjectActionModal();
const caveMinigameOverlay = new CaveMinigameOverlay();
const bossClimaxOverlay = new BossClimaxOverlay();
const showcaseController = new ShowcaseOverlayController();
showcaseController.register('forge', ForgeShowcaseStage);
showcaseController.register('apothecary', ApothecaryShowcaseStage);
showcaseController.register('inn', InnShowcaseStage);
showcaseController.register('shrine', ShrineShowcaseStage);

// Migración segura de Economía 2.0 (una sola vez por perfil guardado; nunca afecta partidas nuevas)
if (!worldMemoryStore.getMeta('econ_v2_migrated')) {
  worldMemoryStore.setMeta('econ_v2_migrated', true);
}

/**
 * Encola en segundo plano las tiras pixel-art artesanales (cristales, antorcha, fogata, cofre)
 * para evitar horneados perezosos durante el combate o la apertura de cofres.
 */
function _enqueuePixelArtWarmSprites() {
  CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getEssenceCrystalSprite(0), false);
  CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getEssenceCrystalSprite(1), false);
  CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getEssenceCrystalSprite(2), false);
  CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getTorchFlameStrip(), false);
  CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getCampfireStrip(), false);
  CelSpriteAtlas.enqueueWarm(() => CelSpriteAtlas.getTreasureChestStrip(), false);
}

const UI_PREFS_STORAGE_KEY = 'be_a_legend_ui_prefs_v1';
const TUTORIAL_STORAGE_KEY = 'be_a_legend_tutorial_v1';

/** Estado del Tutorial Guiado con Pausas Interactivas y Resaltado de HUD en Mundo 1 */
const tutorialGuideState = {
  active: false,
  currentStepKey: null,
  completedSteps: new Set(),
  skippedAll: false,
  spotlightIds: [],
  spotlightHostEls: [],
  openedAtMs: 0,
  lastClosedAtMs: -Infinity
};

function _loadTutorialProgress() {
  try {
    const raw = JSON.parse(localStorage.getItem(TUTORIAL_STORAGE_KEY) || '{}');
    if (Array.isArray(raw.completed)) {
      tutorialGuideState.completedSteps = new Set(raw.completed);
    }
    tutorialGuideState.skippedAll = Boolean(raw.skippedAll);
  } catch {
    // Ignorar errores de almacenamiento privado
  }
}
_loadTutorialProgress();

function _saveTutorialProgress() {
  try {
    localStorage.setItem(TUTORIAL_STORAGE_KEY, JSON.stringify({
      completed: Array.from(tutorialGuideState.completedSteps),
      skippedAll: Boolean(tutorialGuideState.skippedAll)
    }));
  } catch {
    // Ignorar cuota
  }
}

function _resetTutorialProgress() {
  tutorialGuideState.completedSteps.clear();
  tutorialGuideState.skippedAll = false;
  _closeTutorialStep(false);
  _saveTutorialProgress();
}

/**
 * Reinicia íntegramente el estado de campaña de la sesión actual (sin tocar preferencias UI/audio ni niveles del editor).
 * Garantiza un inicio dormido limpio mientras no exista un sistema formal de guardado/carga.
 */
function resetFreshCampaignSession() {
  progressionManager.resetCampaign();
  skillTreeManager.resetCampaign();
  artisanSystem.resetCampaign();
  equipmentManager.reset();
  worldMemoryStore.clear();
  journalSystem.reset();
  worldClock.setTimeOfDay(0.25);
  _resetTutorialProgress();
  inputManager.currentPower = 'Dormido';
  hasShownCaveOpeningLine = false;
  worldPowerRevealState.active = false;
  worldPowerRevealState.orb = null;
}

function _clearTutorialSpotlights() {
  for (let i = 0; i < tutorialGuideState.spotlightIds.length; i++) {
    const el = document.getElementById(tutorialGuideState.spotlightIds[i]);
    if (el) el.classList.remove('tutorial-spotlight-active');
  }
  tutorialGuideState.spotlightIds.length = 0;
  for (let i = 0; i < tutorialGuideState.spotlightHostEls.length; i++) {
    const host = tutorialGuideState.spotlightHostEls[i];
    if (host) host.classList.remove('tutorial-spotlight-host');
  }
  tutorialGuideState.spotlightHostEls.length = 0;
}

function _openTutorialStep(stepKey) {
  if (!tutorialGuideOverlay || tutorialGuideState.active || tutorialGuideState.skippedAll) return;
  if (_isInteriorFading || _isTransitioningWorld) return;
  if (tutorialGuideState.completedSteps.has(stepKey)) return;
  if (stateManager.get('game_state') !== 'STATE_PLAYING') return;

  const isTouch = Boolean(inputManager.shouldShowTouchControls || isTouchDevice);
  let badge = 'TUTORIAL · PASO 1 DE 3';
  let stepNum = 1;
  let title = 'ESTADO VITAL Y BRÚJULA DE RUMBO';
  let bodyHtml = '';
  let spotlights = [];

  if (stepKey === 'step_1_hud') {
    stepNum = 1;
    badge = 'TUTORIAL · PASO 1 DE 3';
    title = 'BARRAS VITALES Y BRÚJULA DE RUMBO';
    spotlights = ['hud-container', 'objective-hud-tracker'];
    bodyHtml = `
      <div class="tutorial-tip-row">
        <span class="tutorial-tip-icon"><svg xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg></span>
        <div class="tutorial-tip-text">
          <strong>Vitalidad, Energía y Égida (Arriba a la Izquierda):</strong>
          Los corazones y la barra rubí muestran tu vida. Debajo verás tu <strong>Energía Elemental</strong> y la micro-barra dorada de postura de tu <strong>Escudo</strong>.
        </div>
      </div>
      <div class="tutorial-tip-row">
        <span class="tutorial-tip-icon"><svg xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg></span>
        <div class="tutorial-tip-text">
          <strong>Brújula Minimalista de Rumbo (Arriba al Centro):</strong>
          El diamante dorado se desliza sobre la línea cardinal e indica la dirección y distancia en metros (<code>m</code>) hacia tu objetivo actual. ¡Camina hacia la <strong>Espada del Alba</strong> clavada frente a la cueva!
        </div>
      </div>
    `;
  } else if (stepKey === 'step_2_combat') {
    stepNum = 2;
    badge = 'TUTORIAL · PASO 2 DE 3';
    title = 'ESPADA DEL ALBA, GUARDIA Y MOVILIDAD';
    spotlights = isTouch
      ? ['touch-btn-attack', 'touch-btn-defend', 'touch-btn-dash', 'touch-joystick-zone']
      : ['hud-posture-wrap', 'objective-hud-tracker'];
    bodyHtml = `
      <div class="tutorial-tip-row">
        <span class="tutorial-tip-icon"><svg xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><polyline points="14.5 17.5 3 6 3 3 6 3 17.5 14.5"/><line x1="13" y1="19" x2="19" y2="13"/><line x1="16" y2="20" x2="20" y1="16"/><line x1="19" y1="21" x2="21" y2="19"/></svg></span>
        <div class="tutorial-tip-text">
          <strong>Combo de 3 Tajos (${isTouch ? 'Botón ESPADA' : 'Clic Izquierdo o [J]'}):</strong>
          Encadena 3 cortes rítmicos (con una brevísima pausa táctica entre golpes). Cada tajo conectado recarga tu <strong>Energía Elemental</strong>.
        </div>
      </div>
      <div class="tutorial-tip-row">
        <span class="tutorial-tip-icon"><svg xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg></span>
        <div class="tutorial-tip-text">
          <strong>Guardia y Parry Perfecto (${isTouch ? 'Botón GUARDIA' : '[Shift] o Clic Central'}):</strong>
          Mantén para bloquear o púlsalo justo antes de un impacto o proyectil para devolverlo y quebrar la postura enemiga.
        </div>
      </div>
      <div class="tutorial-tip-row">
        <span class="tutorial-tip-icon"><svg xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg></span>
        <div class="tutorial-tip-text">
          <strong>Esquiva, Carrera y Agacharse:</strong>
          ${isTouch
            ? 'Toca <strong>DASH</strong> 1 vez para esquivar o <strong>2 veces seguidas</strong> para correr; toca el <strong>centro del joystick</strong> para agacharte.'
            : 'Usa <strong>[Espacio]</strong> para esquivar, <strong>[F]</strong> para correr y <strong>[C]</strong> para agacharte.'}
          ¡Rompe ahora la roca agrietada frente a ti!
        </div>
      </div>
    `;
  } else if (stepKey === 'step_3_powers') {
    stepNum = 3;
    badge = 'TUTORIAL · PASO 3 DE 3';
    title = 'PODER DÉBIL, PODER FUERTE Y CURACIÓN';
    spotlights = isTouch
      ? ['touch-btn-skill', 'touch-btn-skill-strong', 'touch-btn-switch', 'touch-btn-heal', 'hud-relic-badge', 'btn-quick-talents']
      : ['hud-relic-badge', 'hud-container', 'btn-quick-talents'];
    bodyHtml = `
      <div class="tutorial-tip-row">
        <span class="tutorial-tip-icon"><svg xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></svg></span>
        <div class="tutorial-tip-text">
          <strong>Poder Elemental Débil / Rápido (${isTouch ? 'Botón FUEGO' : 'Clic Derecho o [K]'}):</strong>
          Lanza proyectiles o pulsos rápidos (como la Bola de Fuego) que queman las <strong>Zarzas del Puente</strong>, encienden braseros y destruyen escudos de madera.
        </div>
      </div>
      <div class="tutorial-tip-row">
        <span class="tutorial-tip-icon"><svg xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><polygon points="12 2 15 9 22 12 15 15 12 22 9 15 2 12 9 9 12 2"/></svg></span>
        <div class="tutorial-tip-text">
          <strong>Poder Elemental Fuerte (${isTouch ? 'Botón FUERTE' : 'Tecla [L]'}):</strong>
          Consume más energía para desatar una descarga pesada de alto impacto en área.
        </div>
      </div>
      <div class="tutorial-tip-row">
        <span class="tutorial-tip-icon"><svg xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 5v14"/><path d="M5 12h14"/><circle cx="12" cy="12" r="9"/></svg></span>
        <div class="tutorial-tip-text">
          <strong>Curación (${isTouch ? 'Botón CURAR' : 'Tecla [Q]'}) y Cambio de Poder (${isTouch ? 'Botón FUE o deslizar FUEGO' : '[R], [1]-[4] o Rueda'}):</strong>
          Usa energía para restaurar corazones (o crear un Escudo de Vitalidad si tienes la vida llena) y alterna poderes cuando desbloquees más núcleos.
        </div>
      </div>
      <div class="tutorial-tip-row">
        <span class="tutorial-tip-icon"><svg xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg></span>
        <div class="tutorial-tip-text">
          <strong>Árbol de Habilidades (${isTouch ? 'Botón ★ arriba a la derecha' : 'Tecla [U] o botón ★'}):</strong>
          Toca cualquier habilidad para <strong>verificar qué hace</strong> y elige libremente cuál desbloquear con tu Esencia.
        </div>
      </div>
    `;
  } else {
    return;
  }

  tutorialGuideState.active = true;
  tutorialGuideState.currentStepKey = stepKey;
  tutorialGuideState.openedAtMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (typeof document !== 'undefined' && document.body) {
    document.body.classList.add('tutorial-active');
  }
  if (tutorialScrimEl) {
    tutorialScrimEl.classList.remove('hidden');
  }
  _clearTutorialSpotlights();
  for (let i = 0; i < spotlights.length; i++) {
    const el = document.getElementById(spotlights[i]);
    if (el) {
      el.classList.add('tutorial-spotlight-active');
      tutorialGuideState.spotlightIds.push(spotlights[i]);
      if (typeof el.closest === 'function') {
        const host = el.closest('.hud-top-left-dock, .hud-top-right-dock, .touch-actions-cluster, .touch-joystick-zone');
        if (host && !host.classList.contains('tutorial-spotlight-host')) {
          host.classList.add('tutorial-spotlight-host');
          tutorialGuideState.spotlightHostEls.push(host);
        }
      }
    }
  }

  if (tutorialStepBadge) tutorialStepBadge.textContent = badge;
  if (tutorialGuideTitle) tutorialGuideTitle.textContent = title;
  if (tutorialGuideBody) {
    tutorialGuideBody.innerHTML = bodyHtml;
    tutorialGuideBody.scrollTop = 0;
  }
  if (tutorialStepDots) {
    let dotsHtml = '';
    for (let d = 1; d <= 3; d++) {
      dotsHtml += `<span class="tutorial-dot ${d === stepNum ? 'active' : ''}"></span>`;
    }
    tutorialStepDots.innerHTML = dotsHtml;
  }
  tutorialGuideOverlay.classList.remove('hidden');
  if (audioManager && typeof audioManager.playRunicResonance === 'function') {
    audioManager.playRunicResonance();
  }
  if (engine) {
    engine.pause(true);
  }
}

function _closeTutorialStep(resumeGame = true) {
  if (!tutorialGuideOverlay) return;
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (!tutorialGuideState.active && now - tutorialGuideState.lastClosedAtMs < 260) {
    return;
  }
  if (tutorialGuideState.currentStepKey) {
    tutorialGuideState.completedSteps.add(tutorialGuideState.currentStepKey);
  }
  tutorialGuideState.active = false;
  tutorialGuideState.currentStepKey = null;
  tutorialGuideState.lastClosedAtMs = now;
  if (typeof document !== 'undefined' && document.body) {
    document.body.classList.remove('tutorial-active');
  }
  if (tutorialScrimEl) {
    tutorialScrimEl.classList.add('hidden');
  }
  _clearTutorialSpotlights();
  tutorialGuideOverlay.classList.add('hidden');
  if (btnTutorialNext && typeof btnTutorialNext.blur === 'function') {
    btnTutorialNext.blur();
  }
  if (btnTutorialSkipAll && typeof btnTutorialSkipAll.blur === 'function') {
    btnTutorialSkipAll.blur();
  }
  _saveTutorialProgress();
  if (resumeGame && engine && stateManager.get('game_state') === 'STATE_PLAYING') {
    engine.resume();
  }
}

/**
 * Calcula en O(1) el objetivo prioritario del mundo actual y actualiza la brújula superior
 * estilo God of War Ragnarök (posición horizontal en %, símbolo direccional y distancia en metros).
 * @private
 * @param {number} px
 * @param {number} py
 */
let _compassObjectiveX = null;
let _compassObjectiveY = null;
let _compassObjectiveColor = '#fde047';

function _updateCompassBearing(px, py) {
  if (!currentLevelData || !player) {
    _compassObjectiveX = null;
    _compassObjectiveY = null;
    return;
  }
  let tx = null;
  let ty = null;
  let targetKind = 'story';

  const liveProps = entityManager.getByTag('prop');

  // 0. Baliza personalizada fijada por el jugador en el Mapa Regional
  if (worldMapViewState.customPin && worldMapViewState.customPin.worldKey === currentWorldKey) {
    const pin = worldMapViewState.customPin;
    if (Math.hypot(pin.x - px, pin.y - py) < 48) {
      worldMapViewState.customPin = null;
      if (audioManager && typeof audioManager.playRunicResonance === 'function') {
        audioManager.playRunicResonance();
      }
    } else {
      tx = pin.x;
      ty = pin.y;
      targetKind = 'pin';
    }
  }

  // 1. Espada del Alba si aún no se ha empuñado
  if (tx === null && !player.hasSword) {
    for (let i = 0; i < liveProps.length; i++) {
      const p = liveProps[i];
      if (p && p.propType === 'starter_sword' && !p.isConsumed) {
        tx = p.pos.x + p.width * 0.5;
        ty = p.pos.y + p.height * 0.5;
        targetKind = 'story';
        break;
      }
    }
    if (tx === null && cachedStarterSwordBp) {
      tx = (cachedStarterSwordBp.x || 0) + 24;
      ty = (cachedStarterSwordBp.y || 0) + 29;
      targetKind = 'story';
    }
  }

  // 2. Roca agrietada inicial en Mundo 1 si sigue bloqueando la cueva
  if (tx === null && currentWorldKey === 'cave_exit_intro') {
    for (let i = 0; i < liveProps.length; i++) {
      const p = liveProps[i];
      if (p && p.propType === 'cracked_rock' && !p.isDead && !p.isConsumed) {
        tx = p.pos.x + p.width * 0.5;
        ty = p.pos.y + p.height * 0.5;
        targetKind = 'story';
        break;
      }
    }
  }

  // 3. Pedestal del Núcleo Elemental del mundo actual si aún no fue despertado
  if (tx === null && !progressionManager.hasUnlockedWorldCore(currentWorldKey) && cachedRelicPedestalBp) {
    tx = (cachedRelicPedestalBp.x || 0) + 28;
    ty = (cachedRelicPedestalBp.y || 0) + 34;
    targetKind = 'core';
  }

  // 4. Mecanismos de sello o barreras activas en el mundo actual (excluye secretos opcionales de backtracking)
  if (tx === null) {
    let bestDistSq = Infinity;
    for (let i = 0; i < liveProps.length; i++) {
      const p = liveProps[i];
      if (!p || p.isDead || p.isConsumed || p.isBacktrackSecret || p.optional) continue;
      const isSealTarget =
        p.propType === 'burnable_vines' ||
        p.propType === 'kinetic_barrier' ||
        ((p.propType === 'elemental_brazier' || p.propType === 'root_totem' || p.propType === 'kinetic_pillar' || p.propType === 'ether_pylon') && !p.isActivated);
      if (isSealTarget) {
        const cx = p.pos.x + p.width * 0.5;
        const cy = p.pos.y + p.height * 0.5;
        const dSq = (cx - px) * (cx - px) + (cy - py) * (cy - py);
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          tx = cx;
          ty = cy;
          targetKind = 'core';
        }
      }
    }
    if (tx === null && Array.isArray(currentLevelData.props)) {
      for (let i = 0; i < currentLevelData.props.length; i++) {
        const bp = currentLevelData.props[i];
        if (!bp || bp.isBacktrackSecret || bp.optional) continue;
        const normType = bp.propType;
        const isBarrier = normType === 'burnable_vines' || normType === 'kinetic_barrier';
        const isSealObj =
          normType === 'elemental_brazier' ||
          normType === 'root_totem' ||
          normType === 'kinetic_pillar' ||
          normType === 'ether_pylon';
        if (!isBarrier && !isSealObj) continue;

        const mem = bp.id && chunkManager && chunkManager.entityMemory ? chunkManager.entityMemory.get(bp.id) : null;
        if (mem && (mem.isDead || mem.isConsumed || mem.isActivated)) continue;

        const linkKey = bp.linkId || bp.id;
        if (linkKey && progressionManager.resolvedLinks.has(`${currentWorldKey}:${linkKey}`)) continue;

        const cx = (bp.x || 0) + 20;
        const cy = (bp.y || 0) + 20;
        const dSq = (cx - px) * (cx - px) + (cy - py) * (cy - py);
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          tx = cx;
          ty = cy;
          targetKind = 'core';
        }
      }
    }
  }

  // 5. Guardián Regional (Jefe) si el mundo aún no fue conquistado
  if (tx === null && !progressionManager.completedWorlds.has(currentWorldKey)) {
    const enemies = entityManager.getByTag('enemy');
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e && e.isBoss && !e.isDead) {
        tx = e.pos.x + e.width * 0.5;
        ty = e.pos.y + e.height * 0.5;
        targetKind = 'boss';
        break;
      }
    }
    if (tx === null && Array.isArray(currentLevelData.entities)) {
      const bossBp = currentLevelData.entities.find((e) => e && e.type === 'enemy' && (e.bossId || String(e.archetype || '').startsWith('boss_')));
      if (bossBp) {
        tx = (bossBp.x || 0) + 22;
        ty = (bossBp.y || 0) + 22;
        targetKind = 'boss';
      }
    }
  }

  // 6. Portal hacia el siguiente mundo / Altar de la Unificación
  if (tx === null && Array.isArray(currentLevelData.props)) {
    const portal = currentLevelData.props.find(
      (p) => p && p.propType === 'world_portal' && (p.isVictoryPortal || (Array.isArray(p.sealedBy) && p.sealedBy.length > 0))
    ) || currentLevelData.props.find((p) => p && p.propType === 'world_portal');
    if (portal) {
      tx = (portal.x || 0) + 28;
      ty = (portal.y || 0) + 36;
      targetKind = 'story';
    }
  }

  if (tx === null || ty === null) {
    _compassObjectiveX = null;
    _compassObjectiveY = null;
    return;
  }

  const dx = tx - px;
  const dy = ty - py;
  const distPx = Math.hypot(dx, dy);
  const distM = Math.max(0, Math.round(distPx / 24));
  const isSouth = dy > 24;
  // Proyección horizontal suave sobre la regla cardinal completa [10% .. 90%] (O..E)
  const normHoriz = Math.max(-1, Math.min(1, dx / Math.max(80, distPx)));
  const bearingPct = Math.round(10 + ((normHoriz + 1) * 0.5) * 80);
  let dirSym = '◆';
  if (distM > 2) {
    if (Math.abs(dy) >= Math.abs(dx) * 0.85) {
      dirSym = dy < 0 ? '▲' : '▼';
    } else {
      dirSym = dx < 0 ? '◄' : '►';
    }
  }

  const accentColor = targetKind === 'pin'
    ? '#EAB308'
    : targetKind === 'core'
      ? (currentWorldMeta?.accentColor || '#fb923c')
      : targetKind === 'boss'
        ? '#fb7185'
        : '#fde047';

  _compassObjectiveX = tx;
  _compassObjectiveY = ty;
  _compassObjectiveColor = accentColor;

  stateManager.set('compass_bearing_pct', bearingPct);
  stateManager.set('compass_dir_symbol', dirSym);
  stateManager.set('compass_dist_m', distM);
  stateManager.set('compass_hemisphere', isSouth ? 'S' : 'N');
  stateManager.set('compass_accent_color', accentColor);
}
let _initialMinimapCollapsed = false;
try {
  const savedUiPrefs = JSON.parse(localStorage.getItem(UI_PREFS_STORAGE_KEY) || '{}');
  if (typeof savedUiPrefs.minimapCollapsed === 'boolean') {
    _initialMinimapCollapsed = savedUiPrefs.minimapCollapsed;
  }
} catch {
  // Ignorar errores de almacenamiento privado
}

const minimapRenderer = new MinimapRenderer(hudMinimapCanvas, hudMinimapWrap, {
  viewRadiusTiles: 20,
  refreshInterval: 0.14,
  disableClickCollapse: true
});
if (_initialMinimapCollapsed) {
  minimapRenderer.toggleCollapsed(true);
}
const _minimapMarkers = [];
const _minimapMarkerPool = [];
const _worldMapMarkers = [];
const _worldMapMarkerPool = [];

/**
 * Persiste preferencias globales de HUD (minimapa visible/plegado) entre sesiones.
 * @private
 */
function _saveUiPrefs() {
  try {
    localStorage.setItem(UI_PREFS_STORAGE_KEY, JSON.stringify({
      minimapCollapsed: Boolean(minimapRenderer.collapsed)
    }));
  } catch {
    // Ignorar errores de cuota
  }
}

/**
 * Activa un breve destello animado sobre la tarjeta de ajuste modificada para acompañar la acción.
 * @private
 */
function _pulseSettingCard(btnEl) {
  if (!btnEl || typeof btnEl.closest !== 'function') return;
  const card = btnEl.closest('.st-setting-card');
  if (!card) return;
  card.classList.remove('card-just-toggled');
  void card.offsetWidth;
  card.classList.add('card-just-toggled');
  setTimeout(() => {
    card.classList.remove('card-just-toggled');
  }, 340);
}

/**
 * Sincroniza el estado visual del interruptor animado de Minimapa en Ajustes.
 * @private
 */
const btnMinimapCollapse = document.getElementById('btn-minimap-collapse');

function syncMinimapBtnLabel() {
  const visible = !minimapRenderer.collapsed;
  if (btnToggleMinimap) {
    const txtEl = btnToggleMinimap.querySelector('.st-switch-state-text');
    if (txtEl) txtEl.textContent = visible ? 'VISIBLE' : 'PLEGADO';
    else btnToggleMinimap.textContent = visible ? 'VISIBLE' : 'PLEGADO';
    btnToggleMinimap.classList.toggle('is-on', visible);
    btnToggleMinimap.classList.toggle('is-off', !visible);
    btnToggleMinimap.setAttribute('aria-checked', visible ? 'true' : 'false');
  }
  if (btnMinimapCollapse) {
    btnMinimapCollapse.setAttribute('aria-label', visible ? 'Ocultar radar' : 'Mostrar radar');
    btnMinimapCollapse.setAttribute('title', visible ? 'Ocultar radar [N]' : 'Mostrar radar [N]');
  }
}
syncMinimapBtnLabel();

if (btnMinimapCollapse) {
  addTouchClick(btnMinimapCollapse, (e) => {
    if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    minimapRenderer.toggleCollapsed();
    _saveUiPrefs();
    syncMinimapBtnLabel();
    if (audioManager && typeof audioManager.playRunicResonance === 'function') {
      audioManager.playRunicResonance();
    }
  });
}

if (hudMinimapWrap) {
  addTouchClick(hudMinimapWrap, (e) => {
    if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
    if (stateManager.get('game_state') === 'STATE_PLAYING') {
      openWorldMapModal();
    }
  });
}

/**
 * Rellena el array reciclado de marcadores para el minimapa táctico con Zero-GC.
 * @private
 */
function _fillMinimapMarkers() {
  _minimapMarkers.length = 0;
  const push = (x, y, kind, color = '') => {
    const idx = _minimapMarkers.length;
    let slot = _minimapMarkerPool[idx];
    if (!slot) {
      slot = { x: 0, y: 0, kind: '', color: '' };
      _minimapMarkerPool[idx] = slot;
    }
    slot.x = x;
    slot.y = y;
    slot.kind = kind;
    slot.color = color;
    _minimapMarkers.push(slot);
  };

  if (_compassObjectiveX !== null && _compassObjectiveY !== null) {
    push(_compassObjectiveX, _compassObjectiveY, 'objective', _compassObjectiveColor);
  }

  const props = entityManager.getByTag('prop');
  for (let i = 0; i < props.length; i++) {
    const p = props[i];
    if (!p || p.isDead) continue;
    if (p.propType === 'world_portal') push(p.pos.x + p.width * 0.5, p.pos.y + p.height * 0.5, 'portal');
    else if (p.propType === 'watchtower') push(p.pos.x + p.width * 0.5, p.pos.y + p.height * 0.5, p.isActivated ? 'watchtower_active' : 'watchtower');
    else if (p.propType === 'sanctuary_altar') push(p.pos.x + p.width * 0.5, p.pos.y + p.height * 0.5, 'altar');
    else if (p.propType === 'relic_pedestal' && !p.isConsumed) push(p.pos.x + p.width * 0.5, p.pos.y + p.height * 0.5, 'rel_sanctuary');
  }
  const npcs = entityManager.getByTag('npc');
  for (let i = 0; i < npcs.length; i++) {
    const n = npcs[i];
    if (!n || n.isDead) continue;
    push(n.pos.x + n.width * 0.5, n.pos.y + n.height * 0.5, 'npc');
  }
  const mobs = entityManager.getByTag('enemy');
  for (let i = 0; i < mobs.length; i++) {
    const e = mobs[i];
    if (!e || e.isDead || e.active === false) continue;
    const kind = e.isBoss
      ? 'boss'
      : (e.aiState === 'CHASE' || e.aiState === 'ATTACK' || e.aiState === 'TELEGRAPH')
        ? 'alerted'
        : 'enemy';
    push(e.pos.x + e.width * 0.5, e.pos.y + e.height * 0.5, kind);
  }
}

const renderer = new Renderer(mainCanvas);
const vfxRenderer = new VFXRenderer();
const lightManager = new LightManager(lightCanvas, false);
const uiManager = new UIManager();
const cinematicManager = new CinematicManager(stateManager);
const camera = new Camera(mainCanvas.width, mainCanvas.height);
const foliageSystem = new FoliageSystem(entityManager);
const perfOverlay = new PerfOverlay();
const chunkManager = new ChunkManager({
  entityManager,
  foliageSystem,
  resourceManager,
  chunkSize: 256
});
chunkManager.setProgressionManager(progressionManager);
let engine = null;

// 2. Estado Lazy del Mundo (cero análisis JSON hasta pulsar Jugar)
let currentWorldKey = 'cave_exit_intro';
let currentWorldMeta = WORLDS_CATALOG[currentWorldKey];
let currentLevelData = null;
let _pendingInitialLoad = null;
let _isTransitioningWorld = false;
let _isInteriorFading = false;
let _interiorFadeSafetyTimer = null;
let _isCurrentWorldInterior = false;
let worldInitialized = false;
let assetsInitialized = false;
let levelInfo = null;
let tilemap = null;
let player = null;
let cachedStarterSwordBp = null;
let cachedRelicPedestalBp = null;

/**
 * Indexa las referencias rápidas de objetivos únicos del nivel activo para evitar `.find()` por frame.
 * @param {Object|null} levelData
 */
function _refreshCachedLevelWaypoints(levelData) {
  cachedStarterSwordBp = null;
  cachedRelicPedestalBp = null;
  const props = levelData && Array.isArray(levelData.props) ? levelData.props : null;
  if (!props) return;
  for (let i = 0; i < props.length; i++) {
    const p = props[i];
    if (!p) continue;
    if (!cachedStarterSwordBp && p.propType === 'starter_sword') cachedStarterSwordBp = p;
    else if (!cachedRelicPedestalBp && p.propType === 'relic_pedestal') cachedRelicPedestalBp = p;
    if (cachedStarterSwordBp && cachedRelicPedestalBp) break;
  }
}

/** Fuente luminosa dinámica adherida al portador de la Reliquia */
const playerLight = {
  id: 'player_aura',
  x: 0,
  y: 0,
  radius: 175,
  color: '#38bdf8',
  intensity: 0.72,
  flickerSpeed: 1.8
};

/** Referencia viva a la entrada clonada dentro de `lightManager.lights` */
let _activePlayerLightRef = null;

/**
 * Sincroniza la entrada viva de `playerLight` dentro de `lightManager` sin crear
 * copias huérfanas (evita luces congeladas al cambiar de cuarto o encender la antorcha).
 */
function _syncPlayerLightRef() {
  if (!_activePlayerLightRef) return;
  const changed =
    _activePlayerLightRef.disabled !== Boolean(playerLight.disabled) ||
    _activePlayerLightRef.color !== playerLight.color ||
    _activePlayerLightRef.radius !== playerLight.radius ||
    _activePlayerLightRef.intensity !== playerLight.intensity;
  _activePlayerLightRef.x = playerLight.x;
  _activePlayerLightRef.y = playerLight.y;
  _activePlayerLightRef.radius = playerLight.radius;
  _activePlayerLightRef.color = playerLight.color;
  _activePlayerLightRef.intensity = playerLight.intensity;
  _activePlayerLightRef.flickerSpeed = playerLight.flickerSpeed;
  _activePlayerLightRef.disabled = Boolean(playerLight.disabled);
  if (changed && lightManager) {
    lightManager._dirty = true;
  }
}

const POWER_LIGHT_COLORS = {
  Fuego: '#fb923c',
  Plantas: '#4ade80',
  Raíces: '#4ade80',
  Embestida: '#38bdf8',
  Kinetic: '#38bdf8',
  Éter: '#c084fc',
  Eter: '#c084fc'
};

/** Caches Zero-GC compartidos por cámara e iluminación */
const _playerCenterCache = { x: 0, y: 0 };
const _combatFocusCache = { x: 0, y: 0 };

/**
 * Configura la atmósfera del bioma actual y registra sus focos de luz sin pérdidas.
 * @param {Object} levelData
 * @param {string} biomeKey
 */
/**
 * Determina en Zero-GC si `playerLight` debe estar encendida (solo antorcha, cuevas/interiores oscuros o noche/eclipse exterior).
 * @param {Object|null} levelData
 * @param {boolean} isInterior
 * @param {Object|null} phaseInfo
 * @returns {boolean}
 */
function _shouldEnablePlayerLight(levelData, isInterior, phaseInfo) {
  if (!player) return false;
  if (player.torchLit) return true;
  if (CelSpriteAtlas.isDarkCave) return true;
  if (levelData && levelData.requiresTorch) return true;
  if (isInterior) return false;
  return Boolean(phaseInfo && (phaseInfo.isNight || phaseInfo.isEclipse));
}

function syncWorldLights(levelData, biomeKey) {
  lightManager.clearLights();
  const profileId = levelData.atmosphereProfileId || levelData.biome || biomeKey;
  const isInt = Boolean(levelData.isInterior || String(levelData.spaceType || '') === 'interior' || String(levelData.spaceType || '') === 'cave');
  lightManager.setInterior(isInt);
  lightManager.setBiomeAtmosphere(levelData.biome || biomeKey, levelData.ambientColor || null);
  lightManager.applyAtmosphereProfile(profileId, levelData.ambientColor || null);
  if (typeof lightManager.setRooms === 'function') {
    lightManager.setRooms(levelData.rooms || [], levelData.tileSize || 32);
    if (player && player.pos && typeof lightManager.setActiveRoomAt === 'function') {
      lightManager.setActiveRoomAt(player.pos.x + player.width * 0.5, player.pos.y + player.height * 0.5);
    }
  }
  if (Array.isArray(levelData.windowShafts) && levelData.windowShafts.length > 0) {
    lightManager.setWindowShafts(levelData.windowShafts);
  }
  // Luz del jugador estrictamente en lugares oscuros (antorcha, cuevas, requiresTorch o noche/eclipse exterior)
  playerLight.disabled = !_shouldEnablePlayerLight(levelData, isInt, worldClock ? worldClock.getPhaseInfo() : null);
  _activePlayerLightRef = lightManager.addLight(playerLight) || null;

  if (Array.isArray(levelData.lights) && levelData.lights.length > 0) {
    for (let i = 0; i < levelData.lights.length; i++) {
      lightManager.addLight(levelData.lights[i]);
    }
  } else if (biomeKey === 'cave_exit_intro') {
    lightManager.addLight({ x: 185, y: 120, radius: 195, color: '#38bdf8', intensity: 0.78, flickerSpeed: 1.7 });
    lightManager.addLight({ x: 452, y: 816, radius: 175, color: '#fb923c', intensity: 0.76, flickerSpeed: 2.3 });
    lightManager.addLight({ x: 1340, y: 830, radius: 245, color: '#facc15', intensity: 0.74, flickerSpeed: 1.9 });
  }
  if (typeof camera.setClampMode === 'function') {
    camera.setClampMode(levelData.cameraClampMode || 'clamped_scroll');
  }
  if (typeof audioManager.setSpaceAcoustics === 'function') {
    audioManager.setSpaceAcoustics(levelData.acousticsPreset || (isInt ? 'wood_cabin' : 'exterior_open'));
  }
  applyKarmaPropRules(levelData);
}

/**
 * Evalúa reglas `karmaPropRules` declaradas en `LevelSchema` v3 para mostrar/ocultar
 * props/NPCs o atenuar luces según el Karma Invisible sin duplicar mapas.
 * @param {Object} [levelData=currentLevelData]
 */
function applyKarmaPropRules(levelData = currentLevelData) {
  const rules = Array.isArray(levelData?.karmaPropRules) ? levelData.karmaPropRules : [];
  if (rules.length === 0) return;
  const karma = progressionManager?.karmaLevel || 0;
  for (let i = 0; i < rules.length; i++) {
    const r = rules[i];
    if (!r || !r.propId) continue;
    const minOk = r.minKarma === undefined || karma >= r.minKarma;
    const maxOk = r.maxKarma === undefined || karma <= r.maxKarma;
    const matched = minOk && maxOk;

    if (r.action === 'dim_light') {
      const l = lightManager.lights.find((item) => item.id === r.propId);
      if (l) {
        l.intensity = matched ? (l._baseIntensity * (r.intensityMult ?? 0.5)) : l._baseIntensity;
        lightManager._dirty = true;
      }
    } else if (r.action === 'show' || r.action === 'hide') {
      const shouldShow = r.action === 'show' ? matched : !matched;
      const allEnts = entityManager.entities || [];
      for (let ei = 0; ei < allEnts.length; ei++) {
        const ent = allEnts[ei];
        if (ent && (ent.propId === r.propId || ent.id === r.propId)) {
          ent.active = shouldShow;
        }
      }
    }
  }
}

/**
 * Carga las texturas Flyweight compartidas una sola vez cuando arranca el juego.
 * @returns {Promise<void>}
 */
function ensureSharedWorldAssets() {
  if (assetsInitialized) return Promise.resolve();
  assetsInitialized = true;
  return resourceManager.loadBatch(assetsManifest).then(() => {
    chunkManager.syncFlyweightSprites();
  });
}

/** Buffers Zero-GC compartidos por colisiones de proyectiles y sigilo */
const _projQueryBuf = [];
const _noiseQueryBuf = [];

stealthSystem.setNoiseQueryFn((minX, minY, maxX, maxY) => (
  (typeof entityManager.queryNearby === 'function' && entityManager.entities.length >= 48)
    ? entityManager.queryNearby(minX, minY, maxX, maxY, _noiseQueryBuf)
    : entityManager.getByTag('enemy')
));

/**
 * Estima la intensidad lumínica en `(px, py)` reciclando las luces ya cargadas en `lightManager`.
 * Evita acoplar StealthSystem con LightManager.
 * @returns {number} Escalar normalizado `[0.42..1.0]`
 */
function samplePlayerLightFactor(px, py) {
  let lightSum = 0.44;
  const lights = lightManager.lights;
  for (let i = 0; i < lights.length; i++) {
    const l = lights[i];
    if (!l || l === playerLight) continue;
    const r = l._currentRadius || l.radius || 140;
    const dx = px - l.x;
    const dy = py - l.y;
    const dSq = dx * dx + dy * dy;
    if (dSq >= r * r) continue;
    const falloff = 1 - Math.sqrt(dSq) / Math.max(1, r);
    lightSum += falloff * (l.intensity ?? 0.75) * 0.75;
    if (lightSum >= 1.0) return 1.0;
  }
  return Math.min(1.0, lightSum);
}

/**
 * Configura de forma unificada iluminación y zonas de sigilo al entrar o cambiar de escenario.
 */
function _configureActiveWorldSystems(levelData, worldMeta) {
  const hasStealthZones = Array.isArray(levelData.stealthZones) && levelData.stealthZones.length > 0;
  stealthSystem.setZones(levelData.stealthZones || [], Boolean(levelData.enableStealth || hasStealthZones), stateManager, player);
  inputManager.setStealthEnabled(stealthSystem.enabled);
  syncWorldLights(levelData, worldMeta.biome);
}

/**
 * Descarga bajo demanda el JSON del escenario inicial solo al arrancar la partida.
 * @returns {Promise<Object|null>}
 */
async function ensureInitialWorldData() {
  if (currentLevelData) return currentLevelData;
  if (currentWorldKey === 'cave_exit_intro' && initialCaveLevelData) {
    currentLevelData = initialCaveLevelData;
    _refreshCachedLevelWaypoints(initialCaveLevelData);
    return currentLevelData;
  }
  if (!_pendingInitialLoad) {
    _pendingInitialLoad = loadWorldData(currentWorldKey, true)
      .then((data) => {
        currentLevelData = data;
        _refreshCachedLevelWaypoints(data);
        return data;
      })
      .catch((err) => {
        _pendingInitialLoad = null;
        throw err;
      });
  }
  return _pendingInitialLoad;
}

/**
 * Inicializa el mundo, chunks iniciales, tilemap y jugador de forma perezosa
 * únicamente cuando el usuario inicia partida (cero pre-carga innecesaria en pantalla de título).
 */
function ensureWorldInitialized() {
  if (worldInitialized || !currentLevelData) return;
  worldInitialized = true;

  const initialMapCfg = currentLevelData.map || currentLevelData;
  tilemap = new Tilemap(
    initialMapCfg.cols || 84,
    initialMapCfg.rows || 80,
    initialMapCfg.tileSize || 32,
    currentLevelData.layoutPreset || currentWorldKey
  );
  // Usar reconfigureFromLevel para inicializar siempre `elevationGrid` y `elevationZones` 2.5D en el arranque
  tilemap.reconfigureFromLevel(currentLevelData, resourceManager);
  physicsSystem.setTilemap(tilemap);

  const spawnRef = currentLevelData.playerSpawn || { x: 224, y: 218 };
  player = new Player(spawnRef.x, spawnRef.y);

  // Encuadrar cámara antes de cargar chunks iniciales para activar únicamente el sector visible
  camera.setRoomBounds({ x: 0, y: 0, width: tilemap.width, height: tilemap.height });
  camera.snapTo({ x: player.pos.x + player.width / 2, y: player.pos.y + player.height / 2 });

  chunkManager.setCurrentWorldId(currentWorldKey);
  levelInfo = LevelLoader.loadLevel(currentLevelData, {
    entityManager,
    foliageSystem,
    camera,
    physicsSystem,
    chunkManager,
    tilemap
  });

  if (levelInfo.arenaCenter) {
    waveManager.setArenaCenter(levelInfo.arenaCenter.x, levelInfo.arenaCenter.y);
  }

  if (levelInfo.startDormant) {
    const hasCampaignProgress =
      progressionManager.completedWorlds.size > 0 ||
      progressionManager.visitedWorlds.size > 1 ||
      progressionManager.resolvedLinks.size > 0 ||
      progressionManager.unlockedElements.size > 1;

    if (!hasCampaignProgress) {
      // Al iniciar una partida inicial en la boca de la cueva (sin progreso de campaña posterior),
      // garantizar que Santi comience siempre sin la Espada del Alba ni Fuego hasta obtenerlos en el mundo.
      progressionManager.hasSword = false;
      progressionManager.unlockedElements.clear();
      progressionManager.seenWorldReveals.delete('cave_exit_intro');
      player.configureDormantStart();
      _resetTutorialProgress();
    } else {
      progressionManager._healPrerequisiteCores(true);
    }
  }
  progressionManager.syncPlayerFromCampaign(player, stateManager, {
    isPlaytest: false,
    startDormant: levelInfo.startDormant
  });
  inputManager.currentPower = (player.unlockedElements.size > 0 && player.currentAbility)
    ? progressionManager.toDisplayElement(player.currentAbility)
    : 'Dormido';

  minimapRenderer.setMapData(
    tilemap.grid,
    tilemap.cols,
    tilemap.rows,
    tilemap.tileSize,
    tilemap.getActivePalette(),
    worldMemoryStore.restoreMinimapMask(currentWorldKey),
    tilemap.elevationGrid
  );
  minimapRenderer.revealAroundWorldPos(
    player.pos.x + player.width * 0.5,
    player.pos.y + player.height * 0.5,
    7
  );

  const initialMaxHp = 3 + skillTreeManager.getSkillRank('max_health_up');
  player.max_health = initialMaxHp;
  player.health = initialMaxHp;

  playerLight.x = player.pos.x + player.width / 2;
  playerLight.y = player.pos.y + player.height / 2;

  entityManager.addEntity(player);
  stateManager.set('player', player);
  stateManager.set('player_health', player.health);
  stateManager.set('player_max_health', player.max_health);
  stateManager.set('player_energy', player.energy);
  stateManager.set('player_posture', 100);
  stateManager.set('player_stamina', player.stamina || 100);
  stateManager.set('player_max_stamina', player.max_stamina || 100);
  stateManager.set('player_stamina_exhausted', false);
  stateManager.set('threat_level', 'calm');
  stateManager.set('intro_stage', 0);
  stateManager.set('current_world', currentWorldKey);
  _configureActiveWorldSystems(currentLevelData, currentWorldMeta);
  stateManager.set(
    'level_objective',
    levelInfo.initialObjective || 'Sal de la cueva de cristales y rompe el derrumbe con tu espada'
  );

  // Cargar sprites Flyweight compartidos (árboles, casas, arbustos) y sincronizar con los chunks montados
  CelSpriteAtlas.isDarkCave = false;
  player.torchLit = false;
  caveAtmosphereSystem.configure(false, currentWorldMeta.biome, currentLevelData, tilemap);
  envAtmosphereSystem.configure(currentLevelData.atmosphereProfileId || currentWorldMeta.biome, currentLevelData, tilemap, lightManager);
  _enqueuePixelArtWarmSprites();
  ensureSharedWorldAssets();
  chunkManager.update(camera.getVisibleWorldBounds(64), 0, true);
  CelSpriteAtlas.drainWarmQueue(14, 18);
  camera.snapTo({ x: player.pos.x + player.width / 2, y: player.pos.y + player.height / 2 });
}

/**
 * Viaja de forma asíncrona y persistente entre los 4 Mundos del Atlas de la Reliquia:
 * guarda deltas compactos + Niebla de Guerra en `WorldMemoryStore`, libera JSON/sprites
 * del escenario previo y carga bajo demanda el nuevo JSON sin retener múltiples mundos en RAM.
 * @param {string} worldKey
 */
async function loadWorld(worldKey, options = {}) {
  const custom = getCustomWorld(worldKey);
  const interiorMeta = INTERIORS_CATALOG[worldKey] || null;
  const worldMeta = WORLDS_CATALOG[worldKey] || interiorMeta || (custom ? {
    id: worldKey,
    name: custom.name || 'Zona Personalizada',
    subtitle: custom.worldId && WORLDS_CATALOG[custom.worldId]
      ? `${WORLDS_CATALOG[custom.worldId].name} · Zona`
      : 'Zona Personalizada',
    description: custom.initialObjective || 'Zona forjada con la Reliquia.',
    biome: custom.biome || 'cave_exit_intro',
    weather: custom.weather || 'pollen',
    accentColor: WORLDS_CATALOG[custom.worldId]?.accentColor || '#38bdf8'
  } : null);

  if (!worldMeta || _isTransitioningWorld) return;
  _isTransitioningWorld = true;

  try {
    await ensureInitialWorldData();
    if (!worldInitialized) ensureWorldInitialized();

    const isPlaytestSession = _isPlaytestingLevel || worldKey === '__editor_playtest__';
    if (isPlaytestSession && btnEditorReturn) {
      btnEditorReturn.classList.remove('hidden');
    }

    const prevWorldKey = currentWorldKey;
    if (prevWorldKey && !isPlaytestSession) {
      worldMemoryStore.save(prevWorldKey, chunkManager.exportMemory());
      worldMemoryStore.saveMinimapMask(prevWorldKey, minimapRenderer.exportExploredMask());
      worldMemoryStore.persistNow();
    }

    const nextLevelData = await loadWorldData(worldKey, true);
    if (!nextLevelData) return;

    currentWorldKey = worldKey;
    currentWorldMeta = worldMeta;
    currentLevelData = nextLevelData;
    worldMapViewState.lastSubRegionId = null;
    worldClock.setWorld(worldKey);
    _refreshCachedLevelWaypoints(nextLevelData);

    combatManager.clearAllCombatState();
    projectileSystem.clear();
    essenceOrbSystem.flushAndClear(isPlaytestSession ? null : skillTreeManager);
    chunkManager.clearAll();
    chunkManager.setCurrentWorldId(worldKey);
    foliageSystem.clear();
    entityManager.clearExceptPlayer(player);
    CelSpriteAtlas.clear();
    introSequenceState.active = false;
    worldPowerRevealState.active = false;
    worldPowerRevealState.orb = null;
    vfxRenderer.setIntroOrbs([]);
    camera.cinematicTarget = null;
    cinematicDirector.reset({ engine, camera, player });
    if (prevWorldKey && prevWorldKey !== worldKey) {
      releaseWorldData(prevWorldKey);
    }

    const savedMem = isPlaytestSession ? null : worldMemoryStore.restore(worldKey);
    if (savedMem) {
      chunkManager.importMemory(savedMem);
    }

    tilemap.reconfigureFromLevel(currentLevelData, resourceManager);

    levelInfo = LevelLoader.loadLevel(currentLevelData, {
      entityManager,
      foliageSystem,
      camera,
      physicsSystem,
      chunkManager,
      tilemap
    });

    stateManager.set('current_world', currentWorldKey);
    waveManager.resetForWorld(levelInfo.arenaCenter || null, currentWorldKey);

    // Resolver punto de aparición específico por spawnId (transiciones entre zonas)
    let targetSpawn = levelInfo.playerSpawn;
    if (options && options.spawnId && Array.isArray(levelInfo.spawnPoints)) {
      const matchedSpawn = levelInfo.spawnPoints.find(sp => sp.id === options.spawnId);
      if (matchedSpawn) {
        targetSpawn = { x: matchedSpawn.x, y: matchedSpawn.y };
      }
    }

    if (options.overrideSpawn && typeof options.overrideSpawn.x === 'number' && typeof options.overrideSpawn.y === 'number') {
      targetSpawn = { x: options.overrideSpawn.x, y: options.overrideSpawn.y };
    }
    player.pos.set(targetSpawn.x, targetSpawn.y);
    player.spawnX = targetSpawn.x;
    player.spawnY = targetSpawn.y;
    player.velocity.set(0, 0);

    const isInteriorSession = Boolean(interiorMeta || nextLevelData.isInterior);
    const isCaveSession = isInteriorSession && (worldKey.startsWith('cave_') || String(worldMeta.biome || '').startsWith('cave_'));
    _isCurrentWorldInterior = isInteriorSession;
    stateManager.set('is_interior', isInteriorSession);
    CelSpriteAtlas.isDarkCave = isCaveSession;
    // En cuevas subterráneas o sótanos oscuros (`requiresTorch`) Santi enciende su antorcha automáticamente
    player.torchLit = Boolean(isCaveSession || nextLevelData.requiresTorch);
    caveAtmosphereSystem.configure(isCaveSession, worldMeta.biome, nextLevelData, tilemap);
    envAtmosphereSystem.configure(nextLevelData.atmosphereProfileId || worldMeta.biome, nextLevelData, tilemap, lightManager);
    const isFirstWorldVisit = !isPlaytestSession && !isInteriorSession && !progressionManager.hasSeenWorldReveal(worldKey);
    if (!isPlaytestSession && !isInteriorSession) {
      progressionManager.markWorldVisited(worldKey, stateManager);
    }
    progressionManager.syncPlayerFromCampaign(player, stateManager, {
      isPlaytest: isPlaytestSession,
      startDormant: levelInfo.startDormant
    });
    if (player.unlockedElements.size > 0 && player.currentAbility) {
      const displayPow = progressionManager.toDisplayElement(player.currentAbility);
      inputManager.currentPower = displayPow;
      uiManager.updateHUD(stateManager, displayPow);
      uiManager.updateVirtualGamepad(inputManager, displayPow, stateManager);
    }
    inputManager.resetTouchSprint();

    minimapRenderer.setMapData(
      tilemap.grid,
      tilemap.cols,
      tilemap.rows,
      tilemap.tileSize,
      tilemap.getActivePalette(),
      isPlaytestSession ? null : worldMemoryStore.restoreMinimapMask(worldKey),
      tilemap.elevationGrid
    );
    minimapRenderer.revealAroundWorldPos(
      player.pos.x + player.width * 0.5,
      player.pos.y + player.height * 0.5,
      7
    );

    _playerCenterCache.x = Math.round(player.pos.x) + player.width * 0.5;
    _playerCenterCache.y = Math.round(player.pos.y) + player.height * 0.5;
    playerLight.x = _playerCenterCache.x;
    playerLight.y = _playerCenterCache.y;
    _syncPlayerLightRef();

    _configureActiveWorldSystems(currentLevelData, worldMeta);
    audioManager.setBiomeAmbience(worldMeta.biome);

    stateManager.set('current_world', currentWorldKey);
    stateManager.set(
      'level_objective',
      levelInfo.initialObjective || currentLevelData.worldTitle || worldMeta.description
    );
    stateManager.set('active_dialogue', {
      speaker: (worldMeta.subtitle || worldMeta.name || 'ZONA').toUpperCase(),
      text: `Has cruzado el umbral hacia ${worldMeta.name}. ${worldMeta.description || ''}`.trim(),
      timer: 4.5
    });

    camera.snapTo(_playerCenterCache);
    _enqueuePixelArtWarmSprites();
    chunkManager.update(camera.getVisibleWorldBounds(64), 0, true);
    chunkManager.syncFlyweightSprites();
    CelSpriteAtlas.drainWarmQueue(14, 18);

    // Verificación post-carga contra losetas de agua/muros o props montados para garantizar terreno firme
    if (physicsSystem && typeof physicsSystem.moveWithCollisions === 'function') {
      const safeSpawn = physicsSystem.moveWithCollisions(player, player.pos.x, player.pos.y);
      player.pos.set(safeSpawn.x, safeSpawn.y);
      player.spawnX = safeSpawn.x;
      player.spawnY = safeSpawn.y;
      _playerCenterCache.x = Math.round(player.pos.x) + player.width * 0.5;
      _playerCenterCache.y = Math.round(player.pos.y) + player.height * 0.5;
      playerLight.x = _playerCenterCache.x;
      playerLight.y = _playerCenterCache.y;
      _syncPlayerLightRef();
      camera.snapTo(_playerCenterCache);
    }

    // Guía inicial de ubicación del Núcleo Elemental (solo la 1ra vez que se entra al mundo)
    if (isFirstWorldVisit && worldKey !== 'cave_exit_intro' && !progressionManager.hasUnlockedWorldCore(worldKey)) {
      const pedestalProp = Array.isArray(currentLevelData.props)
        ? currentLevelData.props.find((p) => p && p.propType === 'relic_pedestal')
        : null;
      if (pedestalProp) {
        progressionManager.markWorldRevealSeen(worldKey);
        if (options && options.animated) {
          teleportState.pendingReveal = { worldKey, pedestalProp, worldMeta };
        } else {
          startWorldPowerRevealSequence(worldKey, pedestalProp, worldMeta);
        }
      }
    }
  } finally {
    _isTransitioningWorld = false;
  }
}

/** Estado de la transición animada de teletransporte por portal */
const teleportState = {
  active: false,
  phase: null, // 'out' | 'loading' | 'in'
  timer: 0,
  durationOut: 0.48,
  durationIn: 0.48,
  targetWorld: null,
  options: null,
  color: '#38bdf8',
  pendingReveal: null
};

/**
 * Ejecuta un viaje entre mundos con animación completa de salida, vórtice del Atlas y llegada.
 * @param {string} targetWorld
 * @param {Object} [opts={}]
 */
function startTeleportTransition(targetWorld, opts = {}) {
  const custom = getCustomWorld(targetWorld);
  const destMeta = WORLDS_CATALOG[targetWorld] || INTERIORS_CATALOG[targetWorld] || custom;
  if (!destMeta || _isTransitioningWorld || teleportState.active) return;

  if (!opts.animated || !worldInitialized || !player) {
    void loadWorld(targetWorld, opts);
    return;
  }

  const color = opts.portalColor || destMeta.accentColor || '#38bdf8';
  teleportState.active = true;
  teleportState.phase = 'out';
  teleportState.timer = 0;
  teleportState.targetWorld = targetWorld;
  teleportState.options = opts;
  teleportState.color = color;
  teleportState.pendingReveal = null;

  player.teleportState = 'out';
  player.teleportProgress = 0;
  player.teleportColor = color;
  player.velocity.set(0, 0);
  inputManager.resetTouchSprint();

  const px = opts.portalX ?? (player.pos.x + player.width * 0.5);
  const py = opts.portalY ?? (player.pos.y + player.height * 0.5);
  if (typeof vfxRenderer.spawnCoreAwakening === 'function') {
    vfxRenderer.spawnCoreAwakening(px, py, color);
  }
  if (audioManager) {
    if (typeof audioManager.playCoreAwakening === 'function') audioManager.playCoreAwakening(destMeta.coreElement || 'Éter');
    else if (typeof audioManager.playRunicResonance === 'function') audioManager.playRunicResonance();
  }
  camera.addTrauma(0.28);

  if (worldTeleportOverlay) {
    worldTeleportOverlay.style.setProperty('--teleport-accent', color);
    if (teleportDestTitle) {
      teleportDestTitle.textContent = (opts.worldLabel || destMeta.name || 'NUEVO BIOMA').toUpperCase();
    }
    worldTeleportOverlay.classList.remove('hidden');
    requestAnimationFrame(() => {
      if (worldTeleportOverlay) worldTeleportOverlay.classList.add('active');
    });
  }
}

/**
 * Avanza por fotograma la animación de teletransporte entre mundos.
 * @param {number} dt
 */
function updateTeleportTransition(dt) {
  if (!teleportState.active || !player) return;

  if (teleportState.phase === 'out') {
    teleportState.timer += dt;
    player.teleportProgress = Math.min(1, teleportState.timer / teleportState.durationOut);
    if (teleportState.timer >= teleportState.durationOut) {
      teleportState.phase = 'loading';
      const target = teleportState.targetWorld;
      const opts = teleportState.options || {};
      void loadWorld(target, opts).then(() => {
        if (!teleportState.active) return;
        teleportState.phase = 'in';
        teleportState.timer = 0;
        player.teleportState = 'in';
        player.teleportProgress = 0;
        player.teleportColor = teleportState.color;
        if (typeof vfxRenderer.spawnCoreAwakening === 'function') {
          vfxRenderer.spawnCoreAwakening(
            player.pos.x + player.width * 0.5,
            player.pos.y + player.height * 0.5,
            teleportState.color
          );
        }
        if (worldTeleportOverlay) {
          worldTeleportOverlay.classList.remove('active');
        }
      }).catch((err) => {
        console.error('[TeleportTransition] Error al cargar mundo destino:', err);
        teleportState.active = false;
        teleportState.phase = 'idle';
        if (player) {
          player.teleportState = null;
          player.teleportProgress = 0;
        }
        if (worldTeleportOverlay) {
          worldTeleportOverlay.classList.remove('active');
          worldTeleportOverlay.classList.add('hidden');
        }
      });
    }
    return;
  }

  if (teleportState.phase === 'in') {
    teleportState.timer += dt;
    player.teleportProgress = Math.min(1, teleportState.timer / teleportState.durationIn);
    if (teleportState.timer >= teleportState.durationIn) {
      teleportState.active = false;
      teleportState.phase = null;
      player.teleportState = null;
      player.teleportProgress = 0;
      if (worldTeleportOverlay) {
        worldTeleportOverlay.classList.add('hidden');
      }
      if (teleportState.pendingReveal) {
        const rev = teleportState.pendingReveal;
        teleportState.pendingReveal = null;
        startWorldPowerRevealSequence(rev.worldKey, rev.pedestalProp, rev.worldMeta);
      }
    }
  }
}

stateManager.set('load_world_hook', (targetWorld, opts = {}) => {
  startTeleportTransition(targetWorld, opts);
});

// 4. Redimensionado Full-Screen Responsivo Optimizado (Pixel-Art nativo y Compositor Único)
function resizeCanvases() {
  const width = window.innerWidth;
  const height = window.innerHeight;

  camera.setViewportSize(width, height, 1);
  const canvasSize = camera.getOptimalCanvasSize();

  mainCanvas.width = canvasSize.width;
  mainCanvas.height = canvasSize.height;

  // Lienzo auxiliar de iluminación en resolución lógica entera (máx. 640x360) para nitidez pixel-art 1:1
  lightCanvas.width = Math.max(240, Math.min(640, camera.logicalWidth || 480));
  lightCanvas.height = Math.max(135, Math.min(360, camera.logicalHeight || 270));

  renderer.resize();
  lightManager.resize();
  if (typeof engine !== 'undefined' && engine && engine.isPaused && stateManager.get('game_state') === 'STATE_PAUSED') {
    engine.renderOnce();
  }
  if (typeof isWorldMapOpen === 'function' && isWorldMapOpen()) {
    _clampWorldMapPan();
    renderWorldMapModal();
  }
}
window.addEventListener('resize', resizeCanvases);
window.addEventListener('orientationchange', resizeCanvases);
resizeCanvases();

/**
 * Restaura inmediatamente la transparencia de `#interior-fade-veil` y cancela cualquier temporizador de seguridad.
 */
function _clearInteriorFadeVeil() {
  if (_interiorFadeSafetyTimer) {
    clearTimeout(_interiorFadeSafetyTimer);
    _interiorFadeSafetyTimer = null;
  }
  if (interiorFadeVeil) {
    interiorFadeVeil.classList.remove('is-fading');
  }
}

/**
 * Transición suave con fundido a prueba de fallos para entrar a una cabaña, taller o cueva subterránea.
 * Garantiza en `finally` que `#interior-fade-veil` jamás quede atascado en pantalla negra.
 * @param {string} interiorId
 * @param {{x: number, y: number}|null} [returnPos=null]
 */
async function enterInterior(interiorId, returnPos = null, spawnId = null) {
  if (!interiorId || _isTransitioningWorld || _isInteriorFading || !INTERIORS_CATALOG[interiorId]) return;
  _isInteriorFading = true;
  let pushedReturn = false;
  if (player && currentWorldKey && !INTERIORS_CATALOG[currentWorldKey]) {
    exteriorReturnStack.push({
      worldKey: currentWorldKey,
      x: returnPos?.x ?? player.pos.x,
      y: returnPos?.y ?? player.pos.y,
      facing: player.facing || 'down'
    });
    pushedReturn = true;
  }
  if (interiorFadeVeil) interiorFadeVeil.classList.add('is-fading');
  if (_interiorFadeSafetyTimer) clearTimeout(_interiorFadeSafetyTimer);
  _interiorFadeSafetyTimer = setTimeout(_clearInteriorFadeVeil, 2400);
  if (audioManager && typeof audioManager.playPageTurn === 'function') audioManager.playPageTurn();
  try {
    await new Promise((r) => setTimeout(r, 200));
    await loadWorld(interiorId, { skipIntro: true, spawnId: spawnId || undefined });
    if (currentWorldKey !== interiorId && pushedReturn) {
      exteriorReturnStack.pop();
    } else if (uiManager && typeof uiManager.showSubRegionBanner === 'function') {
      const meta = INTERIORS_CATALOG[interiorId];
      uiManager.showSubRegionBanner(meta.name, meta.subtitle || 'INTERIOR');
      // Desbloquear capítulo de historia paralela al descubrir cabañas y mazmorras
      const chapterByInterior = {
        interior_tarak_cabin: 'parallel_ch1_threshold',
        cave_ember_grotto: 'parallel_ch2_embers',
        cave_mycelium_hollow: 'parallel_ch3_spores',
        cave_basalt_vault: 'parallel_ch4_caldera',
        cave_astral_sanctum: 'parallel_ch5_zenith'
      };
      const chId = chapterByInterior[interiorId];
      if (chId && journalSystem && typeof journalSystem.unlockParallelChapter === 'function') {
        journalSystem.unlockParallelChapter(chId, false);
      }
    }
    if (engine && typeof engine.renderOnce === 'function' && engine.isPaused) {
      engine.renderOnce();
    }
  } catch (err) {
    console.error('[enterInterior] Error al cargar interior:', err);
    if (pushedReturn) exteriorReturnStack.pop();
  } finally {
    _isInteriorFading = false;
    setTimeout(_clearInteriorFadeVeil, 60);
  }
}

/**
 * Sale de la cabaña/cueva actual restaurando la posición exacta frente a la puerta exterior.
 * Garantiza en `finally` que `#interior-fade-veil` jamás quede atascado en pantalla negra.
 */
async function exitInterior() {
  if (_isTransitioningWorld || _isInteriorFading) return;
  _isInteriorFading = true;
  const ret = exteriorReturnStack.pop();
  const targetKey = ret?.worldKey || 'cave_exit_intro';
  const overrideSpawn = ret ? { x: ret.x, y: ret.y } : null;
  if (interiorFadeVeil) interiorFadeVeil.classList.add('is-fading');
  if (_interiorFadeSafetyTimer) clearTimeout(_interiorFadeSafetyTimer);
  _interiorFadeSafetyTimer = setTimeout(_clearInteriorFadeVeil, 2400);
  if (audioManager && typeof audioManager.playPageTurn === 'function') audioManager.playPageTurn();
  try {
    await new Promise((r) => setTimeout(r, 200));
    await loadWorld(targetKey, { skipIntro: true, overrideSpawn });
    if (player && ret?.facing) player.facing = ret.facing;
    if (engine && typeof engine.renderOnce === 'function' && engine.isPaused) {
      engine.renderOnce();
    }
  } catch (err) {
    console.error('[exitInterior] Error al regresar al exterior:', err);
  } finally {
    _isInteriorFading = false;
    setTimeout(_clearInteriorFadeVeil, 60);
  }
}

/**
 * Hilo Guía de la Reliquia (`[G]` o botón HUD): emite una estela luminosa curva hacia
 * el objetivo activo o la baliza personalizada sin llenar la pantalla de flechas.
 */
function triggerGuidingTrail() {
  if (!player || !vfxRenderer || stateManager.get('game_state') !== 'STATE_PLAYING') return;
  const px = player.pos.x + player.width * 0.5;
  const py = player.pos.y + player.height * 0.5;
  _updateCompassBearing(px, py);
  const tx = _compassObjectiveX !== null ? _compassObjectiveX : (levelInfo?.arenaCenter?.x ?? px + 180);
  const ty = _compassObjectiveY !== null ? _compassObjectiveY : (levelInfo?.arenaCenter?.y ?? py);
  const dx = tx - px;
  const dy = ty - py;
  const dist = Math.hypot(dx, dy) || 1;
  const nx = dx / dist;
  const ny = dy / dist;

  for (let i = 1; i <= 8; i++) {
    const step = i * 24;
    const perpX = -ny * Math.sin(i * 0.8) * 10;
    const perpY = nx * Math.sin(i * 0.8) * 10;
    vfxRenderer.addParticle({
      x: px + nx * step + perpX,
      y: py + ny * step + perpY,
      vx: nx * 36,
      vy: ny * 36,
      size: i <= 2 ? 4 : 3,
      life: 1.4 + i * 0.14,
      color: i % 2 === 0 ? '#E6D3A3' : '#38BDF8'
    });
  }
  if (audioManager && typeof audioManager.playRunicResonance === 'function') {
    audioManager.playRunicResonance();
  }
  if (uiManager && typeof uiManager.pushRewardFeed === 'function') {
    const meters = Math.max(1, Math.round(dist / 32));
    uiManager.pushRewardFeed({
      id: 'guide_trail',
      label: target?.label || 'Rumbo de la Reliquia',
      text: `${meters}m`,
      accent: '#38BDF8'
    });
  }
}

/** Objeto de contexto reutilizable Zero-GC para sistemas, entidades e interacciones */
const _gameContext = {
  deltaTime: 0.016,
  input: inputManager,
  state: stateManager,
  physics: physicsSystem,
  player: null,
  camera,
  entityManager,
  chunkManager,
  combatManager,
  projectileSystem,
  equipmentManager,
  progressionManager,
  skillTreeManager,
  artisanSystem,
  cinematicDirector,
  worldClock,
  journalSystem,
  waveManager,
  stealthSystem,
  audioManager,
  vfxRenderer,
  uiManager,
  minimapRenderer,
  worldMemoryStore,
  lightManager,
  essenceOrbSystem,
  caveAtmosphereSystem,
  envAtmosphereSystem,
  propAnimator,
  restSystem,
  applyKarmaPropRules: () => applyKarmaPropRules(currentLevelData),
  qteEngine,
  openWorldMap: () => openWorldMapModal(),
  openArtisanShop: (npc) => openArtisanShop(npc),
  openShowcase: (kind, extra = {}) => openShowcaseOverlay(kind, extra),
  showMilestoneShowcase: (opts) => showMilestoneShowcaseOverlay(opts),
  openFullscreenJournal: (opts) => openFullscreenJournalOverlay(opts),
  openObjectMenu: (cfg) => openObjectMenuOverlay(cfg),
  startCaveMinigame: (caveId, cb) => startCaveMinigameOverlay(caveId, cb),
  triggerBossClimax: (boss, accent, cb) => triggerBossClimaxSequence(boss, accent, cb),
  enterInterior: (interiorId, returnPos, spawnId) => void enterInterior(interiorId, returnPos, spawnId),
  exitInterior: () => void exitInterior(),
  triggerGuidingTrail: () => triggerGuidingTrail(),
  engine: null,
  tilemap: null,
  surfaceSlideFactor: 1.0,
  time: 0,
  ctx: null
};

/** Hooks planos Zero-GC reutilizados por `ProjectileSystem.update()` sin alocar closures por frame */
const _projectileHooks = {
  isTileBlockedFn: (wx, wy, launchElev = 1) => {
    if (!tilemap) return false;
    if (wx < 0 || wy < 0 || wx >= tilemap.width || wy >= tilemap.height) return true;
    const ts = tilemap.tileSize || 32;
    const col = Math.floor(wx / ts);
    const row = Math.floor(wy / ts);
    const t = tilemap.getTile(col, row);
    if (t === 2) return true;
    // En 2.5D, un proyectil lanzado desde un nivel inferior choca contra muros de terrazas más altas
    if (t !== 6 && t !== 4 && tilemap.elevationGrid && tilemap.getElevation(col, row) > launchElev) {
      return true;
    }
    return false;
  },
  queryTargetsFn: (minX, minY, maxX, maxY) => (
    typeof entityManager.queryNearby === 'function'
      ? entityManager.queryNearby(minX, minY, maxX, maxY, _projQueryBuf)
      : entityManager.entities
  ),
  playerTarget: null,
  onHitFn: (slot, target) => combatManager.handleHit(slot, target, _gameContext),
  onHitPropFn: (slot, prop) => {
    if (typeof prop.takeEnvironmentalHit === 'function') {
      prop.takeEnvironmentalHit(slot.damage || 16, slot, _gameContext);
    }
  },
  onLowEvadeFn: (target, slot) => {
    if (slot.altitude === 'high') {
      combatManager.registerComboAction('low_evade', 12, _gameContext, false);
      if (uiManager && camera) {
        uiManager.spawnDamageNumber(target.pos.x + 16, target.pos.y - 10, '¡ESQUIVA BAJA!', '#38bdf8');
      }
    }
  }
};

/**
 * Actualiza y retorna el objeto de contexto unificado (Zero-GC) para sistemas, props e interacciones.
 * @param {number} [deltaTime=0.016]
 */
function buildGameContext(deltaTime = 0.016) {
  _gameContext.deltaTime = deltaTime;
  _gameContext.player = player;
  _gameContext.engine = engine || null;
  _gameContext.tilemap = tilemap || null;
  _gameContext.time = engine ? engine.lastTime : 0;
  _gameContext.ctx = null;
  return _gameContext;
}

let simClockSec = 0;
let _lastUpdateMs = 0;
let _relicGuideSparkAccum = 0;
let _lastSkillCheckEssence = -1;
let _lastSkillCheckTotalRanks = -1;
let _lastSwordTintCheck = null;
let _subRegionCheckAccum = 0;

// 6. Ciclo de Actualización (Update)
function update(deltaTime, rawDeltaTime = deltaTime) {
  const _tUpdStart = window.DEBUG_MODE ? performance.now() : 0;
  const gameState = stateManager.get('game_state');
  if (gameState === 'STATE_CINEMATIC') {
    cinematicManager.update(rawDeltaTime);
    // Evitar refrescos rAF constantes mientras el usuario lee el cuadro ya escrito
    if (!cinematicManager.isTyping && !cinematicManager._transitionPending) {
      engine.pause(false);
    }
    return;
  }
  if (gameState !== 'STATE_PLAYING' || !worldInitialized || !player || tutorialGuideState.active) {
    return;
  }

  inputManager.update();
  simClockSec += deltaTime;
  artisanSystem.updateBuffs(deltaTime);

  const curEssence = skillTreeManager.getEssence();
  const curRanks = skillTreeManager.getTotalAllocatedRanks();
  if (curEssence !== _lastSkillCheckEssence || curRanks !== _lastSkillCheckTotalRanks) {
    _lastSkillCheckEssence = curEssence;
    _lastSkillCheckTotalRanks = curRanks;
    stateManager.set('can_upgrade_skill', skillTreeManager.hasAffordableSkill());
  }
  const swordTint = player.hasSword ? (player.activeSwordTint || '') : '';
  if (swordTint !== _lastSwordTintCheck) {
    _lastSwordTintCheck = swordTint;
    stateManager.set('sword_enchant_color', swordTint);
  }

  // Cálculos únicos reciclados por Jugador, Sigilo, Chunks y Proyectiles
  _playerCenterCache.x = Math.round(player.pos.x) + player.width * 0.5;
  _playerCenterCache.y = Math.round(player.pos.y) + player.height * 0.5;
  const gameContext = buildGameContext(deltaTime);
  cinematicDirector.update(rawDeltaTime, gameContext);
  worldClock.update(deltaTime);
  const phaseInfo = worldClock.getPhaseInfo();
  if (phaseInfo && lightManager) {
    if (typeof lightManager.syncWorldClock === 'function') {
      lightManager.syncWorldClock(phaseInfo);
    }
    if (!_isCurrentWorldInterior && typeof lightManager.setDynamicAmbient === 'function') {
      lightManager.setDynamicAmbient(phaseInfo.tint, phaseInfo.glowMult);
    }
  }
  if (tilemap) {
    const ts = tilemap.tileSize || 32;
    const pTileId = tilemap.getTile(
      Math.floor(_playerCenterCache.x / ts),
      Math.floor(_playerCenterCache.y / ts)
    );
    gameContext.surfaceSlideFactor = Tilemap.getSurfaceSlideFactor(pTileId, currentWorldMeta.biome);
  } else {
    gameContext.surfaceSlideFactor = 1.0;
  }

  stealthSystem.evaluateZoneAt(_playerCenterCache.x, _playerCenterCache.y, stateManager, player, deltaTime);
  if (stealthSystem.enabled) {
    stealthSystem.setPlayerLightLevel(samplePlayerLightFactor(_playerCenterCache.x, _playerCenterCache.y));
  }

  // Detección ligera de sub-región cartográfica al caminar por el mundo
  _subRegionCheckAccum += deltaTime;
  if (_subRegionCheckAccum >= 0.35) {
    _subRegionCheckAccum = 0;
    const regions = currentLevelData && Array.isArray(currentLevelData.subRegions) ? currentLevelData.subRegions : null;
    if (regions) {
      for (let i = 0; i < regions.length; i++) {
        const sr = regions[i];
        if (!sr) continue;
        if (
          _playerCenterCache.x >= sr.x1 &&
          _playerCenterCache.x <= sr.x2 &&
          _playerCenterCache.y >= sr.y1 &&
          _playerCenterCache.y <= sr.y2
        ) {
          if (worldMapViewState.lastSubRegionId !== sr.id) {
            const hadPrev = worldMapViewState.lastSubRegionId !== null;
            worldMapViewState.lastSubRegionId = sr.id;
            stateManager.set('active_subregion', sr.name);
            if (hadPrev && uiManager && typeof uiManager.showSubRegionBanner === 'function') {
              uiManager.showSubRegionBanner(sr.name, currentWorldMeta?.name || 'REGIÓN');
            }
          }
          break;
        }
      }
    }
  }

  // Sincronización reactiva de Vitalidad máxima con rangos de 'max_health_up' + Tónico Artesano sin emitir si no cambió
  const targetMaxHp = PLAYER_STATS.max_health + skillTreeManager.getSkillRank('max_health_up') + artisanSystem.getMaxHealthBonus();
  if (player.max_health !== targetMaxHp) {
    const gain = targetMaxHp - player.max_health;
    player.max_health = targetMaxHp;
    player.health = Math.min(targetMaxHp, gain > 0 ? player.health + gain : player.health);
    stateManager.set('player_health', player.health);
    stateManager.set('player_max_health', player.max_health);
  }

  // Ocultación de sigilo solo evaluada si StealthSystem está activo; arbustos conservan su física reactiva ligera
  if (player && !player.isDead) {
    if (stealthSystem.enabled) {
      stealthSystem.syncPlayerConcealment(player, foliageSystem, stateManager);
    } else if (foliageSystem) {
      foliageSystem.updateInteraction(player, false);
    }
  }

  const updateBounds = camera.getVisibleWorldBounds(64);
  combatManager.update(gameContext);
  _projectileHooks.playerTarget = player;
  projectileSystem.update(deltaTime, _projectileHooks);
  chunkManager.update(updateBounds, deltaTime);
  // Hornea en segundo plano los sprites de las entidades recién montadas (3 ms/frame; 8 ms si hay cola larga)
  CelSpriteAtlas.drainWarmQueue(3, 8);
  entityManager.update(gameContext);
  waveManager.update(gameContext);
  interactionSystem.update(deltaTime, gameContext);

  if (
    !tutorialGuideState.active &&
    !introSequenceState.active &&
    !worldPowerRevealState.active &&
    !teleportState.active
  ) {
    cinematicDirector.updateCorridorZones(player, currentLevelData?.corridorZones, camera, rawDeltaTime);
    cinematicDirector.updateCameraVolumes(player, currentLevelData?.cameraVolumes, camera, rawDeltaTime);
  }

  updateTeleportTransition(rawDeltaTime);
  updateCaveOrbIntroSequence(rawDeltaTime);
  updateWorldPowerRevealSequence(rawDeltaTime);
  _updateCompassBearing(_playerCenterCache.x, _playerCenterCache.y);

  // Evaluar pausas del Tutorial Guiado durante el tramo inicial del Mundo 1
  if (
    currentWorldKey === 'cave_exit_intro' &&
    !_isInteriorFading &&
    !_isTransitioningWorld &&
    !introSequenceState.active &&
    !worldPowerRevealState.active &&
    !teleportState.active &&
    player &&
    player.itemGetTimer <= 0 &&
    !tutorialGuideState.active &&
    !tutorialGuideState.skippedAll
  ) {
    if (!player.hasSword && !tutorialGuideState.completedSteps.has('step_1_hud')) {
      _openTutorialStep('step_1_hud');
    } else if (player.hasSword && !player.hasElement('Fuego') && !tutorialGuideState.completedSteps.has('step_2_combat')) {
      _openTutorialStep('step_2_combat');
    } else if (player.hasSword && player.hasElement('Fuego') && !tutorialGuideState.completedSteps.has('step_3_powers')) {
      _openTutorialStep('step_3_powers');
    }
  }
  // 8.5 Hilo Guía Diegético hacia el Pedestal del Núcleo Elemental si aún no se ha reclamado en este mundo
  if (
    player &&
    !player.isDead &&
    currentLevelData &&
    Array.isArray(currentLevelData.props) &&
    !progressionManager.hasUnlockedWorldCore(currentWorldKey)
  ) {
    _relicGuideSparkAccum += deltaTime;
    if (_relicGuideSparkAccum >= 1.35) {
      _relicGuideSparkAccum = 0;
      const ped = cachedRelicPedestalBp;
      if (ped) {
        const sx = player.pos.x + player.width * 0.5;
        const sy = player.pos.y + player.height * 0.5;
        const tx = (ped.x || 0) + 28;
        const ty = (ped.y || 0) + 34;
        const dx = tx - sx;
        const dy = ty - sy;
        const dist = Math.hypot(dx, dy) || 1;
        if (dist > 64) {
          const nx = dx / dist;
          const ny = dy / dist;
          const guideColor = currentWorldMeta.accentColor || '#fb923c';
          for (let i = 0; i < 3; i++) {
            const offset = 16 + i * 14;
            vfxRenderer.addParticle({
              x: sx + nx * offset + (Math.random() - 0.5) * 6,
              y: sy + ny * offset + (Math.random() - 0.5) * 6,
              vx: nx * (48 + i * 12),
              vy: ny * (48 + i * 12) - 6,
              color: guideColor,
              size: 3.5 - i * 0.4,
              life: 0.55
            });
          }
        }
      }
    }
  }

  vfxRenderer.update(deltaTime, combatManager.activeAttacks);
  vfxRenderer.updateBiomeWeather(deltaTime, camera, currentWorldMeta.weather || 'pollen');
  essenceOrbSystem.update(deltaTime, gameContext);
  caveAtmosphereSystem.update(deltaTime, gameContext);
  envAtmosphereSystem.update(deltaTime, gameContext);
  propAnimator.update(deltaTime);
  restSystem.update(deltaTime);
  qteEngine.update(rawDeltaTime, gameContext);

  _playerCenterCache.x = Math.round(player.pos.x) + player.width * 0.5;
  _playerCenterCache.y = Math.round(player.pos.y) + player.height * 0.5;
  if (_isCurrentWorldInterior && lightManager && typeof lightManager.setActiveRoomAt === 'function') {
    const enteredRoom = lightManager.setActiveRoomAt(_playerCenterCache.x, _playerCenterCache.y);
    if (enteredRoom && uiManager && typeof uiManager.showSubRegionBanner === 'function') {
      uiManager.showSubRegionBanner(enteredRoom.name, currentWorldMeta?.name || 'INTERIOR');
    }
  }
  const currentPhaseInfo = worldClock ? worldClock.getPhaseInfo() : null;
  playerLight.disabled = !_shouldEnablePlayerLight(currentLevelData, _isCurrentWorldInterior, currentPhaseInfo);
  minimapRenderer.revealIfMovedTile(_playerCenterCache.x, _playerCenterCache.y, 7);
  playerLight.x = _playerCenterCache.x;
  playerLight.y = _playerCenterCache.y;
  const equippedPower = stateManager.get('equipped_power') || 'Fuego';
  if (player.torchLit) {
    playerLight.color = '#E6A852';
    playerLight.radius = CelSpriteAtlas.isDarkCave ? 196 : 168;
    playerLight.intensity = CelSpriteAtlas.isDarkCave ? 0.94 : 0.84;
    playerLight.flickerSpeed = 3.1;
  } else if (CelSpriteAtlas.isDarkCave) {
    playerLight.color = POWER_LIGHT_COLORS[equippedPower] || '#38bdf8';
    playerLight.radius = 84;
    playerLight.intensity = 0.56;
    playerLight.flickerSpeed = 1.6;
  } else {
    playerLight.color = POWER_LIGHT_COLORS[equippedPower] || '#38bdf8';
    playerLight.radius = 112;
    playerLight.intensity = 0.52;
    playerLight.flickerSpeed = 1.8;
  }
  _syncPlayerLightRef();

  // Pasada única sobre cubeta O(1) de enemigos: recicla `ent._lastPlayerDistSq` de `Enemy.update()`
  // para Cámara (combatFocus) y Sigilo (threat_level) sin recalcular distancias.
  let combatFocus = null;
  const enemies = entityManager.getByTag('enemy');
  let focusX = 0;
  let focusY = 0;
  let enemyCount = 0;
  let hasAggroEnemy = false;
  let hasAlertEnemy = false;
  const focusRangeSq = 340 * 340;
  const alertRangeSq = 270 * 270;

  for (let i = 0; i < enemies.length; i++) {
    const ent = enemies[i];
    if (!ent || ent.active === false || ent.isDead) continue;
    const ex = ent.pos.x + ent.width * 0.5;
    const ey = ent.pos.y + ent.height * 0.5;
    let distSq = ent._lastPlayerDistSq;
    if (!Number.isFinite(distSq)) {
      const dx = ex - _playerCenterCache.x;
      const dy = ey - _playerCenterCache.y;
      distSq = dx * dx + dy * dy;
    }

    if (distSq <= focusRangeSq) {
      focusX += ex;
      focusY += ey;
      enemyCount++;
    }

    if (stealthSystem.enabled) {
      if (ent.aiState === 'CHASE' || ent.aiState === 'TELEGRAPH' || ent.aiState === 'ATTACK') {
        hasAggroEnemy = true;
      } else if (distSq <= alertRangeSq) {
        hasAlertEnemy = true;
      }
    }
  }

  if (enemyCount > 0) {
    _combatFocusCache.x = focusX / enemyCount;
    _combatFocusCache.y = focusY / enemyCount;
    combatFocus = _combatFocusCache;
  }

  // Viñeta de amenaza solo activa cuando StealthSystem está habilitado
  const currentThreat = stealthSystem.enabled
    ? ((waveManager && waveManager.isWaveActive) || hasAggroEnemy
      ? 'danger'
      : hasAlertEnemy
        ? 'alert'
        : player.isStealthHidden
          ? 'stealth'
          : 'calm')
    : 'calm';
  if (stateManager.get('threat_level') !== currentThreat) {
    stateManager.set('threat_level', currentThreat);
  }

  camera.update(_playerCenterCache, deltaTime, player.aimDir, combatFocus, {
    fastMove: Boolean(player.isSprinting || player.isDashing)
  });

  const isCriticalAudio = Boolean(stateManager.get('health_critical'))
    || player.health <= 1
    || player.fsmState === 'STATE_GUARD_BREAK';
  audioManager.setCriticalAudioState(isCriticalAudio);
  if (window.DEBUG_MODE) {
    _lastUpdateMs = performance.now() - _tUpdStart;
  }
}

// 7. Ciclo de Dibujado Unificado (Single-Canvas Opaque Buffer + Frustum Culling previo al Y-Sort)
function render(deltaTime) {
  const gameState = stateManager.get('game_state');
  if (gameState !== 'STATE_PLAYING' && gameState !== 'STATE_PAUSED') {
    return;
  }
  if (!worldInitialized || !tilemap || !player) {
    return;
  }

  const _tRndStart = window.DEBUG_MODE ? performance.now() : 0;
  CelSpriteAtlas.renderClockSec = simClockSec;
  CelSpriteAtlas.isTouchMode = Boolean(inputManager && inputManager.shouldShowTouchControls);
  renderer.begin(camera);
  tilemap.render(renderer.ctx, camera);
  tilemap.renderFluidAnimations(renderer.ctx, camera, simClockSec);

  const visibleBounds = camera.getVisibleWorldBounds(128);
  const visibleEntities = entityManager.getVisibleEntities(visibleBounds);

  const phaseInfo = worldClock.getPhaseInfo();
  const sunSkewX = _isCurrentWorldInterior ? 2 : (phaseInfo?.sunSkewX ?? 4);
  const sunSkewY = _isCurrentWorldInterior ? 5 : (phaseInfo?.sunSkewY ?? 6);
  const shadowAlpha = _isCurrentWorldInterior ? 0.28 : (phaseInfo?.shadowAlpha ?? 0.22);
  renderer.drawEnemyGroundDecals(visibleEntities, stealthSystem, CelSpriteAtlas.getProjectileSprite);
  renderer.drawBuildingShadows(entityManager.getByTag('house'), camera, sunSkewX, sunSkewY, shadowAlpha);
  renderer.drawCanopyShadows(entityManager.getByTag('tree'), camera, simClockSec, sunSkewX, sunSkewY, shadowAlpha);
  renderer.drawDynamicActorShadows(visibleEntities, lightManager, sunSkewX, shadowAlpha + 0.06);
  renderer.drawEntities(visibleEntities, camera, true, _playerCenterCache);
  caveAtmosphereSystem.render(renderer.ctx, camera);
  envAtmosphereSystem.render(renderer.ctx, camera);
  essenceOrbSystem.render(renderer.ctx, simClockSec);
  vfxRenderer.render(renderer.ctx, combatManager.activeAttacks, player);
  projectileSystem.render(renderer.ctx, visibleBounds, CelSpriteAtlas.getProjectileSprite);
  qteEngine.renderCombatOverlay(renderer.ctx);
  uiManager.drawDamageNumbers(renderer.ctx);
  renderer.end(camera);

  lightManager.update(deltaTime);
  lightManager.render(camera);
  lightManager.compositeTo(renderer.ctx, mainCanvas.width, mainCanvas.height);
  renderer.ctx.save();
  camera.applyTransform(renderer.ctx);
  lightManager.renderEmissivePass(renderer.ctx, camera);
  camera.restoreTransform(renderer.ctx);
  renderer.ctx.restore();
  cinematicDirector.renderScreenOverlay(renderer.ctx, mainCanvas.width, mainCanvas.height);

  if (gameState === 'STATE_PLAYING') {
    if (minimapRenderer.shouldUpdate(deltaTime)) {
      _fillMinimapMarkers();
      minimapRenderer.render(deltaTime, _playerCenterCache.x, _playerCenterCache.y, _minimapMarkers);
    }
    uiManager.render(inputManager, stateManager, deltaTime, camera);
  } else {
    uiManager.setGameState(gameState);
  }

  if (window.DEBUG_MODE) {
    const _rndMs = performance.now() - _tRndStart;
    const stats = chunkManager.getStats();
    perfOverlay.recordFrame(deltaTime, _lastUpdateMs, _rndMs, {
      loadedChunks: stats.loadedChunks,
      rememberedStates: stats.rememberedStates,
      mountedEntities: entityManager.entities.length,
      tileChunks: tilemap._chunkCache.size,
      atlasSprites: CelSpriteAtlas._cache.size
    });
  } else if (perfOverlay.el) {
    perfOverlay.hide();
  }
}

// 8. Inicialización del Motor en Pantalla de Título (STATE_MENU) con CERO bucles activos y CERO pre-carga
engine = new Engine(update, render);
overlayController.bind({ engine, stateManager, inputManager, uiManager });
// Restaura el estado del contexto 2D si un fotograma falló sin borrar el lienzo a negro sólido
engine.onFrameError = () => {
  const ctx = renderer && renderer.ctx;
  if (!ctx) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.imageSmoothingEnabled = false;
};
cinematicManager.onWake = () => {
  if (typeof engine !== 'undefined' && engine) engine.resume();
};
stateManager.set('game_state', 'STATE_MENU');
stateManager.set('health_critical', false);
uiManager.setGameState('STATE_MENU');
engine.start();
engine.pause(false);

if (typeof document !== 'undefined') {
  let _wasPlayingOnHide = false;
  document.addEventListener('visibilitychange', () => {
    const st = stateManager.get('game_state');
    if (document.hidden) {
      _wasPlayingOnHide = (st === 'STATE_PLAYING' || st === 'STATE_CINEMATIC');
      engine.pause(false);
    } else if (_wasPlayingOnHide && (st === 'STATE_PLAYING' || st === 'STATE_CINEMATIC')) {
      _wasPlayingOnHide = false;
      if (!tutorialGuideState.active && !isSanctuaryOpen() && !isArtisanShopOpen()) {
        engine.resume();
      }
    }
  });
}

// 9. Helper de Eventos Híbridos (Click + Touch robusto con debounce de 250ms)
function addTouchClick(el, fn) {
  if (!el) return;
  let lastTrigger = -Infinity;
  const execute = (e) => {
    if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
    const now = performance.now();
    if (now - lastTrigger < 250) return;
    lastTrigger = now;
    fn(e);
  };

  el.addEventListener('click', (e) => {
    execute(e);
  });

  el.addEventListener('touchend', (e) => {
    if (e.cancelable) e.preventDefault();
    execute(e);
  }, { passive: false });
}

// 10. Inicio de Partida -> Cinemática de Prólogo -> Secuencia In-Engine de los 4 Orbes
let hasShownCaveOpeningLine = false;

/** Estado de la secuencia cinemática en vivo al salir de la cueva */
const introSequenceState = {
  active: false,
  elapsed: 0,
  fireImpacted: false,
  returnedPrompt: false,
  orbs: []
};

/**
 * Inicia la dispersión en vivo de los 4 Orbes Elementales desde la boca de la cueva,
 * enfocando el choque del Orbe de Fuego en el pedestal suroeste y el acecho de las bestias.
 */
function startCaveOrbIntroSequence() {
  progressionManager.markWorldRevealSeen('cave_exit_intro');
  introSequenceState.active = true;
  introSequenceState.elapsed = 0;
  introSequenceState.fireImpacted = false;
  introSequenceState.returnedPrompt = false;

  const originX = 264;
  const originY = 172;
  introSequenceState.orbs = [
    { id: 'fuego', color: '#fb923c', radius: 9, sx: originX, sy: originY, tx: 464, ty: 868, arc: 72, x: originX, y: originY, trail: [] },
    { id: 'kinetic', color: '#38bdf8', radius: 7, sx: originX, sy: originY, tx: 1950, ty: 180, arc: -90, x: originX, y: originY, trail: [] },
    { id: 'plantas', color: '#4ade80', radius: 7, sx: originX, sy: originY, tx: 1980, ty: 780, arc: -40, x: originX, y: originY, trail: [] },
    { id: 'eter', color: '#a855f7', radius: 7, sx: originX, sy: originY, tx: 1650, ty: 1220, arc: 65, x: originX, y: originY, trail: [] }
  ];
  vfxRenderer.setIntroOrbs(introSequenceState.orbs);
  camera.cinematicTarget = { x: originX, y: originY + 60 };
  if (audioManager && typeof audioManager.playRunicResonance === 'function') {
    audioManager.playRunicResonance();
  }
}

/**
 * Actualiza por fotograma la secuencia in-engine de salida de la cueva (0s -> 3.35s).
 * @param {number} dt
 */
function updateCaveOrbIntroSequence(dt) {
  if (!introSequenceState.active) return;
  introSequenceState.elapsed += dt;
  const t = introSequenceState.elapsed;

  if (t < 1.15) {
    const p = Math.min(1, t / 1.15);
    const ease = 1 - Math.pow(1 - p, 2);
    for (let i = 0; i < introSequenceState.orbs.length; i++) {
      const orb = introSequenceState.orbs[i];
      orb.trail.push({ x: orb.x, y: orb.y });
      if (orb.trail.length > 7) orb.trail.shift();
      orb.x = orb.sx + (orb.tx - orb.sx) * ease;
      orb.y = orb.sy + (orb.ty - orb.sy) * ease - Math.sin(p * Math.PI) * orb.arc;
    }
    const fireOrb = introSequenceState.orbs[0];
    camera.cinematicTarget = { x: Math.round(fireOrb.x), y: Math.round(fireOrb.y) };
    return;
  }

  if (!introSequenceState.fireImpacted) {
    introSequenceState.fireImpacted = true;
    chunkManager.update({ x: 464, y: 800 }, 0, true);
    vfxRenderer.setIntroOrbs([]);
    vfxRenderer.spawnImpact('fire_burst', 464, 868, { radius: 54, duration: 0.55, color: '#fb923c' });
    vfxRenderer.spawnImpact('wood_explosion', 464, 868, { radius: 44, duration: 0.45 });
    camera.addTrauma(0.45);
    audioManager.playExplosion();

    // Atraer visiblemente a los sabuesos cercanos al pedestal del Orbe de Fuego caído
    const enemies = entityManager.getByTag('enemy');
    let attractedCount = 0;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e || e.isDead || e.archetype !== 'hound') continue;
      if (Math.hypot(e.pos.x - 450, e.pos.y - 720) < 360) {
        const tx = attractedCount % 2 === 0 ? 416 : 512;
        e.aiState = 'PATROL';
        e.aiTimer = 3.2;
        if (e.patrolTarget && typeof e.patrolTarget.set === 'function') {
          e.patrolTarget.set(tx, 842);
        }
        attractedCount++;
      }
    }

    stateManager.set('active_dialogue', {
      speaker: 'ECO DE LA RELIQUIA',
      text: '¡Los cuatro Orbes se dispersan por el mundo! El Núcleo de Fuego ha caído al suroeste, atrayendo a las bestias...',
      timer: 3.4
    });
  }

  if (t < 2.45) {
    camera.cinematicTarget = { x: 464, y: 820 };
    return;
  }

  if (t < 3.35) {
    camera.cinematicTarget = { x: 264, y: 238 };
    return;
  }

  // Fin de secuencia: ceder control total a la Cámara con Zona Muerta Cuadrada frente a la espada
  introSequenceState.active = false;
  camera.cinematicTarget = null;
  vfxRenderer.setIntroOrbs([]);

  if (!introSequenceState.returnedPrompt) {
    introSequenceState.returnedPrompt = true;
    stateManager.set('active_dialogue', {
      speaker: 'SANTI',
      text: '¡La Espada del Alba aguarda justo frente a mí! Debo empuñarla [E / Clic Izq] y seguir el rastro de brasas hacia el Núcleo de Fuego.',
      timer: 5.5
    });
  }
}

/** Estado de la guía cinemática de ubicación del Núcleo Elemental (1ra visita a Mundos 2, 3 y 4) */
const worldPowerRevealState = {
  active: false,
  elapsed: 0,
  impacted: false,
  sx: 0,
  sy: 0,
  tx: 0,
  ty: 0,
  color: '#2dd4bf',
  coreName: 'Raíces',
  dialogueText: '',
  orb: null
};

const WORLD_REVEAL_HINTS = {
  marsh_of_spores: '¡El Núcleo de Raíces descansa en el Atolón Druida del Oeste! Cruza los palafitos del Poblado Velo Hongar y asciende sus escalinatas.',
  ash_caldera: '¡El Núcleo Cinético (Embestida) aguarda en la Cumbre del Yunque al Norte! Sigue la espiral volcánica por las terrazas del Bastión Forjaceniza.',
  astral_citadel: '¡El Núcleo de Éter Magnético brilla en el Observatorio del Ocaso al Oeste! Cruza el puente de cristal desde el Enclave del Prisma.'
};

// Sin sistema formal de Guardado/Continuar activo, cada arranque inicia una sesión de campaña dormida limpia.
resetFreshCampaignSession();

/**
 * Inicia la guía in-engine (solo en la primera entrada al mundo) lanzando un orbe guía
 * hacia el Pedestal del Núcleo Elemental y enfocando brevemente la cámara en su ubicación.
 * @param {string} worldKey
 * @param {Object} pedestalProp
 * @param {Object} worldMeta
 */
function startWorldPowerRevealSequence(worldKey, pedestalProp, worldMeta) {
  if (!player || !pedestalProp) return;
  const sx = player.pos.x + player.width * 0.5;
  const sy = player.pos.y + player.height * 0.5;
  const tx = (pedestalProp.x || 0) + 28;
  const ty = (pedestalProp.y || 0) + 34;
  const color = worldMeta?.accentColor || '#38bdf8';

  worldPowerRevealState.active = true;
  worldPowerRevealState.elapsed = 0;
  worldPowerRevealState.impacted = false;
  worldPowerRevealState.sx = sx;
  worldPowerRevealState.sy = sy;
  worldPowerRevealState.tx = tx;
  worldPowerRevealState.ty = ty;
  worldPowerRevealState.color = color;
  worldPowerRevealState.coreName = worldMeta?.coreElement || 'Elemental';
  worldPowerRevealState.dialogueText = WORLD_REVEAL_HINTS[worldKey]
    || `El Núcleo de ${worldPowerRevealState.coreName} resuena en esta región. ¡Encuéntralo para liberar el sello!`;

  worldPowerRevealState.orb = {
    id: worldKey,
    color,
    radius: 9,
    sx,
    sy,
    tx,
    ty,
    arc: 56,
    x: sx,
    y: sy,
    trail: []
  };

  vfxRenderer.setIntroOrbs([worldPowerRevealState.orb]);
  camera.cinematicTarget = { x: sx, y: sy };
  if (audioManager && typeof audioManager.playRunicResonance === 'function') {
    audioManager.playRunicResonance();
  }
}

/**
 * Actualiza por fotograma la guía de ubicación del Núcleo Elemental (0s -> 3.05s).
 * @param {number} dt
 */
function updateWorldPowerRevealSequence(dt) {
  if (!worldPowerRevealState.active) return;
  worldPowerRevealState.elapsed += dt;
  const t = worldPowerRevealState.elapsed;
  const orb = worldPowerRevealState.orb;

  if (t < 1.1 && orb) {
    const p = Math.min(1, t / 1.1);
    const ease = 1 - Math.pow(1 - p, 2);
    orb.trail.push({ x: orb.x, y: orb.y });
    if (orb.trail.length > 7) orb.trail.shift();
    orb.x = orb.sx + (orb.tx - orb.sx) * ease;
    orb.y = orb.sy + (orb.ty - orb.sy) * ease - Math.sin(p * Math.PI) * orb.arc;
    camera.cinematicTarget = { x: Math.round(orb.x), y: Math.round(orb.y) };
    return;
  }

  if (!worldPowerRevealState.impacted) {
    worldPowerRevealState.impacted = true;
    vfxRenderer.setIntroOrbs([]);
    chunkManager.update({ x: worldPowerRevealState.tx, y: worldPowerRevealState.ty }, 0, true);
    if (typeof vfxRenderer.spawnCoreAwakening === 'function') {
      vfxRenderer.spawnCoreAwakening(worldPowerRevealState.tx, worldPowerRevealState.ty, worldPowerRevealState.color);
    } else {
      vfxRenderer.spawnImpact('parry_spark', worldPowerRevealState.tx, worldPowerRevealState.ty, {
        radius: 52,
        duration: 0.55,
        color: worldPowerRevealState.color
      });
    }
    camera.addTrauma(0.32);
    if (audioManager && typeof audioManager.playCoreAwakening === 'function') {
      audioManager.playCoreAwakening(worldPowerRevealState.coreName);
    }
    stateManager.set('active_dialogue', {
      speaker: 'ECO DE LA RELIQUIA',
      text: worldPowerRevealState.dialogueText,
      timer: 5.0
    });
  }

  if (t < 2.3) {
    camera.cinematicTarget = { x: worldPowerRevealState.tx, y: worldPowerRevealState.ty };
    return;
  }

  if (t < 3.05 && player) {
    camera.cinematicTarget = { x: Math.round(player.pos.x + player.width * 0.5), y: Math.round(player.pos.y + player.height * 0.5) };
    return;
  }

  worldPowerRevealState.active = false;
  worldPowerRevealState.orb = null;
  camera.cinematicTarget = null;
  vfxRenderer.setIntroOrbs([]);
  chunkManager.update(camera.getVisibleWorldBounds(64), 0, true);
}

/**
 * Abre el Epílogo Final tras derrotar al Arconte del Eclipse y activar el Altar de la Unificación.
 */
function openVictoryEpilogue() {
  if (!victoryEpilogueOverlay) return;
  const karma = progressionManager.karmaLevel || 0;
  const highKarma = karma >= 2;
  const coresCount = progressionManager.getWorldTier();
  const worldsCount = progressionManager.completedWorlds.size;
  const essence = skillTreeManager.getEssence();

  if (victoryEyebrow) {
    victoryEyebrow.textContent = highKarma
      ? 'FINAL LUMINOSO · RELIQUIA UNIFICADA EN ARMONÍA'
      : 'FINAL DEL CENIT · RELIQUIA FORJADA EN VOLUNTAD';
  }
  if (victoryTitle) {
    victoryTitle.textContent = highKarma
      ? 'EL ASCENSO DEL NUEVO AMANECER'
      : 'EL ECO DEL ACERO SOLITARIO';
  }
  if (victoryDesc) {
    victoryDesc.textContent = highKarma
      ? 'Valerio, Lira, Borin y Aurelia unen sus juramentos a los cuatro núcleos elementales. La Reliquia brilla sin sombra alguna y la paz regresa a las cuatro regiones.'
      : 'Con los cuatro núcleos conquistados a fuerza de filo y determinación, el Eclipse cede ante tu voluntad. El Guantelete Ancestral ha completado su ciclo.';
  }
  if (victoryCoresVal) victoryCoresVal.textContent = `${coresCount} / 4`;
  if (victoryWorldsVal) victoryWorldsVal.textContent = `${worldsCount} / 4`;
  if (victoryEssenceVal) victoryEssenceVal.textContent = String(essence);

  if (audioManager && typeof audioManager.playCoreAwakening === 'function') {
    audioManager.playCoreAwakening('Éter');
  }
  engine.pause(false);
  victoryEpilogueOverlay.classList.remove('hidden');
}

stateManager.set('victory_epilogue_hook', () => openVictoryEpilogue());

if (btnVictoryContinue) {
  addTouchClick(btnVictoryContinue, () => {
    if (victoryEpilogueOverlay) victoryEpilogueOverlay.classList.add('hidden');
    engine.resume();
    startTeleportTransition('cave_exit_intro', {
      spawnId: 'default',
      animated: true,
      portalColor: '#fde047',
      worldLabel: 'Claro de la Reliquia'
    });
  });
}

if (btnVictoryMenu) {
  addTouchClick(btnVictoryMenu, () => {
    if (victoryEpilogueOverlay) victoryEpilogueOverlay.classList.add('hidden');
    if (mainMenuEl) {
      mainMenuEl.classList.add('menu-cover-active');
      mainMenuEl.classList.remove('hidden');
    }
    stateManager.set('game_state', 'STATE_MENU');
    uiManager.setGameState('STATE_MENU');
    projectileSystem.clear();
    if (tilemap) tilemap.clearChunks();
    CelSpriteAtlas.clear();
    engine.pause(false);
  });
}

async function enterCaveExitGameplay() {
  const hadInitializedWorld = worldInitialized;
  try {
    await ensureInitialWorldData();
    ensureWorldInitialized();
    if (!worldInitialized) {
      throw new Error('No se pudo inicializar el escenario inicial');
    }
    if (hadInitializedWorld || _isPlaytestingLevel || currentWorldKey !== 'cave_exit_intro') {
      _isPlaytestingLevel = false;
      if (btnEditorReturn) btnEditorReturn.classList.add('hidden');
      resetFreshCampaignSession();
      await loadWorld('cave_exit_intro');
    }
  } catch (err) {
    console.error('[Main] Error cargando el escenario inicial:', err);
    stateManager.set('game_state', 'STATE_MENU');
    uiManager.setGameState('STATE_MENU');
    if (mainMenuEl) {
      mainMenuEl.classList.add('menu-cover-active');
      mainMenuEl.classList.remove('hidden');
    }
    engine.pause(false);
    return;
  }
  CelSpriteAtlas.prewarm();

  stateManager.set('game_state', 'STATE_PLAYING');
  uiManager.setGameState('STATE_PLAYING');
  cinematicManager.releaseCache();
  if (mainMenuEl) mainMenuEl.classList.remove('menu-cover-active');
  engine.resume();
  audioManager.setBiomeAmbience(currentWorldMeta.biome);

  if (!hasShownCaveOpeningLine) {
    hasShownCaveOpeningLine = true;
    camera.snapTo({ x: player.pos.x + player.width / 2, y: player.pos.y + player.height / 2 });
    chunkManager.update(camera.getVisibleWorldBounds(64), 0, true);
    if (currentWorldKey === 'cave_exit_intro' && progressionManager.getWorldTier() === 0 && !progressionManager.hasSeenWorldReveal('cave_exit_intro')) {
      startCaveOrbIntroSequence();
    } else {
      stateManager.set('active_dialogue', {
        speaker: 'ECO DE LA RELIQUIA',
        text: 'La Reliquia conserva tu progreso elemental. Pulsa [N] para alternar el minimapa táctico.',
        timer: 4.5
      });
    }
  }
}

function startGame() {
  if (stateManager.get('game_state') !== 'STATE_MENU') return;
  // Inicia carga paralela del Mundo 1 y pre-decodificación de las primeras escenas del prólogo
  void ensureInitialWorldData();
  void cinematicManager.preloadSequence(PROLOGUE_CUTSCENE, 2);
  uiManager.unmountSanctuary();
  if (sanctuaryModalEl) {
    sanctuaryModalEl.classList.add('hidden');
    sanctuaryModalEl.classList.remove('is-main-menu-settings');
  }
  if (mainMenuEl) {
    mainMenuEl.classList.add('hidden');
    mainMenuEl.classList.remove('menu-cover-active');
  }

  engine.resume();
  audioManager.setBiomeAmbience(currentWorldMeta.biome);

  cinematicManager.play(PROLOGUE_CUTSCENE, () => {
    void enterCaveExitGameplay();
  });
}

// Tocar o hacer clic en cualquier parte de la pantalla principal para iniciar (estilo clásico arcade)
if (mainMenuEl) {
  const onTitleScreenBackgroundTap = (e) => {
    if (stateManager.get('game_state') !== 'STATE_MENU') return;
    if (e.target && typeof e.target.closest === 'function') {
      if (e.target.closest('#btn-settings') || e.target.closest('#btn-level-editor') || e.target.closest('#skill-tree-modal')) return;
    }
    startGame();
  };
  mainMenuEl.addEventListener('click', onTitleScreenBackgroundTap);
  mainMenuEl.addEventListener('touchend', (e) => {
    if (e.target && typeof e.target.closest === 'function') {
      if (e.target.closest('#btn-settings') || e.target.closest('#btn-level-editor') || e.target.closest('#skill-tree-modal')) return;
    }
    if (e.cancelable) e.preventDefault();
    onTitleScreenBackgroundTap(e);
  }, { passive: false });
}

const isTouchDevice = (
  ('ontouchstart' in window) ||
  (navigator.maxTouchPoints > 0) ||
  /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) ||
  (navigator.userAgentData && navigator.userAgentData.mobile === true)
);

if (pressEnterMsg) {
  pressEnterMsg.innerHTML = isTouchDevice
    ? '<span id="press-start-label">TOCA LA PANTALLA O COMENZAR PARA INICIAR</span>'
    : '<span id="press-start-label">PRESIONA ENTER O HAZ CLIC PARA COMENZAR</span>';
}

// Pre-carga discreta en segundo plano de las primeras diapositivas del prólogo mientras el título espera
setTimeout(() => {
  if (stateManager.get('game_state') === 'STATE_MENU') {
    void cinematicManager.preloadSequence(PROLOGUE_CUTSCENE, 3);
  }
}, 300);

// 11. Hub Unificado del Santuario (4 Pestañas: Habilidades | Arsenal | Códice | Sistema)
let sanctuaryOriginState = 'STATE_PLAYING';

function getSanctuaryDeps() {
  return {
    skillTreeManager,
    equipmentManager,
    progressionManager,
    journalSystem,
    worldClock,
    stateManager,
    inputManager,
    waveManager,
    audioManager,
    player,
    onTriggerHorde: () => {
      closeSanctuary();
      if (stateManager.get('game_state') === 'STATE_PLAYING' && player && levelInfo) {
        if (progressionManager.getWorldTier() === 0) {
          stateManager.set('active_dialogue', {
            speaker: 'ESTELA DEL DESAFÍO',
            text: 'Despierta al menos un Núcleo Elemental antes de invocar la Prueba de Hordas.',
            timer: 3.4
          });
          return;
        }
        // Teletransportar suavemente a Santi a la plaza del Santuario si estaba lejos para probar la horda de inmediato
        if (levelInfo.arenaCenter && Math.hypot(player.pos.x - levelInfo.arenaCenter.x, player.pos.y - levelInfo.arenaCenter.y) > 420) {
          player.pos.set(levelInfo.arenaCenter.x - 40, levelInfo.arenaCenter.y);
          camera.snapTo({ x: player.pos.x + player.width * 0.5, y: player.pos.y + player.height * 0.5 });
          chunkManager.update(camera.getVisibleWorldBounds(64), 0, true);
        }
        stateManager.set('equipped_power', progressionManager.toDisplayElement(player.currentAbility || 'Fuego'));
        stateManager.set('level_objective', '¡Sobrevive a las 5 Oleadas del Eclipse en el Santuario!');
        waveManager.startHorde(buildGameContext(0.016));
      }
    }
  };
}

function isSanctuaryOpen() {
  return !!(sanctuaryModalEl && !sanctuaryModalEl.classList.contains('hidden'));
}

function isMainMenuSettingsOpen() {
  return Boolean(sanctuaryModalEl && sanctuaryModalEl.classList.contains('is-main-menu-settings') && !sanctuaryModalEl.classList.contains('hidden'));
}

function openSanctuary(initialTab = 'skills') {
  if (!sanctuaryModalEl || tutorialGuideState.active) return;
  const current = stateManager.get('game_state');

  if (current === 'STATE_CINEMATIC') return;

  if (!isSanctuaryOpen()) {
    if (currentWorldKey && !_isPlaytestingLevel && currentWorldKey !== '__editor_playtest__') {
      worldMemoryStore.save(currentWorldKey, chunkManager.exportMemory());
      worldMemoryStore.saveMinimapMask(currentWorldKey, minimapRenderer.exportExploredMask());
      worldMemoryStore.persistNow();
    }
    sanctuaryOriginState = current === 'STATE_MENU' ? 'STATE_MENU' : 'STATE_PLAYING';
    if (current === 'STATE_PLAYING') {
      stateManager.set('game_state', 'STATE_PAUSED');
      uiManager.setGameState('STATE_PAUSED');
      engine.pause(true);
    } else if (current === 'STATE_MENU') {
      if (mainMenuEl) mainMenuEl.classList.add('hidden');
    }
    sanctuaryModalEl.classList.remove('hidden');
    sanctuaryModalEl.classList.remove('sanctuary-opening');
    void sanctuaryModalEl.offsetWidth;
    sanctuaryModalEl.classList.add('sanctuary-opening');
  }

  const isMenuOrigin = sanctuaryOriginState === 'STATE_MENU';
  sanctuaryModalEl.classList.toggle('is-main-menu-settings', isMenuOrigin);

  // Diferenciación clara entre Ajustes Globales (Menú Principal) y Santuario/Pausa (In-Game)
  if (stIngameActions) stIngameActions.classList.toggle('hidden', isMenuOrigin);
  if (stMenuSettingsActions) stMenuSettingsActions.classList.toggle('hidden', !isMenuOrigin);
  if (stSystemEyebrow) {
    stSystemEyebrow.textContent = isMenuOrigin ? 'CONFIGURACIÓN GLOBAL' : 'PARTIDA EN PAUSA';
  }
  if (stSystemHeading) {
    stSystemHeading.textContent = isMenuOrigin ? 'AJUSTES DEL JUEGO' : 'PAUSA Y CONFIGURACIÓN';
  }
  if (stSystemSub) {
    stSystemSub.textContent = isMenuOrigin
      ? 'Configura el audio, el gamepad táctil y el minimapa antes de iniciar tu travesía.'
      : 'Ajusta el audio, el minimapa táctico o los controles en mitad de la partida.';
  }
  if (btnCloseTalents) {
    btnCloseTalents.textContent = isMenuOrigin ? 'VOLVER AL TÍTULO' : 'VOLVER AL JUEGO';
  }
  if (btnClearSaveData) {
    const hasProgress = progressionManager.getWorldTier() > 0
      || progressionManager.completedWorlds.size > 0
      || progressionManager.karmaEvents.size > 0
      || skillTreeManager.getTotalAllocatedRanks() > 0
      || skillTreeManager.getEssence() > 0
      || Object.keys(artisanSystem.ranks).length > 0;
    btnClearSaveData.disabled = !hasProgress;
    btnClearSaveData.classList.remove('confirm-armed');
    const span = btnClearSaveData.querySelector('span');
    if (span) span.textContent = hasProgress ? 'BORRAR PROGRESO GUARDADO' : 'SIN DATOS GUARDADOS';
  }
  if (btnResetCampaign) {
    btnResetCampaign.classList.remove('confirm-armed');
    const rSpan = btnResetCampaign.querySelector('span');
    if (rSpan) rSpan.textContent = 'REINICIAR CAMPAÑA';
  }
  syncMinimapBtnLabel();

  const resolvedTab = isMenuOrigin ? 'system' : initialTab;
  uiManager.setSanctuaryTab(resolvedTab, getSanctuaryDeps());
}

function closeSanctuary() {
  if (!isSanctuaryOpen()) return;
  sanctuaryModalEl.classList.add('hidden');
  sanctuaryModalEl.classList.remove('is-main-menu-settings');
  uiManager.unmountSanctuary();

  if (sanctuaryOriginState === 'STATE_MENU') {
    stateManager.set('game_state', 'STATE_MENU');
    uiManager.setGameState('STATE_MENU');
    if (mainMenuEl) {
      mainMenuEl.classList.add('menu-cover-active');
      mainMenuEl.classList.remove('hidden');
    }
  } else {
    stateManager.set('game_state', 'STATE_PLAYING');
    uiManager.setGameState('STATE_PLAYING');
    engine.resume();
  }
}

function toggleSanctuaryTab(tabName) {
  if (isSanctuaryOpen()) {
    if (uiManager.activeSanctuaryTab === tabName) {
      closeSanctuary();
    } else {
      uiManager.setSanctuaryTab(tabName, getSanctuaryDeps());
    }
  } else {
    openSanctuary(tabName);
  }
}

// Registrar hook para que el Altar del Santuario ([E]) abra directamente el Árbol de Habilidades
stateManager.set('open_sanctuary_hook', (tab = 'skills') => {
  openSanctuary(tab);
});

function isArtisanShopOpen() {
  return !!(artisanShopModalEl && !artisanShopModalEl.classList.contains('hidden'));
}

function openShowcaseOverlay(kind, extra = {}) {
  if (tutorialGuideState.active || isSanctuaryOpen()) return;
  const wasPlaying = _pauseForOverlay(`showcase_${kind}`);
  const ok = showcaseController.open(kind, {
    equipmentManager,
    progressionManager,
    skillTreeManager,
    artisanSystem,
    restSystem,
    applyKarmaPropRules: () => applyKarmaPropRules(currentLevelData),
    worldClock,
    journalSystem,
    audioManager,
    qteEngine,
    player,
    stateManager,
    uiManager,
    ...extra
  }, () => {
    _resumeFromOverlay(wasPlaying, `showcase_${kind}`);
  });
  if (!ok) _resumeFromOverlay(wasPlaying, `showcase_${kind}`);
}

function openArtisanShop(npc) {
  if (!npc || tutorialGuideState.active) return;
  if (npc.role === 'blacksmith') {
    openShowcaseOverlay('forge', { npc });
    return;
  }
  if (npc.role === 'alchemist' && showcaseController._factories.has('apothecary')) {
    openShowcaseOverlay('apothecary', { npc });
    return;
  }
  if (!artisanShopModalEl) return;
  const current = stateManager.get('game_state');
  if (current === 'STATE_CINEMATIC' || current === 'STATE_MENU') return;
  if (isSanctuaryOpen()) return;

  if (current === 'STATE_PLAYING') {
    stateManager.set('game_state', 'STATE_PAUSED');
    uiManager.setGameState('STATE_PAUSED');
    engine.pause(true);
  }
  artisanShopModalEl.classList.remove('hidden');
  uiManager.renderArtisanShop(npc, artisanSystem, skillTreeManager, {
    player,
    stateManager,
    audioManager
  });
}

function closeArtisanShop() {
  if (!isArtisanShopOpen()) return;
  artisanShopModalEl.classList.add('hidden');
  stateManager.set('game_state', 'STATE_PLAYING');
  uiManager.setGameState('STATE_PLAYING');
  engine.resume();
}

function _pauseForOverlay(key = 'modal') {
  const current = stateManager.get('game_state');
  if (current === 'STATE_PLAYING') {
    stateManager.set('game_state', 'STATE_PAUSED');
    uiManager.setGameState('STATE_PAUSED');
    overlayController.acquire(key, true);
    engine.pause(true);
    return true;
  }
  return false;
}

function _resumeFromOverlay(wasPlaying, key = 'modal') {
  overlayController.release(key);
  if (!wasPlaying) return;
  if (!isSanctuaryOpen() && !isArtisanShopOpen() && !isWorldMapOpen() && !overlayController.hasActiveOverlay()) {
    stateManager.set('game_state', 'STATE_PLAYING');
    uiManager.setGameState('STATE_PLAYING');
    engine.resume();
  }
}

function showMilestoneShowcaseOverlay(opts = {}) {
  const wasPlaying = _pauseForOverlay('milestone');
  milestoneShowcase.show({
    ...opts,
    isMobile: opts.isMobile ?? inputManager.shouldShowTouchControls,
    onClose: () => {
      _resumeFromOverlay(wasPlaying, 'milestone');
      if (typeof opts.onClose === 'function') opts.onClose();
    }
  });
}

function openFullscreenJournalOverlay(opts = {}) {
  if (isSanctuaryOpen()) closeSanctuary();
  const wasPlaying = _pauseForOverlay('journal');
  unchartedJournalOverlay.open({
    journalSystem,
    worldClock,
    audioManager,
    isMobile: inputManager.shouldShowTouchControls,
    targetId: opts.targetId || null,
    startAtEnd: Boolean(opts.startAtEnd),
    onClose: () => {
      _resumeFromOverlay(wasPlaying, 'journal');
      if (typeof opts.onClose === 'function') opts.onClose();
    }
  });
}

function openObjectMenuOverlay(cfg = {}) {
  const wasPlaying = _pauseForOverlay('object_menu');
  objectActionModal.open({
    ...cfg,
    onClose: () => {
      _resumeFromOverlay(wasPlaying, 'object_menu');
      if (typeof cfg.onClose === 'function') cfg.onClose();
    }
  });
}

function startCaveMinigameOverlay(caveId, onComplete) {
  const wasPlaying = _pauseForOverlay('cave_minigame');
  caveMinigameOverlay.start({
    caveId,
    audioManager,
    qteEngine,
    isMobile: inputManager.shouldShowTouchControls,
    onComplete: (success) => {
      _resumeFromOverlay(wasPlaying, 'cave_minigame');
      if (typeof onComplete === 'function') onComplete(success);
    }
  });
}

function triggerBossClimaxSequence(boss, accent, onFinish) {
  const wasPlaying = _pauseForOverlay('boss_climax');
  bossClimaxOverlay.start({
    bossName: boss?.name || 'Guardián Regional',
    accent: accent || '#FB923C',
    audioManager,
    qteEngine,
    isMobile: inputManager.shouldShowTouchControls,
    onFinish: (result) => {
      _resumeFromOverlay(wasPlaying, 'boss_climax');
      // Recompensa graduada en cristales físicos de Esencia y Resonancia de Combate
      if (result && boss && essenceOrbSystem) {
        const gradeBonus = result.grade === 'gold' ? 18 : result.grade === 'silver' ? 10 : 4;
        if (result.grade === 'gold') essenceOrbSystem.addResonance(2, stateManager);
        else if (result.grade === 'silver') essenceOrbSystem.addResonance(1, stateManager);
        essenceOrbSystem.spawnBurst(
          boss.pos.x + boss.width * 0.5,
          boss.pos.y + boss.height * 0.5,
          gradeBonus,
          { applyResonance: true, sourceLabel: `Clímax (${String(result.grade || 'bronce').toUpperCase()})` }
        );
      }
      if (typeof onFinish === 'function') onFinish(result);
    }
  });
}

stateManager.set('open_fullscreen_journal_hook', (opts = {}) => {
  openFullscreenJournalOverlay(opts);
});

addTouchClick(btnCloseArtisan, () => closeArtisanShop());
addTouchClick(btnCloseArtisanX, () => closeArtisanShop());
if (artisanShopModalEl) {
  artisanShopModalEl.addEventListener('click', (e) => {
    if (e.target === artisanShopModalEl) closeArtisanShop();
  });
}

// =========================================================================
// MAPA REGIONAL INTERACTIVO EN TAMAÑO COMPLETO (#world-map-modal, [M])
// =========================================================================
const worldMapViewState = {
  zoom: 1.0,
  panX: 0,
  panY: 0,
  selectedIndex: -1,
  filterCategory: 'all',
  customPin: null,
  lastSubRegionId: null,
  lastRenderMeta: null,
  isPanning: false,
  dragMoved: false,
  startX: 0,
  startY: 0,
  origPanX: 0,
  origPanY: 0,
  isPinching: false,
  pinchDist: 0,
  pinchZoom: 1.0
};

function _isMapTouchSession() {
  return Boolean((inputManager && inputManager.shouldShowTouchControls) || isTouchDevice);
}

function isWorldMapOpen() {
  return !!(worldMapModalEl && !worldMapModalEl.classList.contains('hidden'));
}

function _collectWorldMapMarkers() {
  _worldMapMarkers.length = 0;
  let activeTowers = 0;
  let totalTowers = 0;
  let completedMonuments = 0;
  let totalMonuments = 0;
  let completedTrials = 0;
  let totalTrials = 0;
  const isTouch = _isMapTouchSession();

  const pushMarker = (x, y, kind, color, title, desc, category = '', canFastTravel = false) => {
    const idx = _worldMapMarkers.length;
    let slot = _worldMapMarkerPool[idx];
    if (!slot) {
      slot = { x: 0, y: 0, kind: '', color: '', title: '', desc: '', category: '', canFastTravel: false, sx: 0, sy: 0, hitRadius: 0 };
      _worldMapMarkerPool[idx] = slot;
    }
    slot.x = x;
    slot.y = y;
    slot.kind = kind;
    slot.color = color || '';
    slot.title = title || '';
    slot.desc = formatControlPrompts(desc || '', isTouch);
    slot.category = category || '';
    slot.canFastTravel = Boolean(canFastTravel);
    slot.sx = 0;
    slot.sy = 0;
    slot.hitRadius = 0;
    _worldMapMarkers.push(slot);
  };

  // Indexar entidades montadas actualmente por su UID real de chunk (`_chunkUid`) para estado y posición en vivo
  const mountedProps = new Map();
  const mountedNpcs = new Map();
  const mountedById = new Map();
  const curProps = entityManager.getByTag('prop');
  for (let i = 0; i < curProps.length; i++) {
    const pid = curProps[i]?.propId || curProps[i]?._chunkUid;
    if (pid) mountedProps.set(pid, curProps[i]);
  }
  const curNpcs = entityManager.getByTag('npc');
  for (let i = 0; i < curNpcs.length; i++) {
    const nid = curNpcs[i]?._chunkUid || curNpcs[i]?.id;
    if (nid) mountedNpcs.set(nid, curNpcs[i]);
  }
  const curEnemies = entityManager.getByTag('enemy');
  for (let i = 0; i < curEnemies.length; i++) {
    const uid = curEnemies[i]?._chunkUid || curEnemies[i]?.uid || curEnemies[i]?.enemyId;
    if (uid) mountedById.set(uid, curEnemies[i]);
  }

  const levelProps = Array.isArray(currentLevelData?.props) ? currentLevelData.props : [];
  for (let i = 0; i < levelProps.length; i++) {
    const p = levelProps[i];
    if (!p) continue;
    const pid = p.id;
    const live = pid ? mountedProps.get(pid) : null;
    const mem = pid ? chunkManager.entityMemory.get(pid) : null;
    const isDead = live ? live.isDead : Boolean(mem?.isDead);
    const isConsumed = live ? live.isConsumed : Boolean(mem?.isConsumed);
    const linkedDone = Boolean(pid && progressionManager.areRequirementsMet(currentWorldKey, [pid]));
    const isActivated = live ? live.isActivated : Boolean(mem?.isActivated || linkedDone);
    if (isDead) continue;

    let w = 48; let h = 48;
    if (p.propType === 'world_portal') { w = 76; h = 76; }
    else if (p.propType === 'watchtower') { w = 64; h = 120; }
    else if (p.propType === 'sanctuary_altar') { w = 76; h = 102; }
    else if (p.propType === 'relic_pedestal' || p.propType === 'weapon_shrine') { w = 56; h = 68; }
    else if (p.propType === 'runic_gate') { w = 72; h = 68; }

    const cx = p.x + w * 0.5;
    const cy = p.y + h * 0.5;

    if (p.propType === 'watchtower') {
      totalTowers++;
      if (isActivated) activeTowers++;
      pushMarker(
        cx, cy,
        isActivated ? 'watchtower_active' : 'watchtower',
        p.runeColor || '#D4A349',
        p.label || 'Atalaya Vigía',
        isActivated ? 'Atalaya sincronizada · haz clic en VIAJE RÁPIDO para trasladarte aquí.' : 'Atalaya sin sincronizar · acércate y pulsa [E] para cartografiar el sector.',
        'travel',
        isActivated
      );
    } else if (p.propType === 'world_portal') {
      const sealed = Array.isArray(p.sealedBy) && p.sealedBy.length > 0 && !progressionManager.areRequirementsMet(currentWorldKey, p.sealedBy);
      pushMarker(
        cx, cy, 'portal', p.portalColor || '#38BDF8',
        `Portal: ${p.worldLabel || 'Región Vecina'}`,
        sealed ? (p.sealedHint || 'Sellado hasta derrotar al Guardián de esta región.') : 'Portal dimensional abierto [E].',
        'travel',
        false
      );
    } else if (p.propType === 'relic_pedestal' && !isConsumed) {
      pushMarker(
        cx, cy, 'rel_sanctuary', '#38BDF8',
        `Núcleo de ${p.grantsElement || 'Reliquia'}`,
        'Pedestal elemental del Guantelete Ancestral.',
        'monuments',
        false
      );
    } else if (p.propType === 'sanctuary_altar') {
      const altarFast = Boolean(isActivated || currentWorldKey === 'cave_exit_intro');
      pushMarker(
        cx, cy, 'altar', '#D4A349',
        p.label || 'Altar del Santuario',
        altarFast ? 'Altar sintonizado · restaura vitalidad, abre Santuario [E] y permite Viaje Rápido.' : 'Restaura vitalidad y abre el Árbol de Habilidades [E].',
        'travel',
        altarFast
      );
    } else if (p.propType === 'weapon_shrine' && !isConsumed) {
      pushMarker(
        cx, cy, 'rel_sanctuary', '#EAB308',
        p.label || 'Relicario de Temple',
        'Consagra un encantamiento o escudo permanente.',
        'monuments',
        false
      );
    } else if (p.propType === 'broken_statue') {
      totalMonuments++;
      if (isActivated) completedMonuments++;
      pushMarker(
        cx, cy,
        isActivated ? 'monument_done' : 'monument_pending',
        '#D4A349',
        p.label || 'Estatua de Voto Antiguo',
        isActivated ? 'Voto regional consagrado · acércate [E] para alternar pactos.' : 'Monumento caído · examina [E] para despertar su Voto de Centinela.',
        'monuments',
        false
      );
    } else if (p.propType === 'rusted_greatsword') {
      totalMonuments++;
      const done = Boolean(isActivated || isConsumed || linkedDone);
      if (done) completedMonuments++;
      pushMarker(
        cx, cy,
        done ? 'monument_done' : 'monument_pending',
        '#D4A349',
        p.label || 'Espadón de Eco Antiguo',
        done ? 'Campeón de Eco superado · sello reclamado.' : 'Desafía al Campeón de Eco [E] para ganar un Sello de Maestría.',
        'monuments',
        false
      );
    } else if (p.propType === 'runic_obelisk') {
      totalMonuments++;
      const worldObs = progressionManager.harmonizedObelisks?.[currentWorldKey];
      const done = Boolean(isActivated || linkedDone || (pid && Array.isArray(worldObs) && worldObs.includes(pid)));
      if (done) completedMonuments++;
      pushMarker(
        cx, cy,
        done ? 'monument_done' : 'monument_pending',
        '#38BDF8',
        p.label || 'Obelisco de Triangulación',
        done ? 'Obelisco armonizado (contabilizado para Triangulación 3/3).' : 'Obelisco latente · armoniza [E] para despertar bonos de Triangulación 3/3.',
        'monuments',
        false
      );
    } else if (p.propType === 'horde_totem') {
      totalTrials++;
      const medal = pid && progressionManager.getTrialMedal ? progressionManager.getTrialMedal(currentWorldKey, pid) : null;
      const done = Boolean(isActivated || isConsumed || medal || linkedDone);
      if (done) completedTrials++;
      const medalTag = medal ? ` · Medalla ${medal.toUpperCase()}` : '';
      pushMarker(
        cx, cy,
        done ? 'trial_done' : 'trial_pending',
        done ? '#34D399' : '#FB923C',
        p.label || 'Tótem de Prueba Regional',
        done ? `Prueba superada${medalTag}. Puedes reintentar para mejorar tiempo o marca.` : 'Inicia 3 oleadas tácticas [E] para obtener Esencia y Sello de Maestría.',
        'combat',
        false
      );
    } else if (p.propType === 'runic_gate') {
      const sealed = Array.isArray(p.sealedBy) && p.sealedBy.length > 0 && !progressionManager.areRequirementsMet(currentWorldKey, p.sealedBy);
      if (sealed) {
        pushMarker(
          cx, cy, 'gate_locked', '#E11D48',
          'Compuerta Rúnica Sellada',
          p.sealedHint || 'Activa los mecanismos enlazados de la zona para abrirla.',
          'monuments',
          false
        );
      }
    }
  }

  const levelEntities = Array.isArray(currentLevelData?.entities) ? currentLevelData.entities : [];
  for (let i = 0; i < levelEntities.length; i++) {
    const e = levelEntities[i];
    if (!e) continue;
    if (e.type === 'npc') {
      const liveNpc = e.id ? mountedNpcs.get(e.id) : null;
      const memNpc = e.id ? chunkManager.entityMemory.get(e.id) : null;
      if (liveNpc ? liveNpc.isDead : Boolean(memNpc?.isDead)) continue;
      const nx = liveNpc ? (liveNpc.pos.x + liveNpc.width * 0.5) : (e.x + 16);
      const ny = liveNpc ? (liveNpc.pos.y + liveNpc.height * 0.5) : (e.y + 16);
      const isUnderThreat = liveNpc ? liveNpc.isUnderThreat : false;
      const isRescued = liveNpc ? liveNpc.rescueCompleted : Boolean(memNpc?.rescueCompleted);
      const isArtisan = e.role === 'blacksmith' || e.role === 'alchemist';
      pushMarker(
        nx, ny,
        isArtisan ? 'artisan' : 'npc',
        isUnderThreat ? '#EF4444' : isArtisan ? '#D4A349' : '#34D399',
        e.name || 'Habitante',
        e.role === 'blacksmith' ? 'Herrero del Gremio · Forja mejoras [E]'
          : e.role === 'alchemist' ? 'Mago Alquimista · Pociones y Esencia [E]'
            : (e.role === 'rescue' || e.rescueTag)
              ? (isRescued ? 'Aliado rescatado · agradece tu ayuda [E]' : isUnderThreat ? '¡Aliado bajo amenaza! Derrota o haz parry al atacante' : 'Aliado en la región · acércate [E]')
              : 'Habitante / Sabio de la región',
        'travel',
        false
      );
    } else if (e.type === 'enemy') {
      const uid = e.id || null;
      const liveEn = uid ? mountedById.get(uid) : null;
      const memEn = uid ? chunkManager.entityMemory.get(uid) : null;
      const isDeadEn = liveEn ? liveEn.isDead : Boolean(memEn?.isDead);
      if (isDeadEn) continue;
      const ex = liveEn ? (liveEn.pos.x + liveEn.width * 0.5) : (e.x + (e.worldSeal ? 22 : e.isMiniBoss ? 20 : 16));
      const ey = liveEn ? (liveEn.pos.y + liveEn.height * 0.5) : (e.y + (e.worldSeal ? 22 : e.isMiniBoss ? 20 : 16));
      if (e.worldSeal) {
        pushMarker(ex, ey, 'boss', '#E11D48', e.name || 'Guardián Regional', 'Guardián principal de la región (custodia el Portal).', 'combat', false);
      } else if (e.isMiniBoss) {
        pushMarker(ex, ey, 'miniboss', '#FB923C', e.name || 'Subjefe', 'Subjefe regional (custodia sellos y alas laterales).', 'combat', false);
      } else {
        const isAlerted = Boolean(liveEn && (liveEn.aiState === 'CHASE' || liveEn.aiState === 'ATTACK' || liveEn.aiState === 'TELEGRAPH'));
        pushMarker(ex, ey, isAlerted ? 'alerted' : 'enemy', isAlerted ? '#FACC15' : '#EF4444', e.name || 'Enemigo', 'Patrulla enemiga activa.', 'combat', false);
      }
    }
  }

  // Incluir retadores espejo dinámicos vivos invocados al reclamar núcleos elementales
  for (let i = 0; i < curEnemies.length; i++) {
    const en = curEnemies[i];
    if (!en || en.isDead || typeof en.hasTag !== 'function' || !en.hasTag('power_rival')) continue;
    pushMarker(
      en.pos.x + en.width * 0.5,
      en.pos.y + en.height * 0.5,
      'miniboss',
      '#38BDF8',
      en.name || 'Retador Espejo',
      'Portador elemental que pone a prueba el poder recién despertado.',
      'combat',
      false
    );
  }

  // Cerraduras elementales recordadas automáticamente al inspeccionarlas sin poder
  const worldLocks = progressionManager.rememberedLocks?.[currentWorldKey];
  if (Array.isArray(worldLocks)) {
    for (let i = 0; i < worldLocks.length; i++) {
      const lk = worldLocks[i];
      if (!lk) continue;
      const el = String(lk.requiredElement || lk.element || 'Fuego');
      const lockKind = el === 'Raíces' || el === 'Plantas'
        ? 'lock_raices'
        : el === 'Cinética' || el === 'Embestida'
          ? 'lock_kinetic'
          : el === 'Éter'
            ? 'lock_eter'
            : 'lock_fuego';
      pushMarker(
        lk.x, lk.y,
        lockKind,
        '#D4A349',
        `Sello de ${el}`,
        lk.hint || `Requiere poder elemental de ${el} para abrirse.`,
        'monuments',
        false
      );
    }
  }

  // Rumores de exploradores locales registrados al hablar con NPCs
  const worldRumors = progressionManager.mapRumors?.[currentWorldKey];
  if (Array.isArray(worldRumors)) {
    for (let i = 0; i < worldRumors.length; i++) {
      const rm = worldRumors[i];
      if (!rm) continue;
      pushMarker(
        rm.x, rm.y,
        'rumor',
        '#D4A349',
        `Rumor: ${rm.title || 'Secreto Regional'}`,
        rm.hint || 'Pista revelada por un explorador de la región.',
        'monuments',
        false
      );
    }
  }

  // Baliza personalizada del jugador
  if (worldMapViewState.customPin && worldMapViewState.customPin.worldKey === currentWorldKey) {
    const pin = worldMapViewState.customPin;
    pushMarker(
      pin.x, pin.y,
      'custom_pin',
      '#EAB308',
      pin.label || 'Baliza de Santi',
      'Marcador manual activo en tu brújula superior.',
      'travel',
      false
    );
  }

  if (_compassObjectiveX !== null && _compassObjectiveY !== null) {
    pushMarker(
      _compassObjectiveX, _compassObjectiveY,
      'objective', _compassObjectiveColor || '#EAB308',
      'Objetivo Activo',
      stateManager.get('level_objective') || 'Objetivo actual de la misión.',
      'travel',
      false
    );
  }

  return { activeTowers, totalTowers, completedMonuments, totalMonuments, completedTrials, totalTrials };
}

function _updateWorldMapPoiActions(selectedMarker) {
  if (btnWorldMapTravel) {
    btnWorldMapTravel.classList.toggle('hidden', !(selectedMarker && selectedMarker.canFastTravel));
  }
  if (btnWorldMapPin) {
    const hasSel = Boolean(selectedMarker);
    btnWorldMapPin.classList.toggle('hidden', !hasSel);
    if (hasSel) {
      const curPin = worldMapViewState.customPin;
      const isPinMatch = Boolean(
        curPin &&
        curPin.worldKey === currentWorldKey &&
        (selectedMarker.kind === 'custom_pin' || Math.hypot(curPin.x - selectedMarker.x, curPin.y - selectedMarker.y) < 24)
      );
      btnWorldMapPin.textContent = isPinMatch ? 'QUITAR BALIZA' : 'FIJAR BALIZA';
    }
  }
}

function _fastTravelToMarker(marker) {
  if (!marker || !marker.canFastTravel || !player) return false;
  const activeBossClose = entityManager.getByTag('enemy').some((en) => (
    en && !en.isDead && en.isBoss &&
    (en.aiState === 'CHASE' || en.aiState === 'ATTACK' || en.aiState === 'TELEGRAPH') &&
    Math.hypot(en.pos.x - player.pos.x, en.pos.y - player.pos.y) < 260
  ));
  if ((waveManager.isStarted && waveManager.state !== 'IDLE' && waveManager.state !== 'VICTORY') || activeBossClose) {
    if (worldMapPoiInfoEl) {
      worldMapPoiInfoEl.textContent = 'No puedes usar Viaje Rápido en pleno combate de Jefe o Prueba.';
    }
    return false;
  }
  closeWorldMapModal();
  let destX = marker.x - player.width * 0.5;
  let destY = marker.y + 32;
  if (physicsSystem && typeof physicsSystem.isSolidAt === 'function' && tilemap) {
    if (physicsSystem.isSolidAt(destX + player.width * 0.5, destY + player.height * 0.5)) {
      destY = marker.y - 44;
    }
  }
  if (physicsSystem && typeof physicsSystem.moveWithCollisions === 'function') {
    const safe = physicsSystem.moveWithCollisions(player, destX, destY);
    destX = safe.x;
    destY = safe.y;
  }
  player.pos.set(destX, destY);
  player.velocity.set(0, 0);
  _playerCenterCache.x = Math.round(player.pos.x) + player.width * 0.5;
  _playerCenterCache.y = Math.round(player.pos.y) + player.height * 0.5;
  playerLight.x = _playerCenterCache.x;
  playerLight.y = _playerCenterCache.y;
  camera.snapTo(_playerCenterCache);
  chunkManager.update(camera.getVisibleWorldBounds(64), 0, true);
  minimapRenderer.revealAroundWorldPos(_playerCenterCache.x, _playerCenterCache.y, 7);
  if (currentWorldKey && !_isPlaytestingLevel && currentWorldKey !== '__editor_playtest__') {
    worldMemoryStore.save(currentWorldKey, chunkManager.exportMemory());
    worldMemoryStore.saveMinimapMask(currentWorldKey, minimapRenderer.exportExploredMask());
    worldMemoryStore.persistNow();
  }
  if (vfxRenderer && typeof vfxRenderer.spawnImpact === 'function') {
    vfxRenderer.spawnImpact('parry_spark', _playerCenterCache.x, _playerCenterCache.y, { radius: 34, duration: 0.42 });
  }
  if (audioManager && typeof audioManager.playRunicResonance === 'function') {
    audioManager.playRunicResonance();
  }
  stateManager.set('active_dialogue', {
    speaker: 'VIAJE RÚNICO',
    text: `Traslado completado hacia ${marker.title || 'punto sintonizado'}.`,
    timer: 2.5
  });
  return true;
}

function renderWorldMapModal() {
  if (!worldMapCanvasEl || !player || !tilemap) return;
  const vpW = Math.max(480, Math.round(worldMapViewportEl?.clientWidth || 960));
  const vpH = Math.max(280, Math.round(worldMapViewportEl?.clientHeight || 500));
  if (worldMapCanvasEl.width !== vpW || worldMapCanvasEl.height !== vpH) {
    worldMapCanvasEl.width = vpW;
    worldMapCanvasEl.height = vpH;
  }

  const isTouch = _isMapTouchSession();
  const { activeTowers, totalTowers, completedMonuments, totalMonuments, completedTrials, totalTrials } = _collectWorldMapMarkers();
  const res = minimapRenderer.renderFullMap(worldMapCanvasEl, {
    playerX: player.pos.x + player.width * 0.5,
    playerY: player.pos.y + player.height * 0.5,
    playerFacing: player.facing || 'down',
    markers: _worldMapMarkers,
    subRegions: currentLevelData?.subRegions || [],
    filterCategory: worldMapViewState.filterCategory || 'all',
    zoom: worldMapViewState.zoom,
    panX: worldMapViewState.panX,
    panY: worldMapViewState.panY,
    selectedIndex: worldMapViewState.selectedIndex
  });
  worldMapViewState.lastRenderMeta = res;

  if (worldMapTitleEl) {
    worldMapTitleEl.textContent = (currentWorldMeta?.name || currentLevelData?.name || 'MAPA REGIONAL').toUpperCase();
  }
  if (worldMapSubtitleEl) {
    const rawSub = isTouch
      ? `${currentLevelData?.cols || tilemap.cols}×${currentLevelData?.rows || tilemap.rows} losetas · Arrastra o pellizca; toca un símbolo para Viaje Rápido o Baliza.`
      : `${currentLevelData?.cols || tilemap.cols}×${currentLevelData?.rows || tilemap.rows} losetas · Arrastra para mover, clic en POI para Viaje Rápido, clic derecho fija Baliza.`;
    worldMapSubtitleEl.textContent = rawSub;
  }
  if (worldMapExploredPctEl) {
    worldMapExploredPctEl.textContent = `${res.exploredPct}%`;
  }
  if (worldMapTowersCountEl) {
    worldMapTowersCountEl.textContent = `${activeTowers} / ${totalTowers}`;
  }
  if (worldMapMonumentsCountEl) {
    worldMapMonumentsCountEl.textContent = `${completedMonuments} / ${totalMonuments}`;
  }
  if (worldMapTrialsCountEl) {
    worldMapTrialsCountEl.textContent = `${completedTrials} / ${totalTrials}`;
  }
  if (worldMapFiltersEl) {
    const btns = worldMapFiltersEl.querySelectorAll('.world-map-filter-btn');
    for (let i = 0; i < btns.length; i++) {
      btns[i].classList.toggle('is-active', btns[i].dataset.mapFilter === worldMapViewState.filterCategory);
    }
  }
  const selMarker =
    worldMapViewState.selectedIndex >= 0 && worldMapViewState.selectedIndex < _worldMapMarkers.length
      ? _worldMapMarkers[worldMapViewState.selectedIndex]
      : null;
  _updateWorldMapPoiActions(selMarker);
  if (btnWorldMapReset) {
    btnWorldMapReset.textContent = `${worldMapViewState.zoom.toFixed(1)}x`;
  }
  if (btnCloseWorldMap) {
    btnCloseWorldMap.textContent = isTouch ? 'CERRAR MAPA' : 'CERRAR MAPA [M]';
  }
}

function openWorldMapModal() {
  if (!worldMapModalEl || tutorialGuideState.active) return;
  const curState = stateManager.get('game_state');
  if (curState === 'STATE_CINEMATIC' || curState === 'STATE_MENU' || !worldInitialized || !player) return;

  if (isSanctuaryOpen()) {
    sanctuaryModalEl.classList.add('hidden');
    sanctuaryModalEl.classList.remove('is-main-menu-settings');
    uiManager.unmountSanctuary();
  }
  if (isArtisanShopOpen()) {
    artisanShopModalEl.classList.add('hidden');
  }

  if (curState === 'STATE_PLAYING') {
    stateManager.set('game_state', 'STATE_PAUSED');
    uiManager.setGameState('STATE_PAUSED');
    engine.pause(true);
  }

  worldMapViewState.zoom = 1.0;
  worldMapViewState.panX = 0;
  worldMapViewState.panY = 0;
  worldMapViewState.selectedIndex = -1;
  if (worldMapPoiInfoEl) {
    worldMapPoiInfoEl.textContent = formatControlPrompts(
      'Explora la región, sintoniza Atalayas [E] para Viaje Rápido o clic derecho para fijar una Baliza.',
      _isMapTouchSession()
    );
  }
  worldMapModalEl.classList.remove('hidden');
  renderWorldMapModal();
  if (audioManager && typeof audioManager.playRunicResonance === 'function') {
    audioManager.playRunicResonance();
  }
}

function closeWorldMapModal() {
  if (!isWorldMapOpen()) return;
  if (currentWorldKey && !_isPlaytestingLevel && currentWorldKey !== '__editor_playtest__') {
    worldMemoryStore.saveMinimapMask(currentWorldKey, minimapRenderer.exportExploredMask());
    worldMemoryStore.persistNow();
  }
  worldMapModalEl.classList.add('hidden');
  stateManager.set('game_state', 'STATE_PLAYING');
  uiManager.setGameState('STATE_PLAYING');
  engine.resume();
}

function _clampWorldMapPan() {
  if (worldMapViewState.zoom <= 1.01) {
    worldMapViewState.panX = 0;
    worldMapViewState.panY = 0;
    return;
  }
  const cw = worldMapCanvasEl?.width || 960;
  const ch = worldMapCanvasEl?.height || 500;
  const cols = tilemap?.cols || 112;
  const rows = tilemap?.rows || 52;
  const pad = 20;
  const availW = Math.max(64, cw - pad * 2);
  const availH = Math.max(64, ch - pad * 2);
  const fitScale = Math.min(availW / cols, availH / rows) * worldMapViewState.zoom;
  const drawW = cols * fitScale;
  const drawH = rows * fitScale;
  const maxPanX = Math.max(0, (drawW - availW) * 0.5);
  const maxPanY = Math.max(0, (drawH - availH) * 0.5);
  worldMapViewState.panX = Math.max(-maxPanX, Math.min(maxPanX, worldMapViewState.panX));
  worldMapViewState.panY = Math.max(-maxPanY, Math.min(maxPanY, worldMapViewState.panY));
}

function _zoomWorldMapAt(nextZoom, clientX = null, clientY = null) {
  const prevZoom = worldMapViewState.zoom;
  const clampedZoom = Math.max(1.0, Math.min(3.0, Number(nextZoom.toFixed(2))));
  if (clampedZoom <= 1.01) {
    worldMapViewState.zoom = 1.0;
    worldMapViewState.panX = 0;
    worldMapViewState.panY = 0;
    renderWorldMapModal();
    return;
  }
  if (clientX !== null && clientY !== null && worldMapCanvasEl) {
    const rect = worldMapCanvasEl.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      const sx = ((clientX - rect.left) / rect.width) * worldMapCanvasEl.width;
      const sy = ((clientY - rect.top) / rect.height) * worldMapCanvasEl.height;
      const dcx = sx - worldMapCanvasEl.width * 0.5;
      const dcy = sy - worldMapCanvasEl.height * 0.5;
      const ratio = clampedZoom / Math.max(1.0, prevZoom);
      worldMapViewState.panX = dcx - (dcx - worldMapViewState.panX) * ratio;
      worldMapViewState.panY = dcy - (dcy - worldMapViewState.panY) * ratio;
    }
  }
  worldMapViewState.zoom = clampedZoom;
  _clampWorldMapPan();
  renderWorldMapModal();
}

function _selectWorldMapPoiAtClient(clientX, clientY) {
  if (!worldMapCanvasEl) return;
  const rect = worldMapCanvasEl.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return;
  const sx = ((clientX - rect.left) / rect.width) * worldMapCanvasEl.width;
  const sy = ((clientY - rect.top) / rect.height) * worldMapCanvasEl.height;

  let bestIdx = -1;
  let bestDistSq = 22 * 22;
  for (let i = 0; i < _worldMapMarkers.length; i++) {
    const m = _worldMapMarkers[i];
    if (!m || m.hitRadius <= 0) continue;
    const dx = sx - m.sx;
    const dy = sy - m.sy;
    const d2 = dx * dx + dy * dy;
    if (d2 <= bestDistSq) {
      bestDistSq = d2;
      bestIdx = i;
    }
  }

  worldMapViewState.selectedIndex = bestIdx;
  if (worldMapPoiInfoEl) {
    if (bestIdx >= 0) {
      const sel = _worldMapMarkers[bestIdx];
      worldMapPoiInfoEl.textContent = `${sel.title} — ${sel.desc}`;
    } else {
      worldMapPoiInfoEl.textContent = formatControlPrompts(
        'Explora la región o sincroniza Atalayas [E] para revelar sectores lejanos.',
        _isMapTouchSession()
      );
    }
  }
  renderWorldMapModal();
}

function _centerWorldMapOnPlayer() {
  if (!player || !tilemap || !worldMapCanvasEl) return;
  if (worldMapViewState.zoom < 1.7) worldMapViewState.zoom = 1.75;
  const cw = worldMapCanvasEl.width;
  const ch = worldMapCanvasEl.height;
  const pad = 20;
  const fitScale = Math.min((cw - pad * 2) / tilemap.cols, (ch - pad * 2) / tilemap.rows) * worldMapViewState.zoom;
  const pTileX = (player.pos.x + player.width * 0.5) / tilemap.tileSize;
  const pTileY = (player.pos.y + player.height * 0.5) / tilemap.tileSize;
  worldMapViewState.panX = (tilemap.cols * 0.5 - pTileX) * fitScale;
  worldMapViewState.panY = (tilemap.rows * 0.5 - pTileY) * fitScale;
  _clampWorldMapPan();
  renderWorldMapModal();
}

addTouchClick(btnCloseWorldMap, () => closeWorldMapModal());
addTouchClick(btnCloseWorldMapX, () => closeWorldMapModal());
addTouchClick(btnCodexOpenMap, () => openWorldMapModal());

addTouchClick(btnWorldMapZoomIn, () => {
  _zoomWorldMapAt(worldMapViewState.zoom + 0.35);
});
addTouchClick(btnWorldMapZoomOut, () => {
  _zoomWorldMapAt(worldMapViewState.zoom - 0.35);
});
addTouchClick(btnWorldMapReset, () => {
  _zoomWorldMapAt(1.0);
});
addTouchClick(btnWorldMapCenter, () => {
  _centerWorldMapOnPlayer();
});

if (btnWorldMapTravel) {
  addTouchClick(btnWorldMapTravel, () => {
    const sel =
      worldMapViewState.selectedIndex >= 0 && worldMapViewState.selectedIndex < _worldMapMarkers.length
        ? _worldMapMarkers[worldMapViewState.selectedIndex]
        : null;
    if (sel) _fastTravelToMarker(sel);
  });
}

if (btnWorldMapPin) {
  addTouchClick(btnWorldMapPin, () => {
    const sel =
      worldMapViewState.selectedIndex >= 0 && worldMapViewState.selectedIndex < _worldMapMarkers.length
        ? _worldMapMarkers[worldMapViewState.selectedIndex]
        : null;
    if (!sel) return;
    const curPin = worldMapViewState.customPin;
    const isMatch = Boolean(
      curPin &&
      curPin.worldKey === currentWorldKey &&
      (sel.kind === 'custom_pin' || Math.hypot(curPin.x - sel.x, curPin.y - sel.y) < 24)
    );
    worldMapViewState.customPin = isMatch
      ? null
      : { worldKey: currentWorldKey, x: sel.x, y: sel.y, label: sel.title || 'Baliza' };
    renderWorldMapModal();
  });
}

if (worldMapFiltersEl) {
  worldMapFiltersEl.addEventListener('click', (e) => {
    const btn = e.target && typeof e.target.closest === 'function' ? e.target.closest('.world-map-filter-btn') : null;
    if (!btn) return;
    const cat = btn.dataset.mapFilter || 'all';
    if (worldMapViewState.filterCategory === cat) return;
    worldMapViewState.filterCategory = cat;
    worldMapViewState.selectedIndex = -1;
    renderWorldMapModal();
  });
}

if (worldMapModalEl) {
  worldMapModalEl.addEventListener('click', (e) => {
    if (e.target === worldMapModalEl) closeWorldMapModal();
  });
}

if (worldMapViewportEl) {
  worldMapViewportEl.addEventListener('contextmenu', (e) => {
    if (!isWorldMapOpen() || !worldMapCanvasEl || !tilemap) return;
    if (e.target && typeof e.target.closest === 'function' && (e.target.closest('.world-map-toolbar') || e.target.closest('.world-map-filters'))) return;
    e.preventDefault();
    const meta = worldMapViewState.lastRenderMeta;
    if (!meta || !meta.scale) return;
    const rect = worldMapCanvasEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const sx = ((e.clientX - rect.left) / rect.width) * worldMapCanvasEl.width;
    const sy = ((e.clientY - rect.top) / rect.height) * worldMapCanvasEl.height;
    const wx = ((sx - meta.originX) / meta.scale) * (tilemap.tileSize || 32);
    const wy = ((sy - meta.originY) / meta.scale) * (tilemap.tileSize || 32);
    if (wx < 0 || wy < 0 || wx > tilemap.width || wy > tilemap.height) return;
    const curPin = worldMapViewState.customPin;
    if (curPin && curPin.worldKey === currentWorldKey && Math.hypot(curPin.x - wx, curPin.y - wy) < 42) {
      worldMapViewState.customPin = null;
    } else {
      worldMapViewState.customPin = { worldKey: currentWorldKey, x: Math.round(wx), y: Math.round(wy), label: 'Baliza de Santi' };
    }
    worldMapViewState.selectedIndex = -1;
    renderWorldMapModal();
  });

  worldMapViewportEl.addEventListener('wheel', (e) => {
    if (!isWorldMapOpen()) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.25 : -0.25;
    _zoomWorldMapAt(worldMapViewState.zoom + delta, e.clientX, e.clientY);
  }, { passive: false });

  worldMapViewportEl.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    if (!isWorldMapOpen() || (e.target && typeof e.target.closest === 'function' && (e.target.closest('.world-map-toolbar') || e.target.closest('.world-map-filters')))) return;
    worldMapViewState.isPanning = true;
    worldMapViewState.dragMoved = false;
    worldMapViewState.startX = e.clientX;
    worldMapViewState.startY = e.clientY;
    worldMapViewState.origPanX = worldMapViewState.panX;
    worldMapViewState.origPanY = worldMapViewState.panY;
    worldMapViewportEl.classList.add('is-panning');
  });

  window.addEventListener('mousemove', (e) => {
    if (!worldMapViewState.isPanning) return;
    const dx = e.clientX - worldMapViewState.startX;
    const dy = e.clientY - worldMapViewState.startY;
    if (Math.abs(dx) + Math.abs(dy) > 6) worldMapViewState.dragMoved = true;
    worldMapViewState.panX = worldMapViewState.origPanX + dx;
    worldMapViewState.panY = worldMapViewState.origPanY + dy;
    _clampWorldMapPan();
    renderWorldMapModal();
  });

  window.addEventListener('mouseup', (e) => {
    if (!worldMapViewState.isPanning) return;
    worldMapViewState.isPanning = false;
    worldMapViewportEl.classList.remove('is-panning');
    if (!worldMapViewState.dragMoved) {
      _selectWorldMapPoiAtClient(e.clientX, e.clientY);
    }
  });

  worldMapViewportEl.addEventListener('touchstart', (e) => {
    if (!isWorldMapOpen() || (e.target && typeof e.target.closest === 'function' && (e.target.closest('.world-map-toolbar') || e.target.closest('.world-map-filters')))) return;
    if (e.touches && e.touches.length >= 2) {
      const t0 = e.touches[0];
      const t1 = e.touches[1];
      worldMapViewState.isPinching = true;
      worldMapViewState.isPanning = false;
      worldMapViewState.dragMoved = true;
      worldMapViewState.pinchDist = Math.max(12, Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY));
      worldMapViewState.pinchZoom = worldMapViewState.zoom;
      return;
    }
    const t = e.touches && e.touches[0];
    if (!t) return;
    worldMapViewState.isPinching = false;
    worldMapViewState.isPanning = true;
    worldMapViewState.dragMoved = false;
    worldMapViewState.startX = t.clientX;
    worldMapViewState.startY = t.clientY;
    worldMapViewState.origPanX = worldMapViewState.panX;
    worldMapViewState.origPanY = worldMapViewState.panY;
  }, { passive: true });

  worldMapViewportEl.addEventListener('touchmove', (e) => {
    if (worldMapViewState.isPinching && e.touches && e.touches.length >= 2) {
      const t0 = e.touches[0];
      const t1 = e.touches[1];
      const dist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
      const midX = (t0.clientX + t1.clientX) * 0.5;
      const midY = (t0.clientY + t1.clientY) * 0.5;
      const factor = dist / Math.max(12, worldMapViewState.pinchDist);
      _zoomWorldMapAt(worldMapViewState.pinchZoom * factor, midX, midY);
      return;
    }
    if (!worldMapViewState.isPanning) return;
    const t = e.touches && e.touches[0];
    if (!t) return;
    const dx = t.clientX - worldMapViewState.startX;
    const dy = t.clientY - worldMapViewState.startY;
    if (Math.abs(dx) + Math.abs(dy) > 8) worldMapViewState.dragMoved = true;
    worldMapViewState.panX = worldMapViewState.origPanX + dx;
    worldMapViewState.panY = worldMapViewState.origPanY + dy;
    _clampWorldMapPan();
    renderWorldMapModal();
  }, { passive: true });

  worldMapViewportEl.addEventListener('touchend', (e) => {
    if (worldMapViewState.isPinching) {
      if (!e.touches || e.touches.length < 2) {
        worldMapViewState.isPinching = false;
      }
      return;
    }
    if (!worldMapViewState.isPanning) return;
    worldMapViewState.isPanning = false;
    const t = e.changedTouches && e.changedTouches[0];
    if (!worldMapViewState.dragMoved && t) {
      _selectWorldMapPoiAtClient(t.clientX, t.clientY);
    }
  });
}

// Enlazar botones de navegación del Santuario y HUD
const hudRelicBadge = document.getElementById('hud-relic-badge');
if (hudRelicBadge) {
  const onBadgeSwitch = (e) => {
    if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
    if (stateManager.get('game_state') === 'STATE_PLAYING') {
      inputManager.cyclePower(1);
    }
  };
  hudRelicBadge.addEventListener('touchstart', (e) => {
    if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
  }, { passive: true });
  hudRelicBadge.addEventListener('mousedown', (e) => {
    if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
  });
  addTouchClick(hudRelicBadge, onBadgeSwitch);
}
addTouchClick(btnSettings, () => openSanctuary('system'));
addTouchClick(btnQuickTalents, () => toggleSanctuaryTab('skills'));
addTouchClick(btnQuickArsenal, () => toggleSanctuaryTab('arsenal'));
if (btnGuidePulse) addTouchClick(btnGuidePulse, () => triggerGuidingTrail());
addTouchClick(btnQuickPause, () => toggleSanctuaryTab('system'));
addTouchClick(btnResume, () => closeSanctuary());
addTouchClick(btnCloseTalents, () => closeSanctuary());
addTouchClick(btnCloseTalentsX, () => closeSanctuary());

addTouchClick(btnNavPrev, () => {
  if (isSanctuaryOpen()) uiManager.cycleSanctuaryTab(-1, getSanctuaryDeps());
});
addTouchClick(btnNavNext, () => {
  if (isSanctuaryOpen()) uiManager.cycleSanctuaryTab(1, getSanctuaryDeps());
});

document.querySelectorAll('[data-sanctuary-tab]').forEach((tabBtn) => {
  addTouchClick(tabBtn, () => {
    uiManager.setSanctuaryTab(tabBtn.dataset.sanctuaryTab, getSanctuaryDeps());
  });
});

addTouchClick(btnToMainMenu, () => {
  if (sanctuaryModalEl) sanctuaryModalEl.classList.add('hidden');
  if (worldMapModalEl) worldMapModalEl.classList.add('hidden');
  uiManager.unmountSanctuary();
  if (typeof uiArch !== 'undefined' && uiArch) {
    uiArch.showMainMenu();
  } else if (mainMenuEl) {
    mainMenuEl.classList.add('menu-cover-active');
    mainMenuEl.classList.remove('hidden');
  }
  stateManager.set('game_state', 'STATE_MENU');
  uiManager.setGameState('STATE_MENU');
  projectileSystem.clear();
  if (tilemap) tilemap.clearChunks();
  CelSpriteAtlas.clear();
  engine.pause(false);
});

let _resetConfirmTimeout = null;
addTouchClick(btnResetCampaign, async () => {
  if (!btnResetCampaign.classList.contains('confirm-armed')) {
    btnResetCampaign.classList.add('confirm-armed');
    const span = btnResetCampaign.querySelector('span');
    if (span) span.textContent = '¿CONFIRMAR REINICIO?';
    clearTimeout(_resetConfirmTimeout);
    _resetConfirmTimeout = setTimeout(() => {
      if (btnResetCampaign) {
        btnResetCampaign.classList.remove('confirm-armed');
        const s = btnResetCampaign.querySelector('span');
        if (s) s.textContent = 'REINICIAR CAMPAÑA';
      }
    }, 3200);
    return;
  }
  clearTimeout(_resetConfirmTimeout);
  btnResetCampaign.classList.remove('confirm-armed');
  const rSpan = btnResetCampaign.querySelector('span');
  if (rSpan) rSpan.textContent = 'REINICIAR CAMPAÑA';

  resetFreshCampaignSession();
  closeSanctuary();
  if (worldInitialized) {
    await loadWorld('cave_exit_intro');
    if (progressionManager.getWorldTier() === 0 && !progressionManager.hasSeenWorldReveal('cave_exit_intro')) {
      startCaveOrbIntroSequence();
    }
  }
  stateManager.set('active_dialogue', {
    speaker: 'RELIQUIA',
    text: 'Campaña reiniciada desde cero. Los 4 Núcleos Elementales regresan a sus pedestales.',
    timer: 4.2
  });
});

addTouchClick(btnMenuBack, () => closeSanctuary());

let _clearConfirmTimeout = null;
addTouchClick(btnClearSaveData, () => {
  if (!btnClearSaveData.classList.contains('confirm-armed')) {
    btnClearSaveData.classList.add('confirm-armed');
    const span = btnClearSaveData.querySelector('span');
    if (span) span.textContent = '¿CONFIRMAR BORRADO?';
    clearTimeout(_clearConfirmTimeout);
    _clearConfirmTimeout = setTimeout(() => {
      if (btnClearSaveData && !btnClearSaveData.disabled) {
        btnClearSaveData.classList.remove('confirm-armed');
        const s = btnClearSaveData.querySelector('span');
        if (s) s.textContent = 'BORRAR PROGRESO GUARDADO';
      }
    }, 3200);
    return;
  }
  clearTimeout(_clearConfirmTimeout);
  btnClearSaveData.classList.remove('confirm-armed');

  resetFreshCampaignSession();
  if (btnClearSaveData) {
    btnClearSaveData.disabled = true;
    const span = btnClearSaveData.querySelector('span');
    if (span) span.textContent = '¡PROGRESO BORRADO!';
  }
});

addTouchClick(btnToggleMinimap, () => {
  minimapRenderer.toggleCollapsed();
  _saveUiPrefs();
  syncMinimapBtnLabel();
  _pulseSettingCard(btnToggleMinimap);
  if (audioManager && typeof audioManager.playRunicResonance === 'function') {
    audioManager.playRunicResonance();
  }
});

// 11.B Integración de la Forja de Niveles (Carga Perezosa e Inyección Bajo Demanda)
let _activeEditorInstance = null;
let _isPlaytestingLevel = false;

async function launchLevelEditor() {
  if (mainMenuEl) {
    mainMenuEl.classList.add('hidden');
  }
  if (sanctuaryModalEl) {
    sanctuaryModalEl.classList.add('hidden');
    uiManager.unmountSanctuary();
  }
  if (worldMapModalEl) {
    worldMapModalEl.classList.add('hidden');
  }

  const { openLevelEditor } = await import('./editor/LevelEditor.js');
  _activeEditorInstance = openLevelEditor({
    container: document.getElementById('game-container'),
    onExit: () => {
      engine.pause(false);
      if (typeof uiArch !== 'undefined' && uiArch) {
        uiArch.showMainMenu();
      } else if (mainMenuEl) {
        mainMenuEl.classList.remove('hidden');
        mainMenuEl.classList.add('menu-cover-active');
      }
      stateManager.set('game_state', 'STATE_MENU');
      uiManager.setGameState('STATE_MENU');
    },
    onPlaytest: async (worldKey) => {
      _isPlaytestingLevel = true;
      if (btnEditorReturn) btnEditorReturn.classList.remove('hidden');

      engine.resume();
      if (stateManager.get('game_state') !== 'STATE_PLAYING') {
        stateManager.set('game_state', 'STATE_PLAYING');
        uiManager.setGameState('STATE_PLAYING');
      }
      await loadWorld(worldKey);
    }
  });
}

if (btnLevelEditor) {
  addTouchClick(btnLevelEditor, (e) => {
    if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
    launchLevelEditor();
  });
}

if (btnEditorReturn) {
  addTouchClick(btnEditorReturn, async () => {
    _isPlaytestingLevel = false;
    btnEditorReturn.classList.add('hidden');
    engine.pause(false);
    stateManager.set('active_dialogue', null);
    stateManager.set('game_state', 'STATE_MENU');
    uiManager.setGameState('STATE_MENU');
    combatManager.clearAllCombatState();
    projectileSystem.clear();
    essenceOrbSystem.flushAndClear(null);
    chunkManager.clearAll();
    if (_activeEditorInstance) {
      _activeEditorInstance.resumeFromPlaytest();
    }
  });
}

// Botón táctil móvil y aviso contextual en mundo para interactuar con Pedestales, NPCs y Altares
if (btnTouchInteract) {
  addTouchClick(btnTouchInteract, () => {
    if (stateManager.get('game_state') === 'STATE_PLAYING') {
      interactionSystem.tryInteract(buildGameContext(0.016));
    }
  });
}

if (hudInteractPrompt) {
  addTouchClick(hudInteractPrompt, () => {
    if (stateManager.get('game_state') === 'STATE_PLAYING') {
      interactionSystem.tryInteract(buildGameContext(0.016));
    }
  });
}

const hudJournalToastEl = document.getElementById('hud-journal-toast');
if (hudJournalToastEl) {
  addTouchClick(hudJournalToastEl, () => {
    if (stateManager.get('game_state') === 'STATE_PLAYING') {
      openFullscreenJournalOverlay({ startAtEnd: true });
    }
  });
}

if (dialogueCardEl) {
  addTouchClick(dialogueCardEl, () => {
    if (stateManager.get('active_dialogue')) {
      stateManager.set('active_dialogue', null);
    }
  });
}

// 12. Controles de Audio SFX y Visibilidad del Gamepad Táctil (Interruptores animados)
function syncAudioBtnLabel() {
  if (!btnToggleAudio) return;
  const active = !audioManager.muted;
  const txtEl = btnToggleAudio.querySelector('.st-switch-state-text');
  if (txtEl) txtEl.textContent = active ? 'ACTIVO' : 'SILENCIADO';
  else btnToggleAudio.textContent = active ? 'ACTIVO' : 'SILENCIADO';
  btnToggleAudio.classList.toggle('is-on', active);
  btnToggleAudio.classList.toggle('is-off', !active);
  btnToggleAudio.setAttribute('aria-checked', active ? 'true' : 'false');
}
syncAudioBtnLabel();

addTouchClick(btnToggleAudio, () => {
  audioManager.toggleMute();
  syncAudioBtnLabel();
  _pulseSettingCard(btnToggleAudio);
  if (!audioManager.muted) audioManager.playHeal();
});

function syncTouchHudBtnLabel() {
  if (!btnToggleTouchHud) return;
  const forced = Boolean(inputManager.forceTouchControls);
  const txtEl = btnToggleTouchHud.querySelector('.st-switch-state-text');
  if (txtEl) txtEl.textContent = forced ? 'VISIBLE' : 'AUTO';
  else btnToggleTouchHud.textContent = forced ? 'VISIBLE (FORZADO)' : 'AUTOMÁTICO';
  btnToggleTouchHud.classList.toggle('is-on', forced);
  btnToggleTouchHud.classList.toggle('is-off', !forced);
  btnToggleTouchHud.setAttribute('aria-checked', forced ? 'true' : 'false');
}
syncTouchHudBtnLabel();

addTouchClick(btnToggleTouchHud, () => {
  inputManager.toggleTouchControls();
  syncTouchHudBtnLabel();
  _pulseSettingCard(btnToggleTouchHud);
  if (audioManager && typeof audioManager.playRunicResonance === 'function') {
    audioManager.playRunicResonance();
  }
});

if (btnReplayTutorial) {
  addTouchClick(btnReplayTutorial, () => {
    _resetTutorialProgress();
    if (sanctuaryOriginState === 'STATE_PLAYING' && worldInitialized) {
      closeSanctuary();
      _openTutorialStep('step_1_hud');
    } else {
      const orig = btnReplayTutorial.textContent;
      btnReplayTutorial.textContent = 'GUÍA REACTIVADA ✓';
      setTimeout(() => {
        if (btnReplayTutorial) btnReplayTutorial.textContent = orig;
      }, 1500);
    }
  });
}

// 13. Callbacks de Entrada (Talentos [U], Pausa [Esc], Selección Elemental Validada)
inputManager.onTalents(() => {
  if (tutorialGuideState.active || stateManager.get('game_state') === 'STATE_MENU' || stateManager.get('game_state') === 'STATE_CINEMATIC') return;
  if (isWorldMapOpen()) worldMapModalEl.classList.add('hidden');
  toggleSanctuaryTab('skills');
});

inputManager.onPause(() => {
  if (tutorialGuideState.active || stateManager.get('game_state') === 'STATE_CINEMATIC') return;
  if (isWorldMapOpen()) {
    closeWorldMapModal();
    return;
  }
  if (isArtisanShopOpen()) {
    closeArtisanShop();
    return;
  }
  if (isSanctuaryOpen()) {
    closeSanctuary();
    return;
  }
  if (stateManager.get('game_state') === 'STATE_PLAYING') {
    openSanctuary('system');
  }
});

inputManager.setPowerFilter((power) => Boolean(player && player.hasElement(power)));
inputManager.setCurrentPowerGetter(() =>
  progressionManager.toDisplayElement((player && player.currentAbility) || stateManager.get('equipped_power') || 'Fuego')
);

stateManager.on('equipped_power_changed', (power) => {
  if (power && power !== 'Dormido') {
    inputManager.currentPower = inputManager._normalizeDisplayPower(power);
  }
});

inputManager.onSinglePowerHint((onlyPower) => {
  if (stateManager.get('game_state') !== 'STATE_PLAYING') return;
  stateManager.set('active_dialogue', {
    speaker: 'GUANTELETE',
    text: `Solo has despertado ${onlyPower}. Explora los mundos siguientes para desbloquear otros poderes.`,
    timer: 2.6
  });
});

stateManager.on('core_awakened_changed', (ev) => {
  if (!ev || !player) return;
  const color = POWER_LIGHT_COLORS[ev.element] || '#fb923c';
  player.awakeningTimer = 1.65;
  player.awakeningColor = color;
  if (typeof vfxRenderer.spawnCoreAwakening === 'function') {
    vfxRenderer.spawnCoreAwakening(
      ev.x ?? (player.pos.x + player.width * 0.5),
      ev.y ?? (player.pos.y + player.height * 0.5),
      color
    );
  }
  camera.addTrauma(0.45);
});

inputManager.onSkillEquipped((newPower) => {
  if (!player) return;
  if (!player.hasElement(newPower)) {
    // Impedir disonancia ludonarrativa si el engarce aún no ha sido despertado y conservar el poder activo
    const fallbackRaw = player.currentAbility || 'Fuego';
    const fallbackDisplay = progressionManager.toDisplayElement(fallbackRaw);
    inputManager.currentPower = fallbackDisplay;
    if (player.hasElement(fallbackRaw)) {
      stateManager.set('equipped_power', fallbackDisplay);
    }
    if (stateManager.get('game_state') === 'STATE_PLAYING') {
      const tier = stateManager.get('gauntlet_tier') || 0;
      stateManager.set('active_dialogue', {
        speaker: 'SANTI',
        text: tier === 0
          ? 'El Guantelete aún está frío... Debo buscar el Orbe de Fuego que cayó hacia el suroeste.'
          : `El núcleo de ${newPower} sigue dormido. Explora el mundo correspondiente para reclamar su pedestal.`,
        timer: 3.0
      });
    }
    return;
  }
  const displayElem = progressionManager.toDisplayElement(newPower);
  const prevElem = stateManager.get('equipped_power');
  player.equipAbility(newPower);
  stateManager.set('equipped_power', displayElem);
  uiManager.updateHUD(stateManager, displayElem);
  uiManager.updateVirtualGamepad(inputManager, displayElem, stateManager);
  if (prevElem !== displayElem && stateManager.get('game_state') === 'STATE_PLAYING') {
    const pColor = POWER_LIGHT_COLORS[displayElem] || '#facc15';
    vfxRenderer.spawnImpact('parry_spark', player.pos.x + player.width * 0.5, player.pos.y + player.height * 0.5, {
      radius: 26,
      duration: 0.24,
      color: pColor
    });
    if (audioManager && typeof audioManager.playRunicResonance === 'function') {
      audioManager.playRunicResonance();
    }
  }
});

addTouchClick(btnTutorialNext, (e) => {
  if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
  _closeTutorialStep(true);
});

addTouchClick(btnTutorialSkipAll, (e) => {
  if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
  tutorialGuideState.skippedAll = true;
  tutorialGuideState.completedSteps.add('step_1_hud');
  tutorialGuideState.completedSteps.add('step_2_combat');
  tutorialGuideState.completedSteps.add('step_3_powers');
  _closeTutorialStep(true);
});

// Permitir avanzar también al presionar en el fondo del tutorial o mediante toque corto sobre la tablilla (sin bloquear scroll)
if (tutorialGuideOverlay) {
  let hasTutTouchStart = false;
  let tutTouchStartX = 0;
  let tutTouchStartY = 0;
  let tutBodyStartScroll = 0;

  tutorialGuideOverlay.addEventListener('touchstart', (e) => {
    if (!tutorialGuideState.active) {
      hasTutTouchStart = false;
      return;
    }
    const t = e.touches && e.touches[0];
    if (t) {
      hasTutTouchStart = true;
      tutTouchStartX = t.clientX;
      tutTouchStartY = t.clientY;
    }
    tutBodyStartScroll = tutorialGuideBody ? tutorialGuideBody.scrollTop : 0;
  }, { passive: true });

  tutorialGuideOverlay.addEventListener('touchend', (e) => {
    if (!tutorialGuideState.active) {
      hasTutTouchStart = false;
      return;
    }
    if (e.target && typeof e.target.closest === 'function' && e.target.closest('#btn-tutorial-skip-all, #btn-tutorial-next')) {
      hasTutTouchStart = false;
      return;
    }
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - tutorialGuideState.openedAtMs < 180) {
      hasTutTouchStart = false;
      return;
    }
    const t = e.changedTouches && e.changedTouches[0];
    if (hasTutTouchStart && t && Math.hypot(t.clientX - tutTouchStartX, t.clientY - tutTouchStartY) > 16) {
      hasTutTouchStart = false;
      return;
    }
    if (hasTutTouchStart && tutorialGuideBody && Math.abs(tutorialGuideBody.scrollTop - tutBodyStartScroll) > 6) {
      hasTutTouchStart = false;
      return;
    }
    hasTutTouchStart = false;
    if (e.cancelable) e.preventDefault();
    e.stopPropagation();
    _closeTutorialStep(true);
  }, { passive: false });

  tutorialGuideOverlay.addEventListener('click', (e) => {
    if (!tutorialGuideState.active) return;
    if (e.target && typeof e.target.closest === 'function' && e.target.closest('#btn-tutorial-skip-all, #btn-tutorial-next')) {
      return;
    }
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - tutorialGuideState.openedAtMs < 180) return;
    if (now - tutorialGuideState.lastClosedAtMs < 260) return;
    e.stopPropagation();
    _closeTutorialStep(true);
  });
}

if (tutorialScrimEl) {
  addTouchClick(tutorialScrimEl, () => {
    if (!tutorialGuideState.active) return;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - tutorialGuideState.openedAtMs < 180) return;
    _closeTutorialStep(true);
  });
}

window.addEventListener('keydown', (e) => {
  if (tutorialGuideState.active) {
    if (!e.repeat && (e.code === 'Enter' || e.code === 'Space' || e.code === 'Escape')) {
      e.preventDefault();
      _closeTutorialStep(true);
    }
    return;
  }
  // Atajo F9 para retornar inmediatamente del Playtest a la Forja de Niveles
  if (e.key === 'F9' && _isPlaytestingLevel && btnEditorReturn) {
    e.preventDefault();
    btnEditorReturn.click();
    return;
  }

  // Si el editor de niveles está en pantalla, no interferir con sus atajos ni iniciar juego
  if (document.getElementById('level-editor-overlay')) return;

  // Respetar prioridad exclusiva de la pila modular ScreenStack / FocusScopeStack
  if (typeof uiArch !== 'undefined' && uiArch?.hasBlockingScreen?.()) return;

  const currentState = stateManager.get('game_state');

  // Avance desde Pantalla de Título con Enter o Espacio (si el modal de ajustes no está abierto)
  if (currentState === 'STATE_MENU' && !isSanctuaryOpen()) {
    if (e.code === 'Enter' || e.code === 'Space') {
      e.preventDefault();
      startGame();
      return;
    }
  }

  // Navegación por teclado dentro del Hub Unificado del Santuario ([Q] / [E]) — solo en partida
  if (isSanctuaryOpen() && !isMainMenuSettingsOpen() && !e.repeat) {
    if (e.code === 'KeyQ') {
      e.preventDefault();
      uiManager.cycleSanctuaryTab(-1, getSanctuaryDeps());
      return;
    }
    if (e.code === 'KeyE') {
      e.preventDefault();
      uiManager.cycleSanctuaryTab(1, getSanctuaryDeps());
      return;
    }
  }

  // Accesos rápidos a Arsenal [I], Mapa Completo [M] y Minimapa [N] durante la partida
  if (!tutorialGuideState.active && (currentState === 'STATE_PLAYING' || isWorldMapOpen() || (isSanctuaryOpen() && !isMainMenuSettingsOpen())) && !e.repeat) {
    if (e.code === 'KeyI' && !isWorldMapOpen()) {
      e.preventDefault();
      toggleSanctuaryTab('arsenal');
      return;
    }
    if (e.code === 'KeyG' && currentState === 'STATE_PLAYING') {
      e.preventDefault();
      triggerGuidingTrail();
      return;
    }
    if (e.code === 'KeyO' && !isWorldMapOpen()) {
      e.preventDefault();
      if (unchartedJournalOverlay.isOpen) {
        unchartedJournalOverlay.close();
      } else {
        openFullscreenJournalOverlay();
      }
      return;
    }
    if (e.code === 'KeyT' && currentState === 'STATE_PLAYING' && player && !window.DEBUG_MODE) {
      const nearby = entityManager.getByTag('interactable');
      const px = player.pos.x + player.width * 0.5;
      const py = player.pos.y + player.height * 0.5;
      let canAdvance = false;
      for (let i = 0; i < nearby.length; i++) {
        const p = nearby[i];
        if (!p || (p.propType !== 'sanctuary_altar' && p.propType !== 'campfire_clock')) continue;
        const dx = (p.pos.x + p.width * 0.5) - px;
        const dy = (p.pos.y + p.height * 0.5) - py;
        if (dx * dx + dy * dy <= 112 * 112) {
          canAdvance = true;
          break;
        }
      }
      if (canAdvance) {
        e.preventDefault();
        const nextP = worldClock.advanceToNextPhase();
        if (audioManager && typeof audioManager.playHeal === 'function') audioManager.playHeal();
        stateManager.set('active_dialogue', {
          speaker: 'RELOJ DEL MUNDO',
          text: `El tiempo avanza hacia: ${nextP?.label || 'Nueva Fase'}.`,
          timer: 2.6
        });
        return;
      } else {
        // [T] lejos de fogata/altar: alternar Antorcha de Explorador de Santi
        e.preventDefault();
        player.torchLit = !player.torchLit;
        if (audioManager && typeof audioManager.playFireCast === 'function' && player.torchLit) {
          audioManager.playFireCast();
        }
        if (uiManager && typeof uiManager.pushRewardFeed === 'function') {
          uiManager.pushRewardFeed({
            id: 'torch_toggle',
            label: player.torchLit ? 'Antorcha encendida' : 'Antorcha guardada',
            text: player.torchLit ? 'LUZ' : 'OFF',
            accent: '#D4A349'
          });
        }
        return;
      }
    }
    if (e.code === 'KeyM') {
      e.preventDefault();
      if (isWorldMapOpen()) closeWorldMapModal();
      else openWorldMapModal();
      return;
    }
    if (e.code === 'KeyN' && currentState === 'STATE_PLAYING') {
      e.preventDefault();
      minimapRenderer.toggleCollapsed();
      _saveUiPrefs();
      syncMinimapBtnLabel();
      return;
    }
    if (isWorldMapOpen()) {
      if (e.code === 'Equal' || e.code === 'NumpadAdd') {
        e.preventDefault();
        _zoomWorldMapAt(worldMapViewState.zoom + 0.35);
        return;
      }
      if (e.code === 'Minus' || e.code === 'NumpadSubtract') {
        e.preventDefault();
        _zoomWorldMapAt(worldMapViewState.zoom - 0.35);
        return;
      }
      if (e.code === 'Digit0' || e.code === 'Numpad0') {
        e.preventDefault();
        _zoomWorldMapAt(1.0);
        return;
      }
      if (e.code === 'KeyC') {
        e.preventDefault();
        _centerWorldMapOnPlayer();
        return;
      }
    }
  }

  if (window.DEBUG_MODE) {
    if (e.code === 'KeyH') {
      stateManager.set('health_critical', !stateManager.get('health_critical'));
    }
    if (e.code === 'KeyT') {
      inputManager.toggleTouchControls();
      syncTouchHudBtnLabel();
    }
  }
});

// Paralaje sutil del Menú Principal Vivo (solo activo en STATE_MENU, rAF-throttled)
if (mainMenuEl) {
  let _menuParallaxRaf = 0;
  let _menuTargetX = 0;
  let _menuTargetY = 0;
  window.addEventListener('mousemove', (e) => {
    if (stateManager.get('game_state') !== 'STATE_MENU' || mainMenuEl.classList.contains('hidden')) return;
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 720;
    _menuTargetX = ((e.clientX / vw) - 0.5) * 20;
    _menuTargetY = ((e.clientY / vh) - 0.5) * 12;
    if (!_menuParallaxRaf) {
      _menuParallaxRaf = window.requestAnimationFrame(() => {
        _menuParallaxRaf = 0;
        mainMenuEl.style.setProperty('--menu-px', `${Math.max(-10, Math.min(10, _menuTargetX)).toFixed(2)}px`);
        mainMenuEl.style.setProperty('--menu-py', `${Math.max(-6, Math.min(6, _menuTargetY)).toFixed(2)}px`);
      });
    }
  }, { passive: true });
}

// =========================================================================
// 14. ARQUITECTURA MODULAR UI & QTE (DTCG 2025.10, MVVM, FocusStack, XAG v3.2)
// =========================================================================
const uiArch = bootstrapUiArchitecture({
  audioManager,
  inputManager,
  stateManager,
  camera,
  minimapRenderer,
  qteEngine,
  cinematicManager,
  buildVersion: (typeof __APP_VERSION__ !== 'undefined' && __APP_VERSION__) ? __APP_VERSION__ : 'v·dev',
  readSaveSummary: () => {
    try {
      const hasRawCampaign = Boolean(localStorage.getItem('be_a_legend_campaign_v1'));
      const coresCount = progressionManager?.getWorldTier?.() || 0;
      const worldName = currentWorldMeta?.name || 'Claro de la Reliquia';
      return {
        hasSave: hasRawCampaign || coresCount > 0,
        profileName: 'Santi · Portador de la Reliquia',
        locationName: worldName,
        coresCount,
        error: null
      };
    } catch (err) {
      return {
        hasSave: false,
        profileName: '',
        locationName: '',
        coresCount: 0,
        error: `No se pudo consultar la partida guardada: ${err?.message || err}`
      };
    }
  },
  onStartGame: () => startGame(),
  onStartNewGame: () => {
    resetFreshCampaignSession();
    startGame();
  },
  onOpenLevelEditor: () => void launchLevelEditor(),
  onReplayTutorial: () => {
    _resetTutorialProgress();
    if (stateManager.get('game_state') === 'STATE_PLAYING' && worldInitialized) {
      _openTutorialStep('step_1_hud');
    }
  },
  onClearSaveData: () => {
    try {
      resetFreshCampaignSession();
      return true;
    } catch (err) {
      console.warn('[main] Error al borrar progreso guardado:', err);
      return false;
    }
  }
});

// Enlazar acceso a Accesibilidad y Sala QTE desde la pestaña Sistema del Santuario in-game
const btnOpenA11ySettings = document.getElementById('btn-open-a11y-settings');
if (btnOpenA11ySettings) {
  addTouchClick(btnOpenA11ySettings, () => {
    uiArch.openSettings(btnOpenA11ySettings);
  });
}

// Exponer utilidades de auditoría QA en desarrollo/navegador
window.__BE_A_LEGEND_UI__ = uiArch;
