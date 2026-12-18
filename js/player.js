'use strict';
// ---------------------------------------------------------------------------
// player.js - the hunter: movement, auto-attacks, specials, charge attacks,
// dodge roll with i-frames, potions, hurt / knockdown, rendering
// ---------------------------------------------------------------------------
(function () {
  // ---- weapon move sets ---------------------------------------------------
  // hit: {t, mv, reach, arc, kind:'melee'|'arrow'|'spread'|'pierce'|'shock', stun, all}
  var MOVES = {
    blades: {
      speed: 80, moveMul: 0.65, range: 25,
      light: [
        { dur: 0.22, hits: [{ t: 0.07, mv: 1.0, reach: 25, arc: 2.2 }], lunge: 26, swing: 1 },
        { dur: 0.22, hits: [{ t: 0.07, mv: 1.0, reach: 25, arc: 2.2 }], lunge: 26, swing: -1 },
        { dur: 0.36, hits: [{ t: 0.07, mv: 0.85, reach: 27, arc: 2.4 }, { t: 0.19, mv: 0.85, reach: 27, arc: 2.4 }], lunge: 34, swing: 1 }
      ],
      special: { name: 'Whirl Dance', dur: 0.85, stam: 24, moveMul: 0.55, spin: true,
        hits: [0.08, 0.2, 0.32, 0.44, 0.56, 0.7].map(function (t) { return { t: t, mv: 0.78, reach: 29, arc: 7, all: true }; }) },
      charge: { levels: [0.32], max: 1 },
      heavy: [
        { name: 'Fang Rush', dur: 0.46, dash: 92, iframes: [0, 0.3], stam: 18,
          hits: [0.06, 0.14, 0.22, 0.3].map(function (t) { return { t: t, mv: 1.15, reach: 29, arc: 7, all: true }; }) }
      ]
    },
    hammer: {
      speed: 72, moveMul: 0.15, range: 27,
      light: [
        { dur: 0.52, hits: [{ t: 0.26, mv: 2.1, reach: 29, arc: 1.9, stun: 8 }], lunge: 14, swing: 1, heavy: true },
        { dur: 0.58, hits: [{ t: 0.3, mv: 2.5, reach: 29, arc: 1.9, stun: 10 }], lunge: 14, swing: -1, heavy: true }
      ],
      special: { name: 'Upswing', dur: 0.72, stam: 20, moveMul: 0.2, heavy: true, swing: 1, lunge: 22,
        hits: [{ t: 0.34, mv: 3.8, reach: 31, arc: 1.8, stun: 34, ko: true }] },
      charge: { levels: [0.45, 0.95, 1.5], max: 3, drain: 10 },
      heavy: [
        { name: 'Slam I', dur: 0.46, lunge: 10, heavy: true, hits: [{ t: 0.18, mv: 2.8, reach: 29, arc: 1.8, stun: 14 }] },
        { name: 'Slam II', dur: 0.56, lunge: 16, heavy: true, hits: [{ t: 0.22, mv: 4.2, reach: 31, arc: 2.2, stun: 22, shock: 26 }] },
        { name: 'Earthsplitter', dur: 0.78, lunge: 22, heavy: true, hits: [{ t: 0.3, mv: 7.0, reach: 35, arc: 2.6, stun: 45, shock: 38, big: true }] }
      ]
    },
    bow: {
      speed: 80, moveMul: 0.72, range: 118,
      light: [
        { dur: 0.3, hits: [{ t: 0.09, mv: 1.4, kind: 'arrow' }], bow: true }
      ],
      special: { name: 'Spread Volley', dur: 0.48, stam: 18, moveMul: 0.4, bow: true,
        hits: [{ t: 0.14, mv: 0.82, kind: 'spread', n: 5, fan: 0.7 }] },
      charge: { levels: [0.4, 0.9], max: 2, drain: 8 },
      heavy: [
        { name: 'Piercing Shot', dur: 0.4, bow: true, hits: [{ t: 0.06, mv: 2.6, kind: 'pierce', pierce: 3 }] },
        { name: 'Gale Shot', dur: 0.5, bow: true, hits: [{ t: 0.06, mv: 4.2, kind: 'pierce', pierce: 5, big: true }] }
      ]
    }
  };
  // Lance & Shield: long narrow pokes; the guard (state 'guard') is raised by itself when the thumb is
  // still and a telegraph threatens; TAP (special) re-raises it hard: a blow within 0.15s = Perfect Guard.
  MOVES.lance = {
    speed: 76, moveMul: 0.5, range: 37,
    light: [
      { dur: 0.3, hits: [{ t: 0.1, mv: 1.36, reach: 39, arc: 1.0 }], lunge: 16, swing: 1, thrust: true },
      { dur: 0.3, hits: [{ t: 0.1, mv: 1.36, reach: 39, arc: 1.0 }], lunge: 16, swing: 1, thrust: true },
      { dur: 0.44, hits: [{ t: 0.14, mv: 1.9, reach: 41, arc: 1.1 }], lunge: 22, swing: 1, thrust: true }
    ],
    special: { name: 'Shield Parry', parry: true, stam: 6, hits: [] },
    charge: { levels: [0.35, 0.9], max: 2 },
    heavy: [
      { name: 'Lance Rush', dur: 0.44, dash: 78, stam: 16, guardFront: true, thrust: true,
        hits: [0.1, 0.24].map(function (t) { return { t: t, mv: 1.25, reach: 32, arc: 1.2 }; }) },
      { name: 'Bastion Charge', dur: 0.74, dash: 118, stam: 26, guardFront: true, thrust: true,
        hits: [0.1, 0.22, 0.34, 0.46].map(function (t) { return { t: t, mv: 1.25, reach: 33, arc: 1.3, stun: 6 }; })
          .concat([{ t: 0.62, mv: 2.6, reach: 38, arc: 1.0, stun: 16 }]) }
    ],
    counter: { name: 'Counter Thrust', dur: 0.4, lunge: 26, heavy: true, thrust: true, hits: [{ t: 0.08, mv: 4.2, reach: 40, arc: 1.2, stun: 22 }] }
  };
  HC.MOVES = MOVES;

  function Player(hunt, stats, sets) {
    this.hunt = hunt;
    this.st = stats;
    this.sets = sets;
    this.dyeCol = (HC.Progress && hunt && hunt.game && HC.Progress.dyeCol(hunt.game.save)) || null;
    this.type = stats.type;
    this.mv = MOVES[stats.type];
    this.maxHp = stats.hp; this.hp = this.maxHp; this.hpLag = this.maxHp;
    this.maxStam = stats.stam; this.stam = this.maxStam;
    this.x = 0; this.y = 0; this.face = -Math.PI / 2; this.dir = 'up'; this.flip = false;
    this.state = 'free'; this.t = 0; this.prevT = 0;
    this.ifr = 0; this.walkT = 0; this.moving = false;
    this.cur = null; this.combo = 0; this.comboT = 0;
    this.chargeT = 0; this.chargeLvl = 0;
    this.potions = 5; this.healLeft = 0;
    this.flash = 0; this.redT = 0;
    this.faints = 0;
    this.dmgTaken = 0; this.potionsUsed = 0;
    this.vx = 0; this.vy = 0;
    this.autoCd = 0;
    this.carveT = 0;
    this.weapon = HC.Art.weapon(stats.type, stats.elem);
    this.target = null;
    this.mailSet = sets.mail;
    this.burnT = 0; this.shield = 0; this.shieldT = 0; this.hitFlash = 0; this.ghosts = []; this.ghostT = 0; this.lastHitT = -99; this.slowZ = 1;
  }
  HC.Player = Player;
  var P = Player.prototype;

  P.setFace = function (a) {
    this.face = a;
    var c = Math.cos(a), s = Math.sin(a);
    if (Math.abs(c) > Math.abs(s) * 0.85) { this.dir = 'side'; this.flip = c < 0; }
    else this.dir = s > 0 ? 'down' : 'up';
  };

  P.dodgeDur = function () { return this.hunt && this.hunt.contract && this.hunt.contract.mod === 'lowgrav' ? 0.52 : 0.38; };
  P.canAct = function () { return this.state === 'free' || this.state === 'attack'; };

  P.dodge = function (ang) {
    if (this.state === 'down' || this.state === 'faint' || this.state === 'dodge' || this.state === 'carve' || this.state === 'cower') return false;
    if (this.state === 'heavy' && this.cur && this.cur.dash) return false;
    if (this.state === 'attack' && this.cur && this.cur.heavy && this.t < (this.cur.hits[0].t + 0.02)) return false;
    var cost = this.st.evade ? 15 : 22;
    if (this.stam < cost * 0.5) { this.hunt.toast('Out of stamina!', '#ffb060'); return false; }
    this.stam = Math.max(0, this.stam - cost);
    if (ang === undefined || ang === null || !isFinite(ang)) ang = this.face;
    this.setFace(ang);
    this.state = 'dodge'; this.t = 0; this.cur = null;
    this.dodgeAng = ang;
    this.ifr = this.st.evade ? 0.42 : 0.28;
    this.chargeT = 0; this.chargeLvl = 0;
    if (this.burnT > 0) { this.burnT = Math.max(0, this.burnT - 2.6); if (this.burnT <= 0) this.hunt.fx.text(this.x, this.y - 40, 'Put out!', '#bff4ff'); }
    HC.Audio.play('dodge');
    this.hunt.fx.burst(this.x, this.y, 6, { col: this.hunt.dustCol, type: 'smoke', size: 3, speed: 30, life: 0.4, ground: true });
    return true;
  };

  P.special = function () {
    if (this.mv.special.parry) { this.parry(); return; }
    if (!this.canAct()) return;
    if (this.state === 'attack' && this.cur && this.t < this.cur.dur * 0.5) { this.queued = 'special'; return; }
    var sp = this.mv.special;
    if (this.stam < sp.stam) { this.hunt.toast('Need stamina!', '#ffb060'); HC.Audio.play('error'); return; }
    this.stam -= sp.stam;
    this.aimAtTarget(true);
    this.startMove('attack', sp);
  };

  // ---- lance & shield -------------------------------------------------------
  // a telegraph (or a falling blast) that is about to reach the hunter
  P.threatNear = function () {
    var h = this.hunt, m = h.monster;
    // (late in the windup only, so the pokes keep landing while it rears back)
    if (m && !m.dead && !m.burrowed && m.atk && m.tele && ((m.state === 'windup' && (m.tele.prog === undefined || m.tele.prog > 0.4)) || m.state === 'active')) {
      if (HC.Shapes.inside(m.tele, this.x, this.y) || M.dist(this.x, this.y, m.x, m.y) < (m.spec.bodyR || 24) + 34) return { x: m.x, y: m.y };
    }
    for (var i = 0; i < h.hazards.length; i++) {
      var z = h.hazards[i];
      if (z.kind === 'blast' && !(z.showAt && z.t < z.showAt) && z.t / z.delay > 0.35 && M.dist(z.x, z.y, this.x, this.y) < z.r + 8) return z.from || { x: z.x, y: z.y - 1 };
    }
    return null;
  };
  P.raiseGuard = function (src) {
    this.state = 'guard'; this.t = 0; this.cur = null; this.chargeT = 0; this.chargeLvl = 0;
    this.guardHold = 0; this.guardGrace = 0.3; this.parryT = 99;
    if (src) this.setFace(M.ang(this.x, this.y, src.x, src.y));
    HC.Audio.play('raise');
  };
  // TAP with the lance: snap the shield up. A blow in the next 0.15s is a Perfect Guard.
  P.parry = function () {
    var st = this.state;
    if (!(st === 'free' || st === 'guard' || (st === 'attack' && this.cur && !this.cur.heavy))) return;
    if (this.stam < this.mv.special.stam) { this.hunt.toast('Need stamina!', '#ffb060'); HC.Audio.play('error'); return; }
    this.stam -= this.mv.special.stam;
    var now = this.hunt.time, spam = now - (this.lastParry === undefined ? -9 : this.lastParry) < 0.4;
    this.lastParry = now;
    var src = this.threatNear() || this.hunt.monster;
    if (st !== 'guard') this.raiseGuard(src); else if (src) this.setFace(M.ang(this.x, this.y, src.x, src.y));
    this.parryT = spam ? 99 : 0; this.guardHold = 0.45;
    HC.Audio.play('swing');
  };
  // called from takeHit: true when the shield took it
  P.guardBlock = function (dmg, fromX, fromY, opts) {
    var st = this.state, dashGuard = st === 'heavy' && this.cur && this.cur.guardFront;
    if (st !== 'guard' && !dashGuard) return false;
    var a = M.ang(this.x, this.y, fromX, fromY);
    if (M.dist(this.x, this.y, fromX, fromY) > 6 && Math.abs(M.angDiff(this.face, a)) > 1.75) return false; // from behind
    var h = this.hunt, sx = this.x + Math.cos(this.face) * 8, sy = this.y - 12;
    if (st === 'guard' && this.parryT < 0.15) {
      // Perfect Guard: nothing gets through, and the lance answers at once
      this.perfects = (this.perfects || 0) + 1;
      this.parryT = 99; this.ifr = 0.45; this.lastHitT = h.time;
      this.stam = Math.min(this.maxStam, this.stam + 12);
      h.fx.text(this.x, this.y - 44, 'Perfect Guard!', '#ffe27a');
      h.fx.ring(sx, sy, 4, 30, '#fff4c0', 0.35, 3);
      h.fx.burst(sx, sy, 18, { col: ['#ffffff', '#ffe27a', '#ffd040'], type: 'spark', speed: 140, life: 0.4 });
      h.fx.screenFlash('#fffbe0', 0.22); h.fx.hitstop(0.09); h.fx.shake(3, 0.15);
      HC.haptic('heavy'); HC.Audio.play('parry');
      this.aimAtTarget(true);
      this.startMove('heavy', this.mv.counter);
      return true;
    }
    var stt = this.st, sig = dmg >= 70, big = opts.big || sig;
    var cost = dashGuard ? 0 : big ? 24 : 12;
    if (this.stam < cost) {
      this.stam = 0; this.state = 'free'; this.t = 0;
      h.fx.text(this.x, this.y - 44, 'Guard break!', '#ff9a7a');
      return false; // the blow lands in full
    }
    this.stam -= cost;
    var mul = (1 - HC.Data.defReduction(stt.def)) * stt.dmgTaken * (sig ? 0.6 : big ? 0.42 : 0.2);
    var d = Math.max(1, Math.round(dmg * mul));
    this.hp -= d; this.dmgTaken += d; this.lastHitT = h.time; this.hitFlash = 0.5; if (h.logHit) h.logHit(opts.atk, d);
    this.ifr = big ? 0.5 : 0.3;
    var kb = (opts.kb !== undefined ? opts.kb : 80) * 0.35;
    this.vx = -Math.cos(a) * kb * 2; this.vy = -Math.sin(a) * kb * 2;
    h.fx.num(this.x, this.y - 40, d, '#ffc0a0');
    if (!this.guardTextT || h.time - this.guardTextT > 0.6) { this.guardTextT = h.time; h.fx.text(this.x, this.y - 52, 'Guard!', '#c8e4ff'); }
    h.fx.burst(sx, sy, 10, { col: ['#ffffff', '#c8d8f0'], type: 'spark', speed: 110, life: 0.3 });
    h.fx.shake(big ? 3 : 2, 0.15); h.fx.hitstop(0.04);
    HC.haptic('hit'); HC.Audio.play('clang');
    if (this.hp <= 0) { this.hp = 0; h.playerFaint(); return true; }
    if (st === 'guard') { this.guardHold = Math.max(this.guardHold, 0.25); this.t = 0; }
    return true;
  };

  P.startCharge = function () {
    if (!this.canAct() || this.mv.charge.max === 0) return;
    if (this.type === 'blades' && this.stam < this.mv.heavy[0].stam) { this.hunt.toast('Need stamina!', '#ffb060'); return; }
    this.state = 'charge'; this.t = 0; this.cur = null; this.chargeT = 0; this.chargeLvl = 0;
  };

  P.releaseCharge = function () {
    if (this.state !== 'charge') return;
    var lvl = this.chargeLvl;
    if (lvl <= 0) { this.state = 'free'; this.t = 0; return; }
    var mv = this.mv.heavy[Math.min(lvl, this.mv.heavy.length) - 1];
    if (mv.stam) this.stam = Math.max(0, this.stam - mv.stam);
    this.aimAtTarget(true);
    HC.Audio.play('release');
    this.startMove('heavy', mv);
    if (mv.iframes) this.ifr = mv.iframes[1];
  };

  P.drink = function () {
    if (this.potions <= 0) { this.hunt.toast('No potions left', '#ff8080'); HC.Audio.play('error'); return; }
    if (this.state === 'down' || this.state === 'faint' || this.state === 'dodge' || this.state === 'drink' || this.state === 'carve' || this.state === 'cower') return;
    if (this.hp >= this.maxHp) { this.hunt.toast('HP is full', '#a8e8ff'); return; }
    this.potions--; this.potionsUsed++;
    this.state = 'drink'; this.t = 0; this.cur = null;
    this.healLeft = 55 * (this.st.potionMul || 1);
    HC.Audio.play('potion');
  };

  P.startMove = function (state, def) {
    this.state = state; this.t = 0; this.prevT = 0; this.cur = def;
    this.hitIdx = 0;
    if (def.lunge && this.target) {
      var d = this.target.d;
      this.lungeLeft = Math.min(def.lunge, Math.max(0, d - 4));
    } else this.lungeLeft = def.lunge ? def.lunge * 0.4 : 0;
    if (def.heavy) HC.Audio.play('swing');
    else if (!def.bow) HC.Audio.play('slash');
  };

  P.aimAtTarget = function (force) {
    var range = force ? this.mv.range + 40 : this.mv.range;
    var tg = this.hunt.findTarget(this.x, this.y - 6, range);
    this.target = tg;
    if (tg) this.setFace(M.ang(this.x, this.y - 6, tg.x, tg.y));
    return tg;
  };

  P.update = function (dt, inp) {
    var h = this.hunt;
    this.t += (this.state === 'attack' || this.state === 'heavy') ? dt * (this.st.atkSpd || 1) * (this.magT > 0 ? 0.7 : 1) : dt;
    if (this.parryT !== undefined) this.parryT += dt;
    if (this.ifr > 0) this.ifr -= dt;
    if (this.hitFlash > 0) this.hitFlash -= dt * 6;
    if (this.shieldT > 0) { this.shieldT -= dt; if (this.shieldT <= 0) this.shield = 0; }
    // afterimages
    for (var gi = this.ghosts.length - 1; gi >= 0; gi--) { this.ghosts[gi].t += dt; if (this.ghosts[gi].t > 0.24) this.ghosts.splice(gi, 1); }
    var dashing = this.state === 'dodge' || (this.state === 'heavy' && this.cur && this.cur.dash);
    if (dashing && !HC.lowFx) { this.ghostT -= dt; if (this.ghostT <= 0) { this.ghostT = 0.03; this.ghosts.push({ x: this.x, y: this.y, rot: this.drawRot || 0, flip: this.drawFlip, t: 0 }); } }
    // burning (Vharrok fire): damage over time, roll to put it out
    if (this.burnT > 0 && this.state !== 'faint') {
      this.burnT -= dt;
      this.burnTick = (this.burnTick || 0) - dt;
      if (this.burnTick <= 0) { this.burnTick = 0.5; var bd = 1.6; this.hp -= bd; this.dmgTaken += bd; if (h.logHit) h.logHit('burn', bd); h.fx.num(this.x, this.y - 30, 2, '#ff9050'); if (this.hp <= 0) { this.hp = 0; h.playerFaint(); } }
      if (Math.random() < dt * 22) h.fx.add({ x: this.x + (Math.random() - 0.5) * 12, y: this.y - Math.random() * 30, vy: -30, life: 0.45, col: Math.random() < 0.5 ? '#ffb030' : '#ff5a18', type: 'smoke', size: 2.2, drag: 0 });
    }
    // magnetized (Thundercrest's Magnet Roar): steel drags, attacks run 30% slower
    if (this.magT > 0) {
      this.magT -= dt * (this.st.has.grounded ? 2 : 1);
      if (Math.random() < dt * 14) h.fx.add({ x: this.x + Math.cos(this.face) * 10 + (Math.random() - 0.5) * 10, y: this.y - 14 - Math.random() * 12, vx: (Math.random() - 0.5) * 40, vy: (Math.random() - 0.5) * 40, life: 0.18, col: Math.random() < 0.5 ? '#ffe860' : '#9fd8ff', size: 1, drag: 0 });
      if (this.magT <= 0) h.fx.text(this.x, this.y - 44, 'Steel freed', '#c8d8ff');
    }
    // chilled (Rimetusk frost, Frostlings, ice ground): slower until it wears off
    if (this.chillT > 0) {
      this.chillT -= dt;
      if (Math.random() < dt * 10) h.fx.add({ x: this.x + (Math.random() - 0.5) * 12, y: this.y - Math.random() * 26, vy: 8, life: 0.6, col: Math.random() < 0.5 ? '#e8f8ff' : '#a8dcff', size: 1.2, drag: 0 });
    }
    if (this.flash > 0) this.flash -= dt * 4;
    if (this.redT > 0) this.redT -= dt;
    if (this.autoCd > 0) this.autoCd -= dt;
    this.hpLag = M.approach(this.hpLag, this.hp, dt * 30 * (this.hpLag - this.hp > 20 ? 2 : 1));

    // potion heal over time
    if (this.healLeft > 0 && this.state !== 'drink' || (this.state === 'drink' && this.t > 0.25 && this.healLeft > 0)) {
      var hstep = Math.min(this.healLeft, 60 * dt);
      this.healLeft -= hstep; this.hp = Math.min(this.maxHp, this.hp + hstep);
      if (Math.random() < 0.4) h.fx.add({ x: this.x + (Math.random() - 0.5) * 12, y: this.y - Math.random() * 16, vz: 0, vy: -20, life: 0.6, col: '#88ffc0', size: 1, drag: 0 });
    }

    var sx = inp.sx, sy = inp.sy, mag = Math.min(1, Math.sqrt(sx * sx + sy * sy));
    var speed = this.mv.speed;
    var moveMul = 1;
    var st = this.state;
    var regen = true;

    // lance: thumb still (or lifted) while something is about to hit -> the shield comes up by itself
    // (a light poke in progress is cut short: the shield wins over the last few frames of a thrust)
    var canGuard = st === 'free' || (st === 'attack' && this.cur && !this.cur.heavy);
    var thr = canGuard && this.type === 'lance' && mag < 0.15 && h.huntActive ? this.threatNear() : null;
    if (thr) { this.raiseGuard(thr); st = 'guard'; }
    if (st === 'guard') {
      moveMul = 0; regen = false;
      this.stam = Math.min(this.maxStam, this.stam + 12 * dt);
      this.guardHold -= dt;
      var gsrc = this.threatNear();
      if (gsrc) { this.guardGrace = 0.3; if (this.parryT > 0.15) this.setFace(M.ang(this.x, this.y, gsrc.x, gsrc.y)); }
      else this.guardGrace -= dt;
      this.x += this.vx * dt; this.y += this.vy * dt; this.vx *= 0.86; this.vy *= 0.86;
      if ((mag > 0.15 && this.guardHold <= 0.2) || (this.guardHold <= 0 && this.guardGrace <= 0)) { this.state = 'free'; this.t = 0; }
    } else if (st === 'free') {
      if (mag > 0.15) this.setFace(Math.atan2(sy, sx));
      // auto attack
      if (h.huntActive && this.autoCd <= 0) {
        var tg = this.aimTargetPassive();
        // never auto-swing (and lunge) at the monster while the stick is pulling away from it
        if (tg && mag > 0.3) { var ta = M.ang(this.x, this.y - 6, tg.x, tg.y); if (Math.cos(ta - Math.atan2(sy, sx)) < -0.1) tg = null; }
        if (tg) {
          if (this.comboT <= 0) this.combo = 0;
          var light = this.mv.light[this.combo % this.mv.light.length];
          this.setFace(M.ang(this.x, this.y - 6, tg.x, tg.y));
          this.startMove('attack', light);
          this.combo++;
        }
      }
    } else if (st === 'attack' || st === 'heavy') {
      var def = this.cur;
      moveMul = def.moveMul !== undefined ? def.moveMul : this.mv.moveMul;
      if (def.dash) moveMul = 0;
      regen = false;
      // lunge toward target in the first part of the move
      if (this.lungeLeft > 0 && this.t < def.dur * 0.5) {
        var ls = Math.min(this.lungeLeft, (def.lunge || 20) * dt * 4);
        this.x += Math.cos(this.face) * ls; this.y += Math.sin(this.face) * ls; this.lungeLeft -= ls;
      }
      if (def.dash) {
        var k = this.t / def.dur;
        var ds = def.dash * 2.6 * Math.max(0, 1 - k * 1.3) * dt;
        this.x += Math.cos(this.face) * ds; this.y += Math.sin(this.face) * ds;
        if (Math.random() < 0.7) h.fx.add({ x: this.x, y: this.y - 8, life: 0.25, col: '#e8f0ff', size: 2, type: 'dot' });
      }
      if (def.spin && Math.random() < 0.5) this.setFace(this.face + 0.9);
      // fire hits
      for (var i = 0; i < def.hits.length; i++) {
        var hit = def.hits[i];
        if (hit.t > this.prevT && hit.t <= this.t) h.playerHit(this, hit, def);
      }
      this.prevT = this.t;
      if (this.t >= def.dur) {
        this.state = 'free'; this.t = 0; this.cur = null;
        this.comboT = 0.45;
        this.autoCd = def.bow ? 0.02 : 0.04;
        if (this.queued === 'special') { this.queued = null; this.special(); }
      }
      if (mag > 0.15 && moveMul > 0.3 && !def.spin) this.setFace(Math.atan2(sy, sx));
    } else if (st === 'charge') {
      regen = false;
      moveMul = 0.35;
      this.chargeT += dt;
      var lv = this.mv.charge.levels;
      var nl = 0;
      for (var j = 0; j < lv.length; j++) if (this.chargeT >= lv[j]) nl = j + 1;
      if (nl > this.chargeLvl) {
        this.chargeLvl = nl; this.flash = 1;
        HC.Audio.play('charge', nl);
        h.fx.ring(this.x, this.y - 2, 4, 18 + nl * 4, nl >= this.mv.charge.max ? '#ffe060' : '#a8e8ff', 0.3, 2);
      }
      if (this.mv.charge.drain) {
        this.stam -= this.mv.charge.drain * dt;
        if (this.stam <= 0) { this.stam = 0; this.releaseCharge(); }
      }
      if (mag > 0.15) this.setFace(Math.atan2(sy, sx));
      else { var tgc = this.hunt.findTarget(this.x, this.y - 6, this.mv.range + 50); if (tgc) this.setFace(M.ang(this.x, this.y - 6, tgc.x, tgc.y)); }
    } else if (st === 'dodge') {
      moveMul = 0; regen = false;
      var dur = this.dodgeDur(), lg = dur > 0.4;
      var kd = this.t / dur;
      var spd = (lg ? 205 : 175) * (1 - kd * 0.75);
      this.x += Math.cos(this.dodgeAng) * spd * dt; this.y += Math.sin(this.dodgeAng) * spd * dt;
      if (this.t >= dur) { this.state = 'free'; this.t = 0; }
    } else if (st === 'hurt') {
      moveMul = 0;
      var drift = this.hunt.contract.mod === 'lowgrav' ? 0.93 : 0.85;
      this.x += this.vx * dt; this.y += this.vy * dt; this.vx *= drift; this.vy *= drift;
      if (this.t >= 0.32) { this.state = 'free'; this.t = 0; }
    } else if (st === 'down') {
      moveMul = 0;
      this.x += this.vx * dt; this.y += this.vy * dt; this.vx *= 0.9; this.vy *= 0.9;
      if (this.t >= 0.95) { this.state = 'free'; this.t = 0; this.ifr = 0.45; }
    } else if (st === 'cower') {
      moveMul = 0;
      if (this.t >= 0.75) { this.state = 'free'; this.t = 0; }
    } else if (st === 'drink') {
      moveMul = 0.35;
      if (this.t >= 0.8) { this.state = 'free'; this.t = 0; }
    } else if (st === 'carve') {
      moveMul = 0;
      if (this.t >= 0.55) { this.state = 'free'; this.t = 0; }
    } else if (st === 'faint') {
      moveMul = 0; regen = false;
    }

    if (moveMul > 0 && mag > 0.15) {
      var sp2 = speed * moveMul * M.clamp((mag - 0.15) / 0.6, 0.35, 1) * (this.slowZ || 1) * (this.chillT > 0 ? 0.7 : 1);
      var vx = sx / (mag || 1) * sp2, vy = sy / (mag || 1) * sp2;
      this.moving = true; this.moveAng = Math.atan2(sy, sx);
      this.walkT += dt * (sp2 / 60) * 7;
    } else { this.moving = false; vx = 0; vy = 0; }
    // ice ground: momentum carries you, slow to start and to stop
    if (this.onIce && st !== 'dodge' && st !== 'faint') {
      var kk = Math.min(1, dt * 2.2);
      this.iceVx = M.lerp(this.iceVx || 0, vx, kk); this.iceVy = M.lerp(this.iceVy || 0, vy, kk);
      this.x += this.iceVx * dt; this.y += this.iceVy * dt;
      if (Math.abs(this.iceVx) + Math.abs(this.iceVy) > 20 && Math.random() < dt * 12) h.fx.add({ x: this.x, y: this.y, vy: -6, life: 0.35, col: '#ffffff', size: 1.2, drag: 0 }, true);
    } else {
      this.x += vx * dt; this.y += vy * dt;
      this.iceVx = vx; this.iceVy = vy;
    }

    if (this.comboT > 0) this.comboT -= dt;
    if (regen && st !== 'drink') this.stam = Math.min(this.maxStam, this.stam + 28 * (this.st.stamRegen || 1) * dt);
    else if (st === 'drink') this.stam = Math.min(this.maxStam, this.stam + 10 * dt);

    HC.World.collide(h.world, this, 5);
    h.pushFromMonster(this);
  };

  // auto attack target: only when the weapon actually reaches
  P.aimTargetPassive = function () {
    var tg = this.hunt.findTarget(this.x, this.y - 6, this.mv.range);
    this.target = tg;
    return tg;
  };

  // dmg already reduced? no: raw monster damage
  // raw monster damage; opts: {big, kb, fire, quill, src}
  P.takeHit = function (dmg, fromX, fromY, opts) {
    opts = opts || {};
    if (this.state === 'faint') return false;
    if (this.ifr > 0) {
      if (!this.perfectShown && this.state === 'dodge') { this.perfectShown = true; this.hunt.fx.text(this.x, this.y - 44, 'Evade!', '#9fe6ff'); setTimeout(function (p) { p.perfectShown = false; }.bind(null, this), 600); }
      return false;
    }
    var h = this.hunt, st = this.st;
    if (h.partner && h.partner.tryBlock(opts)) { this.ifr = 0.6; this.lastHitT = h.time; return true; }
    if (this.type === 'lance' && this.guardBlock(dmg, fromX, fromY, opts)) return true;
    // signature scaling is for the boss's regular hits; its one-shots (70+) are lethal already
    var mul = (1 - HC.Data.defReduction(st.def)) * st.dmgTaken * (h.sigMul && dmg < 70 ? h.sigMul(opts) : 1);
    if (opts.quill && st.has.quillguard) mul *= 0.4;
    if (opts.acid && st.has.antivenom) mul *= 0.35;
    else if (opts.acid && h.partner && h.partner.id === 'bubblefrog') mul *= 0.5; // Bubblefrog's slick skin
    if (opts.pack && st.has.packward) mul *= 0.5;
    var fireSafe = st.has.fireproof || (h.partner && h.partner.id === 'frostkit');
    if (opts.fire && st.has.fireproof) mul *= 0.45;
    if (opts.fire && h.partner && h.partner.id === 'frostkit') mul *= 0.85; // Frostkit's aura cools fire hits a little (stacks with Emberplate)
    if (opts.frost && h.partner && h.partner.id === 'hearthmoth') mul *= 0.7; // Hearthmoth's warm glow
    if (opts.frost && st.has.warm) mul *= 0.5; // Rimehide's lining (stacks with Hearthmoth)
    if (opts.tremor && st.has.footing) mul *= 0.3; // Duneshroud keeps its feet through the quake
    if (opts.shock && st.has.grounded) mul *= 0.65; // Stormward's grounding weave
    if (opts.shock && h.partner && h.partner.id === 'sparkwing') mul *= 0.8; // Sparkwing draws the charge (stacks)
    var d = Math.max(1, Math.round(dmg * mul));
    if (this.shield > 0) { var ab = Math.min(this.shield, d); this.shield -= ab; d -= ab; h.fx.ring(this.x, this.y - 14, 6, 18, '#9ff0c0', 0.3, 2); if (d <= 0) { this.ifr = 0.3; this.hitFlash = 1; HC.Audio.play('hit', 1.6); return true; } }
    this.hp -= d; this.dmgTaken += d; if (h.logHit) h.logHit(opts.atk, d);
    this.redT = 0.3; this.hitFlash = 1; this.lastHitT = h.time;
    this.healLeft = this.state === 'drink' ? 0 : this.healLeft;
    if (opts.fire && !fireSafe) this.burnT = Math.max(this.burnT, 3.5);
    this.chill(opts.frost ? 3 : 0);
    var a = M.ang(fromX, fromY, this.x, this.y);
    var kb = (opts.kb !== undefined ? opts.kb : 80) * (this.hunt.contract.mod === 'lowgrav' ? 1.5 : 1) * (opts.gust && st.has.anchor ? 0.3 : 1);
    this.vx = Math.cos(a) * kb * 2; this.vy = Math.sin(a) * kb * 2;
    this.cur = null; this.chargeT = 0; this.chargeLvl = 0;
    h.fx.num(this.x, this.y - 40, d, '#ff6b7a', d >= 40);
    h.fx.burst(this.x, this.y - 18, 10, { col: ['#ff5060', '#ffffff', '#ffd0d0'], speed: 80, life: 0.35, size: 1.6 });
    h.fx.screenFlash('#ff2030', d >= 40 ? 0.35 : 0.22);
    h.fx.shake(opts.big ? 5 : 3, 0.25);
    HC.haptic(d >= 40 || opts.big ? 'bigHurt' : 'hurt');
    h.fx.hitstop(d >= 40 ? 0.09 : 0.05);
    HC.Audio.play('hurt');
    if (this.hp <= 0) { this.hp = 0; h.playerFaint(); return true; }
    if (opts.big || d >= 36) { this.state = 'down'; this.t = 0; this.ifr = 1.0; }
    else { this.state = 'hurt'; this.t = 0; this.ifr = 0.35; }
    return true;
  };

  // Magnet Roar: Stormward's grounding wears it off twice as fast, Sparkwing takes most of the charge
  P.magnetize = function (t) {
    var h = this.hunt, pt = h.partner;
    if (pt && pt.id === 'sparkwing') { t *= 0.4; h.fx.text(this.x, this.y - 54, 'Sparkwing draws the charge!', '#ffe860'); }
    this.magT = Math.max(this.magT || 0, t);
    if (h.pstats) h.pstats.mags = (h.pstats.mags || 0) + 1;
    h.fx.text(this.x, this.y - 44, 'Magnetized!', '#9fd8ff');
    h.fx.ring(this.x, this.y - 14, 4, 22, '#ffe860', 0.4, 2);
    HC.Audio.play('magnet'); HC.haptic('hurt');
  };

  // chill from frost (Rimehide's Warm Lining shrugs it off; Frostkit shortens it)
  P.chill = function (t) {
    if (!t || this.state === 'faint') return;
    if (this.st.has.warm || (this.hunt.partner && this.hunt.partner.id === 'hearthmoth')) { if (!this.warmShown || this.hunt.time - this.warmShown > 4) { this.warmShown = this.hunt.time; this.hunt.fx.text(this.x, this.y - 44, 'Warm!', '#ffd0a0'); } return; }
    if (this.hunt.partner && this.hunt.partner.id === 'frostkit') t *= 0.5;
    this.chillT = Math.max(this.chillT || 0, t);
  };

  // tremor stagger (countered by Tremor Footing)
  P.stagger = function (t) {
    if (this.st.has.footing) { this.hunt.fx.text(this.x, this.y - 44, 'Steady!', '#e8d4a0'); return; }
    if (this.ifr > 0 || this.state === 'faint' || this.state === 'down' || this.state === 'dodge') return;
    this.state = 'cower'; this.t = 0.75 - (t || 0.6); this.cur = null; this.chargeT = 0; this.chargeLvl = 0;
    this.hunt.fx.text(this.x, this.y - 44, 'Stagger!', '#ffd27a');
  };

  P.cower = function () {
    if (this.ifr > 0 || this.state === 'faint' || this.state === 'down') return;
    this.state = 'cower'; this.t = 0; this.cur = null; this.chargeT = 0; this.chargeLvl = 0;
  };

  // ---- rendering ---------------------------------------------------------
  // hero height in world units (sprites, anchors and pose offsets scale from it; hit tests don't)
  var HERO_H = 37, HK = HERO_H / 50;
  // weapon art: grip point (fraction of image), axis = direction grip->tip in
  // image space, len = world length along that axis. Auto-guessed from the
  // image shape, overridable per file in WCFG.
  var WLEN = { blades: 19 * 0.82, hammer: 30 * 0.82, bow: 30 * 0.82, lance: 36 * 0.82 };
  // per-file weapon fits: grip (fraction of image), axis = image angle from grip to tip
  var WCFG = {
    hammer: { gx: 0.86, gy: 0.88, axis: Math.atan2(-250, -100), len: 35 * 0.82 },
  };
  // The first blades PNG was a near-square collage of four swords and the first bow a leafy
  // branch: refuse art of the wrong shape (a blade should lie horizontally, a bow stand tall)
  // so replacements under the same names are picked up automatically.
  var WSHAPE = { blades: function (asp) { return asp > 1.4; }, bow: function (asp) { return asp < 0.75; } };
  HC.WCFG = WCFG;
  HC.weaponFit = function (type, a) { return wcfg(type, a); };
  function wcfg(type, a) {
    if (WCFG[type] && WCFG[type].src === a) return WCFG[type];
    if (WCFG[type] && !WCFG[type].auto) return WCFG[type];
    var asp = a.w / a.h, c;
    if (WSHAPE[type] && !WSHAPE[type](asp)) return (WCFG[type] = { skip: true, auto: true, src: a });
    if (asp < 0.7) c = { gx: 0.5, gy: type === 'bow' ? 0.5 : 0.86, axis: -Math.PI / 2 };
    else if (asp > 1.4) c = { gx: type === 'bow' ? 0.5 : 0.12, gy: 0.5, axis: 0 };
    else c = { gx: type === 'bow' ? 0.5 : 0.16, gy: type === 'bow' ? 0.5 : 0.84, axis: -Math.PI / 4 };
    c.len = WLEN[type]; c.auto = true; c.src = a;
    return (WCFG[type] = c);
  }
  HC.HERO = { h: HERO_H, hand: { x: 0.82, y: 0.6 }, back: { x: 0.4, y: 0.36 }, facesLeft: false };

  // which hero sprite to draw: the mail set's, but an art pack's hero is never mixed with the
  // anime one (a pack that only draws hero_leather uses it for every set)
  P.heroKey = function () {
    var A = HC.Assets, ms = 'hero_' + this.mailSet;
    if (A.pack && A.packOwns && A.packOwns('hero_leather') && !A.packOwns(ms)) return 'hero_leather';
    // in a hunt an animated hero beats a still: a set the pack drew only as a still uses the
    // leather strips until it gets its own (camp still shows the set's still)
    var ST = A.STRIPS || {};
    if (A.pack && ST.hero_leather && !ST[ms]) return 'hero_leather';
    return A.get(ms) ? ms : 'hero_leather';
  };
  P.draw = function (ctx, cx, cy, time, ghost) {
    if (this.useRig()) { this.drawRig(ctx, this.x - cx, this.y - cy, time, ghost, cx, cy); return; }
    var a = HC.Assets.get(this.heroKey());
    if (!a) {
      ctx.save(); ctx.translate(this.x - cx, this.y - cy); ctx.scale(2.3 * HK, 2.3 * HK);
      this.drawPixel(ctx, this.x, this.y, time, ghost);
      ctx.restore();
      return;
    }
    this.drawHero(ctx, a, this.x - cx, this.y - cy, time, ghost, cx, cy);
  };

  // pose-frame state from the hunter's own state (see js/anim.js)
  P.animState = function () {
    var st = this.state;
    if (st === 'down' || st === 'faint') return 'down';
    if (st === 'dodge') return 'dodge';
    if (st === 'hurt' || st === 'cower') return 'hurt';
    if ((st === 'attack' || st === 'heavy') && this.cur) return this.t < this.cur.hits[0].t - 0.02 ? 'windup' : 'strike';
    if (st === 'charge') return 'windup';
    return this.moving && (st === 'free' || st === 'drink') ? 'run' : 'idle';
  };
  P.updateAnim = function (time) {
    var key = this.heroKey(), self = this;
    if (!this.anim) this.anim = new HC.Anim.Player(key, function (fx) { if (fx === 'dust' && self.hunt && self.hunt.fx) self.hunt.fx.burst(self.x, self.y, 8, { col: [self.hunt.dustCol || '#d8c8a0'], type: 'smoke', size: 2.5, speed: 40, life: 0.45, ground: true }); });
    this.anim.setKey(key);
    this.anim.setVariant(this.type);
    var dt = this.animLast === undefined ? 0 : Math.max(0, Math.min(0.1, time - this.animLast));
    this.animLast = time;
    var s = this.animState();
    if (HC.Anim.hasDirs(key)) {
      // 8-direction art: running faces the way the stick points; swings face the swing (toward the
      // target); standing, rolling and being hit face the monster when there is one
      var ang = this.face;
      if (s === 'run' && this.moveAng !== undefined) ang = this.moveAng;
      else if (s !== 'windup' && s !== 'strike' && this.hunt && this.hunt.huntActive && this.hunt.findTarget) {
        var tg = this.hunt.findTarget(this.x, this.y - 6, 1e4);
        if (tg) ang = M.ang(this.x, this.y - 6, tg.x, tg.y);
      }
      this.dirI = HC.Anim.snapDir(ang, this.dirI);
      // left or right breaks ties (an anim drawn only as _e, seen from the front): it only
      // changes once the facing is clearly to one side, so it can't flicker straight up or down
      var cs = Math.cos(ang);
      if (!this.dirLr || Math.abs(cs) > 0.2) this.dirLr = cs >= 0 ? 1 : -1;
      this.anim.setDir(this.dirI, this.dirLr);
    }
    if (s === 'windup' && this.anim.want === 'strike') this.anim.want = null; // a new swing in a combo
    this.anim.set(s);
    this.anim.update(dt);
  };

  // local pose (facing right): body transform + weapon angle
  P.pose = function (time) {
    var st = this.state, o = { rot: 0, sx: 1, sy: 1, bob: 0, wa: 0, wa2: 0, hand: 0, lift: 0, behind: false, pivot: 0 };
    var br = Math.sin(time * 3.2);
    o.sy = 1 + br * 0.016; o.sx = 1 - br * 0.008;
    var fwdY = Math.sin(this.face);
    if (this.moving && (st === 'free' || st === 'drink' || st === 'charge')) {
      var ph = this.walkT * Math.PI / 2;
      // a drawn run cycle carries its own bounce: only a touch of the code bob on top
      o.bob = Math.abs(Math.sin(ph)) * 1.8 * HK * (this.anim && this.anim.strip && this.anim.strip.loop ? 0.3 : 1);
      o.rot = 0.07;
      o.sy *= 1 - Math.abs(Math.cos(ph)) * 0.03;
    }
    // weapon resting angles
    if (this.type === 'blades') { o.wa = 1.0; o.wa2 = 1.3; }
    else if (this.type === 'hammer') { o.wa = -2.35; o.behind = true; }
    else if (this.type === 'lance') { o.wa = -0.55; if (st === 'guard') { o.wa = -0.9; o.hand = -1; o.rot = -0.08; o.sy *= 0.97; } }
    else { o.wa = -Math.PI / 2 + 0.25; }
    if ((st === 'attack' || st === 'heavy') && this.cur) {
      var def = this.cur, first = def.hits[0].t, k = M.clamp(this.t / Math.max(0.05, first + 0.06), 0, 1), kk = M.clamp(this.t / def.dur, 0, 1);
      var sgn = def.swing || 1;
      o.rot = 0.14 * Math.sin(kk * Math.PI) * (this.type === 'hammer' ? 1.4 : 1);
      if (this.type === 'lance') {
        o.wa = -0.06; o.rot = def.dash ? 0.16 : 0.05;
        o.hand = def.dash ? 6 : -2 + 11 * Math.sin(Math.min(1, this.t / Math.max(0.06, first + 0.08)) * Math.PI * (this.t < first + 0.08 ? 0.5 : 1));
      } else if (this.type === 'bow') {
        var aim = Math.atan2(fwdY, Math.abs(Math.cos(this.face)));
        o.wa = -Math.PI / 2 + aim; o.hand = 3; o.rot = -0.06; o.bowAim = aim;
      } else if (def.spin || def.dash) {
        o.wa = this.t * 30; o.wa2 = -this.t * 26; o.rot = def.dash ? 0.3 : 0; o.hand = 3;
        if (def.spin) { o.sx = Math.cos(this.t * 26) ; if (Math.abs(o.sx) < 0.25) o.sx = 0.25 * (o.sx < 0 ? -1 : 1); }
      } else if (this.type === 'hammer') {
        o.wa = -2.6 + M.easeIn(k) * 3.6; o.behind = false;
        o.hand = 2 + 4 * M.easeIn(k);
        if (k < 1) { o.sy *= 1 + 0.05 * k; o.sx *= 1 - 0.03 * k; o.rot = -0.08 * (1 - k) + 0.2 * k; }
        else { var after = M.clamp((this.t - first - 0.06) / 0.18, 0, 1); o.sy *= 0.9 + 0.1 * after; o.sx *= 1.08 - 0.08 * after; o.rot = 0.22; }
      } else {
        o.wa = sgn > 0 ? -1.7 + M.easeOut(k) * 3.0 : 1.4 - M.easeOut(k) * 3.0;
        o.wa2 = 1.2 + Math.sin(kk * Math.PI) * 0.5; o.hand = 2 + 4 * Math.sin(k * Math.PI * 0.5);
      }
    } else if (st === 'charge') {
      o.sy *= 0.95; o.sx *= 1.04; o.rot = -0.05 + Math.sin(time * 40) * 0.01 * this.chargeLvl;
      if (this.type === 'hammer') { o.wa = -2.7 + Math.sin(time * 40) * 0.03 * this.chargeLvl; o.behind = false; }
      else if (this.type === 'blades') { o.wa = -2.2; o.wa2 = 2.4; }
      else if (this.type === 'lance') { o.wa = -0.2; o.hand = -3; }
      else { var aim2 = Math.atan2(fwdY, Math.abs(Math.cos(this.face))); o.wa = -Math.PI / 2 + aim2; o.hand = 3; o.bowAim = aim2; o.pull = Math.min(1, this.chargeT / 0.9); }
    } else if (st === 'hurt') { o.rot = -0.22; o.sx *= 1.03; }
    else if (st === 'cower') { o.sy *= 0.9; o.rot = Math.sin(time * 40) * 0.04; }
    else if (st === 'carve') { o.sy *= 0.9 + Math.abs(Math.sin(this.t * 12)) * 0.05; o.rot = 0.28; o.wa = 0.6 + Math.abs(Math.sin(this.t * 12)) * 0.8; }
    else if (st === 'drink') { o.rot = -0.1; }
    else if (st === 'dodge') {
      var kd = M.clamp(this.t / this.dodgeDur(), 0, 1);
      o.rot = kd * M.TAU; o.pivot = 0.42; o.sy *= 0.82 + 0.18 * Math.abs(Math.cos(kd * Math.PI)); o.lift = Math.sin(kd * Math.PI) * 3;
    } else if (st === 'down' || st === 'faint') { o.rot = -1.45; o.pivot = 0; o.lift = 0; }
    return o;
  };

  P.drawHero = function (ctx, a, x, y, time, ghost, cx, cy) {
    var st = this.state, H = HC.HERO, hh = HERO_H, anc = null, pop = null;
    if (HC.Anim && !ghost) this.updateAnim(time);
    var fr = this.anim && this.anim.frame();
    if (fr) {
      // pose frame: sized against the set's idle frame, anchors from HC.Anim.ANCHOR
      anc = this.anim.anchor();
      var u = HC.Anim.unit(this.anim.key, HERO_H);
      if (u) { a = fr; hh = fr.oh * u * (anc.scale || 1); H = { hand: anc.hand || H.hand, back: anc.back || H.back, facesLeft: H.facesLeft }; pop = this.anim.popScale(); }
      else anc = null;
    } else if (HC.Anim && this.anim) {
      // base still: per-set hand / back points from the same ANCHOR table
      var sa = HC.Anim.anchor(this.anim.key, null);
      H = { hand: sa.hand || H.hand, back: sa.back || H.back, facesLeft: H.facesLeft };
    }
    var lr = Math.cos(this.face) >= 0 ? 1 : -1;
    if (st === 'dodge') lr = Math.cos(this.dodgeAng) >= 0 ? 1 : -1;
    var o = this.pose(time);
    if (anc) { o.rot *= anc.rot === undefined ? 1 : anc.rot; o.sx *= pop.sx; o.sy *= pop.sy; if (st === 'dodge') o.sy = Math.max(o.sy, 0.95); }
    var flip = (lr < 0) !== !!(a.facesLeft || H.facesLeft);
    // 8-direction art: the strip says whether it is a mirror; the side it faces sets lr, and a
    // front or back view keeps little of the sideways lean
    var dsp = fr && this.anim.strip;
    if (dsp && dsp.flip !== undefined) {
      flip = dsp.flip;
      var side = HC.Anim.dirSide(dsp.shown);
      if (side) lr = side; else { o.rot *= 0.35; }
    }
    this.drawRot = o.rot * lr; this.drawFlip = flip;
    if (!ghost) {
      HC.softShadow(ctx, x, y, (11 - o.lift * 0.6) * HK, 3.6 * HK, 0.42);
      // afterimages
      for (var i = 0; i < this.ghosts.length; i++) {
        var gh = this.ghosts[i], ka = 1 - gh.t / 0.24;
        HC.drawActor(ctx, a, gh.x - cx, gh.y - cy, { h: hh, ay: anc ? anc.foot : 1, flip: gh.flip, rot: gh.rot * (anc ? anc.rot : 1), pivot: 0.42, alpha: 0.32 * ka, flash: 0.7, flashCol: this.dyeCol });
      }
    }
    var fx = { flash: 0, red: 0, alpha: 1 };
    if (this.ifr > 0 && st !== 'dodge' && st !== 'down' && Math.floor(time * 20) % 2 === 0) fx.alpha = 0.55;
    if (this.redT > 0) fx.red = this.redT / 0.3 * 0.5;
    if (this.hitFlash > 0) fx.flash = this.hitFlash;
    if (st === 'charge' && this.chargeLvl > 0) fx.flash = Math.max(fx.flash, (0.18 + 0.18 * Math.sin(time * 30)) * (this.chargeLvl >= this.mv.charge.max ? 1.6 : 1));
    if (this.flash > 0) fx.flash = Math.max(fx.flash, this.flash * 0.6);
    if (ghost) { fx.alpha *= ghost; fx.flash = Math.max(fx.flash, 0.35); }
    var by = y - o.bob - o.lift * HK;
    var showW = st !== 'faint' && st !== 'down' && st !== 'dodge' && !ghost;
    // a pack strip that already shows the weapon (pack.json weaponInStrip) hides the overlay
    if (showW && fr && HC.Assets.weaponInFrame && HC.Assets.weaponInFrame(this.anim.strip ? this.anim.strip.anim : this.anim.curName, this.anim.strip && this.anim.strip.variant)) showW = false;
    // hand positions in world units relative to feet (facing right)
    var aw = hh * a.aspect, foot = anc ? anc.foot : 1;
    if (anc && (anc.dx || anc.dy)) { x += (anc.dx || 0) * lr; by += anc.dy || 0; }
    var hx = (H.hand.x - 0.5) * aw + o.hand * HK, hy = -(foot - H.hand.y) * hh;
    var bx2 = (H.back.x - 0.5) * aw, by2 = -(foot - H.back.y) * hh;
    var self = this;
    var keepShield = !showW && this.type === 'lance' && !ghost && st !== 'down' && st !== 'faint' && this.shieldUp();
    function weapon(front) {
      // the art draws the weapon in hand: only a raised lance shield is still drawn (it is the parry cue)
      if (!showW) { if (front && keepShield) { ctx.save(); ctx.translate(x, by); ctx.scale(lr, 1); ctx.rotate(o.rot); self.drawShield(ctx, hx + 2 * HK, hy + 1, true); ctx.restore(); } return; }
      var w = HC.Assets.get('weapon_' + self.type);
      ctx.save();
      ctx.translate(x, by);
      ctx.scale(lr, 1);
      ctx.rotate(o.rot);
      if (front) { self.drawWeaponArt(ctx, w, hx, hy, o.wa, o, time); if (self.type === 'lance' && self.shieldUp()) self.drawShield(ctx, hx + 2 * HK, hy + 1, true); }
      else if (self.type === 'blades') self.drawWeaponArt(ctx, w, bx2, by2 + 2, o.wa2, o, time, true);
      else if (self.type === 'lance' && !self.shieldUp()) self.drawShield(ctx, bx2 - 1, by2 + 5, false);
      ctx.restore();
    }
    var frontBehind = o.behind || Math.sin(this.face) < -0.45;
    if (!frontBehind) weapon(false); else { weapon(false); weapon(true); }
    HC.drawActor(ctx, a, x, by, { h: hh, ay: foot, flip: flip, sx: o.sx, sy: o.sy, rot: o.rot * lr, pivot: o.pivot, alpha: fx.alpha, flash: fx.flash, red: fx.red });
    if (!frontBehind) weapon(true);
    // guard cue: an arc on the shielded side (gold during the Perfect Guard window)
    if (this.type === 'lance' && this.shieldUp() && !ghost) {
      var pg = this.state === 'guard' && this.parryT < 0.15;
      ctx.globalAlpha = pg ? 0.9 : 0.45; ctx.strokeStyle = pg ? '#ffe27a' : '#bfe0ff'; ctx.lineWidth = pg ? 2 : 1.2;
      ctx.beginPath(); ctx.arc(x, by - HERO_H * 0.42, HERO_H * 0.62, this.face - 0.85, this.face + 0.85); ctx.stroke(); ctx.globalAlpha = 1;
    }
    // status overlays
    if (this.shield > 0 && !ghost) {
      ctx.globalAlpha = 0.25 + 0.1 * Math.sin(time * 6);
      ctx.fillStyle = '#9ff0c0'; ctx.beginPath(); ctx.ellipse(x, by - HERO_H * 0.48, HERO_H * 0.34, HERO_H * 0.56, 0, 0, M.TAU); ctx.fill();
      ctx.globalAlpha = 0.8; ctx.strokeStyle = '#d8ffe8'; ctx.lineWidth = 0.7; ctx.stroke(); ctx.globalAlpha = 1;
    }
    if (st === 'drink') HC.drawSprite(ctx, HC.Art.icon('potion', null), x + lr * 6, by - HERO_H * 0.72 - Math.sin(this.t * 10) * 1.5, -0.4 * lr);
    if ((st === 'down' && this.t < 0.9) || st === 'cower') this.drawStars(ctx, x, by - (st === 'down' ? 16 : HERO_H + 4), time);
  };

  P.shieldUp = function () { return this.state === 'guard' || (this.state === 'heavy' && this.cur && this.cur.guardFront); };
  // kite shield, drawn in the weapon's local frame (facing right)
  P.drawShield = function (ctx, x, y, up) {
    var s = HK * (up ? 1.15 : 0.9), face = (this.st.elem && HC.Data.elements[this.st.elem] && HC.Data.elements[this.st.elem].col) || this.dyeCol || '#5a78b8';
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    if (!up) ctx.rotate(0.35);
    ctx.beginPath(); ctx.moveTo(-7, -9); ctx.quadraticCurveTo(0, -12, 7, -9); ctx.lineTo(6.5, 1); ctx.quadraticCurveTo(4, 8, 0, 12); ctx.quadraticCurveTo(-4, 8, -6.5, 1); ctx.closePath();
    ctx.fillStyle = '#c8d2e4'; ctx.fill(); ctx.lineWidth = 1.2; ctx.strokeStyle = '#2a3450'; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-5, -7.4); ctx.quadraticCurveTo(0, -9.6, 5, -7.4); ctx.lineTo(4.6, 0.8); ctx.quadraticCurveTo(2.8, 6, 0, 9); ctx.quadraticCurveTo(-2.8, 6, -4.6, 0.8); ctx.closePath();
    ctx.fillStyle = HC.colorMix(face, '#000000', 0.15); ctx.fill();
    ctx.fillStyle = HC.colorMix(face, '#ffffff', 0.35); ctx.fillRect(-0.8, -7, 1.6, 14); ctx.fillRect(-4, -2.6, 8, 1.6);
    if (this.hitFlash > 0) { ctx.globalAlpha = this.hitFlash; ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(0, 0, 9, 0, M.TAU); ctx.fill(); }
    ctx.restore();
  };

  // ---- paper-doll rig (js/rig.js): used once the rig parts are in (or with ?rig) -----
  var D2R = Math.PI / 180;
  // the bone rig draws the hero unless an art pack brings its own hero (sprite or strips)
  P.useRig = function () {
    var A = HC.Assets;
    if (A.pack && A.packOwns && (A.packOwns('hero_leather') || A.packOwns('hero_' + this.mailSet))) return false;
    return !!(HC.Rig && HC.Rig.active());
  };
  // which rig clip, and how far through it, for the hunter's state
  P.rigClip = function (time) {
    var st = this.state, ty = this.type === 'lance' ? 'blades' : this.type, c = this.cur, C = HC.Rig.CLIPS; // lance borrows the blade clips until it has its own
    if (st === 'faint') return ['down', 1];
    if (st === 'down') return this.t < 0.6 ? ['down', this.t / 0.6] : ['getup', (this.t - 0.6) / 0.35];
    if (st === 'dodge') return ['dodge', this.t / this.dodgeDur()];
    if (st === 'hurt') return ['hurt', this.t / 0.32];
    if (st === 'cower') return ['cower', time / C.cower.d];
    if (st === 'carve') return ['carve', time / C.carve.d];
    if (st === 'drink') return ['potion', this.t / 0.8];
    if (st === 'charge') return ['charge_' + ty, time / C['charge_' + ty].d];
    if ((st === 'attack' || st === 'heavy') && c) {
      if (c.spin) return ['spin_blades', time / C.spin_blades.d];
      if (c.dash) return ['dash_blades', time / C.dash_blades.d];
      var h0 = c.hits[0].t, suf = '';
      if (ty === 'blades' && (c.swing || 1) < 0) suf = '_b';
      if (ty === 'hammer' && c.name === 'Upswing') suf = '_up';
      if (this.t < h0) return ['windup_' + ty + suf, this.t / Math.max(0.04, h0)];
      return ['strike_' + ty + suf, (this.t - h0) / Math.max(0.05, c.dur - h0)];
    }
    return this.moving && st === 'free' ? ['run', this.walkT / 4] : ['idle', time / C.idle.d];
  };
  P.rigSets = function () {
    var s = this.sets || {};
    return { helm: s.helm || null, mail: s.mail || null, gloves: s.gloves || null, legs: s.legs || null };
  };
  P.drawRig = function (ctx, x, y, time, ghost, cx, cy) {
    var Rg = HC.Rig, st = this.state, self = this;
    if (!this.rigAnim) this.rigAnim = new Rg.Animator(function (ev) {
      var h = self.hunt; if (!h || !h.fx) return;
      h.fx.burst(self.x, self.y, ev === 'thud' ? 6 : 10, { col: [h.dustCol || '#d8c8a0'], type: 'smoke', size: 2.5, speed: ev === 'thud' ? 55 : 40, life: 0.45, ground: true });
    });
    if (!this.rigCache) this.rigCache = {};
    var cl = this.rigClip(time), pose;
    if (ghost && this.rigPose) pose = this.rigPose;
    else {
      var dt = this.rigLast === undefined ? 0 : Math.max(0, Math.min(0.1, time - this.rigLast));
      this.rigLast = time;
      pose = Object.assign({}, this.rigAnim.pose(cl[0], cl[1], dt, this.type));
      // procedural layer: charge tremble, bow aim up / down, whirl-dance flip
      if (st === 'charge') { var tr = Math.sin(time * 40) * (0.6 + this.chargeLvl * 0.9); pose.torso = (pose.torso || 0) + tr; pose.uaN = (pose.uaN || 0) + tr * 0.6; }
      if (this.type === 'bow' && (st === 'charge' || ((st === 'attack' || st === 'heavy') && this.cur && this.cur.bow))) {
        pose.aim = Math.atan2(Math.sin(this.face), Math.abs(Math.cos(this.face))) / D2R;
        if (st === 'charge') pose.pull = Math.min(1, this.chargeT / 0.9);
      }
      this.rigPose = pose;
    }
    var lr = Math.cos(this.face) >= 0 ? 1 : -1;
    if (st === 'dodge') lr = Math.cos(this.dodgeAng) >= 0 ? 1 : -1;
    var sx = 1, sy = 1;
    if (pose.sq) { sy = 1 - pose.sq; sx = 1 + pose.sq * 0.6; }
    if ((st === 'attack' || st === 'heavy') && this.cur && this.cur.spin) { var cs = Math.cos(this.t * 26); sx *= Math.abs(cs) < 0.25 ? 0.25 * (cs < 0 ? -1 : 1) : cs; }
    this.drawFlip = lr < 0; this.drawRot = 0;
    var fx = { flash: 0, red: 0, alpha: 1 };
    if (this.ifr > 0 && st !== 'dodge' && st !== 'down' && Math.floor(time * 20) % 2 === 0) fx.alpha = 0.55;
    if (this.redT > 0) fx.red = this.redT / 0.3 * 0.5;
    if (this.hitFlash > 0) fx.flash = this.hitFlash;
    if (st === 'charge' && this.chargeLvl > 0) fx.flash = Math.max(fx.flash, (0.18 + 0.18 * Math.sin(time * 30)) * (this.chargeLvl >= this.mv.charge.max ? 1.6 : 1));
    if (this.flash > 0) fx.flash = Math.max(fx.flash, this.flash * 0.6);
    if (ghost) { fx.alpha *= ghost; fx.flash = Math.max(fx.flash, 0.35); }
    var C = this.rigCache;
    if (!ghost) {
      HC.softShadow(ctx, x, y, 11 * HK * (pose.rot ? 1.15 : 1), 3.6 * HK, 0.42);
      // afterimages: last frame's baked body
      if (C.c && C.pw) for (var i = 0; i < this.ghosts.length; i++) {
        var gh = this.ghosts[i], ka = 1 - gh.t / 0.24;
        ctx.save(); ctx.translate(gh.x - cx, gh.y - cy); ctx.scale(gh.flip ? -1 : 1, 1);
        ctx.globalAlpha *= 0.3 * ka; ctx.globalCompositeOperation = 'lighter';
        ctx.drawImage(C.c, 0, 0, C.pw, C.ph, C.x0, C.y0, C.w, C.h);
        ctx.restore();
      }
    }
    var hold = Rg.HOLD[this.type] || {}, wimg = HC.Assets.get('weapon_' + this.type);
    var out = !ghost && st !== 'faint' && st !== 'down';
    var wo = { bowAim: pose.aim !== undefined ? pose.aim * D2R : undefined, pull: pose.pull || 0 };
    var r = Rg.render(ctx, {
      sets: this.rigSets(), pose: pose, x: x, y: y, h: HERO_H, lr: lr, sx: sx, sy: sy,
      alpha: fx.alpha, flash: fx.flash, red: fx.red, cache: ghost ? (C.g || (C.g = {})) : C,
      showW: out && st !== 'drink', showW2: out && this.type === 'blades',
      behind: (hold.behind && Rg.HOLD_CLIPS[cl[0]]) || Math.sin(this.face) < -0.45,
      weapon: function (c2, hx, hy, ang, second) { self.drawWeaponArt(c2, wimg, hx, hy, ang, wo, time, second); },
      bones: !!HC.DEBUG.bones
    });
    // weapon smear: the blade's path over the last few frames
    if (!ghost) {
      var swing = /^(strike_|spin_|dash_)/.test(cl[0]) && this.type !== 'bow';
      var tr2 = this.trail || (this.trail = []);
      for (var q = tr2.length - 1; q >= 0; q--) if (time - tr2[q].t > 0.09 || time < tr2[q].t) tr2.splice(q, 1);
      if (swing && r.hand) {
        var L = (WCFG[this.type] && WCFG[this.type].len) || WLEN[this.type];
        var hx2 = r.hand[0], hy2 = r.hand[1], tx = hx2 + Math.cos(r.wa) * L, ty = hy2 + Math.sin(r.wa) * L;
        var mx = hx2 + (tx - hx2) * 0.35, my = hy2 + (ty - hy2) * 0.35;
        tr2.push({ t: time, a: [x + cx + lr * sx * mx, y + cy + sy * my], b: [x + cx + lr * sx * tx, y + cy + sy * ty] });
        if (tr2.length > 1) {
          ctx.save();
          for (var j = 1; j < tr2.length; j++) {
            var e0 = tr2[j - 1], e1 = tr2[j], age = (time - e0.t) / 0.09;
            ctx.globalAlpha = 0.42 * (1 - age);
            ctx.fillStyle = this.st.elem ? HC.colorMix((HC.Data.elements[this.st.elem] || {}).col || '#ffffff', '#ffffff', 0.5) : '#ffffff';
            ctx.beginPath(); ctx.moveTo(e0.a[0] - cx, e0.a[1] - cy); ctx.lineTo(e0.b[0] - cx, e0.b[1] - cy); ctx.lineTo(e1.b[0] - cx, e1.b[1] - cy); ctx.lineTo(e1.a[0] - cx, e1.a[1] - cy); ctx.closePath(); ctx.fill();
          }
          ctx.restore();
        }
      } else tr2.length = 0;
    }
    // status overlays
    if (this.shield > 0 && !ghost) {
      ctx.globalAlpha = 0.25 + 0.1 * Math.sin(time * 6);
      ctx.fillStyle = '#9ff0c0'; ctx.beginPath(); ctx.ellipse(x, y - HERO_H * 0.48, HERO_H * 0.34, HERO_H * 0.56, 0, 0, M.TAU); ctx.fill();
      ctx.globalAlpha = 0.8; ctx.strokeStyle = '#d8ffe8'; ctx.lineWidth = 0.7; ctx.stroke(); ctx.globalAlpha = 1;
    }
    if (st === 'drink' && r.hand && !ghost) HC.drawSprite(ctx, HC.Art.icon('potion', null), x + lr * sx * r.hand[0], y + sy * r.hand[1] - 2, -0.4 * lr);
    if ((st === 'down' && this.t < 0.9) || st === 'cower') this.drawStars(ctx, x, y - (st === 'down' ? 12 : HERO_H + 2), time);
  };

  P.drawWeaponArt = function (ctx, w, hx, hy, ang, o, time, second) {
    if (w && wcfg(this.type, w).skip) w = null;
    if (!w) {
      // v1 pixel weapon, scaled up
      var s = this.weapon, wk = (this.type === 'lance' ? 1.35 : 2.1) * HK;
      HC.drawSprite(ctx, s, hx, hy, ang, false, wk, wk);
      return;
    }
    var c = wcfg(this.type, w);
    var axisLen = Math.abs(Math.cos(c.axis)) * w.w + Math.abs(Math.sin(c.axis)) * w.h;
    if (Math.abs(Math.cos(c.axis)) > 0.3 && Math.abs(Math.sin(c.axis)) > 0.3) axisLen = Math.sqrt(w.w * w.w + w.h * w.h);
    var sc = c.len * (second ? 0.92 : 1) / axisLen;
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(ang - c.axis);
    if (second) ctx.scale(1, -1); // the off-hand twin blade is the mirror image
    if (w.pix) ctx.imageSmoothingEnabled = false;
    ctx.drawImage(w.c, -c.gx * w.w * sc, -c.gy * w.h * sc, w.w * sc, w.h * sc);
    if (this.hitFlash > 0 && HC.Assets.silOf(w, 'white')) { ctx.globalAlpha = this.hitFlash; ctx.drawImage(w.white, -c.gx * w.w * sc, -c.gy * w.h * sc, w.w * sc, w.h * sc); }
    ctx.restore();
    if (this.type === 'bow' && o.bowAim !== undefined) {
      // bowstring + nocked arrow while aiming
      var pull = (o.pull || 0) * 6, ax = Math.cos(o.bowAim), ay = Math.sin(o.bowAim);
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 0.5;
      var tx = -ay * c.len * 0.45, ty = ax * c.len * 0.45;
      ctx.beginPath(); ctx.moveTo(hx + tx, hy + ty); ctx.lineTo(hx - ax * (1.5 + pull), hy - ay * (1.5 + pull)); ctx.lineTo(hx - tx, hy - ty); ctx.stroke();
      if (this.state === 'charge') HC.drawSprite(ctx, HC.Art.arrow, hx + ax * (4 - pull), hy + ay * (4 - pull), o.bowAim, false, 1.6, 1.6);
    }
  };

  P.drawPixel = function (ctx, cx, cy, time, ghost) {
    var x = Math.round(this.x - cx), y = Math.round(this.y - cy);
    var st = this.state;
    // shadow
    if (!ghost) {
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath(); ctx.ellipse(x, y, 6, 2.5, 0, 0, M.TAU); ctx.fill();
    }

    var frame = 0;
    if (this.moving && (st === 'free' || st === 'drink' || st === 'charge' || st === 'attack')) {
      var c = Math.floor(this.walkT) % 4;
      frame = c === 1 ? 1 : c === 3 ? 2 : 0;
    }
    var dir = this.dir, flip = this.flip;
    var spr = HC.Art.hunter(this.sets, dir, frame);
    var fx = { flash: 0, red: 0, alpha: 1 };
    if (this.ifr > 0 && st !== 'dodge' && Math.floor(time * 20) % 2 === 0) fx.alpha = 0.5;
    if (this.redT > 0) fx.red = this.redT / 0.3 * 0.8;
    if (st === 'charge') fx.flash = this.chargeLvl > 0 ? (0.25 + 0.25 * Math.sin(time * 30)) * (this.chargeLvl >= this.mv.charge.max ? 1.6 : 1) : 0;
    if (this.flash > 0) fx.flash = Math.max(fx.flash, this.flash * 0.7);
    if (ghost) { fx.alpha *= ghost; fx.flash = Math.max(fx.flash, 0.35); }

    var behind = dir === 'up' ? false : true; // weapon behind body when facing down/side
    var showWeapon = st !== 'faint' && !ghost;
    var bob = (st === 'free' && !this.moving) ? (Math.sin(time * 3) > 0.6 ? 1 : 0) : 0;

    if (st === 'dodge') {
      var k = M.clamp(this.t / this.dodgeDur(), 0, 1);
      var rot = k * M.TAU * (Math.cos(this.dodgeAng) < 0 ? -1 : 1);
      HC.drawSprite(ctx, spr, x, y - 9, rot, flip, 1, 0.85, fx);
      // speed lines
      return;
    }
    if (st === 'down' || st === 'faint') {
      HC.drawSprite(ctx, spr, x, y - 4, (flip ? -1 : 1) * Math.PI / 2, flip, 1, 1, fx);
      if (st === 'down' && this.t < 0.9) this.drawStars(ctx, x, y - 14, time);
      return;
    }
    if (showWeapon && behind) this.drawWeapon(ctx, x, y, time);
    var sy = st === 'carve' ? 0.8 + Math.abs(Math.sin(this.t * 12)) * 0.1 : st === 'charge' ? 0.94 : 1;
    if (st === 'cower') sy = 0.85;
    HC.drawSprite(ctx, spr, x, y + bob * 0 - (sy < 1 ? 0 : 0), 0, flip, 1, sy, fx);
    if (showWeapon && !behind) this.drawWeapon(ctx, x, y, time);
    if (st === 'drink') {
      var pot = HC.Art.icon('potion', null);
      HC.drawSprite(ctx, pot, x + 4, y - 24 - Math.sin(this.t * 10) * 1.5);
    }
    if (st === 'cower') this.drawStars(ctx, x, y - 22, time);
  };

  P.drawStars = function (ctx, x, y, time) {
    for (var i = 0; i < 3; i++) {
      var a = time * 6 + i * 2.1;
      HC.Font.draw(ctx, '~', x + Math.cos(a) * 9, y + Math.sin(a) * 3, { color: '#ffe060', outline: '#402000', align: 'center', scale: 0.8 });
    }
  };

  P.drawWeapon = function (ctx, x, y, time) {
    var w = this.weapon, st = this.state, f = this.face;
    var hx = x, hy = y - 9;
    if (this.type === 'bow') {
      if (st === 'attack' || st === 'heavy' || st === 'charge') {
        var bx = hx + Math.cos(f) * 7, by = hy + Math.sin(f) * 5;
        HC.drawSprite(ctx, w, bx, by, f, false, 1, 1);
        if (st === 'charge') {
          var pull = Math.min(1, this.chargeT / 0.9) * 4;
          var ax = bx - Math.cos(f) * pull, ay = by - Math.sin(f) * pull;
          HC.drawSprite(ctx, HC.Art.arrow, ax + Math.cos(f) * 3, ay + Math.sin(f) * 3, f, false);
        }
      } else {
        HC.drawSprite(ctx, w, hx + (this.flip ? 4 : -4), hy + 1, 0.5 * (this.flip ? -1 : 1), false, 1, 1);
      }
      return;
    }
    var swingA = 0;
    if ((st === 'attack' || st === 'heavy') && this.cur) {
      var def = this.cur, firstHit = def.hits[0].t;
      var k = M.clamp(this.t / Math.max(0.05, firstHit + 0.06), 0, 1);
      var sgn = def.swing || 1;
      if (def.spin || def.dash) swingA = this.t * 30;
      else if (this.type === 'hammer') swingA = sgn * (-2.0 + M.easeIn(k) * 3.2);
      else swingA = sgn * (-1.5 + M.easeOut(k) * 3.0);
      if (this.type === 'blades') {
        HC.drawSprite(ctx, w, hx + Math.cos(f) * 3, hy + Math.sin(f) * 3, f + swingA, false);
        HC.drawSprite(ctx, w, hx - Math.cos(f) * 2, hy + 2, f - swingA * 0.6 + 0.4, false);
      } else {
        HC.drawSprite(ctx, w, hx, hy, f + swingA, false);
      }
    } else if (st === 'charge' && this.type === 'hammer') {
      HC.drawSprite(ctx, w, hx - Math.cos(f) * 2, hy - 2, f + Math.PI + (this.flip ? 0.9 : -0.9) + Math.sin(time * 40) * 0.05 * this.chargeLvl, false);
    } else if (st === 'charge') {
      HC.drawSprite(ctx, w, hx + Math.cos(f) * 4, hy + Math.sin(f) * 4, f + Math.PI * 0.85, false);
      HC.drawSprite(ctx, w, hx - Math.cos(f) * 1, hy + 2, f - Math.PI * 0.85, false);
    } else {
      // carried on the back
      var back = this.type === 'hammer' ? -2.3 : -2.0;
      if (this.flip) back = -Math.PI - back;
      HC.drawSprite(ctx, w, hx + (this.flip ? 3 : -3), hy - 2, back, false, this.type === 'hammer' ? 0.85 : 0.9, this.type === 'hammer' ? 0.85 : 0.9);
      if (this.type === 'blades') HC.drawSprite(ctx, w, hx + (this.flip ? -3 : 3), hy - 1, -Math.PI - back, false, 0.9, 0.9);
    }
  };
})();
