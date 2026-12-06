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
// A blocky figure, feet at the group's origin, facing -z. def: { build, colours: { skin, top, legs, accent } } (the
// character creator adds head, face, hair and pack).
const FOOT_DEF = { name: 'Rook', build: 'regular', head: 'cube', face: 'grin', hair: 'hardhat', pack: 'belt', skin: 0xe0a877, top: 0xf2762e, legs: 0x2f3b52, accent: 0xffd23f };
function footRig(def = FOOT_DEF) {
  const g = new THREE.Group(), box = (w, h, d, col, o = {}) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), stdMat(col, { roughness: .7, ...o })); m.castShadow = true; return m; };
  const wide = def.build === 'stocky' ? 1.22 : def.build === 'slim' ? .86 : 1, tall = def.build === 'tall' ? 1.08 : def.build === 'stocky' ? .96 : 1;
  const hip = .78 * tall, sh = 1.36 * tall;
  const torso = box(.5 * wide, sh - hip + .04, .28 * wide, def.top); torso.position.y = (hip + sh) / 2; g.add(torso);
  const head = new THREE.Group(); head.position.y = sh + .06; g.add(head);
  const skull = box(.36, .36, .36, def.skin); skull.position.y = .18; head.add(skull);
  const limb = (x, y, w, len, col, tip) => { const pv = new THREE.Group(); pv.position.set(x, y, 0); const m = box(w, len, w, col); m.position.y = -len / 2; pv.add(m);
    if (tip != null) { const t = box(w * 1.06, w * .9, w * 1.06, tip); t.position.y = -len + w * .3; pv.add(t); } g.add(pv); return pv; };
  const armL = limb(-.25 * wide - .09, sh - .04, .15, .58 * tall, def.top, def.skin), armR = limb(.25 * wide + .09, sh - .04, .15, .58 * tall, def.top, def.skin);
  const legL = limb(-.13 * wide, hip, .19, hip, def.legs, 0x23262d), legR = limb(.13 * wide, hip, .19, hip, def.legs, 0x23262d);
  // the hammer, held in the right hand (shown while slot 1 is selected)
  const ham = new THREE.Group(); { const h = new THREE.Mesh(new THREE.CylinderGeometry(.03, .035, .85, 8), stdMat(0x8a5a2b)); h.position.y = .2; ham.add(h);
    const hd = box(.34, .2, .2, 0x5b6470, { metalness: .7, roughness: .35 }); hd.position.y = .62; ham.add(hd); }
  ham.position.y = -.56 * tall; ham.rotation.x = -Math.PI / 2; armR.add(ham);
  return { g, torso, head, armL, armR, legL, legR, ham, def, phase: 0, lean: 0 };
}
function footRigDrop(r) { if (!r) return; scene.remove(r.g); r.g.traverse(m => { if (m.geometry) m.geometry.dispose(); if (m.material) m.material.dispose(); }); }
function footAnimate(dt, speed, air) {
  const r = foot.rig, k = Math.min(1, speed / FOOT.WALK), run = Math.min(1, Math.max(0, (speed - FOOT.WALK) / (FOOT.RUN - FOOT.WALK)));
  r.phase += dt * (5.5 + 4.5 * run) * (speed > .3 ? 1 : 0);
  const sw = air ? .35 : Math.sin(r.phase) * (.75 + .25 * run) * k;
  r.legL.rotation.x = sw; r.legR.rotation.x = air ? -.5 : -sw;
  r.armL.rotation.x = air ? -2.4 : -sw * .8; let armR = air ? -2.4 : sw * .8;
  r.lean += ((air ? 0 : .22 * run) - r.lean) * Math.min(1, dt * 10); r.torso.rotation.x = -r.lean; r.head.position.z = -r.lean * .25;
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
  foot = { yaw: 0, pitch: -.08, fp: !!footSave().fp, pos: V(sx, 0, sz), ry: 0, start: V(sx, 0, sz), slot: 0, dist: FOOT.BOOM, keys: {}, stick: null, look: null, pad: V(0, 0, 0), jump: false, hold: 0, act: null, speed: 0, face: 0,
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
  P.chrEnd(); footRigDrop(f.rig); if (document.pointerLockElement) try { document.exitPointerLock(); } catch (e) {}
  document.body.classList.remove('foot'); footClosePick();
  cam.tTheta = cam.theta = f.saved.theta; cam.tEl = cam.el = f.saved.el; cam.tR = cam.r = f.saved.r; cam.target.copy(f.saved.target); cam.tTarget = null;
  camera.up.set(0, 1, 0); logAct('foot end'); if (mode === 'throw') buildUI(); updateDetonate();
}
function footChar() { return FOOT_DEF; }   // (the character creator replaces this with the active saved character)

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
  footAnimate(dt, f.speed, !c.grounded && Math.abs(c.vy) > 1.5);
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
function footSelect(i) { if (!foot || i < 0 || i >= FOOT_SLOTS.length) return; foot.slot = i; foot.hold = 0; footHudSlots(); snd.tink(1); }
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
  const need = HAMMER[q.mat] == null ? 2 : HAMMER[q.mat]; q.ham = (q.ham || 0) + 1;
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
