// ================= physics engine core (Rapier) =================
// Owns the Rapier world and nothing else. It is driven by a list of commands and answers with
// packed poses for awake bodies plus the collisions that started. The same code runs inside a
// Web Worker (physics off the main thread) or directly on the main thread; see phys.js.
//
// Commands (arrays):            ['add', id, desc]   ['rm', id]   ['wake', id]   ['sleep', id]
//   ['lv', id, x, y, z]  linear velocity       ['av', id, x, y, z]  angular velocity
//   ['imp', id, x, y, z]  ['impAt', id, x, y, z, px, py, pz]        ['iters', n]
//   ['joint', jid, idA, idB|-1, la, fa, lb, fb]  (fixed joint; -1 = the ground)   ['unjoint', jid]
//   ['quake', 'start'|'move'|'end', x, y, z]    ['step', n, dt]
// Result of run(): { poses: Float32Array [id, px,py,pz, qx,qy,qz,qw, vx,vy,vz, wx,wy,wz] per awake body,
//                    hits: Float32Array [idA, idB, speed] per new contact (-1 = ground or unknown),
//                    active, steps }
export const GRAV = -20;
export const POSE = 14;

export function createEngine(RAPIER) {
  let world, queue, ground, anchor, itersN = 4;
  function newWorld() {
    world = new RAPIER.World({ x: 0, y: GRAV, z: 0 });
    world.numSolverIterations = itersN;
    // notice contacts up to 6 mm away, so a block resting a hair above another never free-falls onto it
    world.integrationParameters.normalizedPredictionDistance = .006;
    queue = new RAPIER.EventQueue(true);
    try { if (typeof self !== 'undefined' && self.TS_PROF && 'profilerEnabled' in world) world.profilerEnabled = true; } catch (e) {}   // Rapier's own timers, for measuring
    ground = world.createCollider(RAPIER.ColliderDesc.cuboid(600, .5, 600).setTranslation(0, -.5, 0).setFriction(.6));
    anchor = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());   // the ground end of anchor bonds
  }
  newWorld();
  const bodies = new Map(), byRb = new Map(), byCol = new Map(), vel = new Map();
  // ---- settling (F3): still rubble freezes into fixed scenery ----
  // One jittering block keeps a whole touching pile awake, because Rapier sleeps only whole islands. A block that has
  // been still for a second, touching only the ground, frozen blocks or other still blocks, becomes a FIXED body: it
  // still holds up what rests on it, costs nothing, and no longer joins the pile into one island, so the rest can sleep.
  // It turns back into a normal body when hit, pushed or blasted, when something it rests on moves or disappears, or
  // when an earthquake starts. Nothing ever leaves the simulation and nothing is forced to sleep.
  const STILL_V2 = .08 * .08, STILL_W2 = .2 * .2, STILL_T = .8, HIT_V = .6, MOVED_V2 = .3 * .3, CHECK = 20;
  // in a big collapse (600+ moving), rubble that has nearly stopped settles sooner: the pile gets cheaper as it lands
  const VMAX2 = 220 * 220, CCD_V2 = 60 * 60;   // speed cap and the speed above which a body gets continuous collision
  const WMAX2 = 60 * 60;                        // spin cap (about 10 turns a second): blocks freed deep inside a jammed pile could leave at 20,000 rad/s
  const BUSY = 600, BUSY_V2 = .14 * .14, BUSY_W2 = .35 * .35, BUSY_T = .45;
  let sV2 = STILL_V2, sW2 = STILL_W2, sT = STILL_T;
  const still = new Map(), frozen = new Set(), dependents = new Map();   // dependents: id -> frozen ids resting on it
  let stepCount = 0;
  // ---- pinned blocks (sleeping giants): standing parts of a mega build join the world as FIXED bodies. Debris lands
  // on them and bounces off without waking whole towers; only a real impact (or the game) frees one. The game owns
  // the structure (what holds what up) and is told about every block that comes loose.
  const pinned = new Set(), autoCcd = new Set(); let unpinnedOut = [], freedOut = [];
  const PIN_HIT_V = 2.2, PIN_DV = 3;
  // live-body budget from the game, counted in moving bodies (a falling section is one): past it, hits stop freeing
  // pinned blocks and breaking sections
  let budget = 1e9, over = false, room = 1e9;
  function unpin(id) {
    if (!pinned.delete(id)) return;
    const rb = bodies.get(id); if (rb) { rb.setBodyType(RAPIER.RigidBodyType.Dynamic, true); still.set(id, 0); }
    unpinnedOut.push(id);
  }
  function unfreeze(id) {
    const stack = [id];
    while (stack.length) {
      const k = stack.pop();
      if (pinned.has(k)) unpin(k);   // (reached through a body it rested on, or a game push that passed pushable())
      if (frozen.delete(k)) { const rb = bodies.get(k); if (rb) rb.setBodyType(RAPIER.RigidBodyType.Dynamic, true); still.set(k, 0); }
      const deps = dependents.get(k);
      if (deps) { dependents.delete(k); for (const d of deps) if (frozen.has(d)) stack.push(d); }
    }
  }
  const joints = new Map(), jointsOf = new Map();
  let quake = null, active = 0, poseN = 0, activeGroups = 0; const brk = [], retire = [];
  const prof = [0, 0, 0, 0, 0, 0, 0, 0];   // ms in broad phase, narrow phase, solver, CCD, whole step (Rapier's own timers, when it has them)

  function collider(d) {
    let c;
    if (d.kind === 'box') c = RAPIER.ColliderDesc.cuboid(d.hx, d.hy, d.hz);
    else if (d.kind === 'ball') c = RAPIER.ColliderDesc.ball(d.r);
    else if (d.kind === 'cyl') c = RAPIER.ColliderDesc.cylinder(d.hh, d.r);
    else if (d.kind === 'cone') c = RAPIER.ColliderDesc.cone(d.hh, d.r);
    else c = RAPIER.ColliderDesc.convexHull(d.points);
    c.setFriction(d.fric).setRestitution(d.rest).setMass(d.mass);
    if (d.events) c.setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS);
    return c;
  }
  function make(id, d, p, q, v, w, pin, sleeping) {
    const b = (pin ? RAPIER.RigidBodyDesc.fixed() : RAPIER.RigidBodyDesc.dynamic()).setTranslation(p[0], p[1], p[2]).setRotation({ x: q[0], y: q[1], z: q[2], w: q[3] })
      .setLinvel(v[0], v[1], v[2]).setAngvel({ x: w[0], y: w[1], z: w[2] }).setLinearDamping(d.ld).setAngularDamping(d.ad).setCcdEnabled(!!d.ccd).setCanSleep(true);
    if (sleeping) b.setSleeping(true);
    if (d.gs != null) b.setGravityScale(d.gs);
    if (d.lockRot) b.lockRotations();
    const rb = world.createRigidBody(b), col = world.createCollider(collider(d), rb);
    bodies.set(id, rb); byRb.set(rb.handle, id); byCol.set(col.handle, id); vel.set(id, [v[0], v[1], v[2]]);
    if (pin) pinned.add(id); else if (d.creep !== false) still.set(id, 0);
    return rb;
  }
  // ---- falling sections (sleeping giants): a cut-off part of a mega build falls as ONE rigid body made of its blocks'
  // colliders. Every block keeps its id: poses and hits are reported per block, so the game sees no difference. A hard
  // impact breaks off just the blocks near it (so a falling tower crumbles from where it lands), anything the game
  // does to a block (push, remove) frees that block first, and fewer than two blocks left dissolves the section.
  const descOf = new Map(), groups = new Map(), memberOf = new Map(), GROUP_BREAK_V = 3.5;
  const qrot = (q, x, y, z) => { const ix = q.w * x + q.y * z - q.z * y, iy = q.w * y + q.z * x - q.x * z, iz = q.w * z + q.x * y - q.y * x, iw = -q.x * x - q.y * y - q.z * z;
    return [ix * q.w + iw * -q.x + iy * -q.z - iz * -q.y, iy * q.w + iw * -q.y + iz * -q.x - ix * -q.z, iz * q.w + iw * -q.z + ix * -q.y - iy * -q.x]; };
  const qmul = (a, b) => [a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y, a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x, a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w, a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z];
  function memberPose(g, m) {   // world position, rotation, velocity of one block of a falling section
    const t = g.rb.translation(), r = g.rb.rotation(), v = g.rb.linvel(), w = g.rb.angvel(), o = qrot(r, m.lp[0], m.lp[1], m.lp[2]);
    return { p: [t.x + o[0], t.y + o[1], t.z + o[2]], q: qmul(r, m.lq), v: [v.x + w.y * o[2] - w.z * o[1], v.y + w.z * o[0] - w.x * o[2], v.z + w.x * o[1] - w.y * o[0]], w: [w.x, w.y, w.z] };
  }
  // Where Rapier has a voxels shape (0.17+), the section's unit cubes that sit square on one grid share ONE voxels
  // collider instead of a cuboid each (a mega build is almost all such cubes). Anything else in the section (odd
  // shapes, blocks knocked askew) keeps its own collider on the same body.
  const VOX = typeof RAPIER.ColliderDesc.voxels === 'function', voxOf = new Map();   // voxOf: voxels collider handle -> section
  const vkey = (x, y, z) => (x + 512) * 1048576 + (y + 512) * 1024 + (z + 512);
  const VOX_MIN = (typeof self !== 'undefined' && self.TS_VOX_MIN) || 1500;
  const squareOn = q => { const a = qrot(q, 1, 0, 0), b = qrot(q, 0, 1, 0), ax = v => Math.max(Math.abs(v[0]), Math.abs(v[1]), Math.abs(v[2])) > .9995; return ax(a) && ax(b); };
  function makeGroup(gid, ids) {
    const list = ids.filter(id => bodies.has(id) && !memberOf.has(id) && !jointsOf.has(id) && !pinned.has(id));
    if (list.length < 2) return;
    let cx = 0, cy = 0, cz = 0, vx = 0, vy = 0, vz = 0;
    for (const id of list) { const b = bodies.get(id), t = b.translation(), v = b.linvel(); cx += t.x; cy += t.y; cz += t.z; vx += v.x; vy += v.y; vz += v.z; }
    const n = list.length; cx /= n; cy /= n; cz /= n;
    const d0 = descOf.get(list[0]) || {};
    const rb = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(cx, cy, cz).setLinvel(vx / n, vy / n, vz / n).setLinearDamping(d0.ld || .01).setAngularDamping(d0.ad || .05).setCanSleep(true));
    const g = { rb, m: new Map(), vcol: null, grid: null, org: null };
    // the grid: set by the first unit cube that sits square; the others join if they are a whole number of metres from it
    // (only for big sections: against many loose blocks a voxels collider costs more in the narrow phase than cuboids do)
    const useVox = VOX && list.length >= VOX_MIN;
    let org = null; const vox = [], cells = []; let fr = 0, re = 0, ma = 0;
    for (const id of list) {
      const b = bodies.get(id), t = b.translation(), q = b.rotation(), d = descOf.get(id);
      byRb.delete(b.handle); for (let i = 0; i < b.numColliders(); i++) byCol.delete(b.collider(i).handle);
      frozen.delete(id); dependents.delete(id); still.delete(id); autoCcd.delete(id);
      world.removeRigidBody(b); bodies.delete(id);
      const lp = [t.x - cx, t.y - cy, t.z - cz], lq = { x: q.x, y: q.y, z: q.z, w: q.w }, m = { col: null, lp, lq, vox: null };
      if (useVox && d.kind === 'box' && d.hx === .5 && d.hy === .5 && d.hz === .5 && squareOn(lq)) {
        if (!org) org = [lp[0], lp[1], lp[2]];
        const fx = lp[0] - org[0], fy = lp[1] - org[1], fz = lp[2] - org[2], ix = Math.round(fx), iy = Math.round(fy), iz = Math.round(fz);
        if (Math.abs(fx - ix) < .02 && Math.abs(fy - iy) < .02 && Math.abs(fz - iz) < .02 && Math.abs(ix) < 500 && Math.abs(iy) < 500 && Math.abs(iz) < 500) {
          m.vox = [ix, iy, iz]; vox.push(ix, iy, iz); cells.push(id); fr += d.fric; re += d.rest; ma += d.mass; }
      }
      if (!m.vox) { m.col = world.createCollider(collider(d).setTranslation(lp[0], lp[1], lp[2]).setRotation(lq), rb); byCol.set(m.col.handle, id); }
      memberOf.set(id, gid); g.m.set(id, m);
    }
    if (cells.length) {
      const k = cells.length;   // voxel (i,j,k) fills [i, i+1] on each axis, so the collider sits half a block behind the grid origin
      const c = RAPIER.ColliderDesc.voxels(Int32Array.from(vox), { x: 1, y: 1, z: 1 }).setTranslation(org[0] - .5, org[1] - .5, org[2] - .5)
        .setFriction(fr / k).setRestitution(re / k).setDensity(ma / k).setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS);
      g.vcol = world.createCollider(c, rb); g.org = org; g.grid = new Map(); voxOf.set(g.vcol.handle, g);
      for (let i = 0; i < k; i++) g.grid.set(vkey(vox[i * 3], vox[i * 3 + 1], vox[i * 3 + 2]), cells[i]);
    }
    byRb.set(rb.handle, -gid); groups.set(gid, g);
  }
  // which block of a voxel section is at (or nearest to) a point in the world: hits are reported per block
  function voxMember(g, wx, wy, wz) {
    const t = g.rb.translation(), r = g.rb.rotation(), l = qrot({ x: -r.x, y: -r.y, z: -r.z, w: r.w }, wx - t.x, wy - t.y, wz - t.z);
    const ix = Math.round(l[0] - g.org[0]), iy = Math.round(l[1] - g.org[1]), iz = Math.round(l[2] - g.org[2]);
    let best, bd = 1e9;
    for (let R = 0; R <= 3 && best === undefined; R++)
      for (let x = ix - R; x <= ix + R; x++) for (let y = iy - R; y <= iy + R; y++) for (let z = iz - R; z <= iz + R; z++) {
        if (R && Math.max(Math.abs(x - ix), Math.abs(y - iy), Math.abs(z - iz)) < R) continue;
        const id = g.grid.get(vkey(x, y, z)); if (id === undefined) continue;
        const d = (x - l[0] + g.org[0]) ** 2 + (y - l[1] + g.org[1]) ** 2 + (z - l[2] + g.org[2]) ** 2; if (d < bd) { bd = d; best = id; } }
    if (best === undefined) for (const [id, m] of g.m) { if (!m.vox) continue; const d = (m.vox[0] - l[0] + g.org[0]) ** 2 + (m.vox[1] - l[1] + g.org[1]) ** 2 + (m.vox[2] - l[2] + g.org[2]) ** 2; if (d < bd) { bd = d; best = id; } }
    return best === undefined ? -1 : best;
  }
  // a block leaves the section's voxels collider (or gives up its own collider)
  function dropMember(g, m) {
    if (m.vox) { g.vcol.setVoxel(m.vox[0], m.vox[1], m.vox[2], false); g.grid.delete(vkey(m.vox[0], m.vox[1], m.vox[2])); g.dirty = true;
      if (!g.grid.size) { voxOf.delete(g.vcol.handle); world.removeCollider(g.vcol, true); g.vcol = null; g.dirty = false; } }
    else { byCol.delete(m.col.handle); world.removeCollider(m.col, true); }
  }
  const dropGroup = (gid, g) => { if (g.vcol) voxOf.delete(g.vcol.handle); byRb.delete(g.rb.handle); world.removeRigidBody(g.rb); groups.delete(gid); };
  // free blocks from their falling section as normal bodies, moving exactly as they were
  function breakOff(gid, ids) {
    const g = groups.get(gid); if (!g) return;
    for (const id of ids) {
      const m = g.m.get(id); if (!m) continue;
      const s = memberPose(g, m);
      dropMember(g, m); g.m.delete(id); memberOf.delete(id); freedOut.push(id);
      make(id, descOf.get(id), s.p, s.q, s.v, s.w, false, false);
    }
    if (g.m.size < 2) {
      for (const [id, m] of [...g.m]) { const s = memberPose(g, m); if (m.col) byCol.delete(m.col.handle); memberOf.delete(id); freedOut.push(id); make(id, descOf.get(id), s.p, s.q, s.v, s.w, false, false); }
      dropGroup(gid, g);
    } else if (g.dirty) { g.dirty = false; g.rb.recomputeMassPropertiesFromColliders(); }   // (voxels left: the section got lighter)
  }
  // a section that has come to rest (crawling for 0.8 s) stops being one big body: its blocks pin where they lie.
  // Otherwise a fallen tower lying on rubble keeps thousands of colliders in play for as long as anything under it jitters.
  const pinnedOut = [];
  function pinGroup(gid) {
    const g = groups.get(gid); if (!g) return;
    const list = []; for (const [id, m] of g.m) { list.push([id, memberPose(g, m)]); if (m.col) byCol.delete(m.col.handle); memberOf.delete(id); }
    dropGroup(gid, g);
    const Z = [0, 0, 0];
    for (const [id, s] of list) { make(id, descOf.get(id), s.p, s.q, Z, Z, true, false); pinnedOut.push(id); }
  }
  const GROUP_DV = 1.5;
  function massOf(id) {   // Infinity = the ground or anything that doesn't move
    if (id < 0 || pinned.has(id) || frozen.has(id)) return Infinity;
    const gid = memberOf.get(id); if (gid !== undefined) { const g = groups.get(gid); return g ? g.rb.mass() : 1; }
    return (descOf.get(id) || {}).mass || 1;
  }
  const solo = id => { const gid = memberOf.get(id); if (gid !== undefined) breakOff(gid, [id]); };
  // a hard hit on a falling section: the blocks near the hit come off, the rest stays in one piece
  function breakNear(id, sp) {
    const gid = memberOf.get(id); if (gid === undefined) return;
    const g = groups.get(gid), hit = memberPose(g, g.m.get(id)).p, R = Math.min(3, .9 + sp / 8), out = [];
    for (const [mid, m] of g.m) { const s = memberPose(g, m).p; if (Math.hypot(s[0] - hit[0], s[1] - hit[1], s[2] - hit[2]) < R) out.push(mid); }
    if (room <= 0) return;
    if (out.length > room) out.length = room;
    room -= out.length; breakOff(gid, out);
  }
  // a push from the game on a pinned block frees it, unless the world is already past its live-body budget
  const pushable = id => { if (!pinned.has(id)) return true; if (room <= 0) return false; room--; return true; };
  const dropJoint = jid => {
    const j = joints.get(jid); if (!j) return;
    joints.delete(jid);
    for (const id of j.ids) { const s = jointsOf.get(id); if (s) s.delete(jid); }
    try { world.removeImpulseJoint(j.joint, true); } catch (e) {}
  };

  const ops = {
    add(id, d) {
      if (bodies.has(id) || memberOf.has(id)) return;
      descOf.set(id, d); make(id, d, d.p, d.q, d.v, d.w, d.pinned, d.sleeping);
    },
    group(gid, ids) { makeGroup(gid, ids); },
    rm(id) {
      solo(id);
      const rb = bodies.get(id); if (!rb) return; descOf.delete(id);
      const s = jointsOf.get(id); if (s) { for (const jid of [...s]) dropJoint(jid); jointsOf.delete(id); }
      byRb.delete(rb.handle); for (let i = 0; i < rb.numColliders(); i++) byCol.delete(rb.collider(i).handle);
      unfreeze(id);   // whatever rested on it must be free to fall
      world.removeRigidBody(rb); bodies.delete(id); vel.delete(id); still.delete(id); pinned.delete(id); autoCcd.delete(id);
    },
    wake(id) { const gid = memberOf.get(id); if (gid !== undefined) { const g = groups.get(gid); if (g) g.rb.wakeUp(); return; }   // waking a block of a falling section wakes the section
      const rb = bodies.get(id); if (rb && !pinned.has(id)) { unfreeze(id); rb.wakeUp(); } },
    sleep(id) { if (memberOf.has(id)) return; const rb = bodies.get(id); if (rb) rb.sleep(); },
    lv(id, x, y, z) { if (!pushable(id)) return; solo(id); const rb = bodies.get(id); if (rb) { unfreeze(id); rb.setLinvel({ x, y, z }, true); } },
    av(id, x, y, z) { if (!pushable(id)) return; solo(id); const rb = bodies.get(id); if (rb) { unfreeze(id); rb.setAngvel({ x, y, z }, true); } },
    imp(id, x, y, z) { if (!pushable(id)) return; solo(id); const rb = bodies.get(id); if (rb) { unfreeze(id); rb.applyImpulse({ x, y, z }, true); } },
    impAt(id, x, y, z, px, py, pz) { if (!pushable(id)) return; solo(id); const rb = bodies.get(id); if (rb) { unfreeze(id); rb.applyImpulseAtPoint({ x, y, z }, { x: px, y: py, z: pz }, true); } },
    iters(n) { itersN = n; world.numSolverIterations = n; },
    // the pad was cleared: start a fresh world instead of taking tens of thousands of bodies out one at a time
    // (which kept the physics busy for seconds after Rebuild on a 50,000-block build)
    reset() {
      try { world.free(); queue.free(); } catch (e) {}
      for (const m of [bodies, byRb, byCol, vel, still, frozen, dependents, pinned, autoCcd, joints, jointsOf, descOf, groups, memberOf, voxOf]) m.clear();
      brk.length = 0; retire.length = 0; quake = null; active = 0; poseN = 0; activeGroups = 0; over = false; room = 1e9; stepCount = 0;
      newWorld();
    },
    budget(n) { budget = n; },
    unpin(id) { unpin(id); const rb = bodies.get(id); if (rb) rb.wakeUp(); },
    pin(id) { solo(id); const rb = bodies.get(id); if (!rb || pinned.has(id)) return; if (frozen.delete(id)) dependents.delete(id); rb.setBodyType(RAPIER.RigidBodyType.Fixed, false); still.delete(id); pinned.add(id); const c = vel.get(id); c[0] = c[1] = c[2] = 0; },
    joint(jid, a, b, la, fa, lb, fb) {
      solo(a); if (b >= 0) solo(b);
      const ra = bodies.get(a), rbB = b < 0 ? anchor : bodies.get(b);
      if (!ra || !rbB || joints.has(jid)) return;
      unfreeze(a); if (b >= 0) unfreeze(b);
      const v = p => ({ x: p[0], y: p[1], z: p[2] }), r = q => ({ x: q[0], y: q[1], z: q[2], w: q[3] });
      const joint = world.createImpulseJoint(RAPIER.JointData.fixed(v(la), r(fa), v(lb), r(fb)), ra, rbB, false);
      const ids = b < 0 ? [a] : [a, b]; joints.set(jid, { joint, ids });
      for (const id of ids) { let s = jointsOf.get(id); if (!s) jointsOf.set(id, s = new Set()); s.add(jid); }
    },
    unjoint(jid) { dropJoint(jid); },
    quake(what, x, y, z) {
      if (what === 'start' && !quake) {
        for (const id of [...frozen]) unfreeze(id);
        if (budget >= 1e9) {   // classic: everything shakes. In a mega build the game frees blocks within the budget instead
          for (const id of [...pinned]) unpin(id);
          for (const [gid, g] of [...groups]) breakOff(gid, [...g.m.keys()]);
        }
        const kin = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, 0, 0));
        world.createCollider(RAPIER.ColliderDesc.cuboid(300, .5, 300).setTranslation(0, -.5, 0).setFriction(.95), kin);
        ground.setEnabled(false); quake = kin;
      } else if (what === 'move' && quake) quake.setNextKinematicTranslation({ x, y, z });
      else if (what === 'end' && quake) { world.removeRigidBody(quake); ground.setEnabled(true); quake = null; }
    }
  };

  function freezeStill() {
    const ok = [];
    for (const [id, t] of still) {
      if (t < sT || frozen.has(id) || jointsOf.has(id)) continue;
      const rb = bodies.get(id); if (!rb || rb.isSleeping()) continue;
      let calmNbrs = true; const below = [], y = rb.translation().y;
      world.contactPairsWith(rb.collider(0), c => {
        if (!calmNbrs) return;
        const n = byCol.get(c.handle);
        if (n === undefined) return;                      // the ground
        const nb = bodies.get(n);
        if (!frozen.has(n) && !(nb && nb.isSleeping()) && !(still.get(n) >= sT)) { calmNbrs = false; return; }
        if (nb && nb.translation().y < y - .05) below.push(n);
      });
      if (calmNbrs) ok.push([id, rb, below]);
    }
    for (const [id, rb, below] of ok) {
      rb.setBodyType(RAPIER.RigidBodyType.Fixed, false); frozen.add(id);
      const c = vel.get(id); c[0] = c[1] = c[2] = 0;
      for (const n of below) { let s = dependents.get(n); if (!s) dependents.set(n, s = new Set()); s.add(id); }
    }
  }
  // Rapier's world.step() also rebuilds its scene-query tree over EVERY collider after each step. This engine never
  // makes scene queries (no ray casts), so it steps the physics pipeline alone: with thousands of pinned blocks in the
  // world that rebuild cost more than the physics itself. Falls back to world.step() if the internals ever change.
  // (Only Rapier builds that still have a separate query pipeline need this; later ones answer queries from the broad phase.)
  const direct = !!(world.queryPipeline && world.physicsPipeline && world.physicsPipeline.step && world.islands && world.broadPhase && world.narrowPhase && world.ccdSolver);
  const stepWorld = direct   // (reads `world` and `queue` afresh each call: reset() replaces them)
    ? () => world.physicsPipeline.step(world.gravity, world.integrationParameters, world.islands, world.broadPhase, world.narrowPhase, world.bodies, world.colliders, world.impulseJoints, world.multibodyJoints, world.ccdSolver, queue, undefined)
    : () => world.step(queue);
  // The step that frees a pinned block has already bounced the thing that hit it off a fixed wall, so the block would
  // just sit there and a battering ram would stop dead. Hand the momentum over instead: the block leaves with its share
  // of the hitter's speed (60% of an elastic hit) and the hitter keeps the rest and carries on.
  // Only the part of the hit that drives INTO the block counts (along the line between the two centres): debris
  // sliding past a wall doesn't drag the wall along.
  const hitN = [0, 0, 0];
  function closing(pin, other) {
    const rp = bodies.get(pin), vo = vel.get(other); if (!rp || !vo) return 0;
    const a = rp.translation(); let bx, by, bz; const ro = bodies.get(other);
    if (ro) { const b = ro.translation(); bx = b.x; by = b.y; bz = b.z; }
    else { const gid = memberOf.get(other), g = gid !== undefined && groups.get(gid); if (!g) return 0; const s = memberPose(g, g.m.get(other)).p; bx = s[0]; by = s[1]; bz = s[2]; }
    const nx = a.x - bx, ny = a.y - by, nz = a.z - bz, L = Math.hypot(nx, ny, nz) || 1; hitN[0] = nx / L; hitN[1] = ny / L; hitN[2] = nz / L;
    return Math.max(0, vo[0] * hitN[0] + vo[1] * hitN[1] + vo[2] * hitN[2]);
  }
  function shove(pin, other) {   // (right after closing(pin, other): hitN is their line of centres)
    const rb = bodies.get(pin), vo = vel.get(other), mo = massOf(other); if (!rb || !vo || !(mo < 1e12)) return;
    const mp = (descOf.get(pin) || {}).mass || 1, cl = Math.max(0, vo[0] * hitN[0] + vo[1] * hitN[1] + vo[2] * hitN[2]), k = 1.2 * mo / (mp + mo) * cl;
    rb.setLinvel({ x: hitN[0] * k, y: hitN[1] * k, z: hitN[2] * k }, true);
    const c = vel.get(pin); if (c) { c[0] = hitN[0] * k; c[1] = hitN[1] * k; c[2] = hitN[2] * k; }
    const ro = bodies.get(other); if (ro && !memberOf.has(other)) { const f = 1.2 * mp / (mp + mo) * cl; ro.setLinvel({ x: vo[0] - hitN[0] * f, y: vo[1] - hitN[1] * f, z: vo[2] - hitN[2] * f }, true); }
  }
  function stepOnce(dt, hits) {
    world.timestep = dt;
    room = budget - active;
    stepWorld();
    if (world.profilerEnabled) { prof[0] += world.timingBroadPhase(); prof[1] += world.timingNarrowPhase(); prof[2] += world.timingSolver(); prof[3] += world.timingCcd(); prof[4] += world.timingStep(); prof[5] += world.timingIslandConstruction(); prof[6] += world.timingUserChanges(); prof[7] += world.timingCollisionDetection(); }
    // impact speed uses velocities from before this step (the speed at which they met)
    queue.drainCollisionEvents((h1, h2, started) => {
      if (!started) return;
      let a = byCol.has(h1) ? byCol.get(h1) : -1, b = byCol.has(h2) ? byCol.get(h2) : -1;
      // one side is a section's voxels collider: the block that was hit is the one nearest the other thing
      // (or, against the ground or another section, nearest the contact point)
      const ga = voxOf.get(h1), gb = voxOf.get(h2);
      if (ga || gb) {
        let px, py, pz, got = false; const o = ga && gb ? -1 : ga ? b : a, ob = o >= 0 && bodies.get(o);
        if (ob) { const t = ob.translation(); px = t.x; py = t.y; pz = t.z; got = true; }
        else { const c1 = world.getCollider(h1), c2 = world.getCollider(h2);
          if (c1 && c2) world.contactPair(c1, c2, (mf, flipped) => { if (got || !mf.numSolverContacts()) return; const p = mf.solverContactPoint(0); if (p) { px = p.x; py = p.y; pz = p.z; got = true; } }); }
        if (!got) { const t = (ga || gb).rb.translation(); px = t.x; py = t.y - 1e3; pz = t.z; }   // no contact point to be had: the lowest block
        if (ga) a = voxMember(ga, px, py, pz); if (gb) b = voxMember(gb, px, py, pz);
      }
      const va = a >= 0 ? vel.get(a) : null, vb = b >= 0 ? vel.get(b) : null;
      const sp = Math.hypot((va ? va[0] : 0) - (vb ? vb[0] : 0), (va ? va[1] : 0) - (vb ? vb[1] : 0), (va ? va[2] : 0) - (vb ? vb[2] : 0));
      if (sp > HIT_V) { if (frozen.has(a)) unfreeze(a); if (frozen.has(b)) unfreeze(b); }
      // a pinned block comes loose only if the hit could really move it: compare momentum with its own mass
      if (sp > PIN_HIT_V && !over) {
        const ma = a >= 0 ? (descOf.get(a) || {}).mass || 1 : 1e9, mb = b >= 0 ? (descOf.get(b) || {}).mass || 1 : 1e9;
        if (pinned.has(a) && b >= 0 && mb * closing(a, b) / ma > PIN_DV && room-- > 0) { unpin(a); shove(a, b); }
        if (pinned.has(b) && a >= 0 && ma * closing(b, a) / mb > PIN_DV && room-- > 0) { unpin(b); shove(b, a); }
      }
      hits.push(a, b, sp);
      // a falling section breaks where it hits the ground or standing structure, or where something heavy enough
      // (against the whole section's mass) hits it; light debris bouncing off it doesn't shred it
      if (sp > GROUP_BREAK_V && !over) {
        if (memberOf.has(a) && (massOf(b) * sp / massOf(a) > GROUP_DV)) brk.push(a, sp);
        if (memberOf.has(b) && (massOf(a) * sp / massOf(b) > GROUP_DV)) brk.push(b, sp);
      }
    });
    for (let i = 0; i < brk.length; i += 2) breakNear(brk[i], brk[i + 1]);
    brk.length = 0;
    active = 0; poseN = 0; activeGroups = 0;
    world.forEachActiveRigidBody(rb => {
      const id = byRb.get(rb.handle); if (id === undefined) return;
      if (id < 0) {   // a falling section: one body, many blocks
        const g = groups.get(-id); if (!g) return;
        const v = rb.linvel(), v2 = v.x * v.x + v.y * v.y + v.z * v.z;
        if (v2 > VMAX2) { const k = Math.sqrt(VMAX2 / v2); rb.setLinvel({ x: v.x * k, y: v.y * k, z: v.z * k }, true); }
        // A voxels collider reports one "contact started" per thing it touches, not one per block, so a big piece
        // landing would stay whole. Instead: when the section is jolted (its speed changes by 1.5 m/s in one step), the
        // blocks at its contact points break off, as they do for sections made of separate colliders.
        if (g.vcol && !over && room > 0) {
          const pv = g.pv; if (pv) { const jolt = Math.hypot(v.x - pv[0], v.y - pv[1], v.z - pv[2]), sp = Math.hypot(pv[0], pv[1], pv[2]);
            if (jolt > 1.5 && sp > GROUP_BREAK_V) { let n = 0;
              world.contactPairsWith(g.vcol, c2 => { if (n >= 48) return; world.contactPair(g.vcol, c2, mf => { const k = mf.numSolverContacts(); for (let i = 0; i < k && n < 48; i++) { const p = mf.solverContactPoint(i); if (p) { const mid = voxMember(g, p.x, p.y, p.z); if (mid >= 0) { brk.push(mid, sp); n++; } } } }); }); } }
          g.pv = [v.x, v.y, v.z];
        }
        for (const mid of g.m.keys()) { const c = vel.get(mid); if (c) { c[0] = v.x; c[1] = v.y; c[2] = v.z; } }
        let w = rb.angvel(); const gw2 = w.x * w.x + w.y * w.y + w.z * w.z; if (gw2 > 400) { const k = Math.sqrt(400 / gw2); rb.setAngvel({ x: w.x * k, y: w.y * k, z: w.z * k }, true); w = rb.angvel(); }   // (a whole section: 20 rad/s at most)
        g.still = v2 < .0225 && w.x * w.x + w.y * w.y + w.z * w.z < .09 ? (g.still || 0) + dt : 0;
        if (g.still >= .8) retire.push(-id);
        active++; activeGroups++; poseN += g.m.size; return;
      }
      poseN++;
      let v = rb.linvel(); const c = vel.get(id);
      let v2 = v.x * v.x + v.y * v.y + v.z * v.z;
      // safety for the destruction dials: a broken body is dropped below the world (the game removes it), anything
      // faster than the cap is slowed to it, and anything fast enough to tunnel gets continuous collision
      if (!(v2 < 1e12)) { rb.setLinvel({ x: 0, y: 0, z: 0 }, true); rb.setAngvel({ x: 0, y: 0, z: 0 }, true); rb.setTranslation({ x: 0, y: -500, z: 0 }, true); v = rb.linvel(); v2 = 0; }
      else if (v2 > VMAX2) { const k = Math.sqrt(VMAX2 / v2); rb.setLinvel({ x: v.x * k, y: v.y * k, z: v.z * k }, true); v = rb.linvel(); v2 = VMAX2; }
      // continuous collision only while a body is fast enough to tunnel: it is costly, so it goes off again below 25 m/s
      if (v2 > CCD_V2) { if (!rb.isCcdEnabled()) { rb.enableCcd(true); autoCcd.add(id); } }
      else if (v2 < 625 && autoCcd.size && autoCcd.delete(id)) rb.enableCcd(false);
      c[0] = v.x; c[1] = v.y; c[2] = v.z; active++;
      if (v2 > MOVED_V2 && dependents.has(id)) unfreeze(id);   // it moved: free whatever froze on top of it
      let w = rb.angvel(); const w2 = w.x * w.x + w.y * w.y + w.z * w.z;
      if (w2 > WMAX2) { const k = Math.sqrt(WMAX2 / w2); rb.setAngvel({ x: w.x * k, y: w.y * k, z: w.z * k }, true); w = rb.angvel(); }
      if (!still.has(id)) return;
      still.set(id, v2 < sV2 && w.x * w.x + w.y * w.y + w.z * w.z < sW2 ? still.get(id) + dt : 0);
    });
    if (brk.length) { for (let i = 0; i < brk.length; i += 2) breakNear(brk[i], brk[i + 1]); brk.length = 0; }   // (voxel sections jolted this step)
    if (retire.length) {
      for (const gid of retire) { const g = groups.get(gid); if (!g) continue;
        // never pin a block that is pressed into the ground: leave the section live so the solver can push it back out
        let sunk = false; for (const [id, m] of g.m) { const d = descOf.get(id), h = d.kind === 'box' ? Math.min(d.hx, d.hy, d.hz) : d.r || .3; if (memberPose(g, m).p[1] < h - .12) { sunk = true; break; } }
        if (sunk) { g.still = 0; continue; }
        active--; activeGroups--; poseN -= g.m.size; pinGroup(gid); }
      retire.length = 0;
    }
    over = active > budget;
    const busy = active > BUSY; sV2 = busy ? BUSY_V2 : STILL_V2; sW2 = busy ? BUSY_W2 : STILL_W2; sT = busy ? BUSY_T : STILL_T;
    if (++stepCount % CHECK === 0 && !quake) freezeStill();
  }

  function run(cmds) {
    const hits = []; let steps = 0, ms = 0; unpinnedOut = []; freedOut = []; pinnedOut.length = 0;
    for (const c of cmds) {
      if (c[0] === 'step') { const t0 = performance.now(); for (let i = 0; i < c[1]; i++) { stepOnce(c[2], hits); steps++; } ms += performance.now() - t0; }
      else { const f = ops[c[0]]; if (f) f(c[1], c[2], c[3], c[4], c[5], c[6], c[7], c[8]); }
    }
    const poses = new Float32Array(poseN * POSE); let k = 0;
    if (steps) world.forEachActiveRigidBody(rb => {
      const id = byRb.get(rb.handle); if (id === undefined || k >= poses.length) return;
      if (id < 0) {
        const g = groups.get(-id); if (!g) return;
        for (const [mid, m] of g.m) { if (k >= poses.length) break; const s = memberPose(g, m);
          poses[k++] = mid; poses[k++] = s.p[0]; poses[k++] = s.p[1]; poses[k++] = s.p[2]; poses[k++] = s.q[0]; poses[k++] = s.q[1]; poses[k++] = s.q[2]; poses[k++] = s.q[3];
          poses[k++] = s.v[0]; poses[k++] = s.v[1]; poses[k++] = s.v[2]; poses[k++] = s.w[0]; poses[k++] = s.w[1]; poses[k++] = s.w[2]; }
        return;
      }
      const t = rb.translation(), r = rb.rotation(), v = rb.linvel(), w = rb.angvel();
      poses[k++] = id; poses[k++] = t.x; poses[k++] = t.y; poses[k++] = t.z; poses[k++] = r.x; poses[k++] = r.y; poses[k++] = r.z; poses[k++] = r.w;
      poses[k++] = v.x; poses[k++] = v.y; poses[k++] = v.z; poses[k++] = w.x; poses[k++] = w.y; poses[k++] = w.z;
    });
    return { poses: k === poses.length ? poses : poses.slice(0, k), hits: new Float32Array(hits), active: steps ? active : -1, steps, ms, bodies: bodies.size, frozen: frozen.size, pinned: pinned.size, groups: groups.size, ag: activeGroups, unpinned: unpinnedOut.length ? Int32Array.from(unpinnedOut) : null, freed: freedOut.length ? Int32Array.from(freedOut) : null, pinnedNew: pinnedOut.length ? Int32Array.from(pinnedOut) : null, colliders: poseN, prof: prof.slice() };
  }
  return { run };
}
