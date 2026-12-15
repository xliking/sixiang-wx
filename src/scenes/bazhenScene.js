(function (root) {
  const App = (root.SiXiang = root.SiXiang || {});

  let subView = 'expedition'; // expedition | shop | codex
  let infoData = null;
  let floorOffset = 0; // window of 4 floors at a time (0..8)
  let relicPage = 0;
  let codexPage = 0;
  let confirmAbandon = false;

  const NODE_STYLE = {
    battle: { glyph: '⚔', tag: '奇门阵眼', bg: '#2e1a12', border: '#d97706', col: '#fde68a' },
    elite: { glyph: '🔥', tag: '八门死战', bg: '#3b0d18', border: '#fb7185', col: '#fecdd3' },
    event: { glyph: '🏮', tag: '八阵奇遇', bg: '#172554', border: '#60a5fa', col: '#bfdbfe' },
    merc: { glyph: '🐎', tag: '借将草庐', bg: '#064e3b', border: '#34d399', col: '#a7f3d0' },
    shop: { glyph: '💰', tag: '行军奇货', bg: '#3b1d08', border: '#facc15', col: '#fef08a' },
    boss: { glyph: '👑', tag: '天枢总阵', bg: '#4c0519', border: '#f43f5e', col: '#fde047' },
  };

  async function loadInfo() {
    const res = await App.API.get('/api/bazhen/info');
    if (res && res.ok) infoData = res;
  }

  function enter(params) {
    confirmAbandon = false;
    if (params && params.tab) subView = params.tab;
    else subView = 'expedition';
    const run = App.State.get().bazhenRun;
    if (run && run.active) {
      const cf = run.currentFloor || 0;
      floorOffset = Math.max(0, Math.min(8, cf - 1));
    } else {
      floorOffset = 0;
    }
    loadInfo();
  }

  function getRelicById(rid) {
    const list = (App.Config.BAZHEN_V2 && App.Config.BAZHEN_V2.relics) || [];
    return list.find((r) => r.id === rid) || { id: rid, name: rid, desc: '', quality: 'purple', color: '#d4a34b' };
  }

  function isNodeReachable(run, node) {
    if (!run || !run.active || !node) return false;
    const nextFloor = (run.currentFloor || 0) + 1;
    if (node.floor !== nextFloor) return false;
    const curLane = run.currentLane != null ? run.currentLane : -1;
    if (curLane < 0 || nextFloor === 1) return true;
    const prevRow = (run.floors && run.floors[nextFloor - 2]) || [];
    const prevNode = prevRow.find((n) => n.lane === curLane);
    if (!prevNode) return true;
    return (prevNode.nextLanes || []).indexOf(node.lane) >= 0;
  }

  function launchBazhenNodeBattle(run, node) {
    const enemyGens = [];
    const eLv = node.enemyLv || 20;
    if (node.subBossId && App.Config.GENERALS[node.subBossId]) {
      enemyGens.push({ id: node.subBossId, lv: eLv, isBoss: false });
    }
    const bossId = (node.bossId && App.Config.GENERALS[node.bossId]) ? node.bossId : 'zhugeliang';
    enemyGens.push({ id: bossId, lv: eLv + (node.type === 'boss' ? 3 : 1), isBoss: true });

    App.Main.startBattle('bazhen_v2', node.id, {
      backScene: 'bazhen',
      level: {
        id: 'bazhen_v2_' + node.id,
        name: `八阵第${node.floor}重 · ${node.name}`,
        order: 20 + node.floor * 3,
        chapter: 12,
        biome: node.type === 'boss' ? 'mystic' : (node.type === 'elite' ? 'canyon' : 'plains'),
        battleKey: 'bg_battle_mystic',
        recommendedLv: eLv,
        difficultyMult: (run.powerMult || 1) * (node.type === 'boss' ? 1.28 : (node.type === 'elite' ? 1.15 : 1.0)),
        enemyGenerals: enemyGens,
        noDisaster: true,
      },
    });
  }

  function drawStartPanel(ctx, W) {
    const st = App.State.get();
    const cfg = App.Config.BAZHEN_V2 || {};
    const diffs = cfg.difficulties || [];
    const affix = (infoData && infoData.weeklyAffix) || ((cfg.weeklyAffixes || [])[0]) || { name: '荧惑守心', desc: '火系奇策加成', color: '#fb923c' };
    const today = App.State.getTodayKey();
    const used = (st.bazhenDaily && st.bazhenDaily.date === today) ? (st.bazhenDaily.count || 0) : 0;
    const free = cfg.dailyFreeRuns || 3;
    const freeLeft = Math.max(0, free - used);

    // 顶部天象词缀与个人纪录横幅
    App.UI.drawPanel(ctx, 38, 114, W - 76, 68, { r: 10, bg: '#1e1133', border: affix.color || '#d4a34b', lineWidth: 1.8 });
    ctx.save();
    ctx.textAlign = 'left';
    ctx.fillStyle = affix.color || '#fde047';
    ctx.font = 'bold 14.5px "PingFang SC", serif';
    ctx.fillText(`✦ 本周八阵天象 · 【${affix.name}】`, 54, 138);
    ctx.fillStyle = '#fde68a';
    ctx.font = '11.5px "PingFang SC", sans-serif';
    ctx.fillText(affix.desc || '', 54, 162, 540);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 12px "PingFang SC", sans-serif';
    ctx.fillText(`八阵玄玉：${st.bazhenTokens || 0} 枚  |  最高破阵：${st.bazhenBestFloor || 0}/12 重`, W - 54, 138);
    ctx.fillStyle = freeLeft > 0 ? '#86efac' : '#fde68a';
    ctx.font = '11.5px "PingFang SC", sans-serif';
    ctx.fillText(freeLeft > 0 ? `今日免费推演剩余 ${freeLeft}/${free} 次` : `免费次数已用完（额外推演耗 ${cfg.extraRunStamina || 10} 粮草）`, W - 54, 162);
    ctx.restore();

    // 三大难度卡片
    const cw = 284, ch = 322, gap = 16;
    const startX = Math.round((W - (cw * 3 + gap * 2)) / 2);
    const tierColors = [
      { bg: '#1f2937', border: '#38bdf8', badge: '#0284c7', btn: ['#0284c7', '#0369a1'] },
      { bg: '#2e1642', border: '#d4a34b', badge: '#b45309', btn: ['#c25912', '#85350c'] },
      { bg: '#3b0d18', border: '#fb7185', badge: '#e11d48', btn: ['#e11d48', '#9f1239'] },
    ];

    diffs.slice(0, 3).forEach((d, i) => {
      const x = startX + i * (cw + gap);
      const y = 194;
      const tc = tierColors[i] || tierColors[0];
      const locked = (st.lordLevel || 1) < (d.unlockLv || 14);

      App.UI.drawPanel(ctx, x, y, cw, ch, { r: 12, bg: tc.bg, border: tc.border, lineWidth: 2 });

      ctx.save();
      App.UI.roundRect(ctx, x + cw / 2 - 58, y + 14, 116, 22, 11);
      ctx.fillStyle = tc.badge;
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 11px "PingFang SC", sans-serif';
      ctx.fillText(`第 ${d.tier} 阶秘境`, x + cw / 2, y + 25);

      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 20px "PingFang SC", serif';
      ctx.fillText(d.name, x + cw / 2, y + 66);

      ctx.fillStyle = '#cbd5e1';
      ctx.font = '12px "PingFang SC", sans-serif';
      ctx.textBaseline = 'alphabetic';
      App.UI.drawWrappedText(ctx, d.desc || '', x + cw / 2, y + 104, cw - 36, 19, 'center');

      const rules = [
        `• 沙盘层数：12 重三路随机分支`,
        `• 起手阵图古币：+${d.startCoins || 60}`,
        `• 八阵玄玉倍率：×${(d.tokenMult || 1).toFixed(2)}`,
        `• 包含：奇遇坛 / 卧龙借将 / 奇货铺`,
        `• 天枢通关额外必掉黄金宝箱！`,
      ];
      ctx.textAlign = 'left';
      ctx.fillStyle = '#fde68a';
      ctx.font = '11.5px "PingFang SC", sans-serif';
      rules.forEach((ln, li) => {
        ctx.fillText(ln, x + 22, y + 154 + li * 22);
      });
      ctx.restore();

      const btnLabel = locked
        ? `主公 Lv.${d.unlockLv} 解锁`
        : (freeLeft > 0 ? '免费起阵推演 ▶' : `耗 ${cfg.extraRunStamina || 10} 粮起阵 ▶`);
      App.UI.drawButton(ctx, x + 22, y + ch - 52, cw - 44, 40, btnLabel, {
        r: 9, grad: tc.btn, border: '#fef08a', fontSize: 13.5, disabled: locked || App.State.isBusy(),
      }, () => {
        App.State.bazhenStart(d.tier).then((res) => {
          if (res && res.ok) floorOffset = 0;
        });
      });
    });
  }

  function drawActiveRun(ctx, W, H, run) {
    const st = App.State.get();
    const floors = run.floors || [];
    const totalFloors = floors.length || 12;
    const clearedSet = new Set(run.clearedNodeIds || []);

    // 左侧：12层三路树状沙盘（每屏展示 4 层，支持上下层窗口翻阅）
    const mapX = 36, mapY = 114, mapW = 602, mapH = 406;
    App.UI.drawPanel(ctx, mapX, mapY, mapW, mapH, { r: 11, bg: '#160d24', border: '#d4a34b', lineWidth: 1.8 });

    ctx.save();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 13.5px "PingFang SC", serif';
    ctx.fillText(`【${run.tierName || '八阵推演'}】当前进度：第 ${run.currentFloor || 0} / ${totalFloors} 重阵门`, mapX + 14, mapY + 24);
    ctx.restore();

    App.UI.drawButton(ctx, mapX + mapW - 168, mapY + 8, 74, 24, '◀ 前段阵门', {
      r: 6, bg: '#3b1d5e', border: '#d4a34b', fontSize: 10, disabled: floorOffset <= 0,
    }, () => { floorOffset = Math.max(0, floorOffset - 3); });
    App.UI.drawButton(ctx, mapX + mapW - 86, mapY + 8, 74, 24, '后段阵门 ▶', {
      r: 6, bg: '#3b1d5e', border: '#d4a34b', fontSize: 10, disabled: floorOffset >= Math.max(0, totalFloors - 4),
    }, () => { floorOffset = Math.min(Math.max(0, totalFloors - 4), floorOffset + 3); });

    const visStart = Math.max(0, Math.min(Math.max(0, totalFloors - 4), floorOffset));
    const visCount = Math.min(4, totalFloors - visStart);
    const colX = (idx) => mapX + 82 + idx * 146;
    const laneY = (lane) => mapY + 104 + lane * 116;

    // 1. 绘制连接路线
    ctx.save();
    for (let vi = 0; vi < visCount - 1; vi++) {
      const fIdx = visStart + vi;
      const curRow = floors[fIdx] || [];
      const nextRow = floors[fIdx + 1] || [];
      curRow.forEach((n) => {
        const x1 = colX(vi), y1 = laneY(n.lane);
        (n.nextLanes || []).forEach((nl) => {
          const target = nextRow.find(( nx ) => nx.lane === nl);
          if (!target) return;
          const x2 = colX(vi + 1), y2 = laneY(target.lane);
          const activeEdge = (clearedSet.has(n.id) && isNodeReachable(run, target)) || (clearedSet.has(n.id) && clearedSet.has(target.id));
          ctx.strokeStyle = activeEdge ? '#facc15' : 'rgba(148, 163, 184, 0.28)';
          ctx.lineWidth = activeEdge ? 2.6 : 1.4;
          ctx.setLineDash(activeEdge ? [] : [5, 5]);
          ctx.beginPath();
          ctx.moveTo(x1 + 48, y1);
          ctx.lineTo(x2 - 48, y2);
          ctx.stroke();
        });
      });
    }
    ctx.setLineDash([]);
    ctx.restore();

    // 2. 绘制每层节点卡片
    for (let vi = 0; vi < visCount; vi++) {
      const fIdx = visStart + vi;
      const row = floors[fIdx] || [];
      const cx = colX(vi);

      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#c4b5fd';
      ctx.font = 'bold 11px "PingFang SC", sans-serif';
      ctx.fillText(`第 ${fIdx + 1} 重`, cx, mapY + 52);
      ctx.restore();

      row.forEach((node) => {
        const cy = laneY(node.lane);
        const nw = 112, nh = 74;
        const nx = cx - nw / 2, ny = cy - nh / 2;
        const stMeta = NODE_STYLE[node.type] || NODE_STYLE.battle;
        const cleared = clearedSet.has(node.id);
        const reachable = isNodeReachable(run, node);

        App.UI.drawPanel(ctx, nx, ny, nw, nh, {
          r: 10,
          bg: cleared ? '#1e293b' : stMeta.bg,
          border: reachable ? '#fde047' : (cleared ? '#4ade80' : stMeta.border),
          lineWidth: reachable ? 2.6 : 1.4,
        });

        ctx.save();
        if (!cleared && !reachable && node.floor > (run.currentFloor || 0) + 1) ctx.globalAlpha = 0.65;
        ctx.textAlign = 'center';
        ctx.fillStyle = cleared ? '#4ade80' : stMeta.col;
        ctx.font = 'bold 12px "PingFang SC", sans-serif';
        ctx.fillText(`${stMeta.glyph} ${stMeta.tag}`, cx, ny + 20);

        ctx.fillStyle = '#f8fafc';
        ctx.font = '10px "PingFang SC", sans-serif';
        const subLabel = node.bossId && App.Config.GENERALS[node.bossId]
          ? `守将:${App.Config.GENERALS[node.bossId].name}`
          : node.name;
        ctx.fillText(subLabel, cx, ny + 40, nw - 12);

        ctx.fillStyle = cleared ? '#86efac' : (reachable ? '#fde047' : '#94a3b8');
        ctx.font = 'bold 10px "PingFang SC", sans-serif';
        ctx.fillText(cleared ? '✓ 已破阵' : (reachable ? '▶ 点击进军' : '未连通'), cx, ny + 60);
        ctx.restore();

        if (reachable) {
          App.UI.addHit(nx, ny, nw, nh, () => {
            if (node.type === 'battle' || node.type === 'elite' || node.type === 'boss') {
              launchBazhenNodeBattle(run, node);
            } else {
              App.State.bazhenNode(node.id, 'enter', '');
            }
          });
        }
      });
    }

    // 右侧：本局状态、助战神将与已获奇策遗物栏
    const rx = 648, ry = 114, rw = W - rx - 28, rh = 406;
    App.UI.drawPanel(ctx, rx, ry, rw, rh, { r: 11, bg: '#22140c', border: '#d97706', lineWidth: 1.6 });

    ctx.save();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 13.5px "PingFang SC", serif';
    ctx.fillText(`阵图古币：${run.coins || 0}   |   玄玉：+${run.tokensEarned || 0}`, rx + 14, ry + 24);

    const gg = run.guestGeneral;
    if (gg && App.Config.GENERALS[gg.id]) {
      ctx.fillStyle = '#67e8f9';
      ctx.font = 'bold 11.5px "PingFang SC", sans-serif';
      ctx.fillText(`助战神将：[${gg.ascend === 'mo' ? '魔' : '神'}]${App.Config.GENERALS[gg.id].name} Lv.${gg.lv}`, rx + 14, ry + 48);
    } else {
      ctx.fillStyle = '#a8a29e';
      ctx.font = '11px "PingFang SC", sans-serif';
      ctx.fillText('助战神将：踏入【借将草庐】免费延请', rx + 14, ry + 48);
    }

    const relics = (run.relics || []).map((id) => getRelicById(id));
    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 12px "PingFang SC", sans-serif';
    ctx.fillText(`已获武侯奇策 (${relics.length})：`, rx + 14, ry + 74);
    ctx.restore();

    const rPerPage = 5;
    const rPages = Math.max(1, Math.ceil(relics.length / rPerPage));
    if (relicPage >= rPages) relicPage = rPages - 1;
    relics.slice(relicPage * rPerPage, (relicPage + 1) * rPerPage).forEach((rl, i) => {
      const cy = ry + 86 + i * 50;
      App.UI.drawPanel(ctx, rx + 10, cy, rw - 20, 44, {
        r: 7, bg: 'rgba(0,0,0,0.45)', border: rl.color || '#facc15', lineWidth: 1.2,
      });
      ctx.save();
      ctx.textAlign = 'left';
      ctx.fillStyle = rl.color || '#fde047';
      ctx.font = 'bold 11.5px "PingFang SC", sans-serif';
      ctx.fillText(`【${rl.name}】`, rx + 16, cy + 16);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '9.8px "PingFang SC", sans-serif';
      ctx.fillText(rl.desc || '', rx + 16, cy + 34, rw - 32);
      ctx.restore();
      App.UI.addHit(rx + 10, cy, rw - 20, 44, () => App.UI.showToast(`【${rl.name}】${rl.desc}`, '#fde047'));
    });

    if (rPages > 1) {
      App.UI.drawPagination(ctx, rx + 12, ry + 340, rw - 24, 24, relicPage, rPages, (np) => { relicPage = np; });
    }

    App.UI.drawButton(ctx, rx + 14, ry + rh - 38, rw - 28, 30, confirmAbandon ? '再次点击确认放弃结算' : '放弃本轮推演并结算', {
      r: 7, grad: confirmAbandon ? ['#dc2626', '#991b1b'] : ['#57534e', '#44403c'], border: '#fca5a5', fontSize: 11.5,
    }, () => {
      if (!confirmAbandon) {
        confirmAbandon = true;
        App.UI.showToast('再次点击将结束当前八阵推演！', '#fbbf24');
        return;
      }
      confirmAbandon = false;
      App.State.bazhenAbandon();
    });

    // 3. 弹出层：待选三选一奇策遗物 或 奇遇/借将/商铺交互框！
    if (run.pendingRelics && run.pendingRelics.length > 0) {
      drawPendingRelicsModal(ctx, W, H, run.pendingRelics);
    } else if (run.pendingNode && run.pendingNode.type) {
      drawPendingNodeModal(ctx, W, H, run, run.pendingNode);
    }
  }

  function drawPendingRelicsModal(ctx, W, H, relicIds) {
    App.UI.addHit(0, 0, W, H, () => {}, { silent: true });
    ctx.save();
    ctx.fillStyle = 'rgba(8, 5, 16, 0.82)';
    App.Platform.fillScreen(ctx);
    ctx.restore();

    const mw = 748, mh = 336;
    const mx = Math.round((W - mw) / 2), my = Math.round((H - mh) / 2) + 10;
    App.UI.drawPanel(ctx, mx, my, mw, mh, { r: 15, bg: '#1a0e29', border: '#facc15', lineWidth: 2.4 });

    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 18px "PingFang SC", serif';
    ctx.fillText('✦ 武侯奇策 · 择一入阵加持全军 ✦', W / 2, my + 32);
    ctx.restore();

    const cw = 224, ch = 256, gap = 16;
    const sx0 = mx + Math.round((mw - (cw * relicIds.length + gap * (relicIds.length - 1))) / 2);
    relicIds.forEach((rid, idx) => {
      const rl = getRelicById(rid);
      const cx = sx0 + idx * (cw + gap);
      const cy = my + 56;
      const isRed = rl.quality === 'red';
      const isGold = rl.quality === 'gold';
      App.UI.drawPanel(ctx, cx, cy, cw, ch, {
        r: 12,
        bg: isRed ? '#3b0d1e' : (isGold ? '#361e09' : '#26133d'),
        border: rl.color || '#facc15',
        lineWidth: 2,
      });

      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = rl.color || '#fde047';
      ctx.font = 'bold 11px "PingFang SC", sans-serif';
      ctx.fillText(rl.tag || (isRed ? '绝世奇策' : (isGold ? '仙品奇策' : '玄门奇策')), cx + cw / 2, cy + 24);

      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 16.5px "PingFang SC", serif';
      ctx.fillText(`【${rl.name}】`, cx + cw / 2, cy + 58, cw - 20);

      ctx.fillStyle = '#f8fafc';
      ctx.font = '12px "PingFang SC", sans-serif';
      App.UI.drawWrappedText(ctx, rl.desc || '', cx + cw / 2, cy + 98, cw - 28, 19, 'center');
      ctx.restore();

      App.UI.drawButton(ctx, cx + 22, cy + ch - 52, cw - 44, 38, '择此奇策 ▶', {
        r: 9, grad: isRed ? ['#e11d48', '#881337'] : ['#d97706', '#92400e'], border: '#fef08a', fontSize: 13,
      }, () => App.State.bazhenPickRelic(rid));
    });
  }

  function drawPendingNodeModal(ctx, W, H, run, pn) {
    App.UI.addHit(0, 0, W, H, () => {}, { silent: true });
    ctx.save();
    ctx.fillStyle = 'rgba(8, 5, 14, 0.82)';
    App.Platform.fillScreen(ctx);
    ctx.restore();

    const mw = 680, mh = 340;
    const mx = Math.round((W - mw) / 2), my = Math.round((H - mh) / 2) + 8;
    App.UI.drawPanel(ctx, mx, my, mw, mh, { r: 15, bg: '#22130b', border: '#facc15', lineWidth: 2.4 });

    if (pn.type === 'event') {
      const ev = pn.event || { title: '八阵奇遇', desc: '', choices: [] };
      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 19px "PingFang SC", serif';
      ctx.fillText(`🏮 ${ev.title}`, W / 2, my + 38);
      ctx.fillStyle = '#fed7aa';
      ctx.font = '13px "PingFang SC", sans-serif';
      App.UI.drawWrappedText(ctx, ev.desc || '', W / 2, my + 84, mw - 80, 22, 'center');
      ctx.restore();

      (ev.choices || []).forEach((ch, idx) => {
        const by = my + 168 + idx * 62;
        const needCoins = ch.coinCost || 0;
        const lack = needCoins > 0 && (run.coins || 0) < needCoins;
        App.UI.drawButton(ctx, mx + 64, by, mw - 128, 46, ch.label, {
          r: 10, grad: idx === 0 ? ['#d97706', '#92400e'] : ['#0369a1', '#0c4a6e'], border: '#fef08a', fontSize: 13.5, disabled: lack,
        }, () => App.State.bazhenNode(pn.id, 'choose', ch.id));
      });
    } else if (pn.type === 'merc') {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 18px "PingFang SC", serif';
      ctx.fillText('🐎 卧龙借将庐 · 免费延请一位满级神魔名将随军破阵！', W / 2, my + 34);
      ctx.restore();

      const offers = pn.mercOffers || [];
      const cw = 196, ch = 248, gap = 16;
      const sx0 = mx + Math.round((mw - (cw * offers.length + gap * Math.max(0, offers.length - 1))) / 2);
      offers.forEach((m, idx) => {
        const g = App.Config.GENERALS[m.id] || { name: m.id, skillName: '' };
        const cx = sx0 + idx * (cw + gap), cy = my + 62;
        const isXian = m.ascend === 'xian';
        App.UI.drawPanel(ctx, cx, cy, cw, ch, {
          r: 11, bg: isXian ? '#0f293a' : '#2e1038', border: isXian ? '#67e8f9' : '#f472b6', lineWidth: 2,
        });
        App.Portraits.drawGeneralPortrait(ctx, m.id, cx + (cw - 68) / 2, cy + 16, 68, {
          radius: 9, border: '#fde047', lineWidth: 2, ascend: m.ascend,
        });
        ctx.save();
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fef08a';
        ctx.font = 'bold 15px "PingFang SC", serif';
        ctx.fillText(`[${isXian ? '神' : '魔'}] ${g.name}`, cx + cw / 2, cy + 108);
        ctx.fillStyle = '#86efac';
        ctx.font = 'bold 11.5px "PingFang SC", sans-serif';
        ctx.fillText(`Lv.${m.lv} · 5★ · ${isXian ? '神' : '魔'}${m.ascendTier}重`, cx + cw / 2, cy + 130);
        ctx.fillStyle = '#cbd5e1';
        ctx.font = '11px "PingFang SC", sans-serif';
        ctx.fillText(`绝技：${g.skillName || '无双'}`, cx + cw / 2, cy + 154, cw - 20);
        ctx.fillText('作为第6位助战神将登场', cx + cw / 2, cy + 174, cw - 20);
        ctx.restore();

        App.UI.drawButton(ctx, cx + 18, cy + ch - 48, cw - 36, 36, '延请入阵 ▶', {
          r: 8, grad: ['#16a34a', '#15803d'], border: '#bbf7d0', fontSize: 13,
        }, () => App.State.bazhenNode(pn.id, 'hire', m.id));
      });
    } else if (pn.type === 'shop') {
      ctx.save();
      ctx.textAlign = 'left';
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 18px "PingFang SC", serif';
      ctx.fillText(`💰 行军奇货铺（持有阵图古币：${run.coins || 0}）`, mx + 24, my + 34);
      ctx.restore();

      App.UI.drawButton(ctx, mx + mw - 134, my + 16, 112, 32, '拔营离开 ▶', {
        r: 8, grad: ['#0369a1', '#0c4a6e'], border: '#bae6fd', fontSize: 12.5,
      }, () => App.State.bazhenNode(pn.id, 'leave', ''));

      const shopIds = pn.shopRelics || [];
      shopIds.forEach((rid, idx) => {
        const rl = getRelicById(rid);
        const cx = mx + 24 + idx * 160, cy = my + 64, cw = 150, ch = 246;
        const price = rl.price || 80;
        App.UI.drawPanel(ctx, cx, cy, cw, ch, { r: 10, bg: '#2d180c', border: rl.color || '#facc15', lineWidth: 1.6 });
        ctx.save();
        ctx.textAlign = 'center';
        ctx.fillStyle = rl.color || '#fde047';
        ctx.font = 'bold 13.5px "PingFang SC", serif';
        ctx.fillText(rl.name, cx + cw / 2, cy + 28, cw - 12);
        ctx.fillStyle = '#e2e8f0';
        ctx.font = '10.5px "PingFang SC", sans-serif';
        App.UI.drawWrappedText(ctx, rl.desc || '', cx + cw / 2, cy + 62, cw - 18, 16, 'center');
        ctx.restore();

        App.UI.drawButton(ctx, cx + 12, cy + ch - 44, cw - 24, 32, `${price} 古币购买`, {
          r: 7, grad: ['#d97706', '#92400e'], border: '#fef08a', fontSize: 11.5, disabled: (run.coins || 0) < price,
        }, () => App.State.bazhenNode(pn.id, 'buy', rid));
      });

      // 第 4 格：全军休整复活满血
      const hx = mx + 24 + 3 * 160, hy = my + 64, hw = 148, hh = 246;
      App.UI.drawPanel(ctx, hx, hy, hw, hh, { r: 10, bg: '#0c2e1f', border: '#4ade80', lineWidth: 1.6 });
      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#86efac';
      ctx.font = 'bold 14px "PingFang SC", serif';
      ctx.fillText('🌿 军营汤泉休整', hx + hw / 2, hy + 34);
      ctx.fillStyle = '#d1fae5';
      ctx.font = '11px "PingFang SC", sans-serif';
      App.UI.drawWrappedText(ctx, '复活所有折损名将，并将全军气血恢复至 100%！', hx + hw / 2, hy + 82, hw - 20, 18, 'center');
      ctx.restore();
      App.UI.drawButton(ctx, hx + 12, hy + hh - 44, hw - 24, 32, pn.healed ? '已休整' : '35 古币休整', {
        r: 7, grad: ['#16a34a', '#15803d'], border: '#bbf7d0', fontSize: 11.5, disabled: !!pn.healed || (run.coins || 0) < 35,
      }, () => App.State.bazhenNode(pn.id, 'heal', ''));
    }
  }

  function drawRedeemShop(ctx, W) {
    const st = App.State.get();
    const shop = (App.Config.BAZHEN_V2 && App.Config.BAZHEN_V2.redeemShop) || [];
    const today = App.State.getTodayKey();
    const daily = (st.bazhenShopDaily && st.bazhenShopDaily.date === today) ? st.bazhenShopDaily : {};

    ctx.save();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#7c2d12';
    ctx.font = 'bold 14px "PingFang SC", serif';
    ctx.fillText(`持有八阵玄玉：${st.bazhenTokens || 0} 枚（通关八阵图各重阵门与奇遇稳定产出）`, 42, 130);
    ctx.restore();

    shop.slice(0, 8).forEach((it, i) => {
      const x = 38 + (i % 4) * 224, y = 148 + Math.floor(i / 4) * 182;
      const left = Math.max(0, (it.dailyLimit || 1) - (daily[it.id] || 0));
      App.UI.drawPanel(ctx, x, y, 212, 170, { r: 10, bg: '#fff7e0', border: '#a16207', lineWidth: 1.3 });
      if (it.reward && it.reward.type === 'item') {
        App.Sprites.drawEquipIcon(ctx, it.reward.id, x + 14, y + 16, 58, { radius: 8 });
      } else {
        App.UI.drawMiniIcon(ctx, 'res_gold', x + 18, y + 20, 48);
      }
      ctx.save();
      ctx.textAlign = 'left';
      ctx.fillStyle = '#451a03';
      ctx.font = 'bold 13.5px "PingFang SC", sans-serif';
      ctx.fillText(it.name, x + 82, y + 34, 120);
      ctx.fillStyle = '#92400e';
      ctx.font = '11.5px "PingFang SC", sans-serif';
      ctx.fillText(`今日可兑 ${left}/${it.dailyLimit || 1}`, x + 82, y + 58);
      ctx.fillStyle = '#b45309';
      ctx.font = 'bold 12.5px "PingFang SC", sans-serif';
      ctx.fillText(`消耗：${it.price} 八阵玄玉`, x + 16, y + 102);
      ctx.restore();

      App.UI.drawButton(ctx, x + 14, y + 120, 184, 36, left > 0 ? '兑换秘宝' : '今日已兑完', {
        r: 8, grad: ['#b45309', '#78350f'], border: '#fde68a', fontSize: 13, disabled: left <= 0 || (st.bazhenTokens || 0) < it.price,
      }, () => App.State.bazhenRedeem(it.id));
    });
  }

  function drawRelicCodex(ctx, W) {
    const relics = (App.Config.BAZHEN_V2 && App.Config.BAZHEN_V2.relics) || [];
    const per = 6;
    const totalP = Math.max(1, Math.ceil(relics.length / per));
    if (codexPage >= totalP) codexPage = totalP - 1;
    App.UI.drawPagination(ctx, W - 270, 114, 228, 25, codexPage, totalP, (np) => { codexPage = np; }, { bg: '#5c2c16', border: '#a16207' });

    ctx.save();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#451a03';
    ctx.font = 'bold 13.5px "PingFang SC", serif';
    ctx.fillText(`武侯八阵奇策遗物全图鉴（共 ${relics.length} 种质变奇策，支持叠加构筑）`, 42, 130);
    ctx.restore();

    relics.slice(codexPage * per, (codexPage + 1) * per).forEach((rl, i) => {
      const x = 38 + (i % 3) * 298, y = 148 + Math.floor(i / 3) * 182;
      App.UI.drawPanel(ctx, x, y, 286, 168, { r: 10, bg: '#22132e', border: rl.color || '#d4a34b', lineWidth: 1.8 });
      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = rl.color || '#fde047';
      ctx.font = 'bold 11px "PingFang SC", sans-serif';
      ctx.fillText(`${rl.tag || '奇策'} · 商铺价 ${rl.price || 80} 古币`, x + 143, y + 24);
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 16px "PingFang SC", serif';
      ctx.fillText(`【${rl.name}】`, x + 143, y + 54);
      ctx.fillStyle = '#f1f5f9';
      ctx.font = '12px "PingFang SC", sans-serif';
      App.UI.drawWrappedText(ctx, rl.desc || '', x + 143, y + 92, 250, 19, 'center');
      ctx.restore();
    });
  }

  function render(ctx) {
    const W = App.Platform.LOGICAL_W, H = App.Platform.LOGICAL_H;
    const st = App.State.get();
    const run = st.bazhenRun && st.bazhenRun.active ? st.bazhenRun : null;

    ctx.fillStyle = '#1b1008';
    App.Platform.fillScreen(ctx);
    App.Scenes.map.drawTopBar(ctx);

    App.UI.drawPanel(ctx, 22, 58, W - 44, 474, { r: 14, bg: subView === 'shop' ? '#f4e6c4' : '#2a180d', border: '#d4a34b', lineWidth: 2 });
    App.UI.drawPanel(ctx, 32, 66, W - 64, 42, { r: 10, bg: '#451a03', border: '#facc15', lineWidth: 1.8 });
    App.UI.drawCloseButton(ctx, W - 70, 71, 32, () => App.Main.goScene('challenge'));

    const tabs = [
      { id: 'expedition', label: run ? `☯ 破阵沙盘(第${run.currentFloor || 0}重)` : '☯ 八阵起阵推演' },
      { id: 'shop', label: `💎 八阵秘宝阁(${st.bazhenTokens || 0})` },
      { id: 'codex', label: '📖 奇策遗物图鉴' },
    ];
    tabs.forEach((t, i) => {
      const on = subView === t.id;
      App.UI.drawButton(ctx, 42 + i * 184, 72, 176, 30, t.label, {
        r: 7,
        grad: on ? ['#c27820', '#7c2d12'] : ['#78350f', '#2e1065'],
        border: on ? '#fef08a' : '#d4a34b',
        fontSize: 12,
      }, () => { subView = t.id; });
    });

    if (subView === 'shop') drawRedeemShop(ctx, W);
    else if (subView === 'codex') drawRelicCodex(ctx, W);
    else if (run) drawActiveRun(ctx, W, H, run);
    else drawStartPanel(ctx, W);
  }

  App.Scenes = App.Scenes || {};
  App.Scenes.bazhen = { enter, render };
})(typeof globalThis !== 'undefined' ? globalThis : window);
