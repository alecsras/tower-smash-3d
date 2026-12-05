// Shared by bomblab.spec.mjs (Chrome) and iphone-bomblab.spec.mjs (Safari engine).
import { expect } from '@playwright/test';
import { open } from './helpers.mjs';

async function press(page, x, y) { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 2, y + 4, { steps: 4 }); await page.waitForTimeout(200); await page.mouse.up(); }

export async function playerRun(page) {
  const errors = await open(page, { shell: true });
  await page.evaluate(() => { const g = window.__game; g.SAVE.onboarded = true; g.SAVE.trained = true; localStorage.removeItem('ts_lab'); g.goHome(); });
  await page.locator('.tile', { hasText: 'Bomb Lab' }).click();
  await expect(page.locator('#labWB')).toHaveClass(/open/);
  // each chip opens its choices in place: one tap to open, one to choose
  await page.locator('.wbstage[data-i="0"] .wbchip[data-k="shape"]').click(); await page.locator('.wbpick .wbpart', { hasText: 'Shaped cone' }).click();
  await page.locator('.wbstage[data-i="0"] .wbchip[data-k="filler"]').click(); await page.locator('.wbpick .wbpart', { hasText: 'Incendiary' }).click();
  await page.locator('#labWB .gdname').fill('Test Rocket');
  await page.locator('#wbGo').click();
  await expect(page.locator('#labWB')).not.toHaveClass(/open/);
  await page.waitForFunction(() => window.__game.lab && window.__game.lab.snap && window.__game.lab.snap.size > 50);
  const coins0 = await page.evaluate(() => window.__game.SAVE.coins);
  const vp = page.viewportSize();
  await press(page, vp.width / 2, vp.height * .5);
  await expect(page.locator('#labDet')).toBeEnabled();
  await page.locator('#labDet').click();
  await expect(page.locator('#labRep')).toHaveClass(/open/, { timeout: 45_000 });
  const r = await page.evaluate(() => { const g = window.__game; return { m: g.lab.last, coins: g.SAVE.coins, best: g.LABS.best.bunker, name: g.lab.d.name }; });
  expect(r.name).toBe('Test Rocket');
  expect(r.m.damage).toBeGreaterThan(5);
  expect(r.m.goneN + r.m.movedN + r.m.intact).toBe(r.m.total);
  expect(r.coins).toBe(coins0);                                  // free bombs earn nothing
  expect(r.best.damage).toBe(r.m.damage);
  await expect(page.locator('#labRep .lrgrade')).toHaveText(/^[SABCD]$/);
  await page.locator('#labRep button', { hasText: 'Heatmap' }).click();
  expect(await page.evaluate(() => window.__game.lab.showHeat)).toBe(true);
  await page.locator('#labRep button', { hasText: 'Test again' }).click();
  await page.waitForFunction(() => window.__game.lab.phase === 'aim' && !document.querySelector('#labRep').classList.contains('open'));
  // design and record persist across a reload
  await page.reload(); await page.waitForFunction(() => window.__game && !document.getElementById('boot'));
  expect(await page.evaluate(() => [window.__game.LABS.cur.name, window.__game.LABS.cur.stages[0].shape, !!window.__game.LABS.best.bunker])).toEqual(['Test Rocket', 'cone', true]);
  expect(errors).toEqual([]);
}
