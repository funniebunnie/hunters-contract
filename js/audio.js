'use strict';
// ---------------------------------------------------------------------------
// audio.js - WebAudio chiptune synth: SFX + looping sequenced music
// ---------------------------------------------------------------------------
(function () {
  var A = {
    ctx: null, master: null, sfx: null, mus: null, muted: false, ready: false,
    waves: {}, noiseBuf: null, track: null, timer: null, musicVol: 0.32, sfxVol: 0.55
  };
  HC.Audio = A;

  A.init = function () {
    if (A.ctx) return;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      A.ctx = new AC();
      A.master = A.ctx.createGain(); A.master.gain.value = A.muted ? 0 : 1;
      A.master.connect(A.ctx.destination);
      // gentle compressor keeps the chiptune from clipping on big hits
      var comp = A.ctx.createDynamicsCompressor();
      comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.15;
      comp.connect(A.master);
      A.sfx = A.ctx.createGain(); A.sfx.gain.value = A.sfxVol; A.sfx.connect(comp);
      A.mus = A.ctx.createGain(); A.mus.gain.value = A.musicVol; A.mus.connect(comp);
      [['p12', 0.125], ['p25', 0.25], ['p50', 0.5]].forEach(function (w) { A.waves[w[0]] = pulseWave(w[1]); });
      var len = A.ctx.sampleRate * 1.5;
      A.noiseBuf = A.ctx.createBuffer(1, len, A.ctx.sampleRate);
      var d = A.noiseBuf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      A.ready = true;
      document.addEventListener('visibilitychange', function () {
        if (!A.ctx) return;
        try { if (document.hidden) A.ctx.suspend(); else A.ctx.resume(); } catch (e) {}
      });
    } catch (e) { A.ctx = null; }
  };

  // Must be called from a user gesture (iOS)
  A.unlock = function () {
    A.init();
    if (!A.ctx) return;
    try {
      if (A.ctx.state !== 'running') A.ctx.resume();
      // play a silent buffer: required on older iOS
      var b = A.ctx.createBufferSource(); b.buffer = A.ctx.createBuffer(1, 1, 22050); b.connect(A.ctx.destination); b.start(0);
    } catch (e) {}
    if (A._pendingTrack && !A.timer) { var t = A._pendingTrack; A._pendingTrack = null; A.playMusic(t); }
  };

  A.setMuted = function (m) {
    A.muted = m;
    if (A.master) A.master.gain.setTargetAtTime(m ? 0 : 1, A.ctx.currentTime, 0.02);
  };

  function pulseWave(duty) {
    var n = 40, re = new Float32Array(n), im = new Float32Array(n);
    for (var i = 1; i < n; i++) re[i] = (2 / (i * Math.PI)) * Math.sin(i * Math.PI * duty);
    return A.ctx.createPeriodicWave(re, im);
  }

  function setWave(osc, type) {
    if (A.waves[type]) osc.setPeriodicWave(A.waves[type]);
    else osc.type = type === 'tri' ? 'triangle' : type === 'saw' ? 'sawtooth' : type || 'square';
  }

  // --- primitive voices ---------------------------------------------------
  function tone(o) {
    var c = A.ctx, t = (o.when || c.currentTime) + 0.002;
    var osc = c.createOscillator(), g = c.createGain();
    setWave(osc, o.type || 'p50');
    osc.frequency.setValueAtTime(o.f0, t);
    if (o.f1 && o.f1 !== o.f0) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1), t + (o.slide || o.dur));
    if (o.vib) {
      var l = c.createOscillator(), lg = c.createGain();
      l.frequency.value = o.vib; lg.gain.value = o.vibAmt || 12;
      l.connect(lg); lg.connect(osc.frequency); l.start(t); l.stop(t + o.dur + 0.05);
    }
    var v = (o.vol || 0.3);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(v, t + (o.att || 0.004));
    g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
    osc.connect(g); g.connect(o.out || A.sfx);
    osc.start(t); osc.stop(t + o.dur + 0.02);
  }
  function noise(o) {
    var c = A.ctx, t = (o.when || c.currentTime) + 0.002;
    var src = c.createBufferSource(); src.buffer = A.noiseBuf;
    src.playbackRate.value = o.rate || 1;
    var f = c.createBiquadFilter(); f.type = o.filter || 'lowpass';
    f.frequency.setValueAtTime(o.f0 || 2000, t);
    if (o.f1) f.frequency.exponentialRampToValueAtTime(o.f1, t + o.dur);
    f.Q.value = o.q || 1;
    var g = c.createGain(), v = o.vol || 0.3;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(v, t + (o.att || 0.003));
    g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
    src.connect(f); f.connect(g); g.connect(o.out || A.sfx);
    src.start(t, Math.random() * 0.5); src.stop(t + o.dur + 0.02);
  }

  var lastPlay = {};
  // --- sound effects ------------------------------------------------------
  var SFX = {
    // UI click: a short wooden tick with a soft pitched top, so taps feel physical
    menu: function () { noise({ filter: 'bandpass', f0: 3200, q: 3, dur: 0.025, vol: 0.3 }); tone({ type: 'tri', f0: 1480, f1: 1240, dur: 0.045, vol: 0.14 }); },
    confirm: function () { tone({ type: 'p25', f0: 880, dur: 0.06, vol: 0.2 }); tone({ type: 'p25', f0: 1320, dur: 0.1, vol: 0.2, when: A.ctx.currentTime + 0.06 }); },
    cancel: function () { tone({ type: 'p25', f0: 660, f1: 330, dur: 0.12, vol: 0.18 }); },
    error: function () { tone({ type: 'p50', f0: 180, dur: 0.16, vol: 0.2 }); },
    slash: function () { noise({ filter: 'highpass', f0: 1800, f1: 5000, dur: 0.09, vol: 0.22 }); },
    swing: function () { noise({ filter: 'bandpass', f0: 500, f1: 1400, q: 1.5, dur: 0.2, vol: 0.35 }); },
    arrow: function () { tone({ type: 'tri', f0: 900, f1: 1800, dur: 0.07, vol: 0.18 }); noise({ filter: 'highpass', f0: 3000, dur: 0.06, vol: 0.12 }); },
    hit: function (p) {
      p = p || 1;
      noise({ filter: 'bandpass', f0: 1400 * p, q: 0.8, dur: 0.07, vol: 0.35 });
      tone({ type: 'p50', f0: 520 * p, f1: 160, dur: 0.06, vol: 0.16 });
    },
    // per-weapon hit voices (light hits); heavies layer one of these over hitHeavy
    hitSlice: function (p) { p = p || 1; noise({ filter: 'highpass', f0: 2600 * p, dur: 0.06, vol: 0.32 }); tone({ type: 'p12', f0: 1800 * p, f1: 900, dur: 0.04, vol: 0.1 }); },
    hitBlunt: function (p) { p = p || 1; tone({ type: 'sine', f0: 210 * p, f1: 70, dur: 0.14, vol: 0.45 }); noise({ filter: 'lowpass', f0: 1100, f1: 300, dur: 0.1, vol: 0.4 }); },
    hitArrow: function (p) { p = p || 1; noise({ filter: 'bandpass', f0: 900 * p, q: 2, dur: 0.05, vol: 0.38 }); tone({ type: 'tri', f0: 340 * p, f1: 180, dur: 0.07, vol: 0.2 }); },
    hitPierce: function (p) { p = p || 1; noise({ filter: 'bandpass', f0: 2000 * p, q: 4, dur: 0.05, vol: 0.32 }); tone({ type: 'p25', f0: 1050 * p, f1: 1400 * p, dur: 0.05, vol: 0.12 }); tone({ type: 'sine', f0: 320, f1: 140, dur: 0.06, vol: 0.18 }); },
    // boss stinger: a low brass-like minor hit under the first roar and second phases
    stinger: function (pitch) {
      pitch = pitch || 1;
      var t = A.ctx.currentTime;
      [110, 130.8, 164.8, 220].forEach(function (f, i) { tone({ type: i < 2 ? 'saw' : 'p25', f0: f * pitch, dur: 0.9 - i * 0.1, vol: 0.16, att: 0.02, when: t }); });
      tone({ type: 'sine', f0: 70 * pitch, f1: 40, dur: 0.8, vol: 0.5, when: t });
      noise({ filter: 'lowpass', f0: 1600, f1: 200, dur: 0.5, vol: 0.4, when: t });
      [220, 207.7].forEach(function (f, i) { tone({ type: 'saw', f0: f * pitch, dur: 0.5, vol: 0.12, when: t + 0.55 + i * 0.28 }); });
    },
    hitHeavy: function () {
      tone({ type: 'sine', f0: 160, f1: 38, dur: 0.28, vol: 0.6 });
      noise({ filter: 'lowpass', f0: 2400, f1: 200, dur: 0.22, vol: 0.5 });
      tone({ type: 'p25', f0: 300, f1: 90, dur: 0.12, vol: 0.18 });
    },
    weak: function () { tone({ type: 'p25', f0: 1760, f1: 2640, dur: 0.06, vol: 0.12 }); },
    crit: function () { tone({ type: 'p12', f0: 2200, f1: 3300, dur: 0.08, vol: 0.14 }); },
    dodge: function () { noise({ filter: 'bandpass', f0: 700, f1: 2400, q: 2, dur: 0.18, vol: 0.28 }); },
    hurt: function () { tone({ type: 'p50', f0: 360, f1: 90, dur: 0.22, vol: 0.28 }); noise({ filter: 'lowpass', f0: 1500, dur: 0.12, vol: 0.3 }); },
    stomp: function () { tone({ type: 'sine', f0: 110, f1: 30, dur: 0.35, vol: 0.6 }); noise({ filter: 'lowpass', f0: 900, f1: 120, dur: 0.3, vol: 0.45 }); },
    roar: function (pitch) {
      pitch = pitch || 1;
      var t = A.ctx.currentTime;
      tone({ type: 'saw', f0: 190 * pitch, f1: 70 * pitch, dur: 1.2, slide: 1.1, vol: 0.32, vib: 22, vibAmt: 30, att: 0.06 });
      tone({ type: 'p25', f0: 140 * pitch, f1: 55 * pitch, dur: 1.1, vol: 0.18, vib: 31, vibAmt: 20, att: 0.06 });
      noise({ filter: 'bandpass', f0: 900 * pitch, f1: 300, q: 0.7, dur: 1.2, vol: 0.4, att: 0.05 });
      noise({ filter: 'lowpass', f0: 400, dur: 0.6, vol: 0.3, when: t + 0.05 });
    },
    snarl: function (pitch) {
      pitch = pitch || 1;
      tone({ type: 'saw', f0: 240 * pitch, f1: 140 * pitch, dur: 0.3, vol: 0.2, vib: 30, vibAmt: 25 });
      noise({ filter: 'bandpass', f0: 1100 * pitch, q: 1, dur: 0.25, vol: 0.18 });
    },
    breath: function () { noise({ filter: 'lowpass', f0: 600, f1: 2600, dur: 0.9, vol: 0.4, att: 0.08 }); noise({ filter: 'bandpass', f0: 300, q: 0.6, dur: 0.9, vol: 0.3, att: 0.1 }); },
    explode: function () { noise({ filter: 'lowpass', f0: 3000, f1: 100, dur: 0.5, vol: 0.55 }); tone({ type: 'sine', f0: 90, f1: 30, dur: 0.4, vol: 0.45 }); },
    whoosh: function () { noise({ filter: 'bandpass', f0: 300, f1: 1200, q: 1.2, dur: 0.4, vol: 0.32, att: 0.1 }); },
    burrow: function () { noise({ filter: 'lowpass', f0: 500, f1: 150, dur: 0.8, vol: 0.45, att: 0.1 }); },
    rumble: function (p) { noise({ filter: 'lowpass', f0: 220, dur: 0.6, vol: 0.35 * (p == null ? 1 : p), att: 0.15 }); },
    tele: function () { tone({ type: 'p12', f0: 1500, dur: 0.035, vol: 0.06 }); },
    break: function () {
      noise({ filter: 'highpass', f0: 900, dur: 0.25, vol: 0.5 });
      tone({ type: 'sine', f0: 140, f1: 50, dur: 0.25, vol: 0.5 });
      var t = A.ctx.currentTime;
      [1568, 1976, 2349, 3136].forEach(function (f, i) { tone({ type: 'p25', f0: f, dur: 0.12, vol: 0.12, when: t + 0.12 + i * 0.05 }); });
    },
    potion: function () { var t = A.ctx.currentTime; [523, 659, 784, 1047, 1319].forEach(function (f, i) { tone({ type: 'tri', f0: f, dur: 0.14, vol: 0.22, when: t + i * 0.06 }); }); },
    item: function () { var t = A.ctx.currentTime; [1047, 1319, 1568, 2093].forEach(function (f, i) { tone({ type: 'p25', f0: f, dur: 0.09, vol: 0.13, when: t + i * 0.045 }); }); },
    carve: function () { noise({ filter: 'highpass', f0: 2500, dur: 0.07, vol: 0.3 }); tone({ type: 'p25', f0: 700, f1: 500, dur: 0.06, vol: 0.12 }); },
    craft: function () {
      var t = A.ctx.currentTime;
      for (var k = 0; k < 3; k++) {
        [420, 1130, 1790, 2610].forEach(function (f, i) { tone({ type: 'sine', f0: f * (1 + k * 0.01), dur: 0.5 - i * 0.08, vol: 0.18 / (i + 1), when: t + k * 0.22 }); });
        noise({ filter: 'highpass', f0: 4000, dur: 0.04, vol: 0.25, when: t + k * 0.22 });
      }
    },
    // shield block: a dull metal clang; parry: bright ring
    clang: function () { tone({ type: 'p25', f0: 620, f1: 480, dur: 0.12, vol: 0.2 }); tone({ type: 'sine', f0: 930, dur: 0.18, vol: 0.12 }); noise({ filter: 'bandpass', f0: 2600, q: 2, dur: 0.06, vol: 0.25 }); },
    parry: function () { var t = A.ctx.currentTime; noise({ filter: 'highpass', f0: 3000, dur: 0.05, vol: 0.35 }); [1568, 2349, 3136].forEach(function (f, i) { tone({ type: 'sine', f0: f, dur: 0.35 - i * 0.06, vol: 0.2 / (i + 1), when: t + i * 0.015 }); }); },
    raise: function () { noise({ filter: 'bandpass', f0: 900, f1: 1600, q: 1.5, dur: 0.07, vol: 0.18 }); },
    charge: function (lvl) { tone({ type: 'p25', f0: 440 * Math.pow(1.335, lvl), dur: 0.12, vol: 0.18 }); },
    release: function () { tone({ type: 'p50', f0: 1200, f1: 300, dur: 0.15, vol: 0.2 }); },
    stun: function () { var t = A.ctx.currentTime; [2093, 1568, 2093, 1568].forEach(function (f, i) { tone({ type: 'p12', f0: f, dur: 0.07, vol: 0.12, when: t + i * 0.08 }); }); },
    faint: function () { var t = A.ctx.currentTime; [523, 466, 392, 330, 262].forEach(function (f, i) { tone({ type: 'p50', f0: f, dur: 0.22, vol: 0.2, when: t + i * 0.14 }); }); },
    coin: function () { tone({ type: 'p25', f0: 1976, dur: 0.05, vol: 0.12 }); tone({ type: 'p25', f0: 2637, dur: 0.14, vol: 0.12, when: A.ctx.currentTime + 0.05 }); },
    thunder: function (p) { var k = p == null ? 1 : p; noise({ filter: 'highpass', f0: 1800, dur: 0.08, vol: 0.32 * k }); noise({ filter: 'lowpass', f0: 1400, f1: 120, dur: 0.7, vol: 0.4 * k, att: 0.01 }); tone({ type: 'sine', f0: 70, f1: 38, dur: 0.5, vol: 0.3 * k }); },
    // distant thunder: no crack, a long low roll that swells in (the further, the quieter and darker)
    thunderFar: function (p) { var k = p == null ? 1 : p; noise({ filter: 'lowpass', f0: 160 + 260 * k, f1: 70, dur: 1.4 + (1 - k) * 0.6, vol: 0.42 * k, att: 0.25 }); tone({ type: 'sine', f0: 52, f1: 34, dur: 1.1, vol: 0.22 * k, att: 0.2 }); },
    magnet: function () { tone({ type: 'saw', f0: 120, f1: 60, dur: 0.5, vol: 0.14, vib: 18, vibAmt: 30 }); tone({ type: 'p12', f0: 1800, f1: 900, dur: 0.25, vol: 0.06 }); },
    zap: function () { noise({ filter: 'highpass', f0: 2000, dur: 0.12, vol: 0.25 }); tone({ type: 'p12', f0: 2400, f1: 600, dur: 0.1, vol: 0.12 }); },
    fanfare: function () {
      var t = A.ctx.currentTime, s = 0.11;
      var mel = [[784, 1], [988, 1], [1175, 1], [1568, 3], [0, 1], [1397, 1], [1319, 1], [1175, 1], [1319, 2], [1568, 5]];
      var har = [[0, 3], [988, 3], [0, 1], [1175, 1], [1047, 1], [988, 1], [1047, 2], [1319, 5]];
      var bass = [[196, 4], [247, 2], [262, 3], [294, 2], [392, 5]];
      var k = 0;
      mel.forEach(function (n) { if (n[0]) tone({ type: 'p25', f0: n[0], dur: n[1] * s * 0.95, vol: 0.22, when: t + k * s }); k += n[1]; });
      k = 0;
      har.forEach(function (n) { if (n[0]) tone({ type: 'p12', f0: n[0], dur: n[1] * s * 0.9, vol: 0.1, when: t + k * s }); k += n[1]; });
      k = 0;
      bass.forEach(function (n) { tone({ type: 'tri', f0: n[0], dur: n[1] * s * 0.95, vol: 0.35, when: t + k * s }); k += n[1]; });
      // drum hits on the downbeats and a crash on the last chord
      [0, 4, 6, 9, 11].forEach(function (b) { noise({ filter: 'lowpass', f0: 500, dur: 0.1, vol: 0.35, when: t + b * s }); tone({ type: 'sine', f0: 120, f1: 50, dur: 0.12, vol: 0.4, when: t + b * s }); });
      noise({ filter: 'highpass', f0: 5000, dur: 0.9, vol: 0.18, when: t + 11 * s });
      [784, 988, 1175].forEach(function (f) { tone({ type: 'sine', f0: f, dur: 0.9, vol: 0.08, when: t + 11 * s }); });
    }
  };

  A.play = function (name, p) {
    if (!A.ready || A.muted || !A.ctx || A.ctx.state !== 'running') return;
    var now = A.ctx.currentTime;
    // simple voice limiting per effect
    if (lastPlay[name] && now - lastPlay[name] < 0.03) return;
    lastPlay[name] = now;
    try { SFX[name] && SFX[name](p); } catch (e) {}
  };

  // --- music sequencer ----------------------------------------------------
  var NOTE = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };
  function freq(n) {
    var m = /^([A-G]#?)(-?\d)$/.exec(n);
    if (!m) return 0;
    var midi = (parseInt(m[2], 10) + 1) * 12 + NOTE[m[1]];
    return 440 * Math.pow(2, (midi - 69) / 12);
  }
  function parse(str) {
    return str.trim().split(/\s+/).map(function (tok) {
      var p = tok.split('/');
      return { n: p[0], d: parseInt(p[1] || '1', 10) };
    });
  }
  function arpFrom(chords, pattern, oct) {
    var out = [];
    chords.forEach(function (ch) {
      var notes = ch.split(',');
      pattern.forEach(function (ix) { out.push(notes[ix % notes.length] + '/' + (16 / pattern.length)); });
    });
    return out.join(' ');
  }

  var TRACKS = {
    battle: {
      bpm: 152,
      ch: [
        { w: 'p25', v: 0.16, notes:
          'D5/3 E5/1 F5/4 A5/4 G5/2 F5/2 ' +
          'F5/2 D5/2 A#4/4 -/2 C5/2 D5/2 F5/2 ' +
          'E5/3 F5/1 G5/4 C6/4 A#5/2 G5/2 ' +
          'A5/6 E5/2 C5/4 E5/4 ' +
          'D5/3 E5/1 F5/4 A5/4 D6/4 ' +
          'C6/2 A#5/2 A5/2 F5/2 D5/4 F5/4 ' +
          'G5/3 A5/1 A#5/4 A5/2 G5/2 F5/2 D5/2 ' +
          'E5/4 C#5/4 E5/4 A5/4' },
        { w: 'p12', v: 0.07, notes: arpFrom(['D4,F4,A4', 'A#3,D4,F4', 'C4,E4,G4', 'A3,C4,E4', 'D4,F4,A4', 'A#3,D4,F4', 'G3,A#3,D4', 'A3,C#4,E4'], [0, 1, 2, 1, 0, 1, 2, 1, 0, 1, 2, 1, 0, 1, 2, 1]) },
        { w: 'tri', v: 0.34, notes:
          'D2/2 D3/2 D2/2 D3/2 D2/2 D3/2 F2/2 A2/2 ' +
          'A#1/2 A#2/2 A#1/2 A#2/2 A#1/2 A#2/2 D2/2 F2/2 ' +
          'C2/2 C3/2 C2/2 C3/2 C2/2 C3/2 E2/2 G2/2 ' +
          'A1/2 A2/2 A1/2 A2/2 A1/2 A2/2 C2/2 E2/2 ' +
          'D2/2 D3/2 D2/2 D3/2 D2/2 D3/2 F2/2 A2/2 ' +
          'A#1/2 A#2/2 A#1/2 A#2/2 A#1/2 A#2/2 D2/2 F2/2 ' +
          'G1/2 G2/2 G1/2 G2/2 G1/2 G2/2 A#1/2 D2/2 ' +
          'A1/2 A2/2 A1/2 A2/2 A1/2 C#2/2 E2/2 A2/2' },
        { w: 'drum', v: 0.5, notes:
          (function () { var b = 'k/2 h/2 s/2 h/2 k/2 k/2 s/2 h/2 '; var s = ''; for (var i = 0; i < 7; i++) s += b; return s + 'k/2 s/1 s/1 s/2 s/1 s/1 k/2 s/2 s/1 s/1 s/2'; })() }
      ]
    },
    camp: {
      bpm: 84,
      ch: [
        { w: 'p25', v: 0.11, notes:
          'A4/4 C5/4 F5/6 E5/2 D5/4 F5/4 A5/8 G5/4 F5/2 D5/2 A#4/8 C5/4 D5/2 E5/2 G5/8 ' +
          'A5/4 G5/2 F5/2 C5/8 E5/4 C5/4 A4/8 A#4/4 D5/4 C5/4 E5/4 F5/12 -/4' },
        { w: 'p12', v: 0.05, notes: arpFrom(['F4,A4,C5', 'D4,F4,A4', 'A#3,D4,F4', 'C4,E4,G4', 'F4,A4,C5', 'A3,C4,E4', 'A#3,D4,F4', 'F4,A4,C5'], [0, 1, 2, 1, 0, 1, 2, 1]) },
        { w: 'tri', v: 0.3, notes: 'F2/8 C3/8 D2/8 A2/8 A#1/8 F2/8 C2/8 G2/8 F2/8 C3/8 A1/8 E2/8 A#1/8 C2/8 F2/16' },
        { w: 'drum', v: 0.18, notes: (function () { var s = ''; for (var i = 0; i < 16; i++) s += 'h/4 -/4 '; return s; })() }
      ]
    },
    title: null
  };
  TRACKS.title = TRACKS.camp;
  Object.keys(TRACKS).forEach(function (k) { var t = TRACKS[k]; if (t && !t._parsed) { t.ch.forEach(function (c) { c.ev = parse(c.notes); }); t._parsed = true; } });

  function drum(kind, when, vol) {
    if (kind === 'k') { tone({ type: 'sine', f0: 150, f1: 40, dur: 0.16, vol: vol * 0.9, when: when, out: A.mus }); }
    else if (kind === 's') { noise({ filter: 'bandpass', f0: 1800, q: 0.7, dur: 0.12, vol: vol * 0.6, when: when, out: A.mus }); tone({ type: 'tri', f0: 220, f1: 120, dur: 0.07, vol: vol * 0.3, when: when, out: A.mus }); }
    else if (kind === 'h') { noise({ filter: 'highpass', f0: 7000, dur: 0.04, vol: vol * 0.35, when: when, out: A.mus }); }
  }

  A.playMusic = function (name) {
    if (A.trackName === name && A.timer) return;
    A.stopMusic();
    A.trackName = name;
    var tr = TRACKS[name];
    if (!tr) return;
    if (!A.ctx || A.ctx.state !== 'running') { A._pendingTrack = name; return; }
    var step = 60 / tr.bpm / 4;
    var start = A.ctx.currentTime + 0.1;
    var state = tr.ch.map(function () { return { i: 0, t: start }; });
    A.track = tr;
    var tick = function () {
      if (!A.ctx) return;
      var horizon = A.ctx.currentTime + 0.2;
      tr.ch.forEach(function (c, ci) {
        var s = state[ci];
        if (s.t < A.ctx.currentTime - 0.5) s.t = A.ctx.currentTime + 0.05; // recovered from suspend
        while (s.t < horizon) {
          var e = c.ev[s.i];
          var dur = e.d * step;
          if (e.n !== '-') {
            if (c.w === 'drum') drum(e.n, s.t, c.v);
            else tone({ type: c.w, f0: freq(e.n), dur: Math.max(0.05, dur * 0.92), vol: c.v, when: s.t, out: A.mus, att: 0.006 });
          }
          s.t += dur;
          s.i = (s.i + 1) % c.ev.length;
        }
      });
    };
    tick();
    A.timer = setInterval(tick, 40);
  };
  A.stopMusic = function () {
    if (A.timer) clearInterval(A.timer);
    A.timer = null; A.trackName = null; A._pendingTrack = null;
  };
  A.duckMusic = function (v, time) {
    if (!A.mus) return;
    var t = A.ctx.currentTime;
    A.mus.gain.cancelScheduledValues(t);
    A.mus.gain.setTargetAtTime(A.musicVol * v, t, 0.05);
    if (time) A.mus.gain.setTargetAtTime(A.musicVol, t + time, 0.3);
  };
})();
