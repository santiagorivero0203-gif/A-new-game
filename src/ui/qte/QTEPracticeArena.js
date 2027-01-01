/**
 * @module QTEPracticeArena
 * @description Escena verificable de prueba de QTEs AAA / XAG v3.2 accesible desde el
 * Menú Principal y desde Ajustes de Accesibilidad sin afectar el guardado de campaña.
 * Muestra telemetría en vivo (fase, anticipación 1.0 s, ventana 1.5 s, destellos/s <= 3)
 * y permite probar Tap, Mash->Hold (<3 s), Hold->Toggle, Auto-complete y Pausa libre.
 * @version 1.0.0
 */

import { applyPanel9Slice, createActionButton, UI_ICONS } from '../menus/MenuPrimitives.js';
import { getModeTokens } from '../tokens.generated.js';

export class QTEPracticeArena {
  /**
   * @param {Object} deps
   * @param {HTMLElement} deps.hostEl
   * @param {import('../../systems/QTEViewModel.js').QTEViewModel} deps.qteViewModel
   * @param {import('../ScreenStack.js').ScreenStack} deps.screenStack
   * @param {import('../../i18n/I18nService.js').I18nService} deps.i18n
   * @param {import('../../core/SettingsStore.js').SettingsStore} deps.settingsStore
   * @param {import('../UIAudioBridge.js').UIAudioBridge|null} [deps.audio]
   */
  constructor({ hostEl, qteViewModel, screenStack, i18n, settingsStore, audio = null }) {
    this.hostEl = hostEl;
    this.vm = qteViewModel;
    this.screenStack = screenStack;
    this.i18n = i18n;
    this.settingsStore = settingsStore;
    this.audio = audio;
    this._isOpen = false;
    this._rafId = null;
    this._lastTs = 0;
    this._dummyPhase = 0;
    this._dummyPos = { x: 180, y: 120 };
    this._canvas = null;
    this._ctx = null;
    this._telemetryEl = null;
    this._statusEl = null;
    this._pauseBtn = null;
    this._unsubVm = null;
    this._onKeyDown = (e) => {
      if (!this._isOpen || e.repeat) return;
      const snap = this.vm.getSnapshot();
      if (!snap.active) return;
      if (e.code === 'Space' && snap.action === 'dodge') {
        e.preventDefault();
        this.vm.handleActionDown('dodge');
      } else if (e.code === 'KeyJ' && snap.action === 'attack') {
        e.preventDefault();
        this.vm.handleActionDown('attack');
      } else if (e.code === 'KeyE' && snap.action === 'interact') {
        e.preventDefault();
        this.vm.handleActionDown('interact');
      } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        if (snap.action === 'parry') {
          e.preventDefault();
          this.vm.handleActionDown('parry');
        }
      } else if (e.code === 'KeyP') {
        e.preventDefault();
        snap.paused ? this.vm.resume() : this.vm.pause();
      }
    };
    this._onKeyUp = (e) => {
      if (!this._isOpen) return;
      const snap = this.vm.getSnapshot();
      if (e.code === 'Space') this.vm.handleActionUp('dodge');
      else if (e.code === 'KeyJ') this.vm.handleActionUp('attack');
      else if (e.code === 'KeyE') this.vm.handleActionUp('interact');
      else if ((e.code === 'ShiftLeft' || e.code === 'ShiftRight') && snap.action === 'parry') this.vm.handleActionUp('parry');
    };
  }

  /** Cámara virtual para que `QTEOverlayView` proyecte el ancla sobre el muñeco de práctica. */
  getVirtualCamera() {
    const canvas = this._canvas;
    return {
      worldToScreen: (pt) => {
        if (!canvas) return { x: 640, y: 360 };
        const r = canvas.getBoundingClientRect();
        return {
          x: r.left + (pt.x / Math.max(1, canvas.width)) * r.width,
          y: r.top + (pt.y / Math.max(1, canvas.height)) * r.height
        };
      }
    };
  }

  open(invokerEl = null) {
    if (!this.hostEl || this._isOpen) return;
    this._isOpen = true;
    this._buildDOM();
    this.hostEl.hidden = false;

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    this._unsubVm = this.vm.subscribe((snap) => this._syncTelemetry(snap));

    this.screenStack.pushScreen({
      id: 'qte_arena',
      containerEl: this.hostEl,
      navMode: 'linear',
      loop: true,
      modal: true,
      blocksGameplay: true,
      allowBack: true,
      initialFocusSelector: '#UI_QTE_Arena_Btn_Tap',
      returnFocusEl: invokerEl,
      onUnmount: () => this._cleanup(),
      onRequestClose: () => {
        if (this.vm.getSnapshot().active && !this.vm.getSnapshot().paused) {
          this.vm.pause();
          return false;
        }
        this.audio?.back?.();
        return true;
      }
    });

    this._lastTs = performance.now();
    const tick = (now) => {
      if (!this._isOpen) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - this._lastTs) / 1000));
      this._lastTs = now;
      if (!this.vm.getSnapshot().paused) {
        this._dummyPhase += dt * (this.settingsStore.get('reducedMotion') ? 0.25 : 0.9);
      }
      this.vm.step(dt);
      this._drawCanvas();
      this._rafId = requestAnimationFrame(tick);
    };
    this._rafId = requestAnimationFrame(tick);
  }

  close() {
    if (!this._isOpen) return;
    this.screenStack.popScreen('qte_arena');
  }

  _cleanup() {
    this._isOpen = false;
    this.vm.cancel();
    if (this._rafId !== null) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    this._unsubVm?.();
    this._unsubVm = null;
    this._pauseBtn = null;
    if (this.hostEl) {
      this.hostEl.hidden = true;
      this.hostEl.innerHTML = '';
    }
  }

  _buildDOM() {
    const t = (k, p) => this.i18n.t(k, p);
    this.hostEl.innerHTML = '';
    this.hostEl.className = 'ui-arch-modal';
    this.hostEl.setAttribute('role', 'dialog');
    this.hostEl.setAttribute('aria-modal', 'true');
    this.hostEl.setAttribute('aria-labelledby', 'UI_QTE_Arena_Title');

    const shell = applyPanel9Slice(document.createElement('div'));
    shell.classList.add('ui-modal-shell');

    const header = document.createElement('header');
    header.className = 'ui-modal-header';
    const hg = document.createElement('div');
    hg.className = 'ui-modal-heading-group';
    const title = document.createElement('h1');
    title.id = 'UI_QTE_Arena_Title';
    title.className = 'ui-modal-title';
    title.textContent = t('qte.arena.title');
    const sub = document.createElement('p');
    sub.className = 'ui-modal-subtitle';
    sub.textContent = t('qte.arena.subtitle');
    hg.append(title, sub);

    const closeBtn = createActionButton({
      id: 'UI_QTE_Arena_Btn_Close',
      label: t('common.close'),
      variant: 'secondary',
      inline: true,
      icon: UI_ICONS.back,
      audio: this.audio,
      onClick: () => this.close()
    });
    header.append(hg, closeBtn);

    const stage = document.createElement('div');
    stage.className = 'ui-qte-arena-stage';
    const canvas = document.createElement('canvas');
    canvas.className = 'ui-qte-arena-canvas';
    canvas.width = 640;
    canvas.height = 240;
    canvas.setAttribute('aria-label', t('qte.arena.title'));
    stage.appendChild(canvas);
    this._canvas = canvas;
    this._ctx = canvas.getContext('2d');

    const telemetry = document.createElement('div');
    telemetry.className = 'ui-qte-telemetry';
    telemetry.id = 'UI_QTE_Arena_Telemetry';
    this._telemetryEl = telemetry;

    const status = document.createElement('p');
    status.className = 'ui-status-card-body';
    status.textContent = t('qte.arena.statusIdle');
    this._statusEl = status;

    const controls = document.createElement('div');
    controls.className = 'ui-qte-arena-controls';

    controls.append(
      createActionButton({
        id: 'UI_QTE_Arena_Btn_Tap',
        label: t('qte.arena.triggerTap', { action: t('action.dodge') }),
        variant: 'primary',
        icon: UI_ICONS.target,
        audio: this.audio,
        onClick: () => this.vm.start({
          id: 'arena_tap', action: 'dodge', mode: 'tap', direction: '▲',
          worldTarget: this._dummyPos, failureConsequence: 'checkpoint_rewind_5s',
          onComplete: (o) => this._reportOutcome(o)
        })
      }),
      createActionButton({
        id: 'UI_QTE_Arena_Btn_Mash',
        label: t('qte.arena.triggerMash'),
        variant: 'secondary',
        audio: this.audio,
        onClick: () => this.vm.start({
          id: 'arena_mash', action: 'interact', mode: 'mash', direction: '◆',
          worldTarget: this._dummyPos, holdDurationSec: 1.8, failureConsequence: 'branch',
          onComplete: (o) => this._reportOutcome(o)
        })
      }),
      createActionButton({
        id: 'UI_QTE_Arena_Btn_Hold',
        label: t('qte.arena.triggerHold'),
        variant: 'secondary',
        audio: this.audio,
        onClick: () => this.vm.start({
          id: 'arena_hold', action: 'parry', mode: 'hold', direction: '◀',
          worldTarget: this._dummyPos, holdDurationSec: 1.6, failureConsequence: 'tactical_damage',
          onComplete: (o) => this._reportOutcome(o)
        })
      }),
      this._pauseBtn = createActionButton({
        id: 'UI_QTE_Arena_Btn_Pause',
        label: t('qte.pauseBtn'),
        variant: 'ghost',
        audio: this.audio,
        onClick: () => {
          const s = this.vm.getSnapshot();
          s.paused ? this.vm.resume() : this.vm.pause();
        }
      })
    );

    shell.append(header, stage, telemetry, status, controls);
    this.hostEl.appendChild(shell);
    this._syncTelemetry(this.vm.getSnapshot());
  }

  _reportOutcome(outcome) {
    if (!this._statusEl || !outcome) return;
    const t = (k, p) => this.i18n.t(k, p);
    const key = outcome.status === 'failed'
      ? 'qte.result.failed'
      : outcome.status === 'auto_completed'
        ? 'qte.result.auto'
        : outcome.status === 'skipped'
          ? 'qte.result.skipped'
          : `qte.result.${outcome.grade || 'bronze'}`;
    this._statusEl.textContent = `${t(key)}${outcome.rewindSec ? ` (−${outcome.rewindSec}s)` : ''}`;
  }

  _syncTelemetry(snap) {
    if (!this._telemetryEl) return;
    const winLabel = Number.isFinite(snap.windowDurationSec) ? `${snap.windowDurationSec.toFixed(1)}s` : '∞';
    this._telemetryEl.textContent = this.i18n.t('qte.arena.telemetry', {
      phase: snap.phase,
      ant: snap.anticipationSec.toFixed(1),
      win: winLabel,
      hz: snap.flashRateHz
    });
    this._pauseBtn?.updateState?.({
      label: this.i18n.t(snap.paused ? 'qte.resumeBtn' : 'qte.pauseBtn')
    });
  }

  _drawCanvas() {
    const ctx = this._ctx;
    const canvas = this._canvas;
    if (!ctx || !canvas) return;
    const tokens = getModeTokens(this.settingsStore.get('theme')).semantic;
    const w = canvas.width;
    const h = canvas.height;

    this._dummyPos.x = Math.round(w * 0.5 + Math.sin(this._dummyPhase) * 140);
    this._dummyPos.y = Math.round(h * 0.54 + Math.cos(this._dummyPhase * 1.4) * 18);

    ctx.fillStyle = tokens['color.bg.deep'];
    ctx.fillRect(0, 0, w, h);

    // Línea de horizonte limpia
    ctx.fillStyle = tokens['color.surface.menu.base'];
    ctx.fillRect(0, h * 0.68, w, h * 0.32);
    ctx.fillStyle = tokens['color.border.control'];
    ctx.fillRect(0, h * 0.68, w, 2);

    // Silueta pixel-art del muñeco de entrenamiento
    const x = this._dummyPos.x;
    const y = this._dummyPos.y;
    ctx.fillStyle = tokens['color.bg.recessed'];
    ctx.fillRect(x - 20, y - 34, 40, 62);
    ctx.fillStyle = tokens['color.surface.menu.elevated'];
    ctx.fillRect(x - 16, y - 30, 32, 54);
    ctx.fillStyle = tokens['color.action.primary'];
    ctx.fillRect(x - 10, y - 16, 20, 8);
    ctx.fillRect(x - 6, y + 2, 12, 16);
  }
}
