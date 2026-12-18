'use strict';
// ---------------------------------------------------------------------------
// hunt.js - the hunt scene: one-thumb gestures, combat resolution, hazards,
// small monsters, camera, HUD, banners, carving, faint/fail flow
// ---------------------------------------------------------------------------
(function () {
  var F = function () { return HC.Font; };
  var Audio = function () { return HC.Audio; };

  // Gesture thresholds in CSS pixels
  var G_DEAD = 9, G_STICK = 44, G_TAP_T = 230, G_TAP_D = 12, G_HOLD_T = 290, G_FLICK_D = 26, G_FLICK_T = 260;

  function Hunt(game, contract) {
    this.game = game;
    this.contract = contract;
    var spec = HC.Species[contract.monster];
    this.spec = spec;
    this.save = game.save;
    this.stats = HC.Data.stats(game.save, game.partnerOverride);
    var eq = game.save.equip, A = HC.Data.armor, S = HC.Data.sets;
    this.sets = { helm: S[A[eq.helm].set].pal, mail: S[A[eq.mail].set].pal, gloves: S[A[eq.gloves].set].pal, legs: S[A[eq.legs].set].pal };
    this.world = HC.World.build(spec.biome, 1234 + contract.stars * 31 + (contract.tempered ? 7 : 0));
    this.dustCol = { desert: '#d8b878', volcano: '#5a4a50', snow: '#f0f6ff', swamp: '#5a6a48', storm: '#b8c0cc' }[spec.biome] || '#8a7a5a';
    this.fx = new HC.FX();
    this.player = new HC.Player(this, this.stats, this.sets);
    this.player.x = this.world.spawn.x; this.player.y = this.world.spawn.y;
    this.monster = new HC.Monster(this, spec, contract);
    if (HC.Progress) HC.Progress.huntStart(this);
    this.monster.x = this.world.w / 2; this.monster.y = this.world.h * 0.36;
    if (spec.placed) spec.placed(this.monster);
    this.hazards = []; this.arrows = []; this.smalls = []; this.bolts = [];
    this.partner = this.stats.partner ? new HC.Partner(this, this.stats.partner) : null;
    this.zoom = 1.5;
    this.setupArena();
    this.time = 0; this.huntTime = 0;
    this.state = 'intro'; this.stateT = 0;
    this.huntActive = false;
    this.cam = { x: this.monster.x - game.W / 2 / this.zoom, y: this.monster.y - game.H / 2 / this.zoom };
    this.banners = []; this.toasts = [];
    this.rewards = {}; this.rewardLog = [];
    this.gest = null; this.keysDodge = false;
    this.paused = false;
    this.timeScale = 1;
    this.dmgDealt = 0;
    // the training contract walks through each control in turn (see TUT below)
    this.tut = contract.tutorial ? { step: 0, t: 0, hits: 0, tries: 0, forceT: 1.2 } : null;
    this.carvesLeft = 3 + (contract.tempered ? 1 : 0);
    this.ambient = [];
    if (spec.small) for (var i = 0; i < 4; i++) this.spawnSmall();
    Audio().playMusic('battle');
    // keep the music low under the boss intro (and its roar), then bring it back
    Audio().duckMusic(0.25, 2.6);
  }
  HC.Hunt = Hunt;
  // each weapon type has its own hit voice (js/audio.js)
  var HIT_SFX = { blades: 'hitSlice', hammer: 'hitBlunt', bow: 'hitArrow', lance: 'hitPierce' };
  var P = Hunt.prototype;

  // tempered contracts change the arena
  P.setupArena = function () {
    var mod = this.contract.mod, w = this.world, R = HC.rng(77 + this.contract.stars), self = this;
    function spot(minD) {
      for (var k = 0; k < 40; k++) {
        var x = R.range(w.bounds.x0 + 40, w.bounds.x1 - 40), y = R.range(w.bounds.y0 + 50, w.bounds.y1 - 80);
        if (M.dist(x, y, w.spawn.x, w.spawn.y) > 90 && M.dist(x, y, w.w / 2, w.h * 0.36) > (minD || 60)) return { x: x, y: y };
      }
      return { x: w.w / 2, y: w.h / 2 };
    }
    if (mod === 'bramble') for (var i = 0; i < 6; i++) { var a = spot(); self.addHazard({ kind: 'thorn', x: a.x, y: a.y, r: R.range(16, 24), life: 1e9, dps: 5, perm: true }); }
    if (mod === 'meteor') for (var j = 0; j < 3; j++) { var b = spot(80); self.addHazard({ kind: 'vent', x: b.x, y: b.y, r: 22, life: 1e9, period: 6 + j * 1.3, perm: true }); }
    if (mod === 'quicksand') for (var k2 = 0; k2 < 2; k2++) { var c = spot(90); self.addHazard({ kind: 'sand', x: c.x, y: c.y, r: 40, life: 1e9, pull: 22, dps: 6, perm: true }); }
    this.meteorT = 10;
    this.windT = 7; this.wind = null; this.windPush = 0; this.skyFlash = 0; this.skyT = 3; this.boltFlash = 0; this.sfxQ = [];
    this.hitLog = {}; this.faintBy = {}; this.lastCause = null; // what hurt the hunter (the loss screen names it)
  };

  // hostile pack adds (Rimetusk's Frostlings): chase and nip; Shellguard taunts them onto its shell
  P.spawnAdd = function (type, x, y) {
    var b = this.world.bounds;
    var s = { type: type, hostile: true, x: M.clamp(x, b.x0 + 12, b.x1 - 12), y: M.clamp(y, b.y0 + 12, b.y1 - 12), hp: 80, t: Math.random(), dir: 0, flee: 0, flash: 0, dead: false, face: 1, cd: 1.2, spawnT: 0 };
    this.smalls.push(s);
    this.fx.burst(s.x, s.y - 4, 12, { col: ['#ffffff', '#a8dcff'], type: 'smoke', size: 3, speed: 60, life: 0.5, ground: true });
    return s;
  };

  P.spawnSmall = function () {
    var w = this.world, R = HC.R;
    var s = { type: this.spec.small, x: R.range(w.bounds.x0 + 30, w.bounds.x1 - 30), y: R.range(w.bounds.y0 + 40, w.bounds.y1 - 60), hp: 26, t: R(), dir: R() * M.TAU, flee: 0, flash: 0, dead: false, face: 1, cd: 2 };
    this.smalls.push(s);
  };

  // ------------------------------------------------------------ messages
  P.banner = function (text, col) { this.banners.push({ text: text, col: col || '#ffffff', t: 0, life: 1.8 }); if (this.banners.length > 2) this.banners.shift(); };
  P.toast = function (text, col) {
    for (var i = 0; i < this.toasts.length; i++) if (this.toasts[i].text === text) { this.toasts[i].t = 0; return; }
    this.toasts.push({ text: text, col: col || '#ffffff', t: 0, life: 2.4 }); if (this.toasts.length > 3) this.toasts.shift();
  };
  P.addReward = function (id, n, src, pos) {
    this.rewards[id] = (this.rewards[id] || 0) + n;
    this.rewardLog.push({ id: id, n: n, src: src });
    var mat = HC.Data.mats[id];
    this.toast('Got ' + mat.name + ' x' + n, HC.UI.rareCol[mat.rare]);
    Audio().play('item');
    if (pos) this.fx.add({ x: pos.x, y: pos.y, vz: 60, grav: 0, life: 0.8, col: mat.col, size: 3, drag: 0 });
  };
  // a hazard remembers the attack that made it, so its damage is booked to that attack
  P.addHazard = function (h) { h.t = 0; if (!h.src && this.monster && this.monster.atk) h.src = this.monster.atk.id; this.hazards.push(h); };
  // the boss's signature: the damage types its counters answer hit harder (D.signature), so an
  // unprepared hunter is punished by exactly what the loss screen then points at
  P.sigMul = function (opts) {
    var sg = HC.Data.signature[this.contract.monster], k = 1;
    if (!sg || !opts) return 1;
    for (var t in sg.dmg) if (opts[t]) k *= sg.dmg[t];
    if (opts.atk && sg.atk && sg.atk[opts.atk]) k *= sg.atk[opts.atk];
    return k;
  };
  P.logHit = function (cause, d) { cause = cause || 'other'; this.hitLog[cause] = (this.hitLog[cause] || 0) + d; this.lastCause = cause; };

  // ------------------------------------------------------------ targeting
  P.findTarget = function (px, py, range) {
    var best = null, bd = 1e9;
    var m = this.monster;
    if (!m.dead && this.huntActive) {
      var cs = m.circles();
      var lance = this.player && this.player.type === 'lance';
      for (var i = 0; i < cs.length; i++) {
        var c = cs[i], d = M.dist(px, py, c.x, c.y) - c.r;
        if (d < bd) { bd = d; best = c; }
      }
      // lance: among the parts in reach, aim at the weakest (so the narrow thrust lands on it)
      if (lance && best && bd <= range) {
        var bs = 1e9;
        for (var i2 = 0; i2 < cs.length; i2++) { var c2 = cs[i2], d2 = M.dist(px, py, c2.x, c2.y) - c2.r; if (d2 > range) continue; var s2 = d2 - ((c2.part && c2.part.mult || 1) - 1) * 60; if (s2 < bs) { bs = s2; best = c2; } }
      }
    }
    if (!best || bd > range) {
      for (var j = 0; j < this.smalls.length; j++) {
        var s = this.smalls[j];
        if (s.dead) continue;
        var ds = M.dist(px, py, s.x, s.y - 5) - 6;
        if (ds < bd) { bd = ds; best = { small: s, x: s.x, y: s.y - 5, r: 6 }; }
      }
    }
    if (!best || bd > range) return null;
    best.d = Math.max(0, best.small ? bd : M.dist(px, py, best.x, best.y) - best.r);
    best.m = best.small ? null : m;
    return best;
  };

  P.pushFromMonster = function (p) {
    var m = this.monster;
    if (m.dead || m.burrowed || m.z > 12) return;
    var circles = [{ x: m.x, y: m.y, r: this.spec.bodyR }];
    if (m.segs) for (var i = 1; i < 4; i++) circles.push({ x: m.segs[i].x, y: m.segs[i].y, r: 9 });
    for (var k = 0; k < circles.length; k++) {
      var c = circles[k], dx = p.x - c.x, dy = p.y - c.y, d = Math.sqrt(dx * dx + dy * dy), rr = c.r + 5;
      if (d < rr && d > 0.01) { p.x = c.x + dx / d * rr; p.y = c.y + dy / d * rr; }
    }
    HC.World.collide(this.world, p, 5);
  };

  // ------------------------------------------------------------ player attacks
  P.playerHit = function (p, hit, def) {
    var st = this.stats;
    var elemCol = st.elem ? HC.Data.elements[st.elem].col : '#ffffff';
    if (hit.kind === 'arrow' || hit.kind === 'spread' || hit.kind === 'pierce') {
      var tg = this.findTarget(p.x, p.y - 6, p.mv.range + 60);
      var ang = tg ? M.ang(p.x, p.y - 8, tg.x, tg.y) : p.face;
      if (tg) p.setFace(ang);
      if (hit.kind === 'spread') {
        for (var i = 0; i < hit.n; i++) this.spawnArrow(p, ang + (i - (hit.n - 1) / 2) * (hit.fan / (hit.n - 1)), hit.mv, 1, false, 0.55);
      } else this.spawnArrow(p, ang, hit.mv, hit.pierce || 1, !!hit.big, 1);
      Audio().play('arrow');
      return;
    }
    var ox = p.x + Math.cos(p.face) * 4, oy = p.y - 7 + Math.sin(p.face) * 3;
    var m = this.monster, best = null, bd = 1e9;
    if (!m.dead && this.huntActive) {
      var cs = m.circles();
      for (var c = 0; c < cs.length; c++) {
        var ci = cs[c];
        var d = M.dist(ox, oy, ci.x, ci.y) - ci.r;
        if (d > hit.reach) continue;
        if (!hit.all && d > 2) {
          var ad = Math.abs(M.angDiff(p.face, M.ang(ox, oy, ci.x, ci.y)));
          if (ad > hit.arc / 2) continue;
        }
        // the lance is a precision weapon: its thrust finds the weakest part within reach
        var sc = def.thrust && ci.part ? d - ((ci.part.mult || 1) - 1) * 60 - (ci.part.breakHp && !ci.part.broken ? 4 : 0) : d;
        if (sc < bd) { bd = sc; best = ci; }
      }
    }
    // a trail dye (cosmetic feat reward) colours plain trails; element colours stay readable
    var dye = HC.Progress && HC.Progress.dyeCol(this.game.save);
    var arcCol = def.heavy ? '#ffe8a0' : st.elem ? elemCol : (dye || elemCol);
    if (p.type === 'hammer') this.fx.arc(ox, oy, p.face, 15, 2.2, arcCol, 0.18, 4);
    else if (hit.all) this.fx.arc(p.x, p.y - 8, p.face, 16, 3.4, arcCol, 0.16, 3);
    else this.fx.arc(ox, oy, p.face + (def.swing || 1) * 0.2, 13, 2.2, arcCol, 0.12, 2);
    if (best) {
      var hx = M.lerp(ox, best.x, 0.6), hy = M.lerp(oy, best.y, 0.6);
      this.damageMonster(m, best.part, hit.mv, { stun: hit.stun, x: hx, y: hy, heavy: def.heavy, big: hit.big });
    }
    // small monsters in reach
    for (var s = 0; s < this.smalls.length; s++) {
      var sm = this.smalls[s];
      if (sm.dead) continue;
      if (M.dist(ox, oy, sm.x, sm.y - 5) < hit.reach + 6) this.hitSmall(sm, st.atk * hit.mv);
    }
    if (hit.shock) {
      this.fx.ring(p.x + Math.cos(p.face) * 14, p.y + Math.sin(p.face) * 10, 4, hit.shock, '#ffe8a0', 0.35, 2);
      this.fx.burst(p.x + Math.cos(p.face) * 14, p.y + Math.sin(p.face) * 10, 12, { col: this.dustCol, type: 'smoke', size: 3, speed: 60, life: 0.5, ground: true });
      this.fx.shake(hit.big ? 5 : 3, 0.25);
      if (!best) Audio().play('stomp');
    }
  };

  P.damageMonster = function (m, part, mv, o) {
    var st = this.stats, spec = this.spec, D = HC.Data;
    var raw = st.atk * st.atkMul * mv;
    var crit = !o.partner && Math.random() < st.aff;
    if (crit) raw *= 1.3;
    var elemMul = 1;
    var el = o.fire ? 'fire' : o.partner ? null : st.elem;
    if (el) elemMul += el === spec.weak ? D.ELEM_WEAK : el === spec.resist ? D.ELEM_RESIST : D.ELEM_NEUTRAL;
    var partMul = part.mult * (m.state === 'down' ? 1.15 : 1) * (m.tired > 0 ? 1.05 : 1);
    var ward = spec.dmgTakenMul ? spec.dmgTakenMul(m) : 1;
    var dmg = Math.max(1, Math.round(raw * elemMul * partMul * ward * (0.94 + Math.random() * 0.12)));
    if (ward < 1 && Math.random() < 0.2) this.fx.text(o.x, o.y - 16, 'Warded', '#bfe6ff');
    // Pyrepup burns off the Grawl's thorn armour: head and back break much faster
    var breakMul = (this.partner && this.partner.id === 'pyrepup' && spec.id === 'grawl' && (part.id === 'head' || part.id === 'back')) ? 1.8 : 1;
    if (breakMul > 1 && !part.broken && Math.random() < 0.25) this.fx.burst(o.x, o.y, 3, { col: ['#ffb030', '#ff6020'], type: 'smoke', size: 2, speed: 30, life: 0.5 });
    m.damage(part, dmg, { stun: o.partner ? (o.stun || 0) : this.stats.type === 'hammer' ? (o.stun || 0) : 0, breakMul: breakMul });
    if (spec.onHit) spec.onHit(m, part, el);
    if (o.partner) this.partnerDmg = (this.partnerDmg || 0) + dmg;
    else if (this.tut && ++this.tut.hits >= 4) this.tutDid('attack');
    this.dmgDealt += dmg;
    var col = o.partner ? (this.partner ? this.partner.col : '#ffffff') : crit ? '#ffa040' : partMul >= 1.25 ? '#ffe860' : partMul < 0.9 ? '#b0b8c8' : '#ffffff';
    this.fx.num(o.x, o.y - 6, dmg, col, o.big);
    this.fx.burst(o.x, o.y, o.heavy ? 12 : 6, { col: [spec.blood, '#ffffff'], speed: o.heavy ? 110 : 70, life: 0.35, type: 'dot', size: o.heavy ? 2 : 1 });
    if (st.elem && st.elem === spec.weak) this.fx.burst(o.x, o.y, 5, { col: HC.Data.elements[st.elem].col, speed: 60, life: 0.4, type: 'spark' });
    if (o.big) { this.fx.hitstop(0.14); this.fx.shake(6, 0.35); Audio().play('hitHeavy'); this.fx.ring(o.x, o.y, 4, 30, '#ffffff', 0.3, 2); if (!o.partner) HC.haptic('heavy'); }
    else if (o.heavy) { this.fx.hitstop(0.075); this.fx.shake(3, 0.18); Audio().play('hitHeavy'); if (!o.partner) HC.haptic('hit'); }
    else { this.fx.hitstop(0.03); Audio().play(o.partner ? 'hit' : HIT_SFX[st.type] || 'hit', 0.9 + Math.random() * 0.3); }
    if ((o.big || o.heavy) && !o.partner && HIT_SFX[st.type]) Audio().play(HIT_SFX[st.type], 0.8);
    if (crit) Audio().play('crit'); else if (partMul >= 1.25) Audio().play('weak');
  };

  P.spawnArrow = function (p, ang, mv, pierce, big, rangeMul) {
    var sp = big ? 340 : 280;
    this.arrows.push({ x: p.x + Math.cos(ang) * 6, y: p.y - 9 + Math.sin(ang) * 4, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, ang: ang, life: (p.mv.range + 40) / sp * (rangeMul || 1), mv: mv, pierce: pierce, hitParts: [], big: big });
  };

  P.hitSmall = function (s, dmg) {
    if (s.dead) return;
    dmg = Math.round(dmg);
    s.hp -= dmg; s.flash = 1; if (!s.hostile) s.flee = 2;
    this.fx.num(s.x, s.y - 14, dmg, '#ffffff');
    this.fx.burst(s.x, s.y - 5, 5, { col: ['#ffffff', this.spec.blood], speed: 50, life: 0.3 });
    Audio().play('hit', 1.3);
    if (s.hp <= 0) {
      s.dead = true; s.deadT = 0;
      if (s.hostile && HC.Progress) HC.Progress.addKilled(this);
      this.fx.burst(s.x, s.y - 5, 12, { col: ['#ffffff', '#e8dcc0'], type: 'smoke', size: 3, speed: 50, life: 0.5 });
      if (!s.hostile || Math.random() < 0.35) this.addReward(s.hostile ? 'rime_pelt' : Math.random() < 0.55 ? 'monster_bone' : 'iron_ore', 1, 'small', { x: s.x, y: s.y });
    }
  };

  // ------------------------------------------------------------ flow
  P.playerFaint = function () {
    var p = this.player;
    p.state = 'faint'; p.t = 0; p.faints++;
    var fc = this.lastCause || 'other'; this.faintBy[fc] = (this.faintBy[fc] || 0) + 1;
    Audio().play('faint'); HC.haptic('faint');
    this.banner(this.tut ? 'Fainted! Training goes on' : 'Fainted! (' + p.faints + '/3)', '#ff6060');
    this.fx.shake(4, 0.4);
    if (p.faints >= 3 && !this.tut) { this.state = 'failed'; this.stateT = 0; this.huntActive = false; Audio().stopMusic(); }
  };

  P.monsterSlain = function () {
    this.state = 'slain'; this.stateT = 0;
    this.huntActive = false;
    this.hazards = this.hazards.filter(function (z) { return z.perm && z.kind !== 'vent'; });
    this.banner('Target Slain!', '#ffe860'); HC.haptic('slain');
    this.timeScale = 0.25;
    this.fx.shake(6, 0.8);
    this.fx.screenFlash('#ffffff', 0.6);
    Audio().stopMusic();
    Audio().play('roar', this.spec.roarPitch * 0.8);
    var self = this;
    setTimeout(function () { Audio().play('fanfare'); }, 900);
  };

  P.finish = function (success) {
    if (this.finished) return;
    this.finished = true;
    var g = this.game, c = this.contract, s = g.save, D = HC.Data;
    var res = { partner: this.partner ? this.partner.id : null, partnerDmg: Math.round(this.partnerDmg || 0), contract: c, success: success, time: this.huntTime, faints: this.player.faints, potions: this.player.potionsUsed, dmgTaken: this.player.dmgTaken, items: [], coins: 0, rank: 'C', first: false, hitLog: this.hitLog || {}, faintBy: this.faintBy || {} };
    if (success) {
      D.contractRewards[c.monster].forEach(function (r) { this.rewards[r[0]] = (this.rewards[r[0]] || 0) + r[1] + (c.tempered ? 1 : 0); this.rewardLog.push({ id: r[0], n: r[1] + (c.tempered ? 1 : 0), src: 'reward' }); }, this);
      res.coins = c.reward;
      var t = this.huntTime, par = c.par, sc = 0;
      sc += t < par * 0.75 ? 3 : t < par ? 2 : t < par * 1.5 ? 1 : 0;
      sc += this.player.faints === 0 ? 2 : this.player.faints === 1 ? 1 : 0;
      sc += this.player.potionsUsed <= 1 ? 1 : 0;
      res.rank = sc >= 6 ? 'S' : sc >= 4 ? 'A' : sc >= 2 ? 'B' : 'C';
      if (res.rank === 'S') res.coins = Math.round(res.coins * 1.3); else if (res.rank === 'A') res.coins = Math.round(res.coins * 1.15);
      res.first = !s.cleared[c.id];
      s.cleared[c.id] = true;
      s.partners = s.partners || ['pyrepup'];
      HC.Data.partnerIds.forEach(function (pid) { if (HC.Data.partners[pid].unlock === c.id && s.partners.indexOf(pid) < 0) { s.partners.push(pid); res.newPartner = pid; } });
      if (!s.best[c.id] || t < s.best[c.id]) s.best[c.id] = Math.round(t);
      if (c.daily) {
        s.stats = s.stats || {}; s.stats.dailies = (s.stats.dailies || 0) + 1;
        if (s.dailyDone !== c.key) { s.dailyDone = c.key; res.dailyBonus = res.coins; res.coins *= 2; }
      }
      s.coins += res.coins;
      s.hunts = (s.hunts || 0) + 1;
    } else {
      // partial: keep break rewards and gathered items, plus a salvage fee (15% of the reward), so a
      // run of losses still moves you toward the counter piece the loss screen names
      res.rank = '-';
      res.coins = c.daily ? 0 : Math.round(c.reward * 0.15);
      s.coins += res.coins;
    }
    res.log = this.rewardLog.slice();
    for (var id in this.rewards) { D.addMat(s, id, this.rewards[id]); res.items.push({ id: id, n: this.rewards[id] }); }
    res.items.sort(function (a, b) { return D.mats[b.id].rare - D.mats[a.id].rare; });
    if (HC.Progress) HC.Progress.huntEnd(this, res);
    s.tutorialDone = true;
    D.save(s);
    g.goResults(res);
  };

  // ------------------------------------------------------------ input
  P.buttons = function () {
    var g = this.game, sf = g.safe;
    var r = Math.min(26, g.W * 0.11);
    return {
      potion: { x: HC.Settings.get('lefty') ? sf.l + r + 10 : g.W - sf.r - r - 10, y: g.H - sf.b - r - 14, r: r },
      pause: { x: g.W - sf.r - 18, y: sf.t + 5, w: 13, h: 13 }
    };
  };

  P.onDown = function (pt) {
    if (this.paused) { this.pauseTap = pt; return; }
    var b = this.buttons();
    if (pt.x >= b.pause.x - 4 && pt.y <= b.pause.y + b.pause.h + 6 && pt.y >= b.pause.y - 6) { this.paused = true; Audio().play('menu'); return; }
    if (M.dist(pt.x, pt.y, b.potion.x, b.potion.y) <= b.potion.r + 6) { this.potionPress(); return; }
    if (this.state === 'results') return;
    if (this.gest && this.gest.id !== pt.id) return; // one thumb: ignore second finger
    this.gest = { id: pt.id, sx: pt.cx, sy: pt.cy, ax: pt.cx, ay: pt.cy, x: pt.cx, y: pt.cy, t0: pt.t, mode: 'pending', hist: [{ x: pt.cx, y: pt.cy, t: pt.t }], flicked: false, stillT: 0, gx: pt.x, gy: pt.y, gax: pt.x, gay: pt.y, scale: this.game.pxPerCss };
  };

  P.onMove = function (pt) {
    var g = this.gest;
    if (!g || g.id !== pt.id) return;
    g.x = pt.cx; g.y = pt.cy; g.gx = pt.x; g.gy = pt.y;
    g.hist.push({ x: pt.cx, y: pt.cy, t: pt.t });
    while (g.hist.length > 2 && pt.t - g.hist[0].t > 90) g.hist.shift();
    var dx = g.x - g.ax, dy = g.y - g.ay, d = Math.sqrt(dx * dx + dy * dy);
    if (g.mode === 'pending' && d > G_DEAD) g.mode = 'stick';
    // mid-drag flick
    if (!g.flicked && g.mode !== 'charge' && g.hist.length >= 2) {
      var h0 = g.hist[0], fdx = pt.cx - h0.x, fdy = pt.cy - h0.y, fd = Math.sqrt(fdx * fdx + fdy * fdy), ft = Math.max(1, pt.t - h0.t);
      if (fd > 34 && fd / ft > 1.3 && ft < 95) {
        this.flick(Math.atan2(fdy, fdx));
        g.flicked = true; g.ax = pt.cx; g.ay = pt.cy; g.gax = pt.x; g.gay = pt.y; g.hist = [{ x: pt.cx, y: pt.cy, t: pt.t }];
        g.mode = 'stick';
        setTimeout(function () { g.flicked = false; }, 260);
        return;
      }
    }
    // floating anchor follows the finger beyond the stick radius
    if (d > G_STICK) { var k = (d - G_STICK) / d; g.ax += dx * k; g.ay += dy * k; var sc = g.scale; g.gax = g.ax * sc; g.gay = g.ay * sc; }
  };

  P.onUp = function (pt) {
    if (this.paused) { this.pauseClick(pt); return; }
    var g = this.gest;
    if (!g || g.id !== pt.id) return;
    this.gest = null;
    var dur = pt.t - g.t0, dx = pt.cx - g.sx, dy = pt.cy - g.sy, d = Math.sqrt(dx * dx + dy * dy);
    if (g.mode === 'charge') { this.player.releaseCharge(); return; }
    if (!g.flicked && dur < G_FLICK_T && d >= G_FLICK_D) { this.flick(Math.atan2(dy, dx)); return; }
    if (g.mode === 'pending' && dur < G_TAP_T && d < G_TAP_D) this.tap();
  };

  P.flick = function (ang) {
    if (this.state === 'carve' || this.state === 'slain') return;
    if (this.player.dodge(ang) && this.tut) this.tutDid('dodge');
  };
  P.tap = function () {
    if (this.state === 'carve') { this.tryCarve(); return; }
    if (!this.huntActive) return;
    this.player.special();
    if (this.tut) this.tutDid('tap');
  };
  P.potionPress = function () {
    if (this.state === 'carve') { this.tryCarve(); return; }
    if (this.state !== 'hunt') return;
    var tst = this.tutStep();
    if (tst && tst.id === 'potion' && this.player.hp >= this.player.maxHp) { this.toast('Use it when hurt: HP is full now', '#a8e8ff'); this.tutDid('potion'); return; }
    var before = this.player.potions;
    this.player.drink();
    if (this.player.potions < before && this.tut) this.tutDid('potion');
  };
  // ------------------------------------------------------------ training hunt
  var TUT = [
    { id: 'move', text: 'DRAG anywhere to move', sub: 'Your thumb is the stick: start anywhere on the screen.' },
    { id: 'attack', text: 'Walk up close: you attack on your own', sub: 'Head hits deal more damage.' },
    { id: 'dodge', text: 'FLICK to dodge-roll out of the red!', sub: 'A quick swipe rolls you. You are untouchable mid-roll.' },
    { id: 'tap', text: 'TAP for your special move', sub: 'Quick tap, no drag. Costs stamina (yellow bar).' },
    { id: 'hold', text: 'HOLD your thumb still to charge', sub: 'Let go to unleash a charged attack.' },
    { id: 'potion', text: 'Tap the POTION to heal', sub: 'Potions heal over a few seconds. You carry a few.' },
    { id: 'finish', text: 'Training done: finish the hunt!', sub: 'Then carve it for materials.' }
  ];
  var NUDGE = {
    move: 'Put your thumb down anywhere and slide it',
    attack: 'Walk right up to the Brambling',
    dodge: 'Swipe fast in any direction, then lift',
    tap: 'Quick tap: touch and lift straight away',
    hold: 'Touch and keep your thumb still for a moment',
    potion: 'The green bottle, bottom right'
  };
  P.tutStep = function () { return this.tut && TUT[this.tut.step]; };
  P.tutDid = function (k) {
    var tu = this.tut, st = TUT[tu ? tu.step : 0];
    if (!tu || !st || st.id !== k || this.state !== 'hunt') return;
    tu.step++; tu.t = 0; tu.tries = 0; tu.forceT = 1.2; tu.nudged = false;
    this.timeScale = 1;
    Audio().play('confirm');
    this.fx.text(this.player.x, this.player.y - 46, 'Nice!', '#8cffc8');
    if (TUT[tu.step] && TUT[tu.step].id === 'finish') { this.banner('Training complete!', '#8cffc8'); }
  };
  P.updateTut = function (dt) {
    var tu = this.tut, st = TUT[tu.step], m = this.monster;
    if (!st || this.state !== 'hunt') return;
    tu.t += dt;
    // it can't be finished until every control has been tried
    m.hpFloor = st.id === 'finish' ? 0 : m.maxHp * 0.3;
    if (st.id === 'finish') return;
    // nobody gets stuck: a reminder at 12 s, then the step is skipped at 30 s
    if (tu.t > 12 && !tu.nudged) { tu.nudged = true; this.toast(NUDGE[st.id] || st.text, '#ffe27a'); }
    if (tu.t > 30) { tu.skipped = (tu.skipped || 0) + 1; this.toast('Let\'s move on', '#a8e8ff'); this.tutDid(st.id); return; }
    if (st.id === 'potion' && this.player.potions <= 0) { this.player.potions = 1; this.toast('Here, take a spare potion', '#8cffc8'); }
    if (st.id === 'move' || st.id === 'attack') { if (m.state === 'idle') m.atkCd = Math.max(m.atkCd, 0.5); }
    else if (st.id === 'dodge') {
      // a slow, clearly telegraphed charge; time slows until you roll
      if (m.state === 'idle') { m.atkCd = Math.max(m.atkCd, 0.5); tu.forceT -= dt; if (tu.forceT <= 0) { tu.tries++; m.startAttack('charge'); } }
      if (m.state === 'windup' && m.atk && m.atk.id === 'charge' && m.tele && m.tele.prog > 0.45 && HC.Shapes.inside(m.tele, this.player.x, this.player.y)) this.timeScale = 0.3;
      if (m.state === 'recover') { tu.forceT = 1.6; if (tu.tries >= 3) this.tutDid('dodge'); }
    } else if (m.state === 'idle') m.atkCd = Math.max(m.atkCd, 0.8 + Math.random() * 0.4); // gentle pace while learning
  };

  P.pauseClick = function (pt) {
    var r = HC.UI.hit(pt.x, pt.y);
    if (!r) return;
    if (r.id === 'resume') { this.paused = false; Audio().play('confirm'); }
    else if (r.id === 'mute') { this.game.toggleMute(); }
    else if (r.id === 'abandon') { this.paused = false; Audio().play('cancel'); Audio().stopMusic(); this.game.goCamp(); }
  };

  P.readInput = function () {
    var inp = { sx: 0, sy: 0 };
    var g = this.gest, K = HC.Keys;
    if (g) {
      var dx = g.x - g.ax, dy = g.y - g.ay, d = Math.sqrt(dx * dx + dy * dy);
      if (g.mode === 'stick' || g.mode === 'charge') {
        if (d > 5) { var mag = Math.min(1, d / G_STICK); inp.sx = dx / d * mag; inp.sy = dy / d * mag; }
      }
      // hold still -> charge
      var still = d < G_DEAD;
      if (still && g.mode !== 'charge') {
        g.stillT = (g.stillT || 0) + this.dtReal * 1000;
        if (g.mode === 'pending' && (performance.now() - g.t0) > G_HOLD_T) g.stillT = G_HOLD_T + 1;
        if (g.stillT > G_HOLD_T && this.huntActive) {
          var p = this.player;
          if (p.canAct()) { g.mode = 'charge'; p.startCharge(); if (this.tut) this.tutDid('hold'); }
        }
      } else g.stillT = 0;
    }
    if (K) {
      var kx = (K.right ? 1 : 0) - (K.left ? 1 : 0), ky = (K.down ? 1 : 0) - (K.up ? 1 : 0);
      if (kx || ky) { var kl = Math.sqrt(kx * kx + ky * ky); inp.sx = kx / kl; inp.sy = ky / kl; }
    }
    if ((inp.sx || inp.sy) && this.tut) this.tutDid('move');
    return inp;
  };

  P.onKey = function (code, down) {
    var p = this.player;
    if (!down) {
      if ((code === 'KeyK' || code === 'KeyX') && p.state === 'charge') p.releaseCharge();
      return;
    }
    if (code === 'Escape' || code === 'KeyP') { this.paused = !this.paused; return; }
    if (this.paused) return;
    if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') {
      var K = HC.Keys, kx = (K.right ? 1 : 0) - (K.left ? 1 : 0), ky = (K.down ? 1 : 0) - (K.up ? 1 : 0);
      this.flick(kx || ky ? Math.atan2(ky, kx) : p.face);
    } else if (code === 'KeyJ' || code === 'KeyZ') this.tap();
    else if (code === 'KeyK' || code === 'KeyX') { if (this.huntActive) p.startCharge(); }
    else if (code === 'KeyL' || code === 'KeyF' || code === 'KeyC') this.potionPress();
  };

  P.tryCarve = function () {
    var p = this.player, m = this.monster;
    if (this.carvesLeft <= 0 || p.state === 'carve') return;
    if (M.dist(p.x, p.y, m.x, m.y) > 56) { this.carveWalk = 3; return; } // auto-walk to the body, then carve
    this.carveWalk = 0;
    p.state = 'carve'; p.t = 0; p.setFace(M.ang(p.x, p.y, m.x, m.y));
    this.carvesLeft--;
    var pick = HC.weightedPick(HC.Data.carves[this.spec.id], function (e) { return e[1] * (e[0] === 'monster_bone' && this.contract.tempered ? 0.5 : 1); }.bind(this));
    Audio().play('carve'); HC.haptic('confirm');
    this.pendingCarve = { t: 0.28, id: pick[0] };
    if (this.carvesLeft === 0) { this.stateT = 0; this.toast('Carving complete!', '#ffe860'); }
  };

  // ------------------------------------------------------------ update
  P.update = function (dtReal) {
    this.dtReal = dtReal;
    if (this.paused) return;
    var fx = this.fx;
    this.time += dtReal;
    this.stateT += dtReal;
    var inp = this.readInput();
    // banners & toasts use real time
    this.banners.forEach(function (b) { b.t += dtReal; }); this.banners = this.banners.filter(function (b) { return b.t < b.life; });
    this.toasts.forEach(function (b) { b.t += dtReal; }); this.toasts = this.toasts.filter(function (b) { return b.t < b.life; });
    if (fx.stop > 0) { fx.stop -= dtReal; fx.update(dtReal * 0.2); this.updateCamera(dtReal); return; }
    if (this.timeScale < 1) this.timeScale = Math.min(1, this.timeScale + dtReal * 0.5);
    var dt = dtReal * this.timeScale;

    var p = this.player, m = this.monster;
    if (this.state === 'intro') {
      if (this.stateT > 2.6) { this.state = 'hunt'; this.stateT = 0; this.huntActive = true; m.state = 'idle'; m.t = 0; m.atkCd = 1.0; }
      else if (this.stateT > 0.5 && m.state === 'intro') { /* monster roars in its own update */ }
    } else if (this.state === 'hunt') {
      this.huntTime += dt;
      if (this.tut) this.updateTut(dtReal);
    } else if (this.state === 'slain') {
      if (this.stateT > 2.4) { this.state = 'carve'; this.stateT = 0; this.toast('Carve the monster for materials!', '#ffe860'); }
    } else if (this.state === 'carve') {
      if (this.pendingCarve) {
        this.pendingCarve.t -= dt;
        if (this.pendingCarve.t <= 0) {
          this.addReward(this.pendingCarve.id, 1, 'carve', { x: m.x, y: m.y - 20 });
          this.fx.burst(p.x + Math.cos(p.face) * 10, p.y - 6, 8, { col: [this.spec.blood, '#ffffff'], speed: 50, life: 0.3 });
          this.pendingCarve = null;
        }
      }
      if (this.carvesLeft <= 0 && !this.pendingCarve && this.stateT > 1.6 && p.state !== 'carve') { this.state = 'results'; this.finish(true); return; }
      if (this.stateT > 60) { this.finish(true); return; }
    } else if (this.state === 'failed') {
      if (this.stateT > 2.8) { this.state = 'results'; this.finish(false); return; }
    }

    // player
    var px0 = p.x, py0 = p.y;
    if (p.state === 'faint') {
      if (this.state !== 'failed' && p.t > 2.2) {
        p.x = this.world.spawn.x; p.y = this.world.spawn.y; p.hp = p.maxHp; p.hpLag = p.hp; p.stam = p.maxStam;
        p.state = 'free'; p.t = 0; p.ifr = 2.0;
        m.toIdle(2.0);
        this.toast('Back on your feet!', '#88ffc0');
      }
    }
    if (this.state === 'intro') inp = { sx: 0, sy: 0 };
    if (this.carveWalk > 0) {
      this.carveWalk -= dt;
      if (inp.sx || inp.sy || this.state !== 'carve') this.carveWalk = 0;
      else if (M.dist(p.x, p.y, m.x, m.y) <= 54) { this.carveWalk = 0; if (p.state === 'free') this.tryCarve(); }
      else { var wa = M.ang(p.x, p.y, m.x, m.y); inp.sx = Math.cos(wa); inp.sy = Math.sin(wa); }
    }
    p.update(dt, inp);
    p.vxSm = M.lerp(p.vxSm || 0, (p.x - px0) / Math.max(1e-4, dt), 0.1);

    // monster
    m.update(dt);

    // arrows
    for (var i = this.arrows.length - 1; i >= 0; i--) {
      var a = this.arrows[i];
      a.x += a.vx * dt; a.y += a.vy * dt; a.life -= dt;
      var dead = a.life <= 0;
      if (!dead && !m.dead && this.huntActive) {
        var cs = m.circles();
        for (var c = 0; c < cs.length; c++) {
          var ci = cs[c];
          if (a.hitParts.indexOf(ci) >= 0 || a.hitParts.indexOf(ci.part.id + c) >= 0) continue;
          if (M.dist2(a.x, a.y, ci.x, ci.y) <= (ci.r + 2) * (ci.r + 2)) {
            this.damageMonster(m, ci.part, a.mv, { x: a.x, y: a.y, heavy: a.big, big: a.big && a.mv > 3 });
            a.hitParts.push(ci.part.id + c);
            a.pierce--;
            if (a.pierce <= 0) { dead = true; break; }
          }
        }
      }
      if (!dead) for (var s2 = 0; s2 < this.smalls.length; s2++) {
        var sm = this.smalls[s2];
        if (!sm.dead && M.dist2(a.x, a.y, sm.x, sm.y - 5) < 64) { this.hitSmall(sm, this.stats.atk * a.mv); dead = true; break; }
      }
      if (a.big && Math.random() < 0.6) fx.add({ x: a.x, y: a.y, life: 0.25, col: '#a8e8ff', size: 1 });
      if (dead) this.arrows.splice(i, 1);
    }

    // hazards
    var inTerrain = 1, onIce = false, shockNear = Infinity;
    for (var h = this.hazards.length - 1; h >= 0; h--) {
      var hz = this.hazards[h];
      hz.t += dt;
      if (hz.kind === 'blast') {
        if (hz.t >= hz.delay) {
          if (HC.Shapes.inside({ type: 'circle', x: hz.x, y: hz.y, r: hz.r }, p.x, p.y)) p.takeHit(hz.dmg, hz.x, hz.y, { kb: 110, fire: hz.fire, big: hz.big, acid: hz.acid, frost: hz.frost, shock: hz.shock, atk: hz.src || (hz.shock ? 'storm' : 'blast') });
          if (hz.shock) { this.bolts.push({ x: hz.x, y: hz.y, t: 0, seed: Math.random() * 1e6 }); shockNear = Math.min(shockNear, M.dist(hz.x, hz.y, p.x, p.y)); }
          fx.burst(hz.x, hz.y, 16, { col: hz.shock ? ['#ffffff', '#ffe860', '#9fd8ff'] : hz.fire ? ['#ffe060', '#ff7a20', '#a02010'] : hz.acid ? ['#c8f050', '#7ab030', '#eaffa0'] : hz.frost ? ['#ffffff', '#a8dcff', '#e8f6ff'] : ['#d8ac64', '#f2d494'], type: hz.frost ? 'shard' : 'smoke', size: hz.frost ? 2 : 4, speed: 90, life: 0.55, vz: hz.frost ? 110 : 0, grav: hz.frost ? 240 : 0 });
          fx.ring(hz.x, hz.y, 4, hz.r + 8, hz.shock ? '#ffe860' : hz.fire ? '#ffb060' : hz.acid ? '#c8f050' : hz.frost ? '#e8f8ff' : '#f2d494', 0.35, 2);
          if (hz.frost) { this.addHazard({ kind: 'ice', x: hz.x, y: hz.y, r: hz.r * 0.9, life: 6, seed: (Math.random() * 1e6) | 0 }); this.addHazard({ kind: 'spire', x: hz.x, y: hz.y, r: hz.r, life: 0.9 }); }
          if (hz.acid) this.addHazard({ kind: 'acid', x: hz.x, y: hz.y, r: hz.r * 0.95, life: 7, dps: 12 * m.dmgMul, seed: (Math.random() * 1e6) | 0 });
          fx.shake(3, 0.2); Audio().play('explode');
          if (hz.fire) this.addHazard({ kind: 'zone', x: hz.x, y: hz.y, r: hz.r * 0.6, life: 2.4, dps: 8 * m.dmgMul });
          this.hazards.splice(h, 1);
        }
      } else if (hz.kind === 'proj') {
        hz.x += hz.vx * dt; hz.y += hz.vy * dt;
        if (Math.random() < 0.8) fx.add({ x: hz.x, y: hz.y - (hz.z || 0), vx: -hz.vx * 0.1, vy: -hz.vy * 0.1, life: 0.35, col: hz.col, type: 'smoke', size: 3 });
        if (M.dist2(hz.x, hz.y, p.x, p.y) < (hz.r + 5) * (hz.r + 5)) { if (p.takeHit(hz.dmg, hz.x - hz.vx, hz.y - hz.vy, { kb: 100, fire: hz.fire, acid: hz.acid, frost: hz.frost, shock: hz.shock, atk: hz.src || 'projectile' })) hz.t = 99; else if (p.ifr > 0) { } }
        if (hz.t > hz.life || hz.t >= 99) { fx.burst(hz.x, hz.y, 8, { col: hz.col, type: 'smoke', size: 3, speed: 40, life: 0.4 }); this.hazards.splice(h, 1); }
      } else if (hz.kind === 'zone') {
        hz.tick = (hz.tick || 0) - dt;
        if (hz.tick <= 0 && M.dist(hz.x, hz.y, p.x, p.y) < hz.r + 3 && p.state !== 'faint') {
          hz.tick = 0.5;
          var frost = this.partner && this.partner.id === 'frostkit';
          if (frost) { if (Math.random() < 0.5) fx.text(p.x, p.y - 44, 'Frost aura', '#bff4ff'); }
          else if (p.ifr <= 0) {
            var zd = hz.dps * 0.5 * this.sigMul({ fire: true, ground: true }) * (1 - HC.Data.defReduction(this.stats.def)) * (this.stats.has.fireproof ? 0.35 : 1);
            p.hp -= zd; p.dmgTaken += zd; this.logHit('fireground', zd); p.redT = 0.2; p.lastHitT = this.time; fx.num(p.x, p.y - 38, Math.round(zd), '#ff9050');
            if (!this.stats.has.fireproof) p.burnT = Math.max(p.burnT, 1.5);
            if (p.hp <= 0) { p.hp = 0; this.playerFaint(); }
          }
        }
        if (Math.random() < 0.5) fx.add({ x: hz.x + (Math.random() - 0.5) * hz.r * 1.6, y: hz.y + (Math.random() - 0.5) * hz.r, vy: -30, life: 0.45, col: Math.random() < 0.5 ? '#ffb030' : '#ff5010', type: 'dot', size: 2, drag: 0 });
        if (hz.t > hz.life) this.hazards.splice(h, 1);
      } else if (hz.kind === 'thorn' || hz.kind === 'sand') {
        var dz = M.dist(hz.x, hz.y, p.x, p.y);
        if (dz < hz.r && p.state !== 'faint') {
          var footing = hz.kind === 'sand' && this.stats.has.footing;
          inTerrain = Math.min(inTerrain, hz.kind === 'thorn' ? 0.55 : footing ? 0.85 : 0.6);
          if (hz.kind === 'sand' && !footing && dz > 4 && p.state !== 'dodge') { var pa = M.ang(p.x, p.y, hz.x, hz.y); p.x += Math.cos(pa) * hz.pull * dt; p.y += Math.sin(pa) * hz.pull * dt; }
          hz.tick = (hz.tick || 0) - dt;
          var hurtR = hz.kind === 'sand' ? hz.r * 0.35 : hz.r;
          if (hz.tick <= 0 && dz < hurtR && p.ifr <= 0) {
            hz.tick = 0.5;
            var td = hz.dps * 0.5 * this.sigMul(hz.kind === 'thorn' ? { quill: true } : { sand: true }) * (hz.kind === 'thorn' && this.stats.has.quillguard ? 0.4 : 1);
            p.hp -= td; p.dmgTaken += td; this.logHit(hz.kind === 'thorn' ? 'thornbed' : 'quicksand', td); p.redT = 0.2; p.lastHitT = this.time; fx.num(p.x, p.y - 38, Math.round(td), '#ffb080');
            if (p.hp <= 0) { p.hp = 0; this.playerFaint(); }
          }
        }
        if (hz.kind === 'sand' && Math.random() < dt * 6) fx.add({ x: hz.x + Math.cos(this.time * 3 + h) * hz.r * 0.7, y: hz.y + Math.sin(this.time * 3 + h) * hz.r * 0.45, vx: -Math.sin(this.time * 3 + h) * 20, vy: Math.cos(this.time * 3 + h) * 14, life: 0.6, col: '#f2d494', size: 1.4 }, true);
        if (hz.t > hz.life) this.hazards.splice(h, 1);
      } else if (hz.kind === 'spire') {
        if (hz.t > hz.life) this.hazards.splice(h, 1);
      } else if (hz.kind === 'ice') {
        if (M.dist(hz.x, hz.y, p.x, p.y) < hz.r && p.state !== 'faint' && !this.stats.has.warm && !(this.partner && this.partner.id === 'hearthmoth')) { onIce = true; p.chill(1.2); }
        if (hz.t > hz.life) this.hazards.splice(h, 1);
      } else if (hz.kind === 'acid') {
        var da = M.dist(hz.x, hz.y, p.x, p.y);
        if (da < hz.r && p.state !== 'faint' && !(this.partner && this.partner.id === 'bubblefrog')) {
          inTerrain = Math.min(inTerrain, 0.8);
          hz.tick = (hz.tick || 0) - dt;
          if (hz.tick <= 0 && p.ifr <= 0) {
            hz.tick = 0.5;
            var ad = hz.dps * 0.5 * this.sigMul({ acid: true }) * (this.stats.has.antivenom ? 0.35 : 1) * (1 - HC.Data.defReduction(this.stats.def));
            p.hp -= ad; p.dmgTaken += ad; this.logHit('acid', ad); p.redT = 0.2; p.lastHitT = this.time; fx.num(p.x, p.y - 38, Math.max(1, Math.round(ad)), '#c8f050');
            if (p.hp <= 0) { p.hp = 0; this.playerFaint(); }
          }
        }
        if (Math.random() < dt * 4) fx.add({ x: hz.x + (Math.random() - 0.5) * hz.r * 1.4, y: hz.y + (Math.random() - 0.5) * hz.r * 0.6, vy: -10, life: 0.5, col: '#d8ff70', size: 1.5, drag: 0 }, true);
        if (hz.t > hz.life) this.hazards.splice(h, 1);
      } else if (hz.kind === 'vent') {
        hz.cd = (hz.cd === undefined ? hz.period * 0.6 : hz.cd) - dt;
        if (Math.random() < dt * 3) fx.add({ x: hz.x + (Math.random() - 0.5) * 10, y: hz.y - 4, vy: -18, life: 1.2, col: '#6a6070', type: 'smoke', size: 3, drag: 0.3 });
        if (hz.cd <= 0 && this.huntActive) { hz.cd = hz.period; this.addHazard({ kind: 'blast', x: hz.x, y: hz.y, r: hz.r + 6, delay: 1.1, dmg: 24 * m.dmgMul, fire: true }); }
      } else if (hz.upd) {
        // species-owned hazards (Thundercrest's storm clouds): upd returns false when done
        if (hz.upd(hz, this, dt) === false || hz.t > hz.life) this.hazards.splice(h, 1);
      }
    }
    p.slowZ = inTerrain; p.onIce = onIce;
    // tempered caldera: meteor rain
    if (this.contract.mod === 'meteor' && this.huntActive && !m.dead) {
      this.meteorT -= dt;
      if (this.meteorT <= 0) {
        this.meteorT = 15; this.toast('Meteors incoming!', '#ffb060'); Audio().play('roar', 1.7);
        for (var mi = 0; mi < 5; mi++) this.addHazard({ kind: 'blast', x: p.x + (Math.random() - 0.5) * 130, y: p.y + (Math.random() - 0.5) * 120, r: 24, delay: 1.2 + mi * 0.25, dmg: 26 * m.dmgMul, fire: true, from: { x: p.x + 80, y: p.y - 260 } });
      }
    }
    if (shockNear < Infinity) this.lightning(shockNear);
    if (this.spec.biome === 'storm') this.updateWind(dt);
    // partner + lightning visuals
    if (this.partner) this.partner.update(dt);
    for (var bo = this.bolts.length - 1; bo >= 0; bo--) { this.bolts[bo].t += dt; if (this.bolts[bo].t > 0.3) this.bolts.splice(bo, 1); }

    this.updateSmalls(dt);
    this.updateAmbient(dt);
    fx.update(dt);
    this.updateCamera(dtReal);
  };

  // Stormpeak: a gust is called out at the screen edge, then shoves everyone along for a moment
  // (Stormward's Gust Anchor barely moves; a roll halves it). Gusts come faster at half HP.
  // a lightning strike d units from the hunter: the flash is instant, the thunder arrives later and
  // quieter the further away it hit (sound is slow: about 0.45 s per 100 units here, capped)
  P.lightning = function (d) {
    var near = d < 50;
    this.boltFlash = Math.max(this.boltFlash, near ? 1 : M.clamp(1 - d / 320, 0.35, 0.8));
    if (near) { Audio().play('thunder'); return; }
    var vol = M.clamp(1 - d / 420, 0.3, 0.9);
    Audio().play('zap', 0.5);
    this.thunderLater(M.clamp(d * 0.0045, 0.15, 1.4), 'thunder', vol);
  };
  P.thunderLater = function (delay, name, vol) {
    // one roll at a time: a second strike before the first is heard just makes that one louder
    for (var i = 0; i < this.sfxQ.length; i++) if (Math.abs(this.sfxQ[i].at - (this.time + delay)) < 0.25) { this.sfxQ[i].vol = Math.min(1, Math.max(this.sfxQ[i].vol, vol) + 0.1); return; }
    this.sfxQ.push({ at: this.time + delay, name: name, vol: vol });
  };
  P.updateWind = function (dt) {
    var p = this.player, m = this.monster;
    this.windPush = 0;
    for (var q = this.sfxQ.length - 1; q >= 0; q--) if (this.time >= this.sfxQ[q].at) { Audio().play(this.sfxQ[q].name, this.sfxQ[q].vol); this.sfxQ.splice(q, 1); }
    if (this.boltFlash > 0) this.boltFlash -= dt * 6;
    this.skyT -= dt; if (this.skyFlash > 0) this.skyFlash -= dt * 3;
    if (this.skyT <= 0) {
      // distant sky lightning: a flash on the clouds, then thunder 0.6-2.6 s later (later = fainter)
      var far = Math.random();
      this.skyT = (m.phase2 ? 3 : 4) + Math.random() * (m.phase2 ? 4 : 6); this.skyFlash = 0.75 - far * 0.35;
      this.thunderLater(0.6 + far * 2, 'thunderFar', 0.85 - far * 0.5);
    }
    if (!this.huntActive || m.dead) { this.wind = null; return; }
    var wd = this.wind;
    if (!wd) {
      this.windT -= dt;
      if (this.windT <= 0) {
        wd = this.wind = { dir: p.x < this.world.w / 2 ? -1 : 1, t: 0, warn: 1.3, dur: 1.8 };
        if (Math.random() < 0.3) wd.dir = -wd.dir;
        this.toast(wd.dir > 0 ? 'Gust from the west \u2192' : '\u2190 Gust from the east', '#d8e4ff');
        if (!this.windShown && !this.stats.has.anchor) { this.windShown = true; this.toast('Gusts shove you: Stormward\'s Gust Anchor holds you', '#9fd8ff'); }
      }
      return;
    }
    wd.t += dt;
    if (wd.t > wd.warn) {
      var k = Math.min(1, (wd.t - wd.warn) * 3) * Math.min(1, (wd.warn + wd.dur - wd.t) * 3);
      this.windPush = wd.dir * 62 * k;
      if (p.state !== 'faint') {
        var push = this.windPush * (this.stats.has.anchor ? 0.18 : 1) * (p.state === 'dodge' ? 0.5 : 1);
        p.x += push * dt; HC.World.collide(this.world, p, 5);
      }
    }
    if (wd.t > wd.warn + wd.dur) { this.wind = null; this.windT = (m.phase2 ? 6 : 8) + Math.random() * 3; }
  };

  P.updateSmalls = function (dt) {
    var m = this.monster, p = this.player, w = this.world;
    for (var i = this.smalls.length - 1; i >= 0; i--) {
      var s = this.smalls[i];
      s.t += dt;
      if (s.flash > 0) s.flash -= dt * 5;
      if (s.dead) { s.deadT += dt; if (s.deadT > 1) this.smalls.splice(i, 1); continue; }
      if (s.hostile) { this.updateAdd(s, dt); continue; }
      var dm = M.dist(s.x, s.y, m.x, m.y);
      var spd = 18;
      if (s.flee > 0 || (dm < 70 && !m.dead)) {
        s.flee -= dt;
        var away = s.flee > 0 ? M.ang(p.x, p.y, s.x, s.y) : M.ang(m.x, m.y, s.x, s.y);
        s.dir = M.turnTo(s.dir, away, dt * 6); spd = 46;
      } else if (Math.random() < dt * 0.6) s.dir += (Math.random() - 0.5) * 2;
      s.x += Math.cos(s.dir) * spd * dt; s.y += Math.sin(s.dir) * spd * dt;
      if (Math.cos(s.dir) > 0.1) s.face = 1; else if (Math.cos(s.dir) < -0.1) s.face = -1;
      var x0 = s.x, y0 = s.y;
      HC.World.collide(w, s, 5);
      if (s.x !== x0 || s.y !== y0) s.dir += Math.PI * 0.7;
      // nibble
      s.cd -= dt;
      if (s.cd <= 0 && this.huntActive && M.dist(s.x, s.y, p.x, p.y) < 14 && s.flee <= 0) { s.cd = 2.5; p.takeHit(5, s.x, s.y, { kb: 40, atk: 'mob' }); }
    }
    if (this.spec.small && this.huntActive && this.smalls.length < 3 && Math.random() < dt * 0.05) this.spawnSmall();
  };

  P.updateAdd = function (s, dt) {
    var p = this.player, pt = this.partner, w = this.world;
    s.spawnT += dt;
    if (!this.huntActive) { s.hp = 0; s.dead = true; s.deadT = 0; return; }
    var taunt = pt && pt.id === 'shellguard';
    var tg = taunt ? pt : p, d = M.dist(s.x, s.y, tg.x, tg.y);
    var ang = M.ang(s.x, s.y, tg.x, tg.y);
    s.dir = M.turnTo(s.dir, ang, dt * 8);
    var spd = s.spawnT < 0.5 ? 0 : d > 16 ? 58 : 0;
    s.x += Math.cos(s.dir) * spd * dt; s.y += Math.sin(s.dir) * spd * dt;
    s.face = Math.cos(ang) >= 0 ? 1 : -1;
    HC.World.collide(w, s, 5);
    s.cd -= dt;
    if (s.cd <= 0 && d < 18 && s.spawnT > 0.5) {
      s.cd = 1.5; s.lunge = 0.2;
      if (taunt) {
        // nips bounce off the shell, and the turtle bashes back
        this.fx.text(pt.x, pt.y - 22, 'Clang!', '#9ff0c0'); pt.flash = 0.6;
        Audio().play('hit', 1.8);
        this.hitSmall(s, 90); // bites on the shell are fatal for a Frostling
      } else if (p.state !== 'faint') p.takeHit(9 * this.monster.dmgMul, s.x, s.y, { kb: 40, frost: true, pack: true, atk: 'pack' });
    }
    if (s.lunge > 0) s.lunge -= dt;
  };

  P.updateAmbient = function (dt) {
    var g = this.game, b = this.spec.biome, amb = this.ambient;
    var ph2 = b === 'storm' && this.monster.phase2;
    var rate = b === 'forest' ? 3 : b === 'volcano' ? 10 : b === 'snow' ? (this.whiteout ? 40 : 14) : b === 'swamp' ? 4 : b === 'storm' ? (ph2 ? 110 : this.wind ? 46 : 22) + (ph2 && this.wind ? 40 : 0) : 8;
    var cap = (this.whiteout ? 90 : ph2 ? 140 : 40) * (HC.lowFx ? 0.5 : 1);
    // more than one a frame at high rates (a downpour), else the old one-in-a-while roll
    var want = dt * rate * (HC.lowFx ? 0.5 : 1), nSp = Math.floor(want) + (Math.random() < want % 1 ? 1 : 0);
    for (var sp = 0; sp < nSp && amb.length < cap; sp++) {
      if (b === 'forest') amb.push({ x: Math.random() * g.W, y: -4, vx: 8 + Math.random() * 10, vy: 14 + Math.random() * 10, t: 0, life: 9, col: Math.random() < 0.5 ? '#8ac850' : '#e0d070', kind: 'leaf', ph: Math.random() * 6 });
      else if (b === 'volcano') amb.push({ x: Math.random() * g.W, y: g.H + 4, vx: (Math.random() - 0.5) * 10, vy: -(18 + Math.random() * 26), t: 0, life: 8, col: Math.random() < 0.6 ? '#ff9030' : '#ffe060', kind: 'ember', ph: Math.random() * 6 });
      else if (b === 'snow') amb.push({ x: Math.random() * (g.W + 40) - 20, y: -4, vx: (this.whiteout ? -40 : -6) + Math.random() * 14, vy: 16 + Math.random() * 18, t: 0, life: 12, col: Math.random() < 0.7 ? '#ffffff' : '#cfe6ff', kind: 'flake', ph: Math.random() * 6 });
      else if (b === 'swamp') amb.push({ x: Math.random() * g.W, y: g.H * (0.3 + Math.random() * 0.6), vx: (Math.random() - 0.5) * 8, vy: -3 - Math.random() * 4, t: 0, life: 7, col: Math.random() < 0.5 ? '#d8ff70' : '#a0ff90', kind: 'firefly', ph: Math.random() * 6 });
      else if (b === 'storm') {
        var wdir = this.wind ? this.wind.dir : 0;
        if (this.wind && Math.random() < 0.5) amb.push({ x: wdir > 0 ? -10 : g.W + 10, y: Math.random() * g.H, vx: wdir * (220 + Math.random() * 90), vy: 8, t: 0, life: 2, col: 'rgba(220,232,255,0.5)', kind: 'gust', ph: 0 });
        else amb.push({ x: Math.random() * (g.W + 60) - 30, y: -6, vx: -30 + wdir * 60 - (ph2 ? 20 : 0), vy: (ph2 ? 260 : 210) + Math.random() * 60, t: 0, life: 3, col: ph2 ? 'rgba(190,205,245,0.65)' : 'rgba(170,190,235,0.55)', kind: 'rain', ph: 0, gy: ph2 ? g.H * (0.25 + Math.random() * 0.75) : 0 });
      }
      else amb.push({ x: -10, y: Math.random() * g.H, vx: 120 + Math.random() * 80, vy: 6, t: 0, life: 4, col: 'rgba(255,236,190,0.55)', kind: 'sand', ph: 0 });
    }
    for (var i = amb.length - 1; i >= 0; i--) {
      var a = amb[i]; a.t += dt;
      a.x += (a.vx + Math.sin(a.t * 2 + a.ph) * (a.kind === 'leaf' || a.kind === 'flake' ? 14 : a.kind === 'firefly' ? 10 : 4)) * dt; a.y += a.vy * dt;
      // phase-2 drops land somewhere on the arena and splash
      if (a.kind === 'rain' && a.gy && a.y >= a.gy) { a.kind = 'splash'; a.t = 0; a.life = 0.22; a.vx = 0; a.vy = 0; continue; }
      if (a.t > a.life || a.x > g.W + 20 || a.x < -20 || a.y > g.H + 10 || a.y < -10) amb.splice(i, 1);
    }
  };

  P.updateCamera = function (dt) {
    var g = this.game, p = this.player, m = this.monster, w = this.world;
    var fx, fy, zt = 1.5;
    if (this.state === 'intro' && this.stateT < 0.9) { fx = m.x; fy = m.y - 30; zt = 1.35; }
    else {
      var mx = m.x, dx = Math.abs(p.x - mx);
      // vertical: fit the boss (whole sprite, flight included) and the hunter between the HUD
      // and the thumb area; the hunter wins when both can't fit
      var bandTop = 104, bandBot = g.H * 0.8;
      var top = Math.min(m.y - (m.visualHeight ? m.visualHeight() : 60), p.y - HC.HERO.h), bot = Math.max(p.y, m.y) + 8;
      zt = M.clamp(Math.min(g.W / (dx + 110), (bandBot - bandTop) / (bot - top)), 1.05, 1.55);
      var bandC = (bandTop + bandBot) / 2;
      fy = (top + bot) / 2 - (bandC - g.H / 2) / zt;
      fy = M.clamp(fy, p.y + 8 - (bandBot - g.H / 2) / zt, p.y - HC.HERO.h - (bandTop - g.H / 2) / zt);
      fx = M.lerp(p.x, mx, 0.42);
      var vw = g.W / zt;
      fx = M.clamp(fx, p.x - vw * 0.3, p.x + vw * 0.3);
    }
    this.zoom = M.lerp(this.zoom, zt, Math.min(1, dt * 1.8));
    var Z = this.zoom, VW = g.W / Z, VH = g.H / Z;
    var tx = fx - VW / 2, ty = fy - VH * 0.5;
    var pad = w.floor ? 0 : 10;
    var minX = -pad, maxX = w.w - VW + pad, minY = w.floor ? -60 : -pad, maxY = w.h - VH + pad;
    if (maxX < minX) tx = (w.w - VW) / 2; else tx = M.clamp(tx, minX, maxX);
    if (maxY < minY) ty = (w.h - VH) / 2; else ty = M.clamp(ty, minY, maxY);
    var rate = this.state === 'intro' ? 2.5 : 6;
    this.cam.x = M.lerp(this.cam.x, tx, Math.min(1, dt * rate));
    this.cam.y = M.lerp(this.cam.y, ty, Math.min(1, dt * rate));
  };

  // ------------------------------------------------------------ draw
  P.draw = function (ctx) {
    var g = this.game, W = g.W, H = g.H, Z = this.zoom;
    var sh = this.fx.shakeOffset();
    var cx = this.cam.x - sh[0] / Z, cy = this.cam.y - sh[1] / Z;
    var t = this.time, w = this.world;
    ctx.fillStyle = w.floor ? HC.World.FLOOR[w.biome].deep : w.B.sky; ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.scale(Z, Z);
    if (w.floor) {
      var cf = w.cfg;
      if (w.far) {
        // far band (far_<biome>): its bottom edge on the horizon, the floor's faded top over it
        var fr0 = HC.World.farRect(w);
        HC.blit(ctx, w.far, 0, 0, w.far.w, w.far.h, fr0.x - cx, fr0.y - cy, fr0.w, fr0.h);
      } else if (w.art) {
        // far backdrop: top band of the painting, its bottom edge sitting on the horizon
        var ia = w.art, sh2 = ia.h * cf.use, dh = w.w * sh2 / ia.w;
        HC.blit(ctx, ia, 0, 0, ia.w, sh2, -cx, cf.horizon - dh - cy, w.w, dh);
      } else this.drawSkyBand(ctx, w, cx, cy);
      ctx.drawImage(w.floor.c, -cx, w.floor.top - cy, w.w, w.floor.h);
    }
    else { ctx.imageSmoothingEnabled = false; ctx.drawImage(w.bg, -cx, -cy); ctx.imageSmoothingEnabled = true; }
    // lava pool glow
    for (var lp = 0; lp < w.pools.length; lp++) {
      var pl = w.pools[lp];
      ctx.globalAlpha = 0.18 + 0.1 * Math.sin(t * 2 + lp);
      ctx.fillStyle = '#ffb030';
      ctx.beginPath(); ctx.ellipse(pl.x - cx, pl.y - cy, pl.rx * 0.7, pl.ry * 0.6, 0, 0, M.TAU); ctx.fill();
      ctx.globalAlpha = 1;
      if (Math.random() < 0.08) this.fx.add({ x: pl.x + (Math.random() - 0.5) * pl.rx, y: pl.y + (Math.random() - 0.5) * pl.ry, vy: -20, life: 0.8, col: '#ffe060', size: 1, drag: 0 });
    }
    this.drawHazardsGround(ctx, cx, cy, t);
    this.fx.drawGround(ctx, cx, cy);
    this.drawTele(ctx, cx, cy, t);

    // y-sorted entities
    var list = [], self = this, p = this.player, m = this.monster, pt = this.partner;
    var props = w.props, VW = W / Z, VH = H / Z;
    for (var i = 0; i < props.length; i++) {
      var pr = props[i];
      if (!pr.s && !pr.img) continue;
      var prH = pr.img ? pr.h : 70, prW = pr.img ? pr.h * pr.img.aspect / 2 : 50;
      if (pr.x - cx < -prW - 10 || pr.x - cx > VW + prW + 10 || pr.y - cy < -20 || pr.y - cy > VH + prH + 10) continue;
      list.push({ y: pr.y, pr: pr });
    }
    list.push({ y: p.y, fn: function () { p.draw(ctx, cx, cy, t); } });
    list.push({ y: m.y + (m.segs ? -6 : 0), fn: function () { m.draw(ctx, cx, cy, t); } });
    if (pt) list.push({ y: pt.y, fn: function () { pt.draw(ctx, cx, cy, t); } });
    this.smalls.forEach(function (s) { list.push({ y: s.y, fn: function () { self.drawSmall(ctx, s, cx, cy, t); } }); });
    list.sort(function (a, b) { return a.y - b.y; });
    for (var j = 0; j < list.length; j++) {
      var e = list[j];
      if (e.pr && e.pr.img) {
        // a pack prop: see-through while it stands in front of the hunter or the boss
        var pq = e.pr, hw = pq.h * pq.img.aspect / 2, hide = false;
        [p, m].forEach(function (o) { if (o && o.y < pq.y && o.y > pq.y - pq.h && Math.abs(o.x - pq.x) < hw + 8) hide = true; });
        HC.drawActor(ctx, pq.img, pq.x - cx, pq.y - cy, { h: pq.h, flip: pq.flip, alpha: hide ? 0.45 : 1 });
      } else if (e.pr) {
        HC.drawSprite(ctx, e.pr.s, e.pr.x - cx, e.pr.y - cy);
        if (e.pr.vent && Math.random() < 0.06) this.fx.add({ x: e.pr.x, y: e.pr.y - 6, vy: -16, vx: 4, life: 1.6, col: '#6a6070', type: 'smoke', size: 3, drag: 0.3 });
      } else e.fn();
    }
    // ghost the hunter on top when hidden behind the monster
    if (p.y < m.y + 4 && !m.burrowed && Math.abs(p.x - m.x) < 70 && m.y - p.y < 60 && p.state !== 'faint') {
      p.draw(ctx, cx, cy, t, 0.45);
    }
    // arrows + projectiles
    for (var a = 0; a < this.arrows.length; a++) { var ar = this.arrows[a]; HC.drawSprite(ctx, HC.Art.arrow, ar.x - cx, ar.y - cy, ar.ang, false, ar.big ? 2 : 1.5, 1.5); }
    if (HC.DEBUG.hit) {
      ctx.lineWidth = 0.7;
      m.circles().forEach(function (c) { ctx.strokeStyle = c.part.breakHp ? '#ff40ff' : '#ffffff'; ctx.beginPath(); ctx.arc(c.x - cx, c.y - cy, c.r, 0, M.TAU); ctx.stroke(); });
      ctx.strokeStyle = '#00ffff'; ctx.beginPath(); ctx.arc(p.x - cx, p.y - cy, 4, 0, M.TAU); ctx.stroke();
    }
    this.drawHazardsAir(ctx, cx, cy, t);
    this.drawBolts(ctx, cx, cy);
    this.fx.drawTop(ctx, cx, cy);
    this.fx.drawNums(ctx, cx, cy);
    ctx.restore();
    this.drawAmbient(ctx, t);
    // screen flash
    if (this.fx.flash > 0) { ctx.globalAlpha = Math.min(0.6, this.fx.flash); ctx.fillStyle = this.fx.flashCol; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
    if (this.contract.mod === 'fog') this.drawFog(ctx, cx, cy, t);
    if (g.vignette) ctx.drawImage(g.vignette, 0, 0, W, H);
    if (p.state === 'faint') { ctx.globalAlpha = Math.min(0.7, p.t * 0.5); ctx.fillStyle = '#0a1024'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
    this.drawHUD(ctx, t);
    if (this.paused) this.drawPause(ctx);
  };

  // daily fog: sight shrinks to a pool around the hunter; telegraphs glow through on top
  P.drawFog = function (ctx, cx, cy, t) {
    var Z = this.zoom, p = this.player, W = this.game.W, H = this.game.H;
    var sx = (p.x - cx) * Z, sy = (p.y - 14 - cy) * Z, r0 = 46 * Z, r1 = 112 * Z;
    var gr = ctx.createRadialGradient(sx, sy, r0, sx, sy, r1);
    gr.addColorStop(0, 'rgba(206,212,222,0)'); gr.addColorStop(0.55, 'rgba(206,212,222,0.78)'); gr.addColorStop(1, 'rgba(198,204,214,0.97)');
    ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
    // drifting wisps so it reads as fog, not a dark screen
    ctx.globalAlpha = 0.18; ctx.fillStyle = '#ffffff';
    for (var i = 0; i < (HC.lowFx ? 3 : 6); i++) { var wx = ((i * 97 + t * (8 + i * 3)) % (W + 160)) - 80, wy = H * (0.15 + i * 0.14); ctx.beginPath(); ctx.ellipse(wx, wy, 70, 14, 0, 0, M.TAU); ctx.fill(); }
    ctx.globalAlpha = 1;
    ctx.save(); ctx.scale(Z, Z); ctx.globalAlpha = 0.85; this.drawTele(ctx, cx, cy, t); ctx.restore(); ctx.globalAlpha = 1;
    // a dim glow marks the beast's position: it is a big shape in the murk
    var m = this.monster;
    if (!m.dead && !m.burrowed) { var mx = (m.x - cx) * Z, my = (m.y - 24 - cy) * Z; ctx.globalAlpha = 0.22 + 0.08 * Math.sin(t * 3); ctx.fillStyle = m.enraged > 0 ? '#ff5030' : '#5a6478'; ctx.beginPath(); ctx.ellipse(mx, my, 34 * Z, 22 * Z, 0, 0, M.TAU); ctx.fill(); ctx.globalAlpha = 1; }
  };

  P.drawBolts = function (ctx, cx, cy) {
    for (var i = 0; i < this.bolts.length; i++) {
      var b = this.bolts[i], k = b.t / 0.3, R = HC.rng(b.seed + Math.floor(b.t * 30));
      var x = b.x - cx, y = b.y - cy;
      ctx.globalAlpha = 1 - k;
      for (var pass = 0; pass < 2; pass++) {
        ctx.strokeStyle = pass ? '#ffffff' : 'rgba(255,240,120,0.8)'; ctx.lineWidth = pass ? 1 : 3.5; ctx.lineJoin = 'round';
        var R2 = HC.rng(b.seed + Math.floor(b.t * 30));
        ctx.beginPath(); ctx.moveTo(x + 30, y - 220);
        for (var s = 1; s <= 8; s++) ctx.lineTo(x + 30 * (1 - s / 8) + (R2() - 0.5) * 14 * (s < 8 ? 1 : 0), y - 220 + 220 * s / 8);
        ctx.stroke();
      }
      void R;
    }
    ctx.globalAlpha = 1;
  };

  // stand-in backdrop until a biome's painted art lands: sky gradient and layered hills
  P.drawSkyBand = function (ctx, w, cx, cy) {
    var S = HC.World.SKY[w.biome], hz = w.cfg.horizon, top = -200;
    var g = ctx.createLinearGradient(0, top - cy, 0, hz - cy);
    g.addColorStop(0, S[0]); g.addColorStop(0.7, S[1]); g.addColorStop(1, S[2]);
    ctx.fillStyle = g; ctx.fillRect(-cx - 50, top - cy, w.w + 100, hz - top + 4);
    var F = HC.World.FLOOR[w.biome], cols = [F.edge[0], F.edge[1], F.deep];
    for (var l = 0; l < 3; l++) {
      ctx.fillStyle = cols[l]; ctx.globalAlpha = 0.55 + l * 0.2;
      ctx.beginPath(); ctx.moveTo(-cx - 50, hz + 6 - cy);
      for (var x = -50; x <= w.w + 50; x += 10) {
        var yy = hz - 34 + l * 12 + Math.sin(x * 0.021 + l * 2.1) * (10 - l * 2) + Math.sin(x * 0.057 + l) * 4;
        ctx.lineTo(x - cx, yy - cy);
      }
      ctx.lineTo(w.w + 50 - cx, hz + 6 - cy); ctx.closePath(); ctx.fill();
    }
    ctx.globalAlpha = 1;
  };

  P.drawSmall = function (ctx, s, cx, cy, t) {
    var x = s.x - cx, y = s.y - cy;
    HC.softShadow(ctx, x, y, 9, 3, 0.35);
    // life: hops with squash on landing and stretch in the air, a lean into the way it moves,
    // a crouch just before a lunge, a squash when hit
    var vx = s.lx === undefined ? 0 : (s.x - s.lx), vy = s.ly === undefined ? 0 : (s.y - s.ly); s.lx = s.x; s.ly = s.y;
    s.vS = M.lerp(s.vS || 0, M.clamp(Math.sqrt(vx * vx + vy * vy) * 30, 0, 1), 0.2);
    s.leanS = M.lerp(s.leanS || 0, M.clamp(vx * 0.6, -1, 1), 0.2);
    var hw = s.type === 'mossling' ? 6 : s.hostile ? 14 : 12, hp = Math.abs(Math.sin(s.t * hw));
    var hop = s.type === 'mossling' ? hp * 3 : s.hostile ? hp * 2 + (s.lunge > 0 ? 4 : 0) : hp * 0.8;
    hop *= s.dead ? 0 : 0.4 + 0.6 * Math.max(s.vS, s.type === 'mossling' ? 1 : 0);
    var sqL = s.dead ? 1 : 1 + (hp - 0.35) * 0.18 * (0.3 + 0.7 * s.vS) + (s.hostile && s.cd > 0 && s.cd < 0.25 ? -0.12 * (1 - s.cd / 0.25) : 0) - (s.flash > 0 ? 0.08 : 0);
    var rotL = s.dead ? 2.6 : s.leanS * 0.22;
    var al = s.dead ? Math.max(0, 1 - s.deadT) : 1;
    var art = HC.Assets.get('mob_' + s.type), mh = 20, may = 1;
    if (HC.Anim) {
      // pose frames: 'hit' while flashing or dying, else 'move' (js/anim.js)
      if (!s.frames) s.frames = new HC.Anim.Player(s.type);
      var fdt = s.framesLast === undefined ? 0 : Math.max(0, Math.min(0.1, t - s.framesLast)); s.framesLast = t;
      s.frames.set(s.dead || s.flash > 0 ? 'hit' : 'move');
      s.frames.update(fdt);
      var fr = s.frames.frame(), u = fr && HC.Anim.unit(s.type, 20);
      if (u) { art = fr; mh = fr.oh * u; may = s.frames.anchor().foot || 1; }
    }
    if (art) {
      HC.drawActor(ctx, art, x, y - hop, { h: mh, ay: may, flip: s.face < 0, sx: 2 - sqL, sy: sqL, rot: rotL, pivot: 0.4, flash: s.flash, alpha: al });
      return;
    }
    drawCritter(ctx, s, x, y - hop, al, sqL, rotL);
  };

  // clean vector stand-ins for the small monsters until their art lands: round body with a
  // dark outline, one big glossy eye and a type-specific crest, squashing as it hops
  var CRIT = {
    mossling: { body: '#7fd06a', belly: '#d8f2b0', line: '#25502a', crest: '#3f9a46', glow: null },
    cindermite: { body: '#5a3a44', belly: '#ff9a4a', line: '#1e0e14', crest: '#ff6a2a', glow: 'rgba(255,140,40,0.35)' },
    skitter: { body: '#e2b874', belly: '#fff0c8', line: '#5a3a1a', crest: '#b07a40', glow: null },
    frostling: { body: '#cfe6ff', belly: '#ffffff', line: '#2a4a6a', crest: '#7ac0ff', glow: 'rgba(160,220,255,0.35)', pupil: '#c02030' }
  };
  function drawCritter(ctx, s, x, y, al, sq, rot) {
    var C = CRIT[s.type] || CRIT.mossling, f = s.face < 0 ? -1 : 1;
    sq = sq || 1; var rx = 8.5 * (2 - sq), ry = 7 * sq;
    ctx.save(); ctx.globalAlpha *= al; ctx.translate(x, y - ry);
    if (s.dead) ctx.rotate(2.6 * f); else if (rot) ctx.rotate(rot);
    ctx.scale(f, 1);
    if (C.glow) { ctx.fillStyle = C.glow; ctx.beginPath(); ctx.arc(0, 0, rx + 4, 0, M.TAU); ctx.fill(); }
    ctx.lineWidth = 1.2; ctx.strokeStyle = C.line; ctx.lineJoin = 'round';
    // feet / legs
    ctx.fillStyle = C.crest;
    if (s.type === 'skitter') {
      for (var l = -1; l <= 1; l++) { ctx.beginPath(); ctx.moveTo(l * 4, ry * 0.5); ctx.lineTo(l * 6 - 2, ry + 1.5 + Math.sin(s.t * 20 + l) * 1); ctx.stroke(); }
    } else {
      ctx.beginPath(); ctx.ellipse(-4, ry - 1, 3, 2, 0, 0, M.TAU); ctx.ellipse(4, ry - 1, 3, 2, 0, 0, M.TAU); ctx.fill(); ctx.stroke();
    }
    // body
    ctx.fillStyle = C.body; ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, M.TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = C.belly; ctx.beginPath(); ctx.ellipse(1.5, ry * 0.35, rx * 0.6, ry * 0.45, 0, 0, M.TAU); ctx.fill();
    // crest
    ctx.fillStyle = C.crest; ctx.beginPath();
    if (s.type === 'mossling') { ctx.moveTo(-1, -ry + 1); ctx.quadraticCurveTo(-7, -ry - 6, -2, -ry - 7); ctx.quadraticCurveTo(1, -ry - 3, -1, -ry + 1); ctx.moveTo(0, -ry + 1); ctx.quadraticCurveTo(6, -ry - 5, 4, -ry - 7); ctx.quadraticCurveTo(0, -ry - 4, 0, -ry + 1); }
    else if (s.type === 'cindermite' || s.type === 'frostling') { for (var k = -1; k <= 1; k++) { ctx.moveTo(k * 4 - 2, -ry + 2); ctx.lineTo(k * 4, -ry - 4 - (k === 0 ? 2 : 0) - Math.sin(s.t * 18 + k) * 1); ctx.lineTo(k * 4 + 2, -ry + 2); } }
    else { ctx.moveTo(-6, -ry + 3); ctx.quadraticCurveTo(0, -ry - 4, 6, -ry + 3); ctx.closePath(); }
    ctx.fill(); ctx.stroke();
    // eye
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.ellipse(3.5, -1.5, 3, 3.4, 0, 0, M.TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = C.pupil || '#1a1a2e'; ctx.beginPath(); ctx.ellipse(4.3, -1.2, 1.8, 2.3, 0, 0, M.TAU); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(4.9, -2.3, 0.8, 0, M.TAU); ctx.fill();
    if (s.flash > 0) { ctx.globalAlpha *= Math.min(1, s.flash * 3); ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.ellipse(0, 0, rx + 1, ry + 1, 0, 0, M.TAU); ctx.fill(); }
    ctx.restore();
  }

  // bright: a deeper red that darkens light ground instead of vanishing into it
  function teleFill(ctx, active, prog, t, bright) {
    if (bright) return active ? 'rgba(255,230,170,0.55)' : 'rgba(190,24,12,' + (0.16 + prog * 0.12).toFixed(3) + ')';
    return active ? 'rgba(255,220,150,0.5)' : 'rgba(255,48,32,' + (0.12 + prog * 0.1).toFixed(3) + ')';
  }
  // biomes whose ground is light or busy enough to swallow a red warning: telegraphs get a
  // dark rim under their bright edge there (a faint one elsewhere)
  var BRIGHT_GROUND = { desert: 1, snow: 1, forest: 1 };
  P.drawShape = function (ctx, s, cx, cy, t) {
    var x = Math.round(s.x - cx), y = Math.round(s.y - cy), prog = s.prog || 0, act = !!s.active;
    var bright = !!(this.world && BRIGHT_GROUND[this.world.biome]);
    var blink = (Math.floor(t * 12) % 2) ? 0.95 : 0.6;
    var edge = s.roar ? 'rgba(255,255,255,' + blink * 0.6 + ')' : 'rgba(255,90,60,' + blink + ')';
    var core = s.roar ? 'rgba(255,255,255,0.12)' : bright ? 'rgba(200,30,15,0.38)' : 'rgba(255,70,40,0.34)';
    ctx.lineWidth = 1;
    if (s.type === 'multi') { var self = this; s.list.forEach(function (l) { l.prog = prog; l.active = act; self.drawShape(ctx, l, cx, cy, t); }); return; }
    ctx.fillStyle = s.roar ? 'rgba(255,255,255,0.06)' : teleFill(ctx, act, prog, t, bright);
    ctx.strokeStyle = edge;
    ctx.beginPath();
    if (s.type === 'circle') ctx.arc(x, y, s.r, 0, M.TAU);
    else if (s.type === 'ring') { ctx.arc(x, y, s.r1, 0, M.TAU); ctx.arc(x, y, s.r0, 0, M.TAU, true); }
    else if (s.type === 'cone') { ctx.moveTo(x, y); ctx.arc(x, y, s.r, s.ang - s.spread / 2, s.ang + s.spread / 2); ctx.closePath(); }
    else if (s.type === 'line') {
      var c = Math.cos(s.ang), sn = Math.sin(s.ang), hw = s.w / 2;
      ctx.moveTo(x - c * hw - sn * hw, y - sn * hw + c * hw);
      ctx.lineTo(x - c * hw + sn * hw, y - sn * hw - c * hw);
      ctx.lineTo(x + c * s.len + sn * hw, y + sn * s.len - c * hw);
      ctx.lineTo(x + c * s.len - sn * hw, y + sn * s.len + c * hw);
      ctx.closePath();
    }
    ctx.fill();
    // dark rim first, then the blinking bright edge on top of it
    var la = ctx.globalAlpha;
    ctx.strokeStyle = s.roar ? 'rgba(20,24,40,1)' : 'rgba(60,8,4,1)';
    ctx.globalAlpha = la * (bright ? 0.62 : 0.22); ctx.lineWidth = bright ? 2.6 : 2; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.globalAlpha = la; ctx.strokeStyle = edge; ctx.lineWidth = bright ? 1.2 : 1; ctx.stroke();
    if (act) return;
    // progress fill
    ctx.fillStyle = core;
    ctx.beginPath();
    if (s.type === 'circle') ctx.arc(x, y, Math.max(0.5, s.r * prog), 0, M.TAU);
    else if (s.type === 'cone') { ctx.moveTo(x, y); ctx.arc(x, y, Math.max(0.5, s.r * prog), s.ang - s.spread / 2, s.ang + s.spread / 2); ctx.closePath(); }
    else if (s.type === 'line') {
      var c2 = Math.cos(s.ang), s2 = Math.sin(s.ang), hw2 = s.w / 2, L = s.len * prog;
      ctx.moveTo(x - s2 * hw2, y + c2 * hw2); ctx.lineTo(x + s2 * hw2, y - c2 * hw2);
      ctx.lineTo(x + c2 * L + s2 * hw2, y + s2 * L - c2 * hw2); ctx.lineTo(x + c2 * L - s2 * hw2, y + s2 * L + c2 * hw2); ctx.closePath();
    }
    ctx.fill();
    if (bright) { ctx.strokeStyle = 'rgba(60,8,4,0.35)'; ctx.lineWidth = 0.8; ctx.stroke(); }
  };
  P.drawTele = function (ctx, cx, cy, t) {
    var m = this.monster;
    if (m.tele && !m.dead) this.drawShape(ctx, m.tele, cx, cy, t);
    for (var i = 0; i < this.hazards.length; i++) {
      var h = this.hazards[i];
      // showAt: a second wave stays hidden until the first one has struck
      if (h.kind === 'blast' && !(h.showAt && h.t < h.showAt)) this.drawShape(ctx, { type: 'circle', x: h.x, y: h.y, r: h.r, prog: h.showAt ? (h.t - h.showAt) / (h.delay - h.showAt) : h.t / h.delay }, cx, cy, t);
    }
  };
  P.drawHazardsGround = function (ctx, cx, cy, t) {
    for (var i = 0; i < this.hazards.length; i++) {
      var h = this.hazards[i], hx = h.x - cx, hy = h.y - cy;
      if (h.drawG) { h.drawG(ctx, h, cx, cy, t); continue; }
      if (h.kind === 'thorn') {
        var ta = Math.min(1, (h.life - h.t) * 2, h.t * 4);
        ctx.globalAlpha = 0.55 * ta; ctx.fillStyle = '#3e5a1e'; ctx.beginPath(); ctx.ellipse(hx, hy, h.r, h.r * 0.7, 0, 0, M.TAU); ctx.fill();
        ctx.globalAlpha = ta; ctx.strokeStyle = '#c8d878'; ctx.lineWidth = 0.9; ctx.lineCap = 'round';
        var R = HC.rng((h.x * 7 + h.y * 13) | 0);
        for (var q = 0; q < 9; q++) { var qa = R() * M.TAU, qd = R() * h.r * 0.8, qx = hx + Math.cos(qa) * qd, qy = hy + Math.sin(qa) * qd * 0.7; ctx.beginPath(); ctx.moveTo(qx - 2, qy); ctx.lineTo(qx, qy - 5 - R() * 3); ctx.lineTo(qx + 2, qy); ctx.stroke(); }
        ctx.globalAlpha = 1; continue;
      }
      if (h.kind === 'sand') {
        var sa = Math.min(1, (h.life - h.t) * 2, h.t * 3);
        var gr = ctx.createRadialGradient(hx, hy, 0, hx, hy, h.r);
        gr.addColorStop(0, 'rgba(110,70,30,' + (0.75 * sa).toFixed(3) + ')'); gr.addColorStop(0.5, 'rgba(170,120,60,' + (0.45 * sa).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(230,190,120,0)');
        ctx.save(); ctx.translate(hx, hy); ctx.scale(1, 0.62); ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(0, 0, h.r, 0, M.TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(255,236,190,' + (0.5 * sa).toFixed(3) + ')'; ctx.lineWidth = 0.8;
        for (var sp = 0; sp < 3; sp++) { ctx.beginPath(); ctx.arc(0, 0, h.r * (0.3 + sp * 0.22), t * 2 + sp, t * 2 + sp + 2.2); ctx.stroke(); }
        ctx.restore(); continue;
      }
      if (h.kind === 'ice' || h.kind === 'acid') {
        var ia = Math.min(1, (h.life - h.t) * 1.5, h.t * 5), ice = h.kind === 'ice';
        ctx.save(); ctx.translate(hx, hy); ctx.scale(1, 0.62);
        ctx.globalAlpha = ia * (ice ? 0.75 : 0.7);
        ctx.fillStyle = ice ? '#cfeaff' : '#7aa83a';
        var Rr = HC.rng(h.seed || 1);
        ctx.beginPath();
        for (var q2 = 0; q2 <= 10; q2++) { var qa2 = q2 / 10 * M.TAU, qr = h.r * (0.85 + Rr() * 0.25); if (q2 === 0) ctx.moveTo(Math.cos(qa2) * qr, Math.sin(qa2) * qr); else ctx.lineTo(Math.cos(qa2) * qr, Math.sin(qa2) * qr); }
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = ice ? '#ffffff' : '#c8f050'; ctx.lineWidth = 1; ctx.globalAlpha = ia * 0.8; ctx.stroke();
        ctx.fillStyle = ice ? 'rgba(255,255,255,0.7)' : 'rgba(220,255,120,0.6)';
        if (ice) { ctx.beginPath(); ctx.ellipse(-h.r * 0.3, -h.r * 0.25, h.r * 0.35, h.r * 0.12, -0.3, 0, M.TAU); ctx.fill(); }
        else for (var bb = 0; bb < 3; bb++) { var bp = (t * 0.8 + bb * 0.37) % 1; ctx.globalAlpha = ia * (1 - bp); ctx.beginPath(); ctx.arc(Math.cos(bb * 2.1) * h.r * 0.5, Math.sin(bb * 2.1) * h.r * 0.5, 1 + bp * 3, 0, M.TAU); ctx.stroke(); }
        ctx.restore(); ctx.globalAlpha = 1; continue;
      }
      if (h.kind === 'vent') {
        ctx.fillStyle = '#2a1c20'; ctx.beginPath(); ctx.ellipse(hx, hy, 12, 6, 0, 0, M.TAU); ctx.fill();
        var vg = 0.5 + 0.5 * Math.sin(t * 3 + i);
        ctx.fillStyle = 'rgba(255,' + (120 + vg * 80 | 0) + ',40,0.9)'; ctx.beginPath(); ctx.ellipse(hx, hy, 7, 3, 0, 0, M.TAU); ctx.fill();
        continue;
      }
      if (h.kind !== 'zone') continue;
      var a = Math.min(1, (h.life - h.t) * 2);
      ctx.globalAlpha = 0.35 * a;
      ctx.fillStyle = '#ff5010';
      ctx.beginPath(); ctx.ellipse(Math.round(h.x - cx), Math.round(h.y - cy), h.r, h.r * 0.75, 0, 0, M.TAU); ctx.fill();
      ctx.globalAlpha = 0.5 * a;
      ctx.fillStyle = '#ffd040';
      ctx.beginPath(); ctx.ellipse(Math.round(h.x - cx), Math.round(h.y - cy), h.r * (0.4 + 0.1 * Math.sin(t * 9 + i)), h.r * 0.3, 0, 0, M.TAU); ctx.fill();
      ctx.globalAlpha = 1;
    }
  };
  P.drawHazardsAir = function (ctx, cx, cy, t) {
    for (var i = 0; i < this.hazards.length; i++) {
      var h = this.hazards[i];
      if (h.drawA) { h.drawA(ctx, h, cx, cy, t); continue; }
      if (h.kind === 'blast' && h.from) {
        var k = M.clamp(h.t / h.delay, 0, 1);
        var x = M.lerp(h.from.x, h.x, k), y = M.lerp(h.from.y, h.y, k) - Math.sin(k * Math.PI) * 50;
        var r = 3 + k * 2;
        ctx.fillStyle = h.acid ? '#4a7a20' : '#ff5010'; ctx.beginPath(); ctx.arc(Math.round(x - cx), Math.round(y - cy), r + 1, 0, M.TAU); ctx.fill();
        ctx.fillStyle = h.acid ? '#d8ff60' : '#ffe060'; ctx.beginPath(); ctx.arc(Math.round(x - cx), Math.round(y - cy), r - 1, 0, M.TAU); ctx.fill();
        if (Math.random() < 0.6) this.fx.add({ x: x, y: y, life: 0.3, col: h.acid ? '#b8e050' : '#ff9030', type: 'smoke', size: 2 });
      } else if (h.kind === 'spire') {
        // ice spire: shoots up, then crumbles
        var sk = h.t / h.life, sh = h.r * 1.7 * (sk < 0.12 ? sk / 0.12 : 1 - (sk - 0.12) * 0.7), sx0 = h.x - cx, sy0 = h.y - cy;
        ctx.globalAlpha = Math.min(1, (h.life - h.t) * 4);
        var SPK = [[-0.45, 0.6, -0.25], [0, 1, 0], [0.42, 0.7, 0.2]];
        for (var si = 0; si < 3; si++) {
          var sp = SPK[si], bx = sx0 + sp[0] * h.r, ht = sh * sp[1], lean = sp[2] * ht * 0.3, wd = h.r * 0.28;
          ctx.fillStyle = '#9fd2ff'; ctx.beginPath(); ctx.moveTo(bx - wd, sy0); ctx.lineTo(bx + lean, sy0 - ht); ctx.lineTo(bx + wd, sy0); ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#f2fbff'; ctx.beginPath(); ctx.moveTo(bx - wd * 0.2, sy0); ctx.lineTo(bx + lean, sy0 - ht); ctx.lineTo(bx + wd, sy0); ctx.closePath(); ctx.fill();
          ctx.strokeStyle = '#3a6a9a'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(bx - wd, sy0); ctx.lineTo(bx + lean, sy0 - ht); ctx.lineTo(bx + wd, sy0); ctx.stroke();
        }
        ctx.globalAlpha = 1;
      } else if (h.kind === 'proj') {
        var px = Math.round(h.x - cx), py = Math.round(h.y - cy - (h.z || 0));
        ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(Math.round(h.x - cx), Math.round(h.y - cy), h.r * 0.8, 2, 0, 0, M.TAU); ctx.fill();
        ctx.fillStyle = '#8a6a3a'; ctx.beginPath(); ctx.arc(px, py, h.r * 0.8, 0, M.TAU); ctx.fill();
        ctx.fillStyle = h.col; ctx.beginPath(); ctx.arc(px - 1, py - 1, h.r * 0.55, 0, M.TAU); ctx.fill();
      }
    }
  };

  P.drawAmbient = function (ctx, t) {
    var amb = this.ambient;
    for (var i = 0; i < amb.length; i++) {
      var a = amb[i], x = Math.round(a.x), y = Math.round(a.y);
      ctx.fillStyle = a.col;
      if (a.kind === 'leaf') { ctx.fillRect(x, y, 2, 1); if (Math.sin(a.t * 5 + a.ph) > 0) ctx.fillRect(x + 1, y + 1, 1, 1); }
      else if (a.kind === 'flake') { ctx.globalAlpha = 0.85; ctx.fillRect(x, y, 1.5, 1.5); ctx.globalAlpha = 1; }
      else if (a.kind === 'firefly') { ctx.globalAlpha = Math.max(0, Math.sin(a.t * 3 + a.ph)) * Math.min(1, (a.life - a.t)); ctx.fillRect(x, y, 1.5, 1.5); ctx.globalAlpha *= 0.25; ctx.beginPath(); ctx.arc(x + 0.75, y + 0.75, 3, 0, M.TAU); ctx.fill(); ctx.globalAlpha = 1; }
      else if (a.kind === 'ember') { ctx.globalAlpha = 0.6 + 0.4 * Math.sin(a.t * 8 + a.ph); ctx.fillRect(x, y, 1, 1); ctx.globalAlpha = 1; }
      else if (a.kind === 'rain') { ctx.strokeStyle = a.col; ctx.lineWidth = 0.7; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - a.vx * 0.025, y - a.vy * 0.025); ctx.stroke(); }
      else if (a.kind === 'gust') { ctx.fillRect(x, y, 14, 0.8); }
      else if (a.kind === 'splash') { var sk = a.t / a.life; ctx.strokeStyle = 'rgba(200,215,250,' + (0.7 * (1 - sk)).toFixed(3) + ')'; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.ellipse(x, y, 1 + sk * 3.5, 0.5 + sk * 1.2, 0, 0, M.TAU); ctx.stroke(); }
      else { ctx.fillRect(x, y, 6, 1); }
    }
    if (this.spec.biome === 'forest') {
      // canvas sizes are whole numbers and game.W isn't: compare rounded, or this rebuilds every frame
      // (a fresh canvas 60 times a second, which iOS Safari frees too slowly and then draws blank)
      var rw = Math.ceil(this.game.W), rh = Math.ceil(this.game.H);
      if (!this.rays || this.rays.width !== rw || this.rays.height !== rh) this.rays = makeRays(rw, rh);
      ctx.globalAlpha = 0.3 + 0.1 * Math.sin(t * 0.7);
      ctx.drawImage(this.rays, 0, 0);
      ctx.globalAlpha = 1;
    } else if (this.spec.biome === 'volcano') {
      var gr = ctx.createLinearGradient(0, this.game.H * 0.55, 0, this.game.H);
      gr.addColorStop(0, 'rgba(255,60,10,0)'); gr.addColorStop(1, 'rgba(255,70,10,' + (0.16 + 0.04 * Math.sin(t * 1.5)).toFixed(3) + ')');
      ctx.fillStyle = gr; ctx.fillRect(0, 0, this.game.W, this.game.H);
    } else if (this.spec.biome === 'snow') {
      ctx.fillStyle = 'rgba(200,225,255,' + (0.08 + 0.02 * Math.sin(t * 0.8)).toFixed(3) + ')';
      ctx.fillRect(0, 0, this.game.W, this.game.H);
    } else if (this.spec.biome === 'storm') {
      var ph2 = this.monster.phase2;
      ctx.fillStyle = 'rgba(30,40,90,' + ((ph2 ? 0.22 : 0.14) + 0.03 * Math.sin(t * 0.5)).toFixed(3) + ')';
      ctx.fillRect(0, 0, this.game.W, this.game.H);
      // flashes follow the Shake & flashes setting; a strike near you is a sharp white-gold pop
      var flashOn = !HC.Settings || HC.Settings.get('shake'), fk = HC.lowFx ? 0.5 : 1;
      if (flashOn && this.skyFlash > 0) { ctx.fillStyle = 'rgba(230,236,255,' + (Math.max(0, this.skyFlash) * 0.22 * fk).toFixed(3) + ')'; ctx.fillRect(0, 0, this.game.W, this.game.H); }
      if (flashOn && this.boltFlash > 0) { ctx.fillStyle = 'rgba(255,250,215,' + (Math.min(1, this.boltFlash) * 0.32 * fk).toFixed(3) + ')'; ctx.fillRect(0, 0, this.game.W, this.game.H); }
      if (this.wind && this.wind.t < this.wind.warn + this.wind.dur) {
        // the gust's side of the screen: a pulsing arrow chip
        var wl = this.wind.dir > 0, ax = wl ? 6 : this.game.W - 6, ay = this.game.H * 0.42, pu = 0.6 + 0.4 * Math.sin(t * 12);
        ctx.globalAlpha = pu; ctx.fillStyle = '#e8f0ff';
        ctx.beginPath(); ctx.moveTo(ax + (wl ? 10 : -10), ay); ctx.lineTo(ax, ay - 7); ctx.lineTo(ax, ay + 7); ctx.fill();
        ctx.globalAlpha = 1;
      }
    } else if (this.spec.biome === 'swamp') {
      var gs = ctx.createLinearGradient(0, this.game.H * 0.5, 0, this.game.H);
      gs.addColorStop(0, 'rgba(120,160,100,0)'); gs.addColorStop(1, 'rgba(150,190,120,' + (0.16 + 0.04 * Math.sin(t * 0.6)).toFixed(3) + ')');
      ctx.fillStyle = gs; ctx.fillRect(0, 0, this.game.W, this.game.H);
    } else {
      ctx.fillStyle = 'rgba(255,220,150,' + (0.06 + 0.02 * Math.sin(t)).toFixed(3) + ')';
      ctx.fillRect(0, 0, this.game.W, this.game.H);
    }
  };
  function makeRays(W, H) {
    var c = HC.makeCanvas(W, H), x = c.ctx;
    for (var i = 0; i < 4; i++) {
      var sx = W * (0.1 + i * 0.3);
      var gr = x.createLinearGradient(sx, 0, sx - H * 0.5, H);
      gr.addColorStop(0, 'rgba(255,250,200,0.16)'); gr.addColorStop(1, 'rgba(255,250,200,0)');
      x.fillStyle = gr;
      x.beginPath(); x.moveTo(sx, 0); x.lineTo(sx + 14 + i * 4, 0); x.lineTo(sx + 14 + i * 4 - H * 0.5, H); x.lineTo(sx - H * 0.5, H); x.closePath(); x.fill();
    }
    return c;
  }

  // ------------------------------------------------------------ HUD
  P.drawHUD = function (ctx, t) {
    var g = this.game, W = g.W, H = g.H, sf = g.safe, p = this.player, m = this.monster, U = HC.UI, Fn = F();
    var x0 = sf.l + 4, y0 = sf.t + 4;
    // player panel: portrait + HP + stamina
    U.window(ctx, x0 + 10, y0 + 2, 118, 26, { alpha: 0.92 });
    U.portrait(ctx, x0 + 13, y0 + 15, 13, t);
    var hpF = p.hp / p.maxHp;
    U.bar(ctx, x0 + 30, y0 + 7, 76, 6, hpF, hpF > 0.5 ? '#46e08a' : hpF > 0.25 ? '#ffc838' : '#ff4a5a', p.hpLag / p.maxHp, { lagCol: '#ff8a90' });
    if (p.shield > 0) U.bar(ctx, x0 + 30, y0 + 7, 76 * Math.min(1, p.shield / p.maxHp * 2), 2, 1, '#bfffe0');
    U.bar(ctx, x0 + 30, y0 + 17, 76 * (p.maxStam / 100), 3.5, p.stam / p.maxStam, '#ffd84a');
    Fn.draw(ctx, String(Math.ceil(p.hp)), x0 + 110, y0 + 5, { color: '#ffffff', scale: 0.85 });
    for (var i = 0; i < 3; i++) Fn.draw(ctx, '^', x0 + 109 + i * 6, y0 + 15, { color: i < 3 - p.faints ? '#ff6f8a' : 'rgba(150,160,190,0.5)', scale: 0.7 });
    if (p.burnT > 0) U.chip(ctx, x0 + 30, y0 + 30, 'BURNING - roll!', '#ffa060', { scale: 0.75 });
    else if (p.chillT > 0) U.chip(ctx, x0 + 30, y0 + 30, p.onIce ? 'ON ICE - slippery!' : 'CHILLED - slower', '#a8dcff', { scale: 0.75 });
    // partner badge
    if (this.partner) this.partner.drawBadge(ctx, x0 + 140, y0 + 15, 10);
    // timer + pause
    var b = this.buttons();
    Fn.draw(ctx, HC.fmtTime(this.huntTime), b.pause.x - 6, y0 + 4, { color: '#ffffff', align: 'right', outline: 'rgba(10,20,50,0.8)' });
    U.window(ctx, b.pause.x, b.pause.y, b.pause.w, b.pause.h, { r: 4, noInner: true });
    ctx.fillStyle = '#ffffff'; ctx.fillRect(b.pause.x + 4, b.pause.y + 3.5, 1.8, 6); ctx.fillRect(b.pause.x + 7.4, b.pause.y + 3.5, 1.8, 6);
    // monster bar
    if (this.state !== 'intro' || this.stateT > 1.8) {
      var mw = Math.min(180, W - 40), mx = (W - mw) / 2, my = y0 + 40;
      Fn.draw(ctx, m.name + (this.contract.tempered ? ' (T)' : ''), mx, my, { color: m.enraged > 0 ? '#ff8a70' : '#ffffff', outline: 'rgba(10,20,50,0.85)', scale: 0.9 });
      var tag = m.state === 'dead' ? ['SLAIN', '#ffe27a'] : m.spec.wardTag && m.spec.wardTag(m) ? ['PACK WARD', '#bfe6ff'] : m.enraged > 0 ? ['ENRAGED', '#ff6a50'] : m.tired > 0 ? ['TIRED', '#9fe6ff'] : m.slowT > 0 ? ['SLOWED', '#bff4ff'] : null;
      if (tag) Fn.draw(ctx, tag[0], mx + mw, my, { color: tag[1], outline: 'rgba(10,20,50,0.85)', align: 'right', scale: 0.85 });
      U.bar(ctx, mx, my + 10, mw, 4.5, m.hp / m.maxHp, m.enraged > 0 ? '#ff5a3a' : '#e8405a', m.hpLag / m.maxHp, { lagCol: '#ffe0a0' });
      var px = mx;
      m.parts.forEach(function (pt) {
        if (!pt.breakHp) return;
        px += U.chip(ctx, px, my + 17, (pt.broken ? '\u2713 ' : '') + pt.name, pt.broken ? '#ffe27a' : 'rgba(200,210,240,0.75)', { scale: 0.68 }) + 3;
      });
    }
    // potion / carve button
    var pb = b.potion, carve = this.state === 'carve';
    var near = carve && M.dist(p.x, p.y, m.x, m.y) < 56;
    ctx.fillStyle = 'rgba(8,16,40,0.45)'; ctx.beginPath(); ctx.arc(pb.x, pb.y + 1.5, pb.r + 2, 0, M.TAU); ctx.fill();
    var gr = ctx.createLinearGradient(0, pb.y - pb.r, 0, pb.y + pb.r);
    gr.addColorStop(0, carve ? (near ? '#ffd45a' : '#c8a050') : '#6fd8ff'); gr.addColorStop(1, carve ? '#ff8a3a' : '#2a62d8');
    ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(pb.x, pb.y, pb.r, 0, M.TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.beginPath(); ctx.ellipse(pb.x, pb.y - pb.r * 0.45, pb.r * 0.7, pb.r * 0.35, 0, 0, M.TAU); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.arc(pb.x, pb.y, pb.r - 0.5, 0, M.TAU); ctx.stroke();
    if (carve) {
      HC.drawSprite(ctx, HC.Art.icon('knife', null), pb.x, pb.y - 3, 0, false, 1.5, 1.5);
      Fn.draw(ctx, 'CARVE ' + this.carvesLeft, pb.x, pb.y + 8, { color: '#ffffff', align: 'center', outline: 'rgba(60,20,0,0.8)', scale: 0.75 });
    } else {
      HC.drawSprite(ctx, HC.Art.icon('potion', null), pb.x, pb.y - 1, 0, false, 1.9, 1.9, p.potions ? null : { alpha: 0.35 });
      Fn.draw(ctx, 'x' + p.potions, pb.x + pb.r - 6, pb.y + pb.r - 9, { color: p.potions ? '#ffffff' : '#ff8080', align: 'center', outline: 'rgba(10,20,50,0.9)', scale: 0.85 });
    }
    // joystick
    var gs = this.gest;
    if (gs && (gs.mode === 'stick' || gs.mode === 'charge')) {
      var sc = gs.scale, ax = gs.ax * sc, ay = gs.ay * sc;
      ctx.fillStyle = 'rgba(255,255,255,0.10)'; ctx.beginPath(); ctx.arc(ax, ay, G_STICK * sc, 0, M.TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 0.9; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath(); ctx.arc(gs.x * sc, gs.y * sc, 7, 0, M.TAU); ctx.fill();
    }
    // charge meter
    if (p.state === 'charge') {
      var lv = p.mv.charge.levels, mx2 = p.mv.charge.max, Z = this.zoom;
      var ccx = (p.x - this.cam.x) * Z, ccy = (p.y - this.cam.y) * Z - 82;
      for (var c = 0; c < mx2; c++) {
        var filled = p.chargeT >= lv[c], part = M.clamp((p.chargeT - (c ? lv[c - 1] : 0)) / (lv[c] - (c ? lv[c - 1] : 0)), 0, 1);
        var bx = ccx - mx2 * 6 + c * 12;
        U.bar(ctx, bx, ccy, 10, 3.5, filled ? 1 : part, filled ? (c === mx2 - 1 ? '#ffe060' : '#9fe6ff') : '#7a88b0');
      }
    }
    // toasts
    var ty = y0 + 66;
    this.toasts.forEach(function (tt, k) {
      var a = Math.min(1, (tt.life - tt.t) * 3, tt.t * 8);
      ctx.globalAlpha = a;
      Fn.draw(ctx, tt.text, W / 2, ty + k * 11, { color: tt.col, outline: 'rgba(10,20,50,0.85)', align: 'center', scale: 0.9 });
      ctx.globalAlpha = 1;
    });
    // banners
    this.banners.forEach(function (bn, k) {
      var kk = bn.t / bn.life, slide = kk < 0.12 ? (1 - kk / 0.12) : kk > 0.85 ? -(kk - 0.85) / 0.15 : 0;
      var bw = Fn.width(bn.text, 1.6) + 28, bx2 = W / 2 - bw / 2 + slide * W * 0.6, by2 = H * 0.3 + k * 28;
      U.window(ctx, bx2, by2, bw, 22, { alpha: 0.92, r: 11 });
      Fn.draw(ctx, bn.text, bx2 + bw / 2, by2 + 4.5, { color: bn.col, align: 'center', scale: 1.6, outline: 'rgba(10,20,50,0.6)' });
    });
    // intro card with the hunter's line
    if (this.state === 'intro' && this.stateT > 0.4) {
      var k2 = M.clamp((this.stateT - 0.4) * 3, 0, 1) * M.clamp((2.6 - this.stateT) * 3, 0, 1);
      ctx.globalAlpha = k2;
      var cw = Math.min(W - 20, 210), cxx = (W - cw) / 2, cyy = H * 0.42;
      var thr = (HC.Data.threats[this.contract.monster] || []).concat(this.contract.mod ? [HC.Data.modThreat[this.contract.mod]] : []).map(function (x) { return x.tag; });
      U.window(ctx, cxx, cyy, cw, thr.length ? 49 : 38);
      Fn.draw(ctx, this.spec.name, W / 2, cyy + 6, { color: '#ffe27a', align: 'center', scale: 1.15 });
      Fn.draw(ctx, this.spec.title, W / 2, cyy + 19, { color: '#bfe0ff', align: 'center', scale: 0.85 });
      UIStarsCentered(ctx, this.contract.stars, W / 2, cyy + 29);
      if (thr.length) Fn.draw(ctx, 'Watch for: ' + thr.join(' \u00b7 '), W / 2, cyy + 38, { color: '#ffb898', align: 'center', scale: 0.72 });
      U.dialogue(ctx, cxx, cyy + (thr.length ? 57 : 46), cw, this.introLine(), { name: 'You' });
      ctx.globalAlpha = 1;
    }
    // training prompts
    var tst = this.tutStep();
    if (tst && this.state === 'hunt' && (tst.id !== 'finish' || this.tut.t < 4)) {
      var tu = this.tut, ttl = tst.id === 'tap' ? 'TAP for ' + p.mv.special.name : tst.text;
      var pop = Math.min(1, tu.t * 5), tw = Math.min(W - 24, 220), th = 40, tx = (W - tw) / 2, tyy = H * 0.6 + (1 - pop) * 12;
      ctx.globalAlpha = pop;
      U.window(ctx, tx, tyy, tw, th, { alpha: 0.9 });
      Fn.draw(ctx, ttl, W / 2, tyy + 6, { color: '#ffe27a', align: 'center', scale: 1.05, outline: 'rgba(10,20,50,0.6)' });
      U.para(ctx, tst.sub, tx + 8, tyy + 19, tw - 16, '#d8e4ff', 9, 0.75);
      for (var di = 0; di < TUT.length - 1; di++) { ctx.fillStyle = di < tu.step ? '#8cffc8' : di === tu.step ? '#ffe27a' : 'rgba(200,210,240,0.35)'; ctx.beginPath(); ctx.arc(W / 2 + (di - (TUT.length - 2) / 2) * 8, tyy + th + 5, 2, 0, M.TAU); ctx.fill(); }
      ctx.globalAlpha = 1;
      if (tst.id === 'dodge' && this.timeScale < 0.5) Fn.draw(ctx, 'FLICK!', W / 2, H * 0.48, { color: Math.floor(this.time * 8) % 2 ? '#ffffff' : '#ffe27a', align: 'center', scale: 2.2, outline: 'rgba(10,20,50,0.8)' });
      if (tst.id === 'potion') {
        var dir = HC.Settings.get('lefty') ? -1 : 1, bob = Math.sin(this.time * 6) * 4, ax = b.potion.x - dir * (b.potion.r + 14) + bob, ay = b.potion.y;
        ctx.fillStyle = '#ffe27a'; ctx.strokeStyle = 'rgba(10,20,50,0.8)'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(ax + dir * 10, ay); ctx.lineTo(ax - dir * 2, ay - 8); ctx.lineTo(ax - dir * 2, ay - 3); ctx.lineTo(ax - dir * 14, ay - 3); ctx.lineTo(ax - dir * 14, ay + 3); ctx.lineTo(ax - dir * 2, ay + 3); ctx.lineTo(ax - dir * 2, ay + 8); ctx.closePath(); ctx.fill(); ctx.stroke();
      }
    }
    if (this.state === 'carve' && this.carvesLeft > 0) {
      Fn.draw(ctx, 'Tap CARVE to harvest materials', W / 2, H - sf.b - 76, { color: '#ffe27a', outline: 'rgba(10,20,50,0.85)', align: 'center' });
    }
  };
  P.introLine = function () {
    var pid = this.partner ? this.partner.id : null, sp = this.spec.id, D = HC.Data;
    if (pid && D.isBest(pid, sp)) return 'Good call bringing ' + D.partners[pid].name + ' for this one. Stay sharp!';
    if (this.contract.tempered) return 'A tempered one... watch for new tricks.';
    return { grawl: 'Watch for the quills when it hunches up.', vharrok: "Don't stand in the fire. Roll if I catch alight!", dunemaw: 'When the sand moves, keep moving.', brambling: 'A young one. Good place to learn.', rimetusk: 'Thin the pack first, and mind the ice.', hydra: 'Cut a head, then burn the stump. Fast.', thundercrest: 'Its roar pulls at steel. Roll out of the ring!' }[sp] || "Let's do this.";
  };
  function UIStarsCentered(ctx, n, x, y) { HC.UI.stars(ctx, n, Math.round(x - n * 3.5), y); }

  P.drawPause = function (ctx) {
    var g = this.game, W = g.W, H = g.H, U = HC.UI;
    ctx.fillStyle = 'rgba(10,20,50,0.55)'; ctx.fillRect(0, 0, W, H);
    U.begin();
    var w = 150, h = 112, x = Math.round((W - w) / 2), y = Math.round((H - h) / 2);
    U.window(ctx, x, y, w, h);
    F().draw(ctx, 'PAUSED', W / 2, y + 8, { align: 'center', color: '#ffe860' });
    U.button(ctx, 'resume', x + 10, y + 22, w - 20, 22, 'Resume Hunt');
    U.button(ctx, 'mute', x + 10, y + 48, w - 20, 22, HC.Audio.muted ? 'Sound: OFF' : 'Sound: ON');
    U.button(ctx, 'abandon', x + 10, y + 74, w - 20, 22, 'Abandon Contract', { color: '#ff9090' });
    F().draw(ctx, 'Abandoning forfeits all rewards', W / 2, y + h + 6, { align: 'center', color: '#c0c8ff', outline: '#10101c' });
  };
})();
