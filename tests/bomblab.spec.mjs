import { test, expect } from '@playwright/test';
import { open } from './helpers.mjs';
import { playerRun } from './bomblab.mjs';

test('Bomb Lab: a player designs a bomb, places it, detonates and reads the report', async ({ page }) => { test.setTimeout(180_000); await playerRun(page); });

test('Bomb Lab: every test chamber stands still until it is hit', async ({ page }) => {
  const errors = await open(page);
  const r = await page.evaluate(async () => { const g = window.__game, out = [];
    for (let i = 0; i < g.LAB_CHAMBERS.length; i++) { g.startLab(i); await new Promise(r => setTimeout(r, 200));
      const bl = g.objs.filter(o => o.type === 'block' && !o.gone), p0 = bl.map(o => [o.body.position.x, o.body.position.y, o.body.position.z]); g.ff(6);
      out.push([g.LAB_CHAMBERS[i].id, bl.length, Math.max(...bl.map((o, k) => Math.hypot(o.body.position.x - p0[k][0], o.body.position.y - p0[k][1], o.body.position.z - p0[k][2])))]); }
    g.endLab(); return out; });
  for (const [id, n, drift] of r) { expect(n, id).toBeGreaterThan(30); expect(drift, id).toBeLessThan(.02); }
  expect(errors).toEqual([]);
});

// every option of every part, plus all three ways to deliver it, detonated in a chamber
const COMBOS = [
  ['steel', 'standard', 'sphere', 'none', 'placed', 1, 'bunker'], ['ceramic', 'incendiary', 'cone', 'cluster', 'placed', 3, 'house'],
  ['glass', 'plasma', 'ring', 'nails', 'placed', 5, 'greenhouse'], ['steel', 'cryo', 'sphere', 'bouncers', 'placed', 2, 'vault'],
  ['ceramic', 'gravity', 'cone', 'second', 'placed', 4, 'bridge'], ['glass', 'standard', 'ring', 'cluster', 'dropped', 3, 'dummies'],
  ['steel', 'plasma', 'cone', 'nails', 'thrown', 2, 'bunker'], ['ceramic', 'cryo', 'ring', 'second', 'dropped', 5, 'house'], ['glass', 'gravity', 'sphere', 'bouncers', 'thrown', 1, 'greenhouse']
];
for (const [casing, filler, shape, payload, delivery, kg, ch] of COMBOS)
  test(`Bomb Lab: ${kg} kg ${casing} ${filler} ${shape} + ${payload}, ${delivery}, in the ${ch}`, async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await open(page);
    const m = await page.evaluate(async ([d, ch]) => { const g = window.__game;
      Object.assign(g.LABS.cur, d); g.startLab(g.LAB_CHAMBERS.findIndex(c => c.id === ch)); await new Promise(r => setTimeout(r, 400));
      const lab = g.lab, T = g.Vec3(0, 1, 0), cam = g.camera.position;
      // aim at the chamber: placed sits on the near wall, dropped falls in the middle, thrown flies from the player
      if (d.delivery === 'placed') { g.labTap(null, g.Vec3(0, 1.2, 3.6)); g.labDetonateNow(); }
      else if (d.delivery === 'dropped') g.labTap(null, T);
      else g.labTap(T.clone().sub(cam).normalize().multiplyScalar(30).add(g.Vec3(0, 4, 0)), T);
      const t0 = performance.now(); while (lab.phase !== 'report' && performance.now() - t0 < 60000) await new Promise(r => setTimeout(r, 200));
      return lab.phase === 'report' ? lab.last : { phase: lab.phase }; }, [{ casing, filler, shape, payload, delivery, kg }, ch]);
    expect(m.phase, 'reached the report').toBeUndefined();
    expect(m.goneN + m.movedN, 'something was hit').toBeGreaterThan(0);
    expect(errors).toEqual([]);
  });
