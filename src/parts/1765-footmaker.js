// ================= on foot: the character creator =================
// Characters are built from parts and four colours, in the same blocky style as the world. Six can be saved; one is
// the active character, the one you play as. The creator shows it turning on a stand and changes it with every tap.
const FOOT_PARTS = {
  build: { label: 'Build', opts: [['slim', 'Slim'], ['regular', 'Regular'], ['stocky', 'Stocky'], ['tall', 'Tall']] },
  head: { label: 'Head', opts: [['cube', 'Cube'], ['round', 'Round'], ['tall', 'Tall'], ['wide', 'Wide']] },
  face: { label: 'Face', opts: [['plain', 'Plain'], ['grin', 'Grin'], ['serious', 'Serious'], ['shades', 'Shades'], ['visor', 'Visor'], ['moustache', 'Moustache'], ['patch', 'Eye patch'], ['robot', 'Robot']] },
  hair: { label: 'Hair or hat', opts: [['none', 'None'], ['short', 'Short'], ['spiky', 'Spiky'], ['long', 'Long'], ['bun', 'Bun'], ['hardhat', 'Hard hat'], ['cap', 'Cap'], ['beanie', 'Beanie'], ['helmet', 'Helmet'], ['crown', 'Crown']] },
  pack: { label: 'Pack', opts: [['none', 'None'], ['backpack', 'Backpack'], ['belt', 'Tool belt'], ['tank', 'Jet tank'], ['cape', 'Cape']] }
};
const FOOT_TONES = [['skin', 'Skin'], ['top', 'Top'], ['legs', 'Legs'], ['accent', 'Hat and pack']];
const FOOT_COLOURS = [0xf3c9a5, 0xe0a877, 0x9a6238, 0x5e3b22, 0xf2762e, 0xd8312a, 0xffd23f, 0x3aa655, 0x3558c4, 0x7b4bc4, 0xf4f1e8, 0x2f3b52];
const FOOT_NAMES = ['Rook', 'Brick', 'Dozer', 'Tilly', 'Max', 'Juno', 'Kit', 'Ash', 'Mo', 'Vee', 'Buzz', 'Pip'], FOOT_MAX_CHARS = 6;
const pickOf = a => a[Math.floor(Math.random() * a.length)];

// a character with every field valid (whatever was stored)
function footNormChar(c = {}) {
  const d = { name: String(c.name == null ? FOOT_DEF.name : c.name).slice(0, 16) || FOOT_DEF.name };
  for (const k in FOOT_PARTS) d[k] = FOOT_PARTS[k].opts.some(o => o[0] === c[k]) ? c[k] : FOOT_DEF[k];
  for (const [k] of FOOT_TONES) d[k] = Number.isFinite(c[k]) ? c[k] & 0xffffff : FOOT_DEF[k];
  return d;
}
function footChars() {
  const s = footSave();
  if (!Array.isArray(s.chars) || !s.chars.length) s.chars = [{ ...FOOT_DEF }];
  if (s.chars.length > FOOT_MAX_CHARS) s.chars.length = FOOT_MAX_CHARS;
  s.chars.forEach((c, i) => { if (!c || typeof c !== 'object') s.chars[i] = { ...FOOT_DEF }; else { const d = footNormChar(c); for (const k in c) delete c[k]; Object.assign(c, d); } });   // (repaired in place: the creator holds on to these objects)
  s.cur = clamp(s.cur | 0, 0, s.chars.length - 1);
  return s.chars;
}
function footChar() { const c = footChars(); return c[footSave().cur]; }
function footRandomChar() {
  const d = { name: pickOf(FOOT_NAMES) }; for (const k in FOOT_PARTS) d[k] = pickOf(FOOT_PARTS[k].opts)[0];
  d.skin = pickOf(FOOT_COLOURS.slice(0, 4)); d.top = pickOf(FOOT_COLOURS.slice(4)); d.legs = pickOf(FOOT_COLOURS.slice(4)); d.accent = pickOf(FOOT_COLOURS.slice(4)); return d;
}

// ---------- the creator ----------
let footMk = null;
function footMakerClose() {
  const m = footMk; if (!m) return; footMk = null;
  cancelAnimationFrame(m.raf); footRigDrop(m.rig); if (m.r) { try { m.r.dispose(); m.r.forceContextLoss(); } catch (e) {} }
  m.el.remove(); persist();
  if (foot) { if (foot.held && foot.held.parent) foot.held.parent.remove(foot.held); foot.held = null; foot.heldKey = null; footRigDrop(foot.rig); foot.rig = footRig(footChar()); scene.add(foot.rig.g); }   // the character in play is the active one, as it now looks
}
function footMaker() {
  if (footMk) return; footClosePick(); if (document.pointerLockElement) try { document.exitPointerLock(); } catch (e) {}
  const el = document.createElement('div'); el.id = 'footMaker'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Character creator');
  el.innerHTML = `<div class="fmhead"><b>Your character</b><button type="button" class="iconbtn" id="fmX" aria-label="Close">${ico('X')}</button></div>
    <div class="fmtop"><canvas id="fmView" width="220" height="250" aria-label="Your character, turning on a stand"></canvas>
      <div class="fmside"><div id="fmChars" role="listbox" aria-label="Saved characters"></div><label class="fmname"><span>Name</span><input id="fmName" maxlength="16" autocomplete="off"></label>
        <button type="button" class="btn secondary" id="fmDice">${ico('Dices')}<span>Surprise me</span></button></div></div>
    <div id="fmTabs" role="tablist"></div><div id="fmOpts"></div>
    <div class="fmbtns"><button type="button" class="btn secondary" id="fmDel">${ico('Trash2')}<span>Delete</span></button><button type="button" class="btn primary" id="fmDone"><span></span></button></div>`;
  document.body.appendChild(el);
  const m = footMk = { el, tab: 'build', tone: 'top', spin: .5, rig: null, r: null, raf: 0, drag: null };
  // the stand: a small view of its own
  try {
    const cv2 = el.querySelector('#fmView'); m.r = new THREE.WebGLRenderer({ canvas: cv2, antialias: true, alpha: true }); m.r.setPixelRatio(Math.min(2, devicePixelRatio || 1)); m.r.setSize(220, 250, false);
    m.sc = new THREE.Scene(); m.sc.add(new THREE.HemisphereLight(0xffffff, 0x8a7a66, 1.25)); const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(2, 4, -3); m.sc.add(sun);
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(.72, .78, .08, 28), stdMat(0xd9cfbd)); stand.position.y = -.04; m.sc.add(stand);
    m.cam = new THREE.PerspectiveCamera(32, 220 / 250, .1, 30); m.cam.position.set(0, 1.3, -4); m.cam.lookAt(0, 1.02, 0);
    cv2.addEventListener('pointerdown', e => { m.drag = e.clientX; try { cv2.setPointerCapture(e.pointerId); } catch (er) {} });
    cv2.addEventListener('pointermove', e => { if (m.drag != null) { m.spin += (e.clientX - m.drag) * .012; m.drag = e.clientX; } });
    for (const ev of ['pointerup', 'pointercancel']) cv2.addEventListener(ev, () => { m.drag = null; });
  } catch (e) { m.r = null; }
  let last = performance.now();
  const loop = now => { if (footMk !== m) return; const dt = Math.min(.05, (now - last) / 1000); last = now; if (m.drag == null) m.spin += dt * .5;
    if (m.rig) { m.rig.g.rotation.y = m.spin; m.rig.armL.rotation.z = -.08; m.rig.armR.rotation.z = .08; } if (m.r) m.r.render(m.sc, m.cam); m.raf = requestAnimationFrame(loop); };
  el.querySelector('#fmX').onclick = footMakerClose; el.querySelector('#fmDone').onclick = footMakerClose;
  el.querySelector('#fmDice').onclick = () => { const s = footSave(); s.chars[s.cur] = footRandomChar(); footMakerDraw(); };
  el.querySelector('#fmDel').onclick = () => { const s = footSave(); if (s.chars.length < 2) return; s.chars.splice(s.cur, 1); s.cur = Math.max(0, s.cur - 1); footMakerDraw(); };
  el.querySelector('#fmName').addEventListener('input', e => { footChar().name = e.target.value.slice(0, 16); footMakerChars(); el.querySelector('#fmDone span').textContent = `Play as ${footChar().name || 'this one'}`; persist(); });
  footMakerDraw(); m.raf = requestAnimationFrame(loop);
}
// redraw everything for the active character
function footMakerDraw() {
  const m = footMk; if (!m) return; const el = m.el, c = footChar();
  if (m.rig) footRigDrop(m.rig); m.rig = footRig(c); m.rig.ham.visible = false; if (m.sc) m.sc.add(m.rig.g);
  el.querySelector('#fmName').value = c.name; el.querySelector('#fmDone span').textContent = `Play as ${c.name || 'this one'}`; el.querySelector('#fmDel').disabled = footChars().length < 2;
  footMakerChars();
  const T = el.querySelector('#fmTabs'); T.innerHTML = '';
  for (const [k, label] of [...Object.keys(FOOT_PARTS).map(k => [k, FOOT_PARTS[k].label]), ['colours', 'Colours']]) { const b = document.createElement('button'); b.type = 'button'; b.className = 'chip' + (k === m.tab ? ' on' : ''); b.dataset.tab = k; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', k === m.tab); b.textContent = label; b.onclick = () => { m.tab = k; footMakerDraw(); }; T.appendChild(b); }
  const O = el.querySelector('#fmOpts'); O.innerHTML = ''; O.className = m.tab === 'colours' ? 'tones' : '';
  if (m.tab === 'colours') {   // pick which of the four colours to change, then one of twelve swatches
    const row = document.createElement('div'); row.className = 'fmtones'; row.setAttribute('role', 'radiogroup'); row.setAttribute('aria-label', 'Which colour'); O.appendChild(row);
    for (const [k, label] of FOOT_TONES) { const b = document.createElement('button'); b.type = 'button'; b.className = 'fmtonechip' + (k === m.tone ? ' on' : ''); b.dataset.k = k; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', k === m.tone);
      b.innerHTML = `<i style="background:#${c[k].toString(16).padStart(6, '0')}"></i><span>${label}</span>`; b.onclick = () => { m.tone = k; footMakerDraw(); }; row.appendChild(b); }
    const sw = document.createElement('div'); sw.className = 'fmsws'; O.appendChild(sw); const k = m.tone, label = FOOT_TONES.find(t => t[0] === k)[1];
    for (const col of FOOT_COLOURS) { const b = document.createElement('button'); b.type = 'button'; b.className = 'fmsw' + (c[k] === col ? ' on' : ''); b.dataset.k = k; b.dataset.c = col; b.style.background = '#' + col.toString(16).padStart(6, '0'); b.setAttribute('aria-label', `${label}: colour ${FOOT_COLOURS.indexOf(col) + 1}`); b.setAttribute('aria-pressed', c[k] === col);
      b.onclick = () => { c[k] = col; persist(); footMakerDraw(); }; sw.appendChild(b); }
  }
  else for (const [v, label] of FOOT_PARTS[m.tab].opts) { const b = document.createElement('button'); b.type = 'button'; b.className = 'fmopt' + (c[m.tab] === v ? ' on' : ''); b.dataset.k = m.tab; b.dataset.v = v; b.setAttribute('aria-pressed', c[m.tab] === v); b.textContent = label;
    b.onclick = () => { c[m.tab] = v; persist(); footMakerDraw(); }; O.appendChild(b); }
}
// the row of saved characters: tap one to make it the active character; + adds another (up to six)
function footMakerChars() {
  const m = footMk; if (!m) return; const L = m.el.querySelector('#fmChars'), s = footSave(), all = footChars(); L.innerHTML = '';
  all.forEach((c, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'fmchar' + (i === s.cur ? ' on' : ''); b.dataset.i = i; b.setAttribute('role', 'option'); b.setAttribute('aria-selected', i === s.cur);
    b.innerHTML = `<i style="background:#${c.top.toString(16).padStart(6, '0')}"></i><span>${escapeHtml(c.name || '?')}</span>`; b.onclick = () => { s.cur = i; persist(); footMakerDraw(); }; L.appendChild(b); });
  if (all.length < FOOT_MAX_CHARS) { const b = document.createElement('button'); b.type = 'button'; b.className = 'fmchar add'; b.id = 'fmAdd'; b.setAttribute('aria-label', 'New character'); b.textContent = '+ New';
    b.onclick = () => { s.chars.push(footRandomChar()); s.cur = s.chars.length - 1; persist(); footMakerDraw(); }; L.appendChild(b); }
}
