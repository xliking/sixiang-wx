(function (root) {
  const App = (root.SiXiang = root.SiXiang || {});

  /**
   * 后端（Java 服务 xcx_game_server）对接层。
   *
   * 安全约定：
   * - 登录后拿到 token（身份）和 sessionKey（签名密钥），之后每个请求都带
   *   Authorization / X-Ts / X-Nonce / X-Sign，服务端据此识别玩家、防篡改、防重放；
   * - 请求体里不再传 openid；
   * - 客户端不保存也不上传存档：每个操作调用对应接口，服务端执行后返回最新存档（见 state/gameState.js 的 act）。
   *
   * 本地联调默认 http://localhost:3002；微信上线改为已备案的 HTTPS 域名，
   * 并在公众平台把该域名加入 request 与 downloadFile 合法域名。
   */
  const API_BASE = 'https://sgz.xlike.cn';
  // 图片/音乐等静态资源走阿里云 CDN（回源 sgz），接口与长连接仍直连 API_BASE
  const RES_BASE = 'https://res.xlike.cn';

  const KEY_UID = 'sixiang_client_uid';
  const KEY_CONFIG = 'sixiang_cfg_';
  const KEY_ASSETS = 'sixiang_remote_assets';
  const KEY_SESSION = 'sixiang_acct_session';

  let token = null;
  let sessionKey = null;
  let accountUsername = '';
  let timeOffset = 0;
  let online = false;
  let loginPromise = null;
  let loginError = '';
  let visSyncBound = false;
  let appVisible = true;

  // ---------------------------------------------------------------- 实时推送（WebSocket + 断线降级轮询）
  let pushSocket = null;
  let pushConnected = false;
  let pushConnecting = false;
  let pushEpoch = 0;
  let pushAttempts = 0;
  let pushLastSeen = 0;
  let pushHeartbeatTimer = null;
  let pushReconnectTimer = null;
  let pushFallbackTimer = null;
  let syncInFlight = null;

  function clearPushTimers() {
    if (pushHeartbeatTimer) { clearInterval(pushHeartbeatTimer); pushHeartbeatTimer = null; }
    if (pushReconnectTimer) { clearTimeout(pushReconnectTimer); pushReconnectTimer = null; }
  }

  function stopFallbackPoll() {
    if (pushFallbackTimer) { clearInterval(pushFallbackTimer); pushFallbackTimer = null; }
  }

  function startFallbackPoll() {
    if (pushFallbackTimer || pushConnected || !token || !appVisible) return;
    pushFallbackTimer = setInterval(() => {
      if (pushConnected || !token || !appVisible) {
        stopFallbackPoll();
        return;
      }
      checkSyncNow();
    }, 15000);
  }

  function closePushSocket() {
    const s = pushSocket;
    pushSocket = null;
    pushConnected = false;
    pushConnecting = false;
    if (!s) return;
    try {
      if (typeof s.close === 'function') s.close({ code: 1000, reason: 'client_close' });
    } catch (e) {
      try { s.close(); } catch (_) {}
    }
  }

  function stopPush() {
    pushEpoch++;
    clearPushTimers();
    stopFallbackPoll();
    closePushSocket();
    pushAttempts = 0;
  }

  async function pullLatestState(noticeText) {
    if (!token || !App.State || typeof App.State.refresh !== 'function') return null;
    if (syncInFlight) return syncInFlight;
    const prevLv = (App.State.get && App.State.get().lordLevel) || 0;
    syncInFlight = App.State.refresh()
      .then((res) => {
        if (res && res.ok && noticeText && App.UI && typeof App.UI.showToast === 'function') {
          const curLv = (App.State.get && App.State.get().lordLevel) || 0;
          // 若主公等级提升且 applyServerSave 已弹出新功能解锁提示，避免同时覆盖；否则直接提示
          if (curLv <= prevLv || noticeText.indexOf('发放') >= 0 || noticeText.indexOf('等级') >= 0) {
            App.UI.showToast(noticeText, '#fde047');
          }
        }
        return res;
      })
      .catch(() => null)
      .finally(() => { syncInFlight = null; });
    return syncInFlight;
  }

  async function checkSyncNow(noticeText) {
    if (!token) return;
    const v = (App.State && typeof App.State.getSaveVersion === 'function') ? (App.State.getSaveVersion() || 0) : 0;
    const res = await request('/api/player/sync-check?v=' + v, 'GET');
    if (res && res.ok && res.needSync) {
      await pullLatestState(noticeText || '主公数据已同步更新');
    }
  }

  function schedulePushReconnect(epoch, closeCode) {
    if (epoch !== pushEpoch || !token) return;
    clearPushTimers();
    closePushSocket();
    if (closeCode === 4001 || closeCode === 4003) return;
    startFallbackPoll();
    const delays = [2000, 4000, 8000, 15000, 30000];
    const delay = delays[Math.min(pushAttempts, delays.length - 1)];
    pushAttempts++;
    pushReconnectTimer = setTimeout(() => {
      pushReconnectTimer = null;
      if (epoch === pushEpoch && token && appVisible) connectPush(epoch);
    }, delay);
  }

  function handlePushMessage(epoch, raw) {
    if (epoch !== pushEpoch) return;
    pushLastSeen = Date.now();
    if (!raw) return;
    let msg;
    try {
      msg = typeof raw === 'string' ? JSON.parse(raw) : raw;
    } catch (e) {
      return;
    }
    if (!msg || !msg.type) return;
    if (msg.type === 'pong') return;
    if (msg.type === 'ready') {
      const wasReconnect = pushAttempts > 0;
      pushConnected = true;
      pushConnecting = false;
      pushAttempts = 0;
      stopFallbackPoll();
      if (wasReconnect) checkSyncNow();
      return;
    }
    if (msg.type === 'sync') {
      pullLatestState(msg.notice || '主公数据已同步更新');
      return;
    }
    if (msg.type === 'mail') {
      refreshMails().then(() => {
        if (App.Main && typeof App.Main.markDirty === 'function') App.Main.markDirty(400);
        if (App.UI && typeof App.UI.showToast === 'function') {
          App.UI.showToast(msg.title ? `收到新邮件：${msg.title}` : '收到一封新邮件，请前往邮箱查收', '#fde047');
        }
      });
      return;
    }
    if (msg.type === 'friend_req' || msg.type === 'friend_update') {
      refreshFriends().then(() => {
        if (App.Main && typeof App.Main.markDirty === 'function') App.Main.markDirty(400);
        if (msg.msg && App.UI && typeof App.UI.showToast === 'function') {
          App.UI.showToast(msg.msg, '#5eead4');
        }
      });
      return;
    }
    if (msg.type === 'duel_invite') {
      pendingDuelInvite = {
        inviteId: msg.inviteId,
        fromName: msg.fromName || '好友',
        fromTier: msg.fromTier || '校尉III·1星',
        expiresAt: Number(msg.expiresAt) || (Date.now() + 30000),
      };
      if (App.Main && typeof App.Main.markDirty === 'function') App.Main.markDirty(600);
      return;
    }
    if (msg.type === 'duel_invite_cancel') {
      if (pendingDuelInvite && (!msg.inviteId || pendingDuelInvite.inviteId === msg.inviteId)) {
        pendingDuelInvite = null;
        if (App.Main && typeof App.Main.markDirty === 'function') App.Main.markDirty(400);
        if (App.UI && typeof App.UI.showToast === 'function') App.UI.showToast('对方已取消约战邀请', '#fbbf24');
      }
      return;
    }
    if (msg.type === 'duel_invite_result') {
      if (App.UI && typeof App.UI.showToast === 'function' && msg.msg) {
        App.UI.showToast(msg.msg, msg.accepted ? '#4ade80' : '#fbbf24');
      }
      if (App.Main && typeof App.Main.markDirty === 'function') App.Main.markDirty(400);
      return;
    }
    if (msg.type === 'kick') {
      stopPush();
      clearSession();
      online = false;
      if (App.UI && typeof App.UI.showToast === 'function') {
        App.UI.showToast(msg.reason ? `账号已被封禁：${msg.reason}` : '账号已被封禁', '#f87171');
      }
    }
  }

  async function connectPush(epoch) {
    if (epoch !== pushEpoch || !token || pushConnected || pushConnecting) return;
    const hasWxWs = App.Platform && App.Platform.isWechat && typeof wx !== 'undefined' && typeof wx.connectSocket === 'function';
    const hasStdWs = typeof WebSocket === 'function';
    if (!hasWxWs && !hasStdWs) {
      startFallbackPoll();
      return;
    }
    pushConnecting = true;
    try {
      const res = await request('/api/player/ws-ticket', 'POST', {});
      if (epoch !== pushEpoch || !token) {
        pushConnecting = false;
        return;
      }
      if (!res || !res.ok || !res.ticket) {
        pushConnecting = false;
        schedulePushReconnect(epoch);
        return;
      }
      const wsUrl = (API_BASE.startsWith('https:') ? 'wss:' : 'ws:') + API_BASE.slice(API_BASE.indexOf('//'))
        + '/ws/player?ticket=' + encodeURIComponent(res.ticket);
      const onOpen = () => {
        if (epoch !== pushEpoch) return;
        pushLastSeen = Date.now();
      };
      const onMessage = (evt) => handlePushMessage(epoch, evt && evt.data !== undefined ? evt.data : evt);
      const onClose = (evt) => schedulePushReconnect(epoch, evt && evt.code);
      if (hasWxWs) {
        const sock = wx.connectSocket({ url: wsUrl, complete() {} });
        pushSocket = sock;
        sock.onOpen(onOpen);
        sock.onMessage(onMessage);
        sock.onClose(onClose);
        sock.onError(() => schedulePushReconnect(epoch));
      } else {
        const sock = new WebSocket(wsUrl);
        pushSocket = sock;
        sock.onopen = onOpen;
        sock.onmessage = onMessage;
        sock.onclose = onClose;
        sock.onerror = () => schedulePushReconnect(epoch);
      }
      pushLastSeen = Date.now();
      clearPushTimers();
      pushHeartbeatTimer = setInterval(() => {
        if (epoch !== pushEpoch || !pushSocket) return;
        if (Date.now() - pushLastSeen > 70000) {
          schedulePushReconnect(epoch);
          return;
        }
        try {
          if (hasWxWs) pushSocket.send({ data: 'ping' });
          else if (pushSocket.readyState === 1) pushSocket.send('ping');
        } catch (e) {
          schedulePushReconnect(epoch);
        }
      }, 25000);
    } catch (e) {
      pushConnecting = false;
      schedulePushReconnect(epoch);
    }
  }

  function startPush() {
    if (!token) return;
    if (pushConnected || pushConnecting) return;
    const epoch = ++pushEpoch;
    connectPush(epoch);
  }

  function bindVisibilitySync() {
    if (visSyncBound || !App.Platform || typeof App.Platform.onVisibilityChange !== 'function') return;
    visSyncBound = true;
    App.Platform.onVisibilityChange((vis) => {
      appVisible = !!vis;
      if (vis && token) {
        refreshActivities();
        refreshMails();
        checkSyncNow();
        if (!pushConnected && !pushConnecting) startPush();
      } else if (!vis) {
        stopFallbackPoll();
      }
    });
  }

  function syncAdSwitch(res) {
    if (res && typeof res.adEnabled === 'boolean' && App.Config && App.Config.setAdEnabled) {
      const prev = App.Config.isAdEnabled();
      App.Config.setAdEnabled(res.adEnabled);
      if (prev !== res.adEnabled && App.Main && typeof App.Main.markDirty === 'function') {
        App.Main.markDirty(400);
      }
    }
  }

  let mails = [];
  let activities = [];
  let subQuotas = { stamina: 0, boss_rank: 0 };
  let subTemplates = { stamina: '', boss_rank: '' };
  let feedbacks = [];
  let friends = [];
  let friendRequests = [];
  let pendingDuelInvite = null;

  function readWechatUidFile() {
    if (!App.Platform.isWechat || typeof wx === 'undefined' || typeof wx.getFileSystemManager !== 'function' || !wx.env || !wx.env.USER_DATA_PATH) return '';
    try {
      const fs = wx.getFileSystemManager();
      const raw = fs.readFileSync(wx.env.USER_DATA_PATH + '/sixiang_client_uid.txt', 'utf8');
      return raw ? String(raw).trim() : '';
    } catch (e) {
      return '';
    }
  }

  function writeWechatUidFile(uid) {
    if (!App.Platform.isWechat || typeof wx === 'undefined' || typeof wx.getFileSystemManager !== 'function' || !wx.env || !wx.env.USER_DATA_PATH) return;
    try {
      const fs = wx.getFileSystemManager();
      fs.writeFileSync(wx.env.USER_DATA_PATH + '/sixiang_client_uid.txt', String(uid), 'utf8');
    } catch (e) {}
  }

  function getDevtoolsStableUid() {
    if (!App.Platform.isWechat || typeof wx === 'undefined') return '';
    try {
      const sys = typeof wx.getSystemInfoSync === 'function' ? wx.getSystemInfoSync() : null;
      if (!sys || sys.platform !== 'devtools') return '';
      const info = typeof wx.getAccountInfoSync === 'function' ? wx.getAccountInfoSync() : null;
      const appId = (info && info.miniProgram && info.miniProgram.appId) || 'local';
      return 'wx_uid_devtools_' + String(appId).replace(/[^A-Za-z0-9_-]/g, '');
    } catch (e) {
      return '';
    }
  }

  function getOrCreateClientUid() {
    let uid = App.Platform.loadStorage(KEY_UID);
    if (!uid) {
      uid = readWechatUidFile();
      if (uid) App.Platform.saveStorage(KEY_UID, uid);
    }
    if (!uid) {
      uid = getDevtoolsStableUid() || ('wx_uid_' + Date.now() + '_' + Math.floor(Math.random() * 100000));
      App.Platform.saveStorage(KEY_UID, uid);
    }
    writeWechatUidFile(uid);
    return uid;
  }

  function randomNonce() {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let s = '';
    for (let i = 0; i < 20; i++) s += chars[Math.floor(Math.random() * chars.length)];
    return s;
  }

  // ---------------------------------------------------------------- 底层请求

  function rawRequest(path, method, body, headers) {
    return new Promise((resolve) => {
      const url = API_BASE + path;
      if (App.Platform.isWechat && typeof wx.request === 'function') {
        wx.request({
          url,
          method,
          data: body || undefined,
          header: headers,
          timeout: 8000,
          success: (res) => resolve(res.data && typeof res.data === 'object' ? res.data : null),
          fail: () => resolve(null),
        });
      } else if (typeof fetch === 'function') {
        const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timer = ctrl ? setTimeout(() => ctrl.abort(), 8000) : null;
        fetch(url, { method, headers, body: body || undefined, signal: ctrl ? ctrl.signal : undefined })
          .then((r) => r.json())
          .then((json) => { if (timer) clearTimeout(timer); resolve(json); })
          .catch(() => { if (timer) clearTimeout(timer); resolve(null); });
      } else {
        resolve(null);
      }
    });
  }

  /** 公开接口（登录 / 配置 / 资源清单），无需签名；GET 支持弱网自动重试 */
  async function publicRequest(path, method, data, retries) {
    const m = method || 'GET';
    const maxTry = m === 'GET' ? (retries != null ? retries : 2) : 0;
    for (let attempt = 0; attempt <= maxTry; attempt++) {
      const res = await rawRequest(path, m, data ? JSON.stringify(data) : '', { 'Content-Type': 'application/json' });
      if (res || attempt === maxTry) return res;
      await new Promise((r) => setTimeout(r, 250 * (attempt + 1)));
    }
    return null;
  }

  /** 需要登录的接口：自动签名；时钟漂移时先校准重试，令牌失效时自动重新登录并重试一次 */
  async function request(path, method, data, retryStage) {
    if (App.Compliance && !App.Compliance.hasAgreed()) return null;
    if (!token && !(await ensureLogin())) return null;
    const m = method || 'GET';
    const body = data ? JSON.stringify(data) : '';
    const clientTs = Date.now() + timeOffset;
    const ts = String(clientTs);
    const nonce = randomNonce();
    const payload = [m, path, ts, nonce, App.Crypto.sha256Hex(body)].join('\n');
    const res = await rawRequest(path, m, body, {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + token,
      'X-Ts': ts,
      'X-Nonce': nonce,
      'X-Sign': App.Crypto.hmacSha256Hex(sessionKey, payload),
    });
    if (App.Compliance && !App.Compliance.hasAgreed()) return null;
    if (res && res.code === 401) {
      if (res.serverTime && !retryStage && Math.abs(clientTs - res.serverTime) > 120000) {
        timeOffset = res.serverTime - Date.now();
        return request(path, method, data, 'skew');
      }
      if (retryStage !== 'relogin') {
        if (res.serverTime) timeOffset = res.serverTime - Date.now();
        token = null;
        if (await ensureLogin()) return request(path, method, data, 'relogin');
        return null;
      }
    }
    online = !!res;
    if (res && App.Main && typeof App.Main.markDirty === 'function') App.Main.markDirty();
    return res;
  }

  // ---------------------------------------------------------------- 登录与存档

  function saveSession(t, sk, user) {
    if (App.Platform.isWechat) return;
    try {
      App.Platform.saveStorage(KEY_SESSION, { token: t, sessionKey: sk, username: user || '' });
    } catch (e) {}
  }

  function clearSession() {
    token = null;
    sessionKey = null;
    accountUsername = '';
    if (!App.Platform.isWechat) {
      try { App.Platform.clearStorage(KEY_SESSION); } catch (e) {}
    }
  }

  function loadSavedSession() {
    if (App.Platform.isWechat) return null;
    try {
      const s = App.Platform.loadStorage(KEY_SESSION);
      if (s && s.token && s.sessionKey) return s;
    } catch (e) {}
    return null;
  }

  function finishPostLogin(res) {
    syncAdSwitch(res);
    App.State.applyServerSave(res.save, res.saveVersion);
    App.State.setProfile(res.profile);
    bindVisibilitySync();
    startPush();
    refreshActivities();
    refreshMails();
    refreshFriends();
    refreshSubscribe();
  }

  async function submitAccountAuth(endpoint, username, password) {
    const res = await publicRequest(endpoint, 'POST', { username, password }, 0);
    if (!res) {
      return { ok: false, msg: '无法连接服务器，请检查网络或稍后再试' };
    }
    if (!res.ok) {
      return { ok: false, code: res.code, msg: res.msg || '操作失败，请稍后再试' };
    }
    token = res.token;
    sessionKey = res.sessionKey;
    accountUsername = res.username || String(username || '').trim().toLowerCase();
    timeOffset = (res.serverTime || Date.now()) - Date.now();
    online = true;
    loginError = '';
    saveSession(token, sessionKey, accountUsername);
    finishPostLogin(res);
    return { ok: true, res };
  }

  function loginAccount(username, password) {
    return submitAccountAuth('/api/auth/login', username, password);
  }

  function registerAccount(username, password) {
    return submitAccountAuth('/api/auth/register', username, password);
  }

  function logoutAccount() {
    stopPush();
    clearSession();
    online = false;
  }

  function revokeLocalConsent() {
    logoutAccount();
    pendingDuelInvite = null;
    App.Platform.clearStorage(KEY_UID);
    if (App.Platform.isWechat && wx.env && wx.env.USER_DATA_PATH && wx.getFileSystemManager) {
      try {
        wx.getFileSystemManager().unlinkSync(wx.env.USER_DATA_PATH + '/sixiang_client_uid.txt');
      } catch (e) { /* 首次登录前可能还没有标识文件 */ }
    }
  }

  function ensureLogin() {
    if (token) return Promise.resolve(true);
    if (!App.Platform.isWechat) {
      return Promise.resolve(false);
    }
    if (!loginPromise) {
      loginPromise = doLogin(false).then((r) => { loginPromise = null; return r; });
    }
    return loginPromise;
  }

  async function doLogin(deferApply) {
    if (App.Compliance && !App.Compliance.hasAgreed()) return false;
    const code = await new Promise((resolve) => {
      try {
        wx.login({ success: (res) => resolve(res && res.code), fail: () => resolve(null) });
      } catch (e) { resolve(null); }
    });
    if (!code) {
      online = false;
      loginError = '微信登录失败，请重试';
      return false;
    }
    if (App.Compliance && !App.Compliance.hasAgreed()) return false;
    const clientUid = getOrCreateClientUid();
    const res = await publicRequest('/api/auth/wx-login', 'POST', { code, clientUid }, 0);
    if (App.Compliance && !App.Compliance.hasAgreed()) return false;
    if (!res || !res.ok) {
      online = false;
      loginError = res && res.msg ? res.msg : '无法连接服务器，请检查网络';
      return false;
    }
    token = res.token;
    sessionKey = res.sessionKey;
    timeOffset = (res.serverTime || Date.now()) - Date.now();
    online = true;
    loginError = '';
    if (!deferApply) {
      syncAdSwitch(res);
      App.State.applyServerSave(res.save, res.saveVersion);
      App.State.setProfile(res.profile);
      bindVisibilitySync();
      stopPush();
      startPush();
    }
    return res;
  }

  // ---------------------------------------------------------------- 游戏配置（全部来自后端）

  function loadCachedCfg(key) {
    return App.Platform.loadLargeCache ? App.Platform.loadLargeCache(KEY_CONFIG + key) : App.Platform.loadStorage(KEY_CONFIG + key);
  }

  function saveCachedCfg(key, val) {
    if (App.Platform.saveLargeCache) App.Platform.saveLargeCache(KEY_CONFIG + key, val);
    else App.Platform.saveStorage(KEY_CONFIG + key, val);
  }

  /**
   * 先取各配置项的版本号：若缺失/更新超过 4 项则走 /api/config/bundle 单请求全量拉取，
   * 避免冷启动并发 35 个请求挤占微信连接池；配置缓存写入本地文件系统以规避单键 1MB 上限。
   */
  async function loadConfig() {
    const man = await publicRequest('/api/config', 'GET');
    if (!man || !man.ok) return false;
    const keys = Object.keys(man.versions);
    const all = {};
    const missing = [];
    for (let i = 0; i < keys.length; i++) {
      const key = keys[i];
      const cached = loadCachedCfg(key);
      if (cached && cached.v === man.versions[key] && cached.c !== undefined) {
        all[key] = cached.c;
      } else {
        missing.push(key);
      }
    }
    if (missing.length > 4) {
      const bundle = await publicRequest('/api/config/bundle', 'GET');
      if (bundle && bundle.ok && bundle.configs) {
        const bVers = bundle.versions || man.versions;
        for (let i = 0; i < keys.length; i++) {
          const k = keys[i];
          if (bundle.configs[k] !== undefined) {
            all[k] = bundle.configs[k];
            if (missing.indexOf(k) >= 0) {
              saveCachedCfg(k, { v: bVers[k] || man.versions[k], c: bundle.configs[k] });
            }
          }
        }
        missing.length = 0;
        for (let i = 0; i < keys.length; i++) {
          if (all[keys[i]] === undefined) missing.push(keys[i]);
        }
      }
    }
    if (missing.length > 0) {
      const jobs = missing.map(async (key) => {
        const res = await publicRequest('/api/config/item?key=' + key, 'GET');
        if (!res || !res.ok) return false;
        all[key] = res.content;
        saveCachedCfg(key, { v: res.version, c: res.content });
        return true;
      });
      const ok = (await Promise.all(jobs)).every(Boolean);
      if (!ok) return false;
    }
    App.Config.load(all);
    return true;
  }

  // ---------------------------------------------------------------- 远程图片资源

  function absoluteBase(base) {
    if (/^https?:\/\//.test(base)) return base;
    return (base.indexOf('/res/') === 0 ? RES_BASE : API_BASE) + base;
  }

  async function fetchAssetsManifest() {
    const cached = App.Platform.loadStorage(KEY_ASSETS);
    const q = cached && cached.version ? '?version=' + cached.version : '';
    const res = await publicRequest('/api/assets/manifest' + q, 'GET');
    if (!res || !res.ok) return null;
    const m = res.changed ? { version: res.version, base: res.base, assets: res.assets } : cached;
    if (!m || !m.assets) return null;
    if (res.changed) App.Platform.saveStorage(KEY_ASSETS, m);
    if (App.Assets && App.Assets.primeFromManifest) {
      App.Assets.primeFromManifest(absoluteBase(m.base), m.assets);
    }
    return m;
  }

  async function loadAssets() {
    const m = await fetchAssetsManifest();
    if (!m) return false;
    App.Assets.applyManifest(absoluteBase(m.base), m.assets);
    return true;
  }

  // ---------------------------------------------------------------- 活动 / 邮件 / 兑换码

  async function refreshActivities() {
    const res = await request('/api/activity/active', 'GET');
    if (!res || !res.ok) return;
    syncAdSwitch(res);
    activities = res.activities || [];
    const boosts = { exp: 1, drop: 1, stamina: 1 };
    activities.forEach((a) => {
      const p = a.params || {};
      if (a.type === 'EXP_BOOST') boosts.exp = Math.max(boosts.exp, Number(p.multiplier) || 1);
      if (a.type === 'DROP_BOOST') boosts.drop = Math.max(boosts.drop, Number(p.multiplier) || 1);
      if (a.type === 'STAMINA_DISCOUNT') boosts.stamina = Math.min(boosts.stamina, Number(p.discount) || 1);
    });
    App.State.setBoosts(boosts);
  }

  async function refreshMails() {
    const res = await request('/api/mail/list', 'GET');
    if (res && res.ok) mails = res.mails || [];
    return mails;
  }

  // ---------------------------------------------------------------- 纯好友系统（无聊天）与好友约战

  async function refreshFriends() {
    const res = await request('/api/friend/list', 'GET');
    if (res && res.ok) {
      friends = res.friends || [];
      friendRequests = res.requests || [];
    }
    return res;
  }

  function searchPlayers(keyword) {
    return request('/api/friend/search?keyword=' + encodeURIComponent(String(keyword || '').trim()), 'GET');
  }

  async function sendFriendRequest(playerId) {
    const res = await request('/api/friend/request', 'POST', { playerId: Number(playerId) });
    if (res && res.ok) refreshFriends();
    return res;
  }

  async function respondFriendRequest(requestId, accept) {
    const res = await request('/api/friend/respond', 'POST', { requestId: Number(requestId), accept: !!accept });
    if (res && res.ok) refreshFriends();
    return res;
  }

  async function removeFriend(playerId) {
    const res = await request('/api/friend/remove', 'POST', { playerId: Number(playerId) });
    if (res && res.ok) refreshFriends();
    return res;
  }

  function inviteFriendDuel(friendPlayerId) {
    return request('/api/duel/invite', 'POST', { friendPlayerId: Number(friendPlayerId) });
  }

  async function respondDuelInvite(inviteId, accept) {
    pendingDuelInvite = null;
    const res = await request('/api/duel/invite/respond', 'POST', { inviteId, accept: !!accept });
    return res;
  }

  function cancelDuelInvite(inviteId) {
    return request('/api/duel/invite/cancel', 'POST', { inviteId: inviteId || null });
  }

  function getPendingDuelInvite() {
    if (!pendingDuelInvite) return null;
    if (Date.now() >= pendingDuelInvite.expiresAt) {
      pendingDuelInvite = null;
      return null;
    }
    return pendingDuelInvite;
  }

  function clearPendingDuelInvite() {
    pendingDuelInvite = null;
  }

  function markMailRead(id) {
    const m = mails.find((x) => x.id === id);
    if (!m || m.status !== 0) return;
    m.status = 1;
    request('/api/mail/read', 'POST', { id });
  }

  async function claimMail(id) {
    const res = await App.State.act('/api/mail/claim', { id: id || null }, { silent: true });
    if (res.ok) await refreshMails();
    return res;
  }

  function redeemCode(code) {
    return App.State.act('/api/redeem', { code }, { silent: true });
  }

  async function refreshFeedbacks() {
    const res = await request('/api/feedback/list', 'GET');
    if (res && res.ok) feedbacks = res.list || [];
    return feedbacks;
  }

  async function submitFeedback(category, content, contact, clientInfo) {
    const res = await request('/api/feedback/submit', 'POST', {
      category: category || 'BUG',
      content: String(content || '').trim(),
      contact: contact ? String(contact).trim() : '',
      clientInfo: clientInfo ? String(clientInfo).trim() : '',
    });
    if (res && res.ok) await refreshFeedbacks();
    return res || { ok: false, msg: '网络异常，提交失败' };
  }

  /** 演武场：对手列表 + 我的名次信息（首次进入会入榜，所以同时返回最新存档） */
  async function fetchArena(refresh) {
    const res = await request('/api/arena/matches' + (refresh ? '?refresh=true' : ''), 'GET');
    if (res && res.ok && res.save) App.State.applyServerSave(res.save);
    return res;
  }

  /** 演武场：按玩家 ID 或主公名称搜索切磋对手 */
  async function searchArena(keyword) {
    return request('/api/arena/search?keyword=' + encodeURIComponent(String(keyword || '').trim()), 'GET');
  }

  // ---------------------------------------------------------------- 微信一次性订阅消息

  async function refreshSubscribe() {
    const res = await request('/api/subscribe/status', 'GET');
    if (res && res.ok) {
      if (res.quotas) Object.assign(subQuotas, res.quotas);
      if (res.templates) Object.assign(subTemplates, res.templates);
    }
    return res;
  }

  function resolveSubscribeTmplId(scene) {
    const sc = App.Config && App.Config.SUBSCRIBE ? App.Config.SUBSCRIBE : {};
    if (sc.enabled === false) return '';
    if (scene === 'stamina') {
      if (sc.staminaEnabled === false) return '';
      return String(subTemplates.stamina || sc.staminaTmplId || '').trim();
    }
    if (scene === 'boss_rank') {
      if (sc.bossRankEnabled === false) return '';
      return String(subTemplates.boss_rank || sc.bossRankTmplId || '').trim();
    }
    return '';
  }

  /** 在点击手势中同步拉起微信订阅授权，同意后上报服务端累加推送配额 */
  function subscribeNotice(scenesInput, opts) {
    const o = opts || {};
    const scenes = (Array.isArray(scenesInput) ? scenesInput : [scenesInput]).filter(Boolean);
    const pairs = scenes
      .map((s) => ({ scene: s, tmplId: resolveSubscribeTmplId(s) }))
      .filter((p) => !!p.tmplId);
    if (!pairs.length) {
      if (!o.silent && App.UI && App.UI.showToast) {
        App.UI.showToast('当前暂未开启订阅消息提醒', '#fbbf24');
      }
      return Promise.resolve({ ok: false });
    }
    return new Promise((resolve) => {
      App.Platform.requestSubscribe(pairs.map((p) => p.tmplId), async (r) => {
        if (!r || !r.ok || !r.accepted || !r.accepted.length) {
          if (!o.silent && App.UI && App.UI.showToast) {
            App.UI.showToast('未勾选允许通知，如需接收提醒请点击允许', '#fbbf24');
          }
          resolve({ ok: false, raw: r });
          return;
        }
        const acceptedSet = new Set(r.accepted);
        const acceptedScenes = pairs.filter((p) => acceptedSet.has(p.tmplId)).map((p) => p.scene);
        const rep = await request('/api/subscribe/report', 'POST', { scenes: acceptedScenes });
        if (rep && rep.ok) {
          if (rep.quotas) Object.assign(subQuotas, rep.quotas);
          if (rep.templates) Object.assign(subTemplates, rep.templates);
        }
        if (!o.silent && App.UI && App.UI.showToast) {
          if (acceptedScenes.indexOf('stamina') >= 0) {
            App.UI.showToast(`已订阅体力恢复提醒（待推送 ${subQuotas.stamina || 1} 次）！`, '#4ade80');
          } else if (acceptedScenes.indexOf('boss_rank') >= 0) {
            App.UI.showToast(`已订阅当日排名结算通知（待推送 ${subQuotas.boss_rank || 1} 次）！`, '#4ade80');
          }
        }
        if (App.Main && typeof App.Main.markDirty === 'function') App.Main.markDirty();
        resolve({ ok: true, quotas: Object.assign({}, subQuotas) });
      });
    });
  }

  // ---------------------------------------------------------------- 启动流程

  /** 启动：配置、资源清单、登录并行/按端发起，按 Config -> Assets -> State 顺序安全落地 */
  async function boot() {
    if (App.Compliance && !App.Compliance.hasAgreed()) return false;
    if (!App.Platform.isWechat) {
      const [cfgOk, assetMan] = await Promise.all([
        loadConfig(),
        fetchAssetsManifest(),
      ]);
      if (!cfgOk) { loginError = '无法获取游戏配置，请检查网络'; return false; }
      if (!assetMan) { loginError = '无法获取资源清单，请检查网络'; return false; }
      App.Assets.applyManifest(absoluteBase(assetMan.base), assetMan.assets);
      const saved = loadSavedSession();
      if (saved) {
        token = saved.token;
        sessionKey = saved.sessionKey;
        accountUsername = saved.username || '';
        const stateRes = await request('/api/player/state', 'GET');
        if (stateRes && stateRes.ok) {
          timeOffset = (stateRes.serverTime || Date.now()) - Date.now();
          online = true;
          loginError = '';
          finishPostLogin(stateRes);
          return true;
        }
        clearSession();
      }
      loginError = '';
      return 'need_auth';
    }

    const loginJob = token
      ? Promise.resolve({ alreadyLoggedIn: true })
      : (!loginPromise
        ? (loginPromise = doLogin(true).then((r) => { loginPromise = null; return r; }))
        : loginPromise);
    const [cfgOk, assetMan, loginRes] = await Promise.all([
      loadConfig(),
      fetchAssetsManifest(),
      loginJob,
    ]);
    if (!cfgOk) { loginError = '无法获取游戏配置，请检查网络'; return false; }
    if (!assetMan) { loginError = '无法获取资源清单，请检查网络'; return false; }
    App.Assets.applyManifest(absoluteBase(assetMan.base), assetMan.assets);
    if (!loginRes) return false;
    if (!loginRes.alreadyLoggedIn) {
      syncAdSwitch(loginRes);
      App.State.applyServerSave(loginRes.save, loginRes.saveVersion);
      App.State.setProfile(loginRes.profile);
    }
    bindVisibilitySync();
    startPush();
    refreshActivities();
    refreshMails();
    refreshFriends();
    refreshSubscribe();
    return true;
  }

  App.API = {
    API_BASE,
    RES_BASE,
    isOnline: () => online,
    isPushConnected: () => pushConnected,
    isLoggedIn: () => !!token,
    getAccountUsername: () => accountUsername,
    getLoginError: () => loginError,
    now: () => Date.now() + timeOffset,
    boot,
    loginAccount,
    registerAccount,
    logoutAccount,
    revokeLocalConsent,
    checkSyncNow,
    post: (path, data) => request(path, 'POST', data || {}),
    get: (path) => request(path, 'GET'),
    fetchArena,
    searchArena,
    refreshMails,
    refreshActivities,
    refreshSubscribe,
    subscribeNotice,
    getSubscribeQuota: (scene) => (subQuotas && subQuotas[scene]) || 0,
    refreshFeedbacks,
    submitFeedback,
    getMails: () => mails,
    getActivities: () => activities,
    getFeedbacks: () => feedbacks,
    refreshFriends,
    searchPlayers,
    sendFriendRequest,
    respondFriendRequest,
    removeFriend,
    inviteFriendDuel,
    respondDuelInvite,
    cancelDuelInvite,
    getFriends: () => friends,
    getFriendRequests: () => friendRequests,
    getPendingDuelInvite,
    clearPendingDuelInvite,
    hasUnclaimedMail: () => mails.some((m) => m.status === 0 || (m.status < 2 && m.attachments && m.attachments.length)),
    markMailRead,
    claimMail,
    redeemCode,
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
