(function (root) {
  const App = (root.SiXiang = root.SiXiang || {});
  let storageKey = '';
  let step = null;

  // 只保存未完成的步骤。布阵弹窗和战局不会跨登录保留，重进时从地图继续。
  function enterMap(newPlayer, cleared) {
    const id = App.State.getProfile().playerId;
    storageKey = id ? 'sixiang_guide_' + id : '';
    const pending = storageKey && App.Platform.loadStorage(storageKey);
    step = null;
    if (cleared > 0) {
      if (pending) finish();
    } else if (newPlayer) {
      step = 'deploy';
      if (storageKey) App.Platform.saveStorage(storageKey, step);
    } else if (pending === 'deploy' || pending === 'march') {
      step = pending;
    }
  }

  function finish() {
    step = null;
    if (storageKey) App.Platform.clearStorage(storageKey);
  }

  function drawMap(ctx, time, deploying, cost) {
    if (!step) return;
    if (deploying) {
      show(ctx, time, 'ready', 2, '这里能换将，也能一键选出最强阵容。', '先用初始阵容，点「完成」回到地图。', () => {
        step = 'march';
        if (storageKey) App.Platform.saveStorage(storageKey, step);
      });
    } else if (step === 'deploy') {
      show(ctx, time, 'deploy', 1, '主公，我是阿团！让我陪你打第一仗。', '点「排兵布阵」，看看谁能随你出征。');
    } else {
      show(ctx, time, 'march', 3, '第一座城已经选好，拿下它就能继续进军。', '点「击鼓应战」，本次出征消耗 ' + cost + ' 粮草。');
    }
  }

  // 只停场景更新。引擎的 paused 会同时禁止玩家操作兵种卡。
  function isTeachingBattle(b) {
    return !!step && b.mode === 'city' && b.level.order === 1 && b.status === 'fighting'
      && b.introTimer <= 0 && !b.userPaused && !b.retreatConfirmOpen && !b.settingsPaused
      && !b.adPaused && !(b.pendingStratagems && b.pendingStratagems.length) && !b.aimingUnit;
  }

  function drawBattle(ctx, time, b) {
    const troop = App.UI.getGuideHit('troop');
    if (step !== 'skill' && troop) {
      show(ctx, time, 'troop', 4, '武将会主动进攻，咱们派兵助阵！',
        '点「' + troop.meta.name + '」持续派兵，再点一次就停。', () => { step = 'skill'; });
    } else {
      const auto = b.autoSkill;
      show(ctx, time, 'skill', 5, auto ? '自动大招已开启，武将满怒后会择机出招。' : '武将满怒时，点头像就能放大招。',
        auto ? '想亲自指挥？点亮框里的开关就能切换。' : '也可以点「自动大招」，交给武将自己放。', finish,
        auto ? '保持自动' : '保持手动');
    }
  }

  function show(ctx, time, id, index, line1, line2, after, alternative) {
    const ui = App.UI;
    const target = ui.getGuideHit(id);
    if (!target) {
      if (alternative) finish();
      return;
    }
    const { x, y, w, h, onClick, meta } = target;
    // 复用本帧按钮的真实位置和回调，避免遮罩下误触或连续点击触发两次。
    ui.clearHits();
    ui.addHit(x, y, w, h, () => {
      ui.clearHits();
      const result = onClick(meta);
      if (after && result !== false) after();
    }, meta);

    const W = App.Platform.LOGICAL_W, H = App.Platform.LOGICAL_H;
    const above = y > H / 2;
    const cx = x + w / 2;
    const bx = Math.max(112, Math.min(W - 418, cx - 202));
    const by = above ? y - 170 : y + h + 72;
    const vp = App.Platform.getViewport();
    ctx.save();
    ctx.fillStyle = 'rgba(9, 13, 23, 0.60)';
    ctx.fillRect(vp.left - 1, vp.top - 1, vp.width + 2, (y - 4) - (vp.top - 1));
    ctx.fillRect(vp.left - 1, y + h + 4, vp.width + 2, (vp.bottom + 1) - (y + h + 4));
    ctx.fillRect(vp.left - 1, y - 4, (x - 4) - (vp.left - 1), h + 8);
    ctx.fillRect(x + w + 4, y - 4, (vp.right + 1) - (x + w + 4), h + 8);
    const pulse = Math.sin(time * 5);
    ctx.strokeStyle = '#ffe583';
    ctx.lineWidth = 2.5;
    ctx.shadowColor = '#ffae20';
    ctx.shadowBlur = 8 + 4 * pulse;
    ui.roundRect(ctx, x - 4, y - 4, w + 8, h + 8, 10);
    ctx.stroke();
    ctx.translate(cx, above ? y - 18 + pulse * 4 : y + h + 18 - pulse * 4);
    if (!above) ctx.scale(1, -1);
    ctx.beginPath();
    ctx.moveTo(-12, -9);
    ctx.lineTo(0, 0);
    ctx.lineTo(12, -9);
    ctx.lineWidth = 5;
    ctx.lineJoin = ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ui.drawPanel(ctx, bx, by, 400, 116, { r: 15, bg: '#fff3d6', border: '#d49b47', lineWidth: 2 });
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 16px "PingFang SC", sans-serif';
    ctx.fillStyle = '#903919';
    ctx.fillText('小白虎 · 阿团', bx + 28, by + 25);
    ctx.font = 'bold 14px sans-serif';
    ctx.fillStyle = '#106b67';
    ctx.fillText(index + ' / 5', bx + 150, by + 25);
    ctx.font = '16px "PingFang SC", sans-serif';
    ctx.fillStyle = '#442615';
    ctx.fillText(line1, bx + 28, by + 60, 356);
    ctx.font = 'bold 16px "PingFang SC", sans-serif';
    ctx.fillStyle = '#095f58';
    ctx.fillText(line2, bx + 28, by + 88, 356);
    drawTiger(ctx, bx - 42, by + 53, time);
    ctx.restore();

    const leave = () => { ui.clearHits(); finish(); };
    ui.drawButton(ctx, bx + 286, by + 8, 104, 34, '跳过全部', {
      r: 9, grad: ['#785642', '#503522'], border: '#d4a34b', fontSize: 14,
    }, leave);
    if (alternative) {
      ui.drawButton(ctx, bx + 190, by + 8, 92, 34, alternative, {
        r: 9, grad: ['#188477', '#105951'], border: '#e7c879', fontSize: 14,
      }, leave);
    }
  }

  function drawTiger(ctx, x, y, time) {
    const ink = '#302a3e', white = '#fffcf1', jade = '#11877e', gold = '#ffce5b';
    function oval(cx, cy, rx, ry, color, outline) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, ry / rx);
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.restore();
      ctx.fillStyle = color;
      ctx.fill();
      if (outline) { ctx.strokeStyle = ink; ctx.lineWidth = 2.6; ctx.stroke(); }
    }
    function stroke(color, width, x1, y1, x2, y2, x3, y3) {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo(x2, y2, x3, y3);
      ctx.lineWidth = width;
      ctx.strokeStyle = color;
      ctx.stroke();
    }
    ctx.save();
    ctx.translate(x, y + 4 * Math.sin(3 * time));
    ctx.lineCap = 'round';
    // 绣金领巾和铃铛
    oval(0, 31, 28, 24, white, true);
    oval(0, 29, 30, 11, jade, true);
    oval(0, 40, 8, 8, gold, true);
    stroke(ink, 2, -3, 42, 0, 40, 3, 42);
    oval(-21, 47, 12, 8, white, true);
    oval(21, 47, 12, 8, white, true);
    ctx.save();
    ctx.rotate(0.06 * Math.sin(time * 2));
    for (const s of [-1, 1]) {
      oval(32 * s, -32, 16, 17, white, true);
      oval(32 * s, -32, 10, 11, '#f99b85');
    }
    oval(0, -6, 45, 37, white, true);
    stroke(jade, 5, -11, -34, 0, -32, 11, -34);
    stroke(jade, 4, -7, -26, 0, -24, 7, -26);
    stroke(jade, 5, 0, -39, 0, -30, 0, -20);
    const blink = time % 3.6 < 0.14;
    for (const s of [-1, 1]) {
      stroke(ink, 4, 42 * s, -10, 39 * s, -9, 34 * s, -9);
      stroke(ink, 3, 42 * s, -2, 39 * s, -3, 37 * s, -3);
      oval(26 * s, 8, 8, 4, '#ffb49a');
      const ex = 18 * s + 2;
      if (blink) stroke(ink, 3, ex - 6, 0, ex, -6, ex + 6, 0);
      else {
        oval(ex, -4, 7, 10, ink);
        oval(ex, 0, 5, 4, jade);
        oval(ex - 2, -8, 3, 3, '#fff');
      }
      stroke(ink, 2.3, 2, 9, 2 + 4 * s, 15, 2 + 9 * s, 9);
    }
    oval(2, 6, 4, 3, ink);
    ctx.restore();
    ctx.translate(-30, 36);
    ctx.rotate(-0.65 + 0.32 * Math.sin(time * 5));
    oval(0, -13, 11, 15, white, true);
    oval(0, -12, 6, 5, '#f99b85');
    for (const dx of [-5, 0, 5]) oval(dx, -20, 1.9, 2.2, '#f99b85');
    ctx.restore();
  }

  App.Guide = { enterMap, drawMap, drawBattle, isTeachingBattle };
})(typeof globalThis !== 'undefined' ? globalThis : window);
