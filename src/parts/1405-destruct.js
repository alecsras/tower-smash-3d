// ================= Destruction dials: how violent the game is =================
// Global dials (×multipliers) + per-weapon settings. Every shot resolves its settings ONCE when it fires (dx), runs
// its weapon code inside that tune (withTune), and everything it spawns or schedules carries the tune with it, so a
// bomb on a fuse still uses the settings it was thrown with. Ranked modes always play at ×1 (dialsActive).
// At ×1 every hook returns exactly what the game did before this module existed.

const DX_DIALS = [   // key, label, help, min, max, step
  ['power', 'Blast power', 'How hard every explosion and weapon pushes', .25, 5, .25],
  ['radius', 'Blast radius', 'How far explosions reach', .5, 3, .1],
  ['speed', 'Launch speed', 'How fast every shot flies', .5, 4, .1],
  ['mass', 'Projectile weight', 'How heavy every shot is (blocks stay the same)', .5, 10, .5],
  ['shatter', 'Shatter', 'How easily blocks break into smaller ones', .25, 4, .25],
  ['lift', 'Debris lift', 'How much blasts throw things up instead of out', 0, 2, .1],
  ['chain', 'Chain reactions', 'How far TNT and barrels set each other off', .5, 3, .25]
];
const DX_ONE_G = { power: 1, radius: 1, speed: 1, mass: 1, shatter: 1, lift: 1, chain: 1, slowmo: 'off' };
const DX_PRESETS = [
  ['realistic', 'Realistic', '🎯', { power: .8, radius: .9, speed: 1, mass: 1, shatter: .8, lift: .6, chain: 1, slowmo: 'off' }],
  ['arcade', 'Arcade', '🎮', { ...DX_ONE_G }],
  ['action', 'Action Movie', '🎬', { power: 2, radius: 1.4, speed: 1.5, mass: 1.5, shatter: 1.5, lift: 1.4, chain: 1.5, slowmo: 'auto' }],
  ['chaos', 'Chaos', '🌪️', { power: 3.5, radius: 2, speed: 2.5, mass: 3, shatter: 2.5, lift: 1.8, chain: 2, slowmo: 'auto' }],
  ['ludicrous', 'Ludicrous', '☢️', { power: 5, radius: 3, speed: 4, mass: 10, shatter: 4, lift: 2, chain: 3, slowmo: 'auto' }]
];
const DX_PRESET = Object.fromEntries(DX_PRESETS.map(p => [p[0], p]));
// weapon families decide which per-weapon sliders a weapon shows
const DX_SLIDERS = {
  power: ['Power', .25, 5, .25], radius: ['Radius', .5, 3, .1], speed: ['Speed', .5, 4, .1], mass: ['Weight', .5, 10, .5],
  count: ['Count', .5, 3, .25], fuse: ['Fuse (seconds)', .5, 8, .5], dur: ['Duration', .5, 3, .25], reach: ['Reach', .5, 2, .1]
};
const DX_FAMILIES = {
  solid: ['Thrown solid', ['speed', 'mass']], bomb: ['Bomb', ['power', 'radius', 'speed']], timer: ['Timer bomb', ['power', 'radius', 'speed', 'fuse']],
  volley: ['Volley', ['power', 'speed', 'count']], beam: ['Beam', ['power', 'reach']], sbeam: ['Sustained beam', ['power', 'reach', 'dur']],
  strike: ['Strike', ['power', 'radius']], field: ['Field or storm', ['power', 'radius', 'dur']], silly: ['Silly', ['speed', 'mass']]
};
const DX_ONE = Object.freeze({ power: 1, radius: 1, speed: 1, mass: 1, shatter: 1, lift: 1, chain: 1, count: 1, dur: 1, reach: 1, fuse: null, slowmo: 'off', kind: null });
const DX_SPEED_MAX = 220, DX_RADIUS_MAX = 40, DX_COUNT_MAX = 400, DX_CHUNK_MAX = 4000;

function dxSave() {
  if (!SAVE.dx || SAVE.dx.v !== 1) SAVE.dx = { v: 1, preset: 'arcade', global: { ...DX_ONE_G }, weapons: {}, useInLab: false };
  return SAVE.dx;
}
// the fairness lock: anything ranked plays on Arcade, whatever the dials say
function dialsActive() {
  if (typeof chal !== 'undefined' && chal) return false;
  if (typeof eng !== 'undefined' && eng) return false;
  if (typeof lab !== 'undefined' && lab && !dxSave().useInLab) return false;
  return true;
}
// "Blocks break apart" off: hits and blasts still knock blocks around, but every block stays in one piece, so a big
// build never grows extra pieces to simulate. Ranked modes always break, like the dials.
const breaksOn = () => SAVE.breakApart !== false || !dialsActive();
const BREAK_HELP = 'Hard hits split a block into 4 smaller ones and shatter glass. Turn it off to keep blocks whole, so big builds run smoother.';
function breakToggle(parent, id) {
  const l = document.createElement('label'); l.className = 'tog'; l.innerHTML = `<input type="checkbox" id="${id}"${SAVE.breakApart !== false ? ' checked' : ''}><span><b>Blocks break apart</b><small>${BREAK_HELP}</small></span>`;
  l.querySelector('input').onchange = e => { SAVE.breakApart = e.target.checked; persist(); logAct('break apart ' + (SAVE.breakApart ? 'on' : 'off')); }; parent.appendChild(l);
}
const dxCache = new Map();
function dx(kind) {
  if (!dialsActive()) return DX_ONE;
  const key = kind || ''; let t = dxCache.get(key); if (t) return t;
  const S = dxSave(), g = S.global, w = (kind && S.weapons[kind]) || {};
  t = Object.freeze({ power: Math.min(12, g.power * (w.power || 1)), radius: Math.min(6, g.radius * (w.radius || 1)), speed: g.speed * (w.speed || 1), mass: Math.min(25, g.mass * (w.mass || 1)),
    shatter: g.shatter, lift: g.lift, chain: g.chain, count: w.count || 1, dur: w.dur || 1, reach: w.reach || 1, fuse: w.fuse || null, slowmo: g.slowmo || 'off', kind: kind || null });
  dxCache.set(key, t); return t;
}
const dxOf = k => dx(k);   // for code with a local named dx
function dxChanged() { dxCache.clear(); persist(); updateDxBtn(); if (typeof buildUI === 'function' && screen === 'game') buildUI(); }

// ---- the current shot's tune, carried into everything it spawns or schedules ----
let TUNE = null;
const curTune = () => TUNE || dx(null);
function withTune(t, fn) { const prev = TUNE; TUNE = t || prev; try { return fn(); } finally { TUNE = prev; } }
// helpers weapon code wraps its literals in (each returns its input unchanged at ×1)
const nCount = n => Math.max(1, Math.min(DX_COUNT_MAX, Math.round(n * curTune().count)));
const tDur = s => s * curTune().dur;
const tReach = m => m * curTune().reach;
const tRad = m => Math.min(DX_RADIUS_MAX, m * curTune().radius);
const tImp = (x, y, z) => { const p = curTune().power; return new V3(x * p, y * p, z * p); };   // a weapon's push, scaled by Power
// a velocity chosen by weapon code (not by the aim solver) gets the Launch speed; aimed velocities arrive already tuned
function tuneVel(v) {
  const t = curTune(); let out = v;
  if (!v._tuned && t.speed !== 1) out = v.clone ? v.clone().multiplyScalar(t.speed) : { x: v.x * t.speed, y: v.y * t.speed, z: v.z * t.speed };
  const s = Math.hypot(out.x, out.y, out.z);
  if (s > DX_SPEED_MAX) { const k = DX_SPEED_MAX / s; out = out.clone ? out.clone().multiplyScalar(k) : { x: out.x * k, y: out.y * k, z: out.z * k }; }
  return out;
}
// big-blast feel: slow motion and camera shake grow with the effective power, on a curve that flattens
function dxBlastFeel(ep) {
  const t = curTune(); if (SAVE.calm) return;
  if (t.slowmo === 'always' || (t.slowmo === 'auto' && ep >= 3)) bulletUntil = Math.max(bulletUntil, simTime + (t.slowmo === 'always' && ep < 3 ? .6 : ep >= 4.5 ? 1.1 : .6));
  if (ep > 1) shake = Math.max(shake, Math.min(1.1, .25 * Math.log2(1 + ep)));
  if (ep >= 3 && SAVE.haptics) haptic([60, 40, 120]);
  if (ep >= 3 && typeof AC !== 'undefined' && AC) { const v = Math.min(.9, .16 * ep); tone(52, 15, 1.2 + ep * .18, v, 'sine'); noise(.9 + ep * .15, 'lowpass', 90, v * .8); }
}
// M3: fast shots leave a streak so a 150 m/s throw reads as a shot, not a teleport
function dxFastTrail(o) {
  if (o.trail || !o.tune || o.tune.speed <= 1) return;
  const v = o.body.velocity, s2 = v.x * v.x + v.y * v.y + v.z * v.z; if (s2 < 6400) return;
  const p = o.body.position; spawnP(p.x, p.y, p.z, -v.x * .02, -v.y * .02, -v.z * .02, .35, [1, .92, .75], .18, 0, 0);
}
// M3: heavy settings on a struggling device get one gentle tip per session
let dxSlowT = 0, dxSlowTold = false;
function dxPerfWatch(dt) {
  if (dxSlowTold || !dialsActive()) return;
  const S = dxSave(), heavy = S.global.shatter > 1.5 || Object.values(S.weapons).some(w => (w.count || 1) > 1.5);
  if (!heavy) { dxSlowT = 0; return; }
  dxSlowT = dt > .04 ? dxSlowT + dt : Math.max(0, dxSlowT - dt * .5);
  if (dxSlowT > 2) { dxSlowTold = true; toast('🐢 Heavy settings — lower Shatter or Count in 🎛️ if it stutters'); }
}
// coins: full at Realistic/Arcade, half at Action Movie, none above. Custom dials are judged by how far past Action they go.
function dxCoinRate() {
  if (!dialsActive()) return 1;
  const S = dxSave(), g = S.global, act = DX_PRESET.action[3];
  if (DX_KEYS().every(k => g[k] <= 1)) return 1;
  return DX_KEYS().every(k => g[k] <= act[k]) ? .5 : 0;
}
const DX_KEYS = () => DX_DIALS.map(d => d[0]);
let chunkCount = 0;   // fracture chunks alive (the Shatter safety cap)
const dxWeaponTuned = k => { const w = dxSave().weapons[k]; return !!(w && Object.keys(w).length); };

// ---------- UI: HUD dial button, the Destruction sheet, the per-weapon sheet ----------
function dxPresetOf(g) {
  for (const [id, , , v] of DX_PRESETS) if (DX_KEYS().every(k => Math.abs(g[k] - v[k]) < 1e-6) && (g.slowmo || 'off') === v.slowmo) return id;
  return 'custom';
}
function updateDxBtn() {
  const b = $('dxBtn'); if (!b) return;
  const S = dxSave(), p = DX_PRESET[S.preset], show = screen === 'game' && mode === 'throw' && dialsActive() && !(typeof lab !== 'undefined' && lab) && !(typeof replay !== 'undefined' && replay);
  b.style.display = show ? '' : 'none';
  if (show) tipOnce('dx', 'New: the dial button tunes how hard everything explodes. Try the Action Movie preset!');
  b.textContent = p ? p[2] : '🎛️';
  b.classList.toggle('hot', S.preset !== 'arcade' && S.preset !== 'realistic'); b.classList.toggle('max', S.preset === 'ludicrous');
  b.setAttribute('aria-label', `Destruction dials: ${p ? p[1] : 'Custom'}`);
}
function dxSlider(parent, key, label, help, min, max, step, val, on) {
  const r = document.createElement('div'); r.className = 'dxrow';
  const fmt = v => key === 'fuse' ? `${(+v).toFixed(1)} s` : `×${(+v).toFixed(step < .25 ? 1 : 2).replace(/\.?0+$/, '')}`;
  r.innerHTML = `<div class="dxtop"><b></b><span class="dxval"></span></div><input type="range" min="${min}" max="${max}" step="${step}"><small></small>`;
  r.querySelector('b').textContent = label; r.querySelector('small').textContent = help;
  const inp = r.querySelector('input'), pill = r.querySelector('.dxval'); inp.value = val; pill.textContent = fmt(val); inp.setAttribute('aria-label', label);
  const one = key === 'fuse' ? null : 1; if (one != null) r.style.setProperty('--one', ((one - min) / (max - min) * 100) + '%');
  inp.oninput = () => { pill.textContent = fmt(inp.value); on(+inp.value, false); };
  inp.onchange = () => on(+inp.value, true);
  let lastTap = 0; inp.addEventListener('pointerup', () => { const n = performance.now(); if (n - lastTap < 320 && one != null) { inp.value = one; pill.textContent = fmt(one); on(one, true); } lastTap = n; });
  parent.appendChild(r); return r;
}
function openDx() {
  const S = dxSave(), B = $('dxBody'); B.innerHTML = '';
  const chips = document.createElement('div'); chips.className = 'chips dxpresets'; B.appendChild(chips);
  for (const [id, name, em, v] of DX_PRESETS) { const b = document.createElement('button'); b.type = 'button'; b.className = 'chip' + (S.preset === id ? ' on' : ''); b.textContent = `${em} ${name}`;
    b.onclick = () => { S.global = { ...v }; S.preset = id; dxChanged(); logAct('dx preset ' + id); if (id === 'ludicrous') snd.rumble(); else snd.tink(1); openDx(); }; chips.appendChild(b); }
  if (S.preset === 'custom') { const c = document.createElement('span'); c.className = 'chip on'; c.textContent = '🎛️ Custom'; chips.appendChild(c); }
  breakToggle(B, 'dxBreakChk');
  for (const [k, label, help, min, max, step] of DX_DIALS) dxSlider(B, k, label, help, min, max, step, S.global[k], (v, done) => {
    S.global[k] = v; S.preset = dxPresetOf(S.global); dxCache.clear();
    if (k === 'power' && done) tone(300 + v * 90, 360 + v * 110, .12, .08);
    if (done) { dxChanged(); openDx(); } else dxCoinLine();
  });
  const sm = document.createElement('div'); sm.className = 'dxrow'; sm.innerHTML = '<div class="dxtop"><b>Big-blast slow motion</b></div>'; B.appendChild(sm);
  const seg = document.createElement('div'); seg.className = 'segtabs'; sm.appendChild(seg);
  for (const [k, t] of [['off', 'Off'], ['auto', 'Auto'], ['always', 'Always']]) { const b = document.createElement('button'); b.textContent = t; b.className = (S.global.slowmo || 'off') === k ? 'on' : '';
    b.onclick = () => { S.global.slowmo = k; S.preset = dxPresetOf(S.global); dxChanged(); openDx(); }; seg.appendChild(b); }
  B.insertAdjacentHTML('beforeend', '<div class="dxcoins" id="dxCoins"></div>');
  const row = document.createElement('div'); row.className = 'dxbtns'; B.appendChild(row);
  const cur = PROJ[curProj] ? curProj : null;
  if (cur) row.appendChild(mkBtn('SlidersHorizontal', `Tune ${PROJ[cur].label}`, () => openWeaponTune(cur), { cls: 'btn secondary' }));
  row.appendChild(mkBtn('RotateCcw', 'Reset to Arcade', () => { S.global = { ...DX_ONE_G }; S.preset = 'arcade'; dxChanged(); openDx(); }, { cls: 'btn secondary' }));
  dxCoinLine();
  $('dxSheet').classList.add('open');
}
function dxCoinLine() { const el = $('dxCoins'); if (!el) return; const r = dxCoinRate(); el.className = 'dxcoins ' + (r === 1 ? 'full' : r ? 'half' : 'off'); el.textContent = r === 1 ? 'Coins: full' : r ? 'Coins: half at these settings' : 'Coins: off at these settings'; }
let famTagged = false;
function familyOf(k) { if (!famTagged) { famTagged = true; tagFamilies(); } const p = PROJ[k] || {}, a = (typeof ARSENAL !== 'undefined' && ARSENAL[k]) || {}; return a.family || p.family || (p.bomb ? 'bomb' : 'solid'); }
function openWeaponTune(k) {
  if (!PROJ[k]) return;
  const S = dxSave(), fam = familyOf(k), [famName, sliders] = DX_FAMILIES[fam] || DX_FAMILIES.solid, B = $('dxBody'); B.innerHTML = '';
  const w = S.weapons[k] || {};
  B.insertAdjacentHTML('beforeend', `<div class="dxhead"><span class="dxicon"></span><div><b></b><small>${famName} · stacks with your global dials</small></div></div>`);
  B.querySelector('.dxhead b').textContent = PROJ[k].label; B.querySelector('.dxicon').appendChild(iconFor(k));
  const help = { power: 'How hard it hits and pushes', radius: 'How wide its blast or field is', speed: 'How fast it flies', mass: 'How heavy it is', count: 'How many pieces it fires', fuse: 'Seconds until it goes off', dur: 'How long the effect lasts', reach: 'How far the beam reaches' };
  for (const s of sliders) { const [label, min, max, step] = DX_SLIDERS[s], def = s === 'fuse' ? ((ARSENAL[k] && ARSENAL[k].fuse) || 3) : 1;
    dxSlider(B, s, label, help[s], min, max, step, w[s] || def, (v, done) => {
      const W = S.weapons[k] = S.weapons[k] || {};
      if (v === def) delete W[s]; else W[s] = v;
      if (!Object.keys(W).length) delete S.weapons[k];
      dxCache.clear(); if (done) { dxChanged(); } }); }
  if (!dialsActive()) B.insertAdjacentHTML('beforeend', '<div class="dxcoins off">Standard rules in this mode — these settings apply in free play.</div>');
  const row = document.createElement('div'); row.className = 'dxbtns'; B.appendChild(row);
  row.appendChild(mkBtn('RotateCcw', 'Reset this weapon', () => { delete S.weapons[k]; dxChanged(); openWeaponTune(k); }, { cls: 'btn secondary' }));
  row.appendChild(mkBtn('SlidersHorizontal', 'All dials', openDx, { cls: 'btn secondary' }));
  $('dxSheet').classList.add('open'); logAct('dx weapon ' + k);
}
function dxModeNotice() {   // entering a ranked mode with dials set: say once that they're parked
  if (!SAVE.dx || SAVE.dx.preset === 'arcade') return;
  if (!SAVE.tips.dxRanked) { SAVE.tips.dxRanked = 1; persist(); toast('Standard rules in this mode — your dials are saved for free play'); }
}

// every weapon's family decides which per-weapon sliders it gets (see the spec's family table)
const DX_FAMILY_OF = {
  solid: 'ball bowling cannon brick anvil boulder wreck ram spike javelin girder safe',
  bomb: 'bomb firebomb rocket nuke shaped buster sticky bouncer plasma antimatter lavablob',
  timer: 'grenade dynamite c4 megabomb thermo',
  volley: 'cluster meteor shotgun minigun carpet firework golf bearings avalanche volley bowlrain mortar mirv mines airstrike crackers chainbomb barrels barrage ducks confetti snowballs thunder',
  beam: 'railgun drill hook icelance teleport disint shrink freeze',
  sbeam: 'flame laser sonic repulsor',
  strike: 'lightning fist rod thermite wave sawblade',
  field: 'hole acid lava volcano gflip magnet blizzard inferno hurricane quakeshell geyser sandstorm magma whitehole timebubble gwell levitate quantum',
  silly: 'piano melon cow jelly sink beachball tire'
};
function tagFamilies() {
  for (const [fam, keys] of Object.entries(DX_FAMILY_OF)) for (const k of keys.split(' ')) { const d = ARSENAL[k] || PROJ[k]; if (d) d.family = fam; }
}
