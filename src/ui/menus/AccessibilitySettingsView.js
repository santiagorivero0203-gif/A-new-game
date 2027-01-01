/**
 * @module AccessibilitySettingsView
 * @description Vista MVVM de Accesibilidad y Ajustes (semántica `UI_Menu_Settings_*`).
 * Incluye las 4 pestañas (`Visual y Lectura`, `QTE y Combate`, `Controles y Glifos`, `Audio y Sistema`),
 * vista previa en vivo, banner de error de almacenamiento, confirmaciones destructivas
 * seguras y botón consistente de retorno (`Esc` / `B` / `Círculo`).
 * @version 1.0.0
 */

import { applyPanel9Slice, createActionButton, UI_ICONS } from './MenuPrimitives.js';
import { SETTINGS_TABS } from './AccessibilitySettingsViewModel.js';

export class AccessibilitySettingsView {
  /**
   * @param {Object} deps
   * @param {HTMLElement} deps.hostEl
   * @param {import('./AccessibilitySettingsViewModel.js').AccessibilitySettingsViewModel} deps.viewModel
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
    this._isOpen = false;
    this._skipListRebuild = false;
    this._unsubs = [];
    this._refs = {};
  }

  open(invokerEl = null) {
    if (!this.hostEl || this._isOpen) return;
    this._isOpen = true;
    this._buildDOM();
    this.hostEl.hidden = false;

    this._unsubs.push(
      this.vm.subscribe(() => this._renderBodyOnly()),
      this.i18n.subscribe(() => {
        const activeId = document.activeElement?.id || null;
        this._buildDOM();
        this._renderBodyOnly();
        if (activeId) document.getElementById(activeId)?.focus?.({ preventScroll: true });
      }),
      this.deviceTracker.onDeviceChange(() => this._syncFooter())
    );

    this.screenStack.pushScreen({
      id: 'accessibility_settings',
      containerEl: this.hostEl,
      navMode: 'linear',
      loop: true,
      modal: true,
      blocksGameplay: true,
      allowBack: true,
      initialFocusSelector: '#UI_Menu_Settings_Tab_visual',
      returnFocusEl: invokerEl,
      onUnmount: () => this._cleanup(),
      onRequestClose: () => {
        this.audio?.back?.();
      }
    });
    this._renderBodyOnly();
  }

  close() {
    if (!this._isOpen) return;
    this.screenStack.popScreen('accessibility_settings');
  }

  _cleanup() {
    this._isOpen = false;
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
    this.hostEl.className = 'ui-arch-modal';
    this.hostEl.setAttribute('role', 'dialog');
    this.hostEl.setAttribute('aria-modal', 'true');
    this.hostEl.setAttribute('aria-labelledby', 'UI_Menu_Settings_Title');
    this.hostEl.dataset.uiNode = 'UI_Menu_Settings_Root';

    const shell = applyPanel9Slice(document.createElement('div'));
    shell.classList.add('ui-modal-shell');

    // Header
    const header = document.createElement('header');
    header.className = 'ui-modal-header';
    const headingGroup = document.createElement('div');
    headingGroup.className = 'ui-modal-heading-group';
    const title = document.createElement('h1');
    title.id = 'UI_Menu_Settings_Title';
    title.className = 'ui-modal-title';
    title.textContent = t('settings.title');
    const sub = document.createElement('p');
    sub.className = 'ui-modal-subtitle';
    sub.textContent = t('settings.subtitle');
    headingGroup.append(title, sub);

    const backBtn = createActionButton({
      id: 'UI_Menu_Settings_Btn_Back',
      label: t('common.back'),
      variant: 'secondary',
      inline: true,
      icon: UI_ICONS.back,
      audio: this.audio,
      onClick: () => this.close()
    });
    header.append(headingGroup, backBtn);

    // Error banner (unhappy path)
    const errBanner = document.createElement('div');
    errBanner.id = 'UI_Menu_Settings_ErrorBanner';
    errBanner.className = 'ui-alert-banner';
    errBanner.setAttribute('role', 'alert');
    errBanner.hidden = true;
    const errContent = document.createElement('div');
    errContent.className = 'ui-alert-content';
    const errText = document.createElement('span');
    errContent.innerHTML = `<span aria-hidden="true">${UI_ICONS.alert}</span>`;
    errContent.appendChild(errText);
    const retryBtn = createActionButton({
      id: 'UI_Menu_Settings_Btn_Retry',
      label: t('common.retry'),
      variant: 'secondary',
      inline: true,
      audio: this.audio,
      onClick: () => this.vm.retryPersist()
    });
    errBanner.append(errContent, retryBtn);

    // Tabs
    const tabBar = document.createElement('div');
    tabBar.className = 'ui-tabs-bar';
    tabBar.setAttribute('role', 'tablist');
    const tabBtns = {};
    for (const tabKey of SETTINGS_TABS) {
      const tb = document.createElement('button');
      tb.type = 'button';
      tb.id = `UI_Menu_Settings_Tab_${tabKey}`;
      tb.className = 'ui-tab';
      tb.setAttribute('role', 'tab');
      tb.textContent = t(`settings.tab.${tabKey}`);
      tb.addEventListener('click', () => {
        this.audio?.press?.();
        this.vm.setTab(tabKey);
      });
      tb.addEventListener('focus', () => this.audio?.focus?.());
      tabBtns[tabKey] = tb;
      tabBar.appendChild(tb);
    }

    // Body: list + live preview
    const body = document.createElement('div');
    body.className = 'ui-settings-body';
    const list = document.createElement('div');
    list.className = 'ui-settings-list';
    list.id = 'UI_Menu_Settings_PanelList';
    list.setAttribute('role', 'tabpanel');

    const preview = document.createElement('aside');
    preview.className = 'ui-settings-preview-card';
    preview.id = 'UI_Menu_Settings_Preview';
    const pTitle = document.createElement('h2');
    pTitle.className = 'ui-status-card-title';
    pTitle.textContent = t('settings.preview.heading');
    const pSample = document.createElement('p');
    pSample.className = 'ui-status-card-body';
    pSample.textContent = t('settings.preview.sample');
    const chips = document.createElement('div');
    chips.className = 'ui-badge-row';
    chips.innerHTML = [
      `<span class="ui-semantic-chip ui-semantic-chip--ok">${UI_ICONS.check}<span>${t('settings.preview.badgeOk')}</span></span>`,
      `<span class="ui-semantic-chip ui-semantic-chip--warn">${UI_ICONS.alert}<span>${t('settings.preview.badgeWarn')}</span></span>`,
      `<span class="ui-semantic-chip ui-semantic-chip--err">${UI_ICONS.alert}<span>${t('settings.preview.badgeErr')}</span></span>`
    ].join('');
    const pBuild = document.createElement('p');
    pBuild.className = 'ui-status-card-meta';
    pBuild.textContent = t('settings.buildInfo', { version: this.vm.buildVersion });
    preview.append(pTitle, pSample, chips, pBuild);

    body.append(list, preview);

    const footer = document.createElement('footer');
    footer.className = 'ui-modal-footer';
    footer.id = 'UI_Menu_Settings_Footer';

    shell.append(header, errBanner, tabBar, body, footer);
    this.hostEl.appendChild(shell);

    this._refs = { errBanner, errText, tabBtns, list, footer };
    this._syncFooter();
  }

  _makeSwitchRow(id, label, desc, checked, onToggle) {
    const row = document.createElement('div');
    row.className = 'ui-setting-row';
    const copy = document.createElement('div');
    copy.className = 'ui-setting-copy';
    const lbl = document.createElement('span');
    lbl.className = 'ui-setting-label';
    lbl.id = `${id}_Label`;
    lbl.textContent = label;
    const d = document.createElement('span');
    d.className = 'ui-setting-desc';
    d.textContent = desc;
    copy.append(lbl, d);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = id;
    btn.className = 'ui-switch';
    btn.setAttribute('role', 'switch');
    btn.setAttribute('aria-checked', checked ? 'true' : 'false');
    btn.setAttribute('aria-labelledby', lbl.id);
    const track = document.createElement('span');
    track.className = 'ui-switch-track';
    track.setAttribute('aria-hidden', 'true');
    const thumb = document.createElement('span');
    thumb.className = 'ui-switch-thumb';
    track.appendChild(thumb);
    const stateTxt = document.createElement('span');
    stateTxt.textContent = checked ? this.i18n.t('common.on') : this.i18n.t('common.off');
    btn.append(track, stateTxt);

    btn.addEventListener('click', () => {
      this.audio?.press?.();
      onToggle(!checked);
    });
    btn.addEventListener('focus', () => this.audio?.focus?.());
    row.append(copy, btn);
    return row;
  }

  _makeSegmentedRow(id, label, desc, options, activeVal, onSelect) {
    const row = document.createElement('div');
    row.className = 'ui-setting-row';
    const copy = document.createElement('div');
    copy.className = 'ui-setting-copy';
    const lbl = document.createElement('span');
    lbl.className = 'ui-setting-label';
    lbl.textContent = label;
    const d = document.createElement('span');
    d.className = 'ui-setting-desc';
    d.textContent = desc;
    copy.append(lbl, d);

    const group = document.createElement('div');
    group.className = 'ui-segmented-group';
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', label);

    for (const opt of options) {
      const b = document.createElement('button');
      b.type = 'button';
      b.id = `${id}_${String(opt.value)}`;
      b.className = 'ui-segmented-btn';
      b.setAttribute('aria-pressed', opt.value === activeVal ? 'true' : 'false');
      b.textContent = opt.label;
      b.addEventListener('click', () => {
        this.audio?.press?.();
        onSelect(opt.value);
      });
      b.addEventListener('focus', () => this.audio?.focus?.());
      group.appendChild(b);
    }

    row.append(copy, group);
    return row;
  }

  _makeSliderRow(id, label, desc, { min, max, step, value, formatValue }, onChange) {
    const row = document.createElement('div');
    row.className = 'ui-setting-row';
    const copy = document.createElement('div');
    copy.className = 'ui-setting-copy';
    const lbl = document.createElement('label');
    lbl.className = 'ui-setting-label';
    lbl.htmlFor = id;
    lbl.textContent = label;
    const d = document.createElement('span');
    d.className = 'ui-setting-desc';
    d.textContent = desc;
    copy.append(lbl, d);

    const wrap = document.createElement('div');
    wrap.className = 'ui-slider-wrap';
    const input = document.createElement('input');
    input.type = 'range';
    input.id = id;
    input.className = 'ui-slider';
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    input.value = String(value);

    const readout = document.createElement('span');
    readout.className = 'ui-slider-readout';
    readout.textContent = formatValue(value);

    input.addEventListener('input', () => {
      const v = Number(input.value);
      readout.textContent = formatValue(v);
    });
    input.addEventListener('change', () => {
      this.audio?.press?.();
      this._skipListRebuild = true;
      try {
        onChange(Number(input.value));
      } finally {
        this._skipListRebuild = false;
      }
    });
    input.addEventListener('focus', () => this.audio?.focus?.());

    wrap.append(input, readout);
    row.append(copy, wrap);
    return row;
  }

  _renderBodyOnly() {
    if (!this._isOpen || !this._refs.list) return;
    const focusedId = document.activeElement?.id || null;
    const snap = this.vm.getSnapshot();
    const s = snap.settings;
    const t = (k, p) => this.i18n.t(k, p);

    if (snap.error) {
      this._refs.errBanner.hidden = false;
      this._refs.errText.textContent = t('settings.saveError', { reason: snap.error.message });
    } else {
      this._refs.errBanner.hidden = true;
    }

    for (const tabKey of SETTINGS_TABS) {
      const tb = this._refs.tabBtns[tabKey];
      const active = snap.activeTab === tabKey;
      tb?.setAttribute('aria-selected', active ? 'true' : 'false');
    }

    if (this._skipListRebuild) return;

    const list = this._refs.list;
    list.innerHTML = '';

    if (snap.activeTab === 'visual') {
      list.append(
        this._makeSegmentedRow('UI_Menu_Settings_Theme', t('settings.theme.label'), t('settings.theme.desc'), [
          { value: 'default', label: t('settings.theme.default') },
          { value: 'high-contrast', label: t('settings.theme.highContrast') },
          { value: 'colorblind-safe', label: t('settings.theme.colorblind') }
        ], s.theme, (v) => this.vm.updateSetting('theme', v)),
        this._makeSliderRow('UI_Menu_Settings_TextScale', t('settings.textScale.label'), t('settings.textScale.desc'), {
          min: 1.0, max: 2.0, step: 0.1, value: s.textScale,
          formatValue: (v) => t('settings.textScale.value', { pct: Math.round(v * 100) })
        }, (v) => this.vm.updateSetting('textScale', v)),
        this._makeSegmentedRow('UI_Menu_Settings_Density', t('settings.density.label'), t('settings.density.desc'), [
          { value: 'desktop', label: t('settings.density.desktop') },
          { value: 'tv', label: t('settings.density.tv') }
        ], s.displayPreset, (v) => this.vm.updateSetting('displayPreset', v)),
        this._makeSliderRow('UI_Menu_Settings_SafeZone', t('settings.safeZone.label'), t('settings.safeZone.desc'), {
          min: 0.85, max: 1.0, step: 0.01, value: s.safeZoneScale,
          formatValue: (v) => t('settings.safeZone.value', { pct: Math.round(v * 100) })
        }, (v) => this.vm.updateSetting('safeZoneScale', v)),
        this._makeSwitchRow('UI_Menu_Settings_ReducedMotion', t('settings.reducedMotion.label'), t('settings.reducedMotion.desc'), s.reducedMotion, (v) => this.vm.updateSetting('reducedMotion', v)),
        this._makeSwitchRow('UI_Menu_Settings_Wireframe', t('settings.wireframe.label'), t('settings.wireframe.desc'), s.wireframePreview, (v) => this.vm.updateSetting('wireframePreview', v))
      );
    } else if (snap.activeTab === 'qte') {
      const arenaBtn = createActionButton({
        id: 'UI_Menu_Settings_Btn_OpenQteArena',
        label: t('settings.openQteArena'),
        variant: 'primary',
        icon: UI_ICONS.target,
        audio: this.audio,
        onClick: () => {
          this.close();
          this.vm.openQteArena();
        }
      });
      list.append(
        this._makeSegmentedRow('UI_Menu_Settings_QteWindow', t('settings.qteWindow.label'), t('settings.qteWindow.desc'), [
          { value: 1.0, label: t('settings.qteWindow.x1') },
          { value: 1.5, label: t('settings.qteWindow.x15') },
          { value: 2.0, label: t('settings.qteWindow.x2') },
          { value: 'unlimited', label: t('settings.qteWindow.unlimited') }
        ], s.qteWindowMultiplier, (v) => this.vm.updateSetting('qteWindowMultiplier', v)),
        this._makeSegmentedRow('UI_Menu_Settings_QtePos', t('settings.qtePos.label'), t('settings.qtePos.desc'), [
          { value: 'anchored', label: t('settings.qtePos.anchored') },
          { value: 'fixed', label: t('settings.qtePos.fixed') }
        ], s.qtePositionMode, (v) => this.vm.updateSetting('qtePositionMode', v)),
        this._makeSegmentedRow('UI_Menu_Settings_QteScrim', t('settings.qteScrim.label'), t('settings.qteScrim.desc'), [
          { value: 'light', label: t('settings.qteScrim.light') },
          { value: 'medium', label: t('settings.qteScrim.medium') },
          { value: 'dark', label: t('settings.qteScrim.dark') }
        ], s.qteScrim, (v) => this.vm.updateSetting('qteScrim', v)),
        this._makeSegmentedRow('UI_Menu_Settings_QteSize', t('settings.qteSize.label'), t('settings.qteSize.desc'), [
          { value: 's', label: t('settings.qteSize.s') },
          { value: 'm', label: t('settings.qteSize.m') },
          { value: 'l', label: t('settings.qteSize.l') },
          { value: 'xl', label: t('settings.qteSize.xl') }
        ], s.qteGlyphSize, (v) => this.vm.updateSetting('qteGlyphSize', v)),
        this._makeSwitchRow('UI_Menu_Settings_MashToHold', t('settings.qteMashToHold.label'), t('settings.qteMashToHold.desc'), s.qteConvertMashToHold, (v) => this.vm.updateSetting('qteConvertMashToHold', v)),
        this._makeSwitchRow('UI_Menu_Settings_HoldToToggle', t('settings.qteHoldToToggle.label'), t('settings.qteHoldToToggle.desc'), s.qteConvertHoldToToggle, (v) => this.vm.updateSetting('qteConvertHoldToToggle', v)),
        this._makeSwitchRow('UI_Menu_Settings_QteAuto', t('settings.qteAuto.label'), t('settings.qteAuto.desc'), s.qteAutoComplete, (v) => this.vm.updateSetting('qteAutoComplete', v)),
        this._makeSliderRow('UI_Menu_Settings_GameSpeed', t('settings.gameSpeed.label'), t('settings.gameSpeed.desc'), {
          min: 0.5, max: 1.0, step: 0.1, value: s.gameSpeed,
          formatValue: (v) => t('settings.gameSpeed.value', { pct: Math.round(v * 100) })
        }, (v) => this.vm.updateSetting('gameSpeed', v)),
        arenaBtn
      );
    } else if (snap.activeTab === 'controls') {
      list.append(
        this._makeSegmentedRow('UI_Menu_Settings_Glyphs', t('settings.glyphs.label'), t('settings.glyphs.desc'), [
          { value: 'auto', label: t('settings.glyphs.auto') },
          { value: 'kbm', label: t('settings.glyphs.kbm') },
          { value: 'xbox', label: t('settings.glyphs.xbox') },
          { value: 'playstation', label: t('settings.glyphs.playstation') },
          { value: 'switch', label: t('settings.glyphs.switch') },
          { value: 'touch', label: t('settings.glyphs.touch') }
        ], s.glyphFamily, (v) => this.vm.updateSetting('glyphFamily', v)),
        this._makeSegmentedRow('UI_Menu_Settings_Vibration', t('settings.vibration.label'), t('settings.vibration.desc'), [
          { value: 'experiential', label: t('settings.vibration.experiential') },
          { value: 'functional', label: t('settings.vibration.functional') },
          { value: 'off', label: t('settings.vibration.off') }
        ], s.vibrationMode, (v) => this.vm.updateSetting('vibrationMode', v)),
        this._makeSwitchRow('UI_Menu_Settings_TouchHud', t('settings.touchHud.label'), t('settings.touchHud.desc'), s.forceTouchControls, (v) => this.vm.updateSetting('forceTouchControls', v))
      );
    } else {
      const btnReplay = createActionButton({
        id: 'UI_Menu_Settings_Btn_ReplayTutorial',
        label: t('settings.replayTutorial'),
        variant: 'secondary',
        audio: this.audio,
        onClick: () => {
          this.vm.replayTutorial();
          btnReplay.updateState({ label: t('settings.replayTutorialDone') });
        }
      });
      const btnReset = createActionButton({
        id: 'UI_Menu_Settings_Btn_ResetDefaults',
        label: t('settings.resetDefaults'),
        variant: 'secondary',
        audio: this.audio,
        onClick: () => {
          this.confirmDialog.open({
            title: t('settings.confirmResetTitle'),
            body: t('settings.confirmResetBody'),
            confirmLabel: t('settings.confirmResetAction'),
            onConfirm: () => this.vm.resetDefaults()
          });
        }
      });
      const btnClearSave = createActionButton({
        id: 'UI_Menu_Settings_Btn_ClearSave',
        label: t('settings.clearSave'),
        variant: 'danger',
        audio: this.audio,
        onClick: () => {
          this.confirmDialog.open({
            title: t('settings.confirmClearSaveTitle'),
            body: t('settings.confirmClearSaveBody'),
            confirmLabel: t('settings.confirmClearSaveAction'),
            onConfirm: () => void this.vm.clearSaveData()
          });
        }
      });

      const pwa = snap.pwa;
      const pwaRow = document.createElement('div');
      pwaRow.className = 'ui-setting-row';
      pwaRow.id = 'UI_Menu_Settings_InstallRow';
      const pwaCopy = document.createElement('div');
      pwaCopy.className = 'ui-setting-copy';
      const pwaLbl = document.createElement('span');
      pwaLbl.className = 'ui-setting-label';
      pwaLbl.textContent = t('settings.pwa.label', { platform: t(`settings.pwa.platform.${pwa.platform}`) });
      const pwaDesc = document.createElement('span');
      pwaDesc.className = 'ui-setting-desc';
      pwaDesc.textContent = t(`settings.pwa.guide.${pwa.installGuideKey}`);
      pwaCopy.append(pwaLbl, pwaDesc);
      pwaRow.appendChild(pwaCopy);

      if (pwa.canInstall) {
        const btnInstall = createActionButton({
          id: 'UI_Menu_Settings_Btn_InstallApp',
          label: t('settings.pwa.installBtn'),
          variant: 'primary',
          inline: true,
          icon: UI_ICONS.download,
          audio: this.audio,
          onClick: () => void this.vm.installApp()
        });
        btnInstall.updateState({
          loading: pwa.isInstalling,
          loadingLabel: t('settings.pwa.installing')
        });
        pwaRow.appendChild(btnInstall);
      } else {
        const badge = document.createElement('span');
        if (pwa.isInstalled) {
          badge.className = 'ui-semantic-chip ui-semantic-chip--ok';
          badge.innerHTML = `${UI_ICONS.check}<span>${t('settings.pwa.badgeInstalled')}</span>`;
        } else if (pwa.isInAppBrowser) {
          badge.className = 'ui-semantic-chip ui-semantic-chip--warn';
          badge.innerHTML = `${UI_ICONS.alert}<span>${t('settings.pwa.badgeOpenBrowser')}</span>`;
        } else {
          badge.className = 'ui-semantic-chip ui-semantic-chip--warn';
          badge.innerHTML = `${UI_ICONS.download}<span>${t('settings.pwa.badgeManual')}</span>`;
        }
        pwaRow.appendChild(badge);
      }

      list.append(
        this._makeSwitchRow('UI_Menu_Settings_AudioMute', t('settings.audioMute.label'), t('settings.audioMute.desc'), !s.audioMuted, (v) => this.vm.updateSetting('audioMuted', !v)),
        this._makeSliderRow('UI_Menu_Settings_AudioVolume', t('settings.audioVolume.label'), t('settings.audioVolume.desc'), {
          min: 0.0, max: 1.0, step: 0.05, value: s.audioVolume,
          formatValue: (v) => t('settings.audioVolume.value', { pct: Math.round(v * 100) })
        }, (v) => this.vm.updateSetting('audioVolume', v)),
        this._makeSwitchRow('UI_Menu_Settings_Minimap', t('settings.minimap.label'), t('settings.minimap.desc'), !s.minimapCollapsed, (v) => this.vm.updateSetting('minimapCollapsed', !v)),
        this._makeSwitchRow('UI_Menu_Settings_Pseudoloc', t('settings.pseudoloc.label'), t('settings.pseudoloc.desc'), s.pseudoloc, (v) => this.vm.updateSetting('pseudoloc', v)),
        pwaRow,
        btnReplay,
        btnReset,
        btnClearSave
      );
    }

    if (focusedId && this.hostEl.contains(document.getElementById(focusedId))) {
      document.getElementById(focusedId)?.focus?.({ preventScroll: true });
    }
  }

  _syncFooter() {
    if (!this._refs.footer) return;
    const t = (k, p) => this.i18n.t(k, p);
    const prompts = document.createElement('div');
    prompts.className = 'ui-footer-prompts';
    prompts.innerHTML = [
      `<span class="ui-prompt-pair">${this.glyphResolver.renderBadgeHtml('navigate')}<span>${t('common.navigate')}</span></span>`,
      `<span class="ui-prompt-pair">${this.glyphResolver.renderBadgeHtml('confirm')}<span>${t('common.select')}</span></span>`,
      `<span class="ui-prompt-pair">${this.glyphResolver.renderBadgeHtml('back')}<span>${t('common.back')}</span></span>`
    ].join('');
    this._refs.footer.innerHTML = '';
    this._refs.footer.appendChild(prompts);
  }
}
