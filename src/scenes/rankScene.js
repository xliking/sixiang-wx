(function (root) {
  const App = (root.SiXiang = root.SiXiang || {});

  const TABS = [
    { id: 'power', label: '战力榜', unit: '战力' },
    { id: 'level', label: '等级榜', unit: '主公等级' },
    { id: 'stage', label: '征战榜', unit: '通关关卡' },
    { id: 'tower', label: '天梯榜', unit: '铜雀层数' },
    { id: 'arena', label: '演武榜', unit: '战力' },
    { id: 'guild', label: '联盟榜', unit: '成员' },
  ];
  let tab = 'power';
  let scrollY = 0;
  let maxScrollY = 0;
  let data = {};
  let loading = false;

  async function load() {
    const t = tab;
    loading = true;
    try {
      const res = await App.API.get('/api/rank/list?type=' + t);
      if (res && res.ok) data[t] = res;
      else if (res && res.msg) App.UI.showToast(res.msg, '#f87171');
    } finally {
      loading = false;
    }
  }

  function enter(params) {
    tab = (params && params.tab) || 'power';
    scrollY = 0;
    data = {};
    load();
  }

  function onDrag(dx, dy) {
    if (maxScrollY > 0) {
      scrollY = Math.max(0, Math.min(maxScrollY, scrollY - dy));
    }
  }

  function render(ctx) {
    const W = App.Platform.LOGICAL_W, H = App.Platform.LOGICAL_H;
    const safe = App.Platform.getSafeBounds ? App.Platform.getSafeBounds() : { panelLeft: 14, panelRight: W - 14, panelW: W - 28 };
    const PX = safe.panelLeft, PR = safe.panelRight;
    const C = App.Config;
    ctx.fillStyle = '#c8ad78';
    App.Platform.fillScreen(ctx);
    App.Scenes.map.drawTopBar(ctx);

    // ================= 左侧竖排榜单筛选栏 =================
    const sideX = PX, sideW = 138, panelY = 58, panelH = 474;
    App.UI.drawPanel(ctx, sideX, panelY, sideW, panelH, { r: 12, bg: '#3b1c0c', border: '#b4823c', lineWidth: 1.8 });
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 14px "PingFang SC", serif';
    ctx.fillText('九州风云榜', sideX + sideW / 2, panelY + 26);
    ctx.restore();

    TABS.forEach((t, i) => {
      const act = tab === t.id;
      const by = panelY + 46 + i * 48;
      App.UI.drawButton(ctx, sideX + 8, by, sideW - 16, 40, t.label, {
        r: 8,
        grad: act ? ['#d97706', '#92400e'] : ['#291308', '#1f0e06'],
        border: act ? '#fef08a' : 'rgba(212, 163, 75, 0.35)',
        color: act ? '#fffbeb' : '#e7d5b8',
        fontSize: 12.5,
      }, () => {
        if (tab !== t.id) {
          tab = t.id;
          scrollY = 0;
          if (!data[t.id]) load();
        }
      });
      if (act) {
        ctx.save();
        ctx.fillStyle = '#fef08a';
        App.UI.roundRect(ctx, sideX + 11, by + 10, 3.5, 20, 2);
        ctx.fill();
        ctx.restore();
      }
    });

    // ================= 右侧全宽上下滚动榜单主区（无分页！） =================
    const mainX = sideX + sideW + 8;
    const mainW = PR - mainX;
    const mainCX = mainX + mainW / 2;
    App.UI.drawPanel(ctx, mainX, panelY, mainW, panelH, { r: 12, bg: '#f4e6c4', border: '#7c4a21', lineWidth: 2 });

    const meta = TABS.find((t) => t.id === tab) || TABS[0];
    const res = data[tab];
    const list = (res && res.list) || [];
    const isGuild = tab === 'guild';

    const rowX = mainX + 14;
    const rowW = mainW - 34;
    const colRankX = rowX + 36;
    const colNameX = rowX + 94;
    const colFacX = rowX + Math.round(rowW * 0.48);
    const colLvX = rowX + Math.round(rowW * 0.67);
    const colValX = rowX + rowW - 18;

    // 固定表头
    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#92400e';
    ctx.font = 'bold 12px "PingFang SC", sans-serif';
    ctx.textAlign = 'center'; ctx.fillText('名次', colRankX, panelY + 24);
    ctx.textAlign = 'left'; ctx.fillText(isGuild ? '联盟' : '主公', colNameX, panelY + 24);
    ctx.fillText(isGuild ? '盟主' : '阵营', colFacX, panelY + 24);
    ctx.fillText('等级', colLvX, panelY + 24);
    ctx.textAlign = 'right'; ctx.fillText(meta.unit, colValX, panelY + 24);
    ctx.restore();

    const clipY = panelY + 38;
    const hasMe = !!(res && res.me);
    const clipH = panelH - 46 - (hasMe ? 46 : 6);
    const rowH = 38;
    const contentH = list.length * rowH;
    maxScrollY = Math.max(0, contentH - clipH);
    scrollY = Math.max(0, Math.min(maxScrollY, scrollY));

    if (loading && !list.length) {
      App.UI.drawPanelLoading(ctx, mainCX, 280, '正在誊录风云榜…');
    } else if (!list.length) {
      ctx.save(); ctx.textAlign = 'center'; ctx.fillStyle = '#92400e'; ctx.font = '14px "PingFang SC", sans-serif';
      ctx.fillText(isGuild ? '还没有联盟，去创建第一个吧' : '榜上暂时无人', mainCX, 280); ctx.restore();
    } else {
      ctx.save();
      ctx.beginPath();
      ctx.rect(mainX + 8, clipY, mainW - 16, clipH);
      ctx.clip();

      list.forEach((row, i) => {
        const y = clipY + 2 + i * rowH - scrollY;
        if (y + 32 < clipY || y > clipY + clipH) return;
        const top3 = row.rank <= 3;
        App.UI.drawPanel(ctx, rowX, y, rowW, 32, { r: 7, bg: top3 ? '#fde9a8' : '#fff7e0', border: top3 ? '#d97706' : '#c9a66b', lineWidth: 1 });
        ctx.save();
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'center';
        ctx.fillStyle = top3 ? '#b45309' : '#451a03';
        ctx.font = `bold ${top3 ? 15 : 13}px "PingFang SC", sans-serif`;
        ctx.fillText(String(row.rank), colRankX, y + 16);
        ctx.textAlign = 'left';
        ctx.fillStyle = '#451a03';
        ctx.font = 'bold 13px "PingFang SC", sans-serif';
        ctx.fillText(row.name + (row.npc ? '（系统军团）' : ''), colNameX, y + 16, Math.max(120, colFacX - colNameX - 16));
        ctx.fillStyle = '#92400e';
        ctx.font = '12px "PingFang SC", sans-serif';
        ctx.fillText(isGuild ? (row.leader || '') : ((C.FACTIONS[row.faction] || {}).name || '-'), colFacX, y + 16, Math.max(80, colLvX - colFacX - 12));
        ctx.fillText('Lv.' + (row.lv || 1), colLvX, y + 16);
        ctx.textAlign = 'right';
        ctx.fillStyle = '#b45309';
        ctx.font = 'bold 13px "PingFang SC", sans-serif';
        ctx.fillText(isGuild ? row.value + ' 人' : String(row.value), colValX, y + 16);
        ctx.restore();
      });
      ctx.restore();

      if (maxScrollY > 0) {
        const sbX = mainX + mainW - 10;
        const thumbH = Math.max(34, Math.round((clipH / (clipH + maxScrollY)) * clipH));
        const thumbY = clipY + Math.round((scrollY / maxScrollY) * (clipH - thumbH));
        ctx.save();
        App.UI.roundRect(ctx, sbX, clipY, 5, clipH, 2.5);
        ctx.fillStyle = 'rgba(124, 74, 33, 0.22)'; ctx.fill();
        App.UI.roundRect(ctx, sbX, thumbY, 5, thumbH, 2.5);
        ctx.fillStyle = 'rgba(180, 83, 9, 0.8)'; ctx.fill();
        ctx.restore();
      }
    }

    // 底部个人名次胶囊条
    const me = res && res.me;
    if (me) {
      App.UI.drawPanel(ctx, rowX, panelY + panelH - 44, mainW - 28, 36, { r: 8, bg: '#451a03', border: '#d4a34b', lineWidth: 1.4 });
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 13px "PingFang SC", sans-serif';
      const text = isGuild
        ? (me.value !== undefined ? `我的联盟：${me.name}（Lv.${me.lv} · ${me.value} 人）` : '我还没有加入联盟')
        : `我的名次：${me.rank ? '第 ' + me.rank + ' 名' : '未上榜'}  ·  ${meta.unit} ${me.value || 0}`;
      ctx.fillText(text, mainCX, panelY + panelH - 26);
      ctx.restore();
    }
  }

  App.Scenes = App.Scenes || {};
  App.Scenes.rank = { enter, render, onDrag };
})(typeof globalThis !== 'undefined' ? globalThis : window);
