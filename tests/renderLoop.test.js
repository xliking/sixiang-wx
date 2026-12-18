const test = require('node:test');
const assert = require('node:assert/strict');

function game(t) {
  let now = 10000;
  t.mock.method(Date, 'now', () => now);
  t.mock.method(console, 'error', (_, err) => { throw err; });
  const stats = { renders: 0, copies: 0, gradients: 0, updates: 0 };
  const gradient = () => { stats.gradients++; return { addColorStop() {} }; };
  const canvas = { width: 1440, height: 810 };
  const ctx = new Proxy({
    canvas, createLinearGradient: gradient, createRadialGradient: gradient,
    measureText: str => ({ width: String(str).length * 12 }),
    drawImage(img) { if (img === canvas || img.getContext) stats.copies++; },
  }, { get: (obj, key) => obj[key] ?? (() => {}) });
  let next;
  const platform = {
    isWechat: true, LOGICAL_W: 960, LOGICAL_H: 540, adOverlay: {},
    initCanvas() {}, bindPointerEvents(events) { this.events = events; },
    requestFrame(cb) { next = cb; }, setPreferredFps(fps) { this.fps = fps; },
    beginFrame() { stats.renders++; }, endFrame() {}, fillScreen() {},
    getCanvas: () => canvas, getCtx: () => ctx,
    getViewport: () => ({ left: 0, top: 0, width: 960, height: 540 }),
    createImage: () => ({ set src(url) { this.onload(); } }),
    createOffscreen: (width, height) => ({ width, height, getContext: () => ctx }),
    updateAdOverlay() {},
  };
  const app = global.SiXiang = {
    Platform: platform, API: { getLoginError: () => '' },
    State: { checkFeature: () => true },
    Compliance: {
      init() {}, hasAgreed: () => false, isChecking: () => false, isOpen: () => false,
      getAuthorizationError: () => '', drawWechatLogin() {},
    },
  };
  const modules = ['ui/drawUtils', 'main'].map(name => require.resolve('../src/' + name));
  t.after(() => {
    delete global.SiXiang;
    for (const id of modules) delete require.cache[id];
  });
  for (const id of modules) require(id);
  app.Main.start();
  function frames(count, ms = 33) {
    for (let i = 0; i < count; i++) {
      now += ms;
      next();
    }
  }
  function scene(name, active = false) {
    app.Scenes[name] = { update() { stats.updates++; }, render() {} };
    if (name === 'duel') app.Scenes[name].isCombatActive = () => active;
    app.Main.goScene(name);
    frames(20);
    stats.renders = stats.copies = stats.updates = 0;
  }
  return { app, frames, scene, stats, platform, spend(ms) { now += ms; } };
}

test('idle menu retains pixels and hit targets without copying the canvas', t => {
  const { app, frames, scene, stats, platform } = game(t);
  scene('menu');
  let clicks = 0;
  app.Scenes.menu.render = () => app.UI.addHit(0, 0, 10, 10, () => clicks++);
  frames(300);
  t.diagnostic(JSON.stringify(stats));
  assert.equal(stats.copies, 0);
  assert.ok(stats.renders > 0 && stats.renders <= 30);
  assert.equal(stats.updates, 300);
  app.UI.dispatchClick(5, 5);
  assert.equal(clicks, 1);
  const prev = stats.renders;
  app.Main.markDirty();
  frames(1);
  assert.equal(stats.renders, prev + 1);
  platform.events.onDown(0, 0);
  frames(30);
  assert.ok(stats.renders < prev + 12);
});

test('login reuses its background while particles animate', t => {
  const { app, frames, stats, platform } = game(t);
  frames(300);
  t.diagnostic(JSON.stringify(stats));
  assert.ok(stats.renders >= 120);
  assert.ok(stats.gradients < 20);
  const prev = stats.gradients;
  platform.getCanvas().width += 100;
  app.Main.markDirty();
  frames(1);
  assert.ok(stats.gradients > prev);
  platform.createOffscreen = () => null;
  platform.getCanvas().width += 100;
  const resized = stats.gradients;
  frames(2);
  assert.ok(stats.gradients > resized);
});

test('multiplayer lobby keeps ticking and only requests combat FPS during play', t => {
  const { app, frames, scene, stats, platform } = game(t);
  scene('duel');
  frames(300);
  t.diagnostic(JSON.stringify(stats));
  assert.ok(stats.renders <= 75);
  assert.equal(stats.updates, 300);
  app.Scenes.duel.isCombatActive = () => true;
  const before = stats.renders;
  frames(60, 17);
  assert.equal(stats.renders, before + 60);
  assert.equal(platform.fps, 60);
});

test('combat adapts to sustained frame cost and recovers after lighter frames', t => {
  const { app, frames, scene, platform, spend } = game(t);
  scene('duel');
  app.Scenes.duel.isCombatActive = () => true;
  app.Scenes.duel.render = () => spend(16);
  frames(31, 1);
  assert.equal(platform.fps, 30);
  app.Scenes.duel.render = () => spend(4);
  frames(90, 29);
  assert.equal(platform.fps, 60);
});

test('delayed callbacks also lower combat FPS when script cost is small', t => {
  const { app, frames, scene, platform } = game(t);
  scene('duel');
  app.Scenes.duel.isCombatActive = () => true;
  frames(31, 34);
  assert.equal(platform.fps, 30);
  frames(90, 42);
  assert.equal(platform.fps, 30);
});

test('full bars reuse one path and damaged bars stroke the full width', t => {
  const { app, platform } = game(t);
  const ctx = platform.getCtx();
  let paths = 0, width;
  const strokes = [];
  ctx.beginPath = () => { paths++; width = 0; };
  ctx.arcTo = x => { width = Math.max(width, x); };
  ctx.stroke = () => strokes.push(width);
  app.UI.drawBar(ctx, 0, 0, 100, 6, 1, 'red');
  assert.equal(paths, 1);
  app.UI.drawBar(ctx, 0, 0, 100, 6, 0.5, 'red');
  assert.equal(paths, 4);
  assert.deepEqual(strokes, [100, 100]);
});
