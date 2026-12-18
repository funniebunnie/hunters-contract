'use strict';
// ---------------------------------------------------------------------------
// species2.js - later contracts:
//   Brambling Grawl  - training hunt (a small, slow, recoloured Grawl)
//   Rimetusk Alpha   - icy Grawl that howls up Frostling packs and glazes the ground
//   Mire Hydra       - three necks; severed heads regrow unless the stump is seared
// ---------------------------------------------------------------------------
(function () {
  var SP = HC.Species, H = SP._h, G = SP.grawl;
  var pose = H.pose, animate = H.animate, C = H.C;
  var A = function () { return HC.Audio; };

  // Recoloured copy of an asset entry: the 'color' blend keeps the art's shading and takes
  // the tint's hue, then the original alpha is restored. Works without ctx.filter (Safari).
  HC.tinted = function (a, tint) {
    var key = tint.col + '|' + (tint.amt || 1) + '|' + (tint.light || 0);
    a._tint = a._tint || {};
    if (a._tint[key]) return a._tint[key];
    var c = HC.makeCanvas(a.c.width, a.c.height), x = c.ctx;
    x.drawImage(a.c, 0, 0);
    x.globalCompositeOperation = 'color'; x.globalAlpha = tint.amt || 1;
    x.fillStyle = tint.col; x.fillRect(0, 0, c.width, c.height);
    if (tint.light) { x.globalCompositeOperation = 'screen'; x.globalAlpha = tint.light; x.fillStyle = '#ffffff'; x.fillRect(0, 0, c.width, c.height); }
    x.globalCompositeOperation = 'destination-in'; x.globalAlpha = 1; x.drawImage(a.c, 0, 0);
    var e = {}; for (var k in a) if (k !== '_tint') e[k] = a[k];
    e.c = c;
    a._tint[key] = e;
    return e;
  };

  // A species built on another's body: same hit circles and drawing, scaled about the feet
  // and recoloured. o: { scale, tint, attacks: {id: def|null}, ...spec fields }
  function variant(base, o) {
    var k = o.scale || 1, s = {};
    for (var key in base) s[key] = base[key];
    for (var key2 in o) if (key2 !== 'attacks') s[key2] = o[key2];
    s.base = base.id; s.scale = k;
    s.attacks = {};
    for (var id in base.attacks) s.attacks[id] = base.attacks[id];
    for (var id2 in (o.attacks || {})) { if (o.attacks[id2]) s.attacks[id2] = o.attacks[id2]; else delete s.attacks[id2]; }
    function sc(m, c) { return { part: c.part, x: m.x + (c.x - m.x) * k, y: m.y + (c.y - m.y) * k, r: c.r * k }; }
    s.circles = function (m) {
      var cs = base.circles(m);
      return m.rawCircles ? cs : cs.map(function (c) { return sc(m, c); });
    };
    s.headPos = function (m) { var hp = base.headPos(m); return { x: m.x + (hp.x - m.x) * k, y: m.y + (hp.y - m.y) * k }; };
    s.draw = function (m, ctx, cx, cy, time) {
      var x = m.x - cx, y = m.y - cy;
      ctx.save(); ctx.translate(x, y); ctx.scale(k, k); ctx.translate(-x, -y);
      m.rawCircles = true; // part cracks are drawn inside this transform
      try { base.draw(m, ctx, cx, cy, time); } finally { m.rawCircles = false; ctx.restore(); }
    };
    return s;
  }
  SP.variant = variant;
  function ext(def, o) { var d = {}; for (var k in def) d[k] = def[k]; for (var k2 in o) d[k2] = o[k2]; return d; }
  // second-phase transition: a roar (cower in range) that then changes the fight
  function phaseShift(radius, banner, col, hint, enter) {
    var r = H.roar(radius);
    return ext(r, {
      id: 'phase', manual: true, windup: 0.9, active: 1.3,
      start: function (m, a) { r.start(m, a); m.hunt.fx.screenFlash(col, 0.15); },
      onActive: function (m, a) {
        r.onActive(m, a);
        var h = m.hunt;
        h.banner(banner, col); h.toast(hint, col); h.fx.shake(7, 0.9); HC.haptic('heavy');
        for (var i = 0; i < 4; i++) h.fx.ring(m.x, m.y - 10, 10 + i * 12, radius + 40, col, 0.6 + i * 0.12, 3);
        enter(m);
      }
    });
  }

  // =============================================================== BRAMBLING (training)
  SP.brambling = variant(G, {
    id: 'brambling', name: 'Brambling Grawl', title: 'A Young Thornback', biome: 'forest',
    hp: 2600, speed: 40, bodyR: 15, preferDist: 30, roarPitch: 1.5, small: 'mossling',
    scale: 0.66, tint: { col: '#a8e070', amt: 0.55, light: 0.12 },
    parts: [
      { id: 'head', name: 'Head', mult: 1.35, breakAt: 0.16, reward: 'grawl_hide', breakName: 'Head cracked!', stun: true },
      { id: 'back', name: 'Back', mult: 1.1 },
      { id: 'body', name: 'Body', mult: 1.0 },
      { id: 'tail', name: 'Tail', mult: 1.05 },
      { id: 'legs', name: 'Legs', mult: 0.85 }
    ],
    attacks: {
      roar: H.roar(60),
      hook: ext(G.attacks.hook, { windup: 1.0, recover: 0.9, dmg: 18, onEnd: null }),
      charge: ext(G.attacks.charge, { windup: 1.3, dmg: 22, big: false, kb: 110, w: function (m) { return m.distP() > 80 ? 3 : 1; }, onEnd: function (m) { pose(m, { crouch: 0.4, head: 0.3 }); } }),
      pounce: null, quills: null, bramble: null,
      tailslam: ext(G.attacks.tailslam, { windup: 0.8, dmg: 16 })
    },
    onBreak: function (m) { m.hunt.toast('Breaking parts earns extra materials', '#c0c8ff'); }
  });

  // =============================================================== RIMETUSK ALPHA
  function liveAdds(m) { var n = 0; m.hunt.smalls.forEach(function (s) { if (s.hostile && !s.dead) n++; }); return n; }
  function icePatch(m, x, y, r, life) {
    var h = m.hunt;
    // keep the ground readable: merge into a patch that is already there
    for (var i = 0; i < h.hazards.length; i++) { var z = h.hazards[i]; if (z.kind === 'ice' && M.dist(z.x, z.y, x, y) < z.r * 0.7) { z.t = Math.min(z.t, 0.3); return; } }
    var b = h.world.bounds;
    h.addHazard({ kind: 'ice', x: M.clamp(x, b.x0 + 10, b.x1 - 10), y: M.clamp(y, b.y0 + 10, b.y1 - 10), r: r, life: life || 9, seed: (Math.random() * 1e6) | 0 });
  }
  var RT = variant(G, {
    id: 'rimetusk', name: 'Rimetusk Alpha', title: 'Leader of the White Pack', biome: 'snow',
    hp: 8000, speed: 58, bodyR: 24, preferDist: 36, roarPitch: 0.85, small: null, weak: 'fire', resist: 'venom',
    scale: 1.08, tint: { col: '#9fd2ff', amt: 0.9, light: 0.22 },
    shardCols: ['#e8f6ff', '#9fd4ff', '#ffffff'], blood: '#6ab0e8',
    parts: [
      { id: 'head', name: 'Tusks', mult: 1.35, breakAt: 0.12, reward: 'rime_tusk', breakName: 'Tusks shattered!', stun: true },
      { id: 'back', name: 'Mane', mult: 1.12, breakAt: 0.11, reward: 'frost_mane', breakName: 'Mane torn!' },
      { id: 'body', name: 'Body', mult: 1.0 },
      { id: 'tail', name: 'Tail', mult: 1.05 },
      { id: 'legs', name: 'Legs', mult: 0.85 }
    ],
    onBreak: function (m, part) {
      if (part.id === 'back') m.hunt.toast('Its howl calls fewer Frostlings now', '#c0c8ff');
      if (part.id === 'head') m.hunt.toast('Its frost breath is weaker now', '#c0c8ff');
    },
    attacks: {
      roar: H.roar(86),
      quills: null, bramble: null,
      hook: ext(G.attacks.hook, { dmg: 24, frost: true }),
      charge: ext(G.attacks.charge, {
        dmg: 34,
        activeUpdate: function (m, a, dt, k) {
          G.attacks.charge.activeUpdate(m, a, dt, k);
          a.data.it = (a.data.it || 0) - dt;
          if (a.data.it <= 0 && k > 0.15) { a.data.it = 0.16; icePatch(m, m.x, m.y + 4, 15, 8); }
        }
      }),
      pounce: ext(G.attacks.pounce, { dmg: 30, frost: true, onEnd: function (m, a) { m.z = 0; icePatch(m, a.data.tx, a.data.ty, 22, 8); } }),
      phase: phaseShift(90, 'Whiteout!', '#e8f8ff', 'Ice spires burst in lines now: step sideways', function (m) {
        var h = m.hunt;
        h.whiteout = true;
        m.cds.spireline = 1.5; m.cds.avalanche = Math.min(m.cds.avalanche || 0, 4);
        for (var i = 0; i < 6; i++) { var an = i / 6 * M.TAU; icePatch(m, m.x + Math.cos(an) * 60, m.y + Math.sin(an) * 44, 18, 10); }
      }),
      // second phase: a stomp sends a line of ice spires racing along the ground at you
      spireline: {
        id: 'spireline', w: 5, cd: 6.5, minD: 18, maxD: 210, windup: 0.75, active: 0.35, recover: 0.75, stam: 8, track: 0.55,
        cond: function (m) { return m.phase2; },
        start: function (m) { pose(m, { crouch: 0.7, head: 0.4, rear: 0.4 }); A().play('snarl', 1.0); },
        tele: function (m, a) { a.data.ang = m.angP(); m.updFace(a.data.ang); return { type: 'line', x: m.x, y: m.y, ang: a.data.ang, len: 200, w: 34 }; },
        onActive: function (m, a) {
          pose(m, { crouch: -0.2, head: 0.6, lean: 0.5 }); A().play('stomp'); m.hunt.fx.shake(4, 0.3);
          var ang = a.data.ang, n = m.hasPart('head') ? 7 : 5;
          for (var i = 0; i < n; i++) {
            var d = 24 + i * 29;
            m.hunt.addHazard({ kind: 'blast', x: m.x + Math.cos(ang) * d, y: m.y + Math.sin(ang) * d, r: 17, delay: 0.08 + i * 0.1, dmg: 27 * m.dmgMul, frost: true });
          }
        }
      },
      packhowl: {
        id: 'packhowl', w: function (m) { return liveAdds(m) < 2 ? 6 : 0.3; }, cd: 15, windup: 0.75, active: 1.0, recover: 0.45, stam: 6, noFlinch: true,
        cond: function (m) { return liveAdds(m) < 4; },
        start: function (m) { pose(m, { head: -0.6, rear: 0.35, crouch: 0.2 }); A().play('snarl', 0.8); },
        tele: function (m) { return { type: 'circle', x: m.x, y: m.y, r: 52, roar: true }; },
        onActive: function (m) {
          pose(m, { head: -0.8, jaw: 1, rear: 0.5, neck: 1 });
          A().play('roar', 1.45); m.hunt.fx.shake(3, 0.6);
          var hp = RT.headPos(m);
          for (var r = 0; r < 3; r++) m.hunt.fx.ring(hp.x, hp.y, 6 + r * 10, 70, 'rgba(200,235,255,0.8)', 0.5 + r * 0.15, 2);
          var n = (m.enraged > 0 ? 3 : 2) - (m.hasPart('back') ? 0 : 1);
          n = Math.max(1, Math.min(n, 4 - liveAdds(m)));
          for (var i = 0; i < n; i++) {
            var ang = m.angP() + Math.PI + (i - (n - 1) / 2) * 0.9;
            m.hunt.spawnAdd('frostling', m.x + Math.cos(ang) * 46, m.y + Math.sin(ang) * 30);
          }
          m.hunt.banner('Pack Howl!', '#bfe6ff');
          var pt = m.hunt.partner;
          if (pt && pt.id === 'shellguard') m.hunt.toast('Shellguard taunts the pack!', '#9ff0c0');
        }
      },
      frostbreath: {
        id: 'frostbreath', w: 3, maxD: 104, cd: 5, windup: 0.85, active: 0.5, recover: 0.65, stam: 10, dmg: 25, kb: 80, frost: true, track: 0.7,
        start: function (m) { pose(m, { crouch: 0.4, head: -0.3, lean: -0.3 }); A().play('snarl', 1.2); },
        tele: function (m, a) {
          a.data.ang = m.angP(); m.updFace(a.data.ang);
          return { type: 'cone', x: m.x + m.face * 18, y: m.y - 2, ang: a.data.ang, r: m.hasPart('head') ? 104 : 80, spread: 0.85 };
        },
        windupUpdate: function (m, a, dt) { if (Math.random() < dt * 20) { var hp = RT.headPos(m); m.hunt.fx.add({ x: hp.x, y: hp.y + 4, vx: (Math.random() - 0.5) * 20, vy: -10, life: 0.4, col: '#e8f8ff', type: 'smoke', size: 2 }); } },
        onActive: function (m, a) {
          pose(m, { head: 0.3, jaw: 1, lean: 0.4 });
          A().play('breath', 0.7);
          var t = m.tele, n = t ? Math.round(t.r / 32) : 3;
          if (t) for (var i = 1; i <= n; i++) icePatch(m, t.x + Math.cos(t.ang) * i * 30, t.y + Math.sin(t.ang) * i * 30, 16 + i * 2, 9);
        },
        activeUpdate: function (m, a, dt) {
          var t = m.tele; if (!t) return;
          for (var i = 0; i < 4; i++) {
            var an = t.ang + (Math.random() - 0.5) * t.spread, sp = 120 + Math.random() * 100;
            m.hunt.fx.add({ x: t.x, y: t.y - 14, vx: Math.cos(an) * sp, vy: Math.sin(an) * sp * 0.8, life: 0.45, col: Math.random() < 0.5 ? '#ffffff' : '#a8dcff', type: 'smoke', size: 3, drag: 1.5 });
          }
        }
      },
      // signature: leaps high and crashes down in a burst of ice (one-shot unless blocked or dodged)
      avalanche: {
        id: 'avalanche', w: 4, cd: 22, minD: 30, maxD: 170, windup: 1.5, active: 0.75, recover: 1.1, stam: 16, dmg: 105, big: true, kb: 190, frost: true, track: 0.6, hitWindow: [0.58, 0.75],
        cond: function (m) { return m.enraged > 0 || m.hp < m.maxHp * 0.5; },
        start: function (m) { pose(m, { crouch: 1, head: -0.4, rear: 0.3 }); A().play('roar', 1.1); m.hunt.banner('Avalanche Leap!', '#bfe6ff'); },
        tele: function (m, a) { var p = m.player(); a.data.tx = p.x; a.data.ty = p.y; return { type: 'circle', x: p.x, y: p.y, r: 46 }; },
        onActive: function (m, a) { a.data.sx = m.x; a.data.sy = m.y; pose(m, { crouch: -0.4, lean: 0.6, jaw: 0.8 }); A().play('whoosh'); },
        activeUpdate: function (m, a, dt, k) {
          var kk = M.clamp(k / 0.76, 0, 1);
          m.x = M.lerp(a.data.sx, a.data.tx, kk); m.y = M.lerp(a.data.sy, a.data.ty, kk);
          m.z = Math.sin(kk * Math.PI) * 80;
          if (kk >= 1 && !a.data.landed) {
            a.data.landed = true; m.z = 0; pose(m, { crouch: 1, head: 0.4 });
            m.hunt.fx.shake(8, 0.5); A().play('explode'); m.hunt.fx.screenFlash('#e8f8ff', 0.3);
            m.hunt.fx.ring(a.data.tx, a.data.ty, 8, 60, '#e8f8ff', 0.5, 3);
            m.hunt.fx.burst(a.data.tx, a.data.ty, 26, { col: ['#ffffff', '#a8dcff', '#e8f6ff'], type: 'shard', speed: 140, life: 0.7, vz: 90, grav: 220, size: 2 });
            for (var i = 0; i < 5; i++) { var an = i / 5 * M.TAU; icePatch(m, a.data.tx + Math.cos(an) * 34, a.data.ty + Math.sin(an) * 26, 16, 10); }
          }
        },
        onEnd: function (m) { m.z = 0; }
      }
    }
  });
  RT.init = function (m) { pose(m); m.cds.packhowl = 4; m.cds.avalanche = 8; };
  RT.phase2 = { at: 0.5 };
  // Pack Ward: while its Frostlings live, frost armours the Alpha
  RT.dmgTakenMul = function (m) { return liveAdds(m) > 0 ? 0.6 : 1; };
  RT.wardTag = function (m) { return liveAdds(m) > 0; };
  SP.rimetusk = RT;

  // =============================================================== MIRE HYDRA
  // heads: rest offsets (x along facing, height), drawn back to front
  var HEADS = [{ ox: -30, h: 54 }, { ox: 8, h: 74 }, { ox: 40, h: 52 }];
  var BS = 1.45; // body drawing scale
  var REGROW = 10;
  function liveHeads(m) { var n = 0; for (var i = 0; i < 3; i++) if (!m.partById['head' + i].broken) n++; return n; }
  function headPart(m, i) { return m.partById['head' + i]; }
  function neckBase(m, i) { return { x: m.x + HEADS[i].ox * 0.42 * m.face, y: m.y - 32 - (m.sink || 0) }; }
  function nearestLiveHead(m, x, y) {
    var best = -1, bd = 1e9;
    for (var i = 0; i < 3; i++) { if (headPart(m, i).broken) continue; var hd = m.heads[i], d = M.dist(hd.x, hd.y, x, y); if (d < bd) { bd = d; best = i; } }
    return best;
  }
  function seal(m, i) {
    var hd = m.heads[i], h = m.hunt;
    if (hd.sealed) return;
    hd.sealed = true; hd.regrow = 0;
    if (HC.Progress) HC.Progress.sealed(h);
    var b = neckBase(m, i);
    h.banner('Stump seared shut!', '#ffb060');
    h.fx.burst(b.x, b.y - 18, 18, { col: ['#ffe060', '#ff7a20', '#3a2a20'], type: 'smoke', size: 3, speed: 70, life: 0.6 });
    A().play('breath');
    m.damage(null, Math.round(m.maxHp * 0.025));
    var sealed = 0; for (var k = 0; k < 3; k++) if (m.heads[k].sealed) sealed++;
    if (sealed === 3 && !m.dead) m.knockDown(7, 'The hydra collapses!');
  }

  SP.hydra = {
    id: 'hydra', name: 'Mire Hydra', title: 'The Three That Return', biome: 'swamp',
    hp: 9000, speed: 32, bodyR: 30, preferDist: 56, roarPitch: 0.8, weak: 'fire', resist: null,
    small: null, shardCols: ['#6a9a5a', '#c8d870', '#2e4a30'], blood: '#9ad040',
    phase2: { at: 0.5 },
    parts: [
      { id: 'head0', name: 'Left Head', mult: 1.3, breakAt: 0.06, reward: 'hydra_fang', breakName: 'Head severed!' },
      { id: 'head1', name: 'Mid Head', mult: 1.3, breakAt: 0.06, reward: 'venom_gland', breakName: 'Head severed!' },
      { id: 'head2', name: 'Right Head', mult: 1.3, breakAt: 0.06, reward: 'hydra_fang', breakName: 'Head severed!' },
      { id: 'body', name: 'Body', mult: 0.95 }
    ],
    init: function (m) {
      pose(m);
      m.heads = HEADS.map(function (hh, i) { return { i: i, x: 0, y: 0, rear: 0, lunge: 0, tx: 0, ty: 0, open: 0, regrow: 0, sealed: false, grow: 1, glow: 0 }; });
      m.sink = 0;
      m.cds.deluge = 14; m.cds.dive = 8;
      SP.hydra.placeHeads(m, 0, 0);
    },
    placeHeads: function (m, dt, time) {
      for (var i = 0; i < 3; i++) {
        var hd = m.heads[i], hh = HEADS[i];
        var sway = m.dead ? 0 : Math.sin((time || 0) * 1.4 + i * 2.1);
        var rx = m.x + (hh.ox + sway * 3 - hd.rear * 8) * m.face, ry = m.y - hh.h * (m.dead ? 0.3 : 1) - hd.rear * 10 + Math.cos((time || 0) * 1.1 + i) * 2 - (m.sink || 0) * 2.2;
        hd.x = M.lerp(rx, hd.tx, hd.lunge); hd.y = M.lerp(ry, hd.ty, hd.lunge);
      }
    },
    headPos: function (m) { var i = nearestLiveHead(m, m.x, m.y - 50); var hd = m.heads[i < 0 ? 1 : i]; return { x: hd.x, y: hd.y }; },
    circles: function (m) {
      if (m.dead || m.burrowed) return [];
      var out = [C(m, m.partById.body, 0, -22 + (m.sink || 0), 30)];
      for (var i = 0; i < 3; i++) {
        var pt = headPart(m, i);
        if (pt.broken) { var b = neckBase(m, i); out.push({ part: pt, x: b.x + (HEADS[i].ox * 0.25) * m.face, y: b.y - 20, r: 10 }); }
        else out.push({ part: pt, x: m.heads[i].x, y: m.heads[i].y, r: 14 });
      }
      return out;
    },
    pupPrefer: function (m, part) { return /^head/.test(part.id) && part.broken && !m.heads[+part.id[4]].sealed; },
    // fire or venom on an open stump seals it for good
    onHit: function (m, part, el) {
      if (!part || !/^head/.test(part.id) || !part.broken) return;
      var i = +part.id[4];
      if (el === 'fire' || el === 'venom') seal(m, i);
    },
    onBreak: function (m, part) {
      var i = +part.id[4], hd = m.heads[i];
      hd.regrow = hd.regrowMax = REGROW * (m.phase2 ? 0.65 : 1); hd.lunge = 0; hd.rear = 0; hd.grow = 0;
      part.reward = null; // one reward per head
      var b = neckBase(m, i);
      m.hunt.fx.burst(b.x, b.y - 20, 22, { col: ['#9ad040', '#e8f0a0', '#ffffff'], type: 'dot', speed: 110, life: 0.6, size: 2 });
      if (!m.sealHintShown) { m.sealHintShown = true; m.hunt.toast('Sear it with fire or venom before it regrows!', '#ffd080'); }
    },
    // Bubblefrog's tongue: swallow the bud on an open stump so it starts regrowing from scratch
    frogTarget: function (m) {
      var best = null;
      for (var i = 0; i < 3; i++) { var hd = m.heads[i]; if (headPart(m, i).broken && !hd.sealed && hd.regrow > 0 && (!best || hd.regrow < best.regrow)) { var b = neckBase(m, i); best = { x: b.x, y: b.y - 16, i: i, regrow: hd.regrow }; } }
      return best;
    },
    frogGulp: function (m, i) {
      var hd = m.heads[i]; if (hd.sealed || !headPart(m, i).broken) return;
      hd.regrow = hd.regrowMax + 3;
      var b = neckBase(m, i);
      m.hunt.fx.burst(b.x, b.y - 16, 12, { col: ['#9aff90', '#ffffff', '#ff9ab0'], type: 'dot', speed: 70, life: 0.45, size: 1.6 });
      m.hunt.fx.text(b.x, b.y - 30, 'Bud swallowed!', '#9fe8ff');
    },
    onDown: function (m) { pose(m, { crouch: 1 }); m.heads.forEach(function (hd) { hd.lunge = 0; hd.rear = 0; }); },
    stateUpdate: function (m, dt) {
      animate(m, dt);
      var h = m.hunt, time = h.time;
      // stumps regrow unless sealed: the hydra heals a little each time
      for (var i = 0; i < 3; i++) {
        var hd = m.heads[i], pt = headPart(m, i);
        hd.glow = Math.max(0, hd.glow - dt * 2);
        if (pt.broken && !hd.sealed && !m.dead) {
          hd.regrow -= dt;
          if (hd.regrow < 2.5 && Math.random() < dt * 8) { var b = neckBase(m, i); h.fx.add({ x: b.x, y: b.y - 16, vy: -20, life: 0.5, col: '#9aff90', size: 1.5, drag: 0 }); }
          if (hd.regrow <= 0) {
            pt.broken = false; pt.dmg = 0; pt.breakHp *= 1.25; pt.crackSeed = 0; hd.grow = 0;
            m.hp = Math.min(m.maxHp, m.hp + m.maxHp * 0.02);
            h.banner('A head regrew!', '#9aff90'); A().play('snarl', 1.4);
          }
        }
        if (!pt.broken) hd.grow = Math.min(1, hd.grow + dt * 1.6);
        if (m.state !== 'windup' && m.state !== 'active') { hd.lunge = M.approach(hd.lunge, 0, dt * 4); hd.rear = M.approach(hd.rear, 0, dt * 3); hd.open = M.approach(hd.open, 0, dt * 3); }
      }
      if (m.state === 'down' || m.dead) m.sink = M.approach(m.sink, 4, dt * 8);
      else if (!m.burrowed && !(m.atk && m.atk.id === 'dive')) m.sink = M.approach(m.sink, 0, dt * 10);
      SP.hydra.placeHeads(m, dt, time);
      return false;
    },
    attacks: {
      roar: H.roar(90),
      bite: {
        // readable: the line stops following you at 55% of a 0.78s wind-up (~0.35s to roll after it locks)
        id: 'bite', w: 4, maxD: 130, windup: 0.78, active: 0.32, recover: 0.5, stam: 8, dmg: 24, kb: 90, track: 0.55,
        cond: function (m) { return liveHeads(m) > 0; },
        start: function (m, a) { var p = m.player(); a.data.hi = nearestLiveHead(m, p.x, p.y); A().play('snarl', 1.3); },
        tele: function (m, a) {
          var i = a.data.hi, b = neckBase(m, i), ang = M.ang(b.x, m.y, m.player().x, m.player().y);
          a.data.ang = ang; m.updFace(ang);
          return { type: 'line', x: b.x, y: m.y, ang: ang, len: 120, w: 26 };
        },
        windupUpdate: function (m, a, dt, k) { var hd = m.heads[a.data.hi]; hd.rear = k; hd.open = k * 0.6; },
        onActive: function (m, a) { var hd = m.heads[a.data.hi], t = m.tele; hd.tx = t.x + Math.cos(t.ang) * 110; hd.ty = t.y + Math.sin(t.ang) * 110 - 10; hd.open = 1; A().play('swing'); },
        activeUpdate: function (m, a, dt, k) { var hd = m.heads[a.data.hi]; hd.rear = 0; hd.lunge = Math.sin(Math.min(1, k * 1.4) * Math.PI * 0.5); },
        onEnd: function (m, a) { var hd = m.heads[a.data.hi]; hd.open = 0.2; }
      },
      trilash: {
        id: 'trilash', w: function (m) { return liveHeads(m) >= 2 ? 3 : 0; }, maxD: 100, cd: 7, windup: 0.9, active: 0.36, recover: 0.7, stam: 12, dmg: 26, kb: 110,
        start: function (m) { A().play('snarl', 1.0); },
        tele: function (m, a) {
          var p = m.player(), base = M.ang(m.x, m.y, p.x, p.y), list = [], k = 0;
          m.updFace(base); a.data.lines = [];
          for (var i = 0; i < 3; i++) {
            if (headPart(m, i).broken) continue;
            var ang = base + (k - (liveHeads(m) - 1) / 2) * 0.5, b = neckBase(m, i);
            list.push({ type: 'line', x: b.x, y: m.y, ang: ang, len: 100, w: 18 }); a.data.lines.push(i); k++;
          }
          return { type: 'multi', list: list };
        },
        track: 0.6,
        windupUpdate: function (m, a, dt, k) { a.data.lines.forEach(function (i) { m.heads[i].rear = k; m.heads[i].open = k * 0.5; }); },
        onActive: function (m, a) {
          A().play('swing'); m.hunt.fx.shake(3, 0.2);
          a.data.lines.forEach(function (i, n) { var l = m.tele.list[n], hd = m.heads[i]; hd.tx = l.x + Math.cos(l.ang) * 92; hd.ty = l.y + Math.sin(l.ang) * 92 - 8; hd.open = 1; });
        },
        activeUpdate: function (m, a, dt, k) { a.data.lines.forEach(function (i) { m.heads[i].rear = 0; m.heads[i].lunge = Math.sin(Math.min(1, k * 1.5) * Math.PI * 0.5); }); }
      },
      phase: phaseShift(84, 'The mire rises!', '#c8f050', 'Mire Surge hits all around it: hug its body', function (m) {
        var h = m.hunt, b = h.world.bounds;
        m.cds.surge = 2;
        // acid wells up along the edges of the arena
        for (var i = 0; i < 8; i++) {
          var side = i % 4, t = (Math.floor(i / 4) + 0.5) / 2;
          var x = side === 0 ? b.x0 + 24 : side === 1 ? b.x1 - 24 : M.lerp(b.x0 + 40, b.x1 - 40, t);
          var y = side === 2 ? b.y0 + 24 : side === 3 ? b.y1 - 24 : M.lerp(b.y0 + 40, b.y1 - 40, t);
          h.addHazard({ kind: 'acid', x: x, y: y, r: 30, life: 18, dps: 12 * m.dmgMul, seed: (Math.random() * 1e6) | 0 });
        }
        for (var k = 0; k < 3; k++) if (m.heads[k].regrow > 0 && !m.heads[k].sealed) m.heads[k].regrow = Math.min(m.heads[k].regrow, REGROW * 0.65);
      }),
      // second phase: the body heaves and a ring of swamp water bursts out. Safe right against it, or far away
      surge: {
        id: 'surge', w: 4, cd: 9, maxD: 150, windup: 1.15, active: 0.3, recover: 0.8, stam: 10, dmg: 32, big: true, kb: 150, acid: true, noFlinch: true,
        cond: function (m) { return m.phase2; },
        start: function (m) { pose(m, { crouch: 0.8 }); m.heads.forEach(function (hd) { hd.rear = 0.8; }); A().play('snarl', 0.9); },
        tele: function (m) { return { type: 'ring', x: m.x, y: m.y, r0: 34, r1: 108 }; },
        windupUpdate: function (m, a, dt) { if (Math.random() < dt * 14) { var an = Math.random() * M.TAU, d = 40 + Math.random() * 60; m.hunt.fx.add({ x: m.x + Math.cos(an) * d, y: m.y + Math.sin(an) * d * 0.8, vy: -20, life: 0.4, col: '#b8e050', type: 'dot', size: 1.6, drag: 0 }); } },
        onActive: function (m) {
          pose(m, { crouch: -0.3 }); A().play('explode'); m.hunt.fx.shake(6, 0.4);
          m.hunt.fx.ring(m.x, m.y, 34, 112, '#c8f050', 0.45, 4);
          m.hunt.fx.burst(m.x, m.y, 30, { col: ['#c8f050', '#7ab030', '#eaffa0'], type: 'smoke', size: 4, speed: 150, life: 0.6 });
        }
      },
      spit: {
        id: 'spit', w: 3, cd: 5, minD: 45, windup: 0.72, active: 0.25, recover: 0.55, stam: 8, acid: true,
        cond: function (m) { return liveHeads(m) > 0; },
        start: function (m, a) { a.data.list = []; for (var i = 0; i < 3; i++) if (!headPart(m, i).broken) a.data.list.push(i); A().play('snarl', 1.6); },
        windupUpdate: function (m, a, dt, k) {
          a.data.list.forEach(function (i) { var hd = m.heads[i]; hd.rear = k * 0.6; hd.open = k; hd.glow = 1; if (Math.random() < dt * 10) m.hunt.fx.add({ x: hd.x, y: hd.y + 3, vy: 16, life: 0.4, col: '#b8f050', size: 1.4, drag: 0 }); });
        },
        onActive: function (m, a) {
          var p = m.player(), n = a.data.list.length;
          A().play('whoosh');
          a.data.list.forEach(function (i, k) {
            var hd = m.heads[i], off = n > 1 ? (k - (n - 1) / 2) : 0;
            var tx = p.x + off * 34 + (Math.random() - 0.5) * 10, ty = p.y + (k === 0 ? 0 : (Math.random() - 0.5) * 30);
            m.hunt.addHazard({ kind: 'blast', x: tx, y: ty, r: 22, delay: 0.95 + k * 0.12, dmg: 20 * m.dmgMul, acid: true, from: { x: hd.x, y: hd.y } });
          });
        }
      },
      dive: {
        id: 'dive', w: function (m) { return m.distP() > 100 ? 3 : 1; }, cd: 12, windup: 0.9, active: 1.6, recover: 0.8, stam: 12, dmg: 30, big: true, kb: 140, acid: true, track: 0.85, hitWindow: [1.3, 1.6],
        start: function (m) { A().play('snarl', 0.7); },
        tele: function (m, a) { var p = m.player(); a.data.tx = p.x; a.data.ty = p.y; return { type: 'circle', x: p.x, y: p.y, r: 38 }; },
        windupUpdate: function (m, a, dt, k) { m.sink = k * 14; if (Math.random() < dt * 20) m.hunt.fx.add({ x: m.x + (Math.random() - 0.5) * 50, y: m.y, vy: -14, life: 0.4, col: '#a8c080', type: 'smoke', size: 3 }, true); },
        onActive: function (m, a) { m.burrowed = true; a.data.sx = m.x; a.data.sy = m.y; A().play('whoosh'); },
        activeUpdate: function (m, a, dt, k) {
          var kk = M.clamp(k / 0.8, 0, 1);
          m.x = M.lerp(a.data.sx, a.data.tx, kk); m.y = M.lerp(a.data.sy, a.data.ty, kk);
          if (Math.random() < dt * 24) m.hunt.fx.add({ x: m.x + (Math.random() - 0.5) * 30, y: m.y + (Math.random() - 0.5) * 12, vy: -10, life: 0.5, col: '#c8e0a0', size: 1.6, drag: 0 }, true);
          if (k >= 0.8 && m.burrowed) {
            m.burrowed = false; m.sink = 14;
            m.hunt.fx.shake(5, 0.35); A().play('explode');
            m.hunt.fx.ring(m.x, m.y, 8, 48, '#c8e0a0', 0.45, 3);
            m.hunt.fx.burst(m.x, m.y, 24, { col: ['#6a8a52', '#c8e0a0', '#ffffff'], type: 'dot', speed: 130, life: 0.6, vz: 90, grav: 240, size: 2 });
          }
          if (!m.burrowed) m.sink = M.approach(m.sink, 0, dt * 40);
        },
        hitShape: function (m, a) { return { type: 'circle', x: a.data.tx, y: a.data.ty, r: 38 }; },
        onEnd: function (m) { m.burrowed = false; }
      },
      // signature: all three heads rear and slam the bog. Needs all three heads: sever one to stop it.
      deluge: {
        id: 'deluge', w: function (m) { return liveHeads(m) === 3 ? 6 : 0; }, cd: 32, windup: 1.9, active: 0.45, recover: 1.3, stam: 16, dmg: 105, big: true, kb: 200, noFlinch: true,
        cond: function (m) { return liveHeads(m) === 3 && (m.enraged > 0 || m.hp < m.maxHp * 0.7); },
        start: function (m) { A().play('roar', 0.7); m.hunt.banner('All three heads rear up!', '#c8ff80'); },
        tele: function (m) { return { type: 'circle', x: m.x, y: m.y, r: 92 }; },
        windupUpdate: function (m, a, dt, k) { m.heads.forEach(function (hd) { hd.rear = Math.min(1.6, k * 1.8); hd.open = k; }); if (Math.random() < dt * 8) m.hunt.fx.shake(1.5, 0.1); },
        onActive: function (m) {
          m.heads.forEach(function (hd, i) { hd.rear = 0; hd.tx = m.x + (i - 1) * 30 * m.face; hd.ty = m.y + 4; hd.lunge = 1; });
          m.hunt.fx.shake(9, 0.6); A().play('explode'); m.hunt.fx.screenFlash('#d8ff90', 0.3);
          for (var r = 0; r < 3; r++) m.hunt.fx.ring(m.x, m.y, 10 + r * 20, 94, '#c8e0a0', 0.5 + r * 0.1, 3);
          m.hunt.fx.burst(m.x, m.y, 40, { col: ['#6a8a52', '#c8e0a0', '#ffffff'], type: 'dot', speed: 200, life: 0.7, vz: 110, grav: 260, size: 2 });
        }
      }
    },

    // ---- drawing: body mound, three segmented necks, heads (or stumps)
    draw: function (m, ctx, cx, cy, time) {
      var x = m.x - cx, y = m.y - cy, fx = m.fxOpts(), f = m.face;
      if (m.burrowed) {
        ctx.strokeStyle = 'rgba(200,230,170,0.7)'; ctx.lineWidth = 1.2;
        for (var r = 0; r < 3; r++) { var k = ((time * 1.6 + r / 3) % 1); ctx.globalAlpha = 1 - k; ctx.beginPath(); ctx.ellipse(x, y, 8 + k * 26, (8 + k * 26) * 0.4, 0, 0, M.TAU); ctx.stroke(); }
        ctx.globalAlpha = 1; return;
      }
      HC.softShadow(ctx, x, y, 50, 12, 0.45);
      var sink = m.sink || 0;
      var pal = { skin: '#4a7a44', dark: '#2e5030', belly: '#b8c878', line: '#16261a', spot: '#2a4a28', ridge: '#d8e070', eye: '#ffe040', mouth: '#7a1a2a' };
      var self = this;
      function paint(P, alpha) {
        ctx.save(); ctx.globalAlpha = alpha;
        var bt = Math.sin(time * 2) * 0.02;
        var order = f > 0 ? [0, 1, 2] : [2, 1, 0];
        // necks behind the body
        order.forEach(function (i) { neck(P, i); });
        ctx.save(); ctx.translate(x, y); ctx.scale(BS, BS); ctx.translate(-x, -y);
        // tail
        ctx.strokeStyle = P.line; ctx.lineWidth = 9; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(x - 18 * f, y - 8 + sink); ctx.quadraticCurveTo(x - 40 * f, y - 2 + sink, x - 50 * f, y - 10 + Math.sin(time * 2) * 3 + sink); ctx.stroke();
        ctx.strokeStyle = P.skin; ctx.lineWidth = 6.5; ctx.stroke();
        // body mound
        ctx.fillStyle = P.line; ctx.beginPath(); ctx.ellipse(x, y - 14 + sink, 31, 19 * (1 + bt), 0, Math.PI, 0); ctx.lineTo(x + 31, y - 6 + sink); ctx.quadraticCurveTo(x, y + 4 + sink, x - 31, y - 6 + sink); ctx.fill();
        ctx.fillStyle = P.skin; ctx.beginPath(); ctx.ellipse(x, y - 14 + sink, 29.5, 17.5 * (1 + bt), 0, Math.PI, 0); ctx.lineTo(x + 29.5, y - 7 + sink); ctx.quadraticCurveTo(x, y + 2 + sink, x - 29.5, y - 7 + sink); ctx.fill();
        ctx.fillStyle = P.belly; ctx.globalAlpha = alpha * 0.8; ctx.beginPath(); ctx.ellipse(x + 4 * f, y - 6 + sink, 20, 6, 0, 0, M.TAU); ctx.fill(); ctx.globalAlpha = alpha;
        ctx.fillStyle = P.spot;
        [[-14, -22, 4], [2, -27, 3], [14, -18, 3.5], [-4, -16, 2.5], [20, -24, 2]].forEach(function (s) { ctx.beginPath(); ctx.ellipse(x + s[0] * f, y + s[1] + sink, s[2], s[2] * 0.7, 0, 0, M.TAU); ctx.fill(); });
        ctx.fillStyle = P.ridge;
        for (var q = -2; q <= 2; q++) { var rx = x + q * 9 * f, ry = y - 30 + Math.abs(q) * 3 + sink; ctx.beginPath(); ctx.moveTo(rx - 3, ry + 3); ctx.lineTo(rx + 1 * f, ry - 5); ctx.lineTo(rx + 3, ry + 3); ctx.fill(); }
        ctx.restore();
        order.forEach(function (i) { head(P, i); });
        ctx.restore();
      }
      function neck(P, i) {
        var b = neckBase(m, i), bx = b.x - cx, by = b.y - cy + sink, pt = headPart(m, i), hd = m.heads[i];
        var hx = hd.x - cx, hy = hd.y - cy;
        if (pt.broken) { hx = bx + (HEADS[i].ox * 0.25) * f; hy = by - 20; }
        var cxp = bx + (hx - bx) * 0.15, cyp = hy + (by - hy) * 0.55;
        ctx.lineCap = 'round';
        ctx.strokeStyle = P.line; ctx.lineWidth = 15; ctx.beginPath(); ctx.moveTo(bx, by); ctx.quadraticCurveTo(cxp, cyp, hx, hy); ctx.stroke();
        ctx.strokeStyle = P.skin; ctx.lineWidth = 12; ctx.stroke();
        ctx.strokeStyle = P.belly; ctx.lineWidth = 3.5; ctx.globalAlpha *= 0.8;
        ctx.beginPath(); ctx.moveTo(bx + 3 * f, by); ctx.quadraticCurveTo(cxp + 3 * f, cyp, hx + 2 * f, hy + 2); ctx.stroke();
        ctx.globalAlpha = Math.min(1, ctx.globalAlpha / 0.8);
      }
      function head(P, i) {
        var pt = headPart(m, i), hd = m.heads[i], b = neckBase(m, i);
        if (pt.broken) {
          var sx = b.x - cx + (HEADS[i].ox * 0.25) * f, sy = b.y - cy + sink - 20;
          if (hd.sealed) {
            ctx.fillStyle = P === pal ? '#2a1a14' : P.skin; ctx.beginPath(); ctx.ellipse(sx, sy, 7.5, 5.5, 0, 0, M.TAU); ctx.fill();
            if (P === pal && Math.sin(time * 6 + i) > 0.3) { ctx.fillStyle = '#ff9030'; ctx.fillRect(sx - 1, sy - 1, 2, 2); }
          } else {
            var g = 1 - Math.max(0, hd.regrow) / (hd.regrowMax || REGROW);
            ctx.fillStyle = P === pal ? '#e07a7a' : P.skin; ctx.beginPath(); ctx.ellipse(sx, sy, 7.5, 5.5, 0, 0, M.TAU); ctx.fill();
            ctx.fillStyle = P === pal ? '#9aff90' : P.skin; ctx.globalAlpha *= 0.85;
            ctx.beginPath(); ctx.ellipse(sx + f * 3 * g, sy - 4 * g, 3 + 7 * g, 2 + 5 * g, 0, 0, M.TAU); ctx.fill();
            ctx.globalAlpha = Math.min(1, ctx.globalAlpha / 0.85);
          }
          return;
        }
        var hx = hd.x - cx, hy = hd.y - cy, gs = (0.4 + 0.6 * hd.grow) * 1.4;
        var p = m.player(), ang = hd.lunge > 0.05 ? M.ang(b.x, b.y, hd.tx, hd.ty) : (f > 0 ? 0.15 : Math.PI - 0.15) + (m.dead ? 0.9 * f : 0);
        if (!hd.lunge && !m.dead && m.state !== 'down') ang = M.ang(hd.x, hd.y, p.x, p.y - 20) * 0.35 + (f > 0 ? 0 : Math.PI) * 0.65;
        var dir = Math.cos(ang) >= 0 ? 1 : -1;
        ctx.save(); ctx.translate(hx, hy); ctx.rotate(dir > 0 ? ang : ang - Math.PI); ctx.scale(dir * gs, gs);
        var open = hd.open * 0.5;
        // lower jaw
        ctx.fillStyle = P.line; ctx.beginPath(); ctx.moveTo(-6, 1); ctx.lineTo(13, 2 + open * 10); ctx.lineTo(11, 5.5 + open * 10); ctx.lineTo(-6, 6); ctx.fill();
        ctx.fillStyle = P.belly; ctx.beginPath(); ctx.moveTo(-5, 2); ctx.lineTo(12, 3 + open * 10); ctx.lineTo(10, 4.5 + open * 10); ctx.lineTo(-5, 5); ctx.fill();
        if (open > 0.1) { ctx.fillStyle = P === pal ? P.mouth : P.skin; ctx.beginPath(); ctx.moveTo(-3, 1); ctx.lineTo(12, 0); ctx.lineTo(11, 2 + open * 10); ctx.fill(); }
        // skull
        ctx.fillStyle = P.line; ctx.beginPath(); ctx.ellipse(1, -1, 12, 7, 0, 0, M.TAU); ctx.fill();
        ctx.fillStyle = P.skin; ctx.beginPath(); ctx.ellipse(1, -1, 10.6, 5.8, 0, 0, M.TAU); ctx.fill();
        ctx.beginPath(); ctx.moveTo(4, -5); ctx.quadraticCurveTo(14, -4, 15, 0); ctx.lineTo(4, 2); ctx.fill();
        ctx.fillStyle = P.ridge; ctx.beginPath(); ctx.moveTo(-8, -4); ctx.lineTo(-13, -10); ctx.lineTo(-4, -6); ctx.fill();
        if (P === pal) {
          ctx.fillStyle = '#ffffff'; for (var t = 0; t < 3; t++) { ctx.beginPath(); ctx.moveTo(6 + t * 3, 1); ctx.lineTo(7 + t * 3, 3 + open * 3); ctx.lineTo(8 + t * 3, 1); ctx.fill(); }
          ctx.fillStyle = m.enraged > 0 ? '#ff5030' : P.eye; ctx.beginPath(); ctx.ellipse(4, -3, 2.3, 1.8, 0, 0, M.TAU); ctx.fill();
          ctx.fillStyle = '#101010'; ctx.fillRect(4.2, -4.6, 0.9, 3.2);
          if (hd.glow > 0) { ctx.globalAlpha = hd.glow * 0.6; ctx.fillStyle = '#c8ff50'; ctx.beginPath(); ctx.arc(12, 2, 4, 0, M.TAU); ctx.fill(); ctx.globalAlpha = 1; }
        }
        ctx.restore();
      }
      paint(pal, 1);
      var white = { skin: '#ffffff', dark: '#ffffff', belly: '#ffffff', line: '#ffffff', spot: '#ffffff', ridge: '#ffffff', eye: '#ffffff', mouth: '#ffffff' };
      var red = { skin: '#ff3020', dark: '#ff3020', belly: '#ff3020', line: '#ff3020', spot: '#ff3020', ridge: '#ff3020', eye: '#ff3020', mouth: '#ff3020' };
      if (fx.red > 0) paint(red, Math.min(0.6, fx.red * 1.2));
      if (fx.flash > 0) paint(white, Math.min(0.8, fx.flash));
      if (m.dead) { ctx.globalAlpha = 0.25; paint({ skin: '#0a1024', dark: '#0a1024', belly: '#0a1024', line: '#0a1024', spot: '#0a1024', ridge: '#0a1024', eye: '#0a1024', mouth: '#0a1024' }, 0.25); ctx.globalAlpha = 1; }
      m.drawPartFx(ctx, cx, cy, time);
      if (m.state === 'down' && !m.dead) m.drawStarsAt(ctx, x, y - 70, time);
      void self;
    }
  };

  SP.list = ['brambling', 'grawl', 'vharrok', 'dunemaw', 'rimetusk', 'hydra'];
})();
