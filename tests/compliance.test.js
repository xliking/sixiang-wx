const test = require('node:test');
const assert = require('node:assert/strict');

const localKey = 'sixiang_privacy_agreed_v1';

function game(t, { saved = false, web = false } = {}) {
  const storage = new Map();
  if (saved) storage.set(localKey, JSON.stringify({ v: 1, at: 1 }));
  const events = [];
  const messages = [];
  const requests = [];
  const wx = {
    createCanvas() {},
    getStorageSync: key => storage.get(key),
    setStorageSync: (key, value) => storage.set(key, value),
    removeStorageSync: key => storage.delete(key),
    onNeedPrivacyAuthorization() { events.push('custom'); },
    requirePrivacyAuthorize(options) { requests.push(options); },
    openPrivacyContract(options) { this.contract = options; },
    setClipboardData(options) { this.clipboard = options; },
    env: { USER_DATA_PATH: 'user' },
    getFileSystemManager: () => ({ unlinkSync(path) { wx.removed = path; } }),
  };
  if (web) {
    global.window = { localStorage: { getItem: wx.getStorageSync, setItem: wx.setStorageSync, removeItem: wx.removeStorageSync } };
  } else {
    global.wx = wx;
  }
  const app = global.SiXiang = {};
  const modules = ['platform', 'api', 'ui/drawUtils', 'ui/compliance', 'main'].map(name => require.resolve('../src/' + name + '.js'));
  t.after(() => {
    delete global.SiXiang;
    delete global.wx;
    delete global.window;
    for (const id of modules) delete require.cache[id];
  });
  for (const id of modules) require(id);
  app.UI.showToast = message => messages.push(message);
  const ui = app.Compliance;
  const labels = new Map();
  const ctx = new Proxy({
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
    measureText: text => ({ width: String(text).length * 16 }),
    fillText(text, x, y) { labels.set(text, { x, y }); },
  }, { get: (target, key) => target[key] ?? (() => {}) });
  const draw = () => {
    labels.clear();
    app.UI.clearHits();
    if (!ui.hasAgreed()) app.Scenes.loading.render(ctx, 1);
    ui.renderOverlay(ctx);
  };
  const click = text => {
    const position = labels.get(text);
    assert.ok(position, '找不到按钮 ' + text);
    app.UI.dispatchClick(position.x, position.y);
  };
  const start = () => ui.init(() => events.push('login'));
  const login = () => {
    draw();
    click('我已阅读并同意');
    draw();
    click('微信登录');
  };
  return { app, ui, wx, start, draw, click, login, labels, storage, events, requests, messages };
}

test('清空缓存后原生授权即使可立即成功，也要先勾选并点击微信登录', t => {
  const { start, draw, click, wx, events, ui } = game(t);
  wx.requirePrivacyAuthorize = options => {
    events.push('authorize');
    options.success();
  };
  start();
  draw();
  assert.deepEqual(events, []);
  click('微信登录');
  assert.match(ui.getAuthorizationError(), /勾选/);
  click('我已阅读并同意');
  draw();
  assert.deepEqual(events, []);
  click('微信登录');
  assert.deepEqual(events, ['authorize', 'login']);
});

test('本地旧缓存不能绕过登录，微信授权期间不重复请求或绘制授权弹窗', t => {
  const { start, ui, draw, click, login, labels, events, requests } = game(t, { saved: true });
  start();
  assert.equal(requests.length, 0);
  login();
  click('微信登录');
  assert.equal(ui.isChecking(), true);
  assert.equal(ui.isOpen(), false);
  assert.equal(requests.length, 1);
  draw();
  draw();
  assert.ok(labels.has('正在确认微信隐私授权…'));
  assert.ok(!labels.has('同意') && !labels.has('拒绝'));
  assert.deepEqual(events, []);
  assert.equal(ui.hasAgreed(), false);
  requests[0].success();
  requests[0].success();
  assert.deepEqual(events, ['login']);
  assert.equal(ui.hasAgreed(), true);
  assert.equal(ui.isChecking(), false);
});

test('微信拒绝后不登录、不自动弹窗，手动重试忽略旧回调', t => {
  const { start, ui, draw, login, labels, storage, events, requests } = game(t);
  start();
  login();
  requests[0].fail({ errMsg: 'requirePrivacyAuthorize:fail privacy permission is not authorized' });
  draw();
  assert.ok(labels.has('微信登录'));
  assert.equal(requests.length, 1);
  assert.equal(ui.isDeclinedIdle(), true);
  assert.match(ui.getAuthorizationError(), /未登录/);
  login();
  assert.equal(requests.length, 2);
  requests[0].fail();
  requests[0].success();
  assert.equal(ui.isChecking(), true);
  assert.deepEqual(events, []);
  requests[1].success();
  assert.equal(storage.has(localKey), false);
  assert.deepEqual(events, ['login']);
});

test('独立入口和服务协议页签均直达微信指引，失败不显示本地协议', t => {
  const { start, ui, draw, click, wx, messages, events, requests } = game(t);
  start();
  draw();
  click('《隐私保护指引》');
  wx.contract.fail();
  assert.match(messages[0], /无法打开/);
  assert.equal(ui.isOpen(), false);
  wx.contract = null;
  click('《用户服务协议》');
  draw();
  click('隐私保护指引');
  assert.ok(wx.contract);
  click('关 闭');
  assert.equal(requests.length, 0);
  assert.deepEqual(events, []);
  assert.equal(ui.hasAgreed(), false);
});

test('重新启动不复用上次登录意愿，已失效的微信回调不能放行', t => {
  const { start, ui, draw, click, login, events, requests } = game(t);
  start();
  login();
  start();
  requests[0].success();
  draw();
  click('微信登录');
  assert.equal(ui.hasAgreed(), false);
  assert.equal(requests.length, 1);
  assert.deepEqual(events, []);
});

test('微信原生接口抛错后停留在首屏，允许重试', t => {
  const { start, ui, wx, login, events } = game(t);
  wx.requirePrivacyAuthorize = () => { throw new Error('unavailable'); };
  start();
  login();
  assert.deepEqual(events, []);
  assert.equal(ui.isChecking(), false);
  assert.equal(ui.hasAgreed(), false);
  wx.requirePrivacyAuthorize = options => options.success();
  login();
  assert.deepEqual(events, ['login']);
});

test('缺少微信授权能力不得用本地记录绕开', t => {
  const { start, ui, wx, login, events } = game(t, { saved: true });
  delete wx.requirePrivacyAuthorize;
  start();
  login();
  assert.equal(ui.hasAgreed(), false);
  assert.deepEqual(events, []);
  assert.match(ui.getAuthorizationError(), /更新微信/);
});

test('撤回本地确认后清除两份客户端标识，禁止复制及自动登录', async t => {
  const { start, ui, wx, draw, click, login, storage, app, events, requests } = game(t, { saved: true });
  start();
  login();
  requests[0].success();
  storage.set('sixiang_client_uid', 'client');
  app.Platform.copyText('123456', () => events.push('copied'));
  assert.deepEqual(events, ['login']);
  wx.clipboard.success();
  assert.deepEqual(events, ['login', 'copied']);
  wx.clipboard = null;
  ui.confirmRevoke();
  draw();
  click('确认撤回并退出');
  assert.equal(storage.has('sixiang_client_uid'), false);
  assert.equal(storage.has(localKey), false);
  assert.equal(wx.removed, 'user/sixiang_client_uid.txt');
  assert.equal(ui.hasAgreed(), false);
  app.Platform.copyText('123456');
  assert.equal(wx.clipboard, null);
  assert.equal(await app.API.get('/api/player/state'), null);
  assert.equal(await app.API.boot(), false);
});

test('浏览器预览继续使用本地协议阅读器', t => {
  const { start, draw, click, events } = game(t, { web: true });
  start();
  draw();
  click('《隐私保护指引》 ›');
  draw();
  click('关 闭');
  draw();
  click('同意');
  assert.deepEqual(events, ['login']);
});
