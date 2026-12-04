// ================= Mega Lab: the benchmark every mega-build change is judged by =================
// Hidden page (?megalab=1): loads a fixed generated mega build, fires a scripted event, and records every frame —
// frame time (uncapped), physics time per step, live bodies, how far simulation falls behind real time, draw
// calls, memory, and a "look check" (how the collapse ended up) so a speed-up that changes the look gets caught.
const MEGA_SCENES = {
  city: { label: 'Mega City', note: 'Nine towers; the realistic case', cam: [88, 14, .42], arena: 24, build() {
    // 3 × 3 towers, 8 × 8 hollow shells, 40 floors, steel corners and a steel ring every 5th floor
    for (const gx of [-12, 0, 12]) for (const gz of [-12, 0, 12]) {
      const glassy = (gx + gz) % 24 === 0;
      for (let L = 0; L < 40; L++) for (let a = 0; a < 8; a++) for (let b = 0; b < 8; b++) {
        if (a > 0 && a < 7 && b > 0 && b < 7) continue;
        const corner = (a === 0 || a === 7) && (b === 0 || b === 7);
        megaCell(corner || L % 5 === 4 ? 'steel' : glassy && (a + b + L) % 3 === 0 ? 'glass' : 'concrete', gx + a - 3.5, L, gz + b - 3.5);
      }
    }
  } },
  dominos: { label: 'Domino Field', note: 'A chain reaction that wakes blocks in a rolling wave', cam: [80, 2, .55], arena: 46, build() {
    // 67 rows of 150 dominoes; the "tip" event pushes the first domino of every row
    const spec = Bx('domino', .18, 1.1, .55);
    for (let r = 0; r < 67; r++) for (let i = 0; i < 150; i++) createPiece(spec, -44.7 + i * .6, .5505, -29.7 + r * .9, null, true);
  } },
  wall: { label: 'Great Wall', note: 'A long, wide build: culling, shadows, memory', cam: [95, 6, .5], arena: 46, build() {
    // a walled maze: 11 walls each way across an 80 m square, 2 thick and 7 high
    const seen = new Set();
    for (let w = 0; w <= 10; w++) for (let s = 0; s < 80; s++) for (let t = 0; t < 2; t++) for (let L = 0; L < 7; L++) {
      for (const [x, z] of [[w * 8 - 40 + t, s - 40], [s - 40, w * 8 - 40 + t]]) {
        const k = x * 1000 + z * 7 + L * 1e6; if (seen.has(k)) continue; seen.add(k);
        megaCell(L === 6 && (s % 2) ? 'brick' : 'stone', x + .5, L, z + .5);
      }
    }
  } },
  monolith: { label: 'Monolith', note: 'A dense solid block: the worst case for contacts', cam: [95, 16, .38], arena: 24, build() {
    for (let x = 0; x < 37; x++) for (let y = 0; y < 37; y++) for (let z = 0; z < 37; z++) megaCell('stone', x - 18, y, z - 18);
  } }
};
const MEGA_EVENTS = {
  idle: { label: 'Idle 10 s', fire() {} },
  cannon: { label: 'One cannonball', fire(sc) { const t = sc === 'dominos' ? [-30, .6, 0] : sc === 'wall' ? [0, 3, -32] : sc === 'monolith' ? [0, 20, 18] : [0, 14, 12]; throwAtKind('cannon', t, 1); } },
  nuke: { label: 'Centred nuke', fire(sc) { throwAtKind('nuke', [0, sc === 'dominos' ? .6 : sc === 'monolith' ? 20 : 4, 0], .8); } },
  quake: { label: 'Earthquake', fire() { startQuake(); } },
  tip: { label: 'Tip every row', fire() { for (const o of objs) if (!o.gone && o.mat === 'domino' && o.body.position.x < -44.6) { activate(o); o.body.wakeUp(); o.body.setAngularVelocity(0, 0, -6); } } }
};
const megaSpecs = new Map();
function megaCell(mat, x, y, z) { let s = megaSpecs.get(mat); if (!s) megaSpecs.set(mat, s = CUBE(mat)); return createPiece(s, x, y + .5005, z, null, true); }
function throwAtKind(kind, t, pw) { curProj = kind; curSize = 1; const o = launchOrigin(), tp = new THREE.Vector3(t[0], t[1], t[2]); const { vel } = solveVelocity(o, tp, MIN_SPEED + (MAX_SPEED - MIN_SPEED) * pw); throwProj(vel, tp, pw); }

const MLAB = { rec: null, scene: null, buildMs: 0, blocks: 0 };
// called from the frame loop with the real (uncapped) time since the last frame
function megaFrame(ms) {
  megaHudFrame(ms);
  const r = MLAB.rec; if (!r || ms <= 0) return;
  r.frames.push(ms);
  const st = P.stat; if (st.steps > r.lastSteps) { r.phys.push((st.ms - r.lastMs) / (st.steps - r.lastSteps)); r.lastSteps = st.steps; r.lastMs = st.ms; }
  const live = P.activeCount; if (live > r.peak) { r.peak = live;
    if (live > (r.mixAt || 0) * 1.1) { r.mixAt = live; const m = { block: 0, chunk: 0, shard: 0, proj: 0, other: 0 };
      m.sections = P.stat.ag; m.singles = live - P.stat.ag;
      for (const pb of P.awake()) { const o = pb.userData; m[!o ? 'other' : o.type === 'block' ? (o.chunk ? 'chunk' : 'block') : o.type === 'shard' ? 'shard' : o.type === 'proj' ? 'proj' : 'other']++; } r.mix = m; } }
  if (simTime - r.lastSample >= .5) { r.lastSample = simTime; r.timeline.push([+(simTime - r.sim0).toFixed(1), live, P.stat.worldBodies]); }
}
function megaBuild(id) {
  const sc = MEGA_SCENES[id]; if (!sc) throw new Error('No mega scene ' + id);
  if (typeof endLab === 'function' && lab) endLab();
  const t0 = performance.now();
  clearAll(); setArena(sc.arena);
  sc.build(); dirty = true; snapshot = null; curPreset = null;
  setMode('throw'); takeSnapshot();
  const [r, y, el] = sc.cam; cam.tR = r; cam.target.set(0, y, 0); cam.tEl = el; cam.tTheta = cam.theta = .7;
  MLAB.scene = id; MLAB.buildMs = Math.round(performance.now() - t0); MLAB.blocks = objs.filter(o => o.type === 'block').length;
  updateHud(); return { blocks: MLAB.blocks, buildMs: MLAB.buildMs };
}
const pct = (a, p) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const r1 = v => Math.round(v * 10) / 10;
// the look check: how the build ended up, independent of how fast it got there
function megaLook() {
  const bl = objs.filter(o => o.type === 'block' && o.home), n = bl.length || 1; let standing = 0, gone = 0, top = 0; const spread = [];   // the build's own blocks only
  for (const o of bl) {
    if (o.gone) { gone++; continue; }
    const p = o.body.position, d = Math.hypot(p.x - o.home.p.x, p.y - o.home.p.y, p.z - o.home.p.z);
    if (d < .3) standing++; else { spread.push(Math.hypot(p.x, p.z)); top = Math.max(top, p.y); }
  }
  return { standingPct: r1(standing / n * 100), movedPct: r1(spread.length / n * 100), gone, spreadP90: r1(pct(spread, .9)), pileTop: r1(top) };
}
// run one scene + event. secs = simulated seconds to watch after the event (the run also stops after maxWall ms)
async function megaRun(sceneId, eventId = 'nuke', { secs = 15, maxWall = 150000, settle = 1.2, noRender = false } = {}) {
  const b = megaBuild(sceneId);
  const wait = ms => new Promise(r => setTimeout(r, ms));
  await wait(settle * 1000);
  renderFrame(); const info0 = { ...renderer.info.render }; PROF.noRender = noRender; const profWas = PROF.on; PROF.on = true; profReset();
  MLAB.rec = { frames: [], phys: [], peak: 0, timeline: [], lastSample: -1, sim0: simTime, lastSteps: P.stat.steps, lastMs: P.stat.ms };
  const w0 = performance.now(), s0 = simTime;
  (MEGA_EVENTS[eventId] || MEGA_EVENTS.idle).fire(sceneId);
  const dur = eventId === 'idle' ? 10 : secs;
  while (simTime - s0 < dur && performance.now() - w0 < maxWall) await wait(100);
  const r = MLAB.rec; MLAB.rec = null; PROF.noRender = false; const prof = profReport(); PROF.on = profWas;
  const wall = (performance.now() - w0) / 1000, sim = simTime - s0, f = r.frames;
  const mem = performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null;
  return {
    scene: sceneId, event: eventId, blocks: b.blocks, buildMs: b.buildMs, physics: P.mode, version: VERSION_STR, rendered: !noRender,
    frames: { n: f.length, p50: r1(pct(f, .5)), p95: r1(pct(f, .95)), p99: r1(pct(f, .99)), worst: r1(Math.max(0, ...f)), hitches50: f.filter(x => x > 50).length },
    physMs: { avg: r1(r.phys.reduce((a, x) => a + x, 0) / Math.max(1, r.phys.length)), p95: r1(pct(r.phys, .95)), worst: r1(Math.max(0, ...r.phys)) },
    live: { peak: r.peak, mix: r.mix, end: P.activeCount, worldEnd: P.stat.worldBodies, timeline: r.timeline },
    realtime: r1(sim / Math.max(.001, wall)),   // 1 = simulation kept up with the clock
    sim: r1(sim), wall: r1(wall),
    draw: { calls: info0.calls, tris: info0.triangles }, memMB: mem,
    prof, look: megaLook(), giant: { on: GIANT.on, ...GIANT.stats }
  };
}
const megaCode = res => btoa(unescape(encodeURIComponent(JSON.stringify(res))));

// ---- the panel (only with ?megalab=1) ----
function openMegaLab() {
  let el = $('megaLab');
  if (!el) {
    el = document.createElement('div'); el.id = 'megaLab';
    el.innerHTML = `<b>Mega Lab</b><div class="mlrow"><select id="mlScene"></select><select id="mlEvent"></select></div>
      <div class="mlrow"><button type="button" id="mlBuild">Build</button><button type="button" id="mlRun">Run</button><button type="button" id="mlAll">Run all</button><button type="button" id="mlX">✕</button></div>
      <pre id="mlOut">Pick a scene and an event.</pre>`;
    document.body.appendChild(el);
    for (const [k, s] of Object.entries(MEGA_SCENES)) $('mlScene').insertAdjacentHTML('beforeend', `<option value="${k}">${s.label}</option>`);
    for (const [k, e] of Object.entries(MEGA_EVENTS)) $('mlEvent').insertAdjacentHTML('beforeend', `<option value="${k}">${e.label}</option>`);
    $('mlEvent').value = 'nuke';
    const out = t => { $('mlOut').textContent = t; };
    const show = res => out(`${MEGA_SCENES[res.scene].label} · ${res.event} · ${res.blocks} blocks · ${res.physics}
frames p50 ${res.frames.p50} · p95 ${res.frames.p95} · p99 ${res.frames.p99} · worst ${res.frames.worst} ms · ${res.frames.hitches50} hitches
physics ${res.physMs.avg} ms/step (p95 ${res.physMs.p95}) · live peak ${res.live.peak} · realtime ×${res.realtime}
look: standing ${res.look.standingPct}% · moved ${res.look.movedPct}% · spread ${res.look.spreadP90} m
code: ${megaCode(res)}`);
    $('mlBuild').onclick = () => { const r = megaBuild($('mlScene').value); out(`${r.blocks} blocks in ${r.buildMs} ms`); };
    $('mlRun').onclick = async () => { out('Running…'); show(await megaRun($('mlScene').value, $('mlEvent').value)); };
    $('mlAll').onclick = async () => { const all = [];
      for (const s of Object.keys(MEGA_SCENES)) for (const e of ['idle', 'cannon', s === 'dominos' ? 'tip' : 'nuke']) { out(`Running ${s} · ${e}…`); all.push(await megaRun(s, e)); }
      out(all.map(r => `${r.scene}/${r.event}: p99 ${r.frames.p99} ms · ${r.frames.hitches50} hitches · phys ${r.physMs.avg} ms · peak ${r.live.peak}`).join('\n') + '\ncode: ' + megaCode(all)); };
    $('mlX').onclick = () => el.remove();
  }
}
if (/[?&]megalab=1\b/.test(location.search)) setTimeout(() => { enterFreePlay(); openMegaLab(); }, 800);
