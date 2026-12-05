// ================= Sleeping giants: mega builds cost only what a hit can actually move =================
// In a big build (1,500+ blocks) every standing block is "frozen": dormant (outside the simulation) or pinned (a FIXED
// body, so debris bounces off it without waking the tower). The game keeps a support graph — what each block rests
// on — and only these wake a block: a blast strong enough to move it (and reaching it: blocks buried inside a solid
// mass are shielded), a hard hit (the engine unpins it), or losing everything that held it up. A block that loses its
// support wakes at once together with everything resting on it, so a cut-off tower falls as one; the wake-ups are
// spread over frames (GIANT.budget new bodies per frame) so even a nuke never piles thousands of new bodies into one frame.
const GIANT_MIN = 1500, G_MOVED = .08, G_DV = 1.2, G_DV_BURIED = 10;
// the engine's live-body budget (1e9 = none). Kept while leftovers of a mega collapse are still moving in build mode.
function gSetBudget(n) { if (GIANT.engBudget !== n) { GIANT.engBudget = n; P.setBudget(n); } }
// 1 m cells → the blocks whose bounds reached into them when they were listed (the structure as built, and cubes of
// debris where they landed). Blocks that have since left stay listed, so gSolidAt() checks each one is still about
// there: standing structure, a piece that came loose but has barely moved, or landed debris.
const GCELL = new Map(), gkey = (x, y, z) => (x + 512) * 1048576 + (y + 512) * 1024 + (z + 512);
// the block that fills this point, if any (tested against where the block is now, as an upright box)
function gSolidAt(x, y, z, self) {
  const c = GCELL.get(gkey(Math.floor(x), Math.floor(y), Math.floor(z))); if (!c) return null;
  for (const o of c) { if (o === self || o.gone || o.fly) continue;   // (frozen or loose, it only has to be there)
    const a = o.gA, l = a.lowerBound, u = a.upperBound, p = o.body.position;
    const hx = (u.x - l.x) / 2, hy = (u.y - l.y) / 2, hz = (u.z - l.z) / 2;
    if (Math.abs(x - p.x) < hx && Math.abs(y - p.y) < hy && Math.abs(z - p.z) < hz &&
      Math.abs(p.x * 2 - l.x - u.x) < 1 && Math.abs(p.y * 2 - l.y - u.y) < 1 && Math.abs(p.z * 2 - l.z - u.z) < 1) return o; }   // (within half a metre of where it was listed)
  return null;
}
function giantsReset(keepBudget, drop) {
  // debris still in the air must not be left hanging there: it carries on as ordinary bodies
  if (!drop) for (const o of GIANT.fly) if (!o.gone && o.fly) { o.body.velocity.copy(o.fly.v); o.fly = null; o.glive = false; o.body.attach(false, false); }
  if (!keepBudget) gSetBudget(1e9); GIANT.on = false; GIANT.watch.clear(); GIANT.queue = []; GIANT.qi = 0; GIANT.cut = []; GIANT.thrown = []; GIANT.fly = []; RUBBLE.clear(); RTOP.clear(); GCELL.clear(); GIANT.flyT = 0;
}
function gBuild() {
  GIANT.dirty = false; giantsReset(true);
  const bl = objs.filter(o => o.type === 'block' && !o.gone && !o.chunk && o.mat !== 'domino');
  for (const o of objs) { o.gsup = o.gdep = o.gnb = undefined; o.glive = o.gfall = o.gq = o.gmoved = o.gaway = false; o.gtop = undefined; if (o.ghid) gShow(o); }
  if (bl.length < GIANT_MIN || bonds.size || megaClassic()) { gSetBudget(1e9); return; }
  GIANT.on = true; GIANT.bodyBudget = megaBudget(); GIANT.slowmo = megaSlowmo(); gSetBudget(GIANT.slowmo ? 1e9 : GIANT.bodyBudget);
  // spatial hash (1 m cells) of every block's bounds
  const H = GCELL, key = gkey;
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
  // the height map flying debris lands on starts as the structure itself: per 1 m cell, the top standing block
  for (const o of bl) { const a = o.gA;
    for (let x = Math.floor(a.lowerBound.x + .05); x <= Math.floor(a.upperBound.x - .05); x++) for (let z = Math.floor(a.lowerBound.z + .05); z <= Math.floor(a.upperBound.z - .05); z++) {
      const k = rkey(x, z); if (a.upperBound.y > (RUBBLE.get(k) || 0)) { RUBBLE.set(k, a.upperBound.y); RTOP.set(k, o); } } }
  for (const [k, o] of RTOP) (o.gtop || (o.gtop = [])).push(k);
  // blocks boxed in on all six sides aren't drawn (or shadowed) until a neighbour leaves
  for (const o of bl) if (!o.gexp && o.batch && !o.mesh) { o.batch.remove(o); o.ghid = true; o.mdirty = false; GIANT.stats.hidden = (GIANT.stats.hidden || 0) + 1; }
}
function gShow(o) { if (!o.ghid) return; o.ghid = false; if (!o.gone) batchFor(o.spec).add(o); }
function gExpose(n) { n.gexp = true; if (n.ghid) gShow(n); }
// back to classic physics for what's on the pad (the builder's gravity test): nothing hidden, nothing pinned by the graph
function giantsOff() { for (const o of objs) if (o.ghid) gShow(o); giantsReset(); GIANT.dirty = true; }
// an earthquake on a mega build: shaking loose everything at once would be tens of thousands of bodies, so each wave
// frees the highest exposed blocks with a sideways shove, as many as the body budget has room for
function gQuakeWave(first) {
  const room = Math.floor(GIANT.bodyBudget * (first ? .6 : .9)) - liveLoad() - (GIANT.queue.length - GIANT.qi); if (room < 20) return;
  const top = objs.filter(o => o.gsup && o.gexp && !o.gone && !o.gq && gFrozen(o)).sort((a, b) => b.body.position.y - a.body.position.y).slice(0, Math.min(room, 400));
  for (const o of top) { const m = o.body.mass, a = Math.random() * 6.283, v = 1.5 + Math.random() * 2; gEnqueue(o, { v: new V3(Math.cos(a) * v * m, .6 * m, Math.sin(a) * v * m), w: [rand(-2, 2), rand(-2, 2), rand(-2, 2)] }, false); }
}
// is o still held up? ground, a frozen supporter, or a supporter that came loose but hasn't moved
const gMoving = s => s.gq || s.gfall || s.gone || (s.glive && s.body.position.distanceTo(s.gpos) > G_MOVED);
function gSupported(o) {
  if (o.gground) return true;
  for (const s of o.gsup || []) if (!s.gone && ((gFrozen(s) && !s.gq) || (s.glive && !gMoving(s)))) return true;
  return false;
}
// a block left the structure (moved away, removed): cut it out of the graph and re-check what it held up
function gDetach(s, quiet) {   // quiet: the builder erased it, so what it held up stays where it is (as in any build)
  if (!s.gdep) return;
  // it was the top of the pile in some cells: the height map drops to whatever still stands under it
  if (s.gtop) { for (const k of s.gtop) if (RTOP.get(k) === s) { const u = gTopBelow(s, 0);
    if (u) { RTOP.set(k, u); RUBBLE.set(k, u.gA.upperBound.y); (u.gtop || (u.gtop = [])).push(k); } else { RTOP.delete(k); RUBBLE.delete(k); } }
    s.gtop = undefined; }
  const deps = s.gdep; s.gdep = [];
  for (const n of s.gnb || []) gExpose(n);
  // (blocks thrown as ballistic debris have left the graph: their lists are gone, so every look-up is guarded)
  for (const d of deps) { if (!d.gsup) continue; const i = d.gsup.indexOf(s); if (i >= 0) d.gsup.splice(i, 1); if (!quiet && gFrozen(d) && !d.gq && !gSupported(d)) gEnqueue(d, null, true); }
  for (const u of s.gsup || []) { if (!u.gdep) continue; const i = u.gdep.indexOf(s); if (i >= 0) u.gdep.splice(i, 1); }
}
// the highest block still standing under s (following what held it up; a few levels deep when those are falling too)
function gTopBelow(s, depth) {
  let best = null;
  for (const u of s.gsup || []) { if (u.gone || u.fly || !u.gA) continue;
    const c = gFrozen(u) && !u.gq ? u : depth < 8 ? gTopBelow(u, depth + 1) : null;
    if (c && (!best || c.gA.upperBound.y > best.gA.upperBound.y)) best = c; }
  return best;
}
// queue a frozen block to wake. imp: a blast impulse to give it; falling: it lost its support, so everything it holds
// is cut off too (decided now, so a severed tower comes down together rather than floor by floor)
function gEnqueue(o, imp, falling) {
  if (o.gq || !gFrozen(o)) return;
  o.gq = true; o.gfall = !!falling;
  if (falling) { GIANT.cut.push(o); GIANT.stats.cascaded++; for (const d of o.gdep || []) if (gFrozen(d) && !d.gq && !gSupported(d)) gEnqueue(d, null, true); }
  else GIANT.queue.push({ o, imp });
}
// blocks cut off from the ground this frame wake together, and each connected piece falls as one rigid section in the
// physics world, however big it is. (v0.19.2 turned pieces that didn't fit the budget into scripted debris thrown
// outward from their middle, which blew out the side of a tower a bomb never touched. A collapse is never scripted now.)
function gDropCut() {
  const cut = GIANT.cut; if (!cut.length) return; GIANT.cut = [];
  const set = new Set(cut), seen = new Set(); let done = 0;
  for (const o of cut) {
    if (seen.has(o) || o.gone || !o.gq) continue;
    if (done > 1500) { GIANT.cut.push(o); continue; }   // a huge collapse starts over a few frames, not in one long one
    const comp = [], stack = [o]; seen.add(o);
    while (stack.length) { const a = stack.pop(); comp.push(a); for (const n of a.gnb || []) if (set.has(n) && !seen.has(n) && !n.gone && n.gq) { seen.add(n); stack.push(n); } }
    done += comp.length; for (const c of comp) gWakeNow(c, null);
    if (comp.length > 1) { P.group(comp.map(c => c.body)); GIANT.stats.sections = (GIANT.stats.sections || 0) + 1; }
  }
}
function gWakeNow(o, imp) {
  o.gq = false; if (o.gone) return;
  o.glive = true; if (o.ghid) gShow(o);
  if (o.dormant) { unDormant(o); o.body.attach(false, false); } else if (o.body.pinned) P.unpin(o.body); else o.body.wakeUp();
  o.gpos = o.body.position.clone(); GIANT.stats.woken++;
  if (imp) { o.body.applyImpulse(imp.v, null, imp.fresh); if (imp.w) o.body.setAngularVelocity(imp.w[0], imp.w[1], imp.w[2]); }
  if (o.gfall) { o.gmoved = true; gDetach(o); } else GIANT.watch.add(o);
  for (const n of o.gnb || []) gExpose(n);
}
// the engine freed a pinned block (hit hard, pushed, shaken loose)
function gOnUnpin(pb) {
  const o = pb.userData; if (!o || o.gone || o.glive || !o.gsup) return;
  o.glive = true; if (o.ghid) gShow(o); o.gpos = pb.position.clone(); GIANT.stats.hits = (GIANT.stats.hits || 0) + 1;
  GIANT.watch.add(o);
  for (const n of o.gnb || []) gExpose(n);
}
P.onUnpin = gOnUnpin;
// a block that moved and came to rest is rubble: out of the structure's graph, open to any blast, never "buried"
function gToRubble(o) {
  if (o.gsup) { GIANT.watch.delete(o); gDetach(o); o.gsup = o.gdep = o.gnb = undefined; }
  o.glive = o.gfall = false;
}
P.onPin = pb => { const o = pb.userData; if (o && !o.gone) gToRubble(o); };   // a settled section's blocks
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
    if (gMoving(s)) { GIANT.watch.delete(s); s.gmoved = true; gDetach(s); continue; }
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
const liveLoad = () => P.activeCount;   // moving bodies: a loose block is one, and so is a whole falling section
const gOverBudget = () => GIANT.on && !GIANT.slowmo && liveLoad() > GIANT.bodyBudget;
// ---- ballistic debris: gravity, spin and the ground, but no block-to-block collisions. Used only past the body
// budget, for blocks a blast throws hard (they're in the air among thousands of others, where nobody can tell).
// They land on a rubble height map, so they pile up, and then become ordinary resting blocks again.
const RUBBLE = new Map(), RTOP = new Map(), rkey = (x, z) => (Math.floor(x) + 2048) * 4096 + Math.floor(z) + 2048;
const rubbleAt = (x, z) => RUBBLE.get(rkey(x, z)) || 0;
function gFly(o, vx, vy, vz, w) {
  if (o.ghid) gShow(o);
  if (o.dormant) unDormant(o); else if (o.body.inWorld) o.body.detach();
  o.gq = false; o.glive = true; o.gmoved = true; gDetach(o); o.gsup = o.gdep = o.gnb = undefined;
  const sp = Math.hypot(vx, vy, vz), k = sp > 60 ? 60 / sp : 1;   // the same speed cap as real bodies (well, close)
  o.fly = { v: new V3(vx * k, vy * k, vz * k), w: w || [0, 0, 0], h: o.body.boundingRadius * .75, hy: o.body.shape.kind === 'box' ? o.body.shape.hy : o.body.boundingRadius * .75 };
  GIANT.fly.push(o); GIANT.stats.flown = (GIANT.stats.flown || 0) + 1;
}
// how many blocks may be in the air at once (each costs a little every frame, on the main thread)
const gFlyMax = () => clamp(GIANT.bodyBudget * 4, 2500, 8000);
const REPOSE = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const _fq = new THREE.Quaternion(), _fe = new THREE.Quaternion(), _feu = new THREE.Euler();
// landed: settle on top of the pile, raise the pile, and rest like any other block
// (on: the standing block it came down on, when that is somewhere inside the structure rather than on top of a pile)
function gLand(o, floor, on) {
  const f = o.fly, p = o.body.position, q = o.body.quaternion;
  const s = o.body.shape, cube = s.kind === 'box' && Math.max(s.hx, s.hy, s.hz) <= .5;
  // piles slump: a block landing on a spot more than a block higher than the ground beside it rolls down to there
  if (!on) for (let i = 0; i < 4; i++) { let bx = 0, bz = 0, low = floor - 1.2;
    for (const [ax, az] of REPOSE) { const h = rubbleAt(p.x + ax, p.z + az); if (h < low) { low = h; bx = ax; bz = az; } }
    if (!bx && !bz) break; p.x += bx; p.z += bz; floor = low; }
  o.body.velocity.set(0, 0, 0); o.fly = null; o.glive = false; o.gaway = true;
  if (cube) {   // lands square in its cell, and joins the support graph on top of whatever is there: if that goes, it falls
    const k = rkey(p.x, p.z), top = RTOP.get(k), under = on && on.gdep ? on : top && !top.gone && !top.fly && top.gdep ? top : null;
    const os = on && on.body.shape, grid = os && os.kind === 'box' && Math.max(os.hx, os.hz) <= .5;   // square on the block it landed on
    p.x = grid ? on.body.position.x : Math.floor(p.x) + .5; p.z = grid ? on.body.position.z : Math.floor(p.z) + .5; p.y = floor + s.hy + .002; if (Math.random() < .5) q.set(0, 0, 0, 1); else q.set(0, Math.SQRT1_2, 0, Math.SQRT1_2);
    o.gmoved = false; makeDormant(o);
    o.gA = o.aabb; o.gsup = under ? [under] : []; if (under) under.gdep.push(o); o.gdep = []; o.gnb = []; o.gground = !under; o.gexp = true; o.gtop = undefined;
    // it is solid to later debris, like the structure
    const a = o.gA; for (let x = Math.floor(a.lowerBound.x); x <= Math.floor(a.upperBound.x); x++) for (let y = Math.floor(a.lowerBound.y); y <= Math.floor(a.upperBound.y); y++)
      for (let z = Math.floor(a.lowerBound.z); z <= Math.floor(a.upperBound.z); z++) { const ck = gkey(x, y, z); let c = GCELL.get(ck); if (!c) GCELL.set(ck, c = []); c.push(o); }
    const h = floor + 2 * s.hy + .002; if (h > (RUBBLE.get(k) || 0)) { RTOP.set(k, o); RUBBLE.set(k, h); o.gtop = [k]; }   // the pile's new top (unless it landed under an overhang)
  } else { p.y = floor + f.h; const yaw = Math.random() * 6.283; q.set(0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)); const k = rkey(p.x, p.z); RUBBLE.set(k, Math.max(RUBBLE.get(k) || 0, floor + f.h * 1.3)); makeDormant(o); }
  if (Math.random() < .25) dustPuff(o, 8);
  o.mdirty = true;
}
function gFlyTick(dt) {
  if (!GIANT.fly.length || dt <= 0) return;
  const keep = [];
  for (const o of GIANT.fly) {
    if (o.gone) continue;
    // never more than 0.4 m a step, so fast debris can't skip over a block (a long fall reaches 38 m/s: over a block a frame)
    const v = o.fly.v, n = Math.min(10, Math.ceil(Math.hypot(v.x, v.y - 20 * dt, v.z) * dt / .4)) || 1; let flying = true;
    for (let i = 0; i < n && flying; i++) flying = gFlyStep(o, dt / n);
    if (flying) keep.push(o);
  }
  GIANT.fly = keep;
}
// one step of one piece of debris; false once it has landed or left
function gFlyStep(o, dt) {
  const f = o.fly, p = o.body.position, q = o.body.quaternion;
  // the height map is solid from the side too: debris flying into a standing column (or a pile) below its top bounces
  // back and drops. A block that starts out inside a column passes through until it comes out.
  f.v.y += -20 * dt;
  const k0 = rkey(p.x, p.z), inside = p.y - f.h < (RUBBLE.get(k0) || 0) - .4; let nx = p.x + f.v.x * dt, nz = p.z + f.v.z * dt;
  // standing blocks are solid, exactly where they stand: debris bounces off them and drops, and never passes through
  const L = Math.hypot(f.v.x, f.v.z) || 1, ax = f.v.x / L * f.h, az = f.v.z / L * f.h;
  if (gSolidAt(nx + ax, p.y, nz + az, o) || (!inside && rkey(nx, nz) !== k0 && p.y - f.h < rubbleAt(nx, nz) - .4)) { f.v.x *= -.25; f.v.z *= -.25; nx = p.x; nz = p.z; }
  if (f.v.y > 0 && gSolidAt(nx, p.y + f.hy + f.v.y * dt, nz, o)) f.v.y = 0;   // and a ceiling stops it
  // coming down on a standing block (in a crater, on a ledge, on a floor inside a tower): it stays there
  let on = f.v.y < 0 && gSolidAt(nx, p.y - f.hy - .03 + f.v.y * dt, nz, o);
  if (on) {
    // debris in flight can't see other debris in flight, so another piece may have just come to rest in this very spot:
    // settle on top of whatever is there
    for (let i = 0; i < 8; i++) { const up = gSolidAt(nx, on.body.position.y + (on.gA.upperBound.y - on.gA.lowerBound.y) / 2 + f.hy, nz, o); if (!up || up === on) break; on = up; }
    p.x = nx; p.z = nz; gLand(o, on.body.position.y + (on.gA.upperBound.y - on.gA.lowerBound.y) / 2, on); return false;
  }
  p.x = nx; p.y += f.v.y * dt; p.z = nz;
  _fq.set(q.x, q.y, q.z, q.w); _fe.setFromEuler(_feu.set(f.w[0] * dt, f.w[1] * dt, f.w[2] * dt)); _fq.multiply(_fe); q.set(_fq.x, _fq.y, _fq.z, _fq.w);
  o.body.velocity.copy(f.v); o.mdirty = true;
  const floor = rubbleAt(p.x, p.z), deep = p.y - f.h < floor - .4 + f.v.y * dt;   // deep = inside a column, not landing on it
  if (deep && p.y - f.h <= 0) { removeObj(o); return false; }                           // came down inside the structure: it is rubble nobody can see
  if (!deep && p.y - f.h <= floor && f.v.y < 0) { gLand(o, floor); return false; }
  if (p.y < -30 || Math.abs(p.x) > 400 || Math.abs(p.z) > 400) { removeObj(o); return false; }
  return true;
}
// ---- rubble retirement: in a mega build, a block that has crawled (under 0.15 m/s, barely turning) for 0.8 s is done
// moving. It pins where it lies — drawn, solid, free — until a real hit frees it again. Keeps a landed collapse from
// staying expensive while thousands of pieces jitter against each other.
function gRetire() {
  const dt = 12 / 60;
  for (const pb of P.awake()) {
    const o = pb.userData; if (!o || o.gone || o.type !== 'block' || pb.sect || pb.pinned || o.fly) continue;
    const v = pb.velocity, w = pb.angularVelocity;
    if (v.x * v.x + v.y * v.y + v.z * v.z < .0225 && w.x * w.x + w.y * w.y + w.z * w.z < .09) { pb.rt = (pb.rt || 0) + dt; if (pb.rt >= .8) { pb.rt = 0;
      if (pb.position.y < pb.boundingRadius * .5 && pb.getAABB().lowerBound.y < -.08) continue;   // pressed into the ground: stays live until pushed back out
      P.pin(pb); GIANT.stats.retired = (GIANT.stats.retired || 0) + 1; if (o.gmoved || !o.gsup) gToRubble(o); else { o.glive = false; GIANT.watch.delete(o); } } }
    else pb.rt = 0;
  }
}
// a blast asks whether (and how) to move frozen block q. Returns true when the blast should treat q normally now.
function gBlast(q, vx, vy, vz, w, fresh) {   // fresh: the caller's impulses reach blocks added this step (designed bombs)
  const dv = Math.hypot(vx, vy, vz) / q.body.mass, rubble = !q.gsup;   // rubble = landed debris, no longer part of the structure
  if (dv < G_DV || (!rubble && !q.gexp && dv < G_DV_BURIED)) { GIANT.stats.skipped++; return false; }   // too weak, or shielded by the blocks around it
  // past the body budget, the extra blocks a blast throws fly as ballistic debris instead of joining the physics
  if (!GIANT.slowmo && liveLoad() + GIANT.blast > GIANT.bodyBudget) {
    if (GIANT.fly.length >= gFlyMax()) { GIANT.stats.skipped++; return false; }   // the air is full: this blast has thrown all it can
    // A blast outside a wall pushes the wall's blocks INTO the wall. Real bodies are stopped by the blocks behind and
    // spall off the face that was hit; ballistic debris must do the same, not sail through and out the far side.
    // So each part of the push that drives into a standing neighbour rebounds (weakly), and a block with no open way
    // out stays where it is.
    const m = q.body.mass, p = q.body.position, v = [vx / m, vy / m, vz / m];
    if (q.gsup) {
      for (let i = 0; i < 3; i++) { if (Math.abs(v[i]) < .5) continue; const s = Math.sign(v[i]); if (gSolidAt(p.x + (i === 0 ? s : 0), p.y + (i === 1 ? s : 0), p.z + (i === 2 ? s : 0), q)) v[i] *= -.4; }
      const sp = Math.hypot(v[0], v[1], v[2]);
      if (sp < G_DV || gSolidAt(p.x + v[0] / sp, p.y + v[1] / sp, p.z + v[2] / sp, q)) { GIANT.stats.skipped++; return false; }
    }
    gFly(q, v[0], v[1], v[2], w); return false;
  }
  if (rubble) { GIANT.blast++; return true; }
  if (GIANT.blast < GIANT.blastBudget) { GIANT.blast++; gWakeNow(q, null); GIANT.thrown.push(q); return true; }
  gEnqueue(q, { v: new V3(vx, vy, vz), w, fresh }, false); return false;
}
