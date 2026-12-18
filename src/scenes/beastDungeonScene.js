(function (root) {
  const App = (root.SiXiang = root.SiXiang || {});

  const PAGE_SIZE = 4;
  const TIER_TABS = [
    { id: 'all', label: '全部神兽' },
    { id: 'four_symbols', label: '四象圣兽' },
    { id: 'fierce_four', label: '太古四凶' },
    { id: 'primordial', label: '上古神兽' },
  ];

  const TIER_BY_ID = {
    qinglong: 'four_symbols', zhuque: 'four_symbols', xuanwu: 'four_symbols', baihu: 'four_symbols',
    taotie: 'fierce_four', qiongqi: 'fierce_four', taowu: 'fierce_four', hundun: 'fierce_four',
    qilin: 'primordial', baize: 'primordial', kunpeng: 'primordial', zhulong: 'primordial',
  };

  const TIER_BADGE = {
    four_symbols: { name: '四象圣兽', bg: '#065f46', border: '#34d399', text: '#a7f3d0' },
    fierce_four:  { name: '太古四凶', bg: '#7c2d12', border: '#e879f9', text: '#fde68a' },
    primordial:   { name: '上古神兽', bg: '#7c2d12', border: '#facc15', text: '#fef08a' },
  };

  let activeTier = 'all';
  let scrollY = 0;
  let maxScrollY = 0;

  function enter(params) {
    scrollY = 0;
    if (params && params.tier) {
      activeTier = params.tier;
    } else if (params && params.beastId) {
      activeTier = 'all';
    }
  }

  function onDrag(dx, dy) {
    if (maxScrollY > 0) {
      scrollY = Math.max(0, Math.min(maxScrollY, scrollY - dy));
    }
  }

  function resolveTier(bCfg, bid) {
    return (bCfg && bCfg.tier) || TIER_BY_ID[bid] || 'four_symbols';
  }

  function render(ctx, rawTime) {
    const time = rawTime || 0;
    const W = App.Platform.LOGICAL_W;
    const H = App.Platform.LOGICAL_H;
    const safe = App.Platform.getSafeBounds ? App.Platform.getSafeBounds() : { panelLeft: 14, panelRight: W - 14, panelW: W - 28 };
    const PX = safe.panelLeft, PR = safe.panelRight;
    const st = App.State.get();
    const allDungeons = App.Config.getBeastDungeons();
    const lordLv = st.lordLevel || 1;

    // 洪荒祭坛深色玄金大底板
    ctx.fillStyle = '#120a06';
    App.Platform.fillScreen(ctx);
    App.Scenes.map.drawTopBar(ctx);

    // ================= 左侧竖排阶位筛选栏 =================
    const sideX = PX, sideW = 158, panelY = 58, panelH = 474;
    App.UI.drawPanel(ctx, sideX, panelY, sideW, panelH, { r: 12, bg: '#211008', border: '#d97706', lineWidth: 1.8 });
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 15px "PingFang SC", serif';
    ctx.fillText('万兽秘境', sideX + sideW / 2, panelY + 25);
    ctx.fillStyle = '#7dd3fc';
    ctx.font = '10.5px "PingFang SC", sans-serif';
    ctx.fillText(`索 ${st.ropes || 0} · 金索 ${st.goldRopes || 0}`, sideX + sideW / 2, panelY + 45, sideW - 12);
    ctx.restore();

    TIER_TABS.forEach((tb, idx) => {
      const isCur = activeTier === tb.id;
      const by = panelY + 60 + idx * 64;
      App.UI.drawButton(ctx, sideX + 8, by, sideW - 16, 54, tb.label, {
        r: 9,
        grad: isCur ? ['#d97706', '#92400e'] : ['#180b06', '#120804'],
        border: isCur ? '#fef08a' : 'rgba(217, 119, 6, 0.48)',
        color: isCur ? '#fffbeb' : '#e7d5b8',
        fontSize: 13.5,
      }, () => {
        if (activeTier !== tb.id) {
          activeTier = tb.id;
          scrollY = 0;
        }
      });
      if (isCur) {
        ctx.save();
        ctx.fillStyle = '#fef08a';
        App.UI.roundRect(ctx, sideX + 12, by + 13, 4, 28, 2);
        ctx.fill();
        ctx.restore();
      }
    });

    App.UI.drawButton(ctx, sideX + 8, panelY + panelH - 62, sideW - 16, 52, '前往四象兽栏', {
      r: 9, grad: ['#0f766e', '#115e59'], border: '#99f6e4', fontSize: 13,
    }, () => App.Main.goScene('beast'));

    // ================= 右侧全高上下滚动神兽副本卡片网格（无分页！） =================
    const mainX = sideX + sideW + 8;
    const mainW = PR - mainX;
    ctx.save();
    App.UI.roundRect(ctx, mainX, panelY, mainW, panelH, 12);
    const bgG = ctx.createLinearGradient(mainX, panelY, mainX, panelY + panelH);
    bgG.addColorStop(0, '#26140b');
    bgG.addColorStop(0.55, '#180c07');
    bgG.addColorStop(1, '#100805');
    ctx.fillStyle = bgG;
    ctx.fill();
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    const dungeons = allDungeons.filter((d) => {
      if (activeTier === 'all') return true;
      const bCfg = App.Config.BEASTS[d.beastId];
      return resolveTier(bCfg, d.beastId) === activeTier;
    });

    const clipX = mainX + 10, clipY = panelY + 10, clipW = mainW - 24, clipH = panelH - 20;
    const gap = 10, gapY = 12;
    const cols = Math.max(3, Math.floor((clipW + gap) / (210 + gap)));
    const cardW = Math.floor((clipW - gap * (cols - 1)) / cols);
    const cardH = 398;
    const totalRows = Math.ceil(dungeons.length / cols);
    maxScrollY = Math.max(0, totalRows * cardH + Math.max(0, totalRows - 1) * gapY + 4 - clipH);
    scrollY = Math.max(0, Math.min(maxScrollY, scrollY));

    ctx.save();
    ctx.beginPath();
    ctx.rect(clipX - 2, clipY, clipW + 4, clipH);
    ctx.clip();

    dungeons.forEach((d, idx) => {
      const bCfg = App.Config.BEASTS[d.beastId];
      if (!bCfg) return;
      const col = idx % cols, row = Math.floor(idx / cols);
      const cx = clipX + col * (cardW + gap);
      const cy = clipY + row * (cardH + gapY) - scrollY;
      if (cy + cardH < clipY || cy > clipY + clipH) return;
      const owned = st.ownedBeasts[d.beastId];
      const tierKey = resolveTier(bCfg, d.beastId);
      const tBadge = TIER_BADGE[tierKey] || TIER_BADGE.four_symbols;
      const reqLv = App.Config.getBeastUnlockLv ? App.Config.getBeastUnlockLv(d.beastId) : (d.unlockLordLv || 15);
      const cardUnlocked = lordLv >= reqLv;
      const midX = cx + cardW / 2;

      // 神兽本命元素图腾柱卡片
      ctx.save();
      App.UI.roundRect(ctx, cx, cy, cardW, cardH, 13);
      const cg = ctx.createLinearGradient(cx, cy, cx, cy + cardH);
      if (cardUnlocked) {
        cg.addColorStop(0, bCfg.darkColor || '#1e1b4b');
        cg.addColorStop(0.42, '#1a100b');
        cg.addColorStop(1, '#110a06');
      } else {
        cg.addColorStop(0, '#272320');
        cg.addColorStop(1, '#141110');
      }
      ctx.fillStyle = cg;
      ctx.fill();
      ctx.strokeStyle = cardUnlocked ? bCfg.glow : '#57534e';
      ctx.lineWidth = cardUnlocked ? 2.2 : 1.4;
      ctx.stroke();

      // 背后元素呼吸神环
      const pulse = 0.22 + 0.08 * Math.sin(time * 2.8 + idx);
      const auraG = ctx.createRadialGradient(midX, cy + 104, 10, midX, cy + 104, 78);
      auraG.addColorStop(0, cardUnlocked ? bCfg.glow : '#78716c');
      auraG.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = cardUnlocked ? pulse : 0.12;
      ctx.fillStyle = auraG;
      ctx.beginPath();
      ctx.arc(midX, cy + 104, 78, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 顶部阶位印章 + 栖息秘境方位
      ctx.save();
      ctx.fillStyle = cardUnlocked ? tBadge.bg : '#3f3b37';
      App.UI.roundRect(ctx, cx + 10, cy + 9, 64, 19, 6);
      ctx.fill();
      ctx.strokeStyle = cardUnlocked ? tBadge.border : '#78716c';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = cardUnlocked ? tBadge.text : '#cbd5e1';
      ctx.font = 'bold 9.5px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tBadge.name, cx + 42, cy + 18.5);

      ctx.textAlign = 'right';
      ctx.fillStyle = cardUnlocked ? '#fde68a' : '#a8a29e';
      ctx.font = '10px "PingFang SC", sans-serif';
      ctx.fillText(bCfg.direction || '', cx + cardW - 10, cy + 19);
      ctx.restore();

      // 巨幅神兽立绘（124x124）
      const pSz = 124;
      const px = Math.round(midX - pSz / 2);
      const py = cy + 36;
      ctx.save();
      if (!cardUnlocked) ctx.globalAlpha = 0.55;
      App.Portraits.drawBeastPortrait(ctx, d.beastId, px, py, pSz, {
        radius: 14,
        border: cardUnlocked ? bCfg.glow : '#78716c',
        lineWidth: 2.5,
      });
      ctx.restore();

      // 立绘底部收服状态/概率胶囊条
      ctx.save();
      const statusY = py + pSz - 16;
      App.UI.roundRect(ctx, px + 8, statusY, pSz - 16, 20, 10);
      ctx.fillStyle = owned ? 'rgba(6, 78, 59, 0.92)' : 'rgba(15, 10, 8, 0.88)';
      ctx.fill();
      ctx.strokeStyle = owned ? '#34d399' : (cardUnlocked ? bCfg.glow : '#78716c');
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 9.5px "PingFang SC", sans-serif';
      if (owned) {
        const ascPre = owned.ascend === 'xian' ? '神·' : (owned.ascend === 'mo' ? '魔·' : '');
        ctx.fillStyle = owned.ascend === 'xian' ? '#67e8f9' : (owned.ascend === 'mo' ? '#f472b6' : '#6ee7b7');
        ctx.fillText(`✓ 已收服 ${ascPre}Lv.${owned.lv} · ${owned.star || 1}★`, midX, statusY + 10);
      } else {
        ctx.fillStyle = cardUnlocked ? '#fde047' : '#cbd5e1';
        ctx.fillText(`捕获率 ${Math.round((bCfg.baseCatchRate || 0.25) * 100)}% (金索翻倍)`, midX, statusY + 10);
      }

      // 神兽圣名 + 绝技展示框（拉开标题与白色正文间距，清爽不粘连）
      ctx.fillStyle = cardUnlocked ? bCfg.glow : '#d6d3d1';
      ctx.font = 'bold 18px "PingFang SC", serif';
      ctx.fillText(bCfg.name, midX, cy + 182);

      ctx.fillStyle = 'rgba(8, 4, 2, 0.65)';
      App.UI.roundRect(ctx, cx + 10, cy + 195, cardW - 20, 74, 8);
      ctx.fill();
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.22)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 11.5px "PingFang SC", sans-serif';
      ctx.fillText(`✦ 绝技【${bCfg.skillName}】`, midX, cy + 211);

      ctx.fillStyle = '#e2e8f0';
      ctx.font = '9.5px "PingFang SC", sans-serif';
      ctx.textBaseline = 'alphabetic';
      App.UI.drawWrappedText(ctx, bCfg.skillDesc || '', midX, cy + 237, cardW - 28, 17, 'center');

      // 必掉神兽金装与推荐战力条
      const dropTpl = d.fixedDrop && App.Config.EQUIP_TEMPLATES ? App.Config.EQUIP_TEMPLATES[d.fixedDrop] : null;
      ctx.fillStyle = 'rgba(28, 14, 7, 0.82)';
      App.UI.roundRect(ctx, cx + 10, cy + 272, cardW - 20, 34, 8);
      ctx.fill();
      if (dropTpl) {
        App.Sprites.drawEquipIcon(ctx, dropTpl.id, cx + 15, cy + 276, 26, { radius: 5, border: '#facc15', lineWidth: 1.4 });
        ctx.textAlign = 'left';
        ctx.fillStyle = '#fde68a';
        ctx.font = 'bold 10px "PingFang SC", sans-serif';
        ctx.fillText(`必掉：${dropTpl.name}`, cx + 46, cy + 293, cardW - 60);
      } else {
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fde68a';
        ctx.font = 'bold 10px "PingFang SC", sans-serif';
        ctx.fillText('必掉神兽专属灵装', midX, cy + 293);
      }

      const recPower = App.Config.scaleRecommendedPower
        ? App.Config.scaleRecommendedPower('beast', d.recommendedPower || 30000, d)
        : (d.recommendedPower || 30000);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fca5a5';
      ctx.font = 'bold 10.5px "PingFang SC", sans-serif';
      ctx.fillText(`推荐战力 ${recPower}`, midX, cy + 324);
      ctx.restore();

      // 底部讨伐按钮
      if (!cardUnlocked) {
        App.UI.drawButton(ctx, cx + 16, cy + 338, cardW - 32, 50, `🔒 主公 Lv.${reqLv} 解锁`, {
          r: 10,
          bg: '#44403c',
          border: '#78716c',
          fontSize: 12.5,
          subText: `当前 Lv.${lordLv} · 推图升级开启`,
        }, () => {
          App.UI.showToast(`主公达到 Lv.${reqLv} 方可讨伐并抓捕【${bCfg.name}】！`, '#fbbf24');
          App.Main.goScene('map');
        });
      } else {
        const costSta = App.State.getStaminaCost(d.staminaCost);
        const hasSta = st.stamina >= costSta;
        const adsOn = !!(App.Config && App.Config.isAdEnabled && App.Config.isAdEnabled());
        const onBeastAct = () => {
          if (!hasSta) {
            if (!adsOn) {
              App.UI.showToast('粮草体力不足，请等待恢复或前往军备仓库使用行军粮草丹！', '#fbbf24');
              return;
            }
            App.Platform.showRewardedAd('stamina', '观看激励视频，立刻恢复 +15 军粮体力！', () => {
              App.State.claimAd('stamina');
            });
            return;
          }
          App.Main.startBattle('beast', d.id, { level: d });
        };
        const bBtnY = cy + 336;
        const bInView = bBtnY + 50 > clipY && bBtnY < clipY + clipH;
        if (hasSta || !adsOn) {
          App.UI.drawButton(ctx, cx + 16, bBtnY, cardW - 32, 50, owned ? '再次讨伐 · 升星夺宝' : '讨伐并抓捕', {
            r: 10,
            grad: ['#f97316', '#7c2d12'],
            border: '#fef08a',
            fontSize: 13,
            subText: `消耗 ${costSta} 粮草体力`,
            disabled: !bInView,
          }, bInView ? onBeastAct : null);
        } else {
          App.UI.drawAdButton(ctx, cx + 16, bBtnY, cardW - 32, 50, '免费补粮 +15', {
            r: 10,
            fontSize: 13,
            subText: '恢复军粮后立即讨伐',
          }, bInView ? onBeastAct : null);
        }
      }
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
  App.Scenes.beastDungeon = { enter, render, onDrag };
})(typeof globalThis !== 'undefined' ? globalThis : window);
