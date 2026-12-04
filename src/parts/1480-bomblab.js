// ================= Bomb Lab: design a bomb, test it in a chamber, read the instruments =================
// Loop: workbench (casing, filler, shape, payload, delivery, charge) → test chamber → place/drop/throw → detonate in
// slow motion → damage report card + blast heatmap → tweak → test again.
// Reuses the physics, explosion visuals and weapon helpers; nothing here changes the normal game.

const escapeHtml = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);   // bomb names are typed by the player

// ---------- parts ----------
const LAB_PARTS = {
  casing: [
    { id: 'steel', em: '⚙️', label: 'Steel', tip: 'Heavy fragments that punch deep', frag: { n: 22, r: .11, mass: 4, speed: 44 }, col: 0x6d7a88, shrap: 75 },
    { id: 'ceramic', em: '🏺', label: 'Ceramic', tip: 'Many light, fast shards', frag: { n: 36, r: .08, mass: 1.2, speed: 54, shatter: true }, col: 0xe8dccb, shrap: 55 },
    { id: 'glass', em: '🔮', label: 'Glass', tip: 'A cloud of tiny glittering shards', frag: { n: 56, r: .05, mass: .25, speed: 50, shatter: true }, col: 0xa9dcf2, shrap: 30 }
  ],
  filler: [
    { id: 'standard', em: '💥', label: 'Standard', tip: 'Balanced push and shatter', style: 'fire', reach: 1, push: 1, fire: 25, col: 0xff8a3d },
    { id: 'incendiary', em: '🔥', label: 'Incendiary', tip: 'Less push, sets everything burning', style: 'fire', reach: .9, push: .75, fire: 100, col: 0xff4a1a },
    { id: 'plasma', em: '🔵', label: 'Plasma', tip: 'Erases the core, weaker outer push', style: 'plasma', reach: .85, push: .8, fire: 15, col: 0x4aa8ff },
    { id: 'cryo', em: '❄️', label: 'Cryo', tip: 'Freezes blocks to brittle ice, then cracks them', style: 'spark', reach: .85, push: .55, fire: 0, col: 0xbff0ff },
    { id: 'gravity', em: '🪐', label: 'Gravity', tip: 'Sucks everything in, then lets go', style: 'plasma', reach: .8, push: .85, fire: 0, col: 0x9a70ff }
  ],
  shape: [
    { id: 'sphere', em: '⚪', label: 'Sphere', tip: 'Even blast in every direction', reach: 1, focus: 0 },
    { id: 'cone', em: '🔺', label: 'Shaped cone', tip: 'Focuses the blast forward, away from you', reach: 1.6, focus: 100 },
    { id: 'ring', em: '⭕', label: 'Ring', tip: 'A flat blast that cuts sideways at one height', reach: 1.3, focus: 55 }
  ],
  payload: [
    { id: 'none', em: '➖', label: 'None', tip: 'Just the blast' },
    { id: 'cluster', em: '🎆', label: 'Cluster', tip: 'Throws out 6 bomblets', extra: 35 },
    { id: 'nails', em: '📌', label: 'Nails', tip: '40 nails fly with the blast', shrap: 25 },
    { id: 'bouncers', em: '🏀', label: 'Bouncers', tip: '3 bouncing charges go off a moment later', extra: 25 },
    { id: 'second', em: '⏱️', label: 'Second blast', tip: 'A delayed second charge in the same spot', extra: 30 }
  ],
  delivery: [
    { id: 'placed', em: '📍', label: 'Placed', tip: 'Tap to place it, then press Detonate' },
    { id: 'dropped', em: '⬇️', label: 'Dropped', tip: 'Falls from above where you tap' },
    { id: 'thrown', em: '🤾', label: 'Thrown', tip: 'Thrown from you; goes off on impact' }
  ]
};
const LAB_KEYS = ['casing', 'filler', 'shape', 'payload', 'delivery'];
const labPart = (k, id) => LAB_PARTS[k].find(p => p.id === id) || LAB_PARTS[k][0];
const LAB_DEFAULT = { name: 'Prototype 1', casing: 'steel', filler: 'standard', shape: 'sphere', payload: 'none', delivery: 'placed', kg: 2 };
const labPower = d => .5 + .35 * d.kg;   // 1 kg → .85, 5 kg → 2.25 (a nuke is 4)
function labStats(d) {
  const c = labPart('casing', d.casing), f = labPart('filler', d.filler), s = labPart('shape', d.shape), p = labPart('payload', d.payload), pw = labPower(d);
  const pct = v => clamp(Math.round(v), 0, 100);
  return { Power: pct(pw / 2.25 * 100 * f.push + (p.extra || 0) * .4), Reach: pct(pw / 2.25 * 70 * f.reach * s.reach), Focus: s.focus, Fire: pct(f.fire * (.4 + pw / 2.25 * .6)), Shrapnel: pct((c.shrap + (p.shrap || 0)) * (.5 + pw / 4.5)) };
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
let LABS = labLoad(); LABS.cur = { ...LAB_DEFAULT, ...(LABS.cur || {}) }; LABS.saved = LABS.saved || []; LABS.best = LABS.best || {};

// ---------- a small 3D model of the designed bomb ----------
function labBombMesh(d) {
  const c = labPart('casing', d.casing), f = labPart('filler', d.filler), s = 0.18 + d.kg * .06, g = new THREE.Group();
  const shell = stdMat(c.col, { metalness: c.id === 'steel' ? .7 : .1, roughness: c.id === 'glass' ? .05 : .45, transparent: c.id === 'glass', opacity: c.id === 'glass' ? .55 : 1 });
  let body;
  if (d.shape === 'cone') { body = new THREE.Mesh(new THREE.ConeGeometry(s, s * 2.2, 18), shell); body.rotation.x = -Math.PI / 2; }
  else if (d.shape === 'ring') { body = new THREE.Mesh(new THREE.TorusGeometry(s, s * .38, 10, 24), shell); body.rotation.x = Math.PI / 2; }
  else body = new THREE.Mesh(new THREE.SphereGeometry(s, 18, 14), shell);
  body.castShadow = true; g.add(body);
  const core = new THREE.Mesh(new THREE.SphereGeometry(s * .45, 12, 10), glowMat(f.col, .9)); g.add(core);
  const led = new THREE.Mesh(new THREE.SphereGeometry(.04, 8, 6), glowMat(0xff2020)); led.position.y = s + .05; g.add(led); g.userData.led = led;
  return g;
}

// ---------- detonation ----------
function labDetonate(c, dir) {
  const d = lab.d, f = labPart('filler', d.filler), sh = labPart('shape', d.shape), pw = labPower(d);
  lab.phase = 'live'; lab.t0 = simTime; lab.center = c.clone(); lab.peakV = 0; lab.peakFire = 0;
  if (lab.charge) { dropMesh(lab.charge); lab.charge = null; }
  bulletUntil = simTime + 1.1;   // slow motion through the blast: the "high-speed camera"
  const blast = () => {
    labBlast(c, pw, f, sh.id, dir);
    labShrapnel(c, pw, sh.id, dir);
    labPayload(c, pw, dir);
  };
  if (f.id === 'gravity') {   // implode first, then release
    const core = sphereMesh(.4, glowMat(0x9a70ff, .9)); core.position.copy(c); scene.add(core); snd.hole();
    timed(.55, k => { core.scale.setScalar(1 + k * 3); },
      { every: .03, tick() { for (const o of nearObjs(c, 6.5 * pw * .8)) { const p = o.body.position, dv = V(c.x - p.x, c.y - p.y, c.z - p.z), L = dv.length() || .1, v = o.body.velocity, s = Math.min(9, 40 / (1 + L));
          o.body.setVelocity(v.x * .7 + dv.x / L * s, v.y * .7 + dv.y / L * s, v.z * .7 + dv.z / L * s); } },
        end() { dropMesh(core); blast(); }, kill() { dropMesh(core); } });
  } else blast();
  labTrack(); labUi();
}
// the blast itself: explodeAt's physics, reshaped by the bomb's shape and filler
function labBlast(c, pw, f, shape, dir) {
  const t = dialsActive() ? dx(null) : DX_ONE, R0 = Math.min(DX_RADIUS_MAX, 6.5 * pw * f.reach * t.radius), K = 30 * pw * f.push * t.power;
  bondBlast(c, R0 * (shape === 'sphere' ? 1 : 1.3));
  let frozen = 0;
  for (const q of objs) {
    if (q.gone) continue;
    const qp = q.body.position, dx = qp.x - c.x, dy = qp.y - c.y, dz = qp.z - c.z, dist = Math.hypot(dx, dy, dz) || .01;
    let w = 1, R = R0, up = .45;
    if (shape === 'cone') { const cos = (dx * dir.x + dy * dir.y + dz * dir.z) / dist; w = cos > 0 ? .25 + 2.2 * cos * cos : .12; R = R0 * (cos > 0 ? 1 + .7 * cos : .5); up = .2; }
    else if (shape === 'ring') { const h = Math.hypot(dx, dz) / dist; w = .25 + 1.6 * h * h; R = R0 * (.6 + .7 * h); up = .1; }
    if (dist > R) continue;
    activate(q); const fr = 1 - dist / R;
    if (f.id === 'plasma' && dist < R * .28 && q.type === 'block') { vaporize(q, [.5, .8, 1], 4); continue; }
    if (f.id === 'cryo' && dist < R * .55 && q.type === 'block' && q.mat !== 'ice') { const n = toIce(q); if (n) { frozen++; n.body.applyImpulse(new V3(dx / dist * K * .15, K * .1, dz / dist * K * .15)); if (dist < R * .3) pendingBreak.add(n); } continue; }
    const imp = K * w * Math.pow(fr, 1.4) * Math.sqrt(q.body.mass);
    q.body.applyImpulse(new V3(dx / dist * imp, (dy / dist + up) * imp, dz / dist * imp));
    const wv = q.body.angularVelocity, sp = 7 * fr; q.body.setAngularVelocity(wv.x + rand(-sp, sp), wv.y + rand(-sp, sp), wv.z + rand(-sp, sp));
    if (q.breakable && dist < R * .6) pendingBreak.add(q);
    if (q.tnt && dist < R * .7 && !q.chain) { q.chain = true; pendingBoom.push({ o: q, t: simTime + rand(.08, .2) }); }
    if (dist < R * .45 * Math.min(1.5, w) && canFracture(q) && Math.random() < .85) pendingFracture.add(q);
    if (f.fire > 50 && dist < R * .9) ignite(q, .9); else if (f.fire > 0 && dist < R * .5 && pw > 1.8) ignite(q, .35);
    if (q.type === 'blorb' && dist < R * .8) q.hitHard = true;
  }
  recFx(c, pw); explosionFX(c, Math.min(3, pw * (shape === 'sphere' ? 1 : .8)), f.style); followBoom(c);
  if (f.id === 'incendiary') igniteNear(c, R0 * .9, .9);
  if (f.id === 'cryo') { for (let i = 0; i < 60; i++) { const a = rand(0, 6.28), s = rand(2, 9); spawnP(c.x, c.y, c.z, Math.cos(a) * s, rand(0, 4), Math.sin(a) * s, rand(.8, 1.6), [.8, .95, 1], rand(.15, .35), -2, 1, .8); } if (frozen) dirty = true; }
  if (shape === 'cone') for (let i = 0; i < 50; i++) { const s = rand(10, 26), d2 = dir.clone().add(V(rand(-.18, .18), rand(-.12, .18), rand(-.18, .18))).normalize(); spawnP(c.x, c.y, c.z, d2.x * s, d2.y * s, d2.z * s, rand(.3, .6), [1, rand(.6, .9), .3], rand(.25, .5), 0, 1.5, .9); }
  if (shape === 'ring') { ringFX(c, 1.6 * pw, 0xfff1c8); for (let i = 0; i < 70; i++) { const a = rand(0, 6.28), s = rand(12, 22); spawnP(c.x, c.y, c.z, Math.cos(a) * s, rand(-.4, .4), Math.sin(a) * s, rand(.3, .55), [1, .85, .5], rand(.2, .4), 0, 1, .9); } }
}
function labDirSample(shape, dir) {   // a random flight direction that matches the bomb's shape
  if (shape === 'cone') return dir.clone().add(V(rand(-.32, .32), rand(-.2, .3), rand(-.32, .32))).normalize();
  if (shape === 'ring') { const a = rand(0, 6.28); return V(Math.cos(a), rand(-.08, .12), Math.sin(a)).normalize(); }
  return V(rand(-1, 1), rand(-.3, 1), rand(-1, 1)).normalize();
}
function labShrapnel(c, pw, shape, dir) {
  const cs = labPart('casing', lab.d.casing), F = cs.frag, q = SAVE.quality === 'high' ? 1 : SAVE.quality === 'lite' ? .45 : .7;
  const geo = shared('shrapG' + cs.id, () => new THREE.IcosahedronGeometry(F.r * 1.3, 0)), mt = shared('shrapM' + cs.id, () => stdMat(cs.col, { metalness: cs.id === 'steel' ? .8 : .1, roughness: .35, transparent: cs.id === 'glass', opacity: cs.id === 'glass' ? .7 : 1 }));
  const n = Math.round(F.n * q * Math.min(1.4, .6 + pw * .35));
  for (let i = 0; i < n; i++) { const d = labDirSample(shape, dir), m = new THREE.Mesh(geo, mt); m.castShadow = cs.id === 'steel';
    spawnBody('shrap', { kind: 'ball', r: F.r }, F.mass, c.clone().addScaledVector(d, .35), d.multiplyScalar(F.speed * rand(.7, 1.1) * Math.min(1.3, .7 + pw * .25)), m,
      { expire: simTime + 6, onHit: F.shatter ? (o) => { const p = bpos(o); removeObj(o); for (let j = 0; j < 3; j++) spawnP(p.x, p.y, p.z, rand(-2, 2), rand(0, 2), rand(-2, 2), .4, [1, 1, 1], .08, -6, 0); } : null }, { rest: .2 }); }
}
function labPayload(c, pw, dir) {
  const p = lab.d.payload, sh = lab.d.shape;
  if (p === 'cluster') for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28 + rand(-.3, .3), v = V(Math.cos(a) * rand(4, 7), rand(5, 9), Math.sin(a) * rand(4, 7));
    hiddenBomb('bomblet', c.clone().add(V(0, .4, 0)), v, sphereMesh(.16, stdMat(0x333333)), .5, { timer: true, life: 1.6, trail: [1, .6, .2] }); }
  if (p === 'nails') { const geo = shared('nailG', () => new THREE.CylinderGeometry(.025, .025, .35, 5)), mt = shared('nailM', () => stdMat(0xb8bec6, { metalness: .9, roughness: .3 }));
    for (let i = 0; i < 40; i++) { const d = labDirSample(sh, dir), m = new THREE.Mesh(geo, mt); m.quaternion.setFromUnitVectors(UPY, d);
      spawnBody('nail', { kind: 'box', hx: .03, hy: .18, hz: .03 }, 1.2, c.clone().addScaledVector(d, .3), d.multiplyScalar(rand(50, 66)), m, { expire: simTime + 6 }, { quat: quatTo(UPY, d) }); } }
  if (p === 'bouncers') for (let i = 0; i < 3; i++) { const a = i / 3 * 6.28 + rand(-.4, .4);
    hiddenBomb('bouncer2', c.clone().add(V(0, .5, 0)), V(Math.cos(a) * 6, 7, Math.sin(a) * 6), sphereMesh(.22, stdMat(0xff7a1a)), .65, { timer: true, life: 1.5, fuseFx: true, r: .22 }, { rest: .85 }); }
  if (p === 'second') later(.75, () => { if (lab && lab.phase !== 'report') explodeAt(c.clone(), pw * .7, labPart('filler', lab.d.filler).style); });
}

// ---------- instruments ----------
function labSnapshot() {   // where every block starts, so the report can measure what moved
  lab.snap = new Map(); lab.mass0 = 0;
  for (const o of objs) if (o.type === 'block' && !o.gone) { const p = o.body.position; lab.snap.set(o, { x: p.x, y: p.y, z: p.z, m: o.body.mass, mat: o.mat }); lab.mass0 += o.body.mass; }
}
function labTrack() {
  timed(5, () => { if (!lab || lab.phase !== 'live') return false; lab.peakFire = Math.max(lab.peakFire, burning.size); },
    { every: .1, tick() { for (const o of objs) if (!o.gone && (o.type === 'block')) { const v = o.body.velocity, s = Math.hypot(v.x, v.y, v.z); if (s > lab.peakV) lab.peakV = s; } },
      end() { if (lab && lab.phase === 'live') labReport(); } });
}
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
  return { total, goneN, movedN, intact: total - goneN - movedN, damage, reach: +reach.toFixed(1), throwD: +throwD.toFixed(1), speed: Math.round(lab.peakV * 3.6), fire: lab.peakFire,
    eff: Math.round(damage / lab.d.kg), goldSafe: gold.length ? gold.filter(x => x < .5).length + ' / ' + gold.length : null, heat };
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
function labHeatClear() { if (labHeat) { labHeat.material.map.dispose(); labHeat.material.dispose(); dropMesh(labHeat); labHeat = null; } }
function labReport() {
  lab.phase = 'report'; const m = labMeasure(), g = labGrade(m), ch = LAB_CHAMBERS[lab.ch], key = ch.id, prev = LABS.best[key];
  const modded = labModded(), record = !modded && (!prev || m.damage > prev.damage);
  if (record) { LABS.best[key] = { damage: m.damage, bomb: lab.d.name, kg: lab.d.kg }; labSave(LABS); }
  lab.last = m; labHeatmap(m); labHeat.visible = !!lab.showHeat;
  const R = $('labRep'); R.innerHTML = '';
  R.insertAdjacentHTML('beforeend', `<div class="lrhead"><div class="lrgrade g${g}">${g}</div><div><b>${ch.em} ${ch.name}</b><small>${escapeHtml(lab.d.name)} · ${lab.d.kg} kg${modded ? ' · <span class="lrmod">Modified rules</span>' : record ? ' · <span class="lrnew">New record!</span>' : prev ? ` · best ${prev.damage}%` : ''}</small></div></div>`);
  const rows = [['Damage', m.damage + '%', m.damage], ['Destroyed', m.goneN + ' blocks'], ['Knocked loose', m.movedN + ' blocks'], ['Still standing', m.intact + ' blocks'],
    ['Blast reach', m.reach + ' m'], ['Furthest debris', m.throwD + ' m'], ['Top debris speed', m.speed + ' km/h'], ['Fires', String(m.fire)], ['Efficiency', m.eff + '% per kg']];
  if (m.goldSafe) rows.push(['Gold bars unmoved', m.goldSafe]);
  const L = document.createElement('div'); L.className = 'lrrows';
  for (const [k, v, bar] of rows) L.insertAdjacentHTML('beforeend', `<div class="lrrow"><span>${k}</span><b>${v}</b>${bar != null ? `<i style="--w:${bar}%"></i>` : ''}</div>`);
  R.appendChild(L);
  const B = document.createElement('div'); B.className = 'lrbtns'; R.appendChild(B);
  B.appendChild(mkBtn('RotateCcw', 'Test again', () => labReset(), { cls: 'btn primary' }));
  B.appendChild(mkBtn('Wrench', 'Tweak bomb', () => { labClosePanels(); openWorkbench(); }, { cls: 'btn secondary' }));
  const hb = mkBtn('Flame', lab.showHeat ? 'Hide heatmap' : 'Heatmap', () => { lab.showHeat = !lab.showHeat; if (labHeat) labHeat.visible = lab.showHeat; hb.querySelector('span').textContent = lab.showHeat ? 'Hide heatmap' : 'Heatmap'; labUi(); }, { cls: 'btn secondary' });
  B.appendChild(hb);
  R.classList.add('open'); snd.ding(); logAct(`lab report ${key} ${m.damage}%`); track('lab_report');
  labUi();
}

// ---------- the lab scene ----------
function startLab(chIdx = lab ? lab.ch : 0) {
  if (chal) exitChallenge(); if (eng) endEng();
  goGame(); closeAllSheets(); paused = false; sceneIsFree = false; clearFields();
  lab = { d: { ...LABS.cur }, ch: chIdx, phase: 'aim', showHeat: lab ? lab.showHeat : false };
  document.body.classList.add('lab'); labMountBar();
  labLoadChamber();
  logAct('lab start ' + LAB_CHAMBERS[chIdx].id); track('lab_start');
}
function labLoadChamber() {
  labClosePanels(); labHeatClear(); if (lab.charge) { dropMesh(lab.charge); lab.charge = null; }
  for (const o of objs.filter(q => q.type === 'proj' && !q.gone)) removeObj(o);
  const ch = LAB_CHAMBERS[lab.ch];
  setMode('build'); clearAll(); setArena(14); ch.build(); dirty = true; snapshot = null;
  const [r, y, el] = ch.cam; cam.tR = r; cam.target.set(0, y, 0); cam.tEl = el;
  setMode('throw'); lab.phase = 'aim'; lab.pos = null;
  later(.15, () => { if (lab) labSnapshot(); });
  labUi(); updateHud();
}
function labReset() { if (!lab) return; lab.d = { ...LABS.cur }; labLoadChamber(); }
function endLab() {
  if (!lab) return; labHeatClear(); if (lab.charge) dropMesh(lab.charge);
  lab = null; document.body.classList.remove('lab'); labClosePanels(); const b = $('labBar'); if (b) b.remove(); const t = $('labTop'); if (t) t.remove();
}
// a tap in the lab: place the charge, drop it, or throw it
function labTap(vel, target) {
  if (!lab || lab.phase === 'live') return true;
  if (lab.phase === 'report') { toast('Tap Test again to rebuild the chamber'); return true; }
  const d = lab.d, dir = d.shape === 'cone' ? flatDir(V(target.x - camera.position.x, 0, target.z - camera.position.z)) : V(0, 0, -1);
  if (d.delivery === 'placed') {
    const toCam = camera.position.clone().sub(target).normalize(), p = target.clone().addScaledVector(toCam, .3);
    if (lab.charge) dropMesh(lab.charge);
    lab.charge = labBombMesh(d); lab.charge.position.copy(p); lab.charge.lookAt(p.clone().add(dir)); scene.add(lab.charge);
    lab.pos = p; lab.dir = dir; lab.phase = 'armed'; snd.tink(1); labUi();
    return true;
  }
  const mesh = labBombMesh(d), r = .2 + d.kg * .06;
  if (d.delivery === 'dropped') {
    const from = V(target.x, target.y + 18, target.z), o = spawnBody('labbomb', { kind: 'ball', r }, 10 + d.kg * 4, from, V(0, -6, 0), mesh, { onHit(b) { if (lab && lab.phase === 'armed') { const p = bpos(b); removeObj(b); labDetonate(p, d.shape === 'cone' ? V(0, -1, 0) : dir); } } });
    lab.phase = 'armed'; lab.flying = o; snd.whoosh();
  } else {
    const o0 = launchOrigin(), v = vel.clone().normalize();
    const o = spawnBody('labbomb', { kind: 'ball', r }, 10 + d.kg * 4, o0, vel, mesh, { onHit(b) { if (lab && lab.phase === 'armed') { const p = bpos(b); removeObj(b); labDetonate(p, d.shape === 'cone' ? v : dir); } } });
    lab.phase = 'armed'; lab.flying = o; snd.whoosh();
  }
  labUi(); return true;
}
function labDetonateNow() {
  if (!lab || lab.phase !== 'armed' || !lab.pos) return;
  snd.ding();
  labDetonate(lab.pos.clone(), lab.dir);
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
  const d = lab.d, ch = LAB_CHAMBERS[lab.ch], T = $('labTop');
  const msg = lab.phase === 'aim' ? (d.delivery === 'placed' ? 'Tap the chamber to place your charge' : d.delivery === 'dropped' ? 'Tap where to drop it' : 'Aim and throw — it goes off on impact')
    : lab.phase === 'armed' ? (lab.pos ? 'Charge placed — press Detonate (tap elsewhere to move it)' : 'Incoming…') : lab.phase === 'live' ? 'Recording…' : lab.showHeat ? 'Heatmap: blue barely moved → red destroyed' : 'Results';
  T.innerHTML = `<b>🧪 ${escapeHtml(d.name)}</b><small>${ch.em} ${ch.name} · ${msg}</small>`;
  const B = $('labBar'); B.innerHTML = '';
  const chips = document.createElement('div'); chips.className = 'labch';
  LAB_CHAMBERS.forEach((c, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'chip' + (i === lab.ch ? ' on' : ''); b.textContent = `${c.em} ${c.name}`;
    b.onclick = () => { if (lab.phase === 'live') return; lab.ch = i; labReset(); }; chips.appendChild(b); });
  B.appendChild(chips);
  const row = document.createElement('div'); row.className = 'labrow'; B.appendChild(row);
  row.appendChild(mkBtn('X', '', () => goHome(), { cls: 'btn secondary sm ic', aria: 'Exit Bomb Lab', title: 'Exit' }));
  row.appendChild(mkBtn('Wrench', '', openWorkbench, { cls: 'btn secondary sm ic', aria: 'Workbench', title: 'Workbench' }));
  row.appendChild(mkBtn('RotateCcw', '', labReset, { cls: 'btn secondary sm ic', aria: 'Reset chamber', title: 'Reset chamber' }));
  const det = mkBtn('Bomb', 'Detonate', labDetonateNow, { cls: 'btn primary det' }); det.id = 'labDet';
  det.disabled = !(lab.phase === 'armed' && lab.pos); row.appendChild(det);
  if (d.delivery !== 'placed') { det.disabled = true; det.querySelector('span').textContent = d.delivery === 'dropped' ? 'Tap to drop' : 'Hold to throw'; }
}

// ---- workbench (full-screen editor) ----
function openWorkbench() {
  let W = $('labWB');
  if (!W) { W = document.createElement('div'); W.id = 'labWB'; W.setAttribute('role', 'dialog'); W.setAttribute('aria-label', 'Bomb workbench'); document.body.appendChild(W); }
  renderWorkbench(); W.classList.add('open'); document.body.classList.add('wbopen'); logAct('lab workbench');
}
function closeWorkbench() { const W = $('labWB'); if (W) W.classList.remove('open'); document.body.classList.remove('wbopen'); }
function renderWorkbench() {
  const W = $('labWB'), d = LABS.cur; W.innerHTML = '';
  W.insertAdjacentHTML('beforeend', `<div class="gdhead"><button class="gdicon" id="wbX" aria-label="Close">${ico('X')}</button><b>Bomb workbench</b></div>`);
  const body = document.createElement('div'); body.className = 'wbbody'; W.appendChild(body);
  // preview + stats
  const top = document.createElement('div'); top.className = 'wbtop'; body.appendChild(top);
  top.insertAdjacentHTML('beforeend', `<div class="wbprev">${labPreviewSvg(d)}</div>`);
  const stats = document.createElement('div'); stats.className = 'wbstats'; top.appendChild(stats);
  for (const [k, v] of Object.entries(labStats(d))) stats.insertAdjacentHTML('beforeend', `<div class="wbstat"><span>${k}</span><i style="--w:${v}%"></i></div>`);
  const nm = document.createElement('input'); nm.className = 'gdname'; nm.value = d.name; nm.maxLength = 28; nm.setAttribute('aria-label', 'Bomb name');
  nm.oninput = () => { d.name = nm.value.trim() || 'Unnamed bomb'; labSave(LABS); }; body.appendChild(nm);
  // charge
  const kg = document.createElement('div'); kg.className = 'gdrow'; body.appendChild(kg);
  cbStepper(kg, 'Charge (kg)', d.kg, 1, 5, v => { d.kg = v; labSave(LABS); renderWorkbench(); });
  // destruction dials: off by default so lab records stay comparable
  { const S = dxSave(), row = document.createElement('div'); row.className = 'gdrow wrap'; body.appendChild(row);
    const b = mkBtn('SlidersHorizontal', 'Use my destruction dials', () => { S.useInLab = !S.useInLab; persist(); renderWorkbench(); }, { cls: 'chip' + (S.useInLab ? ' on' : '') });
    b.id = 'labDials'; b.setAttribute('aria-pressed', !!S.useInLab); row.appendChild(b);
    if (S.useInLab && dxPresetOf(S.global) !== 'arcade') row.insertAdjacentHTML('beforeend', '<small class="lrmod">Modified rules · records off</small>'); }
  // parts
  const names = { casing: 'Casing', filler: 'Filler', shape: 'Shape', payload: 'Payload', delivery: 'Delivery' };
  for (const k of LAB_KEYS) {
    gdLab(body, names[k]);
    const row = document.createElement('div'); row.className = 'wbparts'; body.appendChild(row);
    for (const p of LAB_PARTS[k]) { const b = document.createElement('button'); b.type = 'button'; b.className = 'wbpart' + (d[k] === p.id ? ' on' : ''); b.setAttribute('aria-pressed', d[k] === p.id);
      b.innerHTML = `<em>${p.em}</em><b>${p.label}</b><small>${p.tip}</small>`; b.onclick = () => { d[k] = p.id; labSave(LABS); renderWorkbench(); }; row.appendChild(b); }
  }
  // saved designs
  gdLab(body, 'Saved bombs');
  const sv = document.createElement('div'); sv.className = 'gdrow wrap'; body.appendChild(sv);
  sv.appendChild(mkBtn('Save', 'Save this bomb', () => { const list = LABS.saved.filter(x => x.name !== d.name); list.unshift({ ...d }); LABS.saved = list.slice(0, 16); labSave(LABS); toast(`💾 Saved “${d.name}”`); renderWorkbench(); }, { cls: 'chip' }));
  if (LABS.saved.length) { const L = document.createElement('div'); L.className = 'gdlist'; body.appendChild(L);
    for (const s of LABS.saved) { const r = document.createElement('div'); r.className = 'gditem';
      r.innerHTML = `<b></b><small>${labPart('filler', s.filler).em}${labPart('shape', s.shape).em}${labPart('casing', s.casing).em} · ${s.kg} kg</small>`; r.querySelector('b').textContent = s.name;
      r.appendChild(mkBtn('FolderOpen', 'Load', () => { LABS.cur = { ...LAB_DEFAULT, ...s }; labSave(LABS); renderWorkbench(); }, { cls: 'chip' }));
      r.appendChild(mkBtn('X', '', () => { LABS.saved = LABS.saved.filter(x => x.name !== s.name); labSave(LABS); renderWorkbench(); }, { cls: 'chip', aria: `Delete ${s.name}` }));
      L.appendChild(r); } }
  // records
  const recs = LAB_CHAMBERS.filter(c => LABS.best[c.id]);
  if (recs.length) { gdLab(body, 'Records'); const L = document.createElement('div'); L.className = 'gdlist'; body.appendChild(L);
    for (const c of recs) { const b = LABS.best[c.id]; L.insertAdjacentHTML('beforeend', `<div class="gditem"><b>${c.em} ${c.name}</b><small>${b.damage}% · ${escapeHtml(b.bomb)} (${b.kg} kg)</small></div>`); } }
  W.insertAdjacentHTML('beforeend', `<div class="gdfoot"><button id="wbGo" class="btn primary">${ico('FlaskConical')}<span>Test it</span></button></div>`);
  $('wbX').onclick = () => { closeWorkbench(); if (!lab) goHome(); };
  $('wbGo').onclick = () => { closeWorkbench(); if (lab) { lab.d = { ...LABS.cur }; labReset(); } else startLab(0); };
}
function labPreviewSvg(d) {
  const c = '#' + labPart('casing', d.casing).col.toString(16).padStart(6, '0'), f = '#' + labPart('filler', d.filler).col.toString(16).padStart(6, '0'), s = 26 + d.kg * 6;
  const shape = d.shape === 'cone' ? `<path d="M60 ${60 - s} L${60 + s * .8} ${60 + s * .7} L${60 - s * .8} ${60 + s * .7}Z" fill="${c}" stroke="#18263f" stroke-width="3" stroke-linejoin="round"/>`
    : d.shape === 'ring' ? `<ellipse cx="60" cy="60" rx="${s}" ry="${s * .55}" fill="none" stroke="${c}" stroke-width="${s * .42}"/><ellipse cx="60" cy="60" rx="${s * 1.2}" ry="${s * .78}" fill="none" stroke="#18263f" stroke-width="3"/><ellipse cx="60" cy="60" rx="${s * .8}" ry="${s * .32}" fill="none" stroke="#18263f" stroke-width="3"/>`
    : `<circle cx="60" cy="60" r="${s}" fill="${c}" stroke="#18263f" stroke-width="3"/>`;
  return `<svg viewBox="0 0 120 120" aria-hidden="true"><defs><radialGradient id="wbg"><stop offset="0" stop-color="${f}" stop-opacity=".95"/><stop offset="1" stop-color="${f}" stop-opacity="0"/></radialGradient></defs><circle cx="60" cy="60" r="${s * 1.25}" fill="url(#wbg)"/>${shape}<circle cx="60" cy="60" r="${s * .35}" fill="${f}" opacity=".9"/><line x1="60" y1="${60 - s}" x2="${66}" y2="${60 - s - 12}" stroke="#18263f" stroke-width="3" stroke-linecap="round"/><circle cx="68" cy="${60 - s - 14}" r="4" fill="#ff3b30"/></svg>`;
}
function openLab() { if (!SAVE.tips.lab) { SAVE.tips.lab = 1; persist(); } if (!lab) openWorkbench(); else startLab(lab.ch); }

function labModded() { const S = dxSave(); return !!S.useInLab && dxPresetOf(S.global) !== 'arcade'; }
