'use strict';
// ---------------------------------------------------------------------------
// pixel.js - indexed pixel-map builder: shapes -> material + light -> palette
// ramps with ordered dithering, ambient occlusion and outlines. Everything is
// baked once to offscreen canvases and drawn nearest-neighbour.
// ---------------------------------------------------------------------------
(function () {
  var Ramps = {};      // name -> {c:[dark..light], ol:outline}
  var rampList = [];   // index -> ramp
  function defRamp(name, colors, outline) {
    var r = { name: name, c: colors, ol: outline || HC.colorMix(colors[0], '#06040c', 0.55), id: rampList.length };
    Ramps[name] = r; rampList.push(r);
    return r;
  }
  HC.defRamp = defRamp;
  HC.Ramps = Ramps;

  // Shared ramps (dark -> light)
  defRamp('ink', ['#0c0a14', '#1a1626', '#2a2438']);
  defRamp('bone', ['#6e5a48', '#a48a6c', '#d2bc94', '#f2e6c4', '#fffbe8']);
  defRamp('ivory', ['#7a6450', '#b49a76', '#e0cca2', '#f8f0d4']);
  defRamp('skin', ['#7a3e2c', '#b8684a', '#e09a72', '#f6c8a0']);
  defRamp('steel', ['#2c3040', '#525a70', '#8a94aa', '#c4cede', '#f4f8ff']);
  defRamp('gold', ['#5a3410', '#9a6418', '#d8a028', '#f8d860', '#fff8c0']);
  defRamp('wood', ['#2e1a10', '#5a3420', '#8a5430', '#b47c48']);
  defRamp('leaf', ['#0e2a1c', '#1a4a28', '#2e7a34', '#58a83c', '#9cd45a']);
  defRamp('leafdark', ['#08180f', '#10301a', '#1c4a24', '#2e6a30']);
  defRamp('moss', ['#1a2414', '#2e3e1e', '#4a5e2a', '#6e8434', '#9aac4c']);
  defRamp('fur', ['#1e140e', '#3a2618', '#5c3c22', '#80562e', '#a8783e']);
  defRamp('furlight', ['#5a3c22', '#8a6038', '#b88c56', '#dcb880']);
  defRamp('rock', ['#1c1a22', '#34303c', '#4e4858', '#6c6476', '#8e8698']);
  defRamp('basalt', ['#0e0a10', '#1e161e', '#2e2230', '#463444', '#5e4858']);
  defRamp('ember', ['#4a0c08', '#8e1e0c', '#d4440c', '#f8901c', '#ffe060']);
  defRamp('lava', ['#6a1004', '#b4300a', '#f06a10', '#ffb030', '#fff0a0']);
  defRamp('charcoal', ['#100c14', '#221a26', '#382a38', '#544050', '#74586a']);
  defRamp('membrane', ['#2a0a10', '#5a1420', '#8e2a2a', '#c4503a', '#e88a50']);
  defRamp('sand', ['#6a4a26', '#a07438', '#cca050', '#ecc878', '#fff0b8']);
  defRamp('sandscale', ['#4a3018', '#7e5a2c', '#b48a44', '#dcb664', '#f6dc98']);
  defRamp('teal', ['#0a2a30', '#145058', '#1e7c80', '#3cb0a4', '#88e0c8']);
  defRamp('violet', ['#1c1030', '#3a2058', '#5e3888', '#8a5cb8', '#bc94e0']);
  defRamp('red', ['#3a0810', '#6e1018', '#a81c20', '#e03c30', '#ff8a6a']);
  defRamp('blue', ['#0c1438', '#182a6a', '#2848a8', '#4c78d8', '#90b8ff']);
  defRamp('white', ['#8890a8', '#b8c0d4', '#e4e8f4', '#ffffff']);
  defRamp('cloth', ['#1a1430', '#2e2650', '#46407a', '#6a64a4']);
  defRamp('mush', ['#4a0a14', '#8a1826', '#c83a3a', '#f07a5a', '#ffd0a0']);
  defRamp('cactus', ['#0c2418', '#1a4024', '#2e6232', '#4e8a3e', '#82b454']);
  defRamp('crystal', ['#0a2440', '#1a4c80', '#3a86c8', '#7cc4f0', '#d4f4ff']);
  defRamp('shadowfx', ['#000000']);

  // 4x4 Bayer
  var BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(function (v) { return (v + 0.5) / 16; });
  var L = (function () { var x = -0.5, y = -0.78, z = 0.62, n = Math.sqrt(x * x + y * y + z * z); return [x / n, y / n, z / n]; })();

  function PixMap(w, h) {
    this.w = w; this.h = h;
    var n = w * h;
    this.mat = new Int16Array(n).fill(-1);
    this.lum = new Float32Array(n);
    this.grp = new Int32Array(n);
    this.seq = new Int32Array(n);
    this.over = {};
    this._seq = 0;
    this._grp = 1000;
  }
  HC.PixMap = PixMap;
  var P = PixMap.prototype;

  function rampOf(r) { return typeof r === 'string' ? Ramps[r] : r; }

  P._put = function (x, y, ramp, lum, o) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    var i = y * this.w + x;
    if (o.under && this.mat[i] >= 0) return;
    if (o.clipTo !== undefined && this.mat[i] !== o.clipTo) return;
    this.mat[i] = ramp.id;
    var v = lum;
    if (o.flat !== undefined) v = o.flat;
    v += (o.lum || 0);
    this.lum[i] = v;
    this.grp[i] = o.g !== undefined ? o.g : this._curGrp;
    this.seq[i] = this._seq;
    delete this.over[i];
  };
  P._begin = function (o) { this._seq++; this._curGrp = this._grp++; return o || {}; };

  function shadeN(nx, ny, nz, round) {
    var d = nx * L[0] + ny * L[1] + nz * L[2];
    var v = 0.5 + 0.5 * d;
    return 0.62 + (v - 0.62) * round;
  }

  // Filled ellipse with spherical shading
  P.ellipse = function (cx, cy, rx, ry, ramp, o) {
    o = this._begin(o); ramp = rampOf(ramp);
    var round = o.round !== undefined ? o.round : 1;
    var x0 = Math.floor(cx - rx), x1 = Math.ceil(cx + rx), y0 = Math.floor(cy - ry), y1 = Math.ceil(cy + ry);
    for (var y = y0; y <= y1; y++) for (var x = x0; x <= x1; x++) {
      var nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry, r2 = nx * nx + ny * ny;
      if (r2 > 1) continue;
      var nz = Math.sqrt(1 - r2);
      this._put(x, y, ramp, shadeN(nx, ny, nz, round), o);
    }
    return this;
  };

  function pointInPoly(px, py, pts) {
    var inside = false;
    for (var i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      var xi = pts[i][0], yi = pts[i][1], xj = pts[j][0], yj = pts[j][1];
      if (((yi > py) !== (yj > py)) && (px < (xj - xi) * (py - yi) / (yj - yi) + xi)) inside = !inside;
    }
    return inside;
  }
  HC.pointInPoly = pointInPoly;

  P.poly = function (pts, ramp, o) {
    o = this._begin(o); ramp = rampOf(ramp);
    var round = o.round !== undefined ? o.round : 0.7;
    var minx = 1e9, miny = 1e9, maxx = -1e9, maxy = -1e9;
    pts.forEach(function (p) { minx = Math.min(minx, p[0]); maxx = Math.max(maxx, p[0]); miny = Math.min(miny, p[1]); maxy = Math.max(maxy, p[1]); });
    var cx = (minx + maxx) / 2, cy = (miny + maxy) / 2, hw = Math.max(1, (maxx - minx) / 2), hh = Math.max(1, (maxy - miny) / 2);
    for (var y = Math.floor(miny); y <= Math.ceil(maxy); y++) for (var x = Math.floor(minx); x <= Math.ceil(maxx); x++) {
      if (!pointInPoly(x + 0.5, y + 0.5, pts)) continue;
      var nx = M.clamp((x + 0.5 - cx) / hw, -1, 1) * 0.8, ny = M.clamp((y + 0.5 - cy) / hh, -1, 1) * 0.8;
      var nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
      this._put(x, y, ramp, shadeN(nx, ny, nz, round), o);
    }
    return this;
  };

  P.rect = function (x, y, w, h, ramp, o) {
    return this.poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], ramp, o);
  };

  // Capsule / tube from (x0,y0) to (x1,y1) with radius r0 -> r1
  P.tube = function (x0, y0, x1, y1, r0, r1, ramp, o) {
    o = this._begin(o); ramp = rampOf(ramp);
    if (r1 === undefined) r1 = r0;
    var round = o.round !== undefined ? o.round : 1;
    var dx = x1 - x0, dy = y1 - y0, len2 = dx * dx + dy * dy || 1, len = Math.sqrt(len2);
    var px = -dy / len, py = dx / len;
    var rm = Math.max(r0, r1);
    var minx = Math.floor(Math.min(x0, x1) - rm), maxx = Math.ceil(Math.max(x0, x1) + rm);
    var miny = Math.floor(Math.min(y0, y1) - rm), maxy = Math.ceil(Math.max(y0, y1) + rm);
    for (var y = miny; y <= maxy; y++) for (var x = minx; x <= maxx; x++) {
      var qx = x + 0.5 - x0, qy = y + 0.5 - y0;
      var t = M.clamp((qx * dx + qy * dy) / len2, 0, 1);
      var r = r0 + (r1 - r0) * t;
      var ex = qx - dx * t, ey = qy - dy * t;
      var d = Math.sqrt(ex * ex + ey * ey);
      if (d > r) continue;
      var nd = d / Math.max(0.5, r);
      var side = (ex * px + ey * py) >= 0 ? 1 : -1;
      var nx = px * side * nd, ny = py * side * nd;
      if (t <= 0 || t >= 1) { nx = ex / Math.max(0.5, r); ny = ey / Math.max(0.5, r); }
      var nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
      this._put(x, y, ramp, shadeN(nx, ny, nz, round), o);
    }
    return this;
  };

  // Chain of points -> tubes with tapering radius
  P.limb = function (pts, rads, ramp, o) {
    o = o || {};
    var g = this._grp++;
    for (var i = 0; i < pts.length - 1; i++) {
      this.tube(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], rads[i], rads[i + 1], ramp, Object.assign({}, o, { g: o.g !== undefined ? o.g : g }));
    }
    return this;
  };

  // Spike/horn: triangle-ish tapered tube to a point
  P.spike = function (x0, y0, x1, y1, r, ramp, o) { return this.tube(x0, y0, x1, y1, r, 0.35, ramp, o); };

  P.eraseEllipse = function (cx, cy, rx, ry) {
    for (var y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (var x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      var nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry;
      if (nx * nx + ny * ny <= 1 && x >= 0 && y >= 0 && x < this.w && y < this.h) this.mat[y * this.w + x] = -1;
    }
    return this;
  };
  P.erasePoly = function (pts) {
    for (var y = 0; y < this.h; y++) for (var x = 0; x < this.w; x++) if (pointInPoly(x + 0.5, y + 0.5, pts)) this.mat[y * this.w + x] = -1;
    return this;
  };
  // Darken pixels inside a shape (paint cracks / patterns)
  P.tint = function (fn, delta) {
    for (var y = 0; y < this.h; y++) for (var x = 0; x < this.w; x++) {
      var i = y * this.w + x;
      if (this.mat[i] >= 0 && fn(x, y)) this.lum[i] += delta;
    }
    return this;
  };
  // Hand placed pixels: color override
  P.px = function (x, y, color) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return this;
    var i = y * this.w + x;
    if (this.mat[i] < 0) { this.mat[i] = Ramps.ink.id; this.grp[i] = -5; this.lum[i] = 0.5; }
    this.over[i] = color;
    return this;
  };
  P.pxs = function (list, color) { var s = this; list.forEach(function (p) { s.px(p[0], p[1], color); }); return this; };

  // Bake to canvas. opts: {outline:true, dither:0.55, ao:true, rim:true}
  P.bake = function (opts) {
    opts = opts || {};
    var w = this.w, h = this.h, n = w * h;
    var dither = opts.dither !== undefined ? opts.dither : 0.5;
    var cv = HC.makeCanvas(w, h);
    var img = cv.ctx.createImageData(w, h), d = img.data;
    var col = new Array(n);
    var x, y, i, k;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      i = y * w + x;
      var m = this.mat[i];
      if (m < 0) continue;
      var ramp = rampList[m], cn = ramp.c.length;
      var v = this.lum[i];
      if (opts.rim !== false) {
        var up = y > 0 ? this.mat[i - w] : -1, lf = x > 0 ? this.mat[i - 1] : -1;
        if (up < 0 || lf < 0) v += 0.1;
      }
      var q = v * (cn - 0.001) - 0.5 + (BAYER[(y & 3) * 4 + (x & 3)] - 0.5) * dither;
      var idx = Math.round(q);
      if (opts.ao !== false) {
        // pixel of a shape behind another shape gets occluded
        var g = this.grp[i], s = this.seq[i];
        var nb = [[1, 0], [0, 1], [-1, 0], [0, -1]];
        for (k = 0; k < 4; k++) {
          var xx = x + nb[k][0], yy = y + nb[k][1];
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          var j = yy * w + xx;
          if (this.mat[j] >= 0 && this.grp[j] !== g && this.seq[j] > s) { idx -= 1; break; }
        }
      }
      idx = M.clamp(idx, 0, cn - 1);
      col[i] = ramp.c[idx];
    }
    for (i in this.over) col[i] = this.over[i];
    // outlines
    var oc = new Array(n);
    if (opts.outline !== false) {
      for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
        i = y * w + x;
        if (this.mat[i] >= 0) continue;
        var best = null;
        var nb4 = [[0, -1], [-1, 0], [1, 0], [0, 1]];
        for (k = 0; k < 4; k++) {
          var ax = x + nb4[k][0], ay = y + nb4[k][1];
          if (ax < 0 || ay < 0 || ax >= w || ay >= h) continue;
          var a = ay * w + ax;
          if (this.mat[a] >= 0) { best = opts.outlineColor || rampList[this.mat[a]].ol; break; }
        }
        if (best) oc[i] = best;
      }
    }
    for (i = 0; i < n; i++) {
      var c = col[i] || oc[i];
      if (!c) continue;
      var rgb = HC.hexToRgb(c);
      d[i * 4] = rgb[0]; d[i * 4 + 1] = rgb[1]; d[i * 4 + 2] = rgb[2]; d[i * 4 + 3] = 255;
    }
    cv.ctx.putImageData(img, 0, 0);
    if (opts.ox !== undefined) { cv.ox = opts.ox; cv.oy = opts.oy; }
    return cv;
  };

  // Hand-drawn pixel rows with a palette map. '.' or ' ' = transparent.
  // opts.mirror: rows are the left half; mirrored to make a symmetric sprite.
  HC.fromRows = function (rows, pal, opts) {
    opts = opts || {};
    if (opts.mirror) rows = rows.map(function (r) { return r + r.split('').reverse().join(''); });
    var h = rows.length, w = 0;
    rows.forEach(function (r) { w = Math.max(w, r.length); });
    var cv = HC.makeCanvas(w, h), img = cv.ctx.createImageData(w, h), d = img.data;
    var cache = {};
    for (var y = 0; y < h; y++) for (var x = 0; x < rows[y].length; x++) {
      var ch = rows[y][x];
      var c = pal[ch];
      if (!c) continue;
      var rgb = cache[c] || (cache[c] = HC.hexToRgb(c));
      var i = (y * w + x) * 4;
      d[i] = rgb[0]; d[i + 1] = rgb[1]; d[i + 2] = rgb[2]; d[i + 3] = 255;
    }
    cv.ctx.putImageData(img, 0, 0);
    if (opts.outline) HC.addOutline(cv, opts.outline);
    return cv;
  };

  // Adds a 1px outline around opaque pixels (in place, canvas must have room)
  HC.addOutline = function (cv, color) {
    var w = cv.width, h = cv.height, ctx = cv.ctx || cv.getContext('2d');
    var img = ctx.getImageData(0, 0, w, h), d = img.data, out = new Uint8ClampedArray(d);
    var rgb = HC.hexToRgb(color);
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var i = (y * w + x) * 4;
      if (d[i + 3]) continue;
      var hit = (x > 0 && d[i - 4 + 3]) || (x < w - 1 && d[i + 4 + 3]) || (y > 0 && d[i - w * 4 + 3]) || (y < h - 1 && d[i + w * 4 + 3]);
      if (hit) { out[i] = rgb[0]; out[i + 1] = rgb[1]; out[i + 2] = rgb[2]; out[i + 3] = 255; }
    }
    img.data.set(out);
    ctx.putImageData(img, 0, 0);
    return cv;
  };

  // Solid-colour silhouette (hit flash / rage tint)
  HC.silhouette = function (src, color) {
    var c = HC.makeCanvas(src.width, src.height);
    c.ctx.drawImage(src, 0, 0);
    c.ctx.globalCompositeOperation = 'source-in';
    c.ctx.fillStyle = color;
    c.ctx.fillRect(0, 0, src.width, src.height);
    c.ox = src.ox; c.oy = src.oy;
    return c;
  };

  // Pad a canvas (to give room for outlines)
  HC.pad = function (src, p) {
    var c = HC.makeCanvas(src.width + p * 2, src.height + p * 2);
    c.ctx.drawImage(src, p, p);
    return c;
  };

  // Sprite bundle: normal + white flash + red tint, with anchor (ox, oy)
  HC.sprite = function (cv, ox, oy) {
    var s = { img: cv, w: cv.width, h: cv.height, ox: ox !== undefined ? ox : cv.width / 2, oy: oy !== undefined ? oy : cv.height / 2 };
    s.flash = HC.silhouette(cv, '#ffffff');
    s.red = HC.silhouette(cv, '#ff3020');
    s.dark = HC.silhouette(cv, '#000000');
    return s;
  };

  // Draw a sprite bundle at (x,y) with rotation, flip, scale, and effects.
  // fx: {flash:0..1, red:0..1, alpha}
  HC.drawSprite = function (ctx, s, x, y, rot, flipX, sx, sy, fx) {
    sx = sx || 1; sy = sy || 1;
    var a = fx && fx.alpha !== undefined ? fx.alpha : 1;
    var sm = ctx.imageSmoothingEnabled;
    if (!s.hires) ctx.imageSmoothingEnabled = false;   // code-drawn pixel art stays crisp
    var res = s.res || 1;
    ctx.save();
    ctx.translate(x, y);
    if (rot) ctx.rotate(rot);
    ctx.scale((flipX ? -sx : sx) / res, sy / res);
    if (a < 1) ctx.globalAlpha *= a;
    var ga = ctx.globalAlpha;
    ctx.drawImage(s.img, -s.ox * res, -s.oy * res);
    if (fx) {
      if (fx.red > 0 && s.red) { ctx.globalAlpha = fx.red * ga; ctx.drawImage(s.red, -s.ox * res, -s.oy * res); }
      if (fx.flash > 0 && s.flash) { ctx.globalAlpha = fx.flash * ga; ctx.drawImage(s.flash, -s.ox * res, -s.oy * res); }
    }
    ctx.restore();
    ctx.imageSmoothingEnabled = sm;
  };

})();
