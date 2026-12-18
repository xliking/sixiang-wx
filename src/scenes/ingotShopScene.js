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
    App.State.openIngotShop();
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
    if (tabId === 'treasure') {
      if (of.kind === 'artifact') return true;
      if (of.kind !== 'item') return false;
      const it = App.Config.ITEMS[of.id];
      return !(it && (it.cat === 'chest' || it.kind === 'chest')) && String(of.id || '').indexOf('chest') < 0;
    }
    return true;
  }

  const FIT_CACHE = new Map();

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

  function getOfferAccent(of) {
    const q = of.quality || (of.price >= 85 ? 'supreme' : (of.price >= 55 ? 'mythic' : (of.price >= 18 ? 'gold' : 'purple')));
    if (q === 'supreme') {
      return {
        topGrad: ['#3f130d', '#1c0b08'], border: '#facc15', halo: 'rgba(250, 204, 21, 0.30)',
        tagBg: '#991b1b', titleCol: '#fef08a', descCol: '#fed7aa', btnGrad: ['#b91c1c', '#7f1d1d'], qLabel: '至尊圣品',
      };
    }
    if (q === 'mythic') {
      return {
        topGrad: ['#381c0c', '#1b0f08'], border: '#fbbf24', halo: 'rgba(251, 146, 60, 0.26)',
        tagBg: '#b45309', titleCol: '#fef08a', descCol: '#fde68a', btnGrad: ['#d97706', '#92400e'], qLabel: '无双名器',
      };
    }
    if (q === 'gold') {
      return {
        topGrad: ['#2d1b0e', '#170e08'], border: '#d4a34b', halo: 'rgba(234, 179, 8, 0.22)',
        tagBg: '#92400e', titleCol: '#fef08a', descCol: '#e7d5b8', btnGrad: ['#ca8a04', '#854d0e'], qLabel: '皇家金品',
      };
    }
    return {
      topGrad: ['#261b13', '#150f0b'], border: '#a88450', halo: 'rgba(217, 165, 74, 0.18)',
      tagBg: '#784820', titleCol: '#fef3c7', descCol: '#d6c4a8', btnGrad: ['#9a5b1e', '#5c3410'], qLabel: '御阁奇珍',
    };
  }

  function drawArtifactIcon(ctx, aid, x, y, sz, border) {
    const art = App.Config.ARTIFACTS && App.Config.ARTIFACTS[aid];
    const img = art && art.imgKey ? App.Assets.get(art.imgKey) : null;
    ctx.save();
    App.UI.roundRect(ctx, x, y, sz, sz, 11);
    ctx.clip();
    ctx.fillStyle = '#24140b';
    ctx.fillRect(x, y, sz, sz);
    if (img) {
      ctx.drawImage(img, x, y, sz, sz);
    } else {
      ctx.fillStyle = '#fde047';
      ctx.font = 'bold 16px "PingFang SC", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(art ? art.name.slice(0, 2) : '至宝', x + sz / 2, y + sz / 2);
    }
    ctx.restore();
    ctx.save();
    App.UI.roundRect(ctx, x, y, sz, sz, 11);
    ctx.strokeStyle = border || '#facc15';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.restore();
  }

  function render(ctx) {
    const W = App.Platform.LOGICAL_W;
    const H = App.Platform.LOGICAL_H;
    const safe = App.Platform.getSafeBounds ? App.Platform.getSafeBounds() : { panelLeft: 14, panelRight: W - 14, panelW: W - 28, centerX: W / 2 };
    const PX = safe.panelLeft, PR = safe.panelRight;
    const st = App.State.get();
    const rawOffers = App.State.getIngotShopOffers();

    // 皇家玄墨暗金底色（沉稳国风黑金，告别刺眼浓紫）
    ctx.fillStyle = '#120b07';
    App.Platform.fillScreen(ctx);
    App.Scenes.map.drawTopBar(ctx);

    const remainSec = App.State.getIngotShopRefreshSeconds();
    if ((!rawOffers.length || remainSec <= 0) && Date.now() - lastOpenAt > 3000) {
      lastOpenAt = Date.now();
      App.State.openIngotShop();
    }
    const mm = String(Math.floor(remainSec / 60)).padStart(2, '0');
    const ss = String(remainSec % 60).padStart(2, '0');

    // ================= 左侧竖排玄金筛选栏 =================
    const sideX = PX;
    const sideW = 142;
    const panelY = 58;
    const panelH = 474;
    App.UI.drawPanel(ctx, sideX, panelY, sideW, panelH, { r: 12, bg: '#1e120b', border: '#c89b4b', lineWidth: 1.8 });

    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 14px "PingFang SC", serif';
    ctx.fillText('皇家珍宝阁', sideX + sideW / 2, panelY + 24);
    ctx.fillStyle = '#d6c4a8';
    ctx.font = '10px "PingFang SC", sans-serif';
    ctx.fillText(`秘殿轮换 ${mm}:${ss}`, sideX + sideW / 2, panelY + 41);
    ctx.restore();

    const INGOT_TABS = [
      { id: 'all', label: '全部臻品' },
      { id: 'hero', label: 'S~SSS神将' },
      { id: 'equip', label: '传世神兵' },
      { id: 'chest', label: '皇家秘匣' },
      { id: 'treasure', label: '神丹法宝' },
    ];
    INGOT_TABS.forEach((tb, idx) => {
      const isCur = activeTab === tb.id;
      const by = panelY + 54 + idx * 46;
      App.UI.drawButton(ctx, sideX + 8, by, sideW - 16, 38, tb.label, {
        r: 8,
        grad: isCur ? ['#d97706', '#92400e'] : ['#160d08', '#110905'],
        border: isCur ? '#fef08a' : 'rgba(200, 155, 75, 0.35)',
        color: isCur ? '#fffbeb' : '#e7d5b8',
        fontSize: 11.5,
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
    const refCost = App.State.INGOT_SHOP_REFRESH_COST;
    let footY = panelY + panelH - (adsOn ? 148 : 114);
    App.UI.drawButton(ctx, sideX + 8, footY, sideW - 16, 30, `刷新(${refCost}元宝)`, {
      r: 7, grad: ['#9a4412', '#5c2408'], border: '#fde68a', fontSize: 10.5,
    }, () => {
      scrollY = 0;
      App.State.refreshIngotShop(false);
    });
    footY += 35;

    if (adsOn) {
      App.UI.drawAdButton(ctx, sideX + 8, footY, sideW - 16, 30, '免费刷SSS神将', {
        r: 7, fontSize: 9.5,
      }, () => {
        App.Platform.showRewardedAd('stamina', '观看激励视频，免费刷新元宝商店并必出 SSS 至尊神将与传世至宝！', () => {
          scrollY = 0;
          App.State.refreshIngotShop(true);
        });
      });
      footY += 35;
    }

    App.UI.drawButton(ctx, sideX + 8, footY, sideW - 16, 30, '铜钱集市', {
      r: 7, bg: '#3b2414', border: '#c89b4b', fontSize: 10.5,
    }, () => App.Main.goScene('shop'));
    footY += 35;

    App.UI.drawButton(ctx, sideX + 8, footY, sideW - 16, 30, '货币互转', {
      r: 7, grad: ['#ca8a04', '#854d0e'], border: '#fef08a', fontSize: 10.5,
    }, () => {
      if (App.UI && App.UI.openExchangeModal) App.UI.openExchangeModal();
    });

    // ================= 右侧全高上下滚动皇家黑金展柜卡（无分页！） =================
    const mainX = sideX + sideW + 8;
    const mainW = PR - mainX;
    const mainCX = mainX + mainW / 2;
    ctx.save();
    App.UI.roundRect(ctx, mainX, panelY, mainW, panelH, 12);
    const hallGrad = ctx.createLinearGradient(mainX, panelY, mainX, panelY + panelH);
    hallGrad.addColorStop(0, '#21140c');
    hallGrad.addColorStop(0.5, '#170e08');
    hallGrad.addColorStop(1, '#100a06');
    ctx.fillStyle = hallGrad;
    ctx.fill();
    ctx.strokeStyle = '#c89b4b';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    const filtered = [];
    rawOffers.forEach((of, idx) => {
      if (matchTab(of, activeTab)) filtered.push({ of, realIdx: idx });
    });

    if (!rawOffers.length) {
      App.UI.drawPanelLoading(ctx, mainCX, 296, '正在开启紫微珍宝阁，清点皇家秘宝…');
      return;
    }

    const clipX = mainX + 10;
    const clipY = panelY + 10;
    const clipW = mainW - 26;
    const clipH = panelH - 20;
    const gapX = 11;
    const gapY = 11;
    const dynCols = Math.max(3, Math.floor((clipW + gapX) / (206 + gapX)));
    const cardW = (clipW - gapX * (dynCols - 1)) / dynCols;
    const cardH = 196;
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
      if (cy + cardH < clipY || cy > clipY + clipH) return;

      const isHero = of.kind === 'hero';
      const acc = getOfferAccent(of);

      // 竖版深紫鎏金展台底板
      ctx.save();
      App.UI.roundRect(ctx, cx, cy, cardW, cardH, 12);
      if (of.sold) {
        ctx.fillStyle = 'rgba(32, 24, 18, 0.68)';
      } else {
        const cg = ctx.createLinearGradient(cx, cy, cx, cy + cardH);
        cg.addColorStop(0, acc.topGrad[0]);
        cg.addColorStop(1, acc.topGrad[1]);
        ctx.fillStyle = cg;
      }
      ctx.fill();
      ctx.strokeStyle = of.sold ? '#64748b' : acc.border;
      ctx.lineWidth = of.sold ? 1.2 : 2.0;
      ctx.stroke();

      // 居中宝光神环与莲花底座
      const midX = cx + cardW / 2;
      const iconSz = 66;
      const iconX = Math.round(midX - iconSz / 2);
      const iconY = cy + 30;
      if (!of.sold) {
        const hg = ctx.createRadialGradient(midX, iconY + iconSz / 2, 6, midX, iconY + iconSz / 2, 54);
        hg.addColorStop(0, acc.halo);
        hg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = hg;
        ctx.beginPath();
        ctx.arc(midX, iconY + iconSz / 2, 54, 0, Math.PI * 2);
        ctx.fill();

        // 鎏金展台托盘光弧
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.48)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(midX, iconY + iconSz + 3, 44, 8, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();

      // 居中大图展示
      if (isHero) {
        App.Portraits.drawGeneralPortrait(ctx, of.id, iconX, iconY, iconSz, { radius: 11, border: acc.border, lineWidth: 2.2 });
      } else if (of.kind === 'artifact') {
        drawArtifactIcon(ctx, of.id, iconX, iconY, iconSz, acc.border);
      } else if (of.kind === 'item' || of.kind === 'equip') {
        App.Sprites.drawEquipIcon(ctx, of.id, iconX, iconY, iconSz, { radius: 11, border: acc.border, lineWidth: 2.0 });
      } else {
        ctx.save();
        App.UI.roundRect(ctx, iconX, iconY, iconSz, iconSz, 11);
        ctx.fillStyle = '#2d1a0d';
        ctx.fill();
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 2.0;
        ctx.stroke();
        App.UI.drawMiniIcon(ctx, 'res_soul', iconX + 13, iconY + 13, 40);
        ctx.restore();
      }

      // 顶部居中皇室品阶铭牌
      const tagText = of.tag || acc.qLabel;
      if (tagText) {
        ctx.save();
        ctx.font = 'bold 9px "PingFang SC", sans-serif';
        const tagW = Math.min(92, Math.max(54, Math.ceil(ctx.measureText(tagText).width + 14)));
        ctx.fillStyle = of.sold ? '#475569' : acc.tagBg;
        App.UI.roundRect(ctx, midX - tagW / 2, cy + 7, tagW, 17, 8);
        ctx.fill();
        ctx.strokeStyle = 'rgba(254, 240, 138, 0.65)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = '#fef08a';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(tagText, midX, cy + 15.5, tagW - 6);
        ctx.restore();
      }

      // 居中商品圣名 + 单行精炼效用胶囊（大字号清晰展示）
      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = of.sold ? '#94a3b8' : acc.titleCol;
      ctx.font = 'bold 14.5px "PingFang SC", serif';
      ctx.fillText(fitSingleLine(ctx, of.title, cardW - 18), midX, cy + 115);

      ctx.fillStyle = 'rgba(10, 4, 20, 0.55)';
      App.UI.roundRect(ctx, cx + 8, cy + 124, cardW - 16, 24, 6);
      ctx.fill();
      ctx.fillStyle = of.sold ? '#64748b' : acc.descCol;
      ctx.font = '12px "PingFang SC", sans-serif';
      ctx.fillText(fitSingleLine(ctx, of.desc, cardW - 24), midX, cy + 140);
      ctx.restore();

      // 底部皇家元宝购入按钮（仅在可视裁剪区内注册点击，防滚动误触）
      const price = Math.max(10, Number(of.price) || 10);
      const canAfford = (st.ingot || 0) >= price;
      const btnLabel = of.sold
        ? '✓ 已收入囊中'
        : `   ${price} 元宝${isHero ? '圣召' : '迎请'}`;
      const btnY = cy + 154;
      const btnInView = btnY + 33 > clipY && btnY < clipY + clipH;
      App.UI.drawButton(ctx, cx + 14, btnY, cardW - 28, 33, btnLabel, {
        r: 9,
        grad: of.sold ? undefined : acc.btnGrad,
        bg: of.sold ? '#334155' : undefined,
        border: of.sold ? '#64748b' : (canAfford ? '#fef08a' : '#f87171'),
        color: of.sold ? '#cbd5e1' : (canAfford ? '#fffbeb' : '#fecaca'),
        fontSize: 12.5,
        disabled: of.sold || !btnInView,
      }, btnInView ? () => {
        if (!canAfford) {
          App.UI.showToast(`元宝不足 ${price}（当前 ${st.ingot || 0}），可点左侧【货币互转】换算！`, '#fde047');
          return;
        }
        App.State.buyIngotShopOffer(entry.realIdx);
      } : null);
      if (!of.sold) {
        App.UI.drawMiniIcon(ctx, 'res_ingot', cx + 26, cy + 162, 17);
      }
    });
    ctx.restore();

    // 右侧暗金滚动条
    if (maxScrollY > 0) {
      const sbX = mainX + mainW - 9;
      const totalH = clipH + maxScrollY;
      const thumbH = Math.max(34, Math.round((clipH / totalH) * clipH));
      const thumbY = clipY + Math.round((scrollY / maxScrollY) * (clipH - thumbH));
      ctx.save();
      App.UI.roundRect(ctx, sbX, clipY, 5, clipH, 2.5);
      ctx.fillStyle = 'rgba(200, 155, 75, 0.20)';
      ctx.fill();
      App.UI.roundRect(ctx, sbX, thumbY, 5, thumbH, 2.5);
      ctx.fillStyle = 'rgba(245, 198, 92, 0.80)';
      ctx.fill();
      ctx.restore();
    }
  }

  App.Scenes = App.Scenes || {};
  App.Scenes.ingotShop = { enter, render, onDrag };
})(typeof globalThis !== 'undefined' ? globalThis : window);
