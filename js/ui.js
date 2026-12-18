'use strict';
// ---------------------------------------------------------------------------
// ui.js - clean anime-style UI: rounded glass panels, bright accents,
// immediate-mode buttons, capsule bars, scroll lists, portrait dialogue
// ---------------------------------------------------------------------------
(function () {
  var UI = { regions: [], pressed: null };
  HC.UI = UI;
  var F = function () { return HC.Font; };

  UI.begin = function () { UI.regions.length = 0; };
  UI.region = function (id, x, y, w, h, data) { UI.regions.push({ id: id, x: x, y: y, w: w, h: h, data: data }); };
  UI.hit = function (x, y) {
    for (var i = UI.regions.length - 1; i >= 0; i--) {
      var r = UI.regions[i];
      if (x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h) return r;
    }
    return null;
  };

  UI.theme = {
    top: 'rgba(38,72,132,0.92)', bot: 'rgba(16,32,74,0.92)', edge: 'rgba(255,255,255,0.9)', edge2: 'rgba(140,220,255,0.55)',
    accentTop: '#ffd45a', accentBot: '#ff8a3a', selTop: '#58b8ff', selBot: '#2a62d8', disTop: '#55607a', disBot: '#363d52',
    gold: '#ffe27a', mint: '#8cffc8', sky: '#9fe6ff', rose: '#ff8fb0'
  };

  // Rounded glass panel with a white rim and a soft inner highlight
  UI.window = function (ctx, x, y, w, h, opts) {
    opts = opts || {};
    var T = UI.theme, r = opts.r !== undefined ? opts.r : Math.min(7, h / 2);
    var a = opts.alpha !== undefined ? opts.alpha : 1;
    ctx.save();
    ctx.globalAlpha *= a;
    // drop shadow
    ctx.fillStyle = 'rgba(4,10,30,0.28)';
    HC.rrPath(ctx, x + 0.6, y + 1.4, w, h, r); ctx.fill();
    var g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, opts.top || T.top); g.addColorStop(1, opts.bot || T.bot);
    ctx.fillStyle = g;
    HC.rrPath(ctx, x, y, w, h, r); ctx.fill();
    // glossy top band
    if (h > 10) {
      var gl = ctx.createLinearGradient(0, y, 0, y + Math.min(h, 18));
      gl.addColorStop(0, 'rgba(255,255,255,0.20)'); gl.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = gl;
      HC.rrPath(ctx, x + 1, y + 1, w - 2, Math.min(h - 2, 16), Math.max(0, r - 1)); ctx.fill();
    }
    ctx.lineWidth = 0.9;
    ctx.strokeStyle = opts.border || T.edge;
    HC.rrPath(ctx, x + 0.45, y + 0.45, w - 0.9, h - 0.9, r); ctx.stroke();
    if (h > 12 && w > 12 && !opts.noInner) {
      ctx.lineWidth = 0.5; ctx.strokeStyle = opts.border2 || T.edge2;
      HC.rrPath(ctx, x + 1.8, y + 1.8, w - 3.6, h - 3.6, Math.max(0, r - 1.6)); ctx.stroke();
    }
    ctx.restore();
  };

  // Button: registers a hit region. opts: {disabled, selected, accent, color, icon, scale, noRegion}
  UI.button = function (ctx, id, x, y, w, h, label, opts) {
    opts = opts || {};
    var T = UI.theme;
    var pressed = UI.pressed && UI.pressed.id === id && (opts.data === undefined || UI.pressed.data === opts.data);
    var top = opts.disabled ? T.disTop : opts.accent ? T.accentTop : opts.selected ? T.selTop : 'rgba(64,110,190,0.95)';
    var bot = opts.disabled ? T.disBot : opts.accent ? T.accentBot : opts.selected ? T.selBot : 'rgba(28,54,118,0.95)';
    var py = pressed ? 1 : 0;
    UI.window(ctx, x, y + py, w, h, { top: top, bot: bot, r: Math.min(h / 2, 8), border: opts.disabled ? 'rgba(220,226,240,0.6)' : '#ffffff', noInner: true });
    var col = opts.disabled ? '#c4cad8' : (opts.color || (opts.accent ? '#4a2008' : '#ffffff'));
    var sc = opts.scale || 1, th = F().BASE * sc;
    var ty = y + py + (h - th) / 2;
    if (opts.icon) {
      var iw = 14, lw = F().width(label, sc);
      var sx = x + w / 2 - (iw + 3 + lw) / 2;
      HC.drawSprite(ctx, opts.icon, sx + 7, y + h / 2 + py);
      F().draw(ctx, label, sx + iw + 3, ty, { color: col, scale: sc, shadow: opts.accent ? false : undefined });
    } else {
      F().draw(ctx, label, x + w / 2, ty, { color: col, align: 'center', scale: sc, shadow: opts.accent ? false : undefined });
    }
    if (!opts.noRegion) UI.region(id, x, y, w, h, opts.data);
  };

  // Capsule bar with gloss
  UI.bar = function (ctx, x, y, w, h, frac, col, lag, opts) {
    opts = opts || {};
    var r = h / 2;
    ctx.fillStyle = 'rgba(6,12,34,0.85)';
    HC.rrPath(ctx, x - 1, y - 1, w + 2, h + 2, r + 1); ctx.fill();
    ctx.fillStyle = opts.bg || 'rgba(60,70,100,0.9)';
    HC.rrPath(ctx, x, y, w, h, r); ctx.fill();
    ctx.save();
    HC.rrPath(ctx, x, y, w, h, r); ctx.clip();
    if (lag !== undefined && lag > frac) { ctx.fillStyle = opts.lagCol || '#f0f0f0'; ctx.fillRect(x, y, w * M.clamp(lag, 0, 1), h); }
    var fw = w * M.clamp(frac, 0, 1);
    var g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, HC.colorMix(col, '#ffffff', 0.35)); g.addColorStop(0.55, col); g.addColorStop(1, HC.colorMix(col, '#000000', 0.25));
    ctx.fillStyle = g; ctx.fillRect(x, y, fw, h);
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(x, y + h * 0.12, fw, Math.max(0.5, h * 0.22));
    ctx.restore();
  };

  UI.cursor = function (ctx, x, y, t) {
    var o = Math.sin(t * 8) * 1.2;
    ctx.fillStyle = UI.theme.gold;
    ctx.beginPath(); ctx.moveTo(x + o - 1, y - 3.5); ctx.lineTo(x + o + 3.5, y); ctx.lineTo(x + o - 1, y + 3.5); ctx.closePath(); ctx.fill();
  };

  // highlight strip for a selected list row
  UI.selRow = function (ctx, x, y, w, h) {
    var g = ctx.createLinearGradient(x, 0, x + w, 0);
    g.addColorStop(0, 'rgba(120,210,255,0.38)'); g.addColorStop(1, 'rgba(120,210,255,0.08)');
    ctx.fillStyle = g; HC.rrPath(ctx, x, y, w, h, 4); ctx.fill();
    ctx.strokeStyle = 'rgba(170,230,255,0.7)'; ctx.lineWidth = 0.6; HC.rrPath(ctx, x + 0.3, y + 0.3, w - 0.6, h - 0.6, 4); ctx.stroke();
  };

  // Small pill tag
  UI.chip = function (ctx, x, y, label, col, opts) {
    opts = opts || {};
    var sc = opts.scale || 0.85, w = F().width(label, sc) + 8, h = F().BASE * sc + 4;
    ctx.fillStyle = opts.bg || 'rgba(8,16,40,0.6)';
    HC.rrPath(ctx, x, y, w, h, h / 2); ctx.fill();
    ctx.strokeStyle = col; ctx.lineWidth = 0.7; HC.rrPath(ctx, x + 0.35, y + 0.35, w - 0.7, h - 0.7, h / 2); ctx.stroke();
    F().draw(ctx, label, x + 4, y + 2, { color: col, scale: sc, shadow: false });
    return w;
  };

  // Simple vertical scroll state for lists
  UI.Scroller = function () { this.y = 0; this.max = 0; this.v = 0; this.drag = null; };
  UI.Scroller.prototype.update = function (dt) {
    if (!this.drag) { this.y += this.v * dt; this.v *= Math.pow(0.02, dt); }
    if (this.y < 0) { this.y = M.lerp(this.y, 0, Math.min(1, dt * 14)); this.v = 0; }
    if (this.y > this.max) { this.y = M.lerp(this.y, this.max, Math.min(1, dt * 14)); this.v = 0; }
  };
  UI.Scroller.prototype.down = function (y) { this.drag = { y0: y, s0: this.y, last: y, t: performance.now(), moved: 0 }; this.v = 0; };
  UI.Scroller.prototype.move = function (y) {
    if (!this.drag) return;
    var now = performance.now(), dy = y - this.drag.last;
    this.drag.moved = Math.max(this.drag.moved, Math.abs(y - this.drag.y0));
    this.y = this.drag.s0 - (y - this.drag.y0);
    var dtm = Math.max(1, now - this.drag.t);
    this.v = -dy / dtm * 1000 * 0.6 + this.v * 0.4;
    this.drag.last = y; this.drag.t = now;
  };
  UI.Scroller.prototype.up = function () { var m = this.drag ? this.drag.moved : 0; this.drag = null; return m; };

  // Rarity colours
  UI.rareCol = ['#ffffff', '#ffffff', '#9fe6ff', '#ffe27a', '#ff9af0'];

  UI.para = function (ctx, str, x, y, w, col, lh, scale) {
    var lines = F().wrap(str, w, scale), sc = scale || 1;
    lh = (lh || 10) * F().eff(sc) / sc;
    lines.forEach(function (l, i) { F().draw(ctx, l, x, y + i * lh, { color: col || '#e6ecff', scale: scale }); });
    return lines.length * lh;
  };

  UI.stars = function (ctx, n, x, y, col) {
    for (var i = 0; i < n; i++) F().draw(ctx, '~', x + i * 7, y - 0.5, { color: col || '#ffd860', scale: 0.9, outline: 'rgba(60,30,0,0.6)' });
  };

  // Circular portrait (bg/portrait_hero), with a drawn fallback face
  UI.PORTRAIT = { cx: 0.56, cy: 0.42, span: 0.66 };
  UI.portrait = function (ctx, x, y, r, t) {
    ctx.save();
    ctx.beginPath(); ctx.arc(x, y, r, 0, M.TAU); ctx.closePath();
    var g = ctx.createLinearGradient(0, y - r, 0, y + r);
    g.addColorStop(0, '#bfe9ff'); g.addColorStop(1, '#5d9be8');
    ctx.fillStyle = g; ctx.fill();
    ctx.clip();
    var a = HC.Assets && HC.Assets.get('portrait_hero');
    if (a) {
      // crop on the face: UI.PORTRAIT = {cx, cy (face centre, 0..1), span (fraction of width shown)}
      var P = UI.PORTRAIT, s = (r * 2) / (P.span * a.w);
      if (a.pix) ctx.imageSmoothingEnabled = false;
      ctx.drawImage(a.c, x - P.cx * a.w * s, y - P.cy * a.h * s, a.w * s, a.h * s);
    } else {
      // simple stand-in bust
      ctx.fillStyle = '#2d3f78'; ctx.beginPath(); ctx.ellipse(x, y + r * 0.95, r * 0.85, r * 0.55, 0, 0, M.TAU); ctx.fill();
      ctx.fillStyle = '#ffe2c8'; ctx.beginPath(); ctx.arc(x, y - r * 0.05, r * 0.45, 0, M.TAU); ctx.fill();
      ctx.fillStyle = '#ff9a3c'; ctx.beginPath(); ctx.ellipse(x, y - r * 0.32, r * 0.55, r * 0.33, 0, Math.PI, M.TAU); ctx.fill();
      ctx.fillStyle = '#2a2a40'; ctx.fillRect(x - r * 0.2, y - r * 0.06, r * 0.08, r * 0.14); ctx.fillRect(x + r * 0.12, y - r * 0.06, r * 0.08, r * 0.14);
    }
    ctx.restore();
    ctx.lineWidth = 1.1; ctx.strokeStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(x, y, r, 0, M.TAU); ctx.stroke();
    ctx.lineWidth = 0.6; ctx.strokeStyle = 'rgba(140,220,255,0.8)';
    ctx.beginPath(); ctx.arc(x, y, r - 1.4, 0, M.TAU); ctx.stroke();
  };

  // Portrait + speech panel
  UI.dialogue = function (ctx, x, y, w, text, opts) {
    opts = opts || {};
    var lines = F().wrap(text, w - 40, 0.95);
    var h = Math.max(30, lines.length * 10 + 12);
    UI.window(ctx, x + 14, y, w - 14, h, { alpha: opts.alpha });
    UI.portrait(ctx, x + 15, y + h / 2, 15, 0);
    if (opts.name) F().draw(ctx, opts.name, x + 36, y - 3.5, { color: UI.theme.gold, scale: 0.8, outline: 'rgba(10,20,50,0.9)' });
    lines.forEach(function (l, i) { F().draw(ctx, l, x + 36, y + 6 + i * 10, { color: '#ffffff', scale: 0.95 }); });
    return h;
  };
})();
