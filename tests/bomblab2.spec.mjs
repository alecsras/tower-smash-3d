// Bomb Lab 2: staged designs, the bomb runtime, My bombs in the weapon tray, and (from 0.21) the realistic blast.
import { test, expect } from '@playwright/test';
import { open } from './helpers.mjs';
import { run, freePlay, cube, fire } from './lab-helpers.mjs';

// shared in-page helpers (stringified into each evaluate)
test.describe('Designs', () => {
  test('old saves, half-filled designs and junk all load as valid staged designs', async ({ page }) => {
    const errors = await open(page);
    const r = await run(page, `
      const v1 = g.labNorm({ name: 'Old one', casing: 'ceramic', filler: 'plasma', shape: 'cone', payload: 'second', delivery: 'dropped', kg: 4 });
      const junk = [null, 7, 'x', [], { stages: 'no' }, { stages: [{ kg: 99, filler: 'nope', trigger: 'what' }, { kg: 99 }, { kg: 99 }, { kg: 99 }] }, { casing: 'cheese', delivery: 3, name: '' }].map(x => g.labNorm(x));
      const heavy = g.labNorm({ stages: [{ kg: 5 }, { kg: 5 }, { kg: 5 }] });
      const over = Object.assign(g.labNorm(null), { filler: 'cryo', kg: 3 });   // a script setting v1 fields on a staged design
      return { v1, junk, heavy, over: g.labNorm(over), kgs: junk.map(g.labKg) };`);
    expect(r.v1).toMatchObject({ v: 2, name: 'Old one', casing: 'ceramic', delivery: 'dropped' });
    expect(r.v1.stages).toHaveLength(2);                                   // "Second blast" became a timed second stage
    expect(r.v1.stages[0]).toMatchObject({ filler: 'plasma', shape: 'cone', kg: 4, payload: 'none', trigger: 'impact' });
    expect(r.v1.stages[1]).toMatchObject({ trigger: 'timer', set: .8, filler: 'plasma', kg: 3 });
    for (const d of r.junk) { expect(d.v).toBe(2); expect(d.stages.length).toBeGreaterThan(0); expect(d.stages.length).toBeLessThanOrEqual(3);
      for (const s of d.stages) { expect(s.kg).toBeGreaterThanOrEqual(.5); expect(s.kg).toBeLessThanOrEqual(5); expect(['standard', 'incendiary', 'plasma', 'cryo', 'gravity'].concat(['cutter', 'heaver', 'thermobaric', 'thermite'])).toContain(s.filler); } }
    for (const k of r.kgs) expect(k).toBeLessThanOrEqual(8);
    expect(r.heavy.stages.map(s => s.kg)).toEqual([5, 3]);                 // 8 kg in all: the third stage has nothing left
    expect(r.over.stages[0]).toMatchObject({ filler: 'cryo', kg: 3 });
    expect(errors).toEqual([]);
  });
});

test.describe('The bomb runtime', () => {
  test('rebuilding the scene with a charge armed leaves nothing live', async ({ page }) => {
    const errors = await freePlay(page);
    const r = await run(page, `
      chamber('bunker'); await wait(300);
      const d = g.labNorm({ delivery: 'placed', kg: 3 }); g.bombLaunch(d, ctx(0, 1.2, 3.6));
      const armed = g.BOMBS.length, waiting = g.bombsWaiting();
      chamber('bunker'); await wait(200); const s = snap(); const after = g.BOMBS.length; g.bombDetonateNext(); await sim(2);
      return { armed, waiting, after, moved: movedPct(s) };`);
    expect(r).toEqual({ armed: 1, waiting: 1, after: 0, moved: 0 });
    expect(errors).toEqual([]);
  });

  test('a two-stage bomb fires its stages in order, the second on its timer', async ({ page }) => {
    const errors = await freePlay(page);
    const r = await run(page, `
      chamber('house'); await wait(300); const log = [];
      const d = g.labNorm({ delivery: 'placed', stages: [{ kg: 2 }, { trigger: 'timer', set: .6, kg: 2 }] });
      g.bombLaunch(d, ctx(0, 1.2, 3.6), { onStage: (i, p) => log.push([i, g.simTime]), onDone: () => log.push(['done', g.simTime]) });
      g.bombDetonateNext(); await sim(2.5);
      return { log, left: g.BOMBS.length };`);
    expect(r.log.map(x => x[0])).toEqual([0, 1, 'done']);
    expect(r.log[1][1] - r.log[0][1]).toBeGreaterThanOrEqual(.6); expect(r.log[1][1] - r.log[0][1]).toBeLessThan(.8);
    expect(r.left).toBe(0);
    expect(errors).toEqual([]);
  });

  test('a ninth armed bomb sets off the oldest, and a dropped bomb that never lands fires by itself', async ({ page }) => {
    const errors = await freePlay(page);
    const r = await run(page, `
      chamber('bunker'); await wait(300);
      const d = g.labNorm({ delivery: 'placed', kg: 1 }); let fired = 0;
      for (let i = 0; i < 9; i++) g.bombLaunch(d, ctx(i - 4, .5, 8), { onStage: () => fired++ });
      const armed = g.BOMBS.length, firedBy9 = fired; g.bombsClear();
      // a remote second stage nobody presses: the failsafe fires it 8 s after the first
      let t1 = 0, t2 = 0; g.bombLaunch(g.labNorm({ delivery: 'placed', stages: [{ kg: 1 }, { trigger: 'remote', kg: 1 }] }), ctx(0, .5, 9), { onStage: i => { if (i) t2 = g.simTime; else t1 = g.simTime; } });
      g.bombDetonateNext(); await sim(9.5, 90000);
      return { armed, firedBy9, gap: +(t2 - t1).toFixed(1), left: g.BOMBS.length };`);
    expect(r.armed).toBe(8); expect(r.firedBy9).toBe(1);
    expect(r.gap).toBeGreaterThanOrEqual(8); expect(r.gap).toBeLessThan(8.5);
    expect(r.left).toBe(0);
    expect(errors).toEqual([]);
  });
});

test.describe('My bombs', () => {
  test('a saved design is a weapon in the tray in Free Play, fires there, and survives a reload', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await freePlay(page);
    const key = await run(page, `
      g.loadPreset(g.PRESETS.find(p => p.id === 'castle')); g.setMode('throw'); await wait(400);
      const d = g.labNorm({ name: 'Wall <b>Eater</b>', delivery: 'thrown', kg: 4 }); d.arsenal = true; g.labStore(d);
      g.wcat = 'mine'; g.buildUI(); return 'lab:' + d.id;`);
    const item = page.locator('#tray .item', { hasText: 'Wall <b>Eater</b>' });           // the typed name is shown as text, not markup
    await expect(item).toHaveCount(1);
    await expect(page.locator('#cats button', { hasText: 'My bombs' })).toHaveClass(/on/);
    await item.click();
    const r = await run(page, `
      const s = snap(); const t = blocks()[0].body.position; g.throwAt(arg, t.x, t.y + 1, t.z, .6); await sim(4);
      return { cur: g.curProj, proj: !!g.PROJ[arg], cat: g.PROJ[arg].cat, moved: movedPct(s), left: g.BOMBS.length };`, key);
    expect(r.cur).toBe(key); expect(r.cat).toBe('mine');
    expect(r.moved).toBeGreaterThan(3); expect(r.left).toBe(0);
    await page.reload(); await page.waitForFunction(() => window.__game && !document.getElementById('boot'));
    expect(await page.evaluate(k => !!window.__game.PROJ[k] && window.__game.PROJ[k].label, key)).toBe('Wall <b>Eater</b>');
    expect(errors).toEqual([]);
  });

  test('a placed design outside the lab waits for the Detonate button', async ({ page }) => {
    const errors = await freePlay(page);
    const key = await run(page, `
      chamber('house'); await wait(300); g.PROF.noRender = false;
      const d = g.labNorm({ name: 'Doorstop', delivery: 'placed', kg: 3 }); d.arsenal = true; g.labStore(d);
      window.__s = snap(); g.throwAt('lab:' + d.id, 0, 1.2, 3.6, .5); await wait(300); return 'lab:' + d.id;`);
    await expect(page.locator('#detBtn')).toBeVisible(); await expect(page.locator('#detBtn')).toHaveText(/Detonate 1/);
    expect(await run(page, `await sim(1.5); return movedPct(window.__s);`)).toBe(0);    // it waits
    await page.locator('#detBtn').click();
    const r = await run(page, `await sim(3); return { moved: movedPct(window.__s), left: g.BOMBS.length };`);
    expect(r.moved).toBeGreaterThan(10); expect(r.left).toBe(0);
    await expect(page.locator('#detBtn')).toBeHidden();
    expect(errors).toEqual([]);
  });

  test('designed bombs stay out of challenges, and deleting the selected one falls back to the ball', async ({ page }) => {
    const errors = await freePlay(page);
    const r = await run(page, `
      const d = g.labNorm({ name: 'Mine', delivery: 'thrown', kg: 2 }); d.arsenal = true; g.labStore(d); const key = 'lab:' + d.id;
      g.setMode('throw'); g.curProj = key; g.wcat = 'all'; g.buildUI(); const inFree = [...document.querySelectorAll('#tray .item')].some(b => b.textContent.includes('Mine'));
      // 13 in the arsenal: the 13th is refused
      for (let i = 0; i < 12; i++) { const e = g.labNorm({ name: 'B' + i }); e.arsenal = true; g.labStore(e); }
      const n = Object.keys(g.PROJ).filter(k => k.startsWith('lab:')).length;
      g.LABS.saved = g.LABS.saved.filter(x => x.id !== d.id); g.labSyncArsenal(); const cur = g.curProj;
      g.startChallenge(g.campaignDef(0)); await wait(400);
      const inChal = [...document.querySelectorAll('#tray .item')].some(b => /^B\\d/.test(b.textContent.trim())), cats = document.querySelectorAll('#cats button').length;
      return { inFree, n, cur, inChal, chal: !!g.chal };`);
    expect(r.inFree).toBe(true); expect(r.n).toBe(12); expect(r.cur).toBe('ball');
    expect(r.chal).toBe(true); expect(r.inChal).toBe(false);
    expect(errors).toEqual([]);
  });

  test('a design does the same damage from the tray as it does in the lab', async ({ page }) => {
    test.setTimeout(180_000);
    const errors = await freePlay(page);
    const r = await run(page, `
      const d = g.labNorm({ name: 'Parity', delivery: 'placed', kg: 4, casing: 'steel' }); const out = { lab: [], tray: [] };
      for (let k = 0; k < 2; k++) {
        g.LABS.cur = g.labNorm(d); g.startLab(0); await wait(500); g.labTap(null, g.Vec3(0, 1.2, 3.6)); g.labDetonateNow();
        const w0 = performance.now(); while (g.lab.phase !== 'report' && performance.now() - w0 < 60000) await wait(200); out.lab.push(g.lab.last.damage); g.endLab();
        g.enterFreePlay(); chamber('bunker'); await wait(400); const s = snap(); g.bombLaunch(d, ctx(0, 1.2, 3.6)); g.bombDetonateNext(); await sim(6.5); out.tray.push(movedPct(s));
      }
      return out;`);
    const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
    expect(avg(r.lab)).toBeGreaterThan(10);
    expect(Math.abs(avg(r.lab) - avg(r.tray))).toBeLessThanOrEqual(Math.max(10, avg(r.lab) * .25));
    expect(errors).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------------------------
// 0.21: the realistic blast. Designed bombs send a pressure wave; stock explosives keep the instant blast.
test.describe('The realistic blast', () => {
  test('cover: a three-thick brick wall keeps the blast off what stands behind it', async ({ page }) => {
    const errors = await freePlay(page);
    const r = await run(page, cube + `
      const trial = async wall => { fresh();
        if (wall) for (let x = -4; x <= 4; x++) for (let y = 0; y < 4; y++) for (let z = 0; z < 3; z++) put('brick', x, y, z);
        const targets = []; for (let x = -2; x <= 2; x++) targets.push(put('wood', x, 0, -3));
        g.setMode('throw'); await wait(200); const seen = new Map();
        await place({ kg: 2 }, 0, 1, 3.5, { onHit: (q, en, S, T, P, dv) => { if (targets.includes(q)) seen.set(q, [S, T, dv]); } }); await sim(.3);
        const v = [...seen.values()], avg = k => v.reduce((a, x) => a + x[k], 0) / Math.max(1, v.length); return { n: v.length, S: avg(0), T: avg(1), dv: avg(2) }; };
      const open = await trial(false), walled = await trial(true); return { open, walled };`);
    expect(r.open.n).toBe(5); expect(r.walled.n).toBe(5);
    expect(r.open.T).toBe(1); expect(r.walled.T).toBeLessThanOrEqual(.031);            // three bricks: .25 × .25 × .25, held at the 3% floor
    expect(r.open.dv).toBeGreaterThan(2);                                                // in the open the wave throws the targets (m/s)
    expect(r.walled.dv).toBeLessThan(r.open.dv * .25);                                   // behind the wall it gives them less than a quarter of that speed
    expect(errors).toEqual([]);
  });

  test('cover on a mega build: a charge on one face of Monolith leaves the far half alone, with or without a budget', async ({ page }) => {
    test.setTimeout(300_000);
    const errors = await freePlay(page);
    const r = await run(page, cube + `
      const out = [];
      for (const budget of [null, 0]) {
        g.megaBuild('monolith'); await wait(900); if (budget === 0) { g.GIANT.bodyBudget = 0; g.P.setBudget(0); }
        const bl = blocks().filter(o => o.home); let pushed = 0, pushedFar = 0;
        await place({ kg: 5 }, 0, 18, 19.3, { onHit: (q, en, S, T, P, dv) => { if (dv > 1) { if (en.z > 0) pushed++; else pushedFar++; } } }); await sim(5, 120000);
        let near = 0, far = 0; for (const o of bl) { const h = o.home.p, moved = o.gone || o.body.position.distanceTo(h) > .5; if (!moved) continue; if (h.z > 0) near++; else far++; }
        out.push({ near, far, pushed, pushedFar, flown: g.GIANT.stats.flown || 0 });
      }
      return out;`);
    for (const o of r) { expect(o.pushed).toBeGreaterThan(20); expect(o.pushedFar).toBe(0); expect(o.near).toBeGreaterThan(2); expect(o.far).toBe(0); }   // the wave pushes the face it hit, nothing in the far half, and nothing there moves
    expect(r[1].flown).toBeGreaterThan(0);                                               // with no budget the thrown blocks went ballistic, and still nothing came out the back
    expect(errors).toEqual([]);
  });

  test('enclosure: the same charge does far more inside the sealed bunker than against its outside wall', async ({ page }) => {
    test.setTimeout(180_000);
    const errors = await freePlay(page);
    const r = await run(page, cube + `
      const trial = async (x, y, z) => { chamber('bunker'); await wait(300); const s = snap(); let C = 0; await place({ kg: .5 }, x, y, z, { onWave: w => { C = w.C; } }); await sim(6); return { C, moved: movedPct(s) }; };   // a small charge: a big one flattens the bunker from either side
      const inside = [await trial(0, 1, 0), await trial(0, 1, 0)], outside = [await trial(0, 1.2, 3.9), await trial(0, 1.2, 3.9)];
      return { inC: inside[0].C, outC: outside[0].C, inside: (inside[0].moved + inside[1].moved) / 2, outside: (outside[0].moved + outside[1].moved) / 2 };`);
    expect(r.inC).toBeGreaterThan(2); expect(r.inC).toBeLessThanOrEqual(2.2);           // every line from the middle of the bunker meets a wall or the roof
    expect(r.outC).toBeLessThan(1.7);
    expect(r.inside).toBeGreaterThanOrEqual(r.outside * 1.5);                           // measured 1.7 to 2.1 times, run to run
    expect(errors).toEqual([]);
  });

  test('materials and timing: wood is thrown several times faster than steel, and the far block is hit later than the near one', async ({ page }) => {
    const errors = await freePlay(page);
    const r = await run(page, cube + `
      fresh(); const wood = put('wood', 3, 1, 0), steel = put('steel', -3, 1, 0), nearB = put('stone', 0, 1, 1.5), farB = put('stone', 0, 1, 6.5);
      for (const o of [wood, steel, nearB, farB]) put('concrete', o.body.position.x, 0, o.body.position.z);   // each on a plinth, clear of the ground blast
      g.setMode('throw'); await wait(200); const at = new Map(); let peakW = 0, peakS = 0;
      await place({ kg: 3 }, 0, 1.5, 0, { onHit: q => { if (!at.has(q)) at.set(q, g.simTime); } });
      const t0 = g.simTime; while (g.simTime - t0 < .25) { await wait(8); peakW = Math.max(peakW, wood.body.velocity.length()); peakS = Math.max(peakS, steel.body.velocity.length()); }
      return { peakW, peakS, lag: at.get(farB) - at.get(nearB), mW: wood.body.mass, mS: steel.body.mass };`);
    expect(r.peakS).toBeGreaterThan(.5);
    expect(r.peakW).toBeGreaterThanOrEqual(r.peakS * 3);                                 // same face to the blast, 4.4 times lighter
    expect(r.lag).toBeGreaterThanOrEqual(2 / 60 - 1e-6);                                 // 5 m further at 90 m/s is 3.3 physics steps; the wave moves once a frame, so at least 2
    expect(errors).toEqual([]);
  });

  test('a stock bomb is still the old blast: it reaches behind a wall, a designed one does not', async ({ page }) => {
    const errors = await freePlay(page);
    const r = await run(page, cube + `
      const build = async () => { fresh(); for (let x = -4; x <= 4; x++) for (let y = 0; y < 4; y++) for (let z = 0; z < 3; z++) put('concrete', x, y, z);
        const t = []; for (let x = -1; x <= 1; x++) t.push(put('wood', x, 0, -2)); g.setMode('throw'); await wait(200); return t; };
      let t = await build(); g.boom(0, 1, 3.5, 1.2); let stock = 0; { const t0 = g.simTime; while (g.simTime - t0 < .06) { await wait(5); stock = Math.max(stock, ...t.map(o => o.body.velocity.length())); } }   // the stock blast pushes them at once, wall or no wall
      t = await build(); let designed = 0; await place({ kg: 2 }, 0, 1, 3.5, { onHit: (q, en, S, T, P, dv) => { if (t.includes(q)) designed = Math.max(designed, dv); } }); await sim(.3);
      return { stock, designed };`);
    expect(r.stock).toBeGreaterThan(2); expect(r.designed).toBeLessThan(r.stock * .2);
    expect(errors).toEqual([]);
  });

  test('strength: 5 kg inside the Test house grades A or S, and an enclosed charge opens the Bank vault', async ({ page }) => {
    test.setTimeout(240_000);
    const errors = await open(page);
    const r = await run(page, `
      localStorage.removeItem('ts_lab'); g.LABS.best = {}; const out = {};
      for (const [ch, kg, at] of [['house', 5, [0, 1, 0]], ['vault', 5, [0, 1.2, 0]]]) {
        g.LABS.cur = g.labNorm({ name: 'T', delivery: 'placed', kg }); g.startLab(g.LAB_CHAMBERS.findIndex(c => c.id === ch)); await wait(500);
        g.labTap(null, g.Vec3(at[0], at[1], at[2])); g.lab.bomb.pos.set(at[0], at[1], at[2]); g.labDetonateNow();
        const w0 = performance.now(); while (g.lab.phase !== 'report' && performance.now() - w0 < 90000) await wait(200);
        out[ch] = { damage: g.lab.last.damage, enc: g.lab.last.enclosure, shielded: g.lab.last.shielded, views: [...document.querySelectorAll('#labRep [data-view]')].map(b => b.dataset.view) };
        if (ch === 'house') { document.querySelector('#labRep [data-view=pressure]').click(); out.dots = g.lab.view; }
      }
      g.endLab(); return out;`);
    expect(r.house.damage).toBeGreaterThanOrEqual(70);                                   // A or S
    expect(r.house.views).toEqual(['heat', 'pressure', 'cover']); expect(r.dots).toBe('pressure');
    expect(r.vault.enc).toBeGreaterThan(1.8);
    expect(r.vault.damage).toBeGreaterThanOrEqual(45);                                   // the steel box is opened (B or better)
    expect(errors).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------------------------
// 0.22: stages, triggers, deliveries and the staged workbench
test.describe('Stages, triggers and deliveries', () => {
  test('triggers: timer in flight, height on the way down, proximity in flight, and a placed proximity charge as a tripwire', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await freePlay(page);
    const r = await run(page, cube + fire + `
      const out = {};
      fresh(); g.setMode('throw'); await wait(200);
      { let at = null; const b = launch({ delivery: 'thrown', stages: [{ trigger: 'timer', set: .4, kg: 1 }] }, 0, 1, -30, { onStage: () => { at = g.simTime; } }); const t0 = b.t0; await sim(1.2); out.timer = at - t0; }
      { let y = null; launch({ delivery: 'dropped', stages: [{ trigger: 'height', set: 6, kg: 1 }] }, 0, 0, 0, { onStage: (i, p) => { y = p.y; } }); await sim(3); out.height = y; }
      fresh(); wallAt(0); g.setMode('throw'); await wait(200);
      { let p = null, hit = null; const b = launch({ delivery: 'thrown', stages: [{ trigger: 'prox', set: 2, kg: 1 }] }, 0, 2, 0, { onStage: (i, q, bb) => { p = q.clone(); hit = bb.hitObj != null; } }); await sim(3);
        out.prox = p ? Math.min(...blocks().concat([]).map(o => 1e9), ...[...Array(7 * 4)].map((_, k) => Math.hypot(p.x - (k % 7 - 3), p.y - (Math.floor(k / 7) + .5), p.z - 0))) : null; out.proxHit = hit; }
      fresh(); wallAt(0); g.setMode('throw'); await wait(200);
      { let fired = 0; const b = g.bombLaunch(g.labNorm({ delivery: 'placed', stages: [{ trigger: 'prox', set: 2, kg: 1 }] }), ctx(0, .5, 2), { onStage: () => fired++ }); b.pos.set(0, .5, 2);
        await sim(1.5); out.tripQuiet = fired;
        const rock = g.createPiece(g.CUBE('stone'), 6, .6, 2, null, false); await sim(.1); rock.body.applyImpulse({ x: -12 * rock.body.mass, y: 0, z: 0 }); const tr = []; for (let k = 0; k < 6; k++) { await sim(.25); tr.push([+rock.body.position.x.toFixed(1), +rock.body.velocity.x.toFixed(1), rock.body.isSleeping() ? 1 : 0, fired]); } out.tr = tr; out.tripFired = fired; }
      return out;`);
    expect(r.timer).toBeGreaterThanOrEqual(.4); expect(r.timer).toBeLessThan(.52);
    expect(r.height).toBeGreaterThan(4.5); expect(r.height).toBeLessThanOrEqual(6.01);
    expect(r.proxHit).toBe(false); expect(r.prox).toBeGreaterThan(.6); expect(r.prox).toBeLessThanOrEqual(2.6);     // it went off near the wall, before touching it
    expect(r.tripQuiet).toBe(0); expect(r.tripFired).toBe(1);                                                        // the wall it sits by does not set it off; a block rolling past does
    expect(errors).toEqual([]);
  });

  test('deliveries: a rocket flies straight, a mortar comes down steeply on its target, a sticky bomb rides its block, a carpet is three in a line', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await freePlay(page);
    const r = await run(page, cube + fire + `
      const out = {};
      fresh(); g.setMode('throw'); await wait(200);
      { const o0 = g.launchOrigin(), T = g.Vec3(o0.x * -.5, 6, o0.z * -.5), b = launch({ delivery: 'rocket', kg: 1 }, T.x, T.y, T.z); let off = 0; const L = T.clone().sub(o0), len = L.length(); L.normalize();
        const t0 = g.simTime; while (!b.dead && g.simTime - t0 < len / 60 * .8) { const p = b.pos.clone().sub(o0), along = p.dot(L); off = Math.max(off, p.addScaledVector(L, -along).length()); await wait(8); } out.rocketOff = off; g.bombsClear(); }
      { let p = null, v = null; const b = launch({ delivery: 'mortar', kg: 1 }, 2, 0, -3, { onStage: (i, q, bb) => { p = q.clone(); v = bb.vel.clone(); } }); await sim(8, 60000);
        out.mortarMiss = p ? Math.hypot(p.x - 2, p.z + 3) : null; out.mortarSteep = v ? Math.atan2(-v.y, Math.hypot(v.x, v.z)) * 180 / Math.PI : null; }
      fresh(); for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) put('steel', x, 0, z); g.setMode('throw'); await wait(200);   // one layer, so whichever block it lands on is free to be knocked up and away
      { const b = launch({ delivery: 'sticky', kg: 1 }, 0, 1, 0); await sim(2.5); out.stuck = !!b.ride && !b.dead && g.bombsWaiting() === 1;
        if (b.ride) { const q = b.ride.q, p0 = b.pos.clone(); g.boom(q.body.position.x - 1.6, .1, q.body.position.z, .45); await sim(.5);   // a stock explosion beside its block knocks the block away
          const bp = q.body.position; out.blockGone = !!q.gone; out.moved = b.pos.distanceTo(p0); out.rode = q.gone ? 0 : Math.abs(b.pos.distanceTo(g.Vec3(bp.x, bp.y, bp.z)) - b.ride.local.length());
          // and when the block it rides is destroyed, it drops and is still armed
          if (b.ride) { g.removeObj ? g.removeObj(b.ride.q) : (b.ride.q.gone = true); await sim(1.5); } out.after = [!b.dead, g.bombsWaiting(), +b.pos.y.toFixed(1)]; }
        g.bombsClear(); }
      fresh(); g.setMode('throw'); await wait(200);
      { const at = []; g.bombLaunch(g.labNorm({ delivery: 'carpet', kg: 3 }), { ...ctx(0, 0, 0), flat: g.Vec3(1, 0, 0) }, { onStage: (i, p) => at.push(+p.x.toFixed(1)) }); await sim(4); out.carpet = at.sort((a, b) => a - b); }
      return out;`);
    expect(r.rocketOff).toBeLessThan(.5);
    expect(r.mortarMiss).toBeLessThan(2); expect(r.mortarSteep).toBeGreaterThan(55);
    expect(r.stuck).toBe(true); expect(r.blockGone).toBe(false); expect(r.moved).toBeGreaterThan(.15); expect(r.after[0]).toBe(true); expect(r.after[1]).toBe(1); expect(r.after[2]).toBeLessThan(1.4); expect(r.rode).toBeLessThan(.5);   // (within a frame of the block moving at speed)
    expect(r.carpet).toHaveLength(3); expect(r.carpet[1] - r.carpet[0]).toBeGreaterThan(2.5); expect(r.carpet[2] - r.carpet[1]).toBeLessThan(3.5);
    expect(errors).toEqual([]);
  });

  test('a door knocker: the second stage reaches into the room the first stage breached', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await freePlay(page);
    const r = await run(page, cube + fire + `
      const trial = async stages => { chamber('bunker'); const inside = []; for (let x = -1; x <= 1; x++) inside.push(put('gold', x, 0, 0));   // (gold: too heavy to be thrown out of the room, and it never breaks) g.setMode('throw'); await wait(300);
        let stage = -1, T = []; const last = stages.length - 1;
        const b = g.bombLaunch(g.labNorm({ delivery: 'placed', stages }), ctx(0, 1.2, 3.9), { onStage: i => { stage = i; }, onHit: (q, en, S, t) => { if (stage === last && inside.includes(q)) T.push(t); } });
        b.pos.set(0, 1.2, 3.9); b.dir.set(0, 0, -1); g.bombDetonateNext(); await sim(2.5);
        return T.length ? T.reduce((a, x) => a + x, 0) / T.length : -1; };
      const main = { trigger: 'timer', set: .4, kg: 3 };
      return { alone: await trial([{ ...main, trigger: 'impact' }]), knocked: await trial([{ shape: 'cone', kg: 2 }, main]) };`);
    expect(r.alone).toBeGreaterThan(0); expect(r.alone).toBeLessThanOrEqual(.16);        // behind an unbroken concrete wall: 15% gets through
    expect(r.knocked).toBeGreaterThan(r.alone * 2);                                      // through the breach the main charge reaches them
    expect(errors).toEqual([]);
  });

  test('workbench: build a two-stage bomb with taps on a phone, within the limits, and read its stage timeline', async ({ page }) => {
    test.setTimeout(180_000);
    const errors = await open(page, { shell: true });
    await page.evaluate(() => { const g = window.__game; g.SAVE.onboarded = true; g.SAVE.trained = true; localStorage.removeItem('ts_lab'); g.LABS.saved = []; g.LABS.cur = g.labNorm(null); g.goHome(); });
    await page.locator('.tile', { hasText: 'Bomb Lab' }).click();
    const wb = page.locator('#labWB'); await expect(wb).toHaveClass(/open/);
    const pick = async (sel, text) => { await page.locator(sel).click(); await page.locator('.wbpick .wbpart', { hasText: text }).first().click(); };   // two taps a change
    await pick('#wbBody .wbchip[data-k="delivery"]', 'Placed');
    await pick('.wbstage[data-i="0"] .wbchip[data-k="shape"]', 'Shaped cone');
    await page.locator('.wbstage[data-i="0"] .wbstep button[aria-label="less charge"]').click();                    // 2 → 1.5 kg
    await page.locator('#wbAdd').click();
    await expect(page.locator('.wbstage')).toHaveCount(2);
    await page.locator('.wbstage[data-i="1"] .wbchip[data-k="trigger"]').click();
    await expect(page.locator('.wbpick .wbpart b')).toHaveText(['Timer', 'Remote']);                                 // a later stage waits on a timer or the button
    await page.locator('.wbpick .wbpart', { hasText: 'Timer' }).click();
    for (let i = 0; i < 12; i++) { const b = page.locator('.wbstage[data-i="1"] .wbstep button[aria-label="more charge"]'); if (await b.isDisabled()) break; await b.click(); }
    await expect(page.locator('#wbKg')).toHaveText('6.5 / 8 kg');                                                     // a stage stops at 5 kg
    await page.locator('#wbAdd').click();
    for (let i = 0; i < 12; i++) { const b = page.locator('.wbstage[data-i="2"] .wbstep button[aria-label="more charge"]'); if (await b.isDisabled()) break; await b.click(); }
    await expect(page.locator('#wbKg')).toHaveText('8 / 8 kg'); await expect(page.locator('#wbAdd')).toHaveCount(0); // and the bomb at 8 kg and three stages
    await page.locator('.wbstage[data-i="2"] button[aria-label="Remove stage 3"]').click();
    const d = await page.evaluate(() => window.__game.LABS.cur);
    expect(d.delivery).toBe('placed'); expect(d.stages).toHaveLength(2);
    expect(d.stages[0]).toMatchObject({ shape: 'cone', kg: 1.5, trigger: 'impact' }); expect(d.stages[1]).toMatchObject({ trigger: 'timer', set: .4, kg: 5 });
    const box = await page.locator('.wbstage[data-i="0"] .wbchip[data-k="filler"]').boundingBox(); expect(box.height).toBeGreaterThanOrEqual(44);   // a thumb-sized target
    await page.locator('#wbGo').click(); await expect(wb).not.toHaveClass(/open/);
    await page.waitForFunction(() => window.__game.lab && window.__game.lab.snap && window.__game.lab.snap.size > 50);
    await page.evaluate(() => { const g = window.__game; g.labTap(null, g.Vec3(0, 1.2, 3.6)); g.labDetonateNow(); });
    await expect(page.locator('#labRep')).toHaveClass(/open/, { timeout: 60_000 });
    await expect(page.locator('#labRep .lrstages div')).toHaveCount(2);
    const st = await page.evaluate(() => window.__game.lab.last.stages);
    expect(st[1].t).toBeGreaterThanOrEqual(.4); expect(st[1].dmg).toBeGreaterThanOrEqual(st[0].dmg);
    expect(errors).toEqual([]);
  });
});
