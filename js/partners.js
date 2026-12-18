'use strict';
// ---------------------------------------------------------------------------
// partners.js - the one partner creature that follows the hunter. Each has a
// passive (applied in Data.stats), one trick that answers a boss mechanic,
// and an automatic ability on a cooldown (no tapping).
// ---------------------------------------------------------------------------
(function () {
  var CD = { pyrepup: 6, frostkit: 9, sparkwing: 8, shellguard: 15, hearthmoth: 10, bubblefrog: 9 };
  var FLY = { sparkwing: true, frostkit: true, hearthmoth: true };
  var SIZE = { pyrepup: 18, frostkit: 19, sparkwing: 18, shellguard: 18, hearthmoth: 17, bubblefrog: 16 };

  function Partner(hunt, id) {
    this.hunt = hunt; this.id = id; this.def = HC.Data.partners[id];
    var p = hunt.player;
    this.x = p.x - 22; this.y = p.y + 8; this.z = FLY[id] ? 16 : 0;
    this.face = 1; this.t = Math.random() * 3; this.walk = 0;
    this.cd = 3.5; this.cdMax = CD[id];
    // Pyrepup's flame sputters in the cold
    if (id === 'pyrepup' && hunt.spec.biome === 'snow') this.cdMax = 9;
    this.state = 'follow'; this.st = 0;
    this.flash = 0;
    this.blockCd = 0;            // shellguard big-hit block
    this.fly = !!FLY[id];
    this.col = this.def.col;
    this.trail = [];
  }
  HC.Partner = Partner;
  var P = Partner.prototype;

  P.ready = function () { return this.cd <= 0; };

  P.update = function (dt) {
    var h = this.hunt, p = h.player, m = h.monster;
    this.t += dt; this.st += dt;
    if (this.flash > 0) this.flash -= dt * 4;
    if (this.blockCd > 0) this.blockCd -= dt;
    if (h.huntActive && this.state === 'follow') this.cd -= dt;

    // Frostkit passive: slow regeneration when you haven't been hit for a while
    if (this.id === 'frostkit' && h.huntActive && p.state !== 'faint' && p.hp < p.maxHp && h.time - (p.lastHitT || -99) > 4) {
      p.hp = Math.min(p.maxHp, p.hp + 0.8 * dt);
      if (Math.random() < dt * 2) h.fx.add({ x: p.x + (Math.random() - 0.5) * 10, y: p.y - 8 - Math.random() * 14, vy: -14, life: 0.7, col: '#a8f0ff', size: 1, drag: 0 });
    }

    var busy = this.state !== 'follow';
    if (!busy) {
      // trail behind the hunter, on the side away from the boss
      var side = (m && !m.dead && m.x > p.x) ? -1 : 1;
      var tx = p.x + side * 22, ty = p.y + 10;
      var d = M.dist(this.x, this.y, tx, ty);
      if (d > 4) {
        var sp = Math.min(220, 40 + d * 3.2);
        var a = M.ang(this.x, this.y, tx, ty);
        this.x += Math.cos(a) * Math.min(d, sp * dt); this.y += Math.sin(a) * Math.min(d, sp * dt);
        this.walk += dt * sp / 18;
        if (Math.abs(Math.cos(a)) > 0.2) this.face = Math.cos(a) > 0 ? 1 : -1;
      } else if (m && !m.dead) this.face = m.x > this.x ? 1 : -1;
      if (this.cd <= 0 && h.huntActive && m && !m.dead && !m.burrowed && p.state !== 'faint') this.useAbility();
    } else this.updateAbility(dt);
    if (this.fly) this.z = M.lerp(this.z, this.state === 'strike' ? 30 : 16, Math.min(1, dt * 4));
    if (!this.fly || this.state === 'bite') HC.World.collide(h.world, this, 4);
  };

  // ---------------------------------------------------------------- abilities
  P.useAbility = function () {
    var h = this.hunt, p = h.player, m = h.monster;
    var dm = M.dist(p.x, p.y, m.x, m.y);
    if (this.id === 'pyrepup') {
      // prefer the parts its fire weakens on the Grawl
      var cs = m.circles(), best = null, bd = 1e9;
      for (var i = 0; i < cs.length; i++) {
        var c = cs[i], d = M.dist(this.x, this.y, c.x, c.y) - (h.spec.id === 'grawl' && (c.part.id === 'back' || c.part.id === 'head') ? 40 : 0) - (h.spec.pupPrefer && h.spec.pupPrefer(m, c.part) ? 120 : 0);
        if (d < bd) { bd = d; best = c; }
      }
      if (!best || M.dist(this.x, this.y, best.x, best.y) > 190) { this.cd = 0.8; return; }
      this.state = 'bite'; this.st = 0; this.tg = best; this.sx = this.x; this.sy = this.y;
      HC.Audio.play('snarl', 2.2);
    } else if (this.id === 'frostkit') {
      if (dm > 95) { this.cd = 0.6; return; }
      this.state = 'nova'; this.st = 0;
      HC.Audio.play('charge', 2);
    } else if (this.id === 'sparkwing') {
      if (dm > 200) { this.cd = 0.6; return; }
      var hc = m.circles(), tg = null;
      hc.forEach(function (c) { if (!tg || c.part.stun || (c.part.breakHp && !c.part.broken && !(tg.part.stun))) tg = c; });
      if (!tg) { this.cd = 0.6; return; }
      this.state = 'strike'; this.st = 0; this.tg = tg;
      h.fx.ring(tg.x, tg.y, 2, 16, '#fff6a0', 0.35, 1.5);
      HC.Audio.play('tele');
    } else if (this.id === 'shellguard') {
      this.state = 'shell'; this.st = 0;
      HC.Audio.play('confirm');
    } else if (this.id === 'hearthmoth') {
      if (dm > 120) { this.cd = 0.6; return; }
      this.state = 'flare'; this.st = 0;
      HC.Audio.play('charge', 1.4);
    } else if (this.id === 'bubblefrog') {
      // first choice: swallow a regrowing hydra bud; then a head (stun); else the nearest part
      var bud = h.spec.frogTarget && h.spec.frogTarget(m);
      if (bud && M.dist(this.x, this.y, bud.x, bud.y) < 170) { this.state = 'tongue'; this.st = 0; this.tg = null; this.bud = bud; HC.Audio.play('whoosh', 1.6); return; }
      this.bud = null;
      var fc = m.circles(), ft = null, fd = 1e9;
      fc.forEach(function (c) { var d = M.dist(p.x, p.y, c.x, c.y) - ((c.part.stun || /^head/.test(c.part.id)) && !c.part.broken ? 50 : 0); if (d < fd) { fd = d; ft = c; } });
      if (!ft || M.dist(this.x, this.y, ft.x, ft.y) > 150) { this.cd = 0.6; return; }
      this.state = 'tongue'; this.st = 0; this.tg = ft;
      HC.Audio.play('whoosh', 1.6);
    }
  };

  P.updateAbility = function (dt) {
    var h = this.hunt, p = h.player, m = h.monster, st = this.st;
    if (this.state === 'bite') {
      var tg = this.tg;
      if (m.dead) { this.endAbility(); return; }
      var cs = m.circles(); for (var i = 0; i < cs.length; i++) if (cs[i].part === tg.part) { tg = cs[i]; break; }
      var k = Math.min(1, st / 0.28);
      this.x = M.lerp(this.sx, tg.x - Math.cos(M.ang(this.sx, this.sy, tg.x, tg.y)) * tg.r * 0.6, M.easeOut(k));
      this.y = M.lerp(this.sy, tg.y + 14, M.easeOut(k));
      this.face = tg.x > this.sx ? 1 : -1;
      if (Math.random() < 0.7) h.fx.add({ x: this.x, y: this.y - 6, vy: -20, life: 0.3, col: Math.random() < 0.5 ? '#ffb030' : '#ff6020', type: 'smoke', size: 2 });
      if (st >= 0.3 && !this.hitDone) {
        this.hitDone = true;
        h.damageMonster(m, tg.part, 2.2, { x: tg.x, y: tg.y, partner: true, heavy: true, fire: true });
        h.fx.burst(tg.x, tg.y, 14, { col: ['#ffe060', '#ff7a20', '#ffffff'], type: 'spark', speed: 90, life: 0.45 });
        HC.Audio.play('breath');
      }
      if (st > 0.55) this.endAbility();
    } else if (this.state === 'nova') {
      if (st >= 0.25 && !this.hitDone) {
        this.hitDone = true;
        var R = 74;
        h.fx.ring(p.x, p.y - 4, 6, R, '#bff4ff', 0.5, 3);
        h.fx.ring(p.x, p.y - 4, 4, R * 0.7, '#ffffff', 0.4, 1.5);
        h.fx.burst(p.x, p.y - 6, 22, { col: ['#e8fbff', '#8fe0ff'], type: 'spark', speed: 120, life: 0.5 });
        HC.Audio.play('zap');
        var cs2 = m.circles(), hit = false;
        for (var j = 0; j < cs2.length && !hit; j++) {
          if (M.dist(p.x, p.y, cs2[j].x, cs2[j].y) - cs2[j].r < R) {
            hit = true;
            m.slowT = 3.5;
            // frost bites hard into fire-natured beasts
            var hot = m.spec.resist === 'fire';
            h.damageMonster(m, cs2[j].part, hot ? 3.4 : 1.0, { x: cs2[j].x, y: cs2[j].y, partner: true, stun: hot ? 10 : 0 });
            h.fx.text(m.x, m.y - 50, hot ? 'Frostbite!' : 'Slowed!', '#bff4ff');
          }
        }
      }
      if (st > 0.5) this.endAbility();
    } else if (this.state === 'strike') {
      var t2 = this.tg;
      if (m.dead || m.burrowed) { this.endAbility(); return; }
      var cs3 = m.circles(); for (var q = 0; q < cs3.length; q++) if (cs3[q].part === t2.part) { t2 = cs3[q]; break; }
      if (st >= 0.4 && !this.hitDone) {
        this.hitDone = true;
        h.bolts.push({ x: t2.x, y: t2.y, t: 0, seed: Math.random() * 1e6 });
        h.damageMonster(m, t2.part, 2.0, { x: t2.x, y: t2.y, partner: true, heavy: true, stun: 12 });
        h.fx.burst(t2.x, t2.y, 16, { col: ['#ffffff', '#fff070', '#8fe0ff'], type: 'spark', speed: 110, life: 0.4 });
        h.fx.screenFlash('#fffbe0', 0.18);
        HC.Audio.play('zap');
      }
      if (st > 0.65) this.endAbility();
    } else if (this.state === 'shell') {
      if (st >= 0.2 && !this.hitDone) {
        this.hitDone = true;
        p.shield = 10; p.shieldT = 4;
        h.fx.ring(p.x, p.y - 12, 4, 22, '#9ff0c0', 0.4, 2);
        var self = this, bashed = 0;
        h.smalls.forEach(function (s) { if (s.hostile && !s.dead && M.dist(s.x, s.y, self.x, self.y) < 48) { h.hitSmall(s, 40); bashed++; } });
        if (bashed) { h.fx.ring(this.x, this.y - 6, 4, 48, '#9ff0c0', 0.35, 2); h.fx.text(this.x, this.y - 26, 'Shell Bash!', '#9ff0c0'); }
      }
      if (st > 0.45) this.endAbility();
    } else this.updateAbility2(dt);
  };
  P.updateAbility2 = function (dt) {
    var h = this.hunt, p = h.player, m = h.monster, st = this.st;
    if (this.state === 'flare') {
      if (Math.random() < 0.8) h.fx.add({ x: this.x + (Math.random() - 0.5) * 8, y: this.y - this.z - 6, vy: -20, life: 0.4, col: Math.random() < 0.5 ? '#ffd070' : '#ff8a30', type: 'dot', size: 1.6, drag: 0 });
      if (st >= 0.35 && !this.hitDone) {
        this.hitDone = true;
        var R = 70, melted = 0;
        h.fx.ring(p.x, p.y - 6, 6, R, '#ffc060', 0.5, 3);
        h.fx.burst(p.x, p.y - 8, 20, { col: ['#fff0b0', '#ffb040', '#ff7020'], type: 'spark', speed: 110, life: 0.5 });
        for (var i = h.hazards.length - 1; i >= 0; i--) { var z = h.hazards[i]; if (z.kind === 'ice' && M.dist(z.x, z.y, p.x, p.y) < R + z.r * 0.5) { h.fx.burst(z.x, z.y, 6, { col: ['#e8f8ff', '#ffffff'], type: 'smoke', size: 3, speed: 30, life: 0.5 }); h.hazards.splice(i, 1); melted++; } }
        if (melted) h.fx.text(p.x, p.y - 46, 'Thawed!', '#ffd0a0');
        HC.Audio.play('breath', 1.3);
        var cs = m.circles(), best = null, bd = 1e9;
        for (var j = 0; j < cs.length; j++) { var d = M.dist(p.x, p.y, cs[j].x, cs[j].y) - cs[j].r; if (d < bd) { bd = d; best = cs[j]; } }
        if (best && bd < R + 40) h.damageMonster(m, best.part, 1.9, { x: best.x, y: best.y, partner: true, fire: true });
      }
      if (st > 0.6) this.endAbility();
    } else if (this.state === 'tongue') {
      var tg = this.tg;
      if (m.dead || m.burrowed) { this.endAbility(); return; }
      if (this.bud) {
        this.tgPos = { x: this.bud.x, y: this.bud.y }; this.face = this.bud.x > this.x ? 1 : -1;
        if (st >= 0.22 && !this.hitDone) { this.hitDone = true; h.spec.frogGulp(m, this.bud.i); HC.Audio.play('hit', 1.8); }
        if (st > 0.45) this.endAbility();
        return;
      }
      var cs2 = m.circles(); for (var q = 0; q < cs2.length; q++) if (cs2[q].part === tg.part) { tg = cs2[q]; break; }
      this.tgPos = { x: tg.x, y: tg.y };
      this.face = tg.x > this.x ? 1 : -1;
      if (st >= 0.22 && !this.hitDone) {
        this.hitDone = true;
        var head = tg.part.stun || /^head/.test(tg.part.id);
        h.damageMonster(m, tg.part, 1.6, { x: tg.x, y: tg.y, partner: true, stun: head ? 16 : 4 });
        h.fx.burst(tg.x, tg.y, 10, { col: ['#ffffff', '#9fe8ff', '#ff8aa0'], type: 'dot', speed: 80, life: 0.35, size: 1.6 });
        if (head) h.fx.text(tg.x, tg.y - 14, 'Snap!', '#9fe8ff');
        HC.Audio.play('hit', 1.8);
      }
      if (st > 0.45) this.endAbility();
    }
  };
  P.endAbility = function () { this.state = 'follow'; this.st = 0; this.cd = this.cdMax; this.hitDone = false; };

  // Shellguard trick: absorb one big telegraphed hit. Bubblefrog: one acid hit
  P.tryBlock = function (opts) {
    if (this.id === 'bubblefrog' && opts.acid && this.blockCd <= 0) {
      this.blockCd = 18;
      var hb = this.hunt, pb = hb.player;
      hb.fx.ring(pb.x, pb.y - 12, 6, 26, '#bff0ff', 0.45, 3);
      hb.fx.burst(pb.x, pb.y - 12, 16, { col: ['#ffffff', '#9fe8ff'], type: 'dot', speed: 90, life: 0.5, size: 2 });
      hb.fx.text(pb.x, pb.y - 40, 'Bubbled!', '#9fe8ff');
      HC.Audio.play('confirm');
      return true;
    }
    // Sparkwing: a lightning rod, it grounds one lightning strike every 12s
    if (this.id === 'sparkwing' && opts.shock && !opts.big && this.blockCd <= 0) {
      this.blockCd = 12;
      var hs = this.hunt, ps = hs.player;
      hs.bolts.push({ x: this.x, y: this.y - 10, t: 0, seed: Math.random() * 1e6 });
      hs.fx.text(ps.x, ps.y - 40, 'Grounded!', '#ffe860');
      HC.Audio.play('zap'); this.flash = 1;
      return true;
    }
    if (this.id !== 'shellguard' || this.blockCd > 0 || !opts.big) return false;
    this.blockCd = 30;
    var h = this.hunt, p = h.player;
    h.fx.ring(p.x, p.y - 12, 6, 30, '#c8ffe0', 0.45, 3);
    h.fx.burst(p.x, p.y - 12, 18, { col: ['#ffffff', '#9ff0c0'], type: 'shard', speed: 120, life: 0.5, size: 2 });
    h.fx.text(p.x, p.y - 40, 'Blocked!', '#9ff0c0');
    HC.Audio.play('break');
    this.flash = 1;
    return true;
  };

  // ---------------------------------------------------------------- draw
  P.draw = function (ctx, cx, cy, time) {
    var x = this.x - cx, y = this.y - cy, z = this.z;
    var bob = this.fly ? Math.sin(time * 4 + this.t) * 2 : 0;
    var moving = this.state === 'follow' && this.walk > 0 && (this.lastWalk !== this.walk);
    this.lastWalk = this.walk;
    var hop = !this.fly && moving ? Math.abs(Math.sin(this.walk * 1.6)) * 2.2 : 0;
    HC.softShadow(ctx, x, y, 6.5 - z * 0.06, 2.1, this.fly ? 0.25 : 0.35);
    var a = HC.Assets.get('partner_' + this.id);
    var sq = 1 + Math.sin(time * 5 + this.t) * 0.03;
    var lean = this.state === 'bite' ? 0.25 * this.face : moving ? 0.06 * this.face : 0;
    var flash = Math.max(0, this.flash);
    if (this.state === 'strike' && this.st < 0.4) flash = Math.max(flash, (Math.floor(this.st * 20) % 2) * 0.6);
    var ph = SIZE[this.id], ay = 1;
    if (a && HC.Anim) {
      // pose frames: 'attack' while using its trick, else 'idle' (js/anim.js)
      if (!this.frames) this.frames = new HC.Anim.Player(this.id);
      var dt = this.framesLast === undefined ? 0 : Math.max(0, Math.min(0.1, time - this.framesLast)); this.framesLast = time;
      this.frames.set(this.state === 'follow' ? 'idle' : 'attack');
      this.frames.update(dt);
      var fr = this.frames.frame(), u = fr && HC.Anim.unit(this.id, SIZE[this.id]);
      if (u) { var anc = this.frames.anchor(), pp = this.frames.popScale(); a = fr; ph = fr.oh * u * (anc.scale || 1); ay = anc.foot || 1; sq *= pp.sy; }
    }
    if (a) {
      HC.drawActor(ctx, a, x, y - z - bob - hop, { h: ph, ay: ay, flip: this.face < 0 !== !!a.facesLeft, sx: 2 - sq, sy: sq, rot: lean, flash: flash });
    } else this.drawFallback(ctx, x, y - z - bob - hop, time, flash);
    // ability cues
    if (this.state === 'shell' || this.id === 'shellguard' && this.blockCd <= 0 && this.hunt.huntActive) {
      ctx.globalAlpha = 0.35 + 0.15 * Math.sin(time * 4);
      ctx.strokeStyle = '#b8ffd8'; ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.arc(x, y - z - 8, 9.5, 0, M.TAU); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    if (this.id === 'bubblefrog' && this.blockCd <= 0 && this.hunt.huntActive) {
      var pl = this.hunt.player;
      ctx.globalAlpha = 0.22 + 0.08 * Math.sin(time * 3); ctx.strokeStyle = '#bff0ff'; ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.arc(pl.x - cx, pl.y - cy - 14, 15, 0, M.TAU); ctx.stroke(); ctx.globalAlpha = 1;
    }
    if (this.state === 'tongue' && this.tgPos) {
      var tk = Math.min(1, this.st / 0.22) * (this.st > 0.3 ? Math.max(0, 1 - (this.st - 0.3) / 0.15) : 1);
      var ex = M.lerp(x + this.face * 5, this.tgPos.x - cx, tk), ey = M.lerp(y - 8, this.tgPos.y - cy, tk);
      ctx.strokeStyle = '#ff7a96'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x + this.face * 5, y - 8); ctx.lineTo(ex, ey); ctx.stroke();
      ctx.fillStyle = '#ff9ab0'; ctx.beginPath(); ctx.arc(ex, ey, 1.8, 0, M.TAU); ctx.fill();
    }
    if (this.state === 'flare' && this.st < 0.35) {
      ctx.globalAlpha = 0.25 + this.st * 1.5; ctx.fillStyle = '#ffd070';
      ctx.beginPath(); ctx.arc(x, y - z - 8, 3 + this.st * 22, 0, M.TAU); ctx.fill(); ctx.globalAlpha = 1;
    }
    if (this.state === 'nova' && this.st < 0.25) {
      ctx.globalAlpha = this.st * 3; ctx.fillStyle = '#d8faff';
      ctx.beginPath(); ctx.arc(x, y - z - 10, 4 + this.st * 30, 0, M.TAU); ctx.fill(); ctx.globalAlpha = 1;
    }
  };

  // simple vector creature while the PNG isn't there yet
  P.drawFallback = function (ctx, x, y, time, flash) {
    var c = this.col, f = this.face;
    ctx.save(); ctx.translate(x, y); ctx.scale(f * 0.76, 0.76);
    var body = ctx.createLinearGradient(0, -20, 0, 0);
    body.addColorStop(0, HC.colorMix(c, '#ffffff', 0.5)); body.addColorStop(1, HC.colorMix(c, '#000000', 0.2));
    ctx.fillStyle = body; ctx.strokeStyle = HC.colorMix(c, '#101830', 0.7); ctx.lineWidth = 0.9;
    if (this.id === 'shellguard') {
      ctx.beginPath(); ctx.ellipse(0, -7, 10, 7, 0, Math.PI, M.TAU); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#e8d8a8'; ctx.beginPath(); ctx.arc(10, -7, 3.6, 0, M.TAU); ctx.fill(); ctx.stroke();
    } else if (this.id === 'hearthmoth') {
      // lantern moth: soft wings, glowing abdomen, feathery antennae
      var flap = Math.sin(time * 14) * 0.5;
      ctx.fillStyle = HC.colorMix(c, '#ffffff', 0.35);
      ctx.beginPath(); ctx.ellipse(-4, -15, 8, 5 + flap * 3, -0.6 - flap * 0.4, 0, M.TAU); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(-3, -8, 6, 3.5, 0.5 + flap * 0.3, 0, M.TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#7a4a2a'; ctx.beginPath(); ctx.ellipse(1, -11, 3, 5, 0.3, 0, M.TAU); ctx.fill();
      ctx.globalAlpha = 0.6 + 0.3 * Math.sin(time * 5); ctx.fillStyle = '#ffe080'; ctx.beginPath(); ctx.ellipse(-1, -6, 2.6, 3.6, 0.3, 0, M.TAU); ctx.fill();
      ctx.globalAlpha = 0.25; ctx.beginPath(); ctx.arc(-1, -6, 7, 0, M.TAU); ctx.fill(); ctx.globalAlpha = 1;
      ctx.strokeStyle = '#7a4a2a'; ctx.lineWidth = 0.7;
      ctx.beginPath(); ctx.moveTo(2, -15); ctx.quadraticCurveTo(5, -21, 8, -20); ctx.moveTo(3, -15); ctx.quadraticCurveTo(7, -19, 9, -16); ctx.stroke();
    } else if (this.id === 'bubblefrog') {
      // round bog frog with a throat bubble
      var puff = 0.5 + 0.5 * Math.sin(time * 3);
      ctx.beginPath(); ctx.ellipse(0, -7, 9, 7, 0, 0, M.TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = HC.colorMix(c, '#ffffff', 0.6); ctx.beginPath(); ctx.ellipse(3, -4, 5, 3.4, 0, 0, M.TAU); ctx.fill();
      ctx.globalAlpha = 0.55; ctx.fillStyle = '#e8fbff'; ctx.beginPath(); ctx.arc(8, -3, 2 + puff * 2.5, 0, M.TAU); ctx.fill(); ctx.globalAlpha = 1;
      ctx.fillStyle = HC.colorMix(c, '#ffffff', 0.5); ctx.strokeStyle = HC.colorMix(c, '#101830', 0.7);
      ctx.beginPath(); ctx.arc(2, -14, 3.4, 0, M.TAU); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(8, -13, 3.4, 0, M.TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#1a2030'; ctx.beginPath(); ctx.arc(3, -14, 1.3, 0, M.TAU); ctx.arc(9, -13, 1.3, 0, M.TAU); ctx.fill();
      ctx.fillStyle = HC.colorMix(c, '#000000', 0.25); ctx.beginPath(); ctx.ellipse(-6, -1, 4, 2, 0, 0, M.TAU); ctx.fill();
    } else if (this.id === 'sparkwing') {
      ctx.beginPath(); ctx.ellipse(0, -10, 6, 5, 0, 0, M.TAU); ctx.fill(); ctx.stroke();
      var wf = Math.sin(time * 18) * 0.6;
      ctx.beginPath(); ctx.moveTo(-2, -12); ctx.lineTo(-12, -18 - wf * 6); ctx.lineTo(-6, -9); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ff9a30'; ctx.beginPath(); ctx.moveTo(5, -11); ctx.lineTo(9, -10); ctx.lineTo(5, -9); ctx.fill();
    } else {
      ctx.beginPath(); ctx.ellipse(0, -8, 8, 6, 0, 0, M.TAU); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(6, -14, 5, 0, M.TAU); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(3, -18); ctx.lineTo(4, -23); ctx.lineTo(7, -18.5); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-7, -10); ctx.quadraticCurveTo(-14, -16 + Math.sin(time * 6) * 2, -12, -20); ctx.lineWidth = 2.2; ctx.strokeStyle = HC.colorMix(c, '#ffffff', 0.3); ctx.stroke();
    }
    if (this.id !== 'hearthmoth' && this.id !== 'bubblefrog') { ctx.fillStyle = '#1a2030'; ctx.beginPath(); ctx.arc(this.id === 'sparkwing' ? 3 : this.id === 'shellguard' ? 11 : 7.5, this.id === 'sparkwing' ? -11 : this.id === 'shellguard' ? -7.5 : -14.5, 0.9, 0, M.TAU); ctx.fill(); }
    if (flash > 0) { ctx.globalAlpha = flash; ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(0, -10, 11, 0, M.TAU); ctx.fill(); }
    ctx.restore();
  };

  // HUD badge: partner colour disc with a cooldown sweep
  P.drawBadge = function (ctx, x, y, r) {
    ctx.fillStyle = 'rgba(8,16,40,0.75)'; ctx.beginPath(); ctx.arc(x, y, r + 1.5, 0, M.TAU); ctx.fill();
    var g = ctx.createLinearGradient(0, y - r, 0, y + r);
    g.addColorStop(0, HC.colorMix(this.col, '#ffffff', 0.45)); g.addColorStop(1, HC.colorMix(this.col, '#000000', 0.25));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, M.TAU); ctx.fill();
    var a = HC.Assets.get('partner_' + this.id);
    ctx.save(); ctx.beginPath(); ctx.arc(x, y, r - 0.6, 0, M.TAU); ctx.clip();
    if (a) HC.drawActor(ctx, a, x, y + r * 0.95, { h: r * 2.1 });
    else { ctx.translate(x - r * 0.12, y + r * 0.82); ctx.scale(r / 11, r / 11); this.drawFallback(ctx, 0, 0, this.t, 0); }
    ctx.restore();
    var k = this.state !== 'follow' ? 0 : M.clamp(this.cd / this.cdMax, 0, 1);
    if (k > 0) {
      ctx.fillStyle = 'rgba(10,16,40,0.55)';
      ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + M.TAU * k); ctx.closePath(); ctx.fill();
    }
    ctx.strokeStyle = k <= 0 ? '#ffffff' : 'rgba(255,255,255,0.6)'; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.arc(x, y, r, 0, M.TAU); ctx.stroke();
    if (this.id === 'shellguard' || this.id === 'bubblefrog') {
      ctx.fillStyle = this.blockCd <= 0 ? (this.id === 'bubblefrog' ? '#bff0ff' : '#9ff0c0') : 'rgba(120,140,160,0.7)';
      ctx.beginPath(); ctx.arc(x + r * 0.75, y + r * 0.75, 2.2, 0, M.TAU); ctx.fill();
    }
  };
})();
