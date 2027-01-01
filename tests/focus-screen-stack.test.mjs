import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FocusScopeStack } from '../src/ui/FocusScopeStack.js';
import { ScreenStack } from '../src/ui/ScreenStack.js';

function makeMockEnv() {
  const doc = { activeElement: null };
  const makeEl = (id, rect = { left: 0, top: 0, right: 100, bottom: 44 }, children = []) => {
    const el = {
      id,
      tagName: 'BUTTON',
      disabled: false,
      hidden: false,
      inert: false,
      children,
      clicked: 0,
      attrs: new Map(),
      getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : null; },
      setAttribute(k, v) { this.attrs.set(k, v); },
      checkVisibility() { return !this.hidden; },
      closest() { return null; },
      getBoundingClientRect() { return rect; },
      scrollIntoView() {},
      focus() { doc.activeElement = this; },
      click() { this.clicked++; },
      contains(target) { return target === this || this.children.some((c) => c.contains?.(target)); },
      querySelectorAll() { return this.children; },
      querySelector(sel) {
        const targetId = sel.replace(/^#/, '');
        return this.children.find((c) => c.id === targetId) || null;
      }
    };
    return el;
  };
  return { doc, makeEl };
}

test('Modal focus trapping, background inert toggle, and exact focus restore on close', () => {
  const { doc, makeEl } = makeMockEnv();
  const bgHud = makeEl('hud');
  const mainBtn1 = makeEl('m1');
  const mainBtn2 = makeEl('m2');
  const mainContainer = makeEl('main', { left: 0, top: 0, right: 500, bottom: 500 }, [mainBtn1, mainBtn2]);

  const cancelBtn = makeEl('cancel');
  const confirmBtn = makeEl('confirm');
  const confirmContainer = makeEl('confirmModal', { left: 0, top: 0, right: 400, bottom: 200 }, [confirmBtn, cancelBtn]);

  const focusStack = new FocusScopeStack({ doc });
  focusStack.registerBackgroundRoot(bgHud);
  const screenStack = new ScreenStack({ focusStack });

  screenStack.pushScreen({ id: 'main', containerEl: mainContainer, navMode: 'linear', loop: true });
  assert.equal(bgHud.inert, true);
  assert.equal(doc.activeElement, mainBtn1);

  // Focus moves to second main button before opening destructive dialog
  mainBtn2.focus();
  assert.equal(doc.activeElement, mainBtn2);

  // Open destructive confirm dialog: initial focus MUST land on safe Cancel button
  screenStack.pushScreen({
    id: 'confirm',
    containerEl: confirmContainer,
    navMode: 'linear',
    loop: true,
    initialFocusSelector: '#cancel'
  });
  assert.equal(mainContainer.inert, true);
  assert.equal(doc.activeElement, cancelBtn);

  // Tab wraps inside confirm modal (cancelBtn is last -> wraps to confirmBtn)
  let prevented = false;
  focusStack.handleTabKey({ shiftKey: false, preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(doc.activeElement, confirmBtn);

  // Shift+Tab from first wraps back to cancelBtn
  focusStack.handleTabKey({ shiftKey: true, preventDefault() {} });
  assert.equal(doc.activeElement, cancelBtn);

  // Back action closes top confirm modal and restores exact focus to mainBtn2
  screenStack.handleBackAction();
  assert.equal(mainContainer.inert, false);
  assert.equal(doc.activeElement, mainBtn2);
  assert.equal(screenStack.hasBlockingScreen(), true);

  // Pop main restores background hud
  screenStack.popScreen('main');
  assert.equal(bgHud.inert, false);
  assert.equal(screenStack.hasBlockingScreen(), false);
});

test('2D grid navigation disables looping and uses edge-based spatial candidates', () => {
  const { doc, makeEl } = makeMockEnv();
  const c00 = makeEl('c00', { left: 0, top: 0, right: 100, bottom: 50 });
  const c01 = makeEl('c01', { left: 112, top: 0, right: 212, bottom: 50 });
  const c10 = makeEl('c10', { left: 0, top: 62, right: 100, bottom: 112 });
  const c11 = makeEl('c11', { left: 112, top: 62, right: 212, bottom: 112 });
  const grid = makeEl('grid', { left: 0, top: 0, right: 220, bottom: 120 }, [c00, c01, c10, c11]);

  const focusStack = new FocusScopeStack({ doc });
  focusStack.pushScope({ id: 'skills_grid', containerEl: grid, navMode: 'grid' });
  assert.equal(doc.activeElement, c00);

  // Move right -> c01
  assert.equal(focusStack.moveFocus('right'), true);
  assert.equal(doc.activeElement, c01);

  // At right edge of 2D grid, MUST NOT loop back to c00
  assert.equal(focusStack.moveFocus('right'), false);
  assert.equal(doc.activeElement, c01);

  // Move down -> c11
  assert.equal(focusStack.moveFocus('down'), true);
  assert.equal(doc.activeElement, c11);

  // Move left -> c10
  assert.equal(focusStack.moveFocus('left'), true);
  assert.equal(doc.activeElement, c10);

  // Bottom edge does NOT wrap
  assert.equal(focusStack.moveFocus('down'), false);
  assert.equal(doc.activeElement, c10);
});

test('1D linear list loops cleanly and respects non-blocking allowBack=false root', () => {
  const { doc, makeEl } = makeMockEnv();
  const a = makeEl('a');
  const b = makeEl('b');
  const menu = makeEl('menu', { left: 0, top: 0, right: 200, bottom: 200 }, [a, b]);

  const focusStack = new FocusScopeStack({ doc });
  const screenStack = new ScreenStack({ focusStack });
  screenStack.pushScreen({ id: 'root', containerEl: menu, navMode: 'linear', loop: true, allowBack: false });

  assert.equal(doc.activeElement, a);
  focusStack.moveFocus('up');
  assert.equal(doc.activeElement, b);
  focusStack.moveFocus('down');
  assert.equal(doc.activeElement, a);

  // allowBack=false keeps root mounted on Esc/B/Circle
  assert.equal(screenStack.handleBackAction(), true);
  assert.equal(screenStack.getTopScreen().id, 'root');
});
