(function (root) {
  const App = (root.SiXiang = root.SiXiang || {});

  let tab = 'bonds'; // bonds | combos | symbols | stratagems | resonance
  let catFilter = 'all'; // all | active | ready | shu | wei | wu | qun | cross
  let comboCatFilter = 'all';
  let page = 0;
  let comboPage = 0;
  let stratPage = 0;

  const CAT_TABS = [
    { id: 'all', label: '全部羁绊' },
    { id: 'active', label: '★已激活' },
    { id: 'ready', label: '可凑齐' },
    { id: 'shu', label: '蜀汉' },
    { id: 'wei', label: '曹魏' },
    { id: 'wu', label: '东吴' },
    { id: 'qun', label: '群雄' },
    { id: 'cross', label: '跨国奇缘' },
  ];

  const CAT_COLORS = {
    shu: '#16a34a',
    wei: '#2563eb',
    wu: '#dc2626',
    qun: '#9333ea',
    cross: '#d97706',
  };
  const CAT_NAMES = {
    shu: '蜀汉将星',
    wei: '曹魏将星',
    wu: '东吴将星',
    qun: '群雄将星',
    cross: '跨阵奇缘',
  };

  function enter(params) {
    const p = params || {};
    if (p.tab) tab = p.tab;
    page = 0;
    comboPage = 0;
    stratPage = 0;
  }

  function formatBonusTags(b, full) {
    const tags = [];
    const pick = (baseK, fullK) => (full && b[fullK] != null ? b[fullK] : (b[baseK] || 0));
    const pct = (v) => `${Math.round(v * 100)}%`;
    if (pick('atkPct', 'fullAtkPct') > 0) tags.push(`攻击+${pct(pick('atkPct', 'fullAtkPct'))}`);
    if (pick('hpPct', 'fullHpPct') > 0) tags.push(`生命+${pct(pick('hpPct', 'fullHpPct'))}`);
    if (pick('defPct', 'fullDefPct') > 0) tags.push(`防御+${pct(pick('defPct', 'fullDefPct'))}`);
    if (pick('crit', 'fullCrit') > 0) tags.push(`暴击+${pct(pick('crit', 'fullCrit'))}`);
    if (pick('critDmg', 'fullCritDmg') > 0) tags.push(`暴伤+${pct(pick('critDmg', 'fullCritDmg'))}`);
    if (pick('skillDmgPct', 'fullSkillDmgPct') > 0) tags.push(`技伤+${pct(pick('skillDmgPct', 'fullSkillDmgPct'))}`);
    if (pick('spdPct', 'fullSpdPct') > 0) tags.push(`攻速+${pct(pick('spdPct', 'fullSpdPct'))}`);
    if (pick('lifesteal', 'fullLifesteal') > 0) tags.push(`吸血+${pct(pick('lifesteal', 'fullLifesteal'))}`);
    if (pick('dmgReduce', 'fullDmgReduce') > 0) tags.push(`免伤+${pct(pick('dmgReduce', 'fullDmgReduce'))}`);
    if (pick('initRage', 'fullInitRage') > 0) tags.push(`初怒+${Math.round(pick('initRage', 'fullInitRage'))}`);
    return tags;
  }

  function quickDeployGroup(candidateIds, preferredBeasts) {
    const st = App.State.get();
    const maxDep = (App.Config.PARAMS && App.Config.PARAMS.maxDeploy) || 5;
    const usable = App.State.getDeployableGeneralIds ? App.State.getDeployableGeneralIds() : Object.keys(st.ownedGenerals || {});
    const usableSet = new Set(usable);
    const chosen = candidateIds.filter((id) => usableSet.has(id)).slice(0, maxDep);
    if (!chosen.length) {
      App.UI.showToast('麾下尚未招降该组合中的名将！', '#f87171');
      return;
    }
    // 保留当前已上阵主力或按战力补满 5 人
    const curDep = (st.deployIds || []).filter((id) => usableSet.has(id) && chosen.indexOf(id) < 0);
    const restOwned = usable.filter((id) => chosen.indexOf(id) < 0 && curDep.indexOf(id) < 0)
      .sort((a, b) => App.State.getGeneralPower(b) - App.State.getGeneralPower(a));
    const finalLineup = chosen.concat(curDep, restOwned).slice(0, maxDep);
    App.State.setLineup(finalLineup).then((res) => {
      if (res && res.ok && preferredBeasts && preferredBeasts.length) {
        const hitBeast = preferredBeasts.find((bid) => st.ownedBeasts && st.ownedBeasts[bid]);
        if (hitBeast && st.activeBeastId !== hitBeast) {
          App.State.setActiveBeast(hitBeast);
        }
      }
    });
  }

  function drawBondsTab(ctx, W) {
    const st = App.State.get();
    const C = App.Config;
    const depSet = new Set(st.deployIds || []);
    const usableIds = App.State.getDeployableGeneralIds ? App.State.getDeployableGeneralIds() : Object.keys(st.ownedGenerals || {});
    const usableSet = new Set(usableIds);

    // 分类筛选条
    let fx = 38;
    CAT_TABS.forEach((ct) => {
      const on = catFilter === ct.id;
      const bw = ct.label.length >= 4 ? 82 : 64;
      App.UI.drawButton(ctx, fx, 114, bw, 24, ct.label, {
        r: 6,
        grad: on ? ['#b45309', '#78350f'] : undefined,
        bg: on ? undefined : '#e5cfa3',
        border: on ? '#fef08a' : '#a16207',
        color: on ? '#fef08a' : '#451a03',
        fontSize: 10.5,
      }, () => { catFilter = ct.id; page = 0; });
      fx += bw + 6;
    });

    const allBonds = ((C.BONDS && C.BONDS.heroBonds) || []).map((hb) => {
      const gens = hb.generals || [];
      const depHit = gens.filter((g) => depSet.has(g)).length;
      const ownHit = gens.filter((g) => usableSet.has(g)).length;
      const need = Math.max(2, hb.need || 2);
      return Object.assign({}, hb, {
        depHit,
        ownHit,
        need,
        active: depHit >= need,
        isFull: (hb.fullNeed || 0) > 0 && depHit >= hb.fullNeed,
        ready: ownHit >= need,
      });
    }).filter((hb) => {
      if (catFilter === 'active') return hb.active;
      if (catFilter === 'ready') return hb.ready;
      if (catFilter !== 'all') return hb.category === catFilter;
      return true;
    }).sort((a, b) => (b.active ? 1 : 0) - (a.active ? 1 : 0) || (b.ready ? 1 : 0) - (a.ready ? 1 : 0));

    const perPage = 4; // 2×2 大图谱卡，清晰呈现全部头像、数值加持与局内特技！
    const totalPages = Math.max(1, Math.ceil(allBonds.length / perPage));
    if (page >= totalPages) page = totalPages - 1;
    if (page < 0) page = 0;

    App.UI.drawPagination(ctx, W - 270, 113, 232, 25, page, totalPages, (np) => { page = np; }, { bg: '#5c2c16', border: '#a16207' });

    if (!allBonds.length) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#78350f';
      ctx.font = 'bold 14px "PingFang SC", sans-serif';
      ctx.fillText('当前筛选下暂无匹配的将星羁绊', W / 2, 310);
      ctx.restore();
      return;
    }

    const slice = allBonds.slice(page * perPage, (page + 1) * perPage);
    const cw = 436, ch = 182, gapX = 12, gapY = 10;
    slice.forEach((hb, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = 38 + col * (cw + gapX);
      const y = 146 + row * (ch + gapY);
      const catCol = CAT_COLORS[hb.category] || '#b45309';

      App.UI.drawPanel(ctx, x, y, cw, ch, {
        r: 11,
        bg: hb.active ? '#2b180a' : '#fff8e6',
        border: hb.active ? '#facc15' : (hb.ready ? '#16a34a' : '#b45309'),
        lineWidth: hb.active ? 2.2 : 1.4,
      });

      // 标题栏 + 阵营徽章 + 激活进度
      ctx.save();
      App.UI.roundRect(ctx, x + 10, y + 9, 60, 18, 5);
      ctx.fillStyle = catCol;
      ctx.fill();
      ctx.fillStyle = '#fffbeb';
      ctx.font = 'bold 9.5px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(CAT_NAMES[hb.category] || '名将羁绊', x + 40, y + 18.5);

      ctx.textAlign = 'left';
      ctx.fillStyle = hb.active ? '#fef08a' : '#451a03';
      ctx.font = 'bold 15px "PingFang SC", serif';
      ctx.fillText(`【${hb.name}】`, x + 76, y + 18.5);

      const statusTxt = hb.isFull
        ? `✦满编大成(${hb.depHit}/${hb.generals.length})`
        : (hb.active ? `★已激活(${hb.depHit}/${hb.need})` : (hb.ready ? `可激活(已募${hb.ownHit}/${hb.need})` : `已募 ${hb.ownHit}/${hb.need}`));
      ctx.fillStyle = hb.active ? '#4ade80' : (hb.ready ? '#15803d' : '#92400e');
      ctx.font = 'bold 10.5px "PingFang SC", sans-serif';
      ctx.fillText(statusTxt, x + 184, y + 18.5);
      ctx.restore();

      if (hb.ready && !hb.isFull) {
        App.UI.drawButton(ctx, x + cw - 98, y + 6, 88, 24, hb.active ? '补齐满编' : '一键上阵', {
          r: 6, grad: ['#16a34a', '#15803d'], border: '#bbf7d0', fontSize: 10,
        }, () => quickDeployGroup(hb.generals));
      }

      // 将领头像列（支持最多 7 名将领横向自适应排布，点击查看名将详情）
      const gens = hb.generals || [];
      const pSz = gens.length >= 6 ? 44 : 48;
      const pStep = gens.length >= 6 ? 58 : 66;
      gens.slice(0, 7).forEach((gid, gi) => {
        const px = x + 12 + gi * pStep;
        const py = y + 34;
        const gCfg = C.GENERALS[gid];
        if (!gCfg) return;
        const inDep = depSet.has(gid);
        const isOwn = usableSet.has(gid);

        ctx.save();
        if (!isOwn) ctx.globalAlpha = 0.45;
        App.Portraits.drawGeneralPortrait(ctx, gid, px, py, pSz, {
          radius: 7,
          border: inDep ? '#4ade80' : (isOwn ? '#facc15' : '#78716c'),
          lineWidth: inDep ? 2.0 : 1.3,
        });
        ctx.restore();

        ctx.save();
        if (inDep) {
          App.UI.roundRect(ctx, px, py, 28, 12, 3);
          ctx.fillStyle = '#15803d';
          ctx.fill();
          ctx.fillStyle = '#fef08a';
          ctx.font = 'bold 8px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('上阵', px + 14, py + 9);
        }
        ctx.textAlign = 'center';
        ctx.fillStyle = hb.active ? (isOwn ? '#fde68a' : '#9ca3af') : (isOwn ? '#451a03' : '#78716c');
        ctx.font = 'bold 9.5px "PingFang SC", sans-serif';
        ctx.fillText(gCfg.name, px + pSz / 2, py + pSz + 11, pStep - 2);
        ctx.restore();

        App.UI.addHit(px, py, pSz, pSz + 14, () => App.Main.goScene('roster', { gid }));
      });

      // 数值加持与局内特技说明框
      const boxY = y + 102;
      App.UI.drawPanel(ctx, x + 10, boxY, cw - 20, 72, {
        r: 7,
        bg: hb.active ? 'rgba(15, 8, 4, 0.72)' : '#f3e4c0',
        border: hb.active ? 'rgba(250, 204, 21, 0.45)' : '#d4b483',
        lineWidth: 1,
      });

      const baseTags = formatBonusTags(hb, false).join(' · ');
      const fullTags = hb.fullNeed ? `（${hb.fullNeed}人满编：${formatBonusTags(hb, true).join('·')}）` : '';
      ctx.save();
      ctx.textAlign = 'left';
      ctx.fillStyle = hb.active ? '#fde047' : '#9a3412';
      ctx.font = 'bold 10.5px "PingFang SC", sans-serif';
      ctx.fillText(`数值加持：${baseTags} ${fullTags}`, x + 18, boxY + 18, cw - 36);

      ctx.fillStyle = hb.active ? '#86efac' : '#1e3a8a';
      ctx.font = 'bold 10.5px "PingFang SC", sans-serif';
      App.UI.drawWrappedText(ctx, `✦ 专属特技：${hb.mechDesc || hb.desc || ''}`, x + 18, boxY + 38, cw - 36, 16, 'left');
      ctx.restore();
    });
  }

  function drawFourSymbolsTab(ctx, W) {
    const st = App.State.get();
    const C = App.Config;
    const depSet = new Set(st.deployIds || []);
    const usableIds = App.State.getDeployableGeneralIds ? App.State.getDeployableGeneralIds() : Object.keys(st.ownedGenerals || {});
    const usableSet = new Set(usableIds);
    const activeBSet = new Set([st.activeBeastId, ...(st.supportBeastIds || [])].filter((b) => b && st.ownedBeasts && st.ownedBeasts[b]));

    const schools = (C.BONDS && C.BONDS.fourSymbols) || [];
    const cw = 436, ch = 198, gapX = 12, gapY = 10;

    schools.slice(0, 4).forEach((fs, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = 38 + col * (cw + gapX);
      const y = 116 + row * (ch + gapY);

      const genHit = (fs.generals || []).filter((g) => depSet.has(g)).length;
      const beastHit = (fs.beasts || []).some((b) => activeBSet.has(b)) ? 1 : 0;
      const totalHit = genHit + beastHit;
      const active = totalHit >= (fs.need || 2);
      const isFull = totalHit >= (fs.fullNeed || 4);

      App.UI.drawPanel(ctx, x, y, cw, ch, {
        r: 12,
        bg: active ? fs.bg : '#231710',
        border: active ? fs.border : '#78553a',
        lineWidth: active ? 2.4 : 1.4,
      });

      ctx.save();
      ctx.textAlign = 'left';
      ctx.fillStyle = fs.border;
      ctx.font = 'bold 15px "PingFang SC", serif';
      ctx.fillText(`${fs.name}`, x + 14, y + 22);

      ctx.fillStyle = isFull ? '#fde047' : (active ? '#4ade80' : '#cbd5e1');
      ctx.font = 'bold 10.5px "PingFang SC", sans-serif';
      ctx.fillText(
        isFull ? `✦ 4灵大成 (${totalHit}灵在阵)` : (active ? `★ 2灵共鸣已激活 (${totalHit}灵)` : `当前在阵 ${totalHit}/2 灵`),
        x + 216, y + 22
      );
      ctx.restore();

      App.UI.drawButton(ctx, x + cw - 92, y + 8, 80, 24, '流派配队', {
        r: 6, grad: ['#d97706', '#92400e'], border: '#fef08a', fontSize: 10.5,
      }, () => quickDeployGroup(fs.generals || [], fs.beasts || []));

      // 圣兽图标 + 代表名将头像（展示前 6 位代表名将）
      let px = x + 12;
      const py = y + 36;
      const repBeast = (fs.beasts || [])[0];
      if (repBeast && C.BEASTS[repBeast]) {
        const hasB = !!(st.ownedBeasts && st.ownedBeasts[repBeast]);
        ctx.save();
        if (!hasB) ctx.globalAlpha = 0.45;
        App.Portraits.drawBeastPortrait(ctx, repBeast, px, py, 44, {
          radius: 7, border: beastHit ? '#4ade80' : fs.border, lineWidth: 1.6,
        });
        ctx.restore();
        ctx.save();
        ctx.textAlign = 'center';
        ctx.fillStyle = beastHit ? '#86efac' : '#fde68a';
        ctx.font = 'bold 9px "PingFang SC", sans-serif';
        ctx.fillText((C.BEASTS[repBeast].shortName || '神兽') + (beastHit ? '★' : ''), px + 22, py + 55);
        ctx.restore();
        px += 54;
      }

      const sortedGens = (fs.generals || []).slice().sort((a, b) => (depSet.has(b) ? 1 : 0) - (depSet.has(a) ? 1 : 0) || (usableSet.has(b) ? 1 : 0) - (usableSet.has(a) ? 1 : 0));
      sortedGens.slice(0, 6).forEach((gid) => {
        const gCfg = C.GENERALS[gid];
        if (!gCfg) return;
        const inDep = depSet.has(gid);
        const isOwn = usableSet.has(gid);
        ctx.save();
        if (!isOwn) ctx.globalAlpha = 0.42;
        App.Portraits.drawGeneralPortrait(ctx, gid, px, py, 42, {
          radius: 6, border: inDep ? '#4ade80' : (isOwn ? '#fde047' : '#64748b'), lineWidth: inDep ? 2 : 1.2,
        });
        ctx.restore();
        ctx.save();
        ctx.textAlign = 'center';
        ctx.fillStyle = inDep ? '#4ade80' : (isOwn ? '#fef3c7' : '#94a3b8');
        ctx.font = '9px "PingFang SC", sans-serif';
        ctx.fillText(gCfg.name, px + 21, py + 54, 48);
        ctx.restore();
        App.UI.addHit(px, py, 42, 56, () => App.Main.goScene('roster', { gid }));
        px += 52;
      });
      if ((fs.generals || []).length > 6) {
        ctx.save();
        ctx.fillStyle = '#fde68a';
        ctx.font = 'bold 10px "PingFang SC", sans-serif';
        ctx.fillText(`等${fs.generals.length}将`, px + 4, py + 28);
        ctx.restore();
      }

      // 下方数值与流派质变特技
      App.UI.drawPanel(ctx, x + 10, y + 98, cw - 20, 90, {
        r: 8, bg: 'rgba(10, 6, 4, 0.72)', border: 'rgba(255,255,255,0.16)', lineWidth: 1,
      });
      ctx.save();
      ctx.textAlign = 'left';
      ctx.fillStyle = '#fde047';
      ctx.font = 'bold 10.2px "PingFang SC", sans-serif';
      ctx.fillText(`2灵：${formatBonusTags(fs, false).join('·')}  |  4灵：${formatBonusTags(fs, true).join('·')}`, x + 18, y + 116, cw - 36);

      ctx.fillStyle = '#e2e8f0';
      ctx.font = '10.5px "PingFang SC", sans-serif';
      App.UI.drawWrappedText(ctx, fs.mechDesc || '', x + 18, y + 138, cw - 36, 16, 'left');

      const beastNames = (fs.beasts || []).map((b) => C.BEASTS[b] && C.BEASTS[b].shortName).filter(Boolean).join('/');
      ctx.fillStyle = '#93c5fd';
      ctx.font = '9.8px "PingFang SC", sans-serif';
      ctx.fillText(`契合圣兽（主战或护法均计+1灵）：${beastNames}`, x + 18, y + 178, cw - 36);
      ctx.restore();
    });
  }

  function drawStratagemsTab(ctx, W) {
    const st = App.State.get();
    const stCfg = App.Config.STRATAGEMS || {};
    const cardsMap = stCfg.cards || {};
    const weathers = stCfg.weathers || [];
    const lvs = st.stratagemLvs || {};
    const equipped = App.State.getEquippedStratagems ? App.State.getEquippedStratagems() : [];
    const eqIds = equipped.map((c) => c.id);
    const maxLv = stCfg.maxLevel || 10;

    // 顶部：已装配 2 槽奇兵计略 + 天时地形克制速查
    App.UI.drawPanel(ctx, 38, 114, W - 76, 62, { r: 9, bg: '#2c1509', border: '#d97706', lineWidth: 1.5 });
    ctx.save();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 12.5px "PingFang SC", serif';
    ctx.fillText(`出战奇兵计略槽（战力 +${App.State.getStratagemPower ? App.State.getStratagemPower() : 0}）：`, 52, 134);

    eqIds.forEach((cid, i) => {
      const c = cardsMap[cid];
      if (!c) return;
      const bx = 266 + i * 168;
      App.UI.drawPanel(ctx, bx, 120, 158, 28, { r: 6, bg: c.bg || '#7c2d12', border: c.color || '#fde047', lineWidth: 1.5 });
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 11.5px "PingFang SC", sans-serif';
      ctx.fillText(`${i + 1}槽：${c.name} Lv.${lvs[cid] || 1}`, bx + 10, 138);
    });

    ctx.fillStyle = '#fed7aa';
    ctx.font = '10px "PingFang SC", sans-serif';
    const wSummary = weathers.map((w) => `${w.name.split('·')[0]}(${w.desc.split('：')[1] || w.desc})`).slice(0, 3).join('  |  ');
    ctx.fillText(`天时地利：${wSummary}`, 52, 162, W - 104);
    ctx.restore();

    // 下方：8 张计略卡分页展示（每页 4 张，2×2）
    const cardList = Object.values(cardsMap);
    const perPage = 4;
    const totalP = Math.max(1, Math.ceil(cardList.length / perPage));
    if (stratPage >= totalP) stratPage = totalP - 1;
    App.UI.drawPagination(ctx, W - 268, 121, 224, 24, stratPage, totalP, (np) => { stratPage = np; }, { bg: '#5c2c16', border: '#f59e0b' });

    const cw = 436, ch = 164, gapX = 12, gapY = 10;
    cardList.slice(stratPage * perPage, (stratPage + 1) * perPage).forEach((card, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = 38 + col * (cw + gapX);
      const y = 184 + row * (ch + gapY);
      const lv = Math.max(1, Number(lvs[card.id]) || 1);
      const slotIdx = eqIds.indexOf(card.id);
      const inSlot = slotIdx >= 0;
      const goldCost = (stCfg.upGoldBase || 2200) + (lv - 1) * (stCfg.upGoldStep || 1600);
      const soulCost = (stCfg.upSoulBase || 70) + (lv - 1) * (stCfg.upSoulStep || 50);
      const synWeather = weathers.find((w) => w.id === card.synergyWeather);

      App.UI.drawPanel(ctx, x, y, cw, ch, {
        r: 11,
        bg: inSlot ? '#291509' : '#fff8e6',
        border: inSlot ? '#facc15' : (card.color || '#a16207'),
        lineWidth: inSlot ? 2.2 : 1.4,
      });

      // 左侧计略印章
      ctx.save();
      App.UI.roundRect(ctx, x + 12, y + 12, 50, 50, 10);
      ctx.fillStyle = card.bg || '#7c2d12';
      ctx.fill();
      ctx.strokeStyle = card.color || '#fde047';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 22px "PingFang SC", serif';
      ctx.fillText(card.glyph || '谋', x + 37, y + 37);

      ctx.textAlign = 'left';
      ctx.fillStyle = inSlot ? '#fef08a' : '#451a03';
      ctx.font = 'bold 15px "PingFang SC", serif';
      ctx.fillText(`${card.name}  Lv.${lv}/${maxLv}`, x + 72, y + 24);

      ctx.fillStyle = inSlot ? '#86efac' : '#9a3412';
      ctx.font = 'bold 10.5px "PingFang SC", sans-serif';
      ctx.fillText(
        `耗军略 ${card.cost} · 冷却 ${card.cd}s${synWeather ? ' · 契合【' + synWeather.name.split('·')[0] + '】' : ''}`,
        x + 72, y + 46, cw - 84
      );

      ctx.fillStyle = inSlot ? '#e2e8f0' : '#57301a';
      ctx.font = '10.8px "PingFang SC", sans-serif';
      ctx.textBaseline = 'alphabetic';
      App.UI.drawWrappedText(ctx, card.desc || '', x + 14, y + 82, cw - 28, 16, 'left');
      ctx.restore();

      // 底部操作按钮：装配 1号槽 / 装配 2号槽 / 研习升级
      const btnY = y + ch - 38;
      if (inSlot) {
        App.UI.drawButton(ctx, x + 14, btnY, 172, 28, `✓ 已装配于 ${slotIdx + 1} 号计略槽`, {
          r: 6, grad: ['#15803d', '#166534'], border: '#bbf7d0', fontSize: 10.5, disabled: true,
        }, () => {});
      } else {
        App.UI.drawButton(ctx, x + 14, btnY, 84, 28, '装入1号槽', {
          r: 6, grad: ['#0369a1', '#0c4a6e'], border: '#bae6fd', fontSize: 10.5,
        }, () => {
          const next = [card.id, eqIds[1] || eqIds[0]].filter((v, i, a) => v && a.indexOf(v) === i);
          App.State.equipStratagems(next);
        });
        App.UI.drawButton(ctx, x + 104, btnY, 84, 28, '装入2号槽', {
          r: 6, grad: ['#0369a1', '#0c4a6e'], border: '#bae6fd', fontSize: 10.5,
        }, () => {
          const first = eqIds[0] || card.id;
          const next = first === card.id ? [card.id] : [first, card.id];
          App.State.equipStratagems(next);
        });
      }

      App.UI.drawButton(ctx, x + 198, btnY, cw - 212, 28, lv >= maxLv ? '已研习满级' : `研习升级 (${goldCost}铜+${soulCost}魂)`, {
        r: 6, grad: ['#d97706', '#92400e'], border: '#fef08a', fontSize: 10.2,
        disabled: lv >= maxLv || st.gold < goldCost || st.soul < soulCost,
      }, () => App.State.upgradeStratagem(card.id));
    });
  }

  function drawResonanceTab(ctx, W) {
    const lb = App.State.getLineupBondSummary ? App.State.getLineupBondSummary() : {};
    const facRes = (App.Config.BONDS && App.Config.BONDS.factionResonance) || [];

    // 当前阵容总加成面板
    App.UI.drawPanel(ctx, 38, 118, W - 76, 128, { r: 11, bg: '#281509', border: '#facc15', lineWidth: 2 });
    ctx.save();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 15px "PingFang SC", serif';
    ctx.fillText('★ 当前出战阵容 · 羁绊与流派总属性汇总', 54, 144);

    const summaryItems = [
      `攻击加成 +${Math.round((lb.atkPct || 0) * 100)}%`,
      `生命加成 +${Math.round((lb.hpPct || 0) * 100)}%`,
      `防御加成 +${Math.round((lb.defPct || 0) * 100)}%`,
      `暴击率 +${Math.round((lb.crit || 0) * 100)}%`,
      `暴击伤害 +${Math.round((lb.critDmg || 0) * 100)}%`,
      `绝技增伤 +${Math.round((lb.skillDmgPct || 0) * 100)}%`,
      `攻速加成 +${Math.round((lb.spdPct || 0) * 100)}%`,
      `攻击吸血 +${Math.round((lb.lifesteal || 0) * 100)}%`,
      `伤害减免 +${Math.round((lb.dmgReduce || 0) * 100)}%`,
      `开局怒气 +${Math.round(lb.initRage || 0)}`,
    ];
    summaryItems.forEach((txt, i) => {
      const sx = 56 + (i % 5) * 172;
      const sy = 176 + Math.floor(i / 5) * 28;
      ctx.fillStyle = '#86efac';
      ctx.font = 'bold 12px "PingFang SC", sans-serif';
      ctx.fillText(txt, sx, sy);
    });

    const actNames = [
      lb.activeFaction ? `阵营【${lb.activeFaction.name}】` : null,
      ...(lb.activeFourSymbols || []).map((s) => `四象【${s.shortName}${s.isFull ? '·大成' : ''}】`),
      ...(lb.activeBonds || []).map((b) => `羁绊【${b.name}】`),
    ].filter(Boolean);
    ctx.fillStyle = '#fde68a';
    ctx.font = '11.5px "PingFang SC", sans-serif';
    ctx.fillText(actNames.length ? `已生效词条：${actNames.join('  ·  ')}` : '当前尚未触发阵营共鸣或名将羁绊，可前往「宿命将星谱」一键配队！', 54, 232, W - 110);
    ctx.restore();

    // 下方：4 档阵营共鸣说明
    facRes.forEach((fr, i) => {
      const y = 260 + i * 64;
      const isAct = lb.activeFaction && lb.activeFaction.id === fr.id;
      App.UI.drawPanel(ctx, 38, y, W - 76, 54, {
        r: 9, bg: isAct ? '#36200d' : '#fff7e0', border: isAct ? '#4ade80' : '#a16207', lineWidth: isAct ? 2 : 1.2,
      });
      ctx.save();
      ctx.textAlign = 'left';
      ctx.fillStyle = isAct ? '#4ade80' : '#451a03';
      ctx.font = 'bold 14px "PingFang SC", serif';
      ctx.fillText(`${isAct ? '★ [生效中] ' : ''}${fr.name}`, 56, y + 22);
      ctx.fillStyle = isAct ? '#fef3c7' : '#78350f';
      ctx.font = '12px "PingFang SC", sans-serif';
      ctx.fillText(fr.desc || '', 56, y + 42, W - 120);
      ctx.restore();
    });
  }

  function drawCombosTab(ctx, W) {
    const st = App.State.get();
    const C = App.Config;
    const depSet = new Set(st.deployIds || []);
    const usableIds = App.State.getDeployableGeneralIds ? App.State.getDeployableGeneralIds() : Object.keys(st.ownedGenerals || {});
    const usableSet = new Set(usableIds);

    const allList = ((C.BONDS && C.BONDS.comboSkills) || []).map((cs) => {
      const depHit = (cs.generals || []).filter((g) => depSet.has(g)).length;
      const ownHit = (cs.generals || []).filter((g) => usableSet.has(g)).length;
      const need = Math.max(2, cs.need || 2);
      return Object.assign({}, cs, {
        depHit,
        ownHit,
        need,
        active: depHit >= need,
        canAssemble: ownHit >= need,
      });
    });

    // 阵营与激活状态分类筛选条
    const comboTabs = [
      { id: 'all', label: `全部(${allList.length})` },
      { id: 'active', label: `★已激活(${allList.filter((x) => x.active).length})` },
      { id: 'ready', label: `可凑齐(${allList.filter((x) => x.canAssemble).length})` },
      { id: 'shu', label: '蜀汉' },
      { id: 'wei', label: '曹魏' },
      { id: 'wu', label: '东吴' },
      { id: 'qun', label: '群雄' },
      { id: 'cross', label: '跨国宿命' },
    ];
    let fx = 38;
    comboTabs.forEach((ct) => {
      const on = comboCatFilter === ct.id;
      const bw = ct.label.length >= 6 ? 98 : (ct.label.length >= 4 ? 82 : 62);
      App.UI.drawButton(ctx, fx, 114, bw, 24, ct.label, {
        r: 6,
        grad: on ? ['#b45309', '#78350f'] : undefined,
        bg: on ? undefined : '#e5cfa3',
        border: on ? '#fef08a' : '#a16207',
        color: on ? '#fef08a' : '#451a03',
        fontSize: 10.8,
      }, () => { comboCatFilter = ct.id; comboPage = 0; });
      fx += bw + 6;
    });

    const list = allList.filter((cs) => {
      if (comboCatFilter === 'active') return cs.active;
      if (comboCatFilter === 'ready') return cs.canAssemble;
      if (comboCatFilter !== 'all') return cs.category === comboCatFilter;
      return true;
    }).sort((a, b) => (b.active ? 2 : (b.canAssemble ? 1 : 0)) - (a.active ? 2 : (a.canAssemble ? 1 : 0)));

    if (!list.length) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#78350f';
      ctx.font = 'bold 14px "PingFang SC", sans-serif';
      ctx.fillText('当前分类下暂无满足条件的合击无双组合', W / 2, 305);
      ctx.restore();
      return;
    }

    const perPage = 4;
    const totalPages = Math.max(1, Math.ceil(list.length / perPage));
    if (comboPage >= totalPages) comboPage = totalPages - 1;
    const slice = list.slice(comboPage * perPage, (comboPage + 1) * perPage);

    const cw = Math.floor((W - 88) / 2); // 436
    const ch = 162;
    slice.forEach((cs, idx) => {
      const col = idx % 2, row = Math.floor(idx / 2);
      const x = 38 + col * (cw + 12);
      const y = 146 + row * (ch + 10);

      App.UI.drawPanel(ctx, x, y, cw, ch, {
        r: 11,
        bg: cs.active ? '#2b1508' : '#fff7e0',
        border: cs.active ? '#fde047' : (cs.canAssemble ? '#16a34a' : '#a16207'),
        lineWidth: cs.active ? 2.2 : 1.5,
      });

      // 标题与阵营角标
      ctx.save();
      App.UI.roundRect(ctx, x + 10, y + 9, 64, 19, 5);
      ctx.fillStyle = cs.bg || '#7c2d12';
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 10px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(cs.tag || '宿命合击', x + 42, y + 18.5);

      ctx.textAlign = 'left';
      ctx.fillStyle = cs.active ? '#fde047' : '#451a03';
      ctx.font = 'bold 15px "PingFang SC", serif';
      ctx.fillText(`${cs.active ? '★ ' : ''}${cs.name}`, x + 82, y + 19, cw - 188);
      ctx.restore();

      if (cs.active) {
        ctx.save();
        App.UI.roundRect(ctx, x + cw - 94, y + 8, 84, 22, 6);
        ctx.fillStyle = '#15803d';
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.font = 'bold 10.5px "PingFang SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`出战中 ${cs.depHit}/${cs.need}`, x + cw - 52, y + 19);
        ctx.restore();
      } else if (cs.canAssemble) {
        App.UI.drawButton(ctx, x + cw - 96, y + 7, 86, 24, '⚡一键上阵', {
          r: 6, grad: ['#16a34a', '#15803d'], border: '#bbf7d0', fontSize: 10.5,
        }, () => quickDeployGroup(cs.generals));
      } else {
        ctx.save();
        ctx.textAlign = 'right';
        ctx.fillStyle = '#9a3412';
        ctx.font = 'bold 10.5px "PingFang SC", sans-serif';
        ctx.fillText(`已募 ${cs.ownHit}/${cs.need}`, x + cw - 12, y + 22);
        ctx.restore();
      }

      // 宿命将领头像列
      (cs.generals || []).forEach((gid, gi) => {
        const gCfg = C.GENERALS[gid];
        if (!gCfg) return;
        const gx = x + 12 + gi * 66;
        const gy = y + 36;
        const isDep = depSet.has(gid);
        const isOwn = usableSet.has(gid);
        ctx.save();
        if (!isOwn) ctx.globalAlpha = 0.42;
        App.Portraits.drawGeneralPortrait(ctx, gid, gx, gy, 42, {
          radius: 7,
          border: isDep ? '#4ade80' : (isOwn ? '#f59e0b' : '#78716c'),
          lineWidth: isDep ? 2.2 : 1.4,
        });
        ctx.restore();
        ctx.save();
        ctx.textAlign = 'center';
        ctx.fillStyle = cs.active ? (isDep ? '#86efac' : '#fde68a') : (isOwn ? '#451a03' : '#78716c');
        ctx.font = 'bold 9.8px "PingFang SC", sans-serif';
        ctx.fillText(gCfg.name, gx + 21, gy + 54, 62);
        ctx.restore();
      });

      // 合击无双技详情描述
      ctx.save();
      ctx.textAlign = 'left';
      ctx.fillStyle = cs.active ? '#fef3c7' : '#57301a';
      ctx.font = '10.6px "PingFang SC", sans-serif';
      App.UI.drawWrappedText(ctx, cs.desc || '', x + 12, y + 109, cw - 24, 15.5, 'left');
      ctx.restore();
    });

    if (totalPages > 1) {
      App.UI.drawButton(ctx, W / 2 - 130, 490, 76, 28, '◀ 上一页', {
        r: 7, grad: ['#78350f', '#451a03'], border: '#d4a34b', fontSize: 11, disabled: comboPage <= 0,
      }, () => { if (comboPage > 0) comboPage--; });
      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#451a03';
      ctx.font = 'bold 12px "PingFang SC", sans-serif';
      ctx.fillText(`第 ${comboPage + 1} / ${totalPages} 页（共 ${list.length} 式合击无双）`, W / 2, 508);
      ctx.restore();
      App.UI.drawButton(ctx, W / 2 + 54, 490, 76, 28, '下一页 ▶', {
        r: 7, grad: ['#78350f', '#451a03'], border: '#d4a34b', fontSize: 11, disabled: comboPage >= totalPages - 1,
      }, () => { if (comboPage < totalPages - 1) comboPage++; });
    }
  }

  function render(ctx) {
    const W = App.Platform.LOGICAL_W, H = App.Platform.LOGICAL_H;
    ctx.fillStyle = '#c8ad78';
    ctx.fillRect(0, 0, W, H);
    App.Scenes.map.drawTopBar(ctx);

    App.UI.drawPanel(ctx, 22, 58, W - 44, 474, { r: 14, bg: '#f4e6c4', border: '#7c4a21', lineWidth: 2 });
    App.UI.drawPanel(ctx, 32, 66, W - 64, 42, { r: 10, bg: '#451a03', border: '#d4a34b', lineWidth: 1.8 });
    App.UI.drawCloseButton(ctx, W - 70, 71, 32, () => App.Main.goScene('map'));

    const topTabs = [
      { id: 'bonds', label: '📜 宿命将星谱' },
      { id: 'combos', label: '⚔ 合击无双谱' },
      { id: 'symbols', label: '☯ 四象流派谱' },
      { id: 'stratagems', label: '⚡ 奇兵计略卡' },
      { id: 'resonance', label: '⚑ 阵营共鸣' },
    ];
    topTabs.forEach((t, i) => {
      const on = tab === t.id;
      App.UI.drawButton(ctx, 40 + i * 144, 72, 138, 30, t.label, {
        r: 7,
        grad: on ? ['#d97706', '#92400e'] : ['#5c2c16', '#3b1d0e'],
        border: on ? '#fef08a' : '#a16207',
        fontSize: 11.8,
      }, () => { tab = t.id; });
    });

    App.UI.drawButton(ctx, W - 186, 72, 106, 30, '前往名将营 ▶', {
      r: 7, grad: ['#0369a1', '#0c4a6e'], border: '#bae6fd', fontSize: 11.5,
    }, () => App.Main.goScene('roster'));

    if (tab === 'combos') drawCombosTab(ctx, W);
    else if (tab === 'symbols') drawFourSymbolsTab(ctx, W);
    else if (tab === 'stratagems') drawStratagemsTab(ctx, W);
    else if (tab === 'resonance') drawResonanceTab(ctx, W);
    else drawBondsTab(ctx, W);
  }

  App.Scenes = App.Scenes || {};
  App.Scenes.bond = { enter, render };
})(typeof globalThis !== 'undefined' ? globalThis : window);
