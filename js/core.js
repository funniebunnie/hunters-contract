'use strict';
// ---------------------------------------------------------------------------
// core.js - shared helpers, math, RNG, safe storage
// ---------------------------------------------------------------------------
var HC = window.HC || {};
window.HC = HC;

HC.DEBUG = (function () {
  var q = {};
  try {
    (location.search || '').replace(/^\?/, '').split('&').forEach(function (kv) {
      if (!kv) return;
      var p = kv.split('=');
      q[decodeURIComponent(p[0])] = p.length > 1 ? decodeURIComponent(p[1]) : '1';
    });
    // hash form too: #debug  (artifact viewers only pass a plain #name)
    var h = (location.hash || '').replace('#', '');
    if (h) h.split(/[-,]/).forEach(function (k) { if (k) q[k] = q[k] || '1'; });
  } catch (e) {}
  return q;
})();
if (HC.DEBUG.perf) HC.canvasBy = {}; // ?perf: offscreen canvas pixels per call site (HC.canvasBy)

var M = {
  clamp: function (v, a, b) { return v < a ? a : v > b ? b : v; },
  lerp: function (a, b, t) { return a + (b - a) * t; },
  dist: function (ax, ay, bx, by) { var dx = bx - ax, dy = by - ay; return Math.sqrt(dx * dx + dy * dy); },
  dist2: function (ax, ay, bx, by) { var dx = bx - ax, dy = by - ay; return dx * dx + dy * dy; },
  ang: function (ax, ay, bx, by) { return Math.atan2(by - ay, bx - ax); },
  angDiff: function (a, b) { var d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; },
  approach: function (v, target, step) { return v < target ? Math.min(target, v + step) : Math.max(target, v - step); },
  turnTo: function (a, target, step) {
    var d = M.angDiff(a, target);
    if (Math.abs(d) <= step) return target;
    return a + (d > 0 ? step : -step);
  },
  easeOut: function (t) { return 1 - (1 - t) * (1 - t); },
  easeIn: function (t) { return t * t; },
  easeInOut: function (t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; },
  TAU: Math.PI * 2
};
HC.M = M;

// Seeded RNG (mulberry32) for deterministic art, plus a global gameplay RNG.
HC.rng = function (seed) {
  var a = seed >>> 0;
  var f = function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    var t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.range = function (lo, hi) { return lo + f() * (hi - lo); };
  f.int = function (lo, hi) { return Math.floor(lo + f() * (hi - lo + 1)); };
  f.pick = function (arr) { return arr[Math.floor(f() * arr.length)]; };
  f.chance = function (p) { return f() < p; };
  return f;
};
HC.R = HC.rng((Date.now() ^ 0x5bd1e995) >>> 0);

HC.weightedPick = function (items, weightFn, rnd) {
  rnd = rnd || HC.R;
  var total = 0, i;
  for (i = 0; i < items.length; i++) total += Math.max(0, weightFn(items[i]));
  if (total <= 0) return null;
  var r = rnd() * total;
  for (i = 0; i < items.length; i++) {
    r -= Math.max(0, weightFn(items[i]));
    if (r <= 0) return items[i];
  }
  return items[items.length - 1];
};

// Storage that never throws (sandboxed iframes / private mode may block it).
HC.store = {
  ok: (function () {
    try { var k = '__hc_t'; localStorage.setItem(k, '1'); localStorage.removeItem(k); return true; } catch (e) { return false; }
  })(),
  mem: {},
  get: function (k) {
    try { if (this.ok) { var v = localStorage.getItem(k); if (v != null) return v; } } catch (e) {}
    return this.mem[k] != null ? this.mem[k] : null;
  },
  set: function (k, v) {
    this.mem[k] = v;
    try { if (this.ok) localStorage.setItem(k, v); } catch (e) {}
  },
  del: function (k) {
    delete this.mem[k];
    try { if (this.ok) localStorage.removeItem(k); } catch (e) {}
  }
};

// Player settings (kept apart from the save so a save reset keeps them)
HC.Settings = (function () {
  var KEY = 'hc2_settings', d = { shake: true, haptics: true, lefty: false, bigText: false };
  try { var raw = HC.store.get(KEY); if (raw) { var o = JSON.parse(raw); for (var k in o) d[k] = o[k]; } } catch (e) {}
  return {
    get: function (k) { return d[k]; },
    set: function (k, v) { d[k] = v; HC.store.set(KEY, JSON.stringify(d)); }
  };
})();

// Short vibrations where the browser supports them (Android Chrome; iOS Safari has none).
HC.HAPTIC = { tap: 8, confirm: 15, hit: 18, heavy: 30, hurt: 45, bigHurt: [60, 30, 40], break: [30, 40, 50], slain: [70, 50, 120], faint: [120, 60, 120] };
HC.haptic = function (kind) {
  if (!navigator.vibrate || (HC.Settings && !HC.Settings.get('haptics'))) return;
  try { navigator.vibrate(HC.HAPTIC[kind] || 10); } catch (e) {}
};

HC.colorMix = function (c1, c2, t) {
  var a = HC.hexToRgb(c1), b = HC.hexToRgb(c2);
  return HC.rgbToHex(Math.round(M.lerp(a[0], b[0], t)), Math.round(M.lerp(a[1], b[1], t)), Math.round(M.lerp(a[2], b[2], t)));
};
HC.hexToRgb = function (h) {
  h = h.replace('#', '');
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  var n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
HC.rgbToHex = function (r, g, b) {
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
};

HC.makeCanvas = function (w, h) {
  var c = document.createElement('canvas');
  c.width = Math.max(1, w | 0); c.height = Math.max(1, h | 0);
  HC.canvasPx = (HC.canvasPx || 0) + c.width * c.height; // ?perf: offscreen canvas memory (iOS caps the total)
  if (HC.canvasBy) { var st = (new Error()).stack.split('\n').slice(2, 4).join(' < ').replace(/\s+at\s+/g, ' ').replace(/https?:\/\/[^/]+\//g, '').replace(/\?v=[0-9-]+/g, ''); HC.canvasBy[st] = (HC.canvasBy[st] || 0) + c.width * c.height; }
  var x = c.getContext('2d');
  x.imageSmoothingEnabled = false;
  c.ctx = x;
  return c;
};

HC.fmtTime = function (s) {
  s = Math.max(0, Math.floor(s));
  var m = Math.floor(s / 60), r = s % 60;
  return m + ':' + (r < 10 ? '0' : '') + r;
};

// Rounded-rect path (no reliance on ctx.roundRect, which older WebKit lacks)
HC.rrPath = function (ctx, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y); ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r); ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h); ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y + r); ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
};
// A hi-res offscreen canvas whose drawing units are "logical" units (res px each)
HC.makeHiCanvas = function (w, h, res) {
  var c = HC.makeCanvas(Math.ceil(w * res), Math.ceil(h * res));
  c.ctx.imageSmoothingEnabled = true;
  c.ctx.scale(res, res);
  c.res = res; c.lw = w; c.lh = h;
  return c;
};
