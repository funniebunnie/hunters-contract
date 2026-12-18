'use strict';
// ---------------------------------------------------------------------------
// art.js - hunter sprites (hand-drawn pixel rows + armour palette swaps),
// weapons, item icons, props, small monsters, camp scenery.
// ---------------------------------------------------------------------------
(function () {
  var Art = {};
  HC.Art = Art;
  var mix = HC.colorMix;

  var dynCache = {};
  HC.rampFrom = function (hex) {
    if (dynCache[hex]) return dynCache[hex];
    var r = HC.defRamp('dyn_' + hex, [mix(hex, '#0a0814', 0.68), mix(hex, '#0a0814', 0.4), hex, mix(hex, '#ffffff', 0.35), mix(hex, '#ffffff', 0.72)]);
    dynCache[hex] = r;
    return r;
  };

  // ------------------------------------------------------------- hunter
  var ARMOR_PAL = {
    leather: { h: '#8a5a34', H: '#5a3820', k: '#c08e58', a: '#7a5a3a', A: '#4e3420', q: '#a88052', l: '#5c4a3a', L: '#3a2a20', r: '#c83a3a', R: '#7a1c24' },
    thorn:   { h: '#4e7a2e', H: '#2c4a1a', k: '#8ab44a', a: '#5e7030', A: '#34421a', q: '#92a846', l: '#4a5a26', L: '#2c3818', r: '#e8c040', R: '#8a6a18' },
    ember:   { h: '#b83a1c', H: '#6a1c10', k: '#f47a34', a: '#8e2a1a', A: '#4e1410', q: '#d45c2a', l: '#6e2a1c', L: '#401410', r: '#f8d040', R: '#a07018' },
    dune:    { h: '#d4b070', H: '#8a6a3a', k: '#f8e0a8', a: '#c49a5a', A: '#7a5a2e', q: '#eccc8c', l: '#a08050', L: '#64482a', r: '#3cb0a4', R: '#1e6a64' },
    rime:    { h: '#cfe6ff', H: '#7a9ac0', k: '#ffffff', a: '#a8c8e8', A: '#5e7ea4', q: '#e0f0ff', l: '#7a90b0', L: '#4a5e7c', r: '#9fd4ff', R: '#4a7aa8' },
    mire:    { h: '#5e8a4e', H: '#34502c', k: '#a8c870', a: '#4e7a44', A: '#2a4426', q: '#8aac5e', l: '#46623a', L: '#283c24', r: '#c8e050', R: '#6a8a20' },
    storm:   { h: '#4a5a9a', H: '#2c3668', k: '#c8d4f0', a: '#55649e', A: '#2e3866', q: '#8fa4e8', l: '#3e4a7a', L: '#252e52', r: '#ffe860', R: '#a08a20' }
  };
  var BASE_PAL = { o: '#1a1220', s: '#f2c090', S: '#c07850', e: '#2a1830', w: '#4a2c18', W: '#d8a838' };

  var FRONT = [
    '.....ooo', '...oohhh', '..ohhkhh', '..ohkhhh', '.ohhhhhh', '.oHHHHHH',
    '.oHsssss', '.oSsesss', '.oSsesss', '..oSssss', '...oSSss',
    '..ooaaRr', '.oqaaaRr', '.oaqaaRr', '.osaaaaa', '..oAwwWw', '..oAaaaa'
  ];
  var BACK = [
    '.....ooo', '...oohhh', '..ohhkhh', '..ohkhhh', '.ohhhhhh', '.ohhhhhh',
    '.oHhhhhh', '.oHHhhhh', '.oHHHhhh', '..oHHHHh', '...oHHHH',
    '..ooaaaR', '.oqaaaRr', '.oaqaaRr', '.osaaaRr', '..oAwwRw', '..oAaaaa'
  ];
  var SIDE = [
    '......oooo......', '....oohhhhoo....', '...ohhkhhhhho...', '...ohkhhhhhhho..', '..ohhhhhhhhhho..',
    '..oHHHHHHHHHHHo.', '..oHHHHHHssssso.', '..oHHHHHssseso..', '..oHHHHHssseso..', '...oHHHSsssso...',
    '....oHHHSSso....', '....ooaaaaRo....', '...oRaqaaaRo....', '..oRRaaqaasso...', '...oRaaaaasso...',
    '....oAwwwwWo....', '....oAaaaaao....'
  ];
  var LEGS = {
    front: [
      ['...ollo..ollo...', '...oLLo..oLLo...', '...oooo..oooo...'],
      ['...ollo..ollo...', '...oLLo..oooo...', '...oooo.........'],
      ['...ollo..ollo...', '...oooo..oLLo...', '.........oooo...']
    ],
    side: [
      ['.....olllo......', '.....oLLLo......', '.....ooooo......'],
      ['....ollo.ollo...', '...oLLo...oLLo..', '...ooo.....ooo..'],
      ['.....ollllo.....', '.....oLLoLo.....', '.....oooooo.....']
    ]
  };

  function mirrorRows(rows) { return rows.map(function (r) { return r + r.split('').reverse().join(''); }); }
  function pad16(rows) { return rows.map(function (r) { while (r.length < 16) r += '.'; return r.slice(0, 16); }); }

  var hunterCache = {};
  // dir: 'down','up','side'; frame 0..2
  Art.hunter = function (sets, dir, frame) {
    var key = sets.helm + sets.mail + sets.legs + dir + frame;
    if (hunterCache[key]) return hunterCache[key];
    var pal = Object.assign({}, BASE_PAL);
    var ph = ARMOR_PAL[sets.helm], pm = ARMOR_PAL[sets.mail], pl = ARMOR_PAL[sets.legs];
    pal.h = ph.h; pal.H = ph.H; pal.k = ph.k;
    pal.a = pm.a; pal.A = pm.A; pal.q = pm.q; pal.r = pm.r; pal.R = pm.R;
    pal.l = pl.l; pal.L = pl.L;
    var body, legs;
    if (dir === 'side') { body = pad16(SIDE); legs = LEGS.side[frame]; }
    else { body = mirrorRows(dir === 'up' ? BACK : FRONT); legs = LEGS.front[frame]; }
    var rows = body.concat(legs);
    var cv = HC.pad(HC.fromRows(rows, pal), 1);
    var s = HC.sprite(cv, 9, 21);
    hunterCache[key] = s;
    return s;
  };

  // ------------------------------------------------------------- weapons
  var ELEM_COL = { none: '#c4cede', venom: '#9cd45a', fire: '#ff8a30', thunder: '#88e0ff' };
  var wepCache = {};
  Art.weapon = function (type, elem) {
    var key = type + (elem || 'none');
    if (wepCache[key]) return wepCache[key];
    var ec = HC.rampFrom(ELEM_COL[elem || 'none']);
    var pm, s;
    if (type === 'blades') {
      pm = new HC.PixMap(18, 9);
      pm.tube(2, 4.5, 5, 4.5, 1.5, 1.5, 'wood');
      pm.rect(5, 2, 2, 5, 'gold');
      pm.poly([[7, 3], [15, 3.2], [17, 4.5], [15, 5.8], [7, 6]], elem ? ec : 'steel', { round: 0.4 });
      pm.pxs([[9, 3], [11, 3], [13, 4]], '#ffffff');
      s = HC.sprite(pm.bake(), 3, 4.5);
    } else if (type === 'lance') {
      // long tapered lance with a hand guard
      pm = new HC.PixMap(34, 9);
      pm.tube(1, 4.5, 14, 4.5, 1.3, 1.3, 'wood');
      pm.poly([[9, 1], [12, 2.5], [12, 6.5], [9, 8]], 'gold', { round: 0.3 });
      pm.poly([[12, 3], [31, 4], [33.5, 4.5], [31, 5], [12, 6]], elem ? ec : 'steel', { round: 0.3 });
      pm.pxs([[16, 4], [20, 4], [24, 4], [28, 4]], '#ffffff');
      s = HC.sprite(pm.bake(), 6, 4.5);
    } else if (type === 'hammer') {
      pm = new HC.PixMap(26, 16);
      pm.tube(2, 8, 17, 8, 1.4, 1.4, 'wood');
      pm.rect(15, 1.5, 9, 13, elem ? ec : 'steel', { round: 0.8 });
      pm.rect(14, 3.5, 2, 9, 'gold');
      pm.rect(23, 4, 2, 8, 'steel');
      s = HC.sprite(pm.bake(), 4, 8);
    } else {
      pm = new HC.PixMap(12, 26);
      var pts = [];
      for (var i = 0; i <= 10; i++) { var t = i / 10, a = (t - 0.5) * 2.2; pts.push([3 + Math.cos(a) * 6, 13 + Math.sin(a) * 11]); }
      pm.limb(pts, [1, 1.3, 1.5, 1.6, 1.7, 1.8, 1.7, 1.6, 1.5, 1.3, 1], elem ? ec : 'wood');
      pm.rect(7, 11, 3, 4, 'gold');
      var bake = pm.bake();
      bake.ctx.fillStyle = '#e8e8f0';
      bake.ctx.fillRect(4, 3, 1, 20);
      s = HC.sprite(bake, 5, 13);
    }
    wepCache[key] = s;
    return s;
  };
  Art.arrow = (function () {
    var c = HC.fromRows(['.......w..', 'WWWWWWWss>', '.......w..'], { W: '#b47c48', s: '#c4cede', '>': '#f4f8ff', w: '#e8e8f0' });
    return HC.sprite(c, 5, 1.5);
  })();

  // ------------------------------------------------------------- icons
  var iconCache = {};
  Art.icon = function (kind, col) {
    var key = kind + col;
    if (iconCache[key]) return iconCache[key];
    var r = HC.rampFrom(col || '#aaaaaa');
    var pm = new HC.PixMap(14, 14);
    switch (kind) {
      case 'ore': pm.poly([[2, 9], [4, 4], [8, 2], [12, 5], [12, 10], [7, 12], [3, 12]], 'rock'); pm.pxs([[6, 5], [9, 7], [5, 9]], col); pm.px(7, 4, '#ffffff'); break;
      case 'bone': pm.tube(3, 10, 10, 4, 1.4, 1.4, 'bone'); pm.ellipse(2.5, 10, 1.8, 1.8, 'bone'); pm.ellipse(3.5, 11.5, 1.8, 1.8, 'bone'); pm.ellipse(10.5, 3.5, 1.8, 1.8, 'bone'); pm.ellipse(11.5, 5, 1.8, 1.8, 'bone'); break;
      case 'hide': pm.poly([[2, 4], [6, 2], [11, 3], [12, 8], [10, 12], [5, 11], [2, 9]], r); pm.tint(function (x, y) { return (x + y * 2) % 5 === 0; }, -0.2); break;
      case 'tusk': pm.limb([[3, 12], [5, 8], [8, 5], [12, 3]], [2.2, 2, 1.5, 0.5], r); break;
      case 'quill': pm.spike(2, 12, 12, 2, 2, r); pm.spike(5, 12, 11, 5, 1.2, r); break;
      case 'gem': pm.poly([[7, 1], [12, 5], [7, 13], [2, 5]], r, { round: 0.3 }); pm.px(5, 4, '#ffffff'); pm.px(6, 3, '#ffffff'); break;
      case 'scale': pm.ellipse(7, 7, 5, 5.5, r); pm.tint(function (x, y) { return y > 8 && (x + y) % 3 === 0; }, -0.25); break;
      case 'horn': pm.limb([[3, 12], [4, 7], [7, 4], [11, 2]], [2.5, 2.2, 1.5, 0.5], r); pm.spike(5, 9, 9, 8, 1, r); break;
      case 'blade': pm.poly([[2, 11], [9, 2], [12, 3], [6, 12]], r, { round: 0.3 }); break;
      case 'shell': pm.ellipse(7, 7, 5, 5, r); pm.ellipse(8, 6, 2.6, 2.6, r); pm.ellipse(8.5, 5.5, 1.2, 1.2, r); break;
      case 'potion':
        pm.ellipse(7, 9, 4.5, 4, 'teal'); pm.rect(5.5, 2, 3, 4, 'white'); pm.rect(5, 1, 4, 1.5, 'wood'); pm.px(5, 8, '#ffffff'); break;
      case 'coin': pm.ellipse(7, 7, 5, 5, 'gold'); pm.rect(6, 4, 2, 6, 'gold', { flat: 0.3 }); break;
      case 'blades': pm.tube(2, 12, 11, 3, 1.2, 1.2, 'steel'); pm.tube(3, 3, 12, 12, 1.2, 1.2, 'steel'); pm.rect(5, 8, 2, 2, 'gold'); pm.rect(8, 8, 2, 2, 'gold'); break;
      case 'hammer': pm.tube(2, 12, 9, 5, 1.1, 1.1, 'wood'); pm.poly([[6, 1], [12, 7], [9, 10], [3, 4]], col ? r : 'steel'); break;
      case 'bow': pm.limb([[4, 1], [8, 4], [9, 7], [8, 10], [4, 13]], [1, 1.3, 1.5, 1.3, 1], col ? r : 'wood'); pm.tube(4, 1, 4, 13, 0.4, 0.4, 'white'); break;
      case 'helm': pm.ellipse(7, 7, 5.5, 5, r); pm.rect(1.5, 8, 11, 2.5, r, { lum: -0.3 }); pm.rect(5, 9, 4, 3, 'ink'); break;
      case 'mail': pm.poly([[2, 3], [5, 2], [9, 2], [12, 3], [11, 7], [10, 12], [4, 12], [3, 7]], r); pm.rect(4, 9, 6, 1.5, 'wood'); break;
      case 'legs': pm.rect(3, 2, 3.5, 9, r); pm.rect(7.5, 2, 3.5, 9, r); pm.rect(2, 10, 5, 3, 'wood'); pm.rect(7, 10, 5, 3, 'wood'); break;
      case 'star': pm.poly([[7, 1], [9, 5], [13, 5.5], [10, 8.5], [11, 13], [7, 10.5], [3, 13], [4, 8.5], [1, 5.5], [5, 5]], 'gold', { round: 0.3 }); break;
      case 'skull': pm.ellipse(7, 6, 5, 4.5, 'bone'); pm.rect(4.5, 9, 5, 3, 'bone'); pm.ellipse(5, 6.5, 1.2, 1.4, 'ink'); pm.ellipse(9, 6.5, 1.2, 1.4, 'ink'); break;
      case 'knife': pm.tube(2, 12, 5, 9, 1.2, 1.2, 'wood'); pm.poly([[5, 8], [12, 1], [12, 3], [7, 10]], 'steel', { round: 0.3 }); break;
      default: pm.ellipse(7, 7, 5, 5, r);
    }
    var s = HC.sprite(pm.bake(), 7, 7);
    iconCache[key] = s;
    return s;
  };
  Art.matIcon = function (id) { var m = HC.Data.mats[id]; return Art.icon(m.icon, m.col); };
  Art.weaponIcon = function (wid) {
    var w = HC.Data.weapons[wid];
    return Art.icon(w.type, w.elem ? ELEM_COL[w.elem] : null);
  };
  Art.armorIcon = function (aid) {
    var a = HC.Data.armor[aid];
    return Art.icon(a.slot, ARMOR_PAL[HC.Data.sets[a.set].pal].a);
  };

  // ------------------------------------------------------------- props
  var props = {};
  Art.props = props;
  function prop(name, w, h, fn, ox, oy, opts) {
    var pm = new HC.PixMap(w, h);
    fn(pm);
    props[name] = HC.sprite(pm.bake(opts), ox !== undefined ? ox : w / 2, oy !== undefined ? oy : h - 2);
  }

  Art.buildProps = function () {
    var R = HC.rng(77);
    // --- forest
    for (var v = 0; v < 3; v++) {
      (function (v) {
        prop('tree' + v, 46, 60, function (pm) {
          pm.limb([[23, 58], [23, 44], [22 + v, 34]], [4.5, 3.6, 3], 'wood');
          pm.tube(23, 54, 15, 58, 2, 1, 'wood'); pm.tube(23, 54, 31, 58, 2, 1, 'wood');
          var blobs = [[23, 22, 16, 13], [13, 28, 10, 9], [33, 27, 10, 9], [17, 15, 10, 9], [30, 14, 10, 9], [23, 31, 13, 8]];
          blobs.forEach(function (b, i) { pm.ellipse(b[0] + (i % 2 ? v : -v), b[1], b[2], b[3], v === 2 ? 'leafdark' : 'leaf', { g: 7, round: 0.9 }); });
          pm.tint(function (x, y) { var n = Math.sin(x * 1.7 + y * 0.9 + v) + Math.cos(y * 1.3 - x * 0.5); return n > 1.2; }, -0.22);
          pm.tint(function (x, y) { var n = Math.sin(x * 2.3 - y * 1.1 + v * 2); return n > 0.93 && y < 24; }, 0.2);
        }, 23, 57);
      })(v);
    }
    prop('bush', 22, 15, function (pm) {
      pm.ellipse(7, 9, 6, 5, 'leaf', { g: 3 }); pm.ellipse(15, 9, 6, 5, 'leaf', { g: 3 }); pm.ellipse(11, 6, 7, 5, 'leaf', { g: 3 });
      pm.pxs([[6, 6], [14, 5], [17, 9]], '#f07a8a');
    }, 11, 13);
    prop('mush', 14, 13, function (pm) {
      pm.rect(3, 6, 2, 5, 'bone'); pm.ellipse(4, 5.5, 3.5, 2.5, 'mush');
      pm.rect(9, 5, 2.5, 6.5, 'bone'); pm.ellipse(10, 4.5, 4, 3, 'mush');
      pm.pxs([[9, 3], [11, 4], [3, 5]], '#fff0e0');
    }, 7, 11);
    prop('rock', 20, 15, function (pm) { pm.poly([[1, 13], [3, 6], [8, 2], [15, 3], [19, 9], [18, 13]], 'rock'); pm.tint(function (x, y) { return y < 6 && x > 6 && x < 12; }, 0.1); }, 10, 12);
    prop('stump', 18, 14, function (pm) { pm.rect(3, 4, 12, 8, 'wood'); pm.ellipse(9, 4.5, 6, 2.5, 'furlight'); pm.tube(3, 11, 0, 13, 1.5, 1, 'wood'); pm.tube(15, 11, 17, 13, 1.5, 1, 'wood'); }, 9, 12);
    prop('log', 34, 13, function (pm) { pm.tube(4, 7, 30, 6, 4.5, 4.5, 'wood'); pm.ellipse(30, 6, 3, 4.5, 'furlight'); pm.ellipse(10, 3, 3, 1.5, 'moss'); }, 17, 10);
    prop('fern', 16, 12, function (pm) { for (var i = 0; i < 5; i++) { var a = -2.6 + i * 0.55; pm.tube(8, 11, 8 + Math.cos(a) * 7, 11 + Math.sin(a) * 9, 1.4, 0.4, 'leaf'); } }, 8, 11);
    // --- volcano
    prop('spire', 26, 44, function (pm) {
      pm.poly([[2, 42], [6, 22], [10, 6], [14, 1], [17, 9], [21, 24], [25, 42]], 'basalt');
      pm.poly([[14, 42], [17, 30], [21, 34], [23, 42]], 'basalt', { lum: -0.1 });
      pm.tint(function (x, y) { return Math.abs(x - 12 - Math.sin(y * 0.4) * 2) < 0.6 && y > 18; }, 0.4);
    }, 13, 41);
    prop('crystal', 18, 22, function (pm) {
      pm.poly([[7, 20], [6, 8], [8, 1], [10, 8], [10, 20]], 'ember', { round: 0.3 });
      pm.poly([[3, 20], [2, 12], [4, 8], [6, 13], [6, 20]], 'ember', { round: 0.3 });
      pm.poly([[11, 20], [12, 11], [15, 7], [16, 13], [14, 20]], 'ember', { round: 0.3 });
      pm.ellipse(9, 20, 8, 2.5, 'basalt');
    }, 9, 20);
    prop('charred', 30, 40, function (pm) {
      pm.limb([[15, 38], [15, 24], [13, 12], [9, 4]], [3, 2.5, 1.8, 0.8], 'charcoal');
      pm.limb([[15, 24], [21, 16], [25, 10]], [1.8, 1.2, 0.6], 'charcoal');
      pm.limb([[14, 16], [8, 14], [5, 9]], [1.4, 1, 0.5], 'charcoal');
    }, 15, 38);
    prop('boulder', 24, 18, function (pm) { pm.ellipse(12, 10, 11, 7.5, 'basalt'); pm.tint(function (x, y) { return Math.abs((x * 0.7 + y) % 9 - 4) < 0.5; }, 0.35); }, 12, 15);
    prop('vent', 18, 10, function (pm) { pm.ellipse(9, 6, 8, 3.5, 'basalt'); pm.ellipse(9, 5.5, 4, 1.6, 'lava', { flat: 0.6 }); }, 9, 6);
    // --- desert
    prop('spinepalm', 22, 36, function (pm) {
      pm.limb([[11, 34], [11, 10]], [4, 3.5], 'cactus', { round: 0.9 });
      pm.limb([[11, 22], [5, 20], [4, 13]], [2.4, 2.2, 2], 'cactus');
      pm.limb([[11, 18], [17, 17], [18, 11]], [2.2, 2, 1.8], 'cactus');
      pm.tint(function (x, y) { return x === 11 || x === 9 || x === 13; }, -0.15);
      pm.pxs([[11, 8], [10, 8], [12, 9]], '#f07aa0');
    }, 11, 34);
    prop('mesa', 40, 30, function (pm) {
      pm.poly([[2, 28], [5, 10], [12, 4], [28, 3], [36, 9], [38, 28]], 'sand', { lum: -0.15 });
      pm.tint(function (x, y) { return y % 6 === 0; }, -0.18);
      pm.tint(function (x, y) { return y < 7; }, 0.15);
    }, 20, 27);
    prop('ribs', 44, 30, function (pm) {
      pm.tube(3, 26, 41, 24, 2.2, 2, 'bone');
      for (var i = 0; i < 5; i++) { var x = 8 + i * 7; pm.limb([[x, 25], [x - 2, 14], [x + 3, 4 + i]], [1.8, 1.6, 0.8], 'bone'); }
    }, 22, 26);
    prop('skull', 22, 16, function (pm) {
      pm.ellipse(10, 8, 8, 6, 'bone'); pm.poly([[14, 8], [21, 10], [20, 14], [13, 13]], 'bone');
      pm.ellipse(8, 8, 2, 2, 'ink'); pm.ellipse(13, 8, 1.6, 1.8, 'ink');
      pm.spike(5, 5, 1, 1, 1.5, 'bone');
    }, 11, 14);
    prop('shrub', 18, 12, function (pm) {
      for (var i = 0; i < 6; i++) { var a = -2.8 + i * 0.5; pm.tube(9, 11, 9 + Math.cos(a) * 8, 11 + Math.sin(a) * 9, 0.9, 0.4, 'wood'); }
    }, 9, 11);
    prop('sandrock', 22, 14, function (pm) { pm.poly([[1, 12], [4, 5], [10, 2], [17, 4], [21, 12]], 'sand', { lum: -0.25 }); }, 11, 11);

    // --- camp
    prop('tent', 64, 46, function (pm) {
      pm.poly([[4, 44], [30, 4], [56, 44]], 'red');
      pm.poly([[30, 4], [56, 44], [62, 42], [36, 4]], 'red', { lum: -0.25 });
      pm.poly([[22, 44], [30, 22], [38, 44]], 'ink');
      pm.tint(function (x, y) { return x % 8 === 0; }, -0.15);
      pm.tube(30, 2, 30, 6, 1, 1, 'wood');
      pm.pxs([[29, 1], [31, 1]], '#f8d860');
    }, 32, 44);
    prop('board', 34, 38, function (pm) {
      pm.rect(4, 14, 3, 23, 'wood'); pm.rect(27, 14, 3, 23, 'wood');
      pm.rect(1, 2, 32, 22, 'wood', { round: 0.4 });
      pm.rect(4, 5, 8, 9, 'bone', { flat: 0.8 }); pm.rect(14, 4, 7, 11, 'bone', { flat: 0.7 }); pm.rect(23, 6, 7, 8, 'bone', { flat: 0.85 });
      pm.pxs([[8, 5], [17, 4], [26, 6]], '#c83a3a');
    }, 17, 37);
    prop('anvil', 24, 16, function (pm) {
      pm.rect(8, 9, 8, 6, 'wood');
      pm.poly([[2, 3], [20, 3], [23, 5], [18, 8], [6, 8], [4, 5]], 'steel');
    }, 12, 15);
    prop('logs', 22, 10, function (pm) {
      pm.tube(3, 6, 19, 4, 2.4, 2.4, 'wood'); pm.tube(3, 3, 19, 7, 2.4, 2.4, 'wood');
    }, 11, 6);
  };

  // ------------------------------------------------------------- small monsters
  Art.small = {};
  Art.buildSmall = function () {
    function two(name, fn, ox, oy) {
      Art.small[name] = [0, 1].map(function (f) { var pm = new HC.PixMap(20, 16); fn(pm, f); return HC.sprite(pm.bake(), ox, oy); });
    }
    two('mossling', function (pm, f) {
      var sq = f ? 1 : 0;
      pm.ellipse(10, 10 + sq * 0.5, 7 + sq, 5 - sq * 0.5, 'moss');
      pm.tube(10, 5, 12, 1, 0.8, 0.5, 'wood');
      pm.ellipse(14, 2, 3, 1.6, 'leaf');
      pm.px(8, 9, '#10101a'); pm.px(12, 9, '#10101a'); pm.px(8, 8, '#ffffff');
    }, 10, 14);
    two('cindermite', function (pm, f) {
      for (var i = 0; i < 3; i++) { pm.tube(6 + i * 4, 11, 4 + i * 4 + f, 14, 0.7, 0.5, 'charcoal'); pm.tube(6 + i * 4, 11, 8 + i * 4 - f, 14, 0.7, 0.5, 'charcoal'); }
      pm.ellipse(10, 9, 7, 4.5, 'basalt');
      pm.tint(function (x, y) { return x === 10 || (y === 8 && x % 3 === 0); }, 0);
      pm.pxs([[10, 6], [10, 7], [10, 8], [7, 8], [13, 8]], '#ff9030');
      pm.ellipse(17, 10, 2.6, 2.4, 'charcoal');
      pm.px(18, 9, '#ffe060');
    }, 10, 13);
    two('skitter', function (pm, f) {
      for (var i = 0; i < 3; i++) { pm.tube(7 + i * 3, 10, 2 + i * 2, 13 - f, 0.7, 0.5, 'sandscale'); pm.tube(9 + i * 3, 10, 14 + i * 2, 13 - (1 - f), 0.7, 0.5, 'sandscale'); }
      pm.ellipse(10, 9, 6, 4, 'sandscale');
      pm.ellipse(3, 6 - f, 2.5, 2, 'sandscale'); pm.ellipse(17, 6 - (1 - f), 2.5, 2, 'sandscale');
      pm.px(8, 6, '#10101a'); pm.px(12, 6, '#10101a');
    }, 10, 13);
  };
})();
