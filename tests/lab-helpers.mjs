// shared by the Bomb Lab 2 tests: page-side helpers (as source text) and how to run them
import { open } from './helpers.mjs';

export const H = `
  const g = window.__game, wait = ms => new Promise(r => setTimeout(r, ms));
  const sim = async (s, max = 60000) => { const t0 = g.simTime, w0 = performance.now(); while (g.simTime - t0 < s && performance.now() - w0 < max) await wait(50); };
  const blocks = () => g.objs.filter(o => o.type === 'block' && !o.gone);
  const snap = () => new Map(blocks().map(o => [o, { x: o.body.position.x, y: o.body.position.y, z: o.body.position.z, m: o.body.mass }]));
  const movedPct = s => { let all = 0, hit = 0; for (const [o, p] of s) { all += p.m; if (o.gone || Math.hypot(o.body.position.x - p.x, o.body.position.y - p.y, o.body.position.z - p.z) > .5) hit += p.m; } return Math.round(hit / all * 100); };
  const ctx = (x, y, z) => { const t = g.Vec3(x, y, z), o0 = g.launchOrigin(), d = t.clone().sub(o0).normalize(); return { vel: d.clone().multiplyScalar(30), target: t, o0, dir: d, pw: 1 }; };
  const chamber = id => { g.setMode('build'); g.clearAll(); g.setArena(14); g.LAB_CHAMBERS.find(c => c.id === id).build(); g.setMode('throw'); };
`;
export const run = (page, body, arg) => page.evaluate(new Function('arg', `return (async () => { ${H} ${body} })()`), arg);
export async function freePlay(page) { const errors = await open(page); await page.evaluate(() => { const g = window.__game; localStorage.removeItem('ts_lab'); g.SAVE.sandbox = true; g.LABS.saved = []; g.LABS.best = {}; g.LABS.cur = g.labNorm(null); g.labSyncArsenal(); g.enterFreePlay(); g.PROF.noRender = true; }); return errors; }


export const cube = `const put = (mat, x, y, z) => g.createPiece(g.CUBE(mat), x, y + .5, z, null, true);
  const place = async (d, x, y, z, hooks) => { const b = g.bombLaunch(g.labNorm({ delivery: 'placed', ...d }), { vel: g.Vec3(0, 0, 0), target: g.Vec3(x, y, z), o0: g.launchOrigin(), dir: g.Vec3(0, 0, -1), flat: g.Vec3(0, 0, -1), pw: 1 }, hooks || {}); b.pos.set(x, y, z); if (b.mesh) b.mesh.position.set(x, y, z); g.bombDetonateNext(); return b; };
  const fresh = () => { g.setMode('build'); g.clearAll(); g.setArena(14); };
`;
export const fire = `const lob = (x, y, z) => { const c = ctx(x, y, z), o = c.o0; c.vel = g.Vec3(x - o.x, y - o.y - .5 * g.GRAV, z - o.z); return c; };   // lands on the point after one second
  const launch = (d, x, y, z, hooks) => g.bombLaunch(g.labNorm(d), d.delivery === 'thrown' || d.delivery === 'sticky' ? lob(x, y, z) : ctx(x, y, z), hooks || {});
  const wallAt = (z, mat = 'concrete') => { for (let x = -3; x <= 3; x++) for (let y = 0; y < 4; y++) put(mat, x, y, z); };
`;
