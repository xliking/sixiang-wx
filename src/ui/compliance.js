(function (root) {
  const App = (root.SiXiang = root.SiXiang || {});

  // 仅供浏览器预览。微信小游戏的授权状态由微信管理。
  const KEY_PRIVACY_AGREED = 'sixiang_privacy_agreed_v1';

  // 国家新闻出版署标准 48 字《健康游戏忠告》（一字不差）
  const HEALTH_ADVICE_LINES = [
    '抵制不良游戏，拒绝盗版游戏。注意自我保护，谨防受骗上当。',
    '适度游戏益脑，沉迷游戏伤身。合理安排时间，享受健康生活。',
  ];

  // 三大内置合规文档全文（贴合本项目服务端存档、纯免费无内购、微信 OpenID 登录实际行为）
  const DOCS = {
    privacy: {
      tabLabel: '隐私保护指引',
      title: '《群英志》用户隐私保护指引',
      updatedAt: '生效日期：2026年11月24日',
      sections: [
        {
          h: '一、引言与适用范围',
          p: '欢迎您体验《群英志》微信小游戏！本指引由本游戏个人开发者制定，旨在按照《中华人民共和国个人信息保护法》及《微信小游戏平台运营规范》，向您清晰说明我们在游戏运行过程中如何收集、使用、存储和保护您的信息，以及您享有的各项权利。',
        },
        {
          h: '二、我们如何收集与使用信息（最小必要原则）',
          p: '1. 登录凭证与云端护档：在您点击“同意”本指引后，我们将调用微信登录接口（wx.login）获取临时登录凭证并生成平台匿名标识，仅用于在开发者服务端为您创建、读取和实时同步游戏存档（阵营、等级、武将、神兽、关卡与演武进度），防止更换设备或清理微信缓存导致进度丢失。\n2. 主动输入的交互文本：当您主动起名或修改主公名号、提交体验反馈、申请创建联盟或编辑联盟公告时，相关文本会加密传输至服务端完成业务处理与合规内容审核。\n3. 剪贴板写入（仅您主动点击时触发）：仅当您在“系统设置”或“邀请好友”页主动点击“复制主公 ID / 邀请码”按钮时，才会调用 wx.setClipboardData 写入对应编码；我们绝不会在后台静默读取您的剪贴板内容。\n4. 本地存储与静态缓存：我们使用微信本地存储与小游戏用户目录保存您的音量、震动、画质开关及静态数值配置、美术贴图缓存，以提升加载速度并节省您的移动数据流量。\n5. 激励视频广告说明：本游戏为纯免费无内购休闲策略小游戏，不包含任何充值付费功能；若后续接入微信官方流量主广告组件，广告展示由腾讯微信平台提供并适用微信官方隐私政策。',
        },
        {
          h: '三、我们承诺绝不收集的敏感权限',
          p: '本游戏绝不申请、不收集您的手机号码、身份证号码、真实姓名、精确地理位置、通讯录、相册读写权限、摄像头或麦克风录音权限。',
        },
        {
          h: '四、数据存储、安全加密与共享承诺',
          p: '您的游戏存档存储于中国大陆境内合规云服务器，客户端与服务端通信全程附带动态令牌、时间戳与 HMAC-SHA256 签名校验。除法律法规另有规定外，我们不会向任何第三方出售、出租或共享您的信息。',
        },
        {
          h: '五、未成年人个人信息与防沉迷保护',
          p: '本游戏适龄提示等级为 12+，且无任何应用内购与充值消费入口。若您是未满 18 周岁的未成年人，请在父母或其他监护人的知情、陪同与指导下阅读本指引并合理安排游戏时间。',
        },
        {
          h: '六、您的权利（查阅、修改与撤回授权）',
          p: '您可随时在首屏加载页或游戏内【系统设置 -> 隐私与适龄】查阅本指引，在【系统设置】中修改主公名号；您也可以点击本窗口底部的【撤回授权并清理本地缓存】按钮，随时撤回本地隐私授权并清除本地缓存数据。',
        },
      ],
    },
    terms: {
      tabLabel: '用户服务协议',
      title: '《群英志》用户服务协议',
      updatedAt: '生效日期：2026年11月24日',
      sections: [
        {
          h: '一、协议确认与服务说明',
          p: '《群英志》是一款国风题材横版策略攻防闯关休闲小游戏。当您点击“同意”并进入游戏，即表示您已阅读、理解并同意遵守本协议。若您不同意，请点击“拒绝”，游戏将停留在登录前的页面。',
        },
        {
          h: '二、账号规则与云端权威存档',
          p: '1. 游戏基于您的微信账号标识提供一对一云端存档服务，该账号仅限您本人正常娱乐使用。\n2. 游戏内所有战斗结算、概率抽取、装备锻造与排行数据均以服务端实时运算结果为准。严禁使用任何外挂、加速脚本、抓包篡改、重放攻击或利用程序漏洞牟利；一经风控系统核实，开发者有权采取回滚异常数据、限制排行或封禁账号等措施以维护全服公平环境。',
        },
        {
          h: '三、用户行为与文明言论规范',
          p: '您在设置主公名号、创建联盟名称及编写联盟公告时，不得发布任何违反国家法律法规、损害国家利益、违背公序良俗、含暴力色情低俗、侮辱诽谤他人或未经授权的商业广告信息。联盟名称与公告须经后台审核通过后方可公开生效。',
        },
        {
          h: '四、纯免费性质与虚拟道具声明',
          p: '本游戏由个人开发者独立运营，不设任何人民币充值渠道与虚拟支付内购项目。游戏内的“铜钱”“元宝”“将魂”“装备”等均属于游戏免费玩法产出的虚拟数值表现，不具有任何现实货币价值，严禁任何形式的场外现金买卖或线下交易。',
        },
        {
          h: '五、知识产权与服务变更说明',
          p: '本游戏的程序代码、界面设计、美术原画及数值体系均受著作权法及相关法律法规保护。为持续优化玩法体验或配合服务器维护，开发者有权在提前公告或版本更新后对游戏数值、活动规则进行合理调整。',
        },
      ],
    },
    age: {
      tabLabel: '适龄提示(12+)',
      title: '适龄提示（CADPA 12+）与健康游戏说明',
      updatedAt: '依据《网络游戏适龄提示》团体标准制定',
      sections: [
        {
          h: '一、国家新闻出版署《健康游戏忠告》',
          p: '抵制不良游戏，拒绝盗版游戏。注意自我保护，谨防受骗上当。\n适度游戏益脑，沉迷游戏伤身。合理安排时间，享受健康生活。',
        },
        {
          h: '二、适龄等级：12+（建议年满 12 周岁及以上用户使用）',
          p: '1. 题材与画面：游戏取材于中国古典三国历史演义与青龙、白虎、朱雀、玄武四象瑞兽传统文化，采用国风卡通绘卷美术风格，画面明朗健康，无血腥、恐怖、低俗及封建迷信内容。\n2. 策略复杂度：核心玩法涉及多兵种克制派遣、战场辎重资源分配、武将阵容搭配与套装共鸣养成，需要一定的逻辑统筹与阅读理解能力，因此建议 12 周岁及以上用户使用。',
        },
        {
          h: '三、无内购消费与社交安全保护',
          p: '1. 零充值风险：游戏内无任何付费充值功能或付费抽卡入口，彻底杜绝未成年人非理性充值消费风险。\n2. 轻量化安全社交：游戏内仅设演武校场异步切磋、风云榜单展示及联盟协作，无自由私聊与实时语音功能，且自定义联盟文本均经过后台人工审核过滤。',
        },
        {
          h: '四、健康作息与监护人指引',
          p: '请广大玩家合理控制连续游玩时长，注意用眼卫生，保持良好生活作息；未成年人请在家长或监护人的指导与监督下适度体验游戏。',
        },
      ],
    },
  };

  let agreed = false;
  let gateOpen = false;
  let declinedIdle = false;
  let docModalOpen = false;
  let revokeConfirmOpen = false;
  let currentTab = 'privacy';
  let scrollY = 0;
  let maxScrollY = 0;

  let onAgreedCallback = null;
  let wxRequest = null;
  let authorizationError = '';
  let termsChecked = false;

  function markDirty() {
    if (App.Main && typeof App.Main.markDirty === 'function') App.Main.markDirty(350);
  }

  function init(onAgreeCb) {
    onAgreedCallback = onAgreeCb || null;
    // 微信可能直接返回授权成功。每次启动都先等玩家点击登录，再向微信请求授权。
    if (App.Platform.isWechat) {
      agreed = false;
      termsChecked = false;
      wxRequest = null;
      authorizationError = '';
      declinedIdle = false;
      markDirty();
      return;
    }
    openGate();
  }

  function enterGame() {
    if (agreed) return;
    agreed = true;
    gateOpen = false;
    declinedIdle = false;
    markDirty();
    if (onAgreedCallback) onAgreedCallback();
  }

  function openGate() {
    if (agreed || gateOpen || docModalOpen || revokeConfirmOpen || wxRequest) return;
    declinedIdle = false;
    authorizationError = '';
    if (!App.Platform.isWechat) {
      if (App.Platform.loadStorage(KEY_PRIVACY_AGREED)) enterGame();
      else {
        gateOpen = true;
        markDirty();
      }
      return;
    }
    if (!termsChecked) {
      authorizationError = '请先阅读并勾选下方协议';
      markDirty();
      return;
    }
    if (typeof wx === 'undefined' || typeof wx.requirePrivacyAuthorize !== 'function' ||
        typeof wx.openPrivacyContract !== 'function') {
      authorizationError = '当前微信版本不支持隐私授权，请更新微信后重试';
      declinedIdle = true;
      markDirty();
      return;
    }

    // 微信《小游戏隐私合规开发指南》2.2.2。原生组件负责展示与上报，已授权时直接成功。
    const request = {
      success() {
        if (wxRequest !== request) return;
        wxRequest = null;
        enterGame();
      },
      fail() {
        if (wxRequest !== request) return;
        wxRequest = null;
        termsChecked = false;
        declinedIdle = true;
        authorizationError = '微信隐私授权未完成，未登录游戏。可稍后重试或退出。';
        markDirty();
      },
    };
    wxRequest = request;
    try {
      wx.requirePrivacyAuthorize(request);
    } catch (e) {
      request.fail();
    }
    markDirty();
  }

  function handleWebChoice(accept) {
    if (App.Platform.isWechat || !gateOpen || docModalOpen) return;
    gateOpen = false;
    if (accept) {
      App.Platform.saveStorage(KEY_PRIVACY_AGREED, { v: 1, at: Date.now() });
      enterGame();
    } else {
      declinedIdle = true;
      markDirty();
    }
  }

  function confirmRevoke() {
    if (!agreed || gateOpen) return;
    revokeConfirmOpen = true;
    markDirty();
  }

  function revokeConsentAndReset() {
    if (!revokeConfirmOpen) return;
    agreed = false;
    termsChecked = false;
    authorizationError = '';
    revokeConfirmOpen = false;
    docModalOpen = false;
    gateOpen = false;
    declinedIdle = true;
    App.Platform.clearStorage(KEY_PRIVACY_AGREED);
    App.Platform.clearStorage('sixiang_pending_inviter');
    App.API.revokeLocalConsent();
    if (App.UI && App.UI.closeExchangeModal) App.UI.closeExchangeModal();
    if (App.Scenes && App.Scenes.settings && App.Scenes.settings.closeBattleModal) {
      App.Scenes.settings.closeBattleModal();
    }
    if (App.Main && App.Main.goScene) {
      App.Main.goScene('loading');
    }
    if (App.UI && App.UI.showToast) {
      App.UI.showToast('已撤回本地授权并退出登录', '#fde68a');
    }
    markDirty();
  }

  function openDoc(tab) {
    if (tab === 'privacy' && App.Platform.isWechat) {
      App.Platform.openWechatPrivacyContract(() => {
        App.UI.showToast('微信隐私保护指引暂时无法打开，请稍后重试', '#fde68a');
      });
      return;
    }
    currentTab = DOCS[tab] ? tab : 'privacy';
    scrollY = 0;
    docModalOpen = true;
    markDirty();
  }

  function closeDoc() {
    docModalOpen = false;
    revokeConfirmOpen = false;
    markDirty();
  }

  function isOpen() {
    return !!(gateOpen || docModalOpen || revokeConfirmOpen);
  }

  function onDrag(_dx, dy) {
    if (!docModalOpen) return;
    scrollY = Math.max(0, Math.min(maxScrollY, scrollY - dy));
    markDirty();
  }

  /**
   * 绘制严格符合中国音数协（CADPA）国家标准图样的【12+ 适龄提示】标识
   * 标准结构：白底圆角外框 -> 上方标准蓝块（上大白字 12+，下小白字 CADPA）-> 下方白底黑字“适龄提示”
   */
  const CADPA_LEVEL = '12+'; // 若微信后台适龄提示改为 16+ 或 8+，仅需改此常量（'8+' | '12+' | '16+'）
  function drawAgeBadge(ctx, x, y, opts) {
    const o = opts || {};
    const w = o.w || 48;
    const h = o.h || 60;
    const pad = 2.5;
    const innerW = w - pad * 2;
    const colorBoxH = Math.round((h - pad * 2) * 0.74);
    const badgeColor = CADPA_LEVEL === '8+' ? '#4ea638' : (CADPA_LEVEL === '16+' ? '#eaa01c' : '#1e78d6');

    ctx.save();
    // 柔和底影
    App.UI.roundRect(ctx, x + 1, y + 1.5, w, h, 5);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.fill();

    // 标准纯白底板与细灰外框
    App.UI.roundRect(ctx, x, y, w, h, 5);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#d1d5db';
    ctx.lineWidth = 1;
    ctx.stroke();

    // 上半部标准彩色圆角方框
    App.UI.roundRect(ctx, x + pad, y + pad, innerW, colorBoxH, 3.5);
    ctx.fillStyle = badgeColor;
    ctx.fill();

    // 彩框内：上方大号白字“12+”，下方小白字“CADPA”（与微信官方预览100%一致）
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold ${Math.round(h * 0.31)}px "PingFang SC", "Helvetica Neue", Arial, sans-serif`;
    ctx.fillText(CADPA_LEVEL, x + w / 2, y + pad + colorBoxH * 0.43);

    ctx.font = `bold ${Math.max(7, Math.round(h * 0.125))}px "Helvetica Neue", Arial, sans-serif`;
    ctx.fillText('CADPA', x + w / 2, y + pad + colorBoxH * 0.80);

    // 下半部白底黑字：“适龄提示”
    ctx.fillStyle = '#111827';
    ctx.font = `bold ${Math.max(8.5, Math.round(w * 0.19))}px "PingFang SC", "Microsoft YaHei", sans-serif`;
    ctx.fillText('适龄提示', x + w / 2, y + pad + colorBoxH + (h - pad * 2 - colorBoxH) * 0.54, innerW);
    ctx.restore();

    App.UI.addHit(x - 4, y - 4, w + 8, h + 8, () => openDoc('age'));
  }

  /**
   * 绘制标准《健康游戏忠告》（独立标题行 + 两行完整 48 字）与底部协议链接栏
   */
  function drawHealthAdvice(ctx, cx, topY, opts) {
    const o = opts || {};
    const textCol = o.color || '#d6c5ab';
    const linkCol = o.linkColor || '#fcd34d';
    const showLinks = o.showLinks !== false;

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (o.bgBox !== false) {
      const bw = o.boxW || 560;
      const bh = showLinks ? 76 : 56;
      App.UI.roundRect(ctx, cx - bw / 2, topY - 16, bw, bh, 8);
      ctx.fillStyle = 'rgba(18, 9, 4, 0.68)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(212, 163, 75, 0.25)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    ctx.fillStyle = '#e7d5b8';
    ctx.font = 'bold 11.5px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText('《健康游戏忠告》', cx, topY - 4);

    ctx.fillStyle = textCol;
    ctx.font = `${o.fontSize || 11}px "PingFang SC", "Microsoft YaHei", sans-serif`;
    ctx.fillText(HEALTH_ADVICE_LINES[0], cx, topY + 13);
    ctx.fillText(HEALTH_ADVICE_LINES[1], cx, topY + 28);

    if (showLinks) {
      const ly = topY + 46;
      ctx.font = 'bold 11px "PingFang SC", sans-serif';
      ctx.fillStyle = linkCol;
      ctx.fillText('《用户服务协议》     ｜     《隐私保护指引》', cx, ly);

      App.UI.addHit(cx - 140, ly - 10, 124, 20, () => openDoc('terms'));
      App.UI.addHit(cx + 16, ly - 10, 124, 20, () => openDoc('privacy'));
    }
    ctx.restore();
  }

  // 勾选、查阅与登录分属不同的点击区域。只在登录按钮回调里请求微信原生授权。
  function drawWechatLogin(ctx, time) {
    if (!App.Platform.isWechat || agreed || wxRequest) return;
    const cx = App.Platform.LOGICAL_W / 2;
    const t = time || 0;

    // 1. 精致醒目的翡翠鎏金「微信登录」主按钮（紧凑按钮体 + 清晰大字）
    const bw = 240;
    const bh = 54;
    const bx = Math.round(cx - bw / 2);
    const by = 368;
    const r = 13;
    const pulse = 0.5 + 0.5 * Math.sin(t * 2.8);

    ctx.save();
    // 呼吸氛围背光
    const halo = ctx.createRadialGradient(cx, by + bh / 2, 18, cx, by + bh / 2, 152);
    halo.addColorStop(0, `rgba(34, 197, 94, ${0.22 + pulse * 0.12})`);
    halo.addColorStop(0.55, `rgba(245, 198, 108, ${0.10 + pulse * 0.06})`);
    halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, by + bh / 2, 152, 0, Math.PI * 2);
    ctx.fill();

    // 按钮零模糊双层投影 + 翡翠厚涂渐变底板（规避移动端 Canvas shadowBlur 逐帧高斯模糊耗 CPU）
    App.UI.roundRect(ctx, bx - 1, by + 5, bw + 2, bh, r + 1);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.fill();
    const btnG = ctx.createLinearGradient(bx, by, bx, by + bh);
    btnG.addColorStop(0, '#22b573');
    btnG.addColorStop(0.48, '#118a57');
    btnG.addColorStop(1, '#07573b');
    App.UI.roundRect(ctx, bx, by, bw, bh, r);
    ctx.fillStyle = btnG;
    ctx.fill();

    // 上半部琉璃高光光泽
    App.UI.roundRect(ctx, bx + 2.5, by + 2, bw - 5, bh * 0.44, r - 2);
    const glossG = ctx.createLinearGradient(bx, by + 2, bx, by + bh * 0.46);
    glossG.addColorStop(0, 'rgba(255, 255, 255, 0.26)');
    glossG.addColorStop(1, 'rgba(255, 255, 255, 0.02)');
    ctx.fillStyle = glossG;
    ctx.fill();

    // 底部暗玉立体收边
    App.UI.roundRect(ctx, bx + 2.5, by + bh - 8.5, bw - 5, 7, 3.5);
    ctx.fillStyle = 'rgba(3, 30, 20, 0.34)';
    ctx.fill();

    // 外鎏金边框 + 内细金线
    const borderG = ctx.createLinearGradient(bx, by, bx, by + bh);
    borderG.addColorStop(0, '#fef08a');
    borderG.addColorStop(0.5, '#f5c451');
    borderG.addColorStop(1, '#b4741f');
    App.UI.roundRect(ctx, bx, by, bw, bh, r);
    ctx.strokeStyle = borderG;
    ctx.lineWidth = 2;
    ctx.stroke();

    App.UI.roundRect(ctx, bx + 3.5, by + 3.5, bw - 7, bh - 7, r - 2.5);
    ctx.strokeStyle = 'rgba(254, 249, 195, 0.28)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // 左右鎏金菱形铆钉装饰
    const drawDiamond = (dx, dy, s) => {
      ctx.beginPath();
      ctx.moveTo(dx, dy - s);
      ctx.lineTo(dx + s, dy);
      ctx.lineTo(dx, dy + s);
      ctx.lineTo(dx - s, dy);
      ctx.closePath();
      ctx.fillStyle = '#fde68a';
      ctx.fill();
    };
    drawDiamond(bx + 14, by + bh / 2, 3.4);
    drawDiamond(bx + bw - 14, by + bh / 2, 3.4);

    // 微信双气泡矢量图标
    const iconX = cx - 56;
    const iconY = by + bh / 2;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(iconX - 3.6, iconY - 2.8, 9.6, 7.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(iconX - 9, iconY + 2.8);
    ctx.lineTo(iconX - 11.8, iconY + 7.2);
    ctx.lineTo(iconX - 4.4, iconY + 4.4);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#d1fae5';
    ctx.beginPath();
    ctx.ellipse(iconX + 5.4, iconY + 3.6, 7.6, 6.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(iconX + 9, iconY + 8);
    ctx.lineTo(iconX + 11.8, iconY + 11.6);
    ctx.lineTo(iconX + 5.4, iconY + 9);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#0e7449';
    ctx.beginPath();
    ctx.arc(iconX - 6.8, iconY - 3.6, 1.3, 0, Math.PI * 2);
    ctx.arc(iconX - 0.5, iconY - 3.6, 1.3, 0, Math.PI * 2);
    ctx.arc(iconX + 3.2, iconY + 2.9, 1.15, 0, Math.PI * 2);
    ctx.arc(iconX + 7.8, iconY + 2.9, 1.15, 0, Math.PI * 2);
    ctx.fill();

    // 按钮主文案（落在按钮命中区域中央，零高斯模糊清晰阴影）
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 21px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillStyle = 'rgba(2, 34, 22, 0.65)';
    ctx.fillText('微信登录', cx + 16, by + bh / 2 + 2);
    ctx.fillStyle = '#fffef5';
    ctx.fillText('微信登录', cx + 16, by + bh / 2 + 0.5);
    ctx.restore();

    App.UI.addHit(bx, by, bw, bh, openGate);

    // 2. 协议勾选与查阅胶囊条（动态测量文字宽度紧凑排版，放大字号，消除多余空白）
    const rowY = by + bh + 40;
    const cbSize = 26;
    const cbGap = 10;
    const segGap = 2;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.font = '21px "PingFang SC", sans-serif';
    const wAgree = ctx.measureText('我已阅读并同意').width;
    const wAnd = ctx.measureText('和').width;
    ctx.font = 'bold 21px "PingFang SC", sans-serif';
    const wTerms = ctx.measureText('《用户服务协议》').width;
    const wPrivacy = ctx.measureText('《隐私保护指引》').width;

    const totalW = cbSize + cbGap + wAgree + segGap + wTerms + segGap + wAnd + segGap + wPrivacy;
    const pillPadX = 22;
    const pillW = Math.round(totalW + pillPadX * 2);
    const pillH = 48;
    const startX = cx - totalW / 2;

    App.UI.roundRect(ctx, cx - pillW / 2, rowY - pillH / 2, pillW, pillH, pillH / 2);
    ctx.fillStyle = 'rgba(15, 8, 4, 0.68)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(218, 170, 82, 0.36)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // 勾选框
    App.UI.roundRect(ctx, startX, rowY - cbSize / 2, cbSize, cbSize, 6);
    ctx.fillStyle = termsChecked ? '#148356' : 'rgba(32, 17, 9, 0.88)';
    ctx.fill();
    ctx.strokeStyle = termsChecked ? '#86efac' : '#f5d487';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    if (termsChecked) {
      ctx.beginPath();
      ctx.moveTo(startX + 6, rowY);
      ctx.lineTo(startX + 11.5, rowY + 6);
      ctx.lineTo(startX + 20, rowY - 6);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.8;
      ctx.stroke();
    }

    const agreeStartX = startX + cbSize + cbGap;
    const termsStartX = agreeStartX + wAgree + segGap;
    const andStartX = termsStartX + wTerms + segGap;
    const privacyStartX = andStartX + wAnd + segGap;

    ctx.font = '21px "PingFang SC", sans-serif';
    ctx.fillStyle = '#f9edd4';
    ctx.fillText('我已阅读并同意', agreeStartX + wAgree / 2, rowY + 0.5);
    ctx.fillText('和', andStartX + wAnd / 2, rowY + 0.5);

    ctx.font = 'bold 21px "PingFang SC", sans-serif';
    ctx.fillStyle = '#fde68a';
    ctx.fillText('《用户服务协议》', termsStartX + wTerms / 2, rowY + 0.5);
    ctx.fillText('《隐私保护指引》', privacyStartX + wPrivacy / 2, rowY + 0.5);
    ctx.restore();

    App.UI.addHit(startX - 12, rowY - 26, cbSize + cbGap + wAgree + 14, 52, () => {
      if (wxRequest || agreed || docModalOpen) return;
      termsChecked = !termsChecked;
      authorizationError = '';
      markDirty();
    });
    App.UI.addHit(termsStartX, rowY - 26, wTerms, 52, () => openDoc('terms'));
    App.UI.addHit(privacyStartX, rowY - 26, wPrivacy + 12, 52, () => openDoc('privacy'));
  }

  // 仅浏览器预览使用本地协议弹窗。
  function drawWebGateModal(ctx) {
    const W = App.Platform.LOGICAL_W;
    const H = App.Platform.LOGICAL_H;

    App.UI.addHit(0, 0, W, H, () => {}, { silent: true });
    ctx.save();
    ctx.fillStyle = 'rgba(8, 4, 2, 0.78)';
    App.Platform.fillScreen(ctx);
    ctx.restore();

    const pw = 680, ph = 434;
    const px = Math.round((W - pw) / 2), py = Math.round((H - ph) / 2);

    ctx.save();
    // 弹窗外柔光投影
    ctx.shadowColor = 'rgba(0, 0, 0, 0.52)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 8;
    const bgG = ctx.createLinearGradient(px, py, px, py + ph);
    bgG.addColorStop(0, '#fbf3df');
    bgG.addColorStop(0.55, '#f2e0ba');
    bgG.addColorStop(1, '#e7cca0');
    App.UI.roundRect(ctx, px, py, pw, ph, 14);
    ctx.fillStyle = bgG;
    ctx.fill();
    ctx.restore();

    // 外鎏金边 + 内细金线 + 四角古风角饰
    ctx.save();
    App.UI.roundRect(ctx, px, py, pw, ph, 14);
    ctx.strokeStyle = '#b98432';
    ctx.lineWidth = 2;
    ctx.stroke();

    App.UI.roundRect(ctx, px + 5, py + 5, pw - 10, ph - 10, 10);
    ctx.strokeStyle = 'rgba(180, 122, 42, 0.34)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // 四角古风回纹 L 角饰
    ctx.strokeStyle = 'rgba(180, 122, 42, 0.65)';
    ctx.lineWidth = 1.6;
    const cOff = 10, cLen = 10;
    const corners = [
      [px + cOff, py + cOff, 1, 1],
      [px + pw - cOff, py + cOff, -1, 1],
      [px + cOff, py + ph - cOff, 1, -1],
      [px + pw - cOff, py + ph - cOff, -1, -1],
    ];
    corners.forEach(([cx, cy, dx, dy]) => {
      ctx.beginPath();
      ctx.moveTo(cx, cy + dy * cLen);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx + dx * cLen, cy);
      ctx.stroke();
    });

    // 顶部暗檀鎏金标题横幅
    const hx = px + 14, hy = py + 12, hw = pw - 28, hh = 36;
    const hdrG = ctx.createLinearGradient(hx, hy, hx, hy + hh);
    hdrG.addColorStop(0, '#4d2511');
    hdrG.addColorStop(0.55, '#331709');
    hdrG.addColorStop(1, '#230f05');
    App.UI.roundRect(ctx, hx, hy, hw, hh, 9);
    ctx.fillStyle = hdrG;
    ctx.fill();
    ctx.strokeStyle = '#d4a046';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // 标题栏顶部微光
    App.UI.roundRect(ctx, hx + 2, hy + 1.5, hw - 4, 14, 7);
    const sheen = ctx.createLinearGradient(hx, hy, hx, hy + 15);
    sheen.addColorStop(0, 'rgba(254, 240, 138, 0.14)');
    sheen.addColorStop(1, 'rgba(254, 240, 138, 0)');
    ctx.fillStyle = sheen;
    ctx.fill();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 18px "PingFang SC", "STKaiti", serif';
    ctx.fillText('用户服务协议与隐私保护指引', px + pw / 2, hy + hh / 2 + 0.5);
    // 两侧菱形金饰
    ctx.fillStyle = '#d8a448';
    ctx.font = '10px sans-serif';
    ctx.fillText('◆', px + pw / 2 - 166, hy + hh / 2 + 0.5);
    ctx.fillText('◆', px + pw / 2 + 166, hy + hh / 2 + 0.5);

    // 内容宣纸内卡片
    const bx = px + 18, by = py + 56, bw = pw - 36, bh = 230;
    const cardG = ctx.createLinearGradient(bx, by, bx, by + bh);
    cardG.addColorStop(0, '#fffdf7');
    cardG.addColorStop(1, '#faf1dc');
    App.UI.roundRect(ctx, bx, by, bw, bh, 9);
    ctx.fillStyle = cardG;
    ctx.fill();
    ctx.strokeStyle = 'rgba(196, 152, 86, 0.62)';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#451a03';
    ctx.font = 'bold 16px "PingFang SC", sans-serif';
    ctx.fillText('欢迎来到《群英志》。请先阅读下方协议和指引，了解我们如何使用您的信息。', bx + 14, by + 20, bw - 28);

    // 渐变细金分割线
    const divG = ctx.createLinearGradient(bx + 14, 0, bx + bw - 14, 0);
    divG.addColorStop(0, 'rgba(196, 146, 68, 0.45)');
    divG.addColorStop(0.7, 'rgba(196, 146, 68, 0.20)');
    divG.addColorStop(1, 'rgba(196, 146, 68, 0)');
    ctx.fillStyle = divG;
    ctx.fillRect(bx + 14, by + 35, bw - 28, 1);

    // 3 条结构化条款（左侧圆章序号 + 正文）
    const bullets = [
      '同意后，您可以使用游戏账号登录。我们会在服务器保存并同步您的角色和游戏进度。',
      '您设置的主公名号、联盟信息和战绩可展示给其他玩家。您主动提交的反馈用于排查问题和改进游戏。',
      '仅在您点击复制时，我们才会将主公 ID 或邀请码写入剪贴板，方便添加好友或邀请他人。我们不会读取剪贴板内容。',
    ];
    let curY = by + 54;
    bullets.forEach((line, idx) => {
      // 序号古风圆章
      const sx = bx + 24, sy = curY + 2;
      const sealG = ctx.createLinearGradient(sx, sy - 9, sx, sy + 9);
      sealG.addColorStop(0, '#c26a1b');
      sealG.addColorStop(1, '#853810');
      ctx.beginPath();
      ctx.arc(sx, sy, 9.5, 0, Math.PI * 2);
      ctx.fillStyle = sealG;
      ctx.fill();
      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#fffbeb';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(idx + 1), sx, sy + 0.5);

      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.font = '16px "PingFang SC", sans-serif';
      ctx.fillStyle = '#5c3a21';
      curY = App.UI.drawWrappedText(ctx, line, bx + 41, curY + 7, bw - 54, 22, 'left') + 6;
    });

    // 协议全文轻量淡金胶囊链接（不与底部主按钮抢视觉）
    const linkY = py + 296;
    const tabW = 270, tabH = 38, tabGap = 16;
    const startX = px + Math.round((pw - (tabW * 2 + tabGap)) / 2);
    const drawLinkPill = (lx, label, docKey) => {
      App.UI.roundRect(ctx, lx, linkY, tabW, tabH, 15);
      ctx.fillStyle = 'rgba(180, 120, 42, 0.11)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(168, 108, 36, 0.55)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#174b73';
      ctx.font = 'bold 15px "PingFang SC", sans-serif';
      ctx.fillText(`${label} ›`, lx + tabW / 2, linkY + tabH / 2 + 0.5, tabW - 14);
      App.UI.addHit(lx, linkY - 2, tabW, tabH + 4, () => openDoc(docKey));
    };
    drawLinkPill(startX, '《用户服务协议》', 'terms');
    drawLinkPill(startX + tabW + tabGap, '《隐私保护指引》', 'privacy');

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#633b1d';
    ctx.font = '14px "PingFang SC", sans-serif';
    ctx.fillText('点击“同意”即表示您已阅读并同意上述协议和指引。', px + pw / 2, py + 353, pw - 36);

    // 底部双按钮：左柔和宣纸次按钮，右朱砂鎏金主按钮
    const btnY = py + 374;
    const declineW = 182, agreeW = 182, btnH = 46, btnGap = 22;
    const btnStartX = px + Math.round((pw - (declineW + btnGap + agreeW)) / 2);

    // 拒绝
    const decG = ctx.createLinearGradient(btnStartX, btnY, btnStartX, btnY + btnH);
    decG.addColorStop(0, '#efe1c6');
    decG.addColorStop(1, '#dbc49d');
    App.UI.roundRect(ctx, btnStartX, btnY, declineW, btnH, 9);
    ctx.fillStyle = decG;
    ctx.fill();
    ctx.strokeStyle = '#a88454';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#5c3b1e';
    ctx.font = 'bold 17px "PingFang SC", sans-serif';
    ctx.fillText('拒绝', btnStartX + declineW / 2, btnY + btnH / 2 + 0.5);
    App.UI.addHit(btnStartX, btnY, declineW, btnH, () => handleWebChoice(false));

    // 同意
    const agreeX = btnStartX + declineW + btnGap;
    ctx.save();
    ctx.shadowColor = 'rgba(124, 45, 18, 0.35)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 2;
    const agG = ctx.createLinearGradient(agreeX, btnY, agreeX, btnY + btnH);
    agG.addColorStop(0, '#cf5b17');
    agG.addColorStop(1, '#922c0c');
    App.UI.roundRect(ctx, agreeX, btnY, agreeW, btnH, 9);
    ctx.fillStyle = agG;
    ctx.fill();
    ctx.restore();

    // 主按钮顶部高光
    App.UI.roundRect(ctx, agreeX + 2, btnY + 1.5, agreeW - 4, 14, 7);
    const agShine = ctx.createLinearGradient(agreeX, btnY, agreeX, btnY + 15);
    agShine.addColorStop(0, 'rgba(254, 243, 199, 0.24)');
    agShine.addColorStop(1, 'rgba(254, 243, 199, 0)');
    ctx.fillStyle = agShine;
    ctx.fill();

    App.UI.roundRect(ctx, agreeX, btnY, agreeW, btnH, 9);
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = '#fffbeb';
    ctx.font = 'bold 17px "PingFang SC", sans-serif';
    ctx.fillText('同意', agreeX + agreeW / 2, btnY + btnH / 2 + 0.5);
    App.UI.addHit(agreeX, btnY, agreeW, btnH, () => handleWebChoice(true));

    ctx.restore();
  }

  // ==================== 2. 三合一可滚动《协议与适龄说明》全文阅读器 ====================
  function drawDocReaderModal(ctx) {
    const W = App.Platform.LOGICAL_W;
    const H = App.Platform.LOGICAL_H;
    const doc = DOCS[currentTab] || DOCS.privacy;

    App.UI.addHit(0, 0, W, H, () => {}, { silent: true });
    ctx.save();
    ctx.fillStyle = 'rgba(8, 4, 2, 0.80)';
    App.Platform.fillScreen(ctx);
    ctx.restore();

    const pw = 740, ph = 468;
    const px = Math.round((W - pw) / 2), py = Math.round((H - ph) / 2);

    App.UI.drawPanel(ctx, px, py, pw, ph, { r: 16, bg: '#f4e6c4', border: '#b45309', lineWidth: 2.5 });
    App.UI.drawWoodHeader(ctx, px + 12, py + 10, pw - 24, 44);

    // 顶部双栏切换标签
    const tabs = ['privacy', 'terms'];
    tabs.forEach((tk, idx) => {
      const isCur = tk === currentTab;
      const tw = 148;
      const tx = px + 22 + idx * (tw + 8);
      App.UI.drawButton(ctx, tx, py + 15, tw, 34, DOCS[tk].tabLabel, {
        r: 8,
        grad: isCur ? ['#d97706', '#92400e'] : undefined,
        bg: isCur ? undefined : '#4a2511',
        border: isCur ? '#fef08a' : '#a16207',
        fontSize: 12.5,
      }, () => {
        if (currentTab !== tk) openDoc(tk);
      });
    });

    App.UI.drawButton(ctx, px + pw - 98, py + 15, 78, 34, '关 闭', {
      r: 8, bg: '#5c2c16', border: '#fde047', fontSize: 12.5,
    }, closeDoc);

    // 正文可滚动视口区
    const vx = px + 18, vy = py + 62, vw = pw - 36, vh = ph - 122;
    App.UI.drawPanel(ctx, vx, vy, vw, vh, { r: 10, bg: '#fff8e7', border: '#c9a66b', lineWidth: 1.2 });

    // 预计算排版总高度
    const textW = vw - 44;
    ctx.save();
    let totalH = 54; // 标题与生效日期高度
    doc.sections.forEach((sec) => {
      totalH += 24;
      ctx.font = '12.5px "PingFang SC", sans-serif';
      const paras = String(sec.p || '').split('\n');
      paras.forEach((para) => {
        const lines = App.UI.wrapLinesCached(ctx, para, textW);
        totalH += lines.length * 19.5 + 6;
      });
      totalH += 8;
    });
    maxScrollY = Math.max(0, totalH - (vh - 20));
    if (scrollY > maxScrollY) scrollY = maxScrollY;

    // 裁剪并渲染正文
    App.UI.roundRect(ctx, vx + 2, vy + 2, vw - 4, vh - 4, 8);
    ctx.clip();

    let drawY = vy + 24 - scrollY;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#451a03';
    ctx.font = 'bold 16.5px "PingFang SC", serif';
    ctx.fillText(doc.title, vx + vw / 2, drawY);
    drawY += 22;

    ctx.fillStyle = '#92400e';
    ctx.font = '11px "PingFang SC", sans-serif';
    ctx.fillText(doc.updatedAt + '  ·  支持手指上下滑动或点击右下按钮翻阅', vx + vw / 2, drawY);
    drawY += 24;

    ctx.textAlign = 'left';
    doc.sections.forEach((sec) => {
      ctx.fillStyle = '#7c2d12';
      ctx.font = 'bold 13.5px "PingFang SC", sans-serif';
      ctx.fillText(sec.h, vx + 18, drawY);
      drawY += 22;

      ctx.fillStyle = '#451a03';
      ctx.font = '12.5px "PingFang SC", sans-serif';
      const paras = String(sec.p || '').split('\n');
      paras.forEach((para) => {
        const lines = App.UI.wrapLinesCached(ctx, para, textW);
        for (let i = 0; i < lines.length; i++) {
          ctx.fillText(lines[i], vx + 18, drawY);
          drawY += 19.5;
        }
        drawY += 5;
      });
      drawY += 8;
    });

    // 右侧古典滚动进度条
    if (maxScrollY > 0) {
      const trackX = vx + vw - 12, trackY = vy + 10, trackH = vh - 20;
      App.UI.roundRect(ctx, trackX, trackY, 5, trackH, 2.5);
      ctx.fillStyle = 'rgba(180, 130, 56, 0.25)';
      ctx.fill();
      const thumbH = Math.max(28, (vh / totalH) * trackH);
      const thumbY = trackY + (scrollY / maxScrollY) * (trackH - thumbH);
      App.UI.roundRect(ctx, trackX, thumbY, 5, thumbH, 2.5);
      ctx.fillStyle = '#b45309';
      ctx.fill();
    }
    ctx.restore();

    // 底部功能操作栏
    const footY = py + ph - 48;
    if (currentTab === 'privacy' && agreed && !gateOpen) {
      App.UI.drawButton(ctx, vx, footY, 174, 36, '撤回本地授权', {
        r: 8, bg: '#7f1d1d', border: '#fca5a5', fontSize: 11.5,
      }, confirmRevoke);
    }

    // 翻页辅助按钮 + 确定返回
    App.UI.drawButton(ctx, px + pw - 294, footY, 76, 36, '▲ 上翻', {
      r: 8, bg: '#6b381b', border: '#d4a34b', fontSize: 12, disabled: scrollY <= 2,
    }, () => { scrollY = Math.max(0, scrollY - 160); markDirty(); });

    App.UI.drawButton(ctx, px + pw - 210, footY, 76, 36, '▼ 下翻', {
      r: 8, bg: '#6b381b', border: '#d4a34b', fontSize: 12, disabled: scrollY >= maxScrollY - 2,
    }, () => { scrollY = Math.min(maxScrollY, scrollY + 160); markDirty(); });

    App.UI.drawButton(ctx, px + pw - 124, footY, 106, 36, gateOpen ? '返回授权' : '我已知悉', {
      r: 8, grad: ['#d97706', '#92400e'], border: '#fef08a', fontSize: 13,
    }, closeDoc);
  }

  // ==================== 3. 撤回隐私授权二次确认弹窗 ====================
  function drawRevokeConfirmModal(ctx) {
    const W = App.Platform.LOGICAL_W;
    const H = App.Platform.LOGICAL_H;
    App.UI.addHit(0, 0, W, H, () => {}, { silent: true });

    ctx.save();
    ctx.fillStyle = 'rgba(8, 4, 2, 0.72)';
    App.Platform.fillScreen(ctx);

    const pw = 440, ph = 216;
    const px = Math.round((W - pw) / 2), py = Math.round((H - ph) / 2);
    App.UI.drawPanel(ctx, px, py, pw, ph, { r: 14, bg: '#f4e6c4', border: '#b91c1c', lineWidth: 2.4 });
    App.UI.drawWoodHeader(ctx, px + 10, py + 10, pw - 20, 40);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 16px "PingFang SC", serif';
    ctx.fillText('确认撤回本地隐私授权？', px + pw / 2, py + 30);

    ctx.fillStyle = '#451a03';
    ctx.font = '12.5px "PingFang SC", sans-serif';
    App.UI.drawWrappedText(
      ctx,
      '撤回后将退出登录，清除本机的协议确认记录和客户端标识，停止同步。云端存档会保留。' +
        (App.Platform.isWechat ? '此操作不会更改微信端的授权记录，微信权限可在小游戏设置中管理。' : ''),
      px + 24,
      py + 74,
      pw - 48,
      20,
      'left'
    );
    ctx.restore();

    App.UI.drawButton(ctx, px + 56, py + ph - 54, 140, 38, '取 消', {
      r: 8, bg: '#6b635b', border: '#d6d3d1', fontSize: 13,
    }, () => { revokeConfirmOpen = false; markDirty(); });

    App.UI.drawButton(ctx, px + pw - 56 - 168, py + ph - 54, 168, 38, '确认撤回并退出', {
      r: 8, grad: ['#b91c1c', '#7f1d1d'], border: '#fef08a', fontSize: 13,
    }, revokeConsentAndReset);
  }

  function renderOverlay(ctx) {
    if (revokeConfirmOpen) {
      drawRevokeConfirmModal(ctx);
    } else if (docModalOpen) {
      drawDocReaderModal(ctx);
    } else if (!App.Platform.isWechat && gateOpen) {
      drawWebGateModal(ctx);
    }
  }

  App.Compliance = {
    HEALTH_ADVICE_LINES,
    init,
    hasAgreed: () => agreed,
    isChecking: () => !!wxRequest,
    getAuthorizationError: () => authorizationError,
    isDeclinedIdle: () => declinedIdle && !agreed,
    isOpen,
    openGate,
    drawWechatLogin,
    openDoc,
    confirmRevoke,
    closeDoc,
    onDrag,
    drawAgeBadge,
    drawHealthAdvice,
    renderOverlay,
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
