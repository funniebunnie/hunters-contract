'use strict';
// ---------------------------------------------------------------------------
// anim.js - pose-frame animation on top of the procedural motion.
//
// Every actor can have optional keyframe PNGs next to its base still, e.g.
// hero_thorn_run1.png or boss_grawl_jump.png (catalogue below). Each actor runs a
// small state machine (STATES): a state is a list of frames with durations, loop
// or hold, an optional fallback state, and per-frame fx events. The game drives
// the state from its own logic (AI phase, attack id, player state); the frame
// shown is whatever exists, falling back state by state and finally to the base
// still, so the game works with any subset of frames.
//
// ANCHOR is the one table to tune: per actor, '_' holds defaults and each frame
// can override them. Fields (fractions of the trimmed frame unless noted):
//   foot   - line the feet stand on (1 = bottom edge)
//   hand   - weapon grip point {x, y} (hero, facing right)
//   back   - where the off-hand / slung weapon sits {x, y}
//   scale  - size multiplier for this frame (if the source art drifted in scale)
//   dx, dy - draw offset in world units (facing right)
//   hit    - hit-box centre offset {x, y} in world units from the feet (facing right)
//   rot    - how much of the procedural body rotation to keep with this frame (0..1)
// ---------------------------------------------------------------------------
(function () {
  var Anim = {};
  HC.Anim = Anim;

  // ---------------------------------------------------------------- catalogue
  Anim.SETS = ['leather', 'thorn', 'ember', 'dune'];
  Anim.FRAMES = {
    hero: ['idle', 'run1', 'run2', 'windup', 'strike', 'dodge', 'hurt', 'down'],
    grawl: ['idle', 'walk1', 'walk2', 'windup', 'charge', 'jump', 'slam', 'roar', 'hurt', 'down'],
    vharrok: ['idle', 'walk1', 'walk2', 'windup', 'lunge', 'takeoff', 'fly', 'dive', 'breath', 'roar', 'hurt', 'down'],
    dunemaw: ['idle', 'open', 'lunge', 'burrow', 'hurt', 'down'],
    partner: ['idle', 'attack'],
    mob: ['move', 'hit']
  };
  Anim.PARTNERS = ['pyrepup', 'frostkit', 'sparkwing', 'shellguard'];
  Anim.MOBS = ['mossling', 'cindermite', 'skitter', 'frostling'];
  // asset base name for an actor key
  Anim.BASE = {
    grawl: 'boss_grawl', vharrok: 'boss_vharrok', dunemaw: 'boss_dunemaw_head',
    // art registered for later: until a file lands these draw as before (Thundercrest and the
    // Hydra from code, Rimetusk and Brambling as a tinted Grawl)
    thundercrest: 'boss_thundercrest', rimetusk: 'boss_rimetusk', brambling: 'boss_brambling', hydra: 'boss_hydra_body'
  };
  function baseOf(key) {
    if (Anim.BASE[key]) return Anim.BASE[key];
    if (key.indexOf('hero_') === 0) return key;
    if (Anim.PARTNERS.indexOf(key) >= 0) return 'partner_' + key;
    if (Anim.MOBS.indexOf(key) >= 0) return 'mob_' + key;
    return key;
  }
  Anim.baseOf = baseOf;
  function framesOf(key) {
    if (key.indexOf('hero_') === 0) return Anim.FRAMES.hero;
    if (Anim.FRAMES[key]) return Anim.FRAMES[key];
    if (Anim.PARTNERS.indexOf(key) >= 0) return Anim.FRAMES.partner;
    if (Anim.MOBS.indexOf(key) >= 0) return Anim.FRAMES.mob;
    return [];
  }
  Anim.framesOf = framesOf;
  Anim.actors = function () {
    return Anim.SETS.map(function (s) { return 'hero_' + s; }).concat(['grawl', 'vharrok', 'dunemaw'], Anim.PARTNERS, Anim.MOBS);
  };
  // every optional frame file: { name: base still it inherits its size limit from }
  Anim.catalog = function () {
    var out = {};
    Anim.actors().forEach(function (k) { var b = baseOf(k); framesOf(k).forEach(function (f) { out[b + '_' + f] = b; }); });
    return out;
  };

  // ---------------------------------------------------------------- anchors (tune here)
  Anim.ANCHOR = {
    hero: {
      _: { foot: 1, hand: { x: 0.82, y: 0.6 }, back: { x: 0.4, y: 0.36 }, rot: 1 },
      // pose frames already show the motion, so keep less of the procedural tilt
      run1: { rot: 0.5 }, run2: { rot: 0.5 },
      windup: { rot: 0.4 }, strike: { rot: 0.4 },
      dodge: { rot: 0.25 }, hurt: { rot: 0.3 }, down: { rot: 0 }
    },
    // per set ('_' applies to the base still too)
    hero_leather: {}, hero_thorn: {}, hero_ember: { _: { hand: { x: 0.88, y: 0.56 } } }, hero_dune: { _: { hand: { x: 0.9, y: 0.58 } } },
    grawl: { _: { foot: 0.97, hit: { x: 0, y: 0 }, rot: 1 }, jump: { rot: 0.3 }, down: { rot: 0 }, hurt: { rot: 0.5 } },
    vharrok: { _: { foot: 0.96, hit: { x: 0, y: 0 }, rot: 1 }, fly: { rot: 0.5 }, dive: { rot: 0.3 }, down: { rot: 0 } },
    dunemaw: { _: { foot: 0.9, rot: 1 } },
    partner: { _: { foot: 1 } },
    mob: { _: { foot: 1 } }
  };
  // a pack's pack.json "anchor" merges over the table above
  Anim.applyPackAnchors = function (p) {
    var an = p && p.anchor;
    if (!an) return;
    Object.keys(an).forEach(function (k) {
      var v = an[k], perFrame = v && (v._ || Object.keys(v).some(function (f) { return typeof v[f] === 'object' && !('x' in v[f]); }));
      var dst = Anim.ANCHOR[k] = Anim.ANCHOR[k] || {};
      if (perFrame) Object.keys(v).forEach(function (f) { dst[f] = merge(merge({}, dst[f]), v[f]); });
      else dst._ = merge(merge({}, dst._), v);
    });
  };
  function familyOf(key) {
    if (key.indexOf('hero_') === 0) return 'hero';
    if (Anim.PARTNERS.indexOf(key) >= 0) return 'partner';
    if (Anim.MOBS.indexOf(key) >= 0) return 'mob';
    return null;
  }
  function merge(dst, src) { if (src) for (var k in src) dst[k] = src[k]; return dst; }
  // merged anchor for actor key + frame (frame null = base still)
  Anim.anchor = function (key, frame) {
    var o = {}, fam = familyOf(key), A = Anim.ANCHOR;
    if (fam && A[fam]) { merge(o, A[fam]._); if (frame) merge(o, A[fam][frame]); }
    if (A[key]) { merge(o, A[key]._); if (frame) merge(o, A[key][frame]); }
    return o;
  };

  // ---------------------------------------------------------------- state machines
  // f: frames, d: seconds per frame (one value or one per frame), loop, fb: fallback state,
  // fx: { frameName: 'dust' | 'shake' | 'thud' } fired when that frame is entered
  Anim.STATES = {
    hero: {
      idle: { f: ['idle'], d: 1, loop: true },
      run: { f: ['run1', 'run2'], d: 0.11, loop: true, fb: 'idle' },
      windup: { f: ['windup'], d: 1, fb: 'idle' },
      strike: { f: ['strike'], d: 1, fb: 'windup' },
      dodge: { f: ['dodge'], d: 1, fb: 'idle' },
      hurt: { f: ['hurt'], d: 1, fb: 'idle' },
      down: { f: ['down'], d: 1, fx: { down: 'dust' }, fb: 'hurt' }
    },
    grawl: {
      idle: { f: ['idle'], d: 1, loop: true },
      walk: { f: ['walk1', 'walk2'], d: 0.16, loop: true, fb: 'idle' },
      windup: { f: ['windup'], d: 1, fb: 'idle' },
      charge: { f: ['charge'], d: 1, fb: 'windup' },
      jump: { f: ['jump'], d: 1, fb: 'charge' },
      slam: { f: ['slam'], d: 1, fx: { slam: 'dust' }, fb: 'charge' },
      roar: { f: ['roar'], d: 1, fb: 'windup' },
      hurt: { f: ['hurt'], d: 1, fb: 'idle' },
      down: { f: ['down'], d: 1, fx: { down: 'dust' }, fb: 'hurt' }
    },
    vharrok: {
      idle: { f: ['idle'], d: 1, loop: true },
      walk: { f: ['walk1', 'walk2'], d: 0.16, loop: true, fb: 'idle' },
      windup: { f: ['windup'], d: 1, fb: 'idle' },
      lunge: { f: ['lunge'], d: 1, fb: 'windup' },
      takeoff: { f: ['takeoff', 'fly'], d: [0.3, 1], fb: 'fly' },
      fly: { f: ['fly'], d: 1, loop: true, fb: 'idle' },
      dive: { f: ['dive'], d: 1, fb: 'fly' },
      land: { f: ['idle'], d: 1, fb: 'idle' },
      breath: { f: ['breath'], d: 1, fb: 'windup' },
      roar: { f: ['roar'], d: 1, fb: 'windup' },
      hurt: { f: ['hurt'], d: 1, fb: 'idle' },
      down: { f: ['down'], d: 1, fx: { down: 'dust' }, fb: 'hurt' }
    },
    dunemaw: {
      idle: { f: ['idle'], d: 1, loop: true },
      open: { f: ['open'], d: 1, fb: 'idle' },
      lunge: { f: ['lunge'], d: 1, fb: 'open' },
      burrow: { f: ['burrow'], d: 1, fb: 'idle' },
      hurt: { f: ['hurt'], d: 1, fb: 'idle' },
      down: { f: ['down'], d: 1, fb: 'hurt' }
    },
    partner: {
      idle: { f: ['idle'], d: 1, loop: true },
      attack: { f: ['attack'], d: 1, fb: 'idle' }
    },
    mob: {
      move: { f: ['move'], d: 1, loop: true },
      hit: { f: ['hit'], d: 1, fb: 'move' }
    }
  };
  function statesOf(key) { return Anim.STATES[key] || Anim.STATES[familyOf(key)] || {}; }
  Anim.statesOf = statesOf;

  // ---------------------------------------------------------------- strips (art packs)
  // A pack's <sprite>_<anim>.png strips (split by assets.js into HC.Assets.STRIPS) play in
  // place of pose frames. Each game state tries these strip names in order; an 'attack' strip
  // serves both halves of an attack: its first half winds up, the rest strikes.
  Anim.STRIP_ALIAS = {
    idle: ['idle', 'stand'], run: ['run', 'walk', 'move'], walk: ['walk', 'run', 'move'], move: ['move', 'walk', 'run', 'idle', 'fly'],
    windup: ['windup', 'attack'], strike: ['strike', 'attack'], charge: ['charge', 'run', 'attack'], lunge: ['lunge', 'attack'],
    jump: ['jump', 'attack'], slam: ['slam', 'attack'], roar: ['roar', 'attack'], breath: ['breath', 'attack'],
    takeoff: ['takeoff', 'fly', 'jump'], fly: ['fly', 'idle'], dive: ['dive', 'attack', 'lunge', 'fly'], open: ['open', 'attack'],
    burrow: ['burrow', 'hurt'], dodge: ['dodge', 'roll', 'jump'], hurt: ['hurt', 'hit'], hit: ['hit', 'hurt'],
    down: ['down', 'death', 'die', 'dead', 'hurt'], attack: ['attack'], land: ['land', 'idle']
  };
  Anim.STRIP_LOOP = { idle: 1, run: 1, walk: 1, move: 1, fly: 1, charge: 1 };
  var WIND = { windup: 1, open: 1, takeoff: 1 };
  // variant: a per-weapon strip set (hero_leather_hammer_run is STRIPS.hero_leather.hammer_run),
  // tried before the plain strips for every alias of the state
  // ---------------------------------------------------------------- 8 directions (art packs)
  // A pack may draw a strip per direction: <sprite>_<anim>_<dir>.png, dir one of s se e ne n
  // (s faces the viewer, e faces screen right, n faces away). sw w nw are the mirrors of se e ne
  // unless the pack draws them too (a drawn file always beats a mirror). A direction the pack did
  // not draw for an anim uses the nearest one it did (hurt only as _e serves every direction,
  // mirrored on the left side). Index 0..7 runs clockwise on screen from east (y points down).
  Anim.DIRS = ['e', 'se', 's', 'sw', 'w', 'nw', 'n', 'ne'];
  var DIR_RE = /_(e|se|s|sw|w|nw|n|ne)$/;
  // 'run_se' -> { anim: 'run', dir: 'se' }; null for a strip with no direction
  Anim.splitDir = function (anim) { var m = DIR_RE.exec(anim || ''); return m ? { anim: anim.slice(0, m.index), dir: m[1] } : null; };
  Anim.mirrorDir = function (i) { return (12 - i) % 8; };
  // which side of the screen a direction faces: 1 right, -1 left, 0 straight up or down the screen
  Anim.dirSide = function (i) { return i === 0 || i === 1 || i === 7 ? 1 : i === 3 || i === 4 || i === 5 ? -1 : 0; };
  // hysteresis (radians) past a sector's 22.5 degree edge before the direction changes
  Anim.DIR_HYST = 0.14;
  Anim.snapDir = function (ang, prev) {
    var step = Math.PI / 4, i = ((Math.round(ang / step) % 8) + 8) % 8;
    if (prev === undefined || prev === null || prev === i) return i;
    var d = Math.abs(M.angDiff(ang, prev * step));
    return d <= step / 2 + Anim.DIR_HYST ? prev : i;
  };
  // does this actor have per-direction strips in the current pack?
  Anim.hasDirs = function (key) { return !!(HC.Assets && HC.Assets.DIRBASE && HC.Assets.DIRBASE[baseOf(key)]); };
  // best strip of anim nm for direction want: the drawn one, its mirror, else the nearest drawn or
  // mirrored direction (a tie goes to the side lr faces) -> { names, flip, dir (the art's), exact }
  function dirPick(S, nm, want, lr) {
    var best = null, bd = 99;
    for (var j = 0; j < 8; j++) {
      var own = S[nm + '_' + Anim.DIRS[j]], src = own && own.length ? own : S[nm + '_' + Anim.DIRS[Anim.mirrorDir(j)]];
      if (!src || !src.length) continue;
      var dd = (j - want + 8) % 8, d = Math.min(dd, 8 - dd), sd = Anim.dirSide(j);
      if (d && sd && lr && sd !== lr) d += 0.5;
      if (d < bd) { bd = d; best = { names: src, flip: !(own && own.length), dir: own && own.length ? j : Anim.mirrorDir(j), shown: j, exact: d === 0 }; }
    }
    return best;
  }
  Anim.dirPick = dirPick;

  // dir (0..7, optional): the facing for an actor with per-direction strips; lr breaks ties
  function stripFor(key, state, variant, dir, lr) {
    var S = HC.Assets && HC.Assets.STRIPS[baseOf(key)];
    if (!S) return null;
    var al = Anim.STRIP_ALIAS[state] || [state], useDir = dir !== undefined && dir !== null && Anim.hasDirs(key);
    function make(nm, alias, vUsed, pk) {
      var names = nm;
      if (alias === 'attack' && state !== 'attack' && nm.length >= 2) {
        // the wind-up is the first half, rounded down: a 3-frame swing is raise | swing, follow-through
        var h = Math.max(1, Math.floor(nm.length / 2));
        names = WIND[state] ? nm.slice(0, h) : nm.slice(h);
      }
      var o = { names: names, anim: alias, variant: vUsed, loop: !!Anim.STRIP_LOOP[state], fps: HC.Assets.stripFps(vUsed ? vUsed + '_' + alias : alias) };
      if (pk) { o.flip = pk.flip; o.dir = pk.dir; o.shown = pk.shown; o.exact = pk.exact; }
      return o;
    }
    // per-direction strips first (variant, then plain), then the old one-direction strips
    for (var dpass = useDir ? 0 : 1; dpass < 2; dpass++) {
      for (var i = 0, pass = variant ? 0 : 1; pass < 2; i++) {
        if (i >= al.length) { i = -1; pass++; continue; }
        var pre = pass === 0 ? variant + '_' + al[i] : al[i];
        if (dpass === 0) { var pk = dirPick(S, pre, dir, lr); if (pk) return make(pk.names, al[i], pass === 0 ? variant : null, pk); continue; }
        var nm = S[pre];
        if (nm && nm.length) return make(nm, al[i], pass === 0 ? variant : null, null);
      }
    }
    // a state the pack drew no strip for (a boss wind-up, a walk): keep breathing on the idle strip
    var ip = useDir && dirPick(S, 'idle', dir, lr);
    if (ip) { var o2 = { names: ip.names, anim: 'idle', loop: true, fps: HC.Assets.stripFps('idle'), flip: ip.flip, dir: ip.dir, shown: ip.shown, exact: ip.exact }; return o2; }
    if (S.idle && S.idle.length) return { names: S.idle, anim: 'idle', loop: true, fps: HC.Assets.stripFps('idle') };
    return null;
  }
  Anim.stripFor = stripFor;
  // an actor's idle frames for sizing and stills: the plain idle strip, else a direction's
  // (facing right first, as the old art did)
  Anim.idleNames = function (S) {
    if (!S) return null;
    var order = ['idle', 'idle_e', 'idle_se', 'idle_s', 'idle_ne', 'idle_n', 'idle_w', 'idle_sw', 'idle_nw'];
    for (var i = 0; i < order.length; i++) if (S[order[i]] && S[order[i]].length) return S[order[i]];
    return null;
  };
  // the whole strip a state names (no wind-up halving, no idle fallback), or null
  Anim.stripRaw = function (key, state) {
    var S = HC.Assets && HC.Assets.STRIPS[baseOf(key)];
    if (!S) return null;
    var al = Anim.STRIP_ALIAS[state] || [state];
    for (var i = 0; i < al.length; i++) if (S[al[i]] && S[al[i]].length) return { names: S[al[i]], anim: al[i], fps: HC.Assets.stripFps(al[i]) };
    return null;
  };

  // Boss attack id -> anim state per phase (windup / active / recover). Unlisted phases use
  // 'windup' for windup and 'idle' for recover; unlisted attacks use 'windup' / 'charge'|'lunge'.
  Anim.BOSS_ATK = {
    grawl: {
      hook: { windup: 'windup', active: 'charge' },
      charge: { windup: 'windup', active: 'charge' },
      pounce: { windup: 'windup', active: 'jump', recover: 'slam' },
      quills: { windup: 'windup', active: 'roar' },
      tailslam: { windup: 'windup', active: 'slam' },
      bramble: { windup: 'roar', active: 'slam' },
      roar: { windup: 'roar', active: 'roar', recover: 'roar' }
    },
    vharrok: {
      bite: { windup: 'windup', active: 'lunge' },
      breath: { windup: 'windup', active: 'breath' },
      fireballs: { windup: 'windup', active: 'breath' },
      tailspin: { windup: 'windup', active: 'lunge' },
      skydive: { windup: 'takeoff', active: 'dive', recover: 'land' },
      gust: { windup: 'takeoff', active: 'fly' },
      inferno: { windup: 'roar', active: 'breath' },
      roar: { windup: 'roar', active: 'roar', recover: 'roar' }
    },
    dunemaw: {
      lunge: { windup: 'open', active: 'lunge' },
      spit: { windup: 'open', active: 'open' },
      coil: { windup: 'open', active: 'lunge' },
      sweep: { windup: 'idle', active: 'idle' },
      rattle: { windup: 'open', active: 'open' },
      burrow: { windup: 'burrow', active: 'burrow', recover: 'open' },
      whirlpool: { windup: 'burrow', active: 'burrow' },
      roar: { windup: 'open', active: 'open', recover: 'open' }
    },
    thundercrest: {
      talon: { windup: 'windup', active: 'lunge' },
      buffet: { windup: 'windup', active: 'lunge' },
      divebomb: { windup: 'takeoff', active: 'dive', recover: 'land' },
      roar: { windup: 'roar', active: 'roar', recover: 'roar' }
    }
  };

  // ---------------------------------------------------------------- per-move boss strips
  // A pack may draw a strip per attack: boss_<id>_<move>.png (boss_grawl_hook), tried before the
  // state strips above. pack.json "split": {"boss_grawl_hook": [1, 2, 1]} gives its wind-up,
  // strike and recovery frame counts (no split: first half wind-up, the rest strike, no
  // recovery). The wind-up plays and holds its last frame through the telegraph; the strike plays
  // through the attack, looping for the moves in MOVE_LOOP or the pack's "loop" list; the
  // recovery plays after, else the boss goes back to its state strips.
  // MOVE_STRIP: moves with no strip of their own borrow these, in order, before the state strips.
  Anim.MOVE_STRIP = {
    grawl: { quills: ['roar'], bramble: ['roar'], tailslam: ['hook'], packhowl: ['roar'], phase: ['roar'], spireline: ['roar'], frostbreath: ['roar'], avalanche: ['roar'] },
    vharrok: { fireballs: ['breath'], inferno: ['breath'], tailspin: ['bite'], gust: ['roar'] },
    thundercrest: { gridstrike: ['crestcharge', 'magroar'], phase: ['magroar', 'roar'] },
    // its own art (boss_rimetusk_*): until it loads it draws as a tinted Grawl through the grawl entry
    rimetusk: { tailslam: ['hook'], spireline: ['avalanche', 'roar'], phase: ['roar'], pack: ['packhowl'], mob: ['packhowl'] }
  };
  Anim.MOVE_LOOP = { charge: 1, breath: 1, crestcharge: 1, inferno: 1, frostbreath: 1 };
  // the strip that plays for attack id: { names, anim, fps, split: [w, s, r], loop } or null
  // (ownOnly: skip the borrowed ones)
  Anim.moveStrip = function (key, id, ownOnly) {
    var base = baseOf(key), S = HC.Assets && HC.Assets.STRIPS[base];
    if (!S) return null;
    var P = HC.Assets.pack || {}, tries = ownOnly ? [id] : [id].concat((Anim.MOVE_STRIP[key] || {})[id] || []);
    for (var i = 0; i < tries.length; i++) {
      var nm = tries[i], ns = S[nm];
      if (!ns || !ns.length) continue;
      var full = base + '_' + nm, sp = P.split && P.split[full], n = ns.length, w, st, r;
      if (Array.isArray(sp) && sp.length >= 2) {
        w = Math.max(0, sp[0] | 0); st = Math.max(0, sp[1] | 0); r = Math.max(0, (sp[2] | 0));
        // counts that don't add up to the strip: the strike takes what is left
        if (w + st + r !== n) { w = Math.min(w, n); r = Math.min(r, n - w); st = n - w - r; }
      } else { w = n >= 2 ? Math.max(1, Math.floor(n / 2)) : 1; st = n - w; r = 0; }
      var loop = !!(Anim.MOVE_LOOP[nm] || (P.loop && P.loop.indexOf(full) >= 0));
      return { names: ns, anim: nm, fps: HC.Assets.stripFps(nm), w: w, s: st, r: r, loop: loop };
    }
    return null;
  };
  // the frames of one phase of a move strip -> { names, loop } or null (no frames for it)
  Anim.movePhase = function (ms, phase) {
    var N = ms.names, w = ms.w, s = ms.s, r = ms.r;
    if (phase === 'windup') return w ? { names: N.slice(0, w), loop: false } : s ? { names: N.slice(w, w + 1), loop: false } : null;
    if (phase === 'active') return s ? { names: N.slice(w, w + s), loop: ms.loop && s > 1 } : w ? { names: N.slice(w - 1, w), loop: false } : null;
    if (phase === 'recover') return r ? { names: N.slice(w + s), loop: false } : null;
    return null;
  };
  // which anim state a boss is in, from its AI state
  Anim.bossState = function (key, m) {
    if (m.dead || m.state === 'down') return 'down';
    if (m.state === 'flinch') return 'hurt';
    var flying = (m.z || 0) > 8;
    if (m.atk && (m.state === 'windup' || m.state === 'active' || m.state === 'recover')) {
      var map = (Anim.BOSS_ATK[key] || {})[m.atk.id] || {};
      var s = map[m.state];
      if (s === 'takeoff' && (m.z || 0) > 40) return 'fly';
      if (s) return s;
      if (m.state === 'windup') return 'windup';
      if (m.state === 'active') return key === 'grawl' ? 'charge' : key === 'dunemaw' ? 'lunge' : 'lunge';
    }
    if (flying) return 'fly';
    if (m.state === 'intro') return 'roar';
    if (m.animMoving) return key === 'dunemaw' ? 'idle' : 'walk';
    return 'idle';
  };

  // ---------------------------------------------------------------- per-actor player
  // a = new HC.Anim.Player('hero_thorn'); a.set('run'); a.update(dt); a.frame() -> image entry
  function Player(key, onFx) { this.key = key; this.onFx = onFx || null; this.state = null; this.t = 0; this.i = 0; this.pop = 0; this.cur = null; this.curName = null; }
  Anim.Player = Player;
  Player.prototype.setVariant = function (v) { if (v !== this.variant) { this.variant = v; this.want = null; } };
  Player.prototype.setKey = function (key) { if (key !== this.key) { this.key = key; this.cur = null; this.curName = null; this.state = null; this.strip = null; this.want = null; } };
  // resolve a state to one whose frames exist (fallback chain); null when none
  Player.prototype.resolve = function (state) {
    var S = statesOf(this.key), base = baseOf(this.key), guard = 0;
    while (state && guard++ < 6) {
      var st = S[state];
      if (!st) return null;
      for (var i = 0; i < st.f.length; i++) if (HC.Assets.get(base + '_' + st.f[i])) return state;
      state = st.fb;
    }
    return null;
  };
  // facing for per-direction strips (index 0..7, see Anim.DIRS; lr breaks ties): a change swaps
  // the playing strip for that direction's without restarting it (a run keeps its stride)
  Player.prototype.setDir = function (dir, lr) {
    if (dir === this.dir && lr === this.lr) return;
    this.dir = dir; this.lr = lr;
    if (this.strip && this.strip.flip !== undefined && this.want === this.state) {
      var sp = stripFor(this.key, this.state, this.variant, dir, lr);
      if (sp && sp.flip !== undefined) this.strip = sp;
    }
  };
  Player.prototype.set = function (state) {
    if (state === this.want) return;
    this.want = state;
    var sp = stripFor(this.key, state, this.variant, this.dir, this.lr);
    if (sp) {
      if (this.strip) this.pop = 1;
      this.strip = sp; this.state = state; this.t = 0; this.i = -1;
      var st0 = statesOf(this.key)[state];
      this.ancName = st0 ? st0.f[0] : state;
      if (st0 && st0.fx && this.onFx) for (var fk in st0.fx) { this.onFx(st0.fx[fk], fk); break; }
      return;
    }
    this.strip = null; this.ancName = null;
    var r = this.resolve(state);
    if (r !== this.state) { this.state = r; this.t = 0; this.i = -1; }
  };
  Player.prototype.restart = function () { this.t = 0; this.i = -1; };
  // play given strip frames under a tag (a boss attack's phase: frame 1 held through the telegraph,
  // the rest during the strike); setting the same tag again keeps playing
  Player.prototype.setStrip = function (tag, names, anim, fps, loop) {
    if (tag === this.want) return;
    if (this.strip) this.pop = 1;
    this.want = tag; this.state = tag; this.t = 0; this.i = -1; this.ancName = anim;
    this.strip = { names: names, anim: anim, loop: !!loop, fps: fps };
  };
  Player.prototype.update = function (dt) {
    if (this.pop > 0) this.pop = Math.max(0, this.pop - dt * 8);
    if (this.strip) {
      var sp = this.strip, ns = sp.names.length;
      // looping gaits run at the actor's speed (rate: 1 = its normal walk)
      this.t += dt * (sp.loop ? (this.rate || 1) : 1);
      var fi = Math.floor(this.t * sp.fps);
      fi = sp.loop ? fi % ns : Math.min(fi, ns - 1);
      if (fi < 0) fi = 0;
      this.i = fi; this.curName = sp.names[fi]; this.cur = HC.Assets.get(this.curName);
      return;
    }
    if (!this.state) { this.cur = null; this.curName = null; return; }
    var st = statesOf(this.key)[this.state], n = st.f.length;
    this.t += dt;
    // frame index from elapsed time
    var tt = this.t, i = 0, total = 0, d;
    for (var k = 0; k < n; k++) { d = Array.isArray(st.d) ? st.d[k] : st.d; total += d; }
    if (st.loop && total > 0) tt = tt % total;
    for (i = 0; i < n; i++) { d = Array.isArray(st.d) ? st.d[i] : st.d; if (tt < d) break; tt -= d; }
    if (i >= n) i = n - 1;
    // skip frames that are missing within the state
    var base = baseOf(this.key), name = st.f[i], img = HC.Assets.get(base + '_' + name);
    for (var j = 1; !img && j < n; j++) { name = st.f[(i + j) % n]; img = HC.Assets.get(base + '_' + name); }
    if (name !== this.curName) {
      if (this.curName) this.pop = 1;
      this.curName = name;
      if (st.fx && st.fx[name] && this.onFx) this.onFx(st.fx[name], name);
    }
    this.i = i; this.cur = img || null;
  };
  // current frame image entry (or null: use the base still)
  Player.prototype.frame = function () { return this.cur; };
  Player.prototype.anchor = function () { return Anim.anchor(this.key, this.cur ? (this.ancName || this.curName) : null); };
  // squash and stretch kick on frame changes
  Player.prototype.popScale = function () { var p = this.pop; return { sx: 1 + 0.06 * p, sy: 1 - 0.07 * p }; };

  // Size a frame against the actor's reference (idle frame, else base still) so poses keep
  // one scale even though every PNG is trimmed differently. Returns world units per source px.
  Anim.unit = function (key, worldSize, byWidth) {
    var base = baseOf(key), ref = HC.Assets.get(base + '_idle'), SI = HC.Assets.STRIPS[base];
    // a pack's idle strip first: its frames share one cell height, a separate still may be trimmed tighter
    var IN = Anim.idleNames(SI);
    if (!ref && IN) ref = HC.Assets.get(IN[0]);
    ref = ref || HC.Assets.get(base);
    // strips only: their idle (or first) strip
    if (!ref && HC.Assets.STRIPS[base]) { var S = HC.Assets.STRIPS[base], f = S.idle || S.move || S.walk || S[Object.keys(S)[0]]; ref = f && HC.Assets.get(f[0]); }
    // no idle and no still: size against the actor's first existing frame
    if (!ref) { var fl = framesOf(key); for (var i = 0; i < fl.length && !ref; i++) ref = HC.Assets.get(base + '_' + fl[i]); }
    if (!ref) return 0;
    return worldSize / (byWidth ? ref.ow : ref.oh);
  };
})();
