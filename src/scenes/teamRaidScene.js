(function (root) {
  const App = root.SiXiang;
  const UI = App.UI;
  const tau = Math.PI * 2;
  const gold = '#ffdb86', pale = '#fff0cd', teal = '#78e9cf';
  const banners = ['#ffe599', '#74ead6', '#90cfff', '#ffac95', '#dfbbff'];
  let live, socket, retry, heartbeat, session = 0, attempts = 0, lastFrame = 0;
  let status = '', loot = '', lastClaim = '', claimBusy = false;

  // 实时飘字与原画绝技 VFX 队列（让组队讨伐拥有与主线关卡一致的打击感！）
  let floatTexts = [];
  let activeHeroVfx = [];
  let lastRenderMs = 0;
  let bossSwingTick = -99;

  function spawnFloat(text, x, y, color, big, vx) {
    if (floatTexts.length > 36) floatTexts.shift();
    floatTexts.push({
      text: String(text),
      x,
      y,
      vx: vx || (Math.random() - 0.5) * 28,
      vy: big ? -58 : -44,
      color: color || '#fde047',
      big: !!big,
      life: big ? 1.15 : 0.85,
      maxLife: big ? 1.15 : 0.85,
    });
  }

  function spawnHeroUltimateVfx(gid, casterX, casterY, targetX, targetY) {
    const g = App.Config && App.Config.GENERALS && App.Config.GENERALS[gid];
    if (!g) return;
    if (activeHeroVfx.length > 2) activeHeroVfx.shift();
    const isFull = !!(g.isFullscreenSkill || (g.vfxSpec && g.vfxSpec.isFullscreen));
    const dur = isFull ? 1.65 : 1.35;
    activeHeroVfx.push({
      generalId: gid,
      casterName: g.name,
      x: targetX,
      y: targetY,
      casterX,
      casterY,
      facing: 1,
      skillRole: g.skillRole || '',
      skillName: g.skillName || '',
      isFullscreen: isFull,
      element: g.skillElement || 'thunder',
      vfxSpec: g.vfxSpec || null,
      life: dur,
      maxLife: dur,
    });
  }

  function send(op, slot, code) {
    if (!socket) return;
    const data = JSON.stringify({ op, slot, code: code || (live && live.code) || '' });
    if (socket.onMessage) socket.send({ data });
    else if (socket.readyState === 1) socket.send(data);
  }

  function leave() {
    session++;
    clearInterval(heartbeat);
    clearTimeout(retry);
    if (socket) {
      try { socket.close(); } catch (_) {}
    }
    socket = live = null;
    status = '';
    claimBusy = false;
    floatTexts = [];
    activeHeroVfx = [];
    bossSwingTick = -99;
  }

  async function claim(id) {
    if (claimBusy || lastClaim === id) return;
    claimBusy = true;
    loot = '正在领取战利品';
    let result;
    try { result = await App.State.teamRaidClaim(id); } catch (_) {}
    if (!live || !live.fight || live.fight.id !== id) return;
    claimBusy = false;
    if (result && result.ok) lastClaim = id;
    loot = (result && result.msg) || (result && result.ok ? '奖励已入账' : '领取未完成');
  }

  function receive(next) {
    const old = live && live.fight;
    const b = next.fight;
    live = next;
    lastFrame = Date.now();
    status = '';
    attempts = 0;
    if (next.notice) UI.showToast(next.notice, gold);
    if (b && (!old || old.id !== b.id)) {
      loot = '';
      claimBusy = false;
      floatTexts = [];
      activeHeroVfx = [];
      bossSwingTick = -99;
      if (!b.result && App.Audio) {
        App.Audio.setSceneBGM('battle', { mode: 'teamRaid' });
        if (b.tick < 12) App.Audio.playSfx('battle_start');
      }
    }
    if (b && b.result && (!old || old.id !== b.id || !old.result)) {
      if (App.Audio) App.Audio.playSfx(b.result === 'victory' ? 'victory' : 'defeat');
      if (b.result === 'victory') claim(b.id);
    } else if (!b && old && App.Audio) {
      App.Audio.setSceneBGM('teamRaid');
    } else if (b && old && !b.result) {
      const safe = App.Platform.getSafeBounds ? App.Platform.getSafeBounds() : { panelLeft: 10, panelRight: 950 };
      const bx = safe.panelLeft + Math.max(760, safe.panelRight - safe.panelLeft) * 0.805;

      // 1. 捕捉 BOSS 真实掉血 / 冥轮回血 -> 弹出主线同款暴击飘字！
      const hpDelta = old.hp - b.hp;
      if (hpDelta > 0) {
        const myOldDmg = (old.sides[next.side] && old.sides[next.side].damage) || 0;
        const myNewDmg = (b.sides[next.side] && b.sides[next.side].damage) || 0;
        const myDelta = Math.max(0, myNewDmg - myOldDmg);
        const showAmt = myDelta > 0 ? myDelta : hpDelta;
        const isBig = showAmt > (b.maxHp * 0.012);
        const jx = (Math.random() - 0.5) * 90;
        const jy = (Math.random() - 0.5) * 70;
        spawnFloat(
          (isBig ? '暴击 -' : '-') + Math.round(showAmt).toLocaleString(),
          bx - 24 + jx,
          235 + jy,
          isBig ? '#fde047' : '#fffbeb',
          isBig
        );
      } else if (hpDelta < -1000) {
        spawnFloat('冥轮噬元 +' + Math.round(-hpDelta).toLocaleString(), bx - 10, 190, '#d8b4fe', true);
      }

      // 2. 捕捉 BOSS 普攻挥斩与大招命中音效
      if (!b.cast) {
        const anyHitNow = b.sides.some((s) => s.units.some((u) => u.hit && u.hit >= b.tick - 1 && u.hit > bossSwingTick));
        if (anyHitNow) {
          bossSwingTick = b.tick;
          if (App.Audio) App.Audio.playSfx('sword_hit');
        }
      }
      if (b.cast && old.tick < b.cast.impact && b.tick >= b.cast.impact) {
        if (App.Audio) App.Audio.playSfx('disaster');
        const mySide = b.sides[next.side];
        if (mySide && mySide.guardUntil > b.tick) {
          spawnFloat('【护阵完美格挡】', safe.panelLeft + 340, 240, '#5eead4', true);
        }
      }

      // 3. 捕捉我方武将施放全屏绝技 -> 触发真正的 App.SkillVFX 原画大招！
      const myUnits = b.sides[next.side] && b.sides[next.side].units;
      const oldMyUnits = old.sides[next.side] && old.sides[next.side].units;
      const myLineup = next.members && next.members[next.side] && next.members[next.side].lineup;
      if (myUnits && oldMyUnits && myLineup) {
        let casted = false;
        myUnits.forEach((u, i) => {
          if (u.rage === 0 && oldMyUnits[i] && oldMyUnits[i].rage >= 90) {
            casted = true;
            const f = myLineup.units[i];
            if (f && !f.beast) {
              spawnHeroUltimateVfx(f.id, bx - 250, 290, bx - 25, 255);
            } else if (f && f.beast) {
              const bCfg = App.Config.BEASTS && App.Config.BEASTS[f.id];
              spawnFloat(`✦ ${bCfg ? bCfg.name : '神兽'}神威!`, bx - 140, 210, '#5eead4', true);
            }
          }
        });
        if (casted && App.Audio) App.Audio.playSfx('ultimate');
      }
    }
  }

  function reconnect(token, code) {
    if (session !== token) return;
    session++;
    clearInterval(heartbeat);
    const old = socket;
    socket = null;
    if (old) { try { old.close(); } catch (_) {} }
    if (code === 4001) {
      status = '此账号已在其他设备进入讨伐';
      return;
    }
    status = '连接中断，正在重连';
    retry = setTimeout(connect, Math.min(5000, 850 * ++attempts));
  }

  async function connect() {
    const token = ++session;
    try {
      const ticket = await App.State.teamRaidTicket();
      if (token !== session) return;
      if (!ticket || !ticket.ok || !ticket.ticket) {
        if (!ticket || !ticket.msg) return reconnect(token);
        status = ticket.msg;
        return;
      }
      const base = App.API.API_BASE;
      const url = (base.startsWith('https:') ? 'wss:' : 'ws:') + base.slice(base.indexOf('//'))
        + '/ws/team-raid?ticket=' + encodeURIComponent(ticket.ticket);
      const message = e => {
        if (token !== session) return;
        receive(JSON.parse(e.data));
      };
      const lost = e => reconnect(token, e && e.code);
      if (typeof wx !== 'undefined' && wx.connectSocket) {
        socket = wx.connectSocket({ url, complete() {} });
        socket.onMessage(message);
        socket.onError(lost);
        socket.onClose(lost);
      } else {
        socket = new WebSocket(url);
        socket.onmessage = message;
        socket.onerror = lost;
        socket.onclose = lost;
      }
      lastFrame = Date.now();
      heartbeat = setInterval(() => {
        if (Date.now() - lastFrame > 6500) reconnect(token);
        else send('ping');
      }, 2000);
    } catch (_) { reconnect(token); }
  }

  function enter() {
    leave();
    status = '正在连接讨伐大厅';
    attempts = 0;
    lastClaim = '';
    lastRenderMs = Date.now();
    connect();
  }

  function label(c, text, x, y, size, color, width, align = 'center') {
    c.font = 'bold ' + size + 'px "PingFang SC", sans-serif';
    c.fillStyle = color;
    c.textAlign = align;
    c.textBaseline = 'middle';
    c.fillText(String(text), x, y, width);
  }

  function panel(c, x, y, w, h, bg, border, radius = 8) {
    UI.roundRect(c, x, y, w, h, radius);
    c.fillStyle = bg;
    c.fill();
    if (border) {
      c.strokeStyle = border;
      c.lineWidth = 1.4;
      c.stroke();
    }
  }

  function button(c, caption, x, y, w, h, fn, primary, disabled) {
    UI.drawButton(c, x, y, w, h, caption, {
      bg: primary ? '#ab3519' : '#4c3022', color: pale, border: primary ? '#ffd87f' : '#b9874b',
      fontSize: h > 40 ? 17 : 14, disabled: !!disabled, r: 7,
    }, fn);
  }

  function portrait(c, fighter, x, y, size) {
    const draw = fighter.beast ? App.Portraits.drawBeastPortrait : App.Portraits.drawGeneralPortrait;
    draw(c, fighter.id, x, y, size, { radius: 5, lineWidth: 1.4, border: fighter.beast ? teal : gold });
  }

  function formation(c, lineup, x, y, size) {
    lineup.units.forEach((u, i) => portrait(c, u, x + (size + 4) * i, y, size));
  }

  function joinByCode() {
    const token = session;
    App.Platform.promptText('输入 6 位队伍号', value => {
      if (session !== token || !live || live.code) return;
      const code = String(value || '').trim();
      if (!code) return;
      if (!/^\d{6}$/.test(code)) return UI.showToast('请输入 6 位数字', gold);
      send('join', 0, code);
    }, { placeholder: '队伍号', maxLength: 6 });
  }

  function lobby(c, t, left, width) {
    const right = left + width;
    const split = Math.floor(width * 0.38);
    const x = left + split + 14;
    const w = right - x;
    const center = left + split / 2;
    const room = !status && live && live.code;
    UI.drawSceneBackdrop(c, ['bg_battle_mystic', 'bg_battle'], { alpha: 0.85, baseColor: '#1d1226' });
    button(c, room ? '退出队伍' : '返回地图', left, 16, 102, 36,
      () => room ? send('leave') : App.Main.goScene('map'));
    label(c, '组 队 讨 伐', left + width / 2, 34, 25, gold, 232);
    panel(c, x, 72, w, 445, 'rgba(32,19,18,0.94)', '#ba884d', 12);
    App.RaidBoss.draw(c, center, 364, Math.min(0.92, split / 365), t, null, 0, false);
    panel(c, center - 86, 57, 172, 36, '#251824ed', '#d29a50', 8);
    label(c, '魔 · 诡 异', center, 76, 22, '#ff9d78', 156);
    panel(c, left + 8, 386, split - 16, 131, 'rgba(20,14,30,0.90)', '#a87c4d', 10);
    label(c, '诡瞳索命 · 血瞳裂空锁定最高输出', center, 410, 13.5, '#ffb9a7', split - 28);
    label(c, '六臂裂阵 · 六道魔爪雷刃横扫全军', center, 440, 13.5, gold, split - 28);
    label(c, '冥轮噬元 · 旋转冥轮汲魂噬怒回血', center, 470, 13.5, '#dfb9ff', split - 28);
    label(c, '攻击 62,500 · 减伤 32% · 5倍血量 · 半血狂暴', center, 499, 12, teal, split - 28);
    if (!live || status) {
      label(c, status || '正在连接', x + w / 2, 260, 17, pale, w - 36);
      button(c, '重新连接', x + w / 2 - 65, 306, 130, 40, enter);
      return;
    }
    if (room) {
      label(c, '队伍 ' + room, x + 19, 104, 21, gold, 180, 'left');
      label(c, live.members.length + ' / 5 位主公', right - 18, 105, 15, pale, 140, 'right');
      for (let i = 0; i < 5; i++) {
        const member = live.members[i], y = 133 + 60 * i;
        panel(c, x + 14, y, w - 28, 53, i === live.side ? '#53341e' : '#35221b', i === live.side ? gold : '#6f4d30');
        if (!member) {
          label(c, '虚位以待', x + w / 2, y + 27, 15, '#bf9d78', 120);
          continue;
        }
        const size = Math.min(36, Math.floor((w - 242) / 6));
        label(c, member.lineup.name, x + 25, y + 18, 15, pale, 102, 'left');
        label(c, (i ? '队员' : '队长') + (live.side === i ? ' · 我' : ''), x + 25, y + 38, 12, banners[i], 100, 'left');
        formation(c, member.lineup, x + 136, y + (53 - size) / 2, size);
        label(c, !member.online ? '离线' : member.ready ? '已准备' : '待准备', right - 26, y + 26, 14,
          member.ready && member.online ? teal : '#f6ac82', 58, 'right');
      }
      const ready = live.members[live.side].ready;
      const waiting = live.members.some(m => !m.online || !m.ready);
      label(c, '随机战场 · 主将与神兽群英混战', x + 18, 471, 14, pale, w - 203, 'left');
      if (live.side === 0) {
        button(c, waiting ? '等待准备' : '全队开战', right - 172, 448, 154, 48, () => send('start'), true, waiting);
      } else {
        button(c, ready ? '取消准备' : '准备出战', right - 172, 448, 154, 48, () => send('ready', ready ? 0 : 1), !ready);
      }
      return;
    }
    label(c, '可加入队伍', x + 20, 104, 20, gold, 150, 'left');
    button(c, '按房号加入', x + 145, 86, 110, 34, joinByCode);
    if (live.pages > 1) {
      button(c, '‹', right - 164, 86, 40, 32, () => send('page', live.page - 1), false, live.page === 0);
      label(c, (live.page + 1) + ' / ' + live.pages, right - 92, 103, 14, pale, 58);
      button(c, '›', right - 58, 86, 40, 32, () => send('page', live.page + 1), false, live.page === live.pages - 1);
    }
    if (!live.rooms.length) {
      label(c, '暂无待战队伍', x + w / 2, 224, 19, pale, w - 20);
      label(c, '可单人开战，也可等候队友加入', x + w / 2, 260, 14, '#cca879', w - 30);
    }
    live.rooms.forEach((row, i) => {
      const y = 130 + 60 * i;
      panel(c, x + 14, y, w - 28, 52, '#3e291e', '#765332');
      label(c, row.leader, x + 26, y + 18, 16, pale, w - 229, 'left');
      label(c, '队伍 ' + row.code, x + 26, y + 38, 12, '#ceaa78', 140, 'left');
      label(c, row.size + ' / 5', right - 150, y + 26, 15, teal, 68);
      button(c, '加入', right - 105, y + 8, 81, 36, () => send('join', 0, row.code));
    });
    const formSize = Math.min(44, Math.floor((w - 318) / 6));
    label(c, '我的出战阵容', x + 18, 471, 15, gold, 110, 'left');
    formation(c, live.me, x + 136, Math.round(471 - formSize / 2), formSize);
    button(c, '创建队伍', right - 172, 447, 154, 48, () => send('create'), true);
  }

  // ==================== 群英混战动态走位（确保贴身肉搏且绝不被 BOSS 衣摆遮挡！） ====================
  function buildFormationLayout(b, left, width, bx, tick, t) {
    const count = b.sides.length;
    const placements = [];
    const squadSum = Array.from({ length: count }, () => ({ x: 0, y: 0, n: 0 }));
    const chargeIn = Math.min(1, Math.max(0, tick / 15));
    const easeCharge = 1 - Math.pow(1 - chargeIn, 3);

    for (let i = 0; i < count; i++) {
      const squad = b.sides[i];
      const lineup = live.members[i].lineup;
      squad.units.forEach((state, slot) => {
        if (state.hp <= 0) return;
        const f = lineup.units[slot];
        const cfg = (f.beast ? App.Config.BEASTS : App.Config.GENERALS)[f.id] || {};
        const profile = !f.beast && App.Config.resolveGeneralCombatProfile && App.Config.resolveGeneralCombatProfile(f.id);
        const atkStyle = (profile && profile.atkStyle) || 'cleave';
        const isRanged = !f.beast && (atkStyle === 'bow' || atkStyle === 'fan' || cfg.troopId === 'archer' || cfg.troopId === 'mage');

        const seed = (i * 13 + slot * 7 + 1) * 1.6180339;
        const h1 = Math.sin(seed * 19.3) * 0.5 + 0.5;
        const h2 = Math.cos(seed * 31.7) * 0.5 + 0.5;
        const h3 = Math.sin(seed * 47.1);

        const baseAngle = -1.12 + h1 * 2.24;
        const ang = Math.max(-1.18, Math.min(1.18, baseAngle));

        // 严格保持在 BOSS 左侧身前清晰交战区（距 BOSS 中心至少 190px），脚踏实地稳固交锋，不再上下摇摆
        const minR = f.beast ? 192 : (isRanged ? 290 : 196);
        const maxR = f.beast ? 250 : (isRanged ? Math.min(480, bx - left - 60) : 335);
        const rad = minR + h2 * Math.max(36, maxR - minR);

        const age = state.action ? tick - state.action : 99;
        const atkAnim = age >= 0 && age < 6 ? age / 6 : 0;
        const lunge = Math.sin(atkAnim * Math.PI) * (isRanged ? 8 : 22);
        const hitAge = state.hit ? tick - state.hit : 99;
        const knockback = hitAge >= 0 && hitAge < 4 ? (1 - hitAge / 4) * 16 : 0;

        const bossCenterY = 290;
        const targetX = bx - Math.cos(ang) * rad + lunge - knockback;
        const targetY = bossCenterY + Math.sin(ang) * Math.min(104, rad * 0.44);

        const startX = left + 36 + h1 * 64;
        const startY = 195 + h2 * 175;
        const rawX = startX + (targetX - startX) * easeCharge;
        const rawY = startY + (targetY - startY) * easeCharge;

        const px = Math.max(left + 44, Math.min(bx - 184, rawX));
        const py = Math.max(166, Math.min(386, rawY));

        squadSum[i].x += px;
        squadSum[i].y += py;
        squadSum[i].n += 1;

        placements.push({ sideIdx: i, slot, state, f, cfg, profile, isRanged, atkAnim, age, lineup, squad, px, py, h3 });
      });
    }

    const squadAnchors = squadSum.map((s, i) => ({
      x: s.n ? s.x / s.n : left + width * 0.45,
      y: s.n ? s.y / s.n : 285 + (i - 2) * 28,
      alive: s.n > 0,
    }));

    placements.sort((a, b2) => a.py - b2.py);
    return { squadAnchors, placements };
  }

  function drawBattleEmbers(c, left, width, t, enraged) {
    c.save();
    for (let i = 0; i < 24; i++) {
      const seed = i * 2.39996;
      const life = ((t * (0.15 + (i % 5) * 0.03) + seed) % 1);
      const x = left + ((Math.sin(seed * 17.3) * 0.5 + 0.5) * width) + Math.sin(t * 1.4 + i) * 18;
      const y = 415 - life * 350;
      const alpha = Math.sin(life * Math.PI) * (enraged ? 0.78 : 0.48);
      c.globalAlpha = alpha;
      c.fillStyle = i % 3 === 0 ? '#fde047' : (enraged ? '#ff4d4f' : '#fb923c');
      c.beginPath();
      c.arc(x, y, 1.5 + (i % 3) * 0.9, 0, tau);
      c.fill();
    }
    c.restore();
  }

  function drawSquadGroundAuras(c, b, squadAnchors, placements, tick, t) {
    squadAnchors.forEach((anc, i) => {
      if (!anc.alive) return;
      const isEyeTarget = b.cast && b.cast.key === 'EYE' && b.cast.target === i;
      if (!isEyeTarget) return;
      const charge = Math.min(1, Math.max(0, (tick - b.cast.start) / Math.max(1, b.cast.impact - b.cast.start)));
      c.save();
      c.translate(anc.x, anc.y);
      c.scale(1, 0.38);
      const pulse = 0.65 + 0.35 * Math.sin(t * 16);
      const g = c.createRadialGradient(0, 0, 10, 0, 0, 118);
      g.addColorStop(0, 'rgba(239, 68, 68, 0.50)');
      g.addColorStop(0.7, 'rgba(185, 28, 28, 0.25)');
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      c.fillStyle = g;
      c.beginPath();
      c.arc(0, 0, 118, 0, tau);
      c.fill();
      c.rotate(-t * 2.6);
      c.strokeStyle = '#ff4d4f';
      c.lineWidth = 3.5 * pulse;
      c.beginPath();
      c.arc(0, 0, 102 - charge * 18, 0, tau);
      c.stroke();
      for (let k = 0; k < 4; k++) {
        const a = (k * Math.PI) / 2;
        c.beginPath();
        c.moveTo(Math.cos(a) * 54, Math.sin(a) * 54);
        c.lineTo(Math.cos(a) * 114, Math.sin(a) * 114);
        c.stroke();
      }
      c.restore();
    });

    placements.forEach((p) => {
      if (p.squad.guardUntil <= tick) return;
      const r = p.f.beast ? 38 : 27;
      c.save();
      const dome = c.createRadialGradient(p.px, p.py - 22, 4, p.px, p.py - 20, r);
      dome.addColorStop(0, 'rgba(94, 234, 212, 0.06)');
      dome.addColorStop(0.72, 'rgba(45, 212, 191, 0.22)');
      dome.addColorStop(1, 'rgba(153, 246, 228, 0.62)');
      c.fillStyle = dome;
      c.beginPath();
      c.arc(p.px, p.py - 20, r, 0, tau);
      c.fill();
      c.strokeStyle = 'rgba(153, 246, 228, 0.85)';
      c.lineWidth = 1.6;
      c.stroke();
      c.restore();
    });
  }

  function drawJaggedBolt(c, x1, y1, x2, y2, seed, amp, color, width) {
    const segs = 8;
    c.save();
    c.strokeStyle = color;
    c.lineWidth = width;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(x1, y1);
    const dx = x2 - x1, dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len;
    for (let s = 1; s < segs; s++) {
      const f = s / segs;
      const off = Math.sin(seed * 13.7 + s * 4.3) * amp * Math.sin(f * Math.PI);
      c.lineTo(x1 + dx * f + nx * off, y1 + dy * f + ny * off);
    }
    c.lineTo(x2, y2);
    c.stroke();
    c.restore();
  }

  // ==================== 史诗级 BOSS「魔.诡异」三大独一无二原画技能特效 ====================
  function drawBossSkillDomainAndVfx(c, b, squadAnchors, left, width, bx, tick, t) {
    if (!b.cast) return;
    const cast = b.cast;
    const isImpact = tick >= cast.impact;
    const charge = Math.min(1, Math.max(0, (tick - cast.start) / Math.max(1, cast.impact - cast.start)));
    const p = isImpact ? Math.min(1, (tick - cast.impact) / 14) : 0;
    const fade = isImpact ? Math.max(0, 1 - p) : charge;
    const cx = left + width / 2;
    const eyeArt = App.Assets && App.Assets.get ? App.Assets.get('vfx_raid_eye') : null;
    const armsArt = App.Assets && App.Assets.get ? App.Assets.get('vfx_raid_arms') : null;
    const wheelArt = App.Assets && App.Assets.get ? App.Assets.get('vfx_raid_wheel') : null;

    // 1. 全屏魔域降临（技能蓄力末期与命中爆发时压暗全场，配合白炽冲击闪屏）
    const domainAlpha = isImpact ? fade * 0.62 : Math.max(0, (charge - 0.25) * 0.52);
    if (domainAlpha > 0.02) {
      c.save();
      c.fillStyle = cast.key === 'WHEEL'
        ? `rgba(26, 6, 46, ${domainAlpha})`
        : (cast.key === 'ARMS' ? `rgba(34, 8, 22, ${domainAlpha})` : `rgba(36, 4, 8, ${domainAlpha})`);
      App.Platform.fillScreen(c);
      if (isImpact && p < 0.20) {
        c.fillStyle = cast.key === 'WHEEL'
          ? `rgba(216, 180, 254, ${(0.20 - p) * 1.6})`
          : `rgba(255, 225, 165, ${(0.20 - p) * 1.8})`;
        App.Platform.fillScreen(c);
      }
      c.restore();
    }

    // 2. 霸气毛笔书法绝技敕令横幅（爆发期中上空闪耀）
    if (isImpact && p < 0.88) {
      const ba = Math.sin(Math.min(1, p / 0.88) * Math.PI);
      const scalePop = p < 0.14 ? (1.42 - p * 3.0) : 1;
      const calliCol = cast.key === 'EYE' ? '#ff4d4f' : (cast.key === 'ARMS' ? '#fbbf24' : '#d8b4fe');
      c.save();
      c.globalAlpha = ba * 0.96;
      c.translate(cx, 134);
      c.scale(scalePop, scalePop);
      const bgG = c.createLinearGradient(-250, 0, 250, 0);
      bgG.addColorStop(0, 'rgba(0,0,0,0)');
      bgG.addColorStop(0.18, 'rgba(18, 4, 12, 0.88)');
      bgG.addColorStop(0.82, 'rgba(18, 4, 12, 0.88)');
      bgG.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = bgG;
      c.fillRect(-250, -26, 500, 52);
      c.strokeStyle = calliCol;
      c.lineWidth = 2.2;
      c.beginPath(); c.moveTo(-185, -26); c.lineTo(185, -26); c.moveTo(-185, 26); c.lineTo(185, 26); c.stroke();
      c.shadowColor = calliCol;
      c.shadowBlur = 22;
      c.font = 'bold 28px "STKaiti", "PingFang SC", serif';
      c.fillStyle = '#fffbeb';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(`✦ 魔 域 · ${cast.name.split('').join(' ')} ✦`, 0, 1);
      c.restore();
    }

    const eyeOriginX = bx - 22;
    const eyeOriginY = 178;

    if (cast.key === 'EYE') {
      // ★ 诡瞳索命：专属手绘深渊血瞳原画裂空睁开 + 灭世血金雷柱贯日打击！
      const tgtIdx = cast.target >= 0 && cast.target < squadAnchors.length ? cast.target : 0;
      const anc = squadAnchors[tgtIdx];
      if (!anc) return;
      const blocked = b.sides[tgtIdx] && b.sides[tgtIdx].guardUntil > tick;
      const tx = anc.x;
      const ty = anc.y - 16;

      c.save();
      if (!isImpact) {
        // 蓄力：手绘深渊血瞳原画在 BOSS 上空缓缓裂空睁开（彻底替换粗糙椭圆！）
        const sz = 160 + charge * 130;
        c.save();
        c.globalCompositeOperation = 'lighter';
        c.globalAlpha = 0.25 + charge * 0.75;
        if (eyeArt) {
          c.drawImage(eyeArt, eyeOriginX - sz / 2, eyeOriginY - sz / 2, sz, sz);
        }
        c.restore();

        // 血链锁定射线直指目标队伍
        c.globalAlpha = 0.32 + charge * 0.62;
        c.strokeStyle = '#ff4d4f';
        c.lineWidth = 2.2 + charge * 3.2;
        c.setLineDash([16, 8]);
        c.lineDashOffset = -t * 140;
        c.beginPath();
        c.moveTo(eyeOriginX, eyeOriginY);
        c.lineTo(tx, ty);
        c.stroke();
        c.setLineDash([]);
      } else {
        const beamEndX = blocked ? tx + 62 : tx;
        const beamEndY = blocked ? ty - 6 : ty;

        // 1. 巨型手绘深渊血瞳原画在苍穹怒睁 + 命中点爆裂魔眼法阵
        c.save();
        c.globalCompositeOperation = 'lighter';
        if (eyeArt) {
          const skySz = 310 + p * 75;
          c.globalAlpha = fade * 0.96;
          c.drawImage(eyeArt, eyeOriginX - skySz / 2, eyeOriginY - skySz / 2, skySz, skySz);
          const hitSz = 240 + p * 120;
          c.globalAlpha = fade * 0.85;
          c.drawImage(eyeArt, beamEndX - hitSz / 2, beamEndY - hitSz / 2, hitSz, hitSz);
        }
        c.restore();

        // 2. 68px 灭世血金光柱 + 4 道锯齿天雷
        c.globalAlpha = fade;
        c.lineCap = 'round';
        c.strokeStyle = blocked ? 'rgba(45, 212, 191, 0.58)' : 'rgba(220, 38, 38, 0.68)';
        c.lineWidth = (68 + 16 * Math.sin(p * 26)) * fade;
        c.beginPath(); c.moveTo(eyeOriginX, eyeOriginY); c.lineTo(beamEndX, beamEndY); c.stroke();
        c.strokeStyle = blocked ? '#5eead4' : '#f97316';
        c.lineWidth = 28 * fade;
        c.beginPath(); c.moveTo(eyeOriginX, eyeOriginY); c.lineTo(beamEndX, beamEndY); c.stroke();
        c.strokeStyle = '#ffffff';
        c.lineWidth = 11 * fade;
        c.beginPath(); c.moveTo(eyeOriginX, eyeOriginY); c.lineTo(beamEndX, beamEndY); c.stroke();

        for (let k = 0; k < 4; k++) {
          drawJaggedBolt(c, eyeOriginX, eyeOriginY, beamEndX, beamEndY, t * 6 + k * 1.9, 36 - k * 4, k % 2 ? '#fde047' : (blocked ? '#99f6e4' : '#ff4d4f'), (3.5 - k * 0.5) * fade);
        }

        // 双重冲击波与溅射火花
        const blastR = 38 + p * 175;
        c.strokeStyle = blocked ? '#5eead4' : '#ff4d4f';
        c.lineWidth = 7 * fade;
        c.beginPath(); c.arc(beamEndX, beamEndY, blastR, 0, tau); c.stroke();
      }
      c.restore();
      return;
    }

    if (cast.key === 'ARMS') {
      // ★ 六臂裂阵：3 连发全屏级手绘六道魔爪紫电裂空原画风暴横扫战场！
      c.save();
      if (!isImpact) {
        if (armsArt) {
          c.globalCompositeOperation = 'lighter';
          c.globalAlpha = 0.14 + charge * 0.34;
          const pw = width * 0.72;
          const ph = pw * 0.56;
          c.drawImage(armsArt, cx - pw / 2 + (1 - charge) * 60, 275 - ph / 2, pw, ph);
        }
      } else {
        c.globalCompositeOperation = 'lighter';
        for (let wave = 0; wave < 3; wave++) {
          const delay = wave * 0.16;
          const lp = Math.max(0, Math.min(1, (p - delay) / 0.58));
          if (lp <= 0 || lp >= 1) continue;
          const lf = Math.sin(lp * Math.PI);
          const sw = width * (0.76 + lp * 0.16);
          const sh = sw * 0.56;
          const sx = (bx - sw * 0.35) - lp * (width * 0.42);
          const sy = 278 + (wave - 1) * 32 - sh / 2;

          c.save();
          c.globalAlpha = lf * 0.96;
          c.translate(sx + sw / 2, sy + sh / 2);
          c.rotate((wave - 1) * 0.14);
          if (armsArt) {
            c.drawImage(armsArt, -sw / 2, -sh / 2, sw, sh);
          }
          c.restore();
        }
      }
      c.restore();
      return;
    }

    if (cast.key === 'WHEEL') {
      // ★ 冥轮噬元：520px 巨型手绘紫金古铜冥轮原画高速旋转降临 + 全场吸魂洪流！
      c.save();
      const drainX = bx - 10;
      const drainY = 235;
      if (!isImpact) {
        c.save();
        c.globalCompositeOperation = 'lighter';
        c.translate(drainX, drainY);
        c.rotate(t * (1.2 + charge * 2.5));
        c.globalAlpha = 0.25 + charge * 0.65;
        const sz = 260 + charge * 150;
        if (wheelArt) c.drawImage(wheelArt, -sz / 2, -sz / 2, sz, sz);
        c.restore();
      } else {
        // 1. 巨型旋转手绘冥轮原画
        c.save();
        c.globalCompositeOperation = 'lighter';
        c.translate(drainX, drainY);
        c.rotate(t * 3.8);
        c.globalAlpha = fade * 0.98;
        const sz = 440 + p * 120;
        if (wheelArt) c.drawImage(wheelArt, -sz / 2, -sz / 2, sz, sz);
        c.restore();

        // 2. 全场紫金吸魂能量洪流与魂珠倒灌入冥轮中心
        squadAnchors.forEach((anc, idx) => {
          if (b.sides[idx] && b.sides[idx].guardUntil > tick) return;
          for (let s = 0; s < 4; s++) {
            const sp = Math.max(0, Math.min(1, p * 1.3 - s * 0.1));
            const sx = anc.x + (s - 1.5) * 36;
            const sy = anc.y - 16 + (s % 2 ? -18 : 14);
            const curX = sx + (drainX - sx) * sp;
            const curY = sy + (drainY - sy) * sp - Math.sin(sp * Math.PI) * (76 + s * 16);
            c.globalAlpha = Math.sin(sp * Math.PI) * 0.95;
            c.strokeStyle = s % 2 ? '#e879f9' : '#fde047';
            c.lineWidth = 7.5 * fade;
            c.beginPath();
            c.moveTo(sx, sy);
            c.quadraticCurveTo((sx + drainX) / 2, Math.min(sy, drainY) - 82, curX, curY);
            c.stroke();
            const og = c.createRadialGradient(curX, curY, 2, curX, curY, 20);
            og.addColorStop(0, '#ffffff');
            og.addColorStop(0.45, '#d8b4fe');
            og.addColorStop(1, 'rgba(168, 85, 247, 0)');
            c.fillStyle = og;
            c.beginPath();
            c.arc(curX, curY, 20, 0, tau);
            c.fill();
          }
        });
      }
      c.restore();
    }
  }

  function drawAlliedAttackVfx(c, placements, bx, tick) {
    c.save();
    placements.forEach((p) => {
      const age = p.state.action ? tick - p.state.action : 99;
      if (age < 0 || age >= 4.2) return;
      const prog = Math.min(1, age / 3.2);
      const col = p.f.beast ? teal : (p.sideIdx === live.side ? gold : banners[(p.sideIdx % 4) + 1]);
      const startX = p.px + 20;
      const startY = p.py - 26;
      const endX = bx - 36 + Math.sin(p.sideIdx * 3 + p.slot * 5) * 32;
      const endY = 240 + Math.cos(p.sideIdx * 2 + p.slot * 4) * 56;
      const arcH = p.f.beast ? 52 : 34;

      const cx = startX + (endX - startX) * prog;
      const cy = startY + (endY - startY) * prog - Math.sin(prog * Math.PI) * arcH;

      if (prog < 0.92) {
        const prevP = Math.max(0, prog - 0.24);
        const px0 = startX + (endX - startX) * prevP;
        const py0 = startY + (endY - startY) * prevP - Math.sin(prevP * Math.PI) * arcH;

        const g = c.createLinearGradient(px0, py0, cx, cy);
        g.addColorStop(0, 'rgba(255,255,255,0)');
        g.addColorStop(1, col);
        c.strokeStyle = g;
        c.lineWidth = p.f.beast ? 5.5 : 3.2;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(px0, py0);
        c.lineTo(cx, cy);
        c.stroke();

        c.fillStyle = '#ffffff';
        c.beginPath();
        c.arc(cx, cy, p.f.beast ? 4.5 : 2.8, 0, tau);
        c.fill();
      } else {
        const hp = (age - 2.9) / 1.3;
        const fade = Math.max(0, 1 - hp);
        c.globalAlpha = fade;
        c.strokeStyle = col;
        c.lineWidth = 2.6 * fade;
        c.beginPath();
        c.arc(endX, endY, 12 + hp * (p.f.beast ? 38 : 24), 0, tau);
        c.stroke();
        for (let k = 0; k < 4; k++) {
          const a = k * (Math.PI / 2) + 0.4;
          c.beginPath();
          c.moveTo(endX + Math.cos(a) * 5, endY + Math.sin(a) * 5);
          c.lineTo(endX + Math.cos(a) * (18 + hp * 18), endY + Math.sin(a) * (18 + hp * 18));
          c.stroke();
        }
      }
    });
    c.restore();
  }

  // ==================== 主线关卡同款：暖色羊皮纸底部战术操作台 + 右侧内嵌伤害榜 ====================
  function controls(c, b, left, width, tick) {
    const mine = b.sides[live.side];
    const lineup = live.members[live.side].lineup;
    const right = left + width;
    const wait = Math.max(0, Math.ceil((mine.guardReady - b.tick) / 10));
    const dangerNow = !!(b.cast && b.cast.impact > b.tick && (b.cast.target < 0 || b.cast.target === live.side) && !wait);

    // 1. 底栏上方贴边战术控制条（对齐主线关卡的「武将待命 / 进攻 / 自动大招」胶囊条风格）
    const barY = 402;
    button(c, mine.auto ? '自动大招：开' : '自动大招：关', left + 6, barY, 118, 28,
      () => send('auto', mine.auto ? 0 : 1), mine.auto);

    if (dangerNow) {
      c.save();
      UI.roundRect(c, left + 130, barY - 3, 142, 34, 9);
      c.fillStyle = 'rgba(250, 204, 21, 0.35)';
      c.fill();
      c.strokeStyle = '#fde047';
      c.lineWidth = 2;
      c.stroke();
      c.restore();
    }
    UI.drawButton(c, left + 134, barY, 134, 28, mine.guardUntil > b.tick ? '🛡 护阵生效中' : wait ? `🛡 护阵 (${wait}s)` : '🛡 开启护阵', {
      r: 7,
      grad: mine.guardUntil > b.tick ? ['#0f766e', '#115e59'] : (dangerNow ? ['#dc2626', '#991b1b'] : ['#b45309', '#78350f']),
      border: dangerNow ? '#fef08a' : '#fde68a',
      fontSize: 12,
      disabled: wait > 0,
    }, () => send('guard'));

    // 2. 底部宣纸鎏金主底座（与主线关卡 battleScene 底部完全统一的视觉语言！）
    const dockY = 434;
    const dockH = 98;
    UI.drawPanel(c, left, dockY, width, dockH, { r: 12, bg: '#f4e6c4', border: '#7c4a21', lineWidth: 2.2 });

    // 右侧内嵌伤害排行面板（类似主线关卡右下角小地图的位置）
    const dpsW = Math.min(248, Math.max(190, Math.floor(width * 0.27)));
    const dpsX = right - dpsW - 8;
    const dpsY = dockY + 6;
    const dpsH = dockH - 12;
    UI.drawPanel(c, dpsX, dpsY, dpsW, dpsH, { r: 8, bg: '#c9ad7c', border: '#7c4a21', lineWidth: 1.4 });

    const maxDmg = Math.max(1, ...b.sides.map((s) => s.damage || 0));
    const sortedSides = b.sides.map((s, idx) => ({ s, idx })).sort((a, d) => (d.s.damage || 0) - (a.s.damage || 0));
    const showCnt = Math.min(4, sortedSides.length);
    const rowH = Math.floor((dpsH - 22) / Math.max(1, showCnt));
    label(c, '⚔ 实时伤害榜', dpsX + 10, dpsY + 11, 11, '#451a03', 110, 'left');
    label(c, b.sides.length + ' 队参战', dpsX + dpsW - 10, dpsY + 11, 10.5, '#78350f', 80, 'right');

    sortedSides.slice(0, showCnt).forEach(({ s, idx }, rank) => {
      const ry = dpsY + 20 + rank * rowH;
      const isMe = idx === live.side;
      const blocked = s.guardUntil > tick;
      const pct = Math.min(1, (s.damage || 0) / maxDmg);
      c.save();
      UI.roundRect(c, dpsX + 6, ry + 1, dpsW - 12, rowH - 3, 4);
      c.fillStyle = isMe ? 'rgba(180, 83, 9, 0.24)' : 'rgba(69, 26, 3, 0.14)';
      c.fill();
      if (pct > 0.01) {
        UI.roundRect(c, dpsX + 6, ry + 1, Math.max(6, (dpsW - 12) * pct), rowH - 3, 4);
        c.fillStyle = isMe ? 'rgba(217, 119, 6, 0.50)' : 'rgba(120, 53, 15, 0.30)';
        c.fill();
      }
      c.restore();
      const nm = (isMe ? '我·' : '') + live.members[idx].lineup.name;
      label(c, `${rank + 1}.${nm}`, dpsX + 10, ry + rowH / 2, 10.5, isMe ? '#7c2d12' : '#451a03', dpsW - 90, 'left');
      const dmgTxt = blocked ? '护阵中' : (s.damage >= 10000 ? (s.damage / 10000).toFixed(1) + '万' : String(s.damage));
      label(c, dmgTxt, dpsX + dpsW - 10, ry + rowH / 2, 10.5, blocked ? '#0f766e' : '#7c2d12', 74, 'right');
    });

    // 3. 左侧 6 格主线同款大头像竖版武将/神兽卡（满怒金光闪耀「全屏大招!」）
    const cardsAreaW = dpsX - (left + 10) - 8;
    const cardGap = 7;
    const cardW = Math.min(92, Math.floor((cardsAreaW - cardGap * 5) / 6));
    const cardH = dockH - 12;
    mine.units.forEach((u, slot) => {
      const f = lineup.units[slot];
      const cx0 = left + 10 + slot * (cardW + cardGap);
      const cy0 = dockY + 6;
      const alive = u.hp > 0;
      const ready = alive && u.rage >= 100;
      const cfg = (f.beast ? App.Config.BEASTS : App.Config.GENERALS)[f.id];

      UI.drawPanel(c, cx0, cy0, cardW, cardH, {
        r: 9,
        bg: !alive ? '#574c43' : (ready ? '#9a3412' : '#3d2415'),
        border: ready ? '#fde047' : (f.beast ? '#2dd4bf' : '#a16207'),
        lineWidth: ready ? 2.6 : 1.6,
      });

      const pSz = Math.min(cardW - 10, 52);
      const px0 = cx0 + Math.round((cardW - pSz) / 2);
      c.save();
      if (!alive) c.globalAlpha = 0.38;
      portrait(c, f, px0, cy0 + 4, pSz);
      c.restore();

      if (!alive) {
        label(c, '已战死', cx0 + cardW / 2, cy0 + 30, 11.5, '#fca5a5', cardW - 8);
      } else {
        // 血条
        UI.drawBar(c, cx0 + 5, cy0 + pSz + 6, cardW - 10, 7, u.hp / 100, u.hp < 25 ? '#ef4444' : '#22c55e', '#1c1917');
        // 怒气条
        UI.drawBar(c, cx0 + 5, cy0 + pSz + 15, cardW - 10, 4.5, u.rage / 100, ready ? '#fde047' : '#f59e0b', '#1c1917');
      }

      if (ready) {
        c.save();
        UI.roundRect(c, cx0 + 4, cy0 + cardH - 19, cardW - 8, 16, 4);
        c.fillStyle = '#d97706';
        c.fill();
        c.restore();
        label(c, '全屏大招!', cx0 + cardW / 2, cy0 + cardH - 10.5, 10.5, '#fef08a', cardW - 8);
        UI.addHit(cx0, cy0, cardW, cardH, () => send('skill', slot));
      } else {
        label(c, cfg ? cfg.name : f.id, cx0 + cardW / 2, cy0 + cardH - 10, 11, alive ? (f.beast ? teal : '#fef3c7') : '#d6d3d1', cardW - 8);
      }
    });
  }

  function result(c, b, cx) {
    const vp = App.Platform.getViewport ? App.Platform.getViewport() : { left: 0, top: 0, width: 960, height: 540 };
    c.fillStyle = 'rgba(10, 6, 16, 0.78)';
    App.Platform.fillScreen(c);
    UI.addHit(vp.left, vp.top, vp.width, vp.height, () => {}, { silent: true });
    panel(c, cx - 240, 57, 480, 426, '#28181bfa', gold, 12);
    const won = b.result === 'victory';
    label(c, won ? '讨 伐 成 功' : b.result === 'timeout' ? '讨伐超时' : '全军败退', cx, 98, 28, gold, 330);
    label(c, '魔 · 诡 异     ' + (b.tick / 10).toFixed(1) + ' 秒', cx, 135, 16, pale, 360);
    b.sides.map((side, i) => ({ i, damage: side.damage })).sort((a, d) => d.damage - a.damage)
      .forEach(({ i, damage }, rank) => {
        const y = 175 + rank * 32;
        label(c, (rank + 1) + '   ' + live.members[i].lineup.name, cx - 198, y, 15, i === live.side ? gold : pale, 177, 'left');
        label(c, damage.toLocaleString() + ' 伤害', cx + 196, y, 15, teal, 190, 'right');
      });
    label(c, won ? loot : '本场未获得奖励', cx, 354, 16, gold, 415);
    button(c, '离开队伍', cx - 204, 402, 153, 48, () => send('leave'), false, claimBusy);
    const retryClaim = won && !claimBusy && lastClaim !== b.id;
    button(c, retryClaim ? '重试领取' : live.returned ? '等待队友' : '留队再战', cx - 27, 402, 231, 48,
      () => retryClaim ? claim(b.id) : send('again'), true, claimBusy || live.returned);
  }

  function fight(c, b, left, width) {
    const nowMs = Date.now();
    const dt = Math.min(0.08, Math.max(0.008, (nowMs - (lastRenderMs || nowMs)) / 1000));
    lastRenderMs = nowMs;

    // 推进飘字与原画大招动画
    for (let i = floatTexts.length - 1; i >= 0; i--) {
      const ft = floatTexts[i];
      ft.life -= dt;
      ft.x += ft.vx * dt;
      ft.y += ft.vy * dt;
      ft.vy *= 0.94;
      if (ft.life <= 0) floatTexts.splice(i, 1);
    }
    for (let i = activeHeroVfx.length - 1; i >= 0; i--) {
      activeHeroVfx[i].life -= dt;
      if (activeHeroVfx[i].life <= 0) activeHeroVfx.splice(i, 1);
    }

    const tick = b.tick + Math.max(0, Math.min(1, (nowMs - lastFrame) / 100));
    const t = tick / 10;
    const cx = left + width / 2;
    const bx = left + width * 0.835;
    const enraged = b.hp * 2 < b.maxHp;
    const W = App.Platform.LOGICAL_W || 960;
    const safe = App.Platform.getSafeBounds ? App.Platform.getSafeBounds() : { topBarRight: left + width };

    // 技能命中时的强力震屏反馈
    const impactShake = (b.cast && tick >= b.cast.impact && tick - b.cast.impact < 9)
      ? Math.max(0, 1 - (tick - b.cast.impact) / 9) * 8.5
      : 0;

    c.save();
    if (impactShake > 0.2) {
      c.translate(Math.sin(t * 105) * impactShake, Math.cos(t * 88) * impactShake * 0.65);
    }

    UI.drawSceneBackdrop(c, [b.stage.map, 'bg_battle'], {
      alpha: 1, baseColor: '#26182c', topTint: '#120a18b8', midTint: '#140f1e30', botTint: '#201020a8',
    });

    // 1. 战场火星与我方绝技底层法相
    drawBattleEmbers(c, left, width, t, enraged);
    if (App.SkillVFX && App.SkillVFX.renderBackdrop) {
      activeHeroVfx.forEach((fx) => { if (fx.life > 0) App.SkillVFX.renderBackdrop(c, fx, 0, W); });
    }

    // 2. 构建群英混战动态走位并绘制锁定/护阵光环
    const { squadAnchors, placements } = buildFormationLayout(b, left, width, bx, tick, t);
    drawSquadGroundAuras(c, b, squadAnchors, placements, tick, t);

    // 3. 全新手绘暗黑魔神「魔·诡异」BOSS + 真实普攻前扑挥斩动画 & 动态法阵与冥轮特效
    const swingAge = tick - bossSwingTick;
    const bossSwingAnim = (swingAge >= 0 && swingAge < 8) ? swingAge / 8 : 0;
    App.RaidBoss.draw(c, bx, 396, Math.min(1.02, width / 880), t, b.cast, tick, enraged, bossSwingAnim);

    // 4. 按纵深由远及近绘制混战中的所有名将与神兽 + 主线同款头顶铭牌！
    const baseUnitScale = b.sides.length >= 4 ? 0.68 : b.sides.length === 3 ? 0.80 : 0.94;
    placements.forEach((p) => {
      const depthScale = 0.86 + 0.26 * Math.max(0, Math.min(1, (p.py - 165) / 225));
      const scale = baseUnitScale * depthScale * (p.f.beast ? 0.68 : 1);
      const mine = p.sideIdx === live.side;
      const col = mine ? gold : banners[(p.sideIdx % 4) + 1];

      if (mine) {
        c.save();
        c.translate(p.px, p.py + 2);
        c.scale(1, 0.32);
        c.strokeStyle = p.f.beast ? 'rgba(120, 233, 207, 0.82)' : 'rgba(255, 219, 134, 0.78)';
        c.lineWidth = 2.2;
        c.beginPath();
        c.arc(0, 0, p.f.beast ? 30 : 22, 0, tau);
        c.stroke();
        c.restore();
      }

      const unit = {
        id: p.f.id, kind: p.f.beast ? 'beast' : 'general', uid: p.sideIdx * 10 + p.slot + 1, side: 'player',
        hp: p.state.hp, maxHp: 100, name: p.cfg.name || p.f.id, alive: true, cfg: p.cfg, beastCfg: p.cfg,
        x: 0, y: 0, facing: 1, rage: p.state.rage, runPhase: t * 11 + p.slot + p.sideIdx * 1.3,
        atkStyle: (p.profile && p.profile.atkStyle) || 'cleave', atkProg: p.atkAnim, isMounted: true,
        battleSpec: p.cfg.battleSpec, spriteKey: (p.profile && p.profile.spriteKey) || 'battle_gen_' + p.f.id,
        flash: p.state.hit && tick - p.state.hit < 3 ? 0.65 : 0, castAnim: 0,
      };
      c.save();
      c.translate(p.px, p.py);
      c.scale(scale, scale);
      if (p.f.beast) App.Sprites.drawGiantBeastSprite(c, unit, t, []);
      else App.Sprites.drawMountedGeneral(c, unit, t, []);
      c.restore();

      // 近战贴身刀光弧
      if (!p.isRanged && p.age >= 0 && p.age < 3.5) {
        const sp = p.age / 3.5;
        const sf = Math.sin(sp * Math.PI);
        c.save();
        c.translate(p.px + 22, p.py - 22);
        c.rotate(-0.4 + p.h3 * 0.5);
        c.globalAlpha = sf * 0.88;
        c.strokeStyle = p.f.beast ? teal : col;
        c.lineWidth = (p.f.beast ? 6.5 : 3.8) * sf;
        c.lineCap = 'round';
        c.beginPath();
        c.arc(0, 0, p.f.beast ? 32 : 22, -1.1, 1.0);
        c.stroke();
        c.restore();
      }

      // 主线关卡同款头顶绿色/金色铭牌 + 血条（高悬于头盔羽翎上方，绝不遮挡武将头部！）
      const headY = p.py - (p.f.beast ? 104 : 84) * scale;
      if (mine || b.sides.length <= 2) {
        const nm = (p.cfg && p.cfg.name) || p.f.id;
        c.save();
        c.font = 'bold 10.5px "PingFang SC", sans-serif';
        const tw = Math.ceil(c.measureText(nm).width) + 14;
        UI.roundRect(c, p.px - tw / 2, headY - 14, tw, 15, 7);
        c.fillStyle = mine ? 'rgba(20, 83, 45, 0.88)' : 'rgba(30, 41, 59, 0.80)';
        c.fill();
        c.strokeStyle = mine ? '#4ade80' : '#94a3b8';
        c.lineWidth = 1;
        c.stroke();
        c.fillStyle = '#fffbeb';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(nm, p.px, headY - 6.5);
        c.restore();
      }
      UI.drawBar(c, p.px - 18, headY + 3, 36, 4.5, p.state.hp / 100, p.state.hp < 25 ? '#ef4444' : (mine ? '#4ade80' : col), '#1c1917');
    });

    // 5. 我方出手光束 + 我方原画全屏绝技前景 + BOSS 史诗三大技能领域与贴图爆发！
    drawAlliedAttackVfx(c, placements, bx, tick);
    if (App.SkillVFX && (App.SkillVFX.renderForeground || App.SkillVFX.render)) {
      activeHeroVfx.forEach((fx) => {
        if (fx.life <= 0) return;
        if (App.SkillVFX.renderForeground) App.SkillVFX.renderForeground(c, fx, 0, W);
        else App.SkillVFX.render(c, fx, 0, W);
      });
    }
    drawBossSkillDomainAndVfx(c, b, squadAnchors, left, width, bx, tick, t);

    // 6. 战斗暴击/格挡大号飘字
    floatTexts.forEach((ft) => {
      const a = Math.min(1, ft.life / (ft.maxLife * 0.4));
      c.save();
      c.globalAlpha = a;
      c.font = `bold ${ft.big ? 19 : 14}px "PingFang SC", sans-serif`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.lineWidth = ft.big ? 4 : 3;
      c.strokeStyle = '#180904';
      c.strokeText(ft.text, ft.x, ft.y);
      c.fillStyle = ft.color;
      c.fillText(ft.text, ft.x, ft.y);
      c.restore();
    });

    c.restore();

    // 7. 顶部居中 BOSS 木匾大血条 + 右上「撤退」按钮（与主线关卡风格统一）
    const bannerW = Math.min(520, width - 220);
    const bannerX = Math.round(cx - bannerW / 2);
    panel(c, bannerX, 8, bannerW, 66, 'rgba(32, 16, 12, 0.92)', '#d4a34b', 10);
    label(c, '群英讨伐 · ' + b.name + (enraged ? ' [狂暴]' : ''), bannerX + bannerW / 2, 24, 17, enraged ? '#ff8573' : gold, bannerW - 180);
    label(c, Math.ceil((b.limit - b.tick) / 10) + ' 秒', bannerX + 14, 24, 13.5, pale, 75, 'left');
    label(c, '减伤 ' + b.armor + '%', bannerX + bannerW - 14, 24, 13, pale, 92, 'right');
    UI.drawBar(c, bannerX + 12, 40, bannerW - 24, 22, b.hp / b.maxHp, enraged ? '#dc2626' : '#b91c1c', '#38191d');
    label(c, b.hp.toLocaleString() + ' / ' + b.maxHp.toLocaleString(), bannerX + bannerW / 2, 51, 13, '#fff9eb', bannerW - 36);

    const retreatX = Math.min(left + width - 72, (safe.topBarRight || left + width) - 72);
    UI.drawButton(c, retreatX, 10, 66, 32, '撤退', {
      r: 8, grad: ['#dc2626', '#991b1b'], border: '#fef08a', fontSize: 13,
    }, () => send('leave'));

    if (b.cast) {
      const cast = b.cast;
      const focus = cast.target === -1 ? '全军' : cast.target === live.side ? '我方' : live.members[cast.target].lineup.name;
      const countdown = Math.max(0, (cast.impact - tick) / 10);
      const cw = 336;
      const castX = Math.round(cx - cw / 2);
      panel(c, castX, 79, cw, 40, 'rgba(66, 14, 28, 0.92)', '#ff9b6e', 8);
      label(c, cast.name + ' · ' + focus + (countdown ? ' ' + countdown.toFixed(1) + ' 秒' : ' 命中!'),
        castX + cw / 2, 93, 14.5, '#fff3bc', cw - 20);
      UI.drawBar(c, castX + 16, 108, cw - 32, 6, 1 - countdown * 10 / Math.max(1, cast.impact - cast.start), '#ffa24f', '#6e3229');
    }

    if (b.result) result(c, b, cx);
    else controls(c, b, left, width, tick);

    if (status) {
      panel(c, cx - 175, 201, 350, 112, '#25131cee', gold);
      label(c, status, cx, 234, 16, pale, 326);
      button(c, '返回地图', cx - 73, 257, 146, 37, () => App.Main.goScene('map'));
    }
  }

  function render(c, t) {
    const safe = App.Platform.getSafeBounds();
    const left = Math.max(8, safe.panelLeft);
    const width = Math.max(760, safe.panelRight - left);
    c.save();
    if (live && live.fight) fight(c, live.fight, left, width);
    else lobby(c, t, left, width);
    c.restore();
  }

  App.Scenes.teamRaid = { enter, render, leave, isCombatActive: () => !!(live && live.fight) };
})(typeof globalThis !== 'undefined' ? globalThis : window);
