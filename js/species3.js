'use strict';
// ---------------------------------------------------------------------------
// species3.js - Thundercrest (★6): a storm griffin-wyvern of the Stormpeak, drawn in code.
//   grid lightning (two checkerboard waves), Magnet Roar (a ring that magnetizes steel and
//   slows your attacks unless you roll out), a dive-bomb signature, wing buffets, and at half
//   HP drifting storm clouds that strike beneath them (and hunt you while you are magnetized).
// ---------------------------------------------------------------------------
(function () {
  var SP = HC.Species, H = SP._h;
  var pose = H.pose, animate = H.animate, C = H.C, shadow = H.shadow;
  var A = function () { return HC.Audio; };
  function ext(def, o) { var d = {}; for (var k in def) d[k] = def[k]; for (var k2 in o) d[k2] = o[k2]; return d; }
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
  function bodyY(m) { var an = m.anim; return -30 + an.crouch * 4 - an.rear * 4; }
  function spark(h, x, y, n, spd) {
    h.fx.burst(x, y, n || 6, { col: ['#ffffff', '#ffe860', '#9fd8ff'], type: 'dot', speed: spd || 70, life: 0.3, size: 1.4 });
  }

  // ------------------------------------------------------------ storm clouds (phase 2)
  function cloudUpd(z, h, dt) {
    var m = h.monster, p = h.player, b = h.world.bounds;
    if (m.dead) { z.fade = (z.fade || 0) + dt; return z.fade < 1; }
    var mag = p.magT > 0;
    // a magnetized hunter draws the clouds in
    if (mag) { var a = M.ang(z.x, z.y, p.x, p.y); z.vx += Math.cos(a) * 46 * dt; z.vy += Math.sin(a) * 46 * dt; }
    var sp = Math.hypot(z.vx, z.vy), cap = mag ? 34 : 17;
    if (sp > cap) { z.vx *= cap / sp; z.vy *= cap / sp; }
    z.x += (z.vx + (h.windPush || 0) * 0.5) * dt; z.y += z.vy * dt;
    if (z.x < b.x0 + 20) { z.x = b.x0 + 20; z.vx = Math.abs(z.vx); } else if (z.x > b.x1 - 20) { z.x = b.x1 - 20; z.vx = -Math.abs(z.vx); }
    if (z.y < b.y0 + 30) { z.y = b.y0 + 30; z.vy = Math.abs(z.vy); } else if (z.y > b.y1 - 20) { z.y = b.y1 - 20; z.vy = -Math.abs(z.vy); }
    if (!h.huntActive) return true;
    z.strikeT -= dt;
    if (z.strikeT <= 0) {
      z.strikeT = 3.8 + Math.random() * 1.6;
      var tx = z.x, ty = z.y;
      if (mag && M.dist(z.x, z.y, p.x, p.y) < 95) { tx = p.x; ty = p.y; }
      h.addHazard({ kind: 'blast', x: tx, y: ty, r: 24, delay: 1.1, dmg: 24 * m.dmgMul, shock: true });
    }
    if (Math.random() < dt * 1.5) h.fx.add({ x: z.x + (Math.random() - 0.5) * 40, y: z.y - 70, vy: 90, life: 0.5, col: '#9fb4e0', size: 1, drag: 0 });
    return true;
  }
  function cloudGround(ctx, z, cx, cy, t) {
    var al = Math.min(1, z.t * 1.5, 1 - (z.fade || 0)), charge = z.strikeT < 1.2 ? 1 - z.strikeT / 1.2 : 0;
    ctx.fillStyle = 'rgba(10,16,40,' + (0.26 * al).toFixed(3) + ')';
    ctx.beginPath(); ctx.ellipse(z.x - cx, z.y - cy, z.r, z.r * 0.6, 0, 0, M.TAU); ctx.fill();
    ctx.strokeStyle = charge > 0 ? 'rgba(255,232,96,' + (0.4 + 0.5 * charge).toFixed(3) + ')' : 'rgba(160,180,240,' + (0.35 * al).toFixed(3) + ')';
    ctx.lineWidth = 1; ctx.setLineDash([3, 3]); ctx.lineDashOffset = -t * 8;
    ctx.beginPath(); ctx.ellipse(z.x - cx, z.y - cy, z.r, z.r * 0.6, 0, 0, M.TAU); ctx.stroke(); ctx.setLineDash([]);
  }
  function cloudAir(ctx, z, cx, cy, t) {
    var al = 0.7 * Math.min(1, z.t * 1.5, 1 - (z.fade || 0)), x = z.x - cx, y = z.y - cy - 80 + Math.sin(t * 1.3 + z.seed) * 2;
    var charge = z.strikeT < 1.2 ? 1 - z.strikeT / 1.2 : 0;
    ctx.globalAlpha = al;
    var puffs = [[-14, 2, 10], [-4, -4, 12.5], [9, -1, 11], [18, 3, 8], [2, 5, 10]];
    ctx.fillStyle = '#2e3656';
    puffs.forEach(function (q) { ctx.beginPath(); ctx.arc(x + q[0], y + q[1] + 3, q[2], 0, M.TAU); ctx.fill(); });
    ctx.fillStyle = charge > 0 && Math.sin(t * 40) > 0 ? '#8a9ad8' : '#4a5684';
    puffs.forEach(function (q) { ctx.beginPath(); ctx.arc(x + q[0], y + q[1], q[2] - 1.5, 0, M.TAU); ctx.fill(); });
    ctx.fillStyle = '#6e7aa8';
    puffs.forEach(function (q) { ctx.beginPath(); ctx.arc(x + q[0] - 2, y + q[1] - 4, q[2] * 0.55, 0, M.TAU); ctx.fill(); });
    if (charge > 0) { ctx.strokeStyle = '#ffe860'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x - 6, y + 12); ctx.lineTo(x - 2, y + 17); ctx.lineTo(x - 5, y + 18); ctx.lineTo(x, y + 24 * charge + 6); ctx.stroke(); }
    ctx.globalAlpha = 1;
  }
  function addCloud(m, i) {
    var h = m.hunt, b = h.world.bounds, a = i / 3 * M.TAU + Math.random();
    h.addHazard({ kind: 'cloud', perm: true, life: 1e9, r: 28, seed: i * 2.1,
      x: M.clamp(m.x + Math.cos(a) * 110, b.x0 + 30, b.x1 - 30), y: M.clamp(m.y + Math.sin(a) * 90, b.y0 + 40, b.y1 - 30),
      vx: Math.cos(a + 1.6) * 14, vy: Math.sin(a + 1.6) * 10, strikeT: 2.2 + i * 1.4,
      upd: cloudUpd, drawG: cloudGround, drawA: cloudAir });
  }

  var TC = {
    id: 'thundercrest', name: 'Thundercrest', title: 'Griffin of the Stormpeak', biome: 'storm',
    hp: 9400, speed: 56, bodyR: 20, preferDist: 46, roarPitch: 1.15, weak: 'venom', resist: 'thunder', small: null,
    shardCols: ['#ffe860', '#4a5a9a', '#ffffff'], blood: '#9ab8ff',
    parts: [
      { id: 'head', name: 'Crest', mult: 1.3, breakAt: 0.12, reward: 'storm_crest', breakName: 'Crest broken!', stun: true },
      { id: 'wings', name: 'Wings', mult: 1.12, breakAt: 0.15, reward: 'gale_pinion', breakName: 'Wings torn!' },
      { id: 'tail', name: 'Tail Fan', mult: 1.08, breakAt: 0.13, reward: 'volt_fan', breakName: 'Tail fan torn!' },
      { id: 'body', name: 'Body', mult: 1.0 },
      { id: 'legs', name: 'Talons', mult: 0.85 }
    ],
    init: function (m) { pose(m); m.flap = 0; m.cds.divebomb = 10; m.cds.magroar = 7; m.cds.gridstrike = 3; },
    headPos: function (m) { var an = m.anim, by = bodyY(m); return { x: m.x + (25 + an.lunge * 12) * m.face, y: m.y + by - 13 - an.rear * 10 + an.head * 10 - m.z }; },
    circles: function (m) {
      if (m.dead) return [];
      var an = m.anim, by = bodyY(m), P = m.partById, hp = this.headPos(m);
      return [
        { part: P.head, x: hp.x, y: hp.y, r: 10 },
        C(m, P.body, 0, by, 17),
        C(m, P.wings, -10, by - 22 - an.wing * 6, 14),
        C(m, P.legs, 2, by + 20, 8),
        C(m, P.tail, P.tail.broken ? -28 : -40, by + 2, 9)
      ];
    },
    stateUpdate: function (m, dt) {
      animate(m, dt);
      m.flap += dt * (m.z > 8 ? 12 : 3);
      if (m.state !== 'active' && m.state !== 'windup' && m.z > 0 && !m.atk) m.z = Math.max(0, m.z - dt * 60);
      if (m.phase2 && !m.dead && Math.random() < dt * 5) { var hp = TC.headPos(m); m.hunt.fx.add({ x: hp.x + (Math.random() - 0.5) * 16, y: hp.y - 10 - Math.random() * 8, vy: -20, life: 0.25, col: Math.random() < 0.5 ? '#ffe860' : '#ffffff', size: 1 }); }
      return false;
    },
    onBreak: function (m, part) {
      if (part.id === 'wings') { m.hunt.toast('It can no longer dive-bomb', '#c0c8ff'); if (m.z > 6) { m.z = 0; m.knockDown(3.5, 'Crashed down!'); } }
      if (part.id === 'head') m.hunt.toast('Its Magnet Roar reaches less now', '#c0c8ff');
      if (part.id === 'tail') m.hunt.toast('Its lightning grid shrinks', '#c0c8ff');
    },
    onFlinch: function (m) { if (m.z > 6) m.z = 0; },
    onDown: function (m) { m.z = 0; pose(m, { crouch: 1, head: 0.5 }); },
    onDie: function (m) { m.z = 0; },
    deadUpdate: function (m, dt) { m.z = Math.max(0, m.z - dt * 80); },
    attacks: {
      roar: H.roar(88),
      talon: {
        id: 'talon', w: 3, maxD: 58, windup: 0.55, active: 0.22, recover: 0.55, stam: 8, dmg: 25, kb: 90, shock: true,
        start: function (m, a) { a.data.ang = m.angP(); m.updFace(a.data.ang); pose(m, { lunge: -0.4, rear: 0.4, wing: 0.4 }); },
        tele: function (m, a) { return { type: 'cone', x: m.x, y: m.y, ang: a.data.ang, r: 56, spread: 1.15 }; },
        onActive: function (m, a) { pose(m, { lunge: 1, head: 0.3, jaw: 0.6 }); A().play('swing'); A().play('zap'); m.x += Math.cos(a.data.ang) * 12; m.y += Math.sin(a.data.ang) * 12; },
        onEnd: function (m, a) { if (m.phase2 && !a.data.chain && Math.random() < 0.4) { m.startAttack('talon'); m.atk.data.chain = true; m.atk.windup *= 0.65; } }
      },
      buffet: {
        id: 'buffet', w: 1.6, maxD: 72, cd: 7, windup: 0.6, active: 0.3, recover: 0.6, stam: 10, dmg: 12, kb: 240, gust: true,
        cond: function (m) { return m.hasPart('wings'); },
        start: function (m) { pose(m, { wing: 1.2, rear: 0.6 }); },
        tele: function (m) { return { type: 'circle', x: m.x, y: m.y, r: 66 }; },
        onActive: function (m) { pose(m, { wing: -0.8, rear: 0.2 }); A().play('whoosh'); m.hunt.fx.ring(m.x, m.y, 10, 80, '#e8eeff', 0.4, 3); m.hunt.fx.burst(m.x, m.y, 24, { col: m.hunt.dustCol, type: 'smoke', size: 4, speed: 140, life: 0.5, ground: true }); }
      },
      // lightning on a grid around you: two checkerboard waves; stand where the first just struck
      gridstrike: {
        id: 'gridstrike', w: 3, cd: 7, minD: 20, windup: 0.8, active: 0.4, recover: 0.7, stam: 12,
        start: function (m) { pose(m, { rear: 0.9, head: -0.6, wing: 0.8 }); A().play('snarl', 1.5); },
        windupUpdate: function (m, a, dt) { if (Math.random() < dt * 30) { var hp = TC.headPos(m); spark(m.hunt, hp.x - m.face * 6, hp.y - 12, 1, 40); } },
        onActive: function (m) {
          pose(m, { rear: 0.3, head: 0.2, jaw: 1 });
          var h = m.hunt, p = m.player(), b = h.world.bounds, n = m.hasPart('tail') ? 4 : 3, cell = 30, flip = Math.random() < 0.5 ? 0 : 1;
          var ox = p.x - (n - 1) / 2 * cell + (Math.random() - 0.5) * 10, oy = p.y - (n - 1) / 2 * cell * 0.9 + (Math.random() - 0.5) * 8;
          for (var i = 0; i < n; i++) for (var j = 0; j < n; j++) {
            var odd = (i + j + flip) % 2;
            h.addHazard({ kind: 'blast', x: M.clamp(ox + i * cell, b.x0 + 8, b.x1 - 8), y: M.clamp(oy + j * cell * 0.9, b.y0 + 8, b.y1 - 8), r: 15, delay: odd ? 1.8 : 1.05, showAt: odd ? 1.05 : 0, dmg: 20 * m.dmgMul, shock: true });
          }
          A().play('zap'); h.fx.screenFlash('#e8f0ff', 0.12);
          if (!m.gridShown) { m.gridShown = true; h.toast('Lightning strikes in two waves: step where the first one hit', '#ffe860'); }
        }
      },
      // a charged roar: inside the ring when it goes off, your weapon is magnetized (slower attacks)
      magroar: {
        id: 'magroar', w: 3, cd: 13, maxD: 120, windup: 1.35, active: 0.5, recover: 0.8, stam: 10, noFlinch: true, track: 1,
        start: function (m) { pose(m, { rear: 0.6, head: -0.5, jaw: 0.6, wing: 0.6 }); A().play('snarl', 0.9); },
        tele: function (m) { return { type: 'circle', x: m.x, y: m.y, r: m.hasPart('head') ? 74 : 58 }; },
        windupUpdate: function (m, a, dt, k) {
          var r = m.tele ? m.tele.r : 70;
          if (Math.random() < dt * 40) { var an = Math.random() * M.TAU; m.hunt.fx.add({ x: m.x + Math.cos(an) * r, y: m.y + Math.sin(an) * r * 0.9, vx: -Math.cos(an) * r * 1.6, vy: -Math.sin(an) * r * 1.4, life: 0.45, col: k > 0.7 ? '#ffe860' : '#9fd8ff', size: 1.2, drag: 0 }); }
        },
        onActive: function (m) {
          pose(m, { head: -0.8, jaw: 1, rear: 0.6 });
          var h = m.hunt, p = m.player(), r = m.tele ? m.tele.r : 70;
          A().play('roar', 1.7); A().play('zap'); h.fx.shake(3, 0.4);
          for (var i = 0; i < 3; i++) h.fx.ring(m.x, m.y - 6, r - 10 + i * 6, r + 6, i ? '#9fd8ff' : '#ffe860', 0.35 + i * 0.1, 2);
          if (HC.Shapes.inside({ type: 'circle', x: m.x, y: m.y, r: r }, p.x, p.y) && p.state !== 'faint') {
            if (p.ifr > 0 || p.state === 'dodge') h.fx.text(p.x, p.y - 44, 'Slipped the pull!', '#9fe6ff');
            else p.magnetize(7);
          }
          if (!m.magShown) { m.magShown = true; h.toast('Magnet Roar: roll out of the ring before it goes off', '#9fd8ff'); }
        }
      },
      // signature: climbs into the storm and dives onto you (one-shot unless blocked or dodged)
      divebomb: {
        id: 'divebomb', w: 3, minD: 30, cd: 17, windup: 1.5, active: 0.42, recover: 1.0, stam: 16, dmg: 105, big: true, kb: 180, shock: true, track: 0.7, hitWindow: [0.28, 0.42], signature: true,
        cond: function (m) { return m.hasPart('wings'); },
        start: function (m, a) { pose(m, { rear: 0.5, wing: 1 }); A().play('whoosh'); m.hunt.banner('Dive-bomb!', '#ffe860'); },
        tele: function (m, a) { var p = m.player(); a.data.tx = p.x; a.data.ty = p.y; return { type: 'circle', x: p.x, y: p.y, r: 34 }; },
        windupUpdate: function (m, a, dt, k) {
          m.z = M.lerp(m.z, 92, Math.min(1, dt * 3));
          var p = m.player();
          if (k < 0.7) { m.x = M.lerp(m.x, p.x - m.face * 30, dt * 1.3); m.y = M.lerp(m.y, p.y - 24, dt * 1.3); }
          m.updFace(M.ang(m.x, m.y, a.data.tx, a.data.ty));
          if (Math.random() < dt * 16) spark(m.hunt, m.x + (Math.random() - 0.5) * 40, m.y - m.z - 20, 1, 30);
        },
        onActive: function (m, a) { a.data.z0 = m.z; a.data.x0 = m.x; a.data.y0 = m.y; pose(m, { wing: -0.6, head: 0.5, jaw: 0.6, crouch: -0.3 }); A().play('whoosh'); },
        activeUpdate: function (m, a, dt, k) {
          var kk = M.clamp(k / 0.66, 0, 1);
          m.z = a.data.z0 * (1 - kk * kk);
          m.x = M.lerp(a.data.x0, a.data.tx, kk); m.y = M.lerp(a.data.y0, a.data.ty, kk);
          if (kk >= 1 && !a.data.land) {
            a.data.land = true; m.z = 0;
            var h = m.hunt;
            A().play('explode'); A().play('zap'); h.fx.shake(7, 0.5); h.fx.screenFlash('#fff8c0', 0.25);
            h.bolts.push({ x: a.data.tx, y: a.data.ty, t: 0, seed: Math.random() * 1e6 });
            h.fx.ring(a.data.tx, a.data.ty, 8, 54, '#ffe860', 0.45, 3);
            spark(h, a.data.tx, a.data.ty, 24, 140);
            pose(m, { crouch: 0.8, head: 0.5 });
          }
        },
        onEnd: function (m) { m.z = 0; }
      },
      phase: phaseShift(92, 'The storm breaks!', '#c8d8ff', 'Storm clouds drift overhead: keep out from under them', function (m) {
        for (var i = 0; i < 3; i++) addCloud(m, i);
        m.cds.gridstrike = 2;
      })
    },

    draw: function (m, ctx, cx, cy, time) {
      // painted art (boss_thundercrest strips) replaces the code shapes once it lands
      var art = HC.Assets.get('boss_thundercrest');
      if (art && SP.SPR && SP.SPR.thundercrest) { m.flap = m.flap || 0; m.drawBossSprite(ctx, cx, cy, time, art, SP.SPR.thundercrest); return; }
      var an = m.anim, P = m.partById;
      var x = Math.round(m.x - cx), y = Math.round(m.y - cy);
      shadow(ctx, x, y, 28, 8, m.z);
      if (m.z > 10) shadow(ctx, x, y, 44, 11, m.z + 30);
      var fx = m.fxOpts();
      var lying = m.dead || m.state === 'down';
      var by = -30 + an.crouch * 4 - an.rear * 4 + (lying ? 10 : 0);
      // positive raises the wing tips: folded at rest, spread and beating in the air
      var fl = m.flap, air = Math.min(1, m.z / 20), flapA = Math.sin(fl) * (0.05 + air * 0.55);
      var wingA = Math.max(0, an.wing) * 0.55 + air * 0.65 + flapA - (lying ? 0.25 : 0);
      var moving = m.state === 'idle' && m.z < 4, ph = m.walk * 2.4;
      var pal = { body: '#4a5a9a', dark: '#2c3668', belly: '#c8d4f0', line: '#141a34', crest: '#ffe860', tip: '#ffffff', beak: '#e8c860', eye: m.enraged > 0 ? '#ff6040' : '#9ff0ff', fea: '#5a6cb0', stripe: '#ffe050', talon: '#e8e0c0' };
      function solid(c) { var o = {}; for (var k in pal) o[k] = c; return o; }
      function wing(Q, sx, sy, ang, len, far) {
        var torn = P.wings.broken;
        if (torn) len *= 0.72;
        ctx.save(); ctx.translate(sx, sy); ctx.rotate(ang);
        // arm: shoulder -> elbow -> wrist -> tip, swept up and back
        var el = [-len * 0.3, -len * 0.42], wr = [-len * 0.7, -len * 0.56], tp = [-len, -len * 0.4];
        // trailing edge back to the body
        var te = [[-len * 0.9, -len * 0.08], [-len * 0.62, len * 0.06], [-len * 0.32, len * 0.1], [-len * 0.06, len * 0.12]];
        function outline() { ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(el[0] + 3, el[1] - 4, wr[0], wr[1]); ctx.lineTo(tp[0], tp[1]); te.forEach(function (q) { ctx.lineTo(q[0], q[1]); }); ctx.closePath(); }
        // flight feathers along the trailing edge (drawn first so the covert hides their roots)
        var n = torn ? 4 : 7;
        for (var i = 0; i < n; i++) {
          var u = i / (n - 1), bx = M.lerp(tp[0] + 4, -len * 0.08, u), by2 = M.lerp(tp[1] + 8, len * 0.08, u), fa = 1.85 - u * 0.5, fl2 = len * (0.36 - u * 0.12) * (torn && i % 2 ? 0.5 : 1);
          var ex = bx + Math.cos(fa) * fl2, ey = by2 + Math.sin(fa) * fl2, nx = -Math.sin(fa) * 3.2, ny = Math.cos(fa) * 3.2;
          ctx.fillStyle = Q.line; ctx.beginPath(); ctx.moveTo(bx + nx * 1.3, by2 + ny * 1.3); ctx.lineTo(ex + nx * 0.4, ey + ny * 0.4); ctx.lineTo(ex - nx * 0.4, ey - ny * 0.4); ctx.lineTo(bx - nx * 1.3, by2 - ny * 1.3); ctx.fill();
          ctx.fillStyle = far ? Q.dark : (i % 2 ? Q.fea : Q.body); ctx.beginPath(); ctx.moveTo(bx + nx, by2 + ny); ctx.lineTo(ex + nx * 0.2, ey + ny * 0.2 - 0.8); ctx.lineTo(ex - nx * 0.2, ey - ny * 0.2 - 0.8); ctx.lineTo(bx - nx, by2 - ny); ctx.fill();
          if (!far && i % 2 === 0) { ctx.fillStyle = Q.stripe; ctx.beginPath(); ctx.moveTo(bx + (ex - bx) * 0.55 + nx * 0.7, by2 + (ey - by2) * 0.55 + ny * 0.7); ctx.lineTo(bx + (ex - bx) * 0.8, by2 + (ey - by2) * 0.8); ctx.lineTo(bx + (ex - bx) * 0.55 - nx * 0.7, by2 + (ey - by2) * 0.55 - ny * 0.7); ctx.fill(); }
        }
        // covert feathers: the solid body of the wing
        ctx.fillStyle = Q.line; outline(); ctx.fill();
        ctx.save(); ctx.translate(0.6, 0.8); ctx.scale(0.96, 0.94); ctx.fillStyle = far ? Q.dark : Q.body; outline(); ctx.fill(); ctx.restore();
        if (!far) {
          ctx.fillStyle = Q.fea; ctx.beginPath(); ctx.moveTo(el[0], el[1] + 4); ctx.lineTo(wr[0], wr[1] + 4); ctx.lineTo(tp[0] + 6, tp[1] + 6); ctx.lineTo(te[0][0] + 4, te[0][1] - 4); ctx.lineTo(te[1][0], te[1][1] - 6); ctx.lineTo(te[2][0] + 4, te[2][1] - 8); ctx.closePath(); ctx.fill();
          // a lightning stripe along the wing
          ctx.strokeStyle = Q.stripe; ctx.lineWidth = 1.4; ctx.lineJoin = 'miter';
          ctx.beginPath(); ctx.moveTo(el[0] + 2, el[1] + 7); ctx.lineTo(el[0] - 8, el[1] + 6); ctx.lineTo(el[0] - 6, el[1] + 11); ctx.lineTo(wr[0] + 2, wr[1] + 12); ctx.stroke();
        }
        ctx.strokeStyle = Q.line; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(el[0] + 3, el[1] - 4, wr[0], wr[1]); ctx.lineTo(tp[0], tp[1]); ctx.stroke();
        ctx.strokeStyle = far ? Q.dark : Q.body; ctx.lineWidth = 1.8; ctx.stroke();
        ctx.restore();
      }
      function leg(Q, lx, sw, far) {
        var hx = lx, hy = by + 10, kx = lx + 4 + sw, ky = by + 20, fx2 = lx + sw * 1.4, fy = lying ? by + 22 : -1;
        ctx.strokeStyle = Q.line; ctx.lineWidth = 7; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(kx, ky); ctx.lineTo(fx2, fy); ctx.stroke();
        ctx.strokeStyle = far ? Q.dark : Q.body; ctx.lineWidth = 5; ctx.stroke();
        ctx.strokeStyle = Q.talon; ctx.lineWidth = 1.3;
        for (var t = -1; t <= 1; t++) { ctx.beginPath(); ctx.moveTo(fx2, fy); ctx.lineTo(fx2 + 4 + t, fy + 1.5 + t * 0.6); ctx.stroke(); }
      }
      function paint(Q, alpha) {
        ctx.save(); ctx.globalAlpha = alpha;
        ctx.translate(x, y - Math.round(m.z)); ctx.scale(m.face, 1);
        if (lying) ctx.rotate(0.12);
        // far wing and far leg
        wing(Q, 4, by - 9, wingA * 0.9 + 0.08, 44, true);
        if (!lying || m.state === 'down') leg(Q, 8, moving ? Math.sin(ph + Math.PI) * 4 : 0, true);
        // tail with its feather fan
        var tb = P.tail.broken, tl = tb ? 20 : 34, ta = Math.sin(time * 2) * 3;
        ctx.strokeStyle = Q.line; ctx.lineWidth = 8; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(-12, by + 2); ctx.quadraticCurveTo(-24, by + 8, -12 - tl, by + ta); ctx.stroke();
        ctx.strokeStyle = Q.body; ctx.lineWidth = 5.5; ctx.stroke();
        if (!tb) for (var f = -2; f <= 2; f++) {
          var fa = Math.PI + f * 0.32 + ta * 0.02, ex = -12 - tl, ey = by + ta;
          ctx.fillStyle = Q.line; ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(ex + Math.cos(fa - 0.12) * 16, ey + Math.sin(fa - 0.12) * 16); ctx.lineTo(ex + Math.cos(fa) * 19, ey + Math.sin(fa) * 19); ctx.lineTo(ex + Math.cos(fa + 0.12) * 16, ey + Math.sin(fa + 0.12) * 16); ctx.fill();
          ctx.fillStyle = f % 2 ? Q.fea : Q.stripe; ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(ex + Math.cos(fa - 0.08) * 14, ey + Math.sin(fa - 0.08) * 14); ctx.lineTo(ex + Math.cos(fa) * 17, ey + Math.sin(fa) * 17); ctx.lineTo(ex + Math.cos(fa + 0.08) * 14, ey + Math.sin(fa + 0.08) * 14); ctx.fill();
        }
        // body
        ctx.fillStyle = Q.line; ctx.beginPath(); ctx.ellipse(0, by, 23, 15.5, -an.rear * 0.25, 0, M.TAU); ctx.fill();
        ctx.fillStyle = Q.body; ctx.beginPath(); ctx.ellipse(0, by, 21.5, 14, -an.rear * 0.25, 0, M.TAU); ctx.fill();
        ctx.fillStyle = Q.dark; ctx.beginPath(); ctx.ellipse(-4, by - 6, 13, 5, -0.1, 0, M.TAU); ctx.fill();
        ctx.fillStyle = Q.belly; ctx.beginPath(); ctx.ellipse(9, by + 4, 10, 7, -0.4, 0, M.TAU); ctx.fill();
        // chest ruff feathers
        ctx.fillStyle = Q.belly;
        for (var r = 0; r < 4; r++) { var rx = 12 + r * 2.5, ry = by - 3 + r * 4; ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx + 5, ry + 2); ctx.lineTo(rx, ry + 4); ctx.fill(); }
        // near leg
        if (!lying || m.state === 'down') leg(Q, -4, moving ? Math.sin(ph) * 4 : 0, false);
        // neck and head
        var hp = TC.headPos(m), hx = (hp.x - m.x) * m.face, hy = hp.y - m.y + m.z;
        ctx.strokeStyle = Q.line; ctx.lineWidth = 14; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(11, by - 3); ctx.quadraticCurveTo(17, by - 11, hx - 2, hy + 2); ctx.stroke();
        ctx.strokeStyle = Q.body; ctx.lineWidth = 11.5; ctx.stroke();
        ctx.strokeStyle = Q.belly; ctx.lineWidth = 4.5; ctx.beginPath(); ctx.moveTo(15, by - 2); ctx.quadraticCurveTo(21, by - 12, hx + 1, hy + 5); ctx.stroke();
        ctx.save(); ctx.translate(hx, hy); ctx.rotate(an.head * 0.3 - an.rear * 0.15);
        // crest: tall swept plumes (stubs once broken), glowing in the second phase
        var cb = P.head.broken, glow = m.phase2 ? 0.5 + 0.5 * Math.sin(time * 9) : 0;
        for (var c = 0; c < 4; c++) {
          var ca = -2.2 + c * 0.22, cl = cb ? 6 : 15 - c * 1.5;
          ctx.fillStyle = Q.line; ctx.beginPath(); ctx.moveTo(-2, -4); ctx.lineTo(-2 + Math.cos(ca - 0.15) * cl, -4 + Math.sin(ca - 0.15) * cl); ctx.lineTo(-2 + Math.cos(ca) * (cl + 3), -4 + Math.sin(ca) * (cl + 3)); ctx.lineTo(0, -3); ctx.fill();
          ctx.fillStyle = c % 2 ? Q.crest : Q.tip; ctx.beginPath(); ctx.moveTo(-1.5, -4); ctx.lineTo(-2 + Math.cos(ca - 0.1) * (cl - 1), -4 + Math.sin(ca - 0.1) * (cl - 1)); ctx.lineTo(-2 + Math.cos(ca) * (cl + 1.5), -4 + Math.sin(ca) * (cl + 1.5)); ctx.lineTo(-0.5, -3.5); ctx.fill();
        }
        if (glow && Q === pal) { ctx.globalAlpha = alpha * glow * 0.45; ctx.fillStyle = '#fff6a0'; ctx.beginPath(); ctx.arc(-8, -12, 9, 0, M.TAU); ctx.fill(); ctx.globalAlpha = alpha; }
        // skull
        ctx.fillStyle = Q.line; ctx.beginPath(); ctx.ellipse(0, 0, 10, 7.5, 0, 0, M.TAU); ctx.fill();
        ctx.fillStyle = Q.body; ctx.beginPath(); ctx.ellipse(0, 0, 8.6, 6.2, 0, 0, M.TAU); ctx.fill();
        ctx.fillStyle = Q.belly; ctx.beginPath(); ctx.ellipse(3, 3, 5, 3, 0, 0, M.TAU); ctx.fill();
        // hooked beak (opens with jaw)
        var jw = an.jaw * 4;
        ctx.fillStyle = Q.line; ctx.beginPath(); ctx.moveTo(6, -3.5); ctx.quadraticCurveTo(15, -4, 16, 1); ctx.lineTo(13, 3); ctx.lineTo(6, 2); ctx.fill();
        ctx.fillStyle = Q.beak; ctx.beginPath(); ctx.moveTo(6.5, -2.5); ctx.quadraticCurveTo(14, -3, 14.8, 0.8); ctx.lineTo(12.6, 2); ctx.lineTo(6.5, 1.2); ctx.fill();
        ctx.fillStyle = Q.line; ctx.beginPath(); ctx.moveTo(6, 2.5 + jw * 0.2); ctx.lineTo(13, 3.5 + jw); ctx.lineTo(6, 5 + jw * 0.4); ctx.fill();
        ctx.fillStyle = Q.beak; ctx.beginPath(); ctx.moveTo(6.5, 3 + jw * 0.2); ctx.lineTo(11.5, 3.8 + jw); ctx.lineTo(6.5, 4.3 + jw * 0.4); ctx.fill();
        if (Q === pal) {
          ctx.fillStyle = Q.eye; ctx.beginPath(); ctx.ellipse(3, -2, 2.2, 1.7, 0, 0, M.TAU); ctx.fill();
          ctx.fillStyle = '#101020'; ctx.fillRect(3.4, -3.4, 0.9, 2.8);
          ctx.strokeStyle = Q.line; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.moveTo(0, -4.4); ctx.lineTo(6, -3.6); ctx.stroke();
        }
        ctx.restore();
        // near wing in front
        wing(Q, -2, by - 8, wingA, 48, false);
        ctx.restore();
      }
      paint(pal, 1);
      if (fx.red > 0) paint(solid('#ff3020'), Math.min(0.6, fx.red * 1.2));
      if (fx.flash > 0) paint(solid('#ffffff'), Math.min(0.8, fx.flash));
      if (m.dead) paint(solid('#0a1024'), 0.25);
      m.drawPartFx(ctx, cx, cy, time);
      if (m.state === 'down' && !m.dead) m.drawStarsAt(ctx, x, y - 64, time);
    }
  };
  TC.phase2 = { at: 0.5 };
  SP.thundercrest = TC;
  SP.list = SP.list.concat(['thundercrest']);
})();
