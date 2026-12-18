'use strict';
// ---------------------------------------------------------------------------
// monsters.js - large monster base: AI state machine, telegraphed attacks,
// stamina/tired, rage/enrage, part damage & breaks, stun/KO, flinches.
// Species (species.js) supply attacks, parts, hit circles and drawing.
// ---------------------------------------------------------------------------
(function () {
  var Shapes = {
    inside: function (s, px, py) {
      var dx = px - s.x, dy = py - s.y, d;
      switch (s.type) {
        case 'circle': return dx * dx + dy * dy <= s.r * s.r;
        case 'ring': d = Math.sqrt(dx * dx + dy * dy); return d >= s.r0 && d <= s.r1;
        case 'cone':
          d = Math.sqrt(dx * dx + dy * dy);
          if (d > s.r) return false;
          if (d < 6) return true;
          return Math.abs(M.angDiff(s.ang, Math.atan2(dy, dx))) <= s.spread / 2;
        case 'line':
          var c = Math.cos(s.ang), sn = Math.sin(s.ang);
          var along = dx * c + dy * sn, perp = -dx * sn + dy * c;
          return along >= -s.w / 2 && along <= s.len && Math.abs(perp) <= s.w / 2;
        case 'multi':
          for (var i = 0; i < s.list.length; i++) if (Shapes.inside(s.list[i], px, py)) return true;
          return false;
      }
      return false;
    }
  };
  HC.Shapes = Shapes;

  function Monster(hunt, spec, contract) {
    this.hunt = hunt; this.spec = spec; this.contract = contract;
    this.name = spec.name;
    this.maxHp = Math.round(spec.hp * contract.hpMul * (HC.DEBUG.lowhp ? 0.12 : 1));
    this.hp = this.maxHp; this.hpLag = this.maxHp;
    this.dmgMul = contract.dmgMul; this.spdMul = contract.speedMul || 1;
    this.tempered = !!contract.tempered;
    this.x = 0; this.y = 0; this.z = 0; this.heading = Math.PI / 2; this.face = 1;
    this.state = 'intro'; this.t = 0;
    this.atk = null; this.atkCd = 1.2; this.cds = {};
    this.stamina = 100; this.tired = 0; this.tiredShown = false;
    this.rage = 0; this.enraged = 0; this.wantRoar = false;
    this.rageMul = contract.mod === 'rage' ? 2 : 1;
    this.stun = 0; this.stunMax = 100; this.flinchAcc = 0;
    this.walk = 0; this.flash = 0; this.anim = {};
    this.parts = spec.parts.map(function (p) {
      return Object.assign({}, p, { dmg: 0, broken: false, breakHp: p.breakAt ? p.breakAt * this.maxHp : 0 });
    }, this);
    this.partById = {};
    this.parts.forEach(function (p) { this.partById[p.id] = p; }, this);
    this.weakShown = false;
    this.dead = false;
    this.carves = 3;
    this.tele = null;
    this.breakFx = []; this.slowT = 0;
    if (spec.init) spec.init(this);
  }
  HC.Monster = Monster;
  var P = Monster.prototype;

  P.player = function () { return this.hunt.player; };
  P.distP = function () { var p = this.player(); return M.dist(this.x, this.y, p.x, p.y); };
  P.angP = function () { var p = this.player(); return M.ang(this.x, this.y, p.x, p.y); };
  P.speedMul = function () {
    var s = this.spdMul;
    if (this.enraged > 0) s *= 1.18;
    if (this.tired > 0) s *= 0.6;
    if (this.hp < this.maxHp * 0.2) s *= 0.85;
    if (this.slowT > 0) s *= 0.6;
    return s;
  };
  P.timeMul = function () {
    var s = 1;
    if (this.enraged > 0) s *= 0.82;
    if (this.tired > 0) s *= 1.25;
    if (this.tempered) s *= 0.9;
    if (this.slowT > 0) s *= 1.25;
    return s;
  };
  P.updFace = function (ang) {
    var c = Math.cos(ang);
    if (c > 0.2) this.face = 1; else if (c < -0.2) this.face = -1;
  };
  P.moveDir = function (ang, speed, dt, turn) {
    this.heading = M.turnTo(this.heading, ang, (turn || 3.2) * dt);
    this.x += Math.cos(this.heading) * speed * dt;
    this.y += Math.sin(this.heading) * speed * dt;
    this.walk += speed * dt * 0.12;
    this.updFace(this.heading);
  };
  P.hasPart = function (id) { var p = this.partById[id]; return p && !p.broken; };

  P.update = function (dt) {
    var h = this.hunt, sp = this.spec;
    this.t += dt;
    if (this.flash > 0) this.flash -= dt * 6;
    if (this.slowT > 0) { this.slowT -= dt; if (Math.random() < dt * 10) this.hunt.fx.add({ x: this.x + (Math.random() - 0.5) * 50, y: this.y - Math.random() * 50, vy: 12, life: 0.8, col: '#dff8ff', size: 1.4, drag: 0 }); }
    for (var bi = this.breakFx.length - 1; bi >= 0; bi--) { this.breakFx[bi].t += dt; if (this.breakFx[bi].t > 0.5) this.breakFx.splice(bi, 1); }
    this.hpLag = M.approach(this.hpLag, this.hp, dt * this.maxHp * 0.25);
    if (this.dead) { if (sp.deadUpdate) sp.deadUpdate(this, dt); return; }
    if (this.enraged > 0) {
      this.enraged -= dt / (this.rageMul > 1 ? 1.5 : 1);
      if (this.enraged <= 0) { this.enraged = 0; this.rage = 0; h.toast(this.name + ' calmed down', '#c0c8ff'); }
      if (Math.random() < dt * 12) h.fx.add({ x: this.x + (Math.random() - 0.5) * 30, y: this.y - 30 - Math.random() * 20, vy: -25, life: 0.8, col: '#ff6040', type: 'smoke', size: 3, drag: 0.5 });
    }
    if (this.tired > 0) {
      this.tired -= dt;
      if (Math.random() < dt * 3) { var hp = sp.headPos ? sp.headPos(this) : { x: this.x, y: this.y - 20 }; h.fx.add({ x: hp.x, y: hp.y + 4, vy: 10, grav: 0, life: 0.5, col: '#c0e8ff', size: 1 }); }
      if (this.tired <= 0) { this.tired = 0; this.stamina = 100; }
    }
    for (var k in this.cds) if (this.cds[k] > 0) this.cds[k] -= dt;
    if (this.atkCd > 0) this.atkCd -= dt;

    var st = this.state;
    if (sp.stateUpdate && sp.stateUpdate(this, dt)) { this.collide(); return; }

    if (st === 'intro') {
      if (this.t > 0.4 && !this.introRoar) { this.introRoar = true; this.startAttack('roar'); }
    } else if (st === 'idle') {
      if (this.wantPhase && this.atkCd <= 0.8) { this.wantPhase = false; this.wantRoar = false; this.startAttack('phase'); }
      else if (this.wantRoar && this.atkCd <= 0.8) { this.wantRoar = false; this.startAttack('roar'); }
      else if (this.atkCd <= 0) { this.chooseAttack(); }
      if (this.state === 'idle') this.approach(dt);
    } else if (st === 'windup' || st === 'active' || st === 'recover') {
      this.updateAttack(dt);
    } else if (st === 'flinch') {
      if (this.t > 0.75) this.toIdle(0.4);
    } else if (st === 'down') {
      if (Math.random() < dt * 4) this.hunt.fx.add({ x: this.x + (Math.random() - 0.5) * 20, y: this.y - 34, vy: 0, life: 0.4, col: '#ffe060', size: 1 });
      if (this.t > (this.downTime || 4)) this.toIdle(0.3);
    }
    this.collide();
  };

  P.collide = function () {
    if (this.burrowed || this.z > 12) {
      var b = this.hunt.world.bounds, r = this.spec.bodyR;
      this.x = M.clamp(this.x, b.x0 + r, b.x1 - r); this.y = M.clamp(this.y, b.y0 + r, b.y1 - r);
    } else HC.World.collide(this.hunt.world, this, this.spec.bodyR);
  };

  P.approach = function (dt) {
    var sp = this.spec, d = this.distP(), a = this.angP();
    var want = sp.preferDist || 40;
    var speed = sp.speed * this.speedMul();
    if (d > want + 10) this.moveDir(a, speed, dt);
    else if (d < want - 25) this.moveDir(a + Math.PI, speed * 0.5, dt);
    else { this.heading = M.turnTo(this.heading, a, 2 * dt); this.updFace(a); this.moveDir(a + Math.PI / 2 * (this.circleDir || 1), speed * 0.35, dt, 1.5); }
    if (Math.random() < dt * 0.3) this.circleDir = Math.random() < 0.5 ? -1 : 1;
  };

  P.toIdle = function (cd) {
    this.state = 'idle'; this.t = 0; this.atk = null; this.tele = null;
    this.atkCd = (cd !== undefined ? cd : M.lerp(0.5, 1.3, Math.random())) * (this.enraged > 0 ? 0.6 : 1) * (this.tempered ? 0.8 : 1);
  };

  P.chooseAttack = function () {
    var sp = this.spec, d = this.distP(), self = this;
    var list = Object.keys(sp.attacks).map(function (k) { return sp.attacks[k]; }).filter(function (a) {
      if (a.id === 'roar' || a.manual) return false;
      if (self.cds[a.id] > 0) return false;
      if (a.minD !== undefined && d < a.minD) return false;
      if (a.maxD !== undefined && d > a.maxD) return false;
      if (a.cond && !a.cond(self)) return false;
      return true;
    });
    var sgs = HC.Data.signature && self.hunt && HC.Data.signature[self.hunt.contract.monster], sgw = sgs && sgs.w;
    var pick = HC.weightedPick(list, function (a) { return (typeof a.w === 'function' ? a.w(self) : a.w) * (a.id === self.lastAtk ? 0.45 : 1) * (sgw && sgw[a.id] || 1); });
    if (!pick) { this.atkCd = 0.3; return; }
    this.startAttack(pick.id);
  };

  P.startAttack = function (id) {
    var a = this.spec.attacks[id];
    this.atk = { def: a, id: id, hit: false, data: {} };
    this.lastAtk = id;
    if (HC.Progress && this.hunt.game) HC.Progress.attackSeen(this.hunt, id);
    this.state = 'windup'; this.t = 0;
    var tm = this.timeMul();
    this.atk.windup = a.windup * tm;
    this.atk.active = a.active;
    this.atk.recover = a.recover * (this.tired > 0 ? 1.5 : 1) * (this.tempered ? 0.85 : 1);
    if (a.cd) this.cds[id] = a.cd;
    this.stamina -= a.stam || 8;
    if (a.start) a.start(this, this.atk);
    this.tele = a.tele ? a.tele(this, this.atk) : null;
    if (this.tele) HC.Audio.play('tele');
  };

  P.updateAttack = function (dt) {
    var a = this.atk, def = a.def;
    if (this.state === 'windup') {
      if (def.windupUpdate) def.windupUpdate(this, a, dt, this.t / a.windup);
      if (def.track && this.t < a.windup * def.track && def.tele) this.tele = def.tele(this, a);
      if (this.tele) this.tele.prog = M.clamp(this.t / a.windup, 0, 1);
      if (this.t >= a.windup) {
        this.state = 'active'; this.t = 0;
        if (this.tired > 0 && def.fizzle) { def.fizzle(this, a); this.state = 'recover'; this.t = 0; this.tele = null; return; }
        if (def.onActive) def.onActive(this, a);
        if (this.tele) this.tele.active = true;
      }
    } else if (this.state === 'active') {
      if (def.activeUpdate) def.activeUpdate(this, a, dt, this.t / a.active);
      // hit check
      var p = this.player();
      if (!a.hit && def.dmg) {
        var shape = def.hitShape ? def.hitShape(this, a) : this.tele;
        if (shape && Shapes.inside(shape, p.x, p.y) && (!def.hitWindow || (this.t >= def.hitWindow[0] && this.t <= def.hitWindow[1]))) {
          if (p.takeHit(def.dmg * this.dmgMul * (this.enraged > 0 ? 1.12 : 1), this.x, this.y, { big: def.big, kb: def.kb, fire: def.fire, quill: def.quill, frost: def.frost, acid: def.acid, shock: def.shock, gust: def.gust, tremor: def.tremor, atk: a.id })) a.hit = true;
          else if (p.ifr > 0) a.hit = true;
        }
      }
      if (this.t >= a.active) {
        this.state = 'recover'; this.t = 0; this.tele = null;
        if (def.onEnd) def.onEnd(this, a);
      }
    } else if (this.state === 'recover') {
      if (def.recoverUpdate) def.recoverUpdate(this, a, dt);
      if (this.t >= a.recover) {
        if (this.stamina <= 0 && this.tired <= 0) { this.tired = 14; this.hunt.toast(this.name + ' is exhausted!', '#a8e8ff'); }
        this.toIdle();
      }
    }
  };

  // ---- damage intake -------------------------------------------------------
  P.damage = function (part, amount, opts) {
    if (this.dead) return;
    opts = opts || {};
    this.hp -= amount;
    if (this.hpFloor) this.hp = Math.max(this.hp, this.hpFloor);
    this.flash = 1;
    var h = this.hunt;
    // part breaks
    if (part && part.breakHp && !part.broken) {
      part.dmg += amount * (opts.breakMul || 1);
      if (part.dmg >= part.breakHp) this.breakPart(part);
    }
    // rage
    var rg = amount / this.maxHp * 380 * (this.hp < this.maxHp * 0.35 ? 1.8 : 1) * this.rageMul;
    if (this.enraged <= 0) { this.rage += rg; if (this.rage >= 100 && !this.wantRoar) this.wantRoar = true; }
    // stun from blunt hits to the head
    if (opts.stun && part && part.stun && this.state !== 'down') {
      this.stun += opts.stun;
      if (this.stun >= this.stunMax) {
        this.stun = 0; this.stunMax *= 1.6;
        this.knockDown(4.2, 'Stunned!');
        HC.Audio.play('stun');
      }
    }
    // flinch accumulation
    this.flinchAcc += amount;
    if (this.flinchAcc > this.maxHp * 0.09 && (this.state === 'idle' || this.state === 'recover' || this.state === 'windup')) {
      this.flinchAcc = 0;
      if (!(this.atk && this.atk.def.noFlinch)) this.flinch();
    }
    // second phase: crossing the threshold queues the transition move (spec.attacks.phase)
    if (this.spec.phase2 && !this.phase2 && this.hp > 0 && this.hp <= this.maxHp * this.spec.phase2.at) { this.phase2 = true; this.wantPhase = true; }
    if (!this.weakShown && this.hp < this.maxHp * 0.2) { this.weakShown = true; h.toast(this.name + ' is weakening!', '#ffd860'); }
    if (this.hp <= 0) { this.hp = 0; this.die(); }
  };

  P.flinch = function () {
    if (this.spec.onFlinch && this.spec.onFlinch(this) === false) return;
    this.state = 'flinch'; this.t = 0; this.atk = null; this.tele = null;
    HC.Audio.play('snarl', this.spec.roarPitch || 1);
  };
  P.knockDown = function (time, label) {
    if (this.spec.onDown) this.spec.onDown(this);
    this.state = 'down'; this.t = 0; this.atk = null; this.tele = null; this.downTime = time;
    this.hunt.banner(label || 'Topple!', '#ffe060');
    this.hunt.fx.shake(4, 0.4);
    HC.Audio.play('stomp');
  };

  P.breakPart = function (part) {
    part.broken = true; part.everBroken = true;
    if (HC.Progress && this.hunt.game) HC.Progress.partBroken(this.hunt, part);
    var h = this.hunt;
    h.banner(part.breakName || (part.name + ' broken!'), '#ffd860');
    HC.Audio.play('break'); HC.haptic('break');
    h.fx.hitstop(0.12);
    h.fx.shake(5, 0.35);
    var c = this.circleOf(part);
    if (c) {
      this.breakFx.push({ part: part, t: 0 });
      part.crackSeed = (Math.random() * 1e6) | 0;
      h.fx.burst(c.x, c.y, 26, { col: this.spec.shardCols || ['#f2e6c4', '#ffffff', '#a48a6c'], speed: 120, life: 0.8, type: 'shard', size: 2, grav: 200, vz: 80 });
      h.fx.ring(c.x, c.y, 4, 34, '#ffe060', 0.4, 2);
    }
    if (part.reward) h.addReward(part.reward, 1 + (Math.random() < 0.35 ? 1 : 0), 'break', c);
    if (this.spec.onBreak) this.spec.onBreak(this, part);
    this.flinch();
  };

  P.circleOf = function (part) {
    var cs = this.circles();
    for (var i = 0; i < cs.length; i++) if (cs[i].part === part) return cs[i];
    return null;
  };

  P.circles = function () { return this.spec.circles(this); };

  P.die = function () {
    this.dead = true; this.state = 'dead'; this.t = 0; this.atk = null; this.tele = null;
    if (this.spec.onDie) this.spec.onDie(this);
    this.hunt.monsterSlain();
  };

  P.draw = function (ctx, cx, cy, time) { this.spec.draw(this, ctx, cx, cy, time); };

  // Upright boss PNG with procedural animation driven by the species pose
  // (crouch / rear / lean / lunge / head / spin) and the attack state.
  P.drawBossSprite = function (ctx, cx, cy, time, a, cfg) {
    var m = this, an = m.anim, st = m.state;
    var x = m.x - cx, y = m.y - cy;
    var lying = m.dead || st === 'down';
    var moving = !lying && (st === 'idle' || (m.atk && m.state === 'active' && (m.atk.id === 'charge')));
    var ph = m.walk * 2.2;
    // procedural life, so even a single still walks, breathes and gathers itself before a strike.
    // When the pack's own walk / fly frames carry the gait, the bounce is toned down.
    var fs0 = m.frames && m.frames.strip, gaitFrames = !!(fs0 && fs0.loop && fs0.names.length > 1 && /walk|run|move|fly/.test(fs0.anim)), gk = gaitFrames ? 0.35 : 1;
    var mv = moving ? M.clamp((m.spdNow || 0) / (m.spec.speed || 50), 0, 1.6) : 0;
    m.leanS = M.lerp(m.leanS || 0, mv, 0.12);
    var stride = Math.abs(Math.sin(ph * 2)), gait = Math.min(1, mv + 0.25) * gk;   // stride 0 = a footfall, 1 = mid-step
    var bob = moving ? stride * (cfg.w || 60) * 0.045 * gait : 0;
    var idle = !moving && st === 'idle' && !m.dead;
    var breathe = Math.sin(time * (m.tired > 0 ? 7 : 2.2)) * (m.dead ? 0 : idle ? 0.03 : 0.016);
    var sy = 1 + breathe - (an.crouch || 0) * 0.08 + (an.rear || 0) * 0.06;
    var sx = 1 - breathe * 0.6 + (an.crouch || 0) * 0.05;
    // squash on each footfall, stretch mid-step
    if (moving) { sy += (stride - 0.4) * 0.1 * gait; sx -= (stride - 0.4) * 0.06 * gait; }
    var rot = (an.lean || 0) * 0.06 + (an.head || 0) * 0.05 - (an.rear || 0) * 0.16 + (an.lunge || 0) * 0.06;
    var dx = (an.lean || 0) * 5 + (an.lunge || 0) * 8;
    // lean into the move, rocking with the stride
    rot += m.leanS * 0.08;
    if (moving) rot += Math.sin(ph * 2) * 0.03 * gk;
    if (an.spin) sx *= Math.abs(Math.cos(an.spin)) < 0.15 ? 0.15 : Math.cos(an.spin);
    // anticipation: crouch and pull back through the telegraph, then spring out as it strikes
    if (st === 'windup') {
      var pr = m.tele ? (m.tele.prog || 0) : Math.min(1, m.t / 0.5), ea = pr * pr * (3 - 2 * pr);
      sy -= ea * 0.11; sx += ea * 0.07; dx -= ea * 4; rot -= ea * 0.05;
      var pulse = 1 + Math.sin(time * 30) * 0.02 * pr; sx *= pulse; sy *= pulse;
    } else if (st === 'active' && m.t < 0.2) { var rl = 1 - m.t / 0.2; sy += 0.09 * rl; sx -= 0.05 * rl; dx += 3 * rl; }
    // a hit knocks the body in a little as it flashes
    if (m.flash > 0) { sx *= 1 + 0.05 * Math.min(1, m.flash); sy *= 1 - 0.05 * Math.min(1, m.flash); }
    if (st === 'flinch') { dx -= Math.sin(Math.min(1, m.t * 3) * Math.PI) * 5; rot -= 0.1 * Math.sin(Math.min(1, m.t * 3) * Math.PI); }
    if (lying) { rot = 0.32 + (m.dead ? 0.06 : Math.sin(time * 9) * 0.015); sy *= 0.94; }
    if (m.state === 'idle' && m.tired > 0) rot += 0.06;
    // pose frames (js/anim.js) on top of the procedural squash / lean
    var w = cfg.w, foot = cfg.foot || 0.96, anc = null;
    var fr = HC.Anim ? m.updateFrames(time) : null;
    if (fr) {
      anc = m.frames.anchor();
      var u = HC.Anim.unit(m.artKey(), cfg.w, true);
      if (u) {
        a = fr; w = fr.ow * u * (anc.scale || 1); foot = anc.foot || foot;
        rot *= anc.rot === undefined ? 1 : anc.rot;
        var pp = m.frames.popScale(); sx *= pp.sx; sy *= pp.sy;
        if (anc.dx) dx += anc.dx; if (anc.dy) bob -= anc.dy;
      } else anc = null;
    }
    var flip = (m.face < 0) !== !!(a.facesLeft || cfg.facesLeft);
    var z = m.z || 0;
    var sh = Math.max(0.35, 1 - z / 120);
    HC.softShadow(ctx, x, y, w * 0.4 * sh, w * 0.1 * sh, 0.45);
    if (z > 10) HC.softShadow(ctx, x, y, w * 0.55, w * 0.13, 0.18);
    var fx = m.fxOpts();
    // smear: afterimages while lunging / charging / diving
    var fs = m.frames && m.frames.want, smear = fs === 'charge' || fs === 'lunge' || fs === 'dive' || fs === 'jump';
    m.smear = m.smear || [];
    if (smear && (!m.smearT || time - m.smearT > 0.035)) { m.smearT = time; m.smear.push({ x: m.x, y: m.y - z - bob, t: time, a: a, w: w, flip: flip, rot: rot * m.face }); }
    for (var si = m.smear.length - 1; si >= 0; si--) {
      var sg = m.smear[si], age = time - sg.t;
      if (age > 0.18 || age < 0) { m.smear.splice(si, 1); continue; }
      HC.drawActor(ctx, sg.a, sg.x - cx, sg.y - cy, { w: sg.w, ay: foot, flip: sg.flip, rot: sg.rot, pivot: 0.05, alpha: 0.28 * (1 - age / 0.18), flash: 0.8 });
    }
    ctx.save();
    ctx.translate(x + dx * m.face, y - z - bob);
    // flying wing-beat
    if (z > 8 && cfg.flaps) { var fl = Math.sin(m.flap || time * 10); sy *= 1 + fl * 0.05; ctx.translate(0, fl * 2); }
    HC.drawActor(ctx, a, 0, 0, { w: w, ay: foot, flip: flip, sx: sx, sy: sy, rot: rot * m.face, pivot: 0.05, flash: fx.flash, red: fx.red * 1.6, dark: m.dead ? 0.22 : 0 });
    ctx.restore();
    this.drawPartFx(ctx, cx, cy, time);
    if (st === 'down' && !m.dead) {
      // dizzy stars over the head end: the facing side of the visible art, ~27% in from that
      // edge, just above the art's top there (the same transform drawActor used, so a tilted
      // lying frame carries them down with its head)
      var bb = HC.visibleBox(a), fr2 = (a.facesLeft || cfg.facesLeft) ? bb.x0 + (bb.x1 - bb.x0) * 0.27 : bb.x1 - (bb.x1 - bb.x0) * 0.27;
      var s2 = w / a.w * (a.psc || 1), dw2 = a.w * s2, dh2 = a.h * s2, ax2 = a.ax === undefined ? 0.5 : a.ax, pv = 0.05 * dh2, r2 = rot * m.face;
      var lx = (fr2 - ax2) * dw2 * (flip ? -1 : 1) * sx, ly = ((HC.visibleTop(a, fr2) - foot) * dh2 - 6) * sy + pv;
      var px = lx * Math.cos(r2) - ly * Math.sin(r2), py = lx * Math.sin(r2) + ly * Math.cos(r2) - pv;
      this.drawStarsAt(ctx, x + dx * m.face + px, y - z - bob + py, time);
    }
  };

  // pose-frame state machine for the boss (frame image or null)
  // the actor key whose art this boss draws: its own once a file for it is loaded, else the
  // species it is built on (Rimetusk and Brambling borrow the Grawl's until theirs land)
  P.artKey = function () {
    var id = this.spec.id;
    if (this.spec.base && HC.Anim && HC.Assets.get(HC.Anim.baseOf(id))) return id;
    return this.spec.base || id;
  };

  P.updateFrames = function (time) {
    var m = this, key = m.artKey();
    if (!m.frames) m.frames = new HC.Anim.Player(key, function (fx) {
      var h = m.hunt; if (!h || !h.fx) return;
      h.fx.burst(m.x, m.y, 14, { col: [h.dustCol || '#d8c8a0'], type: 'smoke', size: 4, speed: 70, life: 0.55, ground: true });
      h.fx.shake(2.5, 0.15);
    });
    var dt = m.framesLast === undefined ? 0 : Math.max(0, Math.min(0.1, time - m.framesLast));
    m.framesLast = time;
    m.animMoving = m.walk !== m.lastWalkA; m.lastWalkA = m.walk;
    // ground speed from the gait phase (walk += speed * dt * 0.12), eased
    var dw = m.walk - (m.walkPrevF === undefined ? m.walk : m.walkPrevF); m.walkPrevF = m.walk;
    if (dt > 0) m.spdNow = M.lerp(m.spdNow || 0, dw / 0.12 / dt, Math.min(1, dt * 10));
    var s = HC.Anim.bossState(key, m);
    // a new attack restarts its windup even if the previous one ended in the same state
    if (m.atk !== m.framesAtk) { m.framesAtk = m.atk; m.frames.want = null; }
    // a pack's strip for this move (boss_<id>_<move>, js/anim.js moveStrip): wind-up, strike and
    // recovery frames by the pack's split
    var split = null;
    // (a move's own strip plays in the air too, as a pounce leaps; a borrowed one gives way to flight)
    if (m.atk && (m.state === 'windup' || m.state === 'active' || m.state === 'recover') && HC.Assets.STRIPS) {
      var ms = HC.Anim.moveStrip(key, m.atk.id, (m.z || 0) > 8), ph = ms && HC.Anim.movePhase(ms, m.state);
      if (ph) {
        var fps = ms.fps;
        // a one-shot strike fits its frames into the attack's active time
        if (m.state === 'active' && !ph.loop && m.atk.def && m.atk.def.active > 0) fps = Math.max(fps, ph.names.length / Math.max(0.12, m.atk.def.active));
        split = { tag: m.atk.id + ':' + m.state + ':move', names: ph.names, anim: ms.anim, fps: fps, loop: ph.loop };
      } else if (ms && ms.loop && m.state === 'recover' && (m.z || 0) <= 8) {
        // a move strip with no recovery frames (a looping charge's [1, 2]) settles straight into
        // idle, not into a walk frame while it slides to a stop
        var idl = HC.Anim.stripRaw(key, 'idle');
        if (idl && idl.names.length) split = { tag: m.atk.id + ':recover:idle', names: idl.names, anim: 'idle', fps: idl.fps, loop: true };
      }
    }
    // else a pack's attack strip: frame 1 holds through the telegraph, the rest plays as it strikes
    if (!split && m.atk && (m.state === 'windup' || m.state === 'active') && (m.z || 0) <= 8 && HC.Assets.STRIPS) {
      var mp = (HC.Anim.BOSS_ATK[key] || {})[m.atk.id] || {}, act = mp.active || (key === 'grawl' ? 'charge' : 'lunge');
      if ((!mp.windup || mp.windup === 'windup' || mp.windup === act) && !HC.Anim.STRIP_LOOP[act]) {
        var raw = HC.Anim.stripRaw(key, act);
        if (raw && raw.anim !== 'idle' && raw.names.length >= 2) {
          var hh = Math.max(1, Math.floor(raw.names.length / 2));
          split = { tag: m.atk.id + ':' + m.state, names: m.state === 'windup' ? raw.names.slice(0, hh) : raw.names.slice(hh), anim: raw.anim, fps: raw.fps };
        }
      }
    }
    if (split) m.frames.setStrip(split.tag, split.names, split.anim, split.fps, split.loop);
    else m.frames.set(s);
    var ga = m.frames.strip && m.frames.strip.loop ? m.frames.strip.anim : null;
    m.frames.rate = ga === 'walk' || ga === 'run' || ga === 'move' ? M.clamp((m.spdNow || 0) / (m.spec.speed || 50), 0.35, 2.2) : 1;
    m.frames.update(dt);
    return m.frames.frame();
  };

  // how far above its feet the boss is drawn (sprite height + flight), for camera framing
  P.visualHeight = function () {
    var key = this.spec && this.artKey(), k = (this.spec && this.spec.scale) || 1, cfg = HC.Species && HC.Species.SPR && (HC.Species.SPR[key] || HC.Species.SPR[this.spec.base]);
    var a = HC.Assets.get((HC.Anim && HC.Anim.BASE[key]) || 'boss_' + key);
    if (cfg && a && cfg.whole && this.segs) {
      // whole-serpent art sits over the body's centre (see Species drawWhole): top edge
      // measured from this.y, the anchor the camera uses
      var gy = 0, n = this.segs.length;
      for (var i = 0; i < n; i++) gy += this.segs[i].y;
      gy /= n;
      var cy = gy + (this.y - gy) * 0.35 + (cfg.wholeY || 0);
      return Math.max(30, this.y - (cy - cfg.wholeW * a.h / a.w * 0.62)) + 6;
    }
    var h = cfg && a ? cfg.w * a.h / a.w : (this.spec && this.spec.bodyR ? this.spec.bodyR * 3.2 : 60);
    return Math.min(130, h * k) + (this.z || 0);
  };

  // persistent cracks on broken parts + a flash when a part breaks
  P.drawPartFx = function (ctx, cx, cy, time) {
    if (this.dead) return;
    var cs = this.circles();
    for (var i = 0; i < cs.length; i++) {
      var c = cs[i];
      if (c.part.broken && c.part.crackSeed && !c.drawnCrack) {
        if (cs.indexOf(c) !== cs.findIndex(function (q) { return q.part === c.part; })) continue;
        HC.drawCrack(ctx, c.x - cx, c.y - cy, c.r * 0.9, c.part.crackSeed, 0.85);
      }
    }
    for (var j = 0; j < this.breakFx.length; j++) {
      var b = this.breakFx[j], cc = this.circleOf(b.part);
      if (!cc) continue;
      var k = b.t / 0.5;
      var g = ctx.createRadialGradient(cc.x - cx, cc.y - cy, 0, cc.x - cx, cc.y - cy, cc.r * (1.4 + k));
      g.addColorStop(0, 'rgba(255,255,240,' + (0.9 * (1 - k)).toFixed(3) + ')'); g.addColorStop(1, 'rgba(255,240,180,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cc.x - cx, cc.y - cy, cc.r * (1.4 + k), 0, M.TAU); ctx.fill();
    }
  };
  P.drawStarsAt = function (ctx, x, y, time) {
    for (var i = 0; i < 3; i++) {
      var a = time * 5 + i * 2.1;
      HC.Font.draw(ctx, '~', x + Math.cos(a) * 14, y + Math.sin(a) * 4, { color: '#ffe060', outline: '#402000', align: 'center' });
    }
  };

  P.fxOpts = function () {
    var red = 0;
    if (this.enraged > 0) red = 0.12 + 0.1 * Math.sin(this.hunt.time * 8);
    if (this.tele && this.state === 'windup') red = Math.max(red, 0.18 * this.tele.prog);
    return { flash: Math.max(0, this.flash) * 0.8, red: red, alpha: 1 };
  };
})();
