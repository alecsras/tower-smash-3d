// ================= Bomb Lab: design a bomb, test it in a chamber, read the instruments =================
// Loop: workbench (casing, filler, shape, payload, delivery, charge) → test chamber → place/drop/throw → detonate in
// slow motion → damage report card + blast heatmap → tweak → test again.
// Reuses the physics, explosion visuals and weapon helpers; nothing here changes the normal game.

const escapeHtml = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);   // bomb names are typed by the player

// ---------- parts ----------
const LAB_PARTS = {
  casing: [
    { id: 'steel', em: '⚙️', label: 'Steel', tip: 'Heavy fragments that punch deep', frag: { n: 22, r: .11, mass: 4, speed: 44, pen: .5, passes: 1 }, col: 0x6d7a88, shrap: 75 },
    { id: 'ceramic', em: '🏺', label: 'Ceramic', tip: 'Many light, fast shards', frag: { n: 36, r: .08, mass: 1.2, speed: 54, pen: .18, passes: 1, shatter: true }, col: 0xe8dccb, shrap: 55 },
    { id: 'glass', em: '🔮', label: 'Glass', tip: 'A cloud of tiny glittering shards', frag: { n: 56, r: .05, mass: .25, speed: 50, pen: .1, passes: 1, shatter: true }, col: 0xa9dcf2, shrap: 30 },
    { id: 'notched', em: '🔩', label: 'Notched steel', tip: 'Breaks into many even fragments', frag: { n: 40, r: .09, mass: 2, speed: 48, pen: .4, passes: 1 }, col: 0x55616e, shrap: 85 },
    { id: 'tungsten', em: '⚫', label: 'Tungsten', tip: 'Dense fragments that go through two blocks', frag: { n: 30, r: .07, mass: 3, speed: 52, pen: .65, passes: 2 }, col: 0x3a3f47, shrap: 90 },
    { id: 'plastic', em: '🧴', label: 'Plastic', tip: 'No fragments: all of it goes into the blast (+15%)', frag: null, col: 0xd9c9a3, shrap: 0 },
    { id: 'nose', em: '🔻', label: 'Penetrator nose', tip: 'Punches through up to 4 blocks before it fires. Unlocks the Depth trigger', frag: { n: 8, r: .12, mass: 5, speed: 40, pen: .5, passes: 1 }, col: 0x2b2f36, shrap: 30 }
  ],
  filler: [
    { id: 'standard', em: '💥', label: 'Standard', tip: 'Balanced push and shatter', style: 'fire', reach: 1, push: 1, shatter: 1, fire: 25, col: 0xff8a3d },
    { id: 'incendiary', em: '🔥', label: 'Incendiary', tip: 'Less push, sets everything burning', style: 'fire', reach: .9, push: .75, shatter: .6, fire: 100, col: 0xff4a1a },
    { id: 'plasma', em: '🔵', label: 'Plasma', tip: 'Erases the core, weaker outer push', style: 'plasma', reach: .85, push: .8, shatter: .8, fire: 15, col: 0x4aa8ff },
    { id: 'cryo', em: '❄️', label: 'Cryo', tip: 'Freezes blocks to brittle ice, then cracks them', style: 'spark', reach: .85, push: .55, shatter: .5, fire: 0, col: 0xbff0ff },
    { id: 'gravity', em: '🪐', label: 'Gravity', tip: 'Sucks everything in, then lets go', style: 'plasma', reach: .8, push: .85, shatter: 1, fire: 0, col: 0x9a70ff },
    { id: 'cutter', em: '✂️', label: 'Cutter', tip: 'Breaks far more than it throws', style: 'spark', reach: 1, push: .6, shatter: 1.8, fire: 0, col: 0xffe27a },
    { id: 'heaver', em: '🏋️', label: 'Heaver', tip: 'Throws far more than it breaks', style: 'fire', reach: 1, push: 1.5, shatter: .5, fire: 10, col: 0xffb347 },
    { id: 'thermobaric', em: '🌫️', label: 'Thermobaric', tip: 'A fuel-air blast that gets round cover: at least half strength behind walls', style: 'fire', reach: 1.1, push: 1.2, shatter: .6, fire: 40, col: 0xff6a2a },
    { id: 'thermite', em: '🌋', label: 'Thermite', tip: 'No blast. Burns straight down through up to 4 blocks in 3 seconds', style: 'fire', reach: .3, push: 0, shatter: 0, fire: 100, col: 0xfff1b0 }
  ],
  shape: [
    { id: 'sphere', em: '⚪', label: 'Sphere', tip: 'Even blast in every direction', reach: 1, focus: 0 },
    { id: 'cone', em: '🔺', label: 'Shaped cone', tip: 'Focuses the blast forward, away from you', reach: 1.6, focus: 100 },
    { id: 'ring', em: '⭕', label: 'Ring', tip: 'A flat blast that cuts sideways at one height', reach: 1.3, focus: 55 },
    { id: 'line', em: '📏', label: 'Line', tip: 'Cuts left and right along the wall you face', reach: 1.4, focus: 70 },
    { id: 'plate', em: '🛡️', label: 'Plate', tip: 'Throws the whole blast forward as a wide front', reach: 1.3, focus: 80 }
  ],
  payload: [
    { id: 'none', em: '➖', label: 'None', tip: 'Just the blast' },
    { id: 'cluster', em: '🎆', label: 'Cluster', tip: 'Throws out 6 bomblets', extra: 35 },
    { id: 'nails', em: '📌', label: 'Nails', tip: '40 nails fly with the blast', shrap: 25 },
    { id: 'bouncers', em: '🏀', label: 'Bouncers', tip: '3 bouncing charges go off a moment later', extra: 25 },
    { id: 'mines', em: '🕸️', label: 'Mines', tip: 'Scatters 4 mines that wait for something to move past', extra: 20 },
    { id: 'gel', em: '🍯', label: 'Fire gel', tip: 'Splashes burning gel over everything close by', extra: 10 },
    { id: 'foam', em: '🧽', label: 'Hard foam', tip: 'Glues the blocks around it to each other', extra: 0 },
    { id: 'second', em: '⏱️', label: 'Second blast', tip: 'A delayed second charge in the same spot', extra: 30 }
  ],
  delivery: [
    { id: 'placed', em: '📍', label: 'Placed', tip: 'Tap to place it, then press Detonate' },
    { id: 'dropped', em: '⬇️', label: 'Dropped', tip: 'Falls from above where you tap' },
    { id: 'thrown', em: '🤾', label: 'Thrown', tip: 'Thrown from you in an arc' },
    { id: 'rocket', em: '🚀', label: 'Rocket', tip: 'Flies straight at 60 m/s, no arc' },
    { id: 'mortar', em: '☄️', label: 'Mortar', tip: 'A high arc that comes down steeply. For roofs' },
    { id: 'sticky', em: '🧲', label: 'Sticky', tip: 'Thrown, and stays where it lands' },
    { id: 'carpet', em: '🛩️', label: 'Carpet', tip: 'Three bombs in a line along your aim, sharing the charge' }
  ]
};
const LAB_KEYS = ['casing', 'filler', 'shape', 'payload', 'delivery'];
const labPart = (k, id) => LAB_PARTS[k].find(p => p.id === id) || LAB_PARTS[k][0];
// ---------- a design ----------
// A bomb is a body (casing, delivery) and one to three stages; each stage is a charge with its own trigger, filler,
// shape, weight and payload. Stages fire in order. (v1 designs had one charge and no stages: labNorm converts them.)
const LAB_STAGE = { trigger: 'impact', set: 0, filler: 'standard', shape: 'sphere', kg: 2, payload: 'none' };
const LAB_DEFAULT = { v: 2, id: '', name: 'Prototype 1', casing: 'steel', delivery: 'placed', arsenal: false, stages: [{ ...LAB_STAGE }] };
const LAB_MAX_KG = 8, LAB_MAX_STAGES = 3, LAB_MAX_SAVED = 24, LAB_MAX_ARSENAL = 12;
const LAB_TRIG = {
  impact: { em: '💢', label: 'On impact', tip: 'The moment it touches anything' },
  timer: { em: '⏱️', label: 'Timer', tip: 'A set time after launch, or after the stage before', unit: 's', min: .2, max: 5, step: .2, def: 1.5 },
  prox: { em: '📡', label: 'Proximity', tip: 'When a block comes within range', unit: 'm', min: 1.5, max: 4, step: .5, def: 2 },
  height: { em: '📏', label: 'Height', tip: 'On the way down, at a set height above the ground', unit: 'm', min: 2, max: 20, step: 1, def: 6 },
  depth: { em: '🕳️', label: 'Depth', tip: 'After punching through a set number of blocks. Needs a penetrator nose', unit: 'blocks', min: 1, max: 4, step: 1, def: 2 },
  remote: { em: '🔘', label: 'Remote', tip: 'When you press Detonate' }
};
const LAB_TRIGGERS = Object.keys(LAB_TRIG);
const labPower = kg => .5 + .35 * (typeof kg === 'number' ? kg : labKg(kg));   // 1 kg → .85, 5 kg → 2.25 (a nuke is 4)
const labKg = d => d.stages.reduce((n, s) => n + s.kg, 0);
const labId = () => 'b' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
const labHas = (k, id) => LAB_PARTS[k].some(p => p.id === id);
const labSecondStage = s => ({ ...LAB_STAGE, trigger: 'timer', set: .8, filler: s.filler, shape: 'sphere', kg: Math.max(.5, Math.round(s.kg * .7 * 2) / 2) });   // v1's "Second blast" payload
// any input (a v1 design, a half-filled one, junk from storage) → a valid design. Top-level v1 fields (filler, shape,
// payload, kg), when present, describe stage 1 and win over what is there: old saves and scripts keep working.
function labNorm(src) {
  const d0 = src && typeof src === 'object' ? src : {}, d = { ...LAB_DEFAULT, stages: null };
  d.id = typeof d0.id === 'string' ? d0.id : ''; d.arsenal = !!d0.arsenal;
  d.name = typeof d0.name === 'string' && d0.name.trim() ? d0.name.slice(0, 28) : LAB_DEFAULT.name;
  d.casing = labHas('casing', d0.casing) ? d0.casing : LAB_DEFAULT.casing; d.delivery = labHas('delivery', d0.delivery) ? d0.delivery : LAB_DEFAULT.delivery;
  const st = Array.isArray(d0.stages) && d0.stages.length ? d0.stages.slice(0, LAB_MAX_STAGES).map(s => ({ ...LAB_STAGE, ...(s && typeof s === 'object' ? s : {}) })) : [{ ...LAB_STAGE }];
  let second = false;
  for (const k of ['filler', 'shape', 'payload', 'kg']) if (d0[k] !== undefined) { if (k === 'payload' && d0[k] === 'second') { second = true; st[0].payload = 'none'; } else st[0][k] = d0[k]; }
  if (second) st.splice(1, st.length, labSecondStage(st[0]));
  let left = LAB_MAX_KG; d.stages = [];
  st.forEach((s, i) => {
    if (i && left < .5) return;   // the 8 kg budget is spent
    const o = { ...LAB_STAGE };
    o.filler = labHas('filler', s.filler) ? s.filler : LAB_STAGE.filler; o.shape = labHas('shape', s.shape) ? s.shape : LAB_STAGE.shape;
    o.payload = labHas('payload', s.payload) && s.payload !== 'second' ? s.payload : 'none';
    o.trigger = LAB_TRIGGERS.includes(s.trigger) ? s.trigger : 'impact'; if (i && o.trigger !== 'timer' && o.trigger !== 'remote') o.trigger = 'timer';
    if (o.trigger === 'depth' && d.casing !== 'nose') o.trigger = 'impact';
    const lim = LAB_TRIG[o.trigger];
    o.set = lim.unit ? +clamp(Math.round((Number.isFinite(+s.set) && +s.set ? +s.set : o.trigger === 'timer' && i ? .4 : lim.def) / lim.step) * lim.step, lim.min, lim.max).toFixed(2) : 0;
    o.kg = clamp(Math.round((Number.isFinite(+s.kg) ? +s.kg : 2) * 2) / 2, .5, Math.min(5, left)); left -= o.kg;
    d.stages.push(o);
  });
  return d;
}
// what stage i's trigger means for this bomb: a placed or sticky bomb has no impact to wait for, so it waits for the button
// in words, for the stage card and the report
function labTrigText(d, i) {
  const st = d.stages[i], t = labTrigger(d, i);
  return t === 'impact' ? 'on impact' : t === 'remote' ? 'when you press Detonate' : t === 'timer' ? `${st.set} s after ${i ? 'stage ' + i : 'launch'}` : t === 'prox' ? `within ${st.set} m of a block` : t === 'height' ? `at ${st.set} m on the way down` : `after ${st.set} block${st.set > 1 ? 's' : ''}`;
}
const labTrigger = (d, i) => { const t = d.stages[i].trigger; return i === 0 && t === 'impact' && (d.delivery === 'placed' || d.delivery === 'sticky') ? 'remote' : t; };
function labStats(d) {
  const c = labPart('casing', d.casing), pct = v => clamp(Math.round(v), 0, 100);
  let P = 0, R = 0, F = 0, Fi = 0, S = c.shrap || 0, top = 0;
  for (const st of d.stages) { const f = labPart('filler', st.filler), s = labPart('shape', st.shape), p = labPart('payload', st.payload), pw = labPower(st.kg); top = Math.max(top, pw);
    P += pw / 2.25 * 100 * f.push + (p.extra || 0) * .4; R = Math.max(R, pw / 2.25 * 70 * f.reach * s.reach); F = Math.max(F, s.focus); Fi = Math.max(Fi, f.fire * (.4 + pw / 2.25 * .6)); S += p.shrap || 0; }
  return { Power: pct(P), Reach: pct(R), Focus: F, Fire: pct(Fi), Shrapnel: pct(S * (.5 + top / 4.5)) };
}

// ---------- test chambers (fixed proving grounds; each one stands still until hit) ----------
const LAB_CHAMBERS = [
  { id: 'bunker', em: '🧱', name: 'Concrete bunker', desc: 'Thick concrete walls under a beam roof', cam: [24, 2, .45], build() {
    for (let L = 0; L < 3; L++) for (let i = -3; i <= 3; i++) for (let k = -3; k <= 3; k++) { if (Math.abs(i) !== 3 && Math.abs(k) !== 3) continue; put(CUBE('concrete'), i * G, L * LAY, k * G); }
    for (let k = -3; k <= 3; k++) put(Bx('concrete', 7 * G, 1, 1), 0, 3 * LAY, k * G);
  } },
  { id: 'vault', em: '🏦', name: 'Bank vault', desc: 'Steel box with gold bars inside', cam: [20, 2, .45], build() {
    for (let L = 0; L < 3; L++) for (let i = -2; i <= 2; i++) for (let k = -2; k <= 2; k++) { if (Math.abs(i) !== 2 && Math.abs(k) !== 2) continue; put(CUBE('steel'), i * G, L * LAY, k * G); }
    for (let k = -2; k <= 2; k++) put(Bx('steel', 5 * G, 1, 1), 0, 3 * LAY, k * G);
    for (let i = -1; i <= 1; i++) for (let k = -1; k <= 1; k++) for (let L = 0; L < 2; L++) put(Bx('gold', .9, .45, .9), i * G, L * .45, k * G);
  } },
  { id: 'greenhouse', em: '🪴', name: 'Greenhouse', desc: 'Glass walls on a wooden frame', cam: [24, 1.5, .4], build() {
    for (let L = 0; L < 3; L++) for (let i = -4; i <= 4; i++) for (let k = -2; k <= 2; k++) {
      const edgeI = Math.abs(i) === 4, edgeK = Math.abs(k) === 2; if (!edgeI && !edgeK) continue;
      put(CUBE(edgeI && edgeK ? 'wood' : 'glass'), i * G, L * LAY, k * G); }
    for (let i = -4; i <= 4; i++) put(Bx('wood', 1, .5, 5 * G), i * G, 3 * LAY, 0);
  } },
  { id: 'house', em: '🏠', name: 'Test house', desc: 'Three floors of brick with wooden floors and windows', cam: [30, 4, .4], build() {
    let y = 0;
    for (let floor = 0; floor < 3; floor++) {
      for (let L = 0; L < 3; L++) { for (let i = -3; i <= 3; i++) for (let k = -3; k <= 3; k++) { if (Math.abs(i) !== 3 && Math.abs(k) !== 3) continue;
        const win = L === 1 && (Math.abs(i) === 1 || Math.abs(k) === 1) && !(Math.abs(i) === 3 && Math.abs(k) === 3); put(CUBE(win ? 'glass' : 'brick'), i * G, y, k * G); } y += LAY; }
      for (let k = -3; k <= 3; k++) put(Bx('wood', 7 * G, 1, 1), 0, y, k * G); y += LAY;
    }
  } },
  { id: 'bridge', em: '🌉', name: 'Bridge', desc: 'A wooden deck across two stone piers', cam: [26, 2, .35], build() {
    for (const sx of [-4, 4]) for (let L = 0; L < 4; L++) for (let a = -1; a <= 1; a++) for (let k = -1; k <= 1; k++) put(CUBE('stone'), (sx + a) * G, L * LAY, k * G);
    for (let k = -1; k <= 1; k++) put(Bx('wood', 11 * G, .5, 1), 0, 4 * LAY, k * G);
    for (const sx of [-4, 4]) for (const k of [-1, 1]) put(Bx('wood', .3, 1.6, .3), sx * G, 4 * LAY + .5, k * G);
  } },
  { id: 'dummies', em: '🧍', name: 'Dummy field', desc: 'Twelve crash-test dummies in rows', cam: [24, 1.2, .35], build() {
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) { const x = (c - 1.5) * 2.4, z = (r - 1) * 2.4;
      put(Bx('wood', .6, 1, .4), x, 0, z); put(Bx('sand', .8, .8, .5), x, 1, z); put(Bx('rubber', .45, .45, .45), x, 1.8, z); }
  } }
];

// ---------- state ----------
let lab = null;   // { d (design), ch (chamber index), phase: 'aim'|'armed'|'live'|'report', charge (mesh), pos, dir, snap, ... }
function labLoad() { try { return JSON.parse(localStorage.getItem('ts_lab') || 'null') || {}; } catch (e) { return {}; } }
function labSave(s) { try { localStorage.setItem('ts_lab', JSON.stringify(s)); } catch (e) { /* storage full: designs are a convenience */ } }
let LABS = labLoad(); if (!LABS || typeof LABS !== 'object') LABS = {};
LABS.cur = labNorm(LABS.cur); LABS.best = LABS.best && typeof LABS.best === 'object' ? LABS.best : {};
LABS.saved = (Array.isArray(LABS.saved) ? LABS.saved : []).slice(0, LAB_MAX_SAVED).map(x => { const d = labNorm(x); if (!d.id) d.id = labId(); return d; });   // (v1 saves had no id)
LABS.v = 2;
if (LABS.blast !== 2) { if (Object.keys(LABS.best).length) LABS.prevBest = LABS.best; LABS.best = {}; LABS.blast = 2; }   // the realistic blast (0.21): old chamber scores are not comparable

// ---------- a small 3D model of the designed bomb ----------
function labBombMesh(d) {
  const st = d.stages[0], c = labPart('casing', d.casing), f = labPart('filler', st.filler), s = 0.18 + Math.min(5, labKg(d)) * .06, g = new THREE.Group();
  const shell = stdMat(c.col, { metalness: c.id === 'steel' ? .7 : .1, roughness: c.id === 'glass' ? .05 : .45, transparent: c.id === 'glass', opacity: c.id === 'glass' ? .55 : 1 });
  let body;
  if (st.shape === 'cone') { body = new THREE.Mesh(new THREE.ConeGeometry(s, s * 2.2, 18), shell); body.rotation.x = -Math.PI / 2; }
  else if (st.shape === 'ring') { body = new THREE.Mesh(new THREE.TorusGeometry(s, s * .38, 10, 24), shell); body.rotation.x = Math.PI / 2; }
  else body = new THREE.Mesh(new THREE.SphereGeometry(s, 18, 14), shell);
  body.castShadow = true; g.add(body);
  const core = new THREE.Mesh(new THREE.SphereGeometry(s * .45, 12, 10), glowMat(f.col, .9)); g.add(core);
  const led = new THREE.Mesh(new THREE.SphereGeometry(.04, 8, 6), glowMat(0xff2020)); led.position.y = s + .05; g.add(led); g.userData.led = led;
  return g;
}

// (Detonation lives in the bomb runtime, 1482-bombcore.js: the lab and the weapon tray both fire through it.)

// ---------- instruments ----------
function labSnapshot() {   // where every block starts, so the report can measure what moved
  lab.snap = new Map(); lab.mass0 = 0;
  for (const o of objs) if (o.type === 'block' && !o.gone) { const p = o.body.position; lab.snap.set(o, { x: p.x, y: p.y, z: p.z, m: o.body.mass, mat: o.mat }); lab.mass0 += o.body.mass; }
}
// records until 5 s after the last stage has fired (a remote stage nobody presses goes off by itself, see the runtime)
function labTrack() {
  timed(40, () => { if (!lab || lab.phase !== 'live') return false; lab.peakFire = Math.max(lab.peakFire, burning.size); if (!BOMBS.some(b => !b.mine) && simTime - lab.lastT > 5) return false; },   // (mines left waiting don't hold the report up)
    { every: .1, tick() { for (const o of objs) if (!o.gone && (o.type === 'block')) { const v = o.body.velocity, s = Math.hypot(v.x, v.y, v.z); if (s > lab.peakV) lab.peakV = s; } },
      end() { if (lab && lab.phase === 'live') labReport(); } });
}
// the runtime tells the lab what each wave met: where the block was, the strength and pressure that reached it and how
// much cover it had (for the pressure and cover views), and how enclosed the charge was
function labOnHit(q, en, S, T, P) { if (lab && lab.hits && q.type === 'block' && lab.hits.length < 12000) lab.hits.push(en.x, en.y, en.z, P, T, S); }
function labOnWave(w) { if (lab && (!lab.enc || w.C > lab.enc.C)) lab.enc = { C: w.C, e: w.e, ground: w.ground, R: w.R0, x: w.c.x, y: w.c.y, z: w.c.z }; }
// the runtime tells the lab when each stage fires
function labOnStage(i, pos) {
  if (!lab) return;
  labPreClear();
  if (lab.phase !== 'live') { lab.phase = 'live'; lab.t0 = simTime; lab.center = pos.clone(); lab.peakV = 0; lab.peakFire = 0; lab.log = []; lab.hits = []; lab.enc = null; bulletUntil = simTime + 1.1; labTrack(); }   // slow motion through the blast: the "high-speed camera"
  if (lab.log.length) lab.log[lab.log.length - 1].dmg = labDamageNow();   // what the stages so far had done when this one fired
  lab.lastT = simTime; lab.log.push({ i, t: +(simTime - lab.t0).toFixed(2), x: pos.x, y: pos.y, z: pos.z });
  labUi();
}
function labDamageNow() { let hit = 0; for (const [o, s] of lab.snap) { if (o.gone) hit += s.m; else { const p = o.body.position; if (Math.hypot(p.x - s.x, p.y - s.y, p.z - s.z) > .5) hit += s.m; } } return Math.round(hit / Math.max(1, lab.mass0) * 100); }
function labMeasure() {
  const c = lab.center, gold = [];
  let goneN = 0, movedN = 0, massHit = 0, reach = 0;
  const heat = [];
  for (const [o, s] of lab.snap) {
    let disp;
    if (o.gone) { goneN++; disp = 99; }
    else { const p = o.body.position; disp = Math.hypot(p.x - s.x, p.y - s.y, p.z - s.z); }
    if (s.mat === 'gold') gold.push(disp);
    if (disp > .5) { if (!o.gone) movedN++; massHit += s.m; reach = Math.max(reach, Math.hypot(s.x - c.x, s.z - c.z)); }
    heat.push([s.x, s.z, Math.min(1, disp / 3)]);
  }
  let throwD = 0; for (const o of objs) if (!o.gone && o.type === 'block' && o.body.position.y > -.5) { const p = o.body.position; throwD = Math.max(throwD, Math.hypot(p.x - c.x, p.z - c.z)); }
  const total = lab.snap.size, damage = Math.round(massHit / Math.max(1, lab.mass0) * 100);
  let shielded = 0; const hs = lab.hits || []; for (let i = 0; i < hs.length; i += 6) if (hs[i + 4] < .5) shielded++;
  if (lab.log && lab.log.length) lab.log[lab.log.length - 1].dmg = damage;
  return { shielded, enclosure: lab.enc ? +lab.enc.C.toFixed(2) : 1, stages: (lab.log || []).slice(), total, goneN, movedN, intact: total - goneN - movedN, damage, reach: +reach.toFixed(1), throwD: +throwD.toFixed(1), speed: Math.round(lab.peakV * 3.6), fire: lab.peakFire,
    eff: Math.round(damage / labKg(lab.d)), goldSafe: gold.length ? gold.filter(x => x < .5).length + ' / ' + gold.length : null, heat };
}
function labGrade(m) { return m.damage >= 90 ? 'S' : m.damage >= 70 ? 'A' : m.damage >= 45 ? 'B' : m.damage >= 20 ? 'C' : 'D'; }
// blast heatmap: where the original blocks were, coloured by how far each one got moved (blue → yellow → red)
let labHeat = null;
function labHeatmap(m) {
  labHeatClear();
  const S = 28, N = 64, cell = S / N, grid = new Float32Array(N * N), cx = lab.center.x, cz = lab.center.z;
  for (const [x, z, v] of m.heat) { const gi = (x - cx + S / 2) / cell, gj = (z - cz + S / 2) / cell;
    for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) { const i = Math.floor(gi) + a, j = Math.floor(gj) + b; if (i < 0 || j < 0 || i >= N || j >= N) continue;
      const d2 = ((i + .5 - gi) ** 2 + (j + .5 - gj) ** 2) * cell * cell, w = Math.exp(-d2 / .9); grid[j * N + i] = Math.max(grid[j * N + i], v * w); } }
  const cv = document.createElement('canvas'); cv.width = cv.height = N; const ctx = cv.getContext('2d'), img = ctx.createImageData(N, N);
  const ramp = v => v < .5 ? [40 + 400 * v, 120 + 260 * v, 255 - 300 * v] : [255, 250 - 380 * (v - .5), 40 - 80 * (v - .5)];
  for (let n = 0; n < N * N; n++) { const v = grid[n]; if (v < .02) continue; const [r, g, b] = ramp(v); img.data.set([r, g, b, Math.min(230, 60 + v * 200)], n * 4); }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.LinearFilter;
  labHeat = new THREE.Mesh(new THREE.PlaneGeometry(S, S), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false, opacity: .85 }));   // an X-ray overlay: readable through the rubble
  labHeat.rotation.x = -Math.PI / 2; labHeat.position.set(cx, .09, cz); labHeat.renderOrder = 10; scene.add(labHeat);   // just above the sand pad, under the rubble
}
function labHeatClear() { if (labHeat) { labHeat.material.map.dispose(); labHeat.material.dispose(); dropMesh(labHeat); labHeat = null; } labViewClear(); }
// Pressure and cover views: one dot where each block stood when the wave reached it. Pressure: blue (barely felt) to
// yellow to red (enough to break concrete). Cover: only the blocks something stood in front of, dark blue (almost
// fully shielded) to pale (half the wave got through). Rings on the ground mark 75%, 50% and 25% of the blast's strength.
let labPts = null;
function labViewClear() { if (labPts) { labPts.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); scene.remove(labPts); labPts = null; } }
function labView(kind) {
  labViewClear(); if (!lab) return; lab.view = kind || null; if (labHeat) labHeat.visible = kind === 'heat';
  if (kind !== 'pressure' && kind !== 'cover') return;
  const h = lab.hits || [], pos = [], col = [], ramp = v => v < .5 ? [.16 + 1.6 * v, .47 + v, 1 - 1.2 * v] : [1, .98 - 1.5 * (v - .5), .16 - .3 * (v - .5)];
  for (let i = 0; i < h.length; i += 6) { const P = h[i + 3], T = h[i + 4];
    if (kind === 'pressure') { if (P < .02) continue; pos.push(h[i], h[i + 1], h[i + 2]); col.push(...ramp(Math.min(1, P / .9))); }
    else { if (T > .6) continue; pos.push(h[i], h[i + 1], h[i + 2]); const k = Math.min(1, T / .6); col.push(.1 + .6 * k, .25 + .6 * k, .75 + .25 * k); } }
  labPts = new THREE.Group();
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: .55, vertexColors: true, transparent: true, opacity: .9, depthTest: false, depthWrite: false, sizeAttenuation: true })); pts.renderOrder = 11; labPts.add(pts);
  if (kind === 'pressure' && lab.enc) for (const s of [.75, .5, .25]) { const r = lab.enc.R * (1 - Math.pow(s, 1 / 1.4));
    const ring = new THREE.Mesh(new THREE.RingGeometry(Math.max(.05, r - .05), r + .05, 64), new THREE.MeshBasicMaterial({ color: s > .6 ? 0xff3b30 : s > .4 ? 0xffb020 : 0x4aa8ff, transparent: true, opacity: .8, depthTest: false, depthWrite: false, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(lab.enc.x, .1, lab.enc.z); ring.renderOrder = 10; labPts.add(ring); }
  labPts.userData.n = pos.length / 3; scene.add(labPts);
}
function labReport() {
  lab.phase = 'report'; const m = labMeasure(), g = labGrade(m), ch = labTarget(), key = ch.id, prev = LABS.best[key];
  const modded = labModded(), record = !modded && (!prev || m.damage > prev.damage);
  if (record) { LABS.best[key] = { damage: m.damage, bomb: lab.d.name, kg: labKg(lab.d) }; labSave(LABS); }
  lab.last = m; labHeatmap(m); labHeat.visible = false; labView(lab.showHeat ? 'heat' : null);
  const R = $('labRep'); R.innerHTML = '';
  R.insertAdjacentHTML('beforeend', `<div class="lrhead"><div class="lrgrade g${g}">${g}</div><div><b>${ch.em} ${ch.name}</b><small>${escapeHtml(lab.d.name)} · ${labKg(lab.d)} kg${modded ? ' · <span class="lrmod">Modified rules</span>' : record ? ' · <span class="lrnew">New record!</span>' : prev ? ` · best ${prev.damage}%` : ''}</small></div></div>`);
  const rows = [['Damage', m.damage + '%', m.damage], ['Destroyed', m.goneN + ' blocks'], ['Knocked loose', m.movedN + ' blocks'], ['Still standing', m.intact + ' blocks'],
    ['Blast reach', m.reach + ' m'], ['Furthest debris', m.throwD + ' m'], ['Top debris speed', m.speed + ' km/h'], ['Fires', String(m.fire)], ['Efficiency', m.eff + '% per kg']];
  if (m.goldSafe) rows.push(['Gold bars unmoved', m.goldSafe]);
  if (lab.enc) rows.push(['Enclosure', '×' + lab.enc.C.toFixed(1) + (lab.enc.ground ? ' (on the ground)' : '')]);
  rows.push(['Shielded by cover', m.shielded + ' blocks']);
  const L = document.createElement('div'); L.className = 'lrrows';
  for (const [k, v, bar] of rows) L.insertAdjacentHTML('beforeend', `<div class="lrrow"><span>${k}</span><b>${v}</b>${bar != null ? `<i style="--w:${bar}%"></i>` : ''}</div>`);
  R.appendChild(L);
  if (m.stages.length > 1) { const T = document.createElement('div'); T.className = 'lrstages'; T.setAttribute('aria-label', 'Stage timeline');   // when each stage fired, and the damage done by then
    for (const g2 of m.stages) T.insertAdjacentHTML('beforeend', `<div><b>Stage ${g2.i + 1}</b><small>${g2.t.toFixed(1)} s</small><i style="--w:${g2.dmg}%"></i><span>${g2.dmg}%</span></div>`); R.appendChild(T); }
  // A/B: a result kept as "A" is set beside every later result on the same target
  const A = lab.A && lab.A.tid === key ? lab.A : null;
  if (A) { const C = document.createElement('div'); C.className = 'lrcmp'; C.setAttribute('aria-label', 'Compared with A');
    const d = (now, was, unit = '') => { const x = Math.round((now - was) * 10) / 10; return `<span>${was}${unit}</span><b>${now}${unit}</b><i class="${x > 0 ? 'up' : x < 0 ? 'dn' : ''}">${x > 0 ? '+' : ''}${x}</i>`; };
    C.innerHTML = `<div class="lrcmph"><span>A: ${escapeHtml(A.name)} · ${A.kg} kg</span><b>This test</b><i>Change</i></div>`
      + [['Damage', d(m.damage, A.m.damage, '%')], ['Destroyed', d(m.goneN, A.m.goneN)], ['Knocked loose', d(m.movedN, A.m.movedN)], ['Blast reach', d(m.reach, A.m.reach, ' m')], ['Efficiency', d(m.eff, A.m.eff, '%')]].map(([k, v]) => `<div><em>${k}</em>${v}</div>`).join('');
    R.appendChild(C); }
  const B = document.createElement('div'); B.className = 'lrbtns'; R.appendChild(B);
  B.appendChild(mkBtn('RotateCcw', 'Test again', () => labReset(), { cls: 'btn primary' }));
  { const keep = mkBtn('Scale', A ? 'Replace A' : 'Keep as A', () => { lab.A = { tid: key, name: lab.d.name, kg: labKg(lab.d), m }; toast('Kept as A. Change the bomb and test again to compare'); keep.querySelector('span').textContent = 'Replace A'; }, { cls: 'btn secondary' }); keep.id = 'labKeepA'; B.appendChild(keep); }
  B.appendChild(mkBtn('Wrench', 'Tweak bomb', () => { labClosePanels(); openWorkbench(); }, { cls: 'btn secondary' }));
  // three ways to look at what happened; one at a time
  const views = [['heat', 'Flame', 'Heatmap'], ['pressure', 'Gauge', 'Pressure'], ['cover', 'Shield', 'Cover']], vb = {};
  for (const [k, ic, label] of views) { vb[k] = mkBtn(ic, label, () => { const on = lab.view === k; labView(on ? null : k); lab.showHeat = lab.view === 'heat';
      for (const [k2] of views) { vb[k2].classList.toggle('on', lab.view === k2); vb[k2].setAttribute('aria-pressed', lab.view === k2); } labUi(); }, { cls: 'btn secondary' + (lab.view === k ? ' on' : '') });
    vb[k].dataset.view = k; vb[k].setAttribute('aria-pressed', lab.view === k); B.appendChild(vb[k]); }
  R.classList.add('open'); snd.ding(); logAct(`lab report ${key} ${m.damage}%`); track('lab_report');
  labUi();
}

// ---------- the lab scene ----------
// what the bomb is tested on: a chamber, one of the game's builds, or one of your saved builds
function labTarget() {
  const t = lab.target, view = c => { const [r, y, el] = c; cam.tR = r; cam.target.set(0, y, 0); cam.tEl = el; };
  if (t && t.kind === 'preset') { const p = PRESETS.find(x => x.id === t.id); if (p) return { id: 'preset:' + p.id, em: p.emoji, name: p.name, load() { setArena(p.arena || 10); p.build(); view(p.cam); } }; }
  if (t && t.kind === 'slot') { const sl = readSlot(t.id); if (sl) return { id: 'slot:' + t.id, em: '💾', name: sl.name, load() { setArena(14); placePieces(snapPieces(sl.data), { replace: true }); fitView(); } }; }
  const ch = LAB_CHAMBERS[lab.ch]; return { id: ch.id, em: ch.em, name: ch.name, load() { setArena(14); ch.build(); view(ch.cam); } };
}
function labSetTarget(kind, id) { if (!lab || lab.phase === 'live') return; lab.target = kind ? { kind, id } : null; labReset(); }
// the list of builds to test on (shown in the report panel's place)
function labPickTarget() {
  if (!lab || lab.phase === 'live') return;
  const R = $('labRep'); R.innerHTML = '<div class="lrhead"><div><b>Test on a build</b><small>Any build in the game, or one you saved. Records are kept for each.</small></div></div>';
  const L = document.createElement('div'); L.className = 'lrpick'; R.appendChild(L);
  const add = (em, name, sub, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'gditem'; b.innerHTML = `<span>${em}</span><div><b>${escapeHtml(name)}</b><small>${sub}</small></div>`; b.onclick = fn; L.appendChild(b); };
  for (let i = 1; i <= 3; i++) { const sl = readSlot(i); if (sl) add('💾', sl.name, `Your build · ${sl.n.toLocaleString()} blocks`, () => labSetTarget('slot', i)); }
  for (const p of PRESETS) { const best = LABS.best['preset:' + p.id]; add(p.emoji, p.name, `${countOf(p).toLocaleString()} blocks${best ? ' · best ' + best.damage + '%' : ''}`, () => labSetTarget('preset', p.id)); }
  const B = document.createElement('div'); B.className = 'lrbtns'; R.appendChild(B); B.appendChild(mkBtn('X', 'Close', () => labClosePanels(), { cls: 'btn secondary' }));
  R.classList.add('open');
}
// a placed charge shows how far its first blast reaches before you fire it
function labPreClear() { if (lab && lab.pre) { lab.pre.geometry.dispose(); lab.pre.material.dispose(); scene.remove(lab.pre); lab.pre = null; } }
function labPreShow() {
  labPreClear(); const b = lab.bomb; if (!b || !b.pos || lab.d.delivery !== 'placed') return;
  const st = lab.d.stages[0], f = labPart('filler', st.filler), R = waveReach(st.kg, f);
  lab.pre = new THREE.Mesh(new THREE.SphereGeometry(R, 28, 14), new THREE.MeshBasicMaterial({ color: f.col, wireframe: true, transparent: true, opacity: .13, depthWrite: false }));
  lab.pre.position.copy(b.pos); lab.pre.userData.R = R; scene.add(lab.pre);
}
function startLab(chIdx = lab ? lab.ch : 0) {
  if (foot) footEnd();
  if (chal) exitChallenge(); if (eng) endEng();
  goGame(); closeAllSheets(); paused = false; sceneIsFree = false; clearFields();
  LABS.cur = labNorm(LABS.cur);
  lab = { d: labNorm(LABS.cur), ch: chIdx, phase: 'aim', showHeat: lab ? lab.showHeat : false, A: lab ? lab.A : null, target: lab ? lab.target : null };
  document.body.classList.add('lab'); labMountBar();
  labLoadChamber();
  logAct('lab start ' + labTarget().id); track('lab_start');
}
function labLoadChamber() {
  labClosePanels(); labHeatClear(); bombsClear(); labPreClear(); lab.bomb = null;
  for (const o of objs.filter(q => q.type === 'proj' && !q.gone)) removeObj(o);
  setMode('build'); clearAll(); labTarget().load(); dirty = true; snapshot = null;
  setMode('throw'); lab.phase = 'aim';
  later(.15, () => { if (lab) labSnapshot(); });
  labUi(); updateHud();
}
function labReset() { if (!lab) return; LABS.cur = labNorm(LABS.cur); lab.d = labNorm(LABS.cur); labLoadChamber(); }
function endLab() {
  if (!lab) return; labHeatClear(); bombsClear(); labPreClear();
  lab = null; document.body.classList.remove('lab'); labClosePanels(); const b = $('labBar'); if (b) b.remove(); const t = $('labTop'); if (t) t.remove();
}
// a tap in the lab: place the charge, drop it, or throw it
function labTap(vel, target) {
  if (!lab || lab.phase === 'live') return true;
  if (lab.phase === 'report') { toast('Tap Test again to rebuild the chamber'); return true; }
  const d = lab.d, still = d.delivery === 'placed' || d.delivery === 'sticky';
  if (BOMBS.length) { if (d.delivery !== 'placed') return true; bombsClear(); labPreClear(); }   // a placed charge can be moved; anything else is already on its way
  const o0 = launchOrigin(), flat = flatDir(V(target.x - camera.position.x, 0, target.z - camera.position.z));
  lab.bomb = bombLaunch(d, { vel: vel || V(0, 0, 0), target, o0, dir: vel && vel.lengthSq() > 1e-4 ? vel.clone().normalize() : flat, flat, pw: 1 }, { onStage: labOnStage, onHit: labOnHit, onWave: labOnWave });
  lab.phase = 'armed'; if (still) snd.tink(1); else snd.whoosh(); labPreShow();
  labUi(); return true;
}
function labDetonateNow() {
  if (!lab || lab.phase === 'report' || !bombsWaiting()) return;
  snd.ding(); bombDetonateNext();
}

// ---------- UI: bar over the scene, report card, workbench ----------
function labMountBar() {
  if (!$('labTop')) { const t = document.createElement('div'); t.id = 'labTop'; document.body.appendChild(t); }
  if (!$('labBar')) { const b = document.createElement('div'); b.id = 'labBar'; document.body.appendChild(b); }
  if (!$('labRep')) { const r = document.createElement('div'); r.id = 'labRep'; document.body.appendChild(r); }
}
function labClosePanels() { const r = $('labRep'); if (r) r.classList.remove('open'); }
function labUi() {
  if (!lab) return; labMountBar();
  const d = lab.d, ch = labTarget(), T = $('labTop');
  const msg = lab.phase === 'aim' ? (d.delivery === 'placed' ? 'Tap the chamber to place your charge' : d.delivery === 'dropped' || d.delivery === 'carpet' ? 'Tap where to drop it' : `Aim and ${d.delivery === 'rocket' ? 'fire' : 'throw'} — stage 1 fires ${labTrigText(d, 0)}`)
    : lab.phase === 'armed' ? (bombsWaiting() ? `Charge placed${lab.bomb && lab.bomb.pos ? ' · reach ' + waveReach(d.stages[0].kg, labPart('filler', d.stages[0].filler)).toFixed(1) + ' m · enclosure ×' + waveEnclosure(lab.bomb.pos).C.toFixed(1) : ''} — press Detonate (tap elsewhere to move it)` : 'Incoming…') : lab.phase === 'live' ? (bombsWaiting() ? 'Recording… press Detonate for the next stage' : 'Recording…') : lab.view === 'heat' ? 'Heatmap: blue barely moved → red destroyed' : lab.view === 'pressure' ? 'Pressure: blue faint → red breaks concrete · rings at 75, 50, 25%' : lab.view === 'cover' ? 'Cover: the darker the blue, the more a block was shielded' : 'Results';
  T.innerHTML = `<b>🧪 ${escapeHtml(d.name)}</b><small>${ch.em} ${ch.name} · ${msg}</small>`;
  const B = $('labBar'); B.innerHTML = '';
  const chips = document.createElement('div'); chips.className = 'labch';
  LAB_CHAMBERS.forEach((c, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'chip' + (i === lab.ch && !lab.target ? ' on' : ''); b.textContent = `${c.em} ${c.name}`;
    b.onclick = () => { if (lab.phase === 'live') return; lab.ch = i; lab.target = null; labReset(); }; chips.appendChild(b); });
  { const b = document.createElement('button'); b.type = 'button'; b.id = 'labBuilds'; b.className = 'chip' + (lab.target ? ' on' : ''); b.textContent = lab.target ? `${ch.em} ${ch.name}` : '🏗️ Any build…'; b.onclick = labPickTarget; chips.appendChild(b); }
  B.appendChild(chips);
  const row = document.createElement('div'); row.className = 'labrow'; B.appendChild(row);
  row.appendChild(mkBtn('X', '', () => goHome(), { cls: 'btn secondary sm ic', aria: 'Exit Bomb Lab', title: 'Exit' }));
  row.appendChild(mkBtn('Wrench', '', openWorkbench, { cls: 'btn secondary sm ic', aria: 'Workbench', title: 'Workbench' }));
  row.appendChild(mkBtn('RotateCcw', '', labReset, { cls: 'btn secondary sm ic', aria: 'Reset chamber', title: 'Reset chamber' }));
  const det = mkBtn('Bomb', 'Detonate', labDetonateNow, { cls: 'btn primary det' }); det.id = 'labDet';
  det.disabled = !bombsWaiting() || lab.phase === 'report'; row.appendChild(det);
  if (det.disabled && lab.phase === 'aim' && d.delivery !== 'placed') det.querySelector('span').textContent = d.delivery === 'dropped' || d.delivery === 'carpet' ? 'Tap to drop' : 'Hold to throw';
}

// ---- workbench (full-screen editor) ----
function openWorkbench() {
  let W = $('labWB');
  if (!W) { W = document.createElement('div'); W.id = 'labWB'; W.setAttribute('role', 'dialog'); W.setAttribute('aria-label', 'Bomb workbench'); document.body.appendChild(W); }
  renderWorkbench(); W.classList.add('open'); document.body.classList.add('wbopen'); logAct('lab workbench');
}
function closeWorkbench() { const W = $('labWB'); if (W) W.classList.remove('open'); document.body.classList.remove('wbopen'); }
// a change on the workbench: keep it, and if this design is a saved one keep the saved copy (and its weapon) in step
function labTouch() {
  const d = LABS.cur = labNorm(LABS.cur), i = d.id ? LABS.saved.findIndex(x => x.id === d.id) : -1;
  if (i >= 0) { LABS.saved[i] = labNorm(d); labSyncArsenal(); }
  labSave(LABS);
}
function labStore(d) {   // save (or update) a design in the list
  if (!d.id) d.id = labId();
  LABS.saved = [labNorm(d), ...LABS.saved.filter(x => x.id !== d.id)].slice(0, LAB_MAX_SAVED); labSave(LABS); labSyncArsenal();
}
function labSetArsenal(d, on) {
  if (on && LABS.saved.filter(x => x.arsenal && x.id !== d.id).length >= LAB_MAX_ARSENAL) { toast(`Your arsenal holds ${LAB_MAX_ARSENAL} bombs — take one out first`); return false; }
  d.arsenal = !!on; if (LABS.cur.id === d.id) LABS.cur.arsenal = d.arsenal; labStore(d); return true;
}
const labSummary = d => `${d.stages.map(s => labPart('filler', s.filler).em + labPart('shape', s.shape).em).join(' › ')} ${labPart('casing', d.casing).em} · ${labKg(d)} kg`;
let wbOpen = null;   // the chip whose choices are showing: { k, i } (i = -1 for the body)
function renderWorkbench() {
  const W = $('labWB'), d = LABS.cur = labNorm(LABS.cur), keep = W.querySelector('.wbbody') ? W.querySelector('.wbbody').scrollTop : 0; W.innerHTML = '';
  const again = () => { labTouch(); renderWorkbench(); }, total = labKg(d);
  W.insertAdjacentHTML('beforeend', `<div class="gdhead"><button class="gdicon" id="wbX" aria-label="Close">${ico('X')}</button><b>Bomb workbench</b></div>`);
  const body = document.createElement('div'); body.className = 'wbbody'; W.appendChild(body);
  // preview + stats
  const top = document.createElement('div'); top.className = 'wbtop'; body.appendChild(top);
  top.insertAdjacentHTML('beforeend', `<div class="wbprev">${labPreviewSvg(d)}</div>`);
  const stats = document.createElement('div'); stats.className = 'wbstats'; top.appendChild(stats);
  for (const [k, v] of Object.entries(labStats(d))) stats.insertAdjacentHTML('beforeend', `<div class="wbstat"><span>${k}</span><i style="--w:${v}%"></i></div>`);
  const nrow = document.createElement('div'); nrow.className = 'wbname'; body.appendChild(nrow);
  const nm = document.createElement('input'); nm.className = 'gdname'; nm.value = d.name; nm.maxLength = 28; nm.setAttribute('aria-label', 'Bomb name');
  nm.oninput = () => { LABS.cur.name = nm.value.trim() || 'Unnamed bomb'; labTouch(); }; nrow.appendChild(nm);
  nrow.insertAdjacentHTML('beforeend', `<b id="wbKg" title="Total charge">${total} / ${LAB_MAX_KG} kg</b>`);
  // a chip shows one choice; tapping it opens the choices under its row, tapping a choice picks it
  const chip = (row, k, i, part, label) => { const on = wbOpen && wbOpen.k === k && wbOpen.i === i, b = document.createElement('button'); b.type = 'button'; b.className = 'wbchip' + (on ? ' on' : ''); b.dataset.k = k; b.dataset.i = i; b.setAttribute('aria-expanded', !!on);
    b.innerHTML = `<em>${part.em}</em><span>${label || part.label}</span>`; b.onclick = () => { wbOpen = on ? null : { k, i }; renderWorkbench(); }; row.appendChild(b); };
  const picker = (parent, i, opts) => { if (!wbOpen || wbOpen.i !== i || !opts[wbOpen.k]) return; const [list, cur, set] = opts[wbOpen.k], row = document.createElement('div'); row.className = 'wbparts wbpick'; parent.appendChild(row);
    for (const p of list) { const on = cur === p.id, b = document.createElement('button'); b.type = 'button'; b.className = 'wbpart' + (on ? ' on' : ''); b.setAttribute('aria-pressed', on);
      b.innerHTML = `<em>${p.em}</em><b>${p.label}</b><small>${p.tip}</small>`; b.onclick = () => { set(p.id); wbOpen = null; again(); }; row.appendChild(b); } };
  const step = (row, label, val, unit, minus, plus, canM, canP) => { const w = document.createElement('div'); w.className = 'wbstep'; w.innerHTML = `<button type="button" aria-label="less ${label}"${canM ? '' : ' disabled'}>−</button><b>${val} ${unit}</b><button type="button" aria-label="more ${label}"${canP ? '' : ' disabled'}>+</button>`;
    const [m, p] = w.querySelectorAll('button'); m.onclick = () => { minus(); again(); }; p.onclick = () => { plus(); again(); }; row.appendChild(w); };
  // body
  gdLab(body, 'Body');
  { const row = document.createElement('div'); row.className = 'wbrow'; row.id = 'wbBody'; body.appendChild(row);
    chip(row, 'casing', -1, labPart('casing', d.casing), labPart('casing', d.casing).label + ' casing'); chip(row, 'delivery', -1, labPart('delivery', d.delivery));
    picker(body, -1, { casing: [LAB_PARTS.casing, d.casing, id => { d.casing = id; }], delivery: [LAB_PARTS.delivery, d.delivery, id => { d.delivery = id; }] }); }
  // stages
  d.stages.forEach((st, i) => {
    const card = document.createElement('div'); card.className = 'wbstage'; card.dataset.i = i; body.appendChild(card);
    const head = document.createElement('div'); head.className = 'wbsh'; head.innerHTML = `<b>Stage ${i + 1}</b><small>fires ${labTrigText(d, i)}</small>`; card.appendChild(head);
    if (i) head.appendChild(mkBtn('X', '', () => { d.stages.splice(i, 1); wbOpen = null; again(); }, { cls: 'chip', aria: `Remove stage ${i + 1}` }));
    const row = document.createElement('div'); row.className = 'wbrow'; card.appendChild(row);
    const tr = LAB_TRIG[st.trigger], trigs = (i ? ['timer', 'remote'] : LAB_TRIGGERS.filter(t => t !== 'depth' || d.casing === 'nose')).map(id => ({ id, ...LAB_TRIG[id] }));
    chip(row, 'trigger', i, tr, i === 0 && labTrigger(d, 0) === 'remote' && st.trigger === 'impact' ? 'Remote' : tr.label);
    chip(row, 'filler', i, labPart('filler', st.filler)); chip(row, 'shape', i, labPart('shape', st.shape)); chip(row, 'payload', i, labPart('payload', st.payload), st.payload === 'none' ? 'No payload' : null);
    picker(card, i, { trigger: [trigs, st.trigger, id => { st.trigger = id; st.set = 0; }], filler: [LAB_PARTS.filler, st.filler, id => { st.filler = id; }], shape: [LAB_PARTS.shape, st.shape, id => { st.shape = id; }], payload: [LAB_PARTS.payload.filter(p => p.id !== 'second'), st.payload, id => { st.payload = id; }] });
    const row2 = document.createElement('div'); row2.className = 'wbrow'; card.appendChild(row2);
    step(row2, 'charge', st.kg, 'kg', () => { st.kg -= .5; }, () => { st.kg += .5; }, st.kg > .5, st.kg < 5 && total < LAB_MAX_KG);
    if (tr.unit) step(row2, tr.label.toLowerCase(), st.set, tr.unit, () => { st.set = +(st.set - tr.step).toFixed(2); }, () => { st.set = +(st.set + tr.step).toFixed(2); }, st.set > tr.min, st.set < tr.max);
  });
  if (d.stages.length < LAB_MAX_STAGES && total <= LAB_MAX_KG - .5) { const add = mkBtn('Plus', 'Add stage', () => { d.stages.push({ ...LAB_STAGE, trigger: 'timer', set: .4, kg: Math.min(2, LAB_MAX_KG - total) }); wbOpen = null; again(); }, { cls: 'chip' }); add.id = 'wbAdd'; body.appendChild(add); }
  // destruction dials: off by default so lab records stay comparable
  { const S = dxSave(), row = document.createElement('div'); row.className = 'gdrow wrap'; body.appendChild(row);
    const b = mkBtn('SlidersHorizontal', 'Use my destruction dials', () => { S.useInLab = !S.useInLab; persist(); renderWorkbench(); }, { cls: 'chip' + (S.useInLab ? ' on' : '') });
    b.id = 'labDials'; b.setAttribute('aria-pressed', !!S.useInLab); row.appendChild(b);
    if (S.useInLab && dxPresetOf(S.global) !== 'arcade') row.insertAdjacentHTML('beforeend', '<small class="lrmod">Modified rules · records off</small>'); }
  // arsenal + saved designs
  gdLab(body, 'My bombs');
  const sv = document.createElement('div'); sv.className = 'gdrow wrap'; body.appendChild(sv);
  const saved = !!d.id && LABS.saved.some(x => x.id === d.id);
  const ars = mkBtn('Swords', 'In my arsenal', () => { if (labSetArsenal(LABS.cur, !LABS.cur.arsenal)) { toast(LABS.cur.arsenal ? `“${LABS.cur.name}” is in your weapon tray, under My bombs` : `“${LABS.cur.name}” taken out of your arsenal`); renderWorkbench(); } }, { cls: 'chip' + (d.arsenal ? ' on' : '') });
  ars.id = 'wbArs'; ars.setAttribute('aria-pressed', !!d.arsenal); sv.appendChild(ars);
  const sb = mkBtn('Save', saved ? 'Saved' : 'Save this bomb', () => { labStore(LABS.cur); toast(`Saved “${LABS.cur.name}”`); renderWorkbench(); }, { cls: 'chip' + (saved ? ' on' : '') }); sb.id = 'wbSave'; sv.appendChild(sb);
  const nb = mkBtn('Plus', 'New bomb', () => { LABS.cur = labNorm({ name: `Prototype ${LABS.saved.length + 1}` }); wbOpen = null; labSave(LABS); renderWorkbench(); }, { cls: 'chip' }); nb.id = 'wbNew'; sv.appendChild(nb);
  if (LABS.saved.length) { const L = document.createElement('div'); L.className = 'gdlist'; body.appendChild(L);
    for (const s of LABS.saved) { const r = document.createElement('div'); r.className = 'gditem' + (s.id === d.id ? ' on' : '');
      r.innerHTML = `<div class="wbsv"><b></b><small>${labSummary(s)}</small></div>`; r.querySelector('b').textContent = s.name;
      r.appendChild(mkBtn('FolderOpen', 'Load', () => { LABS.cur = labNorm(s); wbOpen = null; labSave(LABS); renderWorkbench(); }, { cls: 'chip' }));
      r.appendChild(mkBtn('Swords', '', () => { if (labSetArsenal(s, !s.arsenal)) renderWorkbench(); }, { cls: 'chip' + (s.arsenal ? ' on' : ''), aria: s.arsenal ? `Take ${s.name} out of the arsenal` : `Put ${s.name} in the arsenal` }));
      r.appendChild(mkBtn('X', '', () => { LABS.saved = LABS.saved.filter(x => x.id !== s.id); if (LABS.cur.id === s.id) { LABS.cur.id = ''; LABS.cur.arsenal = false; } labSave(LABS); labSyncArsenal(); renderWorkbench(); }, { cls: 'chip', aria: `Delete ${s.name}` }));
      L.appendChild(r); } }
  // records
  const recs = LAB_CHAMBERS.filter(c => LABS.best[c.id]);
  if (recs.length) { gdLab(body, 'Records'); const L = document.createElement('div'); L.className = 'gdlist'; body.appendChild(L);
    for (const c of recs) { const b = LABS.best[c.id]; L.insertAdjacentHTML('beforeend', `<div class="gditem"><b>${c.em} ${c.name}</b><small>${b.damage}% · ${escapeHtml(b.bomb)} (${b.kg} kg)</small></div>`); } }
  if (LABS.prevBest && !recs.length) { gdLab(body, 'Records'); body.insertAdjacentHTML('beforeend', '<div class="gdrow wrap"><small class="lrmod">The blast is more realistic now, so chamber records start again. Your earlier bests are kept for reference.</small></div>'); }
  W.insertAdjacentHTML('beforeend', `<div class="gdfoot"><button id="wbGo" class="btn primary">${ico('FlaskConical')}<span>Test it</span></button></div>`);
  body.scrollTop = keep;
  $('wbX').onclick = () => { closeWorkbench(); wbOpen = null; if (wbFrom === 'game') { wbFrom = null; buildUI(); } else if (!lab) goHome(); };
  $('wbGo').onclick = () => { closeWorkbench(); wbOpen = null; wbFrom = null; if (lab) labReset(); else startLab(0); };
}
let wbFrom = null;   // 'game' when the workbench was opened from the weapon tray
// press and hold a designed bomb in the tray: open it on the workbench
function labEdit(id) { const s = LABS.saved.find(x => x.id === id); if (!s) return; LABS.cur = labNorm(s); labSave(LABS); wbFrom = 'game'; openWorkbench(); }
// the tray icon of a designed bomb: its casing colour and first stage's shape around a core in the filler's colour
function labIcon(x, d) {
  const st = d.stages[0], hex = n => '#' + n.toString(16).padStart(6, '0'), c = hex(labPart('casing', d.casing).col), f = hex(labPart('filler', st.filler).col), r = 13 + Math.min(5, labKg(d)) * 1.6;
  x.lineWidth = 3; x.strokeStyle = '#18263f'; x.fillStyle = c; x.lineJoin = 'round';
  if (st.shape === 'cone') { x.beginPath(); x.moveTo(0, -r - 4); x.lineTo(r, r * .8); x.lineTo(-r, r * .8); x.closePath(); x.fill(); x.stroke(); }
  else if (st.shape === 'ring') { x.beginPath(); x.ellipse(0, 2, r + 3, r * .62, 0, 0, 7); x.fill(); x.stroke(); x.fillStyle = '#ffffff'; x.globalAlpha = .55; x.beginPath(); x.ellipse(0, 2, r * .5, r * .26, 0, 0, 7); x.fill(); x.globalAlpha = 1; }
  else { x.beginPath(); x.arc(0, 2, r, 0, 7); x.fill(); x.stroke(); }
  x.fillStyle = f; x.beginPath(); x.arc(0, 2, r * .38, 0, 7); x.fill();
  x.beginPath(); x.moveTo(0, -r + 2); x.lineTo(7, -r - 9); x.stroke(); x.fillStyle = '#ff3b30'; x.beginPath(); x.arc(8, -r - 11, 3.5, 0, 7); x.fill();
  if (d.stages.length > 1) { x.fillStyle = '#18263f'; x.font = 'bold 13px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('×' + d.stages.length, 22, 24); }
}
function labPreviewSvg(d) {
  const st = d.stages[0], c = '#' + labPart('casing', d.casing).col.toString(16).padStart(6, '0'), f = '#' + labPart('filler', st.filler).col.toString(16).padStart(6, '0'), s = 26 + Math.min(5, labKg(d)) * 6;
  const shape = st.shape === 'cone' ? `<path d="M60 ${60 - s} L${60 + s * .8} ${60 + s * .7} L${60 - s * .8} ${60 + s * .7}Z" fill="${c}" stroke="#18263f" stroke-width="3" stroke-linejoin="round"/>`
    : st.shape === 'ring' ? `<ellipse cx="60" cy="60" rx="${s}" ry="${s * .55}" fill="none" stroke="${c}" stroke-width="${s * .42}"/><ellipse cx="60" cy="60" rx="${s * 1.2}" ry="${s * .78}" fill="none" stroke="#18263f" stroke-width="3"/><ellipse cx="60" cy="60" rx="${s * .8}" ry="${s * .32}" fill="none" stroke="#18263f" stroke-width="3"/>`
    : `<circle cx="60" cy="60" r="${s}" fill="${c}" stroke="#18263f" stroke-width="3"/>`;
  return `<svg viewBox="0 0 120 120" aria-hidden="true"><defs><radialGradient id="wbg"><stop offset="0" stop-color="${f}" stop-opacity=".95"/><stop offset="1" stop-color="${f}" stop-opacity="0"/></radialGradient></defs><circle cx="60" cy="60" r="${s * 1.25}" fill="url(#wbg)"/>${shape}<circle cx="60" cy="60" r="${s * .35}" fill="${f}" opacity=".9"/><line x1="60" y1="${60 - s}" x2="${66}" y2="${60 - s - 12}" stroke="#18263f" stroke-width="3" stroke-linecap="round"/><circle cx="68" cy="${60 - s - 14}" r="4" fill="#ff3b30"/></svg>`;
}
function openLab() { if (!SAVE.tips.lab) { SAVE.tips.lab = 1; persist(); } if (!lab) openWorkbench(); else startLab(lab.ch); }

function labModded() { const S = dxSave(); return !!S.useInLab && dxPresetOf(S.global) !== 'arcade'; }
