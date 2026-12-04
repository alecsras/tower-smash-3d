import { test, expect } from '@playwright/test';
import { tapThrough } from './tray-weapons.mjs';
// every weapon at the bottom and the top of every dial it has — global and its own — on both physics paths
const setAll = end => { const g = window.__game, S = g.dxSave(), hi = end === 'max';
  const R = { power: [.25, 5], radius: [.5, 3], speed: [.5, 4], mass: [.5, 10], shatter: [.25, 4], lift: [0, 2], chain: [.5, 3], count: [.5, 3], dur: [.5, 3], reach: [.5, 2], fuse: [.5, 8] };
  for (const k of Object.keys(S.global)) if (R[k]) S.global[k] = R[k][hi ? 1 : 0];
  S.global.slowmo = hi ? 'auto' : 'off'; S.preset = 'custom';
  for (const k of Object.keys(g.PROJ)) { const w = S.weapons[k] = {}; for (const d of Object.keys(R)) w[d] = R[d][hi ? 1 : 0]; }
  g.dxChanged(); };
const HALVES = [['classic', 'power', 'kinetic', 'explosive'], ['elemental', 'exotic', 'silly']];
for (const [name, query] of [['main', '?worker=0'], ['worker', '?worker=1']])
  for (const end of ['min', 'max'])
    HALVES.forEach((cats, h) => test(`every weapon fires cleanly with every dial at ${end} (${name} physics, part ${h + 1})`, async ({ page }) => {
      test.setTimeout(1_200_000);
      const seen = await tapThrough(page, cats, { settle: 1200, query, dials: [setAll, end] });
      expect(seen.length).toBeGreaterThanOrEqual(h ? 40 : 45);
    }));
