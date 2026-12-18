(function (root) {
  const App = (root.SiXiang = root.SiXiang || {});

  // 聚贤佣馆：把自己的武将托管在市场按小时出租（金币/铜钱结算），租客编入5人阵容出战，时间到自动返馆继续出租
  let tab = 'browse'; // browse | rented | mine | publish
  let filterAscend = 'all'; // all | idle | xian | mo
  let keyword = '';
  let page = 1;
  let total = 0;
  let list = [];
  let myListings = [];
  let myRentals = [];
  let pubPage = 0;
  let loading = false;
  let rentModal = null; // { mode: 'rent' | 'extend', item, hours }
  let pubModal = null;  // { gid, pricePerHour }
  let lastAutoCheck = 0;

  function formatRemain(endMs) {
    const diffSec = Math.max(0, Math.ceil((endMs - App.API.now()) / 1000));
    if (diffSec <= 0) return '即将返馆';
    const h = Math.floor(diffSec / 3600);
    const m = Math.floor((diffSec % 3600) / 60);
    const s = diffSec % 60;
    if (h > 0) return `${h}时${String(m).padStart(2, '0')}分`;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  async function loadBrowse() {
    loading = true;
    try {
      const onlyIdle = filterAscend === 'idle';
      const asc = (filterAscend === 'xian' || filterAscend === 'mo') ? filterAscend : '';
      const q = `?page=${page}&onlyIdle=${onlyIdle}`
        + (asc ? `&ascend=${encodeURIComponent(asc)}` : '')
        + (keyword ? `&keyword=${encodeURIComponent(keyword)}` : '');
      const res = await App.API.get('/api/hire/list' + q);
      if (res && res.ok) {
        list = res.list || [];
        total = res.total || list.length;
      }
    } finally {
      loading = false;
      if (App.Main && App.Main.markDirty) App.Main.markDirty();
    }
  }

  async function loadMine() {
    loading = true;
    try {
      const res = await App.API.get('/api/hire/mine');
      if (res && res.ok) {
        myListings = res.myListings || [];
        myRentals = res.myRentals || [];
      }
    } finally {
      loading = false;
      if (App.Main && App.Main.markDirty) App.Main.markDirty();
    }
  }

  function refreshCurrent() {
    if (tab === 'browse') loadBrowse();
    else if (tab === 'mine' || tab === 'rented') loadMine();
  }

  function enter(params) {
    const p = params || {};
    tab = p.tab || 'browse';
    filterAscend = 'all';
    keyword = '';
    page = 1;
    pubPage = 0;
    rentModal = null;
    pubModal = null;
    if (p.publishGid && App.State.get().ownedGenerals[p.publishGid]) {
      tab = 'publish';
      openPublishModal(p.publishGid);
    }
    loadBrowse();
    loadMine();
  }

  function openPublishModal(gid, initPrice, repriceId) {
    const gNode = App.State.get().ownedGenerals[gid] || App.State.get().hostedGenerals[gid] || { lv: 1, star: 1 };
    const pwr = App.State.getStandaloneGeneralPower
      ? App.State.getStandaloneGeneralPower(gid, gNode)
      : App.State.getGeneralPower(gid);
    const rec = Math.max(200, Math.min(200000, Math.round(pwr / 15 / 50) * 50));
    pubModal = {
      gid,
      repriceId: repriceId || null,
      pricePerHour: initPrice || rec,
    };
  }

  function update() {
    // 每秒驱动倒计时刷新；若有租单刚刚到期，自动拉取刷新使武将即时回到待租状态
    const now = Date.now();
    if (now - lastAutoCheck >= 1000) {
      lastAutoCheck = now;
      if (App.Main && App.Main.markDirty) App.Main.markDirty();
      const srvNow = App.API.now();
      const hasJustExpired = list.concat(myListings, myRentals).some((it) => it && it.status === 1 && it.rentEndAtMs > 0 && it.rentEndAtMs <= srvNow);
      if (hasJustExpired && !loading) {
        refreshCurrent();
      }
    }
  }

  function drawAscendChip(ctx, asc, tier, x, y) {
    if (asc !== 'xian' && asc !== 'mo') return 0;
    const info = App.Config.getAscendInfo ? App.Config.getAscendInfo({ ascend: asc, ascendTier: tier || 1 }) : null;
    const txt = info ? info.title : (asc === 'xian' ? `神·${tier}重` : `魔·${tier}重`);
    ctx.save();
    ctx.font = 'bold 9.5px "PingFang SC", sans-serif';
    const w = Math.ceil(ctx.measureText(txt).width) + 12;
    ctx.fillStyle = asc === 'xian' ? '#083344' : '#4a044e';
    App.UI.roundRect(ctx, x, y, w, 16, 5);
    ctx.fill();
    ctx.strokeStyle = asc === 'xian' ? '#67e8f9' : '#f472b6';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.fillStyle = asc === 'xian' ? '#a5f3fc' : '#fbcfe8';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(txt, x + w / 2, y + 8.5);
    ctx.restore();
    return w + 4;
  }

  function render(ctx, time) {
    const W = App.Platform.LOGICAL_W, H = App.Platform.LOGICAL_H;
    const st = App.State.get(), C = App.Config, hc = C.HIRE || {};
    const myNick = App.State.getProfile().nickname || '';

    App.UI.drawSceneBackdrop(ctx, ['bg_battle_jiangnan', 'bg_map', 'bg_battle'], {
      baseColor: '#1c1109',
      alpha: 0.46,
      topTint: 'rgba(28, 14, 7, 0.68)',
      midTint: 'rgba(34, 18, 9, 0.48)',
      botTint: 'rgba(18, 9, 5, 0.80)',
    });
    App.Scenes.map.drawTopBar(ctx);

    const safe = App.Platform.getSafeBounds ? App.Platform.getSafeBounds() : { panelLeft: 14, panelRight: W - 14, panelW: W - 28, centerX: W / 2 };
    const PX = safe.panelLeft, PR = safe.panelRight, PW = safe.panelW;

    App.UI.drawPanel(ctx, PX, 58, PW, 474, { r: 14, bg: 'rgba(244, 230, 196, 0.93)', border: '#b4823c', lineWidth: 2.2 });
    App.UI.drawPanel(ctx, PX + 10, 66, PW - 20, 44, { r: 10, bg: '#451a03', border: '#d4a34b', lineWidth: 1.8 });

    const activeRentCnt = Object.keys(st.rentedGenerals || {}).filter((k) => st.rentedGenerals[k] && st.rentedGenerals[k].expireAt > App.API.now()).length;
    const hostedCnt = Object.keys(st.hostedGenerals || {}).length;
    const tabs = [
      ['browse', '逛佣馆'],
      ['rented', `已租助战(${activeRentCnt})`],
      ['mine', `我的托管(${hostedCnt})`],
      ['publish', '上架出租'],
    ];
    tabs.forEach(([id, label], i) => {
      App.UI.drawButton(ctx, PX + 18 + i * 128, 72, 120, 32, label, {
        r: 7,
        grad: tab === id ? ['#d97706', '#92400e'] : ['#5c2c16', '#3b1d0e'],
        border: tab === id ? '#fef08a' : '#a16207',
        fontSize: 13.5,
      }, () => {
        tab = id;
        page = 1;
        if (id === 'browse') loadBrowse();
        else if (id === 'mine' || id === 'rented') loadMine();
      });
    });

    ctx.save();
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fde68a';
    ctx.font = '12px "PingFang SC", sans-serif';
    const taxPct = Math.round(((hc.taxRate != null ? hc.taxRate : 0.05)) * 100);
    ctx.fillText(`按时计费 · 馆税${taxPct}% · 到期自动返馆`, PR - 56, 88);
    ctx.restore();

    App.UI.drawCloseButton(ctx, PR - 48, 72, 32, () => App.Main.goScene('map'));

    if (tab === 'browse') {
      renderBrowse(ctx, PX, PR, PW, st, C, myNick, time);
    } else if (tab === 'rented') {
      renderRented(ctx, PX, PR, PW, st, C, time);
    } else if (tab === 'mine') {
      renderMine(ctx, PX, PR, PW, st, C, time);
    } else {
      renderPublish(ctx, PX, PR, PW, st, C, time);
    }

    App.Scenes.map.drawBottomNav(ctx, 'hire');

    if (rentModal) drawRentModal(ctx, W, H, st, hc);
    if (pubModal) drawPublishModal(ctx, W, H, st, hc);
  }

  function renderBrowse(ctx, PX, PR, PW, st, C, myNick) {
    // 顶部大号筛选条（全宽自适应）
    const filters = [
      ['all', '全部名将'],
      ['idle', '仅看待租'],
      ['xian', '神道神将'],
      ['mo', '魔道魔尊'],
    ];
    const fY = 118, fH = 32, fW = 92, fGap = 8;
    filters.forEach(([fid, label], idx) => {
      const on = filterAscend === fid;
      App.UI.drawButton(ctx, PX + 12 + idx * (fW + fGap), fY, fW, fH, label, {
        r: 7,
        grad: on ? ['#b45309', '#78350f'] : undefined,
        bg: on ? undefined : '#e7d5b4',
        border: on ? '#fef08a' : '#a16207',
        color: on ? '#fffbeb' : '#451a03',
        fontSize: 12.5,
      }, () => {
        filterAscend = fid;
        page = 1;
        loadBrowse();
      });
    });

    const searchX = PX + 12 + filters.length * (fW + fGap) + 4;
    const searchW = 126;
    App.UI.drawButton(ctx, searchX, fY, searchW, fH, keyword ? `筛选:${keyword.slice(0, 4)} ✕` : '搜将名/原主', {
      r: 7,
      icon: keyword ? undefined : 'search',
      grad: keyword ? ['#9a3412', '#6b210b'] : ['#ead8b5', '#d6be92'],
      border: keyword ? '#fde68a' : '#9a6b32',
      color: keyword ? '#fffbeb' : '#451a03',
      fontSize: 12.5,
    }, () => {
      if (keyword) {
        keyword = '';
        page = 1;
        loadBrowse();
        return;
      }
      App.Platform.promptText('输入要查找的武将名或原主昵称：', (txt) => {
        keyword = String(txt || '').trim();
        page = 1;
        loadBrowse();
      });
    });

    const refX = searchX + searchW + 8;
    const refW = 80;
    App.UI.drawButton(ctx, refX, fY, refW, fH, '刷新', {
      r: 7,
      icon: 'refresh',
      grad: ['#ead8b5', '#d6be92'],
      border: '#9a6b32',
      color: '#451a03',
      fontSize: 12.5,
    }, () => loadBrowse());

    const hintMaxW = (PR - 14) - (refX + refW + 12);
    if (hintMaxW > 110) {
      ctx.save();
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#78350f';
      ctx.font = '12px "PingFang SC", sans-serif';
      ctx.fillText('租入武将可直接上阵，到期自动归还', PR - 14, fY + fH / 2, hintMaxW);
      ctx.restore();
    }

    const colGap = 12;
    const colW = Math.floor((PW - 24 - colGap) / 2);
    const cardH = 88;
    list.slice(0, 8).forEach((l, i) => {
      const x = PX + 12 + (i % 2) * (colW + colGap);
      const y = 160 + Math.floor(i / 2) * (cardH + 8);
      const g = C.GENERALS[l.generalId] || { name: l.generalId, rarity: 'A' };
      const isIdle = l.status === 0;
      const isMine = myNick && l.ownerName === myNick;

      App.UI.drawPanel(ctx, x, y, colW, cardH, {
        r: 10,
        bg: isIdle ? '#fff8e6' : '#efe3c8',
        border: l.ascend === 'xian' ? '#0891b2' : (l.ascend === 'mo' ? '#b91c1c' : '#a16207'),
        lineWidth: l.ascend ? 1.8 : 1.3,
      });

      App.Portraits.drawGeneralPortrait(ctx, l.generalId, x + 10, y + 12, 64, {
        radius: 9,
        border: l.ascend === 'xian' ? '#22d3ee' : (l.ascend === 'mo' ? '#e879f9' : '#d97706'),
        lineWidth: 1.8,
        ascend: l.ascend,
      });

      const btnW = 88;
      const btnX = x + colW - btnW - 10;
      const infoX = x + 84;
      const infoMaxW = btnX - infoX - 10;

      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#451a03';
      ctx.font = 'bold 15px "PingFang SC", sans-serif';
      const rarLabel = C.getRarityLabel ? C.getRarityLabel(l.generalId, l) : (g.rarity || 'A');
      const baseTitle = `[${rarLabel}] ${g.name}`;
      const titleMaxW = Math.max(96, infoMaxW - 150);
      ctx.fillText(baseTitle, infoX, y + 23, titleMaxW);
      const nw = Math.min(titleMaxW, ctx.measureText(baseTitle).width);
      drawAscendChip(ctx, l.ascend, l.ascendTier, infoX + nw + 6, y + 15);

      // 时薪靠右对齐至按钮左侧，绝不与徽章或按钮重叠
      ctx.textAlign = 'right';
      ctx.fillStyle = '#b45309';
      ctx.font = 'bold 13.5px "PingFang SC", sans-serif';
      const priceTxt = `${l.pricePerHour} 铜钱/时`;
      ctx.fillText(priceTxt, btnX - 10, y + 23, 112);

      // 第二行：等级、星级、战力、原主
      ctx.textAlign = 'left';
      ctx.fillStyle = '#78350f';
      ctx.font = '12px "PingFang SC", sans-serif';
      ctx.fillText(`Lv.${l.lv} · ${l.star}★ · 战力 ${l.power} · 原主:${(l.ownerName || '').slice(0, 6)}`, infoX, y + 48, infoMaxW);

      // 第三行：待租/返馆状态
      if (!isIdle) {
        ctx.fillStyle = '#9a3412';
        ctx.font = 'bold 11.5px "PingFang SC", sans-serif';
        ctx.fillText(`${formatRemain(l.rentEndAtMs)}后返馆`, infoX, y + 71, infoMaxW);
      } else {
        ctx.fillStyle = '#15803d';
        ctx.font = 'bold 11.5px "PingFang SC", sans-serif';
        ctx.fillText('● 待租中 · 即租即战', infoX, y + 71, infoMaxW);
      }
      ctx.restore();

      if (isIdle) {
        if (isMine) {
          App.UI.drawButton(ctx, btnX, y + 25, btnW, 38, '我的挂单', {
            r: 8, bg: '#78350f', border: '#fde68a', fontSize: 12.5,
          }, () => { tab = 'mine'; loadMine(); });
        } else {
          App.UI.drawButton(ctx, btnX, y + 25, btnW, 38, '租用助战', {
            r: 8, grad: ['#c86d19', '#85420e'], border: '#fde68a', fontSize: 13,
          }, () => { rentModal = { mode: 'rent', item: l, hours: 1 }; });
        }
      } else {
        App.UI.drawButton(ctx, btnX, y + 25, btnW, 38, '出租中', {
          r: 8, bg: '#78716c', border: '#d6d3d1', fontSize: 12.5, disabled: true,
        }, () => {});
      }
    });

    if (loading && !list.length) {
      App.UI.drawPanelLoading(ctx, PX + PW / 2, 326, '正在寻访聚贤佣馆名将…');
    } else if (!list.length) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#92400e';
      ctx.font = '15px "PingFang SC", sans-serif';
      ctx.fillText('当前暂无符合条件的出租武将，快去【上架出租】挂出第一位猛将吧！', PX + PW / 2, 326);
      ctx.restore();
    }

    const totalPages = Math.max(1, Math.ceil((total || list.length) / 8));
    App.UI.drawSidePageButtons(ctx, page - 1, totalPages, (p) => {
      page = p + 1;
      loadBrowse();
    }, { lx: PX + 2, rx: PR - 32, cy: 334, grad: ['#78350f', '#3b1806'], border: '#f59e0b' });
  }

  function renderRented(ctx, PX, PR, PW, st, C) {
    const now = App.API.now();
    const activeKeys = Object.keys(st.rentedGenerals || {}).filter((gid) => st.rentedGenerals[gid] && st.rentedGenerals[gid].expireAt > now);

    App.UI.drawButton(ctx, PR - 142, 118, 128, 32, '排兵布阵上阵', {
      r: 7, grad: ['#7c2d12', '#451a03'], border: '#facc15', fontSize: 13,
    }, () => App.Main.goScene('map', { openDeploy: true }));

    ctx.save();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#78350f';
    ctx.font = 'bold 13px "PingFang SC", sans-serif';
    ctx.fillText(`当前租用中佣将：${activeKeys.length} / ${(C.HIRE && C.HIRE.maxActiveRentals) || 3} 名（到期后自动撤出阵容并返回聚贤佣馆）`, PX + 16, 138, PW - 170);
    ctx.restore();

    if (!activeKeys.length) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#92400e';
      ctx.font = '15px "PingFang SC", sans-serif';
      ctx.fillText('你当前没有租用中的佣将，可前往【逛佣馆】租借高阶神魔神将助战通关！', PX + PW / 2, 310);
      ctx.restore();
      return;
    }

    const colGap = 12;
    const colW = Math.floor((PW - 24 - colGap) / 2);
    const cardH = 88;
    activeKeys.slice(0, 8).forEach((gid, idx) => {
      const rg = st.rentedGenerals[gid];
      const g = C.GENERALS[gid] || { name: gid, rarity: 'A' };
      const stats = App.State.getGeneralStats(gid);
      const deployed = (st.deployIds || []).includes(gid);
      const x = PX + 12 + (idx % 2) * (colW + colGap);
      const y = 160 + Math.floor(idx / 2) * (cardH + 8);

      App.UI.drawPanel(ctx, x, y, colW, cardH, {
        r: 10, bg: deployed ? '#fef9c3' : '#fff8e6', border: deployed ? '#16a34a' : '#b45309', lineWidth: 1.8,
      });
      App.Portraits.drawGeneralPortrait(ctx, gid, x + 10, y + 12, 64, { radius: 9, ascend: rg.ascend });

      const btnW = 88;
      const btnX = x + colW - btnW - 10;
      const infoX = x + 84;
      const infoMaxW = btnX - infoX - 10;

      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#451a03';
      ctx.font = 'bold 14.5px "PingFang SC", sans-serif';
      const title = `[佣] ${g.name}`;
      const titleMaxW = Math.max(90, infoMaxW - 88);
      ctx.fillText(title, infoX, y + 23, titleMaxW);
      drawAscendChip(ctx, rg.ascend, rg.ascendTier, infoX + Math.min(titleMaxW, ctx.measureText(title).width) + 6, y + 15);

      ctx.fillStyle = '#78350f';
      ctx.font = '12px "PingFang SC", sans-serif';
      ctx.fillText(`Lv.${rg.lv} · ${rg.star}★ · 战力 ${stats ? stats.power : 0} · 原主:${(rg.ownerName || '-').slice(0, 6)}`, infoX, y + 48, infoMaxW);

      ctx.fillStyle = '#9a3412';
      ctx.font = 'bold 12px "PingFang SC", sans-serif';
      ctx.fillText(`租期剩余：${formatRemain(rg.expireAt)}（${rg.pricePerHour || 0}/时）`, infoX, y + 71, infoMaxW);
      ctx.restore();

      App.UI.drawButton(ctx, btnX, y + 10, btnW, 31, deployed ? '撤下阵位' : '编入出战', {
        r: 7, grad: deployed ? ['#57534e', '#44403c'] : ['#b91c1c', '#7f1d1d'], border: '#fde68a', fontSize: 12.5,
      }, () => App.State.toggleDeploy(gid));

      App.UI.drawButton(ctx, btnX, y + 47, btnW, 31, '续租时长', {
        r: 7, grad: ['#d97706', '#92400e'], border: '#fef08a', fontSize: 12.5,
      }, () => {
        rentModal = {
          mode: 'extend',
          hours: 1,
          item: {
            id: rg.listingId,
            generalId: gid,
            lv: rg.lv,
            star: rg.star,
            ascend: rg.ascend,
            ascendTier: rg.ascendTier,
            pricePerHour: rg.pricePerHour || 500,
            ownerName: rg.ownerName,
          },
        };
      });
    });
  }

  function renderMine(ctx, PX, PR, PW, st, C) {
    ctx.save();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#78350f';
    ctx.font = 'bold 13px "PingFang SC", sans-serif';
    ctx.fillText(`我的托管摊位：${myListings.length} / ${(C.HIRE && C.HIRE.maxListings) || 5} 名 · 租金实时发放至【邮件公告】，租期满自动返回待租！`, PX + 16, 138, PW - 32);
    ctx.restore();

    if (loading && !myListings.length) {
      App.UI.drawPanelLoading(ctx, PX + PW / 2, 310, '正在核对本营托管名册…');
      return;
    }
    if (!myListings.length) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#92400e';
      ctx.font = '15px "PingFang SC", sans-serif';
      ctx.fillText('你还没有托管出租的武将，点击上方【上架出租】把闲置强将挂上赚金币吧！', PX + PW / 2, 310);
      ctx.restore();
      return;
    }

    const colGap = 12;
    const colW = Math.floor((PW - 24 - colGap) / 2);
    const cardH = 88;
    myListings.slice(0, 8).forEach((l, idx) => {
      const g = C.GENERALS[l.generalId] || { name: l.generalId, rarity: 'A' };
      const isRentedOut = l.status === 1;
      const x = PX + 12 + (idx % 2) * (colW + colGap);
      const y = 160 + Math.floor(idx / 2) * (cardH + 8);

      App.UI.drawPanel(ctx, x, y, colW, cardH, {
        r: 10, bg: isRentedOut ? '#fef3c7' : '#fff8e6', border: isRentedOut ? '#d97706' : '#a16207', lineWidth: 1.6,
      });
      App.Portraits.drawGeneralPortrait(ctx, l.generalId, x + 10, y + 12, 64, { radius: 9, ascend: l.ascend });

      const btnW = 88;
      const btnX = x + colW - btnW - 10;
      const infoX = x + 84;
      const infoMaxW = btnX - infoX - 10;

      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#451a03';
      ctx.font = 'bold 14.5px "PingFang SC", sans-serif';
      const title = `${g.name} Lv.${l.lv}`;
      const titleMaxW = Math.max(90, infoMaxW - 88);
      ctx.fillText(title, infoX, y + 23, titleMaxW);
      drawAscendChip(ctx, l.ascend, l.ascendTier, infoX + Math.min(titleMaxW, ctx.measureText(title).width) + 6, y + 15);

      ctx.fillStyle = '#b45309';
      ctx.font = 'bold 12px "PingFang SC", sans-serif';
      ctx.fillText(`时薪 ${l.pricePerHour}/时 · 累计 ${l.totalHours || 0}h · 共赚 +${l.totalEarned || 0}`, infoX, y + 48, infoMaxW);

      ctx.fillStyle = isRentedOut ? '#dc2626' : '#15803d';
      ctx.font = 'bold 11.5px "PingFang SC", sans-serif';
      ctx.fillText(
        isRentedOut
          ? `● 租客【${(l.renterName || '').slice(0, 6)}】租用中 · ${formatRemain(l.rentEndAtMs)}后返馆`
          : '● 待租中（随时可改时薪或召回本营）',
        infoX, y + 71, infoMaxW
      );
      ctx.restore();

      if (!isRentedOut) {
        App.UI.drawButton(ctx, btnX, y + 10, btnW, 31, '修改时薪', {
          r: 7, grad: ['#d97706', '#92400e'], border: '#fef08a', fontSize: 12.5,
        }, () => openPublishModal(l.generalId, l.pricePerHour, l.id));

        App.UI.drawButton(ctx, btnX, y + 47, btnW, 31, '下架召回', {
          r: 7, grad: ['#dc2626', '#991b1b'], border: '#fecaca', fontSize: 12.5,
        }, () => App.State.recallHire(l.id).then(() => loadMine()));
      } else {
        App.UI.drawButton(ctx, btnX, y + 26, btnW, 36, '赚金中', {
          r: 7, bg: '#92400e', border: '#fde68a', fontSize: 12.5, disabled: true,
        }, () => {});
      }
    });
  }

  function renderPublish(ctx, PX, PR, PW, st, C) {
    const ownedIds = Object.keys(st.ownedGenerals || {}).filter((gid) => C.GENERALS[gid]);
    ownedIds.sort((a, b) => App.State.getGeneralPower(b) - App.State.getGeneralPower(a));

    ctx.save();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#78350f';
    ctx.font = 'bold 12.5px "PingFang SC", sans-serif';
    ctx.fillText(`点击麾下名将即可设定时薪挂牌出租（托管期间穿戴装备自动归库，至少需留 1 名武将镇守本营）`, PX + 16, 136, PW - 32);
    ctx.restore();

    const cols = Math.max(5, Math.min(6, Math.floor((PW - 56) / 148)));
    const per = cols * 2;
    const totalPubPages = Math.max(1, Math.ceil(ownedIds.length / per));
    pubPage = Math.max(0, Math.min(pubPage, totalPubPages - 1));

    const gap = 10;
    const innerPad = 32;
    const cardW = Math.floor((PW - innerPad * 2 - gap * (cols - 1)) / cols);
    const cardH = 176;
    const startX = PX + Math.floor((PW - (cardW * cols + gap * (cols - 1))) / 2);

    ownedIds.slice(pubPage * per, (pubPage + 1) * per).forEach((gid, idx) => {
      const g = C.GENERALS[gid];
      const gNode = st.ownedGenerals[gid];
      const pwr = App.State.getStandaloneGeneralPower ? App.State.getStandaloneGeneralPower(gid, gNode) : App.State.getGeneralPower(gid);
      const deployed = (st.deployIds || []).includes(gid);
      const ascInfo = C.getAscendInfo ? C.getAscendInfo(gNode) : null;
      const x = startX + (idx % cols) * (cardW + gap);
      const y = 152 + Math.floor(idx / cols) * (cardH + 10);

      App.UI.drawPanel(ctx, x, y, cardW, cardH, {
        r: 10, bg: '#fff8e6', border: ascInfo ? ascInfo.border : '#a16207', lineWidth: ascInfo ? 1.8 : 1.2,
      });
      const pSz = 70;
      App.Portraits.drawGeneralPortrait(ctx, gid, x + Math.floor((cardW - pSz) / 2), y + 12, pSz, { radius: 9, ascend: gNode.ascend });

      if (deployed) {
        ctx.save();
        ctx.fillStyle = '#15803d';
        App.UI.roundRect(ctx, x + 6, y + 6, 38, 17, 4);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 10px "PingFang SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('出战', x + 25, y + 17.5);
        ctx.restore();
      }

      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#451a03';
      ctx.font = 'bold 13.5px "PingFang SC", sans-serif';
      ctx.fillText(`${ascInfo ? `[${ascInfo.shortTag}]` : ''}${g.name}`, x + cardW / 2, y + 101, cardW - 10);
      ctx.fillStyle = '#78350f';
      ctx.font = '11.5px "PingFang SC", sans-serif';
      ctx.fillText(`Lv.${gNode.lv} · ${gNode.star}★ · 战${pwr}`, x + cardW / 2, y + 121, cardW - 10);
      ctx.restore();

      App.UI.drawButton(ctx, x + 12, y + 134, cardW - 24, 32, ownedIds.length <= 1 ? '留守主将' : '挂牌出租', {
        r: 7, grad: ['#d97706', '#92400e'], border: '#fef08a', fontSize: 12.5, disabled: ownedIds.length <= 1,
      }, () => openPublishModal(gid));
    });

    App.UI.drawSidePageButtons(ctx, pubPage, totalPubPages, (p) => { pubPage = p; }, {
      lx: PX + 2, rx: PR - 32, cy: 334, grad: ['#78350f', '#3b1806'], border: '#f59e0b',
    });
  }

  function drawRentModal(ctx, W, H, st, hc) {
    const m = rentModal;
    const l = m.item;
    const g = App.Config.GENERALS[l.generalId] || { name: l.generalId, skillName: '', skillDesc: '' };
    const opts = Array.isArray(hc.hourOptions) && hc.hourOptions.length ? hc.hourOptions : [1, 2, 4, 8, 12, 24];
    const cost = (l.pricePerHour || 0) * (m.hours || 1);

    App.UI.addHit(0, 0, W, H, () => {});
    ctx.save();
    ctx.fillStyle = 'rgba(10, 5, 2, 0.72)';
    App.Platform.fillScreen(ctx);
    ctx.restore();

    const mw = 480, mh = 310;
    const mx = (W - mw) / 2, my = (H - mh) / 2;
    App.UI.drawPanel(ctx, mx, my, mw, mh, { r: 14, bg: '#f4e6c4', border: '#d97706', lineWidth: 2.4 });
    App.UI.drawWoodHeader(ctx, mx + 10, my + 10, mw - 20, 38);

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 16px "PingFang SC", serif';
    ctx.fillText(m.mode === 'extend' ? '续租佣将契约' : '聚贤佣馆 · 签约租将', W / 2, my + 29);
    ctx.restore();

    App.Portraits.drawGeneralPortrait(ctx, l.generalId, mx + 22, my + 60, 66, { radius: 9, ascend: l.ascend });
    ctx.save();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#451a03';
    ctx.font = 'bold 14px "PingFang SC", sans-serif';
    const nameStr = `${g.name}  Lv.${l.lv} · ${l.star}★`;
    ctx.fillText(nameStr, mx + 100, my + 78);
    drawAscendChip(ctx, l.ascend, l.ascendTier, mx + 104 + ctx.measureText(nameStr).width, my + 66);

    ctx.fillStyle = '#78350f';
    ctx.font = '11.5px "PingFang SC", sans-serif';
    ctx.fillText(`原主：${l.ownerName || '-'}   |   单价：${l.pricePerHour} 金币(铜钱)/小时`, mx + 100, my + 101);
    ctx.fillText(`绝技【${g.skillName || '无双'}】：${(g.skillDesc || '').slice(0, 26)}`, mx + 100, my + 121, mw - 118);

    ctx.fillStyle = '#451a03';
    ctx.font = 'bold 12px "PingFang SC", sans-serif';
    ctx.fillText('选择租用时长（到期后自动返回佣馆市场）：', mx + 22, my + 154);
    ctx.restore();

    opts.slice(0, 6).forEach((hr, idx) => {
      const sel = m.hours === hr;
      App.UI.drawButton(ctx, mx + 22 + idx * 74, my + 166, 68, 32, `${hr} 小时`, {
        r: 7,
        grad: sel ? ['#d97706', '#92400e'] : undefined,
        bg: sel ? undefined : '#e7d5b4',
        border: sel ? '#fef08a' : '#a16207',
        color: sel ? '#fffbeb' : '#451a03',
        fontSize: 12,
      }, () => { m.hours = hr; });
    });

    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = st.gold >= cost ? '#b45309' : '#dc2626';
    ctx.font = 'bold 14px "PingFang SC", sans-serif';
    ctx.fillText(`应付总租金：${cost} 金币(铜钱)   （当前持有：${st.gold}）`, W / 2, my + 226);
    ctx.restore();

    App.UI.drawButton(ctx, mx + 76, my + mh - 56, 152, 40, m.mode === 'extend' ? '确认付款续租' : '确认付款租用', {
      r: 9, grad: ['#b91c1c', '#7f1d1d'], border: '#fde68a', fontSize: 13.5, disabled: st.gold < cost,
    }, () => {
      const action = m.mode === 'extend' ? App.State.extendHire(l.id, m.hours) : App.State.rentHire(l.id, m.hours);
      action.then((res) => {
        if (res && res.ok) {
          rentModal = null;
          tab = 'rented';
          loadMine();
          loadBrowse();
        }
      });
    });

    App.UI.drawButton(ctx, mx + 252, my + mh - 56, 152, 40, '取消', {
      r: 9, bg: '#57534e', border: '#cbd5e1', fontSize: 13.5,
    }, () => { rentModal = null; });
  }

  function drawPublishModal(ctx, W, H, st, hc) {
    const m = pubModal;
    const g = App.Config.GENERALS[m.gid] || { name: m.gid };
    const gNode = st.ownedGenerals[m.gid] || st.hostedGenerals[m.gid] || { lv: 1, star: 1 };
    const minP = hc.minPricePerHour || 100;
    const maxP = hc.maxPricePerHour || 500000;
    const presets = [300, 1000, 3000, 8000, 20000];

    App.UI.addHit(0, 0, W, H, () => {});
    ctx.save();
    ctx.fillStyle = 'rgba(10, 5, 2, 0.72)';
    App.Platform.fillScreen(ctx);
    ctx.restore();

    const mw = 480, mh = 304;
    const mx = (W - mw) / 2, my = (H - mh) / 2;
    App.UI.drawPanel(ctx, mx, my, mw, mh, { r: 14, bg: '#f4e6c4', border: '#d97706', lineWidth: 2.4 });
    App.UI.drawWoodHeader(ctx, mx + 10, my + 10, mw - 20, 38);

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 16px "PingFang SC", serif';
    ctx.fillText(m.repriceId ? '调整佣将每小时租金' : '挂牌出租名将 · 设定时薪', W / 2, my + 29);
    ctx.restore();

    App.Portraits.drawGeneralPortrait(ctx, m.gid, mx + 22, my + 60, 62, { radius: 9, ascend: gNode.ascend });
    ctx.save();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#451a03';
    ctx.font = 'bold 14px "PingFang SC", sans-serif';
    ctx.fillText(`${g.name}  Lv.${gNode.lv} · ${gNode.star}★`, mx + 96, my + 80);
    ctx.fillStyle = '#78350f';
    ctx.font = '11px "PingFang SC", sans-serif';
    ctx.fillText('托管期间本营暂不可用该将；有人租用即收金币，到期自动返馆继续出租！', mx + 96, my + 104, mw - 114);

    ctx.fillStyle = '#451a03';
    ctx.font = 'bold 12px "PingFang SC", sans-serif';
    ctx.fillText(`设定每小时租金（范围 ${minP} ~ ${maxP}）：`, mx + 22, my + 146);
    ctx.restore();

    presets.forEach((val, idx) => {
      const sel = m.pricePerHour === val;
      App.UI.drawButton(ctx, mx + 22 + idx * 72, my + 158, 66, 30, `${val}/时`, {
        r: 6,
        grad: sel ? ['#d97706', '#92400e'] : undefined,
        bg: sel ? undefined : '#e7d5b4',
        border: sel ? '#fef08a' : '#a16207',
        color: sel ? '#fffbeb' : '#451a03',
        fontSize: 11,
      }, () => { m.pricePerHour = val; });
    });

    App.UI.drawButton(ctx, mx + 22 + 5 * 72, my + 158, 76, 30, '自定义…', {
      r: 6, bg: '#5c2c16', border: '#fde047', fontSize: 11,
    }, () => {
      App.Platform.promptText(`输入【${g.name}】每小时租金（${minP} ~ ${maxP} 金币/铜钱）：`, (txt) => {
        const n = Math.floor(Number(String(txt || '').trim()));
        if (!n || n < minP || n > maxP) {
          App.UI.showToast(`请输入 ${minP} ~ ${maxP} 之间的整数`, '#f87171');
          return;
        }
        m.pricePerHour = n;
      });
    });

    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#b45309';
    ctx.font = 'bold 15px "PingFang SC", sans-serif';
    ctx.fillText(`当前设定时薪：${m.pricePerHour} 金币(铜钱) / 小时`, W / 2, my + 218);
    ctx.restore();

    App.UI.drawButton(ctx, mx + 76, my + mh - 54, 152, 38, m.repriceId ? '确认改价' : '确认挂牌出租', {
      r: 9, grad: ['#d97706', '#92400e'], border: '#fef08a', fontSize: 13.5,
    }, () => {
      const act = m.repriceId
        ? App.State.repriceHire(m.repriceId, m.pricePerHour)
        : App.State.publishHire(m.gid, m.pricePerHour);
      act.then((res) => {
        if (res && res.ok) {
          pubModal = null;
          tab = 'mine';
          loadMine();
          loadBrowse();
        }
      });
    });

    App.UI.drawButton(ctx, mx + 252, my + mh - 54, 152, 38, '取消', {
      r: 9, bg: '#57534e', border: '#cbd5e1', fontSize: 13.5,
    }, () => { pubModal = null; });
  }

  App.Scenes = App.Scenes || {};
  App.Scenes.hire = { enter, update, render };
})(typeof globalThis !== 'undefined' ? globalThis : window);
