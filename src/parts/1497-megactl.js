// ================= Mega builds: player controls =================
// Settings → Mega builds: how big builds trade detail for smoothness, a live performance overlay, an X-ray view that
// shows the system at work (frozen blue, live orange, ballistic grey) and a benchmark that recommends a mode.
// Ranked modes (levels, dailies, duels, engineer) ignore these and use Auto, like the destruction dials.
const MEGA_MODES = [['auto', 'Auto'], ['smooth', 'Smooth'], ['balanced', 'Balanced'], ['max', 'Maximum']];
function megaRanked() { return (typeof chal !== 'undefined' && !!chal) || (typeof eng !== 'undefined' && !!eng); }
function megaMode() { return megaRanked() ? 'auto' : SAVE.megaMode || 'auto'; }
// live bodies a device can carry smoothly, from its cores and memory (Mega Lab measured ~10 µs per body per step)
// Auto starts from a guess (cores and memory) and then learns: megaPer is the measured physics cost of one moving
// block per step on this device (ms), remembered between visits, and the budget is what fits in 13 ms a step
let megaPer = SAVE.megaPer > 0 ? SAVE.megaPer : 0;
function megaAutoBudget() {
  if (megaPer > 0) return clamp(Math.round(13 / megaPer / 100) * 100, 400, 3000);
  const c = navigator.hardwareConcurrency || 4, m = navigator.deviceMemory || 4;
  return c >= 8 && m >= 6 ? 1500 : c >= 6 ? 1200 : c >= 4 ? 1000 : 700;
}
function megaBudget() { const m = megaMode(); return m === 'smooth' ? 800 : m === 'balanced' ? 1500 : megaAutoBudget(); }
// "max" = the classic path: every block simulated, no shortcuts (slow on huge builds, the most detail)
const megaClassic = () => megaMode() === 'max' || SAVE.giants === false;
// over budget: stay real-time with less detail (default), or keep every detail and let the collapse run in slow motion
const megaSlowmo = () => !megaRanked() && SAVE.megaOver === 'slowmo';

// ---- performance overlay ----
const MHUD = { frames: new Float32Array(120), i: 0, hitches: 0, t: 0 };
function megaHudFrame(ms) {
  if (!SAVE.megaHud) return;
  MHUD.frames[MHUD.i++ % 120] = ms; if (ms > 50 && screen === 'game') MHUD.hitches++;
  if ((MHUD.t += ms) < 250) return; MHUD.t = 0;
  let el = $('megaHud'); if (!el) { el = document.createElement('div'); el.id = 'megaHud'; el.setAttribute('aria-hidden', 'true'); document.body.appendChild(el); }
  el.style.display = screen === 'game' ? '' : 'none';
  const f = [...MHUD.frames].filter(x => x > 0).sort((a, b) => a - b), med = f[f.length >> 1] || 16.7, p95 = f[Math.floor(f.length * .95)] || med;
  el.textContent = `${Math.round(1000 / med)} fps · ${p95.toFixed(0)} ms slow\n${P.activeCount} live · ${(P.stat.pinned || 0) + dormant.size} frozen\n${P.stat.groups || 0} sections · ${GIANT.fly.length} flying\nphysics ${(P.stat.lastMs || 0).toFixed(1)} ms · ${MHUD.hitches} hitches${GIANT.on ? '' : '\nclassic physics'}`;
}
function megaHudOff() { const el = $('megaHud'); if (el) el.remove(); MHUD.hitches = 0; }

// ---- X-ray: colour every block by what the physics is doing with it ----
let xrayN = 0;
const XC = { frozen: [.45, .7, 1.35], live: [1.5, .78, .3], flying: [.62, .62, .66], hidden: [1, 1, 1] };
function xrayTick() {
  if (!XRAY || ++xrayN % 10) return;
  for (const o of objs) {
    if (o.gone || o.type !== 'block' || !o.batch) continue;
    const c = o.fly ? XC.flying : o.dormant || o.body.pinned ? XC.frozen : XC.live;
    if (o.xc !== c) { o.xc = c; o.cdirty = true; }
  }
}
function setXray(on) { XRAY = on; for (const o of objs) if (o.xc) { if (!on) o.xc = null; o.cdirty = true; } xrayN = on ? 9 : 0; }   // recolour on the very next frame

// ---- benchmark: Mega City + a nuke, then a recommendation ----
async function megaBenchmark() {
  $('settings').classList.remove('open');
  if (screen !== 'game') enterFreePlay();
  toast('⏱️ Benchmark: Mega City, 10,000 blocks, one nuke…');
  const r = await megaRun('city', 'nuke', { secs: 8 });
  const rec = r.frames.p95 < 20 ? 'balanced' : r.frames.p95 < 34 ? 'auto' : 'smooth';
  SAVE.megaBench = { p50: r.frames.p50, p95: r.frames.p95, hitches: r.frames.hitches50, peak: r.live.peak, rec, at: Date.now() }; persist();
  const label = MEGA_MODES.find(m => m[0] === rec)[1];
  if (await confirmDlg('Benchmark done', `Typical frame ${r.frames.p50} ms, slowest 5% ${r.frames.p95} ms, ${r.frames.hitches50} hitches over 50 ms. Up to ${r.live.peak} blocks moved at once (and ${r.blocks} in the build). Recommended: ${label}.`, `Use ${label}`)) {
    SAVE.megaMode = rec; persist(); GIANT.dirty = true;
  }
}

// ---- the Settings section ----
function megaSettingsSection(B, lab) {
  lab('Mega builds');
  const seg = (items, cur, fn) => { const s = document.createElement('div'); s.className = 'segtabs';
    for (const [k, t] of items) { const b = document.createElement('button'); b.textContent = t; b.className = cur === k ? 'on' : ''; b.onclick = () => fn(k); s.appendChild(b); }
    B.appendChild(s); };
  const note = t => B.insertAdjacentHTML('beforeend', `<div class="sub" style="margin:0 2px">${t}</div>`);
  seg(MEGA_MODES, SAVE.megaMode || 'auto', k => { SAVE.megaMode = k; persist(); GIANT.dirty = true; logAct('mega ' + k); openSettings(); });
  const m = SAVE.megaMode || 'auto';
  note({ auto: `Builds over 1,500 blocks only wake what a hit can move. Fits itself to this device: about ${megaAutoBudget()} moving blocks before detail drops${megaPer ? '' : ' (it tunes this as you play)'}.`,
    smooth: 'Never stutters: up to 800 moving blocks, then extra debris flies without colliding and landing pieces stay together.',
    balanced: 'Up to 1,500 moving blocks before detail drops. Good for most phones from the last few years.',
    max: 'Classic physics: every block simulated, every time. The most detail, but huge builds can slow to a crawl.' }[m]);
  if (m !== 'max') {
    seg([['realtime', 'Stay real-time'], ['slowmo', 'Slow motion']], SAVE.megaOver || 'realtime', k => { SAVE.megaOver = k; persist(); GIANT.dirty = true; openSettings(); });
    note(SAVE.megaOver === 'slowmo' ? 'Past the limit, keep every piece and let the collapse play in slow motion (cinematic).' : 'Past the limit, keep the game at full speed with a little less detail.');
  }
  const tog = (id, title, sub, on, fn) => { const l = document.createElement('label'); l.className = 'tog'; l.innerHTML = `<input type="checkbox" id="${id}"${on ? ' checked' : ''}><span><b>${title}</b><small>${sub}</small></span>`; l.querySelector('input').onchange = e => fn(e.target.checked); B.appendChild(l); };
  tog('megaHudChk', 'Performance overlay', 'Frame rate, moving and frozen blocks, sections and hitches, live in the corner', !!SAVE.megaHud, v => { SAVE.megaHud = v; persist(); if (!v) megaHudOff(); });
  tog('xrayChk', 'X-ray view', 'Colour blocks by what the physics is doing: frozen blue, moving orange, flying grey', XRAY, v => setXray(v));
  const r = document.createElement('div'); r.className = 'setrow';
  r.appendChild(mkBtn('Gauge', 'Run the benchmark', megaBenchmark, { cls: 'btn secondary' })); B.appendChild(r);
  const b = SAVE.megaBench; note(b ? `Last run: ${b.p95} ms slowest frames, ${b.hitches} hitches, recommended ${MEGA_MODES.find(x => x[0] === b.rec)[1]}. Replaces what's on the pad.` : 'Loads Mega City (10,000 blocks), sets off a nuke and suggests a mode. Replaces what\'s on the pad.');
}
