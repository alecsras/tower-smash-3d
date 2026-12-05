// Bundled on its own (with Rapier) and embedded in the page as text. Started either as a Web Worker
// (physics off the main thread) or as a plain script on the main thread; both speak the same commands.
import RAPIER from '@dimforge/rapier3d-simd-compat';
import { createEngine } from './engine.js';

// The SIMD build of Rapier is about 1.5x faster in the solver. Every current browser runs it (Chrome 91+, Firefox 89+,
// Safari 16.4+); an older one gets a plain message instead of a cryptic WebAssembly error.
const SIMD = (() => { try { return WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11])); } catch (e) { return false; } })();
const start = async () => { if (!SIMD) throw new Error('This browser is too old for the physics engine (it needs WebAssembly SIMD: Chrome 91, Firefox 89, Safari 16.4 or newer).'); await RAPIER.init(); return createEngine(RAPIER); };
const inWorker = typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope;

if (inWorker) {
  let engine = null;
  self.onmessage = async e => {
    const m = e.data;
    try {
      if (m.t === 'init') { engine = await start(); self.postMessage({ t: 'ready' }); }
      else if (m.t === 'run') { const r = engine.run(m.cmds); r.t = 'res'; r.seq = m.seq; self.postMessage(r, [r.poses.buffer, r.hits.buffer]); }
    } catch (err) { self.postMessage({ t: 'error', message: String(err && err.stack || err) }); }
  };
} else self.TSEngine = { start };
