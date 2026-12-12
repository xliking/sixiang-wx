(function (root) {
  const App = (root.SiXiang = root.SiXiang || {});
  let filterTab = 'items'; // 'items' | 'sets' | 'all' | 'weapon' | 'armor' | 'treasure' | 'mount' | 'beast_eq'
  let showItemCodex = false; // false = 仅展示数量>0的库存道具；true = 浏览全量百宝道具图鉴
  let codexCat = 'all';
  let setFilter = 'all'; // 'all' | 'blue' | 'purple' | 'gold' | 'beast'
  let itemPage = 0;
  let setPage = 0;
  let selectedSetId = 'set_yinlong';
  let page = 0;

  // 王者式背包：点击格子才弹出详情/开启询问弹窗，不再常驻右侧大详情框
  let modalItemId = null;
  let modalEquipUid = null;

  function closeModals() {
    modalItemId = null;
    modalEquipUid = null;
  }

  function enter(params) {
    closeModals();
    if (params && params.tab) {
      filterTab = params.tab;
      page = 0;
      itemPage = 0;
    }
  }

  function drawItemBoxIcon(ctx, itemId, x, y, size, isSel) {
    const cfg = App.Config.ITEMS[itemId];
    if (!cfg) return;
    App.Sprites.drawEquipIcon(ctx, itemId, x, y, size, {
      radius: size <= 48 ? 7 : 10,
      border: isSel ? '#ffffff' : undefined,
      lineWidth: isSel ? 2.2 : 1.6,
    });
  }

  // ================= 道具 / 宝箱点击询问弹窗 =================
  function drawItemModal(ctx, W, H) {
    const itemId = modalItemId;
    const cfg = itemId ? App.Config.ITEMS[itemId] : null;
    if (!cfg) {
      modalItemId = null;
      return;
    }
    const cnt = App.State.getItemCount(itemId);
    // 库存模式下若道具已被用完/卖光，自动收起弹窗
    if (!showItemCodex && cnt <= 0) {
      modalItemId = null;
      return;
    }

    const q = App.Config.QUALITIES[cfg.quality] || App.Config.QUALITIES.blue;
    const isChest = cfg.kind === 'chest';
    const isUsable = cfg.kind === 'usable';

    // 遮罩点击外部关闭
    App.UI.addHit(0, 0, W, H, closeModals);
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.64)';
    ctx.fillRect(0, 0, W, H);
    ctx.restore();

    const mw = 436, mh = cnt > 0 ? 292 : 254;
    const mx = Math.round((W - mw) / 2), my = Math.round((H - mh) / 2);
    // 拦截弹窗内部点击，防止穿透到背景关闭
    App.UI.addHit(mx, my, mw, mh, () => {});

    App.UI.drawPanel(ctx, mx, my, mw, mh, { r: 14, bg: '#f4e6c4', border: '#7c4a21', lineWidth: 2.4 });
    App.UI.drawWoodHeader(ctx, mx + 10, my + 10, mw - 20, 40);

    const headerTitle = isChest ? '开启宝箱确认' : (isUsable ? '使用物资确认' : '军备物资详情');
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 15.5px "PingFang SC", serif';
    ctx.fillText(headerTitle, mx + mw / 2, my + 30);
    ctx.restore();

    App.UI.drawCloseButton(ctx, mx + mw - 44, my + 14, 30, closeModals);

    // 图标与核心信息区
    App.UI.drawPanel(ctx, mx + 18, my + 58, mw - 36, 122, { r: 10, bg: '#ead4a2', border: '#b8894a', lineWidth: 1.2 });
    drawItemBoxIcon(ctx, itemId, mx + 30, my + 70, 66, false);

    ctx.save();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#451a03';
    ctx.font = 'bold 16px "PingFang SC", sans-serif';
    ctx.fillText(cfg.name, mx + 110, my + 86, mw - 140);

    ctx.fillStyle = q.bg || '#78350f';
    ctx.font = 'bold 12px "PingFang SC", sans-serif';
    ctx.fillText(`品质：${q.name}`, mx + 110, my + 108);

    ctx.fillStyle = cnt > 0 ? '#15803d' : '#92400e';
    ctx.fillText(`当前拥有：${cnt} 件`, mx + 206, my + 108);

    ctx.fillStyle = '#b45309';
    ctx.font = 'bold 11.5px "PingFang SC", sans-serif';
    ctx.fillText(`回收单价：${cfg.sellPrice} 铜钱`, mx + 110, my + 128);

    ctx.fillStyle = '#573318';
    ctx.font = '11.5px "PingFang SC", sans-serif';
    App.UI.drawWrappedText(ctx, cfg.desc || '', mx + 30, my + 152, mw - 60, 16, 'left');
    ctx.restore();

    // 底部操作按钮区
    if (cnt > 0) {
      const row1Y = my + 190;
      const row2Y = my + 240;
      const halfW = Math.floor((mw - 46) / 2);

      if (cfg.cat === 'art_mat') {
        App.UI.drawButton(ctx, mx + 18, row1Y, mw - 36, 40, '前往锻器坊 · 炼化镇军法宝', {
          r: 9, grad: ['#dc2626', '#991b1b'], border: '#fef08a', fontSize: 13.5,
        }, () => {
          closeModals();
          App.Main.goScene('forge', { tab: 'artifact' });
        });
      } else if (isChest || isUsable) {
        const batchN = Math.min(10, cnt);
        if (cnt >= 2) {
          const b1 = isChest ? '开启 ×1' : '使用 ×1';
          const bN = isChest ? `连开 ×${batchN}` : `连用 ×${batchN}`;
          App.UI.drawButton(ctx, mx + 18, row1Y, halfW, 40, b1, {
            r: 9, grad: ['#d97706', '#92400e'], border: '#fef08a', fontSize: 13.5,
          }, () => {
            if (isChest) closeModals();
            App.State.useOrOpenItem(itemId, 1);
          });
          App.UI.drawButton(ctx, mx + 28 + halfW, row1Y, halfW, 40, bN, {
            r: 9, grad: ['#ea580c', '#9a3412'], border: '#fef08a', fontSize: 13.5,
          }, () => {
            if (isChest) closeModals();
            App.State.useOrOpenItem(itemId, batchN);
          });
        } else {
          const btnText = isChest ? '立即开启宝箱' : '立即使用';
          App.UI.drawButton(ctx, mx + 18, row1Y, mw - 36, 40, btnText, {
            r: 9, grad: ['#d97706', '#92400e'], border: '#fef08a', fontSize: 14,
          }, () => {
            closeModals();
            App.State.useOrOpenItem(itemId, 1);
          });
        }
      } else {
        App.UI.drawButton(ctx, mx + 18, row1Y, mw - 36, 40, cfg.kind === 'special' ? '招降特权信物（战后自动生效）' : '前往锻器坊使用材料', {
          r: 9, grad: ['#78350f', '#451a03'], border: '#fde047', fontSize: 13,
          disabled: cfg.kind === 'special',
        }, () => {
          closeModals();
          App.Main.goScene('forge');
        });
      }

      if (cnt >= 2) {
        const sellN = Math.min(50, cnt);
        App.UI.drawButton(ctx, mx + 18, row2Y, halfW, 36, `出售 ×1 (+${cfg.sellPrice})`, {
          r: 8, grad: ['#991b1b', '#7f1d1d'], border: '#fca5a5', fontSize: 12,
        }, () => { App.State.sellItem(itemId, 1); });
        App.UI.drawButton(ctx, mx + 28 + halfW, row2Y, halfW, 36, `出售 ×${sellN} (+${cfg.sellPrice * sellN})`, {
          r: 8, grad: ['#7f1d1d', '#450a0a'], border: '#fca5a5', fontSize: 11.5,
        }, () => {
          if (sellN >= cnt) closeModals();
          App.State.sellItem(itemId, sellN);
        });
      } else {
        App.UI.drawButton(ctx, mx + 18, row2Y, halfW, 36, `出售 (+${cfg.sellPrice} 铜钱)`, {
          r: 8, grad: ['#991b1b', '#7f1d1d'], border: '#fca5a5', fontSize: 12,
        }, () => {
          closeModals();
          App.State.sellItem(itemId, 1);
        });
        App.UI.drawButton(ctx, mx + 28 + halfW, row2Y, halfW, 36, '暂不操作', {
          r: 8, bg: '#5c3a1e', border: '#d4a34b', fontSize: 12,
        }, closeModals);
      }
    } else {
      const btnY = my + 194;
      if (cfg.cat === 'art_mat' && Array.isArray(cfg.dropStages) && cfg.dropStages.length) {
        App.UI.drawButton(ctx, mx + 18, btnY, mw - 36, 42, `前往第${cfg.dropChapter || 1}章 (第${cfg.dropStages[0]}~${cfg.dropStages[1]}关) 讨伐获取`, {
          r: 9, grad: ['#b91c1c', '#7f1d1d'], border: '#fef08a', fontSize: 13,
        }, () => {
          const st1 = cfg.dropStages[0];
          if (App.State.isStageUnlocked && !App.State.isStageUnlocked(st1)) {
            App.UI.showToast(`请先推进主线至第 ${st1} 关解锁该章节掉落！`, '#fbbf24');
            return;
          }
          closeModals();
          App.Main.goScene('map', { selectOrder: st1 });
        });
      } else {
        App.UI.drawButton(ctx, mx + 18, btnY, mw - 36, 42, '前往铜钱商城 / 九州征战获取', {
          r: 9, grad: ['#d97706', '#92400e'], border: '#fef08a', fontSize: 13,
        }, () => {
          closeModals();
          App.Main.goScene('shop');
        });
      }
    }
  }

  // ================= 装备点击详情与操作弹窗 =================
  function drawEquipModal(ctx, st, W, H) {
    const selEq = modalEquipUid ? (st.inventory || []).find((e) => e.uid === modalEquipUid) : null;
    if (!selEq) {
      modalEquipUid = null;
      return;
    }
    const tpl = App.Config.EQUIP_TEMPLATES[selEq.tplId];
    if (!tpl) {
      modalEquipUid = null;
      return;
    }

    const q = App.Config.QUALITIES[tpl.quality] || App.Config.QUALITIES.blue;
    const bonus = App.Config.getEquipBonus(selEq);
    const sellPrice = App.Config.getEquipSellPrice(selEq);
    const enhCost = App.State.getCost('enhance', selEq.enhance);
    const wVfxSel = App.Config.resolveWeaponVfx ? App.Config.resolveWeaponVfx(selEq) : null;

    App.UI.addHit(0, 0, W, H, closeModals);
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.64)';
    ctx.fillRect(0, 0, W, H);
    ctx.restore();

    const mw = 464, mh = 312;
    const mx = Math.round((W - mw) / 2), my = Math.round((H - mh) / 2);
    App.UI.addHit(mx, my, mw, mh, () => {});

    App.UI.drawPanel(ctx, mx, my, mw, mh, { r: 14, bg: '#f4e6c4', border: '#7c4a21', lineWidth: 2.4 });
    App.UI.drawWoodHeader(ctx, mx + 10, my + 10, mw - 20, 40);

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 15.5px "PingFang SC", serif';
    ctx.fillText('兵甲详情与整备', mx + mw / 2, my + 30);
    ctx.restore();

    App.UI.drawCloseButton(ctx, mx + mw - 44, my + 14, 30, closeModals);

    App.UI.drawPanel(ctx, mx + 18, my + 58, mw - 36, 144, { r: 10, bg: '#ead4a2', border: '#b8894a', lineWidth: 1.2 });
    App.Sprites.drawEquipIcon(ctx, tpl.id, mx + 30, my + 70, 70, {
      radius: 10, border: q.color, lineWidth: 2.4,
      enhance: selEq.enhance, star: selEq.star, advance: selEq.advance,
    });

    ctx.save();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#451a03';
    ctx.font = 'bold 16px "PingFang SC", sans-serif';
    ctx.fillText(`${tpl.name} +${selEq.enhance || 0}`, mx + 114, my + 84, mw - 144);

    ctx.fillStyle = q.bg || '#78350f';
    ctx.font = 'bold 11.5px "PingFang SC", sans-serif';
    ctx.fillText(`品质：${q.name} · ${selEq.star || 0}★ · ${selEq.advance || 0}阶${tpl.setName ? ` · ${tpl.setName}` : ''}`, mx + 114, my + 105, mw - 144);

    const wearerDesc = selEq.equippedByBeast
      ? `穿戴神兽：${App.Config.getBeastDisplayName ? App.Config.getBeastDisplayName(selEq.equippedByBeast, st.ownedBeasts && st.ownedBeasts[selEq.equippedByBeast]) : (App.Config.BEASTS[selEq.equippedByBeast] || {}).name}`
      : (selEq.equippedBy ? `穿戴名将：${(App.Config.GENERALS[selEq.equippedBy] || {}).name}` : (tpl.isBeastEquip ? '状态：神兽兽装（闲置）' : '状态：仓库闲置'));
    ctx.fillStyle = (selEq.equippedBy || selEq.equippedByBeast) ? '#15803d' : '#78350f';
    ctx.fillText(wearerDesc + (wVfxSel ? `  ·  攻效【${wVfxSel.atkName}】` : ''), mx + 114, my + 125, mw - 144);

    ctx.fillStyle = '#451a03';
    ctx.font = 'bold 12px "PingFang SC", sans-serif';
    ctx.fillText(`属性：武力 +${bonus.atk}   气血 +${bonus.hp}   防御 +${bonus.def}   暴击 +${Math.round(bonus.crit * 100)}%`, mx + 30, my + 156, mw - 60);

    if (tpl.setId && App.Config.EQUIP_SETS && App.Config.EQUIP_SETS[tpl.setId]) {
      const sCfg = App.Config.EQUIP_SETS[tpl.setId];
      ctx.fillStyle = '#9a3412';
      ctx.font = 'bold 11px "PingFang SC", sans-serif';
      const setLine = sCfg.bonuses.map((b) => b.desc).join('  |  ');
      ctx.fillText(`套装【${sCfg.name}】：${setLine}`, mx + 30, my + 178, mw - 60);
    } else {
      const tacParts = [];
      if (bonus.critDmg) tacParts.push(`暴伤+${Math.round(bonus.critDmg * 100)}%`);
      if (bonus.lifesteal) tacParts.push(`吸血+${Math.round(bonus.lifesteal * 100)}%`);
      if (bonus.dmgReduce) tacParts.push(`免伤+${Math.round(bonus.dmgReduce * 100)}%`);
      if (bonus.skillDmgPct) tacParts.push(`技伤+${Math.round(bonus.skillDmgPct * 100)}%`);
      if (bonus.spdPct) tacParts.push(`攻速+${Math.round(bonus.spdPct * 100)}%`);
      if (bonus.initRage) tacParts.push(`怒气+${bonus.initRage}`);
      ctx.fillStyle = '#7e22ce';
      ctx.font = 'bold 11px "PingFang SC", sans-serif';
      ctx.fillText(`★ 散件名器：${tacParts.join(' ') || '高白值混搭圣物'}  ·  回收估值 ${sellPrice} 铜钱`, mx + 30, my + 178, mw - 60);
    }
    ctx.restore();

    const row1Y = my + 212;
    const row2Y = my + 260;
    const halfW = Math.floor((mw - 46) / 2);

    App.UI.drawButton(ctx, mx + 18, row1Y, halfW, 38, `强化 +1 (${enhCost}铜钱)`, {
      r: 9, grad: ['#d97706', '#92400e'], border: '#fef08a', fontSize: 12.5,
    }, () => {
      App.State.enhanceEquip(selEq.uid);
    });
    App.UI.drawButton(ctx, mx + 28 + halfW, row1Y, halfW, 38, '前往锻器坊深造', {
      r: 9, grad: ['#6b381b', '#43200d'], border: '#fde68a', fontSize: 12.5,
    }, () => {
      closeModals();
      App.Main.goScene('forge');
    });

    if (selEq.equippedBy || selEq.equippedByBeast) {
      App.UI.drawButton(ctx, mx + 18, row2Y, mw - 36, 36, '卸下回仓库（卸下后可出售）', {
        r: 8, bg: '#57534e', border: '#d6d3d1', fontSize: 12,
      }, () => {
        App.State.unequipItem(selEq.uid).then((res) => {
          if (res.ok) App.UI.showToast('已卸下回仓库！', '#fde047');
        });
      });
    } else {
      App.UI.drawButton(ctx, mx + 18, row2Y, halfW, 36, tpl.isBeastEquip ? '去给神兽穿戴' : '去给武将穿戴', {
        r: 8, grad: ['#16a34a', '#15803d'], border: '#bbf7d0', fontSize: 12.5,
      }, () => {
        closeModals();
        App.Main.goScene(tpl.isBeastEquip ? 'beast' : 'roster');
      });
      App.UI.drawButton(ctx, mx + 28 + halfW, row2Y, halfW, 36, `出售 (+${sellPrice}铜钱)`, {
        r: 8, grad: ['#dc2626', '#991b1b'], border: '#fef08a', fontSize: 12.5,
      }, () => {
        App.State.sellEquip(selEq.uid).then((res) => {
          if (res.ok) closeModals();
        });
      });
    }
  }

  function render(ctx) {
    const W = App.Platform.LOGICAL_W;
    const H = App.Platform.LOGICAL_H;
    const st = App.State.get();

    ctx.fillStyle = '#d9c08c';
    ctx.fillRect(0, 0, W, H);
    App.Scenes.map.drawTopBar(ctx);

    App.UI.drawPanel(ctx, 14, 58, W - 28, 474, { r: 14, bg: '#f4e6c4', border: '#7c4a21', lineWidth: 2 });

    // 顶部分类栏 + 右上角 ✕ 关闭圆章按钮
    const totalSetsCnt = (App.Config.EQUIP_SET_IDS || []).length || 68;
    const cats = [
      { id: 'items', label: '宝箱道具' },
      { id: 'sets', label: `${totalSetsCnt}套神装` },
      { id: 'all', label: '全部装备' },
      { id: 'weapon', label: '神兵武器' },
      { id: 'armor', label: '战甲头盔' },
      { id: 'treasure', label: '宝玉兵书' },
      { id: 'mount', label: '名驹战马' },
      { id: 'beast_eq', label: '神兽兽装' },
    ];
    cats.forEach((c, idx) => {
      const act = filterTab === c.id;
      App.UI.drawButton(ctx, 22 + idx * 88, 68, 84, 32, c.label, {
        r: 8,
        grad: act ? ['#b45309', '#78350f'] : ['#5c2c16', '#3d1c0d'],
        border: act ? '#fef08a' : '#a16207',
        fontSize: 10.5,
      }, () => {
        filterTab = c.id;
        page = 0;
        itemPage = 0;
        closeModals();
      });
    });

    if (filterTab === 'items') {
      const totalItemKinds = (App.Config.ITEM_IDS || []).length;
      App.UI.drawButton(ctx, W - 224, 68, 154, 32, showItemCodex ? '◀ 返回库存道具' : `百宝图鉴 (${totalItemKinds}种)`, {
        r: 8,
        grad: showItemCodex ? ['#78350f', '#451a03'] : ['#16a34a', '#15803d'],
        border: showItemCodex ? '#fde047' : '#bbf7d0',
        fontSize: 10.5,
      }, () => {
        showItemCodex = !showItemCodex;
        itemPage = 0;
        closeModals();
      });
    } else if (filterTab === 'sets') {
      App.UI.drawButton(ctx, W - 224, 68, 154, 32, '前往铜钱集市搜集', {
        r: 8, grad: ['#d97706', '#92400e'], border: '#fef08a', fontSize: 10.5,
      }, () => App.Main.goScene('shop'));
    } else {
      App.UI.drawButton(ctx, W - 224, 68, 154, 32, '一键出售闲置蓝装', {
        r: 8, grad: ['#dc2626', '#991b1b'], border: '#fef08a', fontSize: 10.5,
      }, () => {
        closeModals();
        App.State.sellAllBlueEquips();
      });
    }

    App.UI.drawCloseButton(ctx, W - 62, 68, 32, () => {
      closeModals();
      App.Main.goScene('map');
    });

    // ================= 分支 A：【宝箱与道具】（王者式全宽背包网格 + 点击弹窗询问） =================
    if (filterTab === 'items') {
      App.UI.drawPanel(ctx, 24, 108, W - 48, 412, { r: 10, bg: '#7c5c3e', border: '#4a2c16', lineWidth: 1.5 });

      let listIds = [];
      if (showItemCodex) {
        const icats = App.Config.ITEM_CATEGORIES || [{ id: 'all', name: '全部' }];
        const stepW = Math.min(82, Math.floor(884 / Math.max(1, icats.length)));
        const btnW = stepW - 6;
        icats.forEach((ic, idx) => {
          const isAct = codexCat === ic.id;
          const shortLbl = ic.id === 'art_mat' ? '法宝灵材' : ic.name.slice(0, 4);
          App.UI.drawButton(ctx, 36 + idx * stepW, 117, btnW, 22, shortLbl, {
            r: 5,
            grad: isAct ? ['#d97706', '#92400e'] : ['#4a2c16', '#321b0e'],
            border: isAct ? '#fef08a' : '#a16207',
            fontSize: 10,
          }, () => { codexCat = ic.id; itemPage = 0; });
        });
        listIds = App.Config.ITEM_IDS.filter((id) => codexCat === 'all' || App.Config.ITEMS[id].cat === codexCat);
      } else {
        listIds = App.Config.ITEM_IDS.filter((id) => App.State.getItemCount(id) > 0);
      }

      const cols = 8;
      const rows = 4;
      const perPage = cols * rows; // 8列 × 4行 = 每页32格全宽紧凑背包
      const maxItemPage = Math.max(0, Math.ceil(listIds.length / perPage) - 1);
      itemPage = Math.min(itemPage, maxItemPage);
      const sliceIds = listIds.slice(itemPage * perPage, (itemPage + 1) * perPage);

      if (sliceIds.length === 0) {
        ctx.save();
        ctx.fillStyle = '#fef3c7';
        ctx.font = 'bold 16px "PingFang SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('当前仓库暂无宝箱与道具', W / 2, 246);
        ctx.fillStyle = '#fde68a';
        ctx.font = '12.5px "PingFang SC", sans-serif';
        ctx.fillText('可通过【攻克关隘】【铜钱商城】【天命抽奖】【福利签到】获取物资，或点右上查看【百宝图鉴】', W / 2, 276);
        ctx.restore();
        App.UI.drawButton(ctx, W / 2 - 208, 304, 196, 40, '前往铜钱商城采购宝箱', {
          r: 9, grad: ['#d97706', '#92400e'], border: '#fef08a', fontSize: 12.5,
        }, () => App.Main.goScene('shop'));
        App.UI.drawButton(ctx, W / 2 + 12, 304, 196, 40, '前往天命轮盘免费抽奖', {
          r: 9, grad: ['#16a34a', '#15803d'], border: '#bbf7d0', fontSize: 12.5,
        }, () => App.Main.goScene('wheel'));
      } else {
        const cardW = 103;
        const colGap = 9;
        const startX = 36;
        const cardH = showItemCodex ? 78 : 83;
        const rowGap = showItemCodex ? 6 : 7;
        const startY = showItemCodex ? 145 : 118;
        const iconSz = showItemCodex ? 42 : 46;

        sliceIds.forEach((itemId, idx) => {
          const cfg = App.Config.ITEMS[itemId];
          const cnt = App.State.getItemCount(itemId);
          const q = App.Config.QUALITIES[cfg.quality] || App.Config.QUALITIES.blue;
          const col = idx % cols;
          const row = Math.floor(idx / cols);
          const ix = startX + col * (cardW + colGap);
          const iy = startY + row * (cardH + rowGap);
          const isSel = modalItemId === itemId;

          App.UI.drawPanel(ctx, ix, iy, cardW, cardH, {
            r: 8,
            bg: isSel ? '#4d2a14' : '#3b2112',
            border: isSel ? '#fef08a' : (cnt > 0 ? q.color : '#6b4226'),
            lineWidth: isSel ? 2.2 : 1.3,
          });

          const iconX = ix + Math.round((cardW - iconSz) / 2);
          const iconY = iy + 5;
          ctx.save();
          if (showItemCodex && cnt <= 0) ctx.globalAlpha = 0.58;
          drawItemBoxIcon(ctx, itemId, iconX, iconY, iconSz, isSel);
          ctx.restore();

          // 右上角库存数量角标
          ctx.save();
          if (cnt > 0) {
            const cntStr = `×${cnt}`;
            ctx.font = 'bold 9px sans-serif';
            const bw = Math.max(22, Math.ceil(ctx.measureText(cntStr).width) + 8);
            const bx = ix + cardW - bw - 3, by = iy + 3;
            App.UI.roundRect(ctx, bx, by, bw, 13, 4);
            ctx.fillStyle = 'rgba(20, 83, 45, 0.92)';
            ctx.fill();
            ctx.strokeStyle = '#4ade80';
            ctx.lineWidth = 0.8;
            ctx.stroke();
            ctx.fillStyle = '#86efac';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(cntStr, bx + bw / 2, by + 7);
          } else if (showItemCodex) {
            const bx = ix + cardW - 29, by = iy + 3;
            App.UI.roundRect(ctx, bx, by, 26, 13, 4);
            ctx.fillStyle = 'rgba(28, 25, 23, 0.82)';
            ctx.fill();
            ctx.fillStyle = '#a8a29e';
            ctx.font = 'bold 8px "PingFang SC", sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('未得', bx + 13, by + 7);
          }

          ctx.textBaseline = 'alphabetic';
          ctx.textAlign = 'center';
          ctx.fillStyle = isSel ? '#ffffff' : '#fef08a';
          ctx.font = 'bold 10.5px "PingFang SC", sans-serif';
          ctx.fillText(cfg.name.slice(0, 8), ix + cardW / 2, iy + iconSz + 18, cardW - 8);

          const subTxt = showItemCodex
            ? `估值 ${cfg.sellPrice}`
            : (cfg.cat === 'art_mat' ? '法宝炼材' : (cfg.kind === 'chest' ? '点击开启' : (cfg.kind === 'usable' ? '点击使用' : (cfg.kind === 'special' ? '招降特权' : '锻造贡品'))));
          ctx.fillStyle = showItemCodex ? '#fde68a' : (cfg.kind === 'chest' || cfg.kind === 'usable' ? '#86efac' : '#fed7aa');
          ctx.font = '9px "PingFang SC", sans-serif';
          ctx.fillText(subTxt, ix + cardW / 2, iy + cardH - 5, cardW - 8);
          ctx.restore();

          App.UI.addHit(ix, iy, cardW, cardH, () => { modalItemId = itemId; });
        });
      }

      if (maxItemPage > 0) {
        App.UI.drawPagination(ctx, 198, 483, 564, 27, itemPage, maxItemPage + 1, (p) => { itemPage = p; });
      }

      App.Scenes.map.drawBottomNav(ctx, 'warehouse');
      if (modalItemId) drawItemModal(ctx, W, H);
      return;
    }

    // ================= 分支 B：传世神装套装图鉴与收集进度 =================
    if (filterTab === 'sets') {
      const allSetIds = App.Config.EQUIP_SET_IDS || [];
      const setIds = allSetIds.filter((sid) => {
        const s = App.Config.EQUIP_SETS[sid];
        if (!s) return false;
        if (setFilter === 'beast') return !!s.isBeastSet;
        if (setFilter === 'blue' || setFilter === 'purple' || setFilter === 'gold') return s.quality === setFilter && !s.isBeastSet;
        return true;
      });
      if (!setIds.includes(selectedSetId)) selectedSetId = setIds[0] || allSetIds[0];
      const ownedTplSet = new Set((st.inventory || []).map((e) => e.tplId));

      App.UI.drawPanel(ctx, 26, 108, 248, 412, { r: 10, bg: '#573b22', border: '#4a2c16', lineWidth: 1.5 });
      const sTabs = [
        { id: 'all', label: '全部' },
        { id: 'blue', label: '蓝套' },
        { id: 'purple', label: '紫套' },
        { id: 'gold', label: '金套' },
        { id: 'beast', label: '兽套' },
      ];
      sTabs.forEach((stItem, si) => {
        const on = setFilter === stItem.id;
        App.UI.drawButton(ctx, 33 + si * 47, 116, 44, 22, stItem.label, {
          r: 6, grad: on ? ['#d97706', '#92400e'] : ['#3b2112', '#261409'], border: on ? '#fef08a' : '#78350f', fontSize: 9.5,
        }, () => { setFilter = stItem.id; setPage = 0; });
      });

      const sPerPage = 7;
      const maxSetPage = Math.max(0, Math.ceil(setIds.length / sPerPage) - 1);
      setPage = Math.min(setPage, maxSetPage);
      const sSlice = setIds.slice(setPage * sPerPage, (setPage + 1) * sPerPage);

      sSlice.forEach((sid, idx) => {
        const sCfg = App.Config.EQUIP_SETS[sid];
        const q = App.Config.QUALITIES[sCfg.quality] || App.Config.QUALITIES.blue;
        const ownedCnt = sCfg.pieceIds.filter((pid) => ownedTplSet.has(pid)).length;
        const isSel = sid === selectedSetId;
        const sy = 146 + idx * 46;

        App.UI.drawButton(ctx, 34, sy, 232, 40, '', {
          r: 8,
          grad: isSel ? ['#b45309', '#78350f'] : ['#3b2112', '#261409'],
          border: isSel ? '#fef08a' : q.color,
        }, () => { selectedSetId = sid; });

        ctx.save();
        ctx.textAlign = 'left';
        ctx.fillStyle = isSel ? '#fef08a' : q.color;
        ctx.font = 'bold 12px "PingFang SC", sans-serif';
        ctx.fillText(`${sCfg.isBeastSet ? '[兽] ' : ''}${sCfg.name}`, 44, sy + 24);
        ctx.textAlign = 'right';
        ctx.fillStyle = ownedCnt > 0 ? '#4ade80' : '#a8a29e';
        ctx.font = 'bold 11px sans-serif';
        ctx.fillText(`${ownedCnt}/${sCfg.pieceIds.length}`, 256, sy + 24);
        ctx.restore();
      });

      App.UI.drawPagination(ctx, 32, 480, 236, 28, setPage, maxSetPage + 1, (p) => { setPage = p; }, { bg: '#3b2112' });

      const curSet = App.Config.EQUIP_SETS[selectedSetId];
      App.UI.drawPanel(ctx, 284, 108, 650, 412, { r: 10, bg: '#361c0d', border: '#d4a34b', lineWidth: 2 });
      if (curSet) {
        const q = App.Config.QUALITIES[curSet.quality];
        const ownedCnt = curSet.pieceIds.filter((pid) => ownedTplSet.has(pid)).length;
        const auraKey = curSet.auraVfx || (curSet.quality === 'blue' ? 'none' : 'golden_emperor');
        const auraMeta = (App.Config.SET_AURA_META && App.Config.SET_AURA_META[auraKey]) || { name: '基础军备', color: q.color };
        if (auraKey !== 'none' && App.Sprites.drawUiSetAura) {
          App.Sprites.drawUiSetAura(ctx, 892, 344, 24, {
            auraVfx: auraKey,
            auraColor: curSet.auraColor || auraMeta.color,
            auraSubColor: auraMeta.subColor || '#fef08a',
            vfxTier: curSet.quality === 'gold' ? 3 : 2,
          });
        }
        ctx.save();
        ctx.textAlign = 'left';
        ctx.fillStyle = q.color;
        ctx.font = 'bold 17px "PingFang SC", serif';
        ctx.fillText(`【${curSet.name}】 (${q.name}${curSet.isBeastSet ? ' · 神兽套装' : ' · 名将六件套'}${auraKey !== 'none' ? ` · 异象:${auraMeta.name}` : ''})`, 302, 144, 456);
        ctx.fillStyle = '#fde68a';
        ctx.font = 'bold 12px "PingFang SC", sans-serif';
        ctx.fillText(`当前已收集：${ownedCnt} / ${curSet.pieceIds.length} 件`, 768, 144);
        ctx.restore();

        curSet.pieceIds.forEach((pid, idx) => {
          const tpl = App.Config.EQUIP_TEMPLATES[pid];
          const hasIt = ownedTplSet.has(pid);
          const wVfx = App.Config.resolveWeaponVfx ? App.Config.resolveWeaponVfx(tpl) : null;
          const px = 302 + idx * 104;
          const py = 162;

          App.UI.drawPanel(ctx, px, py, 94, 132, {
            r: 9, bg: hasIt ? '#4c2612' : '#221108', border: hasIt ? '#4ade80' : q.color, lineWidth: hasIt ? 2.2 : 1.3,
          });
          ctx.save();
          if (!hasIt) ctx.globalAlpha = 0.72;
          App.Sprites.drawEquipIcon(ctx, pid, px + 11, py + 8, 72, { radius: 8, border: q.color, lineWidth: 1.8 });
          ctx.globalAlpha = 1;
          ctx.textAlign = 'center';
          ctx.fillStyle = '#fef08a';
          ctx.font = 'bold 10.5px "PingFang SC", sans-serif';
          ctx.fillText(tpl.name.slice(0, 6), px + 47, py + 97);
          ctx.fillStyle = hasIt ? '#4ade80' : (wVfx ? '#f5d0fe' : '#a8a29e');
          ctx.font = '10px "PingFang SC", sans-serif';
          ctx.fillText(hasIt ? '✓ 已拥有' : (wVfx ? `⚔${wVfx.atkName}` : `攻+${tpl.atk}`), px + 47, py + 116);
          ctx.restore();
        });

        App.UI.drawPanel(ctx, 302, 308, 614, 134, { r: 9, bg: 'rgba(18, 9, 4, 0.72)', border: '#a16207', lineWidth: 1.4 });
        ctx.save();
        ctx.textAlign = 'left';
        ctx.fillStyle = '#fde047';
        ctx.font = 'bold 13px "PingFang SC", sans-serif';
        ctx.fillText('★ 同一武将/神兽穿戴同套装部件，自动激活【套装共鸣加成】：', 318, 332);
        curSet.bonuses.forEach((b, bi) => {
          const active = ownedCnt >= b.count;
          ctx.fillStyle = active ? '#4ade80' : '#e2e8f0';
          ctx.font = 'bold 12.5px "PingFang SC", sans-serif';
          ctx.fillText(`${active ? '●' : '○'} ${b.desc}  ${active ? '(已集齐部件数)' : ''}`, 324, 360 + bi * 26);
        });
        ctx.restore();
      }

      App.Scenes.map.drawBottomNav(ctx, 'warehouse');
      return;
    }

    // ================= 分支 C：装备与神兽兽装（王者式全宽 8×4 背包 + 点击弹窗整备） =================
    const filtered = (st.inventory || []).filter((eq) => {
      const tpl = App.Config.EQUIP_TEMPLATES[eq.tplId];
      if (!tpl) return false;
      if (filterTab === 'beast_eq') return !!tpl.isBeastEquip;
      if (filterTab === 'weapon') return tpl.slot === 'weapon';
      if (filterTab === 'armor') return tpl.slot === 'armor' || tpl.slot === 'helm';
      if (filterTab === 'treasure') return tpl.slot === 'jade' || tpl.slot === 'book';
      if (filterTab === 'mount') return tpl.slot === 'mount';
      return true;
    });

    App.UI.drawPanel(ctx, 24, 108, W - 48, 412, { r: 10, bg: '#7c5c3e', border: '#4a2c16', lineWidth: 1.5 });
    const cols = 8;
    const rows = 4;
    const perPage = cols * rows; // 8列 × 4行 = 每页32件全宽背包
    const maxPage = Math.max(0, Math.ceil(filtered.length / perPage) - 1);
    page = Math.min(page, maxPage);
    const items = filtered.slice(page * perPage, (page + 1) * perPage);

    if (!items.length) {
      ctx.save();
      ctx.fillStyle = '#fef3c7';
      ctx.font = 'bold 15px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('该分类暂无装备 — 开启宝箱、扫荡关卡或查看神装图鉴即可获取！', W / 2, 294);
      ctx.restore();
    } else {
      const cardW = 103;
      const colGap = 9;
      const startX = 36;
      const cardH = 83;
      const rowGap = 7;
      const startY = 118;
      const iconSz = 46;

      items.forEach((eq, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const ix = startX + col * (cardW + colGap);
        const iy = startY + row * (cardH + rowGap);
        const tpl = App.Config.EQUIP_TEMPLATES[eq.tplId];
        const q = App.Config.QUALITIES[tpl.quality] || App.Config.QUALITIES.blue;
        const isSel = eq.uid === modalEquipUid;

        App.UI.drawPanel(ctx, ix, iy, cardW, cardH, {
          r: 8,
          bg: isSel ? '#4d2a14' : '#3b2112',
          border: isSel ? '#fef08a' : q.color,
          lineWidth: isSel ? 2.2 : 1.3,
        });

        const iconX = ix + Math.round((cardW - iconSz) / 2);
        const iconY = iy + 5;
        App.Sprites.drawEquipIcon(ctx, tpl.id, iconX, iconY, iconSz, {
          radius: 7, border: isSel ? '#ffffff' : q.color, lineWidth: 1.6,
          enhance: eq.enhance, star: eq.star, advance: eq.advance,
        });

        ctx.save();
        // 左上角穿戴者标签
        if (eq.equippedBy || eq.equippedByBeast) {
          ctx.fillStyle = eq.equippedByBeast ? 'rgba(2, 132, 199, 0.92)' : 'rgba(21, 128, 61, 0.92)';
          App.UI.roundRect(ctx, ix + 3, iy + 3, 34, 13, 4);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 8px "PingFang SC", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const wearer = eq.equippedByBeast
            ? (App.Config.getBeastDisplayName ? App.Config.getBeastDisplayName(eq.equippedByBeast, st.ownedBeasts && st.ownedBeasts[eq.equippedByBeast], true) : (App.Config.BEASTS[eq.equippedByBeast] ? App.Config.BEASTS[eq.equippedByBeast].shortName : '神兽'))
            : (App.Config.GENERALS[eq.equippedBy] ? App.Config.GENERALS[eq.equippedBy].name.slice(0, 2) : '穿戴');
          ctx.fillText(wearer.slice(0, 3), ix + 20, iy + 10);
        }

        // 右上角强化等级角标
        const enhStr = `+${eq.enhance || 0}`;
        ctx.font = 'bold 8.5px sans-serif';
        const bw = Math.max(22, Math.ceil(ctx.measureText(enhStr).width) + 7);
        App.UI.roundRect(ctx, ix + cardW - bw - 3, iy + 3, bw, 13, 4);
        ctx.fillStyle = 'rgba(28, 16, 8, 0.88)';
        ctx.fill();
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 0.8;
        ctx.stroke();
        ctx.fillStyle = '#fde047';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(enhStr, ix + cardW - bw / 2 - 3, iy + 10);

        ctx.textBaseline = 'alphabetic';
        ctx.textAlign = 'center';
        ctx.fillStyle = isSel ? '#ffffff' : '#fef08a';
        ctx.font = 'bold 10.5px "PingFang SC", sans-serif';
        ctx.fillText(tpl.name.slice(0, 8), ix + cardW / 2, iy + iconSz + 18, cardW - 8);

        ctx.fillStyle = (eq.star || eq.advance) ? '#fbbf24' : '#d6c4a8';
        ctx.font = '9px "PingFang SC", sans-serif';
        ctx.fillText(`${eq.star || 0}★ · ${eq.advance || 0}阶`, ix + cardW / 2, iy + cardH - 5, cardW - 8);
        ctx.restore();

        App.UI.addHit(ix, iy, cardW, cardH, () => { modalEquipUid = eq.uid; });
      });
    }

    if (maxPage > 0) {
      App.UI.drawPagination(ctx, 198, 483, 564, 27, page, maxPage + 1, (p) => { page = p; });
    }

    App.Scenes.map.drawBottomNav(ctx, 'warehouse');
    if (modalEquipUid) drawEquipModal(ctx, st, W, H);
  }

  function focusTab(tabId) {
    filterTab = tabId || 'all';
    page = 0;
    itemPage = 0;
    closeModals();
    if (App.Main && App.Main.markDirty) App.Main.markDirty();
  }

  App.Scenes = App.Scenes || {};
  App.Scenes.warehouse = { enter, render, focusTab };
})(typeof globalThis !== 'undefined' ? globalThis : window);
