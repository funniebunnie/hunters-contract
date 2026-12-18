'use strict';
// ---------------------------------------------------------------------------
// animtest.js - ?anim=<actor> screenshot bench for pose frames (js/anim.js).
// Shows one actor on an empty floor, cycling through every state of its state
// machine (tap to skip ahead, ?state=<name> to hold one), with its anchors
// marked: foot line (yellow), hand / back points (cyan / blue), hit-box centre
// (red). A strip along the bottom shows every frame file, dimmed when missing.
// Actors: hero (or hero_thorn ...; ?set= also works), grawl, vharrok, dunemaw,
// pyrepup, frostkit, sparkwing, shellguard, mossling, cindermite, skitter.
// ---------------------------------------------------------------------------
(function () {
  var Anim = HC.Anim;
  function AnimTest(game, actor) {
    this.game = game; this.t = 0;
    actor = (actor || 'hero').toLowerCase();
    // the hero is a bone rig (js/rig.js) unless ?frames asks for the old pose-frame bench
    if (actor.indexOf('hero') === 0 && HC.Rig && !HC.DEBUG.frames) return new RigTest(game);
    if (actor === 'hero' || actor === '1') actor = 'hero_' + (HC.DEBUG.set || 'leather');
    if (actor === 'dunemaw_head') actor = 'dunemaw';
    this.key = actor;
    this.states = Object.keys(Anim.statesOf(actor));
    this.si = 0; this.stT = 0; this.hold = HC.DEBUG.state || null;
    if (this.hold && this.states.indexOf(this.hold) >= 0) this.si = this.states.indexOf(this.hold);
    this.player = new Anim.Player(actor, function (fx) { this.fxT = 0.3; }.bind(this));
    this.fxT = 0;
    this.player.set(this.states[this.si]);
  }
  HC.AnimTest = AnimTest;
  var P = AnimTest.prototype;
  var STEP = 1.5;

  P.update = function (dt) {
    this.t += dt; this.stT += dt;
    if (this.fxT > 0) this.fxT -= dt;
    if (!this.hold && this.stT > STEP) this.next();
    this.player.update(dt);
  };
  P.next = function () {
    this.si = (this.si + 1) % this.states.length; this.stT = 0;
    this.player.want = null; this.player.set(this.states[this.si]); this.player.restart();
  };
  P.onDown = function () { this.hold = null; this.next(); };

  function family(key) {
    if (key.indexOf('hero_') === 0) return 'hero';
    if (Anim.PARTNERS.indexOf(key) >= 0) return 'partner';
    if (Anim.MOBS.indexOf(key) >= 0) return 'mob';
    return 'boss';
  }

  P.draw = function (ctx) {
    var g = this.game, W = g.W, H = g.H, Fn = HC.Font, key = this.key, fam = family(key);
    var bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#bfe6f2'); bg.addColorStop(0.42, '#9fd6c8'); bg.addColorStop(0.43, '#8fca76'); bg.addColorStop(1, '#5ea856');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    var gy = H * 0.66, cx = W / 2;
    // size on this bench (logical px) for the actor's reference frame
    var size = fam === 'hero' ? 150 : fam === 'partner' ? 90 : fam === 'mob' ? 70 : 0;
    var bossW = { grawl: 210, vharrok: 220, dunemaw: 120 }[key] || 200;
    var base = Anim.baseOf(key);
    var fr = this.player.frame(), anc = this.player.anchor(), img = fr || HC.Assets.get(base);
    var stName = this.states[this.si];
    var shown = fr ? base + '_' + this.player.curName : (img ? base + ' (base still)' : 'no art (code fallback in game)');
    // header
    Fn.draw(ctx, key + '  >  ' + stName + (this.hold ? ' (held)' : ''), 8, 8, { color: '#10284a', scale: 1.05 });
    Fn.draw(ctx, shown, 8, 22, { color: fr ? '#1a6a2a' : '#8a3a1a', scale: 0.8 });
    Fn.draw(ctx, 'tap: next state   ?state=name holds one', 8, 34, { color: '#2a4a6a', scale: 0.65 });
    // ground line
    ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.beginPath(); ctx.ellipse(cx, gy, 46, 9, 0, 0, M.TAU); ctx.fill();
    if (img) {
      var u, dw, dh;
      if (fam === 'boss') { u = Anim.unit(key, bossW, true); dw = fr ? img.ow * u : bossW; dh = dw / img.aspect; }
      else { u = Anim.unit(key, size); dh = fr ? img.oh * u : size; dw = dh * img.aspect; }
      dh *= anc.scale || 1; dw *= anc.scale || 1;
      var pp = this.player.popScale(), foot = anc.foot || (fam === 'boss' ? 0.96 : 1);
      var bx = cx + (anc.dx || 0) * 3, by = gy + (anc.dy || 0) * 3;
      if (this.fxT > 0) { var sh = Math.sin(this.t * 80) * 2 * this.fxT * 3; bx += sh; }
      HC.drawActor(ctx, img, bx, by, { h: dh, ay: foot, sx: pp.sx, sy: pp.sy, flip: !!img.facesLeft });
      // anchors (facing right)
      var left = bx - dw / 2, top = by - dh * foot;
      ctx.strokeStyle = '#ffd400'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(left - 6, by); ctx.lineTo(left + dw + 6, by); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.strokeRect(left, top, dw, dh);
      function dot(px, py, col, label) { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(px, py, 2.2, 0, M.TAU); ctx.fill(); Fn.draw(ctx, label, px + 3, py - 3, { color: col, scale: 0.6, outline: 'rgba(0,0,0,0.5)' }); }
      if (anc.hand) dot(left + anc.hand.x * dw, top + anc.hand.y * dh, '#00e5ff', 'hand');
      if (anc.back) dot(left + anc.back.x * dw, top + anc.back.y * dh, '#3a6cff', 'back');
      if (anc.hit) dot(bx + anc.hit.x * (dw / bossW) * 1, by + anc.hit.y, '#ff3a3a', 'hit');
      // weapon in hand for the hero
      if (fam === 'hero' && anc.hand) {
        var wt = HC.DEBUG.weapon || 'hammer', wa = HC.Assets.get('weapon_' + wt), fit = wa && HC.weaponFit(wt, wa);
        if (wa && !fit.skip) {
          var k = dh / HC.HERO.h, axisLen = Math.abs(Math.cos(fit.axis)) * wa.w + Math.abs(Math.sin(fit.axis)) * wa.h;
          if (Math.abs(Math.cos(fit.axis)) > 0.3 && Math.abs(Math.sin(fit.axis)) > 0.3) axisLen = Math.sqrt(wa.w * wa.w + wa.h * wa.h);
          var sc = fit.len * k / axisLen, ang = stName === 'strike' ? 0.6 : stName === 'windup' ? -2.4 : -2.0;
          ctx.save(); ctx.translate(left + anc.hand.x * dw, top + anc.hand.y * dh); ctx.rotate(ang - fit.axis);
          ctx.drawImage(wa.c, -fit.gx * wa.w * sc, -fit.gy * wa.h * sc, wa.w * sc, wa.h * sc); ctx.restore();
        }
      }
    } else {
      Fn.draw(ctx, '(no base still or frames yet)', cx, gy - 40, { color: '#10284a', align: 'center', scale: 0.9 });
    }
    // frame strip
    var names = Anim.framesOf(key), cols = 4, cw = (W - 16) / cols, ch = 44, y0 = H * 0.72;
    ctx.fillStyle = 'rgba(10,30,60,0.55)'; ctx.fillRect(0, y0 - 6, W, H - y0 + 6);
    for (var i = 0; i < names.length; i++) {
      var col = i % cols, row = Math.floor(i / cols), x0 = 8 + col * cw, yy = y0 + row * (ch + 4);
      var fi = HC.Assets.get(base + '_' + names[i]), cur = fr && this.player.curName === names[i];
      ctx.fillStyle = cur ? 'rgba(255,230,120,0.35)' : 'rgba(255,255,255,0.08)'; ctx.fillRect(x0, yy, cw - 4, ch);
      if (fi) { var s2 = Math.min((cw - 8) / fi.w, (ch - 12) / fi.h); ctx.drawImage(fi.c, x0 + (cw - 4 - fi.w * s2) / 2, yy + 2, fi.w * s2, fi.h * s2); }
      Fn.draw(ctx, names[i], x0 + (cw - 4) / 2, yy + ch - 9, { color: fi ? '#ffffff' : 'rgba(255,255,255,0.4)', align: 'center', scale: 0.6 });
    }
  };

  // ---------------------------------------------------------------- 8-direction bench
  // ?pack=<id>&dirtest : the pack hero in all 8 directions x each anim, every cell playing. A tag in
  // each cell says where its art comes from: D drawn, m mirror of the opposite side, ~ the nearest
  // direction drawn, 2 the old one-direction strip (flipped), - not drawn (idle stands in).
  // Tap: one big hero turning through the directions (anim changes after each full turn); tap again
  // for the grid. ?dirtest=big starts big, &state=run holds an anim, &set=thorn another hero.
  var DT_ANIMS = ['idle', 'run', 'attack', 'hurt', 'dodge', 'down'];
  var DT_ROWS = [2, 1, 0, 7, 6, 5, 4, 3]; // s se e ne n nw w sw (Anim.DIRS indices)
  function DirTest(game) {
    this.game = game; this.t = 0; this.big = HC.DEBUG.dirtest === 'big'; this.bt = 0;
    this.key = 'hero_' + (HC.DEBUG.set || 'leather');
    var S = HC.Assets.STRIPS[this.key] || {};
    // a pack that only draws hero_leather uses it for every set (as in a hunt)
    if (!HC.Assets.STRIPS[this.key] && HC.Assets.STRIPS.hero_leather) { this.key = 'hero_leather'; S = HC.Assets.STRIPS.hero_leather; }
    this.anims = DT_ANIMS.slice();
    this.hold = HC.DEBUG.state && this.anims.indexOf(HC.DEBUG.state) >= 0 ? HC.DEBUG.state : null;
    this.S = S;
  }
  HC.DirTest = DirTest;
  var DP = DirTest.prototype;
  DP.update = function (dt) { this.t += dt; this.bt += dt; };
  DP.onDown = function () { this.big = !this.big; this.bt = 0; };
  // the strip for anim in direction di, the frame to show at time t, and where it came from
  DP.cell = function (anim, di, t) {
    var lr = Anim.dirSide(di) || 1, sp = Anim.stripFor(this.key, anim, null, di, lr);
    if (!sp) return null;
    var n = sp.names.length, f = Math.floor(t * sp.fps);
    // a one-shot (attack, hurt) plays, holds its last frame a moment, and starts again
    var fi = sp.loop ? f % n : Math.min(n - 1, f % (n + Math.max(2, Math.round(sp.fps * 0.5))));
    var img = HC.Assets.get(sp.names[fi]), tag;
    var wanted = Anim.STRIP_ALIAS[anim] || [anim];
    if (wanted.indexOf(sp.anim) < 0) tag = '-';
    else if (sp.flip === undefined) tag = '2';
    else tag = !sp.exact ? '~' : sp.flip ? 'm' : 'D';
    var flip = sp.flip !== undefined ? sp.flip : (lr < 0) !== !!(img && img.facesLeft);
    return { img: img, flip: flip, tag: tag, n: n, fi: fi, sp: sp };
  };
  var TAGCOL = { D: '#1f8a3a', m: '#2a5ad0', '~': '#d07a10', '2': '#8a3a8a', '-': '#c02020' };
  function arrow(ctx, x, y, di, len, col) {
    var a = di * Math.PI / 4, dx = Math.cos(a) * len, dy = Math.sin(a) * len * 0.5;
    ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + dx, y + dy); ctx.stroke();
    var ha = Math.atan2(dy, dx);
    ctx.beginPath(); ctx.moveTo(x + dx, y + dy); ctx.lineTo(x + dx - Math.cos(ha - 0.5) * 3, y + dy - Math.sin(ha - 0.5) * 3); ctx.lineTo(x + dx - Math.cos(ha + 0.5) * 3, y + dy - Math.sin(ha + 0.5) * 3); ctx.fill();
  }
  DP.draw = function (ctx) {
    var g = this.game, W = g.W, H = g.H, Fn = HC.Font, self = this;
    var bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#cfe8e0'); bg.addColorStop(1, '#9cc89a');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    var dirsOn = Anim.hasDirs(this.key), pk = HC.Assets.packId;
    Fn.draw(ctx, 'dirtest  ' + this.key + '  pack:' + pk + (dirsOn ? '  (8 dirs)' : '  (no _<dir> strips: 2-dir)'), 6, 5, { color: '#10284a', scale: 0.7 });
    Fn.draw(ctx, 'D drawn  m mirror  ~ nearest  2 old strip  - none', 6, 15, { color: '#2a4a6a', scale: 0.6 });
    if (!HC.Assets.STRIPS[this.key]) { Fn.draw(ctx, 'this pack has no hero strips (use ?pack=<id>)', W / 2, H / 2, { color: '#8a3a1a', align: 'center', scale: 0.8 }); return; }
    if (this.big) return this.drawBig(ctx, W, H);
    var top = 34, left = 18, cw = (W - left - 2) / this.anims.length, rh = (H - top - 4) / 8;
    var heroH = Math.min(rh * 0.78, cw * 1.25), u = Anim.unit(this.key, heroH);
    this.anims.forEach(function (an, ci) { Fn.draw(ctx, an, left + cw * (ci + 0.5), top - 9, { color: '#10284a', align: 'center', scale: 0.6 }); });
    for (var r = 0; r < 8; r++) {
      var di = DT_ROWS[r], y = top + rh * r;
      ctx.fillStyle = r % 2 ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.04)'; ctx.fillRect(0, y, W, rh);
      Fn.draw(ctx, Anim.DIRS[di].toUpperCase(), 2, y + rh / 2 - 3, { color: '#10284a', scale: 0.7 });
      for (var ci = 0; ci < this.anims.length; ci++) {
        var c = this.cell(this.anims[ci], di, this.t + ci * 0.13), x = left + cw * (ci + 0.5), gy = y + rh - 6;
        ctx.fillStyle = 'rgba(0,0,0,0.14)'; ctx.beginPath(); ctx.ellipse(x, gy, cw * 0.3, 2.6, 0, 0, M.TAU); ctx.fill();
        arrow(ctx, x, gy, di, cw * 0.32, 'rgba(200,40,40,0.55)');
        if (!c || !c.img) continue;
        HC.drawActor(ctx, c.img, x, gy, { h: c.img.oh * u, ay: 1, flip: c.flip });
        ctx.fillStyle = TAGCOL[c.tag]; ctx.fillRect(x + cw / 2 - 9, y + 2, 8, 8);
        Fn.draw(ctx, c.tag, x + cw / 2 - 5, y + 3, { color: '#ffffff', align: 'center', scale: 0.55 });
      }
    }
  };
  DP.drawBig = function (ctx, W, H) {
    var Fn = HC.Font, PER = 0.8, k = Math.floor(this.bt / PER), di = DT_ROWS[k % 8];
    var an = this.hold || this.anims[Math.floor(k / 8) % this.anims.length];
    var c = this.cell(an, di, this.bt), gx = W / 2, gy = H * 0.62, u = Anim.unit(this.key, 150);
    ctx.fillStyle = 'rgba(0,0,0,0.14)'; ctx.beginPath(); ctx.ellipse(gx, gy, 52, 12, 0, 0, M.TAU); ctx.fill();
    ctx.strokeStyle = '#ffd400'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(gx - 80, gy); ctx.lineTo(gx + 80, gy); ctx.stroke();
    arrow(ctx, gx, gy, di, 70, 'rgba(200,40,40,0.7)');
    if (c && c.img) HC.drawActor(ctx, c.img, gx, gy, { h: c.img.oh * u, ay: 1, flip: c.flip });
    Fn.draw(ctx, an + '  facing ' + Anim.DIRS[di].toUpperCase() + (this.hold ? ' (held)' : ''), 6, 30, { color: '#10284a', scale: 1 });
    if (c) {
      Fn.draw(ctx, c.img ? c.img.name + (c.flip ? '  (mirrored)' : '') : 'no frame', 6, 44, { color: '#1a3a5a', scale: 0.62 });
      Fn.draw(ctx, 'frame ' + (c.fi + 1) + '/' + c.n + '   source: ' + { D: 'drawn', m: 'mirror', '~': 'nearest direction', '2': 'old 2-dir strip', '-': 'not drawn (idle)' }[c.tag], 6, 54, { color: TAGCOL[c.tag], scale: 0.62 });
    }
    Fn.draw(ctx, 'tap: grid   ?state=run holds an anim', 6, H - 12, { color: '#2a4a6a', scale: 0.6 });
  };

  // ---------------------------------------------------------------- rig bench
  // ?anim=hero[&weapon=blades|hammer|bow][&gear=helm,mail,gloves,legs e.g. thorn,ember,leather,dune]
  // [&state=clip][&bones=0][&speed=0.5]. Tap for the next clip.
  function RigTest(game) {
    var Rg = HC.Rig;
    this.game = game; this.t = 0; this.stT = 0;
    this.type = HC.DEBUG.weapon && HC.MOVES[HC.DEBUG.weapon] ? HC.DEBUG.weapon : 'hammer';
    var g = (HC.DEBUG.gear || HC.DEBUG.set || 'leather').split(','), sl = ['helm', 'mail', 'gloves', 'legs'];
    this.sets = {}; for (var i = 0; i < 4; i++) { var v = g[Math.min(i, g.length - 1)]; this.sets[sl[i]] = v === 'base' || v === 'none' ? null : v; }
    var ty = this.type, order = ['idle', 'run', 'windup_' + ty, 'strike_' + ty, 'windup_' + ty + '_b', 'strike_' + ty + '_b', 'windup_' + ty + '_up', 'strike_' + ty + '_up',
      'charge_' + ty, 'spin_' + ty, 'dash_' + ty, 'hurt', 'cower', 'down', 'getup', 'dodge', 'carve', 'potion'];
    this.clips = order.filter(function (n) { return Rg.CLIPS[n]; });
    this.si = 0; this.hold = HC.DEBUG.state && this.clips.indexOf(HC.DEBUG.state) >= 0 ? HC.DEBUG.state : null;
    if (this.hold) this.si = this.clips.indexOf(this.hold);
    this.anim = new Rg.Animator(function () { this.fxT = 0.25; }.bind(this)); this.fxT = 0;
    this.speed = parseFloat(HC.DEBUG.speed) || 1;
    this.cache = {};
    var fake = Object.create(HC.Player.prototype);
    fake.type = ty; fake.weapon = HC.Art.weapon(ty, null); fake.hitFlash = 0; fake.state = 'free';
    this.fake = fake;
  }
  HC.RigTest = RigTest;
  var RP = RigTest.prototype;
  var ONE = { windup: 0.35, strike: 0.6, hurt: 0.5, down: 0.9, getup: 0.7, dodge: 0.5, potion: 1 };
  RP.len = function (n) { var c = HC.Rig.CLIPS[n]; return c.loop ? 1.6 : (ONE[n.split('_')[0]] || 0.7); };
  RP.update = function (dt) {
    dt *= this.speed; this.t += dt; this.stT += dt;
    if (this.fxT > 0) this.fxT -= dt;
    var n = this.clips[this.si], c = HC.Rig.CLIPS[n], L = this.len(n);
    if (!this.hold && this.stT > L + (c.loop ? 0 : 0.5)) this.next();
    this.dt = dt;
  };
  RP.next = function () { this.si = (this.si + 1) % this.clips.length; this.stT = 0; };
  RP.onDown = function () { this.hold = null; this.next(); };
  RP.draw = function (ctx) {
    var g = this.game, W = g.W, H = g.H, Fn = HC.Font, Rg = HC.Rig, n = this.clips[this.si], c = Rg.CLIPS[n];
    var bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#bfe6f2'); bg.addColorStop(0.42, '#9fd6c8'); bg.addColorStop(0.43, '#8fca76'); bg.addColorStop(1, '#5ea856');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    var p = c.loop ? this.t / c.d : Math.min(1, this.stT / this.len(n));
    if (this.hold && !c.loop) p = (this.stT % (this.len(n) + 0.5)) / this.len(n);
    var pose = Object.assign({}, this.anim.pose(n, p, this.dt || 0, this.type)), self = this;
    var sx = 1, sy = 1; if (pose.sq) { sy = 1 - pose.sq; sx = 1 + pose.sq * 0.6; }
    var gy = H * 0.6, cx = W / 2, k = 150 / HC.HERO.h;
    ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.beginPath(); ctx.ellipse(cx, gy, 46, 9, 0, 0, M.TAU); ctx.fill();
    ctx.strokeStyle = '#ffd400'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(cx - 70, gy); ctx.lineTo(cx + 70, gy); ctx.stroke();
    var wimg = HC.Assets.get('weapon_' + this.type), wo = { pull: pose.pull || 0, bowAim: this.type === 'bow' && /bow/.test(n) ? 0 : undefined };
    ctx.save(); ctx.translate(cx, gy); ctx.scale(k, k);
    Rg.render(ctx, { sets: this.sets, pose: pose, x: 0, y: 0, h: HC.HERO.h, lr: 1, sx: sx, sy: sy, cache: this.cache,
      showW: n !== 'potion' && n !== 'down' && n !== 'getup', showW2: this.type === 'blades', behind: Rg.HOLD[this.type] && Rg.HOLD[this.type].behind && Rg.HOLD_CLIPS[n],
      weapon: function (c2, hx, hy, ang, second) { self.fake.drawWeaponArt(c2, wimg, hx, hy, ang, wo, self.t, second); },
      bones: HC.DEBUG.bones !== '0' });
    ctx.restore();
    var ps = Rg.partStatus(), gear = ['helm', 'mail', 'gloves', 'legs'].map(function (s) { return s + ':' + (self.sets[s] || 'base'); }).join('  ');
    Fn.draw(ctx, 'hero rig  >  ' + n + (this.hold ? ' (held)' : ''), 8, 8, { color: '#10284a', scale: 1.05 });
    Fn.draw(ctx, gear + '   weapon:' + this.type, 8, 22, { color: '#1a3a5a', scale: 0.62 });
    Fn.draw(ctx, ps.real ? 'parts: ' + ps.ok + '/' + ps.n + ' from assets/rig' : 'parts: placeholder capsules (assets/rig not in yet)' + (ps.json ? '' : ', no hero.json'), 8, 32, { color: ps.real ? '#1a6a2a' : '#8a3a1a', scale: 0.62 });
    Fn.draw(ctx, 'tap: next clip   ?state= ?gear= ?weapon= ?bones=0 ?speed=', 8, 42, { color: '#2a4a6a', scale: 0.6 });
    // clip list
    var y0 = H * 0.68, cols = 3, cw = (W - 16) / cols;
    ctx.fillStyle = 'rgba(10,30,60,0.55)'; ctx.fillRect(0, y0 - 6, W, H - y0 + 6);
    for (var i = 0; i < this.clips.length; i++) {
      var x0 = 8 + (i % cols) * cw, yy = y0 + Math.floor(i / cols) * 15, cur = i === this.si;
      ctx.fillStyle = cur ? 'rgba(255,230,120,0.4)' : 'rgba(255,255,255,0.08)'; ctx.fillRect(x0, yy, cw - 4, 13);
      Fn.draw(ctx, this.clips[i], x0 + 3, yy + 3, { color: '#ffffff', scale: 0.6 });
    }
    // part files
    var yP = y0 + Math.ceil(this.clips.length / cols) * 15 + 6;
    Fn.draw(ctx, 'assets/rig/<variant>_<part>.png', 8, yP, { color: '#ffe27a', scale: 0.6 }); yP += 10;
    Rg.VARIANTS.forEach(function (v, vi) {
      Fn.draw(ctx, v, 8, yP + vi * 9, { color: '#c8d8ff', scale: 0.55 });
      Rg.PARTS.forEach(function (pt, pi) { var ok = Rg.status[v + '_' + pt] === 'ok'; ctx.fillStyle = ok ? '#60e080' : 'rgba(255,255,255,0.25)'; ctx.fillRect(56 + pi * 30, yP + vi * 9 + 1, 26, 6); });
    });
    Rg.PARTS.forEach(function (pt, pi) { Fn.draw(ctx, pt.slice(0, 5), 56 + pi * 30, yP + 46, { color: '#c8d8ff', scale: 0.5 }); });
  };
})();
