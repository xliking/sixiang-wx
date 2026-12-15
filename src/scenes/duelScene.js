(function (root) {
  const App = root.SiXiang;
  const UI = App.UI;
  const gold = '#fef08a', ink = '#281d16', teal = '#5eead4', red = '#fca5a5';
  const WORLD_W = 1800;
  const TIER_LIST = [
    { name: '校尉', min: 0 },
    { name: '都尉', min: 900 },
    { name: '中郎将', min: 1100 },
    { name: '大将军', min: 1300 },
    { name: '天下无双', min: 1500 },
  ];

  let live, socket, heartbeat, retry, status, last, session = 0;
  let menu, attempts, previous, updated, camera = 60, focus = null, siege = false, autoMode = false;
  let lastMmRect = null;
  const skillFxs = new Map();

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
    if (socket) {
      try { socket.close(); } catch (_) {}
    }
    socket = live = null;
    menu = '';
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
        if (next.battle && (!live || !live.battle || live.battle.id !== next.battle.id)) {
          menu = '';
          camera = 60;
          focus = null;
          siege = autoMode = false;
          previous = new Map();
          skillFxs.clear();
        } else if (next.battle && live && live.battle) {
          previous = new Map(live.battle.units.map(u => [u.uid, u]));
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
    connect();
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

  // ==================== 1. 群雄逐鹿匹配大厅（与演武场/名将营统一的国风卷轴风格） ====================
  function lobby(ctx, time) {
    const W = App.Platform.LOGICAL_W;
    const H = App.Platform.LOGICAL_H;
    const safe = App.Platform.getSafeBounds
      ? App.Platform.getSafeBounds()
      : { panelLeft: 14, panelRight: W - 14, panelW: W - 28, centerX: W / 2 };
    const PL = safe.panelLeft, PW = safe.panelW, CX = safe.centerX;

    // 统一背景与顶部导航栏（‹ 返回 | 群雄逐鹿）
    ctx.fillStyle = '#c8ad78';
    App.Platform.fillScreen(ctx);
    App.Scenes.map.drawTopBar(ctx);

    // 主卷轴面板
    const panelY = 58, panelH = 472;
    UI.drawPanel(ctx, PL, panelY, PW, panelH, { r: 12, bg: '#f4e6c4', border: '#7c4a21', lineWidth: 2.2 });

    // 顶部暗檀木横幅
    const hdrX = PL + 12, hdrY = panelY + 10, hdrW = PW - 24, hdrH = 48;
    UI.drawWoodHeader(ctx, hdrX, hdrY, hdrW, hdrH);

    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 17px "PingFang SC", serif';
    ctx.fillText('群雄逐鹿 · 实时真人对战', hdrX + 16, hdrY + 17);
    ctx.fillStyle = '#e7d5b5';
    ctx.font = '11px "PingFang SC", sans-serif';
    ctx.fillText('实时公平对阵 · 统一属性 · 限时 180 秒 · 任意一方离线即判负', hdrX + 16, hdrY + 35);
    ctx.restore();

    if (!live) {
      // 连接中 / 断开重连卡片
      const boxW = Math.min(440, PW - 60), boxH = 170;
      const bx = Math.round(CX - boxW / 2), by = panelY + 146;
      UI.drawPanel(ctx, bx, by, boxW, boxH, { r: 12, bg: '#faf0d7', border: '#b45309', lineWidth: 1.5 });
      label(ctx, status || '正在连接战场…', CX, by + 62, 18, '#5c2c16', boxW - 32);
      if (status && !status.endsWith('…')) {
        UI.drawButton(ctx, Math.round(CX - 76), by + 104, 152, 38, '重新连接', {
          r: 9, grad: ['#c86d19', '#85420e'], border: '#fef08a', fontSize: 14,
        }, enter);
      }
      return;
    }

    const s = live.score || { tier: '校尉', rating: 1000, wins: 0, draws: 0, losses: 0 };

    // 顶部横幅右侧：段位积分牌 + 战绩统计
    ctx.save();
    const badgeW = 248, badgeH = 34;
    const badgeX = hdrX + hdrW - badgeW - 10, badgeY = hdrY + 7;
    UI.roundRect(ctx, badgeX, badgeY, badgeW, badgeH, 17);
    ctx.fillStyle = 'rgba(15, 36, 34, 0.72)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(94, 234, 212, 0.65)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#5eead4';
    ctx.font = 'bold 13.5px "PingFang SC", sans-serif';
    ctx.fillText(`${s.tier} · ${s.rating}分`, badgeX + 14, badgeY + badgeH / 2 + 0.5, 118);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 11.5px "PingFang SC", sans-serif';
    ctx.fillText(`${s.wins}胜 ${s.draws}平 ${s.losses}负`, badgeX + badgeW - 14, badgeY + badgeH / 2 + 0.5, 110);
    ctx.restore();

    // 中部：五将出战阵容展台卡片
    const lineX = PL + 14, lineY = hdrY + hdrH + 10, lineW = PW - 28, lineH = 160;
    UI.drawPanel(ctx, lineX, lineY, lineW, lineH, { r: 10, bg: '#faf0d7', border: '#c49856', lineWidth: 1.4 });

    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#5c2c16';
    ctx.font = 'bold 13px "PingFang SC", serif';
    const depCount = (live.heroes || []).filter((id) => id && App.Config.GENERALS[id]).length;
    ctx.fillText(`出战阵容（${depCount}/5将）`, lineX + 14, lineY + 20);
    ctx.fillStyle = '#92400e';
    ctx.font = '11px "PingFang SC", sans-serif';
    ctx.fillText('按实际出战阵容进场，可在名将营或排兵布阵调整上阵人数', lineX + 138, lineY + 20);
    ctx.restore();

    const lobbyBeast = live.beast && App.Config.BEASTS && App.Config.BEASTS[live.beast];
    if (lobbyBeast) {
      const bTagW = 148, bTagH = 24;
      const bTagX = lineX + lineW - bTagW - 12, bTagY = lineY + 8;
      ctx.save();
      UI.roundRect(ctx, bTagX, bTagY, bTagW, bTagH, 12);
      ctx.fillStyle = 'rgba(15, 36, 48, 0.85)';
      ctx.fill();
      ctx.strokeStyle = lobbyBeast.glow || '#38bdf8';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      App.Portraits.drawBeastPortrait(ctx, live.beast, bTagX + 4, bTagY + 3, 18, { radius: 4, lineWidth: 0.8 });
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 10.5px "PingFang SC", sans-serif';
      ctx.fillText(`神兽 · ${lobbyBeast.name}`, bTagX + 27, bTagY + bTagH / 2 + 0.5, bTagW - 34);
      ctx.restore();
    }

    // 五将卡片均分居中
    const cardW = Math.min(136, Math.floor((lineW - 28 - 4 * 14) / 5));
    const cardH = 114;
    const cardGap = Math.min(20, Math.floor((lineW - 28 - cardW * 5) / 4));
    const totalCardsW = cardW * 5 + cardGap * 4;
    const cardStartX = lineX + Math.round((lineW - totalCardsW) / 2);
    const cardY = lineY + 34;

    for (let i = 0; i < 5; i++) {
      const hid = live.heroes && live.heroes[i];
      const hero = hid && App.Config.GENERALS[hid];
      const cx = cardStartX + i * (cardW + cardGap);
      if (hero) {
        UI.drawPanel(ctx, cx, cardY, cardW, cardH, {
          r: 9, bg: '#3b1e0e', border: '#d4a34b', lineWidth: 1.6,
        });
        const pSz = 68;
        const px = cx + Math.round((cardW - pSz) / 2);
        drawGeneralPortraitOrSeal(ctx, hid, px, cardY + 8, pSz, 0);

        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#fef08a';
        ctx.font = 'bold 12px "PingFang SC", sans-serif';
        ctx.fillText(hero.name, cx + cardW / 2, cardY + 90, cardW - 10);
        ctx.fillStyle = '#d6b685';
        ctx.font = '9.5px "PingFang SC", sans-serif';
        ctx.fillText(i === 0 ? '主将' : `阵位 ${i + 1}`, cx + cardW / 2, cardY + 105);
        ctx.restore();
      } else {
        UI.drawPanel(ctx, cx, cardY, cardW, cardH, {
          r: 9, bg: 'rgba(120, 82, 38, 0.14)', border: '#c4a472', lineWidth: 1.2,
        });
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#92400e';
        ctx.font = 'bold 12px "PingFang SC", sans-serif';
        ctx.fillText(`空阵位 ${i + 1}`, cx + cardW / 2, cardY + 48);
        ctx.fillStyle = '#a16207';
        ctx.font = '10px "PingFang SC", sans-serif';
        ctx.fillText('未上阵', cx + cardW / 2, cardY + 68);
        ctx.restore();
      }
    }

    // 模式选择区 / 匹配等待区
    const modeY = lineY + lineH + 12;
    const modeH = 158;
    if (live.queue) {
      const qW = Math.min(540, lineW);
      const qX = Math.round(CX - qW / 2);
      UI.drawPanel(ctx, qX, modeY, qW, modeH, { r: 12, bg: '#2c180c', border: '#d4a34b', lineWidth: 1.8 });

      const dots = '.'.repeat(1 + (Math.floor((time || Date.now() / 1000) * 2.5) % 3));
      const modeTitle = live.queue === 'quick' ? '快速匹配中' : `排位赛匹配中（±${live.range} 分）`;
      label(ctx, modeTitle + dots, CX, modeY + 42, 19, '#5eead4', qW - 32);
      label(ctx, `正在搜寻实时真人对手 · 已等待 ${live.seconds} 秒`, CX, modeY + 76, 13, '#fde68a', qW - 32);

      UI.drawButton(ctx, Math.round(CX - 82), modeY + 102, 164, 38, '取消匹配', {
        r: 9, grad: ['#b91c1c', '#7f1d1d'], border: '#fef08a', fontSize: 13.5,
      }, () => send('cancel'));
    } else {
      const mGap = 18;
      const mW = Math.min(360, Math.floor((lineW - mGap) / 2));
      const mStartX = Math.round(CX - (mW * 2 + mGap) / 2);

      const drawModeCard = (mx, title, sub, badge, btnText, theme, cb) => {
        UI.drawPanel(ctx, mx, modeY, mW, modeH, {
          r: 12, bg: theme.bg, border: theme.border, lineWidth: 1.8,
        });
        // 顶部细金饰条
        ctx.save();
        UI.roundRect(ctx, mx + 12, modeY + 12, 68, 20, 10);
        ctx.fillStyle = theme.tagBg;
        ctx.fill();
        ctx.fillStyle = theme.tagCol;
        ctx.font = 'bold 10px "PingFang SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(badge, mx + 46, modeY + 22.5);

        ctx.textAlign = 'left';
        ctx.fillStyle = '#fef08a';
        ctx.font = 'bold 20px "PingFang SC", serif';
        ctx.fillText(title, mx + 16, modeY + 56);

        ctx.fillStyle = '#e7d5b5';
        ctx.font = '12px "PingFang SC", sans-serif';
        ctx.fillText(sub, mx + 16, modeY + 82, mW - 32);
        ctx.restore();

        UI.drawButton(ctx, mx + 16, modeY + 104, mW - 32, 38, btnText, {
          r: 9, grad: theme.btnGrad, border: '#fef08a', fontSize: 14,
        }, cb);
      };

      drawModeCard(
        mStartX,
        '⚔ 快速匹配',
        '不限分差速开 · 胜负实时计分',
        '快速开战',
        '开始快速匹配',
        { bg: '#163432', border: '#5eead4', tagBg: 'rgba(94, 234, 212, 0.18)', tagCol: '#99f6e4', btnGrad: ['#0f766e', '#115e59'] },
        () => send('quick')
      );

      drawModeCard(
        mStartX + mW + mGap,
        '🏆 排位赛',
        '按段位积分匹配 · 胜负实时升降分',
        '积分冲榜',
        '立即征战排位',
        { bg: '#3e1811', border: '#f59e0b', tagBg: 'rgba(250, 204, 21, 0.20)', tagCol: '#fef08a', btnGrad: ['#c85a17', '#8c2d0b'] },
        () => send('ranked')
      );
    }

    // 底部段位阶梯条（高亮当前段位）
    const tierY = modeY + modeH + 12;
    const tierH = 54;
    UI.drawPanel(ctx, lineX, tierY, lineW, tierH, { r: 9, bg: '#ead8b2', border: '#b48a54', lineWidth: 1.2 });

    const stepW = Math.floor((lineW - 24) / TIER_LIST.length);
    TIER_LIST.forEach((tr, idx) => {
      const tx = lineX + 12 + idx * stepW;
      const isCur = s.tier === tr.name;
      const unlocked = (s.rating || 0) >= tr.min;
      ctx.save();
      UI.roundRect(ctx, tx + 3, tierY + 7, stepW - 6, tierH - 14, 7);
      ctx.fillStyle = isCur ? '#7c2d12' : (unlocked ? 'rgba(180, 120, 42, 0.18)' : 'rgba(120, 113, 108, 0.14)');
      ctx.fill();
      ctx.strokeStyle = isCur ? '#fde047' : (unlocked ? '#b48a54' : 'rgba(120, 113, 108, 0.35)');
      ctx.lineWidth = isCur ? 1.8 : 1;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = isCur ? '#fef08a' : (unlocked ? '#451a03' : '#78716c');
      ctx.font = 'bold 12px "PingFang SC", sans-serif';
      ctx.fillText(tr.name, tx + stepW / 2, tierY + 21);
      ctx.fillStyle = isCur ? '#fde68a' : '#92400e';
      ctx.font = '10px "PingFang SC", sans-serif';
      ctx.fillText(tr.min > 0 ? `${tr.min}分+` : '初始段位', tx + stepW / 2, tierY + 37);
      ctx.restore();
    });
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
      label(ctx, b.reason + '  ·  ' + (!live.saved ? '正在结算…' : `${live.score.tier} ${live.score.rating} 分（${d > 0 ? '+' : ''}${d}）`),
        m.cx, m.my + 92, 16, '#7c2d12', m.mw - 40);
      label(ctx, !live.available ? '对方已离开战场' : (live.again ? '已发出邀战，等待对方同意…' : (live.invited ? '对方邀你再来一局！' : '双方同意即可再来一局')),
        m.cx, m.my + 136, 13.5, '#5c2c16', m.mw - 40);

      UI.drawButton(ctx, m.cx - 178, m.my + 186, 166, 40, '返回大厅', {
        r: 9, grad: ['#574c43', '#3b322b'], border: '#d6be92', fontSize: 13.5, disabled: !live.saved,
      }, () => send('leave'));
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

  App.Scenes.duel = { enter, leave, render, onDrag };
})(typeof globalThis !== 'undefined' ? globalThis : window);
