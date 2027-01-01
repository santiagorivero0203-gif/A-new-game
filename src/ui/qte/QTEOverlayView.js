/**
 * @module QTEOverlayView
 * @description Renderizado vectorial SVG/GPU de baja latencia para `QTEViewModel`.
 * - Ancla en pantalla sobre el objeto (`camera.worldToScreen` acotado a `SafeZoneLayout`)
 *   o en posición fija accesible inferior-central (`qtePositionMode === 'fixed'`).
 * - Scrim oscuro configurable (`light / medium / dark`) + doble contorno alto contraste.
 * - Glifo SVG dinámico vía `InputGlyphResolver` (cambio en caliente multi-dispositivo).
 * - Cero flipbooks y cero animaciones de propiedades de layout (solo `transform`, `opacity`,
 *   `stroke-dashoffset`).
 * @version 1.0.0
 */

import { clampPointToSafeZone } from '../SafeZoneLayout.js';

const RING_RADIUS = 62;
const RING_CIRC = 2 * Math.PI * RING_RADIUS;

export class QTEOverlayView {
  /**
   * @param {Object} deps
   * @param {HTMLElement} deps.hostEl
   * @param {import('../systems/QTEViewModel.js').QTEViewModel} deps.viewModel
   * @param {import('../ui/InputGlyphResolver.js').InputGlyphResolver} deps.glyphResolver
   * @param {import('../ui/SafeZoneLayout.js').SafeZoneLayout} deps.safeZoneLayout
   * @param {import('../i18n/I18nService.js').I18nService} deps.i18n
   * @param {import('../core/InputDeviceTracker.js').InputDeviceTracker} deps.deviceTracker
   * @param {(() => { worldToScreen: (p: {x:number,y:number}) => {x:number,y:number} } | null)} [deps.getCamera]
   * @param {(() => boolean)} [deps.isOverModal]
   * @param {(() => void)} [deps.onPauseRequest]
   */
  constructor({ hostEl, viewModel, glyphResolver, safeZoneLayout, i18n, deviceTracker, getCamera = () => null, isOverModal = () => false, onPauseRequest = () => {} }) {
    this.hostEl = hostEl;
    this.vm = viewModel;
    this.glyphResolver = glyphResolver;
    this.safeZoneLayout = safeZoneLayout;
    this.i18n = i18n;
    this.deviceTracker = deviceTracker;
    this._getCamera = getCamera;
    this._isOverModal = isOverModal;
    this._onPauseRequest = onPauseRequest;
    this._refs = null;
    this._lastGlyphKey = '';

    this._buildDOM();
    this._unsubs = [
      this.vm.subscribe((snap) => this.render(snap)),
      this.deviceTracker.onDeviceChange(() => this.render(this.vm.getSnapshot())),
      this.i18n.subscribe(() => this.render(this.vm.getSnapshot()))
    ];
    this.render(this.vm.getSnapshot());
  }

  _buildDOM() {
    if (!this.hostEl) return;
    this.hostEl.innerHTML = '';
    this.hostEl.className = 'hud-qte-container';
    this.hostEl.hidden = true;
    this.hostEl.dataset.uiNode = 'HUD_QTE_Container';

    const anchor = document.createElement('div');
    anchor.className = 'hud-qte-anchor';
    anchor.id = 'HUD_QTE_Anchor';

    const scrim = document.createElement('div');
    scrim.className = 'hud-qte-scrim';
    scrim.id = 'HUD_QTE_Scrim';

    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('class', 'hud-qte-svg');
    svg.setAttribute('viewBox', '0 0 144 144');
    svg.setAttribute('aria-hidden', 'true');

    const track = document.createElementNS(svgNS, 'circle');
    track.setAttribute('class', 'hud-qte-ring-track');
    track.setAttribute('cx', '72'); track.setAttribute('cy', '72'); track.setAttribute('r', String(RING_RADIUS));

    const target = document.createElementNS(svgNS, 'circle');
    target.setAttribute('class', 'hud-qte-ring-target');
    target.setAttribute('cx', '72'); target.setAttribute('cy', '72'); target.setAttribute('r', '48');

    const anticipate = document.createElementNS(svgNS, 'circle');
    anticipate.setAttribute('class', 'hud-qte-ring-anticipate');
    anticipate.setAttribute('cx', '72'); anticipate.setAttribute('cy', '72'); anticipate.setAttribute('r', '48');

    const progress = document.createElementNS(svgNS, 'circle');
    progress.setAttribute('class', 'hud-qte-ring-progress');
    progress.setAttribute('cx', '72'); progress.setAttribute('cy', '72'); progress.setAttribute('r', String(RING_RADIUS));
    progress.style.strokeDasharray = String(RING_CIRC);
    progress.style.strokeDashoffset = '0';

    svg.append(track, target, anticipate, progress);

    const coreBtn = document.createElement('button');
    coreBtn.type = 'button';
    coreBtn.id = 'HUD_QTE_Core_Btn';
    coreBtn.className = 'hud-qte-core-btn';
    const dirSpan = document.createElement('span');
    dirSpan.className = 'hud-qte-direction';
    dirSpan.setAttribute('aria-hidden', 'true');
    const glyphSpan = document.createElement('span');
    glyphSpan.className = 'hud-qte-glyph-slot';
    coreBtn.append(dirSpan, glyphSpan);

    coreBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      const s = this.vm.getSnapshot();
      if (s.active && s.action) this.vm.handleActionDown(s.action);
    });
    const release = () => {
      const s = this.vm.getSnapshot();
      if (s.active && s.action) this.vm.handleActionUp(s.action);
    };
    coreBtn.addEventListener('pointerup', release);
    coreBtn.addEventListener('pointercancel', release);
    coreBtn.addEventListener('pointerleave', release);

    scrim.append(svg, coreBtn);

    const labelPill = document.createElement('div');
    labelPill.className = 'hud-qte-label-pill';
    labelPill.id = 'HUD_QTE_Label';
    const labelText = document.createElement('span');
    const bufferedTag = document.createElement('span');
    bufferedTag.className = 'hud-qte-buffered-tag';
    bufferedTag.hidden = true;
    labelPill.append(labelText, bufferedTag);

    const pauseBtn = document.createElement('button');
    pauseBtn.type = 'button';
    pauseBtn.id = 'HUD_QTE_Btn_Pause';
    pauseBtn.className = 'ui-segmented-btn';
    pauseBtn.textContent = this.i18n.t('qte.pauseBtn');
    pauseBtn.addEventListener('click', () => this._onPauseRequest());

    anchor.append(scrim, labelPill, pauseBtn);
    this.hostEl.appendChild(anchor);
    this._refs = { anchor, anticipate, progress, coreBtn, dirSpan, glyphSpan, labelText, bufferedTag, pauseBtn };
  }

  /**
   * Actualiza la posición (anclada o fija) y los anillos SVG del QTE activo.
   * @param {Object} snap
   */
  render(snap) {
    if (!this.hostEl || !this._refs) return;
    this.hostEl.classList.toggle('is-over-modal', Boolean(this._isOverModal()));
    if (!snap || !snap.active) {
      this.hostEl.hidden = true;
      return;
    }

    this.hostEl.hidden = false;
    const { anchor, anticipate, progress, coreBtn, dirSpan, glyphSpan, labelText, bufferedTag, pauseBtn } = this._refs;
    anchor.dataset.qtePhase = snap.visualPhase;
    anchor.dataset.qteUrgent = snap.isUrgent ? 'true' : 'false';

    // Posición inteligente sobre objeto o fija en Safe Zone
    const rect = this.safeZoneLayout.rect;
    let targetX = rect.safeX + rect.safeWidth * 0.5;
    let targetY = rect.safeY + rect.safeHeight * 0.72;
    if (snap.positionMode === 'anchored' && snap.worldTarget) {
      const cam = this._getCamera();
      if (cam && typeof cam.worldToScreen === 'function') {
        const sc = cam.worldToScreen(snap.worldTarget);
        const clamped = clampPointToSafeZone(sc.x, sc.y, rect, 92);
        targetX = clamped.x;
        targetY = clamped.y;
      }
    }
    anchor.style.setProperty('--qte-x', `${Math.round(targetX)}px`);
    anchor.style.setProperty('--qte-y', `${Math.round(targetY)}px`);

    // Anillo de anticipación (contracción GPU scale 1.48 -> 1.0 durante 1.0 s)
    if (snap.visualPhase === 'ANTICIPATION') {
      const scale = 1.48 - snap.anticipationProgress * 0.48;
      anticipate.style.opacity = '1';
      anticipate.style.transform = `scale(${scale.toFixed(3)})`;
      progress.style.strokeDashoffset = String(RING_CIRC);
    } else if (snap.visualPhase === 'ACTIVE') {
      anticipate.style.opacity = '0';
      const fillFrac = (snap.effectiveMode === 'hold' || snap.effectiveMode === 'toggle' || snap.effectiveMode === 'mash')
        ? snap.holdProgress
        : (1 - snap.windowProgress);
      progress.style.strokeDashoffset = String(Math.round(RING_CIRC * (1 - fillFrac)));
    } else {
      anticipate.style.opacity = '0';
      progress.style.strokeDashoffset = '0';
    }

    // Glifo dinámico multi-dispositivo (solo remonta DOM si cambió acción/familia)
    const g = this.glyphResolver.resolve(snap.action || 'dodge');
    const glyphKey = `${g.family}:${g.action}`;
    if (glyphKey !== this._lastGlyphKey) {
      this._lastGlyphKey = glyphKey;
      glyphSpan.innerHTML = this.glyphResolver.renderBadgeHtml(snap.action || 'dodge');
      coreBtn.setAttribute('aria-label', `${this.i18n.t(`action.${snap.action || 'dodge'}`)} — ${g.ariaLabel}`);
    }
    dirSpan.textContent = snap.direction || '▲';

    const t = (k, p) => this.i18n.t(k, p);
    pauseBtn.textContent = snap.paused ? t('qte.resumeBtn') : t('qte.pauseBtn');
    if (snap.paused) {
      labelText.textContent = t('qte.phase.paused');
    } else if (snap.visualPhase === 'ANTICIPATION') {
      labelText.textContent = snap.effectiveMode === 'auto' ? t('qte.phase.auto') : t('qte.phase.anticipation');
    } else if (snap.visualPhase === 'ACTIVE') {
      if (snap.effectiveMode === 'hold') labelText.textContent = t('qte.phase.hold');
      else if (snap.effectiveMode === 'toggle') labelText.textContent = t('qte.phase.toggle');
      else labelText.textContent = t('qte.phase.active');
    } else if (snap.outcome) {
      const key = snap.outcome.status === 'failed'
        ? 'qte.result.failed'
        : snap.outcome.status === 'auto_completed'
          ? 'qte.result.auto'
          : snap.outcome.status === 'skipped'
            ? 'qte.result.skipped'
            : `qte.result.${snap.outcome.grade || 'bronze'}`;
      labelText.textContent = t(key);
    }

    bufferedTag.hidden = !snap.bufferedInput;
    bufferedTag.textContent = snap.bufferedInput ? `· ${t('qte.buffered')}` : '';
  }

  destroy() {
    for (const u of this._unsubs) u();
    this._unsubs = [];
    if (this.hostEl) {
      this.hostEl.innerHTML = '';
      this.hostEl.hidden = true;
    }
  }
}
