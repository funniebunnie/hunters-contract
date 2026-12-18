'use strict';
// ---------------------------------------------------------------------------
// species.js - Thornback Grawl, Cinderwing Vharrok, Dunemaw Serpent:
// attacks (telegraphs + hit logic), parts, hit circles, animated rendering
// ---------------------------------------------------------------------------
(function () {
  var SP = {};
  HC.Species = SP;
  var A = function () { return HC.Audio; };

  var NEUTRAL = { crouch: 0, head: 0, jaw: 0, tail: 0, lean: 0, wing: 0, rear: 0, neck: 0, lunge: 0, spin: 0, headZ: 0 };
  function pose(m, o) { m.ptarget = Object.assign({}, NEUTRAL, o || {}); }
  function animate(m, dt, rate) {
    if (!m.anim.crouch && m.anim.crouch !== 0) Object.assign(m.anim, NEUTRAL);
    var tg = m.ptarget || NEUTRAL, k = Math.min(1, dt * (rate || 12));
    for (var key in NEUTRAL) m.anim[key] = M.lerp(m.anim[key] || 0, tg[key] || 0, k);
    if (m.state === 'idle' || m.state === 'flinch' && m.t > 0.3) { if (m.ptarget !== NEUTRAL) m.ptarget = NEUTRAL; }
  }
  function shadow(ctx, x, y, rx, ry, z) {
    var s = Math.max(0.45, 1 - z / 120);
    ctx.fillStyle = 'rgba(0,0,0,' + (0.38 * s).toFixed(2) + ')';
    ctx.beginPath(); ctx.ellipse(x, y, rx * s, ry * s, 0, 0, M.TAU); ctx.fill();
  }
  function C(m, part, lx, ly, r) { return { part: part, x: m.x + lx * m.face, y: m.y + ly - m.z, r: r }; }

  // Shared roar
  function roar(radius) {
    return {
      id: 'roar', windup: 0.45, active: 1.15, recover: 0.35, stam: 0, noFlinch: true,
      start: function (m, a) { a.data.enrage = m.rage >= 100 || m.wantRoar; pose(m, { head: -0.35, crouch: 0.6, rear: 0.2 }); },
      tele: function (m) { return { type: 'circle', x: m.x, y: m.y, r: radius, roar: true }; },
      track: 1,
      onActive: function (m, a) {
        A().play('roar', m.spec.roarPitch); A().duckMusic(0.4, 1.2);
        // the first roar of a hunt (and a second phase) gets a stinger, with the music held down under it
        if (!m.stung || a.def.manual) { m.stung = true; A().play('stinger', m.spec.roarPitch); A().duckMusic(0.2, 1.6); }
        m.hunt.fx.shake(4, 1.0);
        pose(m, { head: -0.6, jaw: 0.9, rear: 0.5, neck: 1 });
        var p = m.player();
        if (HC.Shapes.inside(m.tele, p.x, p.y)) p.cower();
        if (a.data.enrage || m.rage >= 100) {
          m.enraged = m.tempered ? 50 : 38; m.rage = 0; m.everEnraged = true; m.wantRoar = false;
          m.hunt.banner(m.name + ' is enraged!', '#ff6040');
          m.hunt.fx.screenFlash('#ff3010', 0.3);
        }
      },
      activeUpdate: function (m, a, dt) {
        a.data.rt = (a.data.rt || 0) - dt;
        if (a.data.rt <= 0) { a.data.rt = 0.22; var hp = m.spec.headPos(m); m.hunt.fx.ring(hp.x, hp.y, 6, radius * 0.8, 'rgba(255,255,255,0.8)', 0.45, 2); }
      }
    };
  }

  // =============================================================== GRAWL
  SP.grawl = {
    id: 'grawl', name: 'Thornback Grawl', title: 'The Bramble Tyrant', biome: 'forest',
    hp: 6800, speed: 54, bodyR: 22, preferDist: 34, roarPitch: 1.0, weak: 'fire', resist: 'venom',
    small: 'mossling', shardCols: ['#f2e6c4', '#d2bc94', '#9aac4c'], blood: '#c83a3a',
    parts: [
      { id: 'head', name: 'Head', mult: 1.35, breakAt: 0.13, reward: 'grawl_tusk', breakName: 'Tusks broken!', stun: true },
      { id: 'back', name: 'Back', mult: 1.12, breakAt: 0.12, reward: 'thorn_quill', breakName: 'Quills shattered!' },
      { id: 'body', name: 'Body', mult: 1.0 },
      { id: 'tail', name: 'Tail', mult: 1.05 },
      { id: 'legs', name: 'Legs', mult: 0.85 }
    ],
    init: function (m) { pose(m); },
    headPos: function (m) { var an = m.anim; return { x: m.x + (36 + an.lean * 6) * m.face, y: m.y - 30 + an.crouch * 5 + an.head * 8 - m.z }; },
    circles: function (m) {
      if (m.dead) return [];
      var an = m.anim, bx = an.lean * 6, by = -24 + an.crouch * 5, P = m.partById;
      return [
        C(m, P.head, bx + 36, by - 6 + an.head * 8, 12),
        C(m, P.back, bx + 2, by - 12, 13),
        C(m, P.body, bx, by + 2, 17),
        C(m, P.tail, bx - 36, by + 2, 9),
        C(m, P.legs, bx + 14, by + 16, 7),
        C(m, P.legs, bx - 14, by + 16, 7)
      ];
    },
    stateUpdate: function (m, dt) { animate(m, dt); return false; },
    onBreak: function (m, part) {
      if (part.id === 'back') m.hunt.toast('It can no longer fire quills', '#c0c8ff');
      if (part.id === 'head') m.hunt.toast('Its charges are weaker now', '#c0c8ff');
    },
    onDown: function (m) { pose(m, { crouch: 1, head: 0.4 }); },
    attacks: {
      roar: roar(82),
      hook: {
        id: 'hook', w: 3, maxD: 54, windup: 0.6, active: 0.2, recover: 0.6, stam: 8, dmg: 23, kb: 90,
        start: function (m, a) { a.data.ang = m.angP(); m.updFace(a.data.ang); pose(m, { head: -0.5, lean: -0.4, crouch: 0.3 }); A().play('snarl', 1.1); },
        tele: function (m, a) { return { type: 'cone', x: m.x, y: m.y - 4, ang: a.data.ang, r: 54, spread: 1.9 }; },
        onActive: function (m, a) { pose(m, { head: 0.45, lean: 0.8, jaw: 0.5 }); A().play('swing'); m.x += Math.cos(a.data.ang) * 8; m.y += Math.sin(a.data.ang) * 8; },
        recoverUpdate: function (m) { pose(m, { head: 0.2, lean: 0.3 }); },
        onEnd: function (m, a) { if (m.tempered && !a.data.chain && Math.random() < 0.6) { m.startAttack('hook'); m.atk.data.chain = true; m.atk.windup *= 0.55; } }
      },
      charge: {
        id: 'charge', w: function (m) { return m.distP() > 80 ? 4 : 2; }, minD: 46, windup: 0.85, active: 0.72, recover: 0.8, stam: 14, dmg: 36, big: true, kb: 150, track: 0.65,
        start: function (m, a) { pose(m, { crouch: 0.8, head: 0.35, lean: -0.3 }); a.data.n = 0; A().play('snarl', 0.9); },
        tele: function (m, a) {
          a.data.ang = m.angP(); m.updFace(a.data.ang);
          var len = m.hasPart('head') ? 175 : 140;
          return { type: 'line', x: m.x, y: m.y, ang: a.data.ang, len: len, w: 40 };
        },
        windupUpdate: function (m, a, dt) { if (Math.random() < dt * 14) m.hunt.fx.add({ x: m.x - m.face * 16, y: m.y, vx: -m.face * 40, vy: -10, life: 0.4, col: m.hunt.dustCol, type: 'smoke', size: 3 }, true); },
        onActive: function (m, a) { pose(m, { crouch: 0.2, head: 0.5, lean: 1 }); a.data.sx = m.x; a.data.sy = m.y; A().play('stomp'); },
        activeUpdate: function (m, a, dt, k) {
          var len = m.tele ? m.tele.len : 160;
          var spd = len / a.active * (k < 0.8 ? 1.15 : 0.5);
          m.x += Math.cos(a.data.ang) * spd * dt; m.y += Math.sin(a.data.ang) * spd * dt;
          m.walk += dt * 6;
          if (Math.random() < dt * 30) m.hunt.fx.add({ x: m.x + (Math.random() - 0.5) * 20, y: m.y, vx: -Math.cos(a.data.ang) * 30, vy: -Math.sin(a.data.ang) * 30, life: 0.5, col: m.hunt.dustCol, type: 'smoke', size: 4 }, true);
          if (Math.random() < dt * 8) m.hunt.fx.shake(2, 0.1);
        },
        hitShape: function (m) { return { type: 'circle', x: m.x + m.face * 14, y: m.y, r: 26 }; },
        onEnd: function (m, a) {
          pose(m, { crouch: 0.4, head: 0.3 });
          // enraged: chain a second charge
          if (m.enraged > 0 && a.data.n < 1) {
            var n = a.data.n + 1;
            m.startAttack('charge'); m.atk.data.n = n; m.atk.windup *= 0.6;
          }
        }
      },
      pounce: {
        id: 'pounce', w: 2, minD: 38, maxD: 150, windup: 0.72, active: 0.6, recover: 0.7, stam: 12, dmg: 32, big: true, kb: 120, track: 0.75, hitWindow: [0.46, 0.6],
        start: function (m, a) { pose(m, { crouch: 1, head: -0.2, lean: -0.5 }); },
        tele: function (m, a) { var p = m.player(); a.data.tx = p.x; a.data.ty = p.y; return { type: 'circle', x: p.x, y: p.y, r: 32 }; },
        onActive: function (m, a) { a.data.sx = m.x; a.data.sy = m.y; pose(m, { crouch: -0.4, head: -0.3, lean: 0.7, jaw: 0.6 }); m.updFace(M.ang(m.x, m.y, a.data.tx, a.data.ty)); A().play('whoosh'); },
        activeUpdate: function (m, a, dt, k) {
          var kk = M.clamp(k / 0.78, 0, 1);
          m.x = M.lerp(a.data.sx, a.data.tx - m.face * 14, kk); m.y = M.lerp(a.data.sy, a.data.ty, kk);
          m.z = Math.sin(kk * Math.PI) * 42;
          if (kk >= 1 && !a.data.landed) {
            a.data.landed = true; m.z = 0; pose(m, { crouch: 0.9, head: 0.4 });
            m.hunt.fx.shake(5, 0.3); A().play('stomp');
            m.hunt.fx.ring(a.data.tx, a.data.ty, 6, 40, '#e8dcc0', 0.4, 2);
            m.hunt.fx.burst(a.data.tx, a.data.ty, 14, { col: m.hunt.dustCol, type: 'smoke', size: 4, speed: 70, life: 0.6, ground: true });
          }
        },
        onEnd: function (m) { m.z = 0; }
      },
      quills: {
        id: 'quills', w: 2, maxD: 80, cd: 7, windup: 0.95, active: 0.32, recover: 0.65, stam: 14, dmg: 27, kb: 90, quill: true,
        cond: function (m) { return m.hasPart('back'); },
        start: function (m) { pose(m, { crouch: 0.9, head: 0.4 }); A().play('snarl', 1.3); },
        tele: function (m) { return { type: 'circle', x: m.x, y: m.y - 6, r: 66 }; },
        windupUpdate: function (m, a, dt) { m.anim.lean = Math.sin(m.t * 60) * 0.15; },
        onActive: function (m) {
          pose(m, { crouch: -0.2, head: -0.2 });
          A().play('explode');
          m.hunt.fx.shake(4, 0.3);
          for (var i = 0; i < 18; i++) {
            var an = i / 18 * M.TAU;
            m.hunt.fx.add({ x: m.x, y: m.y - 34, vx: Math.cos(an) * 160, vy: Math.sin(an) * 110, life: 0.42, col: '#f2e6c4', type: 'spark', drag: 0 });
          }
          m.hunt.fx.ring(m.x, m.y - 6, 10, 70, '#b4c45a', 0.35, 3);
          // quills stick in the ground around it: stinging patches (Quill Guard shrugs them off)
          var base = Math.random() * M.TAU;
          for (var q = 0; q < 4; q++) {
            var qa = base + q / 4 * M.TAU + (Math.random() - 0.5) * 0.6, qd = 70 + Math.random() * 30;
            m.hunt.addHazard({ kind: 'thorn', x: m.x + Math.cos(qa) * qd, y: m.y + Math.sin(qa) * qd * 0.8, r: 15, life: 6, dps: 7 * m.dmgMul });
          }
        }
      },
      bramble: {
        id: 'bramble', w: 3, cd: 9, maxD: 130, windup: 0.9, active: 0.35, recover: 0.7, stam: 12, dmg: 26, kb: 110, quill: true, track: 0.7,
        cond: function (m) { return m.contract.mod === 'bramble'; },
        start: function (m) { pose(m, { crouch: 0.9, head: 0.6 }); A().play('snarl', 1.2); },
        tele: function (m, a) {
          a.data.ang = m.angP(); m.updFace(a.data.ang);
          var list = [];
          for (var i = -1; i <= 1; i++) list.push({ type: 'line', x: m.x, y: m.y, ang: a.data.ang + i * 0.5, len: 150, w: 16 });
          return { type: 'multi', list: list };
        },
        onActive: function (m, a) {
          pose(m, { crouch: -0.2, head: -0.2 }); A().play('explode'); m.hunt.fx.shake(4, 0.3);
          (m.tele ? m.tele.list : []).forEach(function (l) {
            for (var d = 30; d <= 150; d += 20) m.hunt.fx.burst(m.x + Math.cos(l.ang) * d, m.y + Math.sin(l.ang) * d, 4, { col: ['#9ac850', '#f2e6c4'], type: 'shard', speed: 60, life: 0.5, vz: 70, grav: 200, size: 2 });
            m.hunt.addHazard({ kind: 'thorn', x: m.x + Math.cos(l.ang) * 110, y: m.y + Math.sin(l.ang) * 110, r: 16, life: 7, dps: 6 * m.dmgMul });
          });
        }
      },
      tailslam: {
        id: 'tailslam', w: function (m) { var d = Math.abs(M.angDiff(m.face > 0 ? 0 : Math.PI, m.angP())); return d > 1.9 ? 6 : 0; }, maxD: 66, windup: 0.5, active: 0.22, recover: 0.5, stam: 8, dmg: 22, kb: 110,
        start: function (m, a) { a.data.ang = m.face > 0 ? Math.PI : 0; pose(m, { tail: -0.8, crouch: 0.3, lean: 0.3 }); },
        tele: function (m, a) { return { type: 'cone', x: m.x - m.face * 10, y: m.y - 2, ang: a.data.ang, r: 58, spread: 2.5 }; },
        onActive: function (m) { pose(m, { tail: 1.0, lean: -0.4 }); A().play('swing'); }
      }
    },

    draw: function (m, ctx, cx, cy, time) {
      // a variant (Rimetusk, Brambling) with its own art draws that, untinted
      var own = m.spec.base && HC.Assets.get('boss_' + m.spec.id), art = own || HC.Assets.get('boss_grawl');
      if (art && m.spec.tint && !own) art = HC.tinted(art, m.spec.tint);
      if (art) { m.drawBossSprite(ctx, cx, cy, time, art, (own && SP.SPR[m.spec.id]) || SP.SPR.grawl); return; }
      var G = HC.MArt.grawl, an = m.anim;
      var x = Math.round(m.x - cx), y = Math.round(m.y - cy);
      shadow(ctx, x, y, 34, 9, m.z);
      var fx = m.fxOpts();
      ctx.save();
      ctx.translate(x, y - Math.round(m.z));
      ctx.scale(m.face, 1);
      var lying = m.dead || m.state === 'down';
      var mvAmt = lying ? 0 : (m.state === 'idle' || (m.atk && m.atk.id === 'charge' && m.state === 'active')) ? 1 : 0.2;
      var ph = m.walk * 2.2;
      var bob = Math.round(Math.sin(ph * 2) * mvAmt);
      var bx = Math.round(an.lean * 6), by = Math.round(-24 + an.crouch * 5 + bob + (lying ? 8 : 0));
      if (m.state === 'flinch') bx -= Math.round(Math.sin(Math.min(1, m.t * 3) * Math.PI) * 4);
      var breathe = Math.sin(time * (m.tired > 0 ? 7 : 2.5)) * 0.02;
      function leg(s, lx, phase) {
        var dx = Math.sin(phase) * 5 * mvAmt, dy = -Math.max(0, Math.cos(phase)) * 3 * mvAmt;
        if (lying) HC.drawSprite(ctx, s, bx + lx, by + 2, -1.25 + Math.sin(time * 9 + lx) * (m.dead ? 0 : 0.2), false, 1, 1, fx);
        else HC.drawSprite(ctx, s, bx + lx + dx, by + 3 + dy, 0, false, 1, 1, fx);
      }
      leg(G.legBfar, -11, ph + Math.PI);
      leg(G.legFfar, 17, ph);
      HC.drawSprite(ctx, G.tail, bx - 28, by - 2, -(an.tail * 0.9 + Math.sin(time * 3) * 0.15) + (lying ? 0.4 : 0), true, 1, 1, fx);
      HC.drawSprite(ctx, m.partById.back.broken ? G.bodyBroken : G.body, bx, by, lying ? 0.06 : 0, false, 1, 1 + breathe, fx);
      leg(G.legB, -14, ph);
      leg(G.legF, 14, ph + Math.PI);
      var hr = an.head + (lying ? 0.5 : 0) + (m.tired > 0 ? 0.25 : 0);
      var hx = bx + 30, hy = by - 6 + (lying ? 4 : 0);
      var ca = Math.cos(hr), sa = Math.sin(hr);
      var jaw = Math.max(0, an.jaw) + (m.tired > 0 ? 0.25 : 0) + (m.state === 'idle' ? Math.max(0, Math.sin(time * 1.3)) * 0.08 : 0);
      HC.drawSprite(ctx, G.jaw, hx + ca * 6 - sa * 6, hy + sa * 6 + ca * 6, hr + jaw * 0.7, false, 1, 1, fx);
      HC.drawSprite(ctx, m.partById.head.broken ? G.headBroken : G.head, hx, hy, hr, false, 1, 1, fx);
      // glowing eyes when enraged
      if (m.enraged > 0 && !m.dead) {
        ctx.fillStyle = '#ff3010';
        ctx.fillRect(Math.round(hx + ca * 7 - sa * -4), Math.round(hy + sa * 7 + ca * -4), 2, 1);
      }
      ctx.restore();
      if (m.state === 'down' && !m.dead) drawStars(ctx, x, y - 50, time);
    }
  };

  function drawStars(ctx, x, y, time) {
    for (var i = 0; i < 3; i++) {
      var a = time * 5 + i * 2.1;
      HC.Font.draw(ctx, '~', x + Math.cos(a) * 12 - 2, y + Math.sin(a) * 4, { color: '#ffe060', outline: '#402000' });
    }
  }

  // ============================================================== VHARROK
  SP.vharrok = {
    id: 'vharrok', name: 'Cinderwing Vharrok', title: 'Wyvern of the Ashfall', biome: 'volcano',
    hp: 7200, speed: 46, bodyR: 20, preferDist: 48, roarPitch: 1.3, weak: 'thunder', resist: 'fire',
    small: 'cindermite', shardCols: ['#ff9030', '#382a38', '#ffe060'], blood: '#ff7030',
    parts: [
      { id: 'head', name: 'Head', mult: 1.3, breakAt: 0.12, reward: 'ember_crest', breakName: 'Crest broken!', stun: true },
      { id: 'wings', name: 'Wings', mult: 1.12, breakAt: 0.15, reward: 'wing_membrane', breakName: 'Wings torn!' },
      { id: 'tail', name: 'Tail', mult: 1.1, breakAt: 0.13, reward: 'cinder_tail', breakName: 'Tail severed!' },
      { id: 'body', name: 'Body', mult: 1.0 },
      { id: 'legs', name: 'Legs', mult: 0.85 }
    ],
    init: function (m) { pose(m); m.flap = 0; },
    headPos: function (m) { var an = m.anim, by = -30 + an.crouch * 4; return { x: m.x + (36 + an.lunge * 12) * m.face, y: m.y + by - 20 - an.rear * 10 + an.head * 10 - m.z }; },
    circles: function (m) {
      if (m.dead) return [];
      var an = m.anim, by = -30 + an.crouch * 4 - an.rear * 4, P = m.partById;
      var hp = this.headPos(m);
      var cs = [
        { part: P.head, x: hp.x, y: hp.y, r: 11 },
        C(m, P.body, 0, by, 18),
        C(m, P.wings, -14, by - 22 - an.wing * 6, 15),
        C(m, P.legs, 0, by + 22, 8),
        C(m, P.tail, P.tail.broken ? -30 : -42, by + 6, 9)
      ];
      return cs;
    },
    stateUpdate: function (m, dt) {
      animate(m, dt);
      m.flap += dt * (m.z > 8 ? 11 : 3);
      if (m.state !== 'active' && m.state !== 'windup' && m.z > 0 && !(m.atk)) m.z = Math.max(0, m.z - dt * 60);
      return false;
    },
    onBreak: function (m, part) {
      if (part.id === 'wings') {
        m.hunt.toast('It can no longer take flight', '#c0c8ff');
        if (m.z > 6) { m.z = 0; m.knockDown(3.5, 'Crashed down!'); }
      }
      if (part.id === 'tail') {
        var tp = { x: m.x - m.face * 44, y: m.y - 20 };
        m.hunt.fx.burst(tp.x, tp.y, 20, { col: ['#f8d860', '#382a38'], speed: 90, type: 'shard', size: 2, grav: 200, vz: 90, life: 0.9 });
      }
    },
    onFlinch: function (m) { if (m.z > 6) { m.z = 0; } },
    onDown: function (m) { m.z = 0; pose(m, { crouch: 1, head: 0.5 }); },
    onDie: function (m) { m.z = 0; },
    deadUpdate: function (m, dt) { m.z = Math.max(0, m.z - dt * 80); },
    attacks: {
      roar: roar(90),
      bite: {
        id: 'bite', w: 3, maxD: 60, windup: 0.58, active: 0.22, recover: 0.55, stam: 8, dmg: 24, kb: 90,
        start: function (m, a) { a.data.ang = m.angP(); m.updFace(a.data.ang); pose(m, { lunge: -0.4, head: -0.4, rear: 0.3 }); },
        tele: function (m, a) { return { type: 'cone', x: m.x, y: m.y, ang: a.data.ang, r: 58, spread: 1.1 }; },
        onActive: function (m, a) { pose(m, { lunge: 1, head: 0.3, jaw: 0.8 }); A().play('snarl', 1.4); m.x += Math.cos(a.data.ang) * 10; m.y += Math.sin(a.data.ang) * 10; },
        onEnd: function (m, a) { if (m.tempered && !a.data.chain && Math.random() < 0.55) { m.startAttack('bite'); m.atk.data.chain = true; m.atk.windup *= 0.6; } }
      },
      breath: {
        id: 'breath', w: 3, maxD: 118, windup: 0.95, active: 0.85, recover: 0.75, stam: 15, dmg: 27, kb: 100, fire: true,
        start: function (m, a) { a.data.ang = m.angP(); m.updFace(a.data.ang); pose(m, { rear: 0.8, head: -0.5, neck: 1 }); A().play('snarl', 1.2); },
        tele: function (m, a) { return { type: 'cone', x: m.x + Math.cos(a.data.ang) * 10, y: m.y + Math.sin(a.data.ang) * 6, ang: a.data.ang, r: 112, spread: 0.72 }; },
        windupUpdate: function (m, a, dt) { var hp = SP.vharrok.headPos(m); if (Math.random() < dt * 25) m.hunt.fx.add({ x: hp.x + m.face * 6, y: hp.y + 3, vx: m.face * 20, vy: -10, life: 0.3, col: '#ffb030', size: 1 }); },
        fizzle: function (m) { var hp = SP.vharrok.headPos(m); m.hunt.fx.burst(hp.x + m.face * 8, hp.y, 10, { col: '#6a6070', type: 'smoke', size: 4, speed: 30, life: 0.8 }); m.hunt.toast('Its flame sputters out!', '#a8e8ff'); },
        onActive: function (m) { pose(m, { rear: 0.1, head: 0.35, jaw: 1, lunge: 0.5 }); A().play('breath'); },
        activeUpdate: function (m, a, dt, k) {
          var hp = SP.vharrok.headPos(m), h = m.hunt;
          for (var i = 0; i < 3; i++) {
            var an = a.data.ang + (Math.random() - 0.5) * 0.7, sp = 150 + Math.random() * 60;
            h.fx.add({ x: hp.x + m.face * 8, y: hp.y + 2, vx: Math.cos(an) * sp, vy: Math.sin(an) * sp * 0.9 + 20, life: 0.6, col: Math.random() < 0.5 ? '#ffe060' : '#ff7a20', col2: '#a02010', type: 'smoke', size: 2 + Math.random() * 3, drag: 1 });
          }
          if (!a.data.zones && k > 0.5) {
            a.data.zones = true;
            for (var z = 0; z < 3; z++) {
              var d = 40 + z * 28;
              h.addHazard({ kind: 'zone', x: m.x + Math.cos(a.data.ang) * d, y: m.y + Math.sin(a.data.ang) * d * 0.9, r: 15 + z * 3, life: 3.8, dps: 10 * m.dmgMul });
            }
          }
          h.fx.shake(1.5, 0.1);
        }
      },
      fireballs: {
        id: 'fireballs', w: 2, minD: 50, windup: 0.7, active: 0.75, recover: 0.6, stam: 12,
        start: function (m, a) { a.data.ang = m.angP(); m.updFace(a.data.ang); pose(m, { rear: 0.7, head: -0.5 }); },
        onActive: function (m, a) {
          var p = m.player(), n = m.enraged > 0 ? 4 : 3;
          pose(m, { rear: 0.2, head: 0.3, jaw: 0.9, lunge: 0.4 });
          for (var i = 0; i < n; i++) {
            var ox = i === 0 ? 0 : (Math.random() - 0.5) * 70, oy = i === 0 ? 0 : (Math.random() - 0.5) * 60;
            m.hunt.addHazard({ kind: 'blast', x: p.x + ox + (p.vxSm || 0) * 0.4, y: p.y + oy, r: 24, delay: 0.85 + i * 0.22, dmg: 22 * m.dmgMul, fire: true, from: SP.vharrok.headPos(m) });
          }
          A().play('breath');
        }
      },
      tailspin: {
        id: 'tailspin', w: 3, maxD: 66, windup: 0.72, active: 0.45, recover: 0.6, stam: 10, dmg: 25, kb: 130,
        start: function (m) { pose(m, { crouch: 0.6, lean: -0.5 }); },
        tele: function (m) { return { type: 'circle', x: m.x, y: m.y, r: m.hasPart('tail') ? 60 : 44 }; },
        onActive: function (m) { A().play('swing'); A().play('whoosh'); },
        activeUpdate: function (m, a, dt, k) { m.anim.spin = k * M.TAU; },
        onEnd: function (m) { m.anim.spin = 0; }
      },
      skydive: {
        id: 'skydive', w: 2, minD: 36, cd: 9, windup: 1.25, active: 0.36, recover: 0.95, stam: 16, dmg: 105, big: true, kb: 160, track: 0.72, hitWindow: [0.22, 0.36], signature: true,
        cond: function (m) { return m.hasPart('wings'); },
        start: function (m, a) { pose(m, { rear: 0.5, wing: 1 }); A().play('whoosh'); a.data.sx = m.x; a.data.sy = m.y; },
        tele: function (m, a) { var p = m.player(); a.data.tx = p.x; a.data.ty = p.y; return { type: 'circle', x: p.x, y: p.y, r: 33 }; },
        windupUpdate: function (m, a, dt, k) {
          m.z = M.lerp(m.z, 64, Math.min(1, dt * 3));
          var p = m.player();
          if (k < 0.72) { m.x = M.lerp(m.x, p.x, dt * 1.6); m.y = M.lerp(m.y, p.y - 10, dt * 1.6); }
          m.updFace(M.ang(m.x, m.y, a.data.tx, a.data.ty));
          if (Math.random() < dt * 10) m.hunt.fx.add({ x: m.x + (Math.random() - 0.5) * 50, y: m.y, vx: (Math.random() - 0.5) * 60, life: 0.5, col: m.hunt.dustCol, type: 'smoke', size: 3 }, true);
        },
        onActive: function (m, a) { a.data.z0 = m.z; a.data.x0 = m.x; a.data.y0 = m.y; pose(m, { wing: -0.6, head: 0.5, jaw: 0.6, crouch: -0.3 }); A().play('whoosh'); },
        activeUpdate: function (m, a, dt, k) {
          var kk = M.clamp(k / 0.62, 0, 1);
          m.z = a.data.z0 * (1 - kk * kk);
          m.x = M.lerp(a.data.x0, a.data.tx, kk); m.y = M.lerp(a.data.y0, a.data.ty, kk);
          if (kk >= 1 && !a.data.land) {
            a.data.land = true; m.z = 0;
            A().play('explode'); m.hunt.fx.shake(6, 0.45);
            m.hunt.fx.ring(a.data.tx, a.data.ty, 8, 50, '#ffb060', 0.45, 3);
            m.hunt.fx.burst(a.data.tx, a.data.ty, 20, { col: ['#ffb030', '#ff6020', '#5a4048'], speed: 100, life: 0.6, type: 'smoke', size: 4 });
            pose(m, { crouch: 0.8, head: 0.5 });
          }
        },
        onEnd: function (m) { m.z = 0; }
      },
      gust: {
        id: 'gust', w: 1.5, maxD: 70, cd: 6, windup: 0.6, active: 0.32, recover: 0.6, stam: 10, dmg: 14, kb: 220,
        cond: function (m) { return m.hasPart('wings'); },
        start: function (m) { pose(m, { wing: 1.2, rear: 0.6 }); },
        tele: function (m) { return { type: 'circle', x: m.x, y: m.y, r: 68 }; },
        onActive: function (m) { pose(m, { wing: -0.8, rear: 0.2 }); A().play('whoosh'); m.hunt.fx.ring(m.x, m.y, 10, 80, '#e8e0d0', 0.4, 3); m.hunt.fx.burst(m.x, m.y, 24, { col: m.hunt.dustCol, type: 'smoke', size: 4, speed: 140, life: 0.5, ground: true }); }
      },
      inferno: {
        id: 'inferno', w: 4, cd: 13, windup: 0.9, active: 1.6, recover: 0.9, stam: 18,
        cond: function (m) { return m.enraged > 0 || m.contract.mod === 'meteor'; },
        start: function (m) { pose(m, { rear: 1, head: -0.8, jaw: 1, wing: 1 }); A().play('roar', 1.6); },
        onActive: function (m, a) { a.data.n = 0; a.data.tt = 0; },
        activeUpdate: function (m, a, dt) {
          a.data.tt -= dt;
          if (a.data.tt <= 0 && a.data.n < 7) {
            a.data.tt = 0.2; a.data.n++;
            var p = m.player();
            m.hunt.addHazard({ kind: 'blast', x: p.x + (Math.random() - 0.5) * 90, y: p.y + (Math.random() - 0.5) * 90, r: 22, delay: 0.9, dmg: 22 * m.dmgMul, fire: true, from: { x: m.x, y: m.y - 200 } });
          }
        }
      }
    },

    draw: function (m, ctx, cx, cy, time) {
      var art = HC.Assets.get('boss_vharrok');
      if (art) { m.drawBossSprite(ctx, cx, cy, time, art, SP.SPR.vharrok); return; }
      var V = HC.MArt.vharrok, an = m.anim, P = m.partById;
      var x = Math.round(m.x - cx), y = Math.round(m.y - cy);
      shadow(ctx, x, y, 30, 9, m.z);
      if (m.z > 10) shadow(ctx, x, y, 46, 12, m.z + 30);
      var fx = m.fxOpts();
      var lying = m.dead || m.state === 'down';
      ctx.save();
      ctx.translate(x, y - Math.round(m.z));
      var spinS = an.spin ? Math.cos(an.spin) : 1;
      ctx.scale(m.face * (Math.abs(spinS) < 0.15 ? 0.15 * Math.sign(spinS || 1) : spinS), 1);
      var by = Math.round(-30 + an.crouch * 4 - an.rear * 4 + (lying ? 10 : 0));
      var tilt = -an.rear * 0.28 + (lying ? 0.15 : 0);
      var moving = m.state === 'idle' && m.z < 4;
      var ph = m.walk * 2.4;
      var fl = m.flap;
      var flapA = m.z > 8 ? Math.sin(fl) * 0.7 : Math.sin(fl) * 0.08;
      var wingBase = -0.15 - an.wing * 0.5 + flapA;
      var wingsBroken = P.wings.broken;
      // far wing
      HC.drawSprite(ctx, wingsBroken ? V.wingFarBroken : V.wingFar, 12, by - 12, -wingBase + 0.45 - (lying ? 0.7 : 0), true, 0.85, 0.75, fx);
      // far leg
      if (!lying || m.state === 'down') HC.drawSprite(ctx, V.legFar, 8 + (moving ? Math.sin(ph + Math.PI) * 4 : 0), by + 7, lying ? -1.2 : 0, false, 1, 1, fx);
      // tail chain
      var segs = P.tail.broken ? 3 : 6;
      var tx = -20, ty = by + 4;
      var pts = [];
      for (var i = 0; i < segs; i++) {
        var sway = Math.sin(time * 2.2 + i * 0.7) * i * 0.9 + (m.state === 'windup' && m.atk && m.atk.id === 'tailspin' ? -i * 1.5 : 0);
        tx -= 7; ty += 1.6 + sway * 0.35;
        pts.push([tx, ty + sway]);
      }
      for (var j = segs - 1; j >= 0; j--) HC.drawSprite(ctx, V.tailSeg[j], pts[j][0], pts[j][1], 0, false, 1, 1, fx);
      if (!P.tail.broken) HC.drawSprite(ctx, V.tailTip, pts[segs - 1][0] - 3, pts[segs - 1][1] + 1, Math.PI + Math.sin(time * 2.2) * 0.2, false, 1, 1, fx);
      // body
      HC.drawSprite(ctx, V.body, 0, by, tilt, false, 1, 1 + Math.sin(time * 2.6) * 0.02, fx);
      // near leg
      HC.drawSprite(ctx, V.leg, -2 + (moving ? Math.sin(ph) * 4 : 0), by + 9 - (moving ? Math.max(0, Math.cos(ph)) * 2 : 0), lying ? -1.3 : 0, false, 1, 1, fx);
      // neck + head
      var hp = { x: 34 + an.lunge * 12, y: by - 20 - an.rear * 10 + an.head * 10 + (lying ? 10 : 0) };
      var nx0 = 16, ny0 = by - 8;
      for (var n = 1; n <= 3; n++) {
        var k = n / 4;
        HC.drawSprite(ctx, V.neck, Math.round(M.lerp(nx0, hp.x - 6, k)), Math.round(M.lerp(ny0, hp.y + 2, k) - Math.sin(k * Math.PI) * 4), 0, false, 1, 1, fx);
      }
      var hr = an.head * 0.6 + (lying ? 0.5 : 0);
      var jawA = an.jaw * 0.8 + (m.tired > 0 ? 0.3 : 0);
      var ca = Math.cos(hr), sa = Math.sin(hr);
      HC.drawSprite(ctx, V.jaw, hp.x + ca * 3 - sa * 4, hp.y + sa * 3 + ca * 4, hr + jawA * 0.6, false, 1, 1, fx);
      HC.drawSprite(ctx, P.head.broken ? V.headBroken : V.head, hp.x, hp.y, hr, false, 1, 1, fx);
      if (an.jaw > 0.5 && !m.dead) { ctx.fillStyle = '#ffe060'; ctx.fillRect(Math.round(hp.x + 16), Math.round(hp.y + 3), 3, 2); }
      // near wing
      HC.drawSprite(ctx, wingsBroken ? V.wingBroken : V.wing, 4, by - 8, -wingBase + 0.15 - (lying ? 0.9 : 0), true, 1, 0.9 + Math.sin(fl) * (m.z > 8 ? 0.1 : 0.02), fx);
      ctx.restore();
      if (m.state === 'down' && !m.dead) drawStars(ctx, x, y - 56, time);
    }
  };

  // ============================================================= DUNEMAW
  var NSEG = 12, SPACING = 9;
  var SEG_R = [12, 11, 11, 10, 10, 9, 9, 8, 7, 6, 5, 5];
  function segSprite(D, i) { var r = SEG_R[i]; return D.seg[M.clamp(12 - r, 0, D.seg.length - 1)]; }

  SP.dunemaw = {
    id: 'dunemaw', name: 'Dunemaw Serpent', title: 'The Sand That Swallows', biome: 'desert',
    hp: 9600, speed: 66, bodyR: 15, preferDist: 46, roarPitch: 0.75, weak: 'venom', resist: 'thunder',
    small: 'skitter', shardCols: ['#f6dc98', '#3cb0a4', '#ffffff'], blood: '#e8a040',
    parts: [
      { id: 'head', name: 'Head', mult: 1.3, breakAt: 0.12, reward: 'sand_fang', breakName: 'Fangs broken!', stun: true },
      { id: 'sail', name: 'Sail', mult: 1.15, breakAt: 0.13, reward: 'sail_fin', breakName: 'Sail torn!' },
      { id: 'tail', name: 'Rattle', mult: 1.12, breakAt: 0.12, reward: 'rattle_shell', breakName: 'Rattle cracked!' },
      { id: 'body', name: 'Body', mult: 0.95 }
    ],
    init: function (m) {
      pose(m);
      m.segs = [];
      for (var i = 0; i < NSEG; i++) m.segs.push({ x: 0, y: i * SPACING });
      m.sink = 0; // 0 = surfaced, 1 = fully under sand
      m.headZ = 0;
    },
    placed: function (m) { m.heading = Math.PI / 2; for (var i = 0; i < NSEG; i++) { m.segs[i].x = m.x + Math.sin(i * 0.7) * 6; m.segs[i].y = m.y - i * SPACING * 0.9; } },
    headPos: function (m) { return { x: m.x + Math.cos(m.heading) * 12, y: m.y + Math.sin(m.heading) * 8 - m.headZ - 8 }; },
    circles: function (m) {
      if (m.dead || m.sink > 0.6) return [];
      var P = m.partById, cs = [], hp = this.headPos(m);
      cs.push({ part: P.head, x: hp.x, y: hp.y, r: 13 });
      for (var i = 1; i < NSEG; i++) {
        var s = m.segs[i], z = m.headZ * Math.max(0, 1 - i / 4);
        var part = i >= 2 && i <= 5 ? P.sail : i >= NSEG - 2 ? P.tail : P.body;
        cs.push({ part: part, x: s.x, y: s.y - 8 - z - (part === P.sail ? 6 : 0), r: SEG_R[i] });
      }
      return cs;
    },
    stateUpdate: function (m, dt) {
      animate(m, dt, 10);
      m.headZ = M.lerp(m.headZ, m.anim.headZ, Math.min(1, dt * 10));
      // chain follow
      m.segs[0].x = m.x; m.segs[0].y = m.y;
      for (var i = 1; i < NSEG; i++) {
        var a = m.segs[i - 1], b = m.segs[i], dx = b.x - a.x, dy = b.y - a.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
        var sp = SPACING * (1 - m.sink * 0.4);
        if (d > sp) { b.x = a.x + dx / d * sp; b.y = a.y + dy / d * sp; }
      }
      if (m.burrowed && Math.random() < dt * 30) m.hunt.fx.add({ x: m.x + (Math.random() - 0.5) * 18, y: m.y + (Math.random() - 0.5) * 8, vx: (Math.random() - 0.5) * 50, vz: 40, grav: 160, life: 0.6, col: Math.random() < 0.5 ? '#d8ac64' : '#a07038', size: 2 }, false);
      return false;
    },
    onBreak: function (m, part) {
      if (part.id === 'sail') m.hunt.toast('It burrows more slowly now', '#c0c8ff');
      if (part.id === 'tail') m.hunt.toast('Its rattle has gone quiet', '#c0c8ff');
    },
    onFlinch: function (m) { if (m.burrowed || m.sink > 0.3) return false; },
    onDown: function (m) { m.anim.headZ = 0; m.headZ = 0; m.sink = 0; m.burrowed = false; pose(m, { jaw: 0.8 }); },
    onDie: function (m) { m.sink = 0; m.burrowed = false; m.headZ = 0; },
    // the body slumps out into a loose curve instead of staying bunched up
    deadUpdate: function (m, dt) {
      var k = Math.min(1, dt * 2.5);
      m.segs[0].x = m.x; m.segs[0].y = m.y;
      for (var i = 1; i < NSEG; i++) {
        var a = m.segs[i - 1], b = m.segs[i], dx = b.x - a.x, dy = b.y - a.y, d = Math.sqrt(dx * dx + dy * dy);
        var ang = d > 0.5 ? Math.atan2(dy, dx) : m.heading + Math.PI;
        if (i === 1) ang += M.angDiff(ang, m.heading + Math.PI) * 0.5;
        var tx = a.x + Math.cos(ang) * SPACING * 0.92, ty = a.y + Math.sin(ang) * SPACING * 0.92;
        b.x += (tx - b.x) * k; b.y += (ty - b.y) * k;
      }
    },
    attacks: {
      roar: roar(88),
      lunge: {
        id: 'lunge', w: 3, maxD: 80, windup: 0.6, active: 0.36, recover: 0.6, stam: 8, dmg: 25, kb: 100, track: 0.7,
        start: function (m) { pose(m, { headZ: 8, jaw: 0.2 }); A().play('snarl', 0.9); },
        tele: function (m, a) { a.data.ang = m.angP(); m.heading = M.turnTo(m.heading, a.data.ang, 0.6); return { type: 'line', x: m.x, y: m.y, ang: a.data.ang, len: m.hasPart('head') ? 80 : 66, w: 28 }; },
        onActive: function (m, a) { pose(m, { headZ: 0, jaw: 1 }); m.heading = a.data.ang; A().play('whoosh'); },
        activeUpdate: function (m, a, dt, k) { if (k < 0.7) { var sp = (m.tele ? m.tele.len : 70) / (a.active * 0.7) * 0.85; m.x += Math.cos(a.data.ang) * sp * dt; m.y += Math.sin(a.data.ang) * sp * dt; } },
        hitShape: function (m) { var hp = SP.dunemaw.headPos(m); return { type: 'circle', x: hp.x, y: hp.y + 8 + m.headZ, r: 20 }; },
        // whips its tail round after a lunge if you're close: dodge twice
        onEnd: function (m, a) { pose(m, { jaw: 0.3 }); if (!a.data.chain && m.distP() < 72 && Math.random() < (m.tempered ? 0.7 : 0.45)) { m.startAttack('sweep'); m.atk.data.chain = true; m.atk.windup *= 0.7; } }
      },
      spit: {
        id: 'spit', w: 2, minD: 46, windup: 0.7, active: 0.4, recover: 0.55, stam: 10, track: 0.75,
        start: function (m) { pose(m, { headZ: 14, jaw: 0.6 }); },
        tele: function (m, a) {
          a.data.ang = m.angP(); m.heading = M.turnTo(m.heading, a.data.ang, 0.5);
          var n = m.hasPart('head') ? 3 : 2, list = [];
          for (var i = 0; i < n; i++) list.push({ type: 'line', x: m.x, y: m.y, ang: a.data.ang + (i - (n - 1) / 2) * 0.32, len: 170, w: 14 });
          return { type: 'multi', list: list };
        },
        onActive: function (m, a) {
          pose(m, { headZ: 4, jaw: 1 }); A().play('burrow');
          var hp = SP.dunemaw.headPos(m);
          (m.tele ? m.tele.list : []).forEach(function (l) {
            m.hunt.addHazard({ kind: 'proj', x: m.x + Math.cos(l.ang) * 12, y: m.y + Math.sin(l.ang) * 12, vx: Math.cos(l.ang) * 240, vy: Math.sin(l.ang) * 240, r: 8, life: 0.75, dmg: 22 * m.dmgMul, col: '#d8ac64', sand: true, z: 10 });
          });
          m.tele = null;
        }
      },
      coil: {
        id: 'coil', w: 2, maxD: 64, windup: 0.85, active: 0.25, recover: 0.75, stam: 12, dmg: 32, big: true, kb: 140, tremor: true,
        start: function (m) { pose(m, { headZ: 30, jaw: 0.4 }); A().play('snarl', 0.8); },
        tele: function (m, a) { var hp = { x: m.x + Math.cos(m.heading) * 16, y: m.y + Math.sin(m.heading) * 16 }; return { type: 'circle', x: hp.x, y: hp.y, r: 46 }; },
        windupUpdate: function (m, a, dt) { m.heading = M.turnTo(m.heading, m.angP(), dt * 2); },
        track: 0.6,
        onActive: function (m, a) {
          pose(m, { headZ: -2, jaw: 0.8 }); m.headZ = 4;
          A().play('stomp'); m.hunt.fx.shake(6, 0.35);
          m.hunt.fx.ring(m.tele.x, m.tele.y, 8, 52, '#f2d494', 0.4, 3);
          m.hunt.fx.burst(m.tele.x, m.tele.y, 20, { col: ['#d8ac64', '#f2d494'], type: 'smoke', size: 4, speed: 90, life: 0.6, ground: true });
          var pl = m.player(), dc = M.dist(pl.x, pl.y, m.tele.x, m.tele.y);
          if (dc > m.tele.r && dc < 96) pl.stagger(0.55);
        }
      },
      sweep: {
        id: 'sweep', w: 2, maxD: 70, windup: 0.6, active: 0.35, recover: 0.6, stam: 10, dmg: 24, kb: 140,
        start: function (m) { pose(m, { headZ: 6 }); },
        tele: function (m) { var s = m.segs[6]; return { type: 'circle', x: s.x, y: s.y, r: 52 }; },
        onActive: function (m, a) { A().play('swing'); a.data.h0 = m.heading; },
        activeUpdate: function (m, a, dt, k) {
          var s = m.segs;
          for (var i = 3; i < NSEG; i++) { var ang = a.data.h0 + Math.PI + Math.sin(k * Math.PI) * 1.6 * (i / NSEG); s[i].x = s[2].x + Math.cos(ang) * (i - 2) * SPACING; s[i].y = s[2].y + Math.sin(ang) * (i - 2) * SPACING; }
          if (Math.random() < dt * 30) { var t = s[NSEG - 1]; m.hunt.fx.add({ x: t.x, y: t.y, vx: (Math.random() - 0.5) * 60, vy: -20, life: 0.4, col: m.hunt.dustCol, type: 'smoke', size: 3 }, true); }
        }
      },
      rattle: {
        id: 'rattle', w: 2, maxD: 100, cd: 8, windup: 0.95, active: 0.4, recover: 0.6, stam: 10, dmg: 20, kb: 120, tremor: true,
        cond: function (m) { return m.hasPart('tail'); },
        start: function (m) { pose(m, { headZ: 10 }); A().play('tele'); },
        tele: function (m) { var t = m.segs[NSEG - 1]; return { type: 'circle', x: t.x, y: t.y, r: 62 }; },
        windupUpdate: function (m, a, dt) { if (Math.random() < dt * 10) HC.Audio.play('tele'); var t = m.segs[NSEG - 1]; t.x += Math.sin(m.t * 70) * 0.8; },
        onActive: function (m) { var t = m.segs[NSEG - 1]; A().play('zap'); m.hunt.fx.ring(t.x, t.y, 6, 66, '#ffe860', 0.35, 3); m.hunt.fx.ring(t.x, t.y, 6, 44, '#ffffff', 0.3, 2); }
      },
      whirlpool: {
        id: 'whirlpool', w: 2, cd: 11, minD: 30, windup: 0.95, active: 0.3, recover: 0.7, stam: 12, track: 0.8,
        cond: function (m) { return m.contract.mod === 'quicksand'; },
        start: function (m) { pose(m, { headZ: 22, jaw: 0.7 }); A().play('snarl', 0.7); },
        tele: function (m) { var p = m.player(); return { type: 'circle', x: p.x, y: p.y, r: 46 }; },
        onActive: function (m) {
          pose(m, { headZ: 4, jaw: 1 }); A().play('burrow'); A().play('rumble');
          m.hunt.addHazard({ kind: 'sand', x: m.tele.x, y: m.tele.y, r: 46, life: 6, pull: 34, dps: 8 * m.dmgMul });
          m.hunt.fx.ring(m.tele.x, m.tele.y, 8, 50, '#e8cc90', 0.5, 3);
        }
      },
      burrow: {
        id: 'burrow', w: function (m) { return m.distP() > 90 ? 4 : 2; }, cd: 7.5, windup: 0.75, active: 2.7, recover: 0.8, stam: 16, dmg: 105, big: true, kb: 170, signature: true,
        start: function (m, a) { pose(m, { headZ: 0, jaw: 0 }); A().play('burrow'); a.data.lock = false; },
        windupUpdate: function (m, a, dt, k) { m.sink = k; if (Math.random() < dt * 20) m.hunt.fx.add({ x: m.x + (Math.random() - 0.5) * 30, y: m.y, vz: 60, grav: 200, vx: (Math.random() - 0.5) * 50, life: 0.6, col: '#d8ac64', size: 2 }); },
        onActive: function (m, a) {
          m.sink = 1; m.burrowed = true; a.data.lock = false; A().play('rumble'); a.data.travel = m.hasPart('sail') ? 1.4 : 1.9; a.active = a.data.travel + 1.6;
          m.hunt.fx.ring(m.x, m.y, 10, 110, '#e8cc90', 0.5, 2.5); m.hunt.fx.shake(4, 0.5);
          if (m.distP() < 130) m.player().stagger(0.8);
          a.data.spark = m.hunt.partner && m.hunt.partner.id === 'sparkwing';
        },
        activeUpdate: function (m, a, dt) {
          var p = m.player();
          var travel = a.data.travel;
          if (a.data.spark && !a.data.zapped && m.t >= 0.75 && m.t < travel) {
            // Sparkwing spots the mound and zaps it: it surfaces early, right here
            a.data.zapped = true; a.data.travel = travel = m.t; a.data.forced = true; a.active = m.t + 1.45;
            m.hunt.bolts.push({ x: m.x, y: m.y, t: 0, seed: Math.random() * 1e6 });
            m.hunt.fx.screenFlash('#fffbe0', 0.2); A().play('zap');
            m.hunt.fx.text(m.x, m.y - 30, 'Zapped up!', '#fff070');
          }
          if (m.t < travel) {
            var ang = m.angP(), d = m.distP();
            var spd = (m.hasPart('sail') ? 150 : 105) * Math.min(1, d / 30);
            m.x += Math.cos(ang) * spd * dt; m.y += Math.sin(ang) * spd * dt; m.heading = ang;
            if (Math.random() < dt * 4) A().play('rumble');
          } else if (!a.data.lock) {
            a.data.lock = true;
            if (!a.data.forced) { m.x = p.x; m.y = p.y; }
            m.tele = { type: 'circle', x: m.x, y: m.y, r: 38, prog: 0 };
            HC.Audio.play('tele');
          }
          if (a.data.lock && !a.data.erupt) {
            m.tele.prog = M.clamp((m.t - travel) / 1.05, 0, 1);
            if (m.t >= travel + 1.05) {
              a.data.erupt = true; m.burrowed = false; m.sink = 0; m.tele.active = true;
              a.data.hitT = m.t;
              pose(m, { headZ: 36, jaw: 1 }); m.headZ = 30;
              m.heading = -Math.PI / 2;
              for (var i = 0; i < NSEG; i++) { m.segs[i].x = m.x + (i % 2 ? 4 : -4); m.segs[i].y = m.y + i * 3; }
              A().play('explode'); A().play('roar', 0.6); m.hunt.fx.shake(7, 0.5);
              m.hunt.fx.burst(m.x, m.y, 34, { col: ['#d8ac64', '#f2d494', '#a07038'], speed: 130, life: 0.8, grav: 220, vz: 140, size: 2 });
              m.hunt.fx.ring(m.x, m.y, 10, 56, '#f2d494', 0.5, 3);
              var dp = m.distP();
              if (dp > 38 && dp < 110) m.player().stagger(0.6);
            }
          }
          if (a.data.erupt && m.t > a.data.hitT + 0.3) { m.tele = null; pose(m, { headZ: 10, jaw: 0.4 }); }
          if (a.data.erupt && a.data.forced && !a.data.downed && m.t > a.data.hitT + 0.32) { a.data.downed = true; a.data.noRep = true; }
          if (a.data.erupt && !a.data.noRep && m.t > a.data.hitT + 0.32 && (m.enraged > 0 || m.contract.mod === 'quicksand') && (a.data.rep || 0) < 1 && !a.data.queued) {
            a.data.queued = true;
          }
        },
        hitShape: function (m, a) { return a.data.erupt && m.t <= a.data.hitT + 0.3 ? { type: 'circle', x: m.x, y: m.y, r: 38 } : null; },
        onEnd: function (m, a) {
          m.burrowed = false; m.sink = 0;
          if (!a.data.erupt) { m.tele = null; }
          if (a.data.downed) { m.knockDown(3.2, 'Zapped out of the sand!'); return; }
          if (a.data.queued) { var rep = (a.data.rep || 0) + 1; m.cds.burrow = 0; m.startAttack('burrow'); m.atk.data.rep = rep; m.atk.windup = 0.35; }
        }
      }
    },

    // whole-serpent art: one sprite over the body's centre, leaning toward the head
    drawWhole: function (m, ctx, cx, cy, time, art) {
      var cfg = SP.SPR.dunemaw, gx = 0, gy = 0, n = m.segs.length;
      for (var i = 0; i < n; i++) { gx += m.segs[i].x; gy += m.segs[i].y; }
      gx /= n; gy /= n;
      var sv = { x: m.x, y: m.y, face: m.face };
      var hx = Math.cos(m.heading);
      m.face = Math.abs(hx) > 0.2 ? (hx < 0 ? -1 : 1) : (m.face || 1);
      m.x = gx + (sv.x - gx) * 0.35; m.y = gy + (sv.y - gy) * 0.35;
      ctx.save();
      ctx.globalAlpha = 1 - m.sink;
      ctx.translate(0, m.sink * 12 + cfg.wholeY);
      try { m.drawBossSprite(ctx, cx, cy, time, art, { w: cfg.wholeW, foot: 0.62, facesLeft: false }); }
      finally { m.x = sv.x; m.y = sv.y; m.face = sv.face; ctx.restore(); }
    },
    drawSprite: function (m, ctx, cx, cy, time, art) {
      var P = m.partById, an = m.anim, fx = m.fxOpts(), i;
      var base = art.avg || '#d8ac64';
      var light = HC.colorMix(base, '#fff4dc', 0.45), dark = HC.colorMix(base, '#2a1a10', 0.45), sailC = '#3cb0a4';
      if (m.burrowed) {
        var mx = m.x - cx, my = m.y - cy;
        HC.softShadow(ctx, mx, my + 2, 22, 7, 0.35);
        ctx.fillStyle = HC.colorMix(base, '#6a4a28', 0.35); ctx.beginPath(); ctx.ellipse(mx, my, 18, 7 + Math.sin(time * 20), 0, Math.PI, M.TAU); ctx.fill();
        ctx.fillStyle = light; ctx.beginPath(); ctx.ellipse(mx - 2, my - 2.5, 11, 3.4, 0, Math.PI, M.TAU); ctx.fill();
        return;
      }
      var sinkA = 1 - m.sink, sinkY = m.sink * 10;
      for (i = NSEG - 1; i >= 0; i -= 2) { var sh = m.segs[i]; HC.softShadow(ctx, sh.x - cx, sh.y - cy + 2, SEG_R[i] + 4, 4.5, 0.3 * sinkA); }
      ctx.save();
      ctx.globalAlpha = sinkA;
      for (i = NSEG - 1; i >= 1; i--) {
        var s = m.segs[i], z = m.headZ * Math.max(0, 1 - i / 4);
        var sx = s.x - cx, sy = s.y - cy - 8 - z + sinkY, r = SEG_R[i] * 1.12;
        if (i === NSEG - 1) {
          var pa = m.segs[i - 1], ra = M.ang(pa.x, pa.y, s.x, s.y);
          var shake = m.state === 'windup' && m.atk && m.atk.id === 'rattle' ? Math.sin(time * 70) * 0.3 : Math.sin(time * 9) * 0.05;
          ctx.save(); ctx.translate(sx, sy); ctx.rotate(ra + shake);
          for (var q = 0; q < (P.tail.broken ? 1 : 3); q++) {
            ctx.fillStyle = q % 2 ? '#f6dc98' : '#c89a50'; ctx.strokeStyle = 'rgba(40,24,10,0.6)'; ctx.lineWidth = 0.7;
            ctx.beginPath(); ctx.ellipse(5 + q * 4.5, 0, 3.4, 4.2 - q * 0.6, 0, 0, M.TAU); ctx.fill(); ctx.stroke();
          }
          ctx.restore();
        }
        var g = ctx.createRadialGradient(sx - r * 0.35, sy - r * 0.45, r * 0.1, sx, sy, r * 1.05);
        g.addColorStop(0, light); g.addColorStop(0.6, base); g.addColorStop(1, dark);
        ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(sx, sy, r, r * 0.86, 0, 0, M.TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(40,24,10,0.55)'; ctx.lineWidth = 0.7; ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.beginPath(); ctx.ellipse(sx - r * 0.25, sy - r * 0.4, r * 0.45, r * 0.22, -0.4, 0, M.TAU); ctx.fill();
        if (fx.flash > 0) { ctx.globalAlpha = sinkA * fx.flash; ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.ellipse(sx, sy, r, r * 0.86, 0, 0, M.TAU); ctx.fill(); ctx.globalAlpha = sinkA; }
        if (i >= 2 && i <= 5 && !P.sail.broken) {
          var hgt = (14 - Math.abs(i - 3.5) * 3) * (1 + 0.06 * Math.sin(time * 3 + i));
          ctx.fillStyle = sailC; ctx.strokeStyle = 'rgba(10,50,50,0.7)';
          ctx.beginPath(); ctx.moveTo(sx - r * 0.6, sy - r * 0.6); ctx.quadraticCurveTo(sx - 1, sy - r - hgt * 1.1, sx + 2, sy - r - hgt); ctx.lineTo(sx + r * 0.6, sy - r * 0.55); ctx.closePath(); ctx.fill(); ctx.stroke();
          ctx.strokeStyle = 'rgba(220,255,250,0.55)'; ctx.lineWidth = 0.5; ctx.beginPath(); ctx.moveTo(sx - 1, sy - r * 0.7); ctx.lineTo(sx + 1, sy - r - hgt * 0.85); ctx.stroke();
        } else if (i >= 2 && i <= 5) {
          ctx.fillStyle = HC.colorMix(sailC, '#000000', 0.3); ctx.beginPath(); ctx.moveTo(sx - r * 0.5, sy - r * 0.6); ctx.lineTo(sx, sy - r - 4); ctx.lineTo(sx + r * 0.5, sy - r * 0.6); ctx.closePath(); ctx.fill();
        }
      }
      ctx.restore();
      // head sprite
      var hx = m.x - cx, hy = m.y - cy - 8 - m.headZ + sinkY + SP.SPR.dunemaw.w * art.h / art.w * 0.45;
      var c = Math.cos(m.heading), fl = c < -0.05 ? -1 : 1;
      var jaw = an.jaw + (m.tired > 0 ? 0.3 : 0);
      var lying = m.state === 'down' || m.dead;
      // pose frames for the head (js/anim.js); the body stays procedural
      var hw = SP.SPR.dunemaw.w, hay = 0.9, fr = HC.Anim ? m.updateFrames(time) : null;
      if (fr) {
        var anc = m.frames.anchor(), u = HC.Anim.unit('dunemaw', hw, true);
        if (u) { art = fr; hw = fr.ow * u * (anc.scale || 1); hay = anc.foot || hay; if (fr) jaw *= 0.3; }
      }
      ctx.save(); ctx.globalAlpha = sinkA;
      HC.drawActor(ctx, art, hx, hy, { w: hw, ay: hay, flip: (fl < 0) !== !!art.facesLeft, rot: (Math.sin(m.heading) * 0.25 - jaw * 0.12 + (lying ? 0.4 : 0)) * fl, sy: 1 + jaw * 0.05, sx: 1 - jaw * 0.03, flash: fx.flash, red: fx.red * 1.6, dark: m.dead ? 0.22 : 0, pivot: 0.4 });
      ctx.restore();
      m.drawPartFx(ctx, cx, cy, time);
      if (m.state === 'down' && !m.dead) m.drawStarsAt(ctx, hx, hy - 40, time);
    },
    draw: function (m, ctx, cx, cy, time) {
      var art = HC.Assets.get('boss_dunemaw_head');
      if (art && SP.SPR.dunemaw.whole && !m.burrowed) { SP.dunemaw.drawWhole(m, ctx, cx, cy, time, art); return; }
      if (art) { SP.dunemaw.drawSprite(m, ctx, cx, cy, time, art); return; }
      var D = HC.MArt.dunemaw, P = m.partById, an = m.anim;
      var fx = m.fxOpts();
      var i;
      if (m.burrowed) {
        // travelling mound
        var mx = Math.round(m.x - cx), my = Math.round(m.y - cy);
        ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(mx, my + 2, 18, 6, 0, 0, M.TAU); ctx.fill();
        ctx.fillStyle = '#b68446'; ctx.beginPath(); ctx.ellipse(mx, my, 16, 6 + Math.sin(time * 20), 0, Math.PI, M.TAU); ctx.fill();
        ctx.fillStyle = '#e6c07a'; ctx.beginPath(); ctx.ellipse(mx - 2, my - 2, 10, 3, 0, Math.PI, M.TAU); ctx.fill();
        return;
      }
      var sinkA = 1 - m.sink;
      // shadows
      for (i = NSEG - 1; i >= 0; i -= 2) { var sh = m.segs[i]; ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ctx.ellipse(Math.round(sh.x - cx), Math.round(sh.y - cy + 2), SEG_R[i] + 2, 4, 0, 0, M.TAU); ctx.fill(); }
      var sinkY = m.sink * 10;
      // body from tail to neck
      for (i = NSEG - 1; i >= 1; i--) {
        var s = m.segs[i], z = m.headZ * Math.max(0, 1 - i / 4);
        var sx = s.x - cx, sy = s.y - cy - 8 - z + sinkY;
        if (i === NSEG - 1) {
          var pa = m.segs[i - 1], ra = M.ang(pa.x, pa.y, s.x, s.y);
          var shake = m.state === 'windup' && m.atk && m.atk.id === 'rattle' ? Math.sin(time * 70) * 0.3 : Math.sin(time * 9) * 0.05;
          HC.drawSprite(ctx, P.tail.broken ? D.rattleBroken : D.rattle, sx, sy, ra + shake, false, 1, 1, { flash: fx.flash, red: fx.red, alpha: sinkA });
        }
        HC.drawSprite(ctx, segSprite(D, i), sx, sy, 0, false, 1, 1, { flash: fx.flash, red: fx.red, alpha: sinkA });
        if (i >= 2 && i <= 5) {
          var sail = P.sail.broken ? D.sailBroken : D.sail;
          var sc = 0.72 - Math.abs(i - 3.5) * 0.12;
          HC.drawSprite(ctx, sail, sx, sy - 3, Math.sin(time * 2 + i) * 0.06, false, sc, sc + 0.1 * Math.sin(time * 3 + i), { flash: fx.flash, red: fx.red, alpha: sinkA });
        }
      }
      // head
      var hx = m.x - cx, hy = m.y - cy - 8 - m.headZ + sinkY;
      var h = m.heading;
      var jaw = an.jaw + (m.tired > 0 ? 0.3 : 0) + (m.state === 'idle' ? Math.max(0, Math.sin(time * 2)) * 0.15 : 0);
      ctx.save();
      ctx.translate(Math.round(hx), Math.round(hy));
      ctx.rotate(h);
      if (sinkA < 1) ctx.globalAlpha = sinkA;
      var mand = P.head.broken ? D.mandBroken : D.mand;
      ctx.save(); ctx.translate(27, -7); ctx.rotate(-0.15 - jaw * 0.5); HC.drawSprite(ctx, mand, 0, 0, 0, false, 0.75, 0.8, fx); ctx.restore();
      ctx.save(); ctx.translate(27, 7); ctx.rotate(0.15 + jaw * 0.5); ctx.scale(1, -1); HC.drawSprite(ctx, mand, 0, 0, 0, false, 0.75, 0.8, fx); ctx.restore();
      HC.drawSprite(ctx, P.head.broken ? D.headBroken : D.head, 0, 0, 0, false, 1, 1, fx);
      if (m.enraged > 0 && !m.dead) { ctx.fillStyle = '#ff4020'; ctx.fillRect(8, -10, 2, 2); ctx.fillRect(8, 9, 2, 2); }
      ctx.restore();
      ctx.globalAlpha = 1;
      if (m.state === 'down' && !m.dead) drawStars(ctx, Math.round(hx), Math.round(hy) - 22, time);
    }
  };

  SP.list = ['grawl', 'vharrok', 'dunemaw'];
  // sprite placement per boss PNG: world width, foot line (fraction of height), art facing
  // shared helpers for species added in other files (species2.js)
  SP._h = { pose: pose, animate: animate, shadow: shadow, C: C, roar: roar, drawStars: drawStars, NEUTRAL: NEUTRAL };

  SP.SPR = {
    grawl: { w: 114, foot: 0.97 },
    vharrok: { w: 128, foot: 0.96, facesLeft: false, flaps: true },
    // whole: the file is the entire coiled serpent, not just a head; it is drawn over the
    // middle of the body (hit-boxes stay on the segments), wholeW wide, centred at wholeY
    dunemaw: { w: 46, facesLeft: false, whole: true, wholeW: 96, wholeY: -8 },
    // drawn from boss_thundercrest strips once they land (until then from code, js/species3.js)
    thundercrest: { w: 118, foot: 0.96, facesLeft: false, flaps: true }
  };
})();
