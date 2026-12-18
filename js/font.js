'use strict';
// ---------------------------------------------------------------------------
// font.js - clean vector UI text (rounded sans), same API as the v1 bitmap
// font: draw(ctx, str, x, y, {color, align, scale, outline, shadow}) with y
// as the top of the text, width(str, scale), wrap(str, maxW, scale).
// ---------------------------------------------------------------------------
(function () {
  var FAMILY = '"Avenir Next", "Nunito", "Segoe UI", "Trebuchet MS", "Helvetica Neue", Arial, sans-serif';
  var BASE = 8;           // logical units for scale 1 (about 13 CSS px on a phone)
  var mctx = document.createElement('canvas').getContext('2d');
  var wcache = {};

  function fontStr(scale, weight) { return (weight || 700) + ' ' + (BASE * (scale || 1)).toFixed(2) + 'px ' + FAMILY; }
  // icon glyphs kept from the bitmap font: ~ star, ^ heart
  function fix(str) { return String(str).replace(/~/g, '★').replace(/\^/g, '♥︎'); }

  // Large text setting: small text (hints, descriptions, chips) grows; headings stay, so layouts hold
  function eff(s) { return Font.big && s < 1 ? Math.min(1, s * 1.14) : s; }
  var Font = {
    H: 7, LINE: 11, BASE: BASE, FAMILY: FAMILY, big: false, eff: eff,
    font: fontStr,
    width: function (str, scale) {
      str = fix(str); scale = scale || 1;
      var k = str;
      var w = wcache[k];
      if (w === undefined) {
        mctx.font = fontStr(1);
        w = mctx.measureText(str).width;
        if (Object.keys(wcache).length > 4000) wcache = {};
        wcache[k] = w;
      }
      return w * eff(scale);
    },
    // opts: {color, shadow, align:'left'|'center'|'right', scale, outline, weight}
    draw: function (ctx, str, x, y, opts) {
      str = fix(str);
      opts = opts || {};
      var scale0 = opts.scale || 1, scale = eff(scale0), size = BASE * scale;
      ctx.font = fontStr(scale, opts.weight);
      ctx.textAlign = opts.align === 'center' ? 'center' : opts.align === 'right' ? 'right' : 'left';
      ctx.textBaseline = 'middle';
      var ty = y + size * 0.48;
      if (opts.outline) {
        ctx.lineJoin = 'round';
        ctx.lineWidth = Math.max(1.6, size * 0.24);
        ctx.strokeStyle = opts.outline;
        ctx.strokeText(str, x, ty);
      } else if (opts.shadow !== false) {
        ctx.fillStyle = opts.shadow || 'rgba(6,10,30,0.55)';
        ctx.fillText(str, x + size * 0.06, ty + size * 0.09);
      }
      ctx.fillStyle = opts.color || '#ffffff';
      ctx.fillText(str, x, ty);
      return Font.width(str, scale0);
    },
    wrap: function (str, maxW, scale) {
      var words = String(str).split(' '), lines = [], cur = '';
      words.forEach(function (wd) {
        var t = cur ? cur + ' ' + wd : wd;
        if (Font.width(t, scale) > maxW && cur) { lines.push(cur); cur = wd; } else cur = t;
      });
      if (cur) lines.push(cur);
      return lines;
    }
  };
  HC.Font = Font;
  if (HC.Settings) Font.big = !!HC.Settings.get('bigText');
})();
