'use strict';
// ---------------------------------------------------------------------------
// camp.js - Title, Camp (contracts / forge / gear / pack) and Results scenes
// ---------------------------------------------------------------------------
(function () {
  var F = function () { return HC.Font; };
  var U = function () { return HC.UI; };
  var D = function () { return HC.Data; };
  var Au = function () { return HC.Audio; };

  // ---------------------------------------------------------- shared backdrop
  // bright daytime vista (used when bg PNGs are missing), hi-res
  var backdropCache = {};
  function backdrop(W, h, seed) {
    var res = Math.min(3, (HC.game && HC.game.rs) || 2);
    var key = Math.round(W) + 'x' + Math.round(h) + ':' + seed + ':' + res;
    if (backdropCache[key]) return backdropCache[key];
    var c = HC.makeHiCanvas(W, h, res), x = c.ctx, R = HC.rng(seed);
    var g = x.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#5ab4f0'); g.addColorStop(0.5, '#a6dcff'); g.addColorStop(0.75, '#e8f6ff'); g.addColorStop(1, '#c8ecb0');
    x.fillStyle = g; x.fillRect(0, 0, W, h);
    // clouds
    for (var i = 0; i < 6; i++) {
      var cx = R.range(-20, W + 20), cy = R.range(h * 0.06, h * 0.4), cw = R.range(26, 50);
      x.fillStyle = 'rgba(255,255,255,0.85)';
      for (var k = 0; k < 4; k++) { x.beginPath(); x.ellipse(cx + (k - 1.5) * cw * 0.3, cy - (k % 2) * 4, cw * 0.3, cw * 0.18, 0, 0, M.TAU); x.fill(); }
    }
    var noise = HC.World.makeNoise(seed);
    var layers = [['#8cc8e8', 0.52, 50, 0.3], ['#6db86a', 0.66, 36, 0.28], ['#4c9a4e', 0.78, 24, 0.22], ['#367c3c', 0.9, 16, 0.16]];
    layers.forEach(function (L, li) {
      x.fillStyle = L[0];
      x.beginPath(); x.moveTo(0, h);
      for (var px = 0; px <= W; px += 2) x.lineTo(px, h * L[1] - noise.fbm(px / L[2] + li * 10, li * 3, 3) * h * L[3]);
      x.lineTo(W, h); x.closePath(); x.fill();
    });
    c.img = c;
    backdropCache[key] = c;
    return c;
  }
  function drawBackdrop(ctx, W, h, seed) { var c = backdrop(W, h, seed); ctx.drawImage(c, 0, 0, W, h); }
  // draw a PNG to cover a rect (crop, keep aspect); fy = vertical focus 0..1
  function cover(ctx, a, x, y, w, h, fy) {
    var s = Math.max(w / a.w, h / a.h), dw = a.w * s, dh = a.h * s;
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    if (a.pix) ctx.imageSmoothingEnabled = false;
    ctx.drawImage(a.c, x + (w - dw) / 2, y + (h - dh) * (fy === undefined ? 0.5 : fy), dw, dh);
    ctx.restore();
  }
  HC.coverImage = cover;
  // hero (sprite or pixel stand-in) standing at x, y (feet)
  var rigCache = {}, rigFake = null;
  function drawHeroStanding(ctx, save, x, y, h, t, flip) {
    var Ar = D().armor, eq = save.equip, AS = HC.Assets;
    var set = Ar[eq.mail] ? Ar[eq.mail].set : 'leather';
    var packHero = AS.pack && AS.packOwns && (AS.packOwns('hero_leather') || AS.packOwns('hero_' + set));
    if (HC.Rig && HC.Rig.active() && !packHero) {
      // paper-doll rig: every equipped slot shows on its own body part
      var wt = D().weapons[eq.weapon], ty = wt.type, Rg = HC.Rig;
      if (!rigFake || rigFake.type !== ty || rigFake.elem !== wt.elem) { rigFake = Object.create(HC.Player.prototype); rigFake.type = ty; rigFake.elem = wt.elem; rigFake.weapon = HC.Art.weapon(ty, wt.elem); rigFake.hitFlash = 0; rigFake.state = 'free'; }
      var pose = Rg.sample('idle', t / Rg.CLIPS.idle.d), hold = Rg.HOLD[ty] || {};
      Object.keys(hold).forEach(function (q) { if (q !== 'behind') pose[q] = hold[q]; });
      var k = h / HC.HERO.h, wimg = HC.Assets.get('weapon_' + ty);
      HC.softShadow(ctx, x, y, h * 0.24, h * 0.07, 0.4);
      ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
      Rg.render(ctx, { sets: D().equippedSets(save), pose: pose, x: 0, y: 0, h: HC.HERO.h, lr: flip ? -1 : 1, cache: rigCache, showW: true, showW2: ty === 'blades', behind: hold.behind,
        weapon: function (c2, hx, hy, ang, second) { rigFake.drawWeaponArt(c2, wimg, hx, hy, ang, {}, t, second); } });
      ctx.restore();
      return;
    }
    var a = packHero && !AS.packOwns('hero_' + set) ? AS.get('hero_leather') : AS.get('hero_' + set) || AS.get('hero_leather');
    var br = Math.sin(t * 3.2);
    HC.softShadow(ctx, x, y, h * 0.24, h * 0.07, 0.4);
    if (a) {
      // weapon slung behind
      var w = D().weapons[eq.weapon], wa = HC.Assets.get('weapon_' + w.type);
      if (wa && HC.weaponFit && HC.weaponFit(w.type, wa).skip) wa = null;
      if (wa) {
        var len = { blades: 19, hammer: 30, bow: 30, lance: 34 }[w.type] * h / 46, k = len / Math.max(wa.w, wa.h);
        ctx.save(); ctx.translate(x - h * 0.06 * (flip ? -1 : 1), y - h * 0.62); ctx.rotate((flip ? 1 : -1) * 0.5);
        if (wa.pix) ctx.imageSmoothingEnabled = false;
        ctx.drawImage(wa.c, -wa.w * k / 2, -wa.h * k / 2, wa.w * k, wa.h * k); ctx.restore();
      }
      HC.drawActor(ctx, a, x, y, { h: h, flip: !!flip !== !!a.facesLeft, sy: 1 + br * 0.016, sx: 1 - br * 0.008 });
    } else {
      var sets = { helm: D().sets[Ar[eq.helm].set].pal, mail: D().sets[Ar[eq.mail].set].pal, legs: D().sets[Ar[eq.legs].set].pal };
      var wp = D().weapons[eq.weapon];
      var sc = h / 20;
      HC.drawSprite(ctx, HC.Art.weapon(wp.type, wp.elem), x - 3 * sc, y - 11 * sc, wp.type === 'bow' ? 0.5 : -2.1, false, 0.9 * sc, 0.9 * sc);
      HC.drawSprite(ctx, HC.Art.hunter(sets, 'side', 0), x, y - 9 * sc + (br > 0.7 ? sc * 0.5 : 0), 0, !!flip, sc, sc);
    }
  }
  HC.drawHeroStanding = drawHeroStanding;
  function drawPartnerIcon(ctx, pid, x, y, r, locked) {
    var P = D().partners[pid], col = locked ? '#6a7490' : P.col;
    ctx.fillStyle = 'rgba(8,16,40,0.55)'; ctx.beginPath(); ctx.arc(x, y + 1, r + 1.2, 0, M.TAU); ctx.fill();
    var g = ctx.createLinearGradient(0, y - r, 0, y + r);
    g.addColorStop(0, HC.colorMix(col, '#ffffff', 0.5)); g.addColorStop(1, HC.colorMix(col, '#000000', 0.2));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, M.TAU); ctx.fill();
    var a = HC.Assets.get('partner_' + pid);
    if (a && !locked) { ctx.save(); ctx.beginPath(); ctx.arc(x, y, r - 0.5, 0, M.TAU); ctx.clip(); HC.drawActor(ctx, a, x, y + r * 0.92, { h: r * 2 }); ctx.restore(); }
    else if (!locked && HC.Partner) { ctx.save(); ctx.beginPath(); ctx.arc(x, y, r - 0.5, 0, M.TAU); ctx.clip(); ctx.translate(x - r * 0.12, y + r * 0.82); ctx.scale(r / 11, r / 11); HC.Partner.prototype.drawFallback.call({ id: pid, col: P.col, face: 1 }, ctx, 0, 0, performance.now() / 1000, 0); ctx.restore(); }
    else F().draw(ctx, locked ? '?' : P.name[0], x, y - 4.5, { color: '#ffffff', align: 'center', scale: 1.1, outline: 'rgba(10,20,50,0.6)' });
  }
  HC.drawPartnerIcon = drawPartnerIcon;
  // which threats the current loadout answers
  var COUNTER = {
    'Quill volley': function (st) { return st.partner === 'pyrepup' || st.has.quillguard; },
    'Charges': function (st) { return st.partner === 'shellguard'; },
    'Dive bomb': function (st) { return st.partner === 'shellguard'; },
    'Burns': function (st) { return st.partner === 'frostkit' || st.has.fireproof; },
    'Burrows': function (st) { return st.partner === 'sparkwing'; },
    'Tremors': function (st) { return !!st.has.footing; },
    'Thornbeds': function (st) { return !!st.has.quillguard; },
    'Meteor rain': function (st) { return st.partner === 'shellguard' || st.has.fireproof; },
    'Quicksand': function (st) { return !!st.has.footing; },
    'Pack howl': function (st) { return st.partner === 'shellguard' || !!st.has.packward; },
    'Ice ground': function (st) { return !!st.has.warm || st.partner === 'hearthmoth'; },
    'Ice spires (half HP)': function (st) { return st.partner === 'hearthmoth' || null; },
    'Mire Surge (half HP)': function (st) { return st.partner === 'bubblefrog' || null; },
    'Avalanche leap': function (st) { return st.partner === 'shellguard'; },
    'Regrowing heads': function (st) { return st.partner === 'pyrepup' || st.partner === 'bubblefrog' || st.elem === 'fire' || st.elem === 'venom'; },
    'Acid pools': function (st) { return !!st.has.antivenom || st.partner === 'bubblefrog'; },
    'Grid lightning': function (st) { return st.partner === 'sparkwing' || !!st.has.grounded; },
    'Magnet Roar': function (st) { return st.partner === 'sparkwing' || !!st.has.grounded || null; },
    'Gusts': function (st) { return !!st.has.anchor; },
    'Storm clouds (half HP)': function (st) { return st.partner === 'sparkwing' || null; }
  };
  HC.threatCountered = function (tag, st) { return COUNTER[tag] ? COUNTER[tag](st) : null; };

  // ======================================================== TITLE
  function Title(game) { this.game = game; this.t = 0; this.embers = []; }
  HC.TitleScene = Title;
  Title.prototype.update = function (dt) {
    this.t += dt;
    if (Math.random() < dt * 14) this.embers.push({ x: Math.random() * this.game.W, y: this.game.H + 2, vy: -(14 + Math.random() * 30), vx: (Math.random() - 0.5) * 8, t: 0 });
    for (var i = this.embers.length - 1; i >= 0; i--) { var e = this.embers[i]; e.t += dt; e.x += e.vx * dt; e.y += e.vy * dt; if (e.y < -4) this.embers.splice(i, 1); }
  };
  Title.prototype.draw = function (ctx) {
    var g = this.game, W = g.W, H = g.H, t = this.t;
    var bg = HC.Assets.get('arena_glade') || HC.Assets.get('camp');
    if (bg) cover(ctx, bg, 0, 0, W, H, 0.5); else drawBackdrop(ctx, W, H, 5);
    var sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, 'rgba(20,50,110,0.35)'); sky.addColorStop(0.45, 'rgba(20,50,110,0)'); sky.addColorStop(1, 'rgba(10,30,60,0.45)');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    var gy = H * 0.74;
    // the boss looms, the hunter stands ready
    var boss = HC.Assets.get('boss_grawl');
    if (boss) {
      var bw = W * 1.0;
      HC.softShadow(ctx, W * 0.6, gy - 6, bw * 0.36, bw * 0.08, 0.4);
      HC.drawActor(ctx, boss, W * 0.6, gy - 6 + Math.sin(t * 1.3) * 1.2, { w: bw, flip: !boss.facesLeft, sy: 1 + Math.sin(t * 2.4) * 0.012 });
    } else {
      var G = HC.MArt.grawl;
      ctx.save(); ctx.imageSmoothingEnabled = false;
      ctx.translate(W * 0.6, gy - 6); ctx.scale(-2.2, 2.2); ctx.globalAlpha = 0.95;
      [[G.legBfar, -11, -21], [G.legFfar, 17, -21], [G.body, 0, -24], [G.legB, -14, -21], [G.legF, 14, -21]].forEach(function (p) { ctx.drawImage(p[0].img, p[1] - p[0].ox, p[2] - p[0].oy); });
      ctx.drawImage(G.head.img, 30 - G.head.ox, -30 - G.head.oy);
      ctx.drawImage(G.tail.img, -30 - G.tail.ox, -26 - G.tail.oy);
      ctx.restore();
    }
    drawHeroStanding(ctx, g.save, W * 0.27, H * 0.9, H * 0.3, t, false);
    this.embers.forEach(function (e) { ctx.globalAlpha = 0.8; ctx.fillStyle = e.t % 0.4 < 0.2 ? '#fff6c0' : '#ffd060'; ctx.beginPath(); ctx.arc(e.x, e.y, 0.8, 0, M.TAU); ctx.fill(); });
    ctx.globalAlpha = 1;
    // logo
    var ly = H * 0.1;
    F().draw(ctx, "HUNTER'S", W / 2, ly, { scale: 2.6, align: 'center', color: '#ffe27a', outline: 'rgba(90,40,0,0.9)' });
    F().draw(ctx, 'CONTRACT', W / 2, ly + 24, { scale: 3.2, align: 'center', color: '#ffffff', outline: 'rgba(16,40,100,0.95)' });
    F().draw(ctx, '\u2014  II  \u2014', W / 2, ly + 52, { scale: 1.5, align: 'center', color: '#ffe27a', outline: 'rgba(90,40,0,0.9)' });
    F().draw(ctx, 'Read the beast. Pick your partner. Carve.', W / 2, ly + 72, { align: 'center', color: '#ffffff', outline: 'rgba(16,40,100,0.8)', scale: 0.9 });
    var pa = 0.7 + 0.3 * Math.sin(t * 4), py = H - g.safe.b - 50, pw = 108, pxc = W * 0.69;
    ctx.globalAlpha = pa;
    HC.UI.window(ctx, pxc - pw / 2, py - 5, pw, 22, { r: 11, alpha: 0.85, noInner: true });
    F().draw(ctx, 'Tap to begin', pxc, py, { align: 'center', color: '#ffffff', scale: 1.3 });
    ctx.globalAlpha = 1;
    F().draw(ctx, 'One thumb. Portrait. Sound on!', W / 2, H - g.safe.b - 14, { align: 'center', color: '#e6f2ff', outline: 'rgba(16,40,100,0.8)', scale: 0.8 });
    // art direction samples (temporary: rig vs sprite sheet, js/compare.js)
    if (HC.CompareScene) {
      var ab = this.abBtn = { x: W - g.safe.r - 92, y: g.safe.t + 6, w: 86, h: 18 };
      HC.UI.window(ctx, ab.x, ab.y, ab.w, ab.h, { r: 9, alpha: 0.85, noInner: true });
      F().draw(ctx, 'A/B art samples', ab.x + ab.w / 2, ab.y + 5, { align: 'center', color: '#ffe27a', scale: 0.8 });
    }
  };
  Title.prototype.onDown = function () {};
  Title.prototype.onMove = function () {};
  Title.prototype.onUp = function (p) {
    var ab = this.abBtn;
    if (ab && p && p.x >= ab.x - 4 && p.x <= ab.x + ab.w + 4 && p.y >= ab.y - 4 && p.y <= ab.y + ab.h + 4) { this.game.setScene(new HC.CompareScene(this.game, true)); return; }
    Au().play('confirm'); this.game.goCamp();
  };
  Title.prototype.onKey = function (c, d) { if (d && (c === 'Enter' || c === 'Space')) this.onUp(); };

  // ======================================================== CAMP
  function Camp(game) {
    this.game = game; this.t = 0;
    this.tab = game.campTab || 'hunt';
    this.sel = { hunt: null, forge: null, gear: null, pack: null, notes: null };
    this.notesMode = 'beasts';
    if (HC.Progress) {
      HC.Progress.ensure(game.save);
      var nf = HC.Progress.check(game.save, null);
      if (nf.length) HC.Data.save(game.save);
      var ff = game.pendingFeats && game.pendingFeats.length ? game.pendingFeats : nf;
      if (ff.length) this.featToast = { f: ff[0], t: 0, more: ff.length - 1 };
      game.pendingFeats = null;
    }
    this.forgeMode = 'weapons';
    this.scroll = new HC.UI.Scroller();
    this.fire = [];
    this.sparks = [];
    this.confirmReset = 0;
    var s = game.save, firstOpen = null;
    D().contracts.forEach(function (c) { if (!firstOpen && D().contractUnlocked(s, c) && !s.cleared[c.id]) firstOpen = c.id; });
    this.sel.hunt = firstOpen || 'c1';
    Au().playMusic('camp');
  }
  HC.CampScene = Camp;
  var C = Camp.prototype;

  C.layout = function () {
    var g = this.game, W = g.W, H = g.H, sf = g.safe;
    var sceneH = Math.round(Math.max(100, Math.min(160, H * 0.26)));
    var top = sf.t;
    var tabsY = top + sceneH + 2;
    var listY = tabsY + 26;
    var detailH = this.tab === 'pack' ? 54 : this.tab === 'gear' || this.tab === 'notes' ? 0 : this.tab === 'hunt' ? 172 : 96;
    var bottom = H - sf.b - 4;
    return { W: W, H: H, top: top, sceneH: sceneH, tabsY: tabsY, listY: listY, listH: bottom - listY - detailH - (detailH ? 4 : 0), detailY: bottom - detailH, detailH: detailH, x0: sf.l + 4, w: W - sf.l - sf.r - 8 };
  };

  C.update = function (dt) {
    this.t += dt;
    if (this.featToast && this.featToast.t0 !== undefined && this.t - this.featToast.t0 > 4) this.featToast = null;
    this.scroll.update(dt);
    if (this.confirmReset > 0) this.confirmReset -= dt;
    if (Math.random() < dt * 30) this.fire.push({ x: (Math.random() - 0.5) * 6, y: 0, vy: -(14 + Math.random() * 18), vx: (Math.random() - 0.5) * 6, t: 0, life: 0.5 + Math.random() * 0.5 });
    for (var i = this.fire.length - 1; i >= 0; i--) { var f = this.fire[i]; f.t += dt; f.x += f.vx * dt; f.y += f.vy * dt; if (f.t > f.life) this.fire.splice(i, 1); }
    for (var j = this.sparks.length - 1; j >= 0; j--) { var s = this.sparks[j]; s.t += dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 120 * dt; if (s.t > 0.6) this.sparks.splice(j, 1); }
    if (this.hammerT > 0) this.hammerT -= dt;
  };

  C.drawScene = function (ctx, L) {
    var W = L.W, t = this.t, sh = L.sceneH, top = L.top, s = this.game.save;
    var bg = HC.Assets.get('camp');
    var gy = top + sh - 10;
    if (bg) cover(ctx, bg, 0, 0, W, top + sh, 0.8);
    else {
      drawBackdrop(ctx, W, top + sh, 11);
      var A = HC.Art.props;
      ctx.fillStyle = '#5aa84e'; ctx.fillRect(0, gy - 12, W, top + sh - gy + 12);
      HC.drawSprite(ctx, A.tent, W * 0.16, gy, 0, false, 1.6, 1.6);
      HC.drawSprite(ctx, A.board, W * 0.88, gy - 2, 0, false, 1.4, 1.4);
      HC.drawSprite(ctx, A.anvil, W * 0.7, gy + 2, 0, false, 1.4, 1.4);
      HC.drawSprite(ctx, A.logs, W * 0.52, gy + 2, 0, false, 1.4, 1.4);
      var fx = W * 0.52, fy = gy - 2;
      this.fire.forEach(function (f) {
        var k = f.t / f.life;
        ctx.fillStyle = k < 0.3 ? '#fff0a0' : k < 0.6 ? '#ffa030' : '#ff6010';
        ctx.beginPath(); ctx.arc(fx + f.x, fy - 3 + f.y, k < 0.5 ? 1.6 : 1, 0, M.TAU); ctx.fill();
      });
    }
    // soft bottom fade into the menus
    var fade = ctx.createLinearGradient(0, top + sh - 30, 0, top + sh);
    fade.addColorStop(0, 'rgba(20,50,100,0)'); fade.addColorStop(1, 'rgba(20,50,100,0.55)');
    ctx.fillStyle = fade; ctx.fillRect(0, top + sh - 30, W, 30);
    // forge sparks
    this.sparks.forEach(function (sp) { ctx.fillStyle = sp.t < 0.3 ? '#fff6a0' : '#ffa040'; ctx.beginPath(); ctx.arc(sp.x, sp.y, 0.9, 0, M.TAU); ctx.fill(); });
    // hunter + partner
    var heroH = Math.min(sh * 0.62, 78);
    drawHeroStanding(ctx, s, W * 0.36, gy, heroH, t, false);
    var pid = s.partner;
    if (pid) {
      var pa = HC.Assets.get('partner_' + pid), px = W * 0.36 + heroH * 0.42, py = gy + 2;
      var fly = pid === 'sparkwing' || pid === 'frostkit', bob = fly ? 10 + Math.sin(t * 4) * 2 : Math.abs(Math.sin(t * 3)) * 0.8;
      HC.softShadow(ctx, px, py, heroH * 0.14, heroH * 0.045, 0.35);
      if (pa) HC.drawActor(ctx, pa, px, py - bob, { h: heroH * 0.5, flip: !pa.facesLeft, sy: 1 + Math.sin(t * 5) * 0.03, sx: 1 - Math.sin(t * 5) * 0.02 });
      else drawPartnerIcon(ctx, pid, px, py - heroH * 0.22 - bob, heroH * 0.16, false);
    }
    if (this.hammerT > 0) {
      var hk = Math.abs(Math.sin(this.hammerT * 18));
      HC.drawSprite(ctx, HC.Art.icon('hammer', '#c8d2e4'), W * 0.72, gy - 18 - hk * 8, -0.6 - hk * 0.8, false, 1.3, 1.3);
    }
    // header: portrait, title, coins, mute
    HC.UI.portrait(ctx, L.x0 + 12, top + 15, 11, t);
    F().draw(ctx, "Hunter's Camp", L.x0 + 27, top + 6, { color: '#ffffff', outline: 'rgba(16,40,100,0.9)', scale: 1.05 });
    var myTitle = HC.Progress && HC.Progress.title(s);
    if (myTitle) F().draw(ctx, myTitle, L.x0 + 27, top + 17, { color: '#ffe27a', outline: 'rgba(16,40,100,0.9)', scale: 0.78 });
    var ctext = String(s.coins), cw = F().width(ctext);
    var cxr = W - this.game.safe.r - 26;
    HC.UI.window(ctx, cxr - cw - 22, top + 5, cw + 20, 14, { r: 7, noInner: true, alpha: 0.9 });
    HC.drawSprite(ctx, HC.Art.icon('coin', null), cxr - cw - 13, top + 12, 0, false, 0.8, 0.8);
    F().draw(ctx, ctext, cxr - 6, top + 8, { color: '#ffe27a', align: 'right', scale: 0.9 });
    // settings cog, left of the coins
    var gbx = cxr - cw - 42, gby = top + 5;
    HC.UI.window(ctx, gbx, gby, 15, 14, { r: 5, noInner: true });
    drawCog(ctx, gbx + 7.5, gby + 7, 4.2);
    U().region('settings', gbx - 3, gby - 2, 21, 18);
    var mbx = W - this.game.safe.r - 20, mby = top + 5;
    HC.UI.window(ctx, mbx, mby, 15, 14, { r: 5, noInner: true });
    ctx.fillStyle = '#ffffff'; ctx.fillRect(mbx + 3.5, mby + 5.5, 2.4, 3);
    ctx.beginPath(); ctx.moveTo(mbx + 5.5, mby + 5.5); ctx.lineTo(mbx + 8.5, mby + 3); ctx.lineTo(mbx + 8.5, mby + 11); ctx.lineTo(mbx + 5.5, mby + 8.5); ctx.fill();
    ctx.lineWidth = 0.8; ctx.strokeStyle = HC.Audio.muted ? '#ff7080' : '#9fe6ff';
    ctx.beginPath();
    if (HC.Audio.muted) { ctx.moveTo(mbx + 10, mby + 5); ctx.lineTo(mbx + 13, mby + 9); ctx.moveTo(mbx + 13, mby + 5); ctx.lineTo(mbx + 10, mby + 9); }
    else { ctx.arc(mbx + 9, mby + 7, 2.2, -0.9, 0.9); ctx.moveTo(mbx + 11.6, mby + 4.2); ctx.arc(mbx + 9, mby + 7, 3.8, -0.9, 0.9); }
    ctx.stroke();
    U().region('mute', mbx - 4, mby - 2, 22, 18);
  };

  function drawCog(ctx, x, y, r) {
    ctx.save(); ctx.translate(x, y); ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    for (var i = 0; i < 16; i++) { var a = i / 16 * M.TAU, rr = i % 2 ? r * 0.72 : r; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#28508e'; ctx.beginPath(); ctx.arc(0, 0, r * 0.36, 0, M.TAU); ctx.fill();
    ctx.restore();
  }

  // ---- settings panel (drawn over the camp; while open only its buttons take taps)
  C.drawSettings = function (ctx, L) {
    var W = L.W, H = L.H, A = HC.Assets, ids = A.packIds(), sf = this.game.safe;
    U().begin();
    ctx.fillStyle = 'rgba(6,14,34,0.72)'; ctx.fillRect(0, 0, W, H);
    U().region('set:close', 0, 0, W, H);
    var pw = Math.min(W - 20, 220), rowH = 20;
    var ph = 40 + ids.length * (rowH + 3) + 14 + 5 * (rowH + 4) + 34;
    var px = (W - pw) / 2, py = Math.max(sf.t + 10, (H - ph) / 2);
    U().window(ctx, px, py, pw, ph);
    U().region('set:panel', px, py, pw, ph);
    F().draw(ctx, 'Settings', W / 2, py + 7, { color: '#ffe27a', align: 'center', scale: 1.15 });
    var y = py + 24;
    F().draw(ctx, 'Art style', px + 10, y, { color: '#bfe0ff', scale: 0.85 });
    F().draw(ctx, 'reloads the game', px + pw - 10, y, { color: '#8aa0c8', align: 'right', scale: 0.7 });
    y += 11;
    ids.forEach(function (id) {
      var on = id === A.packId, p = A.PACKS[id];
      U().button(ctx, 'set:pack', px + 8, y, pw - 16, rowH, (on ? '\u2713 ' : '') + A.packTitle(id) + (p && p.pixelated ? '  (pixel)' : ''), { data: id, selected: on, color: on ? '#ffe860' : '#ffffff', scale: 0.9 });
      y += rowH + 3;
    });
    y += 6;
    var self = this, rows = [['set:sound', 'Sound', !HC.Audio.muted], ['set:shake', 'Shake & flashes', HC.Settings.get('shake')], ['set:haptics', 'Vibration', HC.Settings.get('haptics') && !!navigator.vibrate], ['set:lefty', 'Potion button on left', HC.Settings.get('lefty')], ['set:bigText', 'Large text', HC.Settings.get('bigText')]];
    rows.forEach(function (r) {
      F().draw(ctx, r[1], px + 12, y + 6, { color: '#e6ecff', scale: 0.95 });
      var dis = r[0] === 'set:haptics' && !navigator.vibrate;
      U().button(ctx, r[0], px + pw - 70, y, 60, rowH, dis ? 'n/a' : r[2] ? 'On' : 'Off', { selected: r[2], disabled: dis, color: r[2] ? '#ffe860' : '#ffffff', scale: 0.9 });
      y += rowH + 4;
    });
    void self;
    U().button(ctx, 'set:close', px + pw / 2 - 45, py + ph - 28, 90, 20, 'Done', { accent: true });
  };

  C.draw = function (ctx) {
    var L = this.layout(), W = L.W, H = L.H;
    U().begin();
    var bgG = ctx.createLinearGradient(0, 0, 0, H);
    bgG.addColorStop(0, '#2f6db8'); bgG.addColorStop(1, '#16386e');
    ctx.fillStyle = bgG; ctx.fillRect(0, 0, W, H);
    this.drawScene(ctx, L);
    // tabs
    var tabs = [['hunt', 'Hunt'], ['forge', 'Forge'], ['gear', 'Gear'], ['pack', 'Pack'], ['notes', 'Notes']];
    var tw = Math.floor(L.w / tabs.length);
    var self = this;
    tabs.forEach(function (tb, i) {
      var badge = tb[0] === 'forge' && self.anyCraftable();
      U().button(ctx, 'tab:' + tb[0], L.x0 + i * tw, L.tabsY, tw - 2, 22, tb[1], { selected: self.tab === tb[0], color: self.tab === tb[0] ? '#ffe860' : '#ffffff', scale: 0.92 });
      if (badge) { ctx.fillStyle = '#ff4050'; ctx.fillRect(L.x0 + i * tw + tw - 9, L.tabsY + 3, 4, 4); }
    });
    // list window
    U().window(ctx, L.x0, L.listY, L.w, L.listH);
    ctx.save();
    ctx.beginPath(); ctx.rect(L.x0 + 3, L.listY + 3, L.w - 6, L.listH - 6); ctx.clip();
    var contentH = 0;
    if (this.tab === 'hunt') contentH = this.drawContracts(ctx, L);
    else if (this.tab === 'forge') contentH = this.drawForge(ctx, L);
    else if (this.tab === 'gear') contentH = this.drawGear(ctx, L);
    else if (this.tab === 'notes') contentH = this.drawNotes(ctx, L);
    else contentH = this.drawPack(ctx, L);
    ctx.restore();
    this.scroll.max = Math.max(0, contentH - (L.listH - 8));
    if (this.scroll.max > 0) {
      var sbH = Math.max(14, (L.listH - 8) * (L.listH - 8) / (contentH || 1));
      var sbY = L.listY + 4 + (L.listH - 8 - sbH) * M.clamp(this.scroll.y / this.scroll.max, 0, 1);
      ctx.fillStyle = 'rgba(232,236,255,0.5)'; ctx.fillRect(L.x0 + L.w - 4, Math.round(sbY), 2, Math.round(sbH));
    }
    if (L.detailH) {
      U().window(ctx, L.x0, L.detailY, L.w, L.detailH);
      if (this.tab === 'hunt') this.drawContractDetail(ctx, L);
      else if (this.tab === 'forge') this.drawForgeDetail(ctx, L);
      else if (this.tab === 'pack') this.drawPackDetail(ctx, L);
    }
    this.drawTip(ctx, L);
    if (this.featToast) drawFeatToast(ctx, W, L.top + L.sceneH - 26, this.featToast, this.t);
    if (this.game.updateReady && !this.settingsOpen) {
      // a new build is installed: one tap reloads into it (the save is already on the device)
      var uw = 128, ux = (W - uw) / 2, uy = L.top + 28, pul = 0.8 + 0.2 * Math.sin(this.t * 4);
      ctx.save(); ctx.globalAlpha = pul;
      U().window(ctx, ux, uy, uw, 18, { top: 'rgba(30,110,60,0.95)', bot: 'rgba(16,70,36,0.95)' });
      F().draw(ctx, 'New version \u2022 tap to update', W / 2, uy + 4, { color: '#ffffff', align: 'center', scale: 0.8 });
      ctx.restore();
      U().region('update', ux, uy, uw, 18);
    }
    if (this.settingsOpen) this.drawSettings(ctx, L);
  };

  // first visit to each tab: one line on what it is for, so the loop reads at a glance
  // (hunt -> carve -> forge counter-gear -> next boss). Tap it, or leave the tab, to retire it.
  var TIPS = {
    hunt: 'The loop: hunt a boss, carve its parts, forge gear that counters the next one.',
    forge: 'Forge: turn carved parts into gear. Each armour set answers one boss\'s trick.',
    gear: 'Gear: wear what answers the next hunt. Its threats turn green on the contract.',
    pack: 'Pack: everything you have carved. Break a boss\'s parts for the rarer pieces.',
    notes: 'Notes: a page for every boss you meet. Slay one to learn its weakness.'
  };
  C.tipFor = function (tab) {
    var s = this.game.save;
    if (!TIPS[tab] || this.settingsOpen || s.cleared.c3) return null; // veterans know the loop
    s.tips = s.tips || {};
    return s.tips[tab] === 2 ? null : TIPS[tab];
  };
  C.retireTip = function (tab) {
    var s = this.game.save;
    if (s.tips && s.tips[tab] === 1) { s.tips[tab] = 2; D().save(s); }
  };
  C.drawTip = function (ctx, L) {
    var tip = this.tipFor(this.tab), s = this.game.save;
    if (!tip) return;
    if (!s.tips[this.tab]) { s.tips[this.tab] = 1; D().save(s); this.tipT0 = this.t; }
    var a = Math.min(1, (this.t - (this.tipT0 || 0)) * 4);
    var w = L.w - 8, x = L.x0 + 4, lines = F().wrap(tip, w - 22, 0.78), lh = 9 * F().eff(0.78) / 0.78, h = 6 + lines.length * lh, y = L.tabsY - h - 3;
    ctx.save(); ctx.globalAlpha = a;
    U().window(ctx, x, y, w, h, { top: 'rgba(16,40,90,0.94)', bot: 'rgba(10,26,64,0.94)' });
    ctx.fillStyle = '#ffe860'; ctx.fillRect(x + 4, y + 4, 2, h - 8);
    U().para(ctx, tip, x + 10, y + 4, w - 22, '#ffffff', 9, 0.78);
    F().draw(ctx, '\u2715', x + w - 7, y + 4, { color: '#a8b8f0', align: 'right', scale: 0.8 });
    ctx.restore();
    U().region('tip', x, y, w, h);
  };

  // "Feat earned" card that slides in and fades
  function drawFeatToast(ctx, W, y, ft, now) {
    if (ft.t0 === undefined) ft.t0 = now;
    var k = now - ft.t0; if (k > 4) return;
    var a = Math.min(1, k * 4, (4 - k) * 2), f = ft.f, rew = [f.title ? 'Title "' + f.title + '"' : null, f.dye ? HC.Progress.DYES[f.dye].name + ' trail dye' : null].filter(Boolean).join(' + ');
    ctx.save(); ctx.globalAlpha = a;
    var w = Math.min(W - 20, 210), x = (W - w) / 2;
    U().window(ctx, x, y, w, 24, { top: 'rgba(120,80,10,0.95)', bot: 'rgba(70,40,6,0.95)' });
    F().draw(ctx, '\u2605 Feat: ' + f.name, W / 2, y + 4, { color: '#ffe27a', align: 'center', scale: 0.9 });
    F().draw(ctx, rew ? 'Unlocked ' + rew : f.desc, W / 2, y + 14, { color: '#fff0d0', align: 'center', scale: 0.72 });
    ctx.restore();
  }

  // ---- Hunter's Notes: bestiary, feats, style
  C.drawNotes = function (ctx, L) {
    var s = this.game.save, self = this, Pg = HC.Progress, x = L.x0 + 5, w = L.w - 12;
    Pg.ensure(s);
    var y0 = L.listY + 6 - Math.round(this.scroll.y), y = y0;
    var modes = [['beasts', 'Beasts'], ['feats', 'Feats'], ['style', 'Style']], mw = Math.floor(w / 3);
    modes.forEach(function (md, i) {
      U().button(ctx, 'nmode:' + md[0], x + i * mw, y, mw - 2, 18, md[1], { selected: self.notesMode === md[0], noRegion: true });
      if (inList(L, y + 9)) U().region('nmode:' + md[0], x + i * mw, y, mw - 2, 18);
    });
    y += 24;
    function line(str, col, sc, indent) { var h = U().para(ctx, str, x + 6 + (indent || 0), y, w - 12 - (indent || 0), col, 10, sc || 0.85); y += h; }
    if (this.notesMode === 'beasts') {
      Pg.BEASTS.forEach(function (mid) {
        var sp = HC.Species[mid], n = Pg.note(s, mid), sel = self.sel.notes === mid, top = y;
        if (!n) {
          F().draw(ctx, '???', x + 6, y + 3, { color: '#6878a0' });
          F().draw(ctx, 'Take its contract to start a page', x + 6, y + 13, { color: '#56648a', scale: 0.8 });
          y += 28; return;
        }
        if (sel) { ctx.fillStyle = 'rgba(255,255,255,0.06)'; ctx.fillRect(x, y - 2, w, 2); }
        F().draw(ctx, sp.name, x + 6, y + 2, { color: sel ? '#ffe860' : '#ffffff' });
        F().draw(ctx, (sel ? '\u25be' : '\u25b8'), x + w - 6, y + 2, { color: '#a8b8f0', align: 'right' });
        F().draw(ctx, sp.title + ' \u00b7 ' + HC.World.BIOMES[sp.biome].name, x + 6, y + 12, { color: '#a8b8f0', scale: 0.8 });
        F().draw(ctx, 'Hunted ' + n.hunts + '  Slain ' + n.kills + (n.best ? '  Best ' + HC.fmtTime(n.best) : ''), x + 6, y + 21, { color: '#8aa0c8', scale: 0.75 });
        y += 32;
        if (sel) {
          var known = n.kills > 0;
          line(Pg.LORE[mid] || '', '#d8e0ff', 0.8);
          y += 3;
          if (known) {
            var ws = (sp.weak ? 'Weak to ' + D().elements[sp.weak].name : 'No weakness') + (sp.resist ? '  \u00b7  Resists ' + D().elements[sp.resist].name : '');
            line(ws, sp.weak ? D().elements[sp.weak].col : '#c0c8ff', 0.85);
            var best = D().partnerIds.filter(function (p) { return D().isBest(p, mid); }).map(function (p) { return D().partners[p].name; });
            if (best.length) line('Best partner: ' + best.join(', '), '#88ffc0', 0.85);
          } else line('Slay it once to learn its weakness and best partner.', '#8090b8', 0.8);
          y += 3;
          F().draw(ctx, 'Threats', x + 6, y, { color: '#ffd860', scale: 0.85 }); y += 11;
          (D().threats[mid] || []).forEach(function (t) { line('\u2022 ' + t.tag + (known ? '  \u2192 ' + t.counter : ''), '#ffb898', 0.8, 4); });
          y += 3;
          var bparts = sp.parts.filter(function (p) { return p.breakAt; });
          if (bparts.length) {
            F().draw(ctx, 'Weak points', x + 6, y, { color: '#ffd860', scale: 0.85 }); y += 11;
            bparts.forEach(function (p) {
              var tip = n.parts[p.id] ? ((Pg.PART_NOTE[mid] || {})[p.id] || 'Breakable.') : 'Break it to learn more.';
              line('\u2022 ' + p.name + ': ' + tip, n.parts[p.id] ? '#e6ecff' : '#7888b0', 0.8, 4);
            });
            y += 3;
          }
          var all = Object.keys(sp.attacks), seen = all.filter(function (a) { return n.atks[a]; });
          F().draw(ctx, 'Moves seen ' + seen.length + '/' + all.length, x + 6, y, { color: '#ffd860', scale: 0.85 }); y += 11;
          if (seen.length) line(seen.map(Pg.atkName).join(', '), '#c8d0f0', 0.8, 4);
          y += 6;
        }
        if (inList(L, top + 14)) U().region('note', x, top - 2, w, 30, mid);
        ctx.fillStyle = 'rgba(160,180,255,0.14)'; ctx.fillRect(x + 4, y - 3, w - 8, 1);
      });
    } else if (this.notesMode === 'feats') {
      var got = Pg.FEATS.filter(function (f) { return s.feats[f.id]; }).length;
      F().draw(ctx, got + ' / ' + Pg.FEATS.length + ' feats', x + 6, y, { color: '#a8b8f0', scale: 0.85 }); y += 14;
      Pg.FEATS.forEach(function (f) {
        var ok = !!s.feats[f.id];
        F().draw(ctx, (ok ? '\u2605 ' : '\u2606 ') + f.name, x + 6, y, { color: ok ? '#ffe27a' : '#a8b0c8' });
        F().draw(ctx, f.desc, x + 14, y + 10, { color: ok ? '#d8e0ff' : '#7888b0', scale: 0.78 });
        var rew = [f.title ? '"' + f.title + '"' : null, f.dye ? Pg.DYES[f.dye].name + ' dye' : null].filter(Boolean).join(' + ');
        F().draw(ctx, rew, x + w - 4, y, { color: ok ? '#88ffc0' : '#6a7898', align: 'right', scale: 0.72 });
        if (f.dye) { ctx.fillStyle = Pg.DYES[f.dye].col; ctx.globalAlpha = ok ? 1 : 0.35; ctx.fillRect(x + w - 8, y + 11, 5, 5); ctx.globalAlpha = 1; }
        y += 24;
      });
    } else {
      var titles = Pg.titles(s), dyes = Pg.dyes(s), cur = Pg.title(s), cd = (s.style.dye && dyes.indexOf(s.style.dye) >= 0) ? s.style.dye : 'none';
      F().draw(ctx, 'Title', x + 6, y, { color: '#ffd860' }); y += 12;
      [null].concat(titles).forEach(function (t) {
        var on = t === cur;
        U().button(ctx, 'ntitle', x + 6, y, w - 12, 17, (on ? '\u2713 ' : '') + (t || 'No title'), { data: t || '', selected: on, color: on ? '#ffe860' : '#ffffff', scale: 0.88, noRegion: !inList(L, y + 8) });
        y += 20;
      });
      if (!titles.length) { line('Earn feats to unlock titles.', '#7888b0', 0.8); }
      y += 6;
      F().draw(ctx, 'Trail dye', x + 6, y, { color: '#ffd860' });
      F().draw(ctx, 'dodge afterimages and plain weapon trails', x + w - 4, y + 1, { color: '#7888b0', align: 'right', scale: 0.68 }); y += 13;
      var cw = Math.floor((w - 12) / 4);
      dyes.forEach(function (d, i) {
        var bx = x + 6 + (i % 4) * cw, by = y + Math.floor(i / 4) * 22, on = d === cd;
        U().button(ctx, 'ndye', bx, by, cw - 3, 19, Pg.DYES[d].name, { data: d, selected: on, color: on ? '#ffe860' : '#ffffff', scale: 0.8, noRegion: !inList(L, by + 9) });
        if (Pg.DYES[d].col) { ctx.fillStyle = Pg.DYES[d].col; ctx.fillRect(bx + 3, by + 7, 4, 5); }
      });
      y += Math.ceil(dyes.length / 4) * 22 + 4;
      if (dyes.length < 2) line('Feats unlock more dyes.', '#7888b0', 0.8);
    }
    return y - y0 + 4;
  };

  function inList(L, y) { return y >= L.listY + 3 && y <= L.listY + L.listH - 3; }

  // ---- contracts
  C.drawContracts = function (ctx, L) {
    var s = this.game.save, y = L.listY + 6 - Math.round(this.scroll.y), self = this, ih = 34;
    var daily = D().refreshDaily(s), list = (daily ? [daily] : []).concat(D().contracts);
    list.forEach(function (c) {
      var unlocked = D().contractUnlocked(s, c), sel = self.sel.hunt === c.id;
      var x = L.x0 + 5, w = L.w - 12;
      if (sel) { U().selRow(ctx, x, y, w, ih - 2); U().cursor(ctx, x + 2, y + 9, self.t); }
      var sp = HC.Species[c.monster];
      UIStars(ctx, c.stars, x + 9, y + 3, c.tempered ? '#ff9060' : '#ffd860');
      F().draw(ctx, unlocked ? c.title : '??? Locked', x + 9, y + 13, { color: unlocked ? '#ffffff' : '#707898' });
      var reqC = c.req && D().contractById[Array.isArray(c.req) ? c.req[0] : c.req];
      F().draw(ctx, unlocked ? sp.name : 'Clear "' + (reqC ? reqC.title : '?') + '" first', x + 9, y + 23, { color: unlocked ? '#a8b8f0' : '#505878' });
      if (c.tutorial) U().chip(ctx, x + 9 + c.stars * 7 + 4, y + 2, 'TRAINING', '#8cffc8', { scale: 0.6 });
      if (c.daily) {
        U().chip(ctx, x + 9 + c.stars * 7 + 4, y + 2, 'DAILY', D().DAILY_MODS[c.mod].col, { scale: 0.6 });
        if (s.dailyDone === c.key) F().draw(ctx, 'Done today', x + w - 2, y + 3, { color: '#88ffc0', align: 'right' });
        else F().draw(ctx, (c.reward * 2) + 'c', x + w - 2, y + 3, { color: '#ffe860', align: 'right' });
        F().draw(ctx, 'New one tomorrow', x + w - 2, y + 23, { color: '#8090b8', align: 'right', scale: 0.75 });
      } else if (s.cleared[c.id]) {
        F().draw(ctx, 'CLEAR', x + w - 2, y + 3, { color: '#88ffc0', align: 'right' });
        if (s.best[c.id]) F().draw(ctx, HC.fmtTime(s.best[c.id]), x + w - 2, y + 23, { color: '#c0c8ff', align: 'right' });
      } else if (unlocked) F().draw(ctx, c.reward + 'c', x + w - 2, y + 3, { color: '#ffe860', align: 'right' });
      if (inList(L, y + ih / 2)) U().region('contract', x, Math.max(y, L.listY), w, ih - 2, c.id);
      y += ih;
    });
    return list.length * ih + 4;
  };
  function UIStars(ctx, n, x, y, col) { HC.UI.stars(ctx, n, x, y, col); }

  C.drawContractDetail = function (ctx, L) {
    var c = D().contractById[this.sel.hunt], s = this.game.save;
    var x = L.x0 + 7, y = L.detailY + 5, w = L.w - 14;
    if (!c) return;
    var unlocked = D().contractUnlocked(s, c);
    var sp = HC.Species[c.monster];
    U().para(ctx, unlocked ? c.text : 'Complete earlier contracts to unlock.', x, y, w, '#e6ecff', 9.5, 0.85);
    y += 30;
    var st = D().stats(s);
    // threats, green when your loadout answers them
    F().draw(ctx, 'Threats', x, y, { color: '#ffe27a', scale: 0.8 });
    var tx = x + 36, list = D().threats[c.monster].slice();
    if (c.mod) list.push(D().modThreat[c.mod]);
    list.forEach(function (th) {
      var ok = HC.threatCountered(th.tag, st);
      var col = ok === true ? '#8cffc8' : ok === false ? '#ffb070' : '#c8d0e8';
      var lbl = (ok === true ? '\u2713 ' : '') + th.tag;
      var cw = F().width(lbl, 0.72) + 8;
      if (tx + cw > x + w) { tx = x + 36; y += 11; }
      U().chip(ctx, tx, y - 1, lbl, col, { scale: 0.72 });
      tx += cw + 3;
    });
    y += 12;
    var prep = D().prep(c);
    if (prep.length && unlocked) {
      // each counter with where you stand on it: worn / partnered (tick), pieces owned, or ready to forge
      var sv = this.game.save, forgeId = null, bx = x;
      F().draw(ctx, 'Bring:', bx, y, { color: '#9fe6c0', scale: 0.75 }); bx += F().width('Bring: ', 0.75);
      prep.forEach(function (nm, i) {
        var st2 = D().counterStep(sv, nm, sv.partner), lab = nm, col = '#9fe6c0';
        if (st2.kind === 'partner') { if (st2.ok) { lab += ' \u2713'; col = '#88ffc0'; } else if (!st2.have) col = '#8890b0'; }
        else if (st2.kind === 'set') {
          if (st2.ok) { lab += ' \u2713'; col = '#88ffc0'; }
          else if (st2.forge) { lab += ' (forge now)'; col = '#ffe860'; forgeId = forgeId || st2.forge; }
          else lab += ' ' + st2.owned + '/' + st2.total;
        }
        var lw = F().width(lab, 0.75);
        if (bx + lw > x + w - 4) { y += 10; bx = x + 6; }
        F().draw(ctx, lab + (i < prep.length - 1 ? ' /' : ''), bx, y, { color: col, scale: 0.75 });
        bx += lw + F().width(' / ', 0.75);
      });
      if (forgeId) U().region('prepforge', x, y - 2, w, 12, forgeId);
      y += 11;
    }
    var weak = D().elements[sp.weak];
    F().draw(ctx, 'Weak to ' + weak.name + '   \u2022   ' + st.weapon.name + (st.elem ? ' (' + D().elements[st.elem].name + ')' : ''), x, y, { color: '#c8d8ff', scale: 0.75 });
    y += 12;
    // partner picker
    F().draw(ctx, 'Partner', x, y + 5, { color: '#ffe27a', scale: 0.8 });
    var self = this, px = x + 46;
    D().partnerIds.forEach(function (pid) {
      var have = (s.partners || []).indexOf(pid) >= 0, sel = s.partner === pid;
      if (sel) { ctx.strokeStyle = '#ffe27a'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(px, y + 9, 10.8, 0, M.TAU); ctx.stroke(); }
      drawPartnerIcon(ctx, pid, px, y + 9, 9, !have);
      if (D().isBest(pid, c.monster) && have) U().chip(ctx, px - 7, y + 17, 'best', '#8cffc8', { scale: 0.55, bg: 'rgba(8,40,30,0.8)' });
      U().region('partner', px - 11, y - 2, 22, 22, pid);
      px += 26;
    });
    y += 27;
    var pd = D().partners[this.peekPartner || s.partner];
    if (pd) {
      var have2 = (s.partners || []).indexOf(this.peekPartner || s.partner) >= 0;
      var line = have2 ? pd.name + ': ' + pd.passive + '. ' + pd.trick + '. ' + pd.auto + '.' : pd.name + ' (' + pd.kind + ') joins after clearing ' + D().contractById[pd.unlock].title + '.';
      U().para(ctx, line, x, y, w, have2 ? '#d8f0ff' : '#a8b4d0', 9, 0.75);
    }
    U().button(ctx, 'depart', x, L.detailY + L.detailH - 22, w, 18, unlocked ? 'DEPART ON HUNT' : 'LOCKED', { accent: unlocked, disabled: !unlocked });
  };

  // ---- forge
  C.forgeItems = function () {
    var D_ = D();
    if (this.forgeMode === 'weapons') return Object.keys(D_.weapons).filter(function (k) { return D_.weapons[k].tier > 0; }).map(function (k) { return { id: k, kind: 'weapon', it: D_.weapons[k] }; });
    return Object.keys(D_.armor).filter(function (k) { return D_.armor[k].set !== 'leather'; }).map(function (k) { return { id: k, kind: 'armor', it: D_.armor[k] }; });
  };
  C.anyCraftable = function () {
    var s = this.game.save, D_ = D(), any = false;
    ['weapons', 'armor'].forEach(function (mode) {
      var src = mode === 'weapons' ? D_.weapons : D_.armor, owned = mode === 'weapons' ? s.weapons : s.armor;
      Object.keys(src).forEach(function (k) { var it = src[k]; if ((it.tier > 0 || (it.set && it.set !== 'leather')) && owned.indexOf(k) < 0 && D_.hasCost(s, it.cost, it.coins)) any = true; });
    });
    return any;
  };
  C.drawForge = function (ctx, L) {
    var s = this.game.save, self = this;
    var y = L.listY + 6 - Math.round(this.scroll.y);
    var x = L.x0 + 5, w = L.w - 12;
    var hw = Math.floor(w / 2);
    U().button(ctx, 'fmode:weapons', x, y, hw - 2, 18, 'Weapons', { selected: this.forgeMode === 'weapons', noRegion: !inList(L, y + 9) });
    U().button(ctx, 'fmode:armor', x + hw, y, hw - 2, 18, 'Armour', { selected: this.forgeMode === 'armor', noRegion: !inList(L, y + 9) });
    if (inList(L, y + 9)) { U().region('fmode:weapons', x, y, hw - 2, 18); U().region('fmode:armor', x + hw, y, hw - 2, 18); }
    y += 22;
    var items = this.forgeItems(), ih = 30;
    var lastGroup = null;
    items.forEach(function (o) {
      var it = o.it, owned = (o.kind === 'weapon' ? s.weapons : s.armor).indexOf(o.id) >= 0;
      var group = o.kind === 'weapon' ? D().weaponTypes[it.type].name : D().sets[it.set].name;
      if (group !== lastGroup) { F().draw(ctx, group, x + 2, y + 2, { color: '#ffd860' }); y += 12; lastGroup = group; }
      var sel = self.sel.forge === o.id;
      if (sel) U().selRow(ctx, x, y, w, ih - 2);
      var icon = o.kind === 'weapon' ? HC.Art.weaponIcon(o.id) : HC.Art.armorIcon(o.id);
      HC.drawSprite(ctx, icon, x + 10, y + 9);
      F().draw(ctx, it.name, x + 20, y + 3, { color: owned ? '#88ffc0' : '#ffffff' });
      var stat = o.kind === 'weapon' ? 'ATK ' + it.atk + (it.elem ? ' ' + D().elements[it.elem].name : '') : 'DEF ' + it.def;
      F().draw(ctx, stat, x + w - 2, y + 3, { color: it.elem ? D().elements[it.elem].col : '#c0c8ff', align: 'right' });
      if (owned) F().draw(ctx, 'Owned', x + 20, y + 15, { color: '#6a8a7a' });
      else self.drawCost(ctx, it.cost, it.coins, x + 20, y + 14, s);
      if (inList(L, y + ih / 2)) U().region('forgeitem', x, Math.max(y, L.listY), w, ih - 2, o.id);
      // arrived from a lost hunt's "Next: Forge ...": bring that row into view once
      if (self.scrollTo === o.id) { self.scrollTo = null; self.scroll.y = Math.max(0, y + Math.round(self.scroll.y) - L.listY - 30); }
      y += ih;
    });
    return y + Math.round(this.scroll.y) - L.listY;
  };
  C.drawCost = function (ctx, cost, coins, x, y, s) {
    var cx = x;
    Object.keys(cost).forEach(function (k) {
      var have = s.mats[k] || 0, need = cost[k];
      var ic = HC.Art.matIcon(k);
      HC.drawSprite(ctx, ic, cx + 5, y + 4, 0, false, 0.7, 0.7);
      var tx = have + '/' + need;
      F().draw(ctx, tx, cx + 10, y + 1, { color: have >= need ? '#ffffff' : '#ff7070' });
      cx += 14 + F().width(tx);
    });
    if (coins) F().draw(ctx, coins + 'c', cx + 2, y + 1, { color: s.coins >= coins ? '#ffe860' : '#ff7070' });
  };
  C.drawForgeDetail = function (ctx, L) {
    var id = this.sel.forge, s = this.game.save, x = L.x0 + 7, y = L.detailY + 6, w = L.w - 14;
    if (!id) { U().para(ctx, 'Carve monsters and break their parts to gather materials. Pick an item to forge.', x, y, w, '#c0c8ff'); return; }
    var isW = !!D().weapons[id], it = isW ? D().weapons[id] : D().armor[id];
    var owned = (isW ? s.weapons : s.armor).indexOf(id) >= 0;
    F().draw(ctx, it.name, x, y, { color: '#ffe860' });
    var desc;
    if (isW) {
      var cur = D().weapons[s.equip.weapon];
      desc = D().weaponTypes[it.type].desc;
      F().draw(ctx, 'ATK ' + it.atk + '  Crit ' + Math.round(it.aff * 100) + '%' + (it.elem ? '  ' + D().elements[it.elem].name : ''), x, y + 11, { color: '#ffffff' });
    } else {
      var set = D().sets[it.set];
      desc = (set.two ? '2pc ' + set.two.name + ': ' + set.two.desc + '. ' : '') + (set.three ? '3pc ' + set.three.name + ': ' + set.three.desc + '.' : '');
      F().draw(ctx, 'DEF ' + it.def + '  (' + set.name + ' set)', x, y + 11, { color: '#ffffff' });
    }
    U().para(ctx, desc, x, y + 22, w, '#c0c8ff', 10);
    var can = D().hasCost(s, it.cost, it.coins);
    U().button(ctx, 'forge', x, L.detailY + L.detailH - 22, w, 18, owned ? 'ALREADY OWNED' : can ? 'FORGE & EQUIP' : 'NOT ENOUGH MATERIALS', { accent: !owned && can, disabled: owned || !can });
  };

  // ---- gear
  C.drawGear = function (ctx, L) {
    var s = this.game.save, st = D().stats(s), self = this;
    var x = L.x0 + 5, w = L.w - 12, y = L.listY + 6 - Math.round(this.scroll.y);
    // stats summary
    var lines = [
      ['ATK', String(st.atkShown), '#ffffff'], ['Element', st.elem ? D().elements[st.elem].name : 'None', st.elem ? D().elements[st.elem].col : '#a0a8c0'],
      ['Crit', Math.round(st.aff * 100) + '%', '#ffffff'], ['DEF', String(st.def), '#ffffff'], ['HP', String(st.hp), '#88ffc0'], ['Stamina', String(st.stam), '#f8d040']
    ];
    var colW = Math.floor(w / 2);
    lines.forEach(function (l, i) {
      var cx = x + 4 + (i % 2) * colW, cy = y + Math.floor(i / 2) * 10;
      F().draw(ctx, l[0], cx, cy, { color: '#a8b8f0' });
      F().draw(ctx, l[1], cx + colW - 10, cy, { color: l[2], align: 'right' });
    });
    y += 32;
    F().draw(ctx, st.skills.length ? 'Skills: ' + st.skills.map(function (k) { return k.name; }).join(', ') : 'Skills: none (wear 2+ pieces of a set)', x + 4, y, { color: st.skills.length ? '#ffd860' : '#707898' });
    y += 14;
    var groups = [['weapon', 'Weapons', s.weapons], ['helm', 'Head', s.armor], ['mail', 'Body', s.armor], ['gloves', 'Hands', s.armor], ['legs', 'Legs', s.armor]];
    groups.forEach(function (gr) {
      F().draw(ctx, gr[1], x + 2, y, { color: '#ffd860' }); y += 11;
      gr[2].forEach(function (id) {
        var isW = gr[0] === 'weapon', it = isW ? D().weapons[id] : D().armor[id];
        if (!isW && it.slot !== gr[0]) return;
        var eq = s.equip[gr[0]] === id;
        if (eq) { U().selRow(ctx, x, y - 2, w, 16); U().cursor(ctx, x + 2, y + 5, self.t); }
        HC.drawSprite(ctx, isW ? HC.Art.weaponIcon(id) : HC.Art.armorIcon(id), x + 13, y + 5);
        F().draw(ctx, it.name, x + 23, y + 2, { color: eq ? '#ffe860' : '#ffffff' });
        F().draw(ctx, isW ? 'ATK ' + it.atk : 'DEF ' + it.def, x + w - 2, y + 2, { color: '#c0c8ff', align: 'right' });
        if (inList(L, y + 6)) U().region('equip', x, Math.max(y - 2, L.listY), w, 16, gr[0] + ':' + id);
        y += 17;
      });
      y += 4;
    });
    return y + Math.round(this.scroll.y) - L.listY;
  };

  // ---- pack
  C.drawPack = function (ctx, L) {
    var s = this.game.save, self = this;
    var x = L.x0 + 5, w = L.w - 12, y = L.listY + 6 - Math.round(this.scroll.y);
    var ids = Object.keys(D().mats).filter(function (k) { return (s.mats[k] || 0) > 0; });
    if (!ids.length) { F().draw(ctx, 'Your pack is empty.', x + 4, y + 4, { color: '#a0a8c0' }); return 20; }
    var cols = 2, cw = Math.floor(w / cols), ih = 18;
    ids.forEach(function (k, i) {
      var cx = x + (i % cols) * cw, cy = y + Math.floor(i / cols) * ih;
      var m = D().mats[k], sel = self.sel.pack === k;
      if (sel) U().selRow(ctx, cx, cy, cw - 2, ih - 2);
      HC.drawSprite(ctx, HC.Art.matIcon(k), cx + 9, cy + 8);
      var nm = m.name; while (F().width(nm) > cw - 40 && nm.length > 3) nm = nm.slice(0, -1);
      F().draw(ctx, nm, cx + 18, cy + 4, { color: HC.UI.rareCol[m.rare] });
      F().draw(ctx, 'x' + s.mats[k], cx + cw - 4, cy + 4, { color: '#ffffff', align: 'right' });
      if (inList(L, cy + ih / 2)) U().region('mat', cx, Math.max(cy, L.listY), cw - 2, ih - 2, k);
    });
    return Math.ceil(ids.length / cols) * ih + 8;
  };
  C.drawPackDetail = function (ctx, L) {
    var x = L.x0 + 7, y = L.detailY + 6, w = L.w - 14, k = this.sel.pack;
    if (k) { var m = D().mats[k]; F().draw(ctx, m.name, x, y, { color: HC.UI.rareCol[m.rare] }); U().para(ctx, m.desc, x, y + 11, w - 60, '#c0c8ff'); }
    else U().para(ctx, 'Materials from carves, part breaks and rewards.', x, y, w - 60, '#c0c8ff');
    U().button(ctx, 'reset', L.x0 + L.w - 60, L.detailY + L.detailH - 22, 54, 17, this.confirmReset > 0 ? 'Sure?' : 'Reset', { color: '#ff9090' });
  };

  // ---- input
  C.onDown = function (pt) {
    var L = this.layout();
    this.downPt = pt;
    this.downRegion = U().hit(pt.x, pt.y);
    U().pressed = this.downRegion;
    if (!this.settingsOpen && inList(L, pt.y) && pt.y >= L.listY) this.scroll.down(pt.y); else this.scroll.drag = null;
  };
  C.onMove = function (pt) {
    this.scroll.move(pt.y);
    if (this.scroll.drag && this.scroll.drag.moved > 6) U().pressed = null;
  };
  C.onUp = function (pt) {
    var moved = this.scroll.drag ? this.scroll.up() : 0;
    U().pressed = null;
    if (moved > 6) return;
    var r = U().hit(pt.x, pt.y);
    if (!r || !this.downRegion || r.id !== this.downRegion.id || r.data !== this.downRegion.data) return;
    this.click(r);
  };
  C.onKey = function (code, down) {
    if (!down) return;
    if (code === 'Escape' && this.settingsOpen) { this.settingsOpen = false; return; }
    if (code === 'Enter' && this.tab === 'hunt' && !this.settingsOpen) this.click({ id: 'depart' });
  };

  C.click = function (r) {
    var s = this.game.save, id = r.id;
    if (id === 'mute') { this.game.toggleMute(); return; }
    if (id === 'update') { Au().play('confirm'); setTimeout(function () { location.reload(); }, 120); return; }
    if (id === 'settings') { this.settingsOpen = true; Au().play('menu'); return; }
    if (id === 'set:panel') return;
    if (id === 'set:close') { this.settingsOpen = false; Au().play('menu'); return; }
    if (id === 'set:sound') { this.game.toggleMute(); return; }
    if (id === 'set:shake' || id === 'set:haptics' || id === 'set:lefty' || id === 'set:bigText') {
      var sk = id.slice(4); HC.Settings.set(sk, !HC.Settings.get(sk)); Au().play('confirm');
      if (sk === 'bigText') HC.Font.big = !!HC.Settings.get('bigText');
      if (sk === 'haptics' && HC.Settings.get('haptics') && HC.haptic) HC.haptic('confirm');
      return;
    }
    if (id === 'set:pack') {
      if (r.data === HC.Assets.packId) return;
      HC.Assets.choosePack(r.data); Au().play('confirm');
      // a clean reload: the URL's own ?pack would override the choice
      var u = location.href.replace(/([?&])pack=[^&#]*&?/, '$1').replace(/[?&]$/, '');
      setTimeout(function () { location.replace(u); }, 120);
      return;
    }
    if (id === 'tip') { s.tips = s.tips || {}; s.tips[this.tab] = 2; D().save(s); Au().play('menu'); return; }
    if (id.indexOf('tab:') === 0) { var nt = id.slice(4); if (nt !== this.tab) { this.retireTip(this.tab); this.tab = nt; this.game.campTab = nt; this.scroll.y = 0; Au().play('menu'); } return; }
    if (id === 'contract') { this.sel.hunt = r.data; Au().play('menu'); return; }
    if (id === 'partner') {
      if ((s.partners || []).indexOf(r.data) >= 0) { s.partner = r.data; this.peekPartner = null; D().save(s); Au().play('confirm'); }
      else { this.peekPartner = r.data; Au().play('error'); }
      return;
    }
    if (id === 'depart') {
      var c = D().contractById[this.sel.hunt];
      if (!c || !D().contractUnlocked(s, c)) { Au().play('error'); return; }
      Au().play('confirm');
      this.game.goHunt(c);
      return;
    }
    if (id.indexOf('fmode:') === 0) { this.forgeMode = id.slice(6); this.sel.forge = null; this.scroll.y = 0; Au().play('menu'); return; }
    if (id === 'forgeitem') { this.sel.forge = r.data; Au().play('menu'); return; }
    if (id === 'prepforge') { this.retireTip(this.tab); this.tab = 'forge'; this.game.campTab = 'forge'; this.forgeMode = 'armor'; this.sel.forge = r.data; this.scrollTo = r.data; Au().play('menu'); return; }
    if (id === 'forge') {
      var fid = this.sel.forge, isW = !!D().weapons[fid], it = isW ? D().weapons[fid] : D().armor[fid];
      var list = isW ? s.weapons : s.armor;
      if (list.indexOf(fid) >= 0 || !D().hasCost(s, it.cost, it.coins)) { Au().play('error'); return; }
      D().payCost(s, it.cost, it.coins);
      list.push(fid);
      if (isW) s.equip.weapon = fid; else s.equip[it.slot] = fid;
      D().save(s);
      Au().play('craft'); HC.haptic('break');
      var nf = HC.Progress.forged(s); D().save(s);
      if (nf.length) this.featToast = { f: nf[0], t: 0 };
      this.hammerT = 0.7;
      var W = this.game.W, L = this.layout();
      for (var i = 0; i < 26; i++) this.sparks.push({ x: W * 0.68, y: L.top + L.sceneH - 14, vx: (Math.random() - 0.5) * 90, vy: -40 - Math.random() * 60, t: 0 });
      this.game.flashMsg = { text: 'Forged ' + it.name + '!', t: 0 };
      return;
    }
    if (id === 'equip') {
      var p = r.data.split(':');
      if (s.equip[p[0]] !== p[1]) { s.equip[p[0]] = p[1]; D().save(s); Au().play('confirm'); }
      return;
    }
    if (id === 'mat') { this.sel.pack = r.data; Au().play('menu'); return; }
    if (id.indexOf('nmode:') === 0) { this.notesMode = id.slice(6); this.scroll.y = 0; Au().play('menu'); return; }
    if (id === 'note') { this.sel.notes = this.sel.notes === r.data ? null : r.data; Au().play('menu'); return; }
    if (id === 'ntitle') { HC.Progress.ensure(s).style.title = r.data || null; D().save(s); Au().play('confirm'); return; }
    if (id === 'ndye') { HC.Progress.ensure(s).style.dye = r.data; D().save(s); Au().play('confirm'); return; }
    if (id === 'reset') {
      if (this.confirmReset > 0) {
        D().reset(); this.game.save = D().newSave(); D().save(this.game.save);
        this.confirmReset = 0; this.sel.pack = null; Au().play('cancel');
        this.game.flashMsg = { text: 'Progress reset', t: 0 };
        this.sel.hunt = 'c1';
      } else { this.confirmReset = 3; Au().play('menu'); }
    }
  };

  // ======================================================== RESULTS
  function Results(game, res) {
    this.game = game; this.res = res; this.t = 0; this.shown = 0; this.nextT = 1.0;
    if (res.success) Au().playMusic('camp');
    else this.lesson = lossLesson(game.save, res);
  }
  // a lost hunt should teach something: the cause that hurt most (faints first, then damage),
  // the threat it belongs to, and the one concrete step that answers it
  function lossLesson(s, r) {
    var log0 = r.hitLog || {}, fb0 = r.faintBy || {}, tot = 0, log = {}, fb = {}, parts = {}, thrOf = {};
    // causes of one threat count together (Fire Breath + burning + fire ground are all "Burns")
    Object.keys(log0).forEach(function (c) {
      var th = D().threatFor(r.contract, c), k = th ? th.tag : c;
      thrOf[k] = th; tot += log0[c]; log[k] = (log[k] || 0) + log0[c]; fb[k] = (fb[k] || 0) + (fb0[c] || 0);
      (parts[k] = parts[k] || []).push([c, log0[c]]);
    });
    Object.keys(fb0).forEach(function (c) { if (!log0[c]) { var th = D().threatFor(r.contract, c), k = th ? th.tag : c; thrOf[k] = th; fb[k] = (fb[k] || 0) + fb0[c]; log[k] = log[k] || 0; parts[k] = parts[k] || [[c, 0]]; } });
    var keys = Object.keys(log);
    if (!keys.length || !tot) return null;
    keys.sort(function (a, b) { return ((fb[b] || 0) * 1e4 + log[b]) - ((fb[a] || 0) * 1e4 + log[a]); });
    // 'other' / small fry only when nothing else hurt
    var top = keys.filter(function (k) { return k !== 'other' && k !== 'mob'; })[0] || keys[0];
    var thr = thrOf[top], srcs = parts[top].sort(function (a, b) { return b[1] - a[1]; }).map(function (x) { return D().causeName(x[0]); });
    var L = { cause: top, name: thr ? thr.tag + (srcs.length ? ' (' + srcs.slice(0, 2).join(', ') + ')' : '') : D().causeName(top), short: thr ? thr.tag : D().causeName(top),
      pct: Math.round(log[top] / tot * 100), faints: fb[top] || 0, thr: thr };
    if (thr) {
      var steps = thr.counter.split(' / ').map(function (n) { return D().counterStep(s, n, r.partner); });
      L.steps = steps;
      L.step = steps.filter(function (x) { return x.forge; })[0] || steps.filter(function (x) { return x.kind === 'partner' && x.have && !x.ok; })[0]
        || steps.filter(function (x) { return x.kind === 'set' && !x.ok && x.owned >= 2; })[0] || steps.filter(function (x) { return x.kind === 'move'; })[0]
        || steps.filter(function (x) { return x.kind === 'set' && !x.ok; })[0] || null;
    }
    // always a next step: the dodge for it (a counter not met yet, or an attack with no chip)
    if (!L.step) {
      var mv = thr && thr.counter.split(' / ').filter(function (n) { return D().counterStep(s, n, r.partner).kind === 'move'; })[0];
      L.step = { kind: 'move', text: mv || ('Watch for ' + (thr ? thr.tag : L.name).toLowerCase() + ' and roll through it') };
    }
    return L;
  }
  HC.lossLesson = lossLesson;
  HC.ResultsScene = Results;
  Results.prototype.update = function (dt) {
    this.t += dt;
    if (this.shown < this.res.items.length && this.t >= this.nextT) { this.shown++; this.nextT = this.t + 0.18; Au().play('item'); }
  };
  Results.prototype.draw = function (ctx) {
    var g = this.game, W = g.W, H = g.H, sf = g.safe, r = this.res;
    U().begin();
    var cbg = HC.Assets.get('camp');
    if (cbg) cover(ctx, cbg, 0, 0, W, H, 0.5); else drawBackdrop(ctx, W, H, 21);
    ctx.fillStyle = 'rgba(16,36,80,0.45)'; ctx.fillRect(0, 0, W, H);
    var x = sf.l + 6, w = W - sf.l - sf.r - 12, y = sf.t + 8;
    U().window(ctx, x, y, w, 30);
    F().draw(ctx, r.success ? 'CONTRACT COMPLETE' : 'CONTRACT FAILED', W / 2, y + 8, { align: 'center', color: r.success ? '#ffe860' : '#ff7070', scale: w > 200 ? 2 : 1 });
    y += 36;
    U().window(ctx, x, y, w, 60);
    F().draw(ctx, r.contract.title, x + 8, y + 7, { color: '#ffffff' });
    F().draw(ctx, 'Time ' + HC.fmtTime(r.time), x + 8, y + 19, { color: '#c0c8ff' });
    F().draw(ctx, 'Faints ' + r.faints + '   Potions ' + r.potions, x + 8, y + 29, { color: '#c0c8ff' });
    F().draw(ctx, 'Damage taken ' + Math.round(r.dmgTaken), x + 8, y + 39, { color: '#c0c8ff' });
    if (r.success) {
      var rk = this.t > 0.5;
      F().draw(ctx, 'RANK', x + w - 34, y + 7, { color: '#a8b8f0', align: 'center' });
      if (rk) {
        var sc = this.t < 0.7 ? 6 : 4;
        var col = r.rank === 'S' ? '#ffe860' : r.rank === 'A' ? '#88ffc0' : r.rank === 'B' ? '#a8e8ff' : '#ffffff';
        F().draw(ctx, r.rank, x + w - 34, y + 19 - (sc - 4) * 3, { color: col, align: 'center', scale: sc, outline: '#10101c' });
      }
    }
    y += 66;
    var listH = H - sf.b - 82 - y;
    U().window(ctx, x, y, w, listH);
    var iy = y + 20, colW = Math.floor((w - 12) / 2), Ls = this.lesson;
    if (Ls) {
      // what beat you, and the one step that answers it
      F().draw(ctx, 'What beat you', x + 8, y + 6, { color: '#ff9a8a' });
      var ly = y + 19;
      ly += U().para(ctx, Ls.name + ': ' + Ls.pct + '% of the damage' + (Ls.faints ? ', ' + Ls.faints + ' of ' + r.faints + ' faints' : ''), x + 8, ly, w - 16, '#ffffff', 10, 0.85);
      if (Ls.thr) { ly += U().para(ctx, 'Answer: ' + Ls.thr.counter, x + 8, ly, w - 16, '#ffb898', 10, 0.8); }
      if (Ls.step) {
        var nx = Ls.step.forge ? 'Next: ' + Ls.step.text + ' (Forge \u2192 Armour)' : Ls.step.kind === 'partner' ? 'Next: ' + Ls.step.text + ' on the contract screen' : Ls.step.kind === 'move' ? 'Next time: ' + Ls.step.text : 'Next: ' + Ls.step.text;
        ly += 1; ly += U().para(ctx, nx, x + 8, ly, w - 16, '#88ffc0', 10, 0.8);
      }
      ctx.fillStyle = 'rgba(160,180,255,0.25)'; ctx.fillRect(x + 8, ly + 3, w - 16, 1);
      F().draw(ctx, 'Recovered materials', x + 8, ly + 8, { color: '#ffd860' });
      iy = ly + 22;
    } else F().draw(ctx, r.success ? 'Rewards' : 'Recovered materials', x + 8, y + 6, { color: '#ffd860' });
    for (var i = 0; i < this.shown; i++) {
      var it = r.items[i], m = D().mats[it.id];
      var cx = x + 6 + (i % 2) * colW, cy = iy + Math.floor(i / 2) * 16;
      if (cy > y + listH - 26) break;
      HC.drawSprite(ctx, HC.Art.matIcon(it.id), cx + 7, cy + 5);
      var nm = m.name; while (F().width(nm + ' x' + it.n) > colW - 18 && nm.length > 3) nm = nm.slice(0, -1);
      F().draw(ctx, nm + ' x' + it.n, cx + 16, cy + 2, { color: HC.UI.rareCol[m.rare] });
    }
    if (this.shown >= r.items.length && this.t > 0.6) {
      // what the haul lets you build right now
      var s = g.save, ready = [];
      Object.keys(D().weapons).forEach(function (id) { var it = D().weapons[id]; if (s.weapons.indexOf(id) < 0 && D().hasCost(s, it.cost, it.coins)) ready.push({ id: id, w: true, it: it }); });
      Object.keys(D().armor).forEach(function (id) { var it = D().armor[id]; if (s.armor.indexOf(id) < 0 && D().hasCost(s, it.cost, it.coins)) ready.push({ id: id, w: false, it: it }); });
      var fy = iy + Math.ceil(r.items.length / 2) * 16 + 10;
      if (ready.length && fy < y + listH - 50) {
        ctx.fillStyle = 'rgba(160,180,255,0.25)'; ctx.fillRect(x + 8, fy - 5, w - 16, 1);
        F().draw(ctx, 'Ready to forge', x + 8, fy, { color: '#ffd860' });
        fy += 14;
        for (var j = 0; j < ready.length; j++) {
          if (fy > y + listH - 34) { F().draw(ctx, '+' + (ready.length - j) + ' more at the forge', x + 22, fy, { color: '#a8b8f0' }); break; }
          HC.drawSprite(ctx, ready[j].w ? HC.Art.weaponIcon(ready[j].id) : HC.Art.armorIcon(ready[j].id), x + 13, fy + 3);
          F().draw(ctx, ready[j].it.name, x + 22, fy, { color: '#ffffff' });
          fy += 13;
        }
      }
    }
    if (!r.success && r.coins && this.shown >= r.items.length) F().draw(ctx, '+' + r.coins + ' coins salvage', x + 8, y + listH - 14, { color: '#ffe860' });
    if (r.success && this.shown >= r.items.length) {
      F().draw(ctx, '+' + r.coins + ' coins' + (r.dailyBonus ? '  (daily x2)' : ''), x + 8, y + listH - 14, { color: '#ffe860' });
      if (r.first) {
        var nxt = D().contracts.filter(function (c) { return c.req === r.contract.id; });
        if (nxt.length) F().draw(ctx, 'New contract unlocked!', x + w - 8, y + listH - 14, { color: '#88ffc0', align: 'right' });
      }
    }
    if (this.t > 1.0) {
      var fts = r.feats || [];
      var msg = r.newPartner ? D().partners[r.newPartner].name + ' wants to join the hunt! Pick it on the contract screen.'
        : fts.length ? 'Feat earned: ' + fts.map(function (f) { return f.name; }).join(', ') + '! Rewards are in Notes > Style.'
        : r.success ? (r.rank === 'S' || r.rank === 'A' ? 'Clean work. Let\'s forge something with this haul.' : 'Got it done. Next time, read its tells earlier.')
        : Ls && Ls.step && Ls.step.forge ? Ls.short + ' did us in. We have what we need for the ' + D().armor[Ls.step.forge].name + ' - to the forge!'
        : Ls && Ls.step && Ls.step.kind === 'partner' ? Ls.short + ' did us in. ' + Ls.step.text.replace('Bring ', '') + ' knows how to handle that.'
        : Ls && Ls.thr ? Ls.short + ' did us in. Its answer: ' + Ls.thr.counter + '.'
        : 'It got the better of us. Check its threats and pick a partner that answers them.';
      if (r.newPartner) drawPartnerIcon(ctx, r.newPartner, x + w - 16, H - sf.b - 66, 11, false);
      U().dialogue(ctx, x, H - sf.b - 76, w - (r.newPartner ? 32 : 0), msg, { name: 'You' });
      U().button(ctx, 'back', x, H - sf.b - 32, w, 24, 'RETURN TO CAMP', { accent: true });
    }
  };
  Results.prototype.onDown = function (pt) { this.down = U().hit(pt.x, pt.y); U().pressed = this.down; };
  Results.prototype.onMove = function () {};
  Results.prototype.onUp = function (pt) {
    U().pressed = null;
    var r = U().hit(pt.x, pt.y);
    if (r && r.id === 'back') {
      Au().play('confirm');
      var fz = this.lesson && this.lesson.step && this.lesson.step.forge;
      this.game.campTab = this.res.success || fz ? 'forge' : 'hunt'; this.game.pendingFeats = this.res.feats;
      this.game.goCamp();
      // straight to the counter piece, selected and ready to forge
      if (fz && this.game.scene instanceof Camp) { this.game.scene.forgeMode = 'armor'; this.game.scene.sel.forge = fz; this.game.scene.scrollTo = fz; }
    }
    else if (this.shown < this.res.items.length) { this.shown = this.res.items.length; }
  };
  Results.prototype.onKey = function (c, d) { if (d && c === 'Enter' && this.t > 1) { this.game.goCamp(); } };
})();
