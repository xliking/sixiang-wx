(function (root) {
  const App = (root.SiXiang = root.SiXiang || {});

  let tab = 'browse';
  let list = [];
  let total = 0;
  let page = 1;
  let sellPage = 0;
  let loading = false;

  async function load() {
    loading = true;
    try {
      const res = await App.API.get(tab === 'mine' ? '/api/market/mine' : '/api/market/list?page=' + page);
      if (res && res.ok) { list = res.list || []; total = res.total || list.length; }
    } finally {
      loading = false;
    }
  }

  function enter() { tab = 'browse'; page = 1; list = []; load(); }

  function nameOf(l) {
    if (l.kind === 'item') return ((App.Config.ITEMS[l.itemId] || {}).name || l.itemId) + ' ×' + l.count;
    const e = l.equip || {};
    return ((App.Config.EQUIP_TEMPLATES[l.itemId] || {}).name || l.itemId) + (e.enhance ? ` +${e.enhance}` : '') + (e.star ? ` ${e.star}★` : '') + (e.advance ? ` ${e.advance}阶` : '');
  }

  function drawIcon(ctx, kind, id, x, y, size) {
    return App.Sprites.drawEquipIcon(ctx, id, x, y, size, { radius: 8 });
  }

  function sell(kind, id, label) {
    const cfg = App.Config.MARKET;
    App.Platform.promptText(kind === 'item' ? `出售【${label}】：输入「数量 总价」，如 3 900（只填一个数字则卖 1 个）` : `出售【${label}】：输入售价（铜钱）`, (text) => {
      const nums = String(text || '').trim().split(/[\s,，*x×]+/).map(Number).filter((n) => n > 0);
      if (!nums.length) return App.UI.showToast('请输入正确的价格', '#f87171');
      const count = kind === 'item' && nums.length > 1 ? Math.floor(nums[0]) : 1;
      const price = Math.floor(nums[nums.length - 1]);
      App.State.act('/api/market/sell', { kind, id, count, price }).then((res) => { if (res.ok && cfg) sellPage = 0; });
    });
  }

  function render(ctx) {
    const W = App.Platform.LOGICAL_W, H = App.Platform.LOGICAL_H;
    const safe = App.Platform.getSafeBounds ? App.Platform.getSafeBounds() : { panelLeft: 14, panelRight: W - 14, panelW: W - 28, centerX: W / 2 };
    const PX = safe.panelLeft, PR = safe.panelRight, PW = safe.panelW;
    const st = App.State.get(), C = App.Config, cfg = C.MARKET;
    App.UI.drawSceneBackdrop(ctx, ['bg_battle_jiangnan', 'bg_map', 'bg_battle'], {
      baseColor: '#1d120a',
      alpha: 0.46,
      topTint: 'rgba(28, 15, 8, 0.68)',
      midTint: 'rgba(34, 18, 9, 0.48)',
      botTint: 'rgba(18, 9, 5, 0.80)',
    });
    App.Scenes.map.drawTopBar(ctx);

    // 满屏安全区自适应坊市大画框
    App.UI.drawPanel(ctx, PX, 58, PW, 474, { r: 14, bg: 'rgba(244, 230, 196, 0.93)', border: '#b4823c', lineWidth: 2.2 });
    App.UI.drawPanel(ctx, PX + 10, 66, PW - 20, 44, { r: 10, bg: '#451a03', border: '#d4a34b', lineWidth: 1.8 });

    [['browse', '逛坊市'], ['mine', '我的摊位'], ['sell', '摆摊上架']].forEach(([id, label], i) => {
      App.UI.drawButton(ctx, PX + 18 + i * 124, 72, 116, 32, label, {
        r: 7,
        grad: tab === id ? ['#d97706', '#92400e'] : ['#5c2c16', '#3b1d0e'],
        border: tab === id ? '#fef08a' : '#a16207',
        fontSize: 13.5,
      }, () => {
        tab = id; page = 1; list = []; if (id !== 'sell') load();
      });
    });
    App.UI.drawButton(ctx, PX + 390, 72, 138, 32, '聚贤佣馆(租将)', {
      r: 7, grad: ['#0f766e', '#115e59'], border: '#99f6e4', fontSize: 13,
    }, () => App.Main.goScene('hire'));

    ctx.save();
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fde68a';
    ctx.font = '12px "PingFang SC", sans-serif';
    ctx.fillText(`税率 ${Math.round((cfg.taxRate || 0) * 100)}% · 最多上架 ${cfg.maxListings || 8} 件`, PR - 56, 88);
    ctx.restore();

    App.UI.drawCloseButton(ctx, PR - 48, 72, 32, () => App.Main.goScene('map'));

    if (tab === 'sell') {
      const goods = C.ITEM_IDS.filter((id) => (st.items[id] || 0) > 0).map((id) => ({ kind: 'item', id, icon: id, label: C.ITEMS[id].name, sub: '持有 ' + st.items[id] }))
        .concat(st.inventory.filter((e) => !e.equippedBy && !e.equippedByBeast && C.EQUIP_TEMPLATES[e.tplId]).map((e) => {
          const ps = [];
          if (e.enhance) ps.push('+' + e.enhance);
          if (e.star) ps.push(e.star + '★');
          if (e.advance) ps.push(e.advance + '阶');
          return { kind: 'equip', id: e.uid, icon: e.tplId, label: C.EQUIP_TEMPLATES[e.tplId].name, sub: ps.length ? ps.join(' ') : '闲置神兵' };
        }));
      const sGap = 10;
      const sCols = Math.max(6, Math.min(8, Math.floor((PW - 24 + sGap) / (118 + sGap))));
      const sCw = Math.floor((PW - 24 - sGap * (sCols - 1)) / sCols);
      const per = sCols * 2, totalSellPages = Math.max(1, Math.ceil(goods.length / per));
      sellPage = Math.max(0, Math.min(sellPage, totalSellPages - 1));

      goods.slice(sellPage * per, (sellPage + 1) * per).forEach((g, i) => {
        const col = i % sCols, row = Math.floor(i / sCols);
        const x = PX + 12 + col * (sCw + sGap), y = 122 + row * 200;
        App.UI.drawPanel(ctx, x, y, sCw, 188, { r: 10, bg: '#fff7e0', border: '#a16207', lineWidth: 1.4 });
        drawIcon(ctx, g.kind, g.icon, x + Math.round((sCw - 70) / 2), y + 12, 70);
        ctx.save();
        ctx.textAlign = 'center';
        ctx.fillStyle = '#451a03';
        ctx.font = 'bold 12.5px "PingFang SC", sans-serif';
        ctx.fillText(g.label.slice(0, 7), x + sCw / 2, y + 104, sCw - 10);
        ctx.fillStyle = '#92400e';
        ctx.font = '11px "PingFang SC", sans-serif';
        ctx.fillText(g.sub, x + sCw / 2, y + 124, sCw - 10);
        ctx.restore();
        App.UI.drawButton(ctx, x + 10, y + 142, sCw - 20, 34, '点击上架', {
          r: 7, grad: ['#d97706', '#92400e'], border: '#fef08a', fontSize: 12,
        }, () => sell(g.kind, g.id, g.label));
      });
      if (!goods.length) {
        ctx.save(); ctx.textAlign = 'center'; ctx.fillStyle = '#92400e'; ctx.font = '15px "PingFang SC", sans-serif';
        ctx.fillText('仓库里没有可出售的道具或闲置装备', safe.centerX, 310); ctx.restore();
      }
      App.UI.drawSidePageButtons(ctx, sellPage, totalSellPages, (p) => { sellPage = p; }, {
        lx: PX + 2, rx: PR - 32, cy: 318, grad: ['#78350f', '#3b1806'], border: '#f59e0b',
      });
    } else {
      const STATUS = ['出售中', '已售出', '已下架'];
      const colGap = 12;
      const colW = Math.floor((PW - 24 - colGap) / 2);
      list.slice(0, 10).forEach((l, i) => {
        const x = PX + 12 + (i % 2) * (colW + colGap), y = 122 + Math.floor(i / 2) * 76;
        App.UI.drawPanel(ctx, x, y, colW, 68, { r: 10, bg: '#fff7e0', border: '#a16207', lineWidth: 1.4 });
        drawIcon(ctx, l.kind, l.itemId, x + 10, y + 8, 52);
        ctx.save(); ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillStyle = '#451a03'; ctx.font = 'bold 14.5px "PingFang SC", sans-serif'; ctx.fillText(nameOf(l), x + 72, y + 23, colW - 256);
        ctx.fillStyle = '#92400e'; ctx.font = '12.5px "PingFang SC", sans-serif'; ctx.fillText(tab === 'mine' ? STATUS[l.status] || '' : '摊主：' + l.seller, x + 72, y + 47, colW - 256);
        ctx.textAlign = 'right'; ctx.fillStyle = '#b45309'; ctx.font = 'bold 15px "PingFang SC", sans-serif'; ctx.fillText(l.price + ' 铜钱', x + colW - 102, y + 34, 110);
        ctx.restore();
        if (tab === 'browse') {
          App.UI.drawButton(ctx, x + colW - 92, y + 15, 82, 38, '购买', { r: 8, grad: ['#16a34a', '#15803d'], border: '#bbf7d0', fontSize: 13.5, disabled: st.gold < l.price }, () => App.State.act('/api/market/buy', { id: l.id }).then(load));
        } else if (l.status === 0) {
          App.UI.drawButton(ctx, x + colW - 92, y + 15, 82, 38, '下架', { r: 8, grad: ['#dc2626', '#991b1b'], border: '#fecaca', fontSize: 13.5 }, () => App.State.act('/api/market/cancel', { id: l.id }).then(load));
        }
      });
      if (loading && !list.length) {
        App.UI.drawPanelLoading(ctx, safe.centerX, 310, '正在查访九州坊市摊位…');
      } else if (!list.length) {
        ctx.save(); ctx.textAlign = 'center'; ctx.fillStyle = '#92400e'; ctx.font = '15px "PingFang SC", sans-serif'; ctx.fillText(tab === 'mine' ? '你还没有摆过摊' : '坊市暂时没有货物，去摆第一个摊吧', safe.centerX, 310); ctx.restore();
      }
      if (tab === 'browse') {
        const totalBrowsePages = Math.max(1, Math.ceil((total || list.length) / 10));
        App.UI.drawSidePageButtons(ctx, page - 1, totalBrowsePages, (p) => { page = p + 1; load(); }, {
          lx: PX + 2, rx: PR - 32, cy: 318, grad: ['#78350f', '#3b1806'], border: '#f59e0b',
        });
      }
    }
  }

  App.Scenes = App.Scenes || {};
  App.Scenes.market = { enter, render };
})(typeof globalThis !== 'undefined' ? globalThis : window);
