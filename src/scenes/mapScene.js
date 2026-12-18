(function (root) {
  const App = (root.SiXiang = root.SiXiang || {});
  let activeChapter = 1;
  let selectedOrder = 1;
  let sweepModal = null; // 扫荡战利品捷报弹窗状态
  let showDeployModal = false; // 排兵布阵 · 九州点将台弹窗
  let deployFilterTroop = 'all';
  let deployPage = 0;
  let selectedDeploySlot = -1;
  let inMapRender = false;
  let showFriendModal = false;
  let friendTab = 'friends'; // 'friends' | 'requests'
  let friendScrollY = 0;
  let friendMaxScrollY = 0;
  let friendSearchModal = null; // { keyword, list }
  let confirmRemoveFriend = null; // { playerId, nickname }

  function openFriendModal() {
    showFriendModal = true;
    friendTab = 'friends';
    friendScrollY = 0;
    friendSearchModal = null;
    confirmRemoveFriend = null;
    if (App.API && App.API.refreshFriends) App.API.refreshFriends();
  }

  function openFriendSearchModal() {
    App.Platform.promptText('输入要添加的主公 ID（如 100001）或主公名称：', async (txt) => {
      const kw = String(txt || '').trim();
      if (!kw) return;
      const res = await App.API.searchPlayers(kw);
      if (!res || !res.ok) {
        App.UI.showToast((res && res.msg) || '搜索失败', '#f87171');
        return;
      }
      friendSearchModal = { keyword: kw, list: res.list || [] };
      if (App.Main && App.Main.markDirty) App.Main.markDirty(400);
    }, { placeholder: '主公 ID 或名称', maxLength: 20 });
  }

  function onDrag(dx, dy) {
    if (showFriendModal && !friendSearchModal && !confirmRemoveFriend && friendMaxScrollY > 0) {
      friendScrollY = Math.max(0, Math.min(friendMaxScrollY, friendScrollY - dy));
    }
  }

  function openDeployModal() {
    showDeployModal = true;
    selectedDeploySlot = -1;
  }

  function enter(params) {
    const st = App.State.get();
    App.Guide.enterMap(!!(params && params.newPlayer), st.maxClearedOrder);
    const progressOrder = Math.min(App.Config.TOTAL_STAGES, (st.maxClearedOrder || 0) + 1);
    const targetOrder = (params && params.selectOrder)
      ? Math.max(1, Math.min(App.Config.TOTAL_STAGES, Number(params.selectOrder) || progressOrder))
      : progressOrder;
    activeChapter = Math.ceil(targetOrder / App.Config.STAGES_PER_CHAPTER);
    selectedOrder = targetOrder;
    sweepModal = null;
    showDeployModal = !!(params && params.openDeploy);
    showFriendModal = !!(params && params.openFriends);
    friendSearchModal = null;
    confirmRemoveFriend = null;
    friendScrollY = 0;
    if (showFriendModal && App.API && App.API.refreshFriends) App.API.refreshFriends();
    deployFilterTroop = 'all';
    deployPage = 0;
    selectedDeploySlot = -1;
  }

  let showProfile = false;

  // 个人信息弹窗：名号、ID、阵营、战力等，可改名、复制 ID
  function drawProfileModal(ctx) {
    if (!showProfile) return;
    const W = App.Platform.LOGICAL_W, H = App.Platform.LOGICAL_H;
    const st = App.State.get(), pf = App.State.getProfile(), fac = App.Config.FACTIONS[st.factionId] || {};
    App.UI.addHit(0, 0, W, H, () => {});
    ctx.save(); ctx.fillStyle = 'rgba(0, 0, 0, 0.6)'; App.Platform.fillScreen(ctx); ctx.restore();
    const x = W / 2 - 210, y = 110, w = 420, h = 320;
    App.UI.drawPanel(ctx, x, y, w, h, { r: 14, bg: '#f4e6c4', border: '#7c4a21', lineWidth: 2.4 });
    App.UI.drawWoodHeader(ctx, x + 10, y + 10, w - 20, 40);
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fef08a'; ctx.font = 'bold 16px "PingFang SC", serif';
    ctx.fillText('主公名帖', x + w / 2, y + 30);
    ctx.fillStyle = fac.color || '#78716c'; App.UI.roundRect(ctx, x + 28, y + 68, 64, 64, 12); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 30px "PingFang SC", serif';
    ctx.fillText(fac.badge || '', x + 60, y + 100);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#451a03'; ctx.font = 'bold 20px "PingFang SC", serif';
    ctx.fillText(pf.nickname || '', x + 108, y + 84);
    ctx.fillStyle = '#92400e'; ctx.font = '13px "PingFang SC", sans-serif';
    ctx.fillText(`ID：${pf.playerId || '-'}`, x + 108, y + 114);
    const rows = [['阵营', fac.name || '-'], ['主公等级', 'Lv.' + (st.lordLevel || 1)], ['军团战力', App.State.getTeamPower()], ['主线进度', '第 ' + (st.maxClearedOrder || 0) + ' 关'],
      ['名将', Object.keys(st.ownedGenerals || {}).length + ' 名'], ['神兽', Object.keys(st.ownedBeasts || {}).length + ' 只'], ['演武排名', (st.arenaRank || 9999) >= 9999 ? '未入榜' : '第 ' + st.arenaRank + ' 名'], ['登录天数', (pf.loginDays || 1) + ' 天']];
    ctx.font = '13px "PingFang SC", sans-serif';
    rows.forEach((r, i) => {
      const rx = x + 30 + (i % 2) * 190, ry = y + 160 + Math.floor(i / 2) * 26;
      ctx.fillStyle = '#92400e'; ctx.fillText(r[0], rx, ry);
      ctx.fillStyle = '#451a03'; ctx.fillText(String(r[1]), rx + 70, ry);
    });
    ctx.restore();
    App.UI.drawButton(ctx, x + 22, y + h - 54, 88, 38, '修改名号', { r: 9, grad: ['#d97706', '#92400e'], border: '#fef08a', fontSize: 12.5 }, () => {
      App.Platform.promptText('请输入新的名号（2~8 个字）', (name) => App.State.rename(name));
    });
    App.UI.drawButton(ctx, x + 118, y + h - 54, 88, 38, '复制 ID', { r: 9, grad: ['#6b381b', '#43200d'], border: '#d4a34b', fontSize: 12.5 }, () => {
      App.Platform.copyText(String(pf.playerId || ''), () => {
        App.UI.showToast('ID 已复制：' + pf.playerId, '#fde68a');
      });
    });
    App.UI.drawButton(ctx, x + 214, y + h - 54, 88, 38, '意见反馈', { r: 9, grad: ['#9a3412', '#6b2110'], border: '#fde68a', fontSize: 12.5 }, () => {
      showProfile = false;
      App.Main.goScene('mail', { tab: 'feedback' });
    });
    App.UI.drawButton(ctx, x + 310, y + h - 54, 88, 38, '关闭', { r: 9, grad: ['#574c43', '#3b322b'], border: '#d6be92', fontSize: 12.5 }, () => { showProfile = false; });
  }

  // 子页面标题与返回路径映射（王者荣耀式统一顶部导航）
  const SUBPAGE_META = {
    roster: { title: '名将营', res: ['gold', 'ingot', 'soul'] },
    warehouse: { title: '军备仓库', res: ['gold', 'ingot', 'stamina'] },
    arena: { title: '演武场', res: ['gold', 'ingot', 'stamina'] },
    duel: { title: '群雄逐鹿', back: 'map', res: ['gold', 'ingot'] },
    beast: { title: '四象兽栏', res: ['gold', 'ingot', 'rope'] },
    beastDungeon: { title: '神兽副本', res: ['gold', 'ingot', 'rope'] },
    hire: { title: '聚贤佣馆', res: ['gold', 'ingot', 'soul'] },
    mail: { title: '邮件公告', res: ['gold', 'ingot'] },
    forge: { title: '锻器坊', res: ['gold', 'ingot', 'soul'] },
    camp: { title: '练兵营', res: ['gold', 'ingot'] },
    market: { title: '九州坊市', res: ['gold', 'ingot'] },
    rank: { title: '风云榜', back: 'arena', res: ['gold', 'ingot'] },
    shop: { title: '铜钱商城', res: ['gold', 'ingot'] },
    ingotShop: { title: '元宝商店', res: ['gold', 'ingot'] },
    wheel: { title: '天命抽奖', res: ['gold', 'ingot'] },
    activity: { title: '福利活动', res: ['gold', 'ingot'] },
    settings: { title: '主公名帖与设置', res: ['gold', 'ingot'] },
    invite: { title: '邀请好友', res: ['gold', 'ingot'] },
    guild: { title: '九州联盟', res: ['gold', 'ingot'] },
    cityWar: { title: '九州夺城', back: 'guild', res: ['gold', 'ingot', 'stamina'] },
    worldBoss: { title: '世界BOSS', res: ['gold', 'ingot'] },
    challenge: { title: '征战秘境', res: ['gold', 'ingot', 'stamina'] },
    bazhen: { title: '武侯八阵图', back: 'challenge', res: ['gold', 'ingot'] },
    tower: { title: '铜雀天梯', res: ['gold', 'ingot'] },
    demon: { title: '魔将挑战', res: ['gold', 'ingot'] },
    bond: { title: '宿命将星谱', res: ['gold', 'ingot', 'soul'] },
  };

  function drawTopBar(ctx) {
    const safe = App.Platform.getSafeBounds ? App.Platform.getSafeBounds() : {
      left: 10, topLeft: 10, right: App.Platform.LOGICAL_W - 10,
      topBarRight: App.Platform.LOGICAL_W - 10, menuSafeRight: App.Platform.LOGICAL_W - 10,
    };
    const vp = App.Platform.getViewport ? App.Platform.getViewport() : {
      left: 0, top: 0, right: App.Platform.LOGICAL_W, bottom: App.Platform.LOGICAL_H,
      width: App.Platform.LOGICAL_W, height: App.Platform.LOGICAL_H,
    };
    const barLeft = safe.topLeft != null ? safe.topLeft : safe.left;
    const rightAnchor = safe.menuSafeRight != null ? safe.menuSafeRight : safe.topBarRight;
    const st = App.State.get();
    const fac = App.Config.FACTIONS[st.factionId];
    App.State.syncStamina();

    const sec = App.State.getNextStaminaSeconds();
    const tStr = st.stamina >= App.State.STAMINA_MAX
      ? '满'
      : `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    const staAdLimit = ((App.Config.AD_REWARDS || {}).stamina || {}).dailyLimit || 8;
    const remainStaAds = Math.max(0, staAdLimit - ((st.adCounts || {}).stamina || 0));
    const adGoldAmt = App.State.getAdRewardAmount ? App.State.getAdRewardAmount('gold_top', 'gold') : 2000;
    const adStaAmt = App.State.getAdRewardAmount ? App.State.getAdRewardAmount('stamina', 'stamina') : 20;
    const adsOn = !!(App.Config && App.Config.isAdEnabled && App.Config.isAdEnabled());

    const claimGoldAd = () => {
      App.Platform.showRewardedAd('stamina', `观看激励视频，免费领取 +${adGoldAmt} 铜钱军饷！`, () => {
        App.State.claimAd('gold_top');
      });
    };
    const claimStaminaAd = () => {
      if (st.stamina >= App.State.STAMINA_MAX) {
        App.UI.showToast(`当前粮草体力已满（${App.State.STAMINA_MAX}/${App.State.STAMINA_MAX}），快去出征攻城吧！`, '#fde047');
        return;
      }
      if (remainStaAds <= 0) {
        if (App.API && App.API.subscribeNotice && App.API.getSubscribeQuota('stamina') <= 0) {
          App.API.subscribeNotice('stamina');
          return;
        }
        App.UI.showToast('今日广告补粮次数已用完，可使用仓库行军粮草丹！', '#fbbf24');
        return;
      }
      App.Platform.showRewardedAd('stamina', `观看激励视频，立刻恢复 +${adStaAmt} 粮草体力！`, () => {
        App.State.claimAd('stamina');
      });
    };
    const openExchange = () => {
      if (App.UI && App.UI.openExchangeModal) App.UI.openExchangeModal();
    };

    const drawMiniResource = (kind, x, y, w, h) => {
      if (kind === 'gold') {
        App.UI.drawResCapsule(ctx, 'res_gold', x, y, w, h, `${st.gold}`, {
          color: '#fbbf24', border: 'rgba(251, 191, 36, 0.58)', glow: 'rgba(251, 191, 36, 0.35)',
          fontSize: 11.5, plusBadge: adsOn, plusColor: '#d97706', onPlusClick: adsOn ? claimGoldAd : null,
        }, adsOn ? claimGoldAd : null);
      } else if (kind === 'ingot') {
        App.UI.drawResCapsule(ctx, 'res_ingot', x, y, w, h, `${st.ingot || 0}`, {
          color: '#fef08a', border: 'rgba(250, 204, 21, 0.68)', glow: 'rgba(245, 158, 11, 0.42)',
          fontSize: 11.5, plusBadge: adsOn, plusColor: '#b45309', onPlusClick: adsOn ? openExchange : null,
        }, openExchange);
      } else if (kind === 'soul') {
        App.UI.drawResCapsule(ctx, 'res_soul', x, y, w, h, `${st.soul}`, {
          color: '#f0abfc', border: 'rgba(232, 121, 249, 0.55)', glow: 'rgba(217, 70, 239, 0.36)', fontSize: 11.5,
        }, () => App.Main.goScene('roster'));
      } else if (kind === 'stamina') {
        const staFull = st.stamina >= App.State.STAMINA_MAX;
        App.UI.drawResCapsule(ctx, 'res_stamina', x, y, w, h, `${st.stamina}/${App.State.STAMINA_MAX}`, {
          color: '#bbf7d0', border: 'rgba(74, 222, 128, 0.58)', glow: 'rgba(74, 222, 128, 0.35)',
          fontSize: 11.5, ratio: Math.min(1, st.stamina / App.State.STAMINA_MAX), barColor: 'rgba(22, 163, 74, 0.42)',
          plusBadge: adsOn, plusColor: '#16a34a', plusDisabled: remainStaAds <= 0 || staFull,
          onPlusClick: adsOn ? claimStaminaAd : null,
        }, adsOn ? claimStaminaAd : null);
      } else if (kind === 'rope') {
        const ropeTxt = (st.goldRopes || 0) > 0 ? `索${st.ropes}·金${st.goldRopes}` : `缚索 ${st.ropes}`;
        App.UI.drawResCapsule(ctx, 'res_rope', x, y, w, h, ropeTxt, {
          color: '#7dd3fc', border: 'rgba(56, 189, 248, 0.55)', glow: 'rgba(56, 189, 248, 0.36)', fontSize: 11,
        }, () => App.Main.goScene('beastDungeon'));
      } else if (kind === 'power') {
        const maxDep = (App.Config.PARAMS && App.Config.PARAMS.maxDeploy) || 5;
        const heroPower = App.State.getDeployHeroPower ? App.State.getDeployHeroPower() : App.State.getTeamPower();
        App.UI.drawResCapsule(ctx, 'res_power', x, y, w, h, `战力 ${heroPower}`, {
          color: '#fde047', border: 'rgba(250, 204, 21, 0.65)', glow: 'rgba(249, 115, 22, 0.40)', fontSize: 11.5,
        }, () => {
          if (inMapRender) openDeployModal();
          else App.Main.goScene('map', { openDeploy: true });
        });
      }
    };

    const RES_WIDTH = { gold: 146, ingot: 106, soul: 138, stamina: 116, rope: 128, power: 154 };

    // ==================== 模式 A：大地图主大厅（左上名片 + 铜钱/元宝/体力 + 居中关卡牌匾 + 战力） ====================
    if (inMapRender) {
      const mapRight = Math.min(safe.topBarRight || rightAnchor, rightAnchor + 36);
      const availW = Math.max(700, mapRight - barLeft);
      const compact = availW < 880;
      const gap = compact ? 5 : 7;
      const cardGap = gap + 2;
      const cardW = compact ? 156 : 168;
      const goldW = compact ? 132 : 144;
      const ingotW = compact ? 82 : 92;
      const staminaW = compact ? 96 : 104;
      const powerW = compact ? 140 : 154;
      const fixedW = cardW + cardGap + goldW + gap + ingotW + gap + staminaW + gap + gap + powerW;
      const chapterW = Math.max(200, Math.min(280, availW - fixedW));

      // 左上角半透明暗金主公名片
      const cardX = barLeft;
      const cardY = 8;
      const cardH = 40;
      ctx.save();
      App.UI.roundRect(ctx, cardX, cardY, cardW, cardH, 10);
      const cg = ctx.createLinearGradient(cardX, cardY, cardX, cardY + cardH);
      cg.addColorStop(0, 'rgba(34, 18, 9, 0.88)');
      cg.addColorStop(1, 'rgba(18, 9, 4, 0.82)');
      ctx.fillStyle = cg;
      ctx.fill();
      ctx.strokeStyle = 'rgba(217, 165, 74, 0.72)';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.fillStyle = fac.color;
      App.UI.roundRect(ctx, cardX + 6, cardY + 5, 30, 30, 7);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 15px "PingFang SC", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(fac.badge, cardX + 21, cardY + 20);

      const nextExp = App.State.getExpForNextLevel(st.lordLevel || 1);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 11.5px "PingFang SC", sans-serif';
      const pf = App.State.getProfile();
      ctx.fillText(`${(pf.nickname || '').slice(0, 6)}  Lv.${st.lordLevel || 1}`, cardX + 43, cardY + 18, cardW - 52);
      App.UI.drawBar(ctx, cardX + 43, cardY + 25, cardW - 54, 6.5, (st.lordExp || 0) / nextExp, '#38bdf8', '#1e293b');
      ctx.restore();
      App.UI.addHit(cardX, cardY, cardW, cardH, () => { App.Main.goScene('settings'); });

      // 左侧资源：铜钱、元宝
      let rx = cardX + cardW + cardGap;
      drawMiniResource('gold', Math.round(rx), 12, goldW, 32);
      rx += goldW + gap;
      drawMiniResource('ingot', Math.round(rx), 12, ingotW, 32);
      rx += ingotW + gap;

      // 中间：当前章节关卡牌匾
      const chX = Math.round(rx);
      const chY = 12;
      const chH = 32;
      const chCenterX = chX + chapterW / 2;
      const progressOrder = Math.min(App.Config.TOTAL_STAGES, (st.maxClearedOrder || 0) + 1);
      const progressCh = Math.ceil(progressOrder / App.Config.STAGES_PER_CHAPTER);
      const chInfo = App.Config.getChapterInfo(activeChapter);
      App.UI.drawPanel(ctx, chX, chY, chapterW, chH, { r: 16, bg: 'rgba(42, 22, 10, 0.92)', border: '#d4a34b', lineWidth: 1.6 });
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 12px "PingFang SC", serif';
      ctx.fillText(`群英志 · ${chInfo.name}`, chCenterX, chY + chH / 2 + 0.5, chapterW - 18);
      ctx.restore();

      // 若翻阅到后续章节预览时，牌匾正下方提供一键【◀ 回当前战线】胶囊签
      if (activeChapter !== progressCh) {
        App.UI.drawButton(ctx, Math.round(chCenterX - 58), chY + chH + 5, 116, 22, '◀ 回当前战线', {
          r: 11, grad: ['#b45309', '#78350f'], border: '#fde047', fontSize: 10,
        }, () => {
          activeChapter = progressCh;
          selectedOrder = progressOrder;
        });
      }

      rx += chapterW + gap;
      // 关卡牌匾右侧：体力、战力
      drawMiniResource('stamina', Math.round(rx), 12, staminaW, 32);
      rx += staminaW + gap;
      drawMiniResource('power', Math.round(rx), 12, powerW, 32);
      return;
    }

    // ==================== 模式 B：所有功能子页面（王者荣耀式通宽顶栏：左「‹ 返回 | 标题」，右 2~3 项精简货币） ====================
    // 1. 全屏通宽暗檀鎏金顶部导航条（y = vp.top .. 50，与下方主面板严丝合缝）
    const navH = 50;
    ctx.save();
    const bgG = ctx.createLinearGradient(0, 0, 0, navH);
    bgG.addColorStop(0, '#2b1509');
    bgG.addColorStop(0.55, '#1d0e06');
    bgG.addColorStop(1, '#140903');
    ctx.fillStyle = bgG;
    ctx.fillRect(vp.left - 2, vp.top - 2, vp.width + 4, navH - (vp.top - 2));

    // 底边精致鎏金横线 + 柔和投影
    const lineG = ctx.createLinearGradient(vp.left, 0, vp.right, 0);
    lineG.addColorStop(0, 'rgba(180, 125, 48, 0.15)');
    lineG.addColorStop(0.2, 'rgba(245, 198, 92, 0.82)');
    lineG.addColorStop(0.8, 'rgba(245, 198, 92, 0.82)');
    lineG.addColorStop(1, 'rgba(180, 125, 48, 0.15)');
    ctx.fillStyle = lineG;
    ctx.fillRect(vp.left - 2, navH - 1.5, vp.width + 4, 1.5);
    ctx.restore();

    // 3. 左侧：王者式「‹ 返回」按钮 + 鎏金竖线 + 当前子页面大标题
    const curScene = (App.Main && App.Main.getScene) ? App.Main.getScene() : '';
    const meta = SUBPAGE_META[curScene] || { title: '群英志', res: ['gold', 'ingot'] };
    const backTarget = meta.back || 'map';

    const backX = barLeft;
    const backY = 10;
    const backW = 74;
    const backH = 30;
    ctx.save();
    App.UI.roundRect(ctx, backX, backY, backW, backH, 15);
    const btnG = ctx.createLinearGradient(backX, backY, backX, backY + backH);
    btnG.addColorStop(0, 'rgba(120, 62, 22, 0.88)');
    btnG.addColorStop(1, 'rgba(66, 31, 10, 0.92)');
    ctx.fillStyle = btnG;
    ctx.fill();
    ctx.strokeStyle = 'rgba(245, 198, 92, 0.72)';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 13.5px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('‹  返回', backX + backW / 2 - 1, backY + backH / 2 + 0.5);

    // 竖金分割线 + 页面标题
    const divX = backX + backW + 14;
    ctx.fillStyle = 'rgba(245, 198, 92, 0.45)';
    ctx.fillRect(divX, 15, 1.5, 20);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff6d6';
    ctx.font = 'bold 17px "PingFang SC", serif';
    ctx.fillText(meta.title, divX + 12, 26);
    ctx.restore();

    App.UI.addHit(backX - 4, backY - 4, backW + 8, backH + 8, () => {
      App.Main.goScene(backTarget);
    });

    // 4. 右侧：仅显示与当前子页面相关的 2~3 个精简货币胶囊（加宽加高更醒目）
    const subRes = meta.res || ['gold', 'ingot'];
    const subGap = 10;
    const subTotalW = subRes.reduce((s, k) => s + RES_WIDTH[k], 0) + subGap * (subRes.length - 1);
    let sx = Math.max(divX + 120, rightAnchor - subTotalW);
    subRes.forEach((k) => {
      drawMiniResource(k, Math.round(sx), 9, RES_WIDTH[k], 32);
      sx += RES_WIDTH[k] + subGap;
    });
  }

  // 子页面已全面统一为右上角【✕】关闭圆章按钮与满屏对称布局，不再绘制冗余底部返回条
  function drawBottomNav() {
    // no-op: kept for backward-compatibility
  }

  // 顶部双排古风圆章入口（60px 大尺寸 + 15px 清晰大标签，手机端易看易点）
  function drawFloatingImageBadge(ctx, imgKey, x, y, label, hasRedDot, time, onClick, topTag, fallbackGlyph) {
    const spr = imgKey === 'icon_team_raid' ? null : App.Assets.get(imgKey);
    const size = 60;
    const cx = x + size / 2;
    const cy = y + size / 2;
    const needsMedallion = !spr || imgKey.indexOf('res_') === 0;

    ctx.save();
    const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, 34);
    g.addColorStop(0, 'rgba(250, 204, 21, 0.40)');
    g.addColorStop(1, 'rgba(250, 204, 21, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, 34, 0, Math.PI * 2);
    ctx.fill();

    if (needsMedallion) {
      const rg = ctx.createRadialGradient(cx, cy - 3, 2, cx, cy, 28);
      rg.addColorStop(0, '#6b2414');
      rg.addColorStop(1, '#2b0f08');
      ctx.beginPath();
      ctx.arc(cx, cy, 27.5, 0, Math.PI * 2);
      ctx.fillStyle = rg;
      ctx.fill();

      const ringG = ctx.createLinearGradient(x, y, x, y + size);
      ringG.addColorStop(0, '#fef08a');
      ringG.addColorStop(0.5, '#d97706');
      ringG.addColorStop(1, '#78350f');
      ctx.strokeStyle = ringG;
      ctx.lineWidth = 2.8;
      ctx.stroke();

      ctx.strokeStyle = '#451a03';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, 29, 0, Math.PI * 2);
      ctx.stroke();

      if (spr) {
        const inner = 36;
        ctx.drawImage(spr, cx - inner / 2, cy - inner / 2, inner, inner);
      } else if (imgKey === 'icon_team_raid') {
        App.RaidBoss.badge(ctx, cx, cy);
      } else if (imgKey === 'icon_settings' && App.UI && App.UI.drawVectorGear) {
        App.UI.drawVectorGear(ctx, cx, cy, 15.5, '#fef08a');
      } else if (fallbackGlyph) {
        ctx.fillStyle = '#fef08a';
        ctx.font = 'bold 24px "PingFang SC", serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(fallbackGlyph, cx, cy + 0.5);
      }
    } else {
      ctx.drawImage(spr, x, y, size, size);
    }

    if (topTag) {
      ctx.fillStyle = 'rgba(38, 18, 8, 0.94)';
      App.UI.roundRect(ctx, x - 3, y - 5, size + 6, 19, 9.5);
      ctx.fill();
      ctx.strokeStyle = '#d4a34b';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = '#fde68a';
      ctx.font = 'bold 11.5px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(topTag, cx, y + 4.8, size + 2);
    }

    const pillW = size + 18;
    const pillH = 25;
    ctx.fillStyle = 'rgba(38, 18, 8, 0.95)';
    App.UI.roundRect(ctx, cx - pillW / 2, y + size - 6, pillW, pillH, 12.5);
    ctx.fill();
    ctx.strokeStyle = '#e5b65c';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 15px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, cx, y + size + 6.8, pillW - 4);

    if (hasRedDot) {
      ctx.fillStyle = '#dc2626';
      ctx.strokeStyle = '#fef3c7';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(x + size - 3, y + 6, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    App.UI.addHit(cx - pillW / 2 - 2, y - 4, pillW + 4, size + 24, onClick);
  }

  // 醒目易点的古风檀木翻章侧签（38×82，手机端清晰大字 + 宽裕触控热区）
  function drawSideChapterArrow(ctx, dir, x, y, disabled, onClick) {
    const w = 38, h = 82;
    ctx.save();
    App.UI.roundRect(ctx, x, y, w, h, 10);
    if (disabled) {
      ctx.fillStyle = 'rgba(68, 64, 60, 0.50)';
    } else {
      const bg = ctx.createLinearGradient(x, y, x, y + h);
      bg.addColorStop(0, 'rgba(110, 50, 22, 0.94)');
      bg.addColorStop(1, 'rgba(54, 22, 9, 0.96)');
      ctx.fillStyle = bg;
    }
    ctx.fill();
    ctx.strokeStyle = disabled ? 'rgba(120, 113, 108, 0.65)' : '#f59e0b';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    const col = disabled ? '#a8a29e' : '#fef08a';
    ctx.fillStyle = col;
    const cx = x + w / 2, ay = y + 20;
    ctx.beginPath();
    if (dir < 0) {
      ctx.moveTo(cx - 6.5, ay);
      ctx.lineTo(cx + 4.5, ay - 7.5);
      ctx.lineTo(cx + 4.5, ay + 7.5);
    } else {
      ctx.moveTo(cx + 6.5, ay);
      ctx.lineTo(cx - 4.5, ay - 7.5);
      ctx.lineTo(cx - 4.5, ay + 7.5);
    }
    ctx.closePath();
    ctx.fill();

    ctx.font = 'bold 13px "PingFang SC", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(dir < 0 ? '上' : '下', cx, y + 46);
    ctx.fillText('章', cx, y + 64);
    ctx.restore();

    if (!disabled) App.UI.addHit(x - 8, y - 8, w + 16, h + 16, onClick);
  }

  // 章节城池防重叠布局与未解锁暗色城池贴图缓存（避免每帧 O(N^2) 迭代与 iOS 不兼容的 ctx.filter）
  let cachedLayoutKey = '';
  let cachedLayoutNodes = null;
  let cachedSortedBodies = null;
  let lockedCityCvs = null;
  let lockedCitySrc = null;
  let redDotRev = -1;
  let cachedChestCount = 0;
  let cachedDemonRedDot = false;

  function getLockedCityCanvas(spr, w, h) {
    if (lockedCityCvs && lockedCitySrc === spr) return lockedCityCvs;
    if (!App.Platform || !App.Platform.createOffscreen) return null;
    const cw = Math.max(32, Math.round(w * 2));
    const ch = Math.max(32, Math.round(h * 2));
    const cvs = App.Platform.createOffscreen(cw, ch);
    if (!cvs) return null;
    const g = cvs.getContext('2d');
    if (!g) return null;
    g.clearRect(0, 0, cw, ch);
    g.drawImage(spr, 0, 0, cw, ch);
    try {
      g.save();
      g.globalCompositeOperation = 'color';
      g.fillStyle = '#78716c';
      g.fillRect(0, 0, cw, ch);
      g.restore();
    } catch (e) {}
    g.save();
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = 'rgba(30, 41, 59, 0.42)';
    g.fillRect(0, 0, cw, ch);
    g.globalCompositeOperation = 'destination-in';
    g.drawImage(spr, 0, 0, cw, ch);
    g.restore();
    lockedCityCvs = cvs;
    lockedCitySrc = spr;
    return cvs;
  }

  // ★ 自动排布章节城池坐标与铭牌防重叠解算器（按章节+安全区宽度缓存，宽屏自适应舒展排布！）
  function layoutChapterCities(ctx, chLevels, cacheKey, safe) {
    if (cacheKey && cacheKey === cachedLayoutKey && cachedLayoutNodes) {
      return cachedLayoutNodes;
    }
    const sb = safe || { left: 10, right: 950, width: 940, centerX: 480 };
    const minXBound = sb.left + 44;
    const maxXBound = sb.right - 44;
    // 与顶部双排功能图标区完全一致的动态宽屏坐标，精准避让「匹配」与「组队讨伐」等边缘图标
    const topLeftX0 = (sb.topLeft != null ? sb.topLeft : sb.left) + 8;
    const topAvailW = Math.max(760, sb.right - topLeftX0 - 8);
    const topStepX = Math.min(84, Math.max(72, Math.floor((topAvailW - 72) / 11.2)));
    const leftBadgeEnd = topLeftX0 + topStepX * 4 + 76;
    const rightBadgeStart = sb.right - 66 - topStepX * 5 - 12;

    ctx.save();
    ctx.font = 'bold 12.5px "PingFang SC", sans-serif';
    const rawMinX = chLevels.reduce((m, lv) => Math.min(m, lv.x), Infinity);
    const rawMaxX = chLevels.reduce((m, lv) => Math.max(m, lv.x), -Infinity);
    const rawSpanX = Math.max(1, rawMaxX - rawMinX);

    const nodes = chLevels.map((lv, idx) => {
      const label = `${lv.order}.${lv.name}`;
      const pillW = Math.max(94, Math.ceil(ctx.measureText(label).width + 18));
      const halfW = Math.max(44, Math.ceil(pillW / 2));
      return {
        lv,
        idx,
        label,
        pillW,
        halfW,
        nx: sb.centerX,
        ny: lv.y + 34,
      };
    });
    ctx.restore();

    // 将本章节关卡水平舒展铺开到左右翻章侧签之间的完整可用宽度，增大节点间距
    if (nodes.length > 1) {
      const firstHalf = nodes[0].halfW;
      const lastHalf = nodes[nodes.length - 1].halfW;
      const usableLeft = minXBound + firstHalf + 6;
      const usableRight = maxXBound - lastHalf - 6;
      const usableSpan = Math.max(200, usableRight - usableLeft);
      nodes.forEach((n) => {
        const ratio = (n.lv.x - rawMinX) / rawSpanX;
        n.nx = usableLeft + ratio * usableSpan;
      });
    }

    const clampNode = (n) => {
      // 严格避开左右翻章侧签
      n.nx = Math.max(minXBound + n.halfW, Math.min(maxXBound - n.halfW, n.nx));
      // 计入城池关隘本体半宽与顶部「★已攻克」角标高度，杜绝与左上/右上双排功能图标区及底部详情栏重叠
      const bodyHalfW = Math.max(38, n.halfW);
      const underSideBadges = (n.nx - bodyHalfW < leftBadgeEnd) || (n.nx + bodyHalfW > rightBadgeStart);
      const minTopY = underSideBadges ? 278 : 238;
      n.ny = Math.max(minTopY, Math.min(396, n.ny));
    };

    nodes.forEach(clampNode);

    // 城池本体(高约52px) + 底部铭牌(下延约42px) 完整占位碰撞解算，确保文字绝不遮挡相邻城池图标
    const minFullDy = 98;
    for (let iter = 0; iter < 20; iter++) {
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const a = nodes[i], b = nodes[j];
          const minDx = (a.pillW + b.pillW) * 0.5 + 16;
          const dx = b.nx - a.nx;
          const dy = b.ny - a.ny;
          const overlapX = minDx - Math.abs(dx);
          const overlapY = minFullDy - Math.abs(dy);
          if (overlapX > 0 && overlapY > 0) {
            const signX = dx >= 0 ? 1 : -1;
            const signY = Math.abs(dy) < 6 ? ((i % 2 === 0) ? -1 : 1) : (dy >= 0 ? 1 : -1);
            // 优先沿更易分离的方向推开，兼顾横向舒展与纵向错落
            if (overlapX <= overlapY * 1.35) {
              const pushX = overlapX * 0.52;
              a.nx -= signX * pushX;
              b.nx += signX * pushX;
              const pushY = overlapY * 0.14;
              a.ny -= signY * pushY;
              b.ny += signY * pushY;
            } else {
              const pushX = overlapX * 0.25;
              a.nx -= signX * pushX;
              b.nx += signX * pushX;
              const pushY = overlapY * 0.45;
              a.ny -= signY * pushY;
              b.ny += signY * pushY;
            }
          }
        }
      }
      nodes.forEach(clampNode);
    }

    nodes.forEach((n) => {
      n.labelX = n.nx;
      n.labelY = n.ny + 29;
    });

    // 最终铭牌级碰撞兜底：确保铭牌彼此及铭牌与相邻城池本体零像素重叠
    for (let iter = 0; iter < 6; iter++) {
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const a = nodes[i], b = nodes[j];
          const minW = (a.pillW + b.pillW) * 0.5 + 8;
          const minH = 28;
          const dx = b.labelX - a.labelX;
          const dy = b.labelY - a.labelY;
          if (Math.abs(dx) < minW && Math.abs(dy) < minH) {
            const py = (minH - Math.abs(dy)) * 0.55;
            const sy = dy >= 0 ? 1 : -1;
            a.labelY -= sy * py;
            b.labelY += sy * py;
          }
        }
      }
      // 铭牌与其它城池图标防遮挡微调
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        for (let j = 0; j < nodes.length; j++) {
          if (i === j) continue;
          const b = nodes[j];
          const hitW = a.pillW * 0.5 + 36;
          const dx = a.labelX - b.nx;
          if (Math.abs(dx) < hitW) {
            const labelTop = a.labelY - 13;
            const labelBot = a.labelY + 13;
            const bodyTop = b.ny - 52;
            const bodyBot = b.ny + 16;
            if (labelBot > bodyTop && labelTop < bodyBot) {
              if (a.ny < b.ny) {
                // a 在 b 上方：轻微横向外移铭牌避开 b 的城头
                const dir = dx <= 0 ? -1 : 1;
                a.labelX += dir * Math.min(22, (hitW - Math.abs(dx)) * 0.65);
              }
            }
          }
        }
        a.labelX = Math.max(minXBound + a.halfW, Math.min(maxXBound - a.halfW, a.labelX));
        a.labelY = Math.max(a.ny + 24, Math.min(427, a.labelY));
      }
    }

    if (cacheKey) {
      cachedLayoutKey = cacheKey;
      cachedLayoutNodes = nodes;
      cachedSortedBodies = nodes.slice().sort((a, b) => a.ny - b.ny);
    }
    return nodes;
  }

  function drawCityFortressBody(ctx, n, unlocked, isSel, time) {
    const x = n.nx, y = n.ny;
    const spr = App.Assets.get('city_fortress');
    ctx.save();

    if (isSel) {
      const r = 36 + Math.sin(time * 5) * 4;
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(x, y + 6, r, r * 0.52, 0, 0, Math.PI * 2); ctx.stroke();
    }

    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.beginPath(); ctx.ellipse(x, y + 12, 30, 11, 0, 0, Math.PI * 2); ctx.fill();

    if (spr) {
      const w = 68;
      const h = (spr.height / spr.width) * w;
      if (!unlocked) {
        const lockedTex = getLockedCityCanvas(spr, w, h);
        if (lockedTex) {
          ctx.drawImage(lockedTex, x - w / 2, y - h + 16, w, h);
        } else {
          ctx.globalAlpha = 0.55;
          ctx.drawImage(spr, x - w / 2, y - h + 16, w, h);
        }
      } else {
        ctx.drawImage(spr, x - w / 2, y - h + 16, w, h);
      }
    }
    ctx.restore();
  }

  function drawCityNodeLabel(ctx, n, unlocked, cleared, isSel) {
    const x = n.nx, y = n.ny;
    const lx = n.labelX, ly = n.labelY;
    const pw = n.pillW;
    ctx.save();

    ctx.fillStyle = 'rgba(28, 16, 8, 0.94)';
    App.UI.roundRect(ctx, lx - pw / 2, ly - 12.5, pw, 25, 7);
    ctx.fill();
    ctx.strokeStyle = isSel ? '#fde047' : (cleared ? '#4ade80' : '#b4823c');
    ctx.lineWidth = isSel ? 2 : 1.5;
    ctx.stroke();

    ctx.fillStyle = unlocked ? '#fef08a' : '#cbd5e1';
    ctx.font = 'bold 12.5px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(n.label, lx, ly + 0.5);

    if (cleared) {
      ctx.fillStyle = '#4ade80';
      ctx.strokeStyle = '#000'; ctx.lineWidth = 2.8;
      ctx.font = 'bold 12px "PingFang SC", sans-serif';
      ctx.strokeText('★已攻克', x, y - 47);
      ctx.fillText('★已攻克', x, y - 47);
    }
    ctx.restore();
  }

  // ★ 古风护眼羊皮卷章节大地图渲染（采用4幅温润手绘古地图原画轮换，按全屏 cover 无缝铺满，消除全面屏黑边）
  function drawChapterWorldMap(ctx, ch, W, H, time) {
    const theme = App.Config.getChapterMapTheme ? App.Config.getChapterMapTheme(ch) : null;
    const mapImg = (theme && App.Assets.get(theme.mapKey)) || App.Assets.get('bg_map');

    if (mapImg) {
      App.Platform.drawCoverImage(ctx, mapImg, { flipX: !!(theme && theme.flipX) });

      if (theme && theme.tint) {
        ctx.save();
        App.Platform.fillScreen(ctx, theme.tint);
        ctx.restore();
      }
    } else {
      App.Platform.fillScreen(ctx, '#d8c28a');
    }
  }

  // 受「功能开启」等级限制的入口：未开启时角标显示开启等级、不亮红点，点击由 goScene 统一提示
  function drawFeatureBadge(ctx, feature, imgKey, x, y, label, hasRedDot, time, scene, topTag, fallbackGlyph) {
    const need = App.State.featureLockLv(feature);
    drawFloatingImageBadge(ctx, imgKey, x, y, label, !need && hasRedDot, time, () => App.Main.goScene(scene), need ? `Lv.${need}开` : topTag, fallbackGlyph);
  }

  function isWorldBossOpen() {
    const hour = new Date(App.API.now()).getHours();
    return ((App.Config.WORLD_BOSS || {}).windows || []).some((w) => hour >= w.start && hour < w.end);
  }

  function render(ctx, time) {
    const W = App.Platform.LOGICAL_W;
    const H = App.Platform.LOGICAL_H;
    const safe = App.Platform.getSafeBounds ? App.Platform.getSafeBounds() : { left: 10, right: W - 10, width: W - 20, centerX: W / 2 };
    const st = App.State.get();

    drawChapterWorldMap(ctx, activeChapter, W, H, time);

    // ★ 左上角/右上角双排圆章挂件：分别贴合左右安全区边界，宽屏自适应展开！
    const curRev = App.State.getRevision ? App.State.getRevision() : -1;
    if (curRev !== redDotRev) {
      redDotRev = curRev;
      cachedChestCount = App.Config.ITEM_IDS.reduce((s, k) => s + (App.Config.ITEMS[k].kind === 'chest' ? App.State.getItemCount(k) : 0), 0);
      cachedDemonRedDot = Object.keys(App.Config.DEMONS).some((k) => ((st.demonTokens || {})[k] || 0) >= App.Config.DEMONS[k].tokensNeeded);
    }
    const chestCount = cachedChestCount;
    const ownedBeastCnt = Object.keys(st.ownedBeasts || {}).length;
    const deployableCnt = (App.State.getDeployableGeneralIds ? App.State.getDeployableGeneralIds() : Object.keys(st.ownedGenerals || {})).length;
    const leftX0 = (safe.topLeft != null ? safe.topLeft : safe.left) + 8;
    const availW = Math.max(760, safe.right - leftX0 - 8);
    const stepX = Math.min(84, Math.max(72, Math.floor((availW - 72) / 11.2)));
    const row1Y = 55, row2Y = 140;
    drawFloatingImageBadge(ctx, 'icon_roster', leftX0, row1Y, '名将营', st.deployIds.length < Math.min(5, deployableCnt), time, () => {
      App.Main.goScene('roster');
    });
    drawFloatingImageBadge(ctx, 'icon_warehouse', leftX0 + stepX, row1Y, '军备仓库', chestCount > 0, time, () => {
      App.Main.goScene('warehouse');
    });
    drawFeatureBadge(ctx, 'arena', 'icon_arena', leftX0 + stepX * 2, row1Y, '演武场', (st.arenaTickets || 0) > 0, time, 'arena');
    const supIdleReady = ownedBeastCnt >= 2 && (st.supportBeastIds || []).filter((id) => id && st.ownedBeasts[id] && id !== st.activeBeastId).length < Math.min(2, ownedBeastCnt - (st.activeBeastId ? 1 : 0));
    drawFloatingImageBadge(
      ctx,
      'icon_beast_sanctuary',
      leftX0 + stepX * 3,
      row1Y,
      '四象兽栏',
      (ownedBeastCnt > 0 && !st.activeBeastId) || supIdleReady,
      time,
      () => App.Main.goScene('beast', supIdleReady && st.activeBeastId ? { subTab: 'guard' } : undefined),
      st.activeBeastId ? '上阵中' : (supIdleReady ? '可护法' : '')
    );
    drawFeatureBadge(ctx, 'hire', 'icon_hire', leftX0 + stepX * 4, row1Y, '聚贤佣馆', false, time, 'hire', '', '佣');
    drawFloatingImageBadge(ctx, 'icon_mail', leftX0 + stepX * 5, row1Y, '邮件公告', App.API.hasUnclaimedMail(), time, () => {
      App.Main.goScene('mail');
    });

    // ★ 左右两侧醒目古风翻章侧签（紧贴安全区左右边缘，手机端大按钮易点）
    drawSideChapterArrow(ctx, -1, safe.left + 2, 236, activeChapter <= 1, () => {
      activeChapter = Math.max(1, activeChapter - 1);
      selectedOrder = (activeChapter - 1) * App.Config.STAGES_PER_CHAPTER + 1;
    });
    drawSideChapterArrow(ctx, 1, safe.right - 40, 236, activeChapter >= App.Config.TOTAL_CHAPTERS, () => {
      activeChapter = Math.min(App.Config.TOTAL_CHAPTERS, activeChapter + 1);
      selectedOrder = (activeChapter - 1) * App.Config.STAGES_PER_CHAPTER + 1;
    });

    const beastUnlocked = (st.lordLevel || 1) >= App.State.BEAST_UNLOCK_LORD_LV;
    const rx = (col) => safe.right - 66 - col * stepX;

    drawFeatureBadge(ctx, 'forge', 'icon_forge', leftX0, row2Y, '锻器坊', false, time, 'forge');
    drawFeatureBadge(ctx, 'camp', 'icon_camp', leftX0 + stepX, row2Y, '练兵营', false, time, 'camp');
    drawFeatureBadge(ctx, 'market', 'icon_market', leftX0 + stepX * 2, row2Y, '坊市', false, time, 'market');
    const friendReqs = (App.API && App.API.getFriendRequests) ? App.API.getFriendRequests() : [];
    drawFloatingImageBadge(
      ctx,
      'icon_friend',
      leftX0 + stepX * 3,
      row2Y,
      '好友',
      friendReqs.length > 0,
      time,
      () => openFriendModal(),
      friendReqs.length > 0 ? `${friendReqs.length}申请` : '',
      '友'
    );
    drawFloatingImageBadge(
      ctx,
      'icon_duel',
      leftX0 + stepX * 4,
      row2Y,
      '匹配',
      false,
      time,
      () => App.Main.goScene('duel'),
      '',
      '战'
    );

    drawFeatureBadge(ctx, 'guild', 'icon_guild', rx(5), row1Y, '联盟', false, time, 'guild', '', '盟');
    drawFloatingImageBadge(
      ctx,
      'icon_beast_dungeon',
      rx(4),
      row1Y,
      '神兽副本',
      beastUnlocked && (st.ropes || 0) > 0,
      time,
      () => App.Main.goScene('beastDungeon'),
      beastUnlocked ? '' : 'Lv.15开'
    );
    drawFeatureBadge(ctx, 'shop', 'icon_shop', rx(3), row1Y, '铜钱商城', App.State.getShopRefreshSeconds() <= 0, time, 'shop');
    drawFeatureBadge(ctx, 'ingotShop', 'icon_ingot_shop', rx(2), row1Y, '元宝商店', App.State.getIngotShopRefreshSeconds() <= 0, time, 'ingotShop', '精品', '宝');
    drawFeatureBadge(ctx, 'wheel', 'icon_wheel', rx(1), row1Y, '天命抽奖', (st.wheelTickets || 0) > 0, time, 'wheel');
    drawFloatingImageBadge(ctx, 'icon_welfare', rx(0), row1Y, '福利活动', App.State.hasUnclaimedActivity(), time, () => {
      App.Main.goScene('activity');
    });

    drawFeatureBadge(ctx, 'teamRaid', 'icon_team_raid', rx(5), row2Y, '组队讨伐', false, time, 'teamRaid', '', '讨');
    drawFloatingImageBadge(ctx, 'icon_invite', rx(4), row2Y, '邀请好友', false, time, () => App.Main.goScene('invite'), '', '邀');
    drawFeatureBadge(ctx, 'worldBoss', 'icon_worldboss', rx(3), row2Y, '世界BOSS', isWorldBossOpen(), time, 'worldBoss', isWorldBossOpen() ? '进行中' : '', '魔');
    drawFeatureBadge(ctx, 'challenge', 'icon_challenge', rx(2), row2Y, '征战秘境', false, time, 'challenge');
    drawFeatureBadge(
      ctx, 'tower', 'icon_tower', rx(1), row2Y, '铜雀天梯',
      (st.towerFloor || 0) > 0 && st.towerIdleDate !== App.State.getTodayKey(),
      time, 'tower'
    );
    drawFeatureBadge(
      ctx, 'demon', 'icon_demon', rx(0), row2Y, '魔将挑战',
      cachedDemonRedDot,
      time, 'demon'
    );

    const chLevels = App.Config.getChapterStages(activeChapter, st.factionId);
    if (!chLevels.some((l) => l.order === selectedOrder)) {
      const unlockedInCh = chLevels.filter((l) => App.State.isStageUnlocked(l.order));
      selectedOrder = (unlockedInCh[unlockedInCh.length - 1] || chLevels[0]).order;
    }

    const layoutKey = `${activeChapter}|${st.factionId || ''}|${chLevels.length}|${chLevels[0] ? chLevels[0].name : ''}|${safe.left}|${safe.right}`;
    const layoutNodes = layoutChapterCities(ctx, chLevels, layoutKey, safe);

    ctx.save();
    for (let i = 0; i < layoutNodes.length - 1; i++) {
      const a = layoutNodes[i], b = layoutNodes[i + 1];
      const unlocked = App.State.isStageUnlocked(b.lv.order);
      ctx.strokeStyle = unlocked ? '#dc2626' : 'rgba(68, 64, 60, 0.45)';
      ctx.lineWidth = unlocked ? 3.5 : 2;
      ctx.setLineDash([8, 6]);
      ctx.beginPath(); ctx.moveTo(a.nx, a.ny); ctx.lineTo(b.nx, b.ny); ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.restore();

    // 先按纵深绘制所有城池关隘原画，再统一在顶层绘制防重叠城池名牌，杜绝任何遮挡与叠字
    const sortedBodies = cachedSortedBodies || layoutNodes.slice().sort((a, b) => a.ny - b.ny);
    sortedBodies.forEach((n) => {
      const unlocked = App.State.isStageUnlocked(n.lv.order);
      drawCityFortressBody(ctx, n, unlocked, n.lv.order === selectedOrder, time);
    });

    layoutNodes.forEach((n) => {
      const lv = n.lv;
      const unlocked = App.State.isStageUnlocked(lv.order);
      const cleared = lv.order <= (st.maxClearedOrder || 0);
      drawCityNodeLabel(ctx, n, unlocked, cleared, lv.order === selectedOrder);
      App.UI.addHit(n.nx - 42, n.ny - 46, 84, 88, () => { selectedOrder = lv.order; });
    });

    // 底部选中关隘精致详情条（所有已攻克关卡统一并排展示【扫 荡】与【再次征战】双主按钮！）
    const sel = chLevels.find((l) => l.order === selectedOrder) || chLevels[0];
    const selUnlocked = App.State.isStageUnlocked(sel.order);
    const selCleared = sel.order <= (st.maxClearedOrder || 0);
    const boss = App.Config.GENERALS[sel.bossId];
    const tier = App.Config.RECRUIT_TIERS[boss.recruitTier];
    const eqTpl = App.Config.EQUIP_TEMPLATES[sel.fixedDrop];
    const matId = sel.matDrop || `art_mat_${String((((sel.chapter || Math.ceil(sel.order / 8)) - 1) % 36) + 1).padStart(2, '0')}_${Math.floor(((sel.order - 1) % 8) / 2) + 1}`;
    const matItem = App.Config.ITEMS[matId] || null;
    const bossOwnedOrHosted = !!(st.ownedGenerals[boss.id] || (st.hostedGenerals && st.hostedGenerals[boss.id]));

    const maxCardW = (safe.panelW || safe.width || 940) - 8;
    const cardW = Math.min(maxCardW, selCleared ? 1040 : 950);
    const cardH = 86;
    const cardX = Math.round(((safe.panelLeft != null && safe.panelRight != null) ? (safe.panelLeft + safe.panelRight) / 2 : safe.centerX) - cardW / 2);
    const cardY = 442;

    const sweepW = 116;
    const replayW = 122;
    const marchW = 136;
    const primaryBtnX = selCleared ? (cardX + cardW - sweepW - replayW - 20) : (cardX + cardW - marchW - 12);
    const deployBtnW = 114;
    const deployBtnX = primaryBtnX - deployBtnW - 10;
    const matBoxX = matItem ? (deployBtnX - 60) : deployBtnX;
    const eqBoxX = eqTpl ? (matBoxX - 60) : matBoxX;

    App.UI.drawPanel(ctx, cardX, cardY, cardW, cardH, {
      r: 12, bg: 'rgba(245, 232, 200, 0.96)', border: '#7c4a21', lineWidth: 2.2,
    });
    App.Portraits.drawGeneralPortrait(ctx, boss.id, cardX + 10, cardY + 9, 68, { radius: 9, lineWidth: 1.8, raw: true });

    ctx.save();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#451a03';
    ctx.font = 'bold 17px "PingFang SC", sans-serif';
    const recPower = App.Config.scaleRecommendedPower('city', sel.recommendedPower || sel.recommendedLv * 1450, sel);
    const titleMaxW = eqBoxX - (cardX + 88) - 12;
    ctx.fillText(
      `第 ${sel.order} 关 · ${sel.name}${selCleared ? ' [已攻克]' : ''}  (战力 ${recPower} · 经验+${sel.lordExp})`,
      cardX + 88, cardY + 31, Math.max(200, titleMaxW)
    );
    ctx.fillStyle = '#991b1b';
    ctx.font = 'bold 15px "PingFang SC", sans-serif';
    const bossTag = `守将：${boss.name} [${tier.label}·${bossOwnedOrHosted ? '已归顺' : '可招降'}]`;
    const bossMaxW = Math.max(160, titleMaxW - 200);
    ctx.fillText(bossTag, cardX + 88, cardY + 63, bossMaxW);
    const rwX = cardX + 88 + Math.min(bossMaxW, ctx.measureText(bossTag).width) + 12;
    const fcMult = !selCleared ? (1 + ((App.Config.PARAMS && App.Config.PARAMS.stageFirstClearBonusMult) != null ? App.Config.PARAMS.stageFirstClearBonusMult : 1)) : 1;
    const dispGold = Math.round(sel.rewardGold * fcMult);
    const dispSoul = Math.round(sel.rewardSoul * fcMult);
    App.UI.drawMiniIcon(ctx, 'res_gold', rwX, cardY + 47, 20);
    ctx.fillStyle = '#b45309';
    const gTxt = `${!selCleared && fcMult > 1 ? '首通+' : '+'}${dispGold}`;
    ctx.fillText(gTxt, rwX + 22, cardY + 63);
    const sOff = rwX + 26 + ctx.measureText(gTxt).width + 8;
    App.UI.drawMiniIcon(ctx, 'res_soul', sOff, cardY + 47, 20);
    ctx.fillStyle = '#b45309';
    ctx.fillText(`+${dispSoul}`, sOff + 22, cardY + 63, Math.max(40, eqBoxX - (sOff + 22) - 8));
    ctx.restore();

    if (eqTpl) {
      App.Sprites.drawEquipIcon(ctx, eqTpl.id, eqBoxX, cardY + 7, 50, { radius: 8, lineWidth: 1.6 });
      ctx.save();
      ctx.fillStyle = '#78350f';
      ctx.font = 'bold 11.5px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(eqTpl.name.slice(0, 4), eqBoxX + 25, cardY + 73, 56);
      ctx.restore();
    }

    if (matItem) {
      const mHave = App.State.getItemCount(matId);
      App.Sprites.drawEquipIcon(ctx, matId, matBoxX, cardY + 7, 50, { radius: 8, lineWidth: 1.6, noAnim: true });
      ctx.save();
      ctx.fillStyle = 'rgba(127, 29, 29, 0.90)';
      App.UI.roundRect(ctx, matBoxX + 2, cardY + 5, 34, 15, 3.5);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 10px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('灵材', matBoxX + 19, cardY + 16);
      ctx.fillStyle = '#991b1b';
      ctx.font = 'bold 11.5px "PingFang SC", sans-serif';
      ctx.fillText(matItem.name.slice(0, 4), matBoxX + 25, cardY + 73, 56);
      ctx.restore();
      App.UI.addHit(matBoxX, cardY + 5, 52, 74, () => {
        const pairIdx = Math.floor(((sel.order - 1) % 8) / 2);
        const s1 = (sel.chapter - 1) * 8 + pairIdx * 2 + 1;
        App.UI.showToast(`法宝灵材【${matItem.name}】（库存×${mHave}）· 第${sel.chapter}章 第${s1}~${s1 + 1}关小概率掉落！`, '#fde047');
      });
    }

    // ★ 首页底部出战栏专属【排兵布阵】按钮（下方仅在有神兽上阵时展示「白虎已上阵」，无神兽上阵时不展示）
    const hasActiveBeast = !!(st.activeBeastId && st.ownedBeasts && st.ownedBeasts[st.activeBeastId] && App.Config.BEASTS[st.activeBeastId]);
    const beastSubText = hasActiveBeast
      ? `${App.Config.getBeastDisplayName ? App.Config.getBeastDisplayName(st.activeBeastId, st.ownedBeasts[st.activeBeastId], true) : App.Config.BEASTS[st.activeBeastId].shortName}已上阵`
      : undefined;
    App.UI.drawButton(ctx, deployBtnX, cardY + 10, deployBtnW, 66, '排兵布阵', {
      guideId: 'deploy',
      r: 10,
      grad: ['#7c2d12', '#451a03'],
      border: '#facc15',
      fontSize: 16.5,
      subText: beastSubText,
    }, () => openDeployModal());

    const staCost = App.State.getStaminaCost(sel.staminaCost);
    const hasSta = st.stamina >= staCost;
    const adsOn = !!(App.Config && App.Config.isAdEnabled && App.Config.isAdEnabled());
    const showAdSta = !hasSta && adsOn;
    const adStaGain = App.State.getAdRewardAmount ? App.State.getAdRewardAmount('stamina', 'stamina') : 20;
    if (selCleared) {
      App.UI.drawButton(ctx, primaryBtnX, cardY + 10, sweepW, 66, showAdSta ? '补粮草' : '扫 荡', {
        r: 10,
        icon: showAdSta ? undefined : 'sweep',
        grad: showAdSta ? ['#9a4412', '#5c2408'] : ['#c86d19', '#85420e'],
        border: '#fde68a',
        fontSize: 17,
        subText: showAdSta ? `+${adStaGain}粮草` : `耗${staCost}粮秒领`,
      }, () => {
        if (!hasSta) {
          if (!adsOn) {
            App.UI.showToast('粮草体力不足，请等待恢复或前往军备仓库使用行军粮草丹！', '#fbbf24');
            return;
          }
          App.Platform.showRewardedAd('stamina', `观看激励视频，立刻恢复 +${adStaGain} 粮草体力！`, () => {
            App.State.claimAd('stamina');
          });
          return;
        }
        App.State.sweepStage(sel).then((res) => { if (res.ok) sweepModal = { stage: sel, res: res.sweep }; });
      });

      const replayBtnX = cardX + cardW - replayW - 10;
      App.UI.drawButton(ctx, replayBtnX, cardY + 10, replayW, 66, '再次征战', {
        r: 10,
        grad: ['#b91c1c', '#7f1d1d'],
        border: '#fde68a',
        fontSize: 16.5,
        subText: !bossOwnedOrHosted ? `生擒·${boss.name}` : (showAdSta ? `+${adStaGain}粮草` : `耗 ${staCost} 粮草`),
      }, () => {
        if (!hasSta) {
          if (!adsOn) {
            App.UI.showToast('粮草体力不足，请等待恢复或前往军备仓库使用行军粮草丹！', '#fbbf24');
            return;
          }
          App.Platform.showRewardedAd('stamina', `粮草不足！观看激励视频立即恢复 +${adStaGain} 粮草并再次征战！`, () => {
            App.State.claimAd('stamina').then((res) => {
              if (res && res.ok) App.Main.startBattle('city', sel.order, { level: sel });
            });
          });
          return;
        }
        App.Main.startBattle('city', sel.order, { level: sel });
      });
    } else {
      App.UI.drawButton(ctx, primaryBtnX, cardY + 10, marchW, 66, !selUnlocked ? '未解锁' : (showAdSta ? '补粮草' : '击鼓应战'), {
        guideId: hasSta ? 'march' : null,
        r: 10,
        icon: !selUnlocked ? 'lock' : undefined,
        grad: showAdSta ? ['#9a4412', '#5c2408'] : ['#b91c1c', '#7f1d1d'],
        border: '#fde68a',
        fontSize: 17.5,
        subText: !selUnlocked ? `先通第${sel.order - 1}关` : (showAdSta ? `+${adStaGain}粮草` : `耗 ${staCost} 粮草`),
        disabled: !selUnlocked,
      }, () => {
        if (!hasSta) {
          if (!adsOn) {
            App.UI.showToast('粮草体力不足，请等待恢复或前往军备仓库使用行军粮草丹！', '#fbbf24');
            return;
          }
          App.Platform.showRewardedAd('stamina', `观看激励视频，立刻恢复 +${adStaGain} 粮草体力！`, () => {
            App.State.claimAd('stamina');
          });
          return;
        }
        App.Main.startBattle('city', sel.order, { level: sel });
      });
    }

    inMapRender = true;
    drawTopBar(ctx);
    inMapRender = false;
    drawProfileModal(ctx);

    if (showDeployModal) {
      drawDeployModal(ctx, st);
    }

    if (showFriendModal) {
      drawFriendModal(ctx);
    }

    // ★ 扫荡战利品捷报弹窗（支持连续一键再扫荡与连扫5次！）
    if (sweepModal && sweepModal.res) {
      drawSweepModal(ctx, st, sweepModal);
    }
    if (!showProfile && !showFriendModal && !sweepModal && sel.order === 1) {
      App.Guide.drawMap(ctx, time, showDeployModal, staCost);
    }
  }

  function drawDeployModal(ctx, st) {
    const W = App.Platform.LOGICAL_W;
    const H = App.Platform.LOGICAL_H;
    const maxDep = (App.Config.PARAMS && App.Config.PARAMS.maxDeploy) || 5;
    const deployIds = (st.deployIds || []).slice(0, maxDep);
    const heroPower = App.State.getDeployHeroPower ? App.State.getDeployHeroPower() : App.State.getTeamPower();

    // 全屏遮罩顶部状态栏下方区域（铺满整个物理视口，彻底消除左右半截透明黑边！）
    const dvp = App.Platform.getViewport ? App.Platform.getViewport() : { left: 0, top: 0, width: W, height: H, bottom: H };
    App.UI.addHit(dvp.left, 54, dvp.width, dvp.bottom - 54, () => {});
    ctx.save();
    ctx.fillStyle = 'rgba(10, 5, 2, 0.72)';
    ctx.fillRect(dvp.left - 1, 54, dvp.width + 2, dvp.bottom - 54 + 2);
    ctx.restore();

    const mx = 26, my = 58, mw = W - 52, mh = 472;
    App.UI.drawPanel(ctx, mx, my, mw, mh, { r: 14, bg: '#f4e6c4', border: '#7c4a21', lineWidth: 2.4 });

    // 1. 顶部点将台木匾标题栏（实时展示阵营共鸣与宿命羁绊激活状态）
    const lb = App.State.getLineupBondSummary ? App.State.getLineupBondSummary() : { activeFaction: null, activeBonds: [] };
    App.UI.drawPanel(ctx, mx + 10, my + 8, mw - 20, 40, { r: 9, bg: '#451a03', border: '#d4a34b', lineWidth: 1.8 });
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 14.5px "PingFang SC", serif';
    ctx.fillText('九州点将台 · 排兵布阵', mx + 20, my + 28);

    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 11px "PingFang SC", sans-serif';
    ctx.fillText(`英雄战力 ${heroPower} · 军团总战力 ${App.State.getTeamPower()} (${deployIds.length}/${maxDep}将)`, mx + 188, my + 20, 386);

    const facBondStr = lb.activeFaction ? `★${lb.activeFaction.name || lb.activeFaction.label}` : '同阵营3人共鸣';
    const fsBondStr = (lb.activeFourSymbols && lb.activeFourSymbols.length)
      ? `四象:${lb.activeFourSymbols.map((s) => s.shortName).join('/')}`
      : '四象2灵共鸣';
    const heroBondStr = (lb.activeBonds && lb.activeBonds.length)
      ? `羁绊:${lb.activeBonds.map((b) => '【' + b.name + '】').join('')}`
      : '名将宿命羁绊';
    ctx.fillStyle = (lb.activeFaction || (lb.activeFourSymbols && lb.activeFourSymbols.length) || (lb.activeBonds && lb.activeBonds.length)) ? '#86efac' : '#fed7aa';
    ctx.font = 'bold 9.8px "PingFang SC", sans-serif';
    ctx.fillText(`${facBondStr} | ${fsBondStr} | ${heroBondStr}`, mx + 188, my + 36, 306);
    ctx.restore();

    // 羁绊图谱快捷入口
    App.UI.drawButton(ctx, mx + mw - 422, my + 13, 108, 30, '📜 羁绊图谱', {
      r: 7, grad: ['#b45309', '#78350f'], border: '#fde68a', fontSize: 10.5,
    }, () => {
      showDeployModal = false;
      App.Main.goScene('bond');
    });

    // 一键最强上阵按钮（含已租用的在期佣将！）
    App.UI.drawButton(ctx, mx + mw - 308, my + 13, 108, 30, '一键最强上阵', {
      r: 7, grad: ['#c86d19', '#85420e'], border: '#fde68a', fontSize: 10.5,
    }, () => {
      const ownedIds = (App.State.getDeployableGeneralIds ? App.State.getDeployableGeneralIds() : Object.keys(st.ownedGenerals || {})).filter((id) => App.Config.GENERALS[id]);
      if (!ownedIds.length) return;
      ownedIds.sort((a, b) => App.State.getGeneralPower(b) - App.State.getGeneralPower(a));
      const bestLineup = ownedIds.slice(0, maxDep);
      const same = bestLineup.length === deployIds.length && bestLineup.every((id) => deployIds.indexOf(id) >= 0);
      if (same) {
        App.UI.showToast('当前已是战力最强的出战阵容！', '#fde047');
        return;
      }
      selectedDeploySlot = -1;
      App.State.setLineup(bestLineup);
    });

    App.UI.drawButton(ctx, mx + mw - 196, my + 13, 98, 30, '名将升星穿装', {
      r: 7, grad: ['#78350f', '#451a03'], border: '#d4a34b', fontSize: 11,
    }, () => {
      showDeployModal = false;
      App.Main.goScene('roster');
    });

    App.UI.drawButton(ctx, mx + mw - 90, my + 13, 72, 30, '✕ 完成', {
      guideId: 'ready',
      r: 7, grad: ['#dc2626', '#991b1b'], border: '#fef08a', fontSize: 11.5,
    }, () => {
      showDeployModal = false;
      selectedDeploySlot = -1;
    });

    // 2. 上半区：5 个出战将领槽位 + 1 个随军神兽槽
    const slotLabels = ['先锋主将', '次锋猛将', '中军统帅', '左翼奇兵', '后军压阵'];
    const rarityColors = { SSS: '#f43f5e', SS: '#facc15', S: '#d4a34b', A: '#38bdf8', B: '#4ade80' };
    const slotStartX = mx + 12;
    const slotY = my + 55;
    const slotW = 139;
    const slotH = 128;
    const slotGap = 7;

    for (let i = 0; i < maxDep; i++) {
      const sx = slotStartX + i * (slotW + slotGap);
      const gid = deployIds[i] || null;
      const isSel = selectedDeploySlot === i;

      if (gid && App.Config.GENERALS[gid]) {
        const g = App.Config.GENERALS[gid];
        const stats = App.State.getGeneralStats(gid);
        const pwr = stats ? stats.power : 0;
        const troopMeta = App.Config.getGeneralTroopMeta ? App.Config.getGeneralTroopMeta(gid) : { short: '兵', name: '步兵', color: '#fbbf24', bg: '#78350f' };
        const rarCol = rarityColors[g.rarity] || '#d4a34b';

        App.UI.drawPanel(ctx, sx, slotY, slotW, slotH, {
          r: 10,
          bg: isSel ? '#451a03' : '#2f170b',
          border: isSel ? '#fde047' : rarCol,
          lineWidth: isSel ? 2.4 : 1.7,
        });

        App.Portraits.drawGeneralPortrait(ctx, gid, sx + 8, slotY + 22, 52, { radius: 8, border: rarCol, lineWidth: 1.6 });

        // 顶部阵位签 + 统率兵种徽标
        ctx.save();
        ctx.fillStyle = isSel ? '#facc15' : '#fde68a';
        ctx.font = 'bold 9.5px "PingFang SC", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(`${i + 1}号·${slotLabels[i] || '出战'}`, sx + 8, slotY + 15);

        const slotRarDisp = App.Config.getRarityLabel ? App.Config.getRarityLabel(gid, stats) : g.rarity;
        ctx.fillStyle = troopMeta.bg || '#78350f';
        App.UI.roundRect(ctx, sx + slotW - 50, slotY + 4, 44, 14, 4);
        ctx.fill();
        ctx.fillStyle = troopMeta.color || '#fef08a';
        ctx.font = 'bold 8px "PingFang SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`${slotRarDisp}·${troopMeta.short}`, sx + slotW - 28, slotY + 14, 42);

        // 右侧武将名、星级等级与战力
        ctx.textAlign = 'left';
        ctx.fillStyle = stats && stats.isRented ? '#99f6e4' : '#fef08a';
        ctx.font = 'bold 11.5px "PingFang SC", sans-serif';
        const slotPrefix = `${stats && stats.isRented ? '[佣]' : ''}${stats && stats.ascendInfo ? `[${stats.ascendInfo.glyph}]` : ''}`;
        ctx.fillText(`${slotPrefix}${g.name}`, sx + 66, slotY + 37, slotW - 72);

        ctx.fillStyle = '#e7d5b8';
        ctx.font = '10px "PingFang SC", sans-serif';
        ctx.fillText(`Lv.${stats ? stats.lv : 1}  ${'★'.repeat(Math.min(5, stats ? stats.star : 1))}`, sx + 66, slotY + 54, slotW - 72);

        ctx.fillStyle = '#4ade80';
        ctx.font = 'bold 11px "PingFang SC", sans-serif';
        ctx.fillText(`战力 ${pwr}`, sx + 66, slotY + 71, slotW - 72);

        ctx.fillStyle = '#fde68a';
        ctx.font = '9px "PingFang SC", sans-serif';
        ctx.fillText(`统兵：${troopMeta.name}`, sx + 8, slotY + 89);
        ctx.restore();

        // 点击上半卡片：选中/取消选中该槽位以便一键替换
        App.UI.addHit(sx, slotY, slotW, 94, () => {
          selectedDeploySlot = selectedDeploySlot === i ? -1 : i;
        });

        // 底部按钮组：选中换将 / 卸下
        App.UI.drawButton(ctx, sx + 6, slotY + 96, 62, 25, isSel ? '✓ 待替换' : '点此换将', {
          r: 6,
          grad: isSel ? ['#d97706', '#92400e'] : undefined,
          bg: isSel ? undefined : '#57301a',
          border: isSel ? '#fef08a' : '#b45309',
          fontSize: 9.5,
        }, () => {
          selectedDeploySlot = selectedDeploySlot === i ? -1 : i;
        });

        App.UI.drawButton(ctx, sx + 72, slotY + 96, 61, 25, '卸下阵位', {
          r: 6,
          bg: '#6b2118',
          border: '#fca5a5',
          fontSize: 9.5,
          disabled: deployIds.length <= 1,
        }, () => {
          selectedDeploySlot = -1;
          App.State.toggleDeploy(gid);
        });
      } else {
        App.UI.drawPanel(ctx, sx, slotY, slotW, slotH, {
          r: 10, bg: 'rgba(120, 53, 15, 0.12)', border: '#a16207', lineWidth: 1.4,
        });
        ctx.save();
        ctx.textAlign = 'center';
        ctx.fillStyle = '#92400e';
        ctx.font = 'bold 11px "PingFang SC", sans-serif';
        ctx.fillText(`${i + 1}号 · ${slotLabels[i] || '空位'}`, sx + slotW / 2, slotY + 26);
        ctx.fillStyle = '#b45309';
        ctx.font = 'bold 26px sans-serif';
        ctx.fillText('＋', sx + slotW / 2, slotY + 66);
        ctx.font = '10px "PingFang SC", sans-serif';
        ctx.fillText('点击下方名将上阵', sx + slotW / 2, slotY + 96);
        ctx.restore();
      }
    }

    // 第 6 格：随军四象神兽快捷槽
    const bx = slotStartX + maxDep * (slotW + slotGap) + 2;
    const bw = mx + mw - 12 - bx;
    const ownedBeasts = Object.keys(st.ownedBeasts || {});
    const curBeastId = st.activeBeastId && st.ownedBeasts[st.activeBeastId] ? st.activeBeastId : null;
    const curBeastCfg = curBeastId ? App.Config.BEASTS[curBeastId] : null;
    const curBeastStats = curBeastId ? App.State.getBeastStats(curBeastId) : null;

    App.UI.drawPanel(ctx, bx, slotY, bw, slotH, {
      r: 10, bg: '#172554', border: curBeastCfg ? curBeastCfg.glow : '#60a5fa', lineWidth: 1.6,
    });
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#bae6fd';
    ctx.font = 'bold 10px "PingFang SC", sans-serif';
    ctx.fillText('随军四象神兽', bx + bw / 2, slotY + 16);
    if (curBeastCfg) {
      const curBeastShort = App.Config.getBeastDisplayName ? App.Config.getBeastDisplayName(curBeastId, st.ownedBeasts[curBeastId], true) : curBeastCfg.shortName;
      App.Portraits.drawBeastPortrait(ctx, curBeastId, bx + (bw - 48) / 2, slotY + 22, 48, { radius: 8, border: curBeastCfg.glow, lineWidth: 1.6 });
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 10.5px "PingFang SC", sans-serif';
      ctx.fillText(`${curBeastShort} · 战+${curBeastStats ? curBeastStats.power : 0}`, bx + bw / 2, slotY + 84, bw - 8);
    } else {
      ctx.fillStyle = '#94a3b8';
      ctx.font = '10px "PingFang SC", sans-serif';
      ctx.fillText(ownedBeasts.length ? '当前神兽休息中' : `Lv.${App.State.BEAST_UNLOCK_LORD_LV} 解锁收服`, bx + bw / 2, slotY + 62, bw - 10);
    }
    ctx.restore();

    App.UI.drawButton(ctx, bx + 8, slotY + 96, bw - 16, 25, ownedBeasts.length ? '切换神兽' : '前往兽栏', {
      r: 6, grad: ['#0284c7', '#0369a1'], border: '#bae6fd', fontSize: 10,
    }, () => {
      if (!ownedBeasts.length) {
        showDeployModal = false;
        App.Main.goScene('beastDungeon');
        return;
      }
      const cycle = ownedBeasts.concat([null]);
      const nextIdx = (cycle.indexOf(curBeastId) + 1) % cycle.length;
      const nextBid = cycle[nextIdx];
      App.State.setActiveBeast(nextBid).then((res) => {
        if (res.ok) {
          const nextName = nextBid && App.Config.getBeastDisplayName ? App.Config.getBeastDisplayName(nextBid, st.ownedBeasts[nextBid]) : (nextBid ? App.Config.BEASTS[nextBid].name : '');
          App.UI.showToast(nextBid ? `已派【${nextName}】随军助阵！` : '神兽已切换为休息状态', '#fde047');
        }
      });
    });

    // 3. 下半区：麾下已招降名将候选池（支持兵种筛选 + 分页 + 点击一键上阵/替换）
    const poolY = my + 190;
    const poolH = mh - 200;
    App.UI.drawPanel(ctx, mx + 10, poolY, mw - 20, poolH, {
      r: 10, bg: '#ead7b0', border: '#9a5b25', lineWidth: 1.5,
    });

    const troopFilters = [
      { id: 'all', label: '全部名将' },
      { id: 'spear', label: '刀盾步兵' },
      { id: 'pike', label: '精锐枪兵' },
      { id: 'archer', label: '神射弓兵' },
      { id: 'cavalry', label: '铁甲骑兵' },
      { id: 'mage', label: '玄术方士' },
    ];
    let fx = mx + 20;
    troopFilters.forEach((tf) => {
      const active = deployFilterTroop === tf.id;
      App.UI.drawButton(ctx, fx, poolY + 8, 72, 25, tf.label, {
        r: 6,
        grad: active ? ['#b45309', '#78350f'] : undefined,
        bg: active ? undefined : '#d6be8f',
        border: active ? '#fef08a' : '#92400e',
        color: active ? '#fffbeb' : '#451a03',
        fontSize: 10,
      }, () => {
        deployFilterTroop = tf.id;
        deployPage = 0;
      });
      fx += 77;
    });

    const allDeployable = App.State.getDeployableGeneralIds ? App.State.getDeployableGeneralIds() : Object.keys(st.ownedGenerals || {});
    const allOwned = allDeployable.filter((gid) => {
      if (!App.Config.GENERALS[gid]) return false;
      if (deployFilterTroop === 'all') return true;
      const tid = App.Config.getGeneralTroopId ? App.Config.getGeneralTroopId(gid) : 'spear';
      return tid === deployFilterTroop;
    });

    // 排序：已上阵优先（保持槽位顺序），其余按单将战力由高到低排列
    allOwned.sort((a, b) => {
      const ia = deployIds.indexOf(a);
      const ib = deployIds.indexOf(b);
      if (ia >= 0 && ib >= 0) return ia - ib;
      if (ia >= 0) return -1;
      if (ib >= 0) return 1;
      return App.State.getGeneralPower(b) - App.State.getGeneralPower(a);
    });

    const perPage = 10; // 2 排 × 5 列
    const totalP = Math.max(1, Math.ceil(allOwned.length / perPage));
    if (deployPage >= totalP) deployPage = totalP - 1;
    if (deployPage < 0) deployPage = 0;
    const pageList = allOwned.slice(deployPage * perPage, (deployPage + 1) * perPage);

    App.UI.drawPagination(ctx, mx + mw - 332, poolY + 8, 310, 25, deployPage, totalP, (np) => {
      deployPage = np;
    }, { bg: '#5c2c16', border: '#a16207' });

    const cw = 166, chCard = 96, cGapX = 9, cGapY = 8;
    const gridX = mx + 20;
    const gridY = poolY + 40;

    pageList.forEach((gid, idx) => {
      const col = idx % 5;
      const row = Math.floor(idx / 5);
      const cx = gridX + col * (cw + cGapX);
      const cy = gridY + row * (chCard + cGapY);
      const g = App.Config.GENERALS[gid];
      const stats = App.State.getGeneralStats(gid);
      const pwr = stats ? stats.power : 0;
      const inLineup = deployIds.indexOf(gid) >= 0;
      const troopMeta = App.Config.getGeneralTroopMeta ? App.Config.getGeneralTroopMeta(gid) : { short: '兵', name: '步兵', color: '#fbbf24', bg: '#78350f' };
      const rarCol = rarityColors[g.rarity] || '#854d0e';

      App.UI.drawPanel(ctx, cx, cy, cw, chCard, {
        r: 9,
        bg: inLineup ? '#2f2414' : '#f7ebd2',
        border: inLineup ? '#4ade80' : rarCol,
        lineWidth: inLineup ? 2.0 : 1.4,
      });

      App.Portraits.drawGeneralPortrait(ctx, gid, cx + 8, cy + 10, 50, { radius: 7, border: rarCol, lineWidth: 1.5 });

      const cardRarDisp = App.Config.getRarityLabel ? App.Config.getRarityLabel(gid, stats) : g.rarity;
      ctx.save();
      ctx.fillStyle = troopMeta.bg || '#78350f';
      App.UI.roundRect(ctx, cx + 6, cy + 64, 54, 15, 4);
      ctx.fill();
      ctx.fillStyle = troopMeta.color || '#fef08a';
      ctx.font = 'bold 8px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${cardRarDisp}·${troopMeta.short}`, cx + 33, cy + 75, 50);

      ctx.textAlign = 'left';
      ctx.fillStyle = inLineup ? '#fef08a' : (stats && stats.isRented ? '#0f766e' : '#451a03');
      ctx.font = 'bold 11.5px "PingFang SC", sans-serif';
      const cardPrefix = `${stats && stats.isRented ? '[佣]' : ''}${stats && stats.ascendInfo ? `[${stats.ascendInfo.glyph}]` : ''}`;
      ctx.fillText(`${cardPrefix}${g.name}`, cx + 64, cy + 24, cw - 70);

      ctx.fillStyle = inLineup ? '#e7d5b8' : '#78350f';
      ctx.font = '10px "PingFang SC", sans-serif';
      ctx.fillText(`Lv.${stats ? stats.lv : 1} ${'★'.repeat(Math.min(5, stats ? stats.star : 1))}`, cx + 64, cy + 40, cw - 70);

      ctx.fillStyle = inLineup ? '#4ade80' : '#b45309';
      ctx.font = 'bold 11px "PingFang SC", sans-serif';
      ctx.fillText(`战力 ${pwr}`, cx + 64, cy + 56, cw - 70);
      ctx.restore();

      const canReplaceSlot = !inLineup && selectedDeploySlot >= 0 && selectedDeploySlot < deployIds.length;
      const actionLabel = inLineup
        ? '✓ 已上阵(卸下)'
        : (canReplaceSlot ? `替换${selectedDeploySlot + 1}号将位` : (deployIds.length >= maxDep ? '点上方换将' : '＋ 派遣上阵'));

      App.UI.drawButton(ctx, cx + 64, cy + 63, cw - 72, 25, actionLabel, {
        r: 6,
        grad: inLineup ? ['#15803d', '#166534'] : (canReplaceSlot ? ['#d97706', '#92400e'] : ['#dc2626', '#991b1b']),
        border: inLineup ? '#bbf7d0' : '#fef08a',
        fontSize: 9.5,
      }, () => {
        if (inLineup) {
          if (deployIds.length <= 1) {
            App.UI.showToast('至少需保留 1 位出战将领！', '#fbbf24');
            return;
          }
          selectedDeploySlot = -1;
          App.State.toggleDeploy(gid);
          return;
        }
        if (canReplaceSlot) {
          const nextIds = deployIds.slice();
          nextIds[selectedDeploySlot] = gid;
          selectedDeploySlot = -1;
          App.State.setLineup(nextIds);
          return;
        }
        if (deployIds.length < maxDep) {
          App.State.toggleDeploy(gid);
          return;
        }
        // 已满员时自动高亮最后一个槽位引导替换
        selectedDeploySlot = maxDep - 1;
        App.UI.showToast(`上阵已满 ${maxDep} 将！已为您选中 ${maxDep} 号阵位，再次点击即可直接替换！`, '#fde047');
      });
    });

    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = (lb.activeBonds && lb.activeBonds.length && selectedDeploySlot < 0) ? '#166534' : '#78350f';
    ctx.font = 'bold 10.5px "PingFang SC", sans-serif';
    const hint = selectedDeploySlot >= 0 && deployIds[selectedDeploySlot]
      ? `正在替换【${selectedDeploySlot + 1}号阵位 · ${App.Config.GENERALS[deployIds[selectedDeploySlot]].name}】，点击下方任意未上阵名将即可一键换上！`
      : ((lb.activeBonds && lb.activeBonds.length)
        ? `★ 当前生效宿命羁绊：${lb.activeBonds.map((b) => `【${b.name}】(${b.desc})`).join('  ·  ')}`
        : '提示：上阵将领决定局内派兵兵种，凑齐同阵营 3/4/5 将或桃园/五虎/五子/四督等组合享巨幅羁绊加成！');
    ctx.fillText(hint, W / 2, poolY + poolH - 10, mw - 40);
    ctx.restore();
  }

  function drawSweepModal(ctx, st, modal) {
    const W = App.Platform.LOGICAL_W;
    const H = App.Platform.LOGICAL_H;
    const r = modal.res;
    const stage = modal.stage;

    // 拦截底层点击穿透
    App.UI.addHit(0, 0, W, H, () => {});

    ctx.save();
    ctx.fillStyle = 'rgba(10, 5, 2, 0.76)';
    App.Platform.fillScreen(ctx);
    ctx.restore();

    const mw = 540, mh = 290;
    const mx = (W - mw) / 2, my = (H - mh) / 2 + 8;
    App.UI.drawPanel(ctx, mx, my, mw, mh, { r: 16, bg: '#271308', border: '#facc15', lineWidth: 2.8 });
    App.UI.drawPanel(ctx, mx + 7, my + 7, mw - 14, mh - 14, { r: 12, bg: 'rgba(54, 26, 12, 0.65)', border: 'rgba(250,204,21,0.35)', lineWidth: 1.2 });

    // 顶部标题牌匾
    const sweepCnt = r.count || 1;
    App.UI.drawPanel(ctx, W / 2 - 148, my - 22, 296, 44, { r: 22, bg: '#b45309', border: '#fef08a', lineWidth: 2.4 });
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 19px "PingFang SC", serif';
    ctx.fillText(`扫荡大捷 · ${r.stageName}${sweepCnt > 1 ? ' ×' + sweepCnt + '次' : ''}`, W / 2, my + 6);

    if (r.lvInfo && r.lvInfo.leveledUp) {
      ctx.fillStyle = '#fde047';
      ctx.font = 'bold 12px "PingFang SC", sans-serif';
      ctx.fillText(`★ 恭喜主公升至 Lv.${r.lvInfo.newLv} ★`, W / 2, my + 44);
    }
    ctx.restore();

    const eqTpl = r.droppedEquip ? App.Config.EQUIP_TEMPLATES[r.droppedEquip.tplId] : null;
    const eqQual = eqTpl ? App.Config.QUALITIES[eqTpl.quality] : null;
    const cards = [
      { kind: 'item', key: 'exp_scroll', title: `经验 +${r.expGain}`, sub: `主公 Lv.${st.lordLevel}`, border: '#38bdf8', col: '#bae6fd' },
      { kind: 'mini', key: 'res_gold', title: `铜钱 +${r.goldGain}`, sub: '军饷入账', border: '#facc15', col: '#fde047' },
      { kind: 'mini', key: 'res_soul', title: `将魂 +${r.soulGain}`, sub: '缚兽索+1', border: '#d4a34b', col: '#fde68a' },
    ];
    if (eqTpl) {
      cards.push({
        kind: 'equip', key: eqTpl.id, title: eqTpl.name.slice(0, 6),
        sub: r.bonusChest ? `${eqQual.name}+额外宝箱!` : `${eqQual.name}·已入库`, border: eqQual.color, col: '#fef08a',
      });
    }
    if (r.droppedMat && (r.matCount || 0) > 0) {
      const mCfg = App.Config.ITEMS[r.droppedMat] || { name: r.droppedMatName || '法宝灵材', quality: 'purple' };
      const mQual = App.Config.QUALITIES[mCfg.quality] || { color: '#f43f5e' };
      cards.push({
        kind: 'item', key: r.droppedMat, title: `${mCfg.name.slice(0, 5)}×${r.matCount}`,
        sub: '法宝炼材·入库!', border: mQual.color || '#f43f5e', col: '#fda4af',
      });
    }

    const cw = cards.length >= 5 ? 95 : 114, ch = 98, gap = cards.length >= 5 ? 8 : 12;
    let sx = W / 2 - (cards.length * cw + (cards.length - 1) * gap) / 2;
    const cy = my + 58;
    cards.forEach((c) => {
      App.UI.drawPanel(ctx, sx, cy, cw, ch, { r: 10, bg: 'rgba(16, 8, 4, 0.80)', border: c.border, lineWidth: 1.8 });
      if (c.kind === 'equip' || c.kind === 'item') {
        App.Sprites.drawEquipIcon(ctx, c.key, sx + (cw - 44) / 2, cy + 8, 44, { radius: 8, border: c.border, lineWidth: 1.8 });
      } else {
        App.UI.drawMiniIcon(ctx, c.key, sx + (cw - 42) / 2, cy + 9, 42);
      }
      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = c.col;
      ctx.font = 'bold 11.5px "PingFang SC", sans-serif';
      ctx.fillText(c.title, sx + cw / 2, cy + 70);
      ctx.fillStyle = '#a8a29e';
      ctx.font = '10px "PingFang SC", sans-serif';
      ctx.fillText(c.sub, sx + cw / 2, cy + 86);
      ctx.restore();
      sx += cw + gap;
    });

    const sta1 = App.State.getStaminaCost(stage.staminaCost);
    const canAgain = st.stamina >= sta1;
    const multiN = Math.min(5, Math.max(2, Math.floor((st.stamina || 0) / Math.max(1, sta1))));
    const canMulti = st.stamina >= sta1 * 2;
    const sweepAdsOn = !!(App.Config && App.Config.isAdEnabled && App.Config.isAdEnabled());
    const adStaAmt = App.State.getAdRewardAmount ? App.State.getAdRewardAmount('stamina', 'stamina') : 20;

    const runSweep = (n) => {
      if (st.stamina < sta1) {
        if (!sweepAdsOn) {
          App.UI.showToast('粮草体力不足，请等待恢复或前往军备仓库使用行军粮草丹！', '#fbbf24');
          return;
        }
        App.Platform.showRewardedAd('stamina', `观看激励视频，立刻恢复 +${adStaAmt} 粮草体力！`, () => {
          App.State.claimAd('stamina');
        });
        return;
      }
      App.State.sweepStage(stage, n).then((res) => {
        if (!res.ok) return;
        sweepModal = { stage, res: res.sweep };
        App.UI.showToast(n > 1 ? `连扫 ${res.sweep.count || n} 次完成！战利品已入库！` : '连续扫荡完成！战利品已入库！', '#4ade80');
      });
    };
    if (canAgain || !sweepAdsOn) {
      App.UI.drawButton(ctx, mx + 22, my + mh - 62, 162, 44, `再扫1次 (${sta1}粮)`, {
        r: 10, icon: 'sweep', grad: ['#c86d19', '#85420e'], border: '#fde68a', fontSize: 12.5, disabled: !canAgain,
      }, () => runSweep(1));
    } else {
      App.UI.drawAdButton(ctx, mx + 22, my + mh - 62, 162, 44, '免费补粮再扫', {
        r: 10, fontSize: 12.5,
      }, () => runSweep(1));
    }

    App.UI.drawButton(ctx, mx + 194, my + mh - 62, 174, 44, `连扫${multiN}次 (${sta1 * multiN}粮)`, {
      r: 10, icon: 'sweep', grad: ['#b45309', '#78350f'], border: '#fde68a', fontSize: 12.5, disabled: !canMulti,
    }, () => runSweep(multiN));

    App.UI.drawButton(ctx, mx + 378, my + mh - 62, 140, 44, '收下战利品', {
      r: 10, grad: ['#b91c1c', '#7f1d1d'], border: '#fde68a', fontSize: 13.5,
    }, () => { sweepModal = null; });
  }

  function drawFriendModal(ctx) {
    const W = App.Platform.LOGICAL_W;
    const H = App.Platform.LOGICAL_H;
    const vp = App.Platform.getViewport ? App.Platform.getViewport() : { left: 0, top: 0, width: W, height: H };
    const safe = App.Platform.getSafeBounds ? App.Platform.getSafeBounds() : { panelLeft: 16, panelRight: W - 16, panelW: W - 32, centerX: W / 2 };

    App.UI.addHit(vp.left, vp.top, vp.width, vp.height, () => {
      if (confirmRemoveFriend) confirmRemoveFriend = null;
      else if (friendSearchModal) friendSearchModal = null;
      else showFriendModal = false;
    });
    ctx.save();
    ctx.fillStyle = 'rgba(8, 4, 2, 0.72)';
    App.Platform.fillScreen(ctx);
    ctx.restore();

    const mw = Math.min(720, safe.panelW - 24);
    const mh = 460;
    const mx = Math.round(safe.centerX - mw / 2);
    const my = Math.round((H - mh) / 2);
    App.UI.addHit(mx, my, mw, mh, () => {});

    App.UI.drawPanel(ctx, mx, my, mw, mh, { r: 14, bg: '#21130b', border: '#d4a34b', lineWidth: 2.2 });
    App.UI.drawWoodHeader(ctx, mx + 10, my + 10, mw - 20, 42);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 17px "PingFang SC", serif';
    ctx.fillText('金兰好友 · 约战匹配', mx + mw / 2, my + 31);
    ctx.restore();
    App.UI.drawCloseButton(ctx, mx + mw - 46, my + 15, 32, () => {
      showFriendModal = false;
      friendSearchModal = null;
      confirmRemoveFriend = null;
    });

    const friendsList = (App.API && App.API.getFriends) ? App.API.getFriends() : [];
    const reqList = (App.API && App.API.getFriendRequests) ? App.API.getFriendRequests() : [];
    const onlineCnt = friendsList.filter((f) => f.online).length;

    const tabY = my + 60;
    App.UI.drawButton(ctx, mx + 14, tabY, 134, 32, `好友列表 (${onlineCnt}/${friendsList.length})`, {
      r: 8,
      grad: friendTab === 'friends' ? ['#b45309', '#78350f'] : ['#3b2619', '#26170f'],
      border: friendTab === 'friends' ? '#fef08a' : '#855830',
      fontSize: 12,
    }, () => { friendTab = 'friends'; friendScrollY = 0; });

    App.UI.drawButton(ctx, mx + 156, tabY, 122, 32, reqList.length ? `好友申请 (${reqList.length})` : '好友申请', {
      r: 8,
      grad: friendTab === 'requests' ? ['#b45309', '#78350f'] : (reqList.length ? ['#991b1b', '#5c1212'] : ['#3b2619', '#26170f']),
      border: friendTab === 'requests' || reqList.length ? '#fef08a' : '#855830',
      fontSize: 12,
    }, () => { friendTab = 'requests'; friendScrollY = 0; });

    App.UI.drawButton(ctx, mx + mw - 236, tabY, 106, 32, '+ 添加好友', {
      r: 8, grad: ['#15803d', '#14532d'], border: '#86efac', fontSize: 12,
    }, openFriendSearchModal);

    App.UI.drawButton(ctx, mx + mw - 122, tabY, 108, 32, '⚔ 群雄逐鹿', {
      r: 8, grad: ['#9a3412', '#5c1d0c'], border: '#fde047', fontSize: 12,
    }, () => {
      showFriendModal = false;
      App.Main.goScene('duel');
    });

    // 列表主区（支持上下滚动）
    const listX = mx + 14;
    const listY = my + 100;
    const listW = mw - 28;
    const listH = mh - 148;
    App.UI.drawPanel(ctx, listX, listY, listW, listH, { r: 10, bg: '#160c07', border: '#6b4226', lineWidth: 1.4 });

    const curArr = friendTab === 'friends' ? friendsList : reqList;
    const rowH = 58;
    const rowGap = 8;
    const rowStep = rowH + rowGap;
    const totalContentH = curArr.length > 0 ? curArr.length * rowStep - rowGap + 12 : 0;
    friendMaxScrollY = Math.max(0, totalContentH - listH);
    friendScrollY = Math.max(0, Math.min(friendMaxScrollY, friendScrollY));

    if (!curArr.length) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fde68a';
      ctx.font = 'bold 15px "PingFang SC", sans-serif';
      ctx.fillText(friendTab === 'friends' ? '暂无好友' : '暂无待处理的好友申请', listX + listW / 2, listY + listH / 2 - 16);
      ctx.fillStyle = '#b69c78';
      ctx.font = '12.5px "PingFang SC", sans-serif';
      ctx.fillText(
        friendTab === 'friends' ? '点击右上角「+ 添加好友」输入主公 ID 添加后即可随时邀战匹配' : '好友申请会实时推送到这里（仅支持约战匹配，无聊天功能）',
        listX + listW / 2,
        listY + listH / 2 + 16
      );
      ctx.restore();
    } else {
      const cardX = listX + 8;
      const cardW = listW - 22;
      ctx.save();
      ctx.beginPath();
      ctx.rect(listX + 2, listY + 2, listW - 4, listH - 4);
      ctx.clip();

      curArr.forEach((f, idx) => {
        const ry = Math.round(listY + 6 + idx * rowStep - friendScrollY);
        if (ry + rowH < listY || ry > listY + listH) return;

        App.UI.roundRect(ctx, cardX, ry, cardW, rowH, 9);
        ctx.fillStyle = 'rgba(255, 240, 210, 0.08)';
        ctx.fill();
        ctx.strokeStyle = f.online ? 'rgba(74, 222, 128, 0.45)' : 'rgba(212, 163, 75, 0.25)';
        ctx.lineWidth = 1.2;
        ctx.stroke();

        // 在线圆点
        ctx.beginPath();
        ctx.arc(cardX + 18, ry + 20, 5, 0, Math.PI * 2);
        ctx.fillStyle = f.online ? '#4ade80' : '#78716c';
        ctx.fill();

        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#fef08a';
        ctx.font = 'bold 14px "PingFang SC", sans-serif';
        ctx.fillText(f.nickname || '主公', cardX + 30, ry + 20, cardW - 240);

        ctx.fillStyle = '#cbb38a';
        ctx.font = '12px "PingFang SC", sans-serif';
        const statusTxt = f.inBattle ? '激战中' : (f.online ? '在线' : '离线');
        ctx.fillText(
          `${f.duelLabel || '校尉III·1星'} · Lv.${f.lordLevel || 1} · ID:${f.playerId || '-'} · ${statusTxt}`,
          cardX + 16,
          ry + 42,
          cardW - 220
        );

        const hitTop = Math.max(ry + 12, listY);
        const hitBot = Math.min(ry + 46, listY + listH);
        const canHit = !friendSearchModal && !confirmRemoveFriend && hitBot > hitTop + 6;

        if (friendTab === 'friends') {
          const canInvite = !!(f.online && !f.inBattle);
          const btnLabel = f.inBattle ? '激战中' : (f.online ? '⚔ 邀请对战' : '离线');
          const invX = cardX + cardW - 156;
          App.UI.drawButton(ctx, invX, ry + 12, 98, 34, btnLabel, {
            r: 8,
            grad: canInvite ? ['#c85a17', '#8c2d0b'] : ['#44403c', '#292524'],
            border: canInvite ? '#fef08a' : '#78716c',
            fontSize: 12,
            disabled: !canInvite,
          });
          if (canHit && canInvite) {
            App.UI.addHit(invX, hitTop, 98, hitBot - hitTop, () => {
              App.API.inviteFriendDuel(f.playerId).then((r) => {
                if (!r || !r.ok) {
                  App.UI.showToast((r && r.msg) || '邀战失败', '#f87171');
                  return;
                }
                App.UI.showToast(r.msg || '已发出战书，进入战场等候好友应战！', '#4ade80');
                showFriendModal = false;
                App.Main.goScene('duel');
              });
            });
          }

          const delX = cardX + cardW - 50;
          App.UI.drawButton(ctx, delX, ry + 12, 42, 34, '删除', {
            r: 7, grad: ['#4a251a', '#2c130c'], border: '#a16207', fontSize: 11,
          });
          if (canHit) {
            App.UI.addHit(delX, hitTop, 42, hitBot - hitTop, () => {
              confirmRemoveFriend = { playerId: f.playerId, nickname: f.nickname };
            });
          }
        } else {
          const okX = cardX + cardW - 142;
          const noX = cardX + cardW - 70;
          App.UI.drawButton(ctx, okX, ry + 12, 64, 34, '同意', {
            r: 8, grad: ['#15803d', '#14532d'], border: '#86efac', fontSize: 12,
          });
          App.UI.drawButton(ctx, noX, ry + 12, 60, 34, '拒绝', {
            r: 8, grad: ['#57534e', '#292524'], border: '#a8a29e', fontSize: 12,
          });
          if (canHit) {
            App.UI.addHit(okX, hitTop, 64, hitBot - hitTop, () => {
              App.API.respondFriendRequest(f.id, true).then((r) => {
                App.UI.showToast((r && r.msg) || '已同意好友申请', r && r.ok ? '#4ade80' : '#f87171');
              });
            });
            App.UI.addHit(noX, hitTop, 60, hitBot - hitTop, () => {
              App.API.respondFriendRequest(f.id, false).then((r) => {
                App.UI.showToast((r && r.msg) || '已拒绝好友申请', '#fbbf24');
              });
            });
          }
        }
      });
      ctx.restore();

      if (friendMaxScrollY > 0) {
        const trackX = listX + listW - 8;
        const trackY = listY + 6;
        const trackH = listH - 12;
        const thumbH = Math.max(28, Math.round((listH / totalContentH) * trackH));
        const thumbY = trackY + Math.round((friendScrollY / friendMaxScrollY) * (trackH - thumbH));
        ctx.save();
        ctx.fillStyle = 'rgba(254, 240, 138, 0.16)';
        App.UI.roundRect(ctx, trackX, trackY, 4.5, trackH, 2.5);
        ctx.fill();
        ctx.fillStyle = '#f59e0b';
        App.UI.roundRect(ctx, trackX, thumbY, 4.5, thumbH, 2.5);
        ctx.fill();
        ctx.restore();
      }
    }

    // 底部提示栏：我的 ID + 一键复制
    const pf = App.State.getProfile ? App.State.getProfile() : {};
    const myPid = pf.playerId || '-';
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 12px "PingFang SC", sans-serif';
    ctx.fillText(`我的主公 ID：${myPid}`, mx + 16, my + mh - 24);
    ctx.fillStyle = '#a89070';
    ctx.font = '11px "PingFang SC", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('好友仅支持切磋约战匹配（无聊天）', mx + mw - 16, my + mh - 24);
    ctx.restore();

    App.UI.drawButton(ctx, mx + 166, my + mh - 36, 74, 24, '复制 ID', {
      r: 6, grad: ['#6b381b', '#43200d'], border: '#d4a34b', fontSize: 11,
    }, () => {
      App.Platform.copyText(String(myPid || ''), () => {
        App.UI.showToast('主公 ID 已复制：' + myPid, '#fde68a');
      });
    });

    // 搜索好友结果子弹窗
    if (friendSearchModal) {
      const sw = 440, sh = 320;
      const sx = Math.round(safe.centerX - sw / 2), sy = Math.round((H - sh) / 2);
      App.UI.addHit(sx, sy, sw, sh, () => {});
      App.UI.drawPanel(ctx, sx, sy, sw, sh, { r: 12, bg: '#27150b', border: '#fde047', lineWidth: 2 });
      App.UI.drawWoodHeader(ctx, sx + 8, sy + 8, sw - 16, 36);
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 14.5px "PingFang SC", serif';
      ctx.fillText(`搜索结果：${friendSearchModal.keyword}`, sx + sw / 2, sy + 26);
      ctx.restore();
      App.UI.drawCloseButton(ctx, sx + sw - 40, sy + 12, 28, () => { friendSearchModal = null; });

      const sList = friendSearchModal.list || [];
      if (!sList.length) {
        ctx.save();
        ctx.textAlign = 'center';
        ctx.fillStyle = '#d6be92';
        ctx.font = '13px "PingFang SC", sans-serif';
        ctx.fillText('未找到匹配的主公，请核对 ID 或名称', sx + sw / 2, sy + 165);
        ctx.restore();
      } else {
        sList.slice(0, 4).forEach((p, i) => {
          const py = sy + 56 + i * 56;
          App.UI.drawPanel(ctx, sx + 14, py, sw - 28, 48, { r: 8, bg: '#1a0e07', border: '#784418', lineWidth: 1.2 });
          ctx.save();
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#fef08a';
          ctx.font = 'bold 13px "PingFang SC", sans-serif';
          ctx.fillText(`${p.nickname || '主公'} (ID:${p.playerId})`, sx + 26, py + 17, sw - 160);
          ctx.fillStyle = '#cbb38a';
          ctx.font = '11px "PingFang SC", sans-serif';
          ctx.fillText(`Lv.${p.lordLevel || 1} · ${p.duelLabel || '校尉III·1星'}`, sx + 26, py + 35, sw - 160);
          ctx.restore();

          const status = p.relation || '';
          const canAdd = status !== 'friend' && status !== 'pending' && status !== 'self';
          const lbl = status === 'friend' ? '已是好友' : (status === 'pending' ? '已申请' : (status === 'self' ? '本人' : '+ 加好友'));
          App.UI.drawButton(ctx, sx + sw - 104, py + 9, 82, 30, lbl, {
            r: 7,
            grad: canAdd ? ['#15803d', '#14532d'] : ['#44403c', '#292524'],
            border: canAdd ? '#86efac' : '#78716c',
            fontSize: 11.5,
            disabled: !canAdd,
          }, () => {
            App.API.sendFriendRequest(p.playerId).then((r) => {
              App.UI.showToast((r && r.msg) || '好友申请已发送', r && r.ok ? '#4ade80' : '#f87171');
              if (r && r.ok) p.relation = 'pending';
            });
          });
        });
      }
      App.UI.drawButton(ctx, sx + sw / 2 - 58, sy + sh - 40, 116, 30, '重新搜索', {
        r: 7, grad: ['#b45309', '#78350f'], border: '#fde68a', fontSize: 12,
      }, openFriendSearchModal);
    }

    // 删除好友确认子弹窗
    if (confirmRemoveFriend) {
      const cw = 360, ch = 166;
      const cx = Math.round(safe.centerX - cw / 2), cy = Math.round((H - ch) / 2);
      App.UI.addHit(cx, cy, cw, ch, () => {});
      App.UI.drawPanel(ctx, cx, cy, cw, ch, { r: 12, bg: '#2b150a', border: '#f87171', lineWidth: 2 });
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 15px "PingFang SC", serif';
      ctx.fillText('解除好友关系', cx + cw / 2, cy + 36);
      ctx.fillStyle = '#fed7aa';
      ctx.font = '12.5px "PingFang SC", sans-serif';
      ctx.fillText(`确定要删除好友【${confirmRemoveFriend.nickname || '主公'}】吗？`, cx + cw / 2, cy + 76, cw - 32);
      ctx.restore();
      App.UI.drawButton(ctx, cx + 36, cy + ch - 52, 128, 36, '取消', {
        r: 8, grad: ['#57534e', '#292524'], border: '#d6d3d1', fontSize: 12.5,
      }, () => { confirmRemoveFriend = null; });
      App.UI.drawButton(ctx, cx + cw - 164, cy + ch - 52, 128, 36, '确认删除', {
        r: 8, grad: ['#dc2626', '#991b1b'], border: '#fef08a', fontSize: 12.5,
      }, () => {
        const pid = confirmRemoveFriend.playerId;
        confirmRemoveFriend = null;
        App.API.removeFriend(pid).then((r) => {
          App.UI.showToast((r && r.msg) || '已删除好友', r && r.ok ? '#fbbf24' : '#f87171');
        });
      });
    }
  }

  App.Scenes = App.Scenes || {};
  App.Scenes.map = { enter, render, onDrag, drawTopBar, drawBottomNav };
})(typeof globalThis !== 'undefined' ? globalThis : window);
