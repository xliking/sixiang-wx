(function (root) {
  const App = (root.SiXiang = root.SiXiang || {});
  let filterTab = 'items'; // 'items' | 'sets' | 'all' | 'weapon' | 'armor' | 'treasure' | 'mount' | 'beast_eq'
  let showItemCodex = false; // false = 仅展示数量>0的库存道具；true = 浏览全量百宝道具图鉴
  let codexCat = 'all';
  let setFilter = 'all'; // 'all' | 'blue' | 'purple' | 'gold' | 'beast'
  let selectedSetId = 'set_yinlong';
  let scrollY = 0;
  let maxScrollY = 0;
  let setScrollY = 0;
  let maxSetScrollY = 0;

  // 王者式背包：点击格子才弹出详情/开启询问弹窗，不再常驻右侧大详情框
  let modalItemId = null;
  let modalEquipUid = null;

  function closeModals() {
    modalItemId = null;
    modalEquipUid = null;
  }

  function enter(params) {
    closeModals();
    scrollY = 0;
    setScrollY = 0;
    if (params && params.tab) {
      filterTab = params.tab;
    }
  }

  function onDrag(dx, dy) {
    if (modalItemId || modalEquipUid) return;
    if (filterTab === 'sets') {
      if (maxSetScrollY > 0) {
        setScrollY = Math.max(0, Math.min(maxSetScrollY, setScrollY - dy));
      }
      return;
    }
    if (maxScrollY > 0) {
      scrollY = Math.max(0, Math.min(maxScrollY, scrollY - dy));
    }
  }

  function drawScrollbar(ctx, x, y, h, curScroll, maxScroll) {
    if (maxScroll <= 0) return;
    const totalH = h + maxScroll;
    const thumbH = Math.max(32, Math.round((h / totalH) * h));
    const thumbY = y + Math.round((curScroll / maxScroll) * (h - thumbH));
    ctx.save();
    App.UI.roundRect(ctx, x, y, 5, h, 2.5);
    ctx.fillStyle = 'rgba(28, 14, 6, 0.38)';
    ctx.fill();
    App.UI.roundRect(ctx, x, thumbY, 5, thumbH, 2.5);
    ctx.fillStyle = 'rgba(250, 204, 21, 0.78)';
    ctx.fill();
    ctx.restore();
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
    App.Platform.fillScreen(ctx);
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
    App.Platform.fillScreen(ctx);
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
    ctx.fillText(selEq.enhance > 0 ? `${tpl.name} +${selEq.enhance}` : tpl.name, mx + 114, my + 84, mw - 144);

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
      ctx.fillStyle = '#b45309';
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
    const safe = App.Platform.getSafeBounds ? App.Platform.getSafeBounds() : { panelLeft: 14, panelRight: W - 14, panelW: W - 28, centerX: W / 2 };
    const PX = safe.panelLeft, PR = safe.panelRight, PW = safe.panelW;
    const st = App.State.get();

    ctx.fillStyle = '#d9c08c';
    App.Platform.fillScreen(ctx);
    App.Scenes.map.drawTopBar(ctx);

    // ================= 左侧竖排筛选栏（王者荣耀背包式侧边分类 + 底部快捷功能） =================
    const sideX = PX;
    const sideW = 138;
    const panelY = 58;
    const panelH = 474;
    App.UI.drawPanel(ctx, sideX, panelY, sideW, panelH, { r: 12, bg: '#3b1e0e', border: '#a16207', lineWidth: 1.8 });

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
      const by = panelY + 10 + idx * 45;
      App.UI.drawButton(ctx, sideX + 8, by, sideW - 16, 38, c.label, {
        r: 8,
        grad: act ? ['#d97706', '#92400e'] : ['#2a1409', '#1f0e06'],
        border: act ? '#fef08a' : 'rgba(180, 120, 45, 0.38)',
        color: act ? '#fffbeb' : '#e7d5b8',
        fontSize: 13.5,
      }, () => {
        if (filterTab !== c.id) {
          filterTab = c.id;
          scrollY = 0;
          setScrollY = 0;
          closeModals();
        }
      });
      if (act) {
        ctx.save();
        ctx.fillStyle = '#fef08a';
        App.UI.roundRect(ctx, sideX + 11, by + 9, 3.5, 20, 2);
        ctx.fill();
        ctx.restore();
      }
    });

    // 左侧底部快捷操作按钮
    const footBtnY = panelY + panelH - 46;
    if (filterTab === 'items') {
      const totalItemKinds = (App.Config.ITEM_IDS || []).length;
      App.UI.drawButton(ctx, sideX + 8, footBtnY, sideW - 16, 36, showItemCodex ? '返回库存' : `百宝图鉴(${totalItemKinds})`, {
        r: 8,
        grad: showItemCodex ? ['#78350f', '#451a03'] : ['#15803d', '#166534'],
        border: showItemCodex ? '#fde047' : '#86efac',
        fontSize: 12,
      }, () => {
        showItemCodex = !showItemCodex;
        scrollY = 0;
        closeModals();
      });
    } else if (filterTab === 'sets') {
      App.UI.drawButton(ctx, sideX + 8, footBtnY, sideW - 16, 36, '铜钱集市搜集', {
        r: 8, grad: ['#d97706', '#92400e'], border: '#fef08a', fontSize: 12,
      }, () => App.Main.goScene('shop'));
    } else {
      App.UI.drawButton(ctx, sideX + 8, footBtnY, sideW - 16, 36, '一键卖闲置蓝装', {
        r: 8, grad: ['#dc2626', '#991b1b'], border: '#fef08a', fontSize: 11.5,
      }, () => {
        closeModals();
        App.State.sellAllBlueEquips();
      });
    }

    // ================= 右侧主展示区（全高自适应宽屏 + 上下丝滑滚动，告别分页！） =================
    const mainX = sideX + sideW + 8;
    const mainW = PR - mainX;
    const mainCX = mainX + mainW / 2;
    App.UI.drawPanel(ctx, mainX, panelY, mainW, panelH, { r: 12, bg: '#f4e6c4', border: '#7c4a21', lineWidth: 2 });

    // ================= 分支 A：【宝箱与道具】（右侧上下滚动卡片网格） =================
    if (filterTab === 'items') {
      const innerX = mainX + 8, innerY = panelY + 8, innerW = mainW - 16, innerH = panelH - 16;
      App.UI.drawPanel(ctx, innerX, innerY, innerW, innerH, { r: 10, bg: '#7c5c3e', border: '#4a2c16', lineWidth: 1.5 });

      let listIds = [];
      let clipTop = innerY + 8;
      if (showItemCodex) {
        const icats = App.Config.ITEM_CATEGORIES || [{ id: 'all', name: '全部' }];
        const stepW = Math.min(86, Math.floor((innerW - 20) / Math.max(1, icats.length)));
        const btnW = stepW - 5;
        icats.forEach((ic, idx) => {
          const isAct = codexCat === ic.id;
          const shortLbl = ic.id === 'art_mat' ? '法宝灵材' : ic.name.slice(0, 4);
          App.UI.drawButton(ctx, innerX + 10 + idx * stepW, innerY + 8, btnW, 24, shortLbl, {
            r: 6,
            grad: isAct ? ['#d97706', '#92400e'] : ['#4a2c16', '#321b0e'],
            border: isAct ? '#fef08a' : '#a16207',
            fontSize: 10,
          }, () => { codexCat = ic.id; scrollY = 0; });
        });
        clipTop = innerY + 38;
        listIds = App.Config.ITEM_IDS.filter((id) => codexCat === 'all' || App.Config.ITEMS[id].cat === codexCat);
      } else {
        listIds = App.Config.ITEM_IDS.filter((id) => App.State.getItemCount(id) > 0);
      }

      const clipH = innerY + innerH - clipTop - 8;
      const gridW = innerW - 28;
      const colGap = 11;
      const cols = Math.max(4, Math.min(5, Math.floor((gridW + colGap) / (142 + colGap))));
      const cardW = Math.floor((gridW - colGap * (cols - 1)) / cols);
      const startX = innerX + 10;
      const cardH = 124;
      const rowGap = 11;
      const iconSz = 70;
      const totalRows = Math.ceil(listIds.length / cols);
      const contentH = totalRows > 0 ? (totalRows * cardH + (totalRows - 1) * rowGap + 6) : 0;
      maxScrollY = Math.max(0, contentH - clipH);
      scrollY = Math.max(0, Math.min(maxScrollY, scrollY));

      if (listIds.length === 0) {
        ctx.save();
        ctx.fillStyle = '#fef3c7';
        ctx.font = 'bold 16px "PingFang SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('当前仓库暂无宝箱与道具', mainCX, 246);
        ctx.fillStyle = '#fde68a';
        ctx.font = '12.5px "PingFang SC", sans-serif';
        ctx.fillText('可通过【攻克关隘】【铜钱商城】【天命抽奖】【福利签到】获取物资，或点左下查看【百宝图鉴】', mainCX, 276);
        ctx.restore();
        App.UI.drawButton(ctx, mainCX - 208, 304, 196, 40, '前往铜钱商城采购宝箱', {
          r: 9, grad: ['#d97706', '#92400e'], border: '#fef08a', fontSize: 12.5,
        }, () => App.Main.goScene('shop'));
        App.UI.drawButton(ctx, mainCX + 12, 304, 196, 40, '前往天命轮盘免费抽奖', {
          r: 9, grad: ['#16a34a', '#15803d'], border: '#bbf7d0', fontSize: 12.5,
        }, () => App.Main.goScene('wheel'));
      } else {
        ctx.save();
        ctx.beginPath();
        ctx.rect(innerX + 4, clipTop, innerW - 8, clipH);
        ctx.clip();

        listIds.forEach((itemId, idx) => {
          const col = idx % cols;
          const row = Math.floor(idx / cols);
          const ix = startX + col * (cardW + colGap);
          const iy = clipTop + 2 + row * (cardH + rowGap) - scrollY;
          if (iy + cardH < clipTop || iy > clipTop + clipH) return;

          const cfg = App.Config.ITEMS[itemId];
          const cnt = App.State.getItemCount(itemId);
          const q = App.Config.QUALITIES[cfg.quality] || App.Config.QUALITIES.blue;
          const isSel = modalItemId === itemId;

          App.UI.drawPanel(ctx, ix, iy, cardW, cardH, {
            r: 10,
            bg: isSel ? '#4d2a14' : '#3b2112',
            border: isSel ? '#fef08a' : (cnt > 0 ? q.color : '#6b4226'),
            lineWidth: isSel ? 2.4 : 1.5,
          });

          const iconX = ix + Math.round((cardW - iconSz) / 2);
          const iconY = iy + 8;
          ctx.save();
          if (showItemCodex && cnt <= 0) ctx.globalAlpha = 0.58;
          drawItemBoxIcon(ctx, itemId, iconX, iconY, iconSz, isSel);
          ctx.restore();

          ctx.save();
          if (cnt > 0) {
            const cntStr = `×${cnt}`;
            ctx.font = 'bold 11px sans-serif';
            const bw = Math.max(28, Math.ceil(ctx.measureText(cntStr).width) + 10);
            const bx = ix + cardW - bw - 4, by = iy + 4;
            App.UI.roundRect(ctx, bx, by, bw, 18, 5);
            ctx.fillStyle = 'rgba(20, 83, 45, 0.94)';
            ctx.fill();
            ctx.strokeStyle = '#4ade80';
            ctx.lineWidth = 1;
            ctx.stroke();
            ctx.fillStyle = '#86efac';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(cntStr, bx + bw / 2, by + 9.5);
          } else if (showItemCodex) {
            const bx = ix + cardW - 36, by = iy + 4;
            App.UI.roundRect(ctx, bx, by, 32, 18, 5);
            ctx.fillStyle = 'rgba(28, 25, 23, 0.86)';
            ctx.fill();
            ctx.fillStyle = '#a8a29e';
            ctx.font = 'bold 10px "PingFang SC", sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('未得', bx + 16, by + 9.5);
          }

          ctx.textBaseline = 'alphabetic';
          ctx.textAlign = 'center';
          ctx.fillStyle = isSel ? '#ffffff' : '#fef08a';
          ctx.font = 'bold 13px "PingFang SC", sans-serif';
          ctx.fillText(cfg.name.slice(0, 8), ix + cardW / 2, iy + iconSz + 26, cardW - 10);

          const subTxt = showItemCodex
            ? `估值 ${cfg.sellPrice}`
            : (cfg.cat === 'art_mat' ? '法宝炼材' : (cfg.kind === 'chest' ? '点击开启' : (cfg.kind === 'usable' ? '点击使用' : (cfg.kind === 'special' ? '招降特权' : '锻造贡品'))));
          ctx.fillStyle = showItemCodex ? '#fde68a' : (cfg.kind === 'chest' || cfg.kind === 'usable' ? '#86efac' : '#fed7aa');
          ctx.font = 'bold 11px "PingFang SC", sans-serif';
          ctx.fillText(subTxt, ix + cardW / 2, iy + cardH - 8, cardW - 10);
          ctx.restore();

          const hitY1 = Math.max(clipTop, iy);
          const hitY2 = Math.min(clipTop + clipH, iy + cardH);
          if (hitY2 > hitY1) {
            App.UI.addHit(ix, hitY1, cardW, hitY2 - hitY1, () => { modalItemId = itemId; });
          }
        });
        ctx.restore();

        drawScrollbar(ctx, innerX + innerW - 9, clipTop, clipH, scrollY, maxScrollY);
      }

      if (modalItemId) drawItemModal(ctx, W, H);
      return;
    }

    // ================= 分支 B：传世神装套装图鉴与收集进度（左侧套装可上下滚动，无分页） =================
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

      const leftListX = mainX + 8;
      const leftListW = 240;
      const listPanelY = panelY + 8;
      const listPanelH = panelH - 16;
      App.UI.drawPanel(ctx, leftListX, listPanelY, leftListW, listPanelH, { r: 10, bg: '#573b22', border: '#4a2c16', lineWidth: 1.5 });
      const sTabs = [
        { id: 'all', label: '全部' },
        { id: 'blue', label: '蓝套' },
        { id: 'purple', label: '紫套' },
        { id: 'gold', label: '金套' },
        { id: 'beast', label: '兽套' },
      ];
      sTabs.forEach((stItem, si) => {
        const on = setFilter === stItem.id;
        App.UI.drawButton(ctx, leftListX + 6 + si * 46, listPanelY + 8, 43, 22, stItem.label, {
          r: 6, grad: on ? ['#d97706', '#92400e'] : ['#3b2112', '#261409'], border: on ? '#fef08a' : '#78350f', fontSize: 9.5,
        }, () => { setFilter = stItem.id; setScrollY = 0; });
      });

      const sClipTop = listPanelY + 36;
      const sClipH = listPanelH - 44;
      const sRowH = 44;
      const sContentH = setIds.length * sRowH;
      maxSetScrollY = Math.max(0, sContentH - sClipH);
      setScrollY = Math.max(0, Math.min(maxSetScrollY, setScrollY));

      ctx.save();
      ctx.beginPath();
      ctx.rect(leftListX + 4, sClipTop, leftListW - 8, sClipH);
      ctx.clip();
      setIds.forEach((sid, idx) => {
        const sy = sClipTop + idx * sRowH - setScrollY;
        if (sy + 40 < sClipTop || sy > sClipTop + sClipH) return;
        const sCfg = App.Config.EQUIP_SETS[sid];
        const q = App.Config.QUALITIES[sCfg.quality] || App.Config.QUALITIES.blue;
        const ownedCnt = sCfg.pieceIds.filter((pid) => ownedTplSet.has(pid)).length;
        const isSel = sid === selectedSetId;

        App.UI.drawPanel(ctx, leftListX + 6, sy, leftListW - 18, 38, {
          r: 8,
          bg: isSel ? '#9a4310' : '#321a0d',
          border: isSel ? '#fef08a' : q.color,
          lineWidth: isSel ? 2 : 1.2,
        });
        ctx.save();
        ctx.textAlign = 'left';
        ctx.fillStyle = isSel ? '#fef08a' : q.color;
        ctx.font = 'bold 12px "PingFang SC", sans-serif';
        ctx.fillText(`${sCfg.isBeastSet ? '[兽] ' : ''}${sCfg.name}`, leftListX + 16, sy + 23, leftListW - 66);
        ctx.textAlign = 'right';
        ctx.fillStyle = ownedCnt > 0 ? '#4ade80' : '#a8a29e';
        ctx.font = 'bold 11px sans-serif';
        ctx.fillText(`${ownedCnt}/${sCfg.pieceIds.length}`, leftListX + leftListW - 18, sy + 23);
        ctx.restore();

        const hitY1 = Math.max(sClipTop, sy);
        const hitY2 = Math.min(sClipTop + sClipH, sy + 38);
        if (hitY2 > hitY1) {
          App.UI.addHit(leftListX + 6, hitY1, leftListW - 18, hitY2 - hitY1, () => { selectedSetId = sid; });
        }
      });
      ctx.restore();
      drawScrollbar(ctx, leftListX + leftListW - 8, sClipTop, sClipH, setScrollY, maxSetScrollY);

      const curSet = App.Config.EQUIP_SETS[selectedSetId];
      const setDetailX = leftListX + leftListW + 8;
      const setDetailW = mainX + mainW - 8 - setDetailX;
      App.UI.drawPanel(ctx, setDetailX, listPanelY, setDetailW, listPanelH, { r: 10, bg: '#361c0d', border: '#d4a34b', lineWidth: 2 });
      if (curSet) {
        const q = App.Config.QUALITIES[curSet.quality];
        const ownedCnt = curSet.pieceIds.filter((pid) => ownedTplSet.has(pid)).length;
        const auraKey = curSet.auraVfx || (curSet.quality === 'blue' ? 'none' : 'golden_emperor');
        const auraMeta = (App.Config.SET_AURA_META && App.Config.SET_AURA_META[auraKey]) || { name: '基础军备', color: q.color };
        if (auraKey !== 'none' && App.Sprites.drawUiSetAura) {
          App.Sprites.drawUiSetAura(ctx, setDetailX + setDetailW - 42, 344, 24, {
            auraVfx: auraKey,
            auraColor: curSet.auraColor || auraMeta.color,
            auraSubColor: auraMeta.subColor || '#fef08a',
            vfxTier: curSet.quality === 'gold' ? 3 : 2,
          });
        }
        ctx.save();
        ctx.textAlign = 'left';
        ctx.fillStyle = q.color;
        ctx.font = 'bold 16.5px "PingFang SC", serif';
        ctx.fillText(`【${curSet.name}】 (${q.name}${curSet.isBeastSet ? ' · 神兽套装' : ' · 名将六件套'}${auraKey !== 'none' ? ` · 异象:${auraMeta.name}` : ''})`, setDetailX + 16, 102, setDetailW - 166);
        ctx.textAlign = 'right';
        ctx.fillStyle = '#fde68a';
        ctx.font = 'bold 12px "PingFang SC", sans-serif';
        ctx.fillText(`已收集：${ownedCnt}/${curSet.pieceIds.length}`, setDetailX + setDetailW - 16, 102);
        ctx.restore();

        const pieceCnt = Math.max(1, curSet.pieceIds.length);
        const pieceGap = 8;
        const pieceAvailW = setDetailW - 32;
        const pieceW = Math.min(114, Math.floor((pieceAvailW - pieceGap * (pieceCnt - 1)) / pieceCnt));
        const pieceStartX = setDetailX + 16 + Math.round((pieceAvailW - (pieceW * pieceCnt + pieceGap * (pieceCnt - 1))) / 2);
        const pieceIconSz = Math.min(72, pieceW - 18);
        curSet.pieceIds.forEach((pid, idx) => {
          const tpl = App.Config.EQUIP_TEMPLATES[pid];
          const hasIt = ownedTplSet.has(pid);
          const wVfx = App.Config.resolveWeaponVfx ? App.Config.resolveWeaponVfx(tpl) : null;
          const px = pieceStartX + idx * (pieceW + pieceGap);
          const py = 122;

          App.UI.drawPanel(ctx, px, py, pieceW, 134, {
            r: 9, bg: hasIt ? '#4c2612' : '#221108', border: hasIt ? '#4ade80' : q.color, lineWidth: hasIt ? 2.2 : 1.3,
          });
          ctx.save();
          if (!hasIt) ctx.globalAlpha = 0.72;
          App.Sprites.drawEquipIcon(ctx, pid, px + Math.round((pieceW - pieceIconSz) / 2), py + 10, pieceIconSz, { radius: 8, border: q.color, lineWidth: 1.8 });
          ctx.globalAlpha = 1;
          ctx.textAlign = 'center';
          ctx.fillStyle = '#fef08a';
          ctx.font = 'bold 10.5px "PingFang SC", sans-serif';
          ctx.fillText(tpl.name.slice(0, 6), px + pieceW / 2, py + 99, pieceW - 8);
          ctx.fillStyle = hasIt ? '#4ade80' : (wVfx ? '#fde68a' : '#a8a29e');
          ctx.font = '10px "PingFang SC", sans-serif';
          ctx.fillText(hasIt ? '✓ 已拥有' : (wVfx ? `⚔${wVfx.atkName}` : `攻+${tpl.atk}`), px + pieceW / 2, py + 118, pieceW - 8);
          ctx.restore();
        });

        App.UI.drawPanel(ctx, setDetailX + 16, 276, setDetailW - 32, 232, { r: 9, bg: 'rgba(18, 9, 4, 0.72)', border: '#a16207', lineWidth: 1.4 });
        ctx.save();
        ctx.textAlign = 'left';
        ctx.fillStyle = '#fde047';
        ctx.font = 'bold 13px "PingFang SC", sans-serif';
        ctx.fillText('★ 同一武将/神兽穿戴同套装部件，自动激活【套装共鸣加成】：', setDetailX + 32, 304, setDetailW - 64);
        curSet.bonuses.forEach((b, bi) => {
          const active = ownedCnt >= b.count;
          ctx.fillStyle = active ? '#4ade80' : '#e2e8f0';
          ctx.font = 'bold 12.5px "PingFang SC", sans-serif';
          ctx.fillText(`${active ? '●' : '○'} ${b.desc}  ${active ? '(已集齐部件数)' : ''}`, setDetailX + 38, 336 + bi * 30, setDetailW - 76);
        });
        ctx.restore();
      }
      return;
    }

    // ================= 分支 C：装备与神兽兽装（右侧全高上下滚动卡片网格，告别分页！） =================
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

    const eqInnerX = mainX + 8, eqInnerY = panelY + 8, eqInnerW = mainW - 16, eqInnerH = panelH - 16;
    App.UI.drawPanel(ctx, eqInnerX, eqInnerY, eqInnerW, eqInnerH, { r: 10, bg: '#7c5c3e', border: '#4a2c16', lineWidth: 1.5 });
    const eqClipTop = eqInnerY + 8;
    const eqClipH = eqInnerH - 16;
    const eqGridW = eqInnerW - 28;
    const eqColGap = 11;
    const cols = Math.max(4, Math.min(5, Math.floor((eqGridW + eqColGap) / (142 + eqColGap))));
    const cardW = Math.floor((eqGridW - eqColGap * (cols - 1)) / cols);
    const startX = eqInnerX + 10;
    const cardH = 124;
    const rowGap = 11;
    const iconSz = 70;
    const totalRows = Math.ceil(filtered.length / cols);
    const contentH = totalRows > 0 ? (totalRows * cardH + (totalRows - 1) * rowGap + 6) : 0;
    maxScrollY = Math.max(0, contentH - eqClipH);
    scrollY = Math.max(0, Math.min(maxScrollY, scrollY));

    if (!filtered.length) {
      ctx.save();
      ctx.fillStyle = '#fef3c7';
      ctx.font = 'bold 15px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('该分类暂无装备 — 开启宝箱、扫荡关卡或查看神装图鉴即可获取！', mainCX, 294);
      ctx.restore();
    } else {
      ctx.save();
      ctx.beginPath();
      ctx.rect(eqInnerX + 4, eqClipTop, eqInnerW - 8, eqClipH);
      ctx.clip();

      filtered.forEach((eq, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const ix = startX + col * (cardW + eqColGap);
        const iy = eqClipTop + 2 + row * (cardH + rowGap) - scrollY;
        if (iy + cardH < eqClipTop || iy > eqClipTop + eqClipH) return;

        const tpl = App.Config.EQUIP_TEMPLATES[eq.tplId];
        const q = App.Config.QUALITIES[tpl.quality] || App.Config.QUALITIES.blue;
        const isSel = eq.uid === modalEquipUid;

        App.UI.drawPanel(ctx, ix, iy, cardW, cardH, {
          r: 10,
          bg: isSel ? '#4d2a14' : '#3b2112',
          border: isSel ? '#fef08a' : q.color,
          lineWidth: isSel ? 2.4 : 1.5,
        });

        const iconX = ix + Math.round((cardW - iconSz) / 2);
        const iconY = iy + 8;
        App.Sprites.drawEquipIcon(ctx, tpl.id, iconX, iconY, iconSz, {
          radius: 9, border: isSel ? '#ffffff' : q.color, lineWidth: 1.8,
          enhance: eq.enhance, star: eq.star, advance: eq.advance,
        });

        ctx.save();
        if (eq.equippedBy || eq.equippedByBeast) {
          ctx.fillStyle = eq.equippedByBeast ? 'rgba(2, 132, 199, 0.94)' : 'rgba(21, 128, 61, 0.94)';
          App.UI.roundRect(ctx, ix + 4, iy + 4, 42, 18, 5);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 10px "PingFang SC", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const wearer = eq.equippedByBeast
            ? (App.Config.getBeastDisplayName ? App.Config.getBeastDisplayName(eq.equippedByBeast, st.ownedBeasts && st.ownedBeasts[eq.equippedByBeast], true) : (App.Config.BEASTS[eq.equippedByBeast] ? App.Config.BEASTS[eq.equippedByBeast].shortName : '神兽'))
            : (App.Config.GENERALS[eq.equippedBy] ? App.Config.GENERALS[eq.equippedBy].name.slice(0, 2) : '穿戴');
          ctx.fillText(wearer.slice(0, 3), ix + 25, iy + 13.5);
        }

        if ((eq.enhance || 0) > 0) {
          const enhStr = `+${eq.enhance}`;
          ctx.font = 'bold 10.5px sans-serif';
          const bw = Math.max(26, Math.ceil(ctx.measureText(enhStr).width) + 9);
          App.UI.roundRect(ctx, ix + cardW - bw - 4, iy + 4, bw, 18, 5);
          ctx.fillStyle = 'rgba(28, 16, 8, 0.90)';
          ctx.fill();
          ctx.strokeStyle = '#f59e0b';
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.fillStyle = '#fde047';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(enhStr, ix + cardW - bw / 2 - 4, iy + 13.5);
        }

        ctx.textBaseline = 'alphabetic';
        ctx.textAlign = 'center';
        ctx.fillStyle = isSel ? '#ffffff' : '#fef08a';
        ctx.font = 'bold 13px "PingFang SC", sans-serif';
        ctx.fillText(tpl.name.slice(0, 8), ix + cardW / 2, iy + iconSz + 26, cardW - 10);

        ctx.fillStyle = (eq.star || eq.advance) ? '#fbbf24' : '#d6c4a8';
        ctx.font = 'bold 11px "PingFang SC", sans-serif';
        ctx.fillText(`${eq.star || 0}★ · ${eq.advance || 0}阶`, ix + cardW / 2, iy + cardH - 8, cardW - 10);
        ctx.restore();

        const hitY1 = Math.max(eqClipTop, iy);
        const hitY2 = Math.min(eqClipTop + eqClipH, iy + cardH);
        if (hitY2 > hitY1) {
          App.UI.addHit(ix, hitY1, cardW, hitY2 - hitY1, () => { modalEquipUid = eq.uid; });
        }
      });
      ctx.restore();

      drawScrollbar(ctx, eqInnerX + eqInnerW - 9, eqClipTop, eqClipH, scrollY, maxScrollY);
    }

    if (modalEquipUid) drawEquipModal(ctx, st, W, H);
  }

  function focusTab(tabId) {
    filterTab = tabId || 'all';
    scrollY = 0;
    setScrollY = 0;
    closeModals();
    if (App.Main && App.Main.markDirty) App.Main.markDirty();
  }

  App.Scenes = App.Scenes || {};
  App.Scenes.warehouse = { enter, render, focusTab, onDrag };
})(typeof globalThis !== 'undefined' ? globalThis : window);
