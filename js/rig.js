'use strict';
// ---------------------------------------------------------------------------
// rig.js - the hero as a paper-doll bone rig. One animated body; each armour
// slot swaps only its own parts (helm -> head, mail -> torso + upper arms,
// gloves -> forearms, legs -> thighs + shins). Bosses, partners and mobs keep
// the pose-frame system in js/anim.js.
//
// Art: assets/rig/<variant>_<part>.png, variant = base | leather | thorn | ember | dune,
// part = head | torso | upperarm | forearm | thigh | shin, all cut from one A-pose
// (three-quarter view, facing right), near-side limbs only. assets/rig/hero.json:
//   { "facing": "right",
//     "parts": {                     // per part, or per image as "<variant>_<part>"
//       "torso":    { "pivot": [x,y], "joints": { "neck": [x,y], "shoulder": [x,y], "hip": [x,y],
//                                                 "shoulder_far": [x,y], "hip_far": [x,y] } },
//       "head":     { "pivot": [x,y] },            // pivot = the neck joint
//       "upperarm": { "pivot": [x,y], "child": [x,y] },   // shoulder -> elbow
//       "forearm":  { "pivot": [x,y], "child": [x,y] },   // elbow -> hand grip (weapon goes here)
//       "thigh":    { "pivot": [x,y], "child": [x,y] },   // hip -> knee
//       "shin":     { "pivot": [x,y], "child": [x,y] } }, // knee -> sole contact point
//     "rest": { "upperarm": 6, "forearm": -8, ... },     // degrees, clockwise, from the art pose
//     "restFar": { ... },                                 // optional, far limbs
//     "z": ["uaF","faF","thF","shF","shN","thN","torso","head","uaN","faN"] }   // optional
// Torso pivot = the pelvis (the rig's root). Missing *_far joints sit a little behind the
// near ones. The far arm / leg reuse the near image darkened ~25%, drawn behind the torso.
// Directions: images are keyed by direction internally (only 'side' for now, mirrored for
// left); 4/8-way sets would add <variant>_<part>_<dir>.png and per-dir clips.
// Until the art lands a placeholder of capsules in each set's colours stands in.
// ---------------------------------------------------------------------------
(function () {
  var D2R = Math.PI / 180;
  var R = { PARTS: ['head', 'torso', 'upperarm', 'forearm', 'thigh', 'shin'], VARIANTS: ['base', 'leather', 'thorn', 'ember', 'dune'],
    img: {}, json: null, real: false, status: {}, cache: {} };
  HC.Rig = R;
  R.SLOT_OF = { head: 'helm', torso: 'mail', upperarm: 'mail', forearm: 'gloves', thigh: 'legs', shin: 'legs' };

  // bones: parent 'root' = the pelvis. down: hangs below its joint (limbs), so authored
  // angles are flipped to keep "positive = swing forward" for every bone.
  R.BONES = [
    { id: 'torso', part: 'torso', parent: 'root', joint: 'pelvis' },
    { id: 'head', part: 'head', parent: 'torso', joint: 'neck' },
    { id: 'uaN', part: 'upperarm', parent: 'torso', joint: 'shoulder', down: true },
    { id: 'faN', part: 'forearm', parent: 'uaN', joint: 'child', down: true },
    { id: 'uaF', part: 'upperarm', parent: 'torso', joint: 'shoulder_far', down: true, far: true },
    { id: 'faF', part: 'forearm', parent: 'uaF', joint: 'child', down: true, far: true },
    { id: 'thN', part: 'thigh', parent: 'root', joint: 'hip', down: true },
    { id: 'shN', part: 'shin', parent: 'thN', joint: 'child', down: true },
    { id: 'thF', part: 'thigh', parent: 'root', joint: 'hip_far', down: true, far: true },
    { id: 'shF', part: 'shin', parent: 'thF', joint: 'child', down: true, far: true }
  ];
  R.BONE = {}; R.BONES.forEach(function (b) { R.BONE[b.id] = b; });
  R.Z = ['uaF', 'faF', 'thF', 'shF', 'shN', 'thN', 'torso', 'head', 'uaN', 'faN'];

  // ------------------------------------------------------------ matrices
  function mul(m, n) {
    return [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
      m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
  }
  function tr(m, x, y) { return mul(m, [1, 0, 0, 1, x, y]); }
  function rot(m, r) { var c = Math.cos(r), s = Math.sin(r); return mul(m, [c, s, -s, c, 0, 0]); }
  function ap(m, x, y) { return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]; }
  R.apply = ap;

  // ------------------------------------------------------------ placeholder parts
  var PAL = {
    base:    { a: '#e8e2d6', A: '#b8b0a4', k: '#ffffff', q: '#d8cfc0', l: '#4c4c5e', L: '#2e2e3c', h: null, g: null, b: '#6a4a30' },
    leather: { a: '#7a5a3a', A: '#4e3420', k: '#c08e58', q: '#a88052', l: '#5c4a3a', L: '#3a2a20', h: '#8a5a34', g: '#8a6040', b: '#5a3a22' },
    thorn:   { a: '#5e7030', A: '#34421a', k: '#8ab44a', q: '#92a846', l: '#4a5a26', L: '#2c3818', h: '#4e7a2e', g: '#6a8a34', b: '#3a4a1c' },
    ember:   { a: '#b83a1c', A: '#6a1c10', k: '#f8c040', q: '#d45c2a', l: '#8e2a1a', L: '#4e1410', h: '#d0a030', g: '#e0a838', b: '#6a2a14' },
    dune:    { a: '#c49a5a', A: '#7a5a2e', k: '#f8e0a8', q: '#3cb0a4', l: '#6e7a3a', L: '#46502a', h: '#3cb0a4', g: '#8a6a3a', b: '#7a5a34' },
    rime:    { a: '#a8c8e8', A: '#5e7ea4', k: '#ffffff', q: '#9fd4ff', l: '#7a90b0', L: '#4a5e7c', h: '#cfe6ff', g: '#c0d8f0', b: '#5e7ea4' },
    mire:    { a: '#4e7a44', A: '#2a4426', k: '#a8c870', q: '#c8e050', l: '#46623a', L: '#283c24', h: '#5e8a4e', g: '#6a8a4e', b: '#34502c' },
    storm:   { a: '#55649e', A: '#2e3866', k: '#c8d4f0', q: '#ffe860', l: '#3e4a7a', L: '#252e52', h: '#8fa4e8', g: '#6a7ab0', b: '#2e3866' }
  };
  var SKIN = '#f6cfa4', SKIN_D = '#d89a72', HAIR = '#8a4e24', HAIR_D = '#5a3014', INK = '#2a1a22';
  var RES = 4; // canvas px per rig unit
  function cap(x, x0, y0, x1, y1, r) { // capsule path
    var a = Math.atan2(y1 - y0, x1 - x0);
    x.beginPath(); x.arc(x0, y0, r, a + Math.PI / 2, a - Math.PI / 2); x.arc(x1, y1, r, a - Math.PI / 2, a + Math.PI / 2); x.closePath();
  }
  function ink(x, fill, lw) { x.fillStyle = fill; x.fill(); x.lineWidth = lw || 0.7; x.strokeStyle = INK; x.stroke(); }
  function shadeBack(x, col, w, h, frac) { // darker back (left) side, clipped to what's drawn
    x.save(); x.globalCompositeOperation = 'source-atop'; x.fillStyle = col; x.globalAlpha = 0.35; x.fillRect(0, 0, w * (frac || 0.4), h); x.restore();
  }
  function canvas(w, h, draw) {
    var c = HC.makeCanvas(w * RES, h * RES), x = c.ctx;
    x.scale(RES, RES); x.lineJoin = 'round'; x.lineCap = 'round';
    draw(x); return c;
  }
  function placeholder(v) {
    var p = PAL[v] || PAL.base, out = {}, isBase = v === 'base';
    out.torso = { c: canvas(26, 42, function (x) {
      x.fillStyle = SKIN; x.fillRect(11.5, 2, 4, 6); // neck
      x.beginPath(); x.moveTo(4, 10); x.quadraticCurveTo(12.5, 4.5, 21, 9); x.lineTo(21.5, 20); x.quadraticCurveTo(20, 30, 19, 37); x.lineTo(6.5, 37); x.quadraticCurveTo(3.5, 25, 4, 10); x.closePath();
      ink(x, p.a, 0.8); shadeBack(x, p.A, 26, 42, 0.45);
      if (!isBase) { x.beginPath(); x.moveTo(11, 9.5); x.quadraticCurveTo(18, 8, 20.5, 11); x.lineTo(20, 21); x.quadraticCurveTo(15, 23.5, 11, 21); x.closePath(); ink(x, p.k, 0.5); }
      else { x.strokeStyle = p.A; x.lineWidth = 0.6; x.beginPath(); x.moveTo(10, 7.5); x.quadraticCurveTo(13.5, 11, 17, 7.5); x.stroke(); }
      x.fillStyle = isBase ? '#5a4030' : p.L; x.fillRect(5.5, 29, 14.5, 3); x.fillStyle = p.k; x.fillRect(13, 29.2, 2.6, 2.6); // belt
    }), pivot: [12.5, 35], joints: { neck: [13.5, 6], shoulder: [14, 10.5], shoulder_far: [7.5, 11], hip: [14.5, 34], hip_far: [10, 34] } };
    out.head = { c: canvas(28, 30, function (x) {
      x.fillStyle = SKIN; x.fillRect(11, 21, 4.5, 8); // neck
      x.beginPath(); x.ellipse(14, 14, 8.6, 9.6, 0, 0, M.TAU); ink(x, SKIN, 0.8);
      x.fillStyle = SKIN_D; x.beginPath(); x.ellipse(10.5, 16, 1.6, 2.2, 0, 0, M.TAU); x.fill(); // ear
      // hair: spiky cap swept back
      x.beginPath(); x.moveTo(4.5, 17); x.quadraticCurveTo(2, 6, 10, 3.5); x.lineTo(9, 1); x.lineTo(14, 3); x.lineTo(17, 0.5); x.lineTo(19, 3.8);
      x.quadraticCurveTo(24.5, 6, 23.5, 12); x.lineTo(20, 9.5); x.lineTo(18.5, 12); x.lineTo(15.5, 9); x.lineTo(13, 11.5); x.lineTo(10.5, 9.5); x.quadraticCurveTo(9, 14, 9.5, 18); x.lineTo(7, 21); x.closePath();
      ink(x, HAIR, 0.8);
      x.fillStyle = HAIR_D; x.beginPath(); x.moveTo(5, 14); x.lineTo(8, 9); x.lineTo(8.5, 17); x.closePath(); x.fill();
      // eye + mouth
      x.fillStyle = INK; x.beginPath(); x.ellipse(19, 14.5, 1.25, 2.1, 0, 0, M.TAU); x.fill();
      x.fillStyle = '#4ac080'; x.beginPath(); x.ellipse(19.1, 15.2, 0.8, 1.1, 0, 0, M.TAU); x.fill();
      x.fillStyle = '#fff'; x.fillRect(18.5, 13.4, 0.7, 0.7);
      x.strokeStyle = '#b86a50'; x.lineWidth = 0.5; x.beginPath(); x.moveTo(19, 20); x.lineTo(20.5, 19.8); x.stroke();
      if (p.h) { // helm: a cap over the hair with a rim
        x.beginPath(); x.moveTo(4.5, 13); x.quadraticCurveTo(4, 2.5, 14, 2.5); x.quadraticCurveTo(23.5, 2.5, 23.8, 11); x.lineTo(19, 10); x.quadraticCurveTo(12, 8.5, 9, 12); x.lineTo(8, 16); x.closePath();
        ink(x, p.h, 0.8); shadeBack(x, p.A, 28, 30, 0.35);
        x.fillStyle = p.k; x.beginPath(); x.ellipse(15, 5.5, 2.2, 1.2, -0.3, 0, M.TAU); x.fill();
      }
    }), pivot: [13.2, 26.5] };
    out.upperarm = { c: canvas(11, 23, function (x) {
      cap(x, 5.5, 4, 5.5, 17, 3.3); ink(x, isBase ? SKIN : p.a, 0.7);
      if (isBase) { cap(x, 5.5, 4, 5.5, 8, 3.6); ink(x, p.a, 0.6); }
      else { x.beginPath(); x.ellipse(5.5, 4.5, 4.4, 3.8, 0, 0, M.TAU); ink(x, p.k, 0.7); shadeBack(x, p.A, 11, 23, 0.4); }
    }), pivot: [5.5, 4], child: [5.5, 17] };
    out.forearm = { c: canvas(11, 23, function (x) {
      cap(x, 5.5, 3, 5.5, 13, 2.9); ink(x, p.g || SKIN, 0.7);
      x.beginPath(); x.arc(5.5, 16, 3.1, 0, M.TAU); ink(x, p.g ? HC.colorMix(p.g, '#000000', 0.15) : SKIN, 0.7);
      if (p.g) { x.fillStyle = p.k; x.fillRect(2.4, 9.5, 6.2, 2.2); }
      shadeBack(x, p.g ? p.A : SKIN_D, 11, 23, 0.4);
    }), pivot: [5.5, 3], child: [5.5, 16] };
    out.thigh = { c: canvas(13, 28, function (x) {
      cap(x, 6.5, 4, 6.5, 22.5, 4.5); ink(x, p.l, 0.8); shadeBack(x, p.L, 13, 28, 0.4);
    }), pivot: [6.5, 4], child: [6.5, 22.5] };
    out.shin = { c: canvas(19, 31, function (x) {
      cap(x, 6.5, 3, 6.5, 20, 3.9); ink(x, p.l, 0.8);
      if (!isBase) { cap(x, 6.6, 7, 6.6, 18, 3.3); ink(x, p.k === '#ffffff' ? p.q : HC.colorMix(p.l, p.k, 0.35), 0.5); }
      x.beginPath(); HC.rrPath(x, 2, 19.5, 14.5, 6.5, 2.6); ink(x, p.b, 0.8);
      shadeBack(x, p.L, 19, 31, 0.3);
    }), pivot: [6.5, 3], child: [7.5, 26] };
    R.PARTS.forEach(function (pt) { var s = out[pt]; s.pivot = s.pivot.map(function (n) { return n * RES; }); if (s.child) s.child = s.child.map(function (n) { return n * RES; });
      if (s.joints) Object.keys(s.joints).forEach(function (k) { s.joints[k] = s.joints[k].map(function (n) { return n * RES; }); });
      s.dark = darken(s.c); s.ph = true; });
    return out;
  }
  function darken(c) {
    var d = HC.makeCanvas(c.width, c.height);
    d.ctx.drawImage(c, 0, 0);
    d.ctx.globalCompositeOperation = 'source-atop'; d.ctx.fillStyle = 'rgba(24,18,44,0.3)'; d.ctx.fillRect(0, 0, c.width, c.height);
    return d;
  }
  var PH = {};
  function ph(v) { return PH[v] || (PH[v] = placeholder(v)); }

  // ------------------------------------------------------------ loading the real parts
  function shrink(img, k) {
    var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
    var cur = img, cw = w, ch = h, tw = Math.max(1, Math.round(w * k)), th = Math.max(1, Math.round(h * k));
    while (cw / 2 >= tw && ch / 2 >= th) {
      var n = HC.makeCanvas(Math.round(cw / 2), Math.round(ch / 2)); n.ctx.imageSmoothingQuality = 'high';
      n.ctx.drawImage(cur, 0, 0, cw, ch, 0, 0, n.width, n.height); cur = n; cw = n.width; ch = n.height;
    }
    var o = HC.makeCanvas(tw, th); o.ctx.imageSmoothingQuality = 'high'; o.ctx.drawImage(cur, 0, 0, cw, ch, 0, 0, tw, th);
    return o;
  }
  R.load = function (cb) {
    var done = false; function fin() { if (!done) { done = true; build(); cb(); } }
    if (HC.DEBUG.noart) { fin(); return; }
    // packed builds list their rig files in assets/manifest.js; the dev tree tries them all
    var names = [];
    if (HC.RIG_FILES) names = HC.RIG_FILES.slice();
    else if (!HC.ASSET_FILES) R.VARIANTS.forEach(function (v) { R.PARTS.forEach(function (p) { names.push(v + '_' + p); }); });
    var left = names.length + 1;
    function one() { if (--left <= 0) fin(); }
    if (HC.RIG_JSON) { R.json = HC.RIG_JSON; one(); }
    else if (!HC.ASSET_FILES && window.fetch && location.protocol !== 'file:') {
      fetch(HC.Assets.base + 'rig/hero.json', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; })
        .then(function (j) { R.json = j; one(); }, function () { one(); });
    } else one();
    names.forEach(function (n) {
      var im = new Image();
      im.onload = function () { R.img[n] = im; R.status[n] = 'ok'; one(); };
      im.onerror = function () { R.status[n] = 'missing'; one(); };
      im.src = HC.Assets.base + 'rig/' + n + '.png';
    });
    setTimeout(fin, 6000);
  };
  // turn loaded images + hero.json into part specs (pivots in the stored canvas's pixels)
  var REAL = {};
  function build() {
    REAL = {};
    var j = R.json, names = Object.keys(R.img);
    if (!j || !j.parts || !names.length) return;
    var left = j.facing === 'left';
    function cfgFor(n, part) { return j.parts[n] || j.parts[part]; }
    // one scale for all parts, so the rest-pose hero is at most ~480 px tall in memory
    var k = 1;
    try { var tall = 0; names.forEach(function (n) { tall += R.img[n].naturalHeight || R.img[n].height || 0; }); tall = tall / names.length * 4.2; if (tall > 480) k = 480 / tall; } catch (e) {}
    if (j.maxHeight && j.height) k = Math.min(1, j.maxHeight / j.height);
    names.forEach(function (n) {
      var cut = n.lastIndexOf('_'), part = n.slice(cut + 1), cf = cfgFor(n, part);
      if (!cf || !cf.pivot) { R.status[n] = 'no pivot in hero.json'; return; }
      var im = R.img[n], w = im.naturalWidth || im.width, h = im.naturalHeight || im.height, c = k < 1 ? shrink(im, k) : (function () { var cc = HC.makeCanvas(w, h); cc.ctx.drawImage(im, 0, 0); return cc; })();
      var kk = c.width / w;
      function pt(p) { if (!p) return null; var x = p[0] * kk, y = p[1] * kk; return [left ? c.width - x : x, y]; }
      if (left) { var f = HC.makeCanvas(c.width, c.height); f.ctx.translate(c.width, 0); f.ctx.scale(-1, 1); f.ctx.drawImage(c, 0, 0); c = f; }
      var s = { c: c, dark: darken(c), pivot: pt(cf.pivot), child: pt(cf.child) };
      if (cf.joints) { s.joints = {}; Object.keys(cf.joints).forEach(function (q) { s.joints[q] = pt(cf.joints[q]); }); }
      REAL[n] = s;
    });
    R.real = Object.keys(REAL).length > 0;
  }
  // re-read R.json + R.img (tests, or art dropped in while running)
  R.rebuild = function () { REAL = {}; R.cache = {}; R.real = false; build(); return R.partStatus(); };
  R.active = function () { return R.real || !!HC.DEBUG.rig; };
  R.partStatus = function () {
    var ok = 0, n = 0; R.VARIANTS.forEach(function (v) { R.PARTS.forEach(function (p) { n++; if (REAL[v + '_' + p]) ok++; }); });
    return { ok: ok, n: n, real: R.real, json: !!R.json };
  };

  function spec(variant, part) {
    if (R.real) return REAL[(variant || 'base') + '_' + part] || REAL['base_' + part] || REAL['leather_' + part] || null;
    return ph(variant || 'base')[part];
  }

  // a rig for one combination of equipped sets {helm, mail, gloves, legs} (set ids or null)
  R.get = function (sets) {
    sets = sets || {};
    var key = [sets.helm, sets.mail, sets.gloves, sets.legs, R.real ? 'r' : 'p'].join('|');
    if (R.cache[key]) return R.cache[key];
    var rig = { spec: {}, rest: {}, z: R.Z };
    R.BONES.forEach(function (b) { rig.spec[b.id] = spec(sets[R.SLOT_OF[b.part]], b.part); });
    var j = R.real ? R.json : null;
    R.BONES.forEach(function (b) {
      var src = j && (b.far && j.restFar ? j.restFar : j.rest) || {};
      rig.rest[b.id] = src[b.id] !== undefined ? src[b.id] : src[b.part] || 0;
    });
    if (j && j.z) rig.z = j.z;
    var t = rig.spec.torso;
    if (t) {
      t.joints = t.joints || {};
      var J = t.joints, tw = t.c.width;
      if (!J.neck) J.neck = t.child || [t.pivot[0], t.c.height * 0.08];
      if (!J.shoulder) J.shoulder = [J.neck[0], J.neck[1] + t.c.height * 0.08];
      if (!J.hip) J.hip = [t.pivot[0], t.pivot[1]];
      if (!J.shoulder_far) J.shoulder_far = [J.shoulder[0] - tw * 0.16, J.shoulder[1] + 1];
      if (!J.hip_far) J.hip_far = [J.hip[0] - tw * 0.12, J.hip[1]];
    }
    // rest height (soles to head top), the unit the hero is scaled by
    var s0 = R.solve(rig, {});
    rig.height = Math.max(1, s0.b[3] - s0.b[1]);
    return (R.cache[key] = rig);
  };

  // ------------------------------------------------------------ pose solving
  // pose: per-bone angles (degrees, + = swing forward) and x, y (rig px; y + = down, added
  // after the feet are put on the ground), rot (whole body, degrees), aim (extra arm angle)
  R.solve = function (rig, pose) {
    var M = {}, root = rot(tr([1, 0, 0, 1, 0, 0], pose.x || 0, 0), (pose.rot || 0) * D2R), S = rig.spec, ts = S.torso;
    M.root = root;
    for (var i = 0; i < R.BONES.length; i++) {
      var b = R.BONES[i], sp = S[b.id];
      if (!sp || !M[b.parent] || (b.parent !== 'root' && !S[b.parent])) continue;
      var j;
      if (b.parent === 'root') j = b.joint === 'pelvis' || !ts ? [0, 0] : [ts.joints[b.joint][0] - ts.pivot[0], ts.joints[b.joint][1] - ts.pivot[1]];
      else {
        var ps = S[b.parent], jp = b.joint === 'child' ? ps.child : ps.joints && ps.joints[b.joint];
        if (!jp) jp = ps.pivot;
        j = [jp[0] - ps.pivot[0], jp[1] - ps.pivot[1]];
      }
      var a = rig.rest[b.id] + (b.down ? -1 : 1) * (pose[b.id] || 0);
      if (pose.aim && (b.id === 'uaN' || b.id === 'uaF')) a += pose.aim;
      M[b.id] = rot(tr(M[b.parent], j[0], j[1]), a * D2R);
    }
    // contact points: whichever is lowest stands on the ground
    function pt(id, which) { var s = S[id]; if (!s || !M[id]) return null; var p = which === 'child' ? (s.child || s.pivot) : which; return ap(M[id], p[0] - s.pivot[0], p[1] - s.pivot[1]); }
    var P = { handN: pt('faN', 'child'), handF: pt('faF', 'child'), soleN: pt('shN', 'child'), soleF: pt('shF', 'child'), kneeN: pt('thN', 'child'), kneeF: pt('thF', 'child'), elbowN: pt('uaN', 'child') };
    var b0 = [1e9, 1e9, -1e9, -1e9];
    R.Z.forEach(function (id) {
      var s = S[id]; if (!s || !M[id]) return;
      var w = s.c.width, h = s.c.height, px = s.pivot[0], py = s.pivot[1];
      [[-px, -py], [w - px, -py], [-px, h - py], [w - px, h - py]].forEach(function (c) { var q = ap(M[id], c[0], c[1]); if (q[0] < b0[0]) b0[0] = q[0]; if (q[1] < b0[1]) b0[1] = q[1]; if (q[0] > b0[2]) b0[2] = q[0]; if (q[1] > b0[3]) b0[3] = q[1]; });
    });
    var low = -1e9;
    ['soleN', 'soleF', 'kneeN', 'kneeF', 'handN', 'handF'].forEach(function (k) { if (P[k] && P[k][1] > low) low = P[k][1]; });
    // lying / rolling: the torso and head touch down too
    if (ts && M.torso) {
      var tc = [ap(M.torso, -ts.pivot[0] + ts.c.width * 0.2, ts.c.height * 0.15 - ts.pivot[1]), ap(M.torso, ts.c.width * 0.8 - ts.pivot[0], ts.c.height * 0.15 - ts.pivot[1]), ap(M.torso, 0, 0)];
      if (S.head && M.head) tc.push(ap(M.head, S.head.c.width * 0.5 - S.head.pivot[0], S.head.c.height * 0.08 - S.head.pivot[1]));
      tc.forEach(function (q) { if (q[1] > low) low = q[1]; });
    }
    var gy = -low + (pose.y || 0);
    Object.keys(M).forEach(function (k) { M[k] = M[k].slice(); M[k][5] += gy; });
    Object.keys(P).forEach(function (k) { if (P[k]) P[k][1] += gy; });
    b0[1] += gy; b0[3] += gy;
    return { M: M, P: P, b: b0, gy: gy };
  };

  // ------------------------------------------------------------ clips
  // keys: [t (0..1), channels, ease into this key: 'io' (default) | 'o' snappy | 'i' | 'l']
  // channels default to 0 (= rest pose); a clip's `base` fills its keys. w / w2: weapon angles
  // (degrees, facing right: 0 forward, -90 up), sq: squash, pull: bowstring.
  var STAND = { torso: 3, head: -2, uaN: 10, faN: 24, uaF: -6, faF: 18, thN: 7, shN: -9, thF: -6, shF: -5 };
  function K(t, o, e) { return [t, o, e]; }
  function X(a, b) { return Object.assign({}, a, b); }
  var RUN0 = { torso: 12, head: -7, thN: 34, shN: -12, thF: -30, shF: -38, uaN: -34, faN: 34, uaF: 34, faF: 56, y: 1.2 };
  var RUN1 = { torso: 10, head: -6, thN: 0, shN: -22, thF: 12, shF: -88, uaN: 0, faN: 44, uaF: 0, faF: 46, y: -2.6 };
  var RUN2 = { torso: 12, head: -7, thN: -30, shN: -38, thF: 34, shF: -12, uaN: 34, faN: 56, uaF: -34, faF: 34, y: 1.2 };
  var RUN3 = { torso: 10, head: -6, thN: 12, shN: -88, thF: 0, shF: -22, uaN: 0, faN: 46, uaF: 0, faF: 44, y: -2.6 };
  var LUNGE = { thN: 34, shN: -16, thF: -30, shF: -22 };
  var BLADE_UP = X(LUNGE, { torso: -8, head: -4, uaN: 165, faN: 25, w: -115, uaF: -40, faF: 60, w2: 140, y: 1 });
  var BLADE_HIT = X(LUNGE, { torso: 20, head: 6, uaN: 45, faN: -5, w: 35, uaF: -55, faF: 70, w2: 160, thN: 40, x: 3, y: 1.5 });
  var BLADE_UP_B = X(LUNGE, { torso: -4, head: -3, uaF: 160, faF: 35, w2: -110, uaN: 30, faN: 95, w: 175, y: 1 });
  var BLADE_HIT_B = X(LUNGE, { torso: 22, head: 6, uaF: 55, faF: 0, w2: 25, uaN: -45, faN: 40, w: 150, thN: 40, x: 3, y: 1.5 });
  var HAM_UP = { torso: -16, head: -9, uaN: 172, faN: 34, uaF: 160, faF: 46, w: -158, thN: 28, shN: -26, thF: -24, shF: -18, sq: -0.04 };
  var HAM_HIT = { torso: 38, head: 16, uaN: 72, faN: -2, uaF: 62, faF: 6, w: 58, thN: 42, shN: -54, thF: -30, shF: -34, sq: 0.13 };
  var HAM_LOW = { torso: 22, head: 6, uaN: -48, faN: 12, uaF: -42, faF: 16, w: 148, thN: 36, shN: -50, thF: -24, shF: -30 };
  var HAM_TOP = { torso: -16, head: -10, uaN: 176, faN: 8, uaF: 168, faF: 14, w: -96, thN: 10, shN: -4, thF: -8, shF: -4, y: -4, sq: -0.08 };
  var BOW_DRAW = { torso: -2, head: 2, uaN: 90, faN: 2, w: -90, uaF: 78, faF: 128, thN: 22, shN: -10, thF: -22, shF: -8, pull: 1 };
  var BOW_REL = { torso: -7, head: -2, uaN: 92, faN: 0, w: -88, uaF: 26, faF: -6, thN: 22, shN: -10, thF: -22, shF: -8, pull: 0 };
  var TUCK = { torso: 42, head: 34, thN: 112, shN: -138, thF: 100, shF: -134, uaN: 64, faN: 96, uaF: 52, faF: 92 };
  var LIE = { rot: -86, torso: -4, head: -6, thN: 18, shN: -22, thF: 6, shF: -12, uaN: 70, faN: 18, uaF: 96, faF: 10 };
  var CROUCH = { torso: 26, head: 6, thN: 66, shN: -104, thF: 30, shF: -96, uaN: 20, faN: 40, uaF: -10, faF: 30 };
  R.CLIPS = {
    idle: { loop: true, d: 2.2, k: [K(0, STAND), K(0.5, X(STAND, { torso: 4.5, head: -1, uaN: 12, faN: 27, uaF: -4, faF: 21, y: 0.7 })), K(1, STAND)] },
    run: { loop: true, d: 0.5, k: [K(0, RUN0), K(0.25, RUN1), K(0.5, RUN2), K(0.75, RUN3), K(1, RUN0)] },
    // twin blades: forehand (near blade) and backhand (far blade)
    windup_blades: { k: [K(0, X(STAND, { w: 55, w2: 65 })), K(1, BLADE_UP, 'o')] },
    strike_blades: { k: [K(0, BLADE_UP), K(0.22, BLADE_HIT, 'o'), K(0.55, X(BLADE_HIT, { uaN: 38, faN: 8 })), K(1, X(LUNGE, { torso: 10, uaN: 30, faN: 30, w: 50, uaF: 0, faF: 40, w2: 80 }))] },
    windup_blades_b: { k: [K(0, X(STAND, { w: 55, w2: 65 })), K(1, BLADE_UP_B, 'o')] },
    strike_blades_b: { k: [K(0, BLADE_UP_B), K(0.22, BLADE_HIT_B, 'o'), K(0.55, X(BLADE_HIT_B, { uaF: 45 })), K(1, X(LUNGE, { torso: 10, uaN: 20, faN: 40, w: 60, uaF: 10, faF: 30, w2: 70 }))] },
    spin_blades: { loop: true, d: 0.24, k: [K(0, { torso: 6, uaN: 88, faN: 4, w: 4, uaF: -92, faF: -4, w2: 184, thN: 20, shN: -30, thF: -16, shF: -24 }), K(0.5, { torso: 6, uaN: 92, faN: 0, w: 0, uaF: -88, faF: 0, w2: 180, thN: 14, shN: -20, thF: -10, shF: -40, y: -2 }), K(1, { torso: 6, uaN: 88, faN: 4, w: 4, uaF: -92, faF: -4, w2: 184, thN: 20, shN: -30, thF: -16, shF: -24 })] },
    dash_blades: { loop: true, d: 0.2, k: [K(0, { torso: 32, head: -16, uaN: -62, faN: 12, w: 166, uaF: -72, faF: 8, w2: 174, thN: 48, shN: -30, thF: -40, shF: -44 }), K(0.5, { torso: 30, head: -15, uaN: -66, faN: 10, w: 170, uaF: -70, faF: 10, w2: 172, thN: 40, shN: -60, thF: -30, shF: -40, y: -1.5 }), K(1, { torso: 32, head: -16, uaN: -62, faN: 12, w: 166, uaF: -72, faF: 8, w2: 174, thN: 48, shN: -30, thF: -40, shF: -44 })] },
    charge_blades: { loop: true, d: 0.6, k: [K(0, { torso: 16, head: 4, thN: 32, shN: -48, thF: -26, shF: -32, uaN: 72, faN: 62, w: -32, uaF: 62, faF: 82, w2: -44 }), K(0.5, { torso: 18, head: 5, thN: 34, shN: -52, thF: -26, shF: -34, uaN: 74, faN: 64, w: -30, uaF: 64, faF: 84, w2: -42, y: 0.6 }), K(1, { torso: 16, head: 4, thN: 32, shN: -48, thF: -26, shF: -32, uaN: 72, faN: 62, w: -32, uaF: 62, faF: 82, w2: -44 })] },
    // hammer: overhead slam, and the low-to-high upswing
    windup_hammer: { k: [K(0, X(STAND, { uaN: 30, faN: 115, w: -130 })), K(1, HAM_UP, 'o')] },
    strike_hammer: { ev: [[0.16, 'thud']], k: [K(0, HAM_UP), K(0.16, HAM_HIT, 'i'), K(0.5, X(HAM_HIT, { sq: 0.04, torso: 34 })), K(1, { torso: 14, head: 4, uaN: 40, faN: 30, uaF: 30, faF: 34, w: 30, thN: 24, shN: -24, thF: -20, shF: -16 })] },
    windup_hammer_up: { k: [K(0, X(STAND, { uaN: 30, faN: 115, w: -130 })), K(1, HAM_LOW, 'o')] },
    strike_hammer_up: { k: [K(0, HAM_LOW), K(0.22, HAM_TOP, 'o'), K(0.55, X(HAM_TOP, { y: -2, sq: 0 })), K(1, X(STAND, { uaN: 60, faN: 90, w: -110 }))] },
    charge_hammer: { loop: true, d: 0.5, k: [K(0, X(HAM_UP, { thN: 32, shN: -42, thF: -26, shF: -28, sq: 0.02 })), K(0.5, X(HAM_UP, { thN: 34, shN: -46, thF: -26, shF: -30, torso: -18, sq: 0.03 })), K(1, X(HAM_UP, { thN: 32, shN: -42, thF: -26, shF: -28, sq: 0.02 }))] },
    // bow: draw, release with recoil, hold at full draw
    windup_bow: { k: [K(0, X(STAND, { w: -75 })), K(0.45, X(BOW_DRAW, { faF: 70, pull: 0.2 }), 'o'), K(1, BOW_DRAW)] },
    strike_bow: { k: [K(0, BOW_DRAW), K(0.12, BOW_REL, 'o'), K(0.5, X(BOW_REL, { torso: -4 })), K(1, X(STAND, { uaN: 50, faN: 20, w: -80 }))] },
    charge_bow: { loop: true, d: 0.8, k: [K(0, BOW_DRAW), K(0.5, X(BOW_DRAW, { torso: -3, uaF: 80, y: 0.4 })), K(1, BOW_DRAW)] },
    // reactions
    hurt: { k: [K(0, STAND), K(0.22, { torso: -26, head: -22, uaN: -40, faN: 62, uaF: 52, faF: 72, thN: 22, shN: -30, thF: -12, shF: -40, x: -3 }, 'o'), K(1, X(STAND, { torso: -4 }))] },
    cower: { loop: true, d: 0.18, k: [K(0, { torso: 26, head: 16, uaN: 122, faN: 124, uaF: 112, faF: 122, thN: 52, shN: -92, thF: 40, shF: -82 }), K(0.5, { torso: 28, head: 18, uaN: 124, faN: 120, uaF: 110, faF: 126, thN: 52, shN: -92, thF: 40, shF: -82, x: 0.6 }), K(1, { torso: 26, head: 16, uaN: 122, faN: 124, uaF: 112, faF: 122, thN: 52, shN: -92, thF: 40, shF: -82 })] },
    down: { ev: [[0.42, 'dust']], k: [K(0, { torso: -20, head: -18, uaN: -30, faN: 50, uaF: 40, faF: 60, thN: 20, shN: -30 }), K(0.42, LIE, 'i'), K(0.55, X(LIE, { head: -14, thN: 30, shN: -40, uaN: 80, sq: 0.08 }), 'o'), K(1, LIE)] },
    getup: { k: [K(0, LIE), K(0.4, { rot: -30, torso: 22, head: 6, thN: 84, shN: -104, thF: 72, shF: -112, uaN: -24, faN: 4, uaF: -30, faF: 0 }), K(0.75, CROUCH, 'o'), K(1, STAND)] },
    dodge: { k: [K(0, X(STAND, { torso: 20 })), K(0.18, X(TUCK, { rot: 40 }), 'o'), K(0.5, X(TUCK, { rot: 180 }), 'l'), K(0.8, X(TUCK, { rot: 330 }), 'l'), K(1, X(CROUCH, { rot: 360, torso: 16 }), 'o')] },
    carve: { loop: true, d: 0.26, k: [K(0, X(CROUCH, { uaN: 70, faN: 50, w: 70 })), K(0.5, X(CROUCH, { uaN: 30, faN: 12, w: 95, torso: 32 }), 'o'), K(1, X(CROUCH, { uaN: 70, faN: 50, w: 70 }))] },
    potion: { k: [K(0, STAND), K(0.22, X(STAND, { uaN: 84, faN: 124, head: -16, torso: -6 }), 'o'), K(0.8, X(STAND, { uaN: 86, faN: 126, head: -22, torso: -8, y: 0.4 })), K(1, STAND)] }
  };
  // what each weapon does with the hands while standing / running
  R.HOLD = { lance: { w: 20 }, blades: { w: 55, w2: 68 }, hammer: { uaN: 30, faN: 115, w: -130, behind: 1 }, bow: { w: -78 } };
  R.HOLD_CLIPS = { idle: 1, run: 1, cower: 0 };
  R.clipsFor = function (type) {
    return Object.keys(R.CLIPS).filter(function (n) { var u = n.split('_'); return u.length === 1 || u[1] === type; });
  };

  var EASE = {
    io: function (u) { return u * u * (3 - 2 * u); },
    o: function (u) { return 1 - (1 - u) * (1 - u) * (1 - u); },
    i: function (u) { return u * u * u; },
    l: function (u) { return u; }
  };
  R.sample = function (name, p) {
    var c = R.CLIPS[name] || R.CLIPS.idle, k = c.k, out = {};
    p = c.loop ? ((p % 1) + 1) % 1 : Math.max(0, Math.min(1, p));
    var i = 1; while (i < k.length - 1 && k[i][0] < p) i++;
    var a = k[i - 1], b = k[i], span = b[0] - a[0], u = span > 0 ? Math.max(0, Math.min(1, (p - a[0]) / span)) : 1;
    var e = (EASE[b[2]] || EASE.io)(u), A = a[1], B = b[1];
    var keys = {}; Object.keys(A).forEach(function (q) { keys[q] = 1; }); Object.keys(B).forEach(function (q) { keys[q] = 1; });
    Object.keys(keys).forEach(function (q) {
      var va = A[q], vb = B[q];
      if (va === undefined) va = vb === undefined ? 0 : (q === 'w' || q === 'w2' ? vb : 0);
      if (vb === undefined) vb = q === 'w' || q === 'w2' ? va : 0;
      out[q] = va + (vb - va) * e;
    });
    return out;
  };
  function mix(a, b, t) {
    var o = {}, ks = {}; Object.keys(a).forEach(function (q) { ks[q] = 1; }); Object.keys(b).forEach(function (q) { ks[q] = 1; });
    Object.keys(ks).forEach(function (q) { var va = a[q] === undefined ? (q === 'w' || q === 'w2' ? b[q] : 0) : a[q], vb = b[q] === undefined ? (q === 'w' || q === 'w2' ? va : 0) : b[q]; o[q] = va + (vb - va) * t; });
    return o;
  }
  R.mix = mix;

  // keeps one actor's clip, its events and a short cross-fade between clips
  function Animator(onEvent) { this.clip = null; this.p = 0; this.last = null; this.from = null; this.fade = 0; this.onEvent = onEvent; }
  R.Animator = Animator;
  var FADE = 0.07;
  Animator.prototype.pose = function (clip, p, dt, type) {
    var c = R.CLIPS[clip] || R.CLIPS.idle;
    if (clip !== this.clip) { this.from = this.last; this.fade = this.from ? FADE : 0; this.clip = clip; this.p = c.loop ? p : 0; }
    if (c.ev && this.onEvent) { var a = this.p, b = p; c.ev.forEach(function (e) { if (a < e[0] && b >= e[0]) this.onEvent(e[1]); }, this); }
    this.p = p;
    var pose = R.sample(clip, p), hold = R.HOLD[type];
    if (hold && R.HOLD_CLIPS[clip]) Object.keys(hold).forEach(function (q) { if (q !== 'behind') pose[q] = hold[q]; });
    if (this.fade > 0 && this.from) { this.fade -= dt; pose = mix(this.from, pose, 1 - Math.max(0, this.fade) / FADE); }
    this.last = pose;
    return pose;
  };

  // ------------------------------------------------------------ drawing
  // Bakes the posed rig into an offscreen canvas at screen resolution (one bitmap: hit
  // flash / red tint / alpha / afterimages apply to the whole body), then draws it.
  // o: { sets, pose, x, y (feet, world), h (world height), lr (-1 faces left), sx, sy,
  //      alpha, flash, red, cache {}, weapon(ctx, hx, hy, angRad, second), showW, showW2,
  //      behind (near weapon behind the body), bones (debug overlay) }
  R.render = function (ctx, o) {
    var rig = R.get(o.sets), sol = R.solve(rig, o.pose), S = o.h / rig.height;
    var sx = o.sx || 1, sy = o.sy || 1, lr = o.lr || 1;
    var tf = ctx.getTransform ? ctx.getTransform() : null, Kp = tf ? Math.min(10, Math.hypot(tf.a, tf.b) * Math.max(Math.abs(sx), Math.abs(sy))) : 4;
    var cache = o.cache || {}, b = sol.b, pad = 2;
    var pw = Math.ceil((b[2] - b[0]) * S * Kp) + pad * 2, phh = Math.ceil((b[3] - b[1]) * S * Kp) + pad * 2;
    if (pw > 2048 || phh > 2048) { Kp *= Math.min(2048 / pw, 2048 / phh); pw = Math.min(pw, 2048); phh = Math.min(phh, 2048); }
    if (!cache.c || cache.c.width < pw || cache.c.height < phh) cache.c = HC.makeCanvas(Math.ceil(pw * 1.25), Math.ceil(phh * 1.25));
    var c = cache.c, x2 = c.ctx, k = S * Kp;
    x2.setTransform(1, 0, 0, 1, 0, 0); x2.globalCompositeOperation = 'source-over'; x2.globalAlpha = 1;
    x2.clearRect(0, 0, pw + 1, phh + 1);
    x2.imageSmoothingEnabled = true; x2.imageSmoothingQuality = 'high';
    for (var i = 0; i < rig.z.length; i++) {
      var id = rig.z[i], s = rig.spec[id], m = sol.M[id];
      if (!s || !m) continue;
      x2.setTransform(k, 0, 0, k, -b[0] * k + pad, -b[1] * k + pad);
      x2.transform(m[0], m[1], m[2], m[3], m[4], m[5]);
      x2.drawImage(R.BONE[id].far ? s.dark : s.c, -s.pivot[0], -s.pivot[1]);
    }
    x2.setTransform(1, 0, 0, 1, 0, 0);
    if (o.red > 0 || o.flash > 0) {
      x2.globalCompositeOperation = 'source-atop';
      if (o.red > 0) { x2.fillStyle = 'rgba(255,48,32,' + Math.min(1, o.red).toFixed(3) + ')'; x2.fillRect(0, 0, pw, phh); }
      if (o.flash > 0) { x2.fillStyle = 'rgba(255,255,255,' + Math.min(1, o.flash).toFixed(3) + ')'; x2.fillRect(0, 0, pw, phh); }
      x2.globalCompositeOperation = 'source-over';
    }
    cache.pw = pw; cache.ph = phh; cache.x0 = b[0] * S - pad / Kp; cache.y0 = b[1] * S - pad / Kp; cache.w = pw / Kp; cache.h = phh / Kp;
    var P = sol.P, pose = o.pose;
    function wp(p) { return [p[0] * S, p[1] * S]; }
    ctx.save();
    ctx.translate(o.x, o.y);
    ctx.scale(lr * sx, sy);
    var hN = P.handN && wp(P.handN), hF = P.handF && wp(P.handF);
    var wa = (pose.w || 0) * D2R + (pose.aim || 0) * D2R, wa2 = (pose.w2 || 0) * D2R;
    if (o.weapon && o.showW2 && hF) o.weapon(ctx, hF[0], hF[1], wa2, true);
    if (o.weapon && o.showW && o.behind && hN) o.weapon(ctx, hN[0], hN[1], wa, false);
    var al = o.alpha === undefined ? 1 : o.alpha;
    if (al < 1) ctx.globalAlpha *= al;
    ctx.drawImage(c, 0, 0, pw, phh, cache.x0, cache.y0, cache.w, cache.h);
    if (al < 1) ctx.globalAlpha /= al;
    if (o.weapon && o.showW && !o.behind && hN) o.weapon(ctx, hN[0], hN[1], wa, false);
    if (o.bones) drawBones(ctx, rig, sol, S);
    ctx.restore();
    return { S: S, sol: sol, hand: hN, handF: hF, wa: wa, rig: rig };
  };
  function drawBones(ctx, rig, sol, S) {
    ctx.save(); ctx.lineWidth = 0.6; ctx.lineCap = 'round';
    R.BONES.forEach(function (b) {
      var s = rig.spec[b.id], m = sol.M[b.id]; if (!s || !m) return;
      var o0 = R.apply(m, 0, 0), ch = s.child ? R.apply(m, s.child[0] - s.pivot[0], s.child[1] - s.pivot[1]) : (s.joints && s.joints.neck ? R.apply(m, s.joints.neck[0] - s.pivot[0], s.joints.neck[1] - s.pivot[1]) : null);
      ctx.strokeStyle = b.far ? 'rgba(120,200,255,0.8)' : 'rgba(255,240,80,0.95)';
      if (ch) { ctx.beginPath(); ctx.moveTo(o0[0] * S, o0[1] * S); ctx.lineTo(ch[0] * S, ch[1] * S); ctx.stroke(); }
      ctx.fillStyle = '#ff4060'; ctx.beginPath(); ctx.arc(o0[0] * S, o0[1] * S, 0.9, 0, M.TAU); ctx.fill();
    });
    ['handN', 'handF', 'soleN', 'soleF'].forEach(function (k2) { var p = sol.P[k2]; if (!p) return; ctx.fillStyle = k2.indexOf('hand') === 0 ? '#40e0ff' : '#ffe040'; ctx.fillRect(p[0] * S - 0.8, p[1] * S - 0.8, 1.6, 1.6); });
    ctx.strokeStyle = 'rgba(255,230,60,0.6)'; ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(10, 0); ctx.stroke();
    ctx.restore();
  }
})();
