(function (root) {
  const App = (root.SiXiang = root.SiXiang || {});

  /**
   * 神兵锻器坊 · 六大独立分殿（左宽网格 5×3 + 右侧紧凑精炼台）：
   * 1. 强化  2. 升星  3. 合成  4. 进阶  5. 洗炼  6. 法宝
   * 所有数值计算与存档变更均通过服务端权威接口执行。
   */
  const TABS = [
    { id: 'enhance', label: '强化', title: '赤焰淬火 · 精炼兵甲', accent: '#f97316', grad: ['#c2410c', '#7c2d12'] },
    { id: 'star', label: '升星', title: '紫微引魂 · 七曜铭星', accent: '#d4a34b', grad: ['#b45309', '#78350f'] },
    { id: 'synth', label: '合成', title: '乾坤熔炉 · 三合升品', accent: '#fbbf24', grad: ['#b45309', '#78350f'] },
    { id: 'advance', label: '进阶', title: '九霄破障 · 神兵晋阶', accent: '#38bdf8', grad: ['#0369a1', '#0c4a6e'] },
    { id: 'reforge', label: '洗炼', title: '翠玉雕纹 · 灵石洗炼', accent: '#34d399', grad: ['#047857', '#064e3b'] },
    { id: 'artifact', label: '法宝', title: '四象万宝 · 镇军圣器', accent: '#f87171', grad: ['#b91c1c', '#7f1d1d'] },
  ];

  const FILTERS = [
    { id: 'all', label: '全部' },
    { id: 'worn', label: '穿戴中' },
    { id: 'idle', label: '闲置' },
    { id: 'beast', label: '兽装' },
  ];

  const TIER_NAMES = ['凡品胚器', '壹阶·百炼', '贰阶·天工', '叁阶·鬼神', '肆阶·无双'];
  const AFFIX_META = {
    atk: { name: '锋锐 · 武力', unit: '', max: { blue: 20, purple: 38, gold: 64, red: 96 } },
    valor: { name: '神勇 · 武力', unit: '', max: { blue: 24, purple: 44, gold: 72, red: 108 } },
    hp: { name: '固本 · 气血', unit: '', max: { blue: 150, purple: 280, gold: 500, red: 780 } },
    vitality: { name: '磐石 · 气血', unit: '', max: { blue: 185, purple: 330, gold: 560, red: 860 } },
    def: { name: '玄甲 · 防御', unit: '', max: { blue: 13, purple: 26, gold: 45, red: 70 } },
    crit: { name: '破军 · 暴击', unit: '%', isPct: true, max: { blue: 0.015, purple: 0.028, gold: 0.046, red: 0.070 } },
    critDmg: { name: '破煞 · 暴伤', unit: '%', isPct: true, max: { blue: 0.045, purple: 0.085, gold: 0.140, red: 0.200 } },
    lifesteal: { name: '嗜血 · 吸血', unit: '%', isPct: true, max: { blue: 0.018, purple: 0.032, gold: 0.050, red: 0.075 } },
    dmgReduce: { name: '不动 · 免伤', unit: '%', isPct: true, max: { blue: 0.018, purple: 0.032, gold: 0.050, red: 0.072 } },
    skillDmg: { name: '天威 · 技伤', unit: '%', isPct: true, max: { blue: 0.032, purple: 0.060, gold: 0.095, red: 0.145 } },
  };
  const AFFIX_QUAL = {
    blue: { label: '凡品', color: '#38bdf8', bg: 'rgba(14, 116, 144, 0.28)', border: '#0284c7' },
    purple: { label: '灵品', color: '#fde68a', bg: 'rgba(180, 120, 45, 0.28)', border: '#c27820' },
    gold: { label: '仙品', color: '#fde047', bg: 'rgba(180, 83, 9, 0.34)', border: '#f59e0b' },
    red: { label: '绝世', color: '#fca5a5', bg: 'rgba(185, 28, 28, 0.38)', border: '#ef4444' },
  };
  const QUAL_COLOR = { blue: '#38bdf8', purple: '#d4a34b', gold: '#facc15' };

  const COLS = 4;
  const ROWS = 3;
  const PER_PAGE = COLS * ROWS; // 4列 × 3行 = 宽敞大卡
  let LEFT_X = 24, PANE_Y = 120, LEFT_W = 540, PANE_H = 402;
  let RIGHT_X = 574, RIGHT_W = 362;

  const ART_FILTERS = [
    { id: 'all', label: '全部' },
    { id: 'blue', label: '精良' },
    { id: 'purple', label: '史诗' },
    { id: 'gold', label: '至宝' },
    { id: 'owned', label: '已炼化' },
  ];
  let activeTab = 'enhance';
  let filterMode = 'all';
  let page = 0;
  let artFilter = 'all';
  let artPage = 0;
  let selectedUid = null;
  let synthUids = [];
  let lastForgedEquip = null;
  let selectedArtifactId = null;
  let flashTimer = 0;

  function enter(params) {
    if (params && params.tab && TABS.some((t) => t.id === params.tab)) activeTab = params.tab;
    page = 0;
    lastForgedEquip = null;
  }

  function update(dt) {
    if (flashTimer > 0) flashTimer = Math.max(0, flashTimer - dt);
  }

  function triggerFlash() {
    flashTimer = 0.75;
  }

  function switchTab(tabId) {
    if (activeTab === tabId) return;
    activeTab = tabId;
    page = 0;
    lastForgedEquip = null;
  }

  // ---------------------------------------------------------------- 通用装饰绘制

  function drawCornerOrnaments(ctx, x, y, w, h, color) {
    const s = 10;
    ctx.save();
    ctx.strokeStyle = color || 'rgba(250, 204, 21, 0.55)';
    ctx.lineWidth = 1.5;
    const corners = [
      [x + 5, y + 5, 1, 1],
      [x + w - 5, y + 5, -1, 1],
      [x + 5, y + h - 5, 1, -1],
      [x + w - 5, y + h - 5, -1, -1],
    ];
    corners.forEach(([cx, cy, dx, dy]) => {
      ctx.beginPath();
      ctx.moveTo(cx, cy + dy * s);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx + dx * s, cy);
      ctx.stroke();
    });
    ctx.restore();
  }

  function drawStageBox(ctx, x, y, w, h, topBg, botBg, borderCol) {
    ctx.save();
    App.UI.roundRect(ctx, x, y, w, h, 12);
    const g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, topBg);
    g.addColorStop(1, botBg);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = borderCol || '#b45309';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    App.UI.roundRect(ctx, x + 3, y + 3, w - 6, h - 6, 9);
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.16)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
    drawCornerOrnaments(ctx, x + 2, y + 2, w - 4, h - 4, borderCol);
  }

  // 古风三国鎏金印章徽记（替代违和的扁平彩色小图标）
  function drawTabGlyph(ctx, id, cx, cy, col, active) {
    const GLYPHS = {
      enhance: '淬',
      star: '星',
      synth: '熔',
      advance: '破',
      reforge: '炼',
      artifact: '宝',
    };
    const ch = GLYPHS[id] || '锻';
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, 11.5, 0, Math.PI * 2);
    const bg = ctx.createRadialGradient(cx, cy - 3, 2, cx, cy, 12);
    bg.addColorStop(0, active ? '#9a3412' : '#4a2511');
    bg.addColorStop(1, active ? '#451a03' : '#241007');
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.strokeStyle = active ? '#fde047' : '#b4823c';
    ctx.lineWidth = active ? 1.6 : 1.2;
    ctx.stroke();

    ctx.fillStyle = active ? '#fef08a' : '#e7c888';
    ctx.font = 'bold 12px "STKaiti", "PingFang SC", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(ch, cx, cy + 0.5);
    ctx.restore();
  }

  function drawArtifactIcon(ctx, art, x, y, size, opts) {
    const o = opts || {};
    const qCol = QUAL_COLOR[art.quality] || '#facc15';
    const r = o.radius != null ? o.radius : 8;
    ctx.save();
    App.UI.roundRect(ctx, x, y, size, size, r);
    ctx.clip();
    ctx.fillStyle = '#2a1208';
    ctx.fillRect(x, y, size, size);
    const img = App.Assets.get(art.imgKey);
    if (img) ctx.drawImage(img, x, y, size, size);
    else if (App.Assets.isLoading && App.Assets.isLoading(art.imgKey) && App.UI.drawSpinner) {
      App.UI.drawSpinner(ctx, x + size / 2, y + size / 2, Math.min(10, size * 0.2), qCol);
    } else {
      const g = ctx.createRadialGradient(x + size / 2, y + size / 2, 4, x + size / 2, y + size / 2, size * 0.65);
      g.addColorStop(0, qCol);
      g.addColorStop(1, '#1c0a05');
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = g;
      ctx.fillRect(x, y, size, size);
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#fef08a';
      ctx.font = `bold ${Math.max(11, Math.round(size * 0.28))}px "PingFang SC", serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(art.name || '法宝').slice(0, 2), x + size / 2, y + size / 2);
    }
    ctx.restore();

    ctx.save();
    App.UI.roundRect(ctx, x, y, size, size, r);
    ctx.strokeStyle = o.border || qCol;
    ctx.lineWidth = o.lineWidth || 1.8;
    ctx.stroke();
    ctx.restore();
  }

  function ownerLabel(eq) {
    const C = App.Config;
    const st = App.State.get();
    if (eq.equippedBy) return (C.GENERALS[eq.equippedBy] || {}).name || '名将';
    if (eq.equippedByBeast) {
      return C.getBeastDisplayName
        ? C.getBeastDisplayName(eq.equippedByBeast, st.ownedBeasts && st.ownedBeasts[eq.equippedByBeast], true)
        : ((C.BEASTS[eq.equippedByBeast] || {}).shortName || '神兽');
    }
    return '';
  }

  function previewEquipBonus(eq, nextEn, nextStar, nextAdv) {
    return App.Config.getEquipBonus({
      tplId: eq.tplId,
      enhance: nextEn != null ? nextEn : (eq.enhance || 0),
      star: nextStar != null ? nextStar : (eq.star || 0),
      advance: nextAdv != null ? nextAdv : (eq.advance || 0),
      affixes: eq.affixes || [],
    });
  }

  // ---------------------------------------------------------------- 左侧通用 5×3 紧凑装备选择栏

  function getFilteredInventory(st) {
    const C = App.Config;
    return (st.inventory || []).filter((e) => {
      const tpl = C.EQUIP_TEMPLATES[e.tplId];
      if (!tpl) return false;
      const worn = !!(e.equippedBy || e.equippedByBeast);
      if (filterMode === 'worn') return worn;
      if (filterMode === 'idle') return !worn;
      if (filterMode === 'beast') return !!tpl.isBeastEquip;
      return true;
    });
  }

  function renderEquipListPane(ctx, st, modeAccent) {
    const C = App.Config;
    const px = LEFT_X, py = PANE_Y, pw = LEFT_W, ph = PANE_H;
    drawStageBox(ctx, px, py, pw, ph, '#28150b', '#190c06', '#92400e');

    // 顶部筛选胶囊栏（大号按钮，全宽自适应）
    const fGap = 8;
    const fW = Math.floor((pw - 24 - fGap * (FILTERS.length - 1)) / FILTERS.length);
    FILTERS.forEach((f, i) => {
      const fx = px + 12 + i * (fW + fGap), fy = py + 9, fh = 30;
      const on = filterMode === f.id;
      App.UI.drawButton(ctx, fx, fy, fW, fh, f.label, {
        r: 14,
        grad: on ? ['#d97706', '#92400e'] : ['#3b1f10', '#271309'],
        border: on ? '#fef08a' : '#78350f',
        color: on ? '#fffbeb' : '#d6c4a8',
        fontSize: 13,
      }, () => { filterMode = f.id; page = 0; });
    });

    const list = getFilteredInventory(st);
    const maxPage = Math.max(0, Math.ceil(list.length / PER_PAGE) - 1);
    page = Math.min(page, maxPage);

    let sel = list.find((e) => e.uid === selectedUid);
    if (!sel && list.length) {
      sel = list[page * PER_PAGE] || list[0];
      selectedUid = sel.uid;
    }

    if (!list.length) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#d6c4a8';
      ctx.font = 'bold 14px "PingFang SC", sans-serif';
      ctx.fillText('当前分类下暂无装备', px + pw / 2, py + 195);
      ctx.font = '12px "PingFang SC", sans-serif';
      ctx.fillStyle = '#a89070';
      ctx.fillText('可切换上方筛选，或前往九州征战获取神兵', px + pw / 2, py + 222);
      ctx.restore();
      return null;
    }

    const colGap = 8;
    const rowGap = 7;
    const cw = Math.floor((pw - 24 - colGap * (COLS - 1)) / COLS);
    const ch = 102;
    const iconSz = 50;

    list.slice(page * PER_PAGE, (page + 1) * PER_PAGE).forEach((eq, i) => {
      const col = i % COLS, row = Math.floor(i / COLS);
      const cx = px + 12 + col * (cw + colGap), cy = py + 46 + row * (ch + rowGap);
      const tpl = C.EQUIP_TEMPLATES[eq.tplId];
      const qCol = QUAL_COLOR[tpl.quality] || '#38bdf8';
      const on = eq.uid === selectedUid;
      const owner = ownerLabel(eq);

      App.UI.drawPanel(ctx, cx, cy, cw, ch, {
        r: 9,
        bg: on ? '#4a2511' : '#241209',
        border: on ? '#fde047' : qCol,
        lineWidth: on ? 2.4 : 1.4,
      });

      App.Sprites.drawEquipIcon(ctx, eq.tplId, cx + Math.round((cw - iconSz) / 2), cy + 5, iconSz, {
        radius: 8, border: on ? '#fef08a' : qCol, lineWidth: on ? 2 : 1.4,
      });

      // 右上角模式专属角标（0 级/0 星/0 阶不显示冗余 +0）
      let badgeVal = eq.enhance || 0;
      let badge = '+' + badgeVal;
      if (activeTab === 'star') { badgeVal = eq.star || 0; badge = badgeVal + '★'; }
      else if (activeTab === 'advance') { badgeVal = eq.advance || 0; badge = badgeVal + '阶'; }
      if (activeTab !== 'reforge' && badgeVal > 0) {
        ctx.save();
        ctx.font = 'bold 10px "PingFang SC", sans-serif';
        const bw = Math.max(26, Math.ceil(ctx.measureText(badge).width) + 8);
        ctx.fillStyle = 'rgba(15, 7, 3, 0.90)';
        App.UI.roundRect(ctx, cx + cw - bw - 4, cy + 4, bw, 16, 4);
        ctx.fill();
        ctx.strokeStyle = modeAccent;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = '#fef08a';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(badge, cx + cw - bw / 2 - 4, cy + 12);
        ctx.restore();
      }

      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = on ? '#fef9c3' : '#f3e5c3';
      ctx.font = 'bold 12px "PingFang SC", sans-serif';
      ctx.fillText(tpl.name.slice(0, 7), cx + cw / 2, cy + 68, cw - 10);

      if (activeTab === 'reforge') {
        const affs = eq.affixes || [];
        for (let k = 0; k < 3; k++) {
          const af = affs[k];
          const dotX = cx + cw / 2 - 14 + k * 14, dotY = cy + 77;
          ctx.beginPath();
          ctx.arc(dotX, dotY, 4, 0, Math.PI * 2);
          ctx.fillStyle = af ? (AFFIX_QUAL[af.quality] || AFFIX_QUAL.blue).color : '#44403c';
          ctx.fill();
          ctx.strokeStyle = '#0c0a09';
          ctx.lineWidth = 0.9;
          ctx.stroke();
        }
      } else {
        const parts = [];
        if ((eq.enhance || 0) > 0) parts.push('+' + eq.enhance);
        if ((eq.star || 0) > 0) parts.push(eq.star + '★');
        if ((eq.advance || 0) > 0) parts.push(eq.advance + '阶');
        ctx.fillStyle = parts.length ? '#fbbf24' : '#b8a082';
        ctx.font = '10px "PingFang SC", sans-serif';
        ctx.fillText(parts.length ? parts.join(' · ') : ((C.QUALITIES[tpl.quality] || {}).name || '神兵'), cx + cw / 2, cy + 80, cw - 10);
      }

      ctx.fillStyle = owner ? 'rgba(21, 128, 61, 0.44)' : 'rgba(68, 64, 60, 0.40)';
      App.UI.roundRect(ctx, cx + 8, cy + 84, cw - 16, 15, 4);
      ctx.fill();
      ctx.fillStyle = owner ? '#86efac' : '#b8b0a4';
      ctx.font = 'bold 10px "PingFang SC", sans-serif';
      ctx.fillText(owner ? `${owner} 装备` : '闲置在库', cx + cw / 2, cy + 95, cw - 20);
      ctx.restore();

      App.UI.addHit(cx, cy, cw, ch, () => { selectedUid = eq.uid; });
    });

    const fy = py + ph - 32;
    App.UI.drawPagination(ctx, px + 12, fy, pw - 24, 26, page, maxPage + 1, (p) => {
      page = p;
      selectedUid = null;
    }, { bg: '#451a03', border: '#d97706' });

    return sel;
  }

  function renderEmptyRight(ctx, rx, ry, rw, rh, tip) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 14px "PingFang SC", serif';
    ctx.fillText(tip || '请先在左侧选择一件神兵防具', rx + rw / 2, ry + rh / 2);
    ctx.restore();
  }

  // 紧凑型四维属性对比网格（2×2）
  function drawStatCompareGrid(ctx, x, y, w, curB, nextB, isMax, accentCol) {
    const items = [
      { label: '武力', c: curB.atk, n: nextB.atk, unit: '' },
      { label: '气血', c: curB.hp, n: nextB.hp, unit: '' },
      { label: '防御', c: curB.def, n: nextB.def, unit: '' },
      { label: '暴击', c: +(curB.crit * 100).toFixed(1), n: +(nextB.crit * 100).toFixed(1), unit: '%' },
    ];
    const cw = Math.floor((w - 8) / 2), ch = 36;
    items.forEach((it, i) => {
      const ix = x + (i % 2) * (cw + 8), iy = y + Math.floor(i / 2) * (ch + 6);
      App.UI.drawPanel(ctx, ix, iy, cw, ch, { r: 7, bg: 'rgba(15, 8, 4, 0.62)', border: 'rgba(245, 158, 11, 0.32)', lineWidth: 1 });
      ctx.save();
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#d6c4a8';
      ctx.font = '10.5px "PingFang SC", sans-serif';
      ctx.fillText(it.label, ix + 9, iy + ch / 2);

      ctx.textAlign = 'right';
      const diff = +(it.n - it.c).toFixed(1);
      if (isMax) {
        ctx.fillStyle = '#fde047';
        ctx.font = 'bold 11px "PingFang SC", sans-serif';
        ctx.fillText(`+${it.c}${it.unit} (满)`, ix + cw - 9, iy + ch / 2, cw - 38);
      } else {
        const gainStr = diff > 0 ? `(+${diff}${it.unit})` : '';
        ctx.font = 'bold 10.5px "PingFang SC", sans-serif';
        const gainW = gainStr ? ctx.measureText(gainStr).width + 3 : 0;
        ctx.fillStyle = '#fef3c7';
        ctx.fillText(`+${it.c}→+${it.n}${it.unit}`, ix + cw - 8 - gainW, iy + ch / 2, cw - 38 - gainW);
        if (gainStr) {
          ctx.fillStyle = accentCol || '#4ade80';
          ctx.fillText(gainStr, ix + cw - 8, iy + ch / 2);
        }
      }
      ctx.restore();
    });
  }

  // ================================================================ 1. 强化专页：紧凑铁砧台

  function renderEnhancePage(ctx, st, time) {
    const sel = renderEquipListPane(ctx, st, '#f97316');
    const rx = RIGHT_X, ry = PANE_Y, rw = RIGHT_W, rh = PANE_H;
    drawStageBox(ctx, rx, ry, rw, rh, '#2d1209', '#160804', '#ea580c');
    if (!sel) return renderEmptyRight(ctx, rx, ry, rw, rh);

    const C = App.Config, F = C.FORGE, P = C.PARAMS;
    const tpl = C.EQUIP_TEMPLATES[sel.tplId], q = C.QUALITIES[tpl.quality] || {};
    const en = sel.enhance || 0, maxEn = P.equipEnhanceMax || 30, isMax = en >= maxEn;
    const curB = C.getEquipBonus(sel);
    const nextB = isMax ? curB : previewEquipBonus(sel, en + 1, null, null);

    const icX = rx + 18, icY = ry + 18, icSz = 60;
    ctx.save();
    const pulse = 0.85 + Math.sin(time * 3.5) * 0.15;
    const ember = ctx.createRadialGradient(icX + icSz / 2, icY + icSz / 2, 6, icX + icSz / 2, icY + icSz / 2, 46);
    ember.addColorStop(0, `rgba(249, 115, 22, ${0.46 * pulse})`);
    ember.addColorStop(1, 'rgba(249, 115, 22, 0)');
    ctx.fillStyle = ember;
    ctx.beginPath(); ctx.arc(icX + icSz / 2, icY + icSz / 2, 46, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    App.Sprites.drawEquipIcon(ctx, sel.tplId, icX, icY, icSz, { radius: 9, border: QUAL_COLOR[tpl.quality] || '#fb923c', lineWidth: 2 });

    const tx = icX + icSz + 12, tw = rw - (icSz + 46);
    ctx.save();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 16.5px "PingFang SC", serif';
    ctx.fillText(en > 0 ? `${tpl.name}  +${en}` : tpl.name, tx, ry + 34, tw);

    ctx.fillStyle = '#fdba74';
    ctx.font = '11px "PingFang SC", sans-serif';
    const owner = ownerLabel(sel);
    ctx.fillText(`${q.name || '神兵'}${tpl.setName ? ' · ' + tpl.setName : ''}${owner ? ' · ' + owner : ''}`, tx, ry + 52, tw);

    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 10.5px "PingFang SC", sans-serif';
    const stepAdv = F.advanceEnhanceStep || 5;
    const nextGate = Math.min(maxEn, (Math.floor(en / stepAdv) + 1) * stepAdv);
    ctx.fillText(`淬火 +${en}/${maxEn}（下重破阶门槛 +${nextGate}）`, tx, ry + 69, tw);
    ctx.restore();

    App.UI.drawBar(ctx, tx, ry + 76, tw, 8, en / Math.max(1, maxEn), '#f97316', '#291007');

    ctx.save();
    ctx.fillStyle = '#fed7aa';
    ctx.font = 'bold 11px "PingFang SC", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('✦ 淬火跃升预览（每级基础 +14%，暴击 +4%）', rx + 16, ry + 108, rw - 32);
    ctx.restore();

    drawStatCompareGrid(ctx, rx + 16, ry + 118, rw - 32, curB, nextB, isMax, '#4ade80');

    // 套装/散件简述信息框（自动换行大字号，绝不横向挤压变形）
    App.UI.drawPanel(ctx, rx + 16, ry + 206, rw - 32, 56, { r: 8, bg: 'rgba(18, 8, 4, 0.55)', border: 'rgba(180, 83, 9, 0.45)', lineWidth: 1 });
    ctx.save();
    ctx.textAlign = 'left';
    if (tpl.setId && C.EQUIP_SETS && C.EQUIP_SETS[tpl.setId]) {
      const sCfg = C.EQUIP_SETS[tpl.setId];
      ctx.fillStyle = '#fde047';
      ctx.font = 'bold 12px "PingFang SC", sans-serif';
      ctx.fillText(`套装【${sCfg.name}】`, rx + 26, ry + 224, rw - 52);
      ctx.fillStyle = '#f3e5c3';
      ctx.font = '11px "PingFang SC", sans-serif';
      App.UI.drawWrappedText(ctx, sCfg.bonuses.map((b) => b.desc).join(' · '), rx + 26, ry + 240, rw - 52, 14.5, 'left');
    } else {
      ctx.fillStyle = '#fde68a';
      ctx.font = 'bold 12px "PingFang SC", sans-serif';
      ctx.fillText('★ 散件传世名器 · 无需凑套直接生效高额白值', rx + 26, ry + 224, rw - 52);
      ctx.fillStyle = '#f3e5c3';
      ctx.font = '11px "PingFang SC", sans-serif';
      App.UI.drawWrappedText(ctx, tpl.desc || '百炼精钢锻打，沙场利器', rx + 26, ry + 240, rw - 52, 14.5, 'left');
    }
    ctx.restore();

    const cost1 = App.State.getCost('enhance', en);
    const steps5 = Math.min(5, maxEn - en);
    let cost5 = 0;
    for (let k = 0; k < steps5; k++) cost5 += App.State.getCost('enhance', en + k);

    App.UI.drawPanel(ctx, rx + 16, ry + 268, rw - 32, 34, { r: 7, bg: 'rgba(12, 5, 2, 0.65)', border: '#7c2d12', lineWidth: 1 });
    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 11px "PingFang SC", sans-serif';
    ctx.fillText(`单次消耗：${isMax ? '-' : cost1 + ' 铜钱'}`, rx + 26, ry + 285);
    ctx.textAlign = 'right';
    ctx.fillStyle = st.gold >= cost1 ? '#86efac' : '#fca5a5';
    ctx.fillText(`库藏：${st.gold}`, rx + rw - 26, ry + 285);
    ctx.restore();

    const btnY = ry + 316, btnW = Math.floor((rw - 42) / 2), btnH = 48;
    App.UI.drawButton(ctx, rx + 16, btnY, btnW, btnH, isMax ? '已达满级' : '淬火强化 +1', {
      r: 9,
      grad: ['#ea580c', '#9a3412'],
      border: '#fef08a',
      fontSize: 13.5,
      subText: isMax ? undefined : `耗 ${cost1} 铜钱`,
      disabled: isMax || App.State.isBusy(),
    }, () => App.State.enhanceEquip(sel.uid, 1).then((r) => { if (r.ok) triggerFlash(); }));

    App.UI.drawButton(ctx, rx + 26 + btnW, btnY, btnW, btnH, isMax ? '神兵圆满' : `连锤精炼 +${steps5}`, {
      r: 9,
      grad: ['#d97706', '#78350f'],
      border: '#fde047',
      fontSize: 13.5,
      subText: isMax ? undefined : `共耗 ${cost5} 铜钱`,
      disabled: isMax || App.State.isBusy(),
    }, () => App.State.enhanceEquip(sel.uid, 5).then((r) => { if (r.ok) triggerFlash(); }));
  }

  // ================================================================ 2. 升星专页：紫微七曜观星台

  function renderStarPage(ctx, st, time) {
    const sel = renderEquipListPane(ctx, st, '#d4a34b');
    const rx = RIGHT_X, ry = PANE_Y, rw = RIGHT_W, rh = PANE_H;
    drawStageBox(ctx, rx, ry, rw, rh, '#24140a', '#140b06', '#c27820');
    if (!sel) return renderEmptyRight(ctx, rx, ry, rw, rh);

    const C = App.Config, F = C.FORGE;
    const tpl = C.EQUIP_TEMPLATES[sel.tplId];
    const star = sel.star || 0, maxStar = F.starMax || 5, isMax = star >= maxStar;
    const starMult = Math.round((F.starStatMult || 0.12) * 100);
    const curB = C.getEquipBonus(sel);
    const nextB = isMax ? curB : previewEquipBonus(sel, null, star + 1, null);

    ctx.save();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fef3c7';
    ctx.font = 'bold 15px "PingFang SC", serif';
    ctx.fillText(`${tpl.name} · 星魂第 ${star} 重`, rx + 16, ry + 30, rw - 32);
    ctx.fillStyle = '#fde68a';
    ctx.font = '10.5px "PingFang SC", sans-serif';
    ctx.fillText(`每点亮 1 星基础攻防血 +${starMult}%（当前累计 +${star * starMult}%）`, rx + 16, ry + 49, rw - 32);
    ctx.restore();

    const cx = rx + 86, cy = ry + 154, ringR = 54;
    ctx.save();
    const aura = ctx.createRadialGradient(cx, cy, 8, cx, cy, ringR + 18);
    aura.addColorStop(0, 'rgba(168, 85, 247, 0.42)');
    aura.addColorStop(1, 'rgba(168, 85, 247, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath(); ctx.arc(cx, cy, ringR + 18, 0, Math.PI * 2); ctx.fill();

    ctx.strokeStyle = 'rgba(216, 180, 254, 0.30)';
    ctx.lineWidth = 1.1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.arc(cx, cy, ringR, time * 0.25, time * 0.25 + Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);

    const pts = [];
    for (let i = 0; i < maxStar; i++) {
      const ang = -Math.PI / 2 + (i * 2 * Math.PI) / maxStar;
      pts.push({ x: cx + Math.cos(ang) * ringR, y: cy + Math.sin(ang) * ringR });
    }
    ctx.lineWidth = 1.4;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      ctx.strokeStyle = i < star ? '#facc15' : 'rgba(147, 51, 234, 0.35)';
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    ctx.restore();

    App.Sprites.drawEquipIcon(ctx, sel.tplId, cx - 23, cy - 23, 46, { radius: 8, border: '#fde68a', lineWidth: 2 });

    pts.forEach((p, idx) => {
      const lit = idx < star;
      const isNext = idx === star;
      ctx.save();
      ctx.beginPath();
      ctx.arc(p.x, p.y, lit ? 10 : 8.5, 0, Math.PI * 2);
      ctx.fillStyle = lit ? '#b45309' : (isNext ? '#451a03' : '#1e1b2e');
      ctx.fill();
      ctx.strokeStyle = lit ? '#fde047' : (isNext ? '#d4a34b' : '#6b7280');
      ctx.lineWidth = lit ? 1.8 : 1.2;
      ctx.stroke();
      drawTabGlyph(ctx, 'star', p.x, p.y, lit ? '#fde047' : (isNext ? '#fde68a' : '#6b7280'));
      ctx.restore();
    });

    const sx = rx + 166, sy = ry + 68, sw = rw - 182;
    App.UI.drawPanel(ctx, sx, sy, sw, 172, { r: 9, bg: 'rgba(24, 12, 6, 0.75)', border: '#b45309', lineWidth: 1.3 });
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 11.5px "PingFang SC", sans-serif';
    ctx.fillText(isMax ? '★ 五曜星魂圆满 ★' : `${star}★ ──▶ ${star + 1}★ (+${(star + 1) * starMult}%)`, sx + sw / 2, sy + 22, sw - 16);

    const rows = [
      ['武力', curB.atk, nextB.atk],
      ['气血', curB.hp, nextB.hp],
      ['防御', curB.def, nextB.def],
      ['暴击', +(curB.crit * 100).toFixed(1) + '%', +(nextB.crit * 100).toFixed(1) + '%'],
    ];
    rows.forEach(([lbl, cv, nv], i) => {
      const ryRow = sy + 48 + i * 30;
      ctx.fillStyle = 'rgba(88, 28, 135, 0.28)';
      App.UI.roundRect(ctx, sx + 8, ryRow - 11, sw - 16, 23, 5);
      ctx.fill();
      ctx.textAlign = 'left';
      ctx.fillStyle = '#fde68a';
      ctx.font = '11px "PingFang SC", sans-serif';
      ctx.fillText(lbl, sx + 15, ryRow + 4);
      ctx.textAlign = 'right';
      ctx.fillStyle = isMax ? '#fde047' : '#86efac';
      ctx.font = 'bold 11px "PingFang SC", sans-serif';
      ctx.fillText(isMax ? `+${cv}` : `+${cv}→+${nv}`, sx + sw - 14, ryRow + 4, sw - 52);
    });
    ctx.restore();

    const silkCount = App.State.getItemCountByCat('silk');
    const needGold = (F.starGoldBase || 600) * (star + 1);
    const rawSoul = (F.starSoulBase || 40) * (star + 1);
    const needSoul = silkCount > 0 ? Math.max(0, rawSoul - (F.starSilkSaveSoul || 15)) : rawSoul;
    App.UI.drawPanel(ctx, rx + 16, ry + 260, rw - 32, 34, { r: 7, bg: 'rgba(24, 12, 6, 0.75)', border: '#92400e', lineWidth: 1 });
    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = 'bold 10.5px "PingFang SC", sans-serif';
    ctx.fillStyle = st.gold >= needGold ? '#fde68a' : '#fca5a5';
    ctx.fillText(`铜钱：${isMax ? '-' : needGold} (存${st.gold})`, rx + 24, ry + 277, 150);
    ctx.textAlign = 'right';
    ctx.fillStyle = st.soul >= needSoul ? '#fde68a' : '#fca5a5';
    ctx.fillText(`将魂：${isMax ? '-' : needSoul}${!isMax && silkCount > 0 ? '(锦抵)' : ''} (存${st.soul})`, rx + rw - 24, ry + 277, 162);
    ctx.restore();

    App.UI.drawButton(ctx, rx + 16, ry + 312, rw - 32, 50, isMax ? '★ 星魂已升至满星 ★' : `✦ 引魂冲星 · 突破 ${star + 1}★`, {
      r: 9,
      grad: ['#b45309', '#78350f'],
      border: '#fef08a',
      fontSize: 14,
      subText: isMax ? undefined : `耗 ${needGold}铜钱 + ${needSoul}将魂${silkCount > 0 ? ' + 1锦缎' : ''}`,
      disabled: isMax || App.State.isBusy(),
    }, () => App.State.starUpEquip(sel.uid).then((r) => { if (r.ok) triggerFlash(); }));
  }

  // ================================================================ 3. 合成专页：乾坤八卦炼宝炉

  function toggleSynthUid(uid, st) {
    lastForgedEquip = null;
    const idx = synthUids.indexOf(uid);
    if (idx >= 0) {
      synthUids.splice(idx, 1);
      return;
    }
    const eq = (st.inventory || []).find((x) => x.uid === uid);
    const tpl = eq && App.Config.EQUIP_TEMPLATES[eq.tplId];
    if (!tpl) return;
    if (synthUids.length > 0) {
      const firstEq = (st.inventory || []).find((x) => x.uid === synthUids[0]);
      const firstTpl = firstEq && App.Config.EQUIP_TEMPLATES[firstEq.tplId];
      if (firstTpl && firstTpl.quality !== tpl.quality) {
        synthUids = [uid];
        App.UI.showToast('已切换为同品质合成材料', '#fde047');
        return;
      }
    }
    if (synthUids.length >= 3) synthUids.shift();
    synthUids.push(uid);
  }

  function autoFillSynth(qual, st) {
    lastForgedEquip = null;
    const C = App.Config;
    const pool = (st.inventory || []).filter((e) => {
      const t = C.EQUIP_TEMPLATES[e.tplId];
      return t && t.quality === qual && !e.equippedBy && !e.equippedByBeast;
    }).sort((a, b) => (a.enhance || 0) - (b.enhance || 0));
    if (pool.length < 3) {
      App.UI.showToast(`闲置的${qual === 'blue' ? '精良蓝装' : '史诗紫装'}不足 3 件`, '#fca5a5');
      return;
    }
    synthUids = pool.slice(0, 3).map((e) => e.uid);
  }

  function renderSynthPage(ctx, st, time) {
    const C = App.Config, F = C.FORGE;
    synthUids = synthUids.filter((id) => {
      const e = (st.inventory || []).find((x) => x.uid === id);
      return e && !e.equippedBy && !e.equippedByBeast && C.EQUIP_TEMPLATES[e.tplId] && C.EQUIP_TEMPLATES[e.tplId].quality !== 'gold';
    });

    const px = LEFT_X, py = PANE_Y, pw = LEFT_W, ph = PANE_H;
    drawStageBox(ctx, px, py, pw, ph, '#28150b', '#190c06', '#b45309');

    App.UI.drawButton(ctx, px + 12, py + 9, 166, 24, '一键放入3件蓝装', {
      r: 12, grad: ['#0369a1', '#0c4a6e'], border: '#7dd3fc', fontSize: 11,
    }, () => autoFillSynth('blue', st));
    App.UI.drawButton(ctx, px + 187, py + 9, 166, 24, '一键放入3件紫装', {
      r: 12, grad: ['#b45309', '#78350f'], border: '#fde68a', fontSize: 11,
    }, () => autoFillSynth('purple', st));
    App.UI.drawButton(ctx, px + 362, py + 9, 166, 24, '清空炉槽', {
      r: 12, grad: ['#44403c', '#292524'], border: '#a8a29e', fontSize: 11, disabled: !synthUids.length,
    }, () => { synthUids = []; });

    const mats = (st.inventory || []).filter((e) => {
      const t = C.EQUIP_TEMPLATES[e.tplId];
      return t && (t.quality === 'blue' || t.quality === 'purple') && !e.equippedBy && !e.equippedByBeast;
    });
    const maxPage = Math.max(0, Math.ceil(mats.length / PER_PAGE) - 1);
    page = Math.min(page, maxPage);

    if (!mats.length) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fde68a';
      ctx.font = 'bold 13.5px "PingFang SC", sans-serif';
      ctx.fillText('暂无闲置蓝装或紫装可供熔炼', px + pw / 2, py + 195);
      ctx.fillStyle = '#a89070';
      ctx.font = '11.5px "PingFang SC", sans-serif';
      ctx.fillText('也可直接使用右侧【矿玉铸兵书 / 锦缎裁甲驹】锻造神装！', px + pw / 2, py + 220);
      ctx.restore();
    } else {
      mats.slice(page * PER_PAGE, (page + 1) * PER_PAGE).forEach((eq, i) => {
        const col = i % COLS, row = Math.floor(i / COLS);
        const cw = 98, ch = 98;
        const cx = px + 12 + col * 104.5, cy = py + 41 + row * 104;
        const tpl = C.EQUIP_TEMPLATES[eq.tplId];
        const qCol = QUAL_COLOR[tpl.quality] || '#38bdf8';
        const slotIdx = synthUids.indexOf(eq.uid);
        const picked = slotIdx >= 0;

        App.UI.drawPanel(ctx, cx, cy, cw, ch, {
          r: 8, bg: picked ? '#4d280d' : '#241209', border: picked ? '#fde047' : qCol, lineWidth: picked ? 2.2 : 1.3,
        });
        App.Sprites.drawEquipIcon(ctx, eq.tplId, cx + 27, cy + 5, 44, { radius: 7, border: picked ? '#fef08a' : qCol });

        ctx.save();
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fef3c7';
        ctx.font = 'bold 10.5px "PingFang SC", sans-serif';
        ctx.fillText(tpl.name.slice(0, 7), cx + cw / 2, cy + 62, cw - 8);
        ctx.fillStyle = qCol;
        ctx.font = '9px "PingFang SC", sans-serif';
        ctx.fillText(`${tpl.quality === 'blue' ? '精良蓝品' : '史诗紫品'} +${eq.enhance || 0}`, cx + cw / 2, cy + 75, cw - 8);

        ctx.fillStyle = picked ? '#d97706' : 'rgba(68, 64, 60, 0.4)';
        App.UI.roundRect(ctx, cx + 8, cy + 80, cw - 16, 14, 4);
        ctx.fill();
        ctx.fillStyle = picked ? '#fffbeb' : '#a8a29e';
        ctx.font = 'bold 8.5px "PingFang SC", sans-serif';
        ctx.fillText(picked ? `✓ 炉槽 ${slotIdx + 1}` : '点击入炉', cx + cw / 2, cy + 90);
        ctx.restore();

        App.UI.addHit(cx, cy, cw, ch, () => toggleSynthUid(eq.uid, st));
      });
    }

    const fy = py + ph - 32;
    App.UI.drawPagination(ctx, px + 12, fy, pw - 24, 24, page, maxPage + 1, (p) => {
      page = p;
    }, { bg: '#451a03', border: '#d97706' });

    const rx = RIGHT_X, ry = PANE_Y, rw = RIGHT_W, rh = PANE_H;
    drawStageBox(ctx, rx, ry, rw, rh, '#291708', '#150b03', '#f59e0b');

    const idleBlueCnt = mats.filter((e) => C.EQUIP_TEMPLATES[e.tplId].quality === 'blue').length;
    const idlePurpleCnt = mats.filter((e) => C.EQUIP_TEMPLATES[e.tplId].quality === 'purple').length;
    App.UI.drawButton(ctx, rx + 14, ry + 11, 162, 24, `批量合紫 (${Math.floor(idleBlueCnt / 3)}组)`, {
      r: 12, grad: ['#0284c7', '#0c4a6e'], border: '#7dd3fc', fontSize: 10.5,
      disabled: idleBlueCnt < 3 || App.State.isBusy(),
    }, () => {
      App.State.batchSynthesizeEquip('blue').then((res) => {
        if (res.ok) {
          synthUids = [];
          lastForgedEquip = res.newEquip || (res.newEquips && res.newEquips[res.newEquips.length - 1]) || null;
          triggerFlash();
        }
      });
    });
    App.UI.drawButton(ctx, rx + rw - 176, ry + 11, 162, 24, `批量合金 (${Math.floor(idlePurpleCnt / 3)}组)`, {
      r: 12, grad: ['#b45309', '#78350f'], border: '#fde68a', fontSize: 10.5,
      disabled: idlePurpleCnt < 3 || App.State.isBusy(),
    }, () => {
      App.State.batchSynthesizeEquip('purple').then((res) => {
        if (res.ok) {
          synthUids = [];
          lastForgedEquip = res.newEquip || (res.newEquips && res.newEquips[res.newEquips.length - 1]) || null;
          triggerFlash();
        }
      });
    });

    const centerX = rx + rw / 2, centerY = ry + 162;
    const slotCoords = [
      { x: centerX - 108, y: centerY - 22, label: '材料·壹' },
      { x: centerX, y: centerY - 84, label: '材料·贰' },
      { x: centerX + 108, y: centerY - 22, label: '材料·叁' },
    ];

    ctx.save();
    const fireGlow = ctx.createRadialGradient(centerX, centerY + 30, 6, centerX, centerY + 30, 82);
    fireGlow.addColorStop(0, 'rgba(245, 158, 11, 0.45)');
    fireGlow.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = fireGlow;
    ctx.beginPath(); ctx.arc(centerX, centerY + 30, 82, 0, Math.PI * 2); ctx.fill();

    ctx.strokeStyle = 'rgba(251, 191, 36, 0.32)';
    ctx.lineWidth = 1.3;
    ctx.setLineDash([5, 4]);
    ctx.beginPath(); ctx.arc(centerX, centerY + 30, 54, -time * 0.4, -time * 0.4 + Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);

    slotCoords.forEach((sc, idx) => {
      const active = !!synthUids[idx];
      ctx.strokeStyle = active ? '#fbbf24' : 'rgba(180, 83, 9, 0.35)';
      ctx.lineWidth = active ? 2.2 : 1.2;
      ctx.beginPath();
      ctx.moveTo(sc.x, sc.y + 24);
      ctx.lineTo(centerX, centerY + 30);
      ctx.stroke();
    });
    ctx.restore();

    slotCoords.forEach((sc, idx) => {
      const uid = synthUids[idx];
      const eq = uid ? (st.inventory || []).find((x) => x.uid === uid) : null;
      const sx = sc.x - 27, sy = sc.y - 27;
      App.UI.drawPanel(ctx, sx, sy, 54, 54, {
        r: 9, bg: eq ? '#3b1d0a' : 'rgba(18, 9, 4, 0.78)', border: eq ? '#fde047' : '#92400e', lineWidth: eq ? 2 : 1.3,
      });
      if (eq) {
        App.Sprites.drawEquipIcon(ctx, eq.tplId, sx + 4, sy + 4, 46, { radius: 7 });
        App.UI.addHit(sx, sy, 54, 54, () => toggleSynthUid(uid, st));
      } else {
        ctx.save();
        ctx.strokeStyle = '#92400e';
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(sc.x - 7, sc.y); ctx.lineTo(sc.x + 7, sc.y);
        ctx.moveTo(sc.x, sc.y - 7); ctx.lineTo(sc.x, sc.y + 7);
        ctx.stroke();
        ctx.restore();
      }
      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = eq ? '#fde68a' : '#a89070';
      ctx.font = '10px "PingFang SC", sans-serif';
      ctx.fillText(eq ? C.EQUIP_TEMPLATES[eq.tplId].name.slice(0, 5) : sc.label, sc.x, sy + 67);
      ctx.restore();
    });

    const outX = centerX - 36, outY = centerY - 6;
    const firstEq = synthUids[0] ? (st.inventory || []).find((x) => x.uid === synthUids[0]) : null;
    const inQual = firstEq && C.EQUIP_TEMPLATES[firstEq.tplId] ? C.EQUIP_TEMPLATES[firstEq.tplId].quality : null;
    const outQual = inQual === 'purple' ? 'gold' : 'purple';
    const synthFee = inQual === 'purple' ? (F.synthPurpleGold || 2600) : (F.synthBlueGold || 800);

    App.UI.drawPanel(ctx, outX, outY, 72, 72, {
      r: 12, bg: '#3f1d0b', border: lastForgedEquip ? '#fef08a' : (QUAL_COLOR[outQual] || '#fbbf24'), lineWidth: 2.4,
    });
    if (lastForgedEquip && C.EQUIP_TEMPLATES[lastForgedEquip.tplId]) {
      App.Sprites.drawEquipIcon(ctx, lastForgedEquip.tplId, outX + 5, outY + 5, 62, { radius: 9, border: '#fef08a', lineWidth: 1.8 });
    } else {
      ctx.save();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = QUAL_COLOR[outQual];
      ctx.font = 'bold 24px "PingFang SC", serif';
      ctx.fillText('鼎', centerX, outY + 30);
      ctx.font = 'bold 9.5px "PingFang SC", sans-serif';
      ctx.fillStyle = '#fde68a';
      ctx.fillText(inQual === 'purple' ? '必出金装' : '必出紫装', centerX, outY + 55);
      ctx.restore();
    }

    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = lastForgedEquip ? '#4ade80' : '#fde68a';
    ctx.font = 'bold 11px "PingFang SC", sans-serif';
    const forgedName = lastForgedEquip && C.EQUIP_TEMPLATES[lastForgedEquip.tplId] ? C.EQUIP_TEMPLATES[lastForgedEquip.tplId].name : '';
    ctx.fillText(
      forgedName ? `✦ 恭喜炼成【${forgedName}】！已入兵甲库 ✦` : '3件同品 100% 升品（强化铜钱返还 80%）',
      centerX, ry + 278, rw - 28
    );
    ctx.restore();

    const oreCount = App.State.getItemCountByCat('ore');
    const needOre = F.oreForgeCount || 5;
    const oreGold = F.oreForgeGold || 1500;
    const silkCount = App.State.getItemCountByCat('silk');
    const needSilk = F.silkForgeCount || 5;
    const silkGold = F.silkForgeGold || 1500;

    const btnY = ry + 302, btnW = Math.floor((rw - 44) / 3), btnH = 54;
    const canSynth = synthUids.length === 3;
    App.UI.drawButton(ctx, rx + 16, btnY, btnW, btnH, `三合(${synthUids.length}/3)`, {
      r: 9,
      grad: ['#d97706', '#7c2d12'],
      border: '#fef08a',
      fontSize: 11.5,
      subText: canSynth ? `${synthFee}钱·出${outQual === 'gold' ? '金' : '紫'}` : '选满3件同品',
      disabled: !canSynth || App.State.isBusy(),
    }, () => {
      App.State.synthesizeEquip(synthUids.slice()).then((res) => {
        if (res.ok) {
          synthUids = [];
          lastForgedEquip = res.newEquip || null;
          triggerFlash();
        }
      });
    });

    App.UI.drawButton(ctx, rx + 22 + btnW, btnY, btnW, btnH, '矿玉铸兵', {
      r: 9,
      grad: ['#0f766e', '#134e4a'],
      border: '#99f6e4',
      fontSize: 11.5,
      subText: `${needOre}矿+${oreGold}钱(${oreCount})`,
      disabled: App.State.isBusy(),
    }, () => {
      App.State.forgeOreEquip().then((res) => {
        if (res.ok) {
          lastForgedEquip = res.newEquip || null;
          triggerFlash();
        }
      });
    });

    App.UI.drawButton(ctx, rx + 28 + btnW * 2, btnY, btnW, btnH, '锦缎裁甲', {
      r: 9,
      grad: ['#b45309', '#78350f'],
      border: '#fde68a',
      fontSize: 11.5,
      subText: `${needSilk}锦+${silkGold}钱(${silkCount})`,
      disabled: App.State.isBusy(),
    }, () => {
      App.State.forgeSilkEquip().then((res) => {
        if (res.ok) {
          lastForgedEquip = res.newEquip || null;
          triggerFlash();
        }
      });
    });
  }

  // ================================================================ 4. 进阶专页：九霄玄冥破阶坛

  function renderAdvancePage(ctx, st) {
    const sel = renderEquipListPane(ctx, st, '#38bdf8');
    const rx = RIGHT_X, ry = PANE_Y, rw = RIGHT_W, rh = PANE_H;
    drawStageBox(ctx, rx, ry, rw, rh, '#0d2636', '#07141e', '#0284c7');
    if (!sel) return renderEmptyRight(ctx, rx, ry, rw, rh);

    const C = App.Config, F = C.FORGE;
    const tpl = C.EQUIP_TEMPLATES[sel.tplId];
    const en = sel.enhance || 0, adv = sel.advance || 0, maxAdv = F.advanceMax || 4;
    const isMax = adv >= maxAdv;
    const stepEn = F.advanceEnhanceStep || 5;
    const needEn = stepEn * (adv + 1);
    const advMultPct = Math.round((F.advanceStatMult || 0.25) * 100);
    const curB = C.getEquipBonus(sel);
    const nextB = isMax ? curB : previewEquipBonus(sel, null, null, adv + 1);

    App.Sprites.drawEquipIcon(ctx, sel.tplId, rx + 16, ry + 16, 54, { radius: 8, border: '#38bdf8', lineWidth: 2 });
    ctx.save();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#e0f2fe';
    ctx.font = 'bold 15px "PingFang SC", serif';
    ctx.fillText(`${tpl.name} · 【${TIER_NAMES[adv] || (adv + '阶')}】`, rx + 80, ry + 36, rw - 96);
    ctx.fillStyle = '#7dd3fc';
    ctx.font = '11px "PingFang SC", sans-serif';
    ctx.fillText(`强化 +${en} · 每破1阶全属性乘算 +${advMultPct}%`, rx + 80, ry + 57, rw - 96);
    ctx.restore();

    const colW = Math.floor((rw - 50) / 4);
    for (let t = 1; t <= maxAdv; t++) {
      const tx = rx + 16 + (t - 1) * (colW + 6), ty = ry + 84, th = 84;
      const done = adv >= t;
      const cur = adv + 1 === t;
      App.UI.drawPanel(ctx, tx, ty, colW, th, {
        r: 8,
        bg: done ? 'rgba(3, 105, 161, 0.42)' : (cur ? 'rgba(180, 83, 9, 0.34)' : 'rgba(15, 23, 42, 0.65)'),
        border: done ? '#38bdf8' : (cur ? '#fbbf24' : '#334155'),
        lineWidth: cur ? 2 : 1.2,
      });
      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = done ? '#7dd3fc' : (cur ? '#fde047' : '#94a3b8');
      ctx.font = 'bold 10.5px "PingFang SC", serif';
      ctx.fillText(TIER_NAMES[t] || `${t}阶`, tx + colW / 2, ty + 21, colW - 6);

      ctx.fillStyle = done || cur ? '#f8fafc' : '#64748b';
      ctx.font = 'bold 10.5px "PingFang SC", sans-serif';
      ctx.fillText(`属性 +${t * advMultPct}%`, tx + colW / 2, ty + 44, colW - 6);

      ctx.font = '9.5px "PingFang SC", sans-serif';
      ctx.fillStyle = done ? '#4ade80' : (en >= t * stepEn ? '#fde68a' : '#fca5a5');
      ctx.fillText(done ? '✓ 已破阶' : `需强化+${t * stepEn}`, tx + colW / 2, ty + 68, colW - 6);
      ctx.restore();
    }

    drawStatCompareGrid(ctx, rx + 16, ry + 182, rw - 32, curB, nextB, isMax, '#38bdf8');

    const silkCount = App.State.getItemCountByCat('silk');
    const needGold = (F.advanceGoldBase || 3000) * (adv + 1);
    const rawSoul = (F.advanceSoulBase || 150) * (adv + 1);
    const needSoul = silkCount > 0 ? Math.max(0, rawSoul - (F.advanceSilkSaveSoul || 40)) : rawSoul;
    const enShort = !isMax && en < needEn;

    App.UI.drawPanel(ctx, rx + 16, ry + 272, rw - 32, 30, { r: 7, bg: 'rgba(7, 20, 30, 0.72)', border: '#0369a1', lineWidth: 1 });
    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = 'bold 10.5px "PingFang SC", sans-serif';
    ctx.fillStyle = st.gold >= needGold ? '#fde68a' : '#fca5a5';
    ctx.fillText(`铜钱：${isMax ? '-' : needGold} (存${st.gold})`, rx + 24, ry + 287, 152);
    ctx.textAlign = 'right';
    ctx.fillStyle = st.soul >= needSoul ? '#bae6fd' : '#fca5a5';
    ctx.fillText(`将魂：${isMax ? '-' : needSoul}${!isMax && silkCount > 0 ? '(锦抵)' : ''} (存${st.soul})`, rx + rw - 24, ry + 287, 162);
    ctx.restore();

    if (enShort) {
      App.UI.drawButton(ctx, rx + 16, ry + 314, rw - 32, 50, `需强化至 +${needEn} · 前往淬火强化`, {
        r: 9,
        grad: ['#c2410c', '#7c2d12'],
        border: '#fde047',
        fontSize: 13,
        subText: `当前强化 +${en}，达标后可晋升【${TIER_NAMES[adv + 1]}】`,
      }, () => switchTab('enhance'));
    } else {
      App.UI.drawButton(ctx, rx + 16, ry + 314, rw - 32, 50, isMax ? '✦ 已登临【肆阶·无双】 ✦' : `⚔ 神兵破阶 · 晋升【${TIER_NAMES[adv + 1]}】`, {
        r: 9,
        grad: ['#0284c7', '#0c4a6e'],
        border: '#bae6fd',
        fontSize: 13.5,
        subText: isMax ? undefined : `消耗 ${needGold}铜钱 + ${needSoul}将魂${silkCount > 0 ? ' + 1锦缎' : ''}`,
        disabled: isMax || App.State.isBusy(),
      }, () => App.State.advanceEquip(sel.uid).then((r) => { if (r.ok) triggerFlash(); }));
    }
  }

  // ================================================================ 5. 洗炼专页：翠微灵玉洗炼盘
  let confirmReforgeUid = null;

  function renderReforgePage(ctx, st) {
    const sel = renderEquipListPane(ctx, st, '#34d399');
    const rx = RIGHT_X, ry = PANE_Y, rw = RIGHT_W, rh = PANE_H;
    drawStageBox(ctx, rx, ry, rw, rh, '#0e291e', '#06150f', '#10b981');
    if (!sel) return renderEmptyRight(ctx, rx, ry, rw, rh);

    const C = App.Config, F = C.FORGE;
    const tpl = C.EQUIP_TEMPLATES[sel.tplId];
    const b = C.getEquipBonus(sel);
    const maxSlots = F.reforgeSlots || 3;
    const affixes = sel.affixes || [];

    App.Sprites.drawEquipIcon(ctx, sel.tplId, rx + 16, ry + 16, 52, { radius: 8, border: '#34d399', lineWidth: 2 });
    ctx.save();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#d1fae5';
    ctx.font = 'bold 15px "PingFang SC", serif';
    ctx.fillText(`${tpl.name} · 灵纹洗炼`, rx + 78, ry + 33, rw - 94);
    ctx.fillStyle = '#6ee7b7';
    ctx.font = '10.5px "PingFang SC", sans-serif';
    ctx.fillText(`总属性：武+${b.atk} 血+${b.hp} 防+${b.def} 暴+${+(b.crit * 100).toFixed(1)}%`, rx + 78, ry + 51, rw - 94);
    ctx.fillStyle = '#a7f3d0';
    ctx.font = '9.8px "PingFang SC", sans-serif';
    ctx.fillText('概率：蓝45% · 紫35% · 金16% · 红4%（可锁词条）', rx + 78, ry + 67, rw - 94);
    ctx.restore();

    let lockedCount = 0;
    for (let i = 0; i < maxSlots; i++) {
      const af = affixes[i];
      if (af && af.locked) lockedCount += 1;
      const sy = ry + 84 + i * 58, sx = rx + 16, sw = rw - 32, sh = 52;
      const qInfo = af ? (AFFIX_QUAL[af.quality] || AFFIX_QUAL.blue) : null;

      App.UI.drawPanel(ctx, sx, sy, sw, sh, {
        r: 8,
        bg: qInfo ? qInfo.bg : 'rgba(15, 23, 42, 0.55)',
        border: qInfo ? qInfo.border : '#1f2937',
        lineWidth: af && (af.quality === 'gold' || af.quality === 'red') ? 1.8 : 1.2,
      });

      if (!af) {
        ctx.save();
        ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillStyle = '#9ca3af';
        ctx.font = 'bold 11px "PingFang SC", sans-serif';
        ctx.fillText(`◇ 第 ${i + 1} 灵纹槽 · 点击下方洗炼即刻唤醒`, sx + 14, sy + sh / 2, sw - 28);
        ctx.restore();
      } else {
        const meta = AFFIX_META[af.type] || { name: '灵纹加持', unit: '', max: { red: 100 } };
        const valText = meta.isPct ? `+${+(af.val * 100).toFixed(1)}%` : `+${af.val}`;
        const maxRef = meta.max.red || 100;
        const ratio = Math.min(1, (af.val || 0) / maxRef);

        ctx.save();
        ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
        App.UI.roundRect(ctx, sx + 8, sy + 8, 40, 20, 5);
        ctx.fill();
        ctx.strokeStyle = qInfo.color;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = qInfo.color;
        ctx.font = 'bold 10px "PingFang SC", sans-serif';
        ctx.fillText(qInfo.label, sx + 28, sy + 18);

        ctx.textAlign = 'left';
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 12.5px "PingFang SC", sans-serif';
        ctx.fillText(`${meta.name}  ${valText}`, sx + 54, sy + 18, sw - 134);

        ctx.fillStyle = '#d1fae5';
        ctx.font = '9.5px "PingFang SC", sans-serif';
        ctx.fillText(`满度 ${Math.round(ratio * 100)}%`, sx + 54, sy + 38);
        ctx.restore();

        App.UI.drawBar(ctx, sx + 114, sy + 34, 128, 7, ratio, qInfo.color, 'rgba(0,0,0,0.5)');

        App.UI.drawButton(ctx, sx + sw - 74, sy + 11, 66, 30, af.locked ? '已锁定' : '未锁定', {
          r: 6,
          grad: af.locked ? ['#d97706', '#92400e'] : ['#1e293b', '#0f172a'],
          border: af.locked ? '#fef08a' : '#64748b',
          color: af.locked ? '#fef08a' : '#cbd5e1',
          fontSize: 10.5,
        }, () => App.State.lockEquipAffix(sel.uid, i));
      }
    }

    const oreCount = App.State.getItemCountByCat('ore');
    const goldCost = (F.reforgeGoldBase || 400) + lockedCount * (F.reforgeGoldPerLock || 350);
    const rawSoul = (F.reforgeSoulBase || 15) + lockedCount * (F.reforgeSoulPerLock || 15);
    const saveSoul = F.reforgeOreSaveSoul || 10;
    const soulCost = oreCount > 0 ? Math.max(0, rawSoul - saveSoul) : rawSoul;

    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = oreCount > 0 ? '#6ee7b7' : '#fde68a';
    ctx.font = 'bold 10.5px "PingFang SC", sans-serif';
    ctx.fillText(
      oreCount > 0
        ? `✦ 备有矿玉 ${oreCount} 枚：自动耗1枚减免 ${rawSoul - soulCost} 将魂`
        : `已锁 ${lockedCount} 条 · 剑阁掉落矿玉可抵扣 ${saveSoul} 将魂`,
      rx + rw / 2, ry + 282, rw - 28
    );
    ctx.restore();

    const hasUnlockedRare = affixes.some((af) => af && !af.locked && (af.quality === 'gold' || af.quality === 'red'));
    if (!hasUnlockedRare && confirmReforgeUid === sel.uid) confirmReforgeUid = null;
    const needWarnConfirm = hasUnlockedRare && confirmReforgeUid === sel.uid;

    App.UI.drawButton(ctx, rx + 16, ry + 306, rw - 32, 52, needWarnConfirm ? '⚠ 含未锁金/红词条 · 再点确认' : '✦ 淬灵洗炼词条', {
      r: 9,
      grad: needWarnConfirm ? ['#dc2626', '#7f1d1d'] : ['#059669', '#064e3b'],
      border: needWarnConfirm ? '#fef08a' : '#a7f3d0',
      fontSize: needWarnConfirm ? 13 : 14,
      subText: `耗 ${goldCost}铜钱(存${st.gold}) + ${soulCost}将魂(存${st.soul})${oreCount > 0 ? ' + 1矿玉' : ''}`,
      disabled: App.State.isBusy(),
    }, () => {
      if (hasUnlockedRare && confirmReforgeUid !== sel.uid) {
        confirmReforgeUid = sel.uid;
        App.UI.showToast('检测到未锁定的【仙品金/绝世红】词条！建议先锁定，或再次点击确认重洗', '#fbbf24');
        return;
      }
      confirmReforgeUid = null;
      App.State.reforgeEquip(sel.uid).then((r) => { if (r.ok) triggerFlash(); });
    });
  }

  // ================================================================ 6. 法宝专页：四象镇军万宝阁

  function formatArtAuraLine(art, F, lv) {
    const auraStep = (F && F.artifactUpgradeAuraStep != null) ? F.artifactUpgradeAuraStep : 0.03;
    const m = 1 + Math.max(0, (lv || 1) - 1) * auraStep;
    const rage = art.activeRage != null ? art.activeRage : (F.artifactActiveRage || 10);
    const parts = [`怒气+${rage}`];
    if (art.activeCritDmg) parts.push(`暴伤+${+(art.activeCritDmg * m * 100).toFixed(1).replace(/\.0$/, '')}%`);
    if (art.activeLifesteal) parts.push(`吸血+${+(art.activeLifesteal * m * 100).toFixed(1).replace(/\.0$/, '')}%`);
    if (art.activeDmgReduce) parts.push(`免伤+${+(art.activeDmgReduce * m * 100).toFixed(1).replace(/\.0$/, '')}%`);
    if (art.activeSkillPct) parts.push(`技伤+${+(art.activeSkillPct * m * 100).toFixed(1).replace(/\.0$/, '')}%`);
    if (art.activeSpdPct) parts.push(`攻速+${+(art.activeSpdPct * m * 100).toFixed(1).replace(/\.0$/, '')}%`);
    return parts.join(' ');
  }

  function renderArtifactPage(ctx, st, time) {
    const C = App.Config, F = C.FORGE || {};
    const allIds = C.ARTIFACT_IDS || [];
    const ownedMap = st.ownedArtifacts || {};
    const activeId = st.activeArtifactId || null;

    const filteredIds = allIds.filter((aid) => {
      const a = C.ARTIFACTS[aid];
      if (!a) return false;
      if (artFilter === 'owned') return (ownedMap[aid] || 0) > 0;
      if (artFilter === 'blue' || artFilter === 'purple' || artFilter === 'gold') return a.quality === artFilter;
      return true;
    });

    if (!selectedArtifactId || !filteredIds.includes(selectedArtifactId)) {
      selectedArtifactId = (activeId && filteredIds.includes(activeId)) ? activeId : (filteredIds[0] || allIds[0] || null);
    }

    const px = LEFT_X, py = PANE_Y, pw = LEFT_W, ph = PANE_H;
    drawStageBox(ctx, px, py, pw, ph, '#28120c', '#160805', '#dc2626');

    ART_FILTERS.forEach((f, idx) => {
      const fx = px + 12 + idx * 104, fy = py + 9, fw = 98, fh = 24;
      const on = artFilter === f.id;
      App.UI.drawButton(ctx, fx, fy, fw, fh, f.label, {
        r: 12,
        grad: on ? ['#dc2626', '#991b1b'] : ['#3b1a12', '#260e08'],
        border: on ? '#fef08a' : '#7f1d1d',
        color: on ? '#fffbeb' : '#d6c4a8',
        fontSize: 11,
      }, () => { artFilter = f.id; artPage = 0; });
    });

    const totalArt = C.computeArtifactBonus(ownedMap, activeId);
    const maxArtPage = Math.max(0, Math.ceil(filteredIds.length / PER_PAGE) - 1);
    artPage = Math.min(artPage, maxArtPage);
    const pageIds = filteredIds.slice(artPage * PER_PAGE, (artPage + 1) * PER_PAGE);

    if (!pageIds.length) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fde68a';
      ctx.font = 'bold 13.5px "PingFang SC", sans-serif';
      ctx.fillText('该分类暂无镇军法宝', px + pw / 2, py + 195);
      ctx.fillStyle = '#a89070';
      ctx.font = '11.5px "PingFang SC", sans-serif';
      ctx.fillText('攻克章节关卡收集灵材，即可炼化认主你的第一尊圣器！', px + pw / 2, py + 220);
      ctx.restore();
    }

    const maxLv = F.artifactMaxLv || 20;
    pageIds.forEach((aid, i) => {
      const a = C.ARTIFACTS[aid];
      const lv = ownedMap[aid] || 0;
      const isAct = activeId === aid && lv > 0;
      const on = selectedArtifactId === aid;
      const col = i % COLS, row = Math.floor(i / COLS);
      const cw = 98, ch = 96;
      const cx = px + 12 + col * 104.5, cy = py + 40 + row * 102;
      const qCol = QUAL_COLOR[a.quality] || '#facc15';

      App.UI.drawPanel(ctx, cx, cy, cw, ch, {
        r: 8,
        bg: on ? '#4c1810' : (lv > 0 ? '#2b120b' : '#1c120e'),
        border: on ? '#fef08a' : (lv > 0 ? qCol : '#57534e'),
        lineWidth: on ? 2.2 : 1.3,
      });

      ctx.save();
      if (lv <= 0) ctx.globalAlpha = 0.58;
      drawArtifactIcon(ctx, a, cx + 28, cy + 5, 42, { radius: 7, border: lv > 0 ? qCol : '#78716c' });
      ctx.restore();

      if (isAct) {
        ctx.save();
        ctx.fillStyle = '#dc2626';
        App.UI.roundRect(ctx, cx + 3, cy + 4, 34, 13, 4);
        ctx.fill();
        ctx.strokeStyle = '#fef08a'; ctx.lineWidth = 0.8; ctx.stroke();
        ctx.fillStyle = '#fffbeb'; ctx.font = 'bold 8px "PingFang SC", sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('★出战', cx + 20, cy + 10.5);
        ctx.restore();
      }

      const matProg = lv <= 0 && C.getArtifactMaterialProgress ? C.getArtifactMaterialProgress(st.items, a) : { readyCount: 4, totalKinds: 4, allEnough: true };
      const canAffordUnlock = lv <= 0 && (C.canUnlockArtifact ? C.canUnlockArtifact(st, a) : (st.gold >= (a.unlockGold || 0) && st.soul >= (a.unlockSoul || 0)));
      const upGoldCard = lv > 0 ? ((a.upGoldBase || 3600) + (lv - 1) * (a.upGoldStep || 1800)) : 0;
      const canUpgradeCard = lv > 0 && lv < maxLv && st.gold >= upGoldCard;

      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = lv > 0 ? '#fef3c7' : '#a8a29e';
      ctx.font = 'bold 10.2px "PingFang SC", sans-serif';
      ctx.fillText(a.name.slice(0, 7), cx + cw / 2, cy + 60, cw - 8);

      ctx.fillStyle = lv > 0 ? '#fbbf24' : qCol;
      ctx.font = '9px "PingFang SC", sans-serif';
      const qName = a.quality === 'gold' ? '至宝' : (a.quality === 'purple' ? '史诗' : '精良');
      ctx.fillText(lv > 0 ? `强化 Lv.${lv}` : `${qName}·${a.chapter || a.order}章`, cx + cw / 2, cy + 73, cw - 8);

      let badgeBg = 'rgba(41, 37, 36, 0.65)';
      let badgeCol = '#a8a29e';
      let badgeTxt = `灵材 ${matProg.readyCount}/${matProg.totalKinds || 4}`;
      if (lv > 0) {
        if (lv >= maxLv) { badgeBg = 'rgba(22, 101, 52, 0.48)'; badgeCol = '#86efac'; badgeTxt = '强化已满'; }
        else if (canUpgradeCard) { badgeBg = 'rgba(180, 83, 9, 0.58)'; badgeCol = '#fef08a'; badgeTxt = '↑ 可强化'; }
        else { badgeBg = 'rgba(22, 101, 52, 0.42)'; badgeCol = '#86efac'; badgeTxt = '已认主'; }
      } else if (canAffordUnlock) {
        badgeBg = 'rgba(180, 83, 9, 0.62)'; badgeCol = '#fef08a'; badgeTxt = '✦ 可炼化';
      } else if (matProg.allEnough) {
        badgeBg = 'rgba(154, 52, 18, 0.45)'; badgeCol = '#fde68a'; badgeTxt = '四材已齐';
      }
      ctx.fillStyle = badgeBg;
      App.UI.roundRect(ctx, cx + 8, cy + 78, cw - 16, 14, 4);
      ctx.fill();
      ctx.fillStyle = badgeCol;
      ctx.font = 'bold 8.5px "PingFang SC", sans-serif';
      ctx.fillText(badgeTxt, cx + cw / 2, cy + 88, cw - 20);
      ctx.restore();

      App.UI.addHit(cx, cy, cw, ch, () => { selectedArtifactId = aid; });
    });

    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fca5a5'; ctx.font = 'bold 9.8px "PingFang SC", sans-serif';
    ctx.fillText(`已炼化 ${totalArt.count}/${allIds.length} · 全军共鸣：武+${totalArt.atk} 血+${totalArt.hp} 防+${totalArt.def}`, px + pw / 2, py + ph - 44, pw - 24);
    ctx.restore();
    App.UI.drawPagination(ctx, px + 12, py + ph - 30, pw - 24, 23, artPage, maxArtPage + 1, (p) => {
      artPage = p;
    }, { activeGrad: ['#dc2626', '#7f1d1d'], bg: '#450a0a', border: '#f87171' });

    // 右侧紧凑法宝祭坛
    const rx = RIGHT_X, ry = PANE_Y, rw = RIGHT_W, rh = PANE_H;
    drawStageBox(ctx, rx, ry, rw, rh, '#2c100b', '#150604', '#ef4444');
    const art = selectedArtifactId ? C.ARTIFACTS[selectedArtifactId] : null;
    if (!art) return renderEmptyRight(ctx, rx, ry, rw, rh, '暂无可用法宝配置');

    const lv = ownedMap[art.id] || 0;
    const isMax = lv >= maxLv;
    const isAct = activeId === art.id && lv > 0;
    const actMult = F.artifactActiveMult || 1.5;
    const auraStep = F.artifactUpgradeAuraStep != null ? F.artifactUpgradeAuraStep : 0.03;

    const icX = rx + 16, icY = ry + 14, icSz = 58;
    drawArtifactIcon(ctx, art, icX, icY, icSz, { radius: 10, border: QUAL_COLOR[art.quality] || '#facc15', lineWidth: 2 });

    const tx = icX + icSz + 10;
    const chNum = art.chapter || art.order || 1;
    ctx.save();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 14.5px "PingFang SC", serif';
    ctx.fillText(`${art.name} ${lv > 0 ? 'Lv.' + lv : '[未炼化]'}`, tx, ry + 29, rw - (icSz + 98));

    const tagTxt = isAct ? '★出战中' : `第${chNum}章`;
    ctx.fillStyle = isAct ? 'rgba(22, 163, 74, 0.45)' : 'rgba(127, 29, 29, 0.55)';
    App.UI.roundRect(ctx, rx + rw - 76, ry + 14, 60, 18, 5);
    ctx.fill();
    ctx.strokeStyle = isAct ? '#86efac' : '#f87171';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = isAct ? '#bbf7d0' : '#fecaca';
    ctx.font = 'bold 9px "PingFang SC", sans-serif';
    ctx.fillText(tagTxt, rx + rw - 46, ry + 26);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#fca5a5';
    ctx.font = 'bold 10px "PingFang SC", sans-serif';
    ctx.fillText(`${art.title || '镇军圣器'} · 铜钱升级 · 对战助阵`, tx, ry + 47, rw - (icSz + 40));
    ctx.fillStyle = '#e7d5b8';
    ctx.font = '9.8px "PingFang SC", sans-serif';
    App.UI.drawWrappedText(ctx, art.desc || '', tx, ry + 62, rw - (icSz + 36), 13, 'left');
    ctx.restore();

    const effLv = Math.max(1, lv);
    const auraMultCur = 1 + (effLv - 1) * auraStep;
    const pHp = (art.hp || 0) + (effLv - 1) * (art.hpStep || 0);
    const pAtk = (art.atk || 0) + (effLv - 1) * (art.atkStep || 0);
    const pDef = (art.def || 0) + (effLv - 1) * (art.defStep || 0);
    const pCrit = +((art.crit || 0) * auraMultCur * 100).toFixed(1);

    if (lv <= 0) {
      const cardW = Math.floor((rw - 40) / 2), cardY = ry + 90, cardH = 92;
      App.UI.drawPanel(ctx, rx + 16, cardY, cardW, cardH, { r: 8, bg: 'rgba(20, 8, 5, 0.75)', border: '#b45309', lineWidth: 1.2 });
      App.UI.drawPanel(ctx, rx + 24 + cardW, cardY, cardW, cardH, { r: 8, bg: 'rgba(20, 8, 5, 0.75)', border: '#dc2626', lineWidth: 1.2 });

      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fde68a'; ctx.font = 'bold 10.5px "PingFang SC", sans-serif';
      ctx.fillText('【收集共鸣】', rx + 16 + cardW / 2, cardY + 17);
      ctx.fillStyle = '#fca5a5';
      ctx.fillText(`【出战本命 ×${actMult}】`, rx + 24 + cardW + cardW / 2, cardY + 17);

      ctx.textAlign = 'left';
      ctx.font = '10px "PingFang SC", sans-serif';
      const lx = rx + 23, rx2 = rx + 31 + cardW;
      ctx.fillStyle = '#f3e5c3';
      ctx.fillText(`武+${pAtk}  血+${pHp}`, lx, cardY + 38, cardW - 14);
      ctx.fillText(`防+${pDef}  暴+${pCrit}%`, lx, cardY + 56, cardW - 14);
      ctx.fillStyle = '#fbbf24'; ctx.font = '9.5px "PingFang SC", sans-serif';
      ctx.fillText(`每级: 武+${art.atkStep || 0} 血+${art.hpStep || 0}`, lx, cardY + 76, cardW - 14);

      ctx.font = '10px "PingFang SC", sans-serif';
      ctx.fillStyle = '#fef08a';
      ctx.fillText(`武+${Math.round(pAtk * actMult)}  血+${Math.round(pHp * actMult)}`, rx2, cardY + 38, cardW - 14);
      ctx.fillText(`防+${Math.round(pDef * actMult)}  暴+${+(pCrit * actMult).toFixed(1)}%`, rx2, cardY + 56, cardW - 14);
      ctx.fillStyle = '#4ade80'; ctx.font = '9.5px "PingFang SC", sans-serif';
      ctx.fillText(formatArtAuraLine(art, F, 1), rx2, cardY + 76, cardW - 14);
      ctx.restore();

      const matProg = C.getArtifactMaterialProgress ? C.getArtifactMaterialProgress(st.items, art) : { list: [], readyCount: 0, totalKinds: 0, allEnough: true };
      const matSecY = ry + 190;
      ctx.save();
      ctx.textAlign = 'left';
      ctx.fillStyle = '#fde68a';
      ctx.font = 'bold 10px "PingFang SC", sans-serif';
      ctx.fillText(`◆ 炼化四材（第${chNum}章掉落，点击灵材直达关卡）`, rx + 16, matSecY + 11, rw - 32);
      ctx.restore();

      const mw = 78, mh = 84, mGap = 6;
      const mStartX = rx + 16;
      const my = matSecY + 18;
      matProg.list.slice(0, 4).forEach((m, idx) => {
        const mx = mStartX + idx * (mw + mGap);
        const itCfg = m.item || { name: m.id, quality: art.quality };
        const stArr = Array.isArray(itCfg.dropStages) && itCfg.dropStages.length >= 2
          ? itCfg.dropStages
          : [(chNum - 1) * 8 + idx * 2 + 1, (chNum - 1) * 8 + idx * 2 + 2];
        const stageUnlocked = App.State.isStageUnlocked ? App.State.isStageUnlocked(stArr[0]) : true;
        const targetStage = (App.State.isStageUnlocked && App.State.isStageUnlocked(stArr[1])) ? stArr[1] : stArr[0];

        App.UI.drawPanel(ctx, mx, my, mw, mh, {
          r: 7,
          bg: m.enough ? 'rgba(20, 83, 45, 0.36)' : 'rgba(32, 14, 10, 0.85)',
          border: m.enough ? '#4ade80' : (QUAL_COLOR[itCfg.quality] || '#b45309'),
          lineWidth: m.enough ? 1.6 : 1.2,
        });

        App.Sprites.drawEquipIcon(ctx, m.id, mx + 6, my + 6, 28, {
          radius: 5,
          border: m.enough ? '#86efac' : (QUAL_COLOR[itCfg.quality] || '#facc15'),
          lineWidth: 1.2,
          noAnim: true,
        });

        ctx.save();
        ctx.textAlign = 'left';
        ctx.fillStyle = m.enough ? '#4ade80' : '#f87171';
        ctx.font = 'bold 10px sans-serif';
        ctx.fillText(`${m.have}/${m.need}`, mx + 38, my + 24, mw - 42);

        ctx.textAlign = 'center';
        ctx.fillStyle = '#fef3c7';
        ctx.font = 'bold 9.5px "PingFang SC", sans-serif';
        ctx.fillText(String(itCfg.name || '灵材').slice(0, 6), mx + mw / 2, my + 50, mw - 8);

        App.UI.roundRect(ctx, mx + 5, my + 58, mw - 10, 20, 4);
        ctx.fillStyle = m.enough ? 'rgba(22, 101, 52, 0.55)' : (stageUnlocked ? 'rgba(146, 64, 14, 0.55)' : 'rgba(41, 37, 36, 0.65)');
        ctx.fill();
        ctx.fillStyle = m.enough ? '#bbf7d0' : (stageUnlocked ? '#fef08a' : '#a8a29e');
        ctx.font = 'bold 8.5px "PingFang SC", sans-serif';
        ctx.fillText(m.enough ? '✓ 已集齐' : `${stArr[0]}~${stArr[1]}关▶`, mx + mw / 2, my + 71, mw - 12);
        ctx.restore();

        App.UI.addHit(mx, my, mw, mh, () => {
          if (!stageUnlocked) {
            App.UI.showToast(`请先推进主线至第 ${chNum} 章（第 ${stArr[0]}~${stArr[1]} 关）收集【${itCfg.name}】！`, '#fbbf24');
            return;
          }
          App.Main.goScene('map', { selectOrder: targetStage });
        });
      });

      const uGold = art.unlockGold || 18000, uSoul = art.unlockSoul || 320;
      const canUnlock = C.canUnlockArtifact ? C.canUnlockArtifact(st, art) : (st.gold >= uGold && st.soul >= uSoul && matProg.allEnough);
      App.UI.drawButton(ctx, rx + 16, ry + 312, rw - 32, 52, `✦ 凝魂炼化【${art.name}】`, {
        r: 9,
        grad: canUnlock ? ['#dc2626', '#7f1d1d'] : ['#442722', '#261310'],
        border: canUnlock ? '#fef08a' : '#78716c',
        color: canUnlock ? '#fffbeb' : '#d6d3d1',
        fontSize: 14,
        subText: `耗 ${uGold}钱 + ${uSoul}魂 + 四材(${matProg.readyCount}/${matProg.totalKinds || 4})`,
        disabled: App.State.isBusy(),
      }, () => App.State.unlockArtifact(art.id).then((r) => { if (r.ok) triggerFlash(); }));
    } else {
      const nextLv = Math.min(maxLv, lv + 1);
      const nextAuraMult = 1 + (nextLv - 1) * auraStep;
      const nHp = (art.hp || 0) + (nextLv - 1) * (art.hpStep || 0);
      const nAtk = (art.atk || 0) + (nextLv - 1) * (art.atkStep || 0);
      const nDef = (art.def || 0) + (nextLv - 1) * (art.defStep || 0);
      const nCrit = +((art.crit || 0) * nextAuraMult * 100).toFixed(1);

      const cardW = Math.floor((rw - 40) / 2), cardY = ry + 92, cardH = 136;
      App.UI.drawPanel(ctx, rx + 16, cardY, cardW, cardH, { r: 8, bg: 'rgba(20, 8, 5, 0.74)', border: '#b45309', lineWidth: 1.2 });
      App.UI.drawPanel(ctx, rx + 24 + cardW, cardY, cardW, cardH, { r: 8, bg: isAct ? 'rgba(127, 29, 29, 0.48)' : 'rgba(20, 8, 5, 0.74)', border: isAct ? '#fde047' : '#dc2626', lineWidth: isAct ? 1.8 : 1.2 });

      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fde68a'; ctx.font = 'bold 11px "PingFang SC", sans-serif';
      ctx.fillText('【收集共鸣】', rx + 16 + cardW / 2, cardY + 19);
      ctx.fillStyle = '#fca5a5';
      ctx.fillText(`【出战本命 ×${actMult}】`, rx + 24 + cardW + cardW / 2, cardY + 19);

      ctx.textAlign = 'left';
      ctx.font = '10.5px "PingFang SC", sans-serif';
      const lx = rx + 24, rx2 = rx + 32 + cardW;
      ctx.fillStyle = '#f3e5c3';
      ctx.fillText(`武力 +${pAtk}${!isMax ? '→+' + nAtk : ''}`, lx, cardY + 44, cardW - 16);
      ctx.fillText(`气血 +${pHp}${!isMax ? '→+' + nHp : ''}`, lx, cardY + 68, cardW - 16);
      ctx.fillText(`防御 +${pDef}${!isMax ? '→+' + nDef : ''}`, lx, cardY + 92, cardW - 16);
      ctx.fillText(`暴击 +${pCrit}%${!isMax && nCrit > pCrit ? '→+' + nCrit + '%' : ''}`, lx, cardY + 116, cardW - 16);

      ctx.fillStyle = '#fef08a';
      ctx.fillText(`武+${Math.round(pAtk * actMult)} 血+${Math.round(pHp * actMult)}`, rx2, cardY + 44, cardW - 16);
      ctx.fillText(`防+${Math.round(pDef * actMult)} 暴+${+(pCrit * actMult).toFixed(1)}%`, rx2, cardY + 68, cardW - 16);
      ctx.fillStyle = '#4ade80'; ctx.font = 'bold 10px "PingFang SC", sans-serif';
      ctx.fillText(formatArtAuraLine(art, F, lv), rx2, cardY + 94, cardW - 16);
      ctx.fillStyle = '#fde68a'; ctx.font = '9.5px "PingFang SC", sans-serif';
      ctx.fillText('✦ 对战悬浮轰击敌阵', rx2, cardY + 116, cardW - 16);
      ctx.restore();

      const progY = ry + 240;
      App.UI.drawPanel(ctx, rx + 16, progY, rw - 32, 42, { r: 7, bg: 'rgba(28, 12, 6, 0.80)', border: '#9a3412', lineWidth: 1.1 });
      ctx.save();
      ctx.textAlign = 'left';
      ctx.fillStyle = '#fde68a';
      ctx.font = 'bold 10.5px "PingFang SC", sans-serif';
      ctx.fillText(`强化进度：Lv.${lv} / ${maxLv}`, rx + 26, progY + 16);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#fbbf24';
      ctx.font = '10px "PingFang SC", sans-serif';
      ctx.fillText(isMax ? '已达最高等级' : '铜钱直升·放大共鸣', rx + rw - 26, progY + 16);
      ctx.restore();
      App.UI.drawBar(ctx, rx + 26, progY + 24, rw - 52, 9, Math.min(1, lv / maxLv), '#f59e0b', '#1c0a05');

      const btnY = ry + 298;
      const upGold = (art.upGoldBase || 3600) + (lv - 1) * (art.upGoldStep || 1800);
      const tribCount = App.State.getItemCountByCat('tribute');

      if (tribCount > 0) {
        const w1 = 132, w2 = 94, w3 = rw - 32 - w1 - w2 - 12;
        App.UI.drawButton(ctx, rx + 16, btnY, w1, 52, isMax ? '已满级' : `强化 Lv.${lv + 1}`, {
          r: 9,
          grad: (!isMax && st.gold >= upGold) ? ['#ea580c', '#9a3412'] : ['#4a2518', '#2a120a'],
          border: (!isMax && st.gold >= upGold) ? '#fef08a' : '#78716c',
          fontSize: 12,
          subText: isMax ? undefined : `${upGold}铜钱`,
          disabled: isMax || App.State.isBusy(),
        }, () => App.State.upgradeArtifact(art.id, false).then((r) => { if (r.ok) triggerFlash(); }));

        App.UI.drawButton(ctx, rx + 22 + w1, btnY, w2, 52, isMax ? '圆满' : '奇珍+1', {
          r: 9,
          grad: ['#b45309', '#78350f'],
          border: '#fde68a',
          fontSize: 11.5,
          subText: isMax ? undefined : `存${tribCount}件`,
          disabled: isMax || App.State.isBusy(),
        }, () => App.State.upgradeArtifact(art.id, true).then((r) => { if (r.ok) triggerFlash(); }));

        App.UI.drawButton(ctx, rx + 28 + w1 + w2, btnY, w3, 52, isAct ? '✓ 出战中' : '设为出战', {
          r: 9,
          grad: isAct ? ['#15803d', '#14532d'] : ['#b45309', '#78350f'],
          border: isAct ? '#bbf7d0' : '#fde047',
          fontSize: 11.5,
          subText: isAct ? '助战中' : '沙场显化',
          disabled: isAct || App.State.isBusy(),
        }, () => App.State.equipArtifact(art.id));
      } else {
        const wUpgrade = 198, wEquip = rw - 32 - wUpgrade - 8;
        App.UI.drawButton(ctx, rx + 16, btnY, wUpgrade, 52, isMax ? '强化已圆满' : `铜钱强化 → Lv.${lv + 1}`, {
          r: 9,
          grad: (!isMax && st.gold >= upGold) ? ['#ea580c', '#9a3412'] : ['#4a2518', '#2a120a'],
          border: (!isMax && st.gold >= upGold) ? '#fef08a' : '#78716c',
          fontSize: 13,
          subText: isMax ? `最高 Lv.${maxLv}` : `耗 ${upGold}铜钱 (存${st.gold})`,
          disabled: isMax || App.State.isBusy(),
        }, () => App.State.upgradeArtifact(art.id, false).then((r) => { if (r.ok) triggerFlash(); }));

        App.UI.drawButton(ctx, rx + 24 + wUpgrade, btnY, wEquip, 52, isAct ? '✓ 出战中' : '★ 设为出战', {
          r: 9,
          grad: isAct ? ['#15803d', '#14532d'] : ['#b45309', '#78350f'],
          border: isAct ? '#bbf7d0' : '#fde047',
          fontSize: 12.5,
          subText: isAct ? `属性×${actMult}` : '对战显化',
          disabled: isAct || App.State.isBusy(),
        }, () => App.State.equipArtifact(art.id));
      }
    }
  }

  // ================================================================ 主渲染入口

  function render(ctx, rawTime) {
    const time = rawTime || 0;
    const W = App.Platform.LOGICAL_W, H = App.Platform.LOGICAL_H;
    const safe = App.Platform.getSafeBounds ? App.Platform.getSafeBounds() : { panelLeft: 14, panelRight: W - 14, panelW: W - 28 };
    const PX = safe.panelLeft, PR = safe.panelRight, PW = safe.panelW;
    const st = App.State.get();

    // 全屏自适应左右分殿宽度
    LEFT_X = PX + 10;
    PANE_Y = 120;
    LEFT_W = Math.round((PW - 30) * 0.58);
    PANE_H = 402;
    RIGHT_X = LEFT_X + LEFT_W + 10;
    RIGHT_W = PR - 10 - RIGHT_X;

    ctx.fillStyle = '#1b0e07';
    App.Platform.fillScreen(ctx);
    App.Scenes.map.drawTopBar(ctx);

    drawStageBox(ctx, PX, 58, PW, 474, '#3a1d0e', '#241108', '#d97706');

    App.UI.drawPanel(ctx, PX + 10, 64, PW - 20, 48, { r: 10, bg: '#1c0b05', border: '#b45309', lineWidth: 1.6 });

    const forgeIcon = App.Assets.get('icon_forge');
    if (forgeIcon) ctx.drawImage(forgeIcon, PX + 18, 70, 36, 36);
    ctx.save();
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 16.5px "PingFang SC", serif';
    ctx.fillText('锻器坊', PX + 59, 88);
    ctx.restore();

    const tabStartX = PX + 120;
    const tabGap = 8;
    const tabAvailW = (PR - 56) - tabStartX;
    const tw = Math.floor((tabAvailW - tabGap * (TABS.length - 1)) / TABS.length);
    const th = 36;
    TABS.forEach((tab, idx) => {
      const tx = tabStartX + idx * (tw + tabGap), ty = 70;
      const on = activeTab === tab.id;
      ctx.save();
      App.UI.roundRect(ctx, tx, ty, tw, th, 9);
      if (on) {
        const g = ctx.createLinearGradient(tx, ty, tx, ty + th);
        g.addColorStop(0, tab.grad[0]);
        g.addColorStop(1, tab.grad[1]);
        ctx.fillStyle = g;
      } else {
        ctx.fillStyle = 'rgba(56, 28, 14, 0.78)';
      }
      ctx.fill();
      ctx.strokeStyle = on ? '#fef08a' : 'rgba(217, 119, 6, 0.48)';
      ctx.lineWidth = on ? 2.2 : 1.2;
      ctx.stroke();

      drawTabGlyph(ctx, tab.id, tx + 22, ty + th / 2, on ? '#fef08a' : tab.accent, on);

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = on ? '#fffbeb' : '#e7d5b8';
      ctx.font = `bold ${on ? 15 : 14}px "PingFang SC", sans-serif`;
      ctx.fillText(tab.label, tx + 40, ty + th / 2 + 0.5, tw - 46);

      if (on) {
        ctx.fillStyle = '#fde047';
        App.UI.roundRect(ctx, tx + 18, ty + th - 3, tw - 36, 3, 1.5);
        ctx.fill();
      }
      ctx.restore();

      App.UI.addHit(tx, ty, tw, th, () => switchTab(tab.id));
    });

    App.UI.drawCloseButton(ctx, PR - 48, 72, 32, () => App.Main.goScene('map'));

    if (activeTab === 'enhance') renderEnhancePage(ctx, st, time);
    else if (activeTab === 'star') renderStarPage(ctx, st, time);
    else if (activeTab === 'synth') renderSynthPage(ctx, st, time);
    else if (activeTab === 'advance') renderAdvancePage(ctx, st, time);
    else if (activeTab === 'reforge') renderReforgePage(ctx, st, time);
    else if (activeTab === 'artifact') renderArtifactPage(ctx, st, time);

    if (flashTimer > 0) {
      ctx.save();
      ctx.globalAlpha = (flashTimer / 0.75) * 0.24;
      const gCx = RIGHT_X + RIGHT_W / 2;
      const g = ctx.createRadialGradient(gCx, 280, 10, gCx, 280, 210);
      g.addColorStop(0, '#fef08a');
      g.addColorStop(1, 'rgba(254, 240, 138, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(RIGHT_X, PANE_Y, RIGHT_W, PANE_H);
      ctx.restore();
    }
  }

  App.Scenes = App.Scenes || {};
  App.Scenes.forge = { enter, update, render };
})(typeof globalThis !== 'undefined' ? globalThis : window);
