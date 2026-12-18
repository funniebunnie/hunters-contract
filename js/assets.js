'use strict';
// ---------------------------------------------------------------------------
// assets.js - optional PNG art (assets/sprites, assets/bg). Every file is
// optional: anything missing falls back to the code-drawn art. Loaded images
// are trimmed of transparent margins, downscaled to what the screen needs,
// and get white / red silhouettes for hit flashes. Also the shared helpers
// for drawing upright sprites with procedural squash, lean and flashes.
// ---------------------------------------------------------------------------
(function () {
  // max pixel size (longest side) kept in memory per asset
  var LIST = {
    hero_leather: ['sprites', 440], hero_thorn: ['sprites', 440], hero_ember: ['sprites', 440], hero_dune: ['sprites', 440],
    weapon_blades: ['sprites', 300], weapon_hammer: ['sprites', 320], weapon_bow: ['sprites', 320],
    boss_grawl: ['sprites', 1000], boss_vharrok: ['sprites', 1000], boss_dunemaw_head: ['sprites', 640],
    mob_mossling: ['sprites', 240], mob_cindermite: ['sprites', 240], mob_skitter: ['sprites', 240],
    partner_pyrepup: ['sprites', 240], partner_frostkit: ['sprites', 240], partner_sparkwing: ['sprites', 240], partner_shellguard: ['sprites', 240],
    arena_glade: ['bg', 2048, true], arena_caldera: ['bg', 2048, true], arena_dunes: ['bg', 2048, true],
    camp: ['bg', 1600, true], portrait_hero: ['bg', 360, true],
    // bosses with no art yet (code-drawn until a file lands): Thundercrest draws its own; Rimetusk
    // and Brambling use the Grawl's art, tinted, until they have their own; the Hydra's parts are
    // registered for later (nothing draws them yet)
    boss_thundercrest: ['sprites', 1000], boss_rimetusk: ['sprites', 1000], boss_brambling: ['sprites', 1000],
    boss_hydra_body: ['sprites', 1000], boss_hydra_head: ['sprites', 640], boss_hydra_neck: ['sprites', 400],
    mob_frostling: ['sprites', 240]
  };
  // painted arenas per biome (js/world.js): ground_<biome> is the whole fighting floor (replaces
  // the code floor), far_<biome> the far scenery band above the horizon; prop_<biome>_<name> cut-outs
  // come from a pack (its props.json says tall / mid / small)
  ['forest', 'volcano', 'desert', 'snow', 'swamp', 'storm'].forEach(function (b) {
    LIST['ground_' + b] = ['bg', 1800, true]; LIST['far_' + b] = ['bg', 1260, true];
  });
  var PROP_SIDE = { tall: 420, mid: 220, small: 110 };
  // optional pose frames (js/anim.js): same size limit as their base still
  var CAT = null;
  if (HC.Anim) { CAT = HC.Anim.catalog(); Object.keys(CAT).forEach(function (n) { if (LIST[CAT[n]]) LIST[n] = [LIST[CAT[n]][0], LIST[CAT[n]][1]]; }); }
  var A = { img: {}, status: {}, LIST: LIST, base: 'assets/' };
  // Which way each PNG's subject faces as drawn. Everything is flipped from this at draw
  // time, so a replacement file only needs its entry changed here. Default: 'right'.
  A.FACES = { boss_grawl: 'left', boss_vharrok: 'left', boss_dunemaw_head: 'left', partner_pyrepup: 'left', partner_frostkit: 'left', partner_sparkwing: 'left', partner_shellguard: 'left', mob_cindermite: 'left', mob_skitter: 'left', hero_leather: 'right', hero_thorn: 'right', hero_ember: 'right', hero_dune: 'right' };
  // Files whose background removal left solid white pockets (e.g. inside a tail loop):
  // white regions bigger than `min` pixels (at loaded size) become transparent.
  A.KNOCK = { boss_vharrok: { min: 60 } };
  // Known-bad files (scenery baked in) fall back to code art until replaced; matched by
  // original size + average colour, so a new file under the same name is used at once.
  // dev/pack.py leaves the same files out by checksum.
  A.REJECT = { mob_mossling: '320x302#98ba98' };
  HC.Assets = A;

  // ------------------------------------------------------------ art packs
  // assets/packs/<id>/ (see dev/packs.py) replace any of the files above by name. The anime
  // art in assets/sprites + assets/bg is the built-in pack 'anime'. A build lists the packs in
  // assets/manifest.js (HC.ASSET_PACKS); the source folder in assets/packs/packs.js.
  A.PACKS = HC.ASSET_PACKS || HC.PACK_LIST || {};
  // (key bumped when a pack became the default, so an older pick doesn't hide the new art once)
  A.STORE_KEY = 'hc2_artpack2';
  // pack.json "default": true makes a pack the style a new player sees; 'anime' stays selectable
  A.defaultPack = Object.keys(A.PACKS).filter(function (id) { return A.PACKS[id].default && !A.PACKS[id].hidden; })[0] || 'anime';
  A.packIds = function () {
    var ids = Object.keys(A.PACKS).filter(function (id) { return !A.PACKS[id].hidden || HC.DEBUG.packs || id === A.packId; });
    return A.defaultPack === 'anime' ? ['anime'].concat(ids) : [A.defaultPack, 'anime'].concat(ids.filter(function (id) { return id !== A.defaultPack; }));
  };
  A.packTitle = function (id) { return id === 'anime' ? 'Anime (painted)' : (A.PACKS[id] && A.PACKS[id].title) || id; };
  A.packId = (function () {
    var q = HC.DEBUG.pack || HC.store.get(A.STORE_KEY);
    if (q === 'anime') return 'anime';
    return q && A.PACKS[q] ? q : A.defaultPack;
  })();
  A.pack = A.PACKS[A.packId] || null;
  // a pack's props (prop_<biome>_<name>, any name) join the list, sized by their class
  A.propClass = function (n) { var v = A.pack && A.pack.props && A.pack.props[n]; v = v && typeof v === 'object' ? v.size : v; return PROP_SIDE[v] ? v : 'mid'; };
  if (A.pack) Object.keys(A.pack.files || {}).forEach(function (n) { if (/^prop_/.test(n)) LIST[n] = ['sprites', PROP_SIDE[A.propClass(n)]]; });
  A.pixel = !!(A.pack && A.pack.pixelated);
  if (A.pack && HC.Anim) HC.Anim.applyPackAnchors(A.pack);
  A.choosePack = function (id) { HC.store.set(A.STORE_KEY, id); };
  // strip frames by actor: STRIPS[base][anim] = [asset names]
  A.STRIPS = {};
  // actors with per-direction strips (<sprite>_<anim>_<dir>, see HC.Anim.DIRS): DIRBASE[base] = true
  A.DIRBASE = {};
  A.stripFps = function (anim) { var sd = HC.Anim && HC.Anim.splitDir(anim); if (sd) anim = sd.anim; var p = A.pack || {}, fb = p.fpsBy || {}, tail = anim && anim.indexOf('_') > 0 ? anim.slice(anim.lastIndexOf('_') + 1) : null; return fb[anim] || (tail && fb[tail]) || p.fps || 8; };
  // which actors the pack draws (it owns every file of an actor it touches, so a pack's hero is
  // never mixed with an anime pose frame)
  function packOwns(base) {
    var p = A.pack; if (!p) return false;
    if (p.files[base]) return true;
    for (var n in p.files) if (n.indexOf(base + '_') === 0) return true;
    for (var k in p.strips) if (p.strips[k].base === base) return true;
    return false;
  }
  A.packOwns = packOwns;
  // pack.json weaponInStrip: true or "*" (every hero strip draws the weapon in hand), or the anims
  // that do. A per-weapon strip (hero_leather_hammer_run) always shows its weapon.
  A.weaponInFrame = function (anim, variant) {
    if (variant) return true;
    var w = A.pack && A.pack.weaponInStrip;
    return !!w && (w === true || w === '*' || (Array.isArray(w) && (w.indexOf('*') >= 0 || (!!anim && w.indexOf(anim) >= 0))));
  };
  function baseName(n) { return (CAT && CAT[n]) || n; }

  A.get = function (name) { return A.img[name] || null; };
  A.has = function (name) { return !!A.img[name]; };
  A.count = function () { return Object.keys(A.img).length; };

  function downscale(src, sw, sh, tw, th) {
    // halve repeatedly for quality, then one final step
    var cur = src, cw = sw, ch = sh;
    while (cw / 2 >= tw && ch / 2 >= th) {
      var nw = Math.round(cw / 2), nh = Math.round(ch / 2);
      var c = HC.makeCanvas(nw, nh); c.ctx.imageSmoothingEnabled = true; c.ctx.imageSmoothingQuality = 'high';
      c.ctx.drawImage(cur, 0, 0, cw, ch, 0, 0, nw, nh);
      cur = c; cw = nw; ch = nh;
    }
    var out = HC.makeCanvas(tw, th); out.ctx.imageSmoothingEnabled = true; out.ctx.imageSmoothingQuality = 'high';
    out.ctx.drawImage(cur, 0, 0, cw, ch, 0, 0, tw, th);
    return out;
  }

  function silhouette(c, col) {
    var s = HC.makeCanvas(c.width, c.height);
    s.ctx.drawImage(c, 0, 0);
    s.ctx.globalCompositeOperation = 'source-in';
    s.ctx.fillStyle = col; s.ctx.fillRect(0, 0, c.width, c.height);
    return s;
  }

  function knockWhite(c, o) {
    try {
      var w = c.width, h = c.height, id = c.ctx.getImageData(0, 0, w, h), d = id.data, n = w * h;
      var seen = new Uint8Array(n), stack = [], comp = [];
      function white(p) { var i = p * 4; return d[i + 3] > 200 && d[i] > 240 && d[i + 1] > 240 && d[i + 2] > 240; }
      for (var p0 = 0; p0 < n; p0++) {
        if (seen[p0] || !white(p0)) continue;
        comp.length = 0; stack.push(p0); seen[p0] = 1;
        while (stack.length) {
          var p = stack.pop(); comp.push(p);
          var x = p % w, y = (p - x) / w;
          if (x > 0 && !seen[p - 1] && white(p - 1)) { seen[p - 1] = 1; stack.push(p - 1); }
          if (x < w - 1 && !seen[p + 1] && white(p + 1)) { seen[p + 1] = 1; stack.push(p + 1); }
          if (y > 0 && !seen[p - w] && white(p - w)) { seen[p - w] = 1; stack.push(p - w); }
          if (y < h - 1 && !seen[p + w] && white(p + w)) { seen[p + w] = 1; stack.push(p + w); }
        }
        if (comp.length >= o.min) for (var q = 0; q < comp.length; q++) {
          var cp = comp[q]; d[cp * 4 + 3] = 0;
          // feather the light fringe around the hole
          var cx = cp % w, cy = (cp - cx) / w;
          for (var oy = -1; oy <= 1; oy++) for (var ox = -1; ox <= 1; ox++) {
            var nx = cx + ox, ny = cy + oy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
            var ni = (ny * w + nx) * 4; if (d[ni + 3] && Math.min(d[ni], d[ni + 1], d[ni + 2]) > 200) d[ni + 3] = Math.min(d[ni + 3], 90);
          }
        }
      }
      c.ctx.putImageData(id, 0, 0);
    } catch (e) { /* file:// taint: leave as is */ }
  }

  // bounding box of visible pixels; null when pixels can't be read (file:// taint)
  function scan(img, w, h) {
    try {
      var k = Math.min(1, 256 / Math.max(w, h));
      var sw = Math.max(1, Math.round(w * k)), sh = Math.max(1, Math.round(h * k));
      var c = HC.makeCanvas(sw, sh); c.ctx.imageSmoothingEnabled = true;
      c.ctx.drawImage(img, 0, 0, sw, sh);
      var d = c.ctx.getImageData(0, 0, sw, sh).data;
      var x0 = sw, y0 = sh, x1 = -1, y1 = -1, r = 0, g = 0, b = 0, n = 0, opaque = 0;
      for (var y = 0; y < sh; y++) for (var x = 0; x < sw; x++) {
        var i = (y * sw + x) * 4, a = d[i + 3];
        if (a > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        if (a > 200) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; }
        if (a > 250) opaque++;
      }
      if (x1 < 0) return null;
      var pad = 1;
      return {
        x: Math.max(0, (x0 - pad) / k), y: Math.max(0, (y0 - pad) / k),
        w: Math.min(w, (x1 - x0 + 1 + pad * 2) / k), h: Math.min(h, (y1 - y0 + 1 + pad * 2) / k),
        avg: n ? HC.rgbToHex(Math.round(r / n), Math.round(g / n), Math.round(b / n)) : null,
        solid: opaque > sw * sh * 0.97
      };
    } catch (e) { return null; }
  }

  // nearest-neighbour shrink by a whole factor (pixel art too big for its slot)
  function pixShrink(src, w, h, cap) {
    var f = Math.ceil(Math.max(w, h) / cap);
    if (f <= 1) return null;
    var c = HC.makeCanvas(Math.max(1, Math.round(w / f)), Math.max(1, Math.round(h / f)));
    c.ctx.imageSmoothingEnabled = false; c.ctx.drawImage(src, 0, 0, w, h, 0, 0, c.width, c.height);
    return c;
  }
  function packFaces(name) {
    var p = A.pack, b = baseName(name), f = p && p.faces && (p.faces[name] || p.faces[b]);
    if (!f && p && p.facesDefault) f = p.facesDefault;
    return f || A.FACES[name] || A.FACES[b];
  }

  // po: undefined for the anime art; for pack art { pix, noTrim, ax }
  function process(name, img, po) {
    var cfg = LIST[name], w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
    if (!w || !h) return;
    if (po) return processPack(name, img, w, h, cfg, po);
    var box = cfg[2] ? null : scan(img, w, h);
    if (box && A.REJECT[name] === w + 'x' + h + box.avg) { A.status[name] = 'rejected'; return 'rejected'; }
    var sx = 0, sy = 0, sw = w, sh = h;
    if (box && !box.solid) { sx = box.x; sy = box.y; sw = box.w; sh = box.h; }
    var crop = img;
    if (sx || sy || sw !== w || sh !== h) {
      crop = HC.makeCanvas(Math.round(sw), Math.round(sh));
      crop.ctx.drawImage(img, sx, sy, sw, sh, 0, 0, crop.width, crop.height);
      sw = crop.width; sh = crop.height;
    }
    var k = Math.min(1, cfg[1] / Math.max(sw, sh));
    var tw = Math.max(1, Math.round(sw * k)), th = Math.max(1, Math.round(sh * k));
    var c = k < 1 ? downscale(crop, sw, sh, tw, th) : (crop === img ? (function () { var cc = HC.makeCanvas(tw, th); cc.ctx.drawImage(img, 0, 0); return cc; })() : crop);
    var kn = A.KNOCK[name] || (CAT && A.KNOCK[CAT[name]]);
    if (kn) { if (c === img || c === crop && crop === img) { var cc2 = HC.makeCanvas(tw, th); cc2.ctx.drawImage(img, 0, 0, tw, th); c = cc2; } knockWhite(c, kn); }
    var e = { name: name, c: c, w: c.width, h: c.height, aspect: c.width / c.height, avg: box && box.avg, trimmed: !!box };
    // size in source pixels (undoing this downscale and dev/pack.py's), so pose frames of one
    // actor can share a scale even though each is trimmed to its own bounds
    var pre = (A.SCALE && A.SCALE[name]) || 1, srcK = (c.width / sw) * pre;
    e.ow = c.width / srcK; e.oh = c.height / srcK;
    e.facesLeft = (A.FACES[name] || (CAT && A.FACES[CAT[name]])) === 'left'; // pose frames face like their base still
    if (!cfg[2]) e.sil = true; // flash silhouettes are made on first use (A.silOf): four full-size canvases per boss frame is too much memory
    A.img[name] = e;
  }

  function processPack(name, img, w, h, cfg, po) {
    // dev listing only (builds apply these in dev/packs.py): crop to the main subject, key out
    // a flat background colour
    if (po.crop || po.key) {
      var cr = po.crop || [0, 0, w, h], cw0 = cr[2] - cr[0], ch0 = cr[3] - cr[1], cc = HC.makeCanvas(cw0, ch0);
      cc.ctx.drawImage(img, cr[0], cr[1], cw0, ch0, 0, 0, cw0, ch0);
      if (po.key) {
        try {
          var id = cc.ctx.getImageData(0, 0, cw0, ch0), d = id.data, kk = po.key;
          for (var q = 0; q < d.length; q += 4) if (d[q + 3] > 24 && Math.abs(d[q] - kk[0]) + Math.abs(d[q + 1] - kk[1]) + Math.abs(d[q + 2] - kk[2]) < 60) d[q + 3] = 0;
          cc.ctx.putImageData(id, 0, 0);
        } catch (e) { /* file:// */ }
      }
      return processPack(name, cc, cw0, ch0, cfg, { pix: po.pix, noTrim: po.noTrim, ax: po.ax });
    }
    var sx = 0, sy = 0, sw = w, sh = h;
    if (!cfg[2] && !po.noTrim) { var box = scan(img, w, h); if (box && !box.solid) { sx = Math.floor(box.x); sy = Math.floor(box.y); sw = Math.min(w - sx, Math.ceil(box.w)); sh = Math.min(h - sy, Math.ceil(box.h)); } }
    var c = HC.makeCanvas(sw, sh);
    c.ctx.imageSmoothingEnabled = !po.pix; c.ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
    if (po.pix && !cfg[2]) hardAlpha(c);
    if (!po.noTrim && A.pack && A.pack.keyGround && !cfg[2]) keyGround(c); // stills (strip frames are keyed already)
    var srcK = 1;
    if (po.pix) { var sm = pixShrink(c, sw, sh, cfg[1]); if (sm) { srcK = sm.width / sw; c = sm; } }
    else if (Math.max(sw, sh) > cfg[1]) { var k = cfg[1] / Math.max(sw, sh); c = downscale(c, sw, sh, Math.max(1, Math.round(sw * k)), Math.max(1, Math.round(sh * k))); srcK = c.width / sw; }
    var pre = (A.SCALE && A.SCALE[name]) || 1;
    var p = A.pack || {}, b = baseName(name), sc = p.scale ? (p.scale[name] || p.scale[b] || p.scale['*'] || 1) : 1;
    var e = { name: name, c: c, w: c.width, h: c.height, aspect: c.width / c.height, trimmed: true, pix: !!po.pix, psc: sc };
    e.ow = c.width / (srcK * pre); e.oh = c.height / (srcK * pre);
    if (po.ax !== undefined) e.ax = po.ax;
    e.facesLeft = packFaces(name) === 'left';
    e.pk = true; // pack art: the red tint is a rim, not a wash (HC.drawActor)
    if (!cfg[2]) e.sil = true; // flash silhouettes are made on first use (A.silOf): four full-size canvases per boss frame is too much memory
    A.img[name] = e;
  }

  // pack.json keyGround: drop a painted grass patch under the feet (the game draws its own
  // shadow). Only bright grass-green pixels joined to the frame's lowest rows, inside its bottom
  // 15%, so a green cloak higher up is left alone.
  function keyGround(c) {
    try {
      var w = c.width, h = c.height, id = c.ctx.getImageData(0, 0, w, h), d = id.data;
      var grass = function (p) { var i = p * 4, r = d[i], g = d[i + 1], b = d[i + 2]; return d[i + 3] > 24 && g >= 140 && g - r >= 40 && g - b >= 90; };
      var bot = -1;
      for (var y = h - 1; y >= 0 && bot < 0; y--) for (var x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 24) { bot = y; break; }
      if (bot < 0) return;
      var lim = Math.floor(h * 0.85), seen = new Uint8Array(w * h), st = [];
      for (var y2 = Math.max(lim, bot - 3); y2 <= bot; y2++) for (var x2 = 0; x2 < w; x2++) { var p0 = y2 * w + x2; if (grass(p0)) { seen[p0] = 1; st.push(p0); } }
      while (st.length) {
        var p = st.pop(), px = p % w, py = (p - px) / w; d[p * 4 + 3] = 0;
        if (px > 0 && !seen[p - 1] && grass(p - 1)) { seen[p - 1] = 1; st.push(p - 1); }
        if (px < w - 1 && !seen[p + 1] && grass(p + 1)) { seen[p + 1] = 1; st.push(p + 1); }
        if (py > lim && !seen[p - w] && grass(p - w)) { seen[p - w] = 1; st.push(p - w); }
        if (py < h - 1 && !seen[p + w] && grass(p + w)) { seen[p + w] = 1; st.push(p + w); }
      }
      c.ctx.putImageData(id, 0, 0);
    } catch (e) { /* file:// */ }
  }

  // pixel art has on/off alpha: soft edges (often a white halo from background removal) go
  function hardAlpha(c) {
    try {
      var w = c.width, h = c.height, id = c.ctx.getImageData(0, 0, w, h), d = id.data;
      for (var q = 0; q < d.length; q += 4) d[q + 3] = d[q + 3] < 140 ? 0 : 255;
      // defringe: a pale edge pixel much lighter than the art inside it is left-over background
      var lum = function (i) { return d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11; };
      for (var pass = 0; pass < 2; pass++) {
        var kill = [];
        for (var y = 1; y < h - 1; y++) for (var x = 1; x < w - 1; x++) {
          var i = (y * w + x) * 4, L = lum(i);
          if (!d[i + 3] || L < 150) continue;
          var nb = [i - 4, i + 4, i - w * 4, i + w * 4], open = 0, sum = 0, n = 0;
          for (var t = 0; t < 4; t++) { if (!d[nb[t] + 3]) open++; else { sum += lum(nb[t]); n++; } }
          if (open && (!n || L - sum / n > 45)) kill.push(i);
        }
        for (var k = 0; k < kill.length; k++) d[kill[k] + 3] = 0;
      }
      c.ctx.putImageData(id, 0, 0);
    } catch (e) { /* file:// */ }
  }

  var PLANT = { idle: 1, stand: 1, run: 1, walk: 1, move: 1, attack: 1, windup: 1, strike: 1, charge: 1, hurt: 1, hit: 1 };
  // one strip -> frame entries '<base>_<anim>#<i>' (cells and rows measured by dev/packs.py)
  function processStrip(sname, s, img) {
    var y0 = s.y[0], hh = s.y[1] - s.y[0], names = [], pix = !!(A.pack && A.pack.pixelated);
    // run_se -> run (planting, fps); pack.json "dirs": 2 ignores the direction strips
    var sd = HC.Anim && HC.Anim.splitDir(s.anim), plain = sd ? sd.anim : s.anim;
    if (sd && A.pack && A.pack.dirs !== undefined && A.pack.dirs <= 2) return;
    if (sd) A.DIRBASE[s.base] = true;
    s.cells.forEach(function (cell, i) {
      var fw = cell[1] - cell[0], c = HC.makeCanvas(fw, hh);
      c.ctx.imageSmoothingEnabled = false;
      // [x0, x1, own0, own1]: copy only the frame's own piece (a wide cell can reach into its neighbours)
      if (cell.length > 2) c.ctx.drawImage(img, cell[2], y0, cell[3] - cell[2], hh, cell[2] - cell[0], 0, cell[3] - cell[2], hh);
      else c.ctx.drawImage(img, cell[0], y0, fw, hh, 0, 0, fw, hh);
      var ax;
      try {
        var id = c.ctx.getImageData(0, 0, fw, hh), d = id.data, n = fw * hh, kk = s.key, sxx = 0, sn = 0, lim = Math.round(hh * 0.45);
        for (var p = 0; p < n; p++) {
          var q = p * 4;
          if (kk && d[q + 3] > 24 && Math.abs(d[q] - kk[0]) + Math.abs(d[q + 1] - kk[1]) + Math.abs(d[q + 2] - kk[2]) < 60) d[q + 3] = 0;
          if (d[q + 3] > 24 && p < lim * fw) { sxx += p % fw; sn++; }
        }
        if (kk) c.ctx.putImageData(id, 0, 0);
        if (A.pack && A.pack.keyGround) keyGround(c);
        // plant the feet: hand-drawn frames often sit at slightly different heights in the strip,
        // so a hero frame on the ground is moved down until its lowest solid pixel is on the cell's
        // bottom (no hover through a run or a lunge). pack.json "plantFeet": false turns it off;
        // pixel packs keep their own baseline unless it is set true.
        var plant = A.pack && (A.pack.plantFeet !== undefined ? A.pack.plantFeet : !A.pack.pixelated);
        if (plant && /^hero_/.test(s.base) && PLANT[plain.replace(/^.*_/, '')]) {
          var d2 = c.ctx.getImageData(0, 0, fw, hh).data, low = -1;
          for (var yy = hh - 1; yy >= 0 && low < 0; yy--) for (var xx = 0; xx < fw; xx++) if (d2[(yy * fw + xx) * 4 + 3] > 60) { low = yy; break; }
          var gap = low >= 0 ? hh - 1 - low : 0;
          if (gap > 0) { var c2 = HC.makeCanvas(fw, hh); c2.ctx.drawImage(c, 0, gap); c = c2; }
        }
        // upper-body centre: steadier through a run cycle than the frame's middle
        if (sn) ax = (sxx / sn + 0.5) / fw;
      } catch (e) { /* file://: keep the cell centre */ }
      var nm = s.base + '_' + s.anim + '#' + i;
      LIST[nm] = [LIST[s.base][0], LIST[s.base][1]];
      if (CAT) CAT[nm] = s.base;
      processPack(nm, c, fw, hh, LIST[nm], { pix: pix, noTrim: true, ax: ax });
      names.push(nm);
    });
    (A.STRIPS[s.base] = A.STRIPS[s.base] || {})[s.anim] = names;
    return names;
  }

  // ------------------------------------------------------------ loading
  // Boot loads what the title, camp and every hunt use. A boss's art (still, pose frames, strips)
  // and a biome's arena art (painted backdrop, ground plate, far band, props) load per hunt
  // (A.loadHunt) and the previous hunt's are dropped, so one boss's frames are in memory at a time.
  // The title's Grawl (its still and idle strip) and Mossfall Glade backdrop stay loaded.
  var ARENA_BIOME = { arena_glade: 'forest', arena_caldera: 'volcano', arena_dunes: 'desert', arena_pass: 'snow', arena_fen: 'swamp', arena_peak: 'storm' };
  // the load group of a file or strip: null = boot, 'boss:<id>' or 'biome:<biome>'
  A.groupOf = function (n, strip) {
    var b = strip ? strip.base : baseName(n);
    if (/^(ground|far|prop)_/.test(n)) return 'biome:' + n.split('_')[1];
    if (ARENA_BIOME[n]) return n === 'arena_glade' ? null : 'biome:' + ARENA_BIOME[n];
    if (/^boss_/.test(b)) {
      if (b === 'boss_grawl' && (strip ? strip.anim === 'idle' : n === b)) return null; // the title screen's boss
      return 'boss:' + b.replace(/^boss_/, '').split('_')[0];
    }
    return null;
  };
  var JOBS = null, loaded = {}, made = {};   // made[group] = asset names and strips it produced
  function buildJobs() {
    // assets/manifest.js (written by dev/pack.py) lists the files that exist, so
    // missing art is skipped without a request; without it every name is tried as .png
    var FILES = null;
    A.SCALE = A.SCALE || {};
    if (HC.ASSET_FILES) {
      // manifest entries: 'sprites/x.png' or ['sprites/x.png', scale applied when packing]
      FILES = {}; A.SCALE = {};
      Object.keys(HC.ASSET_FILES).forEach(function (n) { var v = HC.ASSET_FILES[n]; if (Array.isArray(v)) { FILES[n] = v[0]; A.SCALE[n] = v[1]; } else FILES[n] = v; });
    }
    var P = A.pack, PF = {};
    if (P) Object.keys(P.files).forEach(function (n) { var v = P.files[n]; if (Array.isArray(v)) { PF[n] = v[0]; A.SCALE[n] = v[1]; } else PF[n] = v; });
    // a pack's own file first; the anime file only for actors the pack doesn't draw at all
    var jobs = [];
    Object.keys(LIST).forEach(function (n) {
      if (P && PF[n]) { jobs.push({ n: n, g: A.groupOf(n), src: PF[n], po: { pix: !!P.pixelated, crop: P.crops && P.crops[n], key: P.keys && P.keys[n] } }); return; }
      if (P && (P.fallback === 'code' || packOwns(baseName(n)))) return;
      if (/^prop_/.test(n)) return;
      if (FILES && !FILES[n]) return;
      jobs.push({ n: n, g: A.groupOf(n), src: FILES ? FILES[n] : LIST[n][0] + '/' + n + '.png' });
    });
    if (P) Object.keys(P.strips).forEach(function (k) { var s = P.strips[k]; if (LIST[s.base]) jobs.push({ strip: k, g: A.groupOf(k, s), src: s.src }); });
    return jobs;
  }
  // an actor drawn from strips uses its idle frame as its still (camp, title, icons, any state
  // without a strip): the strips are the art; a loose still next to them is often an older draft
  function stillsFromStrips() {
    Object.keys(A.STRIPS).forEach(function (b) {
      var S = A.STRIPS[b];
      var IN = HC.Anim ? HC.Anim.idleNames(S) : S.idle;
      if (A.img[b] && !(IN && A.img[IN[0]])) return;
      var f = IN || S.move || S.walk || S[Object.keys(S)[0]];
      if (f && A.img[f[0]]) A.img[b] = A.img[f[0]];
    });
  }
  // load the jobs of these groups (null = boot) that are not loaded yet; cb() when all settled
  // or after a timeout
  function run(groups, cb) {
    JOBS = JOBS || buildJobs();
    var want = {}; groups.forEach(function (g) { want[g] = 1; });
    var jobs = JOBS.filter(function (j) { return want[j.g] && !loaded[j.g]; });
    groups.forEach(function (g) { loaded[g] = true; });
    var left = jobs.length, done = false;
    if (!left) { setTimeout(fin, 0); }
    function fin() { if (done) return; done = true; stillsFromStrips(); cb(); }
    function one() { left--; if (left <= 0) fin(); }
    jobs.forEach(function (j) {
      var key = j.strip || j.n, rec = made[j.g] = made[j.g] || { names: [], strips: [] };
      if (HC.DEBUG.noart) { A.status[key] = 'off'; one(); return; }
      var im = new Image();
      im.onload = function () {
        try {
          if (j.strip) { var nm = processStrip(j.strip, A.pack.strips[j.strip], im); if (nm) { rec.names = rec.names.concat(nm); rec.strips.push(A.pack.strips[j.strip]); } A.status[key] = 'ok'; }
          else if (process(j.n, im, j.po) !== 'rejected') { A.status[key] = 'ok'; rec.names.push(j.n); }
        } catch (e) { A.status[key] = 'err'; }
        one();
      };
      im.onerror = function () { A.status[key] = 'missing'; one(); };
      im.src = A.base + j.src + (HC.BUILD ? '?v=' + HC.BUILD : '');
    });
    setTimeout(fin, jobs.length ? 8000 : 0);
  }
  // drop a group's images and strips (an actor's still that pointed at one of its frames goes too)
  function unload(g) {
    var rec = made[g];
    delete loaded[g]; delete made[g];
    if (!rec) return;
    var gone = {};
    rec.names.forEach(function (n) { gone[n] = 1; delete A.img[n]; delete A.status[n]; });
    rec.strips.forEach(function (s) { var S = A.STRIPS[s.base]; if (S) { delete S[s.anim]; if (!Object.keys(S).length) delete A.STRIPS[s.base]; } });
    Object.keys(A.img).forEach(function (n) { if (A.img[n] && gone[A.img[n].name]) delete A.img[n]; });
  }
  A.load = function (cb) { run([null], cb); };
  // the groups a contract needs: its boss (and the boss its art is built on) and its biome
  A.huntGroups = function (c) {
    var sp = HC.Species && HC.Species[c.monster];
    if (!sp) return [];
    var g = ['boss:' + sp.id, 'biome:' + sp.biome];
    if (sp.base) g.push('boss:' + sp.base);
    return g;
  };
  // load the art for these groups ('boss:<id>' / 'biome:<biome>') and drop every other non-boot
  // group's; cb() when ready
  A.loadGroups = function (groups, cb) {
    var want = {}; groups.forEach(function (g) { want[g] = 1; });
    Object.keys(loaded).forEach(function (g) { if (g !== 'null' && !want[g]) unload(g); });
    run(groups, cb);
  };
  A.loadHunt = function (c, cb) { A.loadGroups(A.huntGroups(c), cb); };
  A.loadedGroups = function () { return Object.keys(loaded); };

  // ------------------------------------------------------------ drawing
  var SIL = { white: '#ffffff', red: '#ff3020', dark: '#0a1024' };
  // an entry's white / red / dark silhouette, made the first time it is drawn
  A.silOf = function (a, kind) { if (!a[kind] && a.sil) a[kind] = silhouette(a.c, SIL[kind]); return a[kind] || null; };
  // o: {h | w (world size), ax, ay (anchor, default bottom-centre), flip, sx, sy,
  //     rot, pivot (rotation pivot as fraction of height above the anchor),
  //     alpha, flash (0..1 white), red (0..1), dark (0..1), x/y offsets}
  // the opaque part of an image entry as fractions of its size { x0, x1, y0, y1 }, measured once
  // (the whole entry when its pixels can't be read, as under file://); tops: the top of the art
  // in 24 columns across it
  HC.visibleBox = function (a) {
    if (a._bb) return a._bb;
    var bb = { x0: 0, x1: 1, y0: 0.1, y1: 1 };
    try {
      var src = a.c, cw = src.width, ch = src.height, g = src.getContext ? src.getContext('2d') : null;
      if (!g) { var t = HC.makeCanvas(cw, ch); t.ctx.drawImage(src, 0, 0); g = t.ctx; }
      var d = g.getImageData(0, 0, cw, ch).data, x0 = cw, x1 = -1, y0 = ch, y1 = -1, st = Math.max(1, Math.round(Math.min(cw, ch) / 160));
      var NB = 24, tops = [];
      for (var b = 0; b < NB; b++) tops.push(1);
      for (var y = 0; y < ch; y += st) for (var x = 0; x < cw; x += st) {
        if (d[(y * cw + x) * 4 + 3] > 40) {
          if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
          var bi = Math.min(NB - 1, (x / cw * NB) | 0); if (y / ch < tops[bi]) tops[bi] = y / ch;
        }
      }
      if (x1 >= 0) bb = { x0: x0 / cw, x1: (x1 + 1) / cw, y0: y0 / ch, y1: (y1 + 1) / ch, tops: tops };
    } catch (e) { /* file:// */ }
    a._bb = bb;
    return bb;
  };
  // the top of an entry's art at fraction fx across it (the highest point within ~6% either side)
  HC.visibleTop = function (a, fx) {
    var bb = HC.visibleBox(a), T = bb.tops;
    if (!T) return bb.y0;
    var n = T.length, c = Math.max(0, Math.min(n - 1, (fx * n) | 0)), t = 1;
    for (var i = Math.max(0, c - 1); i <= Math.min(n - 1, c + 1); i++) t = Math.min(t, T[i]);
    return t < 1 ? t : bb.y0;
  };

  HC.drawActor = function (ctx, a, x, y, o) {
    o = o || {};
    var s = o.h ? o.h / a.h : o.w ? o.w / a.w : 1;
    if (a.psc) s *= a.psc;
    ctx.save();
    if (a.pix) {
      // pixel art: no smoothing, and a whole number of screen pixels per art pixel when the
      // zoom is big enough for rounding not to change the size much
      ctx.imageSmoothingEnabled = false;
      var T = ctx.getTransform(), zk = Math.sqrt(T.a * T.a + T.b * T.b), ps = s * zk;
      if (ps >= 2.5) s = Math.round(ps) / zk;
    }
    var dw = a.w * s, dh = a.h * s;
    var ax = o.ax === undefined ? (a.ax === undefined ? 0.5 : a.ax) : o.ax, ay = o.ay === undefined ? 1 : o.ay;
    ctx.translate(x, y);
    if (o.rot) { var pv = (o.pivot || 0) * dh; ctx.translate(0, -pv); ctx.rotate(o.rot); ctx.translate(0, pv); }
    if (o.skew) ctx.transform(1, 0, o.skew, 1, 0, 0);
    ctx.scale((o.flip ? -1 : 1) * (o.sx || 1), o.sy || 1);
    var dx = -dw * ax, dy = -dh * ay;
    var al = o.alpha === undefined ? 1 : o.alpha;
    if (al < 1) ctx.globalAlpha *= al;
    var base = ctx.globalAlpha, rim = o.red > 0 && a.pk && A.silOf(a, 'red');
    if (rim) {
      // pack art keeps its own colours when enraged or winding up: a red rim around the outline
      // (the silhouette nudged 8 ways behind the sprite) and only a faint wash over it
      var rr = Math.max(dw, dh) * 0.012, i8;
      ctx.globalAlpha = base * Math.min(0.9, o.red * 2.4);
      for (i8 = 0; i8 < 8; i8++) ctx.drawImage(a.red, dx + Math.cos(i8 * Math.PI / 4) * rr, dy + Math.sin(i8 * Math.PI / 4) * rr, dw, dh);
      ctx.globalAlpha = base;
    }
    ctx.drawImage(a.c, dx, dy, dw, dh);
    if (o.dark > 0 && A.silOf(a, 'dark')) { ctx.globalAlpha = base * o.dark; ctx.drawImage(a.dark, dx, dy, dw, dh); }
    if (o.red > 0 && A.silOf(a, 'red')) { ctx.globalAlpha = base * Math.min(1, o.red) * (rim ? 0.3 : 1); ctx.drawImage(a.red, dx, dy, dw, dh); }
    if (o.flash > 0 && A.silOf(a, 'white')) {
      var fl = a.white;
      if (o.flashCol && !o.noDye) { a._sil = a._sil || {}; fl = a._sil[o.flashCol] = a._sil[o.flashCol] || silhouette(a.c, o.flashCol); }
      // a full white wash on every fast hit hides the art (pixel or painted), so the white hit
      // flash is half strength; coloured flashes (dodge ghosts, dye) keep theirs
      ctx.globalAlpha = base * Math.min(1, o.flash) * (o.flashCol ? 1 : 0.5); ctx.drawImage(fl, dx, dy, dw, dh);
    }
    ctx.restore();
    return { w: dw, h: dh };
  };

  // draw an asset entry with plain drawImage arguments, crisp when it is pixel art
  HC.blit = function (ctx, a, sx, sy, sw, sh, dx, dy, dw, dh) {
    var sm = ctx.imageSmoothingEnabled;
    if (a.pix) ctx.imageSmoothingEnabled = false;
    if (dw === undefined) ctx.drawImage(a.c, sx, sy, sw, sh); else ctx.drawImage(a.c, sx, sy, sw, sh, dx, dy, dw, dh);
    ctx.imageSmoothingEnabled = sm;
  };

  // soft elliptical drop shadow
  HC.softShadow = function (ctx, x, y, rx, ry, alpha) {
    if (rx <= 0.5) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, ry / rx);
    var g = ctx.createRadialGradient(0, 0, rx * 0.15, 0, 0, rx);
    var a = alpha === undefined ? 0.4 : alpha;
    g.addColorStop(0, 'rgba(10,16,30,' + a.toFixed(3) + ')');
    g.addColorStop(0.6, 'rgba(10,16,30,' + (a * 0.55).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(10,16,30,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, rx, 0, M.TAU); ctx.fill();
    ctx.restore();
  };

  // jagged crack decal for broken parts (drawn in world units)
  HC.drawCrack = function (ctx, x, y, r, seed, alpha) {
    var R = HC.rng(seed);
    ctx.save();
    ctx.globalAlpha *= alpha === undefined ? 1 : alpha;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (var pass = 0; pass < 2; pass++) {
      ctx.strokeStyle = pass ? 'rgba(255,240,210,0.75)' : 'rgba(30,14,10,0.85)';
      ctx.lineWidth = pass ? 0.5 : 1.3;
      var R2 = HC.rng(seed);
      for (var k = 0; k < 4; k++) {
        var a = R2() * M.TAU, len = r * (0.5 + R2() * 0.5);
        ctx.beginPath(); ctx.moveTo(x, y);
        var cx = x, cy = y, n = 3;
        for (var j = 1; j <= n; j++) { a += (R2() - 0.5) * 0.9; cx += Math.cos(a) * len / n; cy += Math.sin(a) * len / n * 0.8; ctx.lineTo(cx + (pass ? 0 : 0), cy - (pass ? 0.4 : 0)); }
        ctx.stroke();
      }
    }
    ctx.restore();
    void R;
  };
})();
