# Character mode ("On foot"): progress

Spec (Claude Doc): https://claude.ai/artifact/Ny8RY7ThqWzVPtc8KHZPKD

## Status: all 4 parts built (v0.26.0)

| Part | Status | Notes |
|---|---|---|
| 1. Walk | Done (v0.25.0) | Engine character controller (`chr*` ops in `src/engine.js`), `src/parts/1760-onfoot.js`, tests in `tests/onfoot.spec.mjs` |
| 2. Weapons in hand | Done (v0.25.0) | Six slots, fire at the crosshair, sledgehammer, designed bombs, placed charges within 5 m |
| 3. Character creator | Done (v0.26.0) | `src/parts/1765-footmaker.js`; tests in `tests/onfoot2.spec.mjs` |
| 4. Feel | Done (v0.26.0) | Knock-back, carried weapon, footsteps, landings; cost measured under 1 ms a frame on Grand Castle |

## Next up
Nothing is planned. Candidates, if wanted: health and being crushed, missions, enemies, vehicles.

## Risks
- Phone controls have only been driven by synthetic touch events. They need a real Android phone.
- Cost was measured on the test machine only (Grand Castle and the top of the Monolith), not on a phone.
