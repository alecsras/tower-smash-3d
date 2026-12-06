// ================= Bomb runtime: a design goes in, a bomb comes out =================
// bombLaunch(design, ctx, hooks) delivers the bomb, waits on each stage's trigger and fires the stages in order.
// The Bomb Lab and the weapon tray ("My bombs") both fire through here, so a bomb behaves the same in both.
// ctx = { vel, target, o0, dir, flat, pw } (a weapon's fire ctx; flat = the level aim direction).
// hooks = { onStage(i, pos, bomb), onDone(bomb) } (the lab's instruments).
const BOMBS = [];                       // live bombs: armed, in flight, or between stages
const BOMB_MAX = 8, BOMB_FAILSAFE = 8;  // armed at once; seconds before an unfired stage goes off by itself

function bombRemove(b) { if (b.dead) return; b.dead = true; if (b.mesh) { dropMesh(b.mesh); b.mesh = null; } if (b.body && !b.body.gone) removeObj(b.body); b.body = null; const i = BOMBS.indexOf(b); if (i >= 0) BOMBS.splice(i, 1); }
function bombsClear() { for (const b of [...BOMBS]) bombRemove(b); BOMBS.length = 0; WAVES.length = 0; if (typeof updateDetonate === 'function') updateDetonate(); }
const bombsWaiting = () => BOMBS.filter(b => !b.dead && !b.go && labTrigger(b.d, b.stage) === 'remote').length;
// the Detonate button: every bomb waiting on a remote stage fires that stage, a beat apart
function bombDetonateNext() { let n = 0; for (const b of BOMBS) if (!b.dead && !b.go && labTrigger(b.d, b.stage) === 'remote') b.go = simTime + .09 * n++; return n; }

function bombLaunch(d0, ctx, hooks = {}, raw) {
  const d = raw ? d0 : labNorm(d0), kg = labKg(d), r = .2 + Math.min(5, kg) * .06, flat = ctx.flat || flatDir(ctx.dir || V(0, 0, -1));
  if (d.delivery === 'carpet') {   // three bombs in a line along the aim, 3 m apart, sharing the charge
    const part = { ...d, delivery: 'dropped', stages: d.stages.map(s => ({ ...s, kg: s.kg / 3 })) }; let first = null;
    for (let k = -1; k <= 1; k++) { const t = ctx.target.clone().addScaledVector(flat, k * 3), go = () => bombLaunch(part, { ...ctx, target: t, flat }, hooks, true); if (k === -1) first = go(); else later(.12 * (k + 1), go); }
    return first;
  }
  const b = { d, hooks, stage: 0, t0: simTime, lastT: simTime, pos: null, dir: flat.clone(), flat, body: null, mesh: null, tune: TUNE, hit: false, hitObj: null, go: 0, dead: false, moving: false, depth: 0, vel: V(0, 0, 0), thrust: null, ride: null };
  b.sub = !!ctx.sub; b.mine = !!ctx.mine;   // sub: a bomblet or mine thrown out by another bomb (outside the cap of 8)
  while (!b.sub && BOMBS.filter(x => !x.sub).length >= BOMB_MAX) { const old = BOMBS.find(x => !x.sub); stageFire(old, old.stage, true); }   // the ninth bomb sets off the oldest
  const fly = (from, vel, extra = {}, opts = {}) => {
    b.body = spawnBody('labbomb', { kind: 'ball', r }, ctx.mass || (d.delivery === 'sticky' ? 1 + kg * .3 : 10 + kg * 4), from, vel, labBombMesh(d), { onHit(o, other) { const u = other && other.userData; if (u && u.chunk && b.depth > 0 && d.casing === 'nose') { o.hitDone = false; return; }   // a penetrator shrugs off the rubble of what it has just gone through
      b.hit = true; b.hitObj = u && u.type === 'block' && !u.gone ? u : null; }, ...extra }, { ...(ctx.opts || {}), ...opts });
    b.pos = from.clone(); b.moving = true; b.vel.copy(vel); if (vel.lengthSq() > 1) b.dir = vel.clone().normalize();
  };
  b.fly = fly;
  if (d.delivery === 'placed') {
    const toCam = camera.position.clone().sub(ctx.target).normalize(), p = ctx.target.clone().addScaledVector(toCam, .3);
    b.mesh = labBombMesh(d); b.mesh.position.copy(p); b.mesh.lookAt(p.clone().add(flat)); scene.add(b.mesh); b.pos = p;
  } else if (d.delivery === 'dropped') { fly(V(ctx.target.x, ctx.target.y + 18, ctx.target.z), V(0, -6, 0)); b.dir = V(0, -1, 0); }
  else if (d.delivery === 'rocket') {   // straight at the target at 60 m/s: gravity is cancelled every frame until it hits
    const dir = ctx.target.clone().sub(ctx.o0); if (dir.lengthSq() < 1e-4) dir.copy(flat); dir.normalize(); b.thrust = dir.clone().multiplyScalar(60); fly(ctx.o0.clone(), b.thrust.clone(), { trail: [1, .7, .3] });
  } else if (d.delivery === 'mortar') {   // a 65 degree launch that comes down steeply on the target
    const dx = ctx.target.x - ctx.o0.x, dz = ctx.target.z - ctx.o0.z, rr = Math.hypot(dx, dz) || .01, h = ctx.target.y - ctx.o0.y, th = 65 * Math.PI / 180, den = 2 * Math.cos(th) ** 2 * (rr * Math.tan(th) - h);
    if (den > 0) { const v = Math.sqrt(Math.abs(GRAV) * rr * rr / den); fly(ctx.o0.clone(), V(dx / rr * v * Math.cos(th), v * Math.sin(th), dz / rr * v * Math.cos(th))); } else fly(ctx.o0.clone(), ctx.vel.clone());
  } else fly(ctx.o0.clone(), ctx.vel.clone());   // thrown, and sticky (which stays where it lands)
  BOMBS.push(b); if (typeof updateDetonate === 'function') updateDetonate();
  return b;
}

// a penetrator nose: the bomb breaks the block in its way and carries on (up to 4 blocks)
function bombPunch(b) {
  const q = b.hitObj, o = b.body; b.hit = false; b.hitObj = null; o.hitDone = false; b.depth++; b.punchAt = b.pos.clone();
  if (q && !q.gone) { activate(q); if (q.breakable) pendingBreak.add(q); else if (canFracture(q) && chunkCount < DX_CHUNK_MAX) pendingFracture.add(q); else { const p = q.body.position; q.body.applyImpulse(new V3((p.x - b.pos.x) * 30, 8, (p.z - b.pos.z) * 30)); } }
  const v = b.vel, k = .8; o.body.setVelocity(v.x * k, v.y * k, v.z * k); b.vel.multiplyScalar(k);
  for (let j = 0; j < 6; j++) spawnP(b.pos.x, b.pos.y, b.pos.z, rand(-3, 3), rand(0, 3), rand(-3, 3), .4, [.8, .8, .75], .18, -6, 0);
}
// a sticky bomb has landed: it rides the block it hit (or lies where it fell). It is light and soft, so it does not smash
// what it lands on the way a thrown bomb's casing does.
function bombStick(b) {
  const q = b.hitObj, p = b.pos.clone();
  if ((!q || q.gone) && p.y > .45) { b.hit = false; b.hitObj = null; b.body.hitDone = false; return; }   // what it hit is gone: it falls on
  removeObj(b.body); b.body = null; b.moving = false; b.hit = false;
  b.mesh = labBombMesh(b.d); b.mesh.position.copy(p); scene.add(b.mesh); snd.squish();
  if (q && !q.gone) { const bq = q.body.quaternion, inv = new THREE.Quaternion(bq.x, bq.y, bq.z, bq.w).invert(); b.ride = { q, local: V(p.x - q.body.position.x, p.y - q.body.position.y, p.z - q.body.position.z).applyQuaternion(inv) }; }
}
// is something close enough to set off a proximity stage? In flight: any block. Lying in wait (placed or stuck): a block
// that is moving, so the charge is a tripwire for debris and not set off by the wall it sits on.
function bombNear(b, R) {
  const p = b.pos, R2 = R * R;
  if (b.moving) { for (const q of objs) { if (q.gone || q.type !== 'block') continue; const a = q.body.position, dx = a.x - p.x, dy = a.y - p.y, dz = a.z - p.z; if (dx * dx + dy * dy + dz * dz < R2) return true; } return false; }
  for (const pb of P.bodies()) { const q = pb.userData; if (!q || q.gone || q.type !== 'block' || pb.isSleeping()) continue; const a = pb.position, dx = a.x - p.x, dy = a.y - p.y, dz = a.z - p.z, v = pb.velocity;
    if (dx * dx + dy * dy + dz * dz < R2 && v.x * v.x + v.y * v.y + v.z * v.z > 1) return true; }
  return false;
}

// once a frame: follow each bomb and fire the stage whose trigger has come true
function bombTick() {
  if (WAVES.length) wavesTick();
  if (!BOMBS.length) return;
  for (const b of [...BOMBS]) {
    if (b.dead) continue;
    const i = b.stage, st = b.d.stages[i], trig = labTrigger(b.d, i), since = simTime - b.lastT;
    if (b.body) {
      if (b.body.gone) { b.body = null; b.hit = true; b.moving = false; }   // it was removed some other way (fell off the world): treat that as arriving
      else {
        const p = b.body.body.position, v = b.body.body.velocity; b.pos.set(p.x, p.y, p.z);
        if (!b.hit) { if (b.thrust) b.body.body.setVelocity(b.thrust.x, b.thrust.y, b.thrust.z); else b.vel.set(v.x, v.y, v.z); if (b.vel.lengthSq() > 4) b.dir.copy(b.vel).normalize(); }
        else if (b.d.casing === 'nose' && b.hitObj && b.depth < 4 && !(trig === 'depth' && b.depth >= st.set) && trig !== 'impact') bombPunch(b);
        else if (b.d.delivery === 'sticky') bombStick(b);
      }
    } else if (b.ride) { const q = b.ride.q; if (!q.gone) { const bq = q.body.quaternion, w = b.ride.local.clone().applyQuaternion(new THREE.Quaternion(bq.x, bq.y, bq.z, bq.w)); b.pos.set(q.body.position.x + w.x, q.body.position.y + w.y, q.body.position.z + w.z); if (b.mesh) b.mesh.position.copy(b.pos); }
      else { b.ride = null; if (b.mesh) { dropMesh(b.mesh); b.mesh = null; } b.hit = false; b.hitObj = null; b.fly(b.pos.clone(), V(0, 0, 0)); } }   // its block was destroyed under it: it falls, and sticks to what it lands on
    let fire = false;
    if (trig === 'impact') fire = b.hit;
    else if (trig === 'timer') fire = since >= st.set;
    else if (trig === 'remote') fire = b.go && simTime >= b.go;
    else if (trig === 'prox') fire = b.hit || (since > .12 && bombNear(b, st.set));
    else if (trig === 'height') fire = b.hit || (b.moving && b.vel.y < 0 && b.pos.y <= st.set);
    else if (trig === 'depth') fire = (b.depth >= st.set && (b.hit || b.pos.distanceTo(b.punchAt) > 1.2)) || (b.hit && (!b.hitObj || b.depth >= 4)) || (b.depth > 0 && b.vel.lengthSq() < 4);   // through the set number of blocks and clear of the last one (or stopped)
    // nothing is left live on the field: a bomb in flight, or one whose first stage has gone, fires by itself after 8 s.
    // (A charge that was placed, or has stuck, and is waiting for its first trigger waits as long as you like.)
    if (!fire && (b.moving || i > 0) && since > BOMB_FAILSAFE) fire = true;
    if (fire) stageFire(b, i);
  }
}

// fire stage i of bomb b where the bomb (or what is left of it) is now
function stageFire(b, i, quiet) {
  if (b.dead) return;
  const st = b.d.stages[i], c = b.pos.clone(), dir = b.dir.clone(), last = i >= b.d.stages.length - 1;
  if (b.body && !b.body.gone) removeObj(b.body); b.body = null; b.moving = false;
  if (b.mesh) { dropMesh(b.mesh); b.mesh = null; }
  b.stage = i + 1; b.lastT = simTime; b.go = 0; b.hit = false; b.ride = null; b.thrust = null;
  if (last) { b.dead = true; const k = BOMBS.indexOf(b); if (k >= 0) BOMBS.splice(k, 1); }
  else { b.mesh = sphereMesh(.12, glowMat(labPart('filler', b.d.stages[i + 1].filler).col, .85)); b.mesh.position.copy(c); scene.add(b.mesh); }   // what is left, waiting for the next stage
  if (b.hooks.onStage) b.hooks.onStage(i, c, b);
  const run = () => stageBlast(b, st, i, c, dir);
  if (b.tune) withTune(b.tune, run); else run();
  if (last && b.hooks.onDone) b.hooks.onDone(b);
  if (typeof updateDetonate === 'function') updateDetonate();
}

// what one stage does: the blast, the casing's fragments (they leave with the first stage) and the stage's payload
function stageBlast(b, st, i, c, dir) {
  const f = labPart('filler', st.filler), pw = labPower(st.kg);
  if (f.id === 'thermite') { bombThermite(c, st.kg); bombPayload(c, pw, dir, st, b); return; }
  const blast = () => { const w = waveBlast(c, { kg: st.kg, filler: f, shape: st.shape, dir, casing: b.d.casing, hooks: b.hooks }); if (i === 0) bombShrapnel(c, pw, st.shape, dir, b.d.casing, w.grid); bombPayload(c, pw, dir, st, b); };
  if (f.id === 'gravity') {   // implode first, then release
    const core = sphereMesh(.4, glowMat(0x9a70ff, .9)); core.position.copy(c); scene.add(core); snd.hole();
    timed(.55, k => { core.scale.setScalar(1 + k * 3); },
      { every: .03, tick() { for (const o of nearObjs(c, 6.5 * pw * .8)) { const p = o.body.position, dv = V(c.x - p.x, c.y - p.y, c.z - p.z), L = dv.length() || .1, v = o.body.velocity, s = Math.min(9, 40 / (1 + L));
          o.body.setVelocity(v.x * .7 + dv.x / L * s, v.y * .7 + dv.y / L * s, v.z * .7 + dv.z / L * s); } },
        end() { dropMesh(core); blast(); }, kill() { dropMesh(core); } });
  } else blast();
}

function labDirSample(shape, dir) {   // a random flight direction that matches the bomb's shape
  if (shape === 'cone') return dir.clone().add(V(rand(-.32, .32), rand(-.2, .3), rand(-.32, .32))).normalize();
  if (shape === 'ring') { const a = rand(0, 6.28); return V(Math.cos(a), rand(-.08, .12), Math.sin(a)).normalize(); }
  if (shape === 'line') { const sd = waveSide(dir), k = Math.random() < .5 ? 1 : -1; return V(sd[0] * k + rand(-.25, .25), rand(-.15, .3), sd[2] * k + rand(-.25, .25)).normalize(); }
  if (shape === 'plate') return dir.clone().add(V(rand(-.8, .8), rand(-.4, .7), rand(-.8, .8))).normalize();
  return V(rand(-1, 1), rand(-.3, 1), rand(-1, 1)).normalize();
}
function bombShrapnel(c, pw, shape, dir, casing, grid) {
  const cs = labPart('casing', casing), F = cs.frag; if (!F || !F.n) return;
  const q = SAVE.quality === 'high' ? 1 : SAVE.quality === 'lite' ? .45 : .7;
  const geo = shared('shrapG' + cs.id, () => new THREE.IcosahedronGeometry(F.r * 1.3, 0)), mt = shared('shrapM' + cs.id, () => stdMat(cs.col, { metalness: cs.id === 'steel' ? .8 : .1, roughness: .35, transparent: cs.id === 'glass', opacity: cs.id === 'glass' ? .7 : 1 }));
  const n = Math.min(120, Math.round(F.n * q * Math.min(1.4, .6 + pw * .35))); let live = 0; for (const x of objs) if (x.kind === 'shrap' && !x.gone) live++;
  for (let i = 0; i < n; i++) { const d = labDirSample(shape, dir);
    // a fragment that starts against something solid (the wall the charge sits on) buries itself there: a puff of dust,
    // no flight, and no hammering the wall's blocks back in against the blast. Glass, ice and crystal it goes through.
    if (grid) { const e = waveSolid(grid, c.x + d.x * .6, c.y + d.y * .6, c.z + d.z * .6) || waveSolid(grid, c.x + d.x * 1.1, c.y + d.y * 1.1, c.z + d.z * 1.1);
      if (e && !e.q.gone && (STR[e.q.mat] == null || STR[e.q.mat] >= .45)) { if (i % 3 === 0) spawnP(c.x + d.x * .5, c.y + d.y * .5, c.z + d.z * .5, -d.x * 2, 1 - d.y * 2, -d.z * 2, .35, [.8, .78, .72], .1, -6, 0); continue; } }
    if (live++ >= FRAG_MAX) break;
    const m = new THREE.Mesh(geo, mt); m.castShadow = cs.id === 'steel';
    const o = spawnBody('shrap', { kind: 'ball', r: F.r }, F.mass * FRAG_MASS, c.clone().addScaledVector(d, .35), d.multiplyScalar(F.speed * rand(.7, 1.1) * Math.min(1.3, .7 + pw * .25)), m,
      { expire: simTime + 6, frag: F, pass: F.passes || 1, ric: 0, onHit: fragHit }, { rest: .2 });
    const v = o.body.velocity; o.fv = V(v.x, v.y, v.z); o.f0 = o.fv.length() || 1; }
}
// A fragment meets something. It goes through what it can break (and loses speed), skips off hard stone or metal at a
// shallow angle, and otherwise buries itself. Fragments are light: they cut and break; the blast does the pushing.
const FRAG_MASS = .02, FRAG_MAX = 240, FRAG_HARD = { stone: 1, marble: 1, concrete: 1, steel: 1, gold: 1, obsidian: 1 };
function fragHit(o, pb) {
  const q = pb && pb.userData, F = o.frag, p = bpos(o), v = o.fv, sp = v.length() || 1;
  const puff = n => { for (let j = 0; j < n; j++) spawnP(p.x, p.y, p.z, rand(-2, 2), rand(0, 2), rand(-2, 2), .35, F.shatter ? [1, 1, 1] : [.8, .78, .72], .08, -6, 0); };
  if (!q || q.gone) { if (F.shatter) { removeObj(o); puff(3); } else { v.multiplyScalar(.5); o.hitDone = false; } return; }   // the ground: brittle shards burst, metal ones skip on with half their bite
  if (q.type === 'blorb') { q.hitHard = true; activate(q); const k = F.mass * .25; q.body.applyImpulse(new V3(v.x * k, v.y * k + F.mass * 2, v.z * k)); removeObj(o); return; }
  if (q.type !== 'block') { o.hitDone = false; return; }   // (another fragment, at the moment they all leave the casing)
  if (q === o.lastQ || q.chunk) {   // still the block it has just gone through, or a piece of rubble: it ploughs on
    o.hitDone = false; if (q.chunk && sp > 12 && (o.plough = (o.plough || 0) + 1) < 8) o.body.setVelocity(v.x, v.y, v.z); return; }
  const str = STR[q.mat];
  if (str != null && o.pass > 0 && F.pen > str && sp > 12) {   // through it (it may already be breaking from another fragment)
    o.pass--; activate(q); if (q.breakable) pendingBreak.add(q); else if (canFracture(q) && chunkCount < DX_CHUNK_MAX) pendingFracture.add(q);
    o.lastQ = q; const qp = q.body.position, far = Math.max(.3, ((qp.x - p.x) * v.x + (qp.y - p.y) * v.y + (qp.z - p.z) * v.z) / sp + (q.body.boundingRadius || .8) * .6 + .2); v.multiplyScalar(.55);   // (far: to just past the block's far side)
    o.body.detach(); o.body.position.set(p.x + v.x / sp * far, p.y + v.y / sp * far, p.z + v.z / sp * far); o.body.velocity.set(v.x, v.y, v.z); o.body.attach(false);   // (out the far side, slower)
    o.hitDone = false; return;
  }
  if (FRAG_HARD[q.mat] && o.ric < 2 && !F.shatter) {   // a shallow hit on something hard: it skips off
    const c = q.body.position, sc = q.sc || [1, 1, 1], d = [(p.x - c.x) / sc[0], (p.y - c.y) / sc[1], (p.z - c.z) / sc[2]], a = Math.abs(d[0]) > Math.abs(d[1]) ? (Math.abs(d[0]) > Math.abs(d[2]) ? 0 : 2) : (Math.abs(d[1]) > Math.abs(d[2]) ? 1 : 2);
    const n = [0, 0, 0]; n[a] = Math.sign(d[a]) || 1; const vn = (v.x * n[0] + v.y * n[1] + v.z * n[2]) / sp;
    if (vn < 0 && vn > -.42) { v.set((v.x - 2 * vn * sp * n[0]) * .7, (v.y - 2 * vn * sp * n[1]) * .7, (v.z - 2 * vn * sp * n[2]) * .7); o.body.setVelocity(v.x, v.y, v.z); o.ric++; o.hitDone = false; spawnP(p.x, p.y, p.z, n[0] * 2, n[1] * 2 + 1, n[2] * 2, .2, [1, .85, .5], .06, -4, 0); return; }
  }
  removeObj(o); puff(F.shatter ? 3 : 1);   // buried in it
}
// what a bomb throws out besides its blast. Bomblets, bouncers and mines are small designed bombs themselves, so their
// blasts are waves too (cover and enclosure count for them as for the bomb that threw them).
let SUBS = null;
const subDesign = id => (SUBS || (SUBS = {
  bomblet: labNorm({ name: 'Bomblet', casing: 'plastic', delivery: 'thrown', stages: [{ trigger: 'timer', set: 1.6, kg: .5 }] }),
  bouncer: labNorm({ name: 'Bouncer', casing: 'plastic', delivery: 'thrown', stages: [{ trigger: 'timer', set: 1.5, kg: 1 }] }),
  mine: labNorm({ name: 'Mine', casing: 'plastic', delivery: 'sticky', stages: [{ trigger: 'prox', set: 2, kg: .5 }] }) }))[id];
function bombSub(b, id, from, vel, more = {}) {
  const d = subDesign(id), set = more.set; delete more.set;
  return bombLaunch(set == null ? d : { ...d, stages: [{ ...d.stages[0], set }] }, { o0: from, vel, target: from, dir: b.dir, flat: b.flat, sub: true, mass: 2, ...more }, { onHit: b.hooks.onHit, onWave: b.hooks.onWave }, true);
}
function bombPayload(c, pw, dir, st, b) {
  const p = st.payload, sh = st.shape;
  if (p === 'cluster') for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28 + rand(-.3, .3); bombSub(b, 'bomblet', c.clone().add(V(0, .4, 0)), V(Math.cos(a) * rand(4, 7), rand(5, 9), Math.sin(a) * rand(4, 7)), { set: 1.4 + i * .08 }); }
  if (p === 'nails') { const geo = shared('nailG', () => new THREE.CylinderGeometry(.025, .025, .35, 5)), mt = shared('nailM', () => stdMat(0xb8bec6, { metalness: .9, roughness: .3 }));
    for (let i = 0; i < 40; i++) { const d = labDirSample(sh, dir), m = new THREE.Mesh(geo, mt); m.quaternion.setFromUnitVectors(UPY, d);
      spawnBody('nail', { kind: 'box', hx: .03, hy: .18, hz: .03 }, 1.2, c.clone().addScaledVector(d, .3), d.multiplyScalar(rand(50, 66)), m, { expire: simTime + 6 }, { quat: quatTo(UPY, d) }); } }
  if (p === 'bouncers') for (let i = 0; i < 3; i++) { const a = i / 3 * 6.28 + rand(-.4, .4); bombSub(b, 'bouncer', c.clone().add(V(0, .5, 0)), V(Math.cos(a) * 6, 7, Math.sin(a) * 6), { set: 1.4 + i * .1, opts: { rest: .85 } }); }
  if (p === 'mines') for (let i = 0; i < 4; i++) { const a = i / 4 * 6.28 + rand(-.5, .5); bombSub(b, 'mine', c.clone().add(V(0, .5, 0)), V(Math.cos(a) * rand(4, 6), rand(5, 7), Math.sin(a) * rand(4, 6)), { mine: true, mass: 1 }); }
  if (p === 'gel') { igniteNear(c, 2.5 + 1.2 * pw, .9); for (let i = 0; i < 14; i++) spawnP(c.x, c.y + .3, c.z, rand(-5, 5), rand(1, 6), rand(-5, 5), .7, [1, .55, .1], .22, -9, 0); }
  if (p === 'foam' && !GIANT.on) {   // glue every pair of touching blocks within reach (not on mega builds, whose blocks are held another way)
    const near = nearObjs(c, 2 + pw, o => o.type === 'block' && !o.chunk).slice(0, 160), box = near.map(o => o.body.getAABB()); let n = 0;
    for (let i = 0; i < near.length; i++) for (let j = i + 1; j < near.length && n < 400; j++) { const at = faceContact(box[i], box[j]); if (at && addBond(near[i], near[j], 'glue', at)) n++; }
    for (let i = 0; i < 16; i++) spawnP(c.x, c.y + .2, c.z, rand(-3, 3), rand(.5, 3), rand(-3, 3), .9, [.95, .95, .9], .3, -2, 0);
  }
}
// thermite: no blast. It burns straight down, one block every three-quarters of a second, up to four (by its charge).
function bombThermite(c, kg) {
  const n = clamp(Math.ceil(kg * .8), 1, 4), p = c.clone(), glow = sphereMesh(.22, glowMat(0xfff1b0, .95)); glow.position.copy(p); scene.add(glow); snd.sizzle ? snd.sizzle() : snd.squish();
  const under = () => { let best = null, top = -1e9; for (const o of nearObjs(p, 2.5, q => q.type === 'block')) { const a = o.body.getAABB(); if (p.x < a.lowerBound.x - .05 || p.x > a.upperBound.x + .05 || p.z < a.lowerBound.z - .05 || p.z > a.upperBound.z + .05 || a.lowerBound.y > p.y + .1) continue; if (a.upperBound.y > top) { top = a.upperBound.y; best = o; } } return best && p.y - top < 1.5 ? best : null; };
  for (let k = 1; k <= n; k++) later(.75 * k, () => {
    const q = under(); for (let i = 0; i < 8; i++) spawnP(p.x, p.y, p.z, rand(-2, 2), rand(1, 5), rand(-2, 2), .5, [1, .9, .5], .12, -9, 0);
    if (q) { const a = q.body.getAABB(); p.y = a.lowerBound.y + .05; activate(q); vaporize(q, [1, .85, .4], 5); igniteNear(p, 1.3, .5); glow.position.copy(p); }
    if (k === n || !q) dropMesh(glow);
  });
}

// ================= The wave: how a designed bomb's blast reaches things =================
// Stock explosives (explodeAt) push everything in reach in one instant, through walls. A designed bomb sends out a
// pressure wave instead:
//   - it travels: the front leaves the centre at 90 m/s and each block is hit when the front gets to it
//   - cover: every block on the straight line from the centre lets only part of the wave through
//   - enclosure: walls around the charge multiply it (up to 2.2 times in a sealed room); the ground adds 1.3
//   - mass: the push on a block goes with the area it shows the blast, so its speed goes with area / mass
//     (set so a 1 m concrete cube moves as it does under the stock blast: steel moves less, wood more)
//   - breaking: by the pressure that reaches a block against its material's strength, not by distance and chance
const WAVES = [];
const WAVE_SPEED = 90, WAVE_MAX = 3, WAVE_BLOCKS = 4000, WAVE_FLOOR = .03;
const TRANS = { glass: .6, ice: .5, crystal: .5, wood: .4, lacquer: .4, domino: .4, tnt: .4, roof: .3, rubber: .3, brick: .25, stone: .2, marble: .2, obsidian: .15, sand: .15, concrete: .15, gold: .1, steel: .08 };   // share of the wave a block lets through
const STR = { glass: .15, ice: .2, crystal: .3, wood: .45, lacquer: .45, domino: .45, roof: .55, brick: .6, stone: .75, marble: .8, concrete: .85, obsidian: 1.1, steel: 1.3 };   // pressure that breaks it (sand, rubber, gold: never)
const WAVE_AX = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
const WAVE_MREF = DENS.concrete;   // mass of a 1 m concrete cube: the block the push is calibrated on
const wkey = (x, y, z) => (x + 512) * 1048576 + (y + 512) * 1024 + (z + 512);

// the blocks around a point, filed under the 1 m cells their bounds reach into, for cover and enclosure
function waveGrid(c, R) {
  const grid = new Map(), R2 = (R + 1.5) * (R + 1.5);
  for (const q of objs) {
    if (q.gone || q.type !== 'block' || q.chunk) continue;
    const p = q.body.position, dx = p.x - c.x, dy = p.y - c.y, dz = p.z - c.z; if (dx * dx + dy * dy + dz * dz > R2 + q.body.boundingRadius * q.body.boundingRadius * 4) continue;
    const a = q.dormant && q.aabb ? q.aabb : q.body.getAABB(), l = a.lowerBound, u = a.upperBound, e = { q, lx: l.x, ly: l.y, lz: l.z, ux: u.x, uy: u.y, uz: u.z };
    const x0 = Math.floor(l.x), x1 = Math.floor(u.x), y0 = Math.floor(l.y), y1 = Math.floor(u.y), z0 = Math.floor(l.z), z1 = Math.floor(u.z);   // (every cell it touches: the test in waveSolid is against its exact bounds)
    if ((x1 - x0 + 1) * (y1 - y0 + 1) * (z1 - z0 + 1) > 600) continue;   // (nothing in the game is that big)
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) { const k = wkey(x, y, z), cell = grid.get(k); if (cell) cell.push(e); else grid.set(k, [e]); }
  }
  return grid;
}
// the block that filled this point when the grid was made. (A wave reads the scene as it stood at the moment of
// detonation: a wall it shatters has still soaked up the blast. The breach is there for the next stage's wave.)
function waveSolid(grid, x, y, z) {
  const cell = grid.get(wkey(Math.floor(x), Math.floor(y), Math.floor(z))); if (!cell) return null;
  for (const e of cell) if (x >= e.lx && x <= e.ux && y >= e.ly && y <= e.uy && z >= e.lz && z <= e.uz) return e;
  return null;
}
// how closed-in the charge is: 26 lines, 5 m each. e = the share that hit a block (lines into the ground don't count
// either way); the blast is multiplied by 1 + 1.2 e, and by a further 1.3 when the charge sits on the ground.
const WAVE_ENC = 5;
function waveEnclosure(c, grid) {
  grid = grid || waveGrid(c, WAVE_ENC + .5);
  let hit = 0, n = 0; const inside = waveSolid(grid, c.x, c.y, c.z);
  for (let ax = -1; ax <= 1; ax++) for (let ay = -1; ay <= 1; ay++) for (let az = -1; az <= 1; az++) {
    if (!ax && !ay && !az) continue; const L = Math.hypot(ax, ay, az); let got = false, ground = false;
    for (let t = .5; t <= WAVE_ENC; t += .5) { const y = c.y + ay / L * t; if (y < 0) { ground = true; break; } const e = waveSolid(grid, c.x + ax / L * t, y, c.z + az / L * t); if (e && e !== inside) { got = true; break; } }
    if (ground) continue; n++; if (got) hit++;
  }
  const e = n ? hit / n : 0, ground = c.y < .6;
  return { e, ground, C: (1 + 1.2 * e) * (ground ? 1.3 : 1) };
}
// the share of the wave that gets from the centre to a block: the product of what each block on the way lets through
function waveCover(w, en) {
  const c = w.c, dx = en.x - c.x, dy = en.y - c.y, dz = en.z - c.z, L = Math.hypot(dx, dy, dz); if (L < 1) return 1;
  let T = 1, last = null;
  for (let t = .5; t < L - .45; t += .5) {
    const e = waveSolid(w.grid, c.x + dx / L * t, c.y + dy / L * t, c.z + dz / L * t);
    if (!e || e === last || e.q === en.q || e === w.inside) continue;
    last = e; T *= TRANS[e.q.mat] ?? .25; if (T <= WAVE_FLOOR) return WAVE_FLOOR;
  }
  return T;
}
// how much of the blast goes this way, and how far, for the stage's shape (dx..dz is the unit direction to the block)
function waveShape(shape, dir, ux, uy, uz) {
  if (shape === 'cone') { const cos = ux * dir.x + uy * dir.y + uz * dir.z; return cos > 0 ? [.25 + 2.2 * cos * cos, 1 + .7 * cos] : [.12, .5]; }
  if (shape === 'ring') { const h = Math.hypot(ux, uz); return [.25 + 1.6 * h * h, .6 + .7 * h]; }
  if (shape === 'line') { const sd = waveSide(dir), k = Math.abs(ux * sd[0] + uz * sd[2]); return [.2 + 1.9 * k * k, .55 + .85 * k]; }   // along the level line across the aim
  if (shape === 'plate') { const cos = ux * dir.x + uy * dir.y + uz * dir.z; return cos > 0 ? [.5 + 1.1 * cos, .9 + .4 * cos] : [.08, .4]; }   // the whole front half
  return [1, 1];
}
function waveSide(dir) { const L = Math.hypot(dir.x, dir.z); return L < .05 ? [1, 0, 0] : [dir.z / L, 0, -dir.x / L]; }   // level, square to the aim

const waveReach = (kg, f) => Math.min(DX_RADIUS_MAX, 6.5 * labPower(kg) * f.reach);   // how far a charge's blast reaches at the standard settings
// start a wave. o = { kg, filler (the part), shape, dir, casing, hooks }
function waveBlast(c0, o) {
  footBlast(c0, labPower(o.kg));
  const c = c0.clone(), f = o.filler, pw = labPower(o.kg), t = dialsActive() ? curTune() : DX_ONE;
  const boost = o.casing === 'plastic' ? 1.15 : 1;
  const R0 = Math.min(DX_RADIUS_MAX, 6.5 * pw * f.reach * t.radius), Rmax = R0 * (o.shape === 'sphere' ? 1 : 1.7);
  const grid = waveGrid(c, Math.max(Rmax, WAVE_ENC + .5)), enc = waveEnclosure(c, grid);
  const w = { c, o, f, pw, t, R0, Rmax, K: 30 * pw * f.push * t.power * boost, grid, C: enc.C, e: enc.e, ground: enc.ground, inside: waveSolid(grid, c.x, c.y, c.z), t0: simTime, i: 0, list: [], tune: TUNE,
    fireR: f.fire >= 100 && f.id === 'incendiary' ? R0 * .9 : 1.1 * Math.cbrt(o.kg) * (f.fire >= 100 ? 1.6 : f.fire > 50 ? 1.2 : f.fire > 0 ? .6 : 0), chunksOk: chunkCount < DX_CHUNK_MAX, frozen: 0 };
  for (const q of objs) {
    if (q.gone) continue;
    const p = q.body.position, dx = p.x - c.x, dy = p.y - c.y, dz = p.z - c.z, dist = Math.hypot(dx, dy, dz) || .01; if (dist > Rmax) continue;
    w.list.push({ q, dist, x: p.x, y: p.y, z: p.z });
  }
  w.list.sort((a, b) => a.dist - b.dist); if (w.list.length > WAVE_BLOCKS) w.list.length = WAVE_BLOCKS;
  bondBlast(c, R0 * (o.shape === 'sphere' ? 1 : 1.3));
  recFx(c, pw); explosionFX(c, Math.min(3, pw * (o.shape === 'sphere' ? 1 : .8)), f.style); followBoom(c);
  const dir = o.dir;
  if (o.shape === 'cone') for (let i = 0; i < 50; i++) { const s = rand(10, 26), d2 = dir.clone().add(V(rand(-.18, .18), rand(-.12, .18), rand(-.18, .18))).normalize(); spawnP(c.x, c.y, c.z, d2.x * s, d2.y * s, d2.z * s, rand(.3, .6), [1, rand(.6, .9), .3], rand(.25, .5), 0, 1.5, .9); }
  if (o.shape === 'ring') { ringFX(c, 1.6 * pw, 0xfff1c8); for (let i = 0; i < 70; i++) { const a = rand(0, 6.28), s = rand(12, 22); spawnP(c.x, c.y, c.z, Math.cos(a) * s, rand(-.4, .4), Math.sin(a) * s, rand(.3, .55), [1, .85, .5], rand(.2, .4), 0, 1, .9); } }
  if (f.id === 'cryo') for (let i = 0; i < 60; i++) { const a = rand(0, 6.28), s = rand(2, 9); spawnP(c.x, c.y, c.z, Math.cos(a) * s, rand(0, 4), Math.sin(a) * s, rand(.8, 1.6), [.8, .95, 1], rand(.15, .35), -2, 1, .8); }
  if (o.hooks && o.hooks.onWave) o.hooks.onWave(w);
  if (WAVES.length >= WAVE_MAX) waveFinish(WAVES.shift());   // a fourth wave lets the oldest arrive at once
  WAVES.push(w); waveStep(w);                                // what is touching the charge is hit now
  return w;
}
function wavesTick() { for (const w of [...WAVES]) { waveStep(w); if (GIANT.on) gChunkBlast();   // (mega builds: neighbours thrown together leave as rigid chunks, as under any explosive)
    if (w.i >= w.list.length) { const k = WAVES.indexOf(w); if (k >= 0) WAVES.splice(k, 1); if (w.frozen) dirty = true; } } }
function waveFinish(w) { w.t0 = -1e9; waveStep(w); }
function waveStep(w) {
  const front = (simTime - w.t0) * WAVE_SPEED + .75, run = () => { while (w.i < w.list.length && w.list[w.i].dist <= front) waveHit(w, w.list[w.i++]); };
  if (w.tune) withTune(w.tune, run); else run();
}
// the wave front reaches one thing
function waveHit(w, en) {
  const q = en.q; if (q.gone) return;
  const c = w.c, o = w.o, f = w.f, dist = en.dist, ux = (en.x - c.x) / dist, uy = (en.y - c.y) / dist, uz = (en.z - c.z) / dist;
  const [wt, rf] = waveShape(o.shape, o.dir, ux, uy, uz), R = w.R0 * rf; if (dist > R) return;
  const block = q.type === 'block', s = Math.pow(1 - dist / R, 1.4);
  let T = waveCover(w, en); if (f.id === 'thermobaric') T = Math.max(T, .5);
  const S = s * wt * T * w.C, P = S * (f.shatter == null ? 1 : f.shatter) * w.t.shatter;
  if (S < .004) { if (o.hooks && o.hooks.onHit) o.hooks.onHit(q, en, S, T, P, 0); return; }
  if (f.id === 'plasma' && dist < R * .28 && block && T > .3) { activate(q); vaporize(q, [.5, .8, 1], 4); return; }
  if (f.id === 'cryo' && dist < R * .55 && block && q.mat !== 'ice' && T > .3) { activate(q); const n = toIce(q); if (n) { w.frozen++; n.body.applyImpulse(new V3(ux * w.K * .15, w.K * .1, uz * w.K * .15)); if (dist < R * .3) pendingBreak.add(n); } return; }
  // the push: strength times the area the block shows the blast; its speed then goes with 1 / mass
  const sc = q.sc, A = block && q.spec && q.spec.shape === 'box' ? Math.abs(ux) * sc[1] * sc[2] + Math.abs(uy) * sc[0] * sc[2] + Math.abs(uz) * sc[0] * sc[1] : Math.min(4, 2.2 * q.body.boundingRadius * q.body.boundingRadius);
  const imp = w.K * S * A * Math.sqrt(WAVE_MREF), m = q.body.mass, lift = w.ground ? .35 : 0;
  // Against a thick solid nothing can be driven in: a charge on its surface craters it. A block with three solid
  // blocks behind it, and open air within two blocks on the charge's side, is thrown straight back out through
  // that open face at about a third of the push the face took. So the face goes first and the
  // layer under it follows; deeper than that the cover has left too little to lift anything.
  let kx = ux, ky = uy + lift, kz = uz, crater = false;
  if (block && S > .05 && waveSolid(w.grid, en.x + ux * 1.05, en.y + uy * 1.05, en.z + uz * 1.05) && waveSolid(w.grid, en.x + ux * 2.05, en.y + uy * 2.05, en.z + uz * 2.05) && waveSolid(w.grid, en.x + ux * 3.05, en.y + uy * 3.05, en.z + uz * 3.05)) {
    let best = null;
    for (let a = 0; a < 6; a++) {
      const ax = WAVE_AX[a], d = -(ux * ax[0] + uy * ax[1] + uz * ax[2]); if (d < .1) continue;   // only faces turned toward the charge
      const h = (sc ? sc[a >> 1] : 1) / 2; let depth = 0;
      for (let k = 0; k < 2 && !depth; k++) { const px = en.x + ax[0] * (h + .5 + k), py = en.y + ax[1] * (h + .5 + k), pz = en.z + ax[2] * (h + .5 + k); if (py > 0 && !waveSolid(w.grid, px, py, pz)) depth = k + 1; }
      if (depth && (!best || depth < best.depth || (depth === best.depth && d > best.d))) best = { ax, d, depth };
    }
    if (best) {
      crater = true; const { ax, d } = best, g = .35 * d / (Math.abs(ux) + Math.abs(uy) + Math.abs(uz));   // the share of the push that open face took
      kx = ax[0] * g; ky = ax[1] * g; kz = ax[2] * g;   // (straight out, without spin: a block that turns or drifts sideways in its socket wedges there)
    }
  }
  const ix = kx * imp, iy = ky * imp, iz = kz * imp, sp = crater ? 0 : Math.min(7, 7 * S);
  if (o.hooks && o.hooks.onHit) o.hooks.onHit(q, en, S, T, P, imp / m);   // (the lab's instruments: strength, cover, pressure, and the speed the push gives)
  if (block && f.shatter !== 0) {
    const str = STR[q.mat];
    if (str && P > str * rand(.9, 1.1)) { if (q.breakable) pendingBreak.add(q); else if (canFracture(q) && w.chunksOk) pendingFracture.add(q); }
    if (q.tnt && P > .3 && !q.chain) { q.chain = true; pendingBoom.push({ o: q, t: simTime + rand(.08, .2) }); }
  }
  if (w.fireR && dist < w.fireR && T > .3) ignite(q, f.fire > 50 ? .9 : .35);
  if (q.type === 'blorb' && S > .2) q.hitHard = true;
  if (imp / m < .25) return;   // too faint to move it: leave it asleep
  // on a mega build a frozen block goes through the same wake-up and budget rules as under any explosive
  if (GIANT.on && block && !q.chunk && q.mat !== 'domino' && (q.gsup ? gFrozen(q) : q.dormant || q.body.pinned) && !gBlast(q, ix, iy, iz, [rand(-sp, sp), rand(-sp, sp), rand(-sp, sp)], true)) return;
  if (crater && GIANT.on && GIANT.thrown[GIANT.thrown.length - 1] === q) GIANT.thrown.pop();   // crater blocks leave one by one: a rigid chunk of them would wedge in the hole it came from
  activate(q); q.body.applyImpulse(new V3(ix, iy, iz), null, true);   // (true: the block may have joined the simulation this very step)
  const wv = q.body.angularVelocity; q.body.setAngularVelocity(wv.x + rand(-sp, sp), wv.y + rand(-sp, sp), wv.z + rand(-sp, sp));
}

// ================= My bombs: saved designs as weapons in the tray =================
// Every saved design switched "In my arsenal" is a weapon with the key lab:<id>. Called at start-up and whenever the
// saved list changes.
const labDescribe = d => `${d.stages.map((s, i) => `${labPart('filler', s.filler).label} ${labPart('shape', s.shape).label.toLowerCase()} ${s.kg} kg`).join(', then ')} · ${labPart('casing', d.casing).label.toLowerCase()} casing · ${labPart('delivery', d.delivery).label.toLowerCase()}`;
function labSyncArsenal() {
  for (const k of Object.keys(PROJ)) if (k.startsWith('lab:')) { delete PROJ[k]; delete ARSENAL[k]; }
  for (const d of LABS.saved.filter(x => x.arsenal).slice(0, LAB_MAX_ARSENAL))
    def('lab:' + d.id, { label: d.name, cat: 'mine', emoji: labPart('filler', d.stages[0].filler).em, desc: labDescribe(d), style: 'throw', r: .3, mass: 10 + labKg(d) * 4, lab: d.id,
      mesh: () => labBombMesh(d), fire(ctx) { bombLaunch(d, { ...ctx, flat: flatDir(ctx.dir) }); } });
  if (typeof curProj !== 'undefined' && !PROJ[curProj]) curProj = 'ball';
}
const labOf = key => typeof key === 'string' && key.startsWith('lab:') ? LABS.saved.find(x => x.id === key.slice(4)) || null : null;
labSyncArsenal();
