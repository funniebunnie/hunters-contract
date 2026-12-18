'use strict';
// ---------------------------------------------------------------------------
// fx.js - particles, damage numbers, slash arcs, screen shake, hit-stop
// ---------------------------------------------------------------------------
(function () {
  function FX() {
    this.parts = [];
    this.ground = [];
    this.nums = [];
    this.arcs = [];
    this.rings = [];
    this.shakeT = 0; this.shakeMag = 0;
    this.stop = 0;
    this.flash = 0; this.flashCol = '#fff';
  }
  HC.FX = FX;
  var P = FX.prototype;
  var MAXP = 420;

  P.clear = function () { this.parts.length = 0; this.ground.length = 0; this.nums.length = 0; this.arcs.length = 0; this.rings.length = 0; };

  P.shake = function (mag, t) {
    if (HC.Settings && !HC.Settings.get('shake')) return; if (mag > this.shakeMag || this.shakeT <= 0) { this.shakeMag = mag; this.shakeT = t || 0.25; } };
  P.hitstop = function (t) { this.stop = Math.max(this.stop, t); };
  // full-screen flashes follow the Shake & flashes setting (off: none at all)
  P.screenFlash = function (col, a) { if (HC.Settings && !HC.Settings.get('shake')) return; this.flashCol = col; this.flash = Math.max(this.flash, a || 0.5); };

  // o: {x,y,z,vx,vy,vz,life,size,col,type,grav,drag,col2}
  P.add = function (o, ground) {
    var arr = ground ? this.ground : this.parts;
    if (arr.length > (HC.lowFx ? 160 : MAXP)) arr.shift();
    o.t = 0; o.life = o.life || 0.6;
    o.z = o.z || 0; o.vz = o.vz || 0;
    o.vx = o.vx || 0; o.vy = o.vy || 0;
    o.size = o.size || 1;
    o.drag = o.drag !== undefined ? o.drag : 2;
    o.grav = o.grav || 0;
    arr.push(o);
    return o;
  };
  P.burst = function (x, y, n, o) {
    if (HC.lowFx) n = Math.ceil(n * 0.5);
    for (var i = 0; i < n; i++) {
      var a = (o.ang !== undefined ? o.ang + (Math.random() - 0.5) * (o.spread || M.TAU) : Math.random() * M.TAU);
      var sp = (o.speed || 60) * (0.4 + Math.random() * 0.8);
      this.add({
        x: x + (Math.random() - 0.5) * (o.jitter || 0), y: y + (Math.random() - 0.5) * (o.jitter || 0), z: o.z || 0,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * (o.flatY || 1), vz: o.vz ? o.vz * (0.6 + Math.random() * 0.8) : 0,
        life: (o.life || 0.5) * (0.6 + Math.random() * 0.8), size: o.size || 1, col: Array.isArray(o.col) ? o.col[(Math.random() * o.col.length) | 0] : o.col,
        type: o.type || 'dot', grav: o.grav || 0, drag: o.drag !== undefined ? o.drag : 3, col2: o.col2
      }, o.ground);
    }
  };
  P.num = function (x, y, val, col, big) {
    this.nums.push({ x: x + (Math.random() - 0.5) * 8, y: y, v: val, col: col || '#ffffff', t: 0, life: 0.8, big: big });
  };
  P.text = function (x, y, str, col) { this.nums.push({ x: x, y: y, v: str, col: col || '#ffffff', t: 0, life: 1.1, txt: true }); };
  P.arc = function (x, y, ang, r, spread, col, life, width) {
    this.arcs.push({ x: x, y: y, a: ang, r: r, s: spread, col: col || '#ffffff', t: 0, life: life || 0.14, w: width || 3 });
  };
  P.ring = function (x, y, r0, r1, col, life, w) { this.rings.push({ x: x, y: y, r0: r0, r1: r1, col: col, t: 0, life: life || 0.4, w: w || 2 }); };

  P.update = function (dt) {
    if (this.shakeT > 0) this.shakeT -= dt;
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 3);
    upd(this.parts, dt); upd(this.ground, dt);
    var i;
    for (i = this.nums.length - 1; i >= 0; i--) { var n = this.nums[i]; n.t += dt; if (n.t >= n.life) this.nums.splice(i, 1); }
    for (i = this.arcs.length - 1; i >= 0; i--) { var a = this.arcs[i]; a.t += dt; if (a.t >= a.life) this.arcs.splice(i, 1); }
    for (i = this.rings.length - 1; i >= 0; i--) { var r = this.rings[i]; r.t += dt; if (r.t >= r.life) this.rings.splice(i, 1); }
  };
  function upd(arr, dt) {
    for (var i = arr.length - 1; i >= 0; i--) {
      var p = arr[i];
      p.t += dt;
      if (p.t >= p.life) { arr.splice(i, 1); continue; }
      var dr = Math.max(0, 1 - p.drag * dt);
      p.vx *= dr; p.vy *= dr;
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.grav) { p.vz -= p.grav * dt; p.z += p.vz * dt; if (p.z < 0) { p.z = 0; p.vz *= -0.35; p.vx *= 0.6; p.vy *= 0.6; } }
      else p.z += p.vz * dt;
    }
  }
  P.shakeOffset = function () {
    if (this.shakeT <= 0) return [0, 0];
    var m = this.shakeMag * Math.min(1, this.shakeT * 5) * 0.8;
    return [(Math.random() * 2 - 1) * m, (Math.random() * 2 - 1) * m];
  };

  function drawArr(ctx, arr, cx, cy) {
    for (var i = 0; i < arr.length; i++) {
      var p = arr[i], k = p.t / p.life;
      var x = p.x - cx, y = p.y - p.z - cy;
      var col = p.col2 && k > 0.5 ? p.col2 : p.col;
      if (p.type === 'smoke') {
        ctx.globalAlpha = (1 - k) * 0.5;
        ctx.fillStyle = col;
        var r = p.size * (0.7 + k * 1.3);
        ctx.beginPath(); ctx.arc(x, y, r, 0, M.TAU); ctx.fill();
      } else if (p.type === 'spark') {
        ctx.globalAlpha = 1 - k * 0.6;
        ctx.strokeStyle = col; ctx.lineWidth = 0.9; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - p.vx * 0.05, y - p.vy * 0.05); ctx.stroke();
      } else if (p.type === 'shard') {
        ctx.globalAlpha = 1 - k * 0.5;
        ctx.fillStyle = col;
        var s = p.size * 0.9, a = p.t * 14 + i;
        ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * s * 1.4, y + Math.sin(a) * s); ctx.lineTo(x - Math.sin(a) * s * 0.6, y + Math.cos(a) * s * 0.6);
        ctx.lineTo(x - Math.cos(a) * s * 1.4, y - Math.sin(a) * s); ctx.lineTo(x + Math.sin(a) * s * 0.6, y - Math.cos(a) * s * 0.6); ctx.closePath(); ctx.fill();
      } else {
        ctx.globalAlpha = k > 0.6 ? 1 - (k - 0.6) / 0.4 : 1;
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.arc(x, y, p.size * 0.65, 0, M.TAU); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }
  P.drawGround = function (ctx, cx, cy) { drawArr(ctx, this.ground, cx, cy); };
  P.drawTop = function (ctx, cx, cy) {
    var i;
    drawArr(ctx, this.parts, cx, cy);
    for (i = 0; i < this.rings.length; i++) {
      var r = this.rings[i], k = r.t / r.life, rr = r.r0 + (r.r1 - r.r0) * M.easeOut(k);
      ctx.globalAlpha = (1 - k) * 0.9;
      ctx.strokeStyle = r.col; ctx.lineWidth = r.w * (1 - k * 0.5);
      ctx.beginPath(); ctx.ellipse(r.x - cx, r.y - cy, rr, rr * 0.6, 0, 0, M.TAU); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // anime crescent slashes
    var op = ctx.globalCompositeOperation;
    for (i = 0; i < this.arcs.length; i++) {
      var a = this.arcs[i], ka = a.t / a.life;
      var x = a.x - cx, y = a.y - cy, R = a.r * (1 + ka * 0.15);
      var a0 = a.a - a.s / 2 + ka * 0.25, a1 = a.a + a.s / 2 * (0.5 + ka * 0.5);
      var th = Math.max(1.2, a.w * 1.3) * (1 - ka * 0.6);
      ctx.globalAlpha = 1 - ka;
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = a.col;
      ctx.beginPath(); ctx.arc(x, y, R + th * 0.5, a0, a1); ctx.arc(x, y, R - th, a1, a0, true); ctx.closePath(); ctx.fill();
      ctx.globalCompositeOperation = op;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(x, y, R + th * 0.2, a0 + (a1 - a0) * 0.15, a1); ctx.arc(x, y, R - th * 0.35, a1, a0 + (a1 - a0) * 0.15, true); ctx.closePath(); ctx.fill();
    }
    ctx.globalCompositeOperation = op;
    ctx.globalAlpha = 1;
  };
  P.drawNums = function (ctx, cx, cy) {
    for (var i = 0; i < this.nums.length; i++) {
      var n = this.nums[i], k = n.t / n.life;
      var bounce = n.txt ? n.t * 18 : (k < 0.25 ? Math.sin(k / 0.25 * Math.PI) * 6 : 0) + k * 8;
      var pop = n.txt ? 1 : (k < 0.12 ? 1 + (1 - k / 0.12) * 0.5 : 1);
      if (k > 0.75) ctx.globalAlpha = 1 - (k - 0.75) / 0.25;
      HC.Font.draw(ctx, String(n.v), n.x - cx, n.y - cy - bounce, { color: n.col, outline: 'rgba(16,20,48,0.95)', align: 'center', scale: (n.big ? 1.45 : n.txt ? 0.85 : 0.9) * pop });
      ctx.globalAlpha = 1;
    }
  };
})();
