# FLOWERS — Performance Budgets (`docs/PERF.md`)

Hard budgets enforced from Phase 2D onward. Every change must stay within these limits.

## Load & Bundle Budgets
- **Loader UI visible**: `< 1.0 s` (lightweight first entry shell, no Three.js/scene blocking)
- **First JS chunk**: `<= 400 KB` gzipped (entry chunk targets `< 20 KB` gz)
- **Code splitting**: `MenuVistaScene`, `GameplayScene` (`CountrysideScenes` + `HeroGardener`), and archived `?title=legacy` are separate lazy chunks
- **Streaming / main-thread slices**: scene build, atlas prep & warm-up yielded in `<= 4 ms` chunks (`AsyncScheduler`)
- **Safety watchdog**: `25 s` loading timeout displays **Lite mode** (`?q=low`) button + captured error log

## Runtime & GPU Budgets
- **Draw calls**: `<= 150` per frame
- **VRAM (mid tier)**: `<= 256 MB` estimated (textures + render targets + geometry)
- **Textures**: `<= 1024 px` max edge where possible; KTX2/meshopt required for external imported assets
- **Instanced counts (near)**: flowers `<= 3,000`, grass tufts `<= 8,000`
- **Target framerate**: `>= 55 FPS` via dynamic resolution scaling (`resScale` steps of `0.10`, floor `0.65 / 0.75 / 0.85`)

## Quality Tiers (`?q=low|mid|high`, auto-detected at boot)
| Tier | DPR Cap | Pass Mode | Grass Mul | Vista Detail | Shower Particles |
| --- | --- | --- | --- | --- | --- |
| `low` | `1.0` | Single-pass cheap depth-only ink (no shadows/ID/mottle) | `0.3×` | Simplified | `72` |
| `mid` | `1.5` | Full Style Lock v1.0 MRT + shadows | `0.75×` | Full | `120` |
| `high` | `2.0` | Full Style Lock v1.0 MRT + shadows | `1.0×` | Full | `180` |

Debug overlay: append `?debug=perf` for live FPS, frame ms, tier, resolution scale, draw calls, tris, and estimated VRAM.
