(function (root) {
  const App = (root.SiXiang = root.SiXiang || {});

  let lastOpenAt = 0;
  let scrollY = 0;
  let maxScrollY = 0;
  let activeTab = 'all';

  function enter() {
    lastOpenAt = Date.now();
    scrollY = 0;
    activeTab = 'all';
    App.State.openShop();
  }

  function onDrag(dx, dy) {
    if (maxScrollY > 0) {
      scrollY = Math.max(0, Math.min(maxScrollY, scrollY - dy));
    }
  }

  function matchTab(of, tabId) {
    if (!of || tabId === 'all') return true;
    if (tabId === 'hero') return of.kind === 'hero';
    if (tabId === 'equip') return of.kind === 'equip';
    if (tabId === 'chest') {
      if (of.kind === 'resource') return true;
      if (of.kind !== 'item') return false;
      const it = App.Config.ITEMS[of.id];
      return !!(it && (it.cat === 'chest' || it.kind === 'chest')) || String(of.id || '').indexOf('chest') >= 0;
    }
    if (tabId === 'supply') {
      if (of.kind !== 'item') return false;
      const it = App.Config.ITEMS[of.id];
      return !(it && (it.cat === 'chest' || it.kind === 'chest')) && String(of.id || '').indexOf('chest') < 0;
    }
    return true;
  }

  function formatGold(n) {
    const num = Number(n) || 0;
    return num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  const FIT_CACHE = new Map();
  const CLAMP_CACHE = new Map();

  function fitSingleLine(ctx, text, maxW) {
    const str = String(text || '');
    if (!str) return '';
    const key = ctx.font + '|' + Math.round(maxW) + '|' + str;
    const hit = FIT_CACHE.get(key);
    if (hit !== undefined) return hit;
    if (ctx.measureText(str).width <= maxW) {
      if (FIT_CACHE.size >= 400) FIT_CACHE.delete(FIT_CACHE.keys().next().value);
      FIT_CACHE.set(key, str);
      return str;
    }
    let out = str;
    while (out.length > 1 && ctx.measureText(out + '…').width > maxW) {
      out = out.slice(0, -1);
    }
    const res = out + '…';
    if (FIT_CACHE.size >= 400) FIT_CACHE.delete(FIT_CACHE.keys().next().value);
    FIT_CACHE.set(key, res);
    return res;
  }

  function drawClampedLines(ctx, text, x, y, maxW, lineH, maxLines) {
    const str = String(text || '');
    if (!str) return;
    const key = ctx.font + '|' + Math.round(maxW) + '|' + maxLines + '|' + str;
    let rows = CLAMP_CACHE.get(key);
    if (!rows) {
      rows = [];
      const chars = Array.from(str);
      let line = '';
      for (let i = 0; i < chars.length; i++) {
        const test = line + chars[i];
        if (ctx.measureText(test).width > maxW && line.length > 0) {
          if (rows.length + 1 >= maxLines) {
            rows.push(fitSingleLine(ctx, line + chars.slice(i).join(''), maxW));
            line = '';
            break;
          }
          rows.push(line);
          line = chars[i];
        } else {
          line = test;
        }
      }
      if (line && rows.length < maxLines) rows.push(line);
      if (CLAMP_CACHE.size >= 400) CLAMP_CACHE.delete(CLAMP_CACHE.keys().next().value);
      CLAMP_CACHE.set(key, rows);
    }
    for (let r = 0; r < rows.length; r++) {
      ctx.fillText(rows[r], x, y + r * lineH);
    }
  }

  function getOfferAccent(of) {
    if (of.kind === 'hero') {
      const g = App.Config.GENERALS[of.id];
      const rar = g ? g.rarity : 'A';
      if (rar === 'SSS') return { bg: '#fff3d1', head: '#7c2d12', border: '#d97706', tagBg: '#b91c1c', titleCol: '#451a03', descCol: '#7c2d12', btnGrad: ['#b91c1c', '#7f1d1d'] };
      if (rar === 'SS') return { bg: '#faecc8', head: '#78350f', border: '#ca8a04', tagBg: '#b45309', titleCol: '#451a03', descCol: '#78350f', btnGrad: ['#d97706', '#92400e'] };
      if (rar === 'S') return { bg: '#f7ead0', head: '#7c2d12', border: '#c27820', tagBg: '#9a3412', titleCol: '#451a03', descCol: '#78350f', btnGrad: ['#c25912', '#85350c'] };
      return { bg: '#f5e6c4', head: '#5c2c16', border: '#a16207', tagBg: '#78350f', titleCol: '#3b1806', descCol: '#6b3417', btnGrad: ['#9a5b1e', '#6b3a12'] };
    }
    let qual = 'purple';
    if (of.kind === 'equip' && App.Config.EQUIP_TEMPLATES[of.id]) {
      qual = App.Config.EQUIP_TEMPLATES[of.id].quality || 'purple';
    } else if (of.kind === 'item' && App.Config.ITEMS[of.id]) {
      qual = App.Config.ITEMS[of.id].quality || (of.price >= 22000 ? 'gold' : 'purple');
    } else if (of.price >= 22000) {
      qual = 'gold';
    }
    if (qual === 'gold') {
      return { bg: '#fbf0cf', head: '#854d0e', border: '#d97706', tagBg: '#b45309', titleCol: '#451a03', descCol: '#78350f', btnGrad: ['#b45309', '#7c2d12'] };
    }
    if (qual === 'purple') {
      return { bg: '#f5e7ca', head: '#7c2d12', border: '#b4742a', tagBg: '#9a3412', titleCol: '#3b1806', descCol: '#6b3417', btnGrad: ['#9a3412', '#7c2d12'] };
    }
    return { bg: '#efe3c8', head: '#44403c', border: '#78716c', tagBg: '#0f766e', titleCol: '#3b1806', descCol: '#57534e', btnGrad: ['#78350f', '#5c2c16'] };
  }

  function render(ctx) {
    const W = App.Platform.LOGICAL_W;
    const H = App.Platform.LOGICAL_H;
    const safe = App.Platform.getSafeBounds ? App.Platform.getSafeBounds() : { panelLeft: 14, panelRight: W - 14, panelW: W - 28, centerX: W / 2 };
    const PX = safe.panelLeft, PR = safe.panelRight;
    const st = App.State.get();
    const rawOffers = App.State.getShopOffers();

    // 暖檀古卷市集底色
    ctx.fillStyle = '#c8aa74';
    App.Platform.fillScreen(ctx);
    App.Scenes.map.drawTopBar(ctx);

    const remainSec = App.State.getShopRefreshSeconds();
    if ((!rawOffers.length || remainSec <= 0) && Date.now() - lastOpenAt > 3000) {
      lastOpenAt = Date.now();
      App.State.openShop();
    }
    const mm = String(Math.floor(remainSec / 60)).padStart(2, '0');
    const ss = String(remainSec % 60).padStart(2, '0');

    // ================= 左侧竖排筛选栏（王者荣耀商城式侧边分类 + 底部刷新/切换） =================
    const sideX = PX;
    const sideW = 142;
    const panelY = 58;
    const panelH = 474;
    App.UI.drawPanel(ctx, sideX, panelY, sideW, panelH, { r: 12, bg: '#3b1c0c', border: '#b4823c', lineWidth: 1.8 });

    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 13.5px "PingFang SC", serif';
    ctx.fillText('九州铜钱集市', sideX + sideW / 2, panelY + 24);
    ctx.fillStyle = '#fde68a';
    ctx.font = '10px "PingFang SC", sans-serif';
    ctx.fillText(`货架轮换 ${mm}:${ss}`, sideX + sideW / 2, panelY + 41);
    ctx.restore();

    const SHOP_TABS = [
      { id: 'all', label: '全部奇珍' },
      { id: 'hero', label: '在野名将' },
      { id: 'chest', label: '秘宝礼匣' },
      { id: 'equip', label: '神兵套装' },
      { id: 'supply', label: '丹卷百宝' },
    ];
    SHOP_TABS.forEach((tb, idx) => {
      const isCur = activeTab === tb.id;
      const by = panelY + 54 + idx * 46;
      App.UI.drawButton(ctx, sideX + 8, by, sideW - 16, 38, tb.label, {
        r: 8,
        grad: isCur ? ['#d97706', '#92400e'] : ['#291308', '#1f0e06'],
        border: isCur ? '#fef08a' : 'rgba(212, 163, 75, 0.35)',
        color: isCur ? '#fffbeb' : '#e7d5b8',
        fontSize: 12,
      }, () => {
        if (activeTab !== tb.id) {
          activeTab = tb.id;
          scrollY = 0;
        }
      });
      if (isCur) {
        ctx.save();
        ctx.fillStyle = '#fef08a';
        App.UI.roundRect(ctx, sideX + 11, by + 9, 3.5, 20, 2);
        ctx.fill();
        ctx.restore();
      }
    });

    // 左侧底部快捷操作区
    const adsOn = !!(App.Config && App.Config.isAdEnabled && App.Config.isAdEnabled());
    let footY = panelY + panelH - (adsOn ? 148 : 114);
    App.UI.drawButton(ctx, sideX + 8, footY, sideW - 16, 30, `刷新(${App.State.SHOP_REFRESH_COST}铜钱)`, {
      r: 7, grad: ['#b45309', '#78350f'], border: '#fef08a', fontSize: 10.5,
    }, () => {
      scrollY = 0;
      App.State.refreshShop(false);
    });
    footY += 35;

    if (adsOn) {
      App.UI.drawAdButton(ctx, sideX + 8, footY, sideW - 16, 30, '免费刷良将', {
        r: 7, fontSize: 10,
      }, () => {
        App.Platform.showRewardedAd('stamina', '观看激励视频，免费刷新整座铜钱商铺货架！', () => {
          scrollY = 0;
          App.State.refreshShop(true);
        });
      });
      footY += 35;
    }

    App.UI.drawButton(ctx, sideX + 8, footY, sideW - 16, 30, '✦ 皇家珍宝阁', {
      r: 7, grad: ['#9a3412', '#5c1d0c'], border: '#facc15', fontSize: 10.5,
    }, () => App.Main.goScene('ingotShop'));
    footY += 35;

    App.UI.drawButton(ctx, sideX + 8, footY, sideW - 16, 30, '货币互转', {
      r: 7, grad: ['#ca8a04', '#854d0e'], border: '#fef08a', fontSize: 10.5,
    }, () => {
      if (App.UI && App.UI.openExchangeModal) App.UI.openExchangeModal();
    });

    // ================= 右侧全高上下滚动商品卡片网格（无分页！） =================
    const mainX = sideX + sideW + 8;
    const mainW = PR - mainX;
    const mainCX = mainX + mainW / 2;
    App.UI.drawPanel(ctx, mainX, panelY, mainW, panelH, { r: 12, bg: '#f7ebd2', border: '#854d0e', lineWidth: 2 });

    const filtered = [];
    rawOffers.forEach((of, idx) => {
      if (matchTab(of, activeTab)) filtered.push({ of, realIdx: idx });
    });

    if (!rawOffers.length) {
      App.UI.drawPanelLoading(ctx, mainCX, 296, '正在清点集市奇珍与在野名将…');
      return;
    }

    const clipX = mainX + 8;
    const clipY = panelY + 8;
    const clipW = mainW - 22;
    const clipH = panelH - 16;
    const gapX = 11;
    const gapY = 11;
    const dynCols = Math.max(2, Math.min(3, Math.floor((clipW + gapX) / (260 + gapX))));
    const cardW = (clipW - gapX * (dynCols - 1)) / dynCols;
    const cardH = 142;
    const totalRows = Math.ceil(filtered.length / dynCols);
    const contentH = totalRows > 0 ? (totalRows * cardH + (totalRows - 1) * gapY + 6) : 0;
    maxScrollY = Math.max(0, contentH - clipH);
    scrollY = Math.max(0, Math.min(maxScrollY, scrollY));

    ctx.save();
    ctx.beginPath();
    ctx.rect(clipX - 2, clipY, clipW + 4, clipH);
    ctx.clip();

    filtered.forEach((entry, slot) => {
      const of = entry.of;
      const col = slot % dynCols;
      const row = Math.floor(slot / dynCols);
      const cx = Math.round(clipX + col * (cardW + gapX));
      const cy = Math.round(clipY + 2 + row * (cardH + gapY) - scrollY);
      const cw = Math.round(cardW);
      if (cy + cardH < clipY || cy > clipY + clipH) return;

      const isHero = of.kind === 'hero';
      const acc = getOfferAccent(of);

      // 宣纸木框横卡
      App.UI.drawPanel(ctx, cx, cy, cw, cardH, {
        r: 10,
        bg: of.sold ? 'rgba(168, 152, 126, 0.45)' : acc.bg,
        border: of.sold ? '#a8a29e' : acc.border,
        lineWidth: isHero || acc.border === '#d97706' ? 1.8 : 1.3,
      });

      // 顶部细木纹眉条
      ctx.save();
      App.UI.roundRect(ctx, cx + 2, cy + 2, cw - 4, 6, 4);
      ctx.fillStyle = of.sold ? 'rgba(120, 113, 108, 0.35)' : acc.border;
      ctx.globalAlpha = 0.28;
      ctx.fill();
      ctx.restore();

      // 左侧商品图标 (66x66)
      const iconX = cx + 10;
      const iconY = cy + 24;
      const iconSz = 66;
      if (isHero) {
        App.Portraits.drawGeneralPortrait(ctx, of.id, iconX, iconY, iconSz, { radius: 9, border: acc.border, lineWidth: 1.8 });
      } else if (of.kind === 'item' || of.kind === 'equip') {
        App.Sprites.drawEquipIcon(ctx, of.id, iconX, iconY, iconSz, { radius: 9, border: acc.border, lineWidth: 1.6 });
      } else {
        ctx.save();
        App.UI.roundRect(ctx, iconX, iconY, iconSz, iconSz, 9);
        ctx.fillStyle = '#3b2414';
        ctx.fill();
        ctx.strokeStyle = '#d4a34b';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        App.UI.drawMiniIcon(ctx, 'res_soul', iconX + 13, iconY + 13, 40);
        ctx.restore();
      }

      if (of.tag) {
        ctx.save();
        ctx.font = 'bold 10px "PingFang SC", sans-serif';
        const tagW = Math.min(78, Math.max(48, Math.ceil(ctx.measureText(of.tag).width + 12)));
        ctx.fillStyle = of.sold ? '#78716c' : acc.tagBg;
        App.UI.roundRect(ctx, cx + 8, cy + 7, tagW, 17, 5);
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(of.tag, cx + 8 + tagW / 2, cy + 15.5, tagW - 4);
        ctx.restore();
      }

      // 右侧商品标题与大号效用描述
      const txtX = cx + 86;
      const txtW = cw - 96;
      ctx.save();
      ctx.textAlign = 'left';
      ctx.fillStyle = of.sold ? '#78716c' : acc.titleCol;
      ctx.font = 'bold 14px "PingFang SC", serif';
      ctx.fillText(fitSingleLine(ctx, of.title, txtW), txtX, cy + 32);

      ctx.fillStyle = of.sold ? '#78716c' : acc.descCol;
      ctx.font = '12.5px "PingFang SC", sans-serif';
      drawClampedLines(ctx, of.desc, txtX, cy + 54, txtW, 18, 2);

      // 木纹分隔细线
      ctx.strokeStyle = 'rgba(133, 77, 14, 0.18)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx + 10, cy + 95);
      ctx.lineTo(cx + cw - 10, cy + 95);
      ctx.stroke();
      ctx.restore();

      // 底部铜钱购买按钮（仅在按钮位于可视裁剪区内时注册点击，防止滚动误触）
      const canAfford = st.gold >= of.price;
      const btnLabel = of.sold
        ? '✓ 已购入库'
        : `${formatGold(of.price)} 铜钱${isHero ? '招募' : '购买'}`;
      const btnY = cy + 100;
      const btnInView = btnY + 34 > clipY && btnY < clipY + clipH;
      App.UI.drawButton(ctx, cx + 10, btnY, cw - 20, 34, btnLabel, {
        r: 7,
        grad: of.sold ? undefined : acc.btnGrad,
        bg: of.sold ? '#8c7e6a' : undefined,
        border: of.sold ? '#b8afa0' : (canAfford ? '#fef08a' : '#fca5a5'),
        color: of.sold ? '#f5f5f4' : (canAfford ? '#fffbeb' : '#fecaca'),
        fontSize: 12.5,
        disabled: of.sold || !btnInView,
      }, btnInView ? () => {
        App.State.buyShopOffer(entry.realIdx);
      } : null);
      if (!of.sold) {
        App.UI.drawMiniIcon(ctx, 'res_gold', cx + 18, cy + 108, 18);
      }
    });
    ctx.restore();

    // 右侧精致滚动条
    if (maxScrollY > 0) {
      const sbX = mainX + mainW - 9;
      const totalH = clipH + maxScrollY;
      const thumbH = Math.max(34, Math.round((clipH / totalH) * clipH));
      const thumbY = clipY + Math.round((scrollY / maxScrollY) * (clipH - thumbH));
      ctx.save();
      App.UI.roundRect(ctx, sbX, clipY, 5, clipH, 2.5);
      ctx.fillStyle = 'rgba(133, 77, 14, 0.22)';
      ctx.fill();
      App.UI.roundRect(ctx, sbX, thumbY, 5, thumbH, 2.5);
      ctx.fillStyle = 'rgba(180, 83, 9, 0.78)';
      ctx.fill();
      ctx.restore();
    }
  }

  App.Scenes = App.Scenes || {};
  App.Scenes.shop = { enter, render, onDrag };
})(typeof globalThis !== 'undefined' ? globalThis : window);
