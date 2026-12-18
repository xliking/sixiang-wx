(function (root) {
  const App = root.SiXiang;
  const tau = 2 * Math.PI;

  function drawRunicCircle(c, radius, time, color, power) {
    c.save();
    c.scale(1, 0.25);

    // 外层暗红底影
    const g = c.createRadialGradient(0, 0, radius * 0.2, 0, 0, radius * 1.25);
    g.addColorStop(0, 'rgba(18, 6, 22, 0.78)');
    g.addColorStop(0.7, 'rgba(68, 12, 24, 0.35)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    c.fillStyle = g;
    c.beginPath();
    c.arc(0, 0, radius * 1.25, 0, tau);
    c.fill();

    // 旋转外符阵环
    c.save();
    c.rotate(time * (0.45 + power * 0.8));
    c.strokeStyle = color;
    c.lineWidth = 2.6 + power * 1.5;
    c.globalAlpha = 0.65 + power * 0.3;
    c.beginPath();
    c.arc(0, 0, radius, 0, tau);
    c.stroke();

    c.setLineDash([12, 8]);
    c.lineWidth = 1.6;
    c.beginPath();
    c.arc(0, 0, radius * 0.82, 0, tau);
    c.stroke();
    c.setLineDash([]);

    // 8 枚古老符文角标
    c.fillStyle = '#fde68a';
    for (let i = 0; i < 8; i++) {
      const a = (i * tau) / 8;
      const rx = Math.cos(a) * radius * 0.91;
      const ry = Math.sin(a) * radius * 0.91;
      c.beginPath();
      c.arc(rx, ry, 3.2 + power * 1.5, 0, tau);
      c.fill();
    }
    c.restore();

    // 反向旋转内环
    c.save();
    c.rotate(-time * 0.65);
    c.strokeStyle = '#f59e0b';
    c.lineWidth = 1.8;
    c.globalAlpha = 0.55 + power * 0.35;
    c.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i * tau) / 6;
      const px = Math.cos(a) * radius * 0.68;
      const py = Math.sin(a) * radius * 0.68;
      if (i === 0) c.moveTo(px, py);
      else c.lineTo(px, py);
    }
    c.closePath();
    c.stroke();
    c.restore();

    c.restore();
  }

  function drawAuraWheel(c, time, light, power, enraged) {
    c.save();
    c.translate(0, -172);
    const speed = 0.25 + power * 1.3 + (enraged ? 0.35 : 0);
    c.rotate(time * speed);
    const r = 118 + power * 16;

    // 冥轮流光背晕
    const halo = c.createRadialGradient(0, 0, 20, 0, 0, r * 1.25);
    halo.addColorStop(0, light + '55');
    halo.addColorStop(0.55, enraged ? 'rgba(220, 38, 38, 0.28)' : 'rgba(139, 92, 246, 0.22)');
    halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
    c.fillStyle = halo;
    c.beginPath();
    c.arc(0, 0, r * 1.25, 0, tau);
    c.fill();

    // 旋转冥轮光弧
    c.strokeStyle = light;
    c.lineWidth = 2.2 + power * 2.2;
    c.globalAlpha = 0.42 + power * 0.5;
    c.beginPath();
    c.arc(0, 0, r, 0, tau);
    c.stroke();

    c.strokeStyle = '#fde047';
    c.lineWidth = 1.3;
    c.setLineDash([16, 12]);
    c.beginPath();
    c.arc(0, 0, r * 0.88, 0, tau);
    c.stroke();
    c.setLineDash([]);
    c.restore();
  }

  function drawOrbitEmbers(c, time, light, power) {
    c.save();
    const count = 14;
    for (let i = 0; i < count; i++) {
      const seed = i * 1.6180339;
      const cycle = ((time * (0.35 + (i % 4) * 0.08) + seed) % 1);
      const ang = seed * 6.28 + time * (i % 2 ? 0.9 : -0.7);
      const rad = 72 + (i % 5) * 18 + Math.sin(time * 2 + i) * 8;
      const ex = Math.cos(ang) * rad;
      const ey = -30 - cycle * 260;
      const alpha = Math.sin(cycle * Math.PI) * (0.55 + power * 0.4);
      const sz = (1.8 + (i % 3) * 1.1) * (1 + power * 0.5);
      c.globalAlpha = alpha;
      c.fillStyle = i % 3 === 0 ? '#fef08a' : light;
      c.beginPath();
      c.arc(ex, ey, sz, 0, tau);
      c.fill();
    }
    c.restore();
  }

  function drawCastFlare(c, time, cast, power, light) {
    if (!cast || power <= 0.02) return;
    c.save();
    if (cast.key === 'EYE') {
      // 额瞳与胸瞳聚能血红神光
      const eyes = [{ x: -4, y: -232, r: 22 }, { x: -4, y: -176, r: 30 }];
      eyes.forEach((e) => {
        const g = c.createRadialGradient(e.x, e.y, 2, e.x, e.y, e.r * (0.9 + power * 1.1));
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.28, '#ff4d4f');
        g.addColorStop(0.65, 'rgba(220, 38, 38, 0.45)');
        g.addColorStop(1, 'rgba(0, 0, 0, 0)');
        c.fillStyle = g;
        c.beginPath();
        c.arc(e.x, e.y, e.r * (0.9 + power * 1.1), 0, tau);
        c.fill();
      });
    } else if (cast.key === 'ARMS') {
      // 六臂金紫电弧炸裂
      c.strokeStyle = light;
      c.lineWidth = 2.4 + power * 2;
      c.globalAlpha = 0.75 * power;
      for (let i = 0; i < 6; i++) {
        const ang = -2.4 + i * 0.95 + Math.sin(time * 14 + i) * 0.12;
        const r0 = 54;
        const r1 = 128 + power * 42;
        c.beginPath();
        c.moveTo(Math.cos(ang) * r0, -165 + Math.sin(ang) * r0);
        c.lineTo(Math.cos(ang + 0.14) * ((r0 + r1) * 0.5), -165 + Math.sin(ang - 0.12) * ((r0 + r1) * 0.5));
        c.lineTo(Math.cos(ang) * r1, -165 + Math.sin(ang) * r1);
        c.stroke();
      }
    } else if (cast.key === 'WHEEL') {
      // 冥轮紫金吞噬漩涡
      c.translate(0, -172);
      c.strokeStyle = '#d8b4fe';
      c.lineWidth = 3 * power;
      c.globalAlpha = 0.7 * power;
      for (let k = 0; k < 3; k++) {
        const r = (1 - ((time * 1.8 + k * 0.33) % 1)) * 155;
        c.beginPath();
        c.arc(0, 0, Math.max(8, r), 0, tau);
        c.stroke();
      }
    }
    c.restore();
  }

  function badge(c, x, y) {
    const img = App.Assets && App.Assets.get ? App.Assets.get('boss_shenguiyi') : null;
    c.save();
    c.translate(x, y);
    c.beginPath();
    c.arc(0, 0, 22, 0, tau);
    c.fillStyle = '#240f2e';
    c.fill();
    c.clip();
    if (img) {
      c.drawImage(img, 96, 42, 320, 320, -24, -24, 48, 48);
    } else {
      const g = c.createRadialGradient(0, 0, 2, 0, 0, 22);
      g.addColorStop(0, '#f43f5e');
      g.addColorStop(1, '#240f2e');
      c.fillStyle = g;
      c.fillRect(-22, -22, 44, 44);
    }
    c.restore();
    c.save();
    c.strokeStyle = '#f59e0b';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(x, y, 22, 0, tau);
    c.stroke();
    c.restore();
  }

  function draw(c, x, y, scale, time, cast, tick, enraged, swingAnim) {
    const pulse = Math.sin(time * 2.4);
    const charge = cast ? Math.min(1, Math.max(0, (tick - cast.start) / Math.max(1, cast.impact - cast.start))) : 0;
    const isImpact = !!(cast && tick >= cast.impact);
    const power = isImpact ? Math.max(0, 1 - (tick - cast.impact) / 14) : charge;
    const light = cast
      ? ({ EYE: '#ff4d4f', ARMS: '#fbbf24', WHEEL: '#c084fc' }[cast.key] || '#ff4d4f')
      : (enraged ? '#ef4444' : '#e879f9');

    // ★ BOSS 攻击动作与大招蓄力/爆发姿态变换（普攻前扑挥斩 + 大招后仰聚能再猛扑释放！）
    const sw = Math.max(0, Math.min(1, swingAnim || 0));
    let poseX = 0, poseY = 0, poseRot = 0, poseScale = 1;
    if (cast) {
      if (!isImpact) {
        // 蓄力：高高浮起、微微后仰聚能
        poseX = charge * 18;
        poseY = -charge * 26;
        poseRot = charge * 0.08;
        poseScale = 1 + charge * 0.07;
      } else {
        // 爆发：猛然前扑压境
        poseX = -power * 44;
        poseY = -power * 10;
        poseRot = -power * 0.12;
        poseScale = 1 + power * 0.12;
      }
    } else if (sw > 0 && sw < 1) {
      if (sw < 0.35) {
        const k = sw / 0.35;
        poseX = k * 18;
        poseY = -k * 10;
        poseRot = k * 0.07;
      } else if (sw < 0.65) {
        const k = (sw - 0.35) / 0.30;
        const snap = Math.sin(k * Math.PI);
        poseX = 18 * (1 - k) - snap * 44;
        poseY = -10 * (1 - k) - snap * 8;
        poseRot = -snap * 0.12;
        poseScale = 1 + snap * 0.09;
      } else {
        const k = (sw - 0.65) / 0.35;
        poseX = -10 * (1 - k);
        poseRot = -0.03 * (1 - k);
      }
    }

    const img = App.Assets && App.Assets.get ? App.Assets.get('boss_shenguiyi') : null;

    c.save();
    c.translate(x, y);
    c.scale(scale, scale);

    // 1. 脚下古神血金法阵
    drawRunicCircle(c, 114, time, light, Math.max(power, sw > 0.3 && sw < 0.7 ? 0.6 : 0));

    // 2. 悬浮呼吸位移 + 普攻/大招攻击姿态位移与旋转
    const hoverY = pulse * 5;
    const shakeX = (cast && charge > 0.72 && !isImpact) ? Math.sin(time * 48) * 3.5 : (isImpact ? Math.sin(time * 60) * 5.5 * power : 0);
    c.translate(shakeX + poseX, hoverY + poseY);

    // 3. 背后旋转冥轮背光与神魔气场
    drawAuraWheel(c, time, light, power, enraged);

    // 4. 手绘暗黑神魔原画本体（带真实攻击前扑旋转与缩放）
    if (img) {
      const drawSz = 342;
      const breathe = (1 + pulse * 0.015) * poseScale;
      c.save();
      c.translate(0, -166);
      c.rotate(poseRot);
      c.scale(breathe, breathe);
      if (enraged || power > 0.25 || (sw > 0.3 && sw < 0.7)) {
        c.shadowColor = light;
        c.shadowBlur = 16 + power * 28 + (sw > 0.3 && sw < 0.7 ? 18 : 0);
      }
      c.drawImage(img, -drawSz / 2, -drawSz / 2, drawSz, drawSz);
      c.restore();
    } else {
      c.save();
      const ph = c.createRadialGradient(0, -160, 10, 0, -160, 110);
      ph.addColorStop(0, light);
      ph.addColorStop(0.5, '#4c1d4b');
      ph.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = ph;
      c.beginPath();
      c.arc(0, -160, 110, 0, tau);
      c.fill();
      c.restore();
    }

    // 4B. 普攻挥斩瞬间在 BOSS 身前绽放原画魔爪斩击光效
    if (!cast && sw > 0.32 && sw < 0.78) {
      const sp = (sw - 0.32) / 0.46;
      const sf = Math.sin(sp * Math.PI);
      const armsImg = App.Assets && App.Assets.get ? App.Assets.get('vfx_raid_arms') : null;
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = sf * 0.85;
      if (armsImg) {
        c.drawImage(armsImg, -210 - sp * 35, -245, 220, 145);
      } else {
        c.strokeStyle = '#fbbf24';
        c.lineWidth = 10 * sf;
        c.lineCap = 'round';
        c.beginPath();
        c.arc(-95, -160, 68, Math.PI * 0.7, Math.PI * 1.3);
        c.stroke();
      }
      c.restore();
    }

    // 5. 施法瞬间的瞳光/六臂雷弧/冥轮漩涡叠加层
    drawCastFlare(c, time, cast, power, light);

    // 6. 环绕飘散的深渊火星粒子
    drawOrbitEmbers(c, time, light, power);

    c.restore();
  }

  App.RaidBoss = { draw, badge };
})(typeof globalThis !== 'undefined' ? globalThis : window);
