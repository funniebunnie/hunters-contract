'use strict';
// ---------------------------------------------------------------------------
// data.js - materials, weapons, armour, set skills, contracts, save game
// ---------------------------------------------------------------------------
(function () {
  var D = {};
  HC.Data = D;

  // icon: key into item icon generator (art.js), col: tint
  D.mats = {
    iron_ore:      { name: 'Iron Ore',        icon: 'ore',   col: '#9aa4b8', rare: 1, desc: 'Common ore for basic gear.' },
    monster_bone:  { name: 'Monster Bone',    icon: 'bone',  col: '#e8dcc0', rare: 1, desc: 'Sturdy bone from small beasts.' },
    grawl_hide:    { name: 'Grawl Hide',      icon: 'hide',  col: '#6e8434', rare: 2, desc: 'Mossy hide, tough as bark.' },
    grawl_tusk:    { name: 'Grawl Tusk',      icon: 'tusk',  col: '#f2e6c4', rare: 3, desc: 'Broken from its tusks.' },
    thorn_quill:   { name: 'Thorn Quill',     icon: 'quill', col: '#b4c45a', rare: 3, desc: 'Venom-tipped back quill.' },
    grawl_heart:   { name: 'Bramble Heart',   icon: 'gem',   col: '#58d860', rare: 4, desc: 'Rare. Still beats faintly.' },
    cinder_scale:  { name: 'Cinder Scale',    icon: 'scale', col: '#e0582a', rare: 2, desc: 'Warm to the touch.' },
    ember_crest:   { name: 'Ember Crest',     icon: 'horn',  col: '#ff9030', rare: 3, desc: 'Broken from its head crest.' },
    wing_membrane: { name: 'Ashwing Membrane',icon: 'hide',  col: '#c4503a', rare: 3, desc: 'Torn from its wings.' },
    cinder_tail:   { name: 'Cinder Tailblade',icon: 'blade', col: '#f8d860', rare: 3, desc: 'Cut from its tail.' },
    flame_sac:     { name: 'Flame Sac',       icon: 'gem',   col: '#ff6020', rare: 4, desc: 'Rare. Burns eternally.' },
    dune_scale:    { name: 'Dune Scale',      icon: 'scale', col: '#dcb664', rare: 2, desc: 'Smooth, sand-polished.' },
    sand_fang:     { name: 'Sandmaw Fang',    icon: 'tusk',  col: '#fff0d0', rare: 3, desc: 'Broken from its jaws.' },
    sail_fin:      { name: 'Sail Fin',        icon: 'quill', col: '#3cb0a4', rare: 3, desc: 'Torn from its back sail.' },
    rattle_shell:  { name: 'Rattle Shell',    icon: 'shell', col: '#e8c070', rare: 3, desc: 'Broken from its tail.' },
    storm_pearl:   { name: 'Storm Pearl',     icon: 'gem',   col: '#88e0ff', rare: 4, desc: 'Rare. Crackles with static.' },
    rime_pelt:     { name: 'Rime Pelt',       icon: 'hide',  col: '#cfe6ff', rare: 2, desc: 'Frost-stiff fur, warm inside.' },
    rime_tusk:     { name: 'Rimetusk Fang',   icon: 'tusk',  col: '#e8f6ff', rare: 3, desc: 'Broken from its icy tusks.' },
    frost_mane:    { name: 'Frost Mane',      icon: 'quill', col: '#9fd4ff', rare: 3, desc: 'Torn from its glittering mane.' },
    glacier_heart: { name: 'Glacier Heart',   icon: 'gem',   col: '#a8f0ff', rare: 4, desc: 'Rare. Never melts.' },
    mire_scale:    { name: 'Mire Scale',      icon: 'scale', col: '#6a9a5a', rare: 2, desc: 'Slick and stubbornly tough.' },
    hydra_fang:    { name: 'Hydra Fang',      icon: 'tusk',  col: '#e8f0c0', rare: 3, desc: 'From a severed head.' },
    venom_gland:   { name: 'Venom Gland',     icon: 'gem',   col: '#a8e04a', rare: 3, desc: 'Still drips acid.' },
    regen_core:    { name: 'Regrowth Core',   icon: 'gem',   col: '#60ff90', rare: 4, desc: 'Rare. Pulses with new life.' },
    storm_plume:   { name: 'Storm Plume',     icon: 'quill', col: '#8fa4e8', rare: 2, desc: 'Static makes it stand on end.' },
    storm_crest:   { name: 'Thunder Crest',   icon: 'horn',  col: '#ffe860', rare: 3, desc: 'Broken from its crest. Hums.' },
    gale_pinion:   { name: 'Gale Pinion',     icon: 'quill', col: '#c8d8ff', rare: 3, desc: 'A flight feather from its wing.' },
    volt_fan:      { name: 'Volt Fan',        icon: 'blade', col: '#f0e070', rare: 3, desc: 'Torn from its tail fan.' },
    tempest_core:  { name: 'Tempest Core',    icon: 'gem',   col: '#c8e0ff', rare: 4, desc: 'Rare. A storm folded small.' }
  };

  D.elements = {
    venom:   { name: 'Venom',   col: '#a8e04a' },
    fire:    { name: 'Fire',    col: '#ff7a30' },
    thunder: { name: 'Thunder', col: '#ffe860' }
  };

  D.weaponTypes = {
    blades: { name: 'Twin Fangs', desc: 'Fast auto-slashes. TAP: Whirl Dance. HOLD: Fang Rush dash.', range: 22 },
    hammer: { name: 'Thunder Maul', desc: 'Heavy swings. TAP: Upswing (stuns heads). HOLD: charge a 3-stage slam.', range: 24 },
    bow:    { name: 'Gale Bow', desc: 'Auto-fires at range. TAP: Spread Volley. HOLD: piercing Charged Shot.', range: 110 },
    lance:  { name: 'Bastion Lance', desc: 'Long pokes, big shield. Keep your thumb still near a red telegraph and the shield comes up by itself. TAP as the blow lands: Perfect Guard + counter. HOLD (no threat): shield-first charge dash.', range: 33 }
  };

  // atk = raw; elem = element bonus vs weak monsters; aff = crit chance.
  // v2: crafted weapons are sidegrades (element + small raw bump), so gear
  // moves power by ~20-30% at most; the fight is won by reading the boss.
  D.weapons = {
    iron_blades:   { type: 'blades', name: 'Iron Twinfangs',  tier: 0, atk: 14, aff: 0.05, cost: {}, coins: 0 },
    thorn_blades:  { type: 'blades', name: 'Thornrend Pair',  tier: 1, atk: 15, aff: 0.08, elem: 'venom',   cost: { grawl_hide: 2, thorn_quill: 1, iron_ore: 2 }, coins: 200 },
    cinder_blades: { type: 'blades', name: 'Cinderfang Pair', tier: 2, atk: 16, aff: 0.05, elem: 'fire',    cost: { cinder_scale: 3, cinder_tail: 1, grawl_tusk: 1 }, coins: 450 },
    dune_blades:   { type: 'blades', name: 'Stormcutter Pair',tier: 3, atk: 16, aff: 0.12, elem: 'thunder', cost: { dune_scale: 3, sand_fang: 1, storm_pearl: 1 }, coins: 800 },
    rime_blades:   { type: 'blades', name: 'Frostbite Pair',  tier: 4, atk: 16, aff: 0.10, elem: 'venom',   cost: { rime_tusk: 1, rime_pelt: 2, glacier_heart: 1 }, coins: 900 },
    mire_blades:   { type: 'blades', name: 'Marshfire Pair',  tier: 5, atk: 17, aff: 0.08, elem: 'fire',    cost: { hydra_fang: 1, mire_scale: 2, regen_core: 1 }, coins: 1100 },

    iron_hammer:   { type: 'hammer', name: 'Iron Maul',       tier: 0, atk: 15, aff: 0.0, cost: {}, coins: 0 },
    thorn_hammer:  { type: 'hammer', name: 'Bramble Crusher', tier: 1, atk: 16, aff: 0.0, elem: 'venom',   cost: { grawl_hide: 2, grawl_tusk: 1, iron_ore: 2 }, coins: 200 },
    cinder_hammer: { type: 'hammer', name: 'Magma Knell',     tier: 2, atk: 17, aff: 0.0, elem: 'fire',   cost: { cinder_scale: 3, ember_crest: 1, monster_bone: 2 }, coins: 450 },
    dune_hammer:   { type: 'hammer', name: 'Duneshaker',      tier: 3, atk: 17, aff: 0.06, elem: 'thunder', cost: { dune_scale: 3, rattle_shell: 1, storm_pearl: 1 }, coins: 800 },
    rime_hammer:   { type: 'hammer', name: 'Rimebreaker',     tier: 4, atk: 17, aff: 0.04, elem: 'venom',   cost: { rime_tusk: 1, frost_mane: 1, glacier_heart: 1 }, coins: 900 },
    mire_hammer:   { type: 'hammer', name: 'Bog Lantern',     tier: 5, atk: 18, aff: 0.0,  elem: 'fire',    cost: { venom_gland: 1, mire_scale: 2, regen_core: 1 }, coins: 1100 },

    iron_bow:      { type: 'bow', name: 'Hunter Shortbow',    tier: 0, atk: 14, aff: 0.05, cost: {}, coins: 0 },
    thorn_bow:     { type: 'bow', name: 'Quillstring',        tier: 1, atk: 15, aff: 0.08, elem: 'venom',   cost: { thorn_quill: 2, grawl_hide: 1, monster_bone: 2 }, coins: 200 },
    cinder_bow:    { type: 'bow', name: 'Ashwing Longbow',    tier: 2, atk: 16, aff: 0.05, elem: 'fire',    cost: { wing_membrane: 1, cinder_scale: 2, thorn_quill: 1 }, coins: 450 },
    dune_bow:      { type: 'bow', name: 'Siroc Arc',          tier: 3, atk: 16, aff: 0.12, elem: 'thunder', cost: { sail_fin: 1, dune_scale: 2, storm_pearl: 1 }, coins: 800 },
    rime_bow:      { type: 'bow', name: 'Hoarstring',         tier: 4, atk: 16, aff: 0.10, elem: 'venom',   cost: { frost_mane: 1, rime_pelt: 2, glacier_heart: 1 }, coins: 900 },
    mire_bow:      { type: 'bow', name: 'Wisplight Bow',      tier: 5, atk: 17, aff: 0.08, elem: 'fire',    cost: { hydra_fang: 1, venom_gland: 1, regen_core: 1 }, coins: 1100 },
    // lance & shield: crafted from the start, a little less raw than the others (the shield is the edge)
    iron_lance:    { type: 'lance', name: 'Bastion Lance',    tier: 0, atk: 14, aff: 0.0,  cost: { iron_ore: 2, monster_bone: 2 }, coins: 150 },
    thorn_lance:   { type: 'lance', name: 'Briar Pike',       tier: 1, atk: 14, aff: 0.05, elem: 'venom',   cost: { grawl_hide: 2, thorn_quill: 1, monster_bone: 1 }, coins: 220 },
    cinder_lance:  { type: 'lance', name: 'Ashguard Lance',   tier: 2, atk: 15, aff: 0.04, elem: 'fire',    cost: { cinder_scale: 2, ember_crest: 1, iron_ore: 2 }, coins: 480 },
    dune_lance:    { type: 'lance', name: 'Dunespire',        tier: 3, atk: 15, aff: 0.08, elem: 'thunder', cost: { dune_scale: 2, sail_fin: 1, storm_pearl: 1 }, coins: 820 },
    rime_lance:    { type: 'lance', name: 'Glacier Bulwark',  tier: 4, atk: 15, aff: 0.06, elem: 'venom',   cost: { rime_pelt: 2, frost_mane: 1, glacier_heart: 1 }, coins: 920 },
    mire_lance:    { type: 'lance', name: 'Fenwarden Lance',  tier: 5, atk: 16, aff: 0.04, elem: 'fire',    cost: { mire_scale: 2, hydra_fang: 1, regen_core: 1 }, coins: 1120 },
    // Thundercrest: thunder sidegrades (Vharrok is weak to thunder)
    storm_blades:  { type: 'blades', name: 'Galecleaver Pair', tier: 6, atk: 17, aff: 0.10, elem: 'thunder', cost: { storm_crest: 1, storm_plume: 2, tempest_core: 1 }, coins: 1300 },
    storm_hammer:  { type: 'hammer', name: 'Thunderhead',      tier: 6, atk: 18, aff: 0.02, elem: 'thunder', cost: { gale_pinion: 1, storm_plume: 2, tempest_core: 1 }, coins: 1300 },
    storm_bow:     { type: 'bow', name: 'Skyrender',           tier: 6, atk: 17, aff: 0.10, elem: 'thunder', cost: { volt_fan: 1, gale_pinion: 1, tempest_core: 1 }, coins: 1300 },
    storm_lance:   { type: 'lance', name: 'Stormwarden Lance', tier: 6, atk: 16, aff: 0.06, elem: 'thunder', cost: { storm_plume: 2, storm_crest: 1, tempest_core: 1 }, coins: 1320 }
  };
  D.ELEM_WEAK = 0.12; D.ELEM_RESIST = -0.10; D.ELEM_NEUTRAL = 0.03;

  // Armour: 4 slots (helm, mail, gloves, legs). Sets answer one specific boss problem at 2
  // pieces + a small perk at 3, so one slot is always free to mix. Each set's total DEF is the
  // same as when it had 3 pieces (the gloves took their share from helm and legs).
  D.sets = {
    leather: { name: 'Hunter Leather', pal: 'leather', two: null, three: null },
    thorn:   { name: 'Thornguard',  pal: 'thorn', two: { id: 'quillguard', name: 'Quill Guard', desc: 'Quills and thorns deal 60% less' }, three: { id: 'hp15', name: 'Tough Hide', desc: 'Max HP +15' } },
    ember:   { name: 'Emberplate',  pal: 'ember', two: { id: 'fireproof', name: 'Fireproof', desc: 'Fire hits -55%, burning ground -65%, no burning' }, three: { id: 'atk8', name: 'Kindled', desc: 'Attack +8%' } },
    dune:    { name: 'Duneshroud',  pal: 'dune', two: { id: 'footing', name: 'Tremor Footing', desc: 'Tremor hits -70% and barely move you, nor does quicksand' }, three: { id: 'evade', name: 'Mirage Step', desc: 'Longer dodge i-frames, cheaper rolls' } },
    rime:    { name: 'Rimehide',    pal: 'rime', two: { id: 'warm', name: 'Warm Lining', desc: 'Frost hits -50%, ice ground and frost no longer chill you' }, three: { id: 'packward', name: 'Pack Sense', desc: 'Pack adds deal half damage' } },
    mire:    { name: 'Mirescale',   pal: 'mire', two: { id: 'antivenom', name: 'Antivenom', desc: 'Acid and poison deal 65% less' }, three: { id: 'stam20', name: 'Bog Lungs', desc: 'Max stamina +20' } },
    // forged from earlier bosses' parts, so it can be ready before the Thundercrest hunt
    storm:   { name: 'Stormward',   pal: 'storm', two: { id: 'grounded', name: 'Grounding Weave', desc: 'Lightning hits -35%, Magnetize wears off twice as fast' }, three: { id: 'anchor', name: 'Gust Anchor', desc: 'Wind and wing gusts barely push you' } }
  };

  D.armor = {
    leather_helm:  { set: 'leather', slot: 'helm', name: 'Leather Hood',    def: 2, cost: {}, coins: 0 },
    leather_mail:  { set: 'leather', slot: 'mail', name: 'Leather Vest',    def: 5, cost: {}, coins: 0 },
    leather_gloves:{ set: 'leather', slot: 'gloves', name: 'Leather Bracers', def: 2, cost: {}, coins: 0 },
    leather_legs:  { set: 'leather', slot: 'legs', name: 'Leather Boots',   def: 2, cost: {}, coins: 0 },
    thorn_helm:    { set: 'thorn', slot: 'helm', name: 'Thornguard Helm',   def: 6,  cost: { grawl_hide: 2, grawl_tusk: 1 }, coins: 150 },
    thorn_mail:    { set: 'thorn', slot: 'mail', name: 'Thornguard Mail',   def: 11, cost: { grawl_hide: 3, thorn_quill: 1 }, coins: 200 },
    thorn_gloves:  { set: 'thorn', slot: 'gloves', name: 'Thornguard Gauntlets', def: 4, cost: { grawl_hide: 1, thorn_quill: 1 }, coins: 120 },
    thorn_legs:    { set: 'thorn', slot: 'legs', name: 'Thornguard Greaves',def: 6,  cost: { grawl_hide: 2, iron_ore: 2 }, coins: 150 },
    ember_helm:    { set: 'ember', slot: 'helm', name: 'Emberplate Crown',  def: 9,  cost: { grawl_hide: 2, ember_crest: 1 }, coins: 200 },
    ember_mail:    { set: 'ember', slot: 'mail', name: 'Emberplate Mail',   def: 15, cost: { grawl_hide: 2, wing_membrane: 1 }, coins: 260 },
    ember_gloves:  { set: 'ember', slot: 'gloves', name: 'Emberplate Gauntlets', def: 6, cost: { cinder_scale: 1, iron_ore: 2 }, coins: 180 },
    ember_legs:    { set: 'ember', slot: 'legs', name: 'Emberplate Greaves',def: 9,  cost: { grawl_hide: 2, monster_bone: 2 }, coins: 200 },
    dune_helm:     { set: 'dune', slot: 'helm', name: 'Duneshroud Veil',    def: 11, cost: { cinder_scale: 2, sand_fang: 1 }, coins: 320 },
    dune_mail:     { set: 'dune', slot: 'mail', name: 'Duneshroud Coat',    def: 19, cost: { cinder_scale: 3, sail_fin: 1 }, coins: 400 },
    dune_gloves:   { set: 'dune', slot: 'gloves', name: 'Duneshroud Grips', def: 8,  cost: { dune_scale: 1, monster_bone: 2 }, coins: 280 },
    dune_legs:     { set: 'dune', slot: 'legs', name: 'Duneshroud Wraps',   def: 11, cost: { cinder_scale: 2, monster_bone: 2 }, coins: 320 },
    rime_helm:     { set: 'rime', slot: 'helm', name: 'Rimehide Cowl',      def: 10, cost: { dune_scale: 2, rime_tusk: 1 }, coins: 300 },
    rime_mail:     { set: 'rime', slot: 'mail', name: 'Rimehide Coat',      def: 17, cost: { dune_scale: 3, frost_mane: 1 }, coins: 380 },
    rime_gloves:   { set: 'rime', slot: 'gloves', name: 'Rimehide Mitts',   def: 7,  cost: { rime_pelt: 1, monster_bone: 2 }, coins: 260 },
    rime_legs:     { set: 'rime', slot: 'legs', name: 'Rimehide Boots',     def: 10, cost: { dune_scale: 2, iron_ore: 2 }, coins: 300 },
    mire_helm:     { set: 'mire', slot: 'helm', name: 'Mirescale Mask',     def: 12, cost: { rime_pelt: 2, hydra_fang: 1 }, coins: 400 },
    mire_mail:     { set: 'mire', slot: 'mail', name: 'Mirescale Hauberk',  def: 21, cost: { rime_pelt: 3, venom_gland: 1 }, coins: 480 },
    mire_gloves:   { set: 'mire', slot: 'gloves', name: 'Mirescale Grips',  def: 9,  cost: { mire_scale: 1, monster_bone: 2 }, coins: 340 },
    mire_legs:     { set: 'mire', slot: 'legs', name: 'Mirescale Waders',   def: 12, cost: { rime_pelt: 2, iron_ore: 2 }, coins: 400 },
    storm_helm:    { set: 'storm', slot: 'helm', name: 'Stormward Hood',    def: 12, cost: { mire_scale: 2, storm_crest: 1 }, coins: 450 },
    storm_mail:    { set: 'storm', slot: 'mail', name: 'Stormward Coat',    def: 21, cost: { dune_scale: 3, storm_pearl: 1 }, coins: 540 },
    storm_gloves:  { set: 'storm', slot: 'gloves', name: 'Stormward Grips', def: 9,  cost: { iron_ore: 3, gale_pinion: 1 }, coins: 360 },
    storm_legs:    { set: 'storm', slot: 'legs', name: 'Stormward Boots',   def: 12, cost: { rime_pelt: 2, rattle_shell: 1 }, coins: 450 }
  };
  D.SLOTS = ['helm', 'mail', 'gloves', 'legs'];
  // which rig parts each armour slot dresses (js/rig.js)
  D.SLOT_PARTS = { helm: ['head'], mail: ['torso', 'upperarm'], gloves: ['forearm'], legs: ['thigh', 'shin'] };
  D.equippedSets = function (save) {
    var o = {};
    D.SLOTS.forEach(function (s) { var a = D.armor[save.equip[s]]; o[s] = a ? a.set : null; });
    return o;
  };
  D.defReduction = function (def) { return def / (def + 260); };

  // Partners: one slot, picked before the hunt, full strength once unlocked.
  D.partners = {
    pyrepup:    { name: 'Pyrepup',    kind: 'Fire pup',          col: '#ff7a30', unlock: null,
                  passive: 'Attack +15%', trick: 'Burns off the Grawl\'s thorn armour and sears hydra stumps shut', auto: 'Fire Bite every 6s (9s in snow)', best: ['grawl', 'hydra'] },
    frostkit:   { name: 'Frostkit',   kind: 'Frost fox spirit',  col: '#7fd8ff', unlock: 'c1',
                  passive: 'Slowly heals you out of combat', trick: 'Frost aura: no burns, fire hits -15%, Frostbite crushes fire beasts', auto: 'Frost Nova slows the boss every 9s', best: 'vharrok' },
    sparkwing:  { name: 'Sparkwing',  kind: 'Thunder bird',      col: '#ffe050', unlock: 'c2',
                  passive: 'Attack speed +10%', trick: 'Zaps a burrowing boss up early; a lightning rod: grounds a strike every 12s, shock -20%, Magnetize -60%', auto: 'Lightning Strike every 8s', best: ['dunemaw', 'thundercrest'] },
    shellguard: { name: 'Shellguard', kind: 'Guardian turtle',   col: '#5fc890', unlock: 'c3',
                  passive: 'Max HP +20%', trick: 'Taunts pack adds onto its shell and blocks one big telegraphed hit (every 30s)', auto: 'Guard Shell absorbs damage and bashes adds every 15s', best: 'rimetusk' },
    hearthmoth: { name: 'Hearthmoth', kind: 'Lantern moth',      col: '#ffb84a', unlock: 'c4',
                  passive: 'Stamina regen +15%', trick: 'Warm glow: ice never chills or slips you, frost hits -30%', auto: 'Ember Flare melts nearby ice and scorches the boss every 10s', best: 'rimetusk' },
    bubblefrog: { name: 'Bubblefrog', kind: 'Bog frog',          col: '#58c8e8', unlock: 'c5',
                  passive: 'Potions heal +25%', trick: 'Acid can\'t pool on you, acid hits -50%, a bubble eats one every 18s', auto: 'Tongue Snap swallows a regrowing head bud, or stuns a head, every 9s', best: 'hydra' }
  };
  D.partnerIds = ['pyrepup', 'frostkit', 'sparkwing', 'shellguard', 'hearthmoth', 'bubblefrog'];
  D.isBest = function (pid, monster) { var b = D.partners[pid] && D.partners[pid].best; return Array.isArray(b) ? b.indexOf(monster) >= 0 : b === monster; };

  // Contracts. Tempered = new attacks, combos and a changed arena, modest HP bump.
  // Path: c0 (training) > c1 > c2 > c3 > c4 > c5; tempered t1-t3 branch off after c3.
  D.contracts = [
    { id: 'c0', monster: 'brambling', stars: 1, tutorial: true, title: 'First Contract', client: 'Hunters\' Lodge', text: 'A young Grawl keeps trampling the lodge garden. Learn the ropes on it.', hpMul: 1, dmgMul: 0.45, speedMul: 1, reward: 120, req: null, par: 90 },
    { id: 'c1', monster: 'grawl', stars: 1, title: 'Thorns in the Glade', client: 'Woodcutters\' Guild', text: 'A Thornback Grawl has torn up the logging road. Drive it off for good.', hpMul: 1, dmgMul: 0.8, speedMul: 1, reward: 300, req: 'c0', par: 240 },
    { id: 'c2', monster: 'vharrok', stars: 2, title: 'Ash on the Wind', client: 'Caldera Watch', text: 'A Cinderwing Vharrok nests in the caldera. Its ashfall chokes the valley.', hpMul: 1, dmgMul: 0.7, speedMul: 1, reward: 500, req: 'c1', par: 270 },
    { id: 'c3', monster: 'dunemaw', stars: 3, title: 'The Sand Remembers', client: 'Caravan Union', text: 'Caravans vanish beneath the dunes. Something huge is swimming in the sand.', hpMul: 1, dmgMul: 0.95, speedMul: 1, reward: 800, req: 'c2', par: 300 },
    { id: 'c4', monster: 'rimetusk', stars: 3, title: 'The Long Howl', client: 'Frostpine Trappers', text: 'A white-maned Grawl leads a pack through the pass. Thin the pack, then the leader.', hpMul: 1, dmgMul: 1.05, speedMul: 1, reward: 950, req: 'c3', par: 300 },
    { id: 'c5', monster: 'hydra', stars: 4, title: 'Three Heads, One Grudge', client: 'Bogwater Ferry', text: 'Cut off a head and it grows back, the ferrymen say. Burn the stump before it knits.', hpMul: 1, dmgMul: 1.05, speedMul: 1, reward: 1250, req: 'c4', par: 330 },
    { id: 'c6', monster: 'thundercrest', stars: 6, title: 'Eye of the Storm', client: 'Stormpeak Wardens', text: 'A griffin-wyvern nests on the Stormpeak. Its roar pulls at steel and the storm follows it.', hpMul: 1, dmgMul: 0.92, speedMul: 1, reward: 1600, req: 'c5', par: 330 },
    { id: 't1', monster: 'grawl', stars: 4, tempered: true, mod: 'bramble', title: 'Tempered: Bramble Tyrant', client: 'Hunters\' Lodge', text: 'An old, scarred Grawl that seeds the glade with thornbeds and chains its swipes.', hpMul: 1.2, dmgMul: 1.1, speedMul: 1.1, reward: 900, req: 'c3', par: 270 },
    { id: 't2', monster: 'vharrok', stars: 4, tempered: true, mod: 'meteor', title: 'Tempered: Ashen Sovereign', client: 'Hunters\' Lodge', text: 'Its scales glow white-hot. The caldera rains fire and lava vents split the ground.', hpMul: 1.15, dmgMul: 1.1, speedMul: 1.1, reward: 1100, req: 'c3', par: 300 },
    { id: 't3', monster: 'dunemaw', stars: 5, tempered: true, mod: 'quicksand', title: 'Tempered: Maw of Ages', client: 'Hunters\' Lodge', text: 'The oldest serpent of the deep dunes. It dives twice and drags prey into quicksand.', hpMul: 1.15, dmgMul: 1.1, speedMul: 1.1, reward: 1400, req: 'c3', par: 330 }
  ];
  D.contractById = {};
  D.contracts.forEach(function (c) { D.contractById[c.id] = c; });

  // What each boss does, and what answers it (shown on the contract screen)
  D.threats = {
    grawl:   [{ tag: 'Quill volley', counter: 'Pyrepup / Thornguard' }, { tag: 'Charges', counter: 'Shellguard' }, { tag: 'Swipes', counter: 'Roll through the swing' }, { tag: 'Roars', counter: 'Dodge through' }],
    vharrok: [{ tag: 'Burns', counter: 'Frostkit / Emberplate' }, { tag: 'Dive bomb', counter: 'Shellguard' }, { tag: 'Bite & tail', counter: 'Roll away from head and tail' }, { tag: 'Roars', counter: 'Dodge through' }],
    dunemaw: [{ tag: 'Burrows', counter: 'Sparkwing' }, { tag: 'Tremors', counter: 'Duneshroud' }, { tag: 'Lunges', counter: 'Roll sideways' }, { tag: 'Sand spit', counter: 'Roll sideways' }],
    brambling: [{ tag: 'Charges', counter: 'Flick sideways' }, { tag: 'Swipes', counter: 'Roll through' }],
    rimetusk: [{ tag: 'Frost swipes', counter: 'Rimehide / Hearthmoth' }, { tag: 'Pack howl', counter: 'Shellguard' }, { tag: 'Ice ground', counter: 'Rimehide / Hearthmoth' }, { tag: 'Avalanche leap', counter: 'Shellguard' }, { tag: 'Ice spires (half HP)', counter: 'Step sideways / Hearthmoth' }],
    thundercrest: [{ tag: 'Grid lightning', counter: 'Sparkwing / Stormward' }, { tag: 'Talons', counter: 'Roll through the swing' }, { tag: 'Magnet Roar', counter: 'Roll out of the ring / Sparkwing / Stormward' }, { tag: 'Gusts', counter: 'Stormward' }, { tag: 'Dive bomb', counter: 'Shellguard' }, { tag: 'Storm clouds (half HP)', counter: 'Step out from under / Sparkwing' }],
    hydra: [{ tag: 'Regrowing heads', counter: 'Pyrepup / Bubblefrog / fire or venom weapon' }, { tag: 'Acid pools', counter: 'Mirescale / Bubblefrog' }, { tag: 'Triple bite', counter: 'Roll sideways' }, { tag: 'Mire Surge (half HP)', counter: 'Hug its body / Bubblefrog' }]
  };
  // Each boss's signature: the threats its counters answer come more often (w, by attack id) and
  // hit harder (dmg, by damage type; atk, by attack id). Unprepared, they hit at 2-2.5x and are what
  // kills you; with the counter partner and 2 counter pieces they land near 1x (e.g. quills 2.5 x
  // Thornguard 0.4, fire 2.8 x Emberplate 0.45 x Frostkit 0.85, frost 2.2 x Rimehide 0.5, tremor
  // 2.8 x Duneshroud 0.3). One-shots (70+ raw) are not scaled. Tuned with dev/pacing.py.
  D.signature = {
    grawl:   { dmg: { quill: 2.5 }, w: { quills: 1.8, bramble: 1.6 } },
    vharrok: { dmg: { fire: 2.8, ground: 1.2 }, w: { breath: 1.6, fireballs: 1.6, inferno: 2.5 } },
    dunemaw: { dmg: { tremor: 2.8 }, w: { coil: 2.4, rattle: 2.4 } },
    rimetusk: { dmg: { frost: 2.2, pack: 1.4 }, w: { packhowl: 1.5, frostbreath: 1.5 } },
    hydra:   { dmg: { acid: 1.8 }, w: { spit: 1.6, dive: 1.4 } },
    thundercrest: { dmg: { shock: 2.4, gust: 1.6 }, w: { gridstrike: 1.5, magroar: 1.3 } }
  };
  // one-line advice for the contract board: the gear and partners that answer this hunt's threats
  D.prep = function (c) {
    var out = [];
    D.threats[c.monster].concat(c.mod ? [D.modThreat[c.mod]] : []).forEach(function (t) {
      t.counter.split(' / ').forEach(function (k) { if (!/^(Roll|Dodge|Flick|Step|Hug|Hit|Watch)/.test(k) && out.indexOf(k) < 0) out.push(k); });
    });
    return out;
  };
  // what hurt you -> which threat chip it was (the loss screen points at that chip's counter)
  D.causeThreat = {
    grawl: { quills: 'Quill volley', bramble: 'Quill volley', thornbed: 'Quill volley', charge: 'Charges', pounce: 'Charges', hook: 'Swipes', tailslam: 'Swipes', roar: 'Roars' },
    brambling: { charge: 'Charges', hook: 'Swipes', pounce: 'Charges', tailslam: 'Swipes' },
    vharrok: { breath: 'Burns', fireballs: 'Burns', inferno: 'Burns', burn: 'Burns', fireground: 'Burns', blast: 'Burns', skydive: 'Dive bomb', gust: 'Dive bomb', bite: 'Bite & tail', tailspin: 'Bite & tail', roar: 'Roars', meteors: 'Meteor rain' },
    dunemaw: { burrow: 'Burrows', eruption: 'Burrows', whirlpool: 'Burrows', rattle: 'Tremors', coil: 'Tremors', lunge: 'Lunges', sweep: 'Lunges', spit: 'Sand spit', projectile: 'Sand spit', quicksand: 'Quicksand' },
    rimetusk: { pack: 'Pack howl', packhowl: 'Pack howl', mob: 'Pack howl', frostbreath: 'Ice ground', avalanche: 'Avalanche leap', spireline: 'Ice spires (half HP)', hook: 'Frost swipes', charge: 'Frost swipes', pounce: 'Frost swipes', tailslam: 'Frost swipes' },
    hydra: { bite: 'Triple bite', trilash: 'Triple bite', spit: 'Acid pools', acid: 'Acid pools', dive: 'Acid pools', surge: 'Mire Surge (half HP)', deluge: 'Regrowing heads' },
    thundercrest: { gridstrike: 'Grid lightning', blast: 'Grid lightning', magroar: 'Magnet Roar', buffet: 'Gusts', divebomb: 'Dive bomb', talon: 'Talons', storm: 'Storm clouds (half HP)' }
  };
  D.causeName = function (cause) {
    return { burn: 'Burning', fireground: 'Burning ground', acid: 'Acid pools', thornbed: 'Thornbeds', quicksand: 'Quicksand', pack: 'Frostling bites',
      storm: 'Storm clouds', blast: 'Blasts', projectile: 'Projectiles', mob: 'Small fry', other: 'Stray hits' }[cause] || (HC.Progress ? HC.Progress.atkName(cause) : cause);
  };
  // the threat (tag + counter) behind a cause, for this contract's monster and twist
  D.threatFor = function (c, cause) {
    var tag = (D.causeThreat[c.monster] || {})[cause], list = D.threats[c.monster].concat(c.mod ? [D.modThreat[c.mod]] : []);
    for (var i = 0; i < list.length; i++) if (list[i].tag === tag) return list[i];
    return null;
  };
  // one counter name ('Frostkit', 'Emberplate', 'Roll sideways'...) -> what to do about it now
  // {kind: 'partner'|'set'|'move', ok, text, forge (an armour id ready to forge)}
  D.counterStep = function (s, name, partnerUsed) {
    var pid = null, sid = null;
    Object.keys(D.partners).forEach(function (k) { if (D.partners[k].name === name) pid = k; });
    Object.keys(D.sets).forEach(function (k) { if (D.sets[k].name === name) sid = k; });
    if (pid) {
      var have = (s.partners || []).indexOf(pid) >= 0;
      return { kind: 'partner', ok: have && partnerUsed === pid, have: have, text: !have ? name + ' (not met yet)' : partnerUsed === pid ? name + ' \u2713' : 'Bring ' + name };
    }
    if (sid) {
      var pcs = Object.keys(D.armor).filter(function (k) { return D.armor[k].set === sid; });
      var owned = pcs.filter(function (k) { return s.armor.indexOf(k) >= 0; });
      var worn = pcs.filter(function (k) { var a = D.armor[k]; return s.equip[a.slot] === k; }).length;
      var ready = pcs.filter(function (k) { return s.armor.indexOf(k) < 0 && D.hasCost(s, D.armor[k].cost, D.armor[k].coins); });
      var r = { kind: 'set', set: sid, ok: worn >= 2, owned: owned.length, total: pcs.length, worn: worn };
      if (worn >= 2) r.text = name + ' \u2713';
      else if (owned.length >= 2) r.text = 'Wear 2 ' + name + ' pieces';
      else if (ready.length) { r.forge = ready[0]; r.text = 'Forge ' + D.armor[ready[0]].name; }
      else {
        // the cheapest piece still missing: which materials, from whom
        var best = null, bestN = 1e9;
        pcs.forEach(function (k) {
          if (s.armor.indexOf(k) >= 0) return;
          var miss = [], n = 0, cost = D.armor[k].cost;
          for (var m in cost) {
            var lack = cost[m] - (s.mats[m] || 0);
            if (lack > 0) {
              // the break hint only when breaking is the way to get it (not a common carve you can farm)
              var bk = D.gettable(s, m) ? null : D.breakSource(m);
              miss.push(lack + ' ' + D.mats[m].name + (bk ? ' (break the ' + bk.name + '\'s ' + bk.part.toLowerCase() + ')' : ''));
              // a material you can't get yet (carved only from a boss not beaten) makes a piece a poor next step
              n += lack + (bk || D.gettable(s, m) ? 0 : 50);
            }
          }
          if ((s.coins || 0) < (D.armor[k].coins || 0)) { miss.push((D.armor[k].coins - (s.coins || 0)) + ' coins'); n += 1; }
          if (n < bestN) { bestN = n; best = { id: k, miss: miss }; }
        });
        r.text = best ? name + ': ' + D.armor[best.id].name + ' needs ' + best.miss.join(', ') : name;
        r.need = best;
      }
      return r;
    }
    return { kind: 'move', ok: false, text: name };
  };
  // can this material be had now: carved from or paid out by a contract already cleared
  D.gettable = function (s, mat) {
    return D.contracts.some(function (c) {
      if (!s.cleared[c.id]) return false;
      return (D.carves[c.monster] || []).some(function (e) { return e[0] === mat; }) || (D.contractRewards[c.monster] || []).some(function (e) { return e[0] === mat; });
    }) || mat === 'iron_ore' || mat === 'monster_bone';
  };
  // the boss part whose break drops this material (kept even when the hunt fails), or null
  D.breakSource = function (mat) {
    var SP = HC.Species; if (!SP) return null;
    for (var k in SP) {
      var sp = SP[k]; if (!sp || !sp.parts || !sp.id) continue;
      for (var i = 0; i < sp.parts.length; i++) if (sp.parts[i].reward === mat) return { monster: sp.id, name: { grawl: 'Grawl', vharrok: 'Vharrok', dunemaw: 'Dunemaw', rimetusk: 'Rimetusk', hydra: 'Hydra' }[sp.id] || (sp.name || sp.id).split(' ').pop(), part: sp.parts[i].name, partId: sp.parts[i].id };
    }
    return null;
  };
  D.modThreat = { bramble: { tag: 'Thornbeds', counter: 'Thornguard' }, meteor: { tag: 'Meteor rain', counter: 'Shellguard / Emberplate' }, quicksand: { tag: 'Quicksand', counter: 'Duneshroud' },
    lowgrav: { tag: 'Low gravity', counter: 'Roll early: rolls float' }, rage: { tag: 'Double rage', counter: 'Hit and back off' }, fog: { tag: 'Thick fog', counter: 'Watch for the red' } };

  // Daily contract: one beaten boss + one twist, picked from the date, so everyone gets the same
  // hunt on the same day. The first clear each day pays double coins.
  D.DAILY_MODS = {
    lowgrav: { name: 'Low Gravity', col: '#a8c8ff', text: 'The ground hums and everything floats. Rolls carry you further but take longer, and hits send you flying.' },
    rage: { name: 'Double Rage', col: '#ff7050', text: 'Something has it riled. It angers twice as fast and stays angry longer.' },
    fog: { name: 'Thick Fog', col: '#c8d0dc', text: 'A fog you can barely see your blade through. Its attacks still glow red through the murk.' }
  };
  D.dailyKey = function (d) { d = d || new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
  D.daily = function (s, key) {
    key = key || D.dailyKey();
    var pool = [];
    D.contracts.forEach(function (c) { if (!c.tutorial && !c.tempered && s.cleared[c.id] && pool.indexOf(c) < 0) pool.push(c); });
    if (!pool.length) return null;
    var h = 0; for (var i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) | 0;
    var R = HC.rng(h ^ 0x5eed), base = pool[Math.floor(R() * pool.length)], mods = Object.keys(D.DAILY_MODS), mod = mods[Math.floor(R() * mods.length)];
    var md = D.DAILY_MODS[mod];
    return { id: 'daily', daily: true, key: key, monster: base.monster, stars: base.stars, mod: mod, title: 'Daily: ' + md.name, client: 'Today\'s board', text: md.text,
      hpMul: base.hpMul * 0.9, dmgMul: base.dmgMul, speedMul: base.speedMul || 1, reward: Math.round(base.reward * 0.6), req: 'c1', par: base.par };
  };
  // keeps D.contractById.daily in step with the date and the save; -> today's daily or null
  D.refreshDaily = function (s) {
    var key = D.dailyKey(), sig = key + '|' + Object.keys(s.cleared).filter(function (k) { return s.cleared[k]; }).join(',');
    if (D._dailySig !== sig) { D._dailySig = sig; var dc = D.daily(s, key); if (dc) D.contractById.daily = dc; else delete D.contractById.daily; }
    return D.contractById.daily || null;
  };

  // Carve / reward tables: [matId, weight]
  D.carves = {
    grawl:   [['grawl_hide', 50], ['thorn_quill', 18], ['grawl_tusk', 14], ['monster_bone', 15], ['grawl_heart', 3]],
    vharrok: [['cinder_scale', 50], ['ember_crest', 12], ['wing_membrane', 12], ['monster_bone', 14], ['cinder_tail', 8], ['flame_sac', 4]],
    dunemaw: [['dune_scale', 50], ['sand_fang', 12], ['sail_fin', 12], ['rattle_shell', 10], ['monster_bone', 10], ['storm_pearl', 6]],
    brambling: [['grawl_hide', 45], ['monster_bone', 35], ['iron_ore', 20]],
    rimetusk: [['rime_pelt', 50], ['rime_tusk', 12], ['frost_mane', 14], ['monster_bone', 16], ['glacier_heart', 5]],
    hydra: [['mire_scale', 50], ['hydra_fang', 14], ['venom_gland', 14], ['monster_bone', 14], ['regen_core', 5]],
    thundercrest: [['storm_plume', 50], ['storm_crest', 12], ['gale_pinion', 12], ['volt_fan', 10], ['monster_bone', 12], ['tempest_core', 5]]
  };
  D.contractRewards = {
    grawl: [['grawl_hide', 2], ['iron_ore', 2]],
    vharrok: [['cinder_scale', 2], ['iron_ore', 1]],
    dunemaw: [['dune_scale', 2], ['monster_bone', 1]],
    brambling: [['iron_ore', 2], ['monster_bone', 2]],
    rimetusk: [['rime_pelt', 2], ['monster_bone', 1], ['glacier_heart', 1]],
    hydra: [['mire_scale', 2], ['iron_ore', 1], ['regen_core', 1]],
    thundercrest: [['storm_plume', 2], ['monster_bone', 1], ['tempest_core', 1]]
  };

  // ------------------------------------------------------------------ save
  var KEY = 'hunters_contract_v2_save';
  D.newSave = function () {
    return {
      v: 2, coins: 150,
      mats: { iron_ore: 4, monster_bone: 3 },
      weapons: ['iron_blades', 'iron_hammer', 'iron_bow'],
      armor: ['leather_helm', 'leather_mail', 'leather_gloves', 'leather_legs'],
      equip: { weapon: 'iron_blades', helm: 'leather_helm', mail: 'leather_mail', gloves: 'leather_gloves', legs: 'leather_legs' },
      cleared: {}, best: {}, hunts: 0,
      partners: ['pyrepup'], partner: 'pyrepup',
      settings: { mute: false }
    };
  };
  D.load = function () {
    var s = null;
    try { var raw = HC.store.get(KEY); if (raw) s = JSON.parse(raw); } catch (e) { s = null; }
    try { if (!s && window.claude && window.claude.hot && window.claude.hot.data && window.claude.hot.data.save) s = window.claude.hot.data.save; } catch (e) {}
    var base = D.newSave();
    if (!s || typeof s !== 'object') return base;
    // merge defensively
    Object.keys(base).forEach(function (k) { if (s[k] === undefined) s[k] = base[k]; });
    if (!s.equip || !D.weapons[s.equip.weapon]) s.equip = base.equip;
    // v1 saves had 3 armour slots: start the new gloves slot on leather
    D.SLOTS.forEach(function (sl) { var a = D.armor[s.equip[sl]]; if (!a || a.slot !== sl) s.equip[sl] = base.equip[sl]; });
    s.v = 2;
    s.weapons = (s.weapons || []).filter(function (w) { return D.weapons[w]; });
    s.armor = (s.armor || []).filter(function (a) { return D.armor[a]; });
    base.weapons.forEach(function (w) { if (s.weapons.indexOf(w) < 0) s.weapons.push(w); });
    base.armor.forEach(function (a) { if (s.armor.indexOf(a) < 0) s.armor.push(a); });
    s.partners = (s.partners || []).filter(function (p) { return D.partners[p]; });
    if (s.partners.indexOf('pyrepup') < 0) s.partners.unshift('pyrepup');
    D.partnerIds.forEach(function (pid) { var u = D.partners[pid].unlock; if (u && s.cleared[u] && s.partners.indexOf(pid) < 0) s.partners.push(pid); });
    if (s.partners.indexOf(s.partner) < 0) s.partner = 'pyrepup';
    // the training hunt came later: anyone already past the first real contract skips it
    s.cleared = s.cleared || {};
    if (s.cleared.c1 || s.tutorialDone) s.cleared.c0 = true;
    return s;
  };
  D.save = function (s) {
    try { HC.store.set(KEY, JSON.stringify(s)); } catch (e) {}
  };
  D.reset = function () { HC.store.del(KEY); };

  D.hasCost = function (save, cost, coins) {
    if ((save.coins || 0) < (coins || 0)) return false;
    for (var k in cost) if ((save.mats[k] || 0) < cost[k]) return false;
    return true;
  };
  D.payCost = function (save, cost, coins) {
    save.coins -= coins || 0;
    for (var k in cost) save.mats[k] -= cost[k];
  };
  D.addMat = function (save, id, n) { save.mats[id] = (save.mats[id] || 0) + (n || 1); };

  D.contractUnlocked = function (save, c) {
    if (!c.req) return true;
    return (Array.isArray(c.req) ? c.req : [c.req]).every(function (r) { return !!save.cleared[r]; });
  };

  // Compute derived hunter stats from equipment
  D.stats = function (save, partnerId) {
    var w = D.weapons[save.equip.weapon];
    var pieces = D.SLOTS.map(function (s) { return D.armor[save.equip[s]]; });
    var def = 0, setCount = {};
    pieces.forEach(function (p) { if (!p) return; def += p.def; setCount[p.set] = (setCount[p.set] || 0) + 1; });
    var st = { weapon: w, type: w.type, atk: w.atk, aff: w.aff || 0, elem: w.elem || null, def: def, hp: 100, stam: 100, atkMul: 1, dmgTaken: 1, atkSpd: 1, evade: false, skills: [], setCount: setCount, has: {} };
    Object.keys(setCount).forEach(function (sid) {
      var set = D.sets[sid], n = setCount[sid];
      if (n >= 2 && set.two) st.skills.push(set.two);
      if (n >= 3 && set.three) st.skills.push(set.three);
    });
    st.skills.forEach(function (sk) {
      st.has[sk.id] = true;
      if (sk.id === 'hp15') st.hp += 15;
      if (sk.id === 'atk8') st.atkMul *= 1.08;
      if (sk.id === 'evade') st.evade = true;
      if (sk.id === 'stam20') st.stam += 20;
    });
    // partner passive
    var pid = partnerId !== undefined ? partnerId : save.partner;
    st.partner = pid && D.partners[pid] ? pid : null;
    if (st.partner === 'pyrepup') st.atkMul *= 1.15;
    if (st.partner === 'sparkwing') st.atkSpd = 1.1;
    if (st.partner === 'shellguard') st.hp = Math.round(st.hp * 1.2);
    st.stamRegen = st.partner === 'hearthmoth' ? 1.15 : 1;
    st.potionMul = st.partner === 'bubblefrog' ? 1.25 : 1;
    st.atkShown = Math.round(st.atk * st.atkMul);
    return st;
  };
})();
