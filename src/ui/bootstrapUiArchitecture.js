/**
 * @module bootstrapUiArchitecture
 * @description Orquestador único que enlaza la arquitectura modular UI/QTE (Hitos 1–3)
 * con el motor existente de Be a Legend sin acoplar lógica de gameplay en las Vistas.
 * @version 1.0.0
 */

import esLocale from '../i18n/locales/es.json';
import { I18nService } from '../i18n/I18nService.js';
import { SettingsStore } from '../core/SettingsStore.js';
import { InputDeviceTracker } from '../core/InputDeviceTracker.js';
import { PwaInstaller } from '../core/PwaInstaller.js';
import { SafeZoneLayout } from './SafeZoneLayout.js';
import { FocusScopeStack } from './FocusScopeStack.js';
import { ScreenStack } from './ScreenStack.js';
import { InputGlyphResolver } from './InputGlyphResolver.js';
import { UIAudioBridge } from './UIAudioBridge.js';
import { applyPanel9Slice, ConfirmDialog, createActionButton, UI_ICONS } from './menus/MenuPrimitives.js';
import { MainMenuViewModel } from './menus/MainMenuViewModel.js';
import { MainMenuView } from './menus/MainMenuView.js';
import { AccessibilitySettingsViewModel } from './menus/AccessibilitySettingsViewModel.js';
import { AccessibilitySettingsView } from './menus/AccessibilitySettingsView.js';
import { QTEViewModel } from '../systems/QTEViewModel.js';
import { QTEOverlayView } from './qte/QTEOverlayView.js';
import { QTEPracticeArena } from './qte/QTEPracticeArena.js';

/**
 * Inicializa todos los subsistemas de la nueva arquitectura UI y QTE.
 * @param {Object} deps
 */
export function bootstrapUiArchitecture(deps) {
  const {
    audioManager,
    inputManager,
    stateManager,
    camera,
    minimapRenderer,
    qteEngine,
    cinematicManager,
    readSaveSummary,
    onStartGame,
    onStartNewGame,
    onOpenLevelEditor,
    onReplayTutorial,
    onClearSaveData,
    buildVersion = 'v·dev'
  } = deps;

  const settingsStore = new SettingsStore();
  settingsStore.applyToDocument(document);

  const i18n = new I18nService({
    locale: 'es',
    catalogs: { es: esLocale },
    pseudoloc: settingsStore.get('pseudoloc')
  });

  const deviceTracker = new InputDeviceTracker({
    overrideFamily: settingsStore.get('glyphFamily'),
    vibrationMode: settingsStore.get('vibrationMode')
  });
  const glyphResolver = new InputGlyphResolver(deviceTracker);
  const uiAudio = new UIAudioBridge(audioManager);

  const safeZoneEl = document.getElementById('UI_SafeZone_Root');
  const safeZoneLayout = new SafeZoneLayout({
    safeZoneEl,
    safeZoneScale: settingsStore.get('safeZoneScale')
  });

  const focusStack = new FocusScopeStack({
    doc: document,
    onFocusMoved: () => uiAudio.focus()
  });
  focusStack.registerBackgroundRoot(document.getElementById('hud-gameplay-layer'));
  focusStack.registerBackgroundRoot(document.getElementById('main-menu'));

  const screenStack = new ScreenStack({
    focusStack,
    politeRegion: document.getElementById('UI_LiveRegion_Polite'),
    assertiveRegion: document.getElementById('UI_LiveRegion_Assertive'),
    onBlockingChange: (hasBlocking) => {
      inputManager?.setUiInputBlocked?.(hasBlocking);
    }
  });

  const confirmDialog = new ConfirmDialog({
    hostEl: document.getElementById('UI_Modal_Confirm_Host'),
    screenStack,
    i18n,
    audio: uiAudio
  });

  const qteViewModel = new QTEViewModel({
    settings: settingsStore.getSnapshot(),
    onCue: (phase) => uiAudio.qteCue(phase),
    onRumble: (kind) => deviceTracker.triggerRumble(kind),
    onShakeSuppressChange: (suppressed) => {
      const keepSuppressed = suppressed || Boolean(settingsStore.get('reducedMotion'));
      camera?.setShakeSuppressed?.(keepSuppressed);
    }
  });
  qteEngine?.setViewModel?.(qteViewModel);

  const qteArenaHost = document.getElementById('UI_QTE_Arena_Host');
  const qteArena = new QTEPracticeArena({
    hostEl: qteArenaHost,
    qteViewModel,
    screenStack,
    i18n,
    settingsStore,
    audio: uiAudio
  });

  const pauseHost = document.getElementById('UI_Pause_Overlay_Host');
  const openCinematicPause = () => {
    if (!pauseHost || screenStack.isOpen('cinematic_pause')) return;
    cinematicManager._isExternallyPaused = true;
    pauseHost.innerHTML = '';
    pauseHost.className = 'ui-arch-modal';
    pauseHost.setAttribute('role', 'dialog');
    pauseHost.setAttribute('aria-modal', 'true');
    pauseHost.setAttribute('aria-labelledby', 'UI_Pause_Title');
    pauseHost.hidden = false;

    const card = applyPanel9Slice(document.createElement('div'));
    card.classList.add('ui-modal-shell', 'ui-modal-shell--compact');
    const title = document.createElement('h1');
    title.id = 'UI_Pause_Title';
    title.className = 'ui-modal-title';
    title.textContent = i18n.t('pause.cinematic.title');
    const body = document.createElement('p');
    body.className = 'ui-status-card-body';
    body.textContent = i18n.t('pause.cinematic.body');

    const actions = document.createElement('div');
    actions.className = 'ui-main-menu-actions';
    actions.append(
      createActionButton({
        id: 'UI_Pause_Btn_Resume',
        label: i18n.t('pause.cinematic.resume'),
        variant: 'primary',
        icon: UI_ICONS.play,
        audio: uiAudio,
        onClick: () => screenStack.popScreen('cinematic_pause')
      }),
      createActionButton({
        id: 'UI_Pause_Btn_Settings',
        label: i18n.t('pause.cinematic.settings'),
        variant: 'secondary',
        icon: UI_ICONS.settings,
        audio: uiAudio,
        onClick: () => settingsView.open()
      }),
      createActionButton({
        id: 'UI_Pause_Btn_Skip',
        label: i18n.t('pause.cinematic.skip'),
        variant: 'danger',
        audio: uiAudio,
        onClick: () => {
          screenStack.popScreen('cinematic_pause');
          cinematicManager.skip();
        }
      })
    );
    card.append(title, body, actions);
    pauseHost.appendChild(card);

    screenStack.pushScreen({
      id: 'cinematic_pause',
      containerEl: pauseHost,
      navMode: 'linear',
      loop: true,
      modal: true,
      blocksGameplay: true,
      allowBack: true,
      initialFocusSelector: '#UI_Pause_Btn_Resume',
      onUnmount: () => {
        pauseHost.hidden = true;
        pauseHost.innerHTML = '';
        if (!screenStack.isOpen('accessibility_settings')) {
          cinematicManager._isExternallyPaused = false;
        }
      }
    });
  };

  if (cinematicManager) {
    cinematicManager.onPauseRequest = openCinematicPause;
    cinematicManager.safeFlashMode = true;
  }

  const qteOverlayView = new QTEOverlayView({
    hostEl: document.getElementById('HUD_QTE_Container'),
    viewModel: qteViewModel,
    glyphResolver,
    safeZoneLayout,
    i18n,
    deviceTracker,
    getCamera: () => (screenStack.isOpen('qte_arena') ? qteArena.getVirtualCamera() : camera),
    isOverModal: () => screenStack.isOpen('qte_arena'),
    onPauseRequest: () => {
      const s = qteViewModel.getSnapshot();
      s.paused ? qteViewModel.resume() : qteViewModel.pause();
    }
  });

  const pwaInstaller = new PwaInstaller();
  void pwaInstaller.registerServiceWorker();

  const settingsVm = new AccessibilitySettingsViewModel({
    settingsStore,
    i18n,
    deviceTracker,
    pwaInstaller,
    buildVersion,
    onOpenQteArena: () => qteArena.open(),
    onReplayTutorial: () => onReplayTutorial?.(),
    onClearSaveData: () => {
      const ok = onClearSaveData?.();
      mainMenuVm.refresh();
      return ok;
    }
  });

  const settingsView = new AccessibilitySettingsView({
    hostEl: document.getElementById('UI_Menu_Settings_Host'),
    viewModel: settingsVm,
    confirmDialog,
    i18n,
    screenStack,
    glyphResolver,
    deviceTracker,
    audio: uiAudio
  });

  const mainMenuVm = new MainMenuViewModel({
    settingsStore,
    readSaveSummary,
    onPlayOrContinue: async () => {
      mainMenuView.unmount();
      await onStartGame?.();
    },
    onNewGame: async () => {
      mainMenuView.unmount();
      await onStartNewGame?.();
    },
    onOpenSettings: () => settingsView.open(document.getElementById('UI_Menu_Main_Btn_Settings')),
    onOpenQteArena: () => qteArena.open(document.getElementById('UI_Menu_Main_Btn_QteArena')),
    onOpenLevelEditor: () => {
      mainMenuView.unmount();
      onOpenLevelEditor?.();
    }
  });

  const mainMenuView = new MainMenuView({
    hostEl: document.getElementById('UI_Menu_Main_Host'),
    viewModel: mainMenuVm,
    confirmDialog,
    i18n,
    screenStack,
    glyphResolver,
    deviceTracker,
    audio: uiAudio
  });

  // Sincronización en vivo entre SettingsStore y subsistemas existentes
  const applySettingsToSubsystems = (snap) => {
    settingsStore.applyToDocument(document);
    safeZoneLayout.setSafeZoneScale(snap.safeZoneScale);
    i18n.setPseudoloc(snap.pseudoloc);
    deviceTracker.setOverrideFamily(snap.glyphFamily);
    deviceTracker.setVibrationMode(snap.vibrationMode);
    qteViewModel.applySettings(snap);
    if (qteEngine) qteEngine.reducedMotion = Boolean(snap.reducedMotion);
    if (camera?.setShakeSuppressed) {
      camera.setShakeSuppressed(Boolean(snap.reducedMotion || qteViewModel.getSnapshot().active));
    }
    if (audioManager) {
      audioManager.setVolume?.(snap.audioVolume);
      if (audioManager.muted !== snap.audioMuted) {
        audioManager.toggleMute();
      }
    }
    if (inputManager) {
      inputManager.forceTouchControls = Boolean(snap.forceTouchControls);
    }
    if (minimapRenderer && minimapRenderer.collapsed !== snap.minimapCollapsed) {
      minimapRenderer.toggleCollapsed(snap.minimapCollapsed);
    }
  };
  applySettingsToSubsystems(settingsStore.getSnapshot());
  settingsStore.subscribe((snap) => applySettingsToSubsystems(snap));

  // Enrutador global unificado para pantallas en ScreenStack (Tab, Flechas, Esc)
  window.addEventListener('keydown', (e) => {
    if (!screenStack.getTopScreen()) return;
    if (e.key === 'Tab') {
      focusStack.handleTabKey(e);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      screenStack.handleBackAction();
    } else if (e.key === 'ArrowDown') {
      screenStack.handleDirectionalInput('down', e);
    } else if (e.key === 'ArrowUp') {
      screenStack.handleDirectionalInput('up', e);
    } else if (e.key === 'ArrowLeft') {
      screenStack.handleDirectionalInput('left', e);
    } else if (e.key === 'ArrowRight') {
      screenStack.handleDirectionalInput('right', e);
    }
  });

  // Navegación desde mando físico (Xbox / DualSense / Switch)
  deviceTracker.onGamepadAction(({ action, state }) => {
    const qteSnap = qteViewModel.getSnapshot();
    if (qteSnap.active && (action === 'attack' || action === 'dodge' || action === 'parry' || action === 'interact' || action === 'ability')) {
      if (state === 'down') qteViewModel.handleActionDown(action);
      else qteViewModel.handleActionUp(action);
      return;
    }
    if (state !== 'down') return;
    if (!screenStack.getTopScreen()) return;
    if (action === 'up' || action === 'down' || action === 'left' || action === 'right') {
      screenStack.handleDirectionalInput(action, null);
    } else if (action === 'confirm') {
      screenStack.handleConfirmAction(document);
    } else if (action === 'back') {
      screenStack.handleBackAction();
    }
  });

  // Ocultar el menú principal heredado para evitar doble capa y montar el nuevo MainMenuView
  const legacyMainMenu = document.getElementById('main-menu');
  if (legacyMainMenu) {
    legacyMainMenu.classList.add('hidden');
    legacyMainMenu.classList.remove('menu-cover-active');
  }
  mainMenuView.mount();

  return {
    settingsStore,
    i18n,
    deviceTracker,
    glyphResolver,
    safeZoneLayout,
    focusStack,
    screenStack,
    uiAudio,
    confirmDialog,
    mainMenuVm,
    mainMenuView,
    settingsVm,
    settingsView,
    qteViewModel,
    qteOverlayView,
    qteArena,
    pwaInstaller,
    showMainMenu: () => mainMenuView.mount(),
    hideMainMenu: () => mainMenuView.unmount(),
    openSettings: (invoker = null) => settingsView.open(invoker),
    openQteArena: (invoker = null) => qteArena.open(invoker),
    hasBlockingScreen: () => screenStack.hasBlockingScreen()
  };
}
