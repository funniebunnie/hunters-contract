'use strict';
// ---------------------------------------------------------------------------
// progress.js - horizontal progression: Hunter's Notes (a bestiary that fills in
// as you hunt each beast), feats (achievements) and their cosmetic rewards:
// titles shown at camp and on results, and trail dyes that colour your dodge
// afterimages and weapon trails. Nothing here changes combat numbers.
// ---------------------------------------------------------------------------
(function () {
  var Pg = {};
  HC.Progress = Pg;
  var D = function () { return HC.Data; };

  // order in the notes; matches the contract board
  Pg.BEASTS = ['brambling', 'grawl', 'vharrok', 'dunemaw', 'rimetusk', 'hydra', 'thundercrest'];

  // what breaking each part does (shown once you've broken it)
  Pg.PART_NOTE = {
    brambling: { head: 'Cracks it open: a long stagger.' },
    grawl: { head: 'Stuns it; its hook swipe reaches less.', back: 'No more quill volleys.' },
    vharrok: { head: 'Stuns it; shorter fire breath.', wings: 'Grounded: no more sky-dive.', tail: 'Tail spin loses its reach.' },
    dunemaw: { head: 'Stuns it; weaker lunges.', sail: 'Burrows slower, easier to track.', tail: 'Rattle no longer stuns.' },
    rimetusk: { head: 'Stuns it; frost breath shrinks.', back: 'Pack Howl calls one fewer Frostling.' },
    thundercrest: { head: 'Stuns it; Magnet Roar reaches less.', wings: 'Grounded: no more dive-bomb or wing buffet.', tail: 'Its lightning grid shrinks from 4x4 to 3x3.' },
    hydra: { head0: 'Severed. Sear the stump with fire or venom or it regrows in 10s.', head1: 'Severed. Sear it and Deluge needs all three heads.', head2: 'Severed. Sear all three to topple it.' }
  };
  Pg.LORE = {
    brambling: 'A yearling Grawl. Slow, loud and forgiving: the lodge sends every new hunter after one.',
    grawl: 'Thornbacks guard the glades. The quills on its back are its whole temper.',
    vharrok: 'Cinderwings nest in the caldera vents and dive at anything that glints.',
    dunemaw: 'It swims under the sand and listens for footsteps. Stop moving and it guesses.',
    rimetusk: 'A Grawl that went north and never came back down. The pack follows its howl.',
    hydra: 'Three heads, one stomach, endless patience. The ferrymen keep torches lit for a reason.',
    thundercrest: 'Half griffin, half wyvern, all weather. The wardens say it calls the storm, then hunts inside it.'
  };
  var ATK_NAME = { hook: 'Hook Swipe', charge: 'Charge', pounce: 'Pounce', quills: 'Quill Volley', tailslam: 'Tail Slam', bramble: 'Bramble Burst', roar: 'Roar',
    bite: 'Bite', breath: 'Fire Breath', fireballs: 'Fireballs', tailspin: 'Tail Spin', skydive: 'Sky-dive', gust: 'Wing Gust', inferno: 'Inferno', meteors: 'Meteor Rain',
    lunge: 'Lunge', spit: 'Sand Spit', coil: 'Coil', sweep: 'Tail Sweep', rattle: 'Rattle', burrow: 'Burrow', whirlpool: 'Whirlpool', eruption: 'Eruption',
    packhowl: 'Pack Howl', frostbreath: 'Frost Breath', avalanche: 'Avalanche Leap', trilash: 'Tri-lash', dive: 'Dive', deluge: 'Deluge',
    phase: 'Second Phase', spireline: 'Ice Spire Line', surge: 'Mire Surge',
    talon: 'Talon Rake', buffet: 'Wing Buffet', gridstrike: 'Grid Lightning', magroar: 'Magnet Roar', divebomb: 'Dive-bomb' };
  Pg.atkName = function (id) { return ATK_NAME[id] || id.charAt(0).toUpperCase() + id.slice(1); };

  // trail dyes; 'none' keeps the element / white trails
  Pg.DYES = {
    none: { name: 'Plain', col: null },
    moss: { name: 'Moss', col: '#7ad060' },
    ember: { name: 'Ember', col: '#ff7a30' },
    gold: { name: 'Gold', col: '#ffd040' },
    frost: { name: 'Frost', col: '#9fd8ff' },
    violet: { name: 'Violet', col: '#b48cff' },
    steel: { name: 'Steel', col: '#c8d2e4' },
    midnight: { name: 'Midnight', col: '#5a78e8' },
    rose: { name: 'Rose', col: '#ff7aa8' },
    storm: { name: 'Storm', col: '#8fb0ff' }
  };

  // feats: test(save, res) where res is the finished hunt (or null when checked outside one)
  Pg.FEATS = [
    { id: 'rookie', name: 'Learned the Ropes', desc: 'Finish the training hunt', title: 'Rookie', test: function (s) { return !!s.cleared.c0; } },
    { id: 'thorns', name: 'Thornbreaker', desc: 'Clear "Thorns in the Glade"', dye: 'moss', test: function (s) { return !!s.cleared.c1; } },
    { id: 'breaker', name: 'Partbreaker', desc: 'Break 10 parts in total', title: 'Partbreaker', test: function (s) { return (s.stats.breaks || 0) >= 10; } },
    { id: 'thorough', name: 'Thorough', desc: 'Break every breakable part in one hunt', dye: 'ember', test: function (s, r) { return !!(r && r.success && r.allBroken); } },
    { id: 'unshaken', name: 'Unshaken', desc: 'Clear a ★3+ contract without fainting', title: 'Unshaken', test: function (s, r) { return !!(r && r.success && r.contract.stars >= 3 && r.faints === 0); } },
    { id: 'srank', name: 'Clean Work', desc: 'Earn rank S on any contract', dye: 'gold', test: function (s, r) { return !!(r && r.rank === 'S'); } },
    { id: 'irongut', name: 'Iron Gut', desc: 'Clear a ★2+ contract without a potion', title: 'Iron Gut', test: function (s, r) { return !!(r && r.success && r.contract.stars >= 2 && r.potions === 0); } },
    { id: 'packbreaker', name: 'Pack Breaker', desc: 'Take down 12 Frostlings', dye: 'frost', test: function (s) { return (s.stats.adds || 0) >= 12; } },
    { id: 'stumpburner', name: 'Stumpburner', desc: 'Sear all three Hydra stumps in one hunt', title: 'Stumpburner', test: function (s, r) { return !!(r && r.seals >= 3); } },
    { id: 'stormbreaker', name: 'Stormbreaker', desc: 'Clear "Eye of the Storm"', title: 'Stormbreaker', test: function (s) { return !!s.cleared.c6; } },
    { id: 'steelnerves', name: 'Steel Nerves', desc: 'Clear "Eye of the Storm" without being magnetized', dye: 'storm', test: function (s, r) { return !!(r && r.success && r.contract.id === 'c6' && !r.mags); } },
    { id: 'beastfriend', name: 'Beastfriend', desc: 'Clear a contract with each partner', title: 'Beastfriend', dye: 'violet', test: function (s) { return D().partnerIds.every(function (p) { return s.stats.partnerClears && s.stats.partnerClears[p]; }); } },
    { id: 'smith', name: 'Smith', desc: 'Forge 8 pieces of gear', dye: 'steel', test: function (s) { return (s.stats.forged || 0) >= 8; } },
    { id: 'regular', name: 'Regular', desc: 'Clear 3 daily contracts', dye: 'rose', test: function (s) { return (s.stats.dailies || 0) >= 3; } },
    { id: 'master', name: 'Master Hunter', desc: 'Clear every contract on the board', title: 'Master Hunter', dye: 'midnight', test: function (s) { return D().contracts.every(function (c) { return s.cleared[c.id]; }); } }
  ];

  Pg.ensure = function (s) {
    s.notes = s.notes || {};
    s.stats = s.stats || {};
    s.feats = s.feats || {};
    s.style = s.style || { title: null, dye: 'none' };
    return s;
  };
  function note(s, mid) {
    Pg.ensure(s);
    return s.notes[mid] = s.notes[mid] || { hunts: 0, kills: 0, best: 0, parts: {}, atks: {} };
  }
  Pg.note = function (s, mid) { return (s.notes && s.notes[mid]) || null; };

  // ---------------------------------------------------------------- hunt hooks
  Pg.huntStart = function (h) {
    var s = h.game.save; if (!s) return;
    note(s, h.spec.id).hunts++;
    h.pstats = { seals: 0, mags: 0 };
  };
  Pg.attackSeen = function (h, id) { var s = h.game && h.game.save; if (s) note(s, h.spec.id).atks[id] = 1; };
  Pg.partBroken = function (h, part) {
    var s = h.game && h.game.save; if (!s) return;
    note(s, h.spec.id).parts[part.id] = 1;
    s.stats.breaks = (s.stats.breaks || 0) + 1;
  };
  Pg.addKilled = function (h) { var s = h.game && h.game.save; if (s) { Pg.ensure(s); s.stats.adds = (s.stats.adds || 0) + 1; } };
  Pg.sealed = function (h) { if (h.pstats) h.pstats.seals++; };
  Pg.forged = function (s) { Pg.ensure(s); s.stats.forged = (s.stats.forged || 0) + 1; return Pg.check(s, null); };

  // called by Hunt.finish before saving; fills res.feats with what was just earned
  Pg.huntEnd = function (h, res) {
    var s = h.game.save; Pg.ensure(s);
    var n = note(s, h.spec.id), m = h.monster;
    if (res.success) {
      n.kills++;
      if (!n.best || res.time < n.best) n.best = Math.round(res.time);
      if (res.partner) { s.stats.partnerClears = s.stats.partnerClears || {}; s.stats.partnerClears[res.partner] = 1; }
    }
    var breakable = m.parts.filter(function (p) { return p.breakAt; });
    res.allBroken = breakable.length > 0 && breakable.every(function (p) { return p.broken || p.everBroken; });
    res.seals = h.pstats ? h.pstats.seals : 0;
    res.mags = h.pstats ? h.pstats.mags : 0;
    res.feats = Pg.check(s, res);
  };

  // newly earned feats (and their rewards unlocked)
  Pg.check = function (s, res) {
    Pg.ensure(s);
    var got = [];
    Pg.FEATS.forEach(function (f) {
      if (s.feats[f.id]) return;
      var ok = false; try { ok = f.test(s, res); } catch (e) { ok = false; }
      if (ok) { s.feats[f.id] = 1; got.push(f); }
    });
    return got;
  };

  Pg.titles = function (s) { Pg.ensure(s); return Pg.FEATS.filter(function (f) { return f.title && s.feats[f.id]; }).map(function (f) { return f.title; }); };
  Pg.dyes = function (s) { Pg.ensure(s); return ['none'].concat(Pg.FEATS.filter(function (f) { return f.dye && s.feats[f.id]; }).map(function (f) { return f.dye; })); };
  Pg.title = function (s) { return s && s.style && s.style.title && Pg.titles(s).indexOf(s.style.title) >= 0 ? s.style.title : null; };
  Pg.dyeCol = function (s) { var d = s && s.style && s.style.dye; return d && Pg.DYES[d] && Pg.dyes(s).indexOf(d) >= 0 ? Pg.DYES[d].col : null; };
})();
