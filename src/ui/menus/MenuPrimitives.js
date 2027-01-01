/**
 * @module MenuPrimitives
 * @description Primitivas modulares reutilizables (Button, Switch, Segmented, Slider,
 * Panel 9-slice, ConfirmDialog) con los **7 estados interactivos completos**:
 * Normal, Hover (fino), Focus (doble anillo), Pressed (< 60 ms, up-event cancelable,
 * hitbox inmóvil), Disabled (bloqueado en lógica real + candado + motivo), Selected y
 * Loading (microcopy contextual + spinner retrasado >= 1 s + bloqueo de doble envío).
 * @version 1.0.0
 */

const SVG_BASE = 'xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"';

export const UI_ICONS = Object.freeze({
  play: `<svg ${SVG_BASE}><polygon points="6,4 20,12 6,20" fill="currentColor" stroke="none"/></svg>`,
  continue: `<svg ${SVG_BASE}><path d="M5 12h14"/><path d="M13 6l6 6-6 6"/></svg>`,
  settings: `<svg ${SVG_BASE}><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1L7 17M17 7l2.1-2.1"/></svg>`,
  lock: `<svg ${SVG_BASE}><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>`,
  target: `<svg ${SVG_BASE}><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="1" fill="currentColor"/></svg>`,
  tools: `<svg ${SVG_BASE}><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.8-3.8a6 6 0 0 1-7.9 7.9L6.7 20.3a2.1 2.1 0 0 1-3-3l6.9-6.9a6 6 0 0 1 7.9-7.9z"/></svg>`,
  alert: `<svg ${SVG_BASE}><path d="M12 3L2 20h20L12 3z"/><path d="M12 9v4M12 17h.01"/></svg>`,
  check: `<svg ${SVG_BASE}><polyline points="5 13 9.5 17.5 19 7"/></svg>`,
  back: `<svg ${SVG_BASE}><path d="M19 12H5"/><path d="M11 18l-6-6 6-6"/></svg>`,
  download: `<svg ${SVG_BASE}><path d="M12 3v12"/><path d="M7 10l5 5 5-5"/><path d="M5 20h14"/></svg>`,
  corner: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" focusable="false"><path d="M2 16V2h14"/></svg>`
});

/**
 * Envuelve un contenedor con el maestro modular 9-slice (CSS + 4 escuadras SVG simétricas).
 * @param {HTMLElement} el
 * @returns {HTMLElement}
 */
export function applyPanel9Slice(el) {
  el.classList.add('ui-panel-9slice');
  for (const pos of ['tl', 'tr', 'bl', 'br']) {
    const corner = document.createElement('span');
    corner.className = `ui-9slice-corner ${pos}`;
    corner.setAttribute('aria-hidden', 'true');
    corner.innerHTML = UI_ICONS.corner;
    el.appendChild(corner);
  }
  return el;
}

/**
 * Enlaza activación en *up-event* cancelable arrastrando fuera del hitbox,
 * preservando activación nativa por teclado (`Enter`/`Space`), bloqueo real en `disabled`/`loading`
 * y feedback sonoro `UIAudioBridge` en Hover / Focus / Press / Error.
 * @param {HTMLElement} el
 * @param {(e: Event) => void} onActivate
 * @param {Object} [opts]
 * @param {import('../UIAudioBridge.js').UIAudioBridge|null} [opts.audio]
 */
export function bindCancelablePress(el, onActivate, opts = {}) {
  const audio = opts.audio || null;
  let pointerId = null;
  let startedInside = false;
  let lastPointerActivateMs = -Infinity;

  const isBlocked = () => el.getAttribute('aria-disabled') === 'true' || el.dataset.loading === 'true';

  const insideHitbox = (e) => {
    const r = el.getBoundingClientRect();
    return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
  };

  el.addEventListener('pointerenter', (e) => {
    if (e.pointerType !== 'mouse' || isBlocked()) return;
    audio?.hover?.();
  });

  el.addEventListener('focus', () => {
    if (isBlocked()) return;
    audio?.focus?.();
  });

  el.addEventListener('pointerdown', (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    if (isBlocked()) {
      audio?.error?.();
      return;
    }
    pointerId = e.pointerId;
    startedInside = true;
    el.classList.add('is-pressed');
  });

  el.addEventListener('pointermove', (e) => {
    if (pointerId !== e.pointerId || !startedInside) return;
    el.classList.toggle('is-pressed', insideHitbox(e));
  });

  const cancel = () => {
    pointerId = null;
    startedInside = false;
    el.classList.remove('is-pressed');
  };

  el.addEventListener('pointercancel', cancel);
  el.addEventListener('pointerleave', () => {
    if (startedInside) el.classList.remove('is-pressed');
  });

  el.addEventListener('pointerup', (e) => {
    if (pointerId !== e.pointerId || !startedInside) return;
    const shouldFire = insideHitbox(e) && !isBlocked();
    cancel();
    if (shouldFire) {
      lastPointerActivateMs = performance.now();
      audio?.press?.();
      onActivate(e);
    }
  });

  // Fallback de teclado (Enter/Space disparan click nativo) y AT; evita doble disparo tras pointerup
  el.addEventListener('click', (e) => {
    if (performance.now() - lastPointerActivateMs < 180) {
      e.preventDefault();
      return;
    }
    if (isBlocked()) {
      e.preventDefault();
      audio?.error?.();
      return;
    }
    audio?.press?.();
    onActivate(e);
  });
}

/**
 * Crea un botón modular de 7 estados con hitbox exterior fija y cara interior animada.
 * @param {Object} cfg
 * @param {string} cfg.id
 * @param {string} cfg.label
 * @param {string} [cfg.variant='secondary'] - 'primary'|'secondary'|'danger'|'ghost'
 * @param {string} [cfg.icon]
 * @param {boolean} [cfg.inline=false]
 * @param {boolean} [cfg.disabled=false]
 * @param {string} [cfg.disabledReason='']
 * @param {boolean} [cfg.selected=false]
 * @param {import('../UIAudioBridge.js').UIAudioBridge|null} [cfg.audio]
 * @param {(e: Event) => void} cfg.onClick
 */
export function createActionButton(cfg) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.id = cfg.id;
  btn.dataset.uiNode = cfg.id;
  btn.className = `ui-btn ui-btn--${cfg.variant || 'secondary'}${cfg.inline ? ' ui-btn-inline' : ''}`;

  const face = document.createElement('span');
  face.className = 'ui-btn-face';

  const leading = document.createElement('span');
  leading.className = 'ui-btn-leading';

  const pip = document.createElement('span');
  pip.className = 'ui-btn-focus-pip';
  pip.setAttribute('aria-hidden', 'true');
  leading.appendChild(pip);

  const iconEl = document.createElement('span');
  iconEl.className = 'ui-btn-icon';
  iconEl.setAttribute('aria-hidden', 'true');
  iconEl.innerHTML = cfg.disabled ? UI_ICONS.lock : (cfg.icon || '');
  if (iconEl.innerHTML) leading.appendChild(iconEl);

  const stack = document.createElement('span');
  stack.className = 'ui-btn-label-stack';

  const labelEl = document.createElement('span');
  labelEl.className = 'ui-btn-label';
  labelEl.textContent = cfg.label;
  stack.appendChild(labelEl);

  const reasonEl = document.createElement('span');
  reasonEl.className = 'ui-btn-reason';
  reasonEl.id = `${cfg.id}_Reason`;
  reasonEl.hidden = !cfg.disabledReason;
  reasonEl.textContent = cfg.disabledReason || '';
  stack.appendChild(reasonEl);

  leading.appendChild(stack);
  face.appendChild(leading);

  const loadingWrap = document.createElement('span');
  loadingWrap.className = 'ui-btn-loading-wrap';
  loadingWrap.hidden = true;
  const spinner = document.createElement('span');
  spinner.className = 'ui-spinner';
  spinner.setAttribute('aria-hidden', 'true');
  const loadingText = document.createElement('span');
  loadingText.className = 'ui-btn-loading-text';
  loadingWrap.append(spinner, loadingText);
  face.appendChild(loadingWrap);

  btn.appendChild(face);

  if (cfg.disabled) {
    btn.setAttribute('aria-disabled', 'true');
    if (cfg.disabledReason) btn.setAttribute('aria-describedby', reasonEl.id);
  }
  if (cfg.selected) {
    btn.setAttribute('aria-pressed', 'true');
  }

  let spinnerTimer = null;

  /**
   * Actualiza estado disabled/loading/label de forma declarativa sin recrear el nodo.
   * @param {Object} next
   */
  btn.updateState = (next = {}) => {
    if (typeof next.label === 'string') labelEl.textContent = next.label;
    if (typeof next.disabled === 'boolean') {
      if (next.disabled) {
        btn.setAttribute('aria-disabled', 'true');
        iconEl.innerHTML = UI_ICONS.lock;
        if (!iconEl.parentNode) leading.insertBefore(iconEl, stack);
      } else {
        btn.removeAttribute('aria-disabled');
        iconEl.innerHTML = next.icon ?? cfg.icon ?? '';
      }
    }
    if (typeof next.disabledReason === 'string') {
      reasonEl.textContent = next.disabledReason;
      reasonEl.hidden = !next.disabledReason;
      if (next.disabledReason) btn.setAttribute('aria-describedby', reasonEl.id);
      else btn.removeAttribute('aria-describedby');
    }
    if (typeof next.selected === 'boolean') {
      btn.setAttribute('aria-pressed', next.selected ? 'true' : 'false');
    }
    if (typeof next.loading === 'boolean') {
      clearTimeout(spinnerTimer);
      if (next.loading) {
        btn.dataset.loading = 'true';
        btn.dataset.showSpinner = 'false';
        btn.setAttribute('aria-busy', 'true');
        loadingText.textContent = next.loadingLabel || '…';
        loadingWrap.hidden = false;
        // Regla: suprimir spinner si la espera es < 1 s
        spinnerTimer = setTimeout(() => {
          if (btn.dataset.loading === 'true') btn.dataset.showSpinner = 'true';
        }, 1000);
      } else {
        delete btn.dataset.loading;
        delete btn.dataset.showSpinner;
        btn.removeAttribute('aria-busy');
        loadingWrap.hidden = true;
      }
    }
  };

  bindCancelablePress(btn, cfg.onClick || (() => {}), { audio: cfg.audio || null });
  return btn;
}

/**
 * Crea un diálogo modal destructivo de confirmación que enfoca por defecto la acción segura (Cancelar).
 */
export class ConfirmDialog {
  /**
   * @param {Object} deps
   * @param {HTMLElement} deps.hostEl
   * @param {import('../ScreenStack.js').ScreenStack} deps.screenStack
   * @param {import('../../i18n/I18nService.js').I18nService} deps.i18n
   * @param {import('../UIAudioBridge.js').UIAudioBridge|null} [deps.audio]
   */
  constructor({ hostEl, screenStack, i18n, audio = null }) {
    this.hostEl = hostEl;
    this.screenStack = screenStack;
    this.i18n = i18n;
    this.audio = audio;
    this._onConfirm = null;
  }

  /**
   * Muestra el diálogo destructivo colocando el foco inicial estrictamente en **Cancelar**.
   * @param {{ title: string, body: string, confirmLabel: string, cancelLabel?: string, onConfirm: () => void }} opts
   */
  open(opts) {
    if (!this.hostEl) return;
    this._onConfirm = opts.onConfirm;
    this.hostEl.innerHTML = '';
    this.hostEl.className = 'ui-arch-modal ui-arch-modal--confirm';
    this.hostEl.setAttribute('role', 'alertdialog');
    this.hostEl.setAttribute('aria-modal', 'true');
    this.hostEl.setAttribute('aria-labelledby', 'UI_Modal_Confirm_Title');
    this.hostEl.setAttribute('aria-describedby', 'UI_Modal_Confirm_Body');
    this.hostEl.hidden = false;

    const card = applyPanel9Slice(document.createElement('div'));
    card.classList.add('ui-modal-shell', 'ui-modal-shell--compact');
    card.id = 'UI_Modal_Confirm_Card';

    const title = document.createElement('h2');
    title.id = 'UI_Modal_Confirm_Title';
    title.className = 'ui-modal-title';
    title.textContent = opts.title;

    const body = document.createElement('p');
    body.id = 'UI_Modal_Confirm_Body';
    body.className = 'ui-status-card-body';
    body.textContent = opts.body;

    const actions = document.createElement('div');
    actions.className = 'ui-confirm-actions';

    const cancelBtn = createActionButton({
      id: 'UI_Modal_Confirm_Btn_Cancel',
      label: opts.cancelLabel || this.i18n.t('common.cancel'),
      variant: 'secondary',
      inline: true,
      audio: this.audio,
      onClick: () => {
        this.audio?.back?.();
        this.close();
      }
    });

    const confirmBtn = createActionButton({
      id: 'UI_Modal_Confirm_Btn_Accept',
      label: opts.confirmLabel,
      variant: 'danger',
      inline: true,
      audio: this.audio,
      onClick: () => {
        const cb = this._onConfirm;
        this.close();
        if (typeof cb === 'function') cb();
      }
    });

    actions.append(cancelBtn, confirmBtn);
    card.append(title, body, actions);
    this.hostEl.appendChild(card);

    this.screenStack.pushScreen({
      id: 'confirm_dialog',
      containerEl: this.hostEl,
      navMode: 'linear',
      loop: true,
      modal: true,
      blocksGameplay: true,
      allowBack: true,
      initialFocusSelector: '#UI_Modal_Confirm_Btn_Cancel',
      onUnmount: () => {
        this.hostEl.hidden = true;
        this.hostEl.innerHTML = '';
        this._onConfirm = null;
      },
      onRequestClose: () => {
        this.audio?.back?.();
      }
    });
  }

  close() {
    this.screenStack.popScreen('confirm_dialog');
  }
}
