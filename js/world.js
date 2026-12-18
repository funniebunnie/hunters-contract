'use strict';
// ---------------------------------------------------------------------------
// world.js - procedural arena generation per biome (ground baked per pixel
// with value-noise + ordered dither, decals, border + interior props)
// ---------------------------------------------------------------------------
(function () {
  var W = {};
  HC.World = W;

  function makeNoise(seed) {
    var r = HC.rng(seed), P = new Float32Array(256 * 256);
    for (var i = 0; i < P.length; i++) P[i] = r();
    function v(x, y) {
      var xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
      var a = P[((yi & 255) << 8) | (xi & 255)], b = P[((yi & 255) << 8) | ((xi + 1) & 255)];
      var c = P[(((yi + 1) & 255) << 8) | (xi & 255)], d = P[(((yi + 1) & 255) << 8) | ((xi + 1) & 255)];
      var u = xf * xf * (3 - 2 * xf), w = yf * yf * (3 - 2 * yf);
      return a + (b - a) * u + (c - a) * w + (a - b - c + d) * u * w;
    }
    v.fbm = function (x, y, oct) {
      var s = 0, amp = 0.5, f = 1, n = 0;
      for (var o = 0; o < (oct || 3); o++) { s += v(x * f, y * f) * amp; n += amp; amp *= 0.5; f *= 2.03; }
      return s / n;
    };
    return v;
  }
  W.makeNoise = makeNoise;

  var BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

  var BIOMES = {
    forest: {
      name: 'Mossfall Glade',
      ground: ['#1a3418', '#24481e', '#2f5c24', '#3c722a', '#4e8a32', '#64a23c'],
      alt: ['#3a2818', '#4e361e', '#664828', '#7e5c34', '#967040'],
      sky: '#0d2a18', tint: 'rgba(40,90,40,0.10)'
    },
    volcano: {
      name: 'Ashen Caldera',
      ground: ['#120e14', '#1a141c', '#241c24', '#30242c', '#3e2e36', '#4e3a40'],
      alt: ['#2e2a2c', '#3e3a3a', '#504a48', '#645c58', '#7a706a'],
      sky: '#1a0806', tint: 'rgba(120,30,10,0.12)'
    },
    desert: {
      name: 'Sunscour Dunes',
      ground: ['#a07038', '#b68446', '#c89854', '#d8ac64', '#e6c07a', '#f2d494'],
      alt: ['#7a5a3a', '#8e6a44', '#a07c50', '#b48e5e', '#c4a06c'],
      sky: '#3a2410', tint: 'rgba(255,200,120,0.06)'
    },
    snow: {
      name: 'Frostpine Pass',
      ground: ['#8aa4c0', '#a0b8d0', '#b8cce0', '#cadcec', '#dceaf6', '#eef6ff'],
      alt: ['#6a7e96', '#7a90a8', '#8ea4bc', '#a2b8cc', '#b6c8dc'],
      sky: '#20304a', tint: 'rgba(180,210,255,0.08)'
    },
    swamp: {
      name: 'Bogwater Fen',
      ground: ['#1e2a1a', '#28361e', '#344424', '#40522a', '#4e6032', '#5e703a'],
      alt: ['#2a2e22', '#363a2a', '#444834', '#52563e', '#606448'],
      sky: '#141c14', tint: 'rgba(80,110,60,0.10)'
    },
    storm: {
      name: 'Stormpeak',
      ground: ['#3e4656', '#4e5666', '#5e6878', '#707a8a', '#828c9c', '#96a0ae'],
      alt: ['#3a4a3a', '#4a5a44', '#5a6a4e', '#6a7a58', '#7a8a62'],
      sky: '#141a30', tint: 'rgba(60,80,150,0.10)'
    }
  };
  W.BIOMES = BIOMES;

  W.BG = { forest: 'arena_glade', volcano: 'arena_caldera', desert: 'arena_dunes', snow: 'arena_pass', swamp: 'arena_fen', storm: 'arena_peak' };
  // per-file backdrop fit: use = fraction of the image height (from the top) shown as the
  // far scenery; horizon = world y where that band meets the drawn floor
  W.PIXEL_FALLBACK = false; // true: the old v1-style pixel ground when a biome has no art
  W.BGCFG = {
    arena_glade: { use: 0.56, horizon: 118 },
    arena_caldera: { use: 0.68, horizon: 118 },
    arena_dunes: { use: 0.52, horizon: 118 }
  };
  // flat anime floor colours per biome
  W.SKY = {
    forest: ['#bfe6f2', '#7cc6a8', '#3f8a5a'],
    volcano: ['#f2a060', '#a8485a', '#4a2a40'],
    desert: ['#ffe2a8', '#f4b878', '#d08a58'],
    snow: ['#d8ecff', '#a8c8ec', '#6a8cb8'],
    swamp: ['#c8d8a8', '#7a9a6a', '#3e5a40'],
    storm: ['#6a78a8', '#3e4a7a', '#262e52']
  };
  W.FLOOR = {
    forest: { base: '#7fc46a', light: '#a2da80', dark: '#5ea856', deep: '#3f8a4a', accent: ['#ffffff', '#ffe27a', '#ffb6d0'], edge: ['#2f7a44', '#3f9a52', '#5fbf66'] },
    volcano: { base: '#7a4a3c', light: '#9a6248', dark: '#5a3430', deep: '#3a1e22', accent: ['#ff9a3a', '#ffd060'], edge: ['#2a1418', '#40201e', '#5c3028'] },
    desert: { base: '#efcd8c', light: '#fae3ae', dark: '#d9b072', deep: '#c0945a', accent: ['#c8a06c', '#9ac06a'], edge: ['#c49058', '#d8a868', '#ecc480'] },
    snow: { base: '#dfeaf6', light: '#f6fbff', dark: '#bccfe4', deep: '#8ea8c8', accent: ['#a8d8ff', '#ffffff'], edge: ['#4a6a7a', '#5e8090', '#e8f2fa'] },
    swamp: { base: '#6a8a52', light: '#86a462', dark: '#4e6e40', deep: '#2e4a30', accent: ['#4a7a6a', '#c8d870', '#e0f0a0'], edge: ['#2a4228', '#3a5a32', '#4e7040'] },
    storm: { base: '#7a8494', light: '#96a0ae', dark: '#5e6878', deep: '#3e4656', accent: ['#8aa86a', '#c8d0dc', '#ffe860'], edge: ['#1e2438', '#2e3650', '#4a5470'] }
  };
  W.bakeFloor = function (biome, AW, AH, hz, seed) {
    var P = W.FLOOR[biome], R = HC.rng((seed || 1) * 31 + 7), res = 2;
    var top = hz - 30, h = AH - top;
    var c = HC.makeHiCanvas(AW, h, res), x = c.ctx;
    x.fillStyle = P.base; x.fillRect(0, 0, AW, h);
    var i, k;
    // big cel-shaded patches
    for (i = 0; i < 26; i++) {
      var px = R.range(0, AW), py = R.range(10, h), rx = R.range(30, 80), ry = rx * R.range(0.35, 0.5);
      x.fillStyle = R() < 0.5 ? P.light : P.dark; x.globalAlpha = 0.55;
      x.beginPath(); x.ellipse(px, py, rx, ry, 0, 0, M.TAU); x.fill();
    }
    x.globalAlpha = 1;
    // small details
    for (i = 0; i < 260; i++) {
      var dx = R.range(0, AW), dy = R.range(20, h);
      if (biome === 'forest') {
        x.strokeStyle = R() < 0.5 ? P.dark : P.light; x.lineWidth = 0.8; x.lineCap = 'round';
        x.beginPath(); x.moveTo(dx - 2, dy); x.quadraticCurveTo(dx - 1.5, dy - 3, dx - 2.5, dy - 5); x.moveTo(dx, dy); x.lineTo(dx + 0.5, dy - 5.5); x.moveTo(dx + 2, dy); x.quadraticCurveTo(dx + 2, dy - 3, dx + 3.2, dy - 4.5); x.stroke();
        if (R() < 0.12) { var fc = P.accent[R.int(0, P.accent.length - 1)]; x.fillStyle = fc; for (k = 0; k < 5; k++) { var fa = k / 5 * M.TAU; x.beginPath(); x.arc(dx + Math.cos(fa) * 1.4, dy - 6 + Math.sin(fa) * 1.4, 1.1, 0, M.TAU); x.fill(); } x.fillStyle = '#ffd34a'; x.beginPath(); x.arc(dx, dy - 6, 0.8, 0, M.TAU); x.fill(); }
      } else if (biome === 'volcano') {
        if (R() < 0.08) { x.strokeStyle = P.accent[0]; x.lineWidth = 1; x.beginPath(); x.moveTo(dx, dy); for (k = 0; k < 4; k++) x.lineTo(dx + R.range(-10, 10) * (k + 1) * 0.6, dy + R.range(-4, 4)); x.stroke(); x.strokeStyle = 'rgba(255,220,120,0.6)'; x.lineWidth = 0.4; x.stroke(); }
        else { x.fillStyle = R() < 0.5 ? P.dark : P.light; x.beginPath(); x.ellipse(dx, dy, R.range(1, 3), R.range(0.6, 1.6), 0, 0, M.TAU); x.fill(); }
      } else if (biome === 'snow') {
        if (R() < 0.18) { x.strokeStyle = P.dark; x.lineWidth = 0.7; x.globalAlpha = 0.7; x.beginPath(); x.moveTo(dx - 7, dy); x.quadraticCurveTo(dx, dy - 2, dx + 7, dy); x.stroke(); x.globalAlpha = 1; }
        else if (R() < 0.08) { x.fillStyle = P.accent[0]; x.globalAlpha = 0.5; x.beginPath(); x.ellipse(dx, dy, R.range(6, 14), R.range(2, 4), 0, 0, M.TAU); x.fill(); x.globalAlpha = 1; }
        else { x.fillStyle = R() < 0.5 ? P.dark : P.light; x.beginPath(); x.arc(dx, dy, R.range(0.4, 1), 0, M.TAU); x.fill(); }
      } else if (biome === 'storm') {
        // bare cliff-top: rock seams, windswept grass bent east, scorched strike marks
        if (R() < 0.12) { x.strokeStyle = P.deep; x.lineWidth = 0.8; x.globalAlpha = 0.7; x.beginPath(); x.moveTo(dx, dy); for (k = 0; k < 3; k++) x.lineTo(dx + (k + 1) * R.range(4, 9), dy + R.range(-3, 3)); x.stroke(); x.globalAlpha = 1; }
        else if (R() < 0.22) { x.strokeStyle = P.accent[0]; x.lineWidth = 0.8; x.lineCap = 'round'; x.beginPath(); x.moveTo(dx, dy); x.quadraticCurveTo(dx + 1, dy - 3, dx + 4, dy - 4.5); x.moveTo(dx + 2, dy); x.quadraticCurveTo(dx + 3, dy - 2.5, dx + 6, dy - 3.5); x.stroke(); }
        else if (R() < 0.03) { x.fillStyle = 'rgba(30,30,40,0.35)'; x.beginPath(); x.ellipse(dx, dy, R.range(6, 10), R.range(2.5, 4), 0, 0, M.TAU); x.fill(); x.strokeStyle = 'rgba(255,232,96,0.35)'; x.lineWidth = 0.5; x.beginPath(); x.moveTo(dx - 4, dy); x.lineTo(dx, dy - 1); x.lineTo(dx + 3, dy + 1); x.stroke(); }
        else { x.fillStyle = R() < 0.5 ? P.dark : P.light; x.beginPath(); x.ellipse(dx, dy, R.range(0.8, 2.4), R.range(0.5, 1.3), 0, 0, M.TAU); x.fill(); }
      } else if (biome === 'swamp') {
        if (R() < 0.07) { x.fillStyle = P.accent[0]; x.globalAlpha = 0.75; x.beginPath(); x.ellipse(dx, dy, R.range(8, 18), R.range(3, 6), 0, 0, M.TAU); x.fill(); x.globalAlpha = 0.5; x.strokeStyle = P.light; x.lineWidth = 0.5; x.stroke(); x.globalAlpha = 1; }
        else if (R() < 0.25) { x.strokeStyle = R() < 0.5 ? P.dark : P.light; x.lineWidth = 0.8; x.lineCap = 'round'; x.beginPath(); x.moveTo(dx, dy); x.lineTo(dx - 1, dy - 6); x.moveTo(dx + 1.5, dy); x.lineTo(dx + 2.5, dy - 7); x.stroke(); }
        else { x.fillStyle = R() < 0.5 ? P.dark : P.light; x.beginPath(); x.ellipse(dx, dy, R.range(1, 2.5), R.range(0.5, 1.2), 0, 0, M.TAU); x.fill(); }
      } else {
        if (R() < 0.3) { x.strokeStyle = P.dark; x.lineWidth = 0.7; x.globalAlpha = 0.6; x.beginPath(); x.moveTo(dx - 8, dy); x.quadraticCurveTo(dx, dy - 2.5, dx + 8, dy); x.stroke(); x.globalAlpha = 1; }
        else { x.fillStyle = R() < 0.5 ? P.dark : P.light; x.beginPath(); x.arc(dx, dy, R.range(0.5, 1.2), 0, M.TAU); x.fill(); }
      }
    }
    // a soft worn clearing in the middle of the fight
    var g = x.createRadialGradient(AW / 2, h * 0.5, 10, AW / 2, h * 0.5, AW * 0.55);
    g.addColorStop(0, 'rgba(255,255,255,0.10)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, AW, h);
    // border clumps outside the play bounds (bushes / rocks / dune ridges)
    function clump(cx, cy, r) {
      for (var q = 0; q < 3; q++) {
        x.fillStyle = P.edge[q];
        x.beginPath();
        for (var b = 0; b < 4; b++) x.arc(cx + (b - 1.5) * r * 0.55 + q * 0.6, cy - q * r * 0.18 - (b % 2) * r * 0.25, r * (0.62 - q * 0.12), 0, M.TAU);
        x.fill();
      }
    }
    for (i = 0; i < 18; i++) { clump(R.range(-6, 24), R.range(30, h), R.range(14, 22)); clump(AW - R.range(-6, 24), R.range(30, h), R.range(14, 22)); }
    for (i = 0; i < 12; i++) clump(R.range(0, AW), h - R.range(0, 18), R.range(16, 24));
    // fade the top edge into the backdrop
    x.globalCompositeOperation = 'destination-in';
    var fg = x.createLinearGradient(0, 0, 0, 34);
    fg.addColorStop(0, 'rgba(0,0,0,0)'); fg.addColorStop(1, 'rgba(0,0,0,1)');
    x.fillStyle = fg; x.fillRect(0, 0, AW, h);
    x.globalCompositeOperation = 'source-over';
    return { c: c, top: top, h: h };
  };
  // ---- painted arena layers (files from assets/bg or an art pack, see dev/packs.py)
  // ground_<biome>: the whole floor seen from ~22 degrees above with no vanishing point, 420 world
  // units wide (1260 x 1800 px = world y 80..680), bottom-aligned to the arena. Its top 34 units fade
  // into the far band, so a hard top edge is fine.
  W.GROUND_TOP = 80;
  W.groundFloor = function (a, AW, AH, hz) {
    var h = AW * a.h / a.w, top = AH - h;
    if (!a.faded) {
      // fade the top into the backdrop once, in place (the entry is only used here)
      try {
        var x = a.c.ctx || a.c.getContext('2d'), fz = Math.min(a.h, Math.round(34 * a.w / AW));
        // destination-out only touches the band drawn (destination-in would clear the rest)
        x.save(); x.globalCompositeOperation = 'destination-out';
        var fg = x.createLinearGradient(0, 0, 0, fz); fg.addColorStop(0, 'rgba(0,0,0,1)'); fg.addColorStop(1, 'rgba(0,0,0,0)');
        x.fillStyle = fg; x.fillRect(0, 0, a.w, fz); x.restore();
        a.faded = true;
      } catch (e) { /* drawn without the fade */ }
    }
    return { c: a.c, top: top, h: h, plate: true };
  };
  // far_<biome>: far scenery only, 420 world units wide (1260 x 720 px = 240 units), its bottom on
  // the horizon; the hunt draws it behind the floor (W.farRect)
  W.farRect = function (w) {
    var a = w.far, h = w.w * a.h / a.w, bot = w.cfg.horizon;
    return { x: 0, y: bot - h, w: w.w, h: h };
  };
  // prop_<biome>_<name> cut-outs from the pack, placed along the border (tall ones along the far
  // edge and the sides, mid and small ones everywhere on the edges, none tall along the near
  // edge) plus up to two low ones inside. pack.json-side props.json: { "prop_forest_oak": "tall" }
  // or { "prop_forest_rock": { "size": "mid", "h": 30, "interior": true } } (h: world units tall,
  // default tall 95, mid 26, small 9; the hero is 37). Purely visual: nothing collides.
  W.PROP_H = { tall: 95, mid: 26, small: 9 };
  W.packProps = function (biome, w, seed) {
    var A = HC.Assets, P = A && A.pack, out = [];
    if (!P || !P.files) return out;
    var by = { tall: [], mid: [], small: [] }, inner = [];
    Object.keys(P.files).forEach(function (n) {
      if (n.indexOf('prop_' + biome + '_') !== 0) return;
      var a = A.get(n); if (!a) return;
      var cls = A.propClass(n), o = P.props && P.props[n], h = (o && typeof o === 'object' && o.h) || W.PROP_H[cls];
      var e = { a: a, h: h, cls: cls };
      by[cls].push(e);
      if (o && typeof o === 'object' && o.interior) inner.push(e);
    });
    if (!by.tall.length && !by.mid.length && !by.small.length) return out;
    var R = HC.rng((seed || 1) * 13 + 5), AW = w.w, AH = w.h, hz = w.cfg.horizon;
    // never the same piece twice running when there is a choice, and sizes vary, so a row of one
    // sprite doesn't read as a fence
    var lastPick = null;
    function pick(list) {
      if (!list.length) return null;
      var e = list[Math.floor(R() * list.length)];
      if (e === lastPick && list.length > 1) e = list[(list.indexOf(e) + 1 + Math.floor(R() * (list.length - 1))) % list.length];
      return (lastPick = e);
    }
    function put(e, x, y) { if (e) out.push({ img: e.a, x: x, y: y, h: e.h * R.range(0.8, 1.15), flip: R() < 0.5, cls: e.cls }); }
    // a biome with no tall pieces uses its mid ones for the border, spaced out and thinned
    var hasTall = by.tall.length > 0, bigs = hasTall ? by.tall : by.mid;
    var fill = hasTall ? (by.mid.length ? by.mid : by.small) : by.small;
    var i, x, y;
    // far edge: a row of tall pieces just behind the playable top (staggered, with gaps), mids between them
    for (x = R.range(-10, 20); x < AW + 20; x += hasTall ? R.range(44, 72) : R.range(70, 120)) {
      if (R() < (hasTall ? 0.88 : 0.7)) put(pick(bigs), x, hz - R.range(2, 18));
      if (R() < 0.6) put(pick(fill), x + R.range(18, 30), hz + R.range(-2, 6));
    }
    // left and right edges: tall pieces outside the play bounds, mids and smalls nearer
    for (var side = 0; side < 2; side++) {
      for (y = hz + R.range(30, 60); y < AH - 30; y += R.range(64, 96)) {
        var ex = side ? AW - R.range(-16, 6) : R.range(-16, 6);
        if (hasTall || R() < 0.55) put(pick(bigs), ex, y);
        if (R() < 0.8) put(pick(fill), side ? AW - R.range(14, 34) : R.range(14, 34), y + R.range(18, 34));
      }
    }
    // near edge (it draws over the fight): mid and small only
    var low = by.mid.concat(by.small);
    if (low.length) for (x = R.range(0, 30); x < AW; x += R.range(40, 70)) put(pick(low), x, AH - R.range(0, 22));
    // small scatter on all edges
    if (by.small.length) for (i = 0; i < 16; i++) {
      var s2 = R.int(0, 2);
      if (s2 === 0) put(pick(by.small), R.range(0, AW), hz + R.range(0, 14));
      else put(pick(by.small), s2 === 1 ? R.range(4, 40) : AW - R.range(4, 40), R.range(hz + 20, AH - 10));
    }
    // inside: up to two low pieces (props.json "interior": true, else smalls), away from the
    // middle of the fight and the spawn
    var ins = inner.length ? inner : by.small;
    for (i = 0, y = 0; i < 2 && ins.length && y < 40; y++) {
      x = R.range(w.bounds.x0 + 20, w.bounds.x1 - 20); var yy = R.range(w.bounds.y0 + 30, w.bounds.y1 - 30);
      if (M.dist(x, yy, AW / 2, AH * 0.45) < 120 || M.dist(x, yy, w.spawn.x, w.spawn.y) < 80) continue;
      put(pick(ins), x, yy); i++;
    }
    return out;
  };
  W.build = function (biome, seed) {
    var B = BIOMES[biome];
    var AW = 420, AH = 680, margin = 34;
    var art = HC.Assets && HC.Assets.get(W.BG[biome]);
    // flat anime floor for every biome; the painted backdrop band is added when its art exists
    var ground = HC.Assets && HC.Assets.get('ground_' + biome), far = HC.Assets && HC.Assets.get('far_' + biome);
    if (art || ground || far || !W.PIXEL_FALLBACK) {
      // painted arena: the top of the PNG is the far backdrop, the fighting floor is drawn
      var cfg = Object.assign({ use: 0.5, horizon: 118 }, W.BGCFG[W.BG[biome]] || {});
      var hz = cfg.horizon;
      var out = {
        biome: biome, B: B, bg: null, art: art || null, far: far || null, cfg: cfg, w: AW, h: AH, props: [], pools: [],
        // a painted ground plate (ground_<biome>) replaces the code floor; the code floor is the fallback
        floor: ground ? W.groundFloor(ground, AW, AH, hz) : W.bakeFloor(biome, AW, AH, hz, seed),
        bounds: { x0: margin, y0: hz - 14, x1: AW - margin, y1: AH - margin },
        spawn: { x: AW / 2, y: AH - margin - 110 }
      };
      out.props = W.packProps(biome, out, seed);
      return out;
    }
    var noise = makeNoise(seed), noise2 = makeNoise(seed + 99);
    var R = HC.rng(seed + 7);
    var bg = HC.makeCanvas(AW, AH), ctx = bg.ctx;
    var img = ctx.createImageData(AW, AH), d = img.data;
    var gr = B.ground.map(HC.hexToRgb), al = B.alt.map(HC.hexToRgb);
    var lava = [[90, 10, 6], [170, 40, 8], [240, 100, 16], [255, 170, 40], [255, 230, 120]].map(function (c) { return c; });
    var pools = [];
    var x, y;
    if (biome === 'volcano') {
      for (var p = 0; p < 4; p++) {
        var px = R.range(70, AW - 70), py = R.range(90, AH - 90);
        if (M.dist(px, py, AW / 2, AH / 2) < 140) { p--; continue; }
        pools.push({ x: px, y: py, rx: R.range(18, 30), ry: R.range(10, 16) });
      }
    }
    for (y = 0; y < AH; y++) for (x = 0; x < AW; x++) {
      var i = (y * AW + x) * 4;
      var n = noise.fbm(x / 48, y / 48, 4);
      var dth = (BAYER[(y & 3) * 4 + (x & 3)] / 16 - 0.5) * 0.18;
      var col;
      if (biome === 'forest') {
        var path = Math.abs(noise2.fbm(x / 120, y / 160, 3) - 0.5);
        var g = noise.fbm(x / 14 + 50, y / 14, 2) * 0.45 + n * 0.55;
        if (path < 0.045 + noise.fbm(x / 9, y / 9, 1) * 0.03) col = al[M.clamp(Math.floor((g + dth) * al.length), 0, al.length - 1)];
        else col = gr[M.clamp(Math.floor((g * 1.15 - 0.05 + dth) * gr.length), 0, gr.length - 1)];
      } else if (biome === 'volcano') {
        var g2 = noise.fbm(x / 10, y / 10, 2) * 0.4 + n * 0.6;
        var ash = noise2.fbm(x / 70, y / 70, 3);
        if (ash > 0.6) col = al[M.clamp(Math.floor((g2 + dth) * al.length * 0.9), 0, al.length - 1)];
        else col = gr[M.clamp(Math.floor((g2 * 1.1 + dth) * gr.length), 0, gr.length - 1)];
        var crack = Math.abs(noise2.fbm(x / 70, y / 70, 3) - 0.5);
        var cmask = noise.fbm(x / 110 + 9, y / 110 - 4, 2);
        if (cmask > 0.5) {
          if (crack < 0.005) col = lava[crack < 0.0018 && cmask > 0.58 ? 2 : 1];
          else if (crack < 0.009) col = lava[0];
        }
        for (var k = 0; k < pools.length; k++) {
          var pl = pools[k], dx = (x - pl.x) / pl.rx, dy = (y - pl.y) / pl.ry, r2 = dx * dx + dy * dy;
          var wob = 1 + noise.fbm(x / 6, y / 6, 1) * 0.25;
          if (r2 < 1.25 * wob && r2 >= 0.85 * wob) col = [60, 40, 44];
          else if (r2 < 0.85 * wob) col = lava[M.clamp(Math.floor((1 - r2) * 4 + noise.fbm(x / 5, y / 5, 2) * 2 + dth * 4), 1, 4)];
        }
      } else {
        var rip = Math.sin(x * 0.11 + y * 0.32 + noise.fbm(x / 30, y / 30, 3) * 9);
        var g3 = n * 0.7 + (rip * 0.5 + 0.5) * 0.3;
        var rocky = noise2.fbm(x / 60, y / 60, 3);
        if (rocky > 0.64) col = al[M.clamp(Math.floor((g3 + dth) * al.length), 0, al.length - 1)];
        else col = gr[M.clamp(Math.floor((g3 * 1.1 - 0.02 + dth) * gr.length), 0, gr.length - 1)];
      }
      d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);

    // ---- decals
    var j;
    if (biome === 'forest') {
      for (j = 0; j < 900; j++) {
        x = R.int(0, AW); y = R.int(0, AH);
        ctx.fillStyle = R.chance(0.5) ? '#6eb444' : '#88c850';
        ctx.fillRect(x, y, 1, 2); ctx.fillRect(x + 1, y - 1, 1, 3); ctx.fillRect(x + 2, y + 1, 1, 1);
      }
      for (j = 0; j < 140; j++) {
        x = R.int(0, AW); y = R.int(0, AH);
        ctx.fillStyle = R.pick(['#f0e070', '#f08aa0', '#ffffff', '#a0b0ff']);
        ctx.fillRect(x, y, 1, 1); ctx.fillRect(x + 2, y + 1, 1, 1);
      }
      for (j = 0; j < 60; j++) { x = R.int(0, AW); y = R.int(0, AH); ctx.fillStyle = '#5a5248'; ctx.fillRect(x, y, 2, 1); ctx.fillStyle = '#8a8274'; ctx.fillRect(x, y - 1, 1, 1); }
    } else if (biome === 'volcano') {
      for (j = 0; j < 260; j++) { x = R.int(0, AW); y = R.int(0, AH); ctx.fillStyle = R.pick(['#4a3a40', '#5e4c50', '#2a1e24']); ctx.fillRect(x, y, R.int(1, 3), R.int(1, 2)); }
      for (j = 0; j < 80; j++) { x = R.int(0, AW); y = R.int(0, AH); ctx.fillStyle = '#ff8a30'; ctx.fillRect(x, y, 1, 1); }
    } else {
      for (j = 0; j < 220; j++) { x = R.int(0, AW); y = R.int(0, AH); ctx.fillStyle = R.pick(['#8a6a44', '#a07c50', '#fff0c0']); ctx.fillRect(x, y, R.int(1, 2), 1); }
    }

    // ---- props: border ring + a few interior obstacles
    var props = [];
    var A = HC.Art.props;
    function add(name, px, py, r, extra) {
      var o = { s: A[name], x: px, y: py, r: r || 0, name: name };
      if (extra) Object.assign(o, extra);
      props.push(o);
      return o;
    }
    var borderSet = biome === 'forest' ? ['tree0', 'tree1', 'tree2', 'tree1'] : biome === 'volcano' ? ['spire', 'spire', 'charred', 'boulder'] : ['mesa', 'spinepalm', 'mesa', 'sandrock'];
    var step = biome === 'forest' ? 26 : 30;
    for (x = -10; x < AW + 20; x += step) {
      add(R.pick(borderSet), x + R.range(-6, 6), R.range(12, 30));
      add(R.pick(borderSet), x + R.range(-6, 6), AH - R.range(-6, 10));
      if (R.chance(0.6)) add(R.pick(borderSet), x + R.range(-6, 6), R.range(-6, 6));
    }
    for (y = 30; y < AH; y += step) {
      add(R.pick(borderSet), R.range(-8, 14), y + R.range(-6, 6));
      add(R.pick(borderSet), AW - R.range(-8, 14), y + R.range(-6, 6));
    }
    var small = biome === 'forest' ? ['bush', 'mush', 'fern', 'fern', 'stump'] : biome === 'volcano' ? ['crystal', 'vent', 'boulder'] : ['shrub', 'skull', 'sandrock', 'shrub'];
    for (j = 0; j < 26; j++) {
      x = R.range(margin, AW - margin); y = R.range(margin + 20, AH - margin);
      var dc = M.dist(x, y, AW / 2, AH / 2);
      if (dc < 120 && R.chance(0.8)) continue;
      var nm = R.pick(small);
      add(nm, x, y, 0, nm === 'vent' ? { vent: true } : null);
    }
    // interior obstacles (collidable)
    var big = biome === 'forest' ? ['rock', 'log', 'tree0'] : biome === 'volcano' ? ['spire', 'boulder'] : ['ribs', 'mesa', 'sandrock'];
    for (j = 0; j < 3; j++) {
      var tries = 0;
      do { x = R.range(80, AW - 80); y = R.range(110, AH - 110); tries++; } while (M.dist(x, y, AW / 2, AH / 2) < 130 && tries < 40);
      var bn = big[j % big.length];
      add(bn, x, y, bn === 'log' ? 10 : bn === 'ribs' ? 0 : bn === 'mesa' ? 16 : 9);
    }
    pools.forEach(function (pl) { props.push({ x: pl.x, y: pl.y, r: Math.max(pl.rx, pl.ry) * 0.8, pool: pl, s: null }); });
    props.sort(function (a, b) { return a.y - b.y; });

    return {
      biome: biome, B: B, bg: bg, w: AW, h: AH, props: props, pools: pools,
      bounds: { x0: margin, y0: margin + 18, x1: AW - margin, y1: AH - margin },
      spawn: { x: AW / 2, y: AH - margin - 30 }
    };
  };

  // Keep a circle out of obstacles and inside bounds
  W.collide = function (world, e, r) {
    var b = world.bounds;
    e.x = M.clamp(e.x, b.x0 + r, b.x1 - r);
    e.y = M.clamp(e.y, b.y0 + r, b.y1 - r);
    var props = world.props;
    for (var i = 0; i < props.length; i++) {
      var p = props[i];
      if (!p.r) continue;
      var dx = e.x - p.x, dy = e.y - p.y, d2 = dx * dx + dy * dy, rr = p.r + r;
      if (d2 < rr * rr && d2 > 0.0001) {
        var dd = Math.sqrt(d2);
        e.x = p.x + dx / dd * rr; e.y = p.y + dy / dd * rr;
      }
    }
  };
})();
