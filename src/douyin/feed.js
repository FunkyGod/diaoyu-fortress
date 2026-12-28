// Feed 场景（沉浸流）：只用独立单击；主按钮进入详情页。背景铺满，UI 居中并避开安全区。
const TAP_SLOP = 22;
const TAP_TIME = 750;

export function createScene() {
  let app = null;
  let press = null;
  let ripples = [];
  let pulse = 0;
  let bg = null;
  let bgReady = false;
  let bgFailed = false;

  function ensureBg() {
    if (bg) return;
    bg = new Image();
    bg.onload = function () { bgReady = true; app && app.invalidate(); };
    bg.onerror = function () { bgFailed = true; app && app.invalidate(); };
    bg.src = 'assets/art/keyart/menu_bg.jpg';
  }

  function metrics() {
    const safe = app.safe;
    const cx = (safe.left + safe.right) / 2;
    const width = safe.right - safe.left;
    const height = safe.bottom - safe.top;
    const k = Math.min(1, width / 560, height / 900);
    const entry = app.placeCenteredHitbox({
      width: Math.min(420, width - 24),
      height: 112,
      preferredY: safe.bottom - 110,
      hardMinWidth: 180,
      minHeight: 96,
      bottomGap: 48,
    });
    return { safe, cx, width, height, k, entry };
  }

  function hitEntry(p, entry) {
    return entry && p.x >= entry.x && p.x <= entry.x + entry.width && p.y >= entry.y && p.y <= entry.y + entry.height;
  }

  return {
    mount(hostApp) {
      app = hostApp;
      press = null;
      ripples = [];
      pulse = 0;
      ensureBg();
    },
    unmount() {
      press = null;
      ripples = [];
      app = null;
    },
    onLayout() {
      press = null;
    },
    cancelPress() {
      press = null;
    },
    update(dt) {
      if (pulse > 0) pulse = Math.max(0, pulse - dt * 4);
      for (let i = ripples.length - 1; i >= 0; i--) {
        ripples[i].t += dt;
        if (ripples[i].t > 0.42) ripples.splice(i, 1);
      }
      return pulse > 0 || ripples.length > 0 || !bgReady;
    },
    onPointer(type, p, e) {
      if (!app) return;
      if (type === 'pointerdown') {
        if (!press) {
          const { entry } = metrics();
          const hit = hitEntry(p, entry) ? 'entry' : 'bg';
          press = { id: e.pointerId, x: e.clientX, y: e.clientY, time: e.timeStamp, moved: false, hit, entry };
          if (hit === 'entry') pulse = 1;
          app.invalidate();
        }
        return;
      }
      if (!press || e.pointerId !== press.id) return;
      if (!press.moved && Math.hypot(e.clientX - press.x, e.clientY - press.y) > TAP_SLOP) press.moved = true;
      let action;
      if (type === 'pointerup' && !press.moved && e.timeStamp - press.time <= TAP_TIME) {
        if (press.hit === 'entry' && hitEntry(p, press.entry)) {
          action = 'enter-detail';
        } else if (press.hit === 'bg') {
          ripples.push({ x: p.x, y: p.y, t: 0 });
          if (ripples.length > 8) ripples.shift();
          app.vibrate();
        }
      }
      if (type === 'pointerup' || type === 'pointercancel') {
        press = null;
        app.invalidate();
      }
      return action;
    },
    render(ctx) {
      if (!app) return;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const cw = app.canvas.width;
      const ch = app.canvas.height;
      ctx.fillStyle = '#0b2226';
      ctx.fillRect(0, 0, cw, ch);
      if (bgReady && bg) {
        const scale = Math.max(cw / bg.width, ch / bg.height);
        const dw = bg.width * scale;
        const dh = bg.height * scale;
        ctx.drawImage(bg, (cw - dw) / 2, (ch - dh) / 2, dw, dh);
      } else if (bgFailed) {
        ctx.fillStyle = '#143b3c';
        ctx.fillRect(0, 0, cw, ch);
      }
      // 底部暗色渐层（用分段色带避免每帧创建渐变对象）
      const steps = 8;
      for (let i = 0; i < steps; i++) {
        const y0 = Math.floor(ch * (0.35 + 0.65 * i / steps));
        const y1 = Math.floor(ch * (0.35 + 0.65 * (i + 1) / steps));
        ctx.fillStyle = 'rgba(6, 22, 24, ' + (0.06 + 0.12 * i).toFixed(2) + ')';
        ctx.fillRect(0, y0, cw, y1 - y0);
      }
      if (!app.box) return;
      const { safe, cx, width, height, k, entry } = metrics();
      const font = app.font;
      app.applyDesignTransform(ctx);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const titleY = safe.top + height * 0.14;
      const subY = safe.top + height * 0.23;
      const tagY = safe.top + height * 0.3;
      ctx.fillStyle = '#fff4d6';
      ctx.font = Math.round(78 * k) + 'px ' + font;
      app.drawFittedText(ctx, '钓鱼城·折鞭', cx, titleY, width - 24, 120, {
        fontSize: Math.round(78 * k), minFontSize: 40, fontFamily: font, lineHeight: 1.1, maxLines: 1, color: '#fff4d6', stroke: '#2e1810', strokeWidth: 8,
      });
      ctx.fillStyle = 'rgba(255,250,236,0.92)';
      ctx.font = Math.round(34 * k) + 'px ' + font;
      ctx.fillText('三分钟竖屏 Q 版守城塔防', cx, subY, width - 40);
      ctx.fillStyle = 'rgba(20, 59, 60, 0.78)';
      ctx.strokeStyle = 'rgba(255, 222, 150, 0.55)';
      ctx.lineWidth = 2;
      const chips = ['5 类守军', '8 波 83 骑', '3 分钟守城'];
      const chipFont = Math.round(26 * k) + 'px ' + font;
      ctx.font = chipFont;
      const cwEach = Math.min(190, (width - 60) / 3);
      chips.forEach(function (text, i) {
        const x = cx + (i - 1) * (cwEach + 10);
        const w = cwEach;
        const h = 52 * k;
        const rx = x - w / 2;
        const ry = tagY - h / 2;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(rx, ry, w, h, h / 2); else ctx.rect(rx, ry, w, h);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#f6e3b4';
        ctx.fillText(text, x, tagY + 1, w - 16);
        ctx.fillStyle = 'rgba(20, 59, 60, 0.78)';
      });

      // 背景点击波纹
      for (let i = 0; i < ripples.length; i++) {
        const rp = ripples[i];
        const pr = Math.min(1, rp.t / 0.42);
        ctx.strokeStyle = 'rgba(246, 196, 83, ' + (0.7 * (1 - pr)).toFixed(2) + ')';
        ctx.lineWidth = 4 * (1 - pr) + 1;
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, 20 + pr * 80, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 主入口按钮（自绘）
      if (entry) {
        const pressed = press && press.hit === 'entry' && !press.moved;
        const scale = pressed ? 0.97 : 1 + pulse * 0.02;
        const ew = entry.width * scale;
        const eh = entry.height * scale;
        const ex = entry.x + (entry.width - ew) / 2;
        const ey = entry.y + (entry.height - eh) / 2;
        ctx.fillStyle = pressed ? '#a83226' : '#c94b36';
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(ex, ey, ew, eh, 30); else ctx.rect(ex, ey, ew, eh);
        ctx.fill();
        ctx.strokeStyle = '#ffe2a0';
        ctx.lineWidth = 4;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(ex + 3, ey + 3, ew - 6, eh - 6, 26); else ctx.rect(ex + 3, ey + 3, ew - 6, eh - 6);
        ctx.stroke();
        ctx.fillStyle = '#fff8e6';
        app.drawFittedText(ctx, '开始守城 · 进入钓鱼城', ex + ew / 2, ey + eh / 2, ew - 36, eh - 24, {
          fontSize: Math.round(44 * k), minFontSize: 26, fontFamily: font, lineHeight: 1.15, maxLines: 1, color: '#fff8e6',
        });
      }
    },
  };
}
