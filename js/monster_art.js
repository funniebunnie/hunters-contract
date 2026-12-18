'use strict';
// ---------------------------------------------------------------------------
// monster_art.js - multi-part large monsters built from shaded pixel maps.
// All parts face RIGHT; the renderer flips them. Broken variants are baked
// so part breaks are visible.
// ---------------------------------------------------------------------------
(function () {
  var MA = {};
  HC.MArt = MA;

  function S(pm, ox, oy, opts) { return HC.sprite(pm.bake(opts), ox, oy); }
  function darker(s, a) {
    var c = HC.makeCanvas(s.w, s.h);
    c.ctx.drawImage(s.img, 0, 0);
    c.ctx.globalCompositeOperation = 'source-atop';
    c.ctx.globalAlpha = a;
    c.ctx.fillStyle = '#0a0612';
    c.ctx.fillRect(0, 0, s.w, s.h);
    return HC.sprite(c, s.ox, s.oy);
  }
  MA.darker = darker;

  // ===================================================== THORNBACK GRAWL
  function grawl() {
    var G = {};
    function body(broken) {
      var pm = new HC.PixMap(72, 50);
      // quills behind the back
      var qx = [16, 22, 28, 34, 40, 46, 51];
      if (!broken) {
        qx.forEach(function (x, i) {
          var h = 13 + Math.sin(i * 1.3) * 3 + (i > 1 && i < 5 ? 4 : 0);
          pm.spike(x, 18, x - 7, 18 - h, 2.6, 'ivory');
        });
      } else {
        qx.forEach(function (x, i) { pm.spike(x, 18, x - 2, 14 - (i % 2) * 2, 2.4, 'ivory'); });
      }
      pm.ellipse(22, 29, 15, 13, 'fur', { g: 1 });          // hindquarters
      pm.ellipse(36, 28, 24, 15, 'fur', { g: 1 });          // torso
      pm.ellipse(50, 25, 15, 14, 'fur', { g: 1 });          // shoulder hump
      pm.ellipse(38, 37, 18, 6, 'furlight', { g: 2, clipTo: HC.Ramps.fur.id }); // belly
      // moss mantle
      pm.ellipse(36, 18, 20, 6, 'moss', { g: 3, clipTo: HC.Ramps.fur.id, round: 0.6 });
      pm.ellipse(50, 17, 10, 6, 'moss', { g: 3, clipTo: HC.Ramps.fur.id, round: 0.6 });
      pm.tint(function (x, y) { return (x * 3 + y * 7) % 11 === 0 && y > 20; }, -0.25);
      pm.tint(function (x, y) { return (x * 5 + y * 3) % 13 === 0 && y < 24; }, 0.2);
      if (broken) {
        pm.pxs([[30, 20], [31, 21], [32, 21], [33, 22], [44, 19], [45, 20], [45, 21]], '#5a1018');
        pm.pxs([[30, 19], [44, 18]], '#c83a3a');
      }
      return S(pm, 36, 30);
    }
    G.body = body(false); G.bodyBroken = body(true);

    function head(broken) {
      var pm = new HC.PixMap(46, 38);
      pm.spike(10, 12, 3, 4, 3, 'fur');                       // ear
      pm.ellipse(15, 18, 12, 11, 'fur', { g: 1 });            // skull
      pm.tube(18, 20, 33, 22, 8.5, 6.2, 'fur', { g: 1 });     // snout
      pm.ellipse(38, 21, 3.2, 3, 'ink');                       // nose
      pm.ellipse(14, 10, 8, 4, 'moss', { clipTo: HC.Ramps.fur.id, round: 0.5 });
      // brow ridge + eye
      pm.tube(14, 13, 24, 14, 2.2, 1.8, 'fur', { lum: 0.1 });
      pm.px(21, 16, '#ffe040'); pm.px(22, 16, '#ffe040'); pm.px(21, 17, '#a86010'); pm.px(22, 17, '#1a1010');
      // tusks
      if (!broken) {
        pm.limb([[30, 26], [36, 25], [41, 19], [42, 12]], [2.8, 2.6, 2, 0.6], 'ivory');
        pm.limb([[22, 27], [26, 28], [29, 24]], [2, 1.6, 0.5], 'ivory');
      } else {
        pm.limb([[30, 26], [34, 25.5], [36, 23]], [2.8, 2.6, 2.2], 'ivory');
        pm.pxs([[36, 22], [37, 23], [35, 22]], '#6e5a48');
        pm.limb([[22, 27], [25, 27.5]], [2, 1.7], 'ivory');
      }
      return S(pm, 14, 20);
    }
    G.head = head(false); G.headBroken = head(true);

    var jaw = new HC.PixMap(30, 14);
    jaw.tube(3, 5, 24, 6, 4.5, 3.2, 'fur');
    jaw.tube(5, 3, 23, 3, 1.8, 1.4, 'red', { g: 9 });
    for (var i = 0; i < 4; i++) jaw.spike(9 + i * 4, 3, 9 + i * 4, 0.3, 1, 'bone');
    G.jaw = S(jaw, 4, 5);

    function leg(front) {
      var pm = new HC.PixMap(22, 30);
      if (front) {
        pm.limb([[11, 4], [10, 15], [11, 25]], [6.5, 4.6, 4], 'fur');
      } else {
        pm.ellipse(11, 8, 8, 8, 'fur');
        pm.limb([[11, 10], [13, 18], [10, 25]], [5.5, 4, 4], 'fur');
      }
      pm.ellipse(11, 26, 5.5, 3, 'fur', { lum: -0.1 });
      for (var k = 0; k < 3; k++) pm.spike(8 + k * 3, 27, 10 + k * 3.5, 29, 1, 'bone');
      return S(pm, 11, 5);
    }
    G.legF = leg(true); G.legB = leg(false);
    G.legFfar = darker(G.legF, 0.35); G.legBfar = darker(G.legB, 0.35);

    var tail = new HC.PixMap(34, 22);
    tail.limb([[3, 9], [12, 11], [22, 12]], [5, 4, 3.4], 'fur');
    tail.ellipse(25, 12, 6, 5.5, 'moss');
    for (var j = 0; j < 4; j++) { var a = -1.9 + j * 0.9; tail.spike(25 + Math.cos(a) * 4, 12 + Math.sin(a) * 4, 25 + Math.cos(a) * 9, 12 + Math.sin(a) * 9, 1.6, 'ivory'); }
    G.tail = S(tail, 3, 9);
    return G;
  }

  // ===================================================== CINDERWING VHARROK
  function vharrok() {
    var V = {};
    function body() {
      var pm = new HC.PixMap(60, 44);
      pm.ellipse(30, 24, 21, 14, 'charcoal', { g: 1 });
      pm.ellipse(40, 20, 12, 11, 'charcoal', { g: 1 });
      pm.ellipse(30, 31, 16, 6, 'ember', { clipTo: HC.Ramps.charcoal.id, flat: 0.55 });
      pm.tint(function (x, y) { return y > 27 && (x % 4 === 0); }, -0.35);
      for (var i = 0; i < 6; i++) pm.spike(16 + i * 5, 12 - (i > 1 && i < 4 ? 1 : 0), 13 + i * 5, 6 - (i % 2), 1.6, 'charcoal');
      // glowing cracks
      pm.pxs([[24, 18], [25, 19], [26, 19], [27, 20], [36, 15], [37, 16], [37, 17], [20, 24], [21, 25]], '#ff9030');
      return S(pm, 30, 26);
    }
    V.body = body();

    var neck = new HC.PixMap(16, 16);
    neck.ellipse(8, 8, 6.5, 6.5, 'charcoal');
    neck.ellipse(8, 11, 4, 2.5, 'ember', { clipTo: HC.Ramps.charcoal.id, flat: 0.5 });
    V.neck = S(neck, 8, 8);

    function head(broken) {
      var pm = new HC.PixMap(46, 32);
      if (!broken) {
        pm.limb([[12, 12], [6, 7], [1, 5]], [2.8, 2, 0.5], 'ember');
        pm.limb([[14, 10], [10, 3], [6, 1]], [2.6, 1.8, 0.5], 'ember');
      } else {
        pm.limb([[12, 12], [8, 9]], [2.8, 2.3], 'ember');
        pm.limb([[14, 10], [12, 6]], [2.6, 2.1], 'ember');
        pm.pxs([[8, 8], [12, 5]], '#4a0c08');
      }
      pm.ellipse(16, 15, 9, 8, 'charcoal', { g: 1 });
      pm.tube(17, 15, 36, 17, 6.5, 4, 'charcoal', { g: 1 });
      pm.spike(30, 13, 34, 10, 1.5, 'charcoal');
      pm.tube(14, 11, 26, 12, 1.8, 1.2, 'charcoal', { lum: 0.15 });
      pm.px(23, 14, '#ffe060'); pm.px(24, 14, '#ff9030'); pm.px(23, 15, '#ff4010');
      pm.pxs([[37, 16], [38, 17]], '#ff9030');
      return S(pm, 16, 15);
    }
    V.head = head(false); V.headBroken = head(true);

    var jaw = new HC.PixMap(28, 12);
    jaw.tube(3, 5, 23, 6, 3.6, 2.2, 'charcoal');
    jaw.tube(5, 3, 21, 3, 1.5, 1, 'lava', { g: 9, flat: 0.8 });
    for (var t = 0; t < 4; t++) jaw.spike(8 + t * 4, 3, 8 + t * 4, 0.5, 0.9, 'bone');
    V.jaw = S(jaw, 3, 5);

    function wing(broken) {
      var pm = new HC.PixMap(74, 52);
      // shoulder at (8,40). fingers fan out up/right
      var sx = 8, sy = 40;
      var tips = [[30, 4], [50, 6], [66, 16], [70, 30]];
      var elbow = [26, 22];
      // membrane panels
      var pts = [[sx, sy], elbow].concat(tips).concat([[54, 40], [36, 44], [sx + 4, sy + 4]]);
      pm.poly([[sx, sy], elbow, tips[0], [38, 14], tips[1], [56, 19], tips[2], [62, 30], tips[3], [54, 38], [38, 42], [20, 44], [sx + 2, sy + 4]], 'membrane', { round: 0.25 });
      pm.tint(function (x, y) { return (x + y) % 7 === 0; }, -0.12);
      // bones
      pm.tube(sx, sy, elbow[0], elbow[1], 3, 2.4, 'charcoal', { g: 5 });
      tips.forEach(function (tp) { pm.tube(elbow[0], elbow[1], tp[0], tp[1], 1.8, 0.8, 'charcoal', { g: 5 }); });
      pm.spike(elbow[0], elbow[1], elbow[0] - 4, elbow[1] - 6, 1.6, 'bone');
      if (broken) {
        pm.eraseEllipse(44, 24, 5, 4); pm.eraseEllipse(58, 32, 4, 3);
        pm.erasePoly([[30, 40], [40, 32], [46, 42], [36, 46]]);
        pm.eraseEllipse(52, 14, 3, 3);
        pm.tube(elbow[0], elbow[1], tips[1][0], tips[1][1], 1.8, 0.8, 'charcoal', { g: 5 });
      }
      return S(pm, sx, sy);
    }
    V.wing = wing(false); V.wingBroken = wing(true);
    V.wingFar = darker(V.wing, 0.4); V.wingFarBroken = darker(V.wingBroken, 0.4);

    var leg = new HC.PixMap(24, 30);
    leg.ellipse(12, 9, 8, 8, 'charcoal');
    leg.limb([[12, 12], [15, 19], [11, 25]], [4.5, 3, 2.8], 'charcoal');
    for (var k = 0; k < 3; k++) leg.spike(8 + k * 3, 26, 9 + k * 4, 29, 1, 'bone');
    V.leg = S(leg, 12, 6);
    V.legFar = darker(V.leg, 0.4);

    V.tailSeg = [7, 6, 5, 4.2, 3.5, 3].map(function (r) {
      var pm = new HC.PixMap(Math.ceil(r * 2 + 4), Math.ceil(r * 2 + 4));
      var c = r + 2;
      pm.ellipse(c, c, r, r, 'charcoal');
      pm.spike(c, c - r + 1, c - 1, c - r - 1.5 < 0.5 ? 0.5 : c - r - 1.5, 1, 'charcoal');
      return S(pm, c, c);
    });
    var tip = new HC.PixMap(26, 16);
    tip.poly([[2, 8], [10, 2], [24, 6], [14, 9], [24, 12], [10, 14]], 'gold', { round: 0.3 });
    tip.ellipse(4, 8, 3.2, 3.2, 'charcoal');
    V.tailTip = S(tip, 4, 8);
    return V;
  }

  // ===================================================== DUNEMAW SERPENT
  function dunemaw() {
    var D = {};
    function head(broken) {
      var pm = new HC.PixMap(50, 40);
      // horns sweeping back
      if (!broken) {
        pm.limb([[16, 10], [8, 5], [1, 6]], [3, 2, 0.6], 'bone');
        pm.limb([[16, 30], [8, 35], [1, 34]], [3, 2, 0.6], 'bone');
      } else {
        pm.limb([[16, 10], [11, 7]], [3, 2.5], 'bone');
        pm.limb([[16, 30], [8, 35], [1, 34]], [3, 2, 0.6], 'bone');
      }
      pm.ellipse(20, 20, 14, 13, 'sandscale', { g: 1 });
      pm.ellipse(32, 20, 12, 10, 'sandscale', { g: 1 });
      pm.ellipse(22, 20, 9, 4, 'teal', { clipTo: HC.Ramps.sandscale.id, round: 0.6 });
      pm.tint(function (x, y) { return (x % 5 === 0 && y % 4 === 1); }, -0.3);
      // eyes on both sides (top-down)
      pm.ellipse(28, 11, 2.2, 1.8, 'teal', { flat: 0.95 }); pm.px(29, 11, '#10101a');
      pm.ellipse(28, 29, 2.2, 1.8, 'teal', { flat: 0.95 }); pm.px(29, 29, '#10101a');
      // maw ridge
      pm.tube(40, 13, 43, 20, 1.6, 1.6, 'sandscale', { lum: 0.15 });
      pm.tube(40, 27, 43, 20, 1.6, 1.6, 'sandscale', { lum: 0.15 });
      if (broken) pm.pxs([[10, 8], [11, 7], [12, 7]], '#5a3018');
      return S(pm, 20, 20);
    }
    D.head = head(false); D.headBroken = head(true);

    function mandible(broken) {
      var pm = new HC.PixMap(22, 12);
      pm.limb([[2, 6], [10, 5], [18, 8]], [3, 2.4, 0.8], 'sandscale');
      if (!broken) { pm.spike(8, 7, 9, 10.5, 1.2, 'bone'); pm.spike(13, 7, 14, 10.5, 1.2, 'bone'); pm.spike(17, 8, 20, 10, 1.1, 'bone'); }
      else pm.spike(8, 7, 9, 9, 1.2, 'bone');
      return S(pm, 2, 6);
    }
    D.mand = mandible(false); D.mandBroken = mandible(true);

    D.seg = [12, 11, 10, 9, 8, 7, 6, 5].map(function (r, i) {
      var sz = Math.ceil(r * 2 + 4), c = sz / 2;
      var pm = new HC.PixMap(sz, sz);
      pm.ellipse(c, c, r, r, 'sandscale');
      pm.ellipse(c, c, r * 0.45, r * 0.85, 'teal', { clipTo: HC.Ramps.sandscale.id, round: 0.7 });
      pm.tint(function (x, y) { return (x + y + i) % 4 === 0; }, -0.18);
      return S(pm, c, c);
    });
    function sail(broken) {
      var pm = new HC.PixMap(24, 28);
      pm.poly([[2, 26], [5, 8], [10, 2], [14, 6], [20, 4], [22, 26]], 'teal', { round: 0.3 });
      pm.tube(6, 26, 10, 3, 1, 0.6, 'bone'); pm.tube(14, 26, 18, 5, 1, 0.6, 'bone');
      pm.tint(function (x, y) { return (x * 2 + y) % 6 === 0; }, -0.15);
      if (broken) { pm.erasePoly([[8, 0], [24, 0], [24, 14], [16, 16], [12, 10]]); pm.eraseEllipse(6, 12, 2.5, 3); }
      return S(pm, 12, 26);
    }
    D.sail = sail(false); D.sailBroken = sail(true);

    function rattle(broken) {
      var pm = new HC.PixMap(30, 16);
      var n = broken ? 2 : 5;
      for (var i = 0; i < n; i++) pm.ellipse(5 + i * 5, 8, 4.2 - i * 0.3, 5.5 - i * 0.4, 'gold', { round: 0.8 });
      if (broken) pm.pxs([[13, 6], [14, 7], [13, 8], [14, 9]], '#5a3410');
      return S(pm, 4, 8);
    }
    D.rattle = rattle(false); D.rattleBroken = rattle(true);
    return D;
  }

  MA.build = function () {
    MA.grawl = grawl();
    MA.vharrok = vharrok();
    MA.dunemaw = dunemaw();
  };
})();
