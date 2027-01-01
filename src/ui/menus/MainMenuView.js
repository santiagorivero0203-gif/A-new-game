/**
 * @module MainMenuView
 * @description Vista MVVM del Menú Principal (semántica `UI_Menu_Main_*`):
 * - Separación Edge Layer (fondo limpio con >= 60% espacio negativo) + Safe Zone Layer.
 * - Soporta modo estructural Grey-Box (`data-ui-wireframe="true"`) y acabado artesanal 60-30-10.
 * - Maneja todos los unhappy paths: crónica vacía, nombres de 32 chars, error de guardado,
 *   modo bloqueado con candado + motivo, confirmación destructiva y loading anti-doble-clic.
 * - Barra inferior con glifos dinámicos `InputGlyphResolver`.
 * @version 1.0.0
 */

import { applyPanel9Slice, createActionButton, UI_ICONS } from './MenuPrimitives.js';

export class MainMenuView {
  /**
   * @param {Object} deps
   * @param {HTMLElement} deps.hostEl
   * @param {import('./MainMenuViewModel.js').MainMenuViewModel} deps.viewModel
   * @param {import('./MenuPrimitives.js').ConfirmDialog} deps.confirmDialog
   * @param {import('../../i18n/I18nService.js').I18nService} deps.i18n
   * @param {import('../ScreenStack.js').ScreenStack} deps.screenStack
   * @param {import('../InputGlyphResolver.js').InputGlyphResolver} deps.glyphResolver
   * @param {import('../../core/InputDeviceTracker.js').InputDeviceTracker} deps.deviceTracker
   * @param {import('../UIAudioBridge.js').UIAudioBridge|null} [deps.audio]
   */
  constructor({ hostEl, viewModel, confirmDialog, i18n, screenStack, glyphResolver, deviceTracker, audio = null }) {
    this.hostEl = hostEl;
    this.vm = viewModel;
    this.confirmDialog = confirmDialog;
    this.i18n = i18n;
    this.screenStack = screenStack;
    this.glyphResolver = glyphResolver;
    this.deviceTracker = deviceTracker;
    this.audio = audio;
    this._isMounted = false;
    this._refs = {};
    this._unsubs = [];
    this._bgLoaded = false;
  }

  /** Abre el Menú Principal en la pila de pantallas y conecta suscripciones. */
  mount() {
    if (!this.hostEl || this._isMounted) return;
    this._isMounted = true;
    this.vm.refresh();
    this._buildDOM();
    this.hostEl.hidden = false;

    this._unsubs.push(
      this.vm.subscribe(() => this._sync()),
      this.i18n.subscribe(() => {
        this._buildDOM();
        this._sync();
      }),
      this.deviceTracker.onDeviceChange(() => this._syncFooter())
    );

    this.screenStack.pushScreen({
      id: 'main_menu',
      containerEl: this.hostEl,
      navMode: 'linear',
      loop: true,
      modal: true,
      blocksGameplay: true,
      allowBack: false,
      initialFocusSelector: '#UI_Menu_Main_Btn_Play',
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
    for (const u of this._unsubs) u();
    this._unsubs.length = 0;
    if (this.hostEl) {
      this.hostEl.hidden = true;
      this.hostEl.innerHTML = '';
    }
    this._refs = {};
  }

  _buildDOM() {
    const t = (k, p) => this.i18n.t(k, p);
    this.hostEl.innerHTML = '';
    this.hostEl.className = 'ui-arch-screen';
    this.hostEl.setAttribute('role', 'region');
    this.hostEl.setAttribute('aria-label', t('menu.main.heading'));
    this.hostEl.dataset.uiNode = 'UI_Menu_Main_Root';

    // Edge Layer: fondo minimalista cargado bajo demanda
    const bgLayer = document.createElement('div');
    bgLayer.className = 'ui-menu-bg-layer';
    bgLayer.setAttribute('aria-hidden', 'true');
    if (!this._bgLoaded) {
      this._bgLoaded = true;
    }
    bgLayer.style.setProperty('--ui-menu-bg-image', "url('/assets/images/cover.jpg')");

    const scrimLayer = document.createElement('div');
    scrimLayer.className = 'ui-menu-scrim-layer';
    scrimLayer.setAttribute('aria-hidden', 'true');

    // Safe Zone Layer
    const safeInner = document.createElement('div');
    safeInner.className = 'ui-menu-safe-inner';

    const layout = document.createElement('main');
    layout.className = 'ui-main-menu-layout';

    // Columna izquierda: Título + Navegación primaria (60% espacio limpio alrededor)
    const rail = document.createElement('section');
    rail.className = 'ui-main-menu-rail';

    const header = document.createElement('header');
    header.className = 'ui-menu-header-group';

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
    h1.className = 'ui-display-title';
    h1.textContent = t('menu.main.heading');

    const subtitle = document.createElement('p');
    subtitle.className = 'ui-display-subtitle';
    subtitle.textContent = t('menu.main.tagline');

    header.append(eyebrowRow, h1, subtitle);

    // Nav botones (7 estados)
    const nav = document.createElement('nav');
    nav.className = 'ui-main-menu-actions';
    nav.setAttribute('aria-label', t('menu.main.heading'));

    const btnPlay = createActionButton({
      id: 'UI_Menu_Main_Btn_Play',
      label: t('menu.main.play'),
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

    const btnQteArena = createActionButton({
      id: 'UI_Menu_Main_Btn_QteArena',
      label: t('menu.main.qteArena'),
      variant: 'secondary',
      icon: UI_ICONS.target,
      audio: this.audio,
      onClick: () => this.vm.openQteArena()
    });

    const btnEditor = createActionButton({
      id: 'UI_Menu_Main_Btn_LevelEditor',
      label: t('menu.main.levelEditor'),
      variant: 'ghost',
      icon: UI_ICONS.tools,
      audio: this.audio,
      onClick: () => this.vm.openLevelEditor()
    });

    const btnArchon = createActionButton({
      id: 'UI_Menu_Main_Btn_ArchonLocked',
      label: t('menu.main.archonTrial'),
      variant: 'ghost',
      disabled: true,
      disabledReason: t('menu.main.archonLockedReason'),
      audio: this.audio,
      onClick: () => {}
    });

    nav.append(btnPlay, btnNew, btnSettings, btnQteArena, btnEditor, btnArchon);
    rail.append(header, nav);

    // Columna derecha: Estado de crónica (empty state / perfil 32 chars) + Banner de error si aplica
    const side = document.createElement('aside');
    side.className = 'ui-main-menu-side';

    const errorBanner = document.createElement('div');
    errorBanner.id = 'UI_Menu_Main_ErrorBanner';
    errorBanner.className = 'ui-alert-banner';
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

    const statusCard = applyPanel9Slice(document.createElement('div'));
    statusCard.id = 'UI_Menu_Main_StatusCard';
    const statusTitle = document.createElement('h2');
    statusTitle.className = 'ui-status-card-title';
    const statusBody = document.createElement('p');
    statusBody.className = 'ui-status-card-body';
    const statusMeta = document.createElement('p');
    statusMeta.className = 'ui-status-card-meta';
    statusCard.append(statusTitle, statusBody, statusMeta);

    side.append(errorBanner, statusCard);
    layout.append(rail, side);

    const footer = document.createElement('footer');
    footer.className = 'ui-footer-bar';
    footer.id = 'UI_Menu_Main_Footer';

    safeInner.append(layout, footer);
    this.hostEl.append(bgLayer, scrimLayer, safeInner);

    this._refs = { wireBadge, btnPlay, btnNew, btnArchon, errorBanner, errMsg, statusTitle, statusBody, statusMeta, footer };
    this._syncFooter();
  }

  _sync() {
    if (!this._isMounted || !this._refs.btnPlay) return;
    const t = (k, p) => this.i18n.t(k, p);
    const snap = this.vm.getSnapshot();

    this._refs.wireBadge.hidden = !snap.wireframeMode;
    this._refs.btnPlay.updateState({
      label: snap.hasSave ? t('menu.main.continue') : t('menu.main.play'),
      icon: snap.hasSave ? UI_ICONS.continue : UI_ICONS.play,
      loading: snap.isLoading,
      loadingLabel: t('menu.main.loadingLaunch')
    });
    this._refs.btnNew.hidden = !snap.hasSave;
    this._refs.btnArchon.updateState({
      disabled: !snap.archonUnlocked,
      disabledReason: snap.archonUnlocked ? '' : t('menu.main.archonLockedReason')
    });

    if (snap.saveError) {
      this._refs.errorBanner.hidden = false;
      this._refs.errMsg.textContent = snap.saveError;
    } else {
      this._refs.errorBanner.hidden = true;
    }

    if (snap.hasSave) {
      this._refs.statusTitle.textContent = snap.profileName || t('app.title');
      this._refs.statusBody.textContent = t('menu.main.saveSummary', {
        profileName: snap.profileName || t('app.title'),
        cores: snap.coresCount
      });
      this._refs.statusMeta.textContent = t('menu.main.saveLocation', {
        location: snap.locationName || t('app.subtitle')
      });
    } else {
      this._refs.statusTitle.textContent = t('menu.main.emptyChronicleTitle');
      this._refs.statusBody.textContent = t('menu.main.emptyChronicleBody');
      this._refs.statusMeta.textContent = t('menu.main.noSaveReason');
    }
  }

  _syncFooter() {
    if (!this._refs.footer) return;
    const t = (k, p) => this.i18n.t(k, p);
    const fam = this.deviceTracker.getActiveFamily();
    const prompts = document.createElement('div');
    prompts.className = 'ui-footer-prompts';
    prompts.innerHTML = [
      `<span class="ui-prompt-pair">${this.glyphResolver.renderBadgeHtml('navigate')}<span>${t('common.navigate')}</span></span>`,
      `<span class="ui-prompt-pair">${this.glyphResolver.renderBadgeHtml('confirm')}<span>${t('common.select')}</span></span>`
    ].join('');

    const devTag = document.createElement('span');
    devTag.className = 'ui-status-card-meta';
    devTag.textContent = t('common.device', { device: t(`device.${fam}`) });

    this._refs.footer.innerHTML = '';
    this._refs.footer.append(prompts, devTag);
  }
}
