(function (root) {
  const App = (root.SiXiang = root.SiXiang || {});

  const ART_KEY = {
    tomb: 'dungeon_tomb',
    treasury: 'dungeon_treasury',
    defend: 'dungeon_defend',
    pass: 'dungeon_pass',
    escort: 'dungeon_escort',
    bazhen: 'dungeon_pass',
    chaos: 'dungeon_chaos',
    xian: 'dungeon_xian',
    mo: 'dungeon_mo',
    beast_xian: 'dungeon_xian',
    beast_mo: 'dungeon_mo',
  };
  const DEFAULT_ASCEND_CHALLENGES = {
    xian: {
      name: '成神副本 · 九天封神台',
      desc: '登临昆仑九重封神台迎战天界神尊，掉落【九转封神丹】与【太初神灵髓】，助150级名将晋升成神（等级.神）',
      unlockLordLv: 20, staminaCost: 12, dailyLimit: 3, recommendedPower: 132000, enemyLv: 38, difficultyMult: 1,
      tierStepLv: 15, tierRewardStep: 0.35, maxTier: 5, healPct: 0.20,
      passes: [{ name: '南天神门', generalId: 'zhaoyun' }, { name: '紫微神阙', generalId: 'zhugeliang' }, { name: '九天封神坛', generalId: 'liubei' }],
    },
    mo: {
      name: '成魔副本 · 幽冥魔渊',
      desc: '深入九幽血海炼狱激战修罗魔尊，掉落【九幽化魔丹】与【炼狱魔煞晶】，助150级名将觉醒成魔（等级.魔）',
      unlockLordLv: 20, staminaCost: 12, dailyLimit: 3, recommendedPower: 132000, enemyLv: 38, difficultyMult: 1,
      tierStepLv: 15, tierRewardStep: 0.35, maxTier: 5, healPct: 0.16,
      passes: [{ name: '修罗血池', generalId: 'zhangliao' }, { name: '炼狱魔殿', generalId: 'dianwei' }, { name: '九幽魔坛', generalId: 'lvbu' }],
    },
    beast_xian: {
      name: '神兽成神 · 万兽封神坛',
      desc: '踏入太虚昆仑万兽封神坛迎战护道圣兽，必掉【万兽封神丹】【太初圣兽髓】，满关额外掉【神·凌霄瑞兽套】部件',
      unlockLordLv: 20, minBeastLv: 120, minBeastStar: 10, staminaCost: 12, dailyLimit: 3, recommendedPower: 168000, enemyLv: 46, difficultyMult: 1,
      tierStepLv: 15, tierRewardStep: 0.35, maxTier: 5, healPct: 0.22,
      passes: [{ name: '东海神渊', beastId: 'qinglong' }, { name: '昆仑瑞境', beastId: 'qilin' }, { name: '太虚封神坛', beastId: 'zhulong' }],
    },
    beast_mo: {
      name: '神兽成魔 · 洪荒魔兽渊',
      desc: '深入洪荒九幽血海兽狱激战灭世凶兽，必掉【九幽化魔兽丹】【炼狱魔兽晶】，满关额外掉【魔·深渊凶神套】部件',
      unlockLordLv: 20, minBeastLv: 120, minBeastStar: 10, staminaCost: 12, dailyLimit: 3, recommendedPower: 168000, enemyLv: 46, difficultyMult: 1,
      tierStepLv: 15, tierRewardStep: 0.35, maxTier: 5, healPct: 0.18,
      passes: [{ name: '西极煞渊', beastId: 'baihu' }, { name: '噬天魔窟', beastId: 'taotie' }, { name: '归墟魔兽坛', beastId: 'hundun' }],
    },
  };
  const TIER_NAMES = ['初阶', '灵阶', '玄阶', '地阶', '天阶'];
  let subTab = 'normal'; // normal | ascend | beastAscend
  let chaosPick = false;
  let chaosScrollY = 0;
  let maxChaosScrollY = 0;
  let mainScrollY = 0;
  let maxMainScrollY = 0;

  function enter(params) {
    chaosPick = false;
    chaosScrollY = 0;
    mainScrollY = 0;
    if (params && params.tab) {
      subTab = params.tab === 'beastAscend' ? 'beastAscend' : (params.tab === 'ascend' ? 'ascend' : 'normal');
    }
  }

  function onDrag(dx, dy) {
    if (chaosPick) {
      if (maxChaosScrollY > 0) chaosScrollY = Math.max(0, Math.min(maxChaosScrollY, chaosScrollY - dy));
    } else if (subTab === 'normal') {
      if (maxMainScrollY > 0) mainScrollY = Math.max(0, Math.min(maxMainScrollY, mainScrollY - dy));
    }
  }

  function calcRealmTier(cfg, lordLv) {
    const unlockLv = cfg.unlockLordLv || 8;
    const stepLv = Math.max(5, cfg.tierStepLv || 15);
    const maxTier = Math.max(1, cfg.maxTier || 5);
    const tier = Math.min(maxTier, 1 + Math.floor(Math.max(0, (lordLv || 1) - unlockLv) / stepLv));
    const rewardMult = 1 + (tier - 1) * (cfg.tierRewardStep || 0.35);
    const scaledEnemyLv = (cfg.enemyLv || 10) + (tier - 1) * 5;
    return { tier, name: TIER_NAMES[Math.min(TIER_NAMES.length - 1, tier - 1)] || (`${tier}阶`), rewardMult, scaledEnemyLv };
  }

  function start(mode, cfg, bossId) {
    const st = App.State.get();
    const rt = calcRealmTier(cfg, st.lordLevel || 1);
    const effCfg = Object.assign({}, cfg, { enemyLv: rt.scaledEnemyLv });
    const boss = bossId ? Object.assign({ id: bossId }, cfg.bosses[bossId]) : null;
    App.Main.startBattle(mode, bossId || '1', {
      level: {
        id: mode,
        name: boss ? `混沌四象坛 · ${boss.name}` : `${cfg.name}（${rt.name}）`,
        order: 20 + effCfg.enemyLv,
        chapter: 12,
        biome: (mode === 'xian' || mode === 'beast_xian') ? 'snow' : ((mode === 'pass' || mode === 'mo' || mode === 'beast_mo' || mode === 'bazhen') ? 'canyon' : 'plains'),
        battleKey: cfg.battleKey || undefined,
        recommendedLv: effCfg.enemyLv,
        difficultyMult: cfg.difficultyMult || 1,
        enemyGenerals: [],
        noDisaster: true,
        special: { type: mode, cfg: effCfg, boss },
      },
    });
  }

  function drawImageCover(ctx, img, dx, dy, dw, dh) {
    if (!img) return;
    const iw = img.naturalWidth || img.width || 0;
    const ih = img.naturalHeight || img.height || 0;
    if (!iw || !ih) {
      ctx.drawImage(img, dx, dy, dw, dh);
      return;
    }
    const sRatio = iw / ih;
    const dRatio = dw / dh;
    let sx = 0, sy = 0, sw = iw, sh = ih;
    if (sRatio > dRatio) {
      sw = ih * dRatio;
      sx = (iw - sw) / 2;
    } else {
      sh = iw / dRatio;
      sy = (ih - sh) / 2;
    }
    ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
  }

  function todayKey() {
    const d = new Date(App.API.now());
    return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  }

  function render(ctx) {
    const W = App.Platform.LOGICAL_W, H = App.Platform.LOGICAL_H;
    const safe = App.Platform.getSafeBounds ? App.Platform.getSafeBounds() : { panelLeft: 14, panelRight: W - 14, panelW: W - 28, centerX: W / 2 };
    const PX = safe.panelLeft, PR = safe.panelRight, PW = safe.panelW;
    const st = App.State.get(), C = App.Config;
    const myPower = App.State.getTeamPower();

    ctx.fillStyle = '#c8ad78';
    App.Platform.fillScreen(ctx);
    App.Scenes.map.drawTopBar(ctx);

    // 左侧竖排筛选栏（奇战秘境 / 神魔渡劫 / 神兽神魔，大按钮易点）
    const sideX = PX, sideW = 156, panelY = 58, panelH = 474;
    App.UI.drawPanel(ctx, sideX, panelY, sideW, panelH, { r: 12, bg: '#3b1c0c', border: '#b4823c', lineWidth: 1.8 });
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 14px "PingFang SC", serif';
    ctx.fillText(chaosPick ? '混沌四象坛' : '九州征战秘境', sideX + sideW / 2, panelY + 26, sideW - 12);
    ctx.restore();

    const chTabs = [
      { id: 'normal', label: '奇战秘境', grad: ['#d97706', '#92400e'], border: '#fef08a' },
      { id: 'ascend', label: '✦ 神魔渡劫', grad: ['#0f766e', '#115e59'], border: '#67e8f9' },
      { id: 'beastAscend', label: '✦ 神兽神魔', grad: ['#0369a1', '#0c4a6e'], border: '#f472b6' },
    ];
    chTabs.forEach((tb, idx) => {
      const act = !chaosPick && subTab === tb.id;
      const by = panelY + 52 + idx * 64;
      App.UI.drawButton(ctx, sideX + 8, by, sideW - 16, 54, tb.label, {
        r: 9,
        grad: act ? tb.grad : ['#291308', '#1f0e06'],
        border: act ? tb.border : 'rgba(212, 163, 75, 0.42)',
        color: act ? '#fffbeb' : '#e7d5b8',
        fontSize: 13.5,
      }, () => {
        chaosPick = false;
        subTab = tb.id;
        mainScrollY = 0;
      });
      if (act) {
        ctx.save();
        ctx.fillStyle = '#fef08a';
        App.UI.roundRect(ctx, sideX + 12, by + 13, 4, 28, 2);
        ctx.fill();
        ctx.restore();
      }
    });

    if (chaosPick) {
      App.UI.drawButton(ctx, sideX + 8, panelY + panelH - 48, sideW - 16, 38, '◀ 返回秘境', {
        r: 8, bg: '#5c2c16', border: '#fde047', fontSize: 11.5,
      }, () => { chaosPick = false; });
    }

    // 右侧主展示区（铺满至 PR）
    const mainX = sideX + sideW + 8;
    const mainW = PR - mainX;
    App.UI.drawPanel(ctx, mainX, panelY, mainW, panelH, { r: 12, bg: '#f4e6c4', border: '#7c4a21', lineWidth: 2 });

    const counts = (st.challengeCounts && st.challengeCounts.date === todayKey()) ? st.challengeCounts : {};

    // 子界面：混沌四象坛八荒凶兽选择（右侧上下滚动，无分页）
    if (chaosPick) {
      const cfg = C.CHALLENGES.chaos, ids = Object.keys(cfg.bosses || {});
      const clipX = mainX + 10, clipY = panelY + 10, clipW = mainW - 24, clipH = panelH - 20;
      const gapX = 10, gapY = 10;
      const cols = Math.max(3, Math.floor((clipW + gapX) / (210 + gapX)));
      const w = Math.floor((clipW - gapX * (cols - 1)) / cols);
      const h = 396;
      const totalRows = Math.ceil(ids.length / cols);
      maxChaosScrollY = Math.max(0, totalRows * h + Math.max(0, totalRows - 1) * gapY - clipH);
      chaosScrollY = Math.max(0, Math.min(maxChaosScrollY, chaosScrollY));

      ctx.save();
      ctx.beginPath();
      ctx.rect(clipX - 2, clipY, clipW + 4, clipH);
      ctx.clip();
      ids.forEach((id, i) => {
        const b = cfg.bosses[id];
        const col = i % cols, row = Math.floor(i / cols);
        const x = clipX + col * (w + gapX), y = clipY + row * (h + gapY) - chaosScrollY;
        if (y + h < clipY || y > clipY + clipH) return;
        const counter = C.BEASTS[b.counter] || {}, on = st.activeBeastId === b.counter;

        App.UI.drawPanel(ctx, x, y, w, h, { r: 12, bg: '#2c1609', border: on ? '#4ade80' : '#d4a34b', lineWidth: 2 });
        App.Portraits.drawBeastPortrait(ctx, b.sprite || id, x + (w - 124) / 2, y + 18, 124, { radius: 12, border: '#fbbf24', lineWidth: 2.2 });

        ctx.save();
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fef08a';
        ctx.font = 'bold 17px "PingFang SC", serif';
        ctx.fillText('太古凶兽 · ' + b.name, x + w / 2, y + 170, w - 16);

        ctx.fillStyle = 'rgba(15, 7, 3, 0.72)';
        App.UI.roundRect(ctx, x + 12, y + 186, w - 24, 54, 8);
        ctx.fill();
        ctx.fillStyle = on ? '#86efac' : '#fca5a5';
        ctx.font = 'bold 12px "PingFang SC", sans-serif';
        ctx.fillText(`破盾圣兽：${counter.name || b.counter}`, x + w / 2, y + 208, w - 28);
        ctx.font = '11px "PingFang SC", sans-serif';
        ctx.fillText(on ? '✦ 已随军上阵 · 破除护盾' : '⚠ 未上阵 · 凶兽护盾减伤九成', x + w / 2, y + 229, w - 28);

        ctx.fillStyle = '#fed7aa';
        ctx.font = 'bold 11.5px "PingFang SC", sans-serif';
        ctx.fillText(`必掉【${(C.EQUIP_SETS[b.setId] || {}).name || '神兽圣装'}】`, x + w / 2, y + 272, w - 20);
        ctx.restore();

        const btnY = y + h - 64;
        const inView = btnY + 48 > clipY && btnY < clipY + clipH;
        App.UI.drawButton(ctx, x + 16, btnY, w - 32, 48, '讨伐太古凶兽', {
          r: 10, grad: ['#dc2626', '#991b1b'], border: '#fef08a', fontSize: 13.5,
          subText: `耗 ${App.State.getStaminaCost(cfg.staminaCost)} 粮草`,
          disabled: !inView,
        }, inView ? () => start('chaos', cfg, id) : null);
      });
      ctx.restore();

      if (maxChaosScrollY > 0) {
        const sbX = mainX + mainW - 9;
        const thumbH = Math.max(34, Math.round((clipH / (clipH + maxChaosScrollY)) * clipH));
        const thumbY = clipY + Math.round((chaosScrollY / maxChaosScrollY) * (clipH - thumbH));
        ctx.save();
        App.UI.roundRect(ctx, sbX, clipY, 5, clipH, 2.5);
        ctx.fillStyle = 'rgba(124, 74, 33, 0.25)'; ctx.fill();
        App.UI.roundRect(ctx, sbX, thumbY, 5, thumbH, 2.5);
        ctx.fillStyle = 'rgba(180, 83, 9, 0.8)'; ctx.fill();
        ctx.restore();
      }
      return;
    }

    // 子界面：名将神魔渡劫 & 神兽神魔渡劫双副本（自适应平分右侧宽）
    if (subTab === 'ascend' || subTab === 'beastAscend') {
      const isBeastTab = subTab === 'beastAscend';
      const ac = C.ASCENSION || {};
      const xianPill = isBeastTab ? (ac.beastXianPillItem || 'beast_xian_pill') : (ac.xianPillItem || 'ascend_xian_pill');
      const xianSub = isBeastTab ? (ac.beastXianSubItem || 'beast_xian_jade') : (ac.xianSubItem || 'ascend_xian_jade');
      const moPill = isBeastTab ? (ac.beastMoPillItem || 'beast_mo_pill') : (ac.moPillItem || 'ascend_mo_pill');
      const moSub = isBeastTab ? (ac.beastMoSubItem || 'beast_mo_crystal') : (ac.moSubItem || 'ascend_mo_crystal');
      const pairModes = isBeastTab ? ['beast_xian', 'beast_mo'] : ['xian', 'mo'];
      const pairGap = 12;
      const pairW = Math.floor((mainW - 24 - pairGap) / 2);

      pairModes.forEach((mode, idx) => {
        const isXian = mode === 'xian' || mode === 'beast_xian';
        const cfg = Object.assign({}, DEFAULT_ASCEND_CHALLENGES[mode], (C.CHALLENGES && C.CHALLENGES[mode]) || {});
        const w = pairW, h = panelH - 24, x = mainX + 12 + idx * (pairW + pairGap), y = panelY + 12;
        const lordLocked = (st.lordLevel || 1) < (cfg.unlockLordLv || 20);
        const minBeastLv = cfg.minBeastLv || (isBeastTab ? 120 : 0);
        const minBeastStar = cfg.minBeastStar || (isBeastTab ? 10 : 0);
        let bestBeastLv = 0, bestBeastStar = 0, beastQualified = !isBeastTab;
        if (isBeastTab) {
          Object.values(st.ownedBeasts || {}).forEach((ob) => {
            if (!ob) return;
            const blv = ob.lv || 1, bst = ob.star || 1;
            if (blv >= minBeastLv && bst >= minBeastStar) beastQualified = true;
            if (blv * 20 + bst > bestBeastLv * 20 + bestBeastStar) {
              bestBeastLv = blv;
              bestBeastStar = bst;
            }
          });
        }
        const locked = lordLocked || !beastQualified;
        const left = Math.max(0, (cfg.dailyLimit || 3) - (counts[mode] || 0));
        const rt = calcRealmTier(cfg, st.lordLevel || 1);
        const baseRec = App.Config.scaleRecommendedPower(mode, cfg.recommendedPower || (isBeastTab ? 168000 : 96000), cfg);
        const recPower = Math.round(baseRec * (1 + (rt.tier - 1) * 0.25));
        const canBeat = myPower >= recPower;
        const cleared = !!(st.clearedLevels && st.clearedLevels[mode]);

        const pillId = isXian ? xianPill : moPill;
        const subId = isXian ? xianSub : moSub;
        const pillName = (C.ITEMS[pillId] && C.ITEMS[pillId].name)
          || (isBeastTab ? (isXian ? '万兽封神丹' : '九幽化魔兽丹') : (isXian ? '九转封神丹' : '九幽化魔丹'));
        const subName = (C.ITEMS[subId] && C.ITEMS[subId].name)
          || (isBeastTab ? (isXian ? '太初圣兽髓' : '炼狱魔兽晶') : (isXian ? '太初神灵髓' : '炼狱魔煞晶'));
        const pillCnt = App.State.getItemCount(pillId);
        const subCnt = App.State.getItemCount(subId);

        App.UI.drawPanel(ctx, x, y, w, h, {
          r: 12,
          bg: isXian ? '#0f2936' : '#260d24',
          border: isXian ? '#67e8f9' : '#f472b6',
          lineWidth: 2.2,
        });
        App.UI.drawPanel(ctx, x + 4, y + 4, w - 8, h - 8, {
          r: 9,
          bg: isXian ? 'rgba(8, 51, 68, 0.55)' : 'rgba(59, 7, 100, 0.45)',
          border: isXian ? 'rgba(254, 240, 138, 0.35)' : 'rgba(251, 113, 133, 0.35)',
          lineWidth: 1,
        });

        // 左侧 1:1 正方形原画景窗（152×152，端正大方绝不变扁）
        const art = App.Assets.get(ART_KEY[mode]) || App.Assets.get(isXian ? 'tower_pagoda' : 'dungeon_chaos');
        const artSz = 152;
        const ix = x + 14, iy = y + 14;
        ctx.save();
        App.UI.roundRect(ctx, ix, iy, artSz, artSz, 10);
        ctx.clip();
        if (art) drawImageCover(ctx, art, ix, iy, artSz, artSz);
        else { ctx.fillStyle = isXian ? '#164e63' : '#4a044e'; ctx.fillRect(ix, iy, artSz, artSz); }
        ctx.restore();

        // 神兽神魔副本：在方图右下角叠绘镇坛神兽圆章
        if (isBeastTab) {
          const bossBid = isXian ? 'qinglong' : 'baihu';
          App.Portraits.drawBeastPortrait(ctx, bossBid, ix + artSz - 54, iy + artSz - 54, 48, {
            radius: 24, border: isXian ? '#67e8f9' : '#f472b6', lineWidth: 2, raw: true, ascend: isXian ? 'xian' : 'mo',
          });
        }

        ctx.save();
        App.UI.roundRect(ctx, ix, iy, artSz, artSz, 10);
        ctx.strokeStyle = isXian ? '#67e8f9' : '#f472b6';
        ctx.lineWidth = 1.8;
        ctx.stroke();

        // 右侧信息区：顶栏标签 + 标题 + 正文说明
        const tx = ix + artSz + 14;
        const tw = x + w - 14 - tx;

        ctx.fillStyle = 'rgba(10, 15, 28, 0.85)';
        App.UI.roundRect(ctx, tx, iy, 114, 24, 6);
        ctx.fill();
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fef08a';
        ctx.font = 'bold 10px "PingFang SC", sans-serif';
        ctx.fillText(`${rt.name} · 赏×${rt.rewardMult.toFixed(2)}`, tx + 57, iy + 16, 108);

        ctx.fillStyle = cleared ? 'rgba(21, 128, 61, 0.90)' : 'rgba(120, 53, 15, 0.88)';
        App.UI.roundRect(ctx, tx + tw - 94, iy, 94, 24, 6);
        ctx.fill();
        ctx.fillStyle = cleared ? '#bbf7d0' : '#fde68a';
        ctx.fillText(cleared ? '★ 已证道通关' : '待首通证道', tx + tw - 47, iy + 16, 88);

        ctx.textAlign = 'left';
        ctx.fillStyle = isXian ? '#a5f3fc' : '#fbcfe8';
        ctx.font = 'bold 17px "PingFang SC", serif';
        ctx.fillText(cfg.name, tx, iy + 48, tw);

        ctx.fillStyle = '#f1f5f9';
        ctx.font = '10.5px "PingFang SC", sans-serif';
        const descLines = App.UI.wrapLinesCached(ctx, cfg.desc || '', tw).slice(0, 4);
        descLines.forEach((ln, li) => {
          ctx.fillText(ln, tx, iy + 74 + li * 21, tw);
        });

        // 下半区通宽：特性条 + 库存条 + 推荐战力
        ctx.textAlign = 'center';
        ctx.fillStyle = isXian ? '#67e8f9' : '#f472b6';
        ctx.font = 'bold 11.5px "PingFang SC", sans-serif';
        ctx.fillText(
          isBeastTab
            ? (isXian
              ? '✦ 神兽化神（神.苍穹青龙等）：三维暴涨 + 高额免伤 + 契约增幅'
              : '✦ 神兽入魔（魔.苍穹青龙等）：三维暴涨 + 毁灭暴伤 + 契约增幅')
            : (isXian
              ? '✦ 成神飞升（等级.神）：三维暴涨 + 高额免伤 + 绝技增伤 + 开局神力'
              : '✦ 成魔觉醒（等级.魔）：三维暴涨 + 毁灭暴伤 + 嗜血吸取 + 狂暴攻速'),
          x + w / 2, y + 198, w - 28
        );

        ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
        App.UI.roundRect(ctx, x + 14, y + 220, w - 28, 38, 8);
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.font = 'bold 12px "PingFang SC", sans-serif';
        ctx.fillText(`库存：【${pillName}】×${pillCnt}   ·   【${subName}】×${subCnt}`, x + w / 2, y + 244, w - 40);

        ctx.fillStyle = canBeat ? '#86efac' : '#fca5a5';
        ctx.font = 'bold 12.5px "PingFang SC", sans-serif';
        ctx.fillText(`推荐战力 ${recPower}   |   今日余 ${left}/${cfg.dailyLimit || 3} 次`, x + w / 2, y + 288);
        ctx.restore();

        const mainBtnLabel = lordLocked
          ? `主公 Lv.${cfg.unlockLordLv} 开启`
          : (!beastQualified
            ? `🔒 需${minBeastLv}级·${minBeastStar}★神兽`
            : (left > 0
              ? (isBeastTab ? (isXian ? '⚡ 登坛渡兽神劫' : '🔥 入渊渡兽魔劫') : (isXian ? '⚡ 登台渡神劫' : '🔥 入渊渡魔劫'))
              : '今日渡劫次数已尽'));
        const mainBtnSub = !locked && left > 0
          ? `耗 ${App.State.getStaminaCost(cfg.staminaCost || 12)} 粮草 · 掉丹髓+${isBeastTab ? (isXian ? '神·兽装' : '魔·兽装') : (isXian ? '神·套装' : '魔·套装')}`
          : (isBeastTab && !beastQualified
            ? (bestBeastLv > 0 ? `当前最高 Lv.${bestBeastLv}·${bestBeastStar}★` : '需先收服并培养神兽')
            : undefined);

        const btnGap = 10;
        const btn1W = Math.floor((w - 32 - btnGap) * 0.64);
        const btn2W = w - 32 - btnGap - btn1W;
        App.UI.drawButton(ctx, x + 16, y + h - 68, btn1W, 52, mainBtnLabel, {
          r: 10,
          grad: locked ? ['#475569', '#334155'] : (isXian ? ['#0284c7', '#0f4c5c'] : ['#be185d', '#7c2d12']),
          border: locked ? '#94a3b8' : '#fef08a',
          fontSize: 13.5,
          subText: mainBtnSub,
          disabled: lordLocked || (beastQualified && left <= 0),
        }, () => {
          if (isBeastTab && !beastQualified) {
            App.UI.showToast(`神兽觉醒至 ${minBeastStar}★ 且等级达到 Lv.${minBeastLv} 后，即可挑战【${cfg.name}】！`, '#fbbf24');
            return;
          }
          start(mode, cfg);
        });

        App.UI.drawButton(ctx, x + 16 + btn1W + btnGap, y + h - 68, btn2W, 52, isBeastTab ? '去万兽栏飞升' : '去名将营飞升', {
          r: 10,
          grad: ['#d97706', '#92400e'],
          border: '#fde68a',
          fontSize: 12.5,
          subText: isBeastTab ? `${minBeastLv}级${minBeastStar}★可用` : 'Lv.150满级可用',
        }, () => {
          if (isBeastTab) App.Main.goScene('beast', { openAscend: true });
          else App.Main.goScene('roster', { openAscend: true });
        });
      });
      return;
    }

    // 主界面：所有秘境大卡（右侧 3 列均分宽屏 + 上下丝滑滚动，彻底取消分页！）
    const modes = Object.keys(C.CHALLENGES).filter((m) => m !== 'xian' && m !== 'mo' && m !== 'beast_xian' && m !== 'beast_mo').sort((a, b) => (C.CHALLENGES[a].order || 0) - (C.CHALLENGES[b].order || 0));
    const clipX = mainX + 10, clipY = panelY + 10, clipW = mainW - 24, clipH = panelH - 20;
    const gapX = 10, gapY = 12;
    const cols = 3;
    const cw = Math.floor((clipW - gapX * (cols - 1)) / cols);
    const ch = 216;
    const totalRows = Math.ceil(modes.length / cols);
    maxMainScrollY = Math.max(0, totalRows * ch + Math.max(0, totalRows - 1) * gapY + 4 - clipH);
    mainScrollY = Math.max(0, Math.min(maxMainScrollY, mainScrollY));

    ctx.save();
    ctx.beginPath();
    ctx.rect(clipX - 2, clipY, clipW + 4, clipH);
    ctx.clip();

    modes.forEach((mode, i) => {
      const col = i % cols, row = Math.floor(i / cols);
      const cfg = C.CHALLENGES[mode];
      const x = clipX + col * (cw + gapX), y = clipY + row * (ch + gapY) - mainScrollY;
      if (y + ch < clipY || y > clipY + clipH) return;
      const locked = (st.lordLevel || 1) < (cfg.unlockLordLv || 1);
      const left = Math.max(0, (cfg.dailyLimit || 2) - (counts[mode] || 0));
      const rt = calcRealmTier(cfg, st.lordLevel || 1);
      const baseRec = App.Config.scaleRecommendedPower(mode, cfg.recommendedPower || 0, cfg);
      const recPower = Math.round(baseRec * (1 + (rt.tier - 1) * 0.25));
      const canBeat = myPower >= recPower;
      const [title, sub] = String(cfg.name || mode).split(' · ');

      App.UI.drawPanel(ctx, x, y, cw, ch, { r: 12, bg: mode === 'bazhen' ? '#2b180c' : '#32190b', border: mode === 'bazhen' ? '#d4a34b' : '#c28538', lineWidth: 1.8 });
      App.UI.drawPanel(ctx, x + 3, y + 3, cw - 6, ch - 6, { r: 9, bg: mode === 'bazhen' ? '#1f1108' : '#261207', border: 'rgba(254, 240, 138, 0.20)', lineWidth: 1 });

      // 左侧 1:1 正方形手绘景窗 (116 × 116) + 上方阶位签 + 下方副标题签
      const art = App.Assets.get(cfg.imgKey || ART_KEY[mode] || 'dungeon_tomb');
      const artSz = 116;
      const ix = x + 10, iy = y + 38;
      ctx.save();
      ctx.fillStyle = 'rgba(120, 53, 15, 0.92)';
      App.UI.roundRect(ctx, ix, y + 10, artSz, 22, 5);
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 9.5px "PingFang SC", sans-serif';
      ctx.fillText(locked ? `Lv.${cfg.unlockLordLv}开启` : (mode === 'bazhen' ? '肉鸽 · 12重沙盘' : `${rt.name} · 赏×${rt.rewardMult.toFixed(2)}`), ix + artSz / 2, y + 25, artSz - 6);

      App.UI.roundRect(ctx, ix, iy, artSz, artSz, 8);
      ctx.clip();
      if (art) {
        drawImageCover(ctx, art, ix, iy, artSz, artSz);
      } else {
        ctx.fillStyle = '#451a03';
        ctx.fillRect(ix, iy, artSz, artSz);
      }
      ctx.restore();

      ctx.save();
      App.UI.roundRect(ctx, ix, iy, artSz, artSz, 8);
      ctx.strokeStyle = mode === 'bazhen' ? '#d4a34b' : '#d97706';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      if (sub) {
        ctx.fillStyle = 'rgba(18, 8, 3, 0.78)';
        App.UI.roundRect(ctx, ix, iy + artSz + 6, artSz, 24, 6);
        ctx.fill();
        ctx.strokeStyle = 'rgba(212, 163, 75, 0.45)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fde68a';
        ctx.font = 'bold 10.5px "PingFang SC", sans-serif';
        ctx.fillText(sub.slice(0, 7), ix + artSz / 2, iy + artSz + 22, artSz - 8);
      }

      // 右侧信息区（限制 3 行避免与下方战力条重叠）
      const rx = x + 136, rw = cw - 146;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 15px "PingFang SC", serif';
      ctx.fillText(title, rx, y + 28, rw);

      ctx.fillStyle = '#f3e5cd';
      ctx.font = '10.5px "PingFang SC", sans-serif';
      const dLines = App.UI.wrapLinesCached(ctx, cfg.desc || '', rw).slice(0, 3);
      dLines.forEach((ln, li) => {
        ctx.fillText(ln, rx, y + 51 + li * 20, rw);
      });

      ctx.fillStyle = 'rgba(15, 7, 3, 0.68)';
      App.UI.roundRect(ctx, rx, y + 124, rw, 30, 6);
      ctx.fill();
      ctx.fillStyle = canBeat ? '#86efac' : '#fca5a5';
      ctx.font = 'bold 10px "PingFang SC", sans-serif';
      ctx.fillText(`战力 ${recPower}`, rx + 6, y + 143, Math.floor(rw * 0.52));
      ctx.textAlign = 'right';
      ctx.fillStyle = '#fde68a';
      ctx.fillText(`余 ${left}/${cfg.dailyLimit || 2}`, rx + rw - 6, y + 143, Math.floor(rw * 0.40));
      ctx.restore();

      const fourSymbols = C.FOUR_SYMBOL_BEAST_IDS || ['qinglong', 'zhuque', 'xuanwu', 'baihu'];
      const isBz = mode === 'bazhen';
      const bzActive = !!(st.bazhenRun && st.bazhenRun.active);
      const btnText = locked
        ? `主公 Lv.${cfg.unlockLordLv} 解锁`
        : (isBz ? (bzActive ? `继续破阵(第${st.bazhenRun.currentFloor || 0}重) ▶` : '进入八阵图 2.0 秘境 ▶') : (left > 0 ? `击鼓出征 · ${App.State.getStaminaCost(cfg.staminaCost)}粮` : '今日已战毕'));
      const btnY = y + ch - 50;
      const btnInView = btnY + 38 > clipY && btnY < clipY + clipH;
      App.UI.drawButton(ctx, rx, btnY, rw, 38, btnText, {
        r: 9,
        grad: mode === 'chaos' ? ['#9a3412', '#5c1d0c'] : (isBz ? ['#9a3412', '#5c1d0c'] : (mode === 'treasury' ? ['#ca8a04', '#854d0e'] : ['#d97706', '#92400e'])),
        border: '#fef08a',
        fontSize: 12,
        disabled: locked || (!isBz && left <= 0) || !btnInView,
      }, btnInView ? () => {
        if (isBz) return App.Main.goScene('bazhen');
        if (mode !== 'chaos') return start(mode, cfg);
        if (fourSymbols.some((b) => !st.ownedBeasts[b])) {
          return App.UI.showToast('需先收服全部四象圣兽（青龙·朱雀·玄武·白虎），方可开启混沌四象坛！', '#fca5a5');
        }
        chaosPick = true;
        chaosScrollY = 0;
      } : null);
    });
    ctx.restore();

    if (maxMainScrollY > 0) {
      const sbX = mainX + mainW - 9;
      const thumbH = Math.max(34, Math.round((clipH / (clipH + maxMainScrollY)) * clipH));
      const thumbY = clipY + Math.round((mainScrollY / maxMainScrollY) * (clipH - thumbH));
      ctx.save();
      App.UI.roundRect(ctx, sbX, clipY, 5, clipH, 2.5);
      ctx.fillStyle = 'rgba(124, 74, 33, 0.22)'; ctx.fill();
      App.UI.roundRect(ctx, sbX, thumbY, 5, thumbH, 2.5);
      ctx.fillStyle = 'rgba(180, 83, 9, 0.8)'; ctx.fill();
      ctx.restore();
    }
  }

  App.Scenes = App.Scenes || {};
  App.Scenes.challenge = { enter, render, onDrag };
})(typeof globalThis !== 'undefined' ? globalThis : window);
