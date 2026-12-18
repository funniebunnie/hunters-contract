'use strict';
// ---------------------------------------------------------------------------
// compare.js - A/B art sample bench (?compare, or "A/B samples" on the title).
// Top half:    A, the hero bone rig (js/rig.js) running, then blades combo,
//              hammer slam, dodge, hurt, down, getup (one 4.8 s loop).
// Bottom half: B, a sprite-sheet run from assets/samples/run_sheet.png, a
//              horizontal strip auto-split on the empty columns between figures
//              (a solid background is keyed out first), each frame aligned by its
//              feet and upper-body centre, played at 10 fps.
// Missing art: A uses the rig placeholder, B a strip drawn from the rig placeholder.
// ?compare&capture=1 is driven by dev/capture.py (headless Chrome -> GIF / MP4).
// Params: &fps=10 (sheet), &sheetflip (sheet faces left), &scroll=2.4 (hero heights/s).
// ---------------------------------------------------------------------------
(function () {
  var LOOP = 4.8, HERO_PX = 150;
  var SEQ = [
    { c: 'run', d: 1.5, ty: 'blades', run: 1 },
    { c: 'windup_blades', d: 0.12, ty: 'blades' }, { c: 'strike_blades', d: 0.24, ty: 'blades' },
    { c: 'windup_blades_b', d: 0.1, ty: 'blades' }, { c: 'strike_blades_b', d: 0.26, ty: 'blades' },
    { c: 'windup_hammer', d: 0.38, ty: 'hammer' }, { c: 'strike_hammer', d: 0.5, ty: 'hammer' },
    { c: 'dodge', d: 0.38, ty: 'hammer' }, { c: 'hurt', d: 0.32, ty: 'hammer', flash: 1 },
    { c: 'down', d: 0.6, ty: 'hammer' }, { c: 'getup', d: 0.4, ty: 'hammer' }
  ];

  // ------------------------------------------------------------ strip splitting
  // returns { frames: [{c, ax, fy, h}], how } ; c = cropped canvas, ax = upper-body centre x,
  // fy = foot (lowest opaque row), both in crop pixels
  function splitStrip(img, want) {
    var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    var x = c.getContext('2d'); x.drawImage(img, 0, 0);
    var id;
    try { id = x.getImageData(0, 0, w, h); } catch (e) { return evenSplit(c, want, 'even split (pixels unreadable on file://)'); }
    var d = id.data, n = w * h, on = new Uint8Array(n), i;
    // solid background? key out the border-connected region of the corner colour
    var corners = [0, w - 1, (h - 1) * w, n - 1], opaque = 0, br = 0, bg = 0, bb = 0;
    corners.forEach(function (p) { if (d[p * 4 + 3] > 200) { opaque++; br += d[p * 4]; bg += d[p * 4 + 1]; bb += d[p * 4 + 2]; } });
    for (i = 0; i < n; i++) on[i] = d[i * 4 + 3] > 24 ? 1 : 0;
    var keyed = false;
    if (opaque >= 3) {
      br /= opaque; bg /= opaque; bb /= opaque; keyed = true;
      var near = function (p) { var q = p * 4; return Math.abs(d[q] - br) + Math.abs(d[q + 1] - bg) + Math.abs(d[q + 2] - bb) < 60; };
      var stack = [], seen = new Uint8Array(n);
      for (i = 0; i < w; i++) { stack.push(i, (h - 1) * w + i); }
      for (i = 0; i < h; i++) { stack.push(i * w, i * w + w - 1); }
      while (stack.length) {
        var p = stack.pop();
        if (seen[p]) continue; seen[p] = 1;
        if (!near(p)) continue;
        on[p] = 0; d[p * 4 + 3] = 0;
        var px = p % w;
        if (px > 0) stack.push(p - 1); if (px < w - 1) stack.push(p + 1);
        if (p >= w) stack.push(p - w); if (p < n - w) stack.push(p + w);
      }
      x.putImageData(id, 0, 0);
    }
    // column occupancy -> segments separated by empty columns
    var col = new Uint32Array(w), y;
    for (y = 0; y < h; y++) for (i = 0; i < w; i++) col[i] += on[y * w + i];
    var thr = Math.max(1, Math.round(h * 0.004)), segs = [], s0 = -1, mass = 0, total = 0;
    for (i = 0; i <= w; i++) {
      var full = i < w && col[i] > thr;
      if (full) { if (s0 < 0) { s0 = i; mass = 0; } mass += col[i]; total += col[i]; }
      else if (s0 >= 0) { segs.push({ x0: s0, x1: i, m: mass }); s0 = -1; }
    }
    // drop specks, then merge across the narrowest gaps until 'want' remain
    segs = segs.filter(function (s) { return s.m > total * 0.02; });
    while (want && segs.length > want) {
      var bi = 0, bgp = 1e9;
      for (i = 0; i < segs.length - 1; i++) { var gp = segs[i + 1].x0 - segs[i].x1; if (gp < bgp) { bgp = gp; bi = i; } }
      segs.splice(bi, 2, { x0: segs[bi].x0, x1: segs[bi + 1].x1, m: segs[bi].m + segs[bi + 1].m });
    }
    if (segs.length < 2) return evenSplit(c, want, 'even split (no gaps found)');
    var frames = segs.map(function (s) {
      var top = h, bot = -1, yy, xx;
      for (yy = 0; yy < h; yy++) for (xx = s.x0; xx < s.x1; xx++) if (on[yy * w + xx]) { if (yy < top) top = yy; bot = yy; break; }
      var fh = bot - top + 1, fw = s.x1 - s.x0;
      var cc = document.createElement('canvas'); cc.width = fw; cc.height = fh;
      cc.getContext('2d').drawImage(c, s.x0, top, fw, fh, 0, 0, fw, fh);
      // upper-body centre: mean opaque x over the top 45% (head + torso: steady through a run)
      var sx = 0, sn = 0, lim = top + Math.round(fh * 0.45);
      for (yy = top; yy < lim; yy++) for (xx = s.x0; xx < s.x1; xx++) if (on[yy * w + xx]) { sx += xx - s.x0; sn++; }
      return { c: cc, ax: sn ? sx / sn : fw / 2, fy: fh, h: fh, w: fw };
    });
    return { frames: frames, how: frames.length + ' frames, split on gaps' + (keyed ? ', background keyed out' : '') };
  }
  function evenSplit(c, want, how) {
    want = want || 4;
    var fw = Math.floor(c.width / want), frames = [];
    for (var i = 0; i < want; i++) {
      var cc = document.createElement('canvas'); cc.width = fw; cc.height = c.height;
      cc.getContext('2d').drawImage(c, i * fw, 0, fw, c.height, 0, 0, fw, c.height);
      frames.push({ c: cc, ax: fw / 2, fy: c.height, h: c.height, w: fw });
    }
    return { frames: frames, how: want + ' frames, ' + how };
  }
  // placeholder strip: the rig placeholder at four run phases, drawn as one PNG-like strip
  function placeholderStrip() {
    var R = HC.Rig, cw = 220, ch = 300, c = document.createElement('canvas');
    c.width = cw * 4 + 60; c.height = ch;
    var x = c.getContext('2d'), sets = { helm: 'leather', mail: 'leather', gloves: 'leather', legs: 'leather' };
    for (var i = 0; i < 4; i++) {
      x.setTransform(1, 0, 0, 1, 0, 0);
      x.translate(30 + cw * i + cw / 2, ch - 12); var k = (ch - 40) / HC.HERO.h; x.scale(k, k);
      R.render(x, { sets: sets, pose: R.sample('run', i / 4), x: 0, y: 0, h: HC.HERO.h, lr: 1, cache: {}, showW: false, showW2: false });
    }
    return c;
  }

  // ------------------------------------------------------------ scene
  function Compare(game, fromTitle) {
    this.game = game; this.t = 0; this.fromTitle = !!fromTitle;
    this.world = HC.World.build('forest', 7);
    this.anim = new HC.Rig.Animator(null);
    this.cache = {}; this.trail = [];
    this.fps = parseFloat(HC.DEBUG.fps) || 10;
    this.scrollK = parseFloat(HC.DEBUG.scroll) || 2.4;
    this.flip = !!HC.DEBUG.sheetflip;
    this.fakes = {};
    this.sheet = null; this.sheetHow = 'loading...'; this.ready = false;
    var self = this;
    var listed = !HC.ASSET_FILES || (HC.SAMPLE_FILES || []).indexOf('run_sheet') >= 0;
    var usePh = function (why) { self.sheet = splitStrip(placeholderStrip(), 4).frames; self.sheetHow = 'placeholder: ' + why; self.real = false; self.ready = true; };
    if (!listed || HC.DEBUG.noart) usePh('assets/samples/run_sheet.png not in yet');
    else {
      var im = new Image();
      im.onload = function () { var r = splitStrip(im, 4); self.sheet = r.frames; self.sheetHow = 'run_sheet.png: ' + r.how; self.real = true; self.ready = true; };
      im.onerror = function () { usePh('assets/samples/run_sheet.png not in yet'); };
      im.src = 'assets/samples/run_sheet.png' + (HC.ASSET_FILES ? '' : '?r=' + Date.now());
    }
    if (HC.DEBUG.capture) this.capture();
  }
  HC.CompareScene = Compare;
  Compare.split = splitStrip;
  var CP = Compare.prototype;
  CP.fake = function (ty) {
    if (!this.fakes[ty]) { var f = Object.create(HC.Player.prototype); f.type = ty; f.weapon = HC.Art.weapon(ty, null); f.hitFlash = 0; f.state = 'free'; this.fakes[ty] = f; }
    return this.fakes[ty];
  };
  CP.update = function (dt) { this.t += dt; this.dt = dt; };
  CP.seg = function () {
    var tt = this.t % LOOP, acc = 0;
    for (var i = 0; i < SEQ.length; i++) { if (tt < acc + SEQ[i].d) return { s: SEQ[i], p: (tt - acc) / SEQ[i].d, at: tt - acc }; acc += SEQ[i].d; }
    return { s: SEQ[0], p: 0, at: 0 };
  };
  // the glade floor, mirrored tiles so it scrolls without seams
  CP.floor = function (ctx, y0, hh, scroll) {
    var w = this.world, W = this.game.W, s = 1.5, cf = w.cfg, hz = y0 + 52;
    ctx.fillStyle = HC.World.FLOOR[w.biome].deep; ctx.fillRect(0, y0, W, hh);
    if (w.art) {
      var ia = w.art, sh2 = ia.h * cf.use, dw = w.w * s, dh = dw * sh2 / ia.w;
      ctx.drawImage(ia.c, 0, 0, ia.w, sh2, (W - dw) / 2, hz - dh, dw, dh);
    }
    var fl = w.floor, tw = w.w * s, off = ((scroll % (tw * 2)) + tw * 2) % (tw * 2);
    var fy = hz + (fl.top - cf.horizon) * s;
    for (var k = -1; k < 3; k++) {
      var x0 = k * tw - off;
      if (x0 > W || x0 + tw < 0) continue;
      ctx.save(); ctx.translate(x0 + (k & 1 ? tw : 0), fy); ctx.scale(k & 1 ? -1 : 1, 1);
      ctx.drawImage(fl.c, 0, 0, w.w, fl.h, 0, 0, tw, fl.h * s); ctx.restore();
    }
  };
  CP.label = function (ctx, txt, sub, y) {
    var Fn = HC.Font, w = Fn.width(txt) * 1.5 + 16;
    HC.UI.window(ctx, 6, y + 6, w, 20, { r: 10, alpha: 0.85, noInner: true });
    Fn.draw(ctx, txt, 14, y + 10, { color: '#ffe27a', scale: 1.5 });
    if (sub) Fn.draw(ctx, sub, 8, y + 30, { color: '#ffffff', scale: 0.62, outline: 'rgba(10,20,50,0.8)' });
  };
  CP.draw = function (ctx) {
    var g = this.game, W = g.W, H = g.H, hh = H / 2, Rg = HC.Rig, self = this, k = HERO_PX / HC.HERO.h;
    // ---------------- A: bone rig
    var sg = this.seg(), s = sg.s, ty = s.ty;
    var runT = Math.min(this.t % LOOP, SEQ[0].d);
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, hh); ctx.clip();
    this.floor(ctx, 0, hh, runT * this.scrollK * HERO_PX);
    var gyA = hh - 34, cxA = W * 0.46;
    var cl = s.c, p = s.run ? (sg.at / Rg.CLIPS.run.d) % 1 : sg.p;
    var pose = Object.assign({}, this.anim.pose(cl, p, this.dt || 0, ty));
    var sx = 1, sy = 1; if (pose.sq) { sy = 1 - pose.sq; sx = 1 + pose.sq * 0.6; }
    var flash = s.flash ? Math.max(0, 1 - sg.p * 3) * 0.9 : 0, shake = s.flash ? Math.sin(this.t * 90) * 2 * Math.max(0, 1 - sg.p * 3) : 0;
    HC.softShadow(ctx, cxA, gyA, 42, 9, 0.35);
    var wimg = HC.Assets.get('weapon_' + ty), fk = this.fake(ty), hold = Rg.HOLD[ty] || {};
    ctx.save(); ctx.translate(cxA + shake, gyA); ctx.scale(k, k);
    var r = Rg.render(ctx, { sets: { helm: 'leather', mail: 'leather', gloves: 'leather', legs: 'leather' }, pose: pose, x: 0, y: 0, h: HC.HERO.h, lr: 1, sx: sx, sy: sy,
      flash: flash, cache: this.cache, showW: cl !== 'down' && cl !== 'getup', showW2: ty === 'blades',
      behind: hold.behind && Rg.HOLD_CLIPS[cl],
      weapon: function (c2, hx, hy, ang, second) { fk.drawWeaponArt(c2, wimg, hx, hy, ang, {}, self.t, second); } });
    // weapon smear
    var tr = this.trail;
    for (var q = tr.length - 1; q >= 0; q--) if (this.t - tr[q].t > 0.09 || this.t < tr[q].t) tr.splice(q, 1);
    if (/^strike_/.test(cl) && r.hand) {
      var L = (HC.WCFG[ty] && HC.WCFG[ty].len) || { blades: 15.6, hammer: 24.6, bow: 24.6 }[ty];
      var hx = r.hand[0], hy = r.hand[1], tx = hx + Math.cos(r.wa) * L, tyy = hy + Math.sin(r.wa) * L;
      tr.push({ t: this.t, a: [sx * (hx + (tx - hx) * 0.35), sy * (hy + (tyy - hy) * 0.35)], b: [sx * tx, sy * tyy] });
      ctx.fillStyle = '#ffffff';
      for (var j = 1; j < tr.length; j++) {
        var e0 = tr[j - 1], e1 = tr[j]; ctx.globalAlpha = 0.45 * (1 - (this.t - e0.t) / 0.09);
        ctx.beginPath(); ctx.moveTo(e0.a[0], e0.a[1]); ctx.lineTo(e0.b[0], e0.b[1]); ctx.lineTo(e1.b[0], e1.b[1]); ctx.lineTo(e1.a[0], e1.a[1]); ctx.closePath(); ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else tr.length = 0;
    ctx.restore();
    var ps = Rg.partStatus();
    this.label(ctx, 'A · Bone rig', (ps.real ? 'rig parts ' + ps.ok + '/' + ps.n : 'placeholder parts (assets/rig not in yet)') + '   ' + cl.replace(/_/g, ' '), 0);
    ctx.restore();
    // ---------------- B: sprite sheet
    ctx.save(); ctx.beginPath(); ctx.rect(0, hh, W, hh); ctx.clip();
    this.floor(ctx, hh, hh, this.t * this.scrollK * HERO_PX);
    var gyB = H - 34, cxB = W * 0.46;
    HC.softShadow(ctx, cxB, gyB, 42, 9, 0.35);
    if (this.sheet && this.sheet.length) {
      var fr = this.sheet, mh = 0; fr.forEach(function (f) { mh = Math.max(mh, f.h); });
      var f = fr[Math.floor(this.t * this.fps) % fr.length], ks = HERO_PX * 0.97 / mh;
      ctx.save(); ctx.translate(cxB, gyB); ctx.scale(this.flip ? -ks : ks, ks);
      ctx.drawImage(f.c, -f.ax, -f.fy);
      ctx.restore();
    }
    this.label(ctx, 'B · Sprite sheet', this.sheetHow + '   ' + this.fps + ' fps', hh);
    ctx.restore();
    // divider
    ctx.fillStyle = 'rgba(10,20,50,0.85)'; ctx.fillRect(0, hh - 1, W, 2);
    if (this.fromTitle) HC.Font.draw(ctx, 'tap to go back', W - 6, H - g.safe.b - 12, { align: 'right', color: '#ffffff', scale: 0.62, outline: 'rgba(10,20,50,0.8)' });
  };
  CP.onDown = function () {};
  CP.onMove = function () {};
  CP.onUp = function () { if (this.fromTitle) this.game.setScene(new HC.TitleScene(this.game)); };

  // ------------------------------------------------------------ capture (dev/capture.py)
  // Steps the ?tick loop by hand at 30 fps and POSTs every canvas frame to the capture server.
  CP.capture = function () {
    var self = this, g = this.game, fps = 30, n = Math.round(LOOP * fps);
    var canvas = document.querySelector('canvas');
    function post(url, body) { return fetch(url, { method: 'POST', body: body }); }
    function blob() { return new Promise(function (res) { canvas.toBlob(res, 'image/png'); }); }
    (async function () {
      try {
        while (!self.ready) await new Promise(function (r) { setTimeout(r, 50); });
        HC.devPaused = true;
        await new Promise(function (r) { setTimeout(r, 300); });
        self.t = 0; self.dt = 0; self.anim = new HC.Rig.Animator(null);
        for (var i = 0; i < n; i++) {
          HC.devStep(2);
          await post('/cap/frame/' + i, await blob());
        }
        await post('/cap/done', JSON.stringify({ n: n, fps: fps, w: canvas.width, h: canvas.height, half: Math.round(canvas.height / 2),
          rig: HC.Rig.partStatus(), sheet: self.sheetHow, err: g.lastErr || null }));
      } catch (e) { post('/cap/done', JSON.stringify({ error: String(e && e.stack || e) })); }
    })();
  };
})();
