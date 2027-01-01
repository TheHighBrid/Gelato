const { JSDOM } = require('jsdom');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const render = require('./helpers/render-rack.cjs');
const source = fs.readFileSync(require.resolve('../assets/melato-rack.js'), 'utf8');

async function harness() {
  const dom = new JSDOM(await render(), {
    url: 'https://melato.test/', runScripts: 'outside-only', pretendToBeVisual: true
  });
  const w = dom.window;
  const motion = new w.EventTarget();
  motion.matches = false;
  w.matchMedia = query => query.includes('reduced') ? motion : { matches: true };
  w.ResizeObserver = class { observe() {} disconnect() {} };
  w.IntersectionObserver = class { observe() {} disconnect() {} };
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  w.HTMLDialogElement.prototype.close = function () { this.open = false; };
  w.HTMLImageElement.prototype.decode = () => Promise.resolve();
  const elements = w.HTMLElement.prototype;
  Object.defineProperty(elements, 'clientWidth', { get() { return 850; } });
  Object.defineProperty(elements, 'offsetWidth', { get() { return 300; } });
  Object.defineProperty(elements, 'offsetLeft', { get() {
    return this.hasAttribute('data-rack-item') ? 425 + Array.from(this.parentNode.children).indexOf(this) * 138 : 0;
  } });
  elements.getBoundingClientRect = () => ({ left: 0, top: 0, width: 300, height: 375, right: 300, bottom: 375 });
  elements.setPointerCapture = () => {};
  elements.hasPointerCapture = () => false;
  elements.releasePointerCapture = () => {};
  let id = 0, hidden = false;
  const frames = new Map();
  Object.defineProperty(w.document, 'hidden', { get: () => hidden });
  w.requestAnimationFrame = callback => { const key = ++id; frames.set(key, callback); return key; };
  w.cancelAnimationFrame = key => frames.delete(key);
  function frame() {
    const batch = [...frames.values()]; frames.clear();
    for (const callback of batch) callback(w.performance.now() + 16.667);
  }
  vm.runInContext(source, dom.getInternalVMContext());
  w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
  const rack = w.document.querySelector('[data-melato-rack]').__mrack;
  return { dom, w, motion, frames, rack, frame, setHidden: value => {
    hidden = value; w.document.dispatchEvent(new w.Event('visibilitychange'));
  } };
}

function pointer(w, node, type, options = {}) {
  const event = new w.Event(type, { bubbles: true, cancelable: true });
  Object.assign(event, { pointerId: 1, pointerType: 'touch', isPrimary: true, button: 0, clientX: 200, clientY: 100, ...options });
  node.dispatchEvent(event);
}

test('photo blend is symmetric at an angle seam and wrapped turns use shortest motion', async () => {
  const { dom, rack } = await harness();
  try {
    const views = [{ degrees: 0, url: '/front.webp' }, { degrees: 90, url: '/side.webp' }, { degrees: 270, url: '/left.webp' }];
    const before = rack.resolveAngleBracket(views, 44.999);
    const after = rack.resolveAngleBracket(views, 45.001);
    assert.equal(before.nearest.url, after.secondary.url);
    assert.equal(after.nearest.url, before.secondary.url);
    assert.ok(Math.abs(before.blend - after.blend) < 0.0001);
    assert.ok(before.blend <= 0.5);
    assert.equal(rack.resolveAngleBracket(views, 359).nearest.url, '/front.webp');
    await rack.open(0);
    rack.current.angles = views;
    rack.rotation = 359;
    let impulse;
    rack.impulseStageCloth = value => { impulse = value; };
    rack.setTurn(1);
    assert.ok(Math.abs(impulse - 0.28) < 0.001, 'two degrees forward, not 358 degrees backward');
  } finally { rack.destroy(); dom.window.close(); }
});

test('rack drag follows the finger, ignores extra pointers and cancels without flinging', async () => {
  const { dom, w, rack, frame } = await harness();
  try {
    rack.snapTo(3, true);
    pointer(w, rack.viewport, 'pointerdown');
    pointer(w, rack.viewport, 'pointerdown', { pointerId: 2, isPrimary: false });
    assert.equal(rack.drag.id, 1);
    pointer(w, w, 'pointermove', { clientX: 120 });
    // Transferring implicit touch capture from a child to the viewport bubbles a loss event.
    pointer(w, rack.items[3].querySelector('[data-rack-link]'), 'lostpointercapture', { clientX: 120 });
    assert.equal(rack.drag.id, 1, 'child capture loss must not cancel the new viewport capture');
    frame();
    assert.ok(Math.abs(rack.pos - rack.target) < 0.01);
    const expected = rack.nearest(rack.target);
    rack.drag.velocity = 2.4;
    pointer(w, w, 'pointercancel', { clientX: 120 });
    assert.equal(rack.drag, null);
    assert.equal(rack.nearest(rack.target), expected);
    rack.viewport.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    assert.equal(rack.active, rack.items.length - 1);
    assert.equal(rack.pos, rack.target);
  } finally { rack.destroy(); dom.window.close(); }
});

test('reduced motion and background visibility stop frame loops; partial angle spin stops at limit', async () => {
  const { dom, w, motion, rack, frame, setHidden } = await harness();
  try {
    await rack.open(0);
    rack.current.angles = [{ degrees: 0, url: '/front.webp' }, { degrees: 90, url: '/side.webp' }];
    rack.turn.min = 0; rack.turn.max = 90;
    rack.setTurn(89);
    rack.spinTurntable(8);
    frame();
    assert.equal(rack.turntableRaf, 0);
    rack.spinTurntable(-8);
    assert.notEqual(rack.turntableRaf, 0);
    setHidden(true);
    assert.equal(rack.turntableRaf, 0);
    assert.equal(rack.stageRaf, 0);
    setHidden(false);
    rack.spinTurntable(-6);
    motion.matches = true;
    motion.dispatchEvent(new w.Event('change'));
    assert.equal(rack.turntableRaf, 0);
    assert.equal(rack.stageRaf, 0);
    assert.equal(rack.stageCloth.swing, 0);
    assert.equal(rack.art.classList.contains('is-kinetic'), false);
  } finally { rack.destroy(); dom.window.close(); }
});
