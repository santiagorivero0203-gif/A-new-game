/**
 * @module MainMenuView
 * @description Vista MVVM minimalista del Menú Principal (semántica `UI_Menu_Main_*`):
 * - Fase `'title'`: portada limpia con título y botón "Toca la pantalla o presiona Enter"
 *   (tocar el fondo también avanza).
 * - Fase `'menu'`: únicamente las opciones esenciales (**Continuar Partida**, **Nueva Partida**
 *   y **Accesibilidad y Ajustes**).
 * - Accesos secundarios compactos en esquinas superiores (**Forja de Niveles** y **Prueba QTE**).
 * - Sin barra inferior de glifos/dispositivo, sin tarjeta de perfil ni modos bloqueados en portada.
 * @version 2.0.0
 */

import { createActionButton, UI_ICONS } from './MenuPrimitives.js';

export class MainMenuView {
  /**
   * @param {Object} deps
   * @param {HTMLElement} deps.hostEl
   * @param {import('./MainMenuViewModel.js').MainMenuViewModel} deps.viewModel
   * @param {import('./MenuPrimitives.js').ConfirmDialog} deps.confirmDialog
   * @param {import('../../i18n/I18nService.js').I18nService} deps.i18n
   * @param {import('../ScreenStack.js').ScreenStack} deps.screenStack
   * @param {import('../../core/InputDeviceTracker.js').InputDeviceTracker} deps.deviceTracker
   * @param {import('../UIAudioBridge.js').UIAudioBridge|null} [deps.audio]
   */
  constructor({ hostEl, viewModel, confirmDialog, i18n, screenStack, deviceTracker, audio = null }) {
    this.hostEl = hostEl;
    this.vm = viewModel;
    this.confirmDialog = confirmDialog;
    this.i18n = i18n;
    this.screenStack = screenStack;
    this.deviceTracker = deviceTracker;
    this.audio = audio;
    this._isMounted = false;
    this._refs = {};
    this._unsubs = [];
    this._lastPhase = null;
  }

  /** Abre el Menú Principal en la pila de pantallas y conecta suscripciones. */
  mount() {
    if (!this.hostEl || this._isMounted) return;
    this._isMounted = true;
    this._lastPhase = null;
    this.vm.refresh();
    this._buildDOM();
    this.hostEl.hidden = false;

    this._unsubs.push(
      this.vm.subscribe(() => this._sync()),
      this.i18n.subscribe(() => {
        this._buildDOM();
        this._sync();
      }),
      this.deviceTracker.onDeviceChange(() => this._syncPromptText())
    );

    const snap = this.vm.getSnapshot();
    const initialSelector = snap.screenPhase === 'menu'
      ? (snap.hasSave ? '#UI_Menu_Main_Btn_Play' : '#UI_Menu_Main_Btn_NewGame')
      : '#UI_Menu_Main_Btn_StartPrompt';

    this.screenStack.pushScreen({
      id: 'main_menu',
      containerEl: this.hostEl,
      navMode: 'linear',
      loop: true,
      modal: true,
      blocksGameplay: true,
      allowBack: true,
      initialFocusSelector: initialSelector,
      onRequestClose: () => {
        if (this.vm.getSnapshot().screenPhase === 'menu') {
          this.audio?.back?.();
          this.vm.returnToTitle();
        }
        return false;
      },
      onUnmount: () => this._cleanup()
    });
    this._sync();
  }

  unmount() {
    if (!this._isMounted) return;
    this.screenStack.popScreen('main_menu');
  }

  _cleanup() {
    this._isMounted = false;
    this._lastPhase = null;
    for (const u of this._unsubs) u();
    this._unsubs.length = 0;
    if (this.hostEl) {
      this.hostEl.hidden = true;
      this.hostEl.innerHTML = '';
    }
    this._refs = {};
  }

  _createCornerButton({ id, label, icon, onClick }) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = id;
    btn.className = 'ui-corner-btn';
    btn.setAttribute('aria-label', label);
    btn.title = label;

    const iconWrap = document.createElement('span');
    iconWrap.className = 'ui-corner-btn-icon';
    iconWrap.setAttribute('aria-hidden', 'true');
    iconWrap.innerHTML = icon;

    const text = document.createElement('span');
    text.className = 'ui-corner-btn-label';
    text.textContent = label;

    btn.append(iconWrap, text);
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.audio?.press?.();
      onClick();
    });
    btn.addEventListener('focus', () => this.audio?.focus?.());
    return btn;
  }

  _buildDOM() {
    const t = (k, p) => this.i18n.t(k, p);
    this.hostEl.innerHTML = '';
    this.hostEl.className = 'ui-arch-screen ui-main-menu-minimal';
    this.hostEl.setAttribute('role', 'region');
    this.hostEl.setAttribute('aria-label', t('menu.main.heading'));
    this.hostEl.dataset.uiNode = 'UI_Menu_Main_Root';

    // Edge Layer: fondo de portada limpio
    const bgLayer = document.createElement('div');
    bgLayer.className = 'ui-menu-bg-layer';
    bgLayer.setAttribute('aria-hidden', 'true');
    bgLayer.style.setProperty('--ui-menu-bg-image', "url('/assets/images/cover.jpg')");

    const scrimLayer = document.createElement('div');
    scrimLayer.className = 'ui-menu-scrim-layer ui-menu-scrim-layer--cover';
    scrimLayer.setAttribute('aria-hidden', 'true');

    // Safe Zone Layer
    const safeInner = document.createElement('div');
    safeInner.className = 'ui-menu-safe-inner ui-menu-safe-inner--cover';

    // Tocar cualquier zona libre en fase 'title' avanza a las opciones
    safeInner.addEventListener('click', (e) => {
      if (this.vm.getSnapshot().screenPhase !== 'title') return;
      if (e.target.closest('button, a, [role="alert"]')) return;
      this.audio?.press?.();
      this.vm.enterMenu();
    });

    // Barra superior de esquinas (botones secundarios discretos)
    const cornerBar = document.createElement('div');
    cornerBar.className = 'ui-menu-corner-bar';

    const btnEditor = this._createCornerButton({
      id: 'UI_Menu_Main_Btn_LevelEditor',
      label: t('menu.main.levelEditor'),
      icon: UI_ICONS.tools,
      onClick: () => this.vm.openLevelEditor()
    });

    const btnQteArena = this._createCornerButton({
      id: 'UI_Menu_Main_Btn_QteArena',
      label: t('menu.main.qteArena'),
      icon: UI_ICONS.target,
      onClick: () => this.vm.openQteArena()
    });

    cornerBar.append(btnEditor, btnQteArena);

    // Escenario central: Título + acción principal
    const stage = document.createElement('main');
    stage.className = 'ui-title-stage';

    const header = document.createElement('header');
    header.className = 'ui-title-header';

    const eyebrowRow = document.createElement('div');
    eyebrowRow.className = 'ui-eyebrow-row';
    const eyebrow = document.createElement('span');
    eyebrow.className = 'ui-eyebrow-tag';
    eyebrow.textContent = t('app.eyebrow');
    const wireBadge = document.createElement('span');
    wireBadge.className = 'ui-wireframe-badge';
    wireBadge.textContent = t('menu.main.wireframeBadge');
    wireBadge.hidden = !this.vm.getSnapshot().wireframeMode;
    eyebrowRow.append(eyebrow, wireBadge);

    const h1 = document.createElement('h1');
    h1.id = 'UI_Menu_Main_Title';
    h1.className = 'ui-display-title ui-display-title--cover';
    h1.textContent = t('menu.main.heading');

    const subtitle = document.createElement('p');
    subtitle.className = 'ui-display-subtitle';
    subtitle.textContent = t('menu.main.tagline');

    header.append(eyebrowRow, h1, subtitle);

    // Banner de error (oculto salvo fallo real de almacenamiento)
    const errorBanner = document.createElement('div');
    errorBanner.id = 'UI_Menu_Main_ErrorBanner';
    errorBanner.className = 'ui-alert-banner ui-cover-error';
    errorBanner.setAttribute('role', 'alert');
    errorBanner.hidden = true;

    const errContent = document.createElement('div');
    errContent.className = 'ui-alert-content';
    const errIcon = document.createElement('span');
    errIcon.setAttribute('aria-hidden', 'true');
    errIcon.innerHTML = UI_ICONS.alert;
    const errTextWrap = document.createElement('div');
    const errTitle = document.createElement('div');
    errTitle.className = 'ui-alert-title';
    errTitle.textContent = t('menu.main.saveErrorTitle');
    const errMsg = document.createElement('div');
    errTextWrap.append(errTitle, errMsg);
    errContent.append(errIcon, errTextWrap);

    const retryBtn = createActionButton({
      id: 'UI_Menu_Main_Btn_RetryLoad',
      label: t('common.retry'),
      variant: 'secondary',
      inline: true,
      audio: this.audio,
      onClick: () => this.vm.retryLoad()
    });
    errorBanner.append(errContent, retryBtn);

    // Zona inferior: Paso 1 (Toca la pantalla / Enter) -> Paso 2 (3 opciones esenciales)
    const actionArea = document.createElement('div');
    actionArea.className = 'ui-title-action-area';

    const startPromptBtn = document.createElement('button');
    startPromptBtn.type = 'button';
    startPromptBtn.id = 'UI_Menu_Main_Btn_StartPrompt';
    startPromptBtn.className = 'ui-start-prompt-btn';
    startPromptBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.audio?.press?.();
      this.vm.enterMenu();
    });
    startPromptBtn.addEventListener('focus', () => this.audio?.focus?.());

    const nav = document.createElement('nav');
    nav.id = 'UI_Menu_Main_Actions';
    nav.className = 'ui-main-menu-actions ui-main-menu-actions--centered';
    nav.setAttribute('aria-label', t('menu.main.heading'));

    const btnPlay = createActionButton({
      id: 'UI_Menu_Main_Btn_Play',
      label: t('menu.main.continue'),
      variant: 'primary',
      icon: UI_ICONS.play,
      audio: this.audio,
      onClick: () => void this.vm.playOrContinue()
    });

    const btnNew = createActionButton({
      id: 'UI_Menu_Main_Btn_NewGame',
      label: t('menu.main.newGame'),
      variant: 'secondary',
      icon: UI_ICONS.continue,
      audio: this.audio,
      onClick: () => {
        const snap = this.vm.getSnapshot();
        if (snap.hasSave) {
          this.confirmDialog.open({
            title: t('menu.main.confirmNewTitle'),
            body: t('menu.main.confirmNewBody', { profileName: snap.profileName || t('app.title') }),
            confirmLabel: t('menu.main.confirmNewAction'),
            onConfirm: () => void this.vm.startNewGame()
          });
        } else {
          void this.vm.startNewGame();
        }
      }
    });

    const btnSettings = createActionButton({
      id: 'UI_Menu_Main_Btn_Settings',
      label: t('menu.main.settings'),
      variant: 'secondary',
      icon: UI_ICONS.settings,
      audio: this.audio,
      onClick: () => this.vm.openSettings()
    });

    nav.append(btnPlay, btnNew, btnSettings);
    actionArea.append(startPromptBtn, nav);

    stage.append(header, errorBanner, actionArea);
    safeInner.append(cornerBar, stage);
    this.hostEl.append(bgLayer, scrimLayer, safeInner);

    this._refs = { wireBadge, errorBanner, errMsg, startPromptBtn, nav, btnPlay, btnNew, btnSettings };
    this._syncPromptText();
  }

  _syncPromptText() {
    if (!this._refs.startPromptBtn) return;
    const isTouch = this.deviceTracker.getActiveFamily() === 'touch';
    this._refs.startPromptBtn.textContent = this.i18n.t(
      isTouch ? 'menu.main.pressStartTouch' : 'menu.main.pressStart'
    );
  }

  _sync() {
    if (!this._isMounted || !this._refs.nav) return;
    const t = (k, p) => this.i18n.t(k, p);
    const snap = this.vm.getSnapshot();

    this._refs.wireBadge.hidden = !snap.wireframeMode;
    this._syncPromptText();

    const isTitlePhase = snap.screenPhase !== 'menu';
    this._refs.startPromptBtn.hidden = !isTitlePhase;
    this._refs.nav.hidden = isTitlePhase;

    // Continuar solo aparece si hay partida guardada; Nueva Partida pasa a primaria si no hay save.
    this._refs.btnPlay.hidden = !snap.hasSave;
    this._refs.btnPlay.updateState({
      label: t('menu.main.continue'),
      icon: UI_ICONS.play,
      loading: snap.isLoading,
      loadingLabel: t('menu.main.loadingLaunch')
    });

    this._refs.btnNew.classList.toggle('ui-btn--primary', !snap.hasSave);
    this._refs.btnNew.classList.toggle('ui-btn--secondary', snap.hasSave);
    this._refs.btnNew.updateState({
      label: t('menu.main.newGame'),
      icon: snap.hasSave ? UI_ICONS.continue : UI_ICONS.play,
      loading: snap.isLoading,
      loadingLabel: t('menu.main.loadingLaunch')
    });

    if (snap.saveError) {
      this._refs.errorBanner.hidden = false;
      this._refs.errMsg.textContent = snap.saveError;
    } else {
      this._refs.errorBanner.hidden = true;
    }

    // Mover el foco suavemente al cambiar entre portada y menú principal
    if (this._lastPhase !== snap.screenPhase) {
      this._lastPhase = snap.screenPhase;
      const target = isTitlePhase
        ? this._refs.startPromptBtn
        : (snap.hasSave ? this._refs.btnPlay : this._refs.btnNew);
      if (target && !target.hidden) {
        target.focus?.({ preventScroll: true });
      }
    }
  }
}
