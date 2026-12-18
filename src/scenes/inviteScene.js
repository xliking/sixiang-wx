(function (root) {
  const App = (root.SiXiang = root.SiXiang || {});

  let info = null;
  let loading = false;

  async function load() {
    loading = true;
    try {
      const res = await App.API.get('/api/invite/info');
      if (res && res.ok) info = res;
    } finally {
      loading = false;
      if (App.Main && App.Main.markDirty) App.Main.markDirty(300);
    }
  }

  function enter() {
    load();
  }

  function label(ctx, text, x, y, font, color, align, maxW) {
    ctx.save();
    ctx.textAlign = align || 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.font = font;
    if (maxW) ctx.fillText(text, x, y, maxW);
    else ctx.fillText(text, x, y);
    ctx.restore();
  }

  function drawDarkCard(ctx, x, y, w, h, opts) {
    const o = opts || {};
    const r = o.r != null ? o.r : 12;
    ctx.save();
    App.UI.roundRect(ctx, x, y, w, h, r);
    const g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, o.bgTop || 'rgba(46, 22, 12, 0.93)');
    g.addColorStop(1, o.bgBot || 'rgba(24, 11, 7, 0.95)');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = o.border || '#b4823c';
    ctx.lineWidth = o.lineWidth || 1.5;
    ctx.stroke();
    ctx.fillStyle = 'rgba(254, 240, 138, 0.14)';
    ctx.fillRect(x + 12, y + 2.5, w - 24, 1.2);
    ctx.restore();
  }

  function drawSeal(ctx, cx, cy, r, text) {
    ctx.save();
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 3;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    const g = ctx.createLinearGradient(cx, cy - r, cx, cy + r);
    g.addColorStop(0, '#92400e');
    g.addColorStop(1, '#3b1408');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    label(ctx, text || '袍', cx, cy + 1, `bold ${Math.round(r * 0.68)}px "PingFang SC", serif`, '#fef08a', 'center');
    ctx.restore();
  }

  function doShare() {
    const titles = info.shareTitles || [];
    const title = titles[Math.floor(Math.random() * Math.max(1, titles.length))] || '群英志';
    const code = info.code;
    const shared = App.Platform.share(title, 'inviter=' + code, undefined, () => {
      App.UI.showToast('邀请文案已复制，发给好友吧（邀请码 ' + code + '）', '#93c5fd');
    });
    if (!shared && App.Platform.isWechat) return;
    if (info.shareLeft > 0) App.State.shareClaim().then((res) => { if (res.ok) load(); });
  }

  function render(ctx) {
    const W = App.Platform.LOGICAL_W, H = App.Platform.LOGICAL_H;
    const safe = App.Platform.getSafeBounds
      ? App.Platform.getSafeBounds()
      : { panelLeft: 14, panelRight: W - 14, panelW: W - 28, centerX: W / 2 };
    const PL = safe.panelLeft, PW = safe.panelW;

    // 1. 全屏三国山河背景 + 深赭玄墨暗角遮罩
    ctx.fillStyle = '#180d08';
    App.Platform.fillScreen(ctx);
    const bgImg = App.Assets && (App.Assets.get('bg_map') || App.Assets.get('bg_battle_chibi') || App.Assets.get('bg_battle'));
    if (bgImg && bgImg.width) {
      ctx.save();
      const vp = App.Platform.getViewport ? App.Platform.getViewport() : { left: 0, top: 0, width: W, height: H };
      const sc = Math.max(vp.width / bgImg.width, vp.height / bgImg.height);
      const dw = bgImg.width * sc, dh = bgImg.height * sc;
      ctx.globalAlpha = 0.36;
      ctx.drawImage(bgImg, vp.left + (vp.width - dw) / 2, vp.top + (vp.height - dh) / 2, dw, dh);
      const ov = ctx.createLinearGradient(0, 0, 0, H);
      ov.addColorStop(0, 'rgba(20, 10, 6, 0.74)');
      ov.addColorStop(0.5, 'rgba(28, 14, 8, 0.58)');
      ov.addColorStop(1, 'rgba(14, 7, 4, 0.86)');
      ctx.globalAlpha = 1;
      ctx.fillStyle = ov;
      ctx.fillRect(vp.left, vp.top, vp.width, vp.height);
      ctx.restore();
    }

    App.Scenes.map.drawTopBar(ctx);

    const topY = 58;
    const totalH = 472;

    if (!info) {
      drawDarkCard(ctx, PL, topY, PW, totalH, { border: '#b4823c', lineWidth: 1.6 });
      App.UI.drawPanelLoading(ctx, PL + PW / 2, topY + totalH / 2, '正在清点同袍名册…');
      return;
    }

    const gap = 10;
    const leftW = Math.round((PW - gap * 2) * 0.33);
    const midW = Math.round((PW - gap * 2) * 0.38);
    const rightW = PW - gap * 2 - leftW - midW;
    const lx = PL;
    const mx = lx + leftW + gap;
    const rx = mx + midW + gap;

    // -------------------- 左栏：专属邀请码 + 分享 + 绑定邀请人 --------------------
    drawDarkCard(ctx, lx, topY, leftW, totalH, { border: '#d4a34b', lineWidth: 1.7 });

    drawSeal(ctx, lx + 38, topY + 38, 22, '袍');
    label(ctx, '同袍共战 · 邀请令', lx + 70, topY + 28, 'bold 16px "PingFang SC", serif', '#fef08a', 'left', leftW - 82);
    label(ctx, '应邀后自动互加好友，可随时约战', lx + 70, topY + 48, '10.5px "PingFang SC", sans-serif', '#5eead4', 'left', leftW - 82);

    // 专属邀请码鎏金框
    ctx.save();
    App.UI.roundRect(ctx, lx + 14, topY + 72, leftW - 28, 86, 10);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
    label(ctx, '我的专属邀请码', lx + leftW / 2, topY + 92, '11.5px "PingFang SC", sans-serif', '#d6b685', 'center');
    label(ctx, info.code, lx + leftW / 2, topY + 128, 'bold 34px "Georgia", serif', '#fef08a', 'center');

    const bGap = 10;
    const bW = Math.floor((leftW - 28 - bGap) / 2);
    App.UI.drawButton(ctx, lx + 14, topY + 166, bW, 46, '复制邀请码', {
      r: 9, grad: ['#0369a1', '#0c4a6e'], border: '#bae6fd', fontSize: 15.5,
    }, () => {
      const code = info.code;
      App.Platform.copyText(code, () => App.UI.showToast('邀请码已复制：' + code, '#93c5fd'));
    });
    App.UI.drawButton(ctx, lx + 14 + bW + bGap, topY + 166, bW, 46, '分享给好友', {
      r: 9, grad: ['#0f766e', '#115e59'], border: '#99f6e4', fontSize: 15.5,
    }, doShare);

    // 每日分享奖励条
    ctx.save();
    App.UI.roundRect(ctx, lx + 14, topY + 222, leftW - 28, 56, 8);
    ctx.fillStyle = 'rgba(255, 240, 210, 0.06)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(212, 163, 75, 0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
    label(ctx, `每日分享奖励（剩余 ${info.shareLeft} 次）`, lx + 24, topY + 238, '11px "PingFang SC", sans-serif', '#d6b685');
    label(ctx, (info.shareRewards || []).join(' · '), lx + 24, topY + 260, 'bold 12px "PingFang SC", sans-serif', '#4ade80', 'left', leftW - 48);

    // 绑定邀请人卡片
    ctx.save();
    App.UI.roundRect(ctx, lx + 14, topY + 288, leftW - 28, totalH - 302, 10);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.30)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(212, 163, 75, 0.35)';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.restore();
    if (info.inviter) {
      label(ctx, '我的引荐同袍（已自动结为好友）', lx + leftW / 2, topY + 344, '11.5px "PingFang SC", sans-serif', '#5eead4', 'center');
      label(ctx, info.inviter, lx + leftW / 2, topY + 382, 'bold 20px "PingFang SC", serif', '#fef08a', 'center', leftW - 48);
    } else {
      label(ctx, '填写好友邀请码（并自动互加好友）：', lx + 24, topY + 312, '11.5px "PingFang SC", sans-serif', '#fde68a', 'left', leftW - 48);
      ctx.save();
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#4ade80';
      ctx.font = 'bold 12px "PingFang SC", sans-serif';
      App.UI.drawWrappedText(ctx, (info.inviteeRewards || []).join(' · '), lx + 24, topY + 340, leftW - 48, 19, 'left');
      ctx.restore();
      App.UI.drawButton(ctx, lx + 24, topY + totalH - 68, leftW - 48, 40,
        info.canBind ? '填写好友邀请码' : '已超过可填写的等级', {
          r: 8,
          grad: info.canBind ? ['#d97706', '#92400e'] : ['#44403c', '#292524'],
          border: info.canBind ? '#fef08a' : '#78716c',
          fontSize: 13,
          disabled: !info.canBind,
        }, () => {
          App.Platform.promptText('输入好友的邀请码（绑定后自动互加好友）', (text) => {
            App.State.bindInviter(String(text || '').trim()).then((res) => {
              if (res && res.ok) {
                load();
                if (App.API && App.API.refreshFriends) App.API.refreshFriends();
              }
            });
          });
        });
    }

    // -------------------- 中栏：有效邀请阶梯重赏 --------------------
    drawDarkCard(ctx, mx, topY, midW, totalH, { border: '#c48d3b', lineWidth: 1.6 });
    label(ctx, `🏆 有效邀请：${info.validCount} 人`, mx + 16, topY + 26, 'bold 15px "PingFang SC", serif', '#fef08a');
    label(ctx, `好友达 Lv.${info.validLordLv} 计为有效`, mx + midW - 16, topY + 26, '11px "PingFang SC", sans-serif', '#cbb38a', 'right');

    (info.milestones || []).slice(0, 4).forEach((m, i) => {
      const y = topY + 52 + i * 102;
      const reached = info.validCount >= m.count;
      ctx.save();
      App.UI.roundRect(ctx, mx + 12, y, midW - 24, 90, 10);
      ctx.fillStyle = reached && !m.claimed ? 'rgba(217, 119, 6, 0.22)' : 'rgba(255, 240, 210, 0.06)';
      ctx.fill();
      ctx.strokeStyle = reached && !m.claimed ? '#fde047' : 'rgba(212, 163, 75, 0.34)';
      ctx.lineWidth = reached && !m.claimed ? 1.6 : 1;
      ctx.stroke();
      ctx.restore();

      label(ctx, `邀请 ${m.count} 位有效好友`, mx + 24, y + 24, 'bold 13.5px "PingFang SC", serif', '#fef08a');
      ctx.save();
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#4ade80';
      ctx.font = '11.5px "PingFang SC", sans-serif';
      App.UI.drawWrappedText(ctx, (m.rewards || []).join(' · '), mx + 24, y + 52, midW - 122, 18, 'left');
      ctx.restore();

      App.UI.drawButton(ctx, mx + midW - 92, y + 26, 68, 38,
        m.claimed ? '已领取' : (reached ? '领取' : `${info.validCount}/${m.count}`), {
          r: 8,
          grad: reached && !m.claimed ? ['#d97706', '#92400e'] : ['#44403c', '#292524'],
          border: reached && !m.claimed ? '#fef08a' : '#78716c',
          fontSize: 12.5,
          disabled: m.claimed || !reached,
        }, () => App.State.claimInvite(m.count).then((res) => { if (res.ok) load(); }));
    });

    // -------------------- 右栏：我邀请的同袍名册 --------------------
    drawDarkCard(ctx, rx, topY, rightW, totalH, { border: '#b4823c', lineWidth: 1.5 });
    const invitees = info.invitees || [];
    label(ctx, `🤝 已邀同袍（${invitees.length}）`, rx + 14, topY + 26, 'bold 14.5px "PingFang SC", serif', '#fef08a');
    label(ctx, '自动绑定好友', rx + rightW - 14, topY + 26, '10.5px "PingFang SC", sans-serif', '#5eead4', 'right');

    if (!invitees.length) {
      label(ctx, '还没有同袍应邀', rx + rightW / 2, topY + totalH / 2 - 22, 'bold 13.5px "PingFang SC", serif', '#fde68a', 'center');
      label(ctx, '分享专属邀请码给好友，绑定后自动成为好友并解锁约战！',
        rx + rightW / 2, topY + totalH / 2 + 8, '11px "PingFang SC", sans-serif', '#a89070', 'center', rightW - 28);
    } else {
      invitees.slice(0, 10).forEach((p, i) => {
        const y = topY + 52 + i * 35;
        ctx.save();
        App.UI.roundRect(ctx, rx + 10, y, rightW - 20, 30, 7);
        ctx.fillStyle = 'rgba(255, 240, 210, 0.06)';
        ctx.fill();
        ctx.strokeStyle = p.valid ? 'rgba(74, 222, 128, 0.30)' : 'rgba(212, 163, 75, 0.20)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();

        label(ctx, p.name, rx + 20, y + 15, 'bold 12px "PingFang SC", sans-serif', '#fef08a', 'left', rightW - 122);
        label(ctx, `Lv.${p.lv}`, rx + rightW - 76, y + 15, '11px "PingFang SC", sans-serif', '#d6b685', 'right');
        label(ctx, p.valid ? '有效' : '未达标', rx + rightW - 18, y + 15, 'bold 11px "PingFang SC", sans-serif', p.valid ? '#4ade80' : '#a8a29e', 'right');
      });
    }

    // 右栏底部快捷前往群雄逐鹿约战
    App.UI.drawButton(ctx, rx + 12, topY + totalH - 60, rightW - 24, 48, '⚔ 前往群雄逐鹿约战好友', {
      r: 9, grad: ['#c85a17', '#8c2d0b'], border: '#fef08a', fontSize: 15,
    }, () => App.Main.goScene('duel'));
  }

  App.Scenes = App.Scenes || {};
  App.Scenes.invite = { enter, render };
})(typeof globalThis !== 'undefined' ? globalThis : window);
