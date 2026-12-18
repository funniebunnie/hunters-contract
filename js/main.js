'use strict';
// ---------------------------------------------------------------------------
// main.js - boot, low-res pixel canvas sizing (DPR + safe areas), input
// routing (pointer + keyboard), scene switching, main loop
// ---------------------------------------------------------------------------
(function () {
  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d', { alpha: false });
  var game = {
    W: 228, H: 400, scale: 2, dpr: 1, pxPerCss: 0.5, safe: { t: 0, b: 0, l: 0, r: 0 },
    scene: null, save: null, campTab: 'hunt', fade: 1, flashMsg: null, vignette: null
  };
  HC.game = game;

  // ------------------------------------------------------------ sizing
  var lastSize = '';
  function resize() {
    var vw = window.innerWidth, vh = window.innerHeight, dpr = window.devicePixelRatio || 1;
    lastSize = vw + 'x' + vh + '@' + dpr;
    if (!vw || !vh) return;
    var gw = vw, gh = vh;
    if (gw / gh > 0.66) gw = Math.round(gh * 0.5625);   // desktop / landscape: portrait column
    // logical units: ~244 across a phone (1 unit ~ 1.6 CSS px); text and layout use these
    var LW = M.clamp(gw / 1.6, 200, 250);
    var k = gw / LW;                                  // CSS px per logical unit
    var rdpr = Math.min(dpr, gw * dpr > 1300 ? 2 : 2.6, HC.lowFx ? 1.6 : 9); // cap render resolution for fill-rate
    canvas.width = Math.round(gw * rdpr); canvas.height = Math.round(gh * rdpr);
    canvas.style.width = gw + 'px'; canvas.style.height = gh + 'px';
    canvas.style.left = Math.round((vw - gw) / 2) + 'px';
    game.W = gw / k; game.H = gh / k; game.k = k; game.dpr = dpr;
    game.rs = canvas.width / game.W;                  // device px per logical unit
    game.scale = game.rs;
    game.pxPerCss = 1 / k;
    // safe-area insets
    var el = document.getElementById('safe'), cs = getComputedStyle(el);
    var kk = game.pxPerCss;
    game.safe = {
      t: Math.round((parseFloat(cs.paddingTop) || 0) * kk), b: Math.round((parseFloat(cs.paddingBottom) || 0) * kk),
      l: gw < vw ? 0 : Math.round((parseFloat(cs.paddingLeft) || 0) * kk), r: gw < vw ? 0 : Math.round((parseFloat(cs.paddingRight) || 0) * kk)
    };
    // vignette (low-res, stretched)
    var v = HC.makeCanvas(120, Math.round(120 * game.H / game.W)), vx = v.ctx, VW = v.width, VH = v.height;
    var gr = vx.createRadialGradient(VW / 2, VH / 2, Math.min(VW, VH) * 0.38, VW / 2, VH / 2, Math.max(VW, VH) * 0.78);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(8,20,40,0.38)');
    vx.fillStyle = gr; vx.fillRect(0, 0, VW, VH);
    game.vignette = v;
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', function () { setTimeout(resize, 120); });

  // ------------------------------------------------------------ input
  var audioUnlocked = false;
  function unlockAudio() {
    if (audioUnlocked && HC.Audio.ctx && HC.Audio.ctx.state === 'running') return;
    HC.Audio.unlock();
    audioUnlocked = true;
  }
  function toPt(e) {
    var r = canvas.getBoundingClientRect();
    var cx = e.clientX - r.left, cy = e.clientY - r.top;
    return { id: e.pointerId, cx: cx, cy: cy, x: cx * game.pxPerCss, y: cy * game.pxPerCss, t: performance.now() };
  }
  var active = {};
  // surface the first uncaught error on screen: phones have no console during playtests
  function reportErr(er) { if (!game.lastErr) game.lastErr = String(er && (er.message || er)).slice(0, 120); try { console.error(er); } catch (e2) {} }
  window.addEventListener('error', function (ev) { reportErr(ev.error || ev.message); });
  canvas.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    try { unlockAudio(); } catch (er) { reportErr(er); }
    try { canvas.setPointerCapture(e.pointerId); } catch (er) {}
    active[e.pointerId] = true;
    try { if (game.scene && game.scene.onDown) game.scene.onDown(toPt(e)); } catch (er) { reportErr(er); }
  }, { passive: false });
  window.addEventListener('pointermove', function (e) {
    if (!active[e.pointerId]) return;
    if (game.scene && game.scene.onMove) game.scene.onMove(toPt(e));
  }, { passive: true });
  function up(e) {
    // iOS only counts pointerup / touchend (not a touch pointerdown) as the gesture that may start audio
    try { unlockAudio(); } catch (er) { reportErr(er); }
    if (!active[e.pointerId]) return;
    delete active[e.pointerId];
    try { if (game.scene && game.scene.onUp) game.scene.onUp(toPt(e)); } catch (er) { reportErr(er); }
  }
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);
  ['touchstart', 'touchmove', 'touchend'].forEach(function (n) { canvas.addEventListener(n, function (e) { e.preventDefault(); if (n === 'touchend') { try { unlockAudio(); } catch (er) {} } }, { passive: false }); });
  ['gesturestart', 'gesturechange', 'dblclick', 'contextmenu'].forEach(function (n) { document.addEventListener(n, function (e) { e.preventDefault(); }, { passive: false }); });

  var Keys = { up: false, down: false, left: false, right: false };
  HC.Keys = Keys;
  var KMAP = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
  window.addEventListener('keydown', function (e) {
    unlockAudio();
    if (KMAP[e.code]) { Keys[KMAP[e.code]] = true; e.preventDefault(); }
    if (e.code === 'Space') e.preventDefault();
    if (e.repeat) return;
    if (e.code === 'KeyM') game.toggleMute();
    if (game.scene && game.scene.onKey) game.scene.onKey(e.code, true);
  });
  window.addEventListener('keyup', function (e) {
    if (KMAP[e.code]) Keys[KMAP[e.code]] = false;
    if (game.scene && game.scene.onKey) game.scene.onKey(e.code, false);
  });
  window.addEventListener('blur', function () { Keys.up = Keys.down = Keys.left = Keys.right = false; if (game.scene && game.scene.gest) game.scene.gest = null; });
  // backgrounded: pause the hunt and silence the audio until the player is back
  document.addEventListener('visibilitychange', function () {
    var ac = HC.Audio.ctx;
    if (document.hidden) {
      if (game.scene instanceof HC.Hunt) game.scene.paused = true;
      if (ac && ac.state === 'running') ac.suspend();
    } else {
      // 'suspended' after backgrounding, 'interrupted' after a call or Siri on iOS
      if (ac && ac.state !== 'running' && audioUnlocked) { try { ac.resume(); } catch (er) {} }
      checkForUpdate();
    }
  });
  // no pinch / double-tap zoom (iOS ignores user-scalable=no)
  ['gesturestart', 'gesturechange', 'gestureend', 'dblclick'].forEach(function (ev) { document.addEventListener(ev, function (e) { e.preventDefault(); }, { passive: false }); });
  document.addEventListener('touchmove', function (e) { if (e.touches && e.touches.length > 1) e.preventDefault(); }, { passive: false });
  // installed builds work offline: dist/sw.js caches the build (dev/pack.py writes it per deploy)
  if (HC.ASSET_FILES && 'serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    var hadController = !!navigator.serviceWorker.controller;
    window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').then(function (r) { swReg = r; }).catch(function () {}); });
    // a new build took over: the running page is still the old one, so offer a reload (camp shows a chip)
    navigator.serviceWorker.addEventListener('controllerchange', function () { if (hadController) game.updateReady = true; hadController = true; });
  }
  // a home-screen app resumed from the background never navigates, so iOS never re-checks sw.js on
  // its own: check when it comes back to the front (at most once a minute)
  var swReg = null, lastCheck = 0;
  function checkForUpdate() {
    if (!swReg || performance.now() - lastCheck < 60000) return;
    lastCheck = performance.now();
    try { swReg.update().catch(function () {}); } catch (er) {}
  }
  // installed (standalone) on Android: keep the phone upright
  try { if (window.matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches && screen.orientation && screen.orientation.lock) screen.orientation.lock('portrait').catch(function () {}); } catch (e) {}

  // ------------------------------------------------------------ scenes
  game.toggleMute = function () {
    HC.Audio.setMuted(!HC.Audio.muted);
    game.save.settings = game.save.settings || {};
    game.save.settings.mute = HC.Audio.muted;
    HC.Data.save(game.save);
    if (!HC.Audio.muted) HC.Audio.play('confirm');
  };
  game.setScene = function (s) { game.scene = s; game.fade = 1; game.flashMsg = null; HC.UI.pressed = null; };
  game.goCamp = function () { game.setScene(new HC.CampScene(game)); };
  game.goHunt = function (c) {
    HC.Audio.stopMusic();
    var txt = 'Travelling to ' + HC.World.BIOMES[HC.Species[c.monster].biome].name + '...';
    drawLoading(txt);
    // this hunt's boss and arena art load now and the last hunt's is dropped (js/assets.js); the
    // loading card stays up (and takes no taps) until it is in
    game.setScene({ loading: true, update: function () {}, draw: function (cx) { loadingCard(cx, txt); } });
    setTimeout(function () { HC.Assets.loadHunt(c, function () { game.setScene(new HC.Hunt(game, c)); }); }, 30);
  };
  game.goResults = function (res) { game.setScene(new HC.ResultsScene(game, res)); };

  function drawLoading(text) {
    ctx.setTransform(game.rs, 0, 0, game.rs, 0, 0);
    loadingCard(ctx, text);
  }
  function loadingCard(ctx, text) {
    var g = ctx.createLinearGradient(0, 0, 0, game.H);
    g.addColorStop(0, '#7cc8f0'); g.addColorStop(1, '#2f6db8');
    ctx.fillStyle = g; ctx.fillRect(0, 0, game.W, game.H);
    HC.UI.window(ctx, 16, game.H / 2 - 14, game.W - 32, 26);
    HC.Font.draw(ctx, text, game.W / 2, game.H / 2 - 4, { align: 'center', color: '#ffffff' });
  }
  HC.drawLoading = drawLoading;

  // ------------------------------------------------------------ loop
  var last = performance.now();
  // Auto low-FX: if frames run slow (under ~42fps) for ~2.5s of play, halve particles, drop
  // afterimages, fog wisps and the render resolution. Gaps over 100ms (tab hidden, paused) don't count.
  HC.lowFx = HC.DEBUG.lowfx === '1';
  var slowAcc = 0, fastAcc = 0;
  function watchFrames(gap) {
    if (HC.lowFx || HC.DEBUG.tick || gap > 100 || gap <= 0 || document.hidden) return;
    if (gap > 24) { slowAcc += gap; fastAcc = Math.max(0, fastAcc - gap); } else { fastAcc += gap; if (fastAcc > 2000) { slowAcc = Math.max(0, slowAcc - 400); fastAcc = 0; } }
    if (slowAcc > 2500) { HC.lowFx = true; resize(); if (HC.DEBUG.perf) console.log('[perf] low-FX mode on'); }
  }
  function frame(now) {
    // iframes (artifact sandbox, Capacitor webviews) don't always fire resize: poll cheaply
    if ((window.innerWidth + 'x' + window.innerHeight + '@' + (window.devicePixelRatio || 1)) !== lastSize) resize();
    var dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    watchFrames(now - last);
    last = now;
    try {
      var tw = HC.DEBUG.perf ? performance.now() : 0;
      ctx.setTransform(game.rs, 0, 0, game.rs, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      if (game.scene) {
        if (!game.frozen) game.scene.update(dt);
        game.scene.draw(ctx);
        ctx.setTransform(game.rs, 0, 0, game.rs, 0, 0);
        ctx.globalAlpha = 1;
      }
      if (HC.DEBUG.perf) {
        var pf = game.perf || (game.perf = { n: 0, acc: 0, work: 0, fps: 0, ms: 0 });
        var wk = performance.now() - tw;
        pf.n++; pf.acc += now - (pf.lastNow || now); pf.gap = now - (pf.lastNow || now); pf.lastNow = now; pf.work += wk;
        // rolling samples for dev/perfprobe.mjs: [work ms, frame gap ms]
        (pf.log || (pf.log = [])).push([wk, pf.gap]); if (pf.log.length > 2000) pf.log.shift();
        if (pf.acc >= 500) { pf.fps = Math.round(pf.n * 1000 / pf.acc); pf.ms = (pf.work / pf.n).toFixed(1); pf.n = 0; pf.acc = 0; pf.work = 0; }
        HC.Font.draw(ctx, pf.fps + 'fps ' + pf.ms + 'ms' + (HC.lowFx ? ' lowFX' : ''), game.safe.l + 4, game.H - game.safe.b - 12, { color: '#80ff80', outline: '#000' });
      }
      if (game.flashMsg) {
        game.flashMsg.t += dt;
        var fm = game.flashMsg, a = Math.min(1, (2 - fm.t) * 3);
        if (fm.t > 2) game.flashMsg = null;
        else {
          ctx.globalAlpha = Math.max(0, a);
          var w = HC.Font.width(fm.text) + 24;
          HC.UI.window(ctx, (game.W - w) / 2, game.H * 0.32, w, 20);
          HC.Font.draw(ctx, fm.text, game.W / 2, game.H * 0.32 + 6, { align: 'center', color: '#ffe27a' });
          ctx.globalAlpha = 1;
        }
      }
      if (game.fade > 0) {
        ctx.globalAlpha = game.fade; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, game.W, game.H); ctx.globalAlpha = 1;
        game.fade = Math.max(0, game.fade - dt * 4);
      }
    } catch (err) {
      if (!game._errShown) { game._errShown = true; reportErr(err); }
    }
    if (game.lastErr) {
      try {
        ctx.setTransform(game.rs, 0, 0, game.rs, 0, 0);
        var lines = HC.Font.wrap(game.lastErr, game.W - 8);
        ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(0, game.H - game.safe.b - 4 - lines.length * 9, game.W, lines.length * 9 + 4);
        lines.forEach(function (l, i) { HC.Font.draw(ctx, l, 4, game.H - game.safe.b - 2 - (lines.length - i) * 9, { color: '#ff7070' }); });
      } catch (e3) {}
    }
    if (!HC.DEBUG.tick) requestAnimationFrame(frame);
  }
  // ?tick: drive the loop with timers (for headless / hidden previews where rAF is paused)
  HC.devStep = function (n) { for (var i = 0; i < (n || 1); i++) { var nw = last + 1000 / 60; frame(nw); } };

  // ------------------------------------------------------------ boot
  function start() {
    resize();
    drawLoading('Gathering the party...');
    HC.Assets.load(function () { (HC.Rig ? HC.Rig.load : function (f) { f(); })(function () {
      var t0 = performance.now();
      HC.Art.buildProps();
      HC.Art.buildSmall();
      HC.MArt.build();
      game.save = HC.Data.load();
      if (game.save.settings && game.save.settings.mute) HC.Audio.setMuted(true);
      if (HC.DEBUG.unlock) {
        HC.Data.contracts.forEach(function (c) { game.save.cleared[c.id] = game.save.cleared[c.id] || false; if (c.req) game.save.cleared[c.req] = true; });
        Object.keys(HC.Data.mats).forEach(function (k) { game.save.mats[k] = Math.max(game.save.mats[k] || 0, 9); });
        game.save.coins = Math.max(game.save.coins, 5000);
      }
      try { if (window.claude && window.claude.hot) window.claude.hot.snapshot(function () { return { save: game.save }; }); } catch (e) {}
      var boot = document.getElementById('boot'); if (boot) boot.parentNode.removeChild(boot);
      if (HC.DEBUG.compare && HC.CompareScene) game.setScene(new HC.CompareScene(game, false));
      else if (HC.DEBUG.dirtest && HC.DirTest) game.setScene(new HC.DirTest(game));
      else if (HC.DEBUG.anim && HC.AnimTest) {
        // a boss bench needs that boss's art, which loads per hunt
        var an = String(HC.DEBUG.anim).toLowerCase().replace(/_head$/, '');
        HC.Assets.loadGroups(HC.Species[an] ? ['boss:' + an] : [], function () { game.setScene(new HC.AnimTest(game, HC.DEBUG.anim)); });
      }
      else if (HC.DEBUG.hunt && (HC.DEBUG.hunt !== 'daily' || HC.Data.refreshDaily(game.save)) && HC.Data.contractById[HC.DEBUG.hunt]) game.goHunt(HC.Data.contractById[HC.DEBUG.hunt]);
      else game.setScene(new HC.TitleScene(game));
      if (HC.DEBUG.perf) console.log('boot ms', Math.round(performance.now() - t0));
      if (HC.DEBUG.tick) { last = performance.now(); setInterval(function () { if (!HC.devPaused) frame(last + 1000 / 60); }, 16); }
      else requestAnimationFrame(function (n) { last = n; frame(n); });
    }); });
  }
  try {
    if (window.claude && window.claude.hot && window.claude.hot.ready) window.claude.hot.ready(function () { start(); });
    else start();
  } catch (e) { start(); }
})();
