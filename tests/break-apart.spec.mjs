import { test, expect } from '@playwright/test';
import { open } from './helpers.mjs';

// break one block on an empty pad and measure the pieces
const BREAK = (page, d, mat = 'stone') => page.evaluate(([d, mat]) => {
  const g = window.__game; g.clearAll();
  const o = g.createPiece({ mat, shape: 'box', d }, 0, 5, 0, null, false); g.fracture(o);
  const c = g.objs.filter(q => q.chunk && !q.gone);
  return { gone: !!o.gone, size: c.map(q => q.spec.d.map(v => +v.toFixed(3))), jagged: c.some(q => q.spec.chunk != null),
    at: c.map(q => { const p = q.body.position; return [p.x, p.y - 5, p.z].map(v => +v.toFixed(3)); }),
    again: c.map(q => { g.fracture(q); return !!q.gone; }) };
}, [d, mat]);
const breaks = (page, on) => page.evaluate(on => { const g = window.__game; g.SAVE.breakApart = on; g.persist(); }, on);

test.describe('Blocks break apart', () => {
  test.beforeEach(async ({ page }) => { await open(page); await page.evaluate(() => { const g = window.__game; g.SAVE.sandbox = true; g.enterFreePlay(); g.setMode('throw'); }); });

  test('a block splits into four equal plain blocks that fill the space it left', async ({ page }) => {
    const cube = await BREAK(page, [1, 1, 1]);
    expect(cube.size).toEqual(Array(4).fill([.485, .485, .97])); expect(cube.jagged).toBe(false);
    expect(cube.at.map(String).sort()).toEqual([[-.25, -.25, 0], [-.25, .25, 0], [.25, -.25, 0], [.25, .25, 0]].map(String).sort());
    expect(cube.again).toEqual([false, false, false, false]);   // one break, not a pile of crumbs
    const beam = await BREAK(page, [4, .4, .4], 'wood');
    expect(beam.at.map(p => p[0]).sort((a, b) => a - b)).toEqual([-1.5, -.5, .5, 1.5]);
    const slab = await BREAK(page, [3, .3, 3], 'concrete');
    expect(slab.size).toEqual(Array(4).fill([1.455, .291, 1.455])); expect(slab.again).toEqual([true, true, true, true]);
  });

  test('switched off, a blast knocks blocks around but every one stays whole; TNT still goes off', async ({ page }) => {
    const run = () => page.evaluate(async () => { const g = window.__game; g.clearAll();
      for (const [i, m] of ['wood', 'stone', 'glass', 'brick'].entries()) for (let y = 0; y < 3; y++) g.createPiece(g.CUBE(m), i - 1.5, y + .5, 0, null, true);
      const tnt = g.createPiece(g.CUBE('tnt'), 0, .5, 2, null, true), at = g.objs.filter(o => o.type === 'block' && !o.tnt).map(o => [o, o.body.position.clone()]);
      g.boom(0, 1, 1.2, 2); await new Promise(r => setTimeout(r, 2000));
      return { whole: at.filter(([o]) => !o.gone).length, moved: at.filter(([o, p]) => !o.gone && o.body.position.distanceTo(p) > 1).length, pieces: g.objs.filter(o => !o.gone && (o.chunk || o.type === 'shard')).length, tnt: !!tnt.gone }; });
    const on = await run(); expect(on.pieces).toBeGreaterThan(0); expect(on.whole).toBeLessThan(12);
    await breaks(page, false);
    const off = await run(); expect(off.whole).toBe(12); expect(off.pieces).toBe(0); expect(off.moved).toBeGreaterThan(4); expect(off.tnt).toBe(true);
    // the hammer shoves instead of breaking
    const ham = await page.evaluate(() => { const g = window.__game; g.clearAll(); const o = g.createPiece(g.CUBE('wood'), 0, .5, 0, null, false); for (let i = 0; i < 4; i++) g.footHammer(o, g.Vec3(1, 0, 0), g.Vec3(0, .5, 0)); return !!o.gone; });
    expect(ham).toBe(false);
  });

  test('the switch is in Settings and the dials, is saved, and levels ignore it', async ({ page }) => {
    await page.evaluate(() => window.__game.openSettings());
    await expect(page.locator('#breakChk')).toBeChecked();
    await page.locator('label:has(#breakChk)').click();
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('ts_save')).breakApart)).toBe(false);
    await page.evaluate(() => { document.getElementById('settings').classList.remove('open'); window.__game.openDx(); });
    await expect(page.locator('#dxBreakChk')).not.toBeChecked();
    const n = await page.evaluate(() => { const g = window.__game; document.getElementById('dxSheet').classList.remove('open'); g.startLevel(0); const o = g.createPiece(g.CUBE('stone'), 30, 5, 0, null, false); g.fracture(o); return !!o.gone; });
    expect(n).toBe(true);
  });
});
