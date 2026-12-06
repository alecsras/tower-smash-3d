// ================= physics =================
// The engine (Rapier 0.15 + engine.js) is embedded as text. It runs in a Web Worker (its own thread, so the screen and
// touch stay smooth while a big collapse is computed) on devices with 4+ cores, unless turned off in Settings.
// Automated tests keep the main thread so they can step physics directly; ?worker=1 / ?worker=0 force either way.
const WORKER_AUTO = typeof Worker !== 'undefined' && (navigator.hardwareConcurrency || 2) >= 4 && !navigator.webdriver;
const PHYS_WORKER = /[?&]worker=1\b/.test(location.search) || (!/[?&]worker=0\b/.test(location.search) && (SAVE.physWorker === true || (SAVE.physWorker == null && WORKER_AUTO)));
bootStep(.55, 'Starting the physics engine…');
let P;
const ENGINE_SRC = document.getElementById('engineSrc').textContent;
try { P = await makePhysics({ src: ENGINE_SRC, worker: PHYS_WORKER }); }
catch (e) {
  if (!PHYS_WORKER) { bootFail(); throw e; }
  try { P = await makePhysics({ src: ENGINE_SRC, worker: false }); } catch (e2) { bootFail(); throw e2; }   // no worker here: physics on the main thread
}
bootStep(.8, 'Raising the castle…');

// ---- Dormant blocks: resting pieces far from any action are drawn but NOT simulated. ----
// They sit in a spatial hash and join the physics world (still asleep) the moment anything
// moving comes near, so a 5,000-block castle costs almost nothing until you hit it.
const HC = 2, dormant = new Map();
const hkey = (x, y, z) => ((x + 300) * 700 + (y + 300)) * 700 + (z + 300);
const overlap = (a, b, pad) => b.lowerBound.x <= a.upperBound.x + pad && b.upperBound.x >= a.lowerBound.x - pad &&
  b.lowerBound.y <= a.upperBound.y + pad && b.upperBound.y >= a.lowerBound.y - pad && b.lowerBound.z <= a.upperBound.z + pad && b.upperBound.z >= a.lowerBound.z - pad;
function forCells(a, pad, fn) {
  for (let x = Math.floor((a.lowerBound.x - pad) / HC); x <= Math.floor((a.upperBound.x + pad) / HC); x++)
    for (let y = Math.floor((a.lowerBound.y - pad) / HC); y <= Math.floor((a.upperBound.y + pad) / HC); y++)
      for (let z = Math.floor((a.lowerBound.z - pad) / HC); z <= Math.floor((a.upperBound.z + pad) / HC); z++) fn(hkey(x, y, z));
}
// ---- sleeping giants (see 1495-giants.js): shared state, declared here so builds made during start-up can use it ----
const GIANT = { on: false, dirty: false, watch: new Set(), queue: [], cut: [], thrown: [], fly: [], flyT: 0, rn: 0, blastBudget: 2500, bodyBudget: 1500, qi: 0, wakes: 0, blast: 0, budget: 300, stats: { woken: 0, skipped: 0, cascaded: 0 } };
const gFrozen = o => !o.gone && !o.glive && (o.dormant || o.body.pinned);
function makeDormant(o) {
  if (o.gmoved && o.gsup) gToRubble(o); else if (o.glive) { o.glive = false; o.gfall = false; GIANT.watch.delete(o); }
  o.dormant = true; o.aabb = o.body.getAABB(); o.cells = [];
  forCells(o.aabb, 0, k => { let st = dormant.get(k); if (!st) dormant.set(k, st = new Set()); st.add(o); o.cells.push(k); });
}
function unDormant(o) {
  for (const k of o.cells) { const st = dormant.get(k); if (st) { st.delete(o); if (!st.size) dormant.delete(k); } }
  o.cells = null; o.dormant = false;
}
// (mega builds: a block boxed in on all six sides stays out of the physics world until a neighbour leaves. Nothing can
// touch it, and a black hole near a solid 50,000-block build used to pull 27,000 of them in, which took most of a second)
function activate(o) { if (!o.dormant || o.gone) return; if (GIANT.on && o.gsup && !o.gexp && !o.glive) return; unDormant(o); o.body.attach(true, GIANT.on && !!o.gsup && !o.glive); if (o.bonds) wakeBonded(o); }   // joins asleep
function activateNear(aabb, pad) {
  const found = new Set();
  forCells(aabb, pad, k => { const st = dormant.get(k); if (st) for (const o of st) if (overlap(aabb, o.aabb, pad)) found.add(o); });
  for (const o of found) activate(o);
}
function preActivate() {   // anything awake pulls nearby dormant blocks into the simulation
  if (!dormant.size) return;
  // A falling section sweeps once, as one box around all its blocks, not once per block: thousands of blocks moving
  // together through a solid build each searched the same cells every frame (a nuke on Monolith spent 18 s a frame here).
  let secs = null;
  for (const pb of [...P.bodies()]) {
    if (pb.isSleeping()) continue;
    if (pb.userData && pb.userData.bonds) wakeBonded(pb.userData);
    // how far it can reach in the next three frames. Spin moves nothing further than the block's own corners, so it adds
    // at most 2 m/s here: a block spinning wildly after a blast used to search a kilometre of empty cells every frame.
    const sp = Math.min(pb.velocity.length(), 240) + Math.min(pb.angularVelocity.length() * pb.boundingRadius, 2);
    if (pb.sect) {
      const p = pb.position, r = pb.boundingRadius; if (!secs) secs = new Map(); const s = secs.get(pb.sect);
      if (!s) secs.set(pb.sect, { lowerBound: { x: p.x - r, y: p.y - r, z: p.z - r }, upperBound: { x: p.x + r, y: p.y + r, z: p.z + r }, sp });
      else { const l = s.lowerBound, u = s.upperBound;
        if (p.x - r < l.x) l.x = p.x - r; if (p.y - r < l.y) l.y = p.y - r; if (p.z - r < l.z) l.z = p.z - r; if (p.x + r > u.x) u.x = p.x + r; if (p.y + r > u.y) u.y = p.y + r; if (p.z + r > u.z) u.z = p.z + r; if (sp > s.sp) s.sp = sp; }
      continue;
    }
    activateNear(pb.getAABB(), .25 + sp / 60 * 3);
  }
  if (secs) for (const s of secs.values()) activateNear(s, .25 + Math.min(s.sp, 60) / 60 * 3);
}
// while a collapse is still going, sleeping blocks far from anything awake leave the world too
// (sleeping bodies still cost broadphase time and per-frame bookkeeping in very large builds)
function deactivateCalm() {
  const hot = new Set(); let n = 0;
  for (const pb of P.bodies()) { n++; if (!pb.isSleeping()) forCells(pb.getAABB(), 1.5, k => hot.add(k)); }
  if (n < 1500) return;
  // (mega builds: pinned blocks stay in the world while a collapse is going. They cost almost nothing there, and
  // pulling thousands out at once, only to put them back as debris rolls near, made the physics stutter every second)
  for (const pb of [...P.bodies()]) { const o = pb.userData;
    if (!o || o.type !== 'block' || o.gone || !pb.isSleeping() || o.bonds || pb.pinned || footNear(pb.position, 4)) continue;   // (never from under the character's feet)
    let near = false; forCells(pb.getAABB(), .3, k => { if (hot.has(k)) near = true; }); if (near) continue;
    pb.detach(); makeDormant(o); }
}
function deactivateResting() {      // once everything has settled, send sleeping blocks back to dormancy
  let left = GIANT.on ? 400 : Infinity;   // mega builds: a few hundred at a time (called once a second), never thousands in one frame
  for (const pb of [...P.bodies()]) { const o = pb.userData; if (o && o.type === 'block' && !o.gone && pb.isSleeping()) {
    if (left-- <= 0) break;
    if (footNear(pb.position, 4)) continue;
    if (o.bonds && o.bonds.some(b => { const q = b.a === o ? b.b : b.a; return q && !q.gone && !q.dormant && !q.body.isSleeping(); })) continue;
    if (o.bonds) dropJointsOf(o); pb.detach(); makeDormant(o); } }
}

