(function (root) {
  const App = (root.SiXiang = root.SiXiang || {});

  // 魔将挑战：左侧阵营筛选 + 右侧上下滚动魔将卡片网格（告别分页！）
  let scrollY = 0;
  let maxScrollY = 0;
  let factionFilter = 'all';

  const FACTION_TABS = [
    { id: 'all', label: '全部魔将' },
    { id: 'wei', label: '曹魏魔将' },
    { id: 'shu', label: '蜀汉魔将' },
    { id: 'wu', label: '东吴魔将' },
    { id: 'qun', label: '群雄魔将' },
  ];

  function enter(params) {
    scrollY = 0;
    if (params && params.reset) {
      factionFilter = 'all';
    }
  }

  function onDrag(dx, dy) {
    if (maxScrollY > 0) {
      scrollY = Math.max(0, Math.min(maxScrollY, scrollY - dy));
    }
  }

  function challenge(d) {
    const g = App.Config.GENERALS[d.generalId];
    if (!g) return App.UI.showToast('魔将配置有误', '#f87171');
    App.Main.startBattle('demon', d.id, {
      level: {
        id: d.id, name: d.name, order: 40, chapter: 20, biome: 'canyon',
        battleKey: d.battleKey || undefined,
        recommendedLv: d.enemyLv, difficultyMult: d.difficultyMult || 1, towers: 1, demon: d,
        enemyGenerals: [{ id: d.generalId, lv: d.enemyLv, isBoss: true }],
      },
    });
  }

  function todayKey() {
    const d = new Date(App.API.now());
    return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  }

  function render(ctx) {
    const W = App.Platform.LOGICAL_W, H = App.Platform.LOGICAL_H;
    const safe = App.Platform.getSafeBounds ? App.Platform.getSafeBounds() : { panelLeft: 16, panelRight: W - 16, panelW: W - 32 };
    const PX = safe.panelLeft, PR = safe.panelRight;
    const st = App.State.get(), C = App.Config;
    const myPower = App.State.getTeamPower();

    ctx.fillStyle = '#180b07';
    App.Platform.fillScreen(ctx);
    App.Scenes.map.drawTopBar(ctx);

    const allDemons = Object.keys(C.DEMONS).map((k) => Object.assign({ id: k }, C.DEMONS[k])).sort((a, b) => (a.order || 0) - (b.order || 0));

    // ================= 左侧竖排阵营筛选栏（加宽大按钮，手机端易点） =================
    const sideX = PX, sideW = 160, panelY = 58, panelH = 474;
    App.UI.drawPanel(ctx, sideX, panelY, sideW, panelH, { r: 12, bg: '#26100a', border: '#d97706', lineWidth: 1.8 });
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 14.5px "PingFang SC", serif';
    ctx.fillText('魔将讨伐榜', sideX + sideW / 2, panelY + 25);
    ctx.fillStyle = '#fde68a';
    ctx.font = '10px "PingFang SC", sans-serif';
    ctx.fillText('斩魔集信物招名将', sideX + sideW / 2, panelY + 45, sideW - 12);
    ctx.restore();

    FACTION_TABS.forEach((t, idx) => {
      const by = panelY + 60 + idx * 66;
      const active = factionFilter === t.id;
      const subset = t.id === 'all' ? allDemons : allDemons.filter((d) => (C.GENERALS[d.generalId] || {}).faction === t.id);
      const hasRedeem = subset.some((d) => ((st.demonTokens || {})[d.id] || 0) >= (d.tokensNeeded || 20));
      const label = t.id === 'all' ? `全部 (${allDemons.length})` : `${t.label} (${subset.length})`;
      App.UI.drawButton(ctx, sideX + 8, by, sideW - 16, 56, label, {
        r: 9,
        grad: active ? ['#b45309', '#78350f'] : ['#1c0a06', '#140704'],
        border: active ? '#fde047' : 'rgba(217, 119, 6, 0.48)',
        color: active ? '#fef08a' : '#fed7aa',
        fontSize: 13.5,
      }, () => {
        if (factionFilter !== t.id) {
          factionFilter = t.id;
          scrollY = 0;
        }
      });
      if (active) {
        ctx.save();
        ctx.fillStyle = '#fef08a';
        App.UI.roundRect(ctx, sideX + 12, by + 13, 4, 30, 2);
        ctx.fill();
        ctx.restore();
      }
      if (hasRedeem) {
        ctx.save();
        ctx.fillStyle = '#ef4444';
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(sideX + sideW - 12, by + 7, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    });

    // ================= 右侧全高上下滚动魔将卡片网格（无分页！） =================
    const mainX = sideX + sideW + 8;
    const mainW = PR - mainX;
    App.UI.drawPanel(ctx, mainX, panelY, mainW, panelH, { r: 12, bg: '#2c150e', border: '#d97706', lineWidth: 2 });

    const list = factionFilter === 'all'
      ? allDemons
      : allDemons.filter((d) => (C.GENERALS[d.generalId] || {}).faction === factionFilter);

    const today = (st.demonCounts && st.demonCounts.date === todayKey()) ? st.demonCounts : {};
    const clipX = mainX + 10, clipY = panelY + 10, clipW = mainW - 24, clipH = panelH - 20;
    const gapX = 10, gapY = 10;
    const cols = Math.max(3, Math.floor((clipW + gapX) / (210 + gapX)));
    const cardW = Math.floor((clipW - gapX * (cols - 1)) / cols);
    const cardH = 316;
    const portraitSz = 104;
    const totalRows = Math.ceil(list.length / cols);
    maxScrollY = Math.max(0, totalRows * cardH + Math.max(0, totalRows - 1) * gapY + 4 - clipH);
    scrollY = Math.max(0, Math.min(maxScrollY, scrollY));

    ctx.save();
    ctx.beginPath();
    ctx.rect(clipX - 2, clipY, clipW + 4, clipH);
    ctx.clip();

    list.forEach((d, i) => {
      const col = i % cols, row = Math.floor(i / cols);
      const x = clipX + col * (cardW + gapX), y = clipY + row * (cardH + gapY) - scrollY;
      if (y + cardH < clipY || y > clipY + clipH) return;
      const g = C.GENERALS[d.generalId] || {};
      const tokens = (st.demonTokens || {})[d.id] || 0;
      const locked = (st.lordLevel || 1) < (d.unlockLordLv || 1);
      const left = Math.max(0, (d.dailyLimit || 3) - (today[d.id] || 0));
      const recPower = App.Config.scaleRecommendedPower('demon', d.recommendedPower || d.enemyLv * 1650, d);
      const canBeat = myPower >= recPower;

      App.UI.drawPanel(ctx, x, y, cardW, cardH, { r: 12, bg: '#381911', border: '#f59e0b', lineWidth: 1.8 });
      App.UI.drawPanel(ctx, x + 5, y + 5, cardW - 10, cardH - 10, { r: 9, bg: 'rgba(28, 10, 6, 0.58)', border: 'rgba(248, 113, 113, 0.35)', lineWidth: 1 });

      ctx.save();
      const aura = ctx.createRadialGradient(x + cardW / 2, y + 66, 10, x + cardW / 2, y + 66, 70);
      aura.addColorStop(0, 'rgba(220, 38, 38, 0.48)');
      aura.addColorStop(1, 'rgba(220, 38, 38, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath(); ctx.arc(x + cardW / 2, y + 66, 70, 0, Math.PI * 2); ctx.fill();
      ctx.restore();

      App.Portraits.drawGeneralPortrait(ctx, d.generalId, x + (cardW - portraitSz) / 2, y + 14, portraitSz, {
        radius: 11, border: '#fbbf24', lineWidth: 2.2,
      });

      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 16px "PingFang SC", serif';
      ctx.fillText(d.name, x + cardW / 2, y + 138, cardW - 20);

      ctx.fillStyle = canBeat ? '#86efac' : '#fca5a5';
      ctx.font = 'bold 11px "PingFang SC", sans-serif';
      ctx.fillText(`推荐战力 ${recPower}`, x + cardW / 2, y + 158, cardW - 20);

      ctx.fillStyle = 'rgba(20, 8, 4, 0.78)';
      App.UI.roundRect(ctx, x + 10, y + 168, cardW - 20, 24, 6);
      ctx.fill();
      ctx.fillStyle = '#fde68a';
      ctx.font = '10px "PingFang SC", sans-serif';
      ctx.fillText(`掉落: 信物×${d.tokensPerWin} · 钱+${d.rewardGold} · 魂+${d.rewardSoul}`, x + cardW / 2, y + 183, cardW - 26);

      ctx.fillStyle = '#fed7aa';
      ctx.font = 'bold 11px "PingFang SC", sans-serif';
      ctx.fillText(`${g.rarity || 'SS'} 名将【${g.name || ''}】信物：${tokens} / ${d.tokensNeeded}`, x + cardW / 2, y + 210, cardW - 20);
      ctx.restore();

      App.UI.drawBar(ctx, x + 16, y + 220, cardW - 32, 8, Math.min(1, tokens / Math.max(1, d.tokensNeeded)), '#f59e0b', '#180906');

      if (tokens >= d.tokensNeeded) {
        const rBtnY = y + 234;
        const rInView = rBtnY + 26 > clipY && rBtnY < clipY + clipH;
        App.UI.drawButton(ctx, x + 14, rBtnY, cardW - 28, 26, `✦ 立即招募【${g.name}】`, {
          r: 7, grad: ['#d97706', '#92400e'], border: '#fef08a', fontSize: 11, disabled: !rInView,
        }, rInView ? () => App.State.demonRedeem(d.id) : null);
      } else if (g.skillName) {
        ctx.save();
        ctx.textAlign = 'center';
        ctx.fillStyle = '#d6c4a8';
        ctx.font = '10px "PingFang SC", sans-serif';
        ctx.fillText(`绝技【${g.skillName}】`, x + cardW / 2, y + 247, cardW - 24);
        ctx.restore();
      }

      const cBtnY = y + 262;
      const cInView = cBtnY + 42 > clipY && cBtnY < clipY + clipH;
      App.UI.drawButton(ctx, x + 14, cBtnY, cardW - 28, 42, locked ? `主公 Lv.${d.unlockLordLv} 开启` : (left > 0 ? '挥师讨伐魔将' : '今日次数已尽'), {
        r: 9,
        grad: ['#dc2626', '#7f1d1d'],
        border: '#fde047',
        fontSize: 13,
        subText: locked || left <= 0 ? undefined : `耗 ${App.State.getStaminaCost(d.staminaCost)} 粮草 · 今日剩 ${left} 次`,
        disabled: locked || left <= 0 || !cInView,
      }, cInView ? () => challenge(d) : null);
    });
    ctx.restore();

    if (maxScrollY > 0) {
      const sbX = mainX + mainW - 9;
      const thumbH = Math.max(34, Math.round((clipH / (clipH + maxScrollY)) * clipH));
      const thumbY = clipY + Math.round((scrollY / maxScrollY) * (clipH - thumbH));
      ctx.save();
      App.UI.roundRect(ctx, sbX, clipY, 5, clipH, 2.5);
      ctx.fillStyle = 'rgba(217, 119, 6, 0.22)'; ctx.fill();
      App.UI.roundRect(ctx, sbX, thumbY, 5, thumbH, 2.5);
      ctx.fillStyle = 'rgba(250, 204, 21, 0.82)'; ctx.fill();
      ctx.restore();
    }
  }

  App.Scenes = App.Scenes || {};
  App.Scenes.demon = { enter, render, onDrag };
})(typeof globalThis !== 'undefined' ? globalThis : window);
