// ================= on foot: play as a character inside a build =================
// A character you made stands in the build, on the ground, with a hammer and a loadout of weapons. The physics
// engine moves it (a capsule with a character controller: see the chr* commands in engine.js); this file steers it,
// draws it, points the camera, and puts the tray's weapons in its hand.
const FOOT = { R: .35, HH: .55, EYE: 1.65, WALK: 4.5, RUN: 7.5, BOOM: 4.5, REACH: 2.6, PLACE: 5, SWING: .45, HIT: .2 };
const FOOT_SLOTS = ['hammer', 'cannon', 'bomb', 'bowling', 'brick', 'boulder'];
// swings of the hammer a block takes before it breaks (0: never)
const HAMMER = { glass: 1, ice: 1, crystal: 1, wood: 1, domino: 1, sand: 1, brick: 2, rubber: 2, tnt: 1, stone: 3, marble: 3, concrete: 4, steel: 6, obsidian: 6, gold: 0 };
const HAM_DUST = { wood: [.72, .5, .3], brick: [.72, .36, .26], glass: [.82, .94, 1], ice: [.8, .93, 1], crystal: [.8, .7, 1], steel: [.62, .66, .72], gold: [1, .82, .3], obsidian: [.25, .22, .3], sand: [.9, .8, .55], tnt: [.85, .2, .15] };
let foot = null;

function footSave() { const s = SAVE.foot || (SAVE.foot = {}); if (!Array.isArray(s.slots)) s.slots = [...FOOT_SLOTS]; return s; }
// the six slots, repaired: slot 1 is always the hammer, and a weapon that no longer exists (a deleted design) or is
// locked falls back to that slot's starting weapon
function footSlots() {
  const s = footSave().slots;
  for (let i = 0; i < FOOT_SLOTS.length; i++) if (i === 0 || !PROJ[s[i]] || PROJ[s[i]].hidden || isLocked(s[i])) s[i] = FOOT_SLOTS[i];
  s.length = FOOT_SLOTS.length; return s;
}
const footCan = () => mode === 'throw' && !chal && !lab && !replay && !document.body.classList.contains('menu');

// ---------- where things are ----------
const footFwd = (yaw = foot.yaw) => V(-Math.sin(yaw), 0, -Math.cos(yaw));
const footRight = (yaw = foot.yaw) => V(Math.cos(yaw), 0, -Math.sin(yaw));
const footDir = () => { const c = Math.cos(foot.pitch); return V(-Math.sin(foot.yaw) * c, Math.sin(foot.pitch), -Math.cos(foot.yaw) * c); };
const footEye = () => V(foot.pos.x, foot.pos.y + FOOT.EYE, foot.pos.z);
// the right hand, where throws leave from: clear of the body, a little ahead
function footHand() { return footEye().addScaledVector(footRight(), .42).addScaledVector(footDir(), .75).add(V(0, -.28, 0)); }
// what is under the crosshair: { p, n, obj }. In third person the camera is behind the character, so anything
// between the camera and the character's head is skipped.
function footAim() {
  ndc.set(0, 0); raycaster.setFromCamera(ndc, camera);
  const skip = foot.fp ? 0 : camera.position.distanceTo(footEye()) + .15;
  const hits = raycaster.intersectObjects([...pickables(), pad, groundMesh], false);
  for (const h of hits) {
    if (h.distance < skip) continue;
    const ho = objFromHit(h); let n = V(0, 1, 0);
    if (ho && h.face) { const q = ho.body.quaternion; n = h.face.normal.clone().applyQuaternion(new THREE.Quaternion(q.x, q.y, q.z, q.w)); }
    return { p: h.point.clone(), n, obj: ho };
  }
  return { p: raycaster.ray.at(60, V(0, 0, 0)), n: null, obj: null };
}

// ---------- the character you see ----------
// A blocky figure, feet at the group's origin, facing -z, built from the character's parts (see FOOT_PARTS in the
// character creator): build, head, face, hair or hat, pack, and four colours.
const FOOT_DEF = { name: 'Rook', build: 'regular', head: 'cube', face: 'grin', hair: 'hardhat', pack: 'belt', skin: 0xe0a877, top: 0xf2762e, legs: 0x2f3b52, accent: 0xffd23f };
const FOOT_HEADS = { cube: [.36, .36, .36], round: [.4, .4, .4], tall: [.32, .46, .32], wide: [.48, .32, .36] };
function footFaceTex(face) {
  return canvasTex(64, 64, c => {
    const eye = (x, y, w = 9, h = 11, col = '#1c2230') => { c.fillStyle = col; c.fillRect(x - w / 2, y - h / 2, w, h); };
    c.lineCap = 'round'; c.strokeStyle = '#1c2230'; c.lineWidth = 4;
    if (face === 'shades') { c.fillStyle = '#12161f'; c.fillRect(8, 20, 48, 13); c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(13, 22, 9, 3); c.fillRect(38, 22, 9, 3); }
    else if (face === 'visor') { c.fillStyle = '#39d0e6'; c.fillRect(6, 17, 52, 17); c.fillStyle = 'rgba(255,255,255,.5)'; c.fillRect(10, 20, 18, 4); }
    else if (face === 'robot') { eye(20, 26, 12, 12, '#39d0e6'); eye(44, 26, 12, 12, '#39d0e6'); }
    else if (face === 'patch') { eye(20, 26, 15, 15, '#12161f'); c.beginPath(); c.moveTo(0, 14); c.lineTo(64, 22); c.stroke(); eye(44, 26); }
    else { eye(20, 26); eye(44, 26); if (face === 'serious') { c.beginPath(); c.moveTo(12, 15); c.lineTo(27, 19); c.moveTo(52, 15); c.lineTo(37, 19); c.stroke(); } }
    c.beginPath();
    if (face === 'grin') { c.arc(32, 40, 13, .15 * Math.PI, .85 * Math.PI); c.stroke(); }
    else if (face === 'serious' || face === 'patch' || face === 'shades') { c.moveTo(22, 48); c.lineTo(42, 48); c.stroke(); }
    else if (face === 'moustache') { c.strokeStyle = '#4a2f1a'; c.lineWidth = 7; c.arc(23, 47, 9, 1.1 * Math.PI, 1.95 * Math.PI); c.stroke(); c.beginPath(); c.arc(41, 47, 9, 1.05 * Math.PI, 1.9 * Math.PI); c.stroke(); }
    else if (face === 'robot') { c.lineWidth = 2; for (let x = 20; x <= 44; x += 6) { c.moveTo(x, 43); c.lineTo(x, 53); } c.rect(18, 43, 28, 10); c.stroke(); }
    else if (face === 'plain') { c.arc(32, 44, 8, .2 * Math.PI, .8 * Math.PI); c.stroke(); }
  });
}
function footRig(def0 = FOOT_DEF) {
  const def = { ...FOOT_DEF, ...def0 }, g = new THREE.Group();
  const mat = (col, o = {}) => stdMat(col, { roughness: .7, ...o }), mesh = (geo, col, o) => { const m = new THREE.Mesh(geo, mat(col, o)); m.castShadow = true; return m; };
  const box = (w, h, d, col, o) => mesh(new THREE.BoxGeometry(w, h, d), col, o);
  const wide = def.build === 'stocky' ? 1.22 : def.build === 'slim' ? .86 : 1, tall = def.build === 'tall' ? 1.08 : def.build === 'stocky' ? .96 : 1;
  const hip = .78 * tall, sh = 1.36 * tall, tw = .5 * wide, td = .28 * wide;
  const torso = new THREE.Group(); torso.position.y = hip; g.add(torso);   // (pivots at the hips, so it can lean into a run)
  const chest = box(tw, sh - hip + .04, td, def.top); chest.position.y = (sh - hip) / 2; torso.add(chest);
  // head
  const [hw, hh, hd] = FOOT_HEADS[def.head] || FOOT_HEADS.cube, head = new THREE.Group(); head.position.y = sh + .06; g.add(head);
  const skull = def.head === 'round' ? mesh(new THREE.SphereGeometry(hw / 2, 18, 14), def.skin) : box(hw, hh, hd, def.skin); skull.position.y = hh / 2; head.add(skull);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(hw * .92, hh * .92), new THREE.MeshBasicMaterial({ map: footFaceTex(def.face), transparent: true, depthWrite: false }));
  face.position.set(0, hh / 2, -(hd / 2 + (def.head === 'round' ? .012 : .004))); face.rotation.y = Math.PI; head.add(face);
  // hair or hat (accent colour)
  const A = def.accent, top = hh, put = (m, x, y, z) => { m.position.set(x, y, z); head.add(m); return m; };
  if (def.hair === 'short') { put(box(hw + .04, .1, hd + .04, A), 0, top + .03, 0); put(box(hw + .04, hh * .45, .05, A), 0, top - hh * .2, hd / 2 + .01); }
  else if (def.hair === 'spiky') { for (let i = 0; i < 5; i++) put(mesh(new THREE.ConeGeometry(.07, .2, 6), A), (i - 2) * hw * .2, top + .08, (i % 2 ? .06 : -.05)); put(box(hw + .03, .05, hd + .03, A), 0, top + .01, 0); }
  else if (def.hair === 'long') { put(box(hw + .05, .1, hd + .05, A), 0, top + .03, 0); put(box(hw + .05, hh + .3, .07, A), 0, top - (hh + .3) / 2 + .06, hd / 2 + .02); }
  else if (def.hair === 'bun') { put(box(hw + .04, .08, hd + .04, A), 0, top + .02, 0); put(mesh(new THREE.SphereGeometry(.11, 12, 10), A), 0, top + .06, hd / 2 - .02); }
  else if (def.hair === 'hardhat') { const dome = put(mesh(new THREE.SphereGeometry(Math.max(hw, hd) * .62, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), A, { roughness: .4 }), 0, top - .04, 0); dome.scale.y = .8; put(mesh(new THREE.CylinderGeometry(Math.max(hw, hd) * .78, Math.max(hw, hd) * .78, .03, 18), A, { roughness: .4 }), 0, top - .03, -.04); }
  else if (def.hair === 'cap') { put(box(hw + .04, .12, hd + .04, A), 0, top + .03, 0); put(box(hw * .8, .03, .18, A), 0, top - .02, -(hd / 2 + .1)); }
  else if (def.hair === 'beanie') { const b = put(mesh(new THREE.SphereGeometry(Math.max(hw, hd) * .6, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), A), 0, top - .08, 0); b.scale.y = 1.15; put(mesh(new THREE.SphereGeometry(.06, 8, 8), 0xf4f1e8), 0, top + .2, 0); }
  else if (def.hair === 'helmet') { put(box(hw + .08, hh * .62, hd + .08, A, { metalness: .5, roughness: .4 }), 0, top - hh * .25, .02); put(box(hw + .1, .05, .04, 0x23262d), 0, top - hh * .55, -(hd / 2 + .04)); }
  else if (def.hair === 'crown') { put(mesh(new THREE.CylinderGeometry(hw * .5, hw * .5, .1, 12, 1, true), 0xffd23f, { metalness: .8, roughness: .3, side: THREE.DoubleSide }), 0, top + .05, 0); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; put(mesh(new THREE.ConeGeometry(.045, .12, 4), 0xffd23f, { metalness: .8, roughness: .3 }), Math.cos(a) * hw * .5, top + .15, Math.sin(a) * hw * .5); } }
  // pack, on the back (+z)
  const back = (m, x, y, z) => { m.position.set(x, y, z); torso.add(m); return m; }, mid = (sh - hip) / 2;
  if (def.pack === 'backpack') { back(box(tw * .8, (sh - hip) * .75, .18, A), 0, mid, td / 2 + .09); back(box(tw * .5, .14, .08, 0x23262d), 0, mid - .12, td / 2 + .2); }
  else if (def.pack === 'belt') { back(box(tw + .05, .09, td + .05, 0x5a3b1c), 0, .06, 0); back(box(.12, .14, .08, 0x8a5a2b), -tw * .32, .02, -(td / 2 + .04)); back(box(.1, .12, .08, 0x8a5a2b), tw * .34, .02, td / 2 + .04); }
  else if (def.pack === 'tank') { for (const x of [-.1, .1]) { back(mesh(new THREE.CylinderGeometry(.075, .075, (sh - hip) * .8, 10), 0x8b939c, { metalness: .6, roughness: .35 }), x, mid, td / 2 + .08); back(mesh(new THREE.SphereGeometry(.075, 10, 8), A), x, mid + (sh - hip) * .4, td / 2 + .08); } }
  else if (def.pack === 'cape') { const c = back(box(tw * 1.05, sh - hip + .35, .03, A), 0, mid - .15, td / 2 + .06); c.rotation.x = .12; }
  // arms and legs, each on a pivot at the shoulder or hip
  const limb = (x, y, w, len, col, tip) => { const pv = new THREE.Group(); pv.position.set(x, y, 0); const m = box(w, len, w, col); m.position.y = -len / 2; pv.add(m);
    const t = box(w * 1.06, w * .9, w * 1.06, tip); t.position.y = -len + w * .3; pv.add(t); g.add(pv); return pv; };
  const armL = limb(-tw / 2 - .09, sh - .04, .15, .58 * tall, def.top, def.skin), armR = limb(tw / 2 + .09, sh - .04, .15, .58 * tall, def.top, def.skin);
  const legL = limb(-.13 * wide, hip, .19, hip, def.legs, 0x23262d), legR = limb(.13 * wide, hip, .19, hip, def.legs, 0x23262d);
  // the hammer, held in the right hand (shown while slot 1 is selected)
  const ham = new THREE.Group(); { const h = mesh(new THREE.CylinderGeometry(.03, .035, .85, 8), 0x8a5a2b); h.position.y = .2; ham.add(h);
    const hd2 = box(.34, .2, .2, 0x5b6470, { metalness: .7, roughness: .35 }); hd2.position.y = .62; ham.add(hd2); }
  ham.position.y = -.56 * tall; ham.rotation.x = -Math.PI / 2; armR.add(ham);
  return { g, torso, head, armL, armR, legL, legR, ham, def, phase: 0, lean: 0 };
}
function footRigDrop(r) { if (!r) return; if (r.g.parent) r.g.parent.remove(r.g); r.g.traverse(m => { if (m.geometry) m.geometry.dispose(); if (m.material) { if (m.material.map) m.material.map.dispose(); m.material.dispose(); } }); }
function footAnimate(dt, speed, air) {
  const r = foot.rig, k = Math.min(1, speed / FOOT.WALK), run = Math.min(1, Math.max(0, (speed - FOOT.WALK) / (FOOT.RUN - FOOT.WALK)));
  r.phase += dt * (5.5 + 4.5 * run) * (speed > .3 ? 1 : 0);
  const sw = air ? .35 : Math.sin(r.phase) * (.75 + .25 * run) * k;
  r.legL.rotation.x = sw; r.legR.rotation.x = air ? -.5 : -sw;
  r.armL.rotation.x = air ? -2.4 : -sw * .8; let armR = air ? -2.4 : sw * .8;
  r.lean += ((air ? 0 : .22 * run) - r.lean) * Math.min(1, dt * 10); r.torso.rotation.x = -r.lean; r.head.position.z = -r.lean * .5; r.armL.position.z = r.armR.position.z = -r.lean * .45;
  r.g.position.y = foot.ry + (air ? 0 : Math.abs(Math.sin(r.phase)) * .05 * k);
  // the right arm: carrying the hammer, swinging it, or throwing
  const a = foot.act, ham = footSlots()[foot.slot] === 'hammer'; r.ham.visible = ham && !foot.fp;
  if (ham && !a) armR = Math.min(armR, -.35);
  if (a) { const t = a.t / FOOT.SWING; armR = a.kind === 'swing' ? (t < .44 ? -2.9 + t / .44 * 2.6 : -.3 - (t - .44) * .6) : (t < .3 ? -2.6 * (t / .3) : -2.6 + (t - .3) / .7 * 2.4); }
  r.armR.rotation.x = armR;
  r.head.rotation.x = clamp(-foot.pitch * .6, -.6, .6);
}

// ---------- in and out ----------
// where to walk in: outside the build, 6 m off its +z side, facing it
function footDoor() {
  let lo = 1e9, hi = -1e9, far = -1e9, n = 0;
  for (const o of objs) { if (o.gone || o.type !== 'block') continue; const p = o.body.position; n++; if (p.x < lo) lo = p.x; if (p.x > hi) hi = p.x; if (p.z > far) far = p.z; }
  return n ? [(lo + hi) / 2, far + 6] : [0, 6];
}
function footStart() {
  if (foot) return true;
  if (!footCan()) { toast('Walk in from Free Play, in Smash mode', 'warn'); return false; }
  const [sx, sz] = footDoor();
  foot = { yaw: 0, pitch: -.08, fp: !!footSave().fp, pos: V(sx, 0, sz), ry: 0, start: V(sx, 0, sz), slot: 0, dist: FOOT.BOOM, keys: {}, stick: null, look: null, pad: V(0, 0, 0), jump: false, hold: 0, act: null, speed: 0, face: 0, stride: 0, fell: 0, wasAir: false, held: null, heldKey: null, cost: { ms: 0, n: 0 },
    rig: footRig(footChar()), saved: { theta: cam.tTheta, el: cam.tEl, r: cam.tR, target: cam.target.clone() } };
  scene.add(foot.rig.g); foot.rig.g.position.copy(foot.pos);
  P.chrStart(sx, FOOT.HH + FOOT.R + .05, sz, FOOT.R, FOOT.HH);
  follow = null; homeTarget = null; aim = null; drag = null; pointers.clear();
  document.body.classList.add('foot'); footHud(); updateDetonate();
  logAct('foot start'); track('foot_start');
  tipOnce('foot', matchMedia('(pointer:coarse)').matches ? 'Left thumb moves, right thumb looks. Tap a slot to pick a weapon.' : 'WASD to move, mouse to look, click to fire, 1–6 for weapons, V for the camera.');
  return true;
}
function footEnd() {
  if (!foot) return;
  const f = foot; foot = null;
  P.chrEnd(); if (f.held && f.held.parent) f.held.parent.remove(f.held); footRigDrop(f.rig); if (document.pointerLockElement) try { document.exitPointerLock(); } catch (e) {}
  document.body.classList.remove('foot'); footClosePick(); footMakerClose();
  cam.tTheta = cam.theta = f.saved.theta; cam.tEl = cam.el = f.saved.el; cam.tR = cam.r = f.saved.r; cam.target.copy(f.saved.target); cam.tTarget = null;
  camera.up.set(0, 1, 0); logAct('foot end'); if (mode === 'throw') buildUI(); updateDetonate();
}

// ---------- every frame ----------
// before the physics: tell the engine where the character wants to go and where the camera would like to sit
function footPre() {
  const f = foot, k = f.keys;
  if (f.rehome && performance.now() > f.rehome) { f.rehome = 0; const [x, z] = footDoor(); f.start.set(x, 0, z); f.yaw = 0; P.chrStart(x, FOOT.HH + FOOT.R + .05, z, FOOT.R, FOOT.HH); }
  let sx = (k.d || k.arrowright ? 1 : 0) - (k.a || k.arrowleft ? 1 : 0), sy = (k.w || k.arrowup ? 1 : 0) - (k.s || k.arrowdown ? 1 : 0);
  if (sx || sy) { const L = Math.hypot(sx, sy); sx /= L; sy /= L; if (k.shift) { sx *= .55; sy *= .55; } } else { sx = f.pad.x; sy = f.pad.y; }
  const mag = Math.min(1, Math.hypot(sx, sy)), speed = mag >= .85 ? FOOT.RUN : FOOT.WALK * Math.min(1, mag / .5);
  const fw = footFwd(), rt = footRight(), L = mag || 1, wx = (rt.x * sx + fw.x * sy) / L * speed, wz = (rt.z * sx + fw.z * sy) / L * speed;
  f.want = mag > .05 ? Math.atan2(-wx, -wz) : null; f.speed = mag > .05 ? speed : 0;
  P.chrSet(wx, wz, f.jump || k[' ']); f.jump = false;
  // the camera's line: from the head back to where the camera wants to be
  if (!f.fp) { const c = rt.multiplyScalar(.55).add(V(0, .1, 0)).addScaledVector(footDir(), -FOOT.BOOM), len = c.length();
    P.chrCam(0, FOOT.EYE - .15 - (FOOT.HH + FOOT.R), 0, c.x / len, c.y / len, c.z / len, len); }
  // sleeping blocks around the character join the simulation, so it has something to stand on and walk into
  const p = P.chr.pos; activateNear({ lowerBound: { x: p.x - 1, y: p.y - 1.4, z: p.z - 1 }, upperBound: { x: p.x + 1, y: p.y + 1.4, z: p.z + 1 } }, 1.2);
}
// after the physics: where it ended up, how it looks, what its arm is doing
function footPost(dt) {
  const f = foot, c = P.chr, a = c._step === P.stepNo ? physAlpha : 1, base = FOOT.HH + FOOT.R;
  f.pos.set(c.prev.x + (c.pos.x - c.prev.x) * a, c.prev.y + (c.pos.y - c.prev.y) * a - base, c.prev.z + (c.pos.z - c.prev.z) * a);
  if (f.pos.y < -6 || Math.abs(f.pos.x) > 180 || Math.abs(f.pos.z) > 180) { P.chrStart(f.start.x, base + .05, f.start.z, FOOT.R, FOOT.HH); f.pos.copy(f.start); f.ry = 0; toast('Back to where you walked in'); }
  // stepping up a block is instant for the capsule; the figure and the camera rise over a moment
  f.ry += (f.pos.y - f.ry) * Math.min(1, dt * (f.pos.y > f.ry ? 16 : 30)); if (Math.abs(f.pos.y - f.ry) > 2.5) f.ry = f.pos.y;
  const aiming = f.act || f.hold, want = aiming || f.fp ? f.yaw : f.want;
  if (want != null) { let d = want - f.face; d = Math.atan2(Math.sin(d), Math.cos(d)); f.face += d * Math.min(1, dt * 14); }
  f.rig.g.position.set(f.pos.x, f.ry, f.pos.z); f.rig.g.rotation.y = f.face; f.rig.g.visible = !f.fp;
  if (f.act) { f.act.t += dt; if (f.act.kind === 'swing' && !f.act.done && f.act.t >= FOOT.HIT) { f.act.done = true; footHammerLand(); } if (f.act.t >= FOOT.SWING) f.act = null; }
  const air = !c.grounded && Math.abs(c.vy) > 1.5;
  footAnimate(dt, f.speed, air); footHeldPlace();
  // footsteps while moving on the ground, and a thump with dust on landing from a drop
  if (c.grounded && f.speed > .5) { f.stride += dt * f.speed; if (f.stride > 1.9) { f.stride = 0; snd.place(); if (f.speed > FOOT.WALK + .5 && dustBudget > 0) spawnP(f.pos.x, f.ry + .05, f.pos.z, rand(-.6, .6), rand(.3, 1), rand(-.6, .6), .5, [.8, .76, .68], .12, -2, 0); } }
  if (c.grounded && f.wasAir && f.fell < -9) { snd.thud(Math.min(1, -f.fell / 22)); shake = Math.max(shake, Math.min(.3, -f.fell / 80)); haptic(10); for (let i = 0; i < 6; i++) spawnP(f.pos.x, f.ry + .05, f.pos.z, rand(-2, 2), rand(.3, 1.2), rand(-2, 2), .55, [.8, .76, .68], .14, -2, 0); }
  if (!c.grounded) f.fell = Math.min(f.fell, c.vy); else f.fell = 0; f.wasAir = !c.grounded;
  if (f.hold && footSlots()[f.slot] !== 'hammer') $('footCross').style.setProperty('--p', footCharge().toFixed(3)); else if (f.crossP) $('footCross').style.setProperty('--p', 0);
  f.crossP = !!f.hold;
}
// the camera: over the right shoulder (pulled in when something stands behind), or at the eyes
function footCamera(dt) {
  const f = foot, d = footDir(), head = V(f.pos.x, f.ry + FOOT.EYE - .15, f.pos.z);
  if (f.fp) camera.position.set(f.pos.x, f.ry + FOOT.EYE, f.pos.z).addScaledVector(d, .12);
  else {
    const want = footRight().multiplyScalar(.55).add(V(0, .1, 0)).addScaledVector(d, -FOOT.BOOM), len = want.length();
    const clear = clamp((P.chr.clear == null ? len : P.chr.clear) - .3, .35, len);
    f.dist = clear < f.dist ? clear : f.dist + (clear - f.dist) * Math.min(1, dt * 6);
    camera.position.copy(head).addScaledVector(want, f.dist / len);
  }
  camera.up.set(0, 1, 0); camera.lookAt(camera.position.x + d.x, camera.position.y + d.y, camera.position.z + d.z);
  cam.target.set(f.pos.x, f.ry + 1, f.pos.z);
  if (shake > .01 && SAVE.calm) shake = 0;
  if (shake > .01) { camera.position.x += rand(-1, 1) * shake * .5; camera.position.y += rand(-1, 1) * shake * .5; shake *= Math.pow(.02, dt); }
}
// a blast near the character shoves it (the engine's controller ignores forces, so the game adds the knock)
function footBlast(c, power) {
  if (!foot) return;
  const p = foot.pos, dx = p.x - c.x, dy = p.y + 1 - c.y, dz = p.z - c.z, d = Math.hypot(dx, dy, dz), R = 3 + 4 * Math.min(3, power); if (d > R) return;
  const k = (1 - d / R) * (5 + 7 * Math.min(3, power)) / (d || 1);   // speed along the line from the blast, strongest up close
  P.chrKick(dx * k, Math.max(2, dy * k) + 2.5 * (1 - d / R), dz * k); shake = Math.max(shake, .5 * (1 - d / R));
}
const footNear = (p, r) => !!foot && Math.abs(p.x - foot.pos.x) < r && Math.abs(p.z - foot.pos.z) < r && Math.abs(p.y - foot.pos.y - 1) < r + 1;

// ---------- weapons in hand ----------
const footCharge = () => { const t = clamp((performance.now() - foot.hold) / CHARGE_MS, 0, 1); return 1 - (1 - t) * (1 - t); };
function footSelect(i) { if (!foot || i < 0 || i >= FOOT_SLOTS.length) return; foot.slot = i; foot.hold = 0; footHudSlots(); footHeld(); snd.tink(1); }
// what the character is carrying: the selected weapon, small, in its right hand (or at the bottom right of the view in first person)
function footHeld() {
  const f = foot; if (f.held) { if (f.held.parent) f.held.parent.remove(f.held); f.held = null; }
  const key = footSlots()[f.slot]; f.heldKey = key; if (key === 'hammer') return;
  try { f.held = makeProjMesh(key, .55); f.held.traverse(m => { m.castShadow = false; }); } catch (e) { f.held = null; return; }
  f.held.userData.s = f.held.scale.x;
}
function footHeldPlace() {
  const f = foot; if (f.heldKey !== footSlots()[f.slot]) footHeld();
  if (!f.held) return;
  const hide = f.act && f.act.kind === 'throw' && f.act.t > .12;   // it has just left the hand
  if (f.fp) { if (f.held.parent !== scene) scene.add(f.held); const d = footDir(), up = V(0, 1, 0), rt = footRight();
    const th = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * .9, hw = th * camera.aspect;   // half the view's height and width, 0.9 m out
    f.held.position.copy(camera.position).addScaledVector(d, .9).addScaledVector(rt, hw * .58).addScaledVector(up, -th * (.5 + (f.hold ? footCharge() * .08 : 0))); f.held.scale.setScalar(f.held.userData.s * clamp(hw * .8, .1, .34)); }
  else { if (f.held.parent !== f.rig.armR) { f.rig.armR.add(f.held); f.held.position.set(0, -.66, -.02); f.held.scale.setScalar(f.held.userData.s * .7); } }
  f.held.visible = !hide;
}
// fire the selected slot at the crosshair. pw: 0..1 charge (a tap is 0.6)
function footFire(pw = .6) {
  if (!foot || paused) return false;
  const key = footSlots()[foot.slot]; if (key === 'hammer') return footSwing();
  if (foot.act) return false;
  const t = footAim(), ld = labOf(key);
  if (ld && ld.delivery === 'placed' && t.p.distanceTo(footEye()) > FOOT.PLACE) { toast('Too far to place a charge: get within 5 m', 'warn'); return false; }
  curProj = key; foot.act = { kind: 'throw', t: 0 };
  const { vel } = solveVelocity(launchOrigin(), t.p, MIN_SPEED + (MAX_SPEED - MIN_SPEED) * pw);
  throwProj(vel, t.p, pw); updateDetonate(); return true;
}
function footSwing() { if (!foot || foot.act) return false; foot.act = { kind: 'swing', t: 0, done: false }; snd.whoosh(); return true; }
// the hammer lands: the block under the crosshair, if it is within reach
function footHammerLand() {
  const t = footAim(), q = t.obj;
  if (!q || q.gone || q.type !== 'block' || t.p.distanceTo(footEye()) > FOOT.REACH) return;
  footHammer(q, footDir(), t.p);
}
function footHammer(q, d, at) {
  const need = !breaksOn() ? 0 : HAMMER[q.mat] == null ? 2 : HAMMER[q.mat]; q.ham = (q.ham || 0) + 1;
  const rgb = HAM_DUST[q.mat] || [.75, .75, .72], col = { r: rgb[0], g: rgb[1], b: rgb[2] };
  for (let i = 0; i < 7; i++) spawnP(at.x, at.y, at.z, -d.x * 2 + rand(-2, 2), rand(.5, 3.5), -d.z * 2 + rand(-2, 2), .45, [col.r, col.g, col.b], .09, -9, 0);
  shake = Math.max(shake, .12); haptic(12); if (q.mat === 'glass' || q.mat === 'ice' || q.mat === 'crystal') snd.tink(2); else snd.thud ? snd.thud(.7) : snd.tink(1);
  activate(q);
  if (need && (q.ham >= need || q.chunk)) {   // it breaks
    if (q.breakable) pendingBreak.add(q); else if (canFracture(q) && chunkCount < DX_CHUNK_MAX) pendingFracture.add(q); else vaporize(q, [col.r, col.g, col.b], 5);
    track('foot_break'); return;
  }
  // not yet: it and its neighbours are shoved away (a standing mega-build block stays put until it breaks)
  if (q.body.pinned || !q.body.inWorld) return;
  for (const o of nearObjs(q.body.position, 1.15, x => x.type === 'block' && !x.body.pinned)) { const m = o.body.mass * (o === q ? 2.4 : 1); activate(o); o.body.applyImpulse(new V3(d.x * m, .8 * m, d.z * m), null, true); }
}

// ---------- controls ----------
function footPointerDown(e) {
  const f = foot;
  if (e.pointerType === 'mouse') { if (document.pointerLockElement !== cv) { try { cv.requestPointerLock(); } catch (er) {} if (!navigator.webdriver) return; } if (e.button === 0) footFireDown(); return; }
  if (e.clientX < innerWidth * .45 && !f.stick) { f.stick = { id: e.pointerId, ox: e.clientX, oy: e.clientY }; footStickDraw(e.clientX, e.clientY); }
  else if (!f.look) f.look = { id: e.pointerId, x: e.clientX, y: e.clientY };
}
function footPointerMove(e) {
  const f = foot;
  if (f.stick && e.pointerId === f.stick.id) { const dx = e.clientX - f.stick.ox, dy = e.clientY - f.stick.oy, L = Math.hypot(dx, dy), m = Math.min(1, L / 56); f.pad.set(L ? dx / L * m : 0, L ? -dy / L * m : 0, 0); footStickDraw(e.clientX, e.clientY); }
  else if (f.look && e.pointerId === f.look.id) { footTurn(e.clientX - f.look.x, e.clientY - f.look.y, .0052); f.look.x = e.clientX; f.look.y = e.clientY; }
}
function footPointerUp(e) {
  const f = foot;
  if (e.pointerType === 'mouse') { if (e.button === 0) footFireUp(); return; }
  if (f.stick && e.pointerId === f.stick.id) { f.stick = null; f.pad.set(0, 0, 0); $('footStick').classList.remove('on'); }
  if (f.look && e.pointerId === f.look.id) f.look = null;
}
function footTurn(dx, dy, k) { foot.yaw -= dx * k; foot.pitch = clamp(foot.pitch - dy * k * .8, -1.4, 1.4); }
function footStickDraw(x, y) { const s = $('footStick'), f = foot.stick; s.classList.add('on'); s.style.left = f.ox + 'px'; s.style.top = f.oy + 'px';
  const dx = x - f.ox, dy = y - f.oy, L = Math.hypot(dx, dy) || 1, m = Math.min(56, L); s.firstElementChild.style.transform = `translate(${dx / L * m}px,${dy / L * m}px)`; }
function footFireDown() { if (!foot) return; if (footSlots()[foot.slot] === 'hammer') { footSwing(); return; } foot.hold = performance.now(); }
function footFireUp() { if (!foot || !foot.hold) return; const held = performance.now() - foot.hold, pw = held < 180 ? .6 : footCharge(); foot.hold = 0; footFire(pw); }
document.addEventListener('mousemove', e => { if (foot && document.pointerLockElement === cv) footTurn(e.movementX, e.movementY, .0024); });
addEventListener('keydown', e => {
  if (!foot || e.target.tagName === 'INPUT' || document.querySelector('.dialog.open')) return;
  const k = e.key.toLowerCase();
  if (k === 'escape') { e.stopImmediatePropagation(); if ($('footPick')) footClosePick(); else if (!document.pointerLockElement) footEnd(); return; }   // (Esc leaves; it does not also open the pause menu)
  if (k >= '1' && k <= '6') { footSelect(+k - 1); return; }
  if (k === 'v') { footToggleCam(); return; }
  if (k === ' ' || k.startsWith('arrow')) e.preventDefault();
  if (k === ' ' && !e.repeat) foot.jump = true;   // (latched: a quick tap between two frames still jumps)
  foot.keys[k] = true;
});
addEventListener('keyup', e => { if (foot) foot.keys[e.key.toLowerCase()] = false; });
addEventListener('blur', () => { if (foot) { foot.keys = {}; foot.hold = 0; } });
function footToggleCam() { if (!foot) return; foot.fp = !foot.fp; footSave().fp = foot.fp; persist(); foot.dist = FOOT.BOOM; $('footCam').classList.toggle('on', foot.fp); }

// ---------- the buttons ----------
function footHud() {
  let h = $('footHud');
  if (!h) {
    h = document.createElement('div'); h.id = 'footHud';
    h.innerHTML = '<div id="footCross" aria-hidden="true"></div><div id="footStick" aria-hidden="true"><i></i></div><div id="footSlots" role="toolbar" aria-label="Weapons"></div>';
    const btn = (id, icon, label, cls = 'iconbtn') => { const b = mkBtn(icon, '', null, { cls, aria: label, title: label }); b.id = id; h.appendChild(b); return b; };
    btn('footLeave', 'LogOut', 'Leave: back to Free Play').onclick = footEnd;
    btn('footCam', 'Eye', 'Switch between first and third person').onclick = footToggleCam;
    btn('footWho', 'UserRound', 'Your character: change how it looks').onclick = () => footMaker();
    const jump = btn('footJump', 'ArrowBigUp', 'Jump', 'footbtn'); jump.addEventListener('pointerdown', e => { e.preventDefault(); if (foot) foot.jump = true; });
    // Fire: press and hold to charge a throw; dragging while held still turns the view, so the right thumb never has to let go
    const fire = btn('footFire', 'Crosshair', 'Fire', 'footbtn'); let last = null;
    fire.addEventListener('pointerdown', e => { e.preventDefault(); try { fire.setPointerCapture(e.pointerId); } catch (er) {} last = { x: e.clientX, y: e.clientY }; footFireDown(); });
    fire.addEventListener('pointermove', e => { if (last && foot) { footTurn(e.clientX - last.x, e.clientY - last.y, .0052); last = { x: e.clientX, y: e.clientY }; } });
    for (const ev of ['pointerup', 'pointercancel']) fire.addEventListener(ev, () => { last = null; if (ev === 'pointerup') footFireUp(); else if (foot) foot.hold = 0; });
    document.body.appendChild(h);
  }
  $('footCam').classList.toggle('on', foot.fp); footHudSlots();
}
function footHudSlots() {
  const S = $('footSlots'); if (!S || !foot) return; S.innerHTML = '';
  footSlots().forEach((key, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'footslot' + (i === foot.slot ? ' on' : ''); b.dataset.i = i; b.dataset.key = key;
    const name = key === 'hammer' ? 'Sledgehammer' : PROJ[key].label; b.setAttribute('aria-label', `Slot ${i + 1}: ${name}`); b.setAttribute('aria-pressed', i === foot.slot);
    if (key === 'hammer') b.innerHTML = ico('Hammer'); else b.appendChild(iconFor(key, 'throw'));
    const n = document.createElement('small'); n.textContent = i + 1; b.appendChild(n);
    b.onclick = () => { if (i === foot.slot && i > 0) footPick(i); else footSelect(i); };
    S.appendChild(b);
  });
}
// change what a slot holds: every weapon you have, My bombs included
function footClosePick() { const p = $('footPick'); if (p) p.remove(); }
function footPick(i) {
  footClosePick(); if (document.pointerLockElement) try { document.exitPointerLock(); } catch (e) {}
  const p = document.createElement('div'); p.id = 'footPick'; p.setAttribute('role', 'dialog'); p.setAttribute('aria-label', `Choose a weapon for slot ${i + 1}`);
  p.innerHTML = `<div class="fphead"><b>Slot ${i + 1}</b><small>Any weapon you have, and the bombs you designed.</small></div><div class="fpgrid"></div>`;
  const G = p.querySelector('.fpgrid'), cur = footSlots()[i];
  for (const key of Object.keys(PROJ)) { if (PROJ[key].hidden || isLocked(key)) continue;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'fpitem' + (key === cur ? ' on' : ''); b.dataset.key = key; b.appendChild(iconFor(key, 'throw'));
    const l = document.createElement('span'); l.textContent = PROJ[key].label; b.appendChild(l);
    b.onclick = () => { footSave().slots[i] = key; persist(); footClosePick(); footSelect(i); }; G.appendChild(b); }
  p.appendChild(mkBtn('X', 'Close', footClosePick, { cls: 'btn secondary' }));
  document.body.appendChild(p);
}
