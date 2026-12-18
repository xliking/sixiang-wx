(function (root) {
  const App = (root.SiXiang = root.SiXiang || {});

  const ROLE = ['成员', '长老', '盟主'];
  const REWARD_NAMES = {
    gold: '铜钱',
    soul: '将魂',
    stamina: '粮草体力',
    arenaTickets: '演武挑战令',
    wheelTickets: '抽奖次数',
    goldRopes: '黄金缚兽索',
    ropes: '缚兽索',
  };

  let mine = null;
  let list = [];
  let total = 0;
  let listPage = 1;
  let keyword = '';
  let tab = 'hall';
  let memberPage = 0;
  let boss = null;
  let loading = false;

  async function loadMine() {
    loading = true;
    try {
      const res = await App.API.get('/api/guild/mine');
      if (res && res.ok) {
        mine = res;
        if (!res.guild) await loadList();
      }
    } finally {
      loading = false;
      if (App.Main && App.Main.markDirty) App.Main.markDirty(300);
    }
  }

  async function loadList() {
    const res = await App.API.get('/api/guild/list?page=' + listPage + (keyword ? '&keyword=' + encodeURIComponent(keyword) : ''));
    if (res && res.ok) {
      list = res.list || [];
      total = res.total || 0;
      if (App.Main && App.Main.markDirty) App.Main.markDirty(300);
    }
  }

  async function loadBoss() {
    const res = await App.API.get('/api/guild/boss');
    if (res && res.ok) {
      boss = res;
      if (App.Main && App.Main.markDirty) App.Main.markDirty(300);
    }
  }

  function enter() {
    tab = 'hall';
    memberPage = 0;
    listPage = 1;
    keyword = '';
    boss = null;
    loadMine();
  }

  function op(path, data) {
    return App.State.act('/api/guild/' + path, data || {}).then((res) => {
      if (res.ok) loadMine();
      return res;
    });
  }

  function rewardName(r) {
    const n = r.type === 'item' ? ((App.Config.ITEMS[r.id] || {}).name || r.id) : (REWARD_NAMES[r.type] || r.type);
    return n + ' ×' + r.amount;
  }

  function todayKey() {
    const d = new Date(App.API.now());
    return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  }

  function label(ctx, text, x, y, font, color, align, maxW) {
    ctx.save();
    ctx.textAlign = align || 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.font = font;
    if (maxW) ctx.fillText(text, x, y, maxW);
    else ctx.fillText(text, x, y);
    ctx.restore();
  }

  function drawDarkCard(ctx, x, y, w, h, opts) {
    const o = opts || {};
    const r = o.r != null ? o.r : 12;
    ctx.save();
    App.UI.roundRect(ctx, x, y, w, h, r);
    const g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, o.bgTop || 'rgba(46, 22, 12, 0.93)');
    g.addColorStop(1, o.bgBot || 'rgba(24, 11, 7, 0.95)');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = o.border || '#b4823c';
    ctx.lineWidth = o.lineWidth || 1.5;
    ctx.stroke();
    if (o.glowLine !== false) {
      ctx.fillStyle = 'rgba(254, 240, 138, 0.14)';
      ctx.fillRect(x + 12, y + 2.5, w - 24, 1.2);
    }
    ctx.restore();
  }

  function drawGuildCrest(ctx, cx, cy, r, charText, subText) {
    ctx.save();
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
    g.addColorStop(0, '#7c2d12');
    g.addColorStop(1, '#2a0d06');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 3;
      const px = cx + Math.cos(a) * (r - 4);
      const py = cy + Math.sin(a) * (r - 4);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.4)';
    ctx.lineWidth = 0.9;
    ctx.stroke();

    label(ctx, charText || '盟', cx, subText ? cy - 5 : cy + 1, `bold ${Math.round(r * 0.62)}px "PingFang SC", serif`, '#fef08a', 'center');
    if (subText) {
      label(ctx, subText, cx, cy + r * 0.42, `bold ${Math.max(9, Math.round(r * 0.34))}px "PingFang SC", sans-serif`, '#fde68a', 'center');
    }
    ctx.restore();
  }

  // ==================== 1. 未入盟：九州聚义招募大厅（双栏饱满布局） ====================
  function drawLobby(ctx, PL, PW, topY, totalH) {
    const cfg = App.Config.GUILD || {};
    const st = App.State.get();
    const colGap = 12;
    const leftW = Math.round((PW - colGap) * 0.35);
    const rightW = PW - colGap - leftW;
    const leftX = PL;
    const rightX = PL + leftW + colGap;

    // 左栏：九州聚义战旗 + 玩法权益 + 创建/沙盘入口
    drawDarkCard(ctx, leftX, topY, leftW, totalH, { border: '#d4a34b', lineWidth: 1.8 });

    drawGuildCrest(ctx, leftX + 44, topY + 46, 28, '盟');
    label(ctx, '九州聚义堂', leftX + 82, topY + 34, 'bold 18px "PingFang SC", serif', '#fef08a', 'left', leftW - 96);
    label(ctx, '结盟天下豪杰 · 共图九州霸业', leftX + 82, topY + 56, '11px "PingFang SC", sans-serif', '#d6b685', 'left', leftW - 96);

    const perks = [
      { icon: '⚔', title: '九州夺城沙盘', desc: '与盟友攻城略地，占城每日领税收', col: '#fca5a5', border: 'rgba(248, 113, 113, 0.35)' },
      { icon: '🐉', title: '共讨联盟BOSS', desc: '全盟合力斩妖，全员邮件享厚赏', col: '#fde68a', border: 'rgba(250, 204, 21, 0.35)' },
      { icon: '🏮', title: '联盟珍宝阁', desc: '捐献赚联盟贡献，兑换稀缺秘宝', col: '#5eead4', border: 'rgba(94, 234, 212, 0.35)' },
    ];
    perks.forEach((pk, idx) => {
      const py = topY + 90 + idx * 78;
      ctx.save();
      App.UI.roundRect(ctx, leftX + 12, py, leftW - 24, 68, 9);
      ctx.fillStyle = 'rgba(255, 240, 210, 0.06)';
      ctx.fill();
      ctx.strokeStyle = pk.border;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
      label(ctx, `${pk.icon} ${pk.title}`, leftX + 24, py + 22, 'bold 13px "PingFang SC", serif', pk.col, 'left', leftW - 48);
      label(ctx, pk.desc, leftX + 24, py + 46, '11px "PingFang SC", sans-serif', '#cbb38a', 'left', leftW - 48);
    });

    // 左栏底部操作按钮
    const cost = cfg.createCost || 0;
    const canCreate = (st.gold || 0) >= cost;
    App.UI.drawButton(ctx, leftX + 12, topY + totalH - 116, leftW - 24, 42, '⚔ 前往九州夺城沙盘', {
      r: 9, grad: ['#b91c1c', '#7f1d1d'], border: '#fef08a', fontSize: 13.5,
    }, () => App.Main.goScene('cityWar'));

    App.UI.drawButton(ctx, leftX + 12, topY + totalH - 64, leftW - 24, 44, `🏮 创建联盟（${cost} 铜钱）`, {
      r: 9,
      grad: canCreate ? ['#d97706', '#92400e'] : ['#44403c', '#292524'],
      border: canCreate ? '#fef08a' : '#78716c',
      fontSize: 13,
      disabled: !canCreate,
    }, () => {
      App.Platform.promptText('为联盟起个名字（2~8 个字，需审核通过后成立）', (name) => op('create', { name }));
    });

    // 右栏：天下联盟招募榜
    drawDarkCard(ctx, rightX, topY, rightW, totalH, { border: '#b4823c', lineWidth: 1.6 });

    label(ctx, keyword ? `搜索结果：“${keyword}”` : `天下联盟招募榜（共 ${total || list.length} 盟）`,
      rightX + 16, topY + 24, 'bold 14.5px "PingFang SC", serif', '#fef08a', 'left', rightW - 210);

    App.UI.drawButton(ctx, rightX + rightW - 178, topY + 11, 96, 27, keyword ? '清除搜索' : '🔍 搜索联盟', {
      r: 7, grad: ['#0369a1', '#0c4a6e'], border: '#bae6fd', fontSize: 11.5,
    }, () => {
      if (keyword) { keyword = ''; listPage = 1; loadList(); return; }
      App.Platform.promptText('输入联盟名称关键字', (text) => {
        keyword = String(text || '').trim().slice(0, 8);
        listPage = 1;
        loadList();
      });
    });

    App.UI.drawButton(ctx, rightX + rightW - 74, topY + 11, 62, 27, '刷新', {
      r: 7, grad: ['#5c3218', '#381c0c'], border: '#d4a34b', fontSize: 11.5,
    }, () => loadList());

    // 列表区域（每页最多 5 条精致横卡）
    const listY = topY + 48;
    const rowH = 70;
    const rowGap = 8;
    const shown = list.slice(0, 5);

    if (loading && !shown.length) {
      App.UI.drawPanelLoading(ctx, rightX + rightW / 2, topY + totalH / 2, '正在寻访天下联盟…');
    } else if (!shown.length) {
      label(ctx, keyword ? '没有找到相关联盟' : '天下尚无联盟，抢先开宗立派吧！',
        rightX + rightW / 2, topY + totalH / 2 - 12, 'bold 14.5px "PingFang SC", serif', '#fde68a', 'center');
      label(ctx, '点击左侧「创建联盟」即可广纳四海英豪',
        rightX + rightW / 2, topY + totalH / 2 + 16, '11.5px "PingFang SC", sans-serif', '#a89070', 'center');
    } else {
      shown.forEach((g, idx) => {
        const ry = listY + idx * (rowH + rowGap);
        const full = g.memberCount >= g.maxMembers;
        const low = (st.lordLevel || 1) < (g.minLordLv || 1);
        ctx.save();
        App.UI.roundRect(ctx, rightX + 12, ry, rightW - 24, rowH, 10);
        const cg = ctx.createLinearGradient(rightX + 12, ry, rightX + rightW - 12, ry);
        cg.addColorStop(0, 'rgba(68, 34, 16, 0.85)');
        cg.addColorStop(1, 'rgba(38, 19, 10, 0.88)');
        ctx.fillStyle = cg;
        ctx.fill();
        ctx.strokeStyle = full ? 'rgba(168, 162, 158, 0.3)' : 'rgba(212, 163, 75, 0.55)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.restore();

        // 联盟等级徽章
        drawGuildCrest(ctx, rightX + 44, ry + 35, 22, (g.name || '盟').slice(0, 1), `Lv.${g.level}`);

        label(ctx, g.name, rightX + 76, ry + 23, 'bold 15px "PingFang SC", serif', '#fef08a', 'left', rightW - 210);
        label(ctx,
          `盟主：${g.leader}  ·  成员 ${g.memberCount}/${g.maxMembers}  ·  ${g.joinMode === 1 ? '需审批' : '自由加入'}${g.minLordLv > 1 ? ' · Lv.' + g.minLordLv + '+' : ''}`,
          rightX + 76, ry + 48, '11.5px "PingFang SC", sans-serif', '#d6b685', 'left', rightW - 196);

        const btnText = g.applied ? '已申请' : (full ? '已满员' : (low ? `需Lv.${g.minLordLv}` : (g.joinMode === 1 ? '申请加入' : '立即加入')));
        const disabled = g.applied || full || low;
        App.UI.drawButton(ctx, rightX + rightW - 114, ry + 18, 88, 34, btnText, {
          r: 8,
          grad: disabled ? ['#44403c', '#292524'] : ['#0f766e', '#115e59'],
          border: disabled ? '#78716c' : '#99f6e4',
          fontSize: 12,
          disabled,
        }, () => op('join', { id: g.id }));
      });
    }

    // 底部翻页栏
    const totalPages = Math.max(1, Math.ceil((total || list.length) / 8));
    const footY = topY + totalH - 32;
    App.UI.drawButton(ctx, rightX + 16, footY - 4, 72, 26, '上一页', {
      r: 7, grad: ['#5c3218', '#381c0c'], border: '#b4823c', fontSize: 11, disabled: listPage <= 1,
    }, () => { if (listPage > 1) { listPage--; loadList(); } });

    label(ctx, `第 ${listPage} / ${totalPages} 页`, rightX + rightW / 2, footY + 9, 'bold 11.5px "PingFang SC", sans-serif', '#fde68a', 'center');

    App.UI.drawButton(ctx, rightX + rightW - 88, footY - 4, 72, 26, '下一页', {
      r: 7, grad: ['#5c3218', '#381c0c'], border: '#b4823c', fontSize: 11, disabled: listPage >= totalPages,
    }, () => { if (listPage < totalPages) { listPage++; loadList(); } });
  }

  // ==================== 2. 建盟审核中 ====================
  function drawPending(ctx, PL, PW, topY, totalH) {
    const g = mine.guild, cfg = App.Config.GUILD || {};
    const cx = PL + PW / 2;
    const bw = Math.min(520, PW - 40), bh = 270;
    const bx = Math.round(cx - bw / 2), by = topY + Math.round((totalH - bh) / 2);
    drawDarkCard(ctx, bx, by, bw, bh, { border: '#f59e0b', lineWidth: 1.8 });
    drawGuildCrest(ctx, cx, by + 48, 28, (g.name || '盟').slice(0, 1));
    label(ctx, `【${g.name}】`, cx, by + 98, 'bold 21px "PingFang SC", serif', '#fef08a', 'center', bw - 40);
    label(ctx, '联盟名称正在等待审核', cx, by + 132, 'bold 14px "PingFang SC", sans-serif', '#5eead4', 'center');
    label(ctx, '审核通过后联盟正式成立，结果将通过邮件实时通知。', cx, by + 162, '12px "PingFang SC", sans-serif', '#d6b685', 'center');
    label(ctx, `未通过或主动撤回，将全额退还 ${cfg.createCost || 0} 铜钱创建费用。`, cx, by + 184, '12px "PingFang SC", sans-serif', '#cbb38a', 'center');
    App.UI.drawButton(ctx, cx - 170, by + 210, 158, 40, '刷新审核结果', {
      r: 9, grad: ['#0369a1', '#0c4a6e'], border: '#bae6fd', fontSize: 13.5, loading,
    }, () => loadMine());
    App.UI.drawButton(ctx, cx + 12, by + 210, 158, 40, '撤回申请', {
      r: 9, grad: ['#dc2626', '#991b1b'], border: '#fecaca', fontSize: 13.5,
    }, () => op('leave'));
  }

  // ==================== 3. 联盟大厅（信息 + 公告 + 捐献） ====================
  function drawHall(ctx, PL, PW, bodyY, bodyH) {
    const g = mine.guild, cfg = App.Config.GUILD || {}, st = App.State.get();
    const isLeader = mine.role === 2, isElder = mine.role >= 1;
    const gap = 12;
    const colW = Math.floor((PW - gap) / 2);
    const lx = PL, rx = PL + colW + gap;

    // 左卡：联盟核心信息 + 公告 + 管理
    drawDarkCard(ctx, lx, bodyY, colW, bodyH, { border: '#c48d3b', lineWidth: 1.5 });
    drawGuildCrest(ctx, lx + 42, bodyY + 42, 24, (g.name || '盟').slice(0, 1), `Lv.${g.level}`);
    label(ctx, g.name, lx + 78, bodyY + 28, 'bold 18px "PingFang SC", serif', '#fef08a', 'left', colW - 150);
    label(ctx, `盟主：${g.leader}  ·  成员 ${g.memberCount}/${g.maxMembers}`, lx + 78, bodyY + 52, '11.5px "PingFang SC", sans-serif', '#d6b685', 'left', colW - 92);

    const maxed = g.level >= g.maxLevel;
    App.UI.drawBar(ctx, lx + 14, bodyY + 76, colW - 28, 14, maxed ? 1 : g.exp / Math.max(1, g.expNeed), '#d97706', 'rgba(0,0,0,0.45)');
    label(ctx, maxed ? '联盟已达满级' : `联盟经验 ${g.exp} / ${g.expNeed}`, lx + colW / 2, bodyY + 83, 'bold 10px "PingFang SC", sans-serif', '#fef08a', 'center');

    label(ctx, `入盟：${g.joinMode === 1 ? '需审批' : '自由加入'}${g.minLordLv > 1 ? '（Lv.' + g.minLordLv + '+）' : ''}   ·   职位：${ROLE[mine.role]}`,
      lx + 14, bodyY + 108, '11.5px "PingFang SC", sans-serif', '#cbb38a', 'left', colW - 28);
    label(ctx, `累计贡献：${mine.contribution}    可用贡献：${st.guildCoin || 0}`,
      lx + 14, bodyY + 130, 'bold 12px "PingFang SC", sans-serif', '#5eead4', 'left', colW - 28);

    // 公告板
    ctx.save();
    App.UI.roundRect(ctx, lx + 14, bodyY + 148, colW - 28, 134, 9);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(212, 163, 75, 0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
    label(ctx, '📜 联盟公告', lx + 26, bodyY + 168, 'bold 12.5px "PingFang SC", serif', '#fde68a');
    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f5e6c8';
    ctx.font = '12px "PingFang SC", sans-serif';
    const nextY = App.UI.drawWrappedText(ctx, g.notice || '盟主很懒，还没有写公告。', lx + 26, bodyY + 194, colW - 52, 19, 'left');
    if (g.pendingNotice) {
      ctx.fillStyle = '#fbbf24';
      ctx.font = '11px "PingFang SC", sans-serif';
      ctx.fillText(('新公告审核中：' + g.pendingNotice).slice(0, 32) + (g.pendingNotice.length > 26 ? '…' : ''), lx + 26, Math.min(bodyY + 264, nextY + 6), colW - 52);
    }
    ctx.restore();
    if (isElder) {
      App.UI.drawButton(ctx, lx + colW - 86, bodyY + 155, 64, 24, '修改', {
        r: 6, grad: ['#b45309', '#78350f'], border: '#fde047', fontSize: 11,
      }, () => {
        App.Platform.promptText('输入新的联盟公告（最多 60 个字，审核通过后生效）',
          (text) => op('update', { notice: String(text || '').slice(0, 60) }), { maxLength: 60, defaultValue: g.notice || '' });
      });
    }

    // 底部操作按钮
    const btnY = bodyY + 298;
    const btnW = Math.floor((colW - 44) / 3);
    if (isLeader) {
      App.UI.drawButton(ctx, lx + 14, btnY, btnW, 36, g.joinMode === 1 ? '改自由加入' : '改需要审批', {
        r: 8, grad: ['#0369a1', '#0c4a6e'], border: '#bae6fd', fontSize: 11.5,
      }, () => op('update', { joinMode: g.joinMode === 1 ? 0 : 1 }));
      App.UI.drawButton(ctx, lx + 22 + btnW, btnY, btnW, 36, '入盟等级', {
        r: 8, grad: ['#0369a1', '#0c4a6e'], border: '#bae6fd', fontSize: 11.5,
      }, () => {
        App.Platform.promptText('入盟所需的最低主公等级（1~99）', (text) => {
          const n = Math.floor(Number(text));
          if (n >= 1) op('update', { minLordLv: n });
        });
      });
    }
    const alone = g.memberCount <= 1;
    App.UI.drawButton(ctx, lx + colW - 14 - btnW, btnY, btnW, 36, isLeader ? '解散联盟' : '退出联盟', {
      r: 8, grad: ['#dc2626', '#991b1b'], border: '#fecaca', fontSize: 11.5, disabled: isLeader && !alone,
    }, () => {
      App.Platform.promptText(isLeader ? '解散后无法恢复。确认解散请输入：解散' : '确认退出请输入：退出', (text) => {
        if (String(text).trim() === (isLeader ? '解散' : '退出')) op('leave');
        else App.UI.showToast('输入不符，已取消', '#fca5a5');
      });
    });

    label(ctx, isLeader && !alone
      ? '盟主需先在「成员」中转让盟主，或在仅剩自己时解散。'
      : `退出后需等待 ${cfg.rejoinHours || 4} 小时方可加入其他联盟。`,
      lx + 14, bodyY + bodyH - 22, '10.5px "PingFang SC", sans-serif', '#a89070', 'left', colW - 28);

    // 右卡：联盟捐献
    drawDarkCard(ctx, rx, bodyY, colW, bodyH, { border: '#c48d3b', lineWidth: 1.5 });
    const used = st.guildDonate && st.guildDonate.date === todayKey() ? (st.guildDonate.count || 0) : 0;
    const left = Math.max(0, (cfg.donateDailyLimit || 3) - used);
    label(ctx, '🏮 联盟捐献', rx + 16, bodyY + 26, 'bold 15px "PingFang SC", serif', '#fef08a');
    label(ctx, `今日剩余 ${left} / ${cfg.donateDailyLimit || 3} 次`, rx + colW - 16, bodyY + 26, 'bold 12px "PingFang SC", sans-serif', '#5eead4', 'right');

    Object.keys(cfg.donates || {}).slice(0, 3).forEach((id, i) => {
      const d = cfg.donates[id];
      const y = bodyY + 54 + i * 114;
      const cost = d.gold ? `${d.gold} 铜钱` : `${d.soul} 将魂`;
      const afford = d.gold ? st.gold >= d.gold : st.soul >= (d.soul || 0);
      ctx.save();
      App.UI.roundRect(ctx, rx + 14, y, colW - 28, 100, 9);
      ctx.fillStyle = 'rgba(255, 240, 210, 0.07)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(212, 163, 75, 0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
      label(ctx, d.name || id, rx + 28, y + 26, 'bold 14.5px "PingFang SC", serif', '#fef08a');
      label(ctx, `消耗：${cost}`, rx + 28, y + 52, '12px "PingFang SC", sans-serif', '#d6b685');
      label(ctx, `联盟经验 +${d.exp}  ·  个人贡献 +${d.coin}`, rx + 28, y + 76, 'bold 11.5px "PingFang SC", sans-serif', '#4ade80');
      App.UI.drawButton(ctx, rx + colW - 118, y + 28, 92, 42, '捐献', {
        r: 8, grad: ['#d97706', '#92400e'], border: '#fef08a', fontSize: 13.5, disabled: left <= 0 || !afford,
      }, () => op('donate', { type: id }));
    });
  }

  // ==================== 4. 联盟成员 ====================
  function drawMembers(ctx, PL, PW, bodyY, bodyH) {
    drawDarkCard(ctx, PL, bodyY, PW, bodyH, { border: '#b4823c', lineWidth: 1.5 });
    const members = mine.members || [], per = 9;
    const totalPages = Math.max(1, Math.ceil(members.length / per));
    memberPage = Math.max(0, Math.min(memberPage, totalPages - 1));

    label(ctx, '成员', PL + 22, bodyY + 20, 'bold 12px "PingFang SC", sans-serif', '#fde68a');
    label(ctx, '职位', PL + 250, bodyY + 20, 'bold 12px "PingFang SC", sans-serif', '#fde68a');
    label(ctx, '战力', PL + 340, bodyY + 20, 'bold 12px "PingFang SC", sans-serif', '#fde68a');
    label(ctx, '累计贡献', PL + 440, bodyY + 20, 'bold 12px "PingFang SC", sans-serif', '#fde68a');

    members.slice(memberPage * per, (memberPage + 1) * per).forEach((m, i) => {
      const y = bodyY + 36 + i * 37;
      ctx.save();
      App.UI.roundRect(ctx, PL + 12, y, PW - 24, 32, 7);
      ctx.fillStyle = m.me ? 'rgba(217, 119, 6, 0.25)' : 'rgba(255, 240, 210, 0.06)';
      ctx.fill();
      ctx.strokeStyle = m.me ? '#f59e0b' : 'rgba(212, 163, 75, 0.22)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();

      label(ctx, `${m.name}  Lv.${m.lv}`, PL + 24, y + 16, 'bold 12.5px "PingFang SC", sans-serif', '#fef08a', 'left', 216);
      label(ctx, ROLE[m.role], PL + 250, y + 16, 'bold 12px "PingFang SC", sans-serif', m.role === 2 ? '#fca5a5' : (m.role === 1 ? '#fde047' : '#d6b685'));
      label(ctx, String(m.power), PL + 340, y + 16, '12px "PingFang SC", sans-serif', '#f5e6c8');
      label(ctx, String(m.contribution), PL + 440, y + 16, '12px "PingFang SC", sans-serif', '#5eead4');
      if (m.me) return;
      const body = { playerId: m.playerId };
      let bx = PL + PW - 18;
      const btn = (text, grad, fn) => {
        bx -= 74;
        App.UI.drawButton(ctx, bx, y + 4, 68, 24, text, { r: 6, grad, border: '#fef3c7', fontSize: 11 }, fn);
      };
      if (mine.role > m.role && mine.role >= 1) btn('请离', ['#dc2626', '#991b1b'], () => op('kick', body));
      if (mine.role === 2) {
        btn('转让盟主', ['#7c3aed', '#4c1d95'], () => {
          App.Platform.promptText(`确认把盟主之位转让给 ${m.name}？请输入：转让`, (text) => {
            if (String(text).trim() === '转让') op('transfer', body);
          });
        });
        btn(m.role === 1 ? '撤销长老' : '任命长老', ['#0369a1', '#0c4a6e'], () => op('role', { playerId: m.playerId, elder: m.role !== 1 }));
      }
    });

    if (totalPages > 1) {
      const fy = bodyY + bodyH - 30;
      App.UI.drawButton(ctx, PL + 16, fy - 2, 66, 24, '上一页', { r: 6, grad: ['#5c3218', '#381c0c'], border: '#b4823c', fontSize: 11, disabled: memberPage <= 0 }, () => { if (memberPage > 0) memberPage--; });
      label(ctx, `${memberPage + 1} / ${totalPages}`, PL + PW / 2, fy + 10, 'bold 11.5px "PingFang SC", sans-serif', '#fde68a', 'center');
      App.UI.drawButton(ctx, PL + PW - 82, fy - 2, 66, 24, '下一页', { r: 6, grad: ['#5c3218', '#381c0c'], border: '#b4823c', fontSize: 11, disabled: memberPage >= totalPages - 1 }, () => { if (memberPage < totalPages - 1) memberPage++; });
    }
  }

  // ==================== 5. 联盟珍宝阁（商店） ====================
  function drawShop(ctx, PL, PW, bodyY, bodyH) {
    drawDarkCard(ctx, PL, bodyY, PW, bodyH, { border: '#b4823c', lineWidth: 1.5 });
    const cfg = App.Config.GUILD || {}, st = App.State.get(), g = mine.guild;
    const bought = st.guildShop && st.guildShop.date === todayKey() ? st.guildShop : {};
    label(ctx, `🏮 可用联盟贡献：${st.guildCoin || 0}（通过联盟捐献、讨伐联盟BOSS获得）`, PL + 16, bodyY + 22, 'bold 13px "PingFang SC", sans-serif', '#5eead4');

    const gap = 10;
    const cw = Math.floor((PW - 28 - gap * 3) / 4);
    const ch = 172;
    (cfg.shop || []).slice(0, 8).forEach((it, i) => {
      const x = PL + 14 + (i % 4) * (cw + gap);
      const y = bodyY + 42 + Math.floor(i / 4) * (ch + 10);
      const left = Math.max(0, (it.dailyLimit || 1) - (bought[it.id] || 0));
      const lvLock = g.level < (it.guildLv || 1);
      ctx.save();
      App.UI.roundRect(ctx, x, y, cw, ch, 10);
      ctx.fillStyle = 'rgba(255, 240, 210, 0.07)';
      ctx.fill();
      ctx.strokeStyle = lvLock ? 'rgba(168, 162, 158, 0.25)' : 'rgba(212, 163, 75, 0.48)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();

      if (it.reward.type === 'item') {
        App.Sprites.drawEquipIcon(ctx, it.reward.id, x + 12, y + 14, 58, { radius: 8 });
      } else {
        ctx.save();
        ctx.fillStyle = '#92400e';
        ctx.beginPath();
        ctx.arc(x + 41, y + 43, 26, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.restore();
        label(ctx, (REWARD_NAMES[it.reward.type] || '奖').slice(-1), x + 41, y + 44, 'bold 21px "PingFang SC", serif', '#fef08a', 'center');
      }
      label(ctx, rewardName(it.reward), x + 78, y + 28, 'bold 12.5px "PingFang SC", sans-serif', '#fef08a', 'left', cw - 86);
      label(ctx, `今日可换 ${left}/${it.dailyLimit || 1}`, x + 78, y + 54, '11px "PingFang SC", sans-serif', '#d6b685', 'left', cw - 86);
      label(ctx, `价格：${it.price} 贡献`, x + 14, y + 98, 'bold 12px "PingFang SC", sans-serif', '#fde68a');
      App.UI.drawButton(ctx, x + 12, y + 118, cw - 24, 38, lvLock ? `联盟 Lv.${it.guildLv} 开放` : (left > 0 ? '兑换' : '今日已换完'), {
        r: 8, grad: ['#0f766e', '#115e59'], border: '#99f6e4', fontSize: 12.5, disabled: lvLock || left <= 0 || (st.guildCoin || 0) < it.price,
      }, () => App.State.act('/api/guild/shop/buy', { id: it.id }, { color: '#fde047' }));
    });
  }

  // ==================== 6. 联盟 BOSS ====================
  function drawBoss(ctx, PL, PW, bodyY, bodyH) {
    if (!boss) return App.UI.drawPanelLoading(ctx, PL + PW / 2, bodyY + bodyH / 2, '正在集结盟友…');
    const WB = App.Scenes.worldBoss;
    const gap = 10;
    const w1 = Math.round((PW - gap * 2) * 0.37);
    const w2 = Math.round((PW - gap * 2) * 0.33);
    const w3 = PW - gap * 2 - w1 - w2;
    WB.drawBossCard(ctx, boss, PL, bodyY, w1, bodyH, {
      active: true,
      statusText: boss.hp > 0 ? '每日一只，盟友合力讨伐' : '今日已讨伐成功，明日再战',
      mode: 'guildboss',
      backScene: 'guild',
      reload: loadBoss,
    });
    WB.drawBoard(ctx, boss, PL + w1 + gap, bodyY, w2, bodyH, '今日盟内伤害榜');
    drawDarkCard(ctx, PL + w1 + w2 + gap * 2, bodyY, w3, bodyH, { border: '#b45309', lineWidth: 1.5 });
    const x3 = PL + w1 + w2 + gap * 2;
    label(ctx, '🐉 讨伐奖励', x3 + 14, bodyY + 26, 'bold 14px "PingFang SC", serif', '#fef08a');
    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#e7cfa8';
    ctx.font = '12px "PingFang SC", sans-serif';
    let y = App.UI.drawWrappedText(ctx, '每次讨伐：按造成的伤害获得联盟贡献，并为联盟增加经验。', x3 + 14, bodyY + 56, w3 - 28, 20, 'left') + 14;
    ctx.fillStyle = '#fde047';
    y = App.UI.drawWrappedText(ctx, '击杀奖励（全体成员，邮件发放）：', x3 + 14, y, w3 - 28, 20, 'left');
    ctx.fillStyle = '#e7cfa8';
    App.UI.drawWrappedText(ctx, (boss.killRewards || []).join(' · '), x3 + 14, y + 4, w3 - 28, 20, 'left');
    ctx.restore();
    const gbSubCnt = (App.API && App.API.getSubscribeQuota) ? App.API.getSubscribeQuota('boss_rank') : 0;
    App.UI.drawButton(ctx, x3 + 14, bodyY + bodyH - 54, w3 - 28, 40, gbSubCnt > 0 ? `已订当日结算通知 (${gbSubCnt}次)` : '订阅当日排名结算通知', {
      r: 8, grad: gbSubCnt > 0 ? ['#15803d', '#166534'] : ['#b45309', '#78350f'], border: '#fde047', fontSize: 11.5,
    }, () => {
      if (App.API && App.API.subscribeNotice) App.API.subscribeNotice('boss_rank');
    });
  }

  // ==================== 7. 入盟审批 ====================
  function drawApplies(ctx, PL, PW, bodyY, bodyH) {
    drawDarkCard(ctx, PL, bodyY, PW, bodyH, { border: '#b4823c', lineWidth: 1.5 });
    const applies = mine.applies || [];
    applies.slice(0, 9).forEach((a, i) => {
      const y = bodyY + 14 + i * 40;
      ctx.save();
      App.UI.roundRect(ctx, PL + 12, y, PW - 24, 34, 7);
      ctx.fillStyle = 'rgba(255, 240, 210, 0.07)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(212, 163, 75, 0.3)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
      label(ctx, `${a.name}  Lv.${a.lv}`, PL + 26, y + 17, 'bold 13px "PingFang SC", sans-serif', '#fef08a', 'left', 260);
      label(ctx, `战力 ${a.power}`, PL + 300, y + 17, '12px "PingFang SC", sans-serif', '#d6b685');
      App.UI.drawButton(ctx, PL + PW - 168, y + 4.5, 70, 25, '同意', { r: 6, grad: ['#16a34a', '#15803d'], border: '#bbf7d0', fontSize: 12 }, () => op('apply/handle', { applyId: a.applyId, accept: true }));
      App.UI.drawButton(ctx, PL + PW - 88, y + 4.5, 70, 25, '拒绝', { r: 6, grad: ['#dc2626', '#991b1b'], border: '#fecaca', fontSize: 12 }, () => op('apply/handle', { applyId: a.applyId, accept: false }));
    });
    if (!applies.length) {
      label(ctx, '暂时没有待处理的入盟申请', PL + PW / 2, bodyY + bodyH / 2, '14px "PingFang SC", sans-serif', '#cbb38a', 'center');
    }
  }

  // ==================== 主渲染 ====================
  function render(ctx) {
    const W = App.Platform.LOGICAL_W, H = App.Platform.LOGICAL_H;
    const safe = App.Platform.getSafeBounds
      ? App.Platform.getSafeBounds()
      : { panelLeft: 14, panelRight: W - 14, panelW: W - 28, centerX: W / 2 };
    const PL = safe.panelLeft, PW = safe.panelW;

    // 1. 全屏九州山河大营背景 + 深赭玄墨暗角遮罩
    ctx.fillStyle = '#180d08';
    App.Platform.fillScreen(ctx);
    const bgImg = App.Assets && (App.Assets.get('bg_map') || App.Assets.get('bg_battle_chibi') || App.Assets.get('bg_battle'));
    if (bgImg && bgImg.width) {
      ctx.save();
      const vp = App.Platform.getViewport ? App.Platform.getViewport() : { left: 0, top: 0, width: W, height: H };
      const sc = Math.max(vp.width / bgImg.width, vp.height / bgImg.height);
      const dw = bgImg.width * sc, dh = bgImg.height * sc;
      ctx.globalAlpha = 0.36;
      ctx.drawImage(bgImg, vp.left + (vp.width - dw) / 2, vp.top + (vp.height - dh) / 2, dw, dh);
      const ov = ctx.createLinearGradient(0, 0, 0, H);
      ov.addColorStop(0, 'rgba(20, 10, 6, 0.74)');
      ov.addColorStop(0.5, 'rgba(28, 14, 8, 0.58)');
      ov.addColorStop(1, 'rgba(14, 7, 4, 0.86)');
      ctx.globalAlpha = 1;
      ctx.fillStyle = ov;
      ctx.fillRect(vp.left, vp.top, vp.width, vp.height);
      ctx.restore();
    }

    App.Scenes.map.drawTopBar(ctx);

    const topY = 58;
    const totalH = 472;

    if (!mine) {
      drawDarkCard(ctx, PL, topY, PW, totalH, { border: '#b4823c', lineWidth: 1.6 });
      App.UI.drawPanelLoading(ctx, PL + PW / 2, topY + totalH / 2, '正在前往九州联盟大营…');
      return;
    }

    if (!mine.guild) {
      drawLobby(ctx, PL, PW, topY, totalH);
      return;
    }

    if (mine.guild.status !== 1) {
      drawPending(ctx, PL, PW, topY, totalH);
      return;
    }

    // 已入盟：顶部暗金导航栏 + 主体区
    const navH = 44;
    drawDarkCard(ctx, PL, topY, PW, navH, { r: 10, bgTop: 'rgba(66, 26, 10, 0.95)', bgBot: 'rgba(38, 14, 6, 0.96)', border: '#d4a34b', lineWidth: 1.6 });

    const tabs = [['hall', '联盟大厅'], ['citywar', '⚔ 九州夺城'], ['members', '成员'], ['shop', '珍宝阁'], ['boss', '联盟BOSS']];
    if (mine.role >= 1) tabs.push(['applies', '审批' + ((mine.applies || []).length ? `(${mine.applies.length})` : '')]);

    const tGap = 8;
    const tW = Math.min(116, Math.floor((PW - 24 - tGap * (tabs.length - 1)) / tabs.length));
    tabs.forEach(([id, text], i) => {
      App.UI.drawButton(ctx, PL + 12 + i * (tW + tGap), topY + 7, tW, 30, text, {
        r: 7,
        grad: id === 'citywar' ? ['#b91c1c', '#7f1d1d'] : (tab === id ? ['#d97706', '#92400e'] : ['#4a2412', '#2c1309']),
        border: tab === id || id === 'citywar' ? '#fef08a' : '#855830',
        fontSize: 12,
      }, () => {
        if (id === 'citywar') { App.Main.goScene('cityWar'); return; }
        tab = id;
        if (id === 'boss') loadBoss();
        else loadMine();
      });
    });

    const bodyY = topY + navH + 10;
    const bodyH = totalH - navH - 10;
    if (tab === 'members') drawMembers(ctx, PL, PW, bodyY, bodyH);
    else if (tab === 'shop') drawShop(ctx, PL, PW, bodyY, bodyH);
    else if (tab === 'boss') drawBoss(ctx, PL, PW, bodyY, bodyH);
    else if (tab === 'applies' && mine.role >= 1) drawApplies(ctx, PL, PW, bodyY, bodyH);
    else drawHall(ctx, PL, PW, bodyY, bodyH);
  }

  App.Scenes = App.Scenes || {};
  App.Scenes.guild = {
    enter() {
      if (tab === 'boss' && mine && mine.guild) {
        loadBoss();
        loadMine();
        return;
      }
      enter();
    },
    render,
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
