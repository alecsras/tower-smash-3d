// ================= state =================
let mode = 'build', curBlock = 'wood', curProj = 'ball', slow = false, muted = false;
let objs = [];          // {body, mesh, type, kind, ...}
let placed = [], snapshot = null, dirty = true;
let pendingBreak = new Set(), pendingBoom = [], simTime = 0;
let shake = 0;
const hintDone = { build: false, throw: false };

function addObj(o) { o.createdT = simTime; o.body.userData = o; if (o.dormant) makeDormant(o); else o.body.attach(false); if (o.mesh) scene.add(o.mesh); else batchFor(o.spec).add(o); objs.push(o); return o; }
let objsRemoved = false;
// free a removed model's GPU buffers (three re-uploads automatically if a shared shape is drawn again)
function freeGeo(root) { if (root) root.traverse(m => { if (m.geometry) m.geometry.dispose(); }); }
function dropMesh(m) { if (!m) return; scene.remove(m); freeGeo(m); }
function removeObj(o) {
  if (o.gone) return; o.gone = true; if (o.chunk) chunkCount--; objsRemoved = true; shadowDirty = 2;
  if (o.bonds) bondsOfGone(o);
  if (o.gdep && GIANT.on) { GIANT.watch.delete(o); gDetach(o, mode === 'build' && !o.glive && !o.fly); }
  recRemove(o); burning.delete(o);
  if (o.dormant) unDormant(o); else o.body.detach(); if (o.mesh) { scene.remove(o.mesh); if (o.type === 'proj') freeGeo(o.mesh); } else if (o.batch) o.batch.remove(o);
}
function wakeNear(c, R) { const R2 = R * R; for (const pb of P.bodies()) { if (pb.pinned) continue; const p = pb.position, dx = p.x - c.x, dy = p.y - c.y, dz = p.z - c.z; if (dx * dx + dy * dy + dz * dz < R2) pb.wakeUp(); } }
function wakeAll() { for (const pb of P.bodies()) if (!pb.pinned) pb.wakeUp(); }   // pinned giants stay put: only a real push frees them


function createPiece(spec, x, y, z, quat, sleep) {
  const body = new P.PBody({ shape: specPhys(spec), density: DENS[spec.mat], pos: new V3(x, y, z), quat: quat ? quat.clone() : new Q4(), creep: spec.mat !== 'domino', ...(MATP[spec.mat] || {}), ad: spec.mat === 'domino' ? .01 : .05 });
  return addObj({ body, dormant: !!sleep, sc: spec.shape === 'box' ? spec.d : [1, 1, 1], type: 'block', spec, mat: spec.mat, breakable: !!BRITTLE[spec.mat], tnt: spec.mat === 'tnt', pop: 0 });
}
const qY = a => a ? Q4.yaw(a) : null;
// place a piece by the height of its BOTTOM
let COUNTING = null;
function put(spec, x, yBase, z, rotY) { if (COUNTING !== null) { COUNTING++; return null; } if (buildTheme) spec = themeSpec(spec, buildTheme); return createPiece(spec, x, yBase + specHeight(spec) / 2 + .0005, z, qY(rotY), true); }
function syncMesh(o) { if (!o.mesh) return; P.renderPose(o.body, physAlpha, o.mesh.position, o.mesh.quaternion); }

