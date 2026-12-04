// ================= Sleeping giants: mega builds cost only what a hit can actually move =================
// In a big build (1,500+ blocks) every standing block is "frozen": dormant (outside the simulation) or pinned (a FIXED
// body, so debris bounces off it without waking the tower). The game keeps a support graph — what each block rests
// on — and only these wake a block: a blast strong enough to move it (and reaching it: blocks buried inside a solid
// mass are shielded), a hard hit (the engine unpins it), or losing everything that held it up. A block that loses its
// support wakes at once together with everything resting on it, so a cut-off tower falls as one; the wake-ups are
// spread over frames (GIANT.budget new bodies per frame) so even a nuke never piles thousands of new bodies into one frame.
const GIANT_MIN = 1500, G_MOVED = .08, G_DV = 1.2, G_DV_BURIED = 10;
function giantsReset() { if (GIANT.on) P.setBudget(1e9); GIANT.on = false; GIANT.watch.clear(); GIANT.queue = []; GIANT.qi = 0; GIANT.cut = []; GIANT.thrown = []; GIANT.fly = []; RUBBLE.clear(); GIANT.flyT = 0; }
function gBuild() {
  GIANT.dirty = false; giantsReset();
  const bl = objs.filter(o => o.type === 'block' && !o.gone && !o.chunk && o.mat !== 'domino');
  for (const o of objs) { o.gsup = o.gdep = o.gnb = undefined; o.glive = o.gfall = o.gq = false; if (o.ghid) gShow(o); }
  if (bl.length < GIANT_MIN || bonds.size || megaClassic()) { P.setBudget(1e9); return; }
  GIANT.on = true; GIANT.bodyBudget = megaBudget(); GIANT.slowmo = megaSlowmo(); P.setBudget(GIANT.slowmo ? 1e9 : GIANT.bodyBudget);
  // spatial hash (1 m cells) of every block's bounds
  const H = new Map(), key = (x, y, z) => (x + 512) * 1048576 + (y + 512) * 1024 + (z + 512);
  for (const o of bl) {
    const a = o.body.getAABB(); o.gA = a; o.gsup = []; o.gdep = []; o.gnb = []; o.gground = a.lowerBound.y < .06; o.gface = 0;
    for (let x = Math.floor(a.lowerBound.x); x <= Math.floor(a.upperBound.x); x++) for (let y = Math.floor(a.lowerBound.y); y <= Math.floor(a.upperBound.y); y++)
      for (let z = Math.floor(a.lowerBound.z); z <= Math.floor(a.upperBound.z); z++) { const k = key(x, y, z); let c = H.get(k); if (!c) H.set(k, c = []); c.push(o); }
  }
  const ov = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0);   // overlap length (negative = gap)
  for (const o of bl) {
    const a = o.gA, seen = new Set();
    for (let x = Math.floor(a.lowerBound.x - .1); x <= Math.floor(a.upperBound.x + .1); x++) for (let y = Math.floor(a.lowerBound.y - .1); y <= Math.floor(a.upperBound.y + .1); y++)
      for (let z = Math.floor(a.lowerBound.z - .1); z <= Math.floor(a.upperBound.z + .1); z++) {
        const c = H.get(key(x, y, z)); if (!c) continue;
        for (const q of c) {
          if (q === o || seen.has(q)) continue; seen.add(q);
          const b = q.gA, ox = ov(a.lowerBound.x, a.upperBound.x, b.lowerBound.x, b.upperBound.x), oy = ov(a.lowerBound.y, a.upperBound.y, b.lowerBound.y, b.upperBound.y), oz = ov(a.lowerBound.z, a.upperBound.z, b.lowerBound.z, b.upperBound.z);
          const T = .06, sx = a.upperBound.x - a.lowerBound.x, sy = a.upperBound.y - a.lowerBound.y, sz = a.upperBound.z - a.lowerBound.z;
          // face contact: touching (gap under T) on one axis, real overlap on the other two
          if (oy > -T && oy < T && ox > .05 && oz > .05) {
            if (b.upperBound.y <= a.lowerBound.y + T) { o.gsup.push(q); q.gdep.push(o); o.gface |= 1; }   // q holds o up
            else o.gface |= 2;
            o.gnb.push(q);
          } else if (ox > -T && ox < T && oy > Math.min(.05, sy * .3) && oz > .05) { o.gnb.push(q); o.gface |= b.lowerBound.x > a.lowerBound.x ? 4 : 8; }
          else if (oz > -T && oz < T && oy > Math.min(.05, sy * .3) && ox > .05) { o.gnb.push(q); o.gface |= b.lowerBound.z > a.lowerBound.z ? 16 : 32; }
          void sx; void sz;
        }
      }
    if (o.gground) o.gface |= 1;
    o.gexp = o.gface !== 63;   // exposed = at least one face open to the air
  }
  // blocks boxed in on all six sides aren't drawn (or shadowed) until a neighbour leaves
  for (const o of bl) if (!o.gexp && o.batch && !o.mesh) { o.batch.remove(o); o.ghid = true; o.mdirty = false; GIANT.stats.hidden = (GIANT.stats.hidden || 0) + 1; }
}
function gShow(o) { if (!o.ghid) return; o.ghid = false; if (!o.gone) batchFor(o.spec).add(o); }
function gExpose(n) { n.gexp = true; if (n.ghid) gShow(n); }
// is o still held up? ground, a frozen supporter, or a supporter that came loose but hasn't moved
const gMoving = s => s.gq || s.gfall || s.gone || (s.glive && s.body.position.distanceTo(s.gpos) > G_MOVED);
function gSupported(o) {
  if (o.gground) return true;
  for (const s of o.gsup || []) if (!s.gone && ((gFrozen(s) && !s.gq) || (s.glive && !gMoving(s)))) return true;
  return false;
}
// a block left the structure (moved away, removed): cut it out of the graph and re-check what it held up
function gDetach(s) {
  if (!s.gdep) return;
  const deps = s.gdep; s.gdep = [];
  for (const n of s.gnb || []) gExpose(n);
  // (blocks thrown as ballistic debris have left the graph: their lists are gone, so every look-up is guarded)
  for (const d of deps) { if (!d.gsup) continue; const i = d.gsup.indexOf(s); if (i >= 0) d.gsup.splice(i, 1); if (gFrozen(d) && !d.gq && !gSupported(d)) gEnqueue(d, null, true); }
  for (const u of s.gsup || []) { if (!u.gdep) continue; const i = u.gdep.indexOf(s); if (i >= 0) u.gdep.splice(i, 1); }
}
// queue a frozen block to wake. imp: a blast impulse to give it; falling: it lost its support, so everything it holds
// is cut off too (decided now, so a severed tower comes down together rather than floor by floor)
function gEnqueue(o, imp, falling) {
  if (o.gq || !gFrozen(o)) return;
  o.gq = true; o.gfall = !!falling;
  if (falling) { GIANT.cut.push(o); GIANT.stats.cascaded++; for (const d of o.gdep || []) if (gFrozen(d) && !d.gq && !gSupported(d)) gEnqueue(d, null, true); }
  else GIANT.queue.push({ o, imp });
}
// blocks cut off from the ground this frame wake together, and each connected piece falls as one rigid section
function gDropCut() {
  const cut = GIANT.cut; if (!cut.length) return; GIANT.cut = [];
  const set = new Set(cut);
  for (const o of cut) { if (o.gq) gWakeNow(o, null); }
  const seen = new Set();
  for (const o of cut) {
    if (seen.has(o) || o.gone) continue;
    const comp = [], stack = [o]; seen.add(o);
    while (stack.length) { const a = stack.pop(); comp.push(a); for (const n of a.gnb || []) if (set.has(n) && !seen.has(n) && !n.gone) { seen.add(n); stack.push(n); } }
    if (comp.length > 1) { P.group(comp.map(c => c.body)); GIANT.stats.sections = (GIANT.stats.sections || 0) + 1; }
  }
}
function gWakeNow(o, imp) {
  o.gq = false; if (o.gone) return;
  o.glive = true; if (o.ghid) gShow(o);
  if (o.dormant) { unDormant(o); o.body.attach(false, false); } else if (o.body.pinned) P.unpin(o.body); else o.body.wakeUp();
  o.gpos = o.body.position.clone(); GIANT.stats.woken++;
  if (imp) { o.body.applyImpulse(imp.v); if (imp.w) o.body.setAngularVelocity(imp.w[0], imp.w[1], imp.w[2]); }
  if (o.gfall) gDetach(o); else GIANT.watch.add(o);
  for (const n of o.gnb || []) gExpose(n);
}
// the engine freed a pinned block (hit hard, pushed, shaken loose)
function gOnUnpin(pb) {
  const o = pb.userData; if (!o || o.gone || o.glive || !o.gsup) return;
  o.glive = true; if (o.ghid) gShow(o); o.gpos = pb.position.clone(); GIANT.stats.hits = (GIANT.stats.hits || 0) + 1;
  GIANT.watch.add(o);
  for (const n of o.gnb) gExpose(n);
}
P.onUnpin = gOnUnpin;
// every frame: rebuild the graph after a new build, wake queued blocks within budget, watch loose blocks
function giantsTick() {
  if (GIANT.dirty && mode === 'throw') gBuild();
  if (!GIANT.on) return;
  GIANT.blast = 0;
  gFlyTick(simTime - (GIANT.flyT || simTime)); GIANT.flyT = simTime;
  let n = 0;
  gDropCut(); xrayTick(); if (++GIANT.rn % 12 === 0) gRetire();
  while (GIANT.qi < GIANT.queue.length && n < GIANT.budget) { const e = GIANT.queue[GIANT.qi++]; if (e.o.gq) { gWakeNow(e.o, e.imp); n++; } }
  if (GIANT.qi >= GIANT.queue.length) { GIANT.queue = []; GIANT.qi = 0; }
  for (const s of GIANT.watch) {
    if (gMoving(s)) { GIANT.watch.delete(s); gDetach(s); continue; }
    // came loose but stayed put (a glancing hit): after a still second it pins back into the structure
    const v = s.body.velocity, still = s.body.isSleeping() || v.x * v.x + v.y * v.y + v.z * v.z < .0025;
    s.gstill = still ? (s.gstill || 0) + 1 / 60 : 0;
    if (s.gstill > 1 && s.body.inWorld) { s.gstill = 0; GIANT.watch.delete(s); s.glive = false; P.pin(s.body); GIANT.stats.repinned = (GIANT.stats.repinned || 0) + 1; }
  }
}
// after a blast: neighbouring blocks it threw leave as rigid chunks (up to 48 blocks) that break apart where they land
const G_CHUNK = 48;
function gChunkBlast() {
  const thrown = GIANT.thrown; if (!thrown.length) return; GIANT.thrown = [];
  const set = new Set(thrown), seen = new Set();
  for (const o of thrown) {
    if (seen.has(o) || o.gone) continue;
    const comp = [], stack = [o]; seen.add(o);
    while (stack.length && comp.length < G_CHUNK) { const a = stack.pop(); comp.push(a); for (const n of a.gnb || []) if (set.has(n) && !seen.has(n) && !n.gone) { seen.add(n); stack.push(n); } }
    for (const a of stack) seen.delete(a);   // left over past the size cap: they start the next chunk
    if (comp.length > 1) { P.group(comp.map(c => c.body)); GIANT.stats.chunks = (GIANT.stats.chunks || 0) + 1; }
  }
}
// the budget governor: in a mega build past the device's live-body budget, extra detail (fracture chunks, shards) is skipped
const gOverBudget = () => GIANT.on && !GIANT.slowmo && P.activeCount > GIANT.bodyBudget;
// ---- ballistic debris: gravity, spin and the ground, but no block-to-block collisions. Used only past the body
// budget, for blocks a blast throws hard (they're in the air among thousands of others, where nobody can tell).
// They land on a rubble height map, so they pile up, and then become ordinary resting blocks again.
const RUBBLE = new Map(), rkey = (x, z) => (Math.floor(x) + 2048) * 4096 + Math.floor(z) + 2048;
const rubbleAt = (x, z) => RUBBLE.get(rkey(x, z)) || 0;
function gFly(o, vx, vy, vz, w) {
  if (o.ghid) gShow(o);
  if (o.dormant) unDormant(o); else if (o.body.inWorld) o.body.detach();
  o.gq = false; o.glive = true; gDetach(o); o.gsup = o.gdep = o.gnb = undefined;
  const sp = Math.hypot(vx, vy, vz), k = sp > 60 ? 60 / sp : 1;   // the same speed cap as real bodies (well, close)
  o.fly = { v: new V3(vx * k, vy * k, vz * k), w: w || [0, 0, 0], h: o.body.boundingRadius * .75 };
  GIANT.fly.push(o); GIANT.stats.flown = (GIANT.stats.flown || 0) + 1;
}
const _fq = new THREE.Quaternion(), _fe = new THREE.Quaternion(), _feu = new THREE.Euler();
function gFlyTick(dt) {
  if (!GIANT.fly.length || dt <= 0) return;
  const keep = [];
  for (const o of GIANT.fly) {
    if (o.gone) continue;
    const f = o.fly, p = o.body.position, q = o.body.quaternion;
    f.v.y += -20 * dt; p.x += f.v.x * dt; p.y += f.v.y * dt; p.z += f.v.z * dt;
    _fq.set(q.x, q.y, q.z, q.w); _fe.setFromEuler(_feu.set(f.w[0] * dt, f.w[1] * dt, f.w[2] * dt)); _fq.multiply(_fe); q.set(_fq.x, _fq.y, _fq.z, _fq.w);
    o.body.velocity.copy(f.v); o.mdirty = true;
    const floor = rubbleAt(p.x, p.z);
    if (p.y - f.h <= floor && f.v.y < 0) {
      // landed: settle flat at a random yaw on top of the pile, raise the pile, and rest like any other block
      p.y = floor + f.h; const yaw = Math.random() * 6.283; q.set(0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2));
      RUBBLE.set(rkey(p.x, p.z), floor + f.h * 1.3);
      o.body.velocity.set(0, 0, 0); o.fly = null; o.glive = false; makeDormant(o);
      if (Math.random() < .25) dustPuff(o, 8);
      continue;
    }
    if (p.y < -30 || Math.abs(p.x) > 400 || Math.abs(p.z) > 400) { removeObj(o); continue; }
    keep.push(o);
  }
  GIANT.fly = keep;
}
// ---- rubble retirement: in a mega build, a block that has crawled (under 0.15 m/s, barely turning) for 0.8 s is done
// moving. It pins where it lies — drawn, solid, free — until a real hit frees it again. Keeps a landed collapse from
// staying expensive while thousands of pieces jitter against each other.
function gRetire() {
  const dt = 12 / 60;
  for (const pb of P.awake()) {
    const o = pb.userData; if (!o || o.gone || o.type !== 'block' || pb.sect || pb.pinned || o.fly) continue;
    const v = pb.velocity, w = pb.angularVelocity;
    if (v.x * v.x + v.y * v.y + v.z * v.z < .0225 && w.x * w.x + w.y * w.y + w.z * w.z < .09) { pb.rt = (pb.rt || 0) + dt; if (pb.rt >= .8) { pb.rt = 0; P.pin(pb); GIANT.stats.retired = (GIANT.stats.retired || 0) + 1; if (o.gsup) { o.glive = false; GIANT.watch.delete(o); } } }
    else pb.rt = 0;
  }
}
// a blast asks whether (and how) to move frozen block q. Returns true when the blast should treat q normally now.
function gBlast(q, vx, vy, vz, w) {
  const dv = Math.hypot(vx, vy, vz) / q.body.mass;
  if (dv < G_DV || (!q.gexp && dv < G_DV_BURIED)) { GIANT.stats.skipped++; return false; }   // too weak, or shielded by the blocks around it
  // past the body budget, the extra blocks a blast throws fly as ballistic debris instead of joining the physics
  if (!GIANT.slowmo && P.activeCount + GIANT.blast > GIANT.bodyBudget) { gFly(q, vx / q.body.mass, vy / q.body.mass, vz / q.body.mass, w); return false; }
  if (GIANT.blast < GIANT.blastBudget) { GIANT.blast++; gWakeNow(q, null); GIANT.thrown.push(q); return true; }
  gEnqueue(q, { v: new V3(vx, vy, vz), w }, false); return false;
}
