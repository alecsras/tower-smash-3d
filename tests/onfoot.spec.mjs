// Character mode, part 1: walking. The character is steered the way the keyboard steers it (g.foot.keys) and the
// tests read where the physics engine put it.
import { test, expect } from '@playwright/test';
import { open } from './helpers.mjs';
import { run, freePlay, cube } from './lab-helpers.mjs';

const foot = `const fresh2 = () => { if (g.foot) g.footEnd(); fresh(); };
  const walkIn = async () => { g.setMode('throw'); await wait(250); if (!g.footStart()) throw new Error('could not walk in'); await sim(.3); };
  const hold = async (keys, s) => { for (const k of keys) g.foot.keys[k] = true; await sim(s); for (const k of keys) g.foot.keys[k] = false; await sim(.15); };
  const at = () => ({ x: +g.foot.pos.x.toFixed(2), y: +g.foot.pos.y.toFixed(2), z: +g.foot.pos.z.toFixed(2) });
  const putMe = (x, y, z) => { g.P.chrStart(x, y + g.FOOT.HH + g.FOOT.R + .05, z, g.FOOT.R, g.FOOT.HH); };
`;

test.describe('On foot: walking', () => {
  test('walks in, stands on the ground, climbs a staircase of 1 m blocks without Jump, and stays on top', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await freePlay(page);
    const r = await run(page, cube + foot + `
      fresh2(); for (let s = 0; s < 4; s++) for (let y = 0; y <= s; y++) for (let x = -1; x <= 1; x++) put('stone', x, y, 4 - s);   // steps at z = 4, 3, 2, 1: one, two, three and four blocks high
      await walkIn(); const start = at(), cls = document.body.classList.contains('foot');
      g.foot.keys.w = true; { const t0 = performance.now(); while (g.foot.pos.z > 1.45 && performance.now() - t0 < 8000) await wait(10); } g.foot.keys.w = false; await sim(.4); const top = at();   // let go on the top step
      return { start, cls, top, grounded: g.P.chr.grounded, awake: g.P.activeCount };`);
    expect(r.cls).toBe(true); expect(r.start.z).toBeCloseTo(10, 0); expect(r.start.y).toBeLessThan(.15);                 // 6 m out from the build, on the ground
    expect(r.top.y).toBeGreaterThan(3.9); expect(r.top.z).toBeLessThan(1.6); expect(r.grounded).toBe(true);              // up all four steps
    expect(errors).toEqual([]);
  });

  test('a standing wall stops it and no block moves; a jump gets it onto a two-block wall', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await freePlay(page);
    const r = await run(page, cube + foot + `
      fresh2(); for (let x = -3; x <= 3; x++) for (let y = 0; y < 4; y++) put('concrete', x, y, 0);
      await walkIn(); const before = snap();
      await hold(['w'], 2.5); const stopped = at(), moved = [...before].filter(([o, p]) => o.gone || Math.hypot(o.body.position.x - p.x, o.body.position.y - p.y, o.body.position.z - p.z) > .03).length;
      fresh2(); for (let x = -3; x <= 3; x++) for (let y = 0; y < 2; y++) put('concrete', x, y, 0);
      await walkIn(); await hold(['w'], 1.6); const foot0 = at();                                  // against the wall, still on the ground
      g.foot.keys.w = true; g.foot.jump = true; let peak = 0; { const t0 = performance.now(); while (performance.now() - t0 < 4000) { peak = Math.max(peak, g.foot.pos.y); if (g.P.chr.grounded && g.foot.pos.y > 1.9) break; await wait(5); } } g.foot.keys.w = false; await sim(.3);
      const up = at();                                                                              // let go as soon as it is standing on the wall
      // and a three-block wall is too high
      fresh2(); for (let x = -3; x <= 3; x++) for (let y = 0; y < 3; y++) put('concrete', x, y, 0);
      await walkIn(); await hold(['w'], 1.6); g.foot.keys.w = true; g.foot.jump = true; let peak3 = 0; { const t0 = g.simTime; while (g.simTime - t0 < 1.5) { peak3 = Math.max(peak3, g.foot.pos.y); await wait(5); } } g.foot.keys.w = false;
      return { stopped, moved, foot0, up, peak, peak3, z3: at().z };`);
    expect(r.stopped.z).toBeGreaterThan(.8); expect(r.stopped.z).toBeLessThan(1.1); expect(r.stopped.y).toBeLessThan(.15); expect(r.moved).toBe(0);
    expect(r.foot0.y).toBeLessThan(.15); expect(r.up.y).toBeGreaterThan(1.9); expect(r.up.y).toBeLessThan(2.2);
    expect(r.peak3).toBeLessThan(2.9); expect(r.z3).toBeGreaterThan(.8);
    expect(errors).toEqual([]);
  });

  test('on the Monolith it walks the length of the top face without falling through', async ({ page }) => {
    test.setTimeout(180_000);
    const errors = await freePlay(page);
    const r = await run(page, cube + foot + `
      if (g.foot) g.footEnd(); g.megaBuild('monolith'); await wait(900); g.setMode('throw'); await wait(300);
      const top = Math.max(...blocks().slice(0, 60000).map(o => o.body.position.y)) + .5;
      if (!g.footStart()) throw new Error('could not walk in'); putMe(-16, top, 0); g.foot.yaw = -Math.PI / 2; await sim(.6);   // facing +x
      const a = at(); await hold(['w'], 4.4); const b = at();
      return { top, a, b, bodies: g.P.stat.worldBodies };`);
    expect(r.a.y).toBeCloseTo(r.top, 0); expect(r.b.x - r.a.x).toBeGreaterThan(28); expect(Math.abs(r.b.y - r.top)).toBeLessThan(.2);
    expect(errors).toEqual([]);
  });

  test('the camera stays on the character\'s side of a wall behind it, and leaving puts Free Play back', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await freePlay(page);
    const r = await run(page, cube + foot + `
      fresh2(); for (let x = -4; x <= 4; x++) for (let y = 0; y < 6; y++) put('concrete', x, y, 0);
      await walkIn(); const n0 = blocks().length, open = g.camera.position.distanceTo(g.Vec3(g.foot.pos.x, g.foot.pos.y + 1.5, g.foot.pos.z));
      putMe(0, 0, 1.4); g.foot.yaw = Math.PI; await sim(.8);                                       // back to the wall (which is at z <= 0.5), looking away from it
      const camZ = g.camera.position.z, near = g.camera.position.distanceTo(g.Vec3(g.foot.pos.x, g.foot.pos.y + 1.5, g.foot.pos.z));
      g.footToggleCam(); await sim(.2); const fp = { hidden: !g.foot.rig.g.visible, eye: +(g.camera.position.y - g.foot.pos.y).toFixed(2) }; g.footToggleCam();
      g.footEnd(); await wait(200);
      return { open, near, camZ, fp, cls: document.body.classList.contains('foot'), foot: !!g.foot, mode: g.mode, n: blocks().length - n0, dock: getComputedStyle(document.getElementById('dock')).display };`);
    expect(r.open).toBeGreaterThan(3.8); expect(r.camZ).toBeGreaterThan(.5); expect(r.near).toBeLessThan(1.6);          // pulled in, in front of the wall
    expect(r.fp.hidden).toBe(true); expect(r.fp.eye).toBeCloseTo(1.65, 1);
    expect(r.cls).toBe(false); expect(r.foot).toBe(false); expect(r.mode).toBe('throw'); expect(r.n).toBe(0); expect(r.dock).not.toBe('none');
    expect(errors).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------------------------
// part 2: weapons in hand
test.describe('On foot: weapons in hand', () => {
  test('a cannonball thrown on foot passes within 0.5 m of the point under the crosshair, 20 m away', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await freePlay(page);
    const r = await run(page, cube + foot + `
      fresh2(); for (let x = -5; x <= 5; x++) for (let y = 0; y < 7; y++) put('concrete', x, y, 0);
      await walkIn(); putMe(0, 0, 20.5); g.foot.yaw = 0; g.foot.pitch = .08; await sim(.6);
      const out = [];
      for (const [fp, pw, yaw] of [[false, .6, .16], [false, 1, 0], [true, .8, -.16]]) { if (g.foot.fp !== fp) g.footToggleCam(); g.foot.yaw = yaw; await sim(.3);   // a fresh part of the wall each time
        const t = g.footAim(), n0 = g.objs.length; g.footSelect(1); if (!g.footFire(pw)) throw new Error('did not fire');
        const shot = g.objs.slice(n0).find(o => o.type === 'proj'); let best = 99; const t0 = g.simTime;
        let prev = null; const seg = (a, b, c) => { const ab = b.clone().sub(a), k = Math.max(0, Math.min(1, c.clone().sub(a).dot(ab) / (ab.lengthSq() || 1))); return a.clone().addScaledVector(ab, k).distanceTo(c); };   // closest approach along the path between two steps
        while (g.simTime - t0 < 3 && !shot.gone) { const b = shot.body.position, p = g.Vec3(b.x, b.y, b.z); best = Math.min(best, prev ? seg(prev, p, t.p) : p.distanceTo(t.p)); prev = p; if (p.z < .9) break; await wait(2); }
        out.push({ fp, pw, range: +t.p.distanceTo(g.Vec3(g.foot.pos.x, g.foot.pos.y + 1.65, g.foot.pos.z)).toFixed(1), miss: +best.toFixed(2), kind: shot.kind, onWall: !!t.obj }); await sim(.6); }
      return out;`);
    for (const s of r) { expect(s.kind).toBe('cannon'); expect(s.onWall).toBe(true); expect(s.range).toBeGreaterThan(19); expect(s.miss).toBeLessThan(.5); }
    expect(errors).toEqual([]);
  });

  test('every weapon in the tray fires on foot without an error; shots pass through the character', async ({ page }) => {
    test.setTimeout(240_000);
    const errors = await freePlay(page);
    const r = await run(page, cube + foot + `
      fresh2(); for (let x = -3; x <= 3; x++) for (let y = 0; y < 4; y++) put('stone', x, y, 0);
      g.SAVE.sandbox = true; await walkIn(); putMe(0, 0, 14); g.foot.pitch = .05; await sim(.4);
      const keys = Object.keys(g.PROJ).filter(k => !g.PROJ[k].hidden), fired = [], refused = [];
      for (const k of keys) { g.SAVE.foot.slots[1] = k; g.footSelect(1); const ok = g.footFire(.6); (ok ? fired : refused).push(k); await sim(.5); }
      // straight down at its own feet: the shot must not be stopped by the character's body
      g.SAVE.foot.slots[1] = 'cannon'; g.footSelect(1); g.foot.pitch = -1.35; await sim(.2); const n0 = g.objs.length; g.footFire(.3); const ball = g.objs.slice(n0).find(o => o.type === 'proj'); await sim(.5);
      const feet = at(), ballY = ball.body.position.y; g.SAVE.sandbox = false;
      return { n: keys.length, fired: fired.length, refused, still: !!g.foot, feet, ballY };`);
    expect(r.n).toBeGreaterThan(30); expect(r.refused).toEqual([]); expect(r.fired).toBe(r.n); expect(r.still).toBe(true);
    expect(r.ballY).toBeLessThan(.6); expect(r.feet.y).toBeLessThan(.3);                           // the ball reached the ground and did not lift the character
    expect(errors).toEqual([]);
  });

  test('the sledgehammer: wood in one swing, concrete in four, nothing beyond 2.6 m', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await freePlay(page);
    const r = await run(page, cube + foot + `
      const trial = async (mat, z, swings) => { fresh2(); for (let x = -2; x <= 2; x++) for (let y = 0; y < 3; y++) for (let d = 0; d < 3; d++) put(mat, x, y, -d);   // three deep, so a shove cannot carry the block out of reach
        await walkIn(); putMe(0, 0, z); g.foot.yaw = 0; g.foot.pitch = 0; g.footSelect(0); await sim(.5);
        const q = g.footAim().obj, log = []; for (let i = 0; i < swings; i++) { g.footSwing(); await sim(.55); log.push(q.gone ? 'gone' : (q.ham || 0)); } return { mat: q.mat, log }; };
      return { wood: await trial('wood', 1.7, 1), concrete: await trial('concrete', 1.7, 4), far: await trial('wood', 4.2, 2), gold: await trial('gold', 1.7, 3), slot: g.footSlots()[0] };`);
    expect(r.slot).toBe('hammer');
    expect(r.wood.log).toEqual(['gone']); expect(r.concrete.log).toEqual([1, 2, 3, 'gone']); expect(r.far.log).toEqual([0, 0]); expect(r.gold.log).toEqual([1, 2, 3]);
    expect(errors).toEqual([]);
  });

  test('a designed bomb thrown on foot does what it does in Free Play; a placed charge needs to be within 5 m', async ({ page }) => {
    test.setTimeout(180_000);
    const errors = await freePlay(page);
    const r = await run(page, cube + foot + `
      const d = g.labNorm({ name: 'Test', delivery: 'thrown', casing: 'plastic', arsenal: true, stages: [{ kg: 3 }] }), pl = g.labNorm({ name: 'Charge', delivery: 'placed', casing: 'plastic', arsenal: true, stages: [{ kg: 1 }] });
      d.id = 'foot1'; pl.id = 'foot2'; g.LABS.saved = [d, pl]; g.labSyncArsenal(); const key = 'lab:' + d.id, pkey = 'lab:' + pl.id;
      const wall = () => { fresh2(); for (let x = -4; x <= 4; x++) for (let y = 0; y < 5; y++) put('brick', x, y, 0); };
      wall(); g.setMode('throw'); await wait(300); let s = snap(); g.throwAt(key, 0, 2, .5, .8); await sim(4); const free = movedPct(s);
      wall(); await walkIn(); putMe(0, 0, 12); g.foot.pitch = .03; await sim(.5); s = snap(); g.SAVE.foot.slots[1] = key; g.footSelect(1); const aim = g.footAim().p; g.footFire(.8); await sim(4); const onFoot = movedPct(s);
      // a placed charge: refused from 12 m, placed from 3 m, and then the Detonate button is showing
      wall(); await walkIn(); putMe(0, 0, 12); await sim(.4); g.SAVE.foot.slots[2] = pkey; g.footSelect(2); const far = g.footFire(.6), nFar = g.BOMBS.length;
      putMe(0, 0, 3.5); await sim(.5); const near = g.footFire(.6); await sim(.3); const nNear = g.BOMBS.length, det = getComputedStyle(document.getElementById('detBtn')).display !== 'none';
      s = snap(); document.getElementById('detBtn').click(); await sim(2.5); const blown = movedPct(s), left = g.BOMBS.length;
      g.LABS.saved = []; g.labSyncArsenal(); const repaired = g.footSlots().slice(1, 3);
      return { free, onFoot, aimY: +aim.y.toFixed(1), far, nFar, near, nNear, det, blown, left, repaired };`);
    expect(r.free).toBeGreaterThan(40); expect(r.onFoot).toBeGreaterThan(40); expect(Math.abs(r.free - r.onFoot)).toBeLessThanOrEqual(30);
    expect(r.far).toBe(false); expect(r.nFar).toBe(0); expect(r.near).toBe(true); expect(r.nNear).toBe(1); expect(r.det).toBe(true); expect(r.blown).toBeGreaterThan(10); expect(r.left).toBe(0);
    expect(r.repaired).toEqual(['cannon', 'bomb']);                                                 // a slot whose design was deleted goes back to its starting weapon
    expect(errors).toEqual([]);
  });

  test('phone controls: left thumb moves, right thumb looks, Fire throws, slots select and swap; everything is thumb-sized', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await freePlay(page);
    await run(page, cube + foot + `fresh2(); for (let x = -3; x <= 3; x++) for (let y = 0; y < 4; y++) put('stone', x, y, 0); await walkIn();`);
    const vp = page.viewportSize(); expect(vp.width).toBeLessThanOrEqual(430);
    const touch = (type, id, x, y) => page.evaluate(([type, id, x, y]) => document.getElementById('c').dispatchEvent(new PointerEvent(type, { pointerId: id, clientX: x, clientY: y, pointerType: 'touch', bubbles: true })), [type, id, x, y]);
    const state = () => page.evaluate(() => { const f = window.__game.foot; return { z: f.pos.z, x: f.pos.x, yaw: f.yaw, pitch: f.pitch, pad: [f.pad.x, f.pad.y], slot: f.slot, stick: document.getElementById('footStick').classList.contains('on') }; });
    const s0 = await state();
    await touch('pointerdown', 11, 90, 600); await touch('pointermove', 11, 90, 520);                 // left thumb pushes up: walk forward
    const mid = await state(); expect(mid.stick).toBe(true); expect(mid.pad[1]).toBeCloseTo(1, 1);
    await touch('pointerdown', 12, 300, 400); await touch('pointermove', 12, 240, 380);                // right thumb drags left and up while the left is still down
    await page.waitForFunction(([x, z]) => { const p = window.__game.foot.pos; return Math.hypot(p.x - x, p.z - z) > 2; }, [s0.x, s0.z], { timeout: 15_000 });   // (distance, not seconds: a busy machine simulates slower than the clock)
    const s1 = await state(); expect(s0.z - s1.z).toBeGreaterThan(1.5); expect(s1.yaw).toBeGreaterThan(s0.yaw + .2); expect(s1.pitch).toBeGreaterThan(s0.pitch);
    await touch('pointerup', 11, 90, 520); await touch('pointerup', 12, 240, 380);
    const s2 = await state(); expect(s2.stick).toBe(false); expect(s2.pad).toEqual([0, 0]);
    // sizes and reach
    for (const sel of ['#footFire', '#footJump', '#footLeave', '#footCam']) { const b = await page.locator(sel).boundingBox(); expect(Math.min(b.width, b.height), sel).toBeGreaterThanOrEqual(44); expect(b.x + b.width).toBeLessThanOrEqual(vp.width); }
    const slots = page.locator('.footslot'); await expect(slots).toHaveCount(6);
    for (let i = 0; i < 6; i++) { const b = await slots.nth(i).boundingBox(); expect(Math.min(b.width, b.height)).toBeGreaterThanOrEqual(44); expect(b.x).toBeGreaterThanOrEqual(0); expect(b.x + b.width).toBeLessThanOrEqual(vp.width); expect(b.y + b.height).toBeLessThanOrEqual(vp.height); }
    const fire = await page.locator('#footFire').boundingBox(), last = await slots.nth(5).boundingBox(); expect(fire.y + fire.height).toBeLessThanOrEqual(last.y);   // Fire sits above the slot row, not on it
    // slots: select, then tap again to swap
    await slots.nth(2).click(); expect((await state()).slot).toBe(2);
    await slots.nth(2).click(); await expect(page.locator('#footPick')).toBeVisible();
    await page.locator('#footPick .fpitem', { hasText: 'Anvil' }).click(); await expect(page.locator('#footPick')).toHaveCount(0);
    expect(await page.evaluate(() => window.__game.SAVE.foot.slots[2])).toBe('anvil'); await expect(slots.nth(2)).toHaveAttribute('data-key', 'anvil');
    await slots.nth(0).click(); await slots.nth(0).click(); await expect(page.locator('#footPick')).toHaveCount(0);                    // the hammer's slot cannot be changed
    // Fire: a tap throws the selected weapon
    await slots.nth(1).click(); const n0 = await page.evaluate(() => window.__game.objs.filter(o => o.type === 'proj').length);
    await page.locator('#footFire').dispatchEvent('pointerdown', { pointerId: 21, clientX: 330, clientY: 700 }); await page.locator('#footFire').dispatchEvent('pointerup', { pointerId: 21 });
    await page.waitForFunction(n => window.__game.objs.filter(o => o.type === 'proj').length === n + 1, n0, { timeout: 15_000 });
    // Jump
    await page.locator('#footJump').dispatchEvent('pointerdown', { pointerId: 22 }); await page.waitForFunction(() => window.__game.foot.pos.y > .5, null, { timeout: 15_000 });
    await page.locator('#footLeave').click(); expect(await page.evaluate(() => !!window.__game.foot)).toBe(false);
    await page.evaluate(() => { window.__game.SAVE.foot.slots[2] = 'bomb'; });
    expect(errors).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------------------------
// ways in and out, and the keyboard
test.describe('On foot: getting in and out', () => {
  test('the home tile and the Walk in button both start it; the keyboard drives it; Esc and the menu leave it', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await open(page, { shell: true });
    await page.evaluate(() => { const g = window.__game; g.SAVE.onboarded = true; g.SAVE.trained = true; g.SAVE.seenNews = 'v9.9.9'; g.goHome(); });
    await page.locator('.tile', { hasText: 'On foot' }).click();
    await page.waitForFunction(() => !!window.__game.foot);
    expect(await page.evaluate(() => [window.__game.mode, document.body.classList.contains('foot'), document.body.classList.contains('menu')])).toEqual(['throw', true, false]);
    await expect(page.locator('#footSlots')).toBeVisible(); await expect(page.locator('#tray')).toBeHidden(); await expect(page.locator('#footCross')).toBeVisible();
    const z0 = await page.evaluate(() => window.__game.foot.pos.z);
    await page.keyboard.down('w'); await page.waitForFunction(z => z - window.__game.foot.pos.z > 2, z0, { timeout: 15_000 }); await page.keyboard.up('w');   // (until it has walked 2 m: a busy machine simulates slower than the clock)
    await page.keyboard.press('3'); expect(await page.evaluate(() => window.__game.foot.slot)).toBe(2);
    await page.keyboard.press('v'); expect(await page.evaluate(() => window.__game.foot.fp)).toBe(true);
    await page.keyboard.press('v'); expect(await page.evaluate(() => window.__game.foot.fp)).toBe(false);
    await page.keyboard.press('Space'); await page.waitForFunction(() => window.__game.foot.pos.y > .4, null, { timeout: 15_000 });
    await page.keyboard.press('Escape'); expect(await page.evaluate(() => !!window.__game.foot)).toBe(false);
    await expect(page.locator('#tray')).toBeVisible();
    // back in with the button in the Smash row, then out through the home screen
    await page.locator('#walkBtn').click(); await page.waitForFunction(() => !!window.__game.foot);
    await page.evaluate(() => window.__game.goHome()); expect(await page.evaluate(() => [!!window.__game.foot, document.body.classList.contains('foot')])).toEqual([false, false]);
    // not offered inside a level or the Bomb Lab
    await page.evaluate(() => { const g = window.__game; g.startChallenge(g.campaignDef(1)); });
    await page.waitForTimeout(500); await expect(page.locator('#walkBtn')).toHaveCount(0); expect(await page.evaluate(() => window.__game.footStart())).toBe(false);
    expect(errors).toEqual([]);
  });
});
