# Character mode ("On foot"): progress

Spec (Claude Doc): https://claude.ai/artifact/Ny8RY7ThqWzVPtc8KHZPKD

## Status: build, 2 of 4 parts done

| Part | Status | Notes |
|---|---|---|
| 1. Walk | Done (v0.25.0) | Engine character controller (`chr*` ops in `src/engine.js`), `src/parts/1760-onfoot.js`, tests in `tests/onfoot.spec.mjs` |
| 2. Weapons in hand | Done (v0.25.0) | Six slots, fire at the crosshair, sledgehammer, designed bombs, placed charges within 5 m |
| 3. Character creator | Next | `footChar()` returns the active character; `footRig(def)` already takes build and colours |
| 4. Feel | After 3 | Knock-back is in (`footBlast`). Still to do: footsteps and dust, cost per frame measured, polish |

## Next up
Character creator: parts, colours, six saved characters, shown on a turning stand; opened from the On foot tile and while on foot.

## Risks
- Phone controls can only be judged on a real phone.
- The engine refreshes its scene-query tree once per batch of steps while on foot. Not yet measured on a large world.
