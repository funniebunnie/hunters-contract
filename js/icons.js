'use strict';
// ---------------------------------------------------------------------------
// icons.js - clean vector item icons (replace v1's pixel icons). Each icon is
// a 14x14-unit sprite rendered at 4x into a hi-res canvas.
// ---------------------------------------------------------------------------
(function () {
  var RES = 4, cache = {};
  var ELEM = { venom: '#8fdc4a', fire: '#ff8a30', thunder: '#7fd8ff' };
  var SET = { leather: '#c08a58', thorn: '#7fae3c', ember: '#e0582a', dune: '#e0b870', rime: '#9fd4ff', mire: '#6a9a5a', storm: '#8fa4e8' };

  function grad(x, y0, y1, col) {
    var g = x.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, HC.colorMix(col, '#ffffff', 0.45)); g.addColorStop(0.5, col); g.addColorStop(1, HC.colorMix(col, '#000000', 0.35));
    return g;
  }
  function finish(x, fill, col) {
    x.fillStyle = fill; x.fill();
    x.lineJoin = 'round'; x.lineWidth = 0.9; x.strokeStyle = HC.colorMix(col, '#0a1024', 0.7); x.stroke();
  }
  function poly(x, pts) { x.beginPath(); x.moveTo(pts[0][0], pts[0][1]); for (var i = 1; i < pts.length; i++) x.lineTo(pts[i][0], pts[i][1]); x.closePath(); }
  function shine(x, px, py, r) { x.fillStyle = 'rgba(255,255,255,0.85)'; x.beginPath(); x.ellipse(px, py, r, r * 0.6, -0.6, 0, M.TAU); x.fill(); }

  function draw(x, kind, col) {
    col = col || '#b0b8c8';
    switch (kind) {
      case 'ore': poly(x, [[2, 9], [4, 4], [8, 2], [12, 5], [12, 10], [7, 12.5], [3, 12]]); finish(x, grad(x, 2, 12, '#8a90a0'), '#8a90a0');
        x.fillStyle = col; [[6, 6], [9, 8], [5, 9.5]].forEach(function (p) { x.beginPath(); x.arc(p[0], p[1], 1.1, 0, M.TAU); x.fill(); }); shine(x, 6, 4.5, 1); break;
      case 'bone':
        x.lineCap = 'round'; x.strokeStyle = '#7a6a50'; x.lineWidth = 3.6; x.beginPath(); x.moveTo(3.5, 10.5); x.lineTo(10.5, 3.5); x.stroke();
        x.strokeStyle = '#f4ecd8'; x.lineWidth = 2.4; x.stroke();
        [[2.6, 9.8], [4.2, 11.4], [9.8, 2.6], [11.4, 4.2]].forEach(function (p) { x.beginPath(); x.arc(p[0], p[1], 1.7, 0, M.TAU); finish(x, '#f4ecd8', '#c8b890'); });
        break;
      case 'hide': poly(x, [[2, 4], [6, 2], [11, 3], [12.5, 8], [10, 12], [5, 11.5], [1.8, 9]]); finish(x, grad(x, 2, 12, col), col);
        x.strokeStyle = 'rgba(0,0,0,0.2)'; x.lineWidth = 0.5; x.beginPath(); x.moveTo(4, 5); x.quadraticCurveTo(7, 7, 10, 5); x.moveTo(4, 8); x.quadraticCurveTo(7, 10, 10, 8); x.stroke(); break;
      case 'tusk': x.beginPath(); x.moveTo(2.5, 12.5); x.quadraticCurveTo(4, 5, 12.5, 2.5); x.quadraticCurveTo(7, 7, 5.2, 12.8); x.closePath(); finish(x, grad(x, 2, 12, col), col); shine(x, 6, 7, 0.8); break;
      case 'quill': [[2, 12, 12, 2], [5, 12.5, 11.5, 5.5]].forEach(function (q) { x.beginPath(); var a = Math.atan2(q[3] - q[1], q[2] - q[0]), n = 1.3; x.moveTo(q[0] + Math.cos(a + 1.57) * n, q[1] + Math.sin(a + 1.57) * n); x.lineTo(q[2], q[3]); x.lineTo(q[0] - Math.cos(a + 1.57) * n, q[1] - Math.sin(a + 1.57) * n); x.closePath(); finish(x, grad(x, 2, 12, col), col); }); break;
      case 'gem': poly(x, [[7, 1], [12.5, 5], [7, 13], [1.5, 5]]); finish(x, grad(x, 1, 13, col), col);
        x.strokeStyle = 'rgba(255,255,255,0.5)'; x.lineWidth = 0.5; x.beginPath(); x.moveTo(1.5, 5); x.lineTo(12.5, 5); x.moveTo(4.5, 5); x.lineTo(7, 13); x.lineTo(9.5, 5); x.stroke(); shine(x, 5.5, 3.5, 1.1); break;
      case 'scale': x.beginPath(); x.moveTo(7, 1.5); x.bezierCurveTo(12.5, 3, 12.5, 9, 7, 12.8); x.bezierCurveTo(1.5, 9, 1.5, 3, 7, 1.5); finish(x, grad(x, 1, 13, col), col);
        x.strokeStyle = 'rgba(0,0,0,0.22)'; x.lineWidth = 0.6; x.beginPath(); x.moveTo(4, 7); x.quadraticCurveTo(7, 9.5, 10, 7); x.stroke(); shine(x, 5.4, 4.5, 1); break;
      case 'horn': x.beginPath(); x.moveTo(2.5, 12.5); x.quadraticCurveTo(3, 5, 12, 1.8); x.quadraticCurveTo(8, 6, 6.2, 12.6); x.closePath(); finish(x, grad(x, 2, 12, col), col); shine(x, 5, 7, 0.8); break;
      case 'blade': poly(x, [[2, 11.5], [9, 2], [12.5, 3], [6, 12.5]]); finish(x, grad(x, 2, 12, col), col); shine(x, 8.5, 4.5, 0.8); break;
      case 'shell': x.beginPath(); x.arc(7, 7.5, 5.3, 0, M.TAU); finish(x, grad(x, 2, 13, col), col);
        x.strokeStyle = 'rgba(0,0,0,0.25)'; x.lineWidth = 0.6; x.beginPath(); x.arc(8, 6.5, 2.8, 0, M.TAU); x.moveTo(9.4, 5.6); x.arc(8.5, 5.8, 1.1, 0, M.TAU); x.stroke(); shine(x, 5, 5, 0.9); break;
      case 'potion':
        x.beginPath(); x.moveTo(5.5, 2.5); x.lineTo(8.5, 2.5); x.lineTo(8.5, 5.4); x.bezierCurveTo(12.5, 6.5, 12.5, 13, 7, 13); x.bezierCurveTo(1.5, 13, 1.5, 6.5, 5.5, 5.4); x.closePath();
        finish(x, grad(x, 3, 13, '#3ee0b0'), '#20a080'); x.fillStyle = '#b07a48'; x.fillRect(5, 1, 4, 2); shine(x, 5.3, 8.2, 1.1); break;
      case 'coin': x.beginPath(); x.arc(7, 7, 5.5, 0, M.TAU); finish(x, grad(x, 1.5, 12.5, '#ffc838'), '#c89020');
        x.strokeStyle = 'rgba(120,70,0,0.6)'; x.lineWidth = 0.7; x.beginPath(); x.arc(7, 7, 3.6, 0, M.TAU); x.stroke(); shine(x, 5, 4.8, 1); break;
      case 'blades':
        [[2.5, 12, 11.5, 3], [3, 3, 12, 12]].forEach(function (b) { x.lineCap = 'round'; x.strokeStyle = '#2a3040'; x.lineWidth = 2.2; x.beginPath(); x.moveTo(b[0], b[1]); x.lineTo(b[2], b[3]); x.stroke(); x.strokeStyle = col; x.lineWidth = 1.3; x.stroke(); });
        x.fillStyle = '#ffcc50'; x.fillRect(5, 8, 1.6, 1.6); x.fillRect(7.6, 8, 1.6, 1.6); break;
      case 'hammer': x.lineCap = 'round'; x.strokeStyle = '#5a3a20'; x.lineWidth = 2; x.beginPath(); x.moveTo(2.5, 12); x.lineTo(8.5, 5.5); x.stroke(); x.strokeStyle = '#c08a58'; x.lineWidth = 1.1; x.stroke();
        poly(x, [[6, 1], [12.8, 7], [9.6, 10.2], [3, 4]]); finish(x, grad(x, 1, 10, col), col); shine(x, 6.5, 3.5, 0.9); break;
      case 'bow': x.strokeStyle = '#2a2030'; x.lineWidth = 2.4; x.lineCap = 'round'; x.beginPath(); x.moveTo(4, 1.5); x.quadraticCurveTo(12.5, 7, 4, 12.5); x.stroke();
        x.strokeStyle = col; x.lineWidth = 1.4; x.stroke(); x.strokeStyle = '#ffffff'; x.lineWidth = 0.5; x.beginPath(); x.moveTo(4, 1.5); x.lineTo(4, 12.5); x.stroke(); break;
      case 'lance': x.lineCap = 'round'; x.strokeStyle = '#2a3040'; x.lineWidth = 2; x.beginPath(); x.moveTo(1.5, 12.5); x.lineTo(12.8, 1.2); x.stroke(); x.strokeStyle = col; x.lineWidth = 1.1; x.beginPath(); x.moveTo(6.5, 7.5); x.lineTo(12.8, 1.2); x.stroke();
        x.beginPath(); x.moveTo(1.5, 5.5); x.quadraticCurveTo(4.5, 4.6, 7.5, 5.5); x.lineTo(7.2, 9); x.quadraticCurveTo(6, 12, 4.5, 13); x.quadraticCurveTo(3, 12, 1.8, 9); x.closePath(); finish(x, grad(x, 5, 13, '#5a78b8'), '#c8d2e4'); shine(x, 3.6, 7, 0.8); break;
      case 'helm': x.beginPath(); x.moveTo(1.8, 10); x.bezierCurveTo(1.5, 2, 12.5, 2, 12.2, 10); x.closePath(); finish(x, grad(x, 2, 10, col), col);
        x.fillStyle = '#20263a'; x.fillRect(4.5, 8, 5, 2.6); shine(x, 5, 4.8, 1.1); break;
      case 'mail': poly(x, [[2, 3.5], [5, 2], [9, 2], [12, 3.5], [11, 7.5], [10.5, 12.5], [3.5, 12.5], [3, 7.5]]); finish(x, grad(x, 2, 12, col), col);
        x.fillStyle = '#7a5030'; x.fillRect(3.8, 9, 6.4, 1.4); shine(x, 5.5, 4.5, 1); break;
      case 'gloves': [[1.5, 4, -0.25], [7.5, 4, 0.25]].forEach(function (p) { x.save(); x.translate(p[0] + 2.5, p[1] + 4); x.rotate(p[2]); x.beginPath(); HC.rrPath(x, -2.5, -4, 5, 7.5, 2); finish(x, grad(x, -4, 4, col), col); x.fillStyle = '#7a5030'; x.fillRect(-2.6, 2, 5.2, 1.6); x.restore(); }); break;
      case 'legs': [[2.5, 2], [7.5, 2]].forEach(function (p) { x.beginPath(); HC.rrPath(x, p[0], p[1], 4, 8.5, 1.2); finish(x, grad(x, 2, 11, col), col); });
        x.fillStyle = '#7a5030'; x.fillRect(1.8, 10, 5, 3); x.fillRect(7.2, 10, 5, 3); break;
      case 'star': poly(x, [[7, 1], [9, 5], [13, 5.5], [10, 8.5], [11, 13], [7, 10.5], [3, 13], [4, 8.5], [1, 5.5], [5, 5]]); finish(x, grad(x, 1, 13, '#ffd040'), '#c09010'); break;
      case 'skull': x.beginPath(); x.ellipse(7, 6, 5, 4.6, 0, 0, M.TAU); finish(x, '#f0e8d8', '#a09070'); x.fillStyle = '#2a2030'; x.beginPath(); x.ellipse(5, 6.5, 1.2, 1.4, 0, 0, M.TAU); x.ellipse(9, 6.5, 1.2, 1.4, 0, 0, M.TAU); x.fill(); break;
      case 'knife': x.lineCap = 'round'; x.strokeStyle = '#5a3a20'; x.lineWidth = 2; x.beginPath(); x.moveTo(2.5, 11.5); x.lineTo(5, 9); x.stroke();
        poly(x, [[5, 8], [12.5, 1.2], [12.2, 3.6], [7, 10]]); finish(x, grad(x, 1, 10, '#d8e0f0'), '#9098a8'); break;
      default: x.beginPath(); x.arc(7, 7, 5, 0, M.TAU); finish(x, grad(x, 2, 12, col), col);
    }
  }

  function make(kind, col) {
    var key = kind + '|' + col;
    if (cache[key]) return cache[key];
    var c = HC.makeCanvas(14 * RES, 14 * RES);
    c.ctx.imageSmoothingEnabled = true;
    c.ctx.scale(RES, RES);
    draw(c.ctx, kind, col);
    var s = { img: c, w: 14, h: 14, ox: 7, oy: 7, res: RES, hires: true };
    var sil = function (colr) { var q = HC.makeCanvas(c.width, c.height); q.ctx.drawImage(c, 0, 0); q.ctx.globalCompositeOperation = 'source-in'; q.ctx.fillStyle = colr; q.ctx.fillRect(0, 0, c.width, c.height); return q; };
    s.flash = sil('#ffffff'); s.red = sil('#ff3020');
    cache[key] = s;
    return s;
  }

  HC.Art.icon = function (kind, col) { return make(kind, col); };
  HC.Art.matIcon = function (id) { var m = HC.Data.mats[id]; return make(m.icon, m.col); };
  HC.Art.weaponIcon = function (wid) { var w = HC.Data.weapons[wid]; return make(w.type, w.elem ? ELEM[w.elem] : '#c8d2e4'); };
  HC.Art.armorIcon = function (aid) { var a = HC.Data.armor[aid]; return make(a.slot, SET[a.set] || '#aaaaaa'); };
  HC.Art.partnerCol = { pyrepup: '#ff7a30', frostkit: '#7fd8ff', sparkwing: '#ffe050', shellguard: '#5fc890' };
})();
