(function (root) {
  const App = (root.SiXiang = root.SiXiang || {});

  // 邮件 / 公告活动 / 兑换码 / 意见反馈（数据全部来自后端运营后台）
  const TYPE_NAMES = {
    gold: '铜钱', ingot: '元宝', soul: '将魂', stamina: '粮草体力', ropes: '缚兽索', goldRopes: '黄金缚兽索',
    arenaTickets: '演武挑战令', wheelTickets: '轮盘抽奖券', lordExp: '主公经验', guildCoin: '联盟贡献',
  };
  const ACT_TAGS = { EXP_BOOST: '经验加成', DROP_BOOST: '掉落加成', STAMINA_DISCOUNT: '体力折扣', LOGIN_GIFT: '登录礼包', NOTICE: '公告' };
  const FB_CATS = [
    { id: 'BUG', label: '异常反馈' },
    { id: 'SUGGEST', label: '玩法建议' },
    { id: 'BALANCE', label: '数值体验' },
    { id: 'OTHER', label: '其他问题' },
  ];
  const PER_PAGE = 6;
  const PER_FB_PAGE = 3;

  let tab = 'mail';
  let page = 0;
  let selectedId = null;
  let fbPage = 0;
  let selectedFbId = null;
  let busy = false;
  let loading = false;

  const fbDraft = {
    category: 'BUG',
    content: '',
    contact: '',
  };

  const fmtTime = (t, from, to) => String(t || '').replace('T', ' ').slice(from, to);

  function rewardText(r) {
    const C = App.Config || {};
    if (r.type === 'general') return `名将【${((C.GENERALS || {})[r.id] || {}).name || r.id}】`;
    if (r.type === 'beast') return `神兽【${((C.BEASTS || {})[r.id] || {}).shortName || r.id}】`;
    if (r.type === 'equipSet') return `整套【${((C.EQUIP_SETS || {})[r.id] || {}).name || r.id}】×${r.amount}`;
    if (r.type === 'equip') return `【${((C.EQUIP_TEMPLATES || {})[r.id] || {}).name || r.id}】×${r.amount}`;
    if (r.type === 'artifact') return `法宝【${((C.ARTIFACTS || {})[r.id] || {}).name || r.id}】×${r.amount}`;
    if (r.type === 'item') return `${((C.ITEMS || {})[r.id] || {}).name || r.id}×${r.amount}`;
    return `${TYPE_NAMES[r.type] || r.type}+${r.amount}`;
  }

  function rewardsText(list) {
    return (list || []).map(rewardText).join(' · ');
  }

  function enter(params) {
    tab = (params && params.tab) || 'mail';
    page = 0;
    selectedId = null;
    fbPage = 0;
    selectedFbId = null;
    loading = true;
    Promise.all([
      App.API.refreshMails(),
      App.API.refreshActivities(),
      App.API.refreshFeedbacks ? App.API.refreshFeedbacks() : Promise.resolve(),
    ]).then(() => {
      loading = false;
      if (App.Main && App.Main.markDirty) App.Main.markDirty();
    });
  }

  async function claim(id) {
    if (busy) return;
    busy = true;
    const res = await App.API.claimMail(id);
    busy = false;
    if (!res.ok) return App.UI.showToast(res.msg || '领取失败', '#f87171');
    const got = rewardsText(res.rewards);
    App.UI.showToast(got ? `领取成功：${got}` : '没有可领取的附件', got ? '#4ade80' : '#fde047');
  }

  function redeem() {
    if (!App.API.isLoggedIn()) return App.UI.showToast('当前未连接服务器，无法兑换', '#f87171');
    App.Platform.promptText('请输入兑换码', async (code) => {
      if (busy) return;
      busy = true;
      const res = await App.API.redeemCode(code);
      busy = false;
      if (!res.ok) return App.UI.showToast(res.msg || '兑换失败', '#f87171');
      App.UI.showToast(`兑换成功：${rewardsText(res.rewards)}`, '#4ade80');
    });
  }

  async function submitFeedbackForm() {
    if (!App.API.isLoggedIn()) return App.UI.showToast('当前未连接服务器，无法提交反馈', '#f87171');
    const text = String(fbDraft.content || '').trim();
    if (text.length < 4) {
      App.Platform.promptText('请输入反馈详细描述（4~300 个字）', (val) => {
        fbDraft.content = val;
        if (App.Main && App.Main.markDirty) App.Main.markDirty();
      }, { maxLength: 300, defaultValue: fbDraft.content });
      return;
    }
    if (busy) return;
    busy = true;
    const st = App.State.get();
    const clientInfo = `Lv.${st.lordLevel || 1} · 通关${st.maxClearedOrder || 0}城 · ${App.Platform.isWechat ? '微信小游戏' : '网页端'}`;
    const res = await App.API.submitFeedback(fbDraft.category, text, fbDraft.contact, clientInfo);
    busy = false;
    if (!res || !res.ok) {
      App.UI.showToast((res && res.msg) || '提交失败，请稍后再试', '#f87171');
      return;
    }
    fbDraft.content = '';
    fbPage = 0;
    selectedFbId = res.id || null;
    if (App.Audio) App.Audio.playSfx('coin');
    App.UI.showToast(res.msg || '反馈已提交！核实有效将通过邮件发放谢礼', '#4ade80');
  }

  async function refreshFeedbackList() {
    if (loading) return;
    loading = true;
    await Promise.all([
      App.API.refreshFeedbacks ? App.API.refreshFeedbacks() : Promise.resolve(),
      App.API.refreshMails(),
    ]);
    loading = false;
    App.UI.showToast('已刷新最新反馈处理进度与邮件', '#fde68a');
  }

  function drawTabs(ctx, PX, PR, PW) {
    App.UI.drawPanel(ctx, PX + 10, 66, PW - 20, 46, { r: 10, bg: '#451a03', border: '#d4a34b', lineWidth: 1.8 });
    const tabs = [
      { id: 'mail', label: '军情邮件' },
      { id: 'notice', label: '公告活动' },
      { id: 'feedback', label: '意见反馈' },
    ];
    tabs.forEach((t, i) => {
      const on = tab === t.id;
      const bx = PX + 20 + i * 136;
      App.UI.drawButton(ctx, bx, 72, 126, 34, t.label, {
        r: 8, bg: on ? '#b45309' : '#5c2c16', border: on ? '#fef08a' : '#a16207', fontSize: 13.5,
      }, () => { tab = t.id; page = 0; });
      if (t.id === 'mail' && App.API.hasUnclaimedMail()) {
        ctx.save();
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(bx + 118, 78, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    });
    App.UI.drawCloseButton(ctx, PR - 50, 72, 34, () => App.Main.goScene('map'));
  }

  function drawEmpty(ctx, cx, text, isSpin) {
    if (isSpin && App.UI.drawPanelLoading) {
      App.UI.drawPanelLoading(ctx, cx, 305, text);
      return;
    }
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#92400e';
    ctx.font = '15px "PingFang SC", sans-serif';
    ctx.fillText(text, cx, 310);
    ctx.restore();
  }

  function drawMailTab(ctx, PX, PR, PW) {
    const mails = App.API.getMails();
    if (!mails.length) return drawEmpty(ctx, PX + PW / 2, loading ? '正在快马传书收取军情…' : '暂无邮件，主公静候佳音', loading);

    const maxPage = Math.max(0, Math.ceil(mails.length / PER_PAGE) - 1);
    page = Math.min(page, maxPage);
    const sel = mails.find((m) => m.id === selectedId) || mails[page * PER_PAGE];
    selectedId = sel.id;

    const listX = PX + 10;
    const listW = Math.min(410, Math.floor((PW - 32) * 0.42));
    const detX = listX + listW + 12;
    const detW = PR - 10 - detX;

    // 左侧列表
    mails.slice(page * PER_PAGE, (page + 1) * PER_PAGE).forEach((m, idx) => {
      const y = 126 + idx * 54;
      const on = m.id === selectedId;
      const hasGift = m.attachments && m.attachments.length;
      App.UI.drawPanel(ctx, listX, y, listW, 48, { r: 8, bg: on ? '#fde68a' : (m.status === 2 ? '#e7d7b0' : '#fff7e0'), border: on ? '#b45309' : '#a16207', lineWidth: on ? 2 : 1.2 });
      ctx.save();
      ctx.textAlign = 'left';
      ctx.fillStyle = m.status === 2 ? '#78716c' : '#451a03';
      ctx.font = `${m.status === 0 ? 'bold ' : ''}13px "PingFang SC", sans-serif`;
      ctx.fillText((hasGift ? '【礼】' : '【信】') + m.title.slice(0, 15), listX + 12, y + 20, listW - 88);
      ctx.fillStyle = '#92400e';
      ctx.font = '10.5px "PingFang SC", sans-serif';
      ctx.fillText(`${m.sender || '系统'} · ${fmtTime(m.createdAt, 5, 16)}`, listX + 12, y + 38, listW - 88);
      ctx.textAlign = 'right';
      ctx.fillStyle = m.status === 2 ? '#78716c' : (hasGift ? '#b45309' : '#57534e');
      ctx.font = 'bold 11px "PingFang SC", sans-serif';
      ctx.fillText(m.status === 2 ? '已领取' : (hasGift ? '待领取' : (m.status === 0 ? '未读' : '已读')), listX + listW - 12, y + 29);
      ctx.restore();
      if (m.status === 0) {
        ctx.fillStyle = '#ef4444';
        ctx.beginPath(); ctx.arc(listX + listW - 8, y + 8, 4.5, 0, Math.PI * 2); ctx.fill();
      }
      App.UI.addHit(listX, y, listW, 48, () => { selectedId = m.id; App.API.markMailRead(m.id); });
    });

    App.UI.drawPagination(ctx, listX, 482, listW, 30, page, maxPage + 1, (p) => { page = p; selectedId = null; });

    // 右侧详情（满高铺展至 y=520）
    App.UI.drawPanel(ctx, detX, 122, detW, 398, { r: 10, bg: '#fff7e0', border: '#7c4a21', lineWidth: 1.6 });
    ctx.save();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#451a03';
    ctx.font = 'bold 17px "PingFang SC", serif';
    ctx.fillText(sel.title, detX + 18, 154, detW - 36);
    ctx.fillStyle = '#92400e';
    ctx.font = '11px "PingFang SC", sans-serif';
    ctx.fillText(`发件人：${sel.sender || '系统'}　${fmtTime(sel.createdAt, 0, 16)}${sel.expireAt ? '　有效期至 ' + fmtTime(sel.expireAt, 0, 16) : ''}`, detX + 18, 178, detW - 36);
    ctx.fillStyle = '#57301a';
    ctx.font = '13px "PingFang SC", sans-serif';
    App.UI.drawWrappedText(ctx, sel.content || '（无正文）', detX + 18, 210, detW - 36, 22, 'left');
    ctx.restore();

    const gifts = sel.attachments || [];
    if (gifts.length) {
      App.UI.drawPanel(ctx, detX + 14, 370, detW - 28, 78, { r: 8, bg: '#fdecc0', border: '#d4a34b', lineWidth: 1.2 });
      ctx.save();
      ctx.textAlign = 'left';
      ctx.fillStyle = '#92400e';
      ctx.font = 'bold 11.5px "PingFang SC", sans-serif';
      ctx.fillText('附件奖励', detX + 26, 389);
      let gx = detX + 26;
      const gy = 400;
      gifts.slice(0, 6).forEach((r) => {
        if (r.type === 'equip' || r.type === 'item') {
          App.Sprites.drawEquipIcon(ctx, r.id, gx, gy, 36, { radius: 6, lineWidth: 1.4, noAnim: true });
          gx += 42;
        } else if (r.type === 'equipSet') {
          const s = App.Config.EQUIP_SETS && App.Config.EQUIP_SETS[r.id];
          const firstPiece = s && s.pieceIds && s.pieceIds[0];
          if (firstPiece) {
            App.Sprites.drawEquipIcon(ctx, firstPiece, gx, gy, 36, {
              radius: 6,
              lineWidth: 1.8,
              border: s.ascendAffinity === 'xian' ? '#67e8f9' : (s.ascendAffinity === 'mo' ? '#e879f9' : '#facc15'),
              noAnim: true,
            });
            gx += 42;
          }
        } else if (r.type === 'general') {
          App.Portraits.drawGeneralPortrait(ctx, r.id, gx, gy, 36, { radius: 6, lineWidth: 1.4 });
          gx += 42;
        } else if (r.type === 'beast') {
          App.Portraits.drawBeastPortrait(ctx, r.id, gx, gy, 36, { radius: 6, lineWidth: 1.4 });
          gx += 42;
        } else {
          const iconMap = { gold: 'res_gold', ingot: 'res_ingot', soul: 'res_soul', stamina: 'res_stamina', ropes: 'res_rope', goldRopes: 'res_gold_rope' };
          if (iconMap[r.type]) {
            App.UI.drawMiniIcon(ctx, iconMap[r.type], gx, gy + 2, 32);
            gx += 37;
          }
        }
      });
      ctx.fillStyle = '#7c2d12';
      ctx.font = 'bold 11.5px "PingFang SC", sans-serif';
      App.UI.drawWrappedText(ctx, rewardsText(gifts), gx + 6, 414, Math.max(120, detX + detW - 22 - gx), 17, 'left');
      ctx.restore();
    }

    const claimable = gifts.length && sel.status < 2;
    const btnW = Math.min(210, Math.floor((detW - 44) / 2));
    App.UI.drawButton(ctx, detX + 16, 460, btnW, 44, sel.status === 2 ? '✓ 已领取' : (gifts.length ? '领取附件' : '无附件'), {
      r: 9, grad: ['#d97706', '#92400e'], border: '#fef08a', fontSize: 14, disabled: !claimable || busy,
    }, () => claim(sel.id));
    const anyClaimable = mails.some((m) => m.status < 2 && m.attachments && m.attachments.length);
    App.UI.drawButton(ctx, detX + detW - 16 - btnW, 460, btnW, 44, '一键领取全部', {
      r: 9, grad: ['#16a34a', '#15803d'], border: '#bbf7d0', fontSize: 14, disabled: !anyClaimable || busy,
    }, () => claim(null));
  }

  function drawNoticeTab(ctx, PX, PR, PW) {
    const acts = App.API.getActivities();
    if (!acts.length) return drawEmpty(ctx, PX + PW / 2, loading ? '正在调阅朝廷邸报与活动…' : '当前暂无进行中的活动与公告', loading);
    acts.slice(0, 5).forEach((a, idx) => {
      const y = 132 + idx * 72;
      App.UI.drawPanel(ctx, PX + 10, y, PW - 20, 64, { r: 10, bg: '#fff7e0', border: '#a16207', lineWidth: 1.4 });
      ctx.save();
      ctx.fillStyle = a.type === 'NOTICE' ? '#0369a1' : '#b91c1c';
      App.UI.roundRect(ctx, PX + 22, y + 11, 74, 22, 6);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 11px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(ACT_TAGS[a.type] || '活动', PX + 59, y + 26);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#451a03';
      ctx.font = 'bold 14.5px "PingFang SC", sans-serif';
      const p = a.params || {};
      const effect = a.type === 'EXP_BOOST' ? `（主公经验 ×${p.multiplier}）`
        : a.type === 'DROP_BOOST' ? `（铜钱将魂 ×${p.multiplier}）`
          : a.type === 'STAMINA_DISCOUNT' ? `（体力消耗 ${Math.round(p.discount * 100) / 10} 折）`
            : a.type === 'LOGIN_GIFT' ? '（每日登录邮件发放）' : '';
      ctx.fillText(a.name + effect, PX + 106, y + 26, PW - 310);
      ctx.fillStyle = '#7c2d12';
      ctx.font = '11.5px "PingFang SC", sans-serif';
      const desc = a.type === 'LOGIN_GIFT' && p.rewards ? rewardsText(p.rewards) : (a.description || '');
      ctx.fillText(desc.slice(0, 68), PX + 22, y + 51, PW - 44);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#92400e';
      ctx.fillText(`${fmtTime(a.startAt, 5, 16)} ~ ${fmtTime(a.endAt, 5, 16)}`, PR - 24, y + 26);
      ctx.restore();
    });
  }

  function drawRedeemTab(ctx, W) {
    App.UI.drawPanel(ctx, W / 2 - 250, 170, 500, 230, { r: 14, bg: '#fff7e0', border: '#7c4a21', lineWidth: 2 });
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#451a03';
    ctx.font = 'bold 20px "PingFang SC", serif';
    ctx.fillText('兑换码礼包', W / 2, 214);
    ctx.fillStyle = '#7c2d12';
    ctx.font = '13px "PingFang SC", sans-serif';
    ctx.fillText('输入官方发放的兑换码，奖励将直接发放到主公帐下', W / 2, 246);
    ctx.fillText('同一批礼包每位主公限兑换一次', W / 2, 268);
    ctx.restore();
    App.UI.drawButton(ctx, W / 2 - 110, 300, 220, 50, busy ? '兑换中…' : '输入兑换码', {
      r: 10, grad: ['#d97706', '#92400e'], border: '#fef08a', fontSize: 16, disabled: busy,
    }, redeem);
  }

  function drawFeedbackTab(ctx, PX, PR, PW) {
    const gap = 12;
    const leftX = PX + 10;
    const leftW = Math.floor((PW - 20 - gap) * 0.50);
    const rightX = leftX + leftW + gap;
    const rightW = PR - 10 - rightX;
    const topY = 122, boxH = 398;

    // ==================== 左栏：撰写并提交意见反馈 ====================
    App.UI.drawPanel(ctx, leftX, topY, leftW, boxH, { r: 10, bg: '#fff8e6', border: '#8c5322', lineWidth: 1.8 });
    App.UI.drawPanel(ctx, leftX + 6, topY + 6, leftW - 12, 38, { r: 7, bg: '#5c2c16', border: '#c9933b', lineWidth: 1.2 });
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 14px "PingFang SC", serif';
    ctx.fillText('建言献策 · 问题反馈', leftX + 18, topY + 25);

    const pillW = 166;
    App.UI.roundRect(ctx, leftX + leftW - pillW - 14, topY + 13, pillW, 24, 12);
    ctx.fillStyle = 'rgba(254, 240, 138, 0.16)';
    ctx.fill();
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 10px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('有效采纳赠邮件好礼', leftX + leftW - 14 - pillW / 2, topY + 25.5, pillW - 12);
    ctx.restore();

    // 4 大反馈分类胶囊
    const catGap = 8;
    const catW = Math.floor((leftW - 28 - catGap * 3) / 4);
    FB_CATS.forEach((c, idx) => {
      const cx = leftX + 14 + idx * (catW + catGap);
      const on = fbDraft.category === c.id;
      App.UI.drawButton(ctx, cx, topY + 54, catW, 34, c.label, {
        r: 7,
        grad: on ? ['#d97706', '#92400e'] : undefined,
        bg: on ? undefined : '#efe0be',
        border: on ? '#fef08a' : '#b48238',
        color: on ? '#fffbeb' : '#57301a',
        fontSize: 12,
      }, () => { fbDraft.category = c.id; });
    });

    // 反馈内容输入预览框
    const contentX = leftX + 14, contentY = topY + 98, contentW = leftW - 28, contentH = 132;
    App.UI.drawPanel(ctx, contentX, contentY, contentW, contentH, {
      r: 9, bg: '#f6ebd0', border: fbDraft.content ? '#b45309' : '#c9a66b', lineWidth: 1.4,
    });
    ctx.save();
    ctx.textAlign = 'left';
    if (fbDraft.content) {
      ctx.fillStyle = '#451a03';
      ctx.font = '12px "PingFang SC", sans-serif';
      const lines = App.UI.wrapLinesCached(ctx, fbDraft.content, contentW - 24).slice(0, 4);
      lines.forEach((ln, i) => {
        const suffix = (i === 3 && fbDraft.content.length > ln.length * 4) ? '…' : '';
        ctx.fillText(ln + suffix, contentX + 12, contentY + 26 + i * 22, contentW - 24);
      });
    } else {
      ctx.fillStyle = '#8c6b45';
      ctx.font = '11.5px "PingFang SC", sans-serif';
      ctx.fillText('点击此处输入遇到的问题详情或改进建议（4~300 个字）…', contentX + 14, contentY + 30, contentW - 28);
      ctx.fillText('例如：关卡异常、技能显示问题、新玩法构想等', contentX + 14, contentY + 56, contentW - 28);
    }
    ctx.textAlign = 'right';
    ctx.fillStyle = '#92400e';
    ctx.font = '10px "PingFang SC", sans-serif';
    ctx.fillText(`${fbDraft.content.length}/300 · 点击编辑`, contentX + contentW - 12, contentY + contentH - 12);
    ctx.restore();

    App.UI.addHit(contentX, contentY, contentW, contentH, () => {
      App.Platform.promptText('请输入反馈详细描述（4~300 个字）', (val) => {
        fbDraft.content = val;
        if (App.Main && App.Main.markDirty) App.Main.markDirty();
      }, { maxLength: 300, defaultValue: fbDraft.content });
    });

    // 选填联系方式栏（标签与输入框彻底分开，绝不重叠）
    const ctX = leftX + 14, ctY = topY + 240, ctW = leftW - 28, ctH = 40;
    App.UI.drawPanel(ctx, ctX, ctY, ctW, ctH, { r: 8, bg: '#f6ebd0', border: '#c9a66b', lineWidth: 1.3 });
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#78350f';
    ctx.font = 'bold 11.5px "PingFang SC", sans-serif';
    const ctLabel = '联系方式';
    ctx.fillText(ctLabel, ctX + 14, ctY + ctH / 2);
    const sepX = ctX + 94;
    ctx.fillStyle = 'rgba(161, 98, 7, 0.35)';
    ctx.fillRect(sepX, ctY + 9, 1.2, ctH - 18);
    ctx.fillStyle = fbDraft.contact ? '#451a03' : '#8c6b45';
    ctx.font = '11px "PingFang SC", sans-serif';
    ctx.fillText(fbDraft.contact || '选填微信号 / 手机号，方便核实沟通', sepX + 12, ctY + ctH / 2, ctW - (sepX - ctX) - (fbDraft.contact ? 72 : 22));
    ctx.restore();

    if (fbDraft.contact) {
      App.UI.drawButton(ctx, ctX + ctW - 56, ctY + 6, 48, 28, '清空', {
        r: 6, bg: '#785233', border: '#d4a34b', fontSize: 10.5,
      }, () => { fbDraft.contact = ''; });
      App.UI.addHit(ctX, ctY, ctW - 60, ctH, () => {
        App.Platform.promptText('请输入联系方式（选填，最多 40 个字）', (val) => { fbDraft.contact = val; }, { maxLength: 40, defaultValue: fbDraft.contact });
      });
    } else {
      App.UI.addHit(ctX, ctY, ctW, ctH, () => {
        App.Platform.promptText('请输入联系方式（选填，最多 40 个字）', (val) => { fbDraft.contact = val; }, { maxLength: 40, defaultValue: fbDraft.contact });
      });
    }

    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#92400e';
    ctx.font = '10.5px "PingFang SC", sans-serif';
    ctx.fillText('后台核实反馈有效后，物品谢礼将直接发往【军情邮件】', leftX + leftW / 2, topY + 302, leftW - 24);
    ctx.restore();

    App.UI.drawButton(ctx, leftX + 64, topY + 322, leftW - 128, 48, busy ? '正在呈交…' : (fbDraft.content ? '呈交军机处' : '填写并提交反馈'), {
      r: 10, grad: ['#d97706', '#92400e'], border: '#fef08a', fontSize: 14.5, disabled: busy,
    }, submitFeedbackForm);

    // ==================== 右栏：我的反馈记录与处理回复 ====================
    App.UI.drawPanel(ctx, rightX, topY, rightW, boxH, { r: 10, bg: '#fff8e6', border: '#8c5322', lineWidth: 1.8 });
    App.UI.drawPanel(ctx, rightX + 6, topY + 6, rightW - 12, 38, { r: 7, bg: '#5c2c16', border: '#c9933b', lineWidth: 1.2 });
    const list = App.API.getFeedbacks ? App.API.getFeedbacks() : [];

    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 14px "PingFang SC", serif';
    ctx.fillText(`我的反馈记录（${list.length}）`, rightX + 18, topY + 25);
    ctx.restore();

    App.UI.drawButton(ctx, rightX + rightW - 102, topY + 11, 88, 28, '刷新进度', {
      r: 6, grad: ['#854d0e', '#5c2c16'], border: '#fde68a', fontSize: 11, disabled: loading,
    }, refreshFeedbackList);

    if (!list.length) {
      App.UI.drawPanel(ctx, rightX + 24, topY + 118, rightW - 48, 146, {
        r: 12, bg: '#f6ebd0', border: '#d4b483', lineWidth: 1.4,
      });
      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#78350f';
      ctx.font = 'bold 14px "PingFang SC", serif';
      ctx.fillText(loading ? '正在调阅反馈记录…' : '暂无提交记录，欢迎主公随时建言献策', rightX + rightW / 2, topY + 174, rightW - 72);
      ctx.font = '11.5px "PingFang SC", sans-serif';
      ctx.fillStyle = '#a16207';
      ctx.fillText('被采纳的有效反馈将获赠元宝、铜钱或稀有道具好礼！', rightX + rightW / 2, topY + 214, rightW - 72);
      ctx.restore();
      return;
    }

    const maxFbPage = Math.max(0, Math.ceil(list.length / PER_FB_PAGE) - 1);
    fbPage = Math.min(fbPage, maxFbPage);
    const pageItems = list.slice(fbPage * PER_FB_PAGE, (fbPage + 1) * PER_FB_PAGE);
    const selFb = list.find((x) => x.id === selectedFbId) || pageItems[0];
    selectedFbId = selFb.id;

    pageItems.forEach((item, idx) => {
      const iy = topY + 54 + idx * 46;
      const isSel = item.id === selectedFbId;
      App.UI.drawPanel(ctx, rightX + 12, iy, rightW - 24, 40, {
        r: 8,
        bg: isSel ? '#fde68a' : '#f6ebd0',
        border: isSel ? '#b45309' : '#c9a66b',
        lineWidth: isSel ? 1.8 : 1.1,
      });

      const statusText = item.status === 1 ? '✓ 有效赠礼' : (item.status === 2 ? '已回复' : '待处理');
      const statusCol = item.status === 1 ? '#15803d' : (item.status === 2 ? '#57534e' : '#b45309');

      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#451a03';
      ctx.font = `${isSel ? 'bold ' : ''}12px "PingFang SC", sans-serif`;
      const summary = `【${item.categoryName || '反馈'}】${String(item.content || '').replace(/\s+/g, ' ')}`;
      ctx.fillText(summary.slice(0, 22) + (summary.length > 22 ? '…' : ''), rightX + 22, iy + 20, rightW - 166);

      ctx.textAlign = 'right';
      ctx.fillStyle = statusCol;
      ctx.font = 'bold 11px "PingFang SC", sans-serif';
      ctx.fillText(statusText, rightX + rightW - 22, iy + 14);
      ctx.fillStyle = '#92400e';
      ctx.font = '9.5px "PingFang SC", sans-serif';
      ctx.fillText(fmtTime(item.createdAt, 5, 16), rightX + rightW - 22, iy + 30);
      ctx.restore();

      App.UI.addHit(rightX + 12, iy, rightW - 24, 40, () => { selectedFbId = item.id; });
    });

    // 选中反馈详情与军机处回复卡片
    const detX = rightX + 12, detY = topY + 198, detW = rightW - 24, detH = 148;
    App.UI.drawPanel(ctx, detX, detY, detW, detH, { r: 9, bg: '#f6ebd0', border: '#a16207', lineWidth: 1.3 });
    ctx.save();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#451a03';
    ctx.font = '11.5px "PingFang SC", sans-serif';
    const contentLines = App.UI.wrapLinesCached(ctx, `我的反馈：${selFb.content || ''}`, detW - 20).slice(0, 2);
    contentLines.forEach((ln, i) => {
      ctx.fillText(ln, detX + 12, detY + 20 + i * 19, detW - 24);
    });
    ctx.restore();

    // 回复与奖励子框
    const repX = detX + 8, repY = detY + 58, repW = detW - 16, repH = 82;
    App.UI.drawPanel(ctx, repX, repY, repW, repH, {
      r: 7,
      bg: selFb.status === 1 ? '#fef3c7' : '#fff8e6',
      border: selFb.status === 1 ? '#d97706' : '#d6be92',
      lineWidth: 1.1,
    });
    ctx.save();
    ctx.textAlign = 'left';
    if (selFb.status === 0) {
      ctx.fillStyle = '#92400e';
      ctx.font = '11.5px "PingFang SC", sans-serif';
      ctx.fillText('军机处正在加紧核实处理中，请主公稍候佳音…', repX + 12, repY + 30, repW - 24);
      ctx.fillStyle = '#a16207';
      ctx.font = '10.5px "PingFang SC", sans-serif';
      ctx.fillText('一旦采纳，系统将自动发送奖励邮件至【军情邮件】', repX + 12, repY + 54, repW - 24);
    } else {
      const hasRewards = selFb.status === 1 && selFb.rewards && selFb.rewards.length;
      ctx.fillStyle = '#57301a';
      ctx.font = '11px "PingFang SC", sans-serif';
      const maxReplyLines = hasRewards ? 2 : 3;
      const repLines = App.UI.wrapLinesCached(ctx, `官方回复：${selFb.reply || '已处理'}`, repW - 24).slice(0, maxReplyLines);
      repLines.forEach((ln, i) => {
        ctx.fillText(ln, repX + 12, repY + 20 + i * 18, repW - 24);
      });
      if (hasRewards) {
        ctx.fillStyle = '#b45309';
        ctx.font = 'bold 11px "PingFang SC", sans-serif';
        ctx.fillText(`赠礼：${rewardsText(selFb.rewards)}`, repX + 12, repY + 66, repW - 108);
      }
    }
    ctx.restore();

    if (selFb.status === 1 && selFb.rewards && selFb.rewards.length) {
      App.UI.drawButton(ctx, repX + repW - 88, repY + 48, 80, 26, '查收邮件', {
        r: 6, grad: ['#d97706', '#92400e'], border: '#fef08a', fontSize: 10.5,
      }, () => {
        tab = 'mail';
        page = 0;
        App.API.refreshMails();
      });
    }

    App.UI.drawPagination(ctx, detX, topY + 356, detW, 30, fbPage, maxFbPage + 1, (p) => {
      fbPage = p;
      selectedFbId = null;
    });
  }

  function render(ctx) {
    const W = App.Platform.LOGICAL_W;
    const H = App.Platform.LOGICAL_H;
    const safe = App.Platform.getSafeBounds ? App.Platform.getSafeBounds() : { panelLeft: 14, panelRight: W - 14 };
    const PX = safe.panelLeft, PR = safe.panelRight, PW = PR - PX;
    App.UI.drawSceneBackdrop(ctx, ['bg_map', 'bg_battle_jiangnan', 'bg_battle'], {
      baseColor: '#1b1009',
      alpha: 0.44,
      topTint: 'rgba(26, 13, 7, 0.70)',
      midTint: 'rgba(32, 16, 8, 0.50)',
      botTint: 'rgba(16, 8, 4, 0.82)',
    });
    App.Scenes.map.drawTopBar(ctx);
    App.UI.drawPanel(ctx, PX, 58, PW, 474, { r: 14, bg: 'rgba(244, 230, 196, 0.94)', border: '#b4823c', lineWidth: 2.2 });
    drawTabs(ctx, PX, PR, PW);
    if (tab === 'mail') drawMailTab(ctx, PX, PR, PW);
    else if (tab === 'notice') drawNoticeTab(ctx, PX, PR, PW);
    else drawFeedbackTab(ctx, PX, PR, PW);
  }

  App.Scenes = App.Scenes || {};
  App.Scenes.mail = { enter, render };
})(typeof globalThis !== 'undefined' ? globalThis : window);
