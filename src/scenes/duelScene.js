(function (root) {
  const App = root.SiXiang;
  const UI = App.UI;
  const gold = '#fef08a', ink = '#281d16', teal = '#5eead4', red = '#fca5a5';
  const WORLD_W = 1800;
  const TIER_LIST = [
    { name: '校尉', min: 0, accent: '#d97706', bg: '#452411', text: '#fde68a' },
    { name: '都尉', min: 1500, accent: '#14b8a6', bg: '#133834', text: '#99f6e4' },
    { name: '中郎将', min: 3000, accent: '#a855f7', bg: '#301a47', text: '#e9d5ff' },
    { name: '大将军', min: 4500, accent: '#f59e0b', bg: '#4a1c10', text: '#fef08a' },
    { name: '天下无双', min: 6000, accent: '#ef4444', bg: '#4c1010', text: '#fecaca' },
  ];

  function resolveRank(s) {
    const rating = Math.max(0, Number(s && s.rating) || 0);
    const tierIdx = Math.min(TIER_LIST.length - 1, Math.floor(rating / 1500));
    const tierInfo = TIER_LIST[tierIdx];
    const offset = rating - tierIdx * 1500;
    const divIdx = Math.min(2, Math.floor(offset / 500));
    const divLabels = ['III', 'II', 'I'];
    const divisionLabel = (s && s.divisionLabel) || divLabels[divIdx];
    const stars = (s && s.stars) || (offset >= 1500 ? 5 : Math.min(5, Math.floor((offset % 500) / 100) + 1));
    const starProgress = s && typeof s.starProgress === 'number'
      ? s.starProgress
      : (rating >= 7500 ? 100 : (rating % 100));
    const labelText = (s && s.label) || `${tierInfo.name}${divisionLabel}·${stars}星`;
    return {
      rating,
      tierIdx,
      tierInfo,
      tier: (s && s.tier) || tierInfo.name,
      divisionLabel,
      stars,
      starProgress,
      starNeed: (s && s.starNeed) || 100,
      label: labelText,
      wins: Number(s && s.wins) || 0,
      draws: Number(s && s.draws) || 0,
      losses: Number(s && s.losses) || 0,
    };
  }

  let live, socket, heartbeat, retry, status, last, session = 0;
  let menu, attempts, previous, updated, camera = 60, focus = null, siege = false, autoMode = false;
  let lastMmRect = null;
  let friendTab = 'friends'; // 'friends' | 'requests'
  let friendPage = 0;
  let friendSearch = null;   // { keyword, list }
  let friendPollTimer = null;
  let confirmRemoveFriend = null; // { playerId, nickname }
  let duelHistory = [];
  let historyModal = false;
  let historyPage = 0;
  let historyFilter = 'all'; // all | win | loss | friendly
  let historyScrollY = 0;
  let historyMaxScrollY = 0;
  const skillFxs = new Map();

  async function refreshHistory() {
    if (!App.API || !App.API.get) return;
    const res = await App.API.get('/api/duel/history');
    if (res && res.ok && Array.isArray(res.list)) {
      duelHistory = res.list;
      if (App.Main && App.Main.markDirty) App.Main.markDirty(300);
    }
  }

  function send(op, index) {
    if (!socket || !live) return;
    const data = JSON.stringify({ op, index, match: live.battle && live.battle.id });
    try {
      if (socket.onMessage) socket.send({ data });
      else socket.send(data);
    } catch (_) { reconnect(session); }
  }

  function leave() {
    session++;
    clearTimeout(retry);
    clearInterval(heartbeat);
    if (friendPollTimer) { clearInterval(friendPollTimer); friendPollTimer = null; }
    if (socket) {
      try { socket.close(); } catch (_) {}
    }
    socket = live = null;
    menu = '';
    friendSearch = null;
    confirmRemoveFriend = null;
    historyModal = false;
    lastMmRect = null;
    skillFxs.clear();
  }

  function reconnect(token, code) {
    if (session !== token) return;
    leave();
    if (code === 4001 || ++attempts > 5) {
      status = code === 4001 ? '已在其他设备进入对战' : '连接中断，请检查网络后重试';
      return;
    }
    status = '正在重新连接…';
    retry = setTimeout(connect, 1200);
  }

  async function connect() {
    const token = ++session;
    status = '正在连接战场…';
    try {
      const res = await App.API.post('/api/duel/ticket', {});
      if (token !== session) return;
      if (!res || !res.ok || !res.ticket) {
        if (!res || !res.msg) return reconnect(token);
        status = res.msg;
        return;
      }
      const base = App.API.API_BASE;
      const url = (base.startsWith('https:') ? 'wss:' : 'ws:') + base.slice(base.indexOf('//'))
        + '/ws/duel?ticket=' + encodeURIComponent(res.ticket);
      const receive = event => {
        if (token !== session) return;
        const next = JSON.parse(event.data);
        const lastBattle = live && live.battle;
        const newBattle = next.battle && (!lastBattle || lastBattle.id !== next.battle.id);
        if (newBattle) {
          menu = '';
          camera = 60;
          focus = null;
          siege = autoMode = false;
          previous = new Map();
          skillFxs.clear();
        } else if (next.battle && lastBattle) {
          previous = new Map(lastBattle.units.map(u => [u.uid, u]));
        }
        if (App.Audio) {
          const b = next.battle;
          if (!b && lastBattle) {
            App.Audio.setSceneBGM('duel');
          } else if (b && b.winner >= 0) {
            if (newBattle || lastBattle.winner < 0) {
              App.Audio.playSfx(b.winner === 2 ? 'draw' : (b.winner === next.side ? 'victory' : 'defeat'));
            }
          } else if (newBattle) {
            App.Audio.setSceneBGM('battle', { mode: 'duel' });
            App.Audio.playSfx('battle_start');
          } else if (b && b.units.some(u => previous.has(u.uid) && previous.get(u.uid).hp > u.hp)) {
            App.Audio.playSfx('sword_hit');
          }
        }
        updated = Date.now();
        live = next;
        attempts = 0;
        status = '';
        last = updated;
      };
      const lost = e => reconnect(token, e && e.code);
      if (typeof wx !== 'undefined' && wx.connectSocket) {
        socket = wx.connectSocket({ url, complete() {} });
        socket.onMessage(receive);
        socket.onClose(lost);
        socket.onError(lost);
      } else {
        socket = new WebSocket(url);
        socket.onmessage = receive;
        socket.onclose = lost;
        socket.onerror = lost;
      }
      last = Date.now();
      heartbeat = setInterval(() => {
        if (Date.now() - last > 6000) reconnect(token);
        else send('ping');
      }, 2000);
    } catch (_) { reconnect(token); }
  }

  function enter() {
    leave();
    attempts = 0;
    friendTab = 'friends';
    friendPage = 0;
    historyModal = false;
    historyPage = 0;
    historyFilter = 'all';
    historyScrollY = 0;
    if (App.API && App.API.refreshFriends) App.API.refreshFriends();
    refreshHistory();
    friendPollTimer = setInterval(() => {
      if (!live || !live.battle) {
        if (App.API && App.API.refreshFriends) App.API.refreshFriends();
      }
    }, 20000);
    connect();
  }

  function openFriendSearch() {
    App.Platform.promptText('输入要添加的主公 ID（如 100001）或主公名称：', async (txt) => {
      const kw = String(txt || '').trim();
      if (!kw) return;
      const res = await App.API.searchPlayers(kw);
      if (!res || !res.ok) {
        UI.showToast((res && res.msg) || '搜索失败', '#f87171');
        return;
      }
      friendSearch = { keyword: kw, list: res.list || [] };
      if (App.Main && App.Main.markDirty) App.Main.markDirty(400);
    }, { placeholder: '主公 ID 或名称', maxLength: 20 });
  }

  function clampCamera(val) {
    const W = App.Platform.LOGICAL_W || 960;
    const maxCam = Math.max(0, WORLD_W - W);
    return Math.max(0, Math.min(maxCam, val));
  }

  function jumpCameraByMinimap(x) {
    if (!lastMmRect) return;
    const W = App.Platform.LOGICAL_W || 960;
    const ratio = Math.max(0, Math.min(1, (x - lastMmRect.x) / Math.max(1, lastMmRect.w)));
    const target = clampCamera(ratio * WORLD_W - W / 2);
    camera = target;
    focus = target;
  }

  function onDrag(dx, dy, x, y) {
    if (historyModal && (!live || !live.battle)) {
      if (historyMaxScrollY > 0) {
        historyScrollY = Math.max(0, Math.min(historyMaxScrollY, historyScrollY - dy));
      }
      return;
    }
    if (!live || !live.battle || menu || live.battle.winner >= 0) return;
    if (lastMmRect && x >= lastMmRect.x - 6 && x <= lastMmRect.x + lastMmRect.w + 6
      && y >= lastMmRect.y - 6 && y <= lastMmRect.y + lastMmRect.h + 6) {
      jumpCameraByMinimap(x);
      return;
    }
    if (y < 418 && Math.abs(dx) > 0.5) {
      camera = clampCamera(camera - dx);
      focus = camera;
    }
  }

  function label(ctx, value, x, y, size, color, width) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold ' + size + 'px "PingFang SC",sans-serif';
    ctx.fillStyle = color || gold;
    ctx.fillText(value, x, y, width || 880);
  }

  function drawGeneralPortraitOrSeal(ctx, id, x, y, size, side) {
    if (id && App.Config.GENERALS[id]) {
      App.Portraits.drawGeneralPortrait(ctx, id, x, y, size, { radius: 8, lineWidth: 2 });
      return;
    }
    ctx.save();
    const g = ctx.createLinearGradient(x, y, x, y + size);
    g.addColorStop(0, side ? '#5c1f16' : '#1b3d3b');
    g.addColorStop(1, side ? '#2d0f0a' : '#0f2422');
    UI.roundRect(ctx, x, y, size, size, 8);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = side ? '#fca5a5' : '#5eead4';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(x + size / 2, y + size / 2, size * 0.32, 0, Math.PI * 2);
    ctx.fillStyle = side ? 'rgba(220, 38, 38, 0.25)' : 'rgba(20, 184, 166, 0.22)';
    ctx.fill();
    ctx.strokeStyle = side ? 'rgba(252, 165, 165, 0.7)' : 'rgba(153, 246, 228, 0.7)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = side ? '#fecaca' : '#ccfbf1';
    ctx.font = `bold ${Math.round(size * 0.36)}px "PingFang SC", serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('援', x + size / 2, y + size / 2 + 1);
    ctx.restore();
  }

  function drawStar(ctx, cx, cy, r, filled) {
    ctx.save();
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a1 = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
      const a2 = a1 + Math.PI / 5;
      const x1 = cx + Math.cos(a1) * r;
      const y1 = cy + Math.sin(a1) * r;
      const x2 = cx + Math.cos(a2) * (r * 0.44);
      const y2 = cy + Math.sin(a2) * (r * 0.44);
      if (i === 0) ctx.moveTo(x1, y1);
      else ctx.lineTo(x1, y1);
      ctx.lineTo(x2, y2);
    }
    ctx.closePath();
    if (filled) {
      const g = ctx.createLinearGradient(cx, cy - r, cx, cy + r);
      g.addColorStop(0, '#fef08a');
      g.addColorStop(1, '#d97706');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = '#fffbeb';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(255, 245, 220, 0.14)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(212, 163, 75, 0.4)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawTierCrest(ctx, cx, cy, r, rk) {
    ctx.save();
    // 六边形古风段位军印
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 3;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    const g = ctx.createLinearGradient(cx, cy - r, cx, cy + r);
    g.addColorStop(0, rk.tierInfo.bg);
    g.addColorStop(1, '#140905');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = rk.tierInfo.accent;
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // 内圈细金线
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 3;
      const px = cx + Math.cos(a) * (r - 5);
      const py = cy + Math.sin(a) * (r - 5);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.45)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = rk.tierInfo.text;
    ctx.font = `bold ${rk.tier.length >= 4 ? 12 : 14}px "PingFang SC", serif`;
    ctx.fillText(rk.tier, cx, cy - 6, r * 1.65);

    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 12px "Georgia", serif';
    ctx.fillText(rk.divisionLabel, cx, cy + 12);
    ctx.restore();
  }

  // ==================== 1. 群雄逐鹿大厅（三国沙场烽烟 + 紧凑双栏 + 好友约战） ====================
  function lobby(ctx, time) {
    const W = App.Platform.LOGICAL_W;
    const H = App.Platform.LOGICAL_H;
    const safe = App.Platform.getSafeBounds
      ? App.Platform.getSafeBounds()
      : { panelLeft: 14, panelRight: W - 14, panelW: W - 28, centerX: W / 2 };
    const PL = safe.panelLeft, PW = safe.panelW, CX = safe.centerX;

    // 1. 全屏三国沙场烽烟背景 + 暗金深赭渐变遮罩
    ctx.fillStyle = '#1b0f0a';
    App.Platform.fillScreen(ctx);
    const bgImg = App.Assets && (App.Assets.get('bg_battle_chibi') || App.Assets.get('bg_battle') || App.Assets.get('bg_map'));
    if (bgImg && bgImg.width) {
      ctx.save();
      const vp = App.Platform.getViewport ? App.Platform.getViewport() : { left: 0, top: 0, width: W, height: H };
      const sc = Math.max(vp.width / bgImg.width, vp.height / bgImg.height);
      const dw = bgImg.width * sc, dh = bgImg.height * sc;
      ctx.globalAlpha = 0.42;
      ctx.drawImage(bgImg, vp.left + (vp.width - dw) / 2, vp.top + (vp.height - dh) / 2, dw, dh);
      const ov = ctx.createLinearGradient(0, 0, 0, H);
      ov.addColorStop(0, 'rgba(20, 10, 6, 0.72)');
      ov.addColorStop(0.5, 'rgba(28, 14, 8, 0.56)');
      ov.addColorStop(1, 'rgba(15, 7, 4, 0.84)');
      ctx.globalAlpha = 1;
      ctx.fillStyle = ov;
      ctx.fillRect(vp.left, vp.top, vp.width, vp.height);
      ctx.restore();
    }

    App.Scenes.map.drawTopBar(ctx);

    // 独立全屏【对战历史战报】子页面（替代弹窗）
    if (historyModal && live) {
      drawHistoryPage(ctx, safe, resolveRank(live.score));
      return;
    }

    const topY = 58;
    const totalH = 472;

    if (!live) {
      const boxW = Math.min(440, PW - 60), boxH = 180;
      const bx = Math.round(CX - boxW / 2), by = topY + 140;
      UI.drawPanel(ctx, bx, by, boxW, boxH, { r: 12, bg: 'rgba(38, 19, 11, 0.94)', border: '#d4a34b', lineWidth: 1.8 });
      label(ctx, status || '正在连接群雄逐鹿战场…', CX, by + 66, 17, '#fef08a', boxW - 32);
      if (status && !status.endsWith('…')) {
        UI.drawButton(ctx, Math.round(CX - 78), by + 110, 156, 38, '重新连接', {
          r: 9, grad: ['#c86d19', '#85420e'], border: '#fef08a', fontSize: 14,
        }, enter);
      }
      return;
    }

    const rk = resolveRank(live.score);
    const colGap = 12;
    const leftW = Math.round((PW - colGap) * 0.59);
    const rightW = PW - colGap - leftW;
    const leftX = PL;
    const rightX = PL + leftW + colGap;

    // -------------------- 左栏上：主公段位荣耀军旗卡 --------------------
    const rankH = 124;
    ctx.save();
    UI.roundRect(ctx, leftX, topY, leftW, rankH, 12);
    const rg = ctx.createLinearGradient(leftX, topY, leftX + leftW, topY + rankH);
    rg.addColorStop(0, 'rgba(58, 26, 13, 0.93)');
    rg.addColorStop(0.6, 'rgba(36, 16, 9, 0.93)');
    rg.addColorStop(1, 'rgba(24, 11, 7, 0.95)');
    ctx.fillStyle = rg;
    ctx.fill();
    ctx.strokeStyle = rk.tierInfo.accent;
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // 顶部鎏金装饰细线
    ctx.fillStyle = 'rgba(254, 240, 138, 0.16)';
    ctx.fillRect(leftX + 12, topY + 3, leftW - 24, 1.5);
    ctx.restore();

    // 段位六边形军印
    drawTierCrest(ctx, leftX + 54, topY + 62, 38, rk);

    // 段位名 + 5颗金星 + 进度条
    const infoX = leftX + 106;
    const infoW = leftW - 248;
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 20px "PingFang SC", serif';
    ctx.fillText(rk.label, infoX, topY + 28, infoW + 10);

    ctx.fillStyle = '#d6b685';
    ctx.font = '11px "PingFang SC", sans-serif';
    ctx.fillText(`当前战绩积分 ${rk.rating} 分`, infoX, topY + 50, infoW + 10);

    // 5 颗星槽
    for (let i = 0; i < 5; i++) {
      drawStar(ctx, infoX + 10 + i * 24, topY + 74, 9.5, i < rk.stars);
    }

    // 升星进度条
    const barW = Math.max(120, infoW - 6);
    const barY = topY + 96;
    UI.roundRect(ctx, infoX, barY, barW, 12, 6);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(212, 163, 75, 0.45)';
    ctx.lineWidth = 1;
    ctx.stroke();
    const pct = Math.max(0, Math.min(1, rk.starProgress / Math.max(1, rk.starNeed)));
    if (pct > 0) {
      UI.roundRect(ctx, infoX + 1, barY + 1, Math.max(8, (barW - 2) * pct), 10, 5);
      const bgGrad = ctx.createLinearGradient(infoX, barY, infoX + barW, barY);
      bgGrad.addColorStop(0, rk.tierInfo.accent);
      bgGrad.addColorStop(1, '#fef08a');
      ctx.fillStyle = bgGrad;
      ctx.fill();
    }
    ctx.textAlign = 'right';
    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 9.5px "PingFang SC", sans-serif';
    ctx.fillText(`${rk.starProgress}/${rk.starNeed} 升星`, infoX + barW, barY - 8);
    ctx.restore();

    // 右侧战绩统计与神兽徽章
    const statW = 128;
    const statX = leftX + leftW - statW - 10;
    const totalGames = rk.wins + rk.draws + rk.losses;
    const winRate = totalGames > 0 ? Math.round((rk.wins / totalGames) * 100) : 0;
    ctx.save();
    UI.roundRect(ctx, statX, topY + 12, statW, 66, 9);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(212, 163, 75, 0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#d6b685';
    ctx.font = '10.5px "PingFang SC", sans-serif';
    ctx.fillText('赛季战绩', statX + statW / 2, topY + 26);
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 13px "PingFang SC", sans-serif';
    ctx.fillText(`${rk.wins}胜 ${rk.draws}平 ${rk.losses}负`, statX + statW / 2, topY + 46, statW - 8);
    ctx.fillStyle = '#5eead4';
    ctx.font = 'bold 10.5px "PingFang SC", sans-serif';
    ctx.fillText(`胜率 ${winRate}%`, statX + statW / 2, topY + 65);
    ctx.restore();

    const lobbyBeast = live.beast && App.Config.BEASTS && App.Config.BEASTS[live.beast];
    ctx.save();
    UI.roundRect(ctx, statX, topY + 84, statW, 28, 8);
    ctx.fillStyle = lobbyBeast ? 'rgba(15, 36, 48, 0.85)' : 'rgba(255,255,255,0.06)';
    ctx.fill();
    ctx.strokeStyle = lobbyBeast ? (lobbyBeast.glow || '#38bdf8') : 'rgba(212,163,75,0.28)';
    ctx.lineWidth = 1;
    ctx.stroke();
    if (lobbyBeast) {
      App.Portraits.drawBeastPortrait(ctx, live.beast, statX + 5, topY + 88, 20, { radius: 4, lineWidth: 0.8 });
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 10.5px "PingFang SC", sans-serif';
      ctx.fillText(`护阵·${lobbyBeast.name}`, statX + 30, topY + 98.5, statW - 35);
    } else {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#a8a29e';
      ctx.font = '10px "PingFang SC", sans-serif';
      ctx.fillText('未配置守护神兽', statX + statW / 2, topY + 98.5);
    }
    ctx.restore();

    // -------------------- 左栏中：五将点将台 --------------------
    const lineY = topY + rankH + 10;
    const lineH = 224;
    ctx.save();
    UI.roundRect(ctx, leftX, lineY, leftW, lineH, 12);
    ctx.fillStyle = 'rgba(36, 19, 11, 0.90)';
    ctx.fill();
    ctx.strokeStyle = '#b4823c';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // 标题栏
    const depCount = (live.heroes || []).filter((id) => id && App.Config.GENERALS[id]).length;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 14px "PingFang SC", serif';
    const titleStr = `⚔ 出战点将台（${depCount}/5将）`;
    ctx.fillText(titleStr, leftX + 14, lineY + 22);
    const titleW = ctx.measureText(titleStr).width;
    ctx.fillStyle = '#cbb38a';
    ctx.font = '10px "PingFang SC", sans-serif';
    ctx.fillText('公平属性 · 限时180秒', leftX + 22 + titleW, lineY + 22, Math.max(80, leftW - 156 - titleW));
    ctx.restore();

    UI.drawButton(ctx, leftX + leftW - 122, lineY + 5, 110, 32, '调整阵容', {
      r: 8, grad: ['#8f491b', '#52260c'], border: '#facc15', fontSize: 13.5,
    }, () => App.Main.goScene('roster'));

    const cardGap = 8;
    const cardW = Math.floor((leftW - 24 - cardGap * 4) / 5);
    const cardH = 168;
    const cardStartX = leftX + Math.round((leftW - (cardW * 5 + cardGap * 4)) / 2);
    const cardY = lineY + 42;

    for (let i = 0; i < 5; i++) {
      const hid = live.heroes && live.heroes[i];
      const hero = hid && App.Config.GENERALS[hid];
      const cx = cardStartX + i * (cardW + cardGap);
      if (hero) {
        const rar = hero.rarity || 'A';
        const rarColor = rar === 'SSS' ? '#f43f5e' : (rar === 'SS' ? '#f59e0b' : (rar === 'S' ? '#a855f7' : '#38bdf8'));
        ctx.save();
        UI.roundRect(ctx, cx, cardY, cardW, cardH, 9);
        const cg = ctx.createLinearGradient(cx, cardY, cx, cardY + cardH);
        cg.addColorStop(0, '#4a2512');
        cg.addColorStop(1, '#200f07');
        ctx.fillStyle = cg;
        ctx.fill();
        ctx.strokeStyle = i === 0 ? '#fde047' : rarColor;
        ctx.lineWidth = i === 0 ? 1.8 : 1.3;
        ctx.stroke();

        // 顶部阵位小标
        UI.roundRect(ctx, cx + 6, cardY + 6, cardW - 12, 18, 5);
        ctx.fillStyle = i === 0 ? 'rgba(217, 119, 6, 0.35)' : 'rgba(0, 0, 0, 0.35)';
        ctx.fill();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = i === 0 ? '#fef08a' : '#d6b685';
        ctx.font = 'bold 10px "PingFang SC", sans-serif';
        ctx.fillText(i === 0 ? '★ 主将' : `阵位 ${i + 1}`, cx + cardW / 2, cardY + 15.5);
        ctx.restore();

        const pSz = Math.min(cardW - 16, 80);
        const px = cx + Math.round((cardW - pSz) / 2);
        drawGeneralPortraitOrSeal(ctx, hid, px, cardY + 29, pSz, 0);

        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#fef08a';
        ctx.font = 'bold 12.5px "PingFang SC", sans-serif';
        ctx.fillText(hero.name, cx + cardW / 2, cardY + 125, cardW - 8);

        // 品阶标签
        UI.roundRect(ctx, cx + Math.round((cardW - 44) / 2), cardY + 140, 44, 18, 9);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
        ctx.fill();
        ctx.strokeStyle = rarColor;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = rarColor;
        ctx.font = 'bold 10px "PingFang SC", sans-serif';
        ctx.fillText(rar, cx + cardW / 2, cardY + 149.5);
        ctx.restore();
      } else {
        ctx.save();
        UI.roundRect(ctx, cx, cardY, cardW, cardH, 9);
        ctx.fillStyle = 'rgba(255, 235, 200, 0.05)';
        ctx.fill();
        ctx.setLineDash([4, 3]);
        ctx.strokeStyle = 'rgba(212, 163, 75, 0.35)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(254, 240, 138, 0.55)';
        ctx.font = 'bold 24px sans-serif';
        ctx.fillText('+', cx + cardW / 2, cardY + 68);
        ctx.fillStyle = '#cbb38a';
        ctx.font = 'bold 11px "PingFang SC", sans-serif';
        ctx.fillText(`空阵位 ${i + 1}`, cx + cardW / 2, cardY + 100);
        ctx.fillStyle = '#a89070';
        ctx.font = '9.5px "PingFang SC", sans-serif';
        ctx.fillText('点击去布阵', cx + cardW / 2, cardY + 120);
        ctx.restore();
        UI.addHit(cx, cardY, cardW, cardH, () => App.Main.goScene('roster'));
      }
    }

    // -------------------- 左栏下：快速匹配 & 段位排位 --------------------
    const modeY = lineY + lineH + 10;
    const modeH = totalH - rankH - lineH - 20; // 104px
    ctx.save();
    UI.roundRect(ctx, leftX, modeY, leftW, modeH, 12);
    ctx.fillStyle = 'rgba(34, 17, 10, 0.92)';
    ctx.fill();
    ctx.strokeStyle = '#c48d3b';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();

    if (live.outgoingInvite) {
      const inv = live.outgoingInvite;
      const dots = '.'.repeat(1 + (Math.floor((time || Date.now() / 1000) * 2.5) % 3));
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#5eead4';
      ctx.font = 'bold 15.5px "PingFang SC", serif';
      ctx.fillText(inv.accepted ? '好友已应战，正在进入战场' + dots : `正在等待【${inv.toName}】应战${dots}`,
        leftX + 18, modeY + 36, leftW - 180);
      ctx.fillStyle = '#fde68a';
      ctx.font = '12px "PingFang SC", sans-serif';
      ctx.fillText(`好友切磋不计排位分 · 剩余 ${inv.leftSec} 秒`, leftX + 18, modeY + 68, leftW - 180);
      ctx.restore();
      if (!inv.accepted) {
        UI.drawButton(ctx, leftX + leftW - 144, modeY + 32, 126, 40, '取消邀战', {
          r: 9, grad: ['#b91c1c', '#7f1d1d'], border: '#fef08a', fontSize: 13.5,
        }, () => {
          App.API.cancelDuelInvite(inv.id).then((r) => {
            if (r && r.msg) UI.showToast(r.msg, '#fbbf24');
          });
        });
      }
    } else if (live.queue) {
      const dots = '.'.repeat(1 + (Math.floor((time || Date.now() / 1000) * 2.5) % 3));
      const modeTitle = live.queue === 'quick' ? '快速匹配中' : `排位匹配中（±${live.range}分）`;
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#5eead4';
      ctx.font = 'bold 16.5px "PingFang SC", serif';
      ctx.fillText(modeTitle + dots, leftX + 18, modeY + 36, leftW - 180);
      ctx.fillStyle = '#fde68a';
      ctx.font = '12px "PingFang SC", sans-serif';
      ctx.fillText(`正在搜寻实时真人对手 · 已等待 ${live.seconds} 秒`, leftX + 18, modeY + 68, leftW - 180);
      ctx.restore();
      UI.drawButton(ctx, leftX + leftW - 144, modeY + 32, 126, 40, '取消匹配', {
        r: 9, grad: ['#b91c1c', '#7f1d1d'], border: '#fef08a', fontSize: 13.5,
      }, () => send('cancel'));
    } else {
      const mGap = 12;
      const mW = Math.floor((leftW - 24 - mGap) / 2);
      const mH = modeH - 18;
      const mY = modeY + 9;

      const drawWideMode = (mx, title, sub, btnText, theme, cb) => {
        ctx.save();
        UI.roundRect(ctx, mx, mY, mW, mH, 10);
        const mg = ctx.createLinearGradient(mx, mY, mx, mY + mH);
        mg.addColorStop(0, theme.bgTop);
        mg.addColorStop(1, theme.bgBot);
        ctx.fillStyle = mg;
        ctx.fill();
        ctx.strokeStyle = theme.border;
        ctx.lineWidth = 1.6;
        ctx.stroke();

        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#fef08a';
        ctx.font = 'bold 16px "PingFang SC", serif';
        ctx.fillText(title, mx + 14, mY + 28, mW - 118);

        ctx.fillStyle = theme.subCol;
        ctx.font = '10.5px "PingFang SC", sans-serif';
        ctx.fillText(sub, mx + 14, mY + 56, mW - 118);
        ctx.restore();

        UI.drawButton(ctx, mx + mW - 100, mY + Math.round((mH - 38) / 2), 88, 38, btnText, {
          r: 8, grad: theme.btnGrad, border: '#fef08a', fontSize: 13,
        }, cb);
      };

      drawWideMode(
        leftX + 12,
        '⚔ 快速匹配',
        '不限分差速开 · 实时计分',
        '开始匹配',
        { bgTop: '#16413e', bgBot: '#0d2624', border: '#5eead4', subCol: '#99f6e4', btnGrad: ['#0f766e', '#115e59'] },
        () => send('quick')
      );
      drawWideMode(
        leftX + 12 + mW + mGap,
        '🏆 段位排位',
        '同段冲星 · 问鼎天下无双',
        '立即排位',
        { bgTop: '#4c1e12', bgBot: '#290e08', border: '#f59e0b', subCol: '#fde68a', btnGrad: ['#c85a17', '#8c2d0b'] },
        () => send('ranked')
      );
    }

    // -------------------- 右栏上：对战历史记录 --------------------
    const histH = 168;
    ctx.save();
    UI.roundRect(ctx, rightX, topY, rightW, histH, 12);
    ctx.fillStyle = 'rgba(34, 17, 10, 0.92)';
    ctx.fill();
    ctx.strokeStyle = '#c48d3b';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 13.5px "PingFang SC", serif';
    ctx.fillText('📜 对战历史', rightX + 12, topY + 21);
    ctx.restore();

    if (duelHistory.length > 0) {
      UI.drawButton(ctx, rightX + rightW - 92, topY + 8, 82, 26, `全部(${duelHistory.length})`, {
        r: 7, grad: ['#5c3218', '#381c0c'], border: '#d4a34b', fontSize: 11,
      }, () => { historyModal = true; historyFilter = 'all'; historyScrollY = 0; refreshHistory(); });
    } else {
      UI.drawButton(ctx, rightX + rightW - 64, topY + 8, 54, 26, '刷新', {
        r: 7, grad: ['#3b2619', '#26170f'], border: '#855830', fontSize: 11,
      }, refreshHistory);
    }

    const hListY = topY + 39;
    if (!duelHistory.length) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#cbb38a';
      ctx.font = 'bold 12.5px "PingFang SC", sans-serif';
      ctx.fillText('暂无群雄逐鹿对战记录', rightX + rightW / 2, hListY + 46);
      ctx.fillStyle = '#9c8468';
      ctx.font = '10.5px "PingFang SC", sans-serif';
      ctx.fillText('点击左下角快速匹配或排位赛开启首战', rightX + rightW / 2, hListY + 72, rightW - 24);
      ctx.restore();
    } else {
      const hRowH = 36, hGap = 5;
      duelHistory.slice(0, 3).forEach((rec, idx) => {
        const ry = hListY + idx * (hRowH + hGap);
        const isWin = rec.result === 'win';
        const isDraw = rec.result === 'draw';
        const badgeBg = isWin ? '#15803d' : (isDraw ? '#a16207' : '#991b1b');
        const badgeTxt = isWin ? '胜' : (isDraw ? '平' : '负');
        const deltaStr = rec.delta === 0 ? (isDraw ? '0分' : '切磋') : `${rec.delta > 0 ? '+' : ''}${rec.delta}分`;
        const deltaCol = rec.delta > 0 ? '#4ade80' : (rec.delta < 0 ? '#fca5a5' : '#fde68a');

        ctx.save();
        UI.roundRect(ctx, rightX + 10, ry, rightW - 20, hRowH, 7);
        ctx.fillStyle = 'rgba(255, 240, 210, 0.06)';
        ctx.fill();
        ctx.strokeStyle = isWin ? 'rgba(74, 222, 128, 0.25)' : (isDraw ? 'rgba(250, 204, 21, 0.22)' : 'rgba(248, 113, 113, 0.25)');
        ctx.lineWidth = 1;
        ctx.stroke();

        // 胜/平/负角标
        UI.roundRect(ctx, rightX + 16, ry + 7, 24, 22, 5);
        ctx.fillStyle = badgeBg;
        ctx.fill();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 11.5px "PingFang SC", sans-serif';
        ctx.fillText(badgeTxt, rightX + 28, ry + 18.5);

        // 对手名号 + 时间
        ctx.textAlign = 'left';
        ctx.fillStyle = '#fef08a';
        ctx.font = 'bold 11.5px "PingFang SC", sans-serif';
        ctx.fillText(`vs ${rec.opponentName || '神秘主公'}`, rightX + 48, ry + 13, rightW - 128);
        ctx.fillStyle = '#a89070';
        ctx.font = '9.5px "PingFang SC", sans-serif';
        ctx.fillText(rec.time || '', rightX + 48, ry + 27, rightW - 128);

        // 积分变动
        ctx.textAlign = 'right';
        ctx.fillStyle = deltaCol;
        ctx.font = 'bold 12px "PingFang SC", sans-serif';
        ctx.fillText(deltaStr, rightX + rightW - 18, ry + 18.5);
        ctx.restore();
      });
    }

    // -------------------- 右栏下：好友约战面板（纯好友，无聊天） --------------------
    const frY = topY + histH + 10;
    const frH = totalH - histH - 10; // 294px
    ctx.save();
    UI.roundRect(ctx, rightX, frY, rightW, frH, 12);
    ctx.fillStyle = 'rgba(30, 16, 10, 0.93)';
    ctx.fill();
    ctx.strokeStyle = '#b4823c';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    const friendsList = (App.API && App.API.getFriends) ? App.API.getFriends() : [];
    const onlineCnt = friendsList.filter((f) => f.online).length;

    // 顶部精简标题栏（已移除申请 / 加好友 / 删除按钮，仅保留好友约战）
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 13.5px "PingFang SC", serif';
    ctx.fillText(`⚔ 好友约战（${onlineCnt}/${friendsList.length} 在线）`, rightX + 12, frY + 22);
    ctx.fillStyle = 'rgba(212, 163, 75, 0.25)';
    ctx.fillRect(rightX + 10, frY + 38, rightW - 20, 1);
    ctx.restore();

    // 列表内容区（每页 4 条）
    const listY = frY + 46;
    const rowH = 50;
    const rowGap = 6;
    const PAGE_SIZE = 4;
    const curArr = friendsList;
    const totalPages = Math.max(1, Math.ceil(curArr.length / PAGE_SIZE));
    if (friendPage >= totalPages) friendPage = totalPages - 1;
    const slice = curArr.slice(friendPage * PAGE_SIZE, friendPage * PAGE_SIZE + PAGE_SIZE);

    if (slice.length === 0) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#cbb38a';
      ctx.font = 'bold 13px "PingFang SC", sans-serif';
      ctx.fillText('暂无好友', rightX + rightW / 2, listY + 86);
      ctx.fillStyle = '#9c8468';
      ctx.font = '11px "PingFang SC", sans-serif';
      ctx.fillText(
        '可在地图首页【好友】中添加好友后在此直接约战切磋',
        rightX + rightW / 2, listY + 114, rightW - 24
      );
      ctx.restore();
    } else {
      slice.forEach((f, idx) => {
        const ry = listY + idx * (rowH + rowGap);
        ctx.save();
        UI.roundRect(ctx, rightX + 10, ry, rightW - 20, rowH, 8);
        ctx.fillStyle = 'rgba(255, 240, 210, 0.07)';
        ctx.fill();
        ctx.strokeStyle = f.online ? 'rgba(94, 234, 212, 0.35)' : 'rgba(212, 163, 75, 0.22)';
        ctx.lineWidth = 1;
        ctx.stroke();

        // 在线状态圆点
        ctx.beginPath();
        ctx.arc(rightX + 24, ry + 18, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = f.online ? '#4ade80' : '#78716c';
        ctx.fill();

        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#fef08a';
        ctx.font = 'bold 12.5px "PingFang SC", sans-serif';
        ctx.fillText(f.nickname || '主公', rightX + 35, ry + 18, rightW - 146);

        ctx.fillStyle = '#cbb38a';
        ctx.font = '10.5px "PingFang SC", sans-serif';
        ctx.fillText(`${f.duelLabel || '校尉III·1星'} · Lv.${f.lordLevel || 1}`, rightX + 20, ry + 36, rightW - 134);
        ctx.restore();

        const canInvite = f.online && !f.inBattle && !live.queue && !live.outgoingInvite;
        const btnLabel = f.inBattle ? '激战中' : (f.online ? '⚔ 邀战' : '离线');
        UI.drawButton(ctx, rightX + rightW - 96, ry + 9, 80, 32, btnLabel, {
          r: 7,
          grad: canInvite ? ['#c85a17', '#8c2d0b'] : ['#44403c', '#292524'],
          border: canInvite ? '#fef08a' : '#78716c',
          fontSize: 12,
          disabled: !canInvite,
        }, () => {
          if (!canInvite) return;
          App.API.inviteFriendDuel(f.playerId).then((r) => {
            if (!r || !r.ok) UI.showToast((r && r.msg) || '邀战失败', '#f87171');
            else UI.showToast(r.msg || '已发出战书！', '#4ade80');
          });
        });
      });
    }

    // 底部页码/提示栏
    const footY = frY + frH - 26;
    if (totalPages > 1) {
      UI.drawButton(ctx, rightX + 12, footY - 2, 54, 22, '上一页', {
        r: 6, grad: ['#4b2e19', '#2b180c'], border: '#b4823c', fontSize: 10, disabled: friendPage <= 0,
      }, () => { if (friendPage > 0) friendPage--; });
      label(ctx, `${friendPage + 1} / ${totalPages}`, rightX + rightW / 2, footY + 9, 11, '#fde68a', 80);
      UI.drawButton(ctx, rightX + rightW - 66, footY - 2, 54, 22, '下一页', {
        r: 6, grad: ['#4b2e19', '#2b180c'], border: '#b4823c', fontSize: 10, disabled: friendPage >= totalPages - 1,
      }, () => { if (friendPage < totalPages - 1) friendPage++; });
    } else {
      const myPid = App.State && App.State.getProfile ? (App.State.getProfile().playerId || '') : '';
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#a89070';
      ctx.font = '10.5px "PingFang SC", sans-serif';
      ctx.fillText(myPid ? `我的主公 ID：${myPid} · 好友仅支持约战切磋` : '好友仅支持约战切磋（不支持聊天）', rightX + rightW / 2, footY + 9, rightW - 20);
      ctx.restore();
    }

    // 搜索加好友弹窗
    if (friendSearch) {
      const m = drawModalFrame(ctx, `搜索主公：${friendSearch.keyword}`);
      const list = friendSearch.list || [];
      if (!list.length) {
        label(ctx, '未找到匹配的玩家，请核对主公 ID 或名称', m.cx, m.my + 118, 14, '#5c2c16', m.mw - 40);
      } else {
        list.slice(0, 4).forEach((u, idx) => {
          const uy = m.my + 56 + idx * 42;
          ctx.save();
          UI.roundRect(ctx, m.mx + 18, uy, m.mw - 36, 36, 7);
          ctx.fillStyle = 'rgba(120, 74, 33, 0.14)';
          ctx.fill();
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#451a03';
          ctx.font = 'bold 12.5px "PingFang SC", sans-serif';
          ctx.fillText(`${u.nickname}（ID:${u.playerId}）`, m.mx + 28, uy + 13, m.mw - 160);
          ctx.fillStyle = '#92400e';
          ctx.font = '10.5px "PingFang SC", sans-serif';
          ctx.fillText(`${u.duelLabel || '校尉III·1星'} · Lv.${u.lordLevel || 1}`, m.mx + 28, uy + 27, m.mw - 160);
          ctx.restore();

          const disabled = u.relation !== 'none';
          const text = u.relation === 'friend' ? '已是好友' : (u.relation === 'pending' ? '已申请' : '+ 加好友');
          UI.drawButton(ctx, m.mx + m.mw - 102, uy + 5, 76, 26, text, {
            r: 7,
            grad: disabled ? ['#78716c', '#57534e'] : ['#0f766e', '#115e59'],
            border: disabled ? '#d6d3d1' : '#99f6e4',
            fontSize: 11,
            disabled,
          }, () => {
            if (disabled) return;
            App.API.sendFriendRequest(u.playerId).then((r) => {
              UI.showToast((r && r.msg) || '申请失败', r && r.ok ? '#4ade80' : '#f87171');
              if (r && r.ok) u.relation = 'pending';
            });
          });
        });
      }
      UI.drawButton(ctx, m.cx - 150, m.my + 228, 136, 34, '重新搜索', {
        r: 8, grad: ['#b45309', '#78350f'], border: '#fef08a', fontSize: 12.5,
      }, openFriendSearch);
      UI.drawButton(ctx, m.cx + 14, m.my + 228, 136, 34, '关闭', {
        r: 8, grad: ['#574c43', '#3b322b'], border: '#d6be92', fontSize: 12.5,
      }, () => { friendSearch = null; });
    }

    // 确认移除好友弹窗
    if (confirmRemoveFriend) {
      const target = confirmRemoveFriend;
      const m = drawModalFrame(ctx, '移除好友');
      label(ctx, `确定将【${target.nickname}】从好友列表移除吗？`, m.cx, m.my + 112, 15, '#5c2c16', m.mw - 40);
      UI.drawButton(ctx, m.cx - 150, m.my + 186, 136, 36, '取消', {
        r: 8, grad: ['#574c43', '#3b322b'], border: '#d6be92', fontSize: 13,
      }, () => { confirmRemoveFriend = null; });
      UI.drawButton(ctx, m.cx + 14, m.my + 186, 136, 36, '确认移除', {
        r: 8, grad: ['#b91c1c', '#7f1d1d'], border: '#fef08a', fontSize: 13,
      }, () => {
        confirmRemoveFriend = null;
        App.API.removeFriend(target.playerId).then((r) => {
          UI.showToast((r && r.msg) || '移除失败', r && r.ok ? '#4ade80' : '#f87171');
        });
      });
    }
  }

  // ==================== 1B. 独立全屏【对战历史战报】页面 ====================
  function drawHistoryPage(ctx, safe, rk) {
    const PX = safe.panelLeft;
    const PR = safe.panelRight;
    const PW = PR - PX;
    const topY = 58;
    const panelH = 474;

    // 顶部战报导航横幅（带返回群雄逐鹿按钮）
    UI.drawPanel(ctx, PX, topY, PW, 52, { r: 12, bg: 'rgba(46, 22, 11, 0.95)', border: '#d4a34b', lineWidth: 1.8 });
    UI.drawButton(ctx, PX + 12, topY + 9, 138, 34, '‹ 返回群雄逐鹿', {
      r: 8, grad: ['#7c3f18', '#4a230b'], border: '#fef08a', fontSize: 12.5,
    }, () => { historyModal = false; });

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 17px "PingFang SC", serif';
    ctx.fillText(`群雄逐鹿 · 对战历史战报（共 ${duelHistory.length} 场）`, PX + PW / 2, topY + 26);
    ctx.restore();

    UI.drawButton(ctx, PR - 104, topY + 9, 92, 34, '刷新战报', {
      r: 8, grad: ['#0f766e', '#115e59'], border: '#99f6e4', fontSize: 12.5,
    }, () => {
      refreshHistory();
      UI.showToast('战报已刷新', '#fde68a');
    });

    const bodyY = topY + 62;
    const bodyH = panelH - 62;
    const sideW = 244;
    const listX = PX + sideW + 12;
    const listW = PR - listX;

    // 左侧：赛季战绩总览 + 大号筛选按钮
    UI.drawPanel(ctx, PX, bodyY, sideW, bodyH, { r: 12, bg: 'rgba(34, 17, 10, 0.94)', border: '#b4823c', lineWidth: 1.6 });
    drawTierCrest(ctx, PX + sideW / 2, bodyY + 46, 35, rk);

    const totalGames = rk.wins + rk.draws + rk.losses;
    const winRate = totalGames > 0 ? Math.round((rk.wins / totalGames) * 100) : 0;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 16.5px "PingFang SC", serif';
    ctx.fillText(rk.label, PX + sideW / 2, bodyY + 96, sideW - 20);
    ctx.fillStyle = '#d6b685';
    ctx.font = '11.5px "PingFang SC", sans-serif';
    ctx.fillText(`战绩积分 ${rk.rating} 分`, PX + sideW / 2, bodyY + 118);

    UI.roundRect(ctx, PX + 14, bodyY + 132, sideW - 28, 56, 9);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(212, 163, 75, 0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 14px "PingFang SC", sans-serif';
    ctx.fillText(`${rk.wins}胜  ${rk.draws}平  ${rk.losses}负`, PX + sideW / 2, bodyY + 151);
    ctx.fillStyle = '#5eead4';
    ctx.font = 'bold 12px "PingFang SC", sans-serif';
    ctx.fillText(`总胜率 ${winRate}%`, PX + sideW / 2, bodyY + 174);
    ctx.restore();

    const filters = [
      { id: 'all', label: '全部战报' },
      { id: 'win', label: '胜利场次' },
      { id: 'loss', label: '惜败场次' },
      { id: 'friendly', label: '好友切磋' },
    ];
    filters.forEach((ft, idx) => {
      const on = historyFilter === ft.id;
      const fy = bodyY + 200 + idx * 51;
      UI.drawButton(ctx, PX + 12, fy, sideW - 24, 44, ft.label, {
        r: 9,
        grad: on ? ['#c86d19', '#85420e'] : ['#26140c', '#1a0d07'],
        border: on ? '#fef08a' : 'rgba(212, 163, 75, 0.42)',
        color: on ? '#fffbeb' : '#e7d5b8',
        fontSize: 15,
      }, () => { historyFilter = ft.id; historyScrollY = 0; });
    });

    // 右侧：全高上下滚动战报列表
    UI.drawPanel(ctx, listX, bodyY, listW, bodyH, { r: 12, bg: 'rgba(30, 15, 9, 0.94)', border: '#c48d3b', lineWidth: 1.6 });

    const filtered = duelHistory.filter((rec) => {
      if (historyFilter === 'win') return rec.result === 'win';
      if (historyFilter === 'loss') return rec.result === 'loss' || rec.result === 'lose';
      if (historyFilter === 'friendly') return rec.delta === 0 && rec.result !== 'draw';
      return true;
    });

    if (!filtered.length) {
      historyMaxScrollY = 0;
      historyScrollY = 0;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#cbb38a';
      ctx.font = 'bold 15px "PingFang SC", sans-serif';
      ctx.fillText('当前筛选下暂无对战记录', listX + listW / 2, bodyY + bodyH / 2 - 10);
      ctx.fillStyle = '#9c8468';
      ctx.font = '12px "PingFang SC", sans-serif';
      ctx.fillText('返回大厅参与快速匹配、排位赛或好友切磋即可生成战报', listX + listW / 2, bodyY + bodyH / 2 + 22);
      ctx.restore();
      return;
    }

    const clipX = listX + 10;
    const clipY = bodyY + 10;
    const clipW = listW - 26;
    const clipH = bodyH - 20;
    const rowH = 68;
    const rowGap = 10;
    const rowStep = rowH + rowGap;
    const totalH = filtered.length * rowStep - rowGap + 4;
    historyMaxScrollY = Math.max(0, totalH - clipH);
    historyScrollY = Math.max(0, Math.min(historyMaxScrollY, historyScrollY));

    ctx.save();
    ctx.beginPath();
    ctx.rect(clipX, clipY, clipW, clipH);
    ctx.clip();

    filtered.forEach((rec, idx) => {
      const ry = Math.round(clipY + idx * rowStep - historyScrollY);
      if (ry + rowH < clipY || ry > clipY + clipH) return;

      const isWin = rec.result === 'win';
      const isDraw = rec.result === 'draw';
      const isFriendly = rec.delta === 0 && !isDraw;
      const badgeBg = isWin ? '#15803d' : (isDraw ? '#a16207' : '#991b1b');
      const badgeBorder = isWin ? '#4ade80' : (isDraw ? '#fde047' : '#f87171');
      const badgeTxt = isWin ? '胜' : (isDraw ? '平' : '负');
      const modeTag = isFriendly ? '好友切磋' : (isDraw ? '平局收场' : '排位 / 匹配');
      const deltaStr = isFriendly ? '切磋不计分' : (isDraw ? '0 分' : `${rec.delta > 0 ? '+' : ''}${rec.delta} 分`);
      const deltaCol = rec.delta > 0 ? '#4ade80' : (rec.delta < 0 ? '#fca5a5' : '#fde68a');

      ctx.save();
      UI.roundRect(ctx, clipX, ry, clipW, rowH, 10);
      const cg = ctx.createLinearGradient(clipX, ry, clipX + clipW, ry);
      cg.addColorStop(0, isWin ? 'rgba(20, 83, 45, 0.34)' : (isDraw ? 'rgba(120, 53, 15, 0.28)' : 'rgba(127, 29, 29, 0.32)'));
      cg.addColorStop(1, 'rgba(255, 240, 210, 0.06)');
      ctx.fillStyle = cg;
      ctx.fill();
      ctx.strokeStyle = isWin ? 'rgba(74, 222, 128, 0.42)' : (isDraw ? 'rgba(250, 204, 21, 0.35)' : 'rgba(248, 113, 113, 0.40)');
      ctx.lineWidth = 1.3;
      ctx.stroke();

      // 左侧胜负印章
      UI.roundRect(ctx, clipX + 12, ry + 12, 44, 44, 9);
      ctx.fillStyle = badgeBg;
      ctx.fill();
      ctx.strokeStyle = badgeBorder;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fffbeb';
      ctx.font = 'bold 18px "PingFang SC", serif';
      ctx.fillText(badgeTxt, clipX + 34, ry + 34.5);

      // 中间：对手名 + 模式标签 + 时间
      ctx.textAlign = 'left';
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 15px "PingFang SC", sans-serif';
      const oppStr = `vs ${rec.opponentName || '神秘主公'}`;
      ctx.fillText(oppStr, clipX + 68, ry + 23, clipW - 240);

      UI.roundRect(ctx, clipX + 68, ry + 40, 86, 20, 6);
      ctx.fillStyle = isFriendly ? 'rgba(15, 118, 110, 0.55)' : 'rgba(146, 64, 14, 0.55)';
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.fillStyle = isFriendly ? '#99f6e4' : '#fde68a';
      ctx.font = 'bold 10px "PingFang SC", sans-serif';
      ctx.fillText(modeTag, clipX + 111, ry + 50.5);

      ctx.textAlign = 'left';
      ctx.fillStyle = '#cbb38a';
      ctx.font = '11px "PingFang SC", sans-serif';
      ctx.fillText(rec.time || '', clipX + 164, ry + 50.5, clipW - 310);

      // 右侧积分变动
      ctx.textAlign = 'right';
      ctx.fillStyle = deltaCol;
      ctx.font = 'bold 16px "PingFang SC", sans-serif';
      ctx.fillText(deltaStr, clipX + clipW - 18, ry + 34.5);
      ctx.restore();
    });
    ctx.restore();

    if (historyMaxScrollY > 0) {
      const sbX = listX + listW - 10;
      const thumbH = Math.max(32, Math.round((clipH / totalH) * clipH));
      const thumbY = clipY + Math.round((historyScrollY / historyMaxScrollY) * (clipH - thumbH));
      ctx.save();
      UI.roundRect(ctx, sbX, clipY, 5, clipH, 2.5);
      ctx.fillStyle = 'rgba(212, 163, 75, 0.20)';
      ctx.fill();
      UI.roundRect(ctx, sbX, thumbY, 5, thumbH, 2.5);
      ctx.fillStyle = '#d97706';
      ctx.fill();
      ctx.restore();
    }
  }

  // ==================== 2. 局内世界数据转换 ====================
  function world(b) {
    const t = Math.min(1, (Date.now() - updated) / 100);
    const time = (b.tick + t) / 10;
    const state = {
      mode: 'duel', battleBgKey: 'bg_battle_jiangnan', woodTick: 15, foodTick: 15,
      centerNode: { x: 900, y: 183, owner: b.owner === live.side ? 'player' : 'neutral' },
      units: [], towers: [], dustParticles: [], dyingUnits: [], floatTexts: [], aoeZones: [],
      skillEffects: [], projectiles: [], sparks: [], animTime: time,
    };
    const byId = new Map();
    let left = 270, right = 1530;
    for (const raw of b.units) {
      const old = previous.get(raw.uid) || raw;
      const mine = raw.side === live.side;
      const x = old.x + (raw.x - old.x) * t;
      const prefix = mine ? '我方' : '敌军';
      const age = raw.strike ? b.tick - raw.strike + t : 100;
      const u = {
        ...raw, alive: raw.hp > 0, side: mine ? 'player' : 'enemy',
        x: live.side ? WORLD_W - x : x, y: old.y + (raw.y - old.y) * t,
        facing: live.side ? -raw.facing : raw.facing, runPhase: time * 11 + raw.uid,
        atkProg: age < 6 ? age / 6 : 0, castAnim: raw.cast ? Math.max(0, .85 - time + raw.cast / 10) : 0,
        castX: raw.castX != null ? (live.side ? WORLD_W - raw.castX : raw.castX) : null,
        castY: raw.castY != null ? raw.castY : null,
        castFacing: raw.castFacing ? (live.side ? -raw.castFacing : raw.castFacing) : 0,
        flash: old.hp > raw.hp ? 1 - t : 0, atkStyle: 'cleave',
      };
      if (raw.kind === 'tower') {
        u.name = prefix + (raw.slot ? '下箭垒' : '上箭垒');
        state.towers.push(u);
      } else {
        if (raw.kind === 'base') {
          u.kind = 'prop';
          u.isBase = u.isMainBase = true;
          u.name = prefix + '主营';
        } else {
          if (u.alive) {
            if (mine) left = Math.max(left, u.x);
            else right = Math.min(right, u.x);
          }
          if (u.kind === 'general') {
            u.id = live.heroes[raw.side][u.slot];
            u.cfg = App.Config.GENERALS[u.id] || {};
            u.name = u.cfg.name || '援将';
            const profile = u.id && App.Config.resolveGeneralCombatProfile && App.Config.resolveGeneralCombatProfile(u.id);
            u.spriteKey = profile ? profile.spriteKey : (u.id ? 'battle_gen_' + u.id : 'unit_gen_silver');
            u.isMounted = true;
            u.battleSpec = u.cfg.battleSpec;
            if (profile) u.atkStyle = profile.atkStyle || u.atkStyle;
          } else if (u.kind === 'beast') {
            u.id = (live.beasts && live.beasts[raw.side]) || 'baihu';
            u.beastCfg = (App.Config.BEASTS && App.Config.BEASTS[u.id]) || {};
            u.name = u.beastCfg.name || '守护神兽';
          } else {
            const card = b.cards[u.slot];
            u.id = card.id;
            u.name = card.name;
            u.isRam = u.id === 'ram';
            u.isCatapult = u.id === 'catapult';
            u.spriteKey = 'unit_' + (u.id === 'pike' ? 'pikeman' : u.id);
            u.atkStyle = u.id === 'archer' ? 'bow' : 'thrust';
          }
        }
        state.units.push(u);
      }
      byId.set(u.uid, u);
      if (u.alive && old.hp > u.hp) {
        state.floatTexts.push({
          x: u.x, y: u.y - 84 - 24 * t,
          text: '-' + (old.hp - u.hp), color: mine ? '#ff968d' : '#ffed9b', life: 1 - t,
        });
      }
    }
    for (const u of byId.values()) {
      if ((u.kind === 'general' || u.kind === 'beast') && u.cast > 0) {
        const age = (b.tick - u.cast + t) / 10;
        const cfg = u.kind === 'beast' ? (u.beastCfg || {}) : (u.cfg || {});
        const full = u.kind === 'beast' || !!(cfg.isFullscreenSkill || /【全屏/.test(cfg.skillDesc || ''));
        const dur = u.id === 'lvbu' ? 1.42 : (full ? 1.32 : 1.18);
        if (age >= 0 && age < dur) {
          const key = u.uid + ':' + u.cast;
          let fx = skillFxs.get(key);
          if (!fx) {
            fx = {
              generalId: u.id, casterName: u.name, skillName: cfg.skillName || (u.kind === 'beast' ? '圣兽神威' : '无双绝技'),
              skillRole: cfg.skillRole || '',
              skillMechanicKind: (cfg.skillMechanic && cfg.skillMechanic.kind) || '',
              isFullscreen: full, element: cfg.skillElement || (u.kind === 'beast' ? 'dragon' : 'thunder'),
              vfxSpec: cfg.vfxSpec || null, maxLife: dur,
            };
            skillFxs.set(key, fx);
          }
          fx.life = Math.max(0.001, dur - age);
          fx.x = u.castX != null ? u.castX : u.x;
          fx.y = u.castY != null ? u.castY : u.y;
          fx.casterX = u.x;
          fx.casterY = u.y;
          fx.facing = u.castFacing || u.facing || (u.side === 'player' ? 1 : -1);
          state.skillEffects.push(fx);
          state.shakeTimer = Math.max(state.shakeTimer || 0, Math.max(0, .3 * (1 - age / dur)));
        }
      }
      const v = byId.get(u.aim);
      if (!v || !u.alive) continue;
      if (u.castAnim > 0) {
        state.aoeZones.push({
          x: u.castX != null ? u.castX : v.x, y: u.castY != null ? u.castY : v.y,
          radius: 124, timer: u.castAnim, maxTimer: .85,
          label: u.name + ' · 无双', color: '#ffcd38', fill: 'rgba(247,145,34,0.28)',
        });
      }
      if (!u.strike || !(u.kind === 'tower' || u.id === 'archer' || u.isCatapult || (u.kind === 'general' && u.slot === 4))) continue;
      const p = (b.tick - u.strike + t) / 4;
      if (p >= 1) continue;
      const y = u.y - (u.kind === 'tower' ? 85 : 48);
      const dx = v.x - u.x, dy = v.y - 35 - y;
      state.projectiles.push({
        ballistic: true, kind: u.kind === 'tower' ? 'tower_arrow' : 'arrow',
        side: u.side, cx: u.x + dx * p, cy: y + dy * p - 88 * p * (1 - p),
        ang: Math.atan2(dy - 88 + 176 * p, dx),
      });
    }
    let track = state.units.filter((u) => u.alive && u.side === 'player' && u.kind === 'general');
    if (!track.length) track = state.units.filter((u) => u.alive && u.side === 'player' && !u.isProp);
    const goal = focus === null
      ? (track.length
        ? clampCamera(Math.max(...track.map((u) => u.x)) - 300)
        : clampCamera((left + right) / 2 - 480))
      : clampCamera(focus);
    camera += (goal - camera) * (focus === null ? 0.12 : 0.35);
    state.cameraX = Math.round(camera);
    return state;
  }

  function drawModalFrame(ctx, title) {
    const W = App.Platform.LOGICAL_W;
    const vp = App.Platform.getViewport();
    UI.addHit(vp.left, vp.top, vp.width, vp.height, () => { menu = ''; });
    App.Platform.fillScreen(ctx, 'rgba(8, 4, 2, 0.72)');
    const mw = 480, mh = 258;
    const mx = Math.round((W - mw) / 2), my = 140;
    UI.drawPanel(ctx, mx, my, mw, mh, { r: 14, bg: '#f4e6c4', border: '#b45309', lineWidth: 2.4 });
    UI.drawWoodHeader(ctx, mx + 12, my + 10, mw - 24, 38);
    label(ctx, title, mx + mw / 2, my + 29, 16, gold, mw - 40);
    return { mx, my, mw, mh, cx: mx + mw / 2 };
  }

  // ==================== 3. 局内对战（与主线关卡 battleScene 统一的全宽自适应 HUD） ====================
  function fight(ctx) {
    const W = App.Platform.LOGICAL_W;
    const H = App.Platform.LOGICAL_H;
    const safe = App.Platform.getSafeBounds
      ? App.Platform.getSafeBounds()
      : { left: 10, right: W - 10, topBarRight: W - 10, centerX: W / 2 };
    const dvp = App.Platform.getViewport ? App.Platform.getViewport() : { left: 0, top: 0, right: W, bottom: H, width: W, height: H };
    const edgeL = Math.round(dvp.left + 12);
    const edgeR = Math.round(dvp.right - 12);
    const hudL = edgeL;
    const hudR = edgeR;
    const hudW = Math.max(920, hudR - hudL);

    const b = live.battle, me = b.armies[live.side], foe = b.armies[1 - live.side];
    const field = world(b);
    App.Scenes.battle.drawWorld(ctx, field, field.animTime, false);

    // 1. 顶部栏（左贴安全圆角，右避微信胶囊，中间自适应居中）
    UI.drawWoodHeader(ctx, edgeL, 6, 228, 40);
    UI.drawResCapsule(ctx, 'res_wood', edgeL + 7, 14, 100, 23, '木材 ' + me.wood, {
      color: '#fde68a', border: 'rgba(251, 191, 36, 0.55)', glow: 'rgba(217, 119, 6, 0.42)', fontSize: 11.5,
    });
    UI.drawResCapsule(ctx, 'res_stamina', edgeL + 113, 14, 102, 23, '粮草 ' + me.food, {
      color: '#bbf7d0', border: 'rgba(74, 222, 128, 0.55)', glow: 'rgba(34, 197, 94, 0.40)', fontSize: 11.5,
    });

    const rightSafeR = safe.menuSafeRight != null ? safe.menuSafeRight : safe.topBarRight;
    const btnSurrW = 66, btnCamW = 84, btnEmoteW = 80, topBtnGap = 6;
    const btnSurrX = rightSafeR - btnSurrW;
    const btnCamX = btnSurrX - topBtnGap - btnCamW;
    const btnEmoteX = btnCamX - topBtnGap - btnEmoteW;

    UI.drawButton(ctx, btnEmoteX, 9, btnEmoteW, 32, '阵前喊话', {
      r: 8, grad: ['#b45309', '#78350f'], border: '#fef08a', fontSize: 11, disabled: !!me.emote,
    }, () => { if (!me.emote) menu = 'emote'; });
    UI.drawButton(ctx, btnCamX, 9, btnCamW, 32, focus === null ? '查看敌营' : '跟随前线', {
      r: 8, grad: ['#0f766e', '#115e59'], border: '#99f6e4', fontSize: 11,
    }, () => {
      if (focus === null) focus = clampCamera(WORLD_W - W);
      else focus = null;
    });
    UI.drawButton(ctx, btnSurrX, 9, btnSurrW, 32, '认输', {
      r: 8, grad: ['#dc2626', '#991b1b'], border: '#fca5a5', fontSize: 11.5,
    }, () => { menu = 'quit'; });

    const leftBarRight = edgeL + 228;
    const hdrMaxW = Math.max(200, btnEmoteX - 10 - (leftBarRight + 10));
    const hdrW = Math.min(286, hdrMaxW);
    const hdrX = Math.round(leftBarRight + 10 + (btnEmoteX - 10 - (leftBarRight + 10) - hdrW) / 2);
    const hdrCX = hdrX + hdrW / 2;

    UI.drawWoodHeader(ctx, hdrX, 6, hdrW, 38);
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 13.5px "PingFang SC", serif';
    ctx.fillText((b.ranked ? '排位赛' : '真人匹配') + ' · ' + live.names[1 - live.side], hdrX + 14, 25.5, hdrW - 76);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#5eead4';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText(b.tick < 0 ? '准备' : Math.ceil((1800 - b.tick) / 10) + 's', hdrX + hdrW - 14, 25.5);
    ctx.restore();

    // 双方主营血量条
    const hpBarW = Math.min(264, hdrW);
    UI.drawPanel(ctx, Math.round(hdrCX - hpBarW / 2), 48, hpBarW, 21, { bg: 'rgba(42, 22, 10, 0.88)', border: '#d4a34b', r: 10 });
    label(ctx, '我方主营 ' + me.hp + '    |    敌军主营 ' + foe.hp, hdrCX, 58.5, 11, '#fff2cf', hpBarW - 16);

    // 阵前喊话气泡
    [me, foe].forEach((a, i) => {
      if (!a.emote) return;
      const ex = i ? (edgeR - 104) : (edgeL + 104);
      UI.drawPanel(ctx, ex - 98, 54, 196, 28, { bg: 'rgba(28, 16, 8, 0.90)', border: '#fde047', r: 8 });
      label(ctx, (i ? '敌将' : '我方') + ' · ' + a.emote, ex, 68, 13, i ? red : teal, 184);
    });
    if (b.tick < 0) label(ctx, Math.ceil(-b.tick / 10), W / 2, 250, 56, '#ffef91');

    // 2. 预计算底部三分区横坐标（与 battleScene.js 保持一致：武将卡贴左 / 兵营居中 / 小地图贴右）
    const pGens = field.units.filter((u) => u.kind === 'general' && u.side === 'player').sort((a, c) => a.slot - c.slot);
    const slotTotal = 5;
    const isWideHud = hudW >= 1020;
    const genSlotW = isWideHud ? 74 : 68;
    const genSlotGap = isWideHud ? 7 : 6;
    const genSlotStep = genSlotW + genSlotGap;
    const genStartX = hudL;
    const genEndX = genStartX + (slotTotal - 1) * genSlotStep + genSlotW;
    const hudSectionGap = isWideHud ? 10 : 8;
    const mmW = Math.min(240, Math.max(194, Math.round(hudW * 0.21)));
    const mmX = hudR - mmW;
    const panelX = genEndX + hudSectionGap;
    const panelW = Math.max(340, mmX - hudSectionGap - panelX);

    // 3. 底部上方同一行：指令按钮 + 自动大招 + 右侧中军矿状态
    const orderY = 380;
    const orderBtnW = 76, orderGap = 6;
    ['武将待命', '武将进攻', '武将撤退'].forEach((title, i) => {
      const act = me.order === i;
      UI.drawButton(ctx, hudL + i * (orderBtnW + orderGap), orderY, orderBtnW, 30, title, {
        r: 7,
        grad: act ? ['#d97706', '#92400e'] : ['#44403c', '#292524'],
        border: act ? '#fef08a' : '#78716c',
        fontSize: 10.5,
      }, () => send('order', i));
    });

    const autoBtnX = hudL + 3 * (orderBtnW + orderGap);
    UI.drawButton(ctx, autoBtnX, orderY, 88, 30, me.autoSkill ? '⚡自动大招:开' : '⚡自动大招:关', {
      r: 7,
      grad: me.autoSkill ? ['#15803d', '#14532d'] : ['#44403c', '#292524'],
      border: me.autoSkill ? '#86efac' : '#94a3b8',
      fontSize: 9.8,
    }, () => send('autoSkill'));

    // 兵营正上方：我方守护神兽实时状态栏（满怒可点放神威大招）
    const playerBeast = field.units.find((u) => u.kind === 'beast' && u.side === 'player');
    if (playerBeast) {
      const bCfg = playerBeast.beastCfg || {};
      const bw = 186, bh = 36;
      const bx = Math.max(autoBtnX + 96, Math.min(hudR - 194 - bw, Math.round(panelX + (panelW - bw) / 2)));
      const by = 376;
      const bReady = playerBeast.alive && playerBeast.rage >= 100;
      UI.drawPanel(ctx, bx, by, bw, bh, {
        r: 9,
        bg: !playerBeast.alive ? 'rgba(30, 27, 26, 0.85)' : (bReady ? 'rgba(120, 53, 15, 0.94)' : 'rgba(18, 28, 42, 0.90)'),
        border: !playerBeast.alive ? '#64748b' : (bReady ? '#fde047' : (bCfg.glow || '#38bdf8')),
        lineWidth: bReady ? 2.2 : 1.5,
      });
      ctx.save();
      if (!playerBeast.alive) ctx.globalAlpha = 0.45;
      App.Portraits.drawBeastPortrait(ctx, playerBeast.id, bx + 5, by + 4, 28, { radius: 6, border: bCfg.glow || '#38bdf8', lineWidth: 1.2 });
      ctx.restore();

      ctx.save();
      ctx.textAlign = 'left';
      ctx.fillStyle = bReady ? '#fef08a' : (bCfg.glow || '#bae6fd');
      ctx.font = 'bold 10px "PingFang SC", sans-serif';
      ctx.fillText(playerBeast.name, bx + 36, by + 15, 68);

      ctx.textAlign = 'right';
      ctx.fillStyle = !playerBeast.alive ? '#fca5a5' : (bReady ? '#fde047' : '#e2e8f0');
      ctx.font = 'bold 9px "PingFang SC", sans-serif';
      ctx.fillText(!playerBeast.alive ? '已退场' : (bReady ? '✦满怒降临!' : `怒${Math.floor(playerBeast.rage || 0)}%`), bx + bw - 6, by + 15);
      ctx.restore();

      UI.drawBar(ctx, bx + 36, by + 21, 70, 5, playerBeast.alive ? (playerBeast.hp / Math.max(1, playerBeast.maxHp)) : 0, '#22c55e', 'rgba(0,0,0,0.65)');
      UI.drawBar(ctx, bx + 110, by + 21, bw - 117, 5, playerBeast.alive ? Math.min(1, (playerBeast.rage || 0) / 100) : 0, bReady ? '#fef08a' : '#38bdf8', 'rgba(0,0,0,0.65)');
      if (playerBeast.alive) {
        UI.addHit(bx, by, bw, bh, () => send('beastSkill', 0));
      }
    }

    const mineW = 186;
    const mineOwned = b.owner === live.side;
    UI.drawButton(ctx, hudR - mineW, orderY, mineW, 30,
      b.owner < 0 ? '中军矿 · 争夺中（点查看）' : (mineOwned ? '★ 已占中军矿 +12 木粮' : '敌军占领中军矿（点查看）'), {
        r: 7,
        grad: mineOwned ? ['#15803d', '#14532d'] : (b.owner >= 0 ? ['#991b1b', '#5c1414'] : ['#44403c', '#292524']),
        border: mineOwned ? '#86efac' : '#d4a34b',
        fontSize: 10,
      }, () => { focus = clampCamera(900 - W / 2); });

    // 4. 底部总控台（全宽无留白）
    UI.drawPanel(ctx, dvp.left - 2, 418, dvp.width + 4, Math.max(122, dvp.bottom - 418 + 2), {
      r: 0, bg: '#e8d4a6', border: '#6b3417', lineWidth: 3,
    });

    // 4A. 左侧 5 名武将卡（贴合左安全边）
    const portSize = 52;
    const barW = genSlotW - 10;
    for (let slotIdx = 0; slotIdx < slotTotal; slotIdx++) {
      const cx = genStartX + slotIdx * genSlotStep;
      const cy = 426;
      const u = pGens.find((g) => g.slot === slotIdx);
      if (!u) {
        UI.drawPanel(ctx, cx, cy, genSlotW, 106, { r: 8, bg: 'rgba(92, 54, 24, 0.25)', border: '#a16207', lineWidth: 1.2 });
        ctx.save();
        ctx.fillStyle = '#78350f';
        ctx.font = '10px "PingFang SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`空阵位 ${slotIdx + 1}`, cx + genSlotW / 2, cy + 48);
        ctx.fillText('最多5将', cx + genSlotW / 2, cy + 66);
        ctx.restore();
        continue;
      }
      const ready = u.alive && u.rage >= 100;
      UI.drawPanel(ctx, cx, cy, genSlotW, 106, {
        r: 8,
        bg: ready ? '#78350f' : '#3b2112',
        border: ready ? '#fde047' : '#a16207',
        lineWidth: ready ? 2.4 : 1.5,
      });
      ctx.save();
      if (!u.alive) ctx.globalAlpha = 0.35;
      drawGeneralPortraitOrSeal(ctx, u.id, cx + Math.round((genSlotW - portSize) / 2), cy + 6, portSize, 0);
      UI.drawBar(ctx, cx + 5, cy + 62, barW, 12, u.hp / Math.max(1, u.maxHp), '#22c55e', '#1c1917');
      ctx.fillStyle = u.alive ? '#ffffff' : '#fca5a5';
      ctx.font = 'bold 9px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(u.alive ? String(Math.ceil(u.hp)) : '已战死', cx + genSlotW / 2, cy + 71);
      UI.drawBar(ctx, cx + 5, cy + 77, barW, 5, u.rage / 100, '#facc15', '#1c1917');
      ctx.fillStyle = ready ? '#fef08a' : '#e2e8f0';
      ctx.font = 'bold 10px "PingFang SC", sans-serif';
      ctx.fillText(!u.alive ? '已退场' : (ready ? '释放绝技!' : u.name), cx + genSlotW / 2, cy + 97, genSlotW - 8);
      ctx.restore();
      UI.addHit(cx, cy, genSlotW, 106, () => { if (u.alive) send('skill', u.slot); });
    }

    // 4B. 中间兵营/攻城器械面板（左侧紧凑纵排 3 钮：兵营 / 器械 / 自动，右侧高卡片铺开）
    const panelY = 421, panelH = 115;
    UI.drawPanel(ctx, panelX, panelY, panelW, panelH, {
      r: 9, bg: siege ? '#cbb082' : '#d9be86', border: siege ? '#9a3412' : '#854d0e', lineWidth: 1.6,
    });

    const tabColW = panelW >= 420 ? 60 : 54;
    const tabX = panelX + 5;
    const tabH = 32;
    const tabGap = 4;
    const tabs = [
      { label: '⚔ 兵营', active: !siege, hot: false, cb: () => { siege = false; } },
      { label: '🛞 器械', active: siege, hot: true, cb: () => { siege = true; } },
      {
        label: autoMode ? '自动:开' : '手动派',
        active: autoMode,
        green: true,
        cb: () => {
          autoMode = !autoMode;
          if (!autoMode) me.auto.forEach((act, idx) => { if (act) send('auto', idx); });
          siege = false;
        },
      },
    ];
    tabs.forEach((tb, idx) => {
      const ty = panelY + 5 + idx * (tabH + tabGap);
      const grad = tb.active
        ? (tb.green ? ['#15803d', '#14532d'] : (tb.hot ? ['#b45309', '#6c240c'] : ['#78350f', '#3b1806']))
        : ['#efe2c6', '#cfb382'];
      UI.drawButton(ctx, tabX, ty, tabColW, tabH, tb.label, {
        r: 6, grad, border: tb.active ? '#fef08a' : '#854d0e', fontSize: 9.8,
      }, tb.cb);
    });

    const cardAreaX = tabX + tabColW + 6;
    const cardAreaW = panelX + panelW - 5 - cardAreaX;
    const visCards = b.cards.map((c, i) => ({ c, i })).filter(({ i }) => (i >= 3) === siege);
    const nCards = visCards.length;
    const cGap = nCards >= 4 ? 6 : 10;
    const cw = Math.min(92, Math.max(66, Math.floor((cardAreaW - Math.max(0, nCards - 1) * cGap) / Math.max(1, nCards))));
    const ch = 98;
    const totalCW = nCards * cw + Math.max(0, nCards - 1) * cGap;
    const startCX = cardAreaX + Math.round((cardAreaW - totalCW) / 2);

    visCards.forEach(({ c, i }, posIdx) => {
      const tx = startCX + posIdx * (cw + cGap);
      const ty = panelY + 8;
      const isAuto = !!me.auto[i];
      const canAfford = me.wood >= c.wood && me.food >= c.food;
      ctx.save();
      const cg = ctx.createLinearGradient(tx, ty, tx, ty + ch);
      if (isAuto) {
        cg.addColorStop(0, '#14532d');
        cg.addColorStop(1, '#092614');
      } else if (canAfford) {
        cg.addColorStop(0, '#853110');
        cg.addColorStop(1, '#3b1305');
      } else {
        cg.addColorStop(0, '#57534e');
        cg.addColorStop(1, '#363330');
      }
      UI.roundRect(ctx, tx, ty, cw, ch, 8);
      ctx.fillStyle = cg;
      ctx.fill();
      ctx.strokeStyle = isAuto ? '#4ade80' : (canAfford ? '#fde047' : '#a8a29e');
      ctx.lineWidth = isAuto ? 2.2 : (canAfford ? 1.6 : 1.1);
      ctx.stroke();

      // 精灵展示窗
      UI.roundRect(ctx, tx + 4, ty + 4, cw - 8, 48, 6);
      ctx.fillStyle = 'rgba(15, 8, 4, 0.50)';
      ctx.fill();
      const img = App.Assets.get(siege ? 'prop_siege_' + c.id : 'unit_' + (c.id === 'pike' ? 'pikeman' : c.id));
      if (img) {
        const iw = img.naturalWidth || img.width || 64;
        const ih = img.naturalHeight || img.height || 64;
        const sc = Math.min(50 / iw, 42 / ih);
        const dw = iw * sc, dh = ih * sc;
        ctx.drawImage(img, tx + (cw - dw) / 2, ty + 6 + (42 - dh) / 2, dw, dh);
      }
      if (isAuto) {
        UI.roundRect(ctx, tx + cw - 38, ty + 4, 34, 13, 5);
        ctx.fillStyle = 'rgba(22, 163, 74, 0.94)';
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 8.5px "PingFang SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('派兵中', tx + cw - 21, ty + 11);
      }

      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = isAuto ? '#86efac' : (canAfford ? '#fef08a' : '#d6d3d1');
      ctx.font = 'bold 10.5px "PingFang SC", sans-serif';
      ctx.fillText(c.name, tx + cw / 2, ty + 68, cw - 6);

      UI.roundRect(ctx, tx + 3, ty + 76, cw - 6, 17, 5);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.44)';
      ctx.fill();
      const resOffX = Math.max(0, Math.floor((cw - 66) / 2));
      UI.drawMiniIcon(ctx, 'res_wood', tx + 5 + resOffX, ty + 79, 11);
      ctx.fillStyle = me.wood >= c.wood ? '#fde68a' : '#fca5a5';
      ctx.font = 'bold 9.5px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(String(c.wood), tx + 17 + resOffX, ty + 88);

      UI.drawMiniIcon(ctx, 'res_stamina', tx + 34 + resOffX, ty + 79, 11);
      ctx.fillStyle = me.food >= c.food ? '#bbf7d0' : '#fca5a5';
      ctx.fillText(String(c.food), tx + 46 + resOffX, ty + 88);
      ctx.restore();

      UI.addHit(tx, ty, cw, ch, () => send(autoMode && !siege ? 'auto' : 'deploy', i));
    });

    // 4C. 右下小地图（贴合右安全边，支持点击与拖动镜头）
    const mmY = 426, mmH = 106;
    lastMmRect = { x: mmX, y: mmY, w: mmW, h: mmH };
    UI.drawPanel(ctx, mmX, mmY, mmW, mmH, { r: 8, bg: '#b08d57', border: '#6b3417', lineWidth: 2 });

    for (const u of field.units.concat(field.towers)) {
      if (!u.alive) continue;
      const mx = mmX + (u.x / WORLD_W) * mmW;
      const my = mmY + ((u.y - 180) / 220) * mmH;
      if (u.isBase || u.isMainBase) {
        ctx.fillStyle = u.side === 'player' ? '#22c55e' : '#ef4444';
        ctx.fillRect(mx - 4.5, my - 4.5, 9, 9);
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(mx - 4.5, my - 4.5, 9, 9);
      } else if (u.kind === 'tower') {
        ctx.fillStyle = u.side === 'player' ? '#16a34a' : '#b91c1c';
        ctx.fillRect(mx - 3, my - 3, 6, 6);
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 0.9;
        ctx.strokeRect(mx - 3, my - 3, 6, 6);
      } else {
        ctx.fillStyle = u.side === 'player' ? (u.kind === 'beast' ? '#38bdf8' : '#2563eb') : (u.kind === 'beast' ? '#f59e0b' : '#dc2626');
        ctx.beginPath();
        ctx.arc(mx, my, u.kind === 'beast' ? 4.5 : (u.kind === 'general' ? 3.8 : 2.2), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    const vx = mmX + (camera / WORLD_W) * mmW;
    const vw = (W / WORLD_W) * mmW;
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(vx, mmY + 2, vw, mmH - 4);

    // 细分点击热区（点击小地图任意位置即跳转视角，拖拽则由 onDrag 平滑跟随）
    const slices = 10;
    const sliceW = mmW / slices;
    for (let i = 0; i < slices; i++) {
      const sx = mmX + i * sliceW;
      const targetCenter = sx + sliceW / 2;
      UI.addHit(sx, mmY, sliceW, mmH, () => jumpCameraByMinimap(targetCenter));
    }

    // 5. 局内弹窗（结算 / 阵前喊话 / 确认认输）
    if (b.winner >= 0) {
      const m = drawModalFrame(ctx, b.winner === 2 ? '旗鼓相当 · 平局' : (b.winner === live.side ? '凯旋大捷' : '败退而归'));
      const d = live.delta;
      const rk = resolveRank(live.score);
      const settleText = !live.saved
        ? '正在结算…'
        : (live.friendly ? '好友切磋 · 不计排位分' : `${rk.label} · ${rk.rating} 分（${d > 0 ? '+' : ''}${d}）`);
      label(ctx, b.reason + '  ·  ' + settleText,
        m.cx, m.my + 92, 16, '#7c2d12', m.mw - 40);
      label(ctx, !live.available ? '对方已离开战场' : (live.again ? '已发出邀战，等待对方同意…' : (live.invited ? '对方邀你再来一局！' : '双方同意即可再来一局')),
        m.cx, m.my + 136, 13.5, '#5c2c16', m.mw - 40);

      UI.drawButton(ctx, m.cx - 178, m.my + 186, 166, 40, '返回大厅', {
        r: 9, grad: ['#574c43', '#3b322b'], border: '#d6be92', fontSize: 13.5, disabled: !live.saved,
      }, () => { send('leave'); setTimeout(refreshHistory, 350); });
      UI.drawButton(ctx, m.cx + 12, m.my + 186, 166, 40, '再来一局', {
        r: 9, grad: ['#c85a17', '#8c2d0b'], border: '#fef08a', fontSize: 13.5,
        disabled: !live.saved || !live.available || live.again,
      }, () => send('again'));
    } else if (menu === 'emote') {
      const m = drawModalFrame(ctx, '阵前喊话');
      (live.lines || []).forEach((line, i) => {
        UI.drawButton(ctx, m.mx + 26 + (i % 2) * 218, m.my + 66 + Math.floor(i / 2) * 56, 206, 42, line, {
          r: 8, grad: ['#6b381b', '#43200d'], border: '#d4a34b', fontSize: 13,
        }, () => { send('emote', i); menu = ''; });
      });
    } else if (menu === 'quit') {
      const m = drawModalFrame(ctx, '确认认输');
      label(ctx, '确定提前认输退出？本局将直接判负', m.cx, m.my + 114, 16, '#5c2c16', m.mw - 40);
      UI.drawButton(ctx, m.cx - 178, m.my + 182, 166, 40, '继续战斗', {
        r: 9, grad: ['#0f766e', '#115e59'], border: '#99f6e4', fontSize: 13.5,
      }, () => { menu = ''; });
      UI.drawButton(ctx, m.cx + 12, m.my + 182, 166, 40, '确认认输', {
        r: 9, grad: ['#b91c1c', '#7f1d1d'], border: '#fef08a', fontSize: 13.5,
      }, () => send('surrender'));
    }
  }

  function render(ctx, time) {
    ctx.save();
    if (live && live.battle) fight(ctx);
    else lobby(ctx, time);
    ctx.restore();
  }

  App.Scenes.duel = { enter, leave, render, onDrag, isCombatActive: () => !!(live && live.battle) };
})(typeof globalThis !== 'undefined' ? globalThis : window);
