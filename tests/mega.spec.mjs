import { test, expect } from '@playwright/test';
import { open } from './helpers.mjs';

// Mega builds: sleeping giants, falling sections and the Mega Lab. Checks use numbers that don't depend on how fast
// the test machine is (bodies alive, blocks standing, what fell), not frame times.
test.describe('Mega builds', () => {
  test.beforeEach(async ({ page }) => { await open(page); await page.evaluate(() => { const g = window.__game; g.SAVE.sandbox = true; g.enterFreePlay(); }); });

  test('Mega Lab scenes build with the right block counts and cost nothing standing still', async ({ page }) => {
    test.setTimeout(240_000);
    const r = await page.evaluate(async () => { const g = window.__game, out = {};
      for (const s of ['city', 'dominos', 'wall']) { const b = g.megaBuild(s); await new Promise(r => setTimeout(r, 600)); out[s] = [b.blocks, g.P.activeCount, g.GIANT.on]; }
      return out; });
    expect(r.city).toEqual([10080, 0, true]);
    expect(r.dominos[0]).toBe(10050); expect(r.dominos[2]).toBe(false);   // dominoes keep the classic path
    expect(r.wall[0]).toBe(21840); expect(r.wall[1]).toBe(0);
  });

  test('small builds keep the classic path', async ({ page }) => {
    const on = await page.evaluate(async () => { const g = window.__game; g.loadPreset(g.PRESETS.find(p => p.id === 'castle')); g.setMode('throw'); await new Promise(r => setTimeout(r, 300)); return g.GIANT.on; });
    expect(on).toBe(false);
  });

  test('a cannonball into Great Wall wakes only what it hits', async ({ page }) => {
    test.setTimeout(300_000);
    const r = await page.evaluate(() => window.__game.megaRun('wall', 'cannon', { noRender: true, secs: 6 }));
    expect(r.live.peak).toBeLessThan(300);
    expect(r.look.standingPct).toBeGreaterThan(99);
  });

  test('cutting a tower at its base drops the part above as falling sections, not thousands of loose blocks', async ({ page }) => {
    test.setTimeout(300_000);
    const r = await page.evaluate(async () => { const g = window.__game; g.SAVE.megaMode = 'balanced'; g.megaBuild('city'); await new Promise(r => setTimeout(r, 600));   // 1,500-block budget: the tower fits
      // remove the bottom two floors of the centre tower
      const base = g.objs.filter(o => o.type === 'block' && !o.gone && Math.abs(o.body.position.x) < 4.5 && Math.abs(o.body.position.z) < 4.5 && o.body.position.y < 2);
      base.forEach(o => g.removeObj(o));
      let peak = 0; const t0 = g.simTime;
      while (g.simTime - t0 < 4) { await new Promise(r => setTimeout(r, 100)); peak = Math.max(peak, g.P.activeCount); }
      const tower = g.objs.filter(o => o.type === 'block' && !o.gone && o.home && Math.abs(o.home.p.x) < 4.5 && Math.abs(o.home.p.z) < 4.5);
      const fell = tower.filter(o => o.home.p.y - o.body.position.y > 1).length;
      const bad = g.objs.filter(o => !o.gone && !Number.isFinite(o.body.position.y)).length;
      g.SAVE.megaMode = 'auto';
      return { removed: base.length, tower: tower.length, fell, peak, sections: g.GIANT.stats.sections || 0, bad, others: g.objs.filter(o => o.type === 'block' && !o.gone && o.home && (Math.abs(o.home.p.x) > 6 || Math.abs(o.home.p.z) > 6) && o.body.position.distanceTo(o.home.p) > .3).length }; });
    expect(r.removed).toBe(56);
    expect(r.sections).toBeGreaterThan(0);
    expect(r.fell / r.tower).toBeGreaterThan(.9);   // the whole tower above came down
    expect(r.peak).toBeLessThan(r.tower / 2);       // ...as sections, not one body per block
    expect(r.bad).toBe(0);
  });

  // v0.19.3: a bomb must damage what it hits. The budget counts moving bodies (a falling section is one), stays put,
  // and nothing in a collapse is scripted: a cut-off piece falls as real physics however big it is.
  test('a cut-off piece bigger than the budget still falls as real physics, and a bomb thrown meanwhile still moves real blocks', async ({ page }) => {
    test.setTimeout(300_000);
    const r = await page.evaluate(async () => { const g = window.__game, wait = ms => new Promise(r => setTimeout(r, ms)); g.PROF.noRender = true;
      g.SAVE.megaMode = 'smooth'; g.megaBuild('city'); await wait(600);   // 800-block budget; the tower above the cut is 1,064 blocks
      const b0 = g.GIANT.bodyBudget;
      const base = g.objs.filter(o => o.type === 'block' && !o.gone && Math.abs(o.body.position.x) < 4.5 && Math.abs(o.body.position.z) < 4.5 && o.body.position.y < 2);
      base.forEach(o => g.removeObj(o));
      let groups = 0, flying = 0, minB = 1e9; const t0 = g.simTime; let bombed = false;
      while (g.simTime - t0 < 5) { await wait(50); groups = Math.max(groups, g.P.stat.groups || 0); flying = Math.max(flying, g.GIANT.fly.length); minB = Math.min(minB, g.GIANT.bodyBudget);
        if (!bombed && g.simTime - t0 > .5) { bombed = true; g.boom(-12, 8, 4.6, 1); } }   // the west tower's south face, while the centre tower is coming down
      g.SAVE.megaMode = 'auto';
      const tower = g.objs.filter(o => o.type === 'block' && o.home && Math.abs(o.home.p.x) < 4.5 && Math.abs(o.home.p.z) < 4.5);
      return { tower: tower.length, fell: tower.filter(o => o.gone || o.home.p.y - o.body.position.y > 1).length, groups, flying, b0, minB, st: g.GIANT.stats }; });
    expect(r.st.crumbled || 0).toBe(0);
    expect(r.st.flown || 0).toBe(0);               // nothing was turned into scripted debris
    expect(r.flying).toBe(0);
    expect(r.st.sections).toBeGreaterThan(0); expect(r.groups).toBeGreaterThan(0);   // it fell as rigid sections in the physics world
    expect(r.fell / r.tower).toBeGreaterThan(.85);
    expect(r.b0).toBe(800); expect(r.minB).toBe(800);   // the budget is what the mode says, the whole time
  });

  test('past the budget, blast debris never passes through standing blocks: a blast on one face leaves the far face alone', async ({ page }) => {
    test.setTimeout(300_000);
    const r = await page.evaluate(async () => { const g = window.__game, wait = ms => new Promise(r => setTimeout(r, ms)); g.PROF.noRender = true;
      g.megaBuild('monolith'); await wait(800);                      // a solid 37 m cube: faces at x, z = ±18.5
      g.GIANT.bodyBudget = 0; g.P.setBudget(0);                      // no room at all: every block a blast throws goes ballistic
      const blocks = g.objs.filter(o => o.type === 'block' && o.home), key = (x, y, z) => Math.round(x) + ',' + Math.floor(y) + ',' + Math.round(z);   // Monolith's blocks are centred on whole x and z, and sit on whole y
      // a ghost: a flying block whose centre is inside a block of the structure that has never moved and is standing in
      // its place at that moment (two pieces of debris may share a spot for a frame as one lands: they can't see each other)
      const homeOf = new Map(); for (const o of blocks) homeOf.set(key(o.home.p.x, o.home.p.y, o.home.p.z), o);
      let stop = false, peak = 0, ghosts = 0; const seen = new Set();
      const f = () => { peak = Math.max(peak, g.GIANT.fly.length);
        for (const o of g.GIANT.fly) { if (o.gone || seen.has(o)) continue; const p = o.body.position, s = homeOf.get(key(p.x, p.y, p.z));
          if (s && s !== o && !s.gone && !s.fly && !s.glive && !s.gaway && !s.gmoved && (s.dormant || s.body.pinned) && s.body.position.distanceTo(s.home.p) < .05) { seen.add(o); ghosts++; } }
        if (!stop) requestAnimationFrame(f); }; f();
      g.boom(0, 18, 19.5, 2);                                        // dynamite-sized, just outside the +z face
      const t0 = g.simTime, w0 = performance.now(); while ((g.simTime - t0 < 6 || g.GIANT.fly.length) && performance.now() - w0 < 90000) await wait(100); stop = true;
      // where did the damage go? blocks that left home, by which half of the cube they came from, and where debris ended up
      let nearMoved = 0, farMoved = 0, behind = 0;
      for (const o of blocks) { const h = o.home.p, moved = o.gone || o.body.position.distanceTo(h) > .5; if (!moved) continue; if (h.z > 0) nearMoved++; else farMoved++; if (!o.gone && o.body.position.z < -19) behind++; }
      return { flown: g.GIANT.stats.flown || 0, peak, ghosts, nearMoved, farMoved, behind }; });
    expect(r.flown).toBeGreaterThan(20);        // the blast did throw blocks off the face it hit
    expect(r.ghosts).toBe(0);                   // and none of them flew through a block that is still standing
    expect(r.nearMoved).toBeGreaterThan(20);
    expect(r.farMoved).toBe(0);                 // the far half of the cube is untouched
    expect(r.behind).toBe(0);                   // and nothing came out the back
  });

  test('an unsupported overhang falls; a supported one stays', async ({ page }) => {
    const r = await page.evaluate(async () => { const g = window.__game, C = g.CUBE('stone'); g.clearAll();
      // 1,600-block base so giants switch on, then a 3-block bridge on two pillars
      for (let x = 0; x < 40; x++) for (let z = 0; z < 40; z++) g.createPiece(C, x - 60, .5005, z - 60, null, true);
      const pil = [], top = [];
      for (const x of [0, 2]) for (let y = 0; y < 3; y++) pil.push(g.createPiece(C, x, y + .5005, 0, null, true));
      for (const x of [0, 1, 2]) top.push(g.createPiece(C, x, 3.5005, 0, null, true));
      g.setMode('throw'); g.gBuild();
      await new Promise(r => setTimeout(r, 400));
      const on = g.GIANT.on;
      g.removeObj(pil[0]); g.removeObj(pil[1]); g.removeObj(pil[2]);   // knock out the left pillar
      await new Promise(r => setTimeout(r, 2500));
      return { on, left: top[0].body.position.y, right: top[2].body.position.y }; });
    expect(r.on).toBe(true);
    expect(r.left).toBeLessThan(3);    // nothing under it any more: it fell
    expect(r.right).toBeGreaterThan(3.4);   // still on its pillar
  });

  test('Settings → Mega builds: modes change the budget, Maximum is classic physics, ranked modes use Auto', async ({ page }) => {
    await page.evaluate(() => window.__game.openSettings());
    await expect(page.locator('#settingsBody .lab', { hasText: 'Mega builds' })).toBeVisible();
    await page.locator('#settingsBody .segtabs button', { hasText: 'Smooth' }).click();
    const r = await page.evaluate(async () => { const g = window.__game, out = {};
      out.smooth = [g.SAVE.megaMode, g.megaBudget()];
      g.megaBuild('city'); await new Promise(r => setTimeout(r, 400)); out.smoothOn = [g.GIANT.on, g.GIANT.bodyBudget];
      g.SAVE.megaMode = 'max'; g.megaBuild('city'); await new Promise(r => setTimeout(r, 400)); out.maxOn = g.GIANT.on;
      g.startChallenge(g.campaignDef(0)); await new Promise(r => setTimeout(r, 300)); out.ranked = g.megaMode();
      g.goHome(); g.enterFreePlay(); g.SAVE.megaMode = 'auto'; return out; });
    expect(r.smooth).toEqual(['smooth', 800]);
    expect(r.smoothOn).toEqual([true, 800]);
    expect(r.maxOn).toBe(false);
    expect(r.ranked).toBe('auto');
  });

  test('overlay, X-ray and the Mega Lab shelf', async ({ page }) => {
    await page.evaluate(() => { const g = window.__game; g.SAVE.megaHud = true; g.megaBuild('city'); g.setXray(true); });
    await expect(page.locator('#megaHud')).toContainText('live');
    const blue = await page.evaluate(async () => { await new Promise(r => setTimeout(r, 500)); const g = window.__game, o = g.objs.find(q => q.type === 'block' && !q.gone && q.batch && q.dormant);
      const c = o.batch.mesh.instanceColor; return [c.getX(o.bi), c.getZ(o.bi)]; });
    expect(blue[1]).toBeGreaterThan(blue[0]);   // frozen blocks tint blue
    await page.evaluate(() => { const g = window.__game; g.setXray(false); g.SAVE.megaHud = false; g.openLibrary('mega'); });
    const cards = page.locator('#mgrid .card', { hasText: 'Mega Lab' }).or(page.locator('#mgrid .card').filter({ hasText: 'blocks' }));
    await expect(page.locator('#mgrid .sect', { hasText: 'Mega Lab' })).toBeVisible();
    await expect(page.locator('#mgrid .card', { hasText: 'Monolith' })).toContainText('50,653 blocks');
    void cards;
  });

  test('Ludicrous dials on Mega City: nothing broken, sunk or past the speed cap; the collapse replays', async ({ page, }) => {
    test.setTimeout(400_000);
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    const r = await page.evaluate(async () => { const g = window.__game, S = g.dxSave(); S.global = { ...g.DX_PRESETS.find(p => p[0] === 'ludicrous')[3] }; S.preset = 'ludicrous'; g.dxChanged();
      const run = await g.megaRun('city', 'nuke', { noRender: true, secs: 8 });
      const bl = g.objs.filter(o => !o.gone && o.body && o.type === 'block');
      const out = { peak: run.live.peak, bad: bl.filter(o => !Number.isFinite(o.body.position.x + o.body.position.y + o.body.position.z)).length,
        sunk: bl.filter(o => !o.fly && o.body.getAABB().lowerBound.y < -.25 && o.body.position.y > -5).length,
        fast: bl.filter(o => o.body.velocity.length() > 221).length };
      g.startReplay(); await new Promise(r => setTimeout(r, 1500)); out.replaying = !!g.replay; g.stopReplay(); out.after = !!g.replay;
      S.global = { ...g.DX_PRESETS.find(p => p[0] === 'arcade')[3] }; S.preset = 'arcade'; g.dxChanged();
      return out; });
    expect(r.bad + r.fast).toBe(0);
    expect(r.sunk).toBeLessThan(10);
    expect(r.replaying).toBe(true); expect(r.after).toBe(false);
    expect(errors).toEqual([]);
  });
});

// the v0.19.0 crash: a second nuke on a mega build threw inside the frame loop and froze the game
test.describe('Mega builds: nukes never stop the game', () => {
  for (const scene of ['city', 'wall'])
    test(`two nukes on ${scene} with background physics: no errors, the game keeps running`, async ({ page }) => {
      test.setTimeout(300_000);
      const errors = await open(page, { query: '?worker=1' });
      const r = await page.evaluate(async s => { const g = window.__game; g.SAVE.sandbox = true; g.enterFreePlay(); g.PROF.noRender = true;
        g.megaBuild(s); await new Promise(r => setTimeout(r, 800));
        g.throwAt('nuke', 0, 4, 0, .8); const t0 = g.simTime; while (g.simTime - t0 < 3) await new Promise(r => setTimeout(r, 100));
        g.throwAt('nuke', 3, 4, -3, .8); const t1 = g.simTime; while (g.simTime - t1 < 4) await new Promise(r => setTimeout(r, 100));
        const t2 = g.simTime; await new Promise(r => setTimeout(r, 1500)); g.PROF.noRender = false;
        return { mode: g.P.mode, advancing: g.simTime > t2 }; }, scene);
      expect(r.mode).toBe('worker'); expect(r.advancing).toBe(true);
      expect(errors).toEqual([]);
    });

  // v0.19.3 hung here: big sections jammed inside the cube freed blocks spinning at 20,000 rad/s, and the search for
  // dormant blocks near each one covered a kilometre of empty cells (100 s for one frame)
  test('a nuke-sized blast on Monolith keeps the game moving: no runaway spin, no runaway wake-up search', async ({ page }) => {
    test.setTimeout(400_000);
    const errors = await open(page);
    const r = await page.evaluate(async () => { const g = window.__game, wait = ms => new Promise(r => setTimeout(r, ms)); g.SAVE.sandbox = true; g.enterFreePlay(); g.PROF.noRender = true;
      g.megaBuild('monolith'); await wait(1000);
      g.PROF.on = true; g.PROF.sec = {}; g.PROF.frames = 0; let spin = 0, stop = false;
      const f = () => { for (const pb of g.P.bodies()) if (!pb.isSleeping()) spin = Math.max(spin, pb.angularVelocity.length()); if (!stop) requestAnimationFrame(f); };
      const t0 = g.simTime, w0 = performance.now(); g.boom(0, 30, 19.5, 6); f();
      while (g.simTime - t0 < 1.5 && performance.now() - w0 < 150000) await wait(100); stop = true; g.PROF.on = false; g.PROF.noRender = false;
      return { sim: g.simTime - t0, wall: (performance.now() - w0) / 1000, spin, prePerFrame: (g.PROF.sec.pre || 0) / Math.max(1, g.PROF.frames), sections: g.GIANT.stats.sections || 0 }; });
    expect(r.sections).toBeGreaterThan(0);          // big cut-off pieces did fall as real sections
    expect(r.sim).toBeGreaterThanOrEqual(1.5);      // and the game got through 1.5 s of it (before: 0.2 s in three minutes)
    expect(r.spin).toBeLessThan(65);                // the engine's spin cap (60 rad/s) holds
    expect(r.prePerFrame).toBeLessThan(250);        // ms a frame before the physics step (before: 46,000)
    expect(errors).toEqual([]);
  });

  test('the replay recorder never stores hidden (buried) blocks', async ({ page }) => {
    test.setTimeout(240_000);
    await open(page);
    const r = await page.evaluate(async () => { const g = window.__game; g.SAVE.sandbox = true; g.enterFreePlay(); g.PROF.noRender = true;
      g.megaBuild('monolith'); await new Promise(r => setTimeout(r, 800)); const hidden = g.GIANT.stats.hidden;
      g.throwAt('cannon', 0, 20, 18, 1); const t0 = g.simTime; while (g.simTime - t0 < 2) await new Promise(r => setTimeout(r, 100));
      g.PROF.noRender = false; let buried = 0; for (const f of g.rec.frames) for (const o of f.list) if (o.ghid) buried++; return { hidden, buried, frames: g.rec.frames.length }; });
    expect(r.hidden).toBeGreaterThan(40000);
    expect(r.frames).toBeGreaterThan(5);
    expect(r.buried).toBe(0);   // before the fix every snapshot held all 44,000+ of them
  });
});

// v0.19.2: the second review. Each of these was a way to freeze, stall or strand a mega build.
test.describe('Mega builds: second review', () => {
  const start = async (page, query = '') => { const errors = await open(page, { query }); await page.evaluate(() => { const g = window.__game; g.SAVE.sandbox = true; g.SAVE.megaMode = 'balanced'; g.enterFreePlay(); g.PROF.noRender = true; }); return errors; };
  const simFor = (page, secs) => page.evaluate(async secs => { const g = window.__game, t0 = g.simTime, w0 = performance.now(); let peak = 0, world = 0;
    while (g.simTime - t0 < secs && performance.now() - w0 < 60000) { await new Promise(r => setTimeout(r, 100)); peak = Math.max(peak, g.P.activeCount, g.P.stat.colliders || 0); world = Math.max(world, g.P.stat.worldBodies || 0); }
    return { peak, world, sim: g.simTime - t0 }; }, secs);

  test('an earthquake shakes the top loose within the budget instead of waking all 10,000 blocks', async ({ page }) => {
    test.setTimeout(240_000);
    const errors = await start(page);
    await page.evaluate(async () => { const g = window.__game; g.megaBuild('city'); await new Promise(r => setTimeout(r, 600)); g.startQuake(); });
    const r = await simFor(page, 6.5), look = await page.evaluate(() => window.__game.megaLook());
    expect(r.sim).toBeGreaterThan(6);                 // the game kept running
    expect(r.peak).toBeLessThan(1500 * 1.6);          // around the 1,500 budget, not 10,080
    expect(look.movedPct + look.gone).toBeGreaterThan(1);   // and it did shake things down
    expect(look.standingPct).toBeGreaterThan(50);
    expect(errors).toEqual([]);
  });

  test('a battering ram knocks blocks out of a mega wall (a hit hands its momentum to the block it frees)', async ({ page }) => {
    test.setTimeout(240_000);
    await start(page);
    await page.evaluate(async () => { const g = window.__game; g.megaBuild('wall'); await new Promise(r => setTimeout(r, 600)); g.throwAt('ram', 0, 3, -40, 1); });
    const r = await simFor(page, 4), look = await page.evaluate(() => window.__game.megaLook());
    expect(look.movedPct * 21840 / 100).toBeGreaterThan(8);   // was 0: the ram bounced off as if the wall were one solid rock
    expect(look.standingPct).toBeGreaterThan(97);             // local damage only
    expect(r.peak).toBeLessThan(1500);
  });

  test('a black hole beside Monolith leaves the buried blocks out of the physics world', async ({ page }) => {
    test.setTimeout(300_000);
    const errors = await start(page);
    await page.evaluate(async () => { const g = window.__game; g.megaBuild('monolith'); await new Promise(r => setTimeout(r, 1500)); g.throwAt('hole', 0, 20, 18, .8); });
    const r = await simFor(page, 5);
    expect(r.sim).toBeGreaterThan(4.5);
    expect(r.world).toBeLessThan(12000);              // was 27,000+ (every block in reach, buried or not)
    expect(errors).toEqual([]);
  });

  test('switching to Build while debris is in the air strands nothing; Rebuild starts from a clean physics world', async ({ page }) => {
    test.setTimeout(300_000);
    const errors = await start(page);
    const r = await page.evaluate(async () => { const g = window.__game, wait = ms => new Promise(r => setTimeout(r, ms)), out = {};
      g.SAVE.megaMode = 'smooth'; g.megaBuild('city'); await wait(600); g.boom(0, 4, 0, 4); await wait(500);
      out.flying = g.GIANT.fly.length; g.setMode('build'); out.onInBuild = g.GIANT.on;
      const t0 = g.simTime, w0 = performance.now(); while ((g.simTime - t0 < 3 || g.GIANT.fly.length) && g.simTime - t0 < 9 && performance.now() - w0 < 90000) await wait(100);   // (a block thrown straight up at the 60 m/s cap is in the air for 6 s)
      out.stranded = g.objs.filter(o => !o.gone && o.fly && !g.GIANT.fly.includes(o)).length; out.stillFlying = g.GIANT.fly.length;
      const standing = g.objs.find(o => !o.gone && o.type === 'block' && o.dormant && o.gdep && o.gdep.length && !o.gaway);   // erase a supporting block: what it held stays put in Build
      const above = standing.gdep[0], y0 = above.body.position.y; g.removeObj(standing); await wait(800); out.dropInBuild = y0 - above.body.position.y;
      g.setMode('throw'); await wait(600); g.rebuild2(); await wait(1200);
      out.afterRebuild = [g.objs.filter(o => !o.gone).length, g.P.stat.worldBodies, g.P.activeCount, g.rec.frames.length, g.GIANT.on];
      const t1 = g.simTime; await wait(700); out.running = g.simTime > t1; g.SAVE.megaMode = 'auto'; return out; });
    expect(r.flying).toBeGreaterThan(200);
    expect(r.onInBuild).toBe(true);
    expect(r.stranded).toBe(0); expect(r.stillFlying).toBe(0);
    expect(Math.abs(r.dropInBuild)).toBeLessThan(.05);
    expect(r.afterRebuild.slice(0, 3)).toEqual([10080, 0, 0]);
    expect(r.afterRebuild[3]).toBeLessThan(40);       // the replay buffer no longer holds the old 10,080 blocks
    expect(r.afterRebuild[4]).toBe(true);
    expect(r.running).toBe(true);
    expect(errors).toEqual([]);
  });

  test('the toppled counter counts a fallen tower, and the Auto budget is one fixed number for the device', async ({ page }) => {
    test.setTimeout(300_000);
    await start(page);
    const r = await page.evaluate(async () => { const g = window.__game, wait = ms => new Promise(r => setTimeout(r, ms));
      g.SAVE.megaMode = 'smooth'; g.megaBuild('city'); await wait(600);
      g.objs.filter(o => o.type === 'block' && !o.gone && Math.abs(o.body.position.x) < 4.5 && Math.abs(o.body.position.z) < 4.5 && o.body.position.y < 2).forEach(o => g.removeObj(o));
      const t0 = g.simTime, w0 = performance.now(); while (g.simTime - t0 < 8 && performance.now() - w0 < 90000) await wait(100); g.updateHud();
      const scored = g.objs.filter(o => o.scored).length;
      g.SAVE.megaMode = 'auto'; g.megaBuild('city'); await wait(600); const b0 = g.GIANT.bodyBudget; let lo = b0, hi = b0; g.boom(0, 4, 0, 4);
      const t1 = g.simTime, w1 = performance.now(); while (g.simTime - t1 < 5 && performance.now() - w1 < 60000) { await wait(100); lo = Math.min(lo, g.GIANT.bodyBudget); hi = Math.max(hi, g.GIANT.bodyBudget); }
      return { scored, b0, lo, hi }; });
    expect(r.scored).toBeGreaterThan(900);            // the whole centre tower (1,064 blocks above the cut) counts as toppled
    expect([800, 1200, 1600, 2200]).toContain(r.b0);  // by cores and memory
    expect(r.lo).toBe(r.b0); expect(r.hi).toBe(r.b0); // and it does not drift while you play
  });
});
