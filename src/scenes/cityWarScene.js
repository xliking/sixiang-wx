(function (root) {
  const App = (root.SiXiang = root.SiXiang || {});

  const REWARD_LABEL = { gold: '铜钱', soul: '将魂', ingot: '元宝', guildCoin: '贡献', stamina: '体力' };
  let overview = null;
  let selectedCityId = 'luoyang';
  let cityDetail = null;
  let rightTab = 'detail'; // detail | logs
  let loading = false;

  async function loadMap(keepSelected) {
    loading = true;
    try {
      const res = await App.API.get('/api/citywar/map');
      if (res && res.ok) {
        overview = res;
        if (!keepSelected && res.cities && res.cities.length) {
          const attackFirst = res.cities.find((c) => c.canAttack) || res.cities.find((c) => c.isMine) || res.cities[0];
          if (attackFirst) selectedCityId = attackFirst.cityId;
        }
        if (selectedCityId) await loadCityDetail(selectedCityId);
      }
    } finally {
      loading = false;
    }
  }

  async function loadCityDetail(cid) {
    const res = await App.API.get('/api/citywar/city?cityId=' + encodeURIComponent(cid));
    if (res && res.ok) cityDetail = res;
  }

  function enter(params) {
    rightTab = 'detail';
    if (params && params.cityId) selectedCityId = params.cityId;
    loadMap(!!(params && params.cityId));
  }

  function formatTaxSummary(taxArr) {
    return (taxArr || []).map((t) => {
      if (t.type === 'item') {
        const nm = (App.Config.ITEMS[t.id] && App.Config.ITEMS[t.id].name) || t.id;
        return `${nm}×${t.amount}`;
      }
      return `${REWARD_LABEL[t.type] || t.type}+${t.amount}`;
    }).join(' · ');
  }

  function render(ctx, time) {
    const W = App.Platform.LOGICAL_W, H = App.Platform.LOGICAL_H;
    const t = time || 0;

    ctx.fillStyle = '#1b120b';
    App.Platform.fillScreen(ctx);
    App.Scenes.map.drawTopBar(ctx);

    App.UI.drawPanel(ctx, 18, 58, W - 36, 474, { r: 14, bg: '#26170d', border: '#d97706', lineWidth: 2 });
    App.UI.drawPanel(ctx, 28, 66, W - 56, 42, { r: 10, bg: '#451a03', border: '#facc15', lineWidth: 1.8 });
    App.UI.drawCloseButton(ctx, W - 66, 71, 32, () => App.Main.goScene('guild'));

    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 16px "PingFang SC", serif';
    ctx.fillText('⚔ 联盟九州争霸 · 十三州沙盘夺城战', 42, 87);
    ctx.restore();

    if (!overview) {
      App.UI.drawPanelLoading(ctx, W / 2, 300, '正在展开九州疆域沙盘…');
      return;
    }

    // 顶部军令与全盟税收操作栏
    const myGuildName = overview.myGuildName;
    const heldCnt = overview.myGuildCities || 0;
    const siegeLeft = overview.siegeLeft || 0;
    const taxClaimed = !!overview.taxClaimed;

    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = myGuildName ? '#86efac' : '#fca5a5';
    ctx.font = 'bold 11.5px "PingFang SC", sans-serif';
    ctx.fillText(
      myGuildName
        ? `所属：【${myGuildName}】（已占 ${heldCnt} 城） · 攻城令 ${siegeLeft}/${overview.siegeLimit || 5}`
        : '尚未加入正式联盟（入盟后可攻城夺地、每日领全盟城池税收！）',
      316, 87, 326
    );
    ctx.restore();

    if (myGuildName) {
      App.UI.drawButton(ctx, W - 322, 72, 96, 30, `+攻城令(${overview.extraSiegeIngot || 15}宝)`, {
        r: 7, grad: ['#0369a1', '#0c4a6e'], border: '#bae6fd', fontSize: 10.5,
      }, () => App.State.cityWarBuyOrder().then((r) => { if (r && r.ok) loadMap(true); }));

      App.UI.drawButton(ctx, W - 218, 72, 144, 30, taxClaimed ? '今日军饷已征收' : `征收${heldCnt}城每日军饷`, {
        r: 7, grad: ['#16a34a', '#15803d'], border: '#fde047', fontSize: 11,
        disabled: taxClaimed || heldCnt <= 0,
      }, () => App.State.cityWarTax().then((r) => { if (r && r.ok) loadMap(true); }));
    } else {
      App.UI.drawButton(ctx, W - 196, 72, 120, 30, '前往加入联盟 ▶', {
        r: 7, grad: ['#d97706', '#92400e'], border: '#fef08a', fontSize: 11.5,
      }, () => App.Main.goScene('guild'));
    }

    // ================= 左侧：九州沙盘疆域图 (594×406) =================
    const mx = 28, my = 114, mw = 594, mh = 406;
    App.UI.drawPanel(ctx, mx, my, mw, mh, { r: 12, bg: '#1c140d', border: '#92400e', lineWidth: 1.8 });

    const bgImg = App.Assets && App.Assets.get('bg_map');
    if (bgImg) {
      ctx.save();
      App.UI.roundRect(ctx, mx + 2, my + 2, mw - 4, mh - 4, 10);
      ctx.clip();
      ctx.globalAlpha = 0.28;
      ctx.drawImage(bgImg, mx, my, mw, mh);
      ctx.restore();
    }

    const cities = overview.cities || [];
    const cityMap = {};
    cities.forEach((c) => { cityMap[c.cityId] = c; });
    const posOf = (c) => ({
      px: mx + Math.round((c.x || 0.5) * mw),
      py: my + Math.round((c.y || 0.5) * mh),
    });

    // 1. 绘制城池连通古驰道
    ctx.save();
    const drawnEdges = new Set();
    cities.forEach((c) => {
      const p1 = posOf(c);
      (c.neighbors || []).forEach((nbId) => {
        const key = c.cityId < nbId ? `${c.cityId}_${nbId}` : `${nbId}_${c.cityId}`;
        if (drawnEdges.has(key) || !cityMap[nbId]) return;
        drawnEdges.add(key);
        const nb = cityMap[nbId];
        const p2 = posOf(nb);
        const hot = (c.isMine && nb.canAttack) || (nb.isMine && c.canAttack);
        const allied = c.isMine && nb.isMine;
        ctx.strokeStyle = hot ? '#facc15' : (allied ? '#4ade80' : 'rgba(214, 211, 209, 0.32)');
        ctx.lineWidth = hot ? 3.0 : (allied ? 2.4 : 1.6);
        ctx.setLineDash(allied ? [] : [7, 5]);
        ctx.beginPath();
        ctx.moveTo(p1.px, p1.py);
        ctx.lineTo(p2.px, p2.py);
        ctx.stroke();
      });
    });
    ctx.setLineDash([]);
    ctx.restore();

    // 2. 绘制 9 座三国重镇城塞节点
    const fortImg = App.Assets && App.Assets.get('city_fortress');
    cities.forEach((c) => {
      const { px, py } = posOf(c);
      const isSel = c.cityId === selectedCityId;
      const isImperial = c.tier === 1;
      const sz = isImperial ? 58 : (c.tier === 2 ? 48 : 42);
      const ownerCol = c.isMine ? '#22c55e' : (c.guildId ? '#ef4444' : '#cbd5e1');

      // 选中或可攻打脉冲光圈
      if (isSel || c.canAttack) {
        ctx.save();
        const pulse = 1 + Math.sin(t * 5) * 0.08;
        ctx.strokeStyle = isSel ? '#fde047' : '#fb923c';
        ctx.lineWidth = isSel ? 2.6 : 1.8;
        ctx.beginPath();
        ctx.arc(px, py, (sz * 0.62) * pulse, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      if (fortImg) {
        ctx.drawImage(fortImg, px - sz / 2, py - sz / 2 - 4, sz, sz);
      } else {
        App.UI.drawPanel(ctx, px - sz / 2, py - sz / 2, sz, sz - 6, { r: 8, bg: '#451a03', border: ownerCol, lineWidth: 2 });
      }

      // 城池名牌与归属联盟旗标
      const tagW = isImperial ? 112 : 98;
      App.UI.drawPanel(ctx, px - tagW / 2, py + sz / 2 - 8, tagW, 32, {
        r: 6,
        bg: isSel ? '#451a03' : 'rgba(18, 10, 6, 0.90)',
        border: isSel ? '#fde047' : ownerCol,
        lineWidth: isSel ? 2 : 1.2,
      });

      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = isImperial ? '#fde047' : '#fffbeb';
      ctx.font = `bold ${isImperial ? 11.5 : 10.5}px "PingFang SC", serif`;
      ctx.fillText(`${c.region}·${c.name}`, px, py + sz / 2 + 4, tagW - 6);

      ctx.fillStyle = ownerCol;
      ctx.font = 'bold 9.2px "PingFang SC", sans-serif';
      const flagTxt = c.shieldSec > 0
        ? `🛡休战 ${Math.ceil(c.shieldSec)}s`
        : `[${c.guildName}]${overview.myGarrisonCity === c.cityId ? '·我驻' : ''}`;
      ctx.fillText(flagTxt, px, py + sz / 2 + 18, tagW - 6);

      if (c.canAttack) {
        App.UI.roundRect(ctx, px + sz / 2 - 14, py - sz / 2 - 8, 36, 15, 5);
        ctx.fillStyle = '#dc2626';
        ctx.fill();
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = '#fef08a';
        ctx.font = 'bold 8.5px "PingFang SC", sans-serif';
        ctx.fillText('⚔可攻', px + sz / 2 + 4, py - sz / 2 + 2);
      }
      ctx.restore();

      App.UI.addHit(px - 52, py - 38, 104, 78, () => {
        selectedCityId = c.cityId;
        rightTab = 'detail';
        loadCityDetail(c.cityId);
      });
    });

    // 左下沙盘图例
    ctx.save();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fde68a';
    ctx.font = '10.2px "PingFang SC", sans-serif';
    ctx.fillText('规则：无城联盟可从5座外围边塞起兵，占城后沿连通驰道向内推进直取【洛阳皇都】！', mx + 12, my + mh - 10, mw - 24);
    ctx.restore();

    // ================= 右侧：城池军情与烽火战报抽屉 (302×406) =================
    const rx = 630, ry = 114, rw = W - rx - 26, rh = 406;
    App.UI.drawPanel(ctx, rx, ry, rw, rh, { r: 12, bg: '#fff7e0', border: '#a16207', lineWidth: 1.6 });

    App.UI.drawButton(ctx, rx + 10, ry + 8, 136, 26, '🏰 城池军情', {
      r: 6, grad: rightTab === 'detail' ? ['#b45309', '#78350f'] : ['#d6be8f', '#c2a673'],
      color: rightTab === 'detail' ? '#fef08a' : '#451a03', border: '#92400e', fontSize: 11.5,
    }, () => { rightTab = 'detail'; });
    App.UI.drawButton(ctx, rx + 154, ry + 8, 138, 26, '📜 九州烽火战报', {
      r: 6, grad: rightTab === 'logs' ? ['#b45309', '#78350f'] : ['#d6be8f', '#c2a673'],
      color: rightTab === 'logs' ? '#fef08a' : '#451a03', border: '#92400e', fontSize: 11.5,
    }, () => { rightTab = 'logs'; });

    if (rightTab === 'logs') {
      const logs = overview.logs || [];
      if (!logs.length) {
        ctx.save();
        ctx.textAlign = 'center';
        ctx.fillStyle = '#92400e';
        ctx.font = '12.5px "PingFang SC", sans-serif';
        ctx.fillText('九州尚无交锋战报，快打响第一战！', rx + rw / 2, ry + 200);
        ctx.restore();
      } else {
        logs.slice(0, 8).forEach((l, i) => {
          const ly = ry + 42 + i * 44;
          App.UI.drawPanel(ctx, rx + 10, ly, rw - 20, 39, {
            r: 6, bg: l.captured ? '#fef08a' : '#f4e6c4', border: l.captured ? '#dc2626' : '#c9a66b', lineWidth: 1,
          });
          ctx.save();
          ctx.textAlign = 'left';
          ctx.fillStyle = l.captured ? '#b91c1c' : '#451a03';
          ctx.font = 'bold 10.5px "PingFang SC", sans-serif';
          ctx.fillText(
            l.captured
              ? `👑【${l.attackerGuild}】${l.attackerName} 攻克【${l.cityName}】！`
              : `[${l.attackerGuild}]${l.attackerName} ${l.win ? '击败' : '消耗'} ${l.defenderName}`,
            rx + 16, ly + 15, rw - 32
          );
          ctx.fillStyle = '#78350f';
          ctx.font = '9.8px "PingFang SC", sans-serif';
          ctx.fillText(`目标：${l.cityName}  ·  城防耐久 -${l.wallDmg}`, rx + 16, ly + 31, rw - 32);
          ctx.restore();
        });
      }
      return;
    }

    const sel = cityMap[selectedCityId] || cities[0];
    if (!sel) return;
    const tierTxt = sel.tier === 1 ? '一等皇都' : (sel.tier === 2 ? '二等州牧重镇' : '三等边塞雄关');

    ctx.save();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#451a03';
    ctx.font = 'bold 16px "PingFang SC", serif';
    ctx.fillText(`${sel.region} · ${sel.name}`, rx + 14, ry + 56);
    ctx.fillStyle = '#b45309';
    ctx.font = 'bold 11px "PingFang SC", sans-serif';
    ctx.fillText(`[${tierTxt}]`, rx + 168, ry + 56);

    ctx.fillStyle = '#78350f';
    ctx.font = '11.5px "PingFang SC", sans-serif';
    ctx.fillText(`占领联盟：${sel.guildName}   太守：${sel.governorName || '虚位以待'}`, rx + 14, ry + 78, rw - 28);
    ctx.restore();

    // 城防耐久条
    const wallRatio = Math.max(0, Math.min(1, (sel.wallHp || 0) / Math.max(1, sel.wallMaxHp || 1)));
    App.UI.drawBar(ctx, rx + 14, ry + 90, rw - 28, 15, wallRatio, sel.isMine ? '#16a34a' : '#dc2626', '#d6c5a3');
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fffbeb';
    ctx.font = 'bold 9.8px "PingFang SC", sans-serif';
    ctx.fillText(`城防耐久 ${sel.wallHp} / ${sel.wallMaxHp}`, rx + rw / 2, ry + 101);
    ctx.restore();

    // 每日税收一览
    App.UI.drawPanel(ctx, rx + 12, ry + 112, rw - 24, 46, { r: 7, bg: '#f4e6c4', border: '#c9a66b', lineWidth: 1 });
    ctx.save();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#9a3412';
    ctx.font = 'bold 10.5px "PingFang SC", sans-serif';
    ctx.fillText('全盟每日城池军饷产出：', rx + 18, ry + 126);
    ctx.fillStyle = '#15803d';
    ctx.font = 'bold 10.2px "PingFang SC", sans-serif';
    ctx.fillText(formatTaxSummary(sel.dailyTax), rx + 18, ry + 146, rw - 36);
    ctx.restore();

    // 驻军队列
    const gars = (cityDetail && cityDetail.cityId === sel.cityId && cityDetail.garrisons) ? cityDetail.garrisons : [];
    ctx.save();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#451a03';
    ctx.font = 'bold 11.5px "PingFang SC", sans-serif';
    ctx.fillText(
      `驻城守军队列（玩家驻军 ${gars.length} 队 · 系统守备 ${sel.npcDefenders || 0} 队）：`,
      rx + 14, ry + 174, rw - 28
    );
    ctx.restore();

    if (!gars.length) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#92400e';
      ctx.font = '11px "PingFang SC", sans-serif';
      ctx.fillText(
        sel.isMine ? '城内尚无盟友驻军，快点击下方派遣驻防！' : `由守将【${(App.Config.GENERALS[sel.npcBossId] || {}).name || '名将'}】率系统守军驻守`,
        rx + rw / 2, ry + 236, rw - 32
      );
      ctx.restore();
    } else {
      gars.slice(0, 5).forEach((g, idx) => {
        const gy = ry + 184 + idx * 30;
        App.UI.drawPanel(ctx, rx + 12, gy, rw - 24, 26, {
          r: 5, bg: g.me ? '#fde68a' : '#faf0d7', border: '#c9a66b', lineWidth: 1,
        });
        ctx.save();
        ctx.textAlign = 'left';
        ctx.fillStyle = '#451a03';
        ctx.font = 'bold 10.5px "PingFang SC", sans-serif';
        ctx.fillText(`${idx + 1}. ${g.nickname} Lv.${g.lordLevel}`, rx + 18, gy + 16, 130);
        ctx.textAlign = 'right';
        ctx.fillStyle = g.fatigue > 0 ? '#dc2626' : '#15803d';
        ctx.fillText(`战${g.power} · 疲${g.fatigue}/${g.maxFatigue}`, rx + rw - 18, gy + 16);
        ctx.restore();
      });
    }

    // 底部操作按钮组
    const btnY = ry + rh - 54;
    if (sel.isMine) {
      const iAmHere = overview.myGarrisonCity === sel.cityId;
      App.UI.drawButton(ctx, rx + 12, btnY, 136, 40, iAmHere ? '更新驻防阵容' : '🛡 派遣主力驻防', {
        r: 9, grad: ['#16a34a', '#15803d'], border: '#bbf7d0', fontSize: 12,
      }, () => App.State.cityWarGarrison(sel.cityId).then((r) => { if (r && r.ok) loadMap(true); }));

      if (iAmHere) {
        App.UI.drawButton(ctx, rx + 156, btnY, 134, 40, '撤回驻军', {
          r: 9, grad: ['#57534e', '#44403c'], border: '#cbd5e1', fontSize: 12,
        }, () => App.State.cityWarRecall().then((r) => { if (r && r.ok) loadMap(true); }));
      } else if ((overview.myRole || 0) >= 1) {
        App.UI.drawButton(ctx, rx + 156, btnY, 134, 40, '👑 自任本城太守', {
          r: 9, grad: ['#d97706', '#92400e'], border: '#fef08a', fontSize: 12,
        }, () => App.State.cityWarGovernor(sel.cityId, null).then((r) => { if (r && r.ok) loadMap(true); }));
      } else {
        App.UI.drawButton(ctx, rx + 156, btnY, 134, 40, '刷新战况', {
          r: 9, grad: ['#0369a1', '#0c4a6e'], border: '#bae6fd', fontSize: 12,
        }, () => loadMap(true));
      }
    } else {
      const atkLabel = !overview.myGuildId
        ? '请先加入联盟'
        : (sel.shieldSec > 0 ? `休战护盾(${Math.ceil(sel.shieldSec)}s)` : (sel.canAttack ? '⚔ 挥师攻打此城' : '需先占领相邻城池'));
      App.UI.drawButton(ctx, rx + 12, btnY, rw - 24, 40, atkLabel, {
        r: 9, grad: ['#dc2626', '#991b1b'], border: '#fef08a', fontSize: 13.5,
        disabled: !sel.canAttack || siegeLeft <= 0,
      }, () => {
        App.Main.startBattle('citywar', sel.cityId, {
          backScene: 'cityWar',
          level: {
            id: 'citywar_' + sel.cityId,
            name: `九州夺城 · ${sel.name}`,
            order: 28,
            chapter: 10,
            biome: sel.tier === 1 ? 'plains' : 'canyon',
            battleKey: 'bg_battle_chibi',
            recommendedLv: 22,
            noDisaster: true,
          },
        });
      });
    }
  }

  App.Scenes = App.Scenes || {};
  App.Scenes.cityWar = { enter, render };
})(typeof globalThis !== 'undefined' ? globalThis : window);
