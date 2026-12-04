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
    const r = await page.evaluate(async () => { const g = window.__game; g.megaBuild('city'); await new Promise(r => setTimeout(r, 600));
      // remove the bottom two floors of the centre tower
      const base = g.objs.filter(o => o.type === 'block' && !o.gone && Math.abs(o.body.position.x) < 4.5 && Math.abs(o.body.position.z) < 4.5 && o.body.position.y < 2);
      base.forEach(o => g.removeObj(o));
      let peak = 0; const t0 = g.simTime;
      while (g.simTime - t0 < 4) { await new Promise(r => setTimeout(r, 100)); peak = Math.max(peak, g.P.activeCount); }
      const tower = g.objs.filter(o => o.type === 'block' && !o.gone && o.home && Math.abs(o.home.p.x) < 4.5 && Math.abs(o.home.p.z) < 4.5);
      const fell = tower.filter(o => o.home.p.y - o.body.position.y > 1).length;
      const bad = g.objs.filter(o => !o.gone && !Number.isFinite(o.body.position.y)).length;
      return { removed: base.length, tower: tower.length, fell, peak, sections: g.GIANT.stats.sections || 0, bad, others: g.objs.filter(o => o.type === 'block' && !o.gone && o.home && (Math.abs(o.home.p.x) > 6 || Math.abs(o.home.p.z) > 6) && o.body.position.distanceTo(o.home.p) > .3).length }; });
    expect(r.removed).toBe(56);
    expect(r.sections).toBeGreaterThan(0);
    expect(r.fell / r.tower).toBeGreaterThan(.9);   // the whole tower above came down
    expect(r.peak).toBeLessThan(r.tower / 2);       // ...as sections, not one body per block
    expect(r.bad).toBe(0);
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
