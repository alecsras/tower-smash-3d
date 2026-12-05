// Bomb Lab 2, part 4: the new fillers, casings, shapes and payloads. One test per part's defining effect.
import { test, expect } from '@playwright/test';
import { open } from './helpers.mjs';
import { run, freePlay, cube, fire } from './lab-helpers.mjs';

test.describe('New parts', () => {
  test('designs keep the new parts; a design with a part this version does not know falls back to the default', async ({ page }) => {
    await freePlay(page);
    const r = await run(page, `const a = g.labNorm({ casing: 'tungsten', stages: [{ filler: 'thermite', shape: 'line', payload: 'mines', kg: 2 }] }), b = g.labNorm({ casing: 'unobtainium', stages: [{ filler: 'antimatter', shape: 'cube', payload: 'ducks' }] });
      return { a: [a.casing, a.stages[0].filler, a.stages[0].shape, a.stages[0].payload], b: [b.casing, b.stages[0].filler, b.stages[0].shape, b.stages[0].payload] };`);
    expect(r.a).toEqual(['tungsten', 'thermite', 'line', 'mines']); expect(r.b).toEqual(['steel', 'standard', 'sphere', 'none']);
  });

  test('fillers: a cutter breaks more and throws less than a heaver; a thermobaric gets round a wall', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await freePlay(page);
    const r = await run(page, cube + fire + `
      const wallTrial = async filler => { fresh(); wallAt(0, 'brick'); g.setMode('throw'); await wait(200); const wall = blocks(); let dv = 0, n = 0, broken = 0;   // broken: blocks the pressure itself breaks (a thrown brick also breaks where it lands, whatever threw it)
        await place({ casing: 'plastic', stages: [{ filler, kg: 3 }] }, 0, 1.5, 1.6, { onHit: (q, en, S, T, P, v) => { if (wall.includes(q)) { dv += v; n++; if (P > g.STR.brick * 1.1) broken++; } } }); await sim(1);
        return { broken, dv: dv / n }; };
      const coverTrial = async filler => { fresh(); wallAt(0, 'concrete'); const tg = []; for (let x = -1; x <= 1; x++) tg.push(put('wood', x, 0, -2)); g.setMode('throw'); await wait(200); let dv = 0, n = 0;
        await place({ casing: 'plastic', stages: [{ filler, kg: 3 }] }, 0, 1.5, 2, { onHit: (q, en, S, T, P, v) => { if (tg.includes(q)) { dv += v; n++; } } }); await sim(1);
        return n ? dv / n : 0; };
      return { cutter: await wallTrial('cutter'), heaver: await wallTrial('heaver'), std: await coverTrial('standard'), thermo: await coverTrial('thermobaric') };`);
    expect(r.cutter.broken).toBeGreaterThanOrEqual(r.heaver.broken + 5); expect(r.cutter.dv).toBeLessThan(r.heaver.dv * .6);
    expect(r.std).toBeGreaterThan(0); expect(r.thermo).toBeGreaterThanOrEqual(r.std * 2);
    expect(errors).toEqual([]);
  });

  test('thermite burns straight down through its number of blocks and throws nothing', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await freePlay(page);
    const r = await run(page, cube + fire + `
      const trial = async kg => { fresh(); const col = []; for (let y = 0; y < 6; y++) col.push(put('steel', 0, y, 0)); const side = [put('stone', 1, 0, 0), put('stone', -1, 0, 0), put('stone', 0, 0, 1)]; g.setMode('throw'); await wait(200);
        const at = side.map(o => o.body.position.clone()); let waves = 0;
        await place({ casing: 'plastic', stages: [{ filler: 'thermite', kg }] }, 0, 6.3, 0, { onWave: () => waves++ }); await sim(4.2);
        return { burnt: col.filter(o => o.gone).length, top: col.findIndex(o => !o.gone) < 0 ? -1 : col.filter(o => !o.gone).length, thrown: side.filter((o, i) => o.gone || o.body.position.distanceTo(at[i]) > .3).length, waves }; };
      return { big: await trial(5), small: await trial(.5) };`);
    expect(r.big).toMatchObject({ burnt: 4, top: 2, thrown: 0, waves: 0 }); expect(r.small).toMatchObject({ burnt: 1, thrown: 0 });
    expect(errors).toEqual([]);
  });

  test('casings: plastic throws no fragments, tungsten fragments go through two wooden walls, a nose bomb fires under the roof it punched through', async ({ page }) => {
    test.setTimeout(180_000);
    const errors = await freePlay(page);
    const r = await run(page, cube + fire + `
      const out = {};
      const frags = async casing => { fresh(); g.setMode('throw'); await wait(200); await place({ casing, stages: [{ kg: 2 }] }, 0, 3, 0); await sim(.2); return g.objs.filter(o => o.kind === 'shrap' && !o.gone).length; };
      out.plastic = await frags('plastic'); out.steel = await frags('steel');
      const walls = async casing => { fresh(); wallAt(0, 'wood'); const w1 = blocks(); wallAt(-1.5, 'wood'); const w2 = blocks().filter(o => !w1.includes(o)); g.setMode('throw'); await wait(200);
        await place({ casing, stages: [{ shape: 'cone', kg: .5 }] }, 0, 1.5, 7); await sim(2.5); return [w1.filter(o => o.gone).length, w2.filter(o => o.gone).length]; };
      out.tungsten = await walls('tungsten'); out.steelWalls = await walls('steel');
      chamber('bunker'); await wait(300);
      { let y = null, C = 0; launch({ casing: 'nose', delivery: 'dropped', stages: [{ trigger: 'depth', set: 1, kg: 2 }] }, 0, 0, 0, { onStage: (i, p) => { y = p.y; }, onWave: w => { C = w.C; } }); await sim(5); out.nose = { y, C }; }
      return out;`);
    expect(r.plastic).toBe(0); expect(r.steel).toBeGreaterThan(5);
    expect(r.tungsten[0]).toBeGreaterThan(0); expect(r.tungsten[1]).toBeGreaterThanOrEqual(2); expect(r.steelWalls[0]).toBeGreaterThan(0); expect(r.steelWalls[1]).toBeLessThan(r.tungsten[1]);
    expect(r.nose.y).toBeGreaterThan(.2); expect(r.nose.y).toBeLessThan(3); expect(r.nose.C).toBeGreaterThan(1.6);   // below the roof beams (3 m up), with the room around it
    expect(errors).toEqual([]);
  });

  test('shapes: a line pushes left and right, a plate pushes forward', async ({ page }) => {
    const errors = await freePlay(page);
    const r = await run(page, cube + fire + `
      const trial = async shape => { fresh(); const pr = { right: put('gold', 3, 0, 0), left: put('gold', -3, 0, 0), front: put('gold', 0, 0, -3), back: put('gold', 0, 0, 3) }; g.setMode('throw'); await wait(200); const dv = {};
        await place({ casing: 'plastic', stages: [{ shape, kg: 3 }] }, 0, .5, 0, { onHit: (q, en, S, T, P, v) => { for (const k in pr) if (pr[k] === q) dv[k] = v; } }); await sim(.5); return dv; };
      return { line: await trial('line'), plate: await trial('plate'), sphere: await trial('sphere') };`);
    expect(r.line.left).toBeGreaterThan(r.line.front * 2); expect(r.line.right).toBeGreaterThan(r.line.back * 2);
    expect(r.plate.front).toBeGreaterThan(r.plate.back * 4); expect(r.plate.front).toBeGreaterThan(r.sphere.front);
    expect(Math.abs(r.sphere.left - r.sphere.front)).toBeLessThan(r.sphere.front * .15);
    expect(errors).toEqual([]);
  });

  test('payloads: mines wait and go off for a passing block, fire gel sets wood alight, foam glues blocks, bomblets blast as waves', async ({ page }) => {
    test.setTimeout(180_000);
    const errors = await freePlay(page);
    const r = await run(page, cube + fire + `
      const out = {};
      fresh(); g.setMode('throw'); await wait(200);
      { await place({ casing: 'plastic', stages: [{ payload: 'mines', kg: 1 }] }, 0, .5, 0); await sim(3.5);
        const mines = g.BOMBS.filter(b => b.mine && !b.dead); out.mines = mines.length; out.button = g.bombsWaiting();
        const m = mines[0], rock = g.createPiece(g.CUBE('stone'), m.pos.x + 4, .6, m.pos.z, null, false); await sim(.1); rock.body.applyImpulse({ x: -12 * rock.body.mass, y: 0, z: 0 }); await sim(1.5);
        out.after = g.BOMBS.filter(b => b.mine && !b.dead).length; g.bombsClear(); }
      const burn = async payload => { fresh(); for (let x = -1; x <= 1; x++) for (let y = 0; y < 3; y++) put('wood', x, y, -2); g.setMode('throw'); await wait(200);
        await place({ casing: 'plastic', stages: [{ filler: 'thermite', payload, kg: .5 }] }, 0, 1, 0); await sim(.5); return g.burning.size; };   // (thermite: no blast, so nothing is thrown or broken before it is counted)
      out.gel = await burn('gel'); out.noGel = await burn('none');
      fresh(); for (let x = -1; x <= 1; x++) for (let y = 0; y < 3; y++) put('brick', x, y, -1); g.setMode('throw'); await wait(200);
      { const b0 = g.bonds.size; await place({ casing: 'plastic', stages: [{ filler: 'thermite', payload: 'foam', kg: .5 }] }, 0, 1.5, 0); await sim(.3); out.bonds = g.bonds.size - b0; }
      fresh(); g.setMode('throw'); await wait(200);
      { let waves = 0; await place({ casing: 'plastic', stages: [{ payload: 'cluster', kg: 1 }] }, 0, .5, 0, { onWave: () => waves++ }); await sim(3); out.waves = waves; out.left = g.BOMBS.length; }
      return out;`);
    expect(r.mines).toBe(4); expect(r.button).toBe(0); expect(r.after).toBeLessThan(4);          // mines are not on the Detonate button; one went off for the rock
    expect(r.gel).toBeGreaterThan(2); expect(r.noGel).toBe(0);
    expect(r.bonds).toBeGreaterThanOrEqual(6);
    expect(r.waves).toBe(7); expect(r.left).toBe(0);                                                // the bomb and its six bomblets
    expect(errors).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------------------------
// part 5: test on any build, compare two results, and see a placed charge's reach before firing
test.describe('Test on any build', () => {
  test('a game build as the target: its own record, the reach preview, and an A/B comparison of two bombs', async ({ page }) => {
    test.setTimeout(300_000);
    const errors = await open(page, { shell: true });
    await page.evaluate(() => { const g = window.__game; g.SAVE.onboarded = true; g.SAVE.trained = true; localStorage.removeItem('ts_lab'); g.LABS.saved = []; g.LABS.best = {};
      g.LABS.cur = g.labNorm({ name: 'Small one', delivery: 'placed', casing: 'plastic', stages: [{ kg: 1 }] }); g.goHome(); });
    await page.locator('.tile', { hasText: 'Bomb Lab' }).click();
    await page.locator('#wbGo').click();
    await page.waitForFunction(() => window.__game.lab && window.__game.lab.snap && window.__game.lab.snap.size > 50);
    // choose a build from the list
    await page.locator('#labBuilds').click();
    await expect(page.locator('#labRep')).toHaveClass(/open/);
    expect(await page.locator('.lrpick .gditem').count()).toBeGreaterThanOrEqual(30);
    await page.locator('.lrpick .gditem', { hasText: 'Jenga Tower' }).click();
    await expect(page.locator('#labTop')).toContainText('Jenga Tower');
    await expect(page.locator('#labBuilds')).toHaveClass(/on/);
    const n = await page.evaluate(() => window.__game.objs.filter(o => o.type === 'block' && !o.gone).length);
    await page.waitForFunction(k => window.__game.lab.snap && window.__game.lab.snap.size === k, n);
    expect(n).toBeGreaterThan(20);
    const shot = async () => {
      await page.evaluate(() => { const g = window.__game; g.labTap(null, g.Vec3(0, 1, 2.2)); });
      const pre = await page.evaluate(() => { const g = window.__game, l = g.lab; return l.pre ? { R: l.pre.userData.R, want: g.waveReach(l.d.stages[0].kg, { reach: 1 }), top: document.getElementById('labTop').textContent } : null; });
      await page.evaluate(() => window.__game.labDetonateNow());
      await page.waitForFunction(() => window.__game.lab.phase === 'report', null, { timeout: 90_000 }); await expect(page.locator('#labRep')).toHaveClass(/open/);
      return { pre, gone: await page.evaluate(() => !window.__game.lab.pre), dmg: await page.evaluate(() => window.__game.lab.last.damage) };
    };
    const a = await shot();
    expect(a.pre.R).toBeCloseTo(a.pre.want, 3); expect(a.pre.R).toBeCloseTo(5.525, 2); expect(a.pre.top).toContain('reach 5.5 m'); expect(a.gone).toBe(true);   // the sphere shows the first blast's reach and goes when it fires
    await expect(page.locator('#labRep .lrhead')).toContainText('Jenga Tower');
    expect(await page.evaluate(() => window.__game.LABS.best['preset:jenga'].damage)).toBe(a.dmg);       // a record for this build
    await expect(page.locator('#labRep .lrcmp')).toHaveCount(0);
    const w0 = (await page.locator('#labRep').boundingBox()).width;
    await page.locator('#labKeepA').click();
    // a bigger bomb on the same build: the report sets it beside A
    await page.evaluate(() => { const g = window.__game; g.LABS.cur = g.labNorm({ name: 'Big one', delivery: 'placed', casing: 'plastic', stages: [{ kg: 5 }] }); });
    await page.locator('#labRep button', { hasText: 'Test again' }).click();
    await page.waitForFunction(k => window.__game.lab.phase === 'aim' && window.__game.lab.snap && window.__game.lab.snap.size === k, n);
    const b = await shot();
    const cmp = page.locator('#labRep .lrcmp');
    await expect(cmp).toBeVisible(); await expect(cmp.locator('.lrcmph')).toContainText('A: Small one · 1 kg');
    await expect(cmp.locator('div').nth(1)).toContainText(`${a.dmg}%`); await expect(cmp.locator('div').nth(1)).toContainText(`${b.dmg}%`);
    expect(b.dmg).toBeGreaterThanOrEqual(a.dmg);
    expect((await page.locator('#labRep').boundingBox()).width).toBe(w0);                                 // the comparison fits the report card on a phone
    expect(await page.evaluate(() => { const c = document.querySelector('#labRep .lrcmp'); return c.scrollWidth <= c.clientWidth + 1; })).toBe(true);
    // back to a chamber
    await page.locator('#labRep button', { hasText: 'Test again' }).click();
    await page.locator('#labBar .labch .chip').first().click();
    await expect(page.locator('#labTop')).toContainText('Concrete bunker'); await expect(page.locator('#labBuilds')).not.toHaveClass(/on/);
    await expect(page.locator('#labRep')).not.toHaveClass(/open/);
    expect(errors).toEqual([]);
  });

  test('a saved build of your own is a target too', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await freePlay(page);
    const r = await run(page, cube + `
      fresh(); for (let x = -2; x <= 2; x++) for (let y = 0; y < 3; y++) put('brick', x, y, 0);
      const d = g.snapBuild(false); localStorage.setItem(g.slotKey(2), JSON.stringify({ name: 'My wall', t: Date.now(), n: d.p.length, data: d }));
      g.LABS.cur = g.labNorm({ delivery: 'placed', casing: 'plastic', stages: [{ kg: 2 }] }); g.startLab(0); await wait(400);
      g.labPickTarget(); const listed = [...document.querySelectorAll('.lrpick .gditem')].some(b => b.textContent.includes('My wall'));
      g.labSetTarget('slot', 2); await wait(600);
      const n = blocks().length, top = document.getElementById('labTop').textContent;
      g.labTap(null, g.Vec3(0, 1, 1.2)); g.labDetonateNow(); const t0 = performance.now(); while (g.lab.phase !== 'report' && performance.now() - t0 < 60000) await wait(100);
      const out = { listed, n, top, phase: g.lab.phase, best: g.LABS.best['slot:2'] && g.LABS.best['slot:2'].damage, dmg: g.lab.last && g.lab.last.damage }; localStorage.removeItem(g.slotKey(2)); g.goHome(); return out;`);
    expect(r.listed).toBe(true); expect(r.n).toBe(15); expect(r.top).toContain('My wall'); expect(r.phase).toBe('report'); expect(r.best).toBe(r.dmg); expect(r.dmg).toBeGreaterThan(20);
    expect(errors).toEqual([]);
  });
});
