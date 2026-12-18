(function (root) {
  const App = (root.SiXiang = root.SiXiang || {});

  let tab = 'bonds'; // bonds | combos | symbols | resonance
  let catFilter = 'all'; // all | active | ready | shu | wei | wu | qun | cross
  let comboCatFilter = 'all';
  let bondScrollY = 0;
  let bondMaxScrollY = 0;
  let comboScrollY = 0;
  let comboMaxScrollY = 0;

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
    qun: '#c27820',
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
    bondScrollY = 0;
    comboScrollY = 0;
  }

  function onDrag(dx, dy) {
    if (tab === 'bonds' && bondMaxScrollY > 0) {
      bondScrollY = Math.max(0, Math.min(bondMaxScrollY, bondScrollY - dy));
    } else if (tab === 'combos' && comboMaxScrollY > 0) {
      comboScrollY = Math.max(0, Math.min(comboMaxScrollY, comboScrollY - dy));
    }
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

  function drawBondsTab(ctx, PX, PR, PW, H) {
    const st = App.State.get();
    const C = App.Config;
    const depSet = new Set(st.deployIds || []);
    const usableIds = App.State.getDeployableGeneralIds ? App.State.getDeployableGeneralIds() : Object.keys(st.ownedGenerals || {});
    const usableSet = new Set(usableIds);

    // 分类筛选条（加大更易点）
    let fx = PX + 12;
    const fY = 116;
    const fH = 28;
    CAT_TABS.forEach((ct) => {
      const on = catFilter === ct.id;
      const bw = ct.label.length >= 4 ? 86 : 64;
      App.UI.drawButton(ctx, fx, fY, bw, fH, ct.label, {
        r: 7,
        grad: on ? ['#b45309', '#78350f'] : undefined,
        bg: on ? undefined : '#e5cfa3',
        border: on ? '#fef08a' : '#a16207',
        color: on ? '#fef08a' : '#451a03',
        fontSize: 12.5,
      }, () => { catFilter = ct.id; bondScrollY = 0; });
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

    const hintW = PR - 14 - fx;
    if (hintW > 90) {
      ctx.save();
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#78350f';
      ctx.font = 'bold 12px "PingFang SC", sans-serif';
      ctx.fillText(`共 ${allBonds.length} 条 · 上下滑动浏览`, PR - 14, fY + fH / 2, hintW);
      ctx.restore();
    }

    if (!allBonds.length) {
      bondMaxScrollY = 0;
      bondScrollY = 0;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#78350f';
      ctx.font = 'bold 16px "PingFang SC", sans-serif';
      ctx.fillText('当前筛选下暂无匹配的将星羁绊', PX + PW / 2, 324);
      ctx.restore();
      return;
    }

    const clipX = PX + 8;
    const clipY = 150;
    const clipW = PW - 16;
    const clipH = H - clipY - 12;
    const gapX = 12, gapY = 10;
    const scrollPadR = 10;
    const cw = Math.floor((PW - 24 - scrollPadR - gapX) / 2);
    const ch = 184;
    const rowStep = ch + gapY;
    const totalRows = Math.ceil(allBonds.length / 2);
    const totalH = totalRows * rowStep - gapY + 6;
    bondMaxScrollY = Math.max(0, totalH - clipH);
    bondScrollY = Math.max(0, Math.min(bondMaxScrollY, bondScrollY));

    ctx.save();
    ctx.beginPath();
    ctx.rect(clipX, clipY, clipW, clipH);
    ctx.clip();

    const firstRow = Math.max(0, Math.floor((bondScrollY - 4) / rowStep));
    const lastRow = Math.min(totalRows - 1, Math.ceil((bondScrollY + clipH + 4) / rowStep));
    const startIdx = firstRow * 2;
    const endIdx = Math.min(allBonds.length, (lastRow + 1) * 2);

    for (let idx = startIdx; idx < endIdx; idx++) {
      const hb = allBonds[idx];
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = PX + 12 + col * (cw + gapX);
      const y = Math.round(clipY + 2 + row * rowStep - bondScrollY);
      if (y + ch < clipY || y > clipY + clipH) continue;
      const catCol = CAT_COLORS[hb.category] || '#b45309';

      App.UI.drawPanel(ctx, x, y, cw, ch, {
        r: 11,
        bg: hb.active ? '#2b180a' : '#fff8e6',
        border: hb.active ? '#facc15' : (hb.ready ? '#16a34a' : '#b45309'),
        lineWidth: hb.active ? 2.2 : 1.4,
      });

      // 标题栏 + 阵营徽章 + 激活进度
      ctx.save();
      App.UI.roundRect(ctx, x + 10, y + 9, 68, 22, 5);
      ctx.fillStyle = catCol;
      ctx.fill();
      ctx.fillStyle = '#fffbeb';
      ctx.font = 'bold 11px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(CAT_NAMES[hb.category] || '名将羁绊', x + 44, y + 20);

      ctx.textAlign = 'left';
      ctx.fillStyle = hb.active ? '#fef08a' : '#451a03';
      ctx.font = 'bold 16.5px "PingFang SC", serif';
      const titleStr = `【${hb.name}】`;
      ctx.fillText(titleStr, x + 84, y + 20);
      const titleW = ctx.measureText(titleStr).width;

      const statusTxt = hb.isFull
        ? `✦满编大成(${hb.depHit}/${hb.generals.length})`
        : (hb.active ? `★已激活(${hb.depHit}/${hb.need})` : (hb.ready ? `可激活(已募${hb.ownHit}/${hb.need})` : `已募 ${hb.ownHit}/${hb.need}`));
      ctx.fillStyle = hb.active ? '#4ade80' : (hb.ready ? '#15803d' : '#92400e');
      ctx.font = 'bold 12px "PingFang SC", sans-serif';
      ctx.fillText(statusTxt, x + 90 + titleW, y + 20, Math.max(80, cw - (90 + titleW) - (hb.ready && !hb.isFull ? 112 : 14)));
      ctx.restore();

      if (hb.ready && !hb.isFull) {
        const btnY = y + 6;
        const btnVisible = btnY + 28 > clipY && btnY < clipY + clipH;
        App.UI.drawButton(ctx, x + cw - 106, btnY, 96, 28, hb.active ? '补齐满编' : '一键上阵', {
          r: 6, grad: ['#16a34a', '#15803d'], border: '#bbf7d0', fontSize: 12,
        }, btnVisible ? () => quickDeployGroup(hb.generals) : null);
      }

      // 将领头像列（支持最多 7 名将领横向自适应排布，点击查看名将详情）
      const gens = hb.generals || [];
      const pSz = gens.length >= 6 ? 48 : 52;
      const maxStep = Math.floor((cw - 24 - pSz) / Math.max(1, Math.min(gens.length, 7) - 1));
      const pStep = gens.length <= 1 ? 0 : Math.min(72, Math.max(pSz + 8, maxStep));
      gens.slice(0, 7).forEach((gid, gi) => {
        const px = x + 12 + gi * pStep;
        const py = y + 36;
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
          App.UI.roundRect(ctx, px, py, 32, 14, 3);
          ctx.fillStyle = '#15803d';
          ctx.fill();
          ctx.fillStyle = '#fef08a';
          ctx.font = 'bold 9.5px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('上阵', px + 16, py + 10.5);
        }
        ctx.textAlign = 'center';
        ctx.fillStyle = hb.active ? (isOwn ? '#fde68a' : '#9ca3af') : (isOwn ? '#451a03' : '#78716c');
        ctx.font = 'bold 11.5px "PingFang SC", sans-serif';
        ctx.fillText(gCfg.name, px + pSz / 2, py + pSz + 13, Math.max(pSz + 10, pStep - 2));
        ctx.restore();

        const hitTop = Math.max(py, clipY);
        const hitBot = Math.min(py + pSz + 16, clipY + clipH);
        if (hitBot > hitTop + 8) {
          App.UI.addHit(px, hitTop, pSz, hitBot - hitTop, () => App.Main.goScene('roster', { gid }));
        }
      });

      // 数值加持与局内特技说明框
      const boxY = y + 106;
      App.UI.drawPanel(ctx, x + 10, boxY, cw - 20, 70, {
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
      ctx.font = 'bold 12px "PingFang SC", sans-serif';
      ctx.fillText(`数值加持：${baseTags} ${fullTags}`, x + 18, boxY + 19, cw - 36);

      ctx.fillStyle = hb.active ? '#86efac' : '#1e3a8a';
      ctx.font = 'bold 12px "PingFang SC", sans-serif';
      App.UI.drawWrappedText(ctx, `✦ 专属特技：${hb.mechDesc || hb.desc || ''}`, x + 18, boxY + 40, cw - 36, 17.5, 'left');
      ctx.restore();
    }
    ctx.restore();

    if (bondMaxScrollY > 0) {
      const trackX = PR - 12;
      const trackY = clipY + 4;
      const trackH = clipH - 8;
      const thumbH = Math.max(30, Math.round((clipH / totalH) * trackH));
      const thumbY = trackY + Math.round((bondScrollY / bondMaxScrollY) * (trackH - thumbH));
      ctx.save();
      ctx.fillStyle = 'rgba(92, 44, 22, 0.22)';
      App.UI.roundRect(ctx, trackX, trackY, 5, trackH, 2.5);
      ctx.fill();
      ctx.fillStyle = '#9a3412';
      App.UI.roundRect(ctx, trackX, thumbY, 5, thumbH, 2.5);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawFourSymbolsTab(ctx, PX, PR, PW) {
    const st = App.State.get();
    const C = App.Config;
    const depSet = new Set(st.deployIds || []);
    const usableIds = App.State.getDeployableGeneralIds ? App.State.getDeployableGeneralIds() : Object.keys(st.ownedGenerals || {});
    const usableSet = new Set(usableIds);
    const activeBSet = new Set([st.activeBeastId, ...(st.supportBeastIds || [])].filter((b) => b && st.ownedBeasts && st.ownedBeasts[b]));

    const schools = (C.BONDS && C.BONDS.fourSymbols) || [];
    const gapX = 12, gapY = 10;
    const cw = Math.floor((PW - 24 - gapX) / 2);
    const ch = 200;

    schools.slice(0, 4).forEach((fs, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = PX + 12 + col * (cw + gapX);
      const y = 118 + row * (ch + gapY);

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
      ctx.font = 'bold 16.5px "PingFang SC", serif';
      ctx.fillText(`${fs.name}`, x + 14, y + 23);
      const nameW = ctx.measureText(fs.name).width;

      ctx.fillStyle = isFull ? '#fde047' : (active ? '#4ade80' : '#cbd5e1');
      ctx.font = 'bold 12px "PingFang SC", sans-serif';
      ctx.fillText(
        isFull ? `✦ 4灵大成 (${totalHit}灵在阵)` : (active ? `★ 2灵共鸣已激活 (${totalHit}灵)` : `当前在阵 ${totalHit}/2 灵`),
        x + 22 + nameW, y + 23, Math.max(90, cw - (22 + nameW) - 108)
      );
      ctx.restore();

      App.UI.drawButton(ctx, x + cw - 102, y + 7, 90, 28, '流派配队', {
        r: 6, grad: ['#d97706', '#92400e'], border: '#fef08a', fontSize: 12,
      }, () => quickDeployGroup(fs.generals || [], fs.beasts || []));

      // 圣兽图标 + 代表名将头像（展示前 6 位代表名将）
      let px = x + 12;
      const py = y + 38;
      const repBeast = (fs.beasts || [])[0];
      if (repBeast && C.BEASTS[repBeast]) {
        const hasB = !!(st.ownedBeasts && st.ownedBeasts[repBeast]);
        ctx.save();
        if (!hasB) ctx.globalAlpha = 0.45;
        App.Portraits.drawBeastPortrait(ctx, repBeast, px, py, 46, {
          radius: 7, border: beastHit ? '#4ade80' : fs.border, lineWidth: 1.6,
        });
        ctx.restore();
        ctx.save();
        ctx.textAlign = 'center';
        ctx.fillStyle = beastHit ? '#86efac' : '#fde68a';
        ctx.font = 'bold 11px "PingFang SC", sans-serif';
        ctx.fillText((C.BEASTS[repBeast].shortName || '神兽') + (beastHit ? '★' : ''), px + 23, py + 58);
        ctx.restore();
        px += 58;
      }

      const sortedGens = (fs.generals || []).slice().sort((a, b) => (depSet.has(b) ? 1 : 0) - (depSet.has(a) ? 1 : 0) || (usableSet.has(b) ? 1 : 0) - (usableSet.has(a) ? 1 : 0));
      const genStep = Math.min(60, Math.floor((cw - (px - x) - 52) / 6));
      sortedGens.slice(0, 6).forEach((gid) => {
        const gCfg = C.GENERALS[gid];
        if (!gCfg) return;
        const inDep = depSet.has(gid);
        const isOwn = usableSet.has(gid);
        ctx.save();
        if (!isOwn) ctx.globalAlpha = 0.42;
        App.Portraits.drawGeneralPortrait(ctx, gid, px, py, 44, {
          radius: 6, border: inDep ? '#4ade80' : (isOwn ? '#fde047' : '#64748b'), lineWidth: inDep ? 2 : 1.2,
        });
        ctx.restore();
        ctx.save();
        ctx.textAlign = 'center';
        ctx.fillStyle = inDep ? '#4ade80' : (isOwn ? '#fef3c7' : '#94a3b8');
        ctx.font = 'bold 10.5px "PingFang SC", sans-serif';
        ctx.fillText(gCfg.name, px + 22, py + 57, Math.max(46, genStep));
        ctx.restore();
        App.UI.addHit(px, py, 44, 60, () => App.Main.goScene('roster', { gid }));
        px += Math.max(50, genStep);
      });
      if ((fs.generals || []).length > 6) {
        ctx.save();
        ctx.fillStyle = '#fde68a';
        ctx.font = 'bold 11.5px "PingFang SC", sans-serif';
        ctx.fillText(`等${fs.generals.length}将`, px + 4, py + 28);
        ctx.restore();
      }

      // 下方数值与流派质变特技
      App.UI.drawPanel(ctx, x + 10, y + 103, cw - 20, 88, {
        r: 8, bg: 'rgba(10, 6, 4, 0.72)', border: 'rgba(255,255,255,0.16)', lineWidth: 1,
      });
      ctx.save();
      ctx.textAlign = 'left';
      ctx.fillStyle = '#fde047';
      ctx.font = 'bold 12px "PingFang SC", sans-serif';
      ctx.fillText(`2灵：${formatBonusTags(fs, false).join('·')}  |  4灵：${formatBonusTags(fs, true).join('·')}`, x + 18, y + 122, cw - 36);

      ctx.fillStyle = '#e2e8f0';
      ctx.font = '12px "PingFang SC", sans-serif';
      App.UI.drawWrappedText(ctx, fs.mechDesc || '', x + 18, y + 144, cw - 36, 17, 'left');

      const beastNames = (fs.beasts || []).map((b) => C.BEASTS[b] && C.BEASTS[b].shortName).filter(Boolean).join('/');
      ctx.fillStyle = '#93c5fd';
      ctx.font = '11px "PingFang SC", sans-serif';
      ctx.fillText(`契合圣兽（主战或护法均计+1灵）：${beastNames}`, x + 18, y + 181, cw - 36);
      ctx.restore();
    });
  }

  function drawResonanceTab(ctx, PX, PR, PW) {
    const lb = App.State.getLineupBondSummary ? App.State.getLineupBondSummary() : {};
    const facRes = (App.Config.BONDS && App.Config.BONDS.factionResonance) || [];

    // 当前阵容总加成面板
    App.UI.drawPanel(ctx, PX + 12, 118, PW - 24, 134, { r: 11, bg: '#281509', border: '#facc15', lineWidth: 2 });
    ctx.save();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 16.5px "PingFang SC", serif';
    ctx.fillText('★ 当前出战阵容 · 羁绊与流派总属性汇总', PX + 28, 145);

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
    const colStep = Math.floor((PW - 56) / 5);
    summaryItems.forEach((txt, i) => {
      const sx = PX + 28 + (i % 5) * colStep;
      const sy = 178 + Math.floor(i / 5) * 30;
      ctx.fillStyle = '#86efac';
      ctx.font = 'bold 13.5px "PingFang SC", sans-serif';
      ctx.fillText(txt, sx, sy, colStep - 8);
    });

    const actNames = [
      lb.activeFaction ? `阵营【${lb.activeFaction.name}】` : null,
      ...(lb.activeFourSymbols || []).map((s) => `四象【${s.shortName}${s.isFull ? '·大成' : ''}】`),
      ...(lb.activeBonds || []).map((b) => `羁绊【${b.name}】`),
    ].filter(Boolean);
    ctx.fillStyle = '#fde68a';
    ctx.font = '13px "PingFang SC", sans-serif';
    ctx.fillText(actNames.length ? `已生效词条：${actNames.join('  ·  ')}` : '当前尚未触发阵营共鸣或名将羁绊，可前往「宿命将星谱」一键配队！', PX + 28, 236, PW - 56);
    ctx.restore();

    // 下方：4 档阵营共鸣说明
    facRes.forEach((fr, i) => {
      const y = 264 + i * 64;
      const isAct = lb.activeFaction && lb.activeFaction.id === fr.id;
      App.UI.drawPanel(ctx, PX + 12, y, PW - 24, 56, {
        r: 9, bg: isAct ? '#36200d' : '#fff7e0', border: isAct ? '#4ade80' : '#a16207', lineWidth: isAct ? 2 : 1.2,
      });
      ctx.save();
      ctx.textAlign = 'left';
      ctx.fillStyle = isAct ? '#4ade80' : '#451a03';
      ctx.font = 'bold 15.5px "PingFang SC", serif';
      ctx.fillText(`${isAct ? '★ [生效中] ' : ''}${fr.name}`, PX + 28, y + 23);
      ctx.fillStyle = isAct ? '#fef3c7' : '#78350f';
      ctx.font = '13px "PingFang SC", sans-serif';
      ctx.fillText(fr.desc || '', PX + 28, y + 44, PW - 56);
      ctx.restore();
    });
  }

  function drawCombosTab(ctx, PX, PR, PW, H) {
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
    let fx = PX + 12;
    comboTabs.forEach((ct) => {
      const on = comboCatFilter === ct.id;
      const bw = ct.label.length >= 6 ? 106 : (ct.label.length >= 4 ? 86 : 66);
      App.UI.drawButton(ctx, fx, 116, bw, 28, ct.label, {
        r: 7,
        grad: on ? ['#b45309', '#78350f'] : undefined,
        bg: on ? undefined : '#e5cfa3',
        border: on ? '#fef08a' : '#a16207',
        color: on ? '#fef08a' : '#451a03',
        fontSize: 12.5,
      }, () => { comboCatFilter = ct.id; comboScrollY = 0; });
      fx += bw + 6;
    });

    const list = allList.filter((cs) => {
      if (comboCatFilter === 'active') return cs.active;
      if (comboCatFilter === 'ready') return cs.canAssemble;
      if (comboCatFilter !== 'all') return cs.category === comboCatFilter;
      return true;
    }).sort((a, b) => (b.active ? 2 : (b.canAssemble ? 1 : 0)) - (a.active ? 2 : (a.canAssemble ? 1 : 0)));

    const hintW = PR - 14 - fx;
    if (hintW > 80) {
      ctx.save();
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#78350f';
      ctx.font = 'bold 12px "PingFang SC", sans-serif';
      ctx.fillText(`共 ${list.length} 式 · 上下滑动浏览`, PR - 14, 130, hintW);
      ctx.restore();
    }

    if (!list.length) {
      comboMaxScrollY = 0;
      comboScrollY = 0;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#78350f';
      ctx.font = 'bold 16px "PingFang SC", sans-serif';
      ctx.fillText('当前分类下暂无满足条件的合击无双组合', PX + PW / 2, 320);
      ctx.restore();
      return;
    }

    const clipX = PX + 8;
    const clipY = 150;
    const clipW = PW - 16;
    const clipH = H - clipY - 12;
    const gapX = 12, gapY = 10;
    const scrollPadR = 10;
    const cw = Math.floor((PW - 24 - scrollPadR - gapX) / 2);
    const ch = 166;
    const rowStep = ch + gapY;
    const totalRows = Math.ceil(list.length / 2);
    const totalH = totalRows * rowStep - gapY + 6;
    comboMaxScrollY = Math.max(0, totalH - clipH);
    comboScrollY = Math.max(0, Math.min(comboMaxScrollY, comboScrollY));

    ctx.save();
    ctx.beginPath();
    ctx.rect(clipX, clipY, clipW, clipH);
    ctx.clip();

    const firstRow = Math.max(0, Math.floor((comboScrollY - 4) / rowStep));
    const lastRow = Math.min(totalRows - 1, Math.ceil((comboScrollY + clipH + 4) / rowStep));
    const startIdx = firstRow * 2;
    const endIdx = Math.min(list.length, (lastRow + 1) * 2);

    for (let idx = startIdx; idx < endIdx; idx++) {
      const cs = list[idx];
      const col = idx % 2, row = Math.floor(idx / 2);
      const x = PX + 12 + col * (cw + gapX);
      const y = Math.round(clipY + 2 + row * rowStep - comboScrollY);
      if (y + ch < clipY || y > clipY + clipH) continue;

      App.UI.drawPanel(ctx, x, y, cw, ch, {
        r: 11,
        bg: cs.active ? '#2b1508' : '#fff7e0',
        border: cs.active ? '#fde047' : (cs.canAssemble ? '#16a34a' : '#a16207'),
        lineWidth: cs.active ? 2.2 : 1.5,
      });

      // 标题与阵营角标
      ctx.save();
      App.UI.roundRect(ctx, x + 10, y + 9, 70, 22, 5);
      ctx.fillStyle = cs.bg || '#7c2d12';
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 11px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(cs.tag || '宿命合击', x + 45, y + 20);

      ctx.textAlign = 'left';
      ctx.fillStyle = cs.active ? '#fde047' : '#451a03';
      ctx.font = 'bold 16.5px "PingFang SC", serif';
      ctx.fillText(`${cs.active ? '★ ' : ''}${cs.name}`, x + 88, y + 20, cw - 204);
      ctx.restore();

      if (cs.active) {
        ctx.save();
        App.UI.roundRect(ctx, x + cw - 104, y + 8, 94, 25, 6);
        ctx.fillStyle = '#15803d';
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.font = 'bold 12px "PingFang SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`出战中 ${cs.depHit}/${cs.need}`, x + cw - 57, y + 20.5);
        ctx.restore();
      } else if (cs.canAssemble) {
        const btnY = y + 6;
        const btnVisible = btnY + 28 > clipY && btnY < clipY + clipH;
        App.UI.drawButton(ctx, x + cw - 106, btnY, 96, 28, '⚡一键上阵', {
          r: 6, grad: ['#16a34a', '#15803d'], border: '#bbf7d0', fontSize: 12,
        }, btnVisible ? () => quickDeployGroup(cs.generals) : null);
      } else {
        ctx.save();
        ctx.textAlign = 'right';
        ctx.fillStyle = '#9a3412';
        ctx.font = 'bold 12px "PingFang SC", sans-serif';
        ctx.fillText(`已募 ${cs.ownHit}/${cs.need}`, x + cw - 14, y + 23);
        ctx.restore();
      }

      // 宿命将领头像列
      (cs.generals || []).forEach((gid, gi) => {
        const gCfg = C.GENERALS[gid];
        if (!gCfg) return;
        const gx = x + 12 + gi * 70;
        const gy = y + 36;
        const isDep = depSet.has(gid);
        const isOwn = usableSet.has(gid);
        ctx.save();
        if (!isOwn) ctx.globalAlpha = 0.42;
        App.Portraits.drawGeneralPortrait(ctx, gid, gx, gy, 46, {
          radius: 7,
          border: isDep ? '#4ade80' : (isOwn ? '#f59e0b' : '#78716c'),
          lineWidth: isDep ? 2.2 : 1.4,
        });
        ctx.restore();
        ctx.save();
        ctx.textAlign = 'center';
        ctx.fillStyle = cs.active ? (isDep ? '#86efac' : '#fde68a') : (isOwn ? '#451a03' : '#78716c');
        ctx.font = 'bold 11.5px "PingFang SC", sans-serif';
        ctx.fillText(gCfg.name, gx + 23, gy + 58, 66);
        ctx.restore();
      });

      // 合击无双技详情描述
      ctx.save();
      ctx.textAlign = 'left';
      ctx.fillStyle = cs.active ? '#fef3c7' : '#57301a';
      ctx.font = '12px "PingFang SC", sans-serif';
      App.UI.drawWrappedText(ctx, cs.desc || '', x + 12, y + 114, cw - 24, 17, 'left');
      ctx.restore();
    }
    ctx.restore();

    if (comboMaxScrollY > 0) {
      const trackX = PR - 12;
      const trackY = clipY + 4;
      const trackH = clipH - 8;
      const thumbH = Math.max(30, Math.round((clipH / totalH) * trackH));
      const thumbY = trackY + Math.round((comboScrollY / comboMaxScrollY) * (trackH - thumbH));
      ctx.save();
      ctx.fillStyle = 'rgba(92, 44, 22, 0.22)';
      App.UI.roundRect(ctx, trackX, trackY, 5, trackH, 2.5);
      ctx.fill();
      ctx.fillStyle = '#9a3412';
      App.UI.roundRect(ctx, trackX, thumbY, 5, thumbH, 2.5);
      ctx.fill();
      ctx.restore();
    }
  }

  function render(ctx) {
    const W = App.Platform.LOGICAL_W, H = App.Platform.LOGICAL_H;
    const safe = App.UI.getSafeInsets ? App.UI.getSafeInsets() : { panelLeft: 12, panelRight: W - 12 };
    const PX = safe.panelLeft;
    const PR = safe.panelRight;
    const PW = PR - PX;

    ctx.fillStyle = '#c8ad78';
    App.Platform.fillScreen(ctx);
    App.Scenes.map.drawTopBar(ctx);

    App.UI.drawPanel(ctx, PX, 56, PW, H - 62, { r: 12, bg: '#f4e6c4', border: '#7c4a21', lineWidth: 2 });
    App.UI.drawPanel(ctx, PX + 8, 64, PW - 16, 44, { r: 10, bg: '#451a03', border: '#d4a34b', lineWidth: 1.8 });
    App.UI.drawCloseButton(ctx, PR - 48, 69, 34, () => App.Main.goScene('map'));

    const topTabs = [
      { id: 'bonds', label: '📜 宿命将星谱' },
      { id: 'combos', label: '⚔ 合击无双谱' },
      { id: 'symbols', label: '☯ 四象流派谱' },
      { id: 'resonance', label: '⚑ 阵营共鸣' },
    ];
    const goRosterW = 118;
    const tabAreaW = PW - 24 - goRosterW - 48;
    const tabWidth = tabAreaW / topTabs.length;
    topTabs.forEach((t, i) => {
      const on = tab === t.id;
      App.UI.drawButton(ctx, PX + 16 + i * tabWidth, 69, tabWidth - 8, 34, t.label, {
        r: 7,
        grad: on ? ['#d97706', '#92400e'] : ['#5c2c16', '#3b1d0e'],
        border: on ? '#fef08a' : '#a16207',
        fontSize: 13.5,
      }, () => { tab = t.id; });
    });

    App.UI.drawButton(ctx, PR - 56 - goRosterW, 69, goRosterW, 34, '前往名将营 ▶', {
      r: 7, grad: ['#0369a1', '#0c4a6e'], border: '#bae6fd', fontSize: 13,
    }, () => App.Main.goScene('roster'));

    if (tab === 'combos') drawCombosTab(ctx, PX, PR, PW, H);
    else if (tab === 'symbols') drawFourSymbolsTab(ctx, PX, PR, PW);
    else if (tab === 'resonance') drawResonanceTab(ctx, PX, PR, PW);
    else drawBondsTab(ctx, PX, PR, PW, H);
  }

  App.Scenes = App.Scenes || {};
  App.Scenes.bond = { enter, render, onDrag };
})(typeof globalThis !== 'undefined' ? globalThis : window);
