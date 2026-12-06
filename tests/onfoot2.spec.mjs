// Character mode, parts 3 and 4: the character creator, and how the mode feels.
import { test, expect } from '@playwright/test';
import { open } from './helpers.mjs';
import { run, freePlay, cube } from './lab-helpers.mjs';

test.describe('On foot: the character creator', () => {
  test('every part and colour changes the character on the stand at once; six characters save; the active one is the one in play', async ({ page }) => {
    test.setTimeout(180_000);
    const errors = await open(page, { shell: true });
    await page.evaluate(() => { const g = window.__game; g.SAVE.onboarded = true; g.SAVE.trained = true; g.SAVE.seenNews = 'v9.9.9'; g.SAVE.tips = { ...(g.SAVE.tips || {}), foot: 1 }; delete g.SAVE.foot; g.goHome(); });
    await page.locator('.tile', { hasText: 'On foot' }).click(); await page.waitForFunction(() => !!window.__game.foot);
    expect(await page.evaluate(() => window.__game.foot.rig.def.name)).toBe('Rook');            // a ready-made character, before the creator is ever opened
    await page.locator('#footWho').click();
    const mk = page.locator('#footMaker'); await expect(mk).toBeVisible();
    const cur = () => page.evaluate(() => { const g = window.__game, s = g.SAVE.foot; return { ...s.chars[s.cur], n: s.chars.length, cur: s.cur, stand: g.footMk.rig.def, meshes: (() => { let n = 0; g.footMk.rig.g.traverse(m => { if (m.isMesh) n++; }); return n; })() }; });
    // every option of every part: one tap, and the figure on the stand is rebuilt with it
    const parts = await page.evaluate(() => Object.fromEntries(Object.entries(window.__game.FOOT_PARTS).map(([k, p]) => [k, p.opts.map(o => o[0])])));
    expect(Object.keys(parts)).toEqual(['build', 'head', 'face', 'hair', 'pack']); expect(parts.face).toHaveLength(8); expect(parts.hair).toHaveLength(10); expect(parts.pack).toHaveLength(5);
    for (const [k, opts] of Object.entries(parts)) { await mk.locator(`#fmTabs .chip[data-tab="${k}"]`).click();
      await expect(mk.locator('.fmopt')).toHaveCount(opts.length);
      for (const v of opts) { await mk.locator(`.fmopt[data-v="${v}"]`).click(); const c = await cur(); expect(c[k]).toBe(v); expect(c.stand[k]).toBe(v); await expect(mk.locator(`.fmopt[data-v="${v}"]`)).toHaveClass(/on/); } }
    const bare = await page.evaluate(() => { const g = window.__game, c = g.SAVE.foot.chars[0]; c.hair = 'none'; c.pack = 'none'; g.footMakerDraw(); let a = 0; g.footMk.rig.g.traverse(m => { if (m.isMesh) a++; }); c.hair = 'crown'; c.pack = 'tank'; g.footMakerDraw(); let b = 0; g.footMk.rig.g.traverse(m => { if (m.isMesh) b++; }); return [a, b]; });
    expect(bare[1]).toBeGreaterThan(bare[0] + 6);                                                // a crown and a jet tank are really there
    // colours: four tones, twelve swatches each
    await mk.locator('#fmTabs .chip[data-tab="colours"]').click(); await expect(mk.locator('.fmtonechip')).toHaveCount(4);
    for (const k of ['skin', 'top', 'legs', 'accent']) { await mk.locator(`.fmtonechip[data-k="${k}"]`).click(); await expect(mk.locator('.fmsw')).toHaveCount(12);
      const sw = mk.locator(`.fmsw[data-k="${k}"]`).nth(8); const col = +(await sw.getAttribute('data-c')); await sw.click(); const c = await cur(); expect(c[k]).toBe(col); expect(c.stand[k]).toBe(col); await expect(mk.locator(`.fmsw[data-k="${k}"]`).nth(8)).toHaveClass(/on/); }
    { const done = await mk.locator('#fmDone').boundingBox(); expect(done.y + done.height).toBeLessThanOrEqual(page.viewportSize().height); }   // Done stays on screen on every tab
    for (const sel of ['.fmsw', '.fmtonechip', '.fmopt', '#fmTabs .chip', '#fmDice', '#fmDone', '#fmName']) { if (sel === '.fmopt') await mk.locator('#fmTabs .chip[data-tab="hair"]').click(); else if (sel === '.fmsw') await mk.locator('#fmTabs .chip[data-tab="colours"]').click(); const b = await mk.locator(sel).first().boundingBox(); expect(Math.min(b.width, b.height), sel).toBeGreaterThanOrEqual(40); }
    expect((await mk.boundingBox()).width).toBeLessThanOrEqual(390);
    // a name, then more characters up to six
    await mk.locator('#fmName').fill('Sledge McBlockface the Third'); expect((await cur()).name).toBe('Sledge McBlockfa');   // cut at 16
    await mk.locator('#fmName').fill('Sledge'); await expect(mk.locator('#fmDone')).toHaveText('Play as Sledge');
    for (let i = 0; i < 5; i++) await mk.locator('#fmAdd').click();
    await expect(mk.locator('.fmchar:not(.add)')).toHaveCount(6); await expect(mk.locator('#fmAdd')).toHaveCount(0);
    const six = await cur(); expect(six.n).toBe(6); expect(six.cur).toBe(5);
    await mk.locator('#fmDice').click(); await mk.locator('#fmName').fill('Dicey');
    await mk.locator('#fmDel').click(); expect((await cur()).n).toBe(5);                           // delete the one just rolled
    await mk.locator('.fmchar[data-i="0"]').click(); expect((await cur()).name).toBe('Sledge');
    await mk.locator('#fmDone').click(); await expect(mk).toHaveCount(0);
    expect(await page.evaluate(() => { const r = window.__game.foot.rig; return [r.def.name, r.def.hair, r.def.pack, r.g.parent != null]; })).toEqual(['Sledge', 'crown', 'tank', true]);   // in play at once
    // after a reload they are all still there, and Sledge is still the one
    await page.evaluate(() => window.__game.persist()); await page.reload(); await page.waitForFunction(() => window.__game && window.__game.SAVE);
    const back = await page.evaluate(() => { const g = window.__game; g.footChars(); const s = g.SAVE.foot; return { n: s.chars.length, cur: s.cur, name: s.chars[s.cur].name, hair: s.chars[s.cur].hair, top: s.chars[s.cur].top }; });
    expect(back).toMatchObject({ n: 5, cur: 0, name: 'Sledge', hair: 'crown' });
    expect(errors).toEqual([]);
  });

  test('stored characters are repaired: unknown parts fall back, more than six are cut, an empty list gets the ready-made one', async ({ page }) => {
    await freePlay(page);
    const r = await run(page, `
      g.SAVE.foot = { chars: [{ name: 'X'.repeat(40), build: 'giant', head: 'cube', face: 'robot', hair: 'mullet', pack: 'cape', skin: 'red', top: 0x112233 }, ...Array.from({ length: 9 }, (_, i) => ({ name: 'N' + i }))], cur: 99 };
      const a = g.footChars().map(c => ({ ...c })), cur = g.SAVE.foot.cur; g.SAVE.foot = { chars: [] }; const b = g.footChars().map(c => ({ ...c })); const rnd = g.footNormChar(g.footRandomChar());
      delete g.SAVE.foot; return { a, cur, b, rnd };`);
    expect(r.a).toHaveLength(6); expect(r.cur).toBe(5);
    expect(r.a[0]).toMatchObject({ name: 'X'.repeat(16), build: 'regular', face: 'robot', hair: 'hardhat', pack: 'cape', skin: 0xe0a877, top: 0x112233 });
    expect(r.b).toHaveLength(1); expect(r.b[0].name).toBe('Rook'); expect(r.rnd.name.length).toBeGreaterThan(1);
  });
});

// ---------------------------------------------------------------------------------------------------------------
// part 4: feel
const foot = `const fresh2 = () => { if (g.foot) g.footEnd(); fresh(); };
  const walkIn = async () => { g.setMode('throw'); await wait(250); if (!g.footStart()) throw new Error('could not walk in'); await sim(.3); };
  const at = () => ({ x: +g.foot.pos.x.toFixed(2), y: +g.foot.pos.y.toFixed(2), z: +g.foot.pos.z.toFixed(2) });
  const putMe = (x, y, z) => { g.P.chrStart(x, y + g.FOOT.HH + g.FOOT.R + .05, z, g.FOOT.R, g.FOOT.HH); };
`;
test.describe('On foot: feel', () => {
  test('a blast 3 m away knocks the character back at least 1 m and control is back within a second; designed bombs do too', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await freePlay(page);
    const r = await run(page, cube + foot + `
      const trial = async bang => { fresh2(); await walkIn(); putMe(0, 0, 3); await sim(.5); const a = at(); bang(); let peak = 0; const t0 = g.simTime; while (g.simTime - t0 < 1) { peak = Math.max(peak, g.foot.pos.y); await wait(10); }
        const b = at(); await sim(.3); const c = at(); return { back: +(b.z - a.z).toFixed(2), peak: +peak.toFixed(2), drift: +Math.hypot(c.x - b.x, c.z - b.z).toFixed(2), grounded: g.P.chr.grounded }; };
      const stock = await trial(() => g.boom(0, .5, 0, 1));
      const d = g.labNorm({ delivery: 'placed', casing: 'plastic', stages: [{ kg: 2 }] });
      const mine = await trial(() => { const b = g.bombLaunch(d, { o0: g.Vec3(0, 2, 5), vel: g.Vec3(0, 0, 0), target: g.Vec3(0, .4, 0), dir: g.Vec3(0, 0, -1), flat: g.Vec3(0, 0, -1), pw: 1 }, {}); g.bombDetonateNext(); });
      const far = await (async () => { fresh2(); await walkIn(); putMe(0, 0, 14); await sim(.5); const a = at(); g.boom(0, .5, 0, 1); await sim(1); return +(at().z - a.z).toFixed(2); })();
      return { stock, mine, far };`);
    for (const t of [r.stock, r.mine]) { expect(t.back).toBeGreaterThanOrEqual(1); expect(t.back).toBeLessThan(9); expect(t.peak).toBeGreaterThan(.2); expect(t.drift).toBeLessThan(.25); expect(t.grounded).toBe(true); }
    expect(Math.abs(r.far)).toBeLessThan(.05);                                                  // out of reach: untouched
    expect(errors).toEqual([]);
  });

  test('first and third person aim at the same place; the selected weapon is carried; walking costs under 1 ms a frame', async ({ page }) => {
    test.setTimeout(180_000);
    const errors = await freePlay(page);
    const r = await run(page, cube + foot + `
      fresh2(); g.loadPreset(g.PRESETS.find(p => p.id === 'castle')); await walkIn(); g.foot.pitch = .1; await sim(.5);
      const idle = g.P.stat; const s0 = [idle.ms, idle.steps];
      const tp = g.footAim().p.clone(); g.footToggleCam(); await sim(.3); const fpP = g.footAim().p.clone(), hiddenBody = !g.foot.rig.g.visible; g.footSelect(1); await sim(.2);
      const fpHeld = { has: !!g.foot.held, inView: g.foot.held && g.foot.held.parent === g.scene && g.foot.held.visible, near: g.foot.held ? +g.foot.held.position.distanceTo(g.camera.position).toFixed(2) : 9 };
      g.footToggleCam(); await sim(.3); const tpHeld = { inHand: g.foot.held && g.foot.held.parent === g.foot.rig.armR, ham: g.foot.rig.ham.visible };
      g.footSelect(0); await sim(.2); const hamHeld = { held: !!g.foot.held, ham: g.foot.rig.ham.visible };
      // walk a lap around the castle and time it
      // (medians of ten short stretches: a machine busy with other tests stalls now and then, and one stall would swamp a mean)
      const med = a => a.sort((x, y) => x - y)[Math.floor(a.length / 2)], costs = [], engs = []; g.foot.keys.w = true; g.foot.keys.a = true;
      for (let i = 0; i < 10; i++) { g.foot.cost.ms = 0; g.foot.cost.n = 0; const e0 = [g.P.stat.ms, g.P.stat.steps]; for (let k = 0; k < 3; k++) { g.foot.yaw -= .12; await sim(.1); }
        costs.push(g.foot.cost.ms / Math.max(1, g.foot.cost.n)); engs.push((g.P.stat.ms - e0[0]) / Math.max(1, g.P.stat.steps - e0[1])); }
      g.foot.keys.w = g.foot.keys.a = false; const cost = med(costs), eng = med(engs);
      g.footEnd(); await sim(.5); const offs = []; for (let i = 0; i < 10; i++) { const e1 = [g.P.stat.ms, g.P.stat.steps]; await sim(.3); offs.push((g.P.stat.ms - e1[0]) / Math.max(1, g.P.stat.steps - e1[1])); } const off = med(offs);
      return { aimGap: +tp.distanceTo(fpP).toFixed(2), range: +tp.distanceTo(g.Vec3(0, 1.6, 0)).toFixed(1), hiddenBody, fpHeld, tpHeld, hamHeld, cost: +cost.toFixed(3), frames: 0, eng: +eng.toFixed(3), off: +off.toFixed(3) };`);
    expect(r.aimGap).toBeLessThan(.9);                                                          // the shoulder camera sits 0.55 m to the side: the two views are parallel, not converging
    expect(r.hiddenBody).toBe(true); expect(r.fpHeld).toMatchObject({ has: true, inView: true }); expect(r.fpHeld.near).toBeLessThan(1.3);
    expect(r.tpHeld).toEqual({ inHand: true, ham: false }); expect(r.hamHeld).toEqual({ held: false, ham: true });
    expect(r.cost).toBeLessThan(1); expect(r.eng - r.off).toBeLessThan(1);                      // the game side, and what the character adds to a physics step
    expect(errors).toEqual([]);
  });
});
