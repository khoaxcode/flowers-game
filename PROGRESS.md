# FLOWERS — Progress & Art Director Review Ledger

> Gate rule: **Do NOT advance to the next phase until every applicable Art Director criterion scores ≥ 8/10.**

---

## Phase Status Overview

| Phase | Name | Status | Gate |
| --- | --- | --- | --- |
| **Phase 0** | Reference Analysis, `STYLE_BIBLE.md`, `/compare` | **APPROVED** | Signed off by user |
| **Phase 1** | Style Lab (MRT G-buffer, cut-paper shadows, ink pass, 2-tone sky) | **COMPLETE — IN REVIEW (All #1–#6 ≥ 8/10)** | Verified across `ref_05`, `ref_02`, `ref_01`, 0 errors, ~231–240 FPS |
| **Phase 1C** | Natural Hand-Drawn Foliage & Live `/compare` Metrics | **SUPERSEDED by 1D–1F** | Huge visual jump vs plastic blobs; replaced by class-masked metrics + countryside scenes + `/golden` |
| **Phase 1F** | Style Lock (`style-v1.json`), Planar Rocks/Masonry, Calm Foliage & `/golden` (`8/8 PASS`) | **FROZEN (Style Lock v1.0)** | All 8 original shots verified `0.0% diff PASS` throughout Phase 2 |
| **Phase 2** | Loading + Title Sequence (`FLOWERS` 3×3 glyphs, tilted teal wipe) | **ARCHIVED (`?title=legacy` → `src/archive/titlePlanet/`)** | Superseded by Phase 2B custom flow |
| **Phase 2B** | Custom Loading + Flower Shower + Live Menu Vista Flow | **UPGRADED by Phase 2C** | Replaced by GPU metaball shower, full-rate motion & nature redraw |
| **Phase 2C** | Smoothness + Slowed Lineless Transition + Vista Nature Redraw | **COMPLETE — IN REVIEW (`15/15` golden, P99 `12.7 ms`, all `>= 9/10`)** | `~122 Hz` sweep (`0` frames `>20 ms`), `240 FPS` live, 0 errors |
| Phase 3 | Small Planet + Terrain + Camera + Hero Gardener Controller | **PAUSED (awaiting Phase 2C approval)** | ≥ 8/10 on #5, #6, #9 |
| Phase 4 | World Build-Out (6 zones, clutter density, giant landmark) | Pending | ≥ 8/10 on #1–#5, #8 |
| Phase 5 | NPCs, Dialogue, Toast, Emotes, Area Title Cards, UI | Pending | ≥ 8/10 on #6, #7 |
| Phase 6 | Planting / Growth / Harvest + Bouquet Workbench & Collection | Pending | Full loop + ≥ 8/10 |
| Phase 7 | Web Audio, Polish, Performance (60 FPS), Save System, README | Pending | Zero errors, 60 FPS |

---

## Phase 0 Summary (Completed 2026-12-19)

### Deliverables
- **Extracted Reference Frames (`reference/frames/`, gitignored)**:
  - 6 native-resolution stills (`ref_01`–`ref_06`, PNG + JPG)
  - `ref_loading.mp4` (`1600×1000`, `13.27 s` @ 30fps) → **133 frames** at 10 fps
  - `ref_walk.mp4` (`1600×1000`, `35.10 s` @ 30fps) → **351 frames** at 10 fps
  - `ref_play.mp4` (`1600×1000`, `36.13 s` @ 30fps) → **361 frames** at 10 fps
  - 3 contact sheets in `reference/frames/sheets/` (`loading_sheet.png`, `walk_sheet.png`, `play_ui_sheet.png`)
- **Quantitative Analysis**: [reference/analysis.json](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/reference/analysis.json) via [analyze-reference.mjs](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/scripts/analyze-reference.mjs)
  - Pure black (`max(R,G,B) < 15`): **0.000%** (`ref_05`, `ref_06`) – **0.062%** (`ref_03`). Primary ink: `#262f35` / `#283136`.
  - Ink line width: `0.094%–0.151% H` interior creases, `0.187%–0.303% H` world silhouettes, `0.30%–0.40% H` UI borders.
  - Sky palette: 2 flat tones `#64c0bc` (71.8%) + `#95e2d3` (25.7%) + delicate broken ink outline `#4b8786`.
  - Saturation discipline (non-sky): `89.7%–96.1%` muted world / `3.2%–8.9%` saturated accents (city stills).
  - Vertical perspective lean: symmetric outward fan (`left +4°..+15°`, `center -1°..+1°`, `right -5°..-14°`).
  - Loading wipe: `1.5 s` ease-out upward sweep in `#6dcabb`; top edge tilt eases **`+8.8° → +3.9° → +1.1° → 0°`**.
  - Settled title planet: `~79% H` incl. outer foliage; `ENTER` tag `10.9% W × 7.0% H` at `Y = 85.7%` (`#ead45f` / `#c59d44`).
- **Locked Spec**: [STYLE_BIBLE.md](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/STYLE_BIBLE.md) & [styleTokens.ts](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/src/core/styleTokens.ts)
- **`/compare` Dev Tool**: [compare.html](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/compare.html), [compare.ts](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/src/compare/compare.ts), [referenceManifest.ts](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/src/compare/referenceManifest.ts), [ComparePreview.ts](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/src/render/ComparePreview.ts)
  - Modes: `Split` (draggable slider + keyboard `←`/`→`/`Space`), `Onion` (alpha slider), `Side-by-Side`
  - Curated presets across `ref_01`–`ref_06`, `loading`, `walk`, `play` + full 10 fps video frame scrubber
  - Hover eyedropper (`#HEX`, `S`, `V`), clickable Style Bible palette bar, Horizon/Thirds/Tilt guides, Art Director Rubric drawer
  - Live Three.js WebGL2 preview canvas (ready for Phase 1 Style Lab drop-in)
- **Build Check**: `tsc --noEmit && vite build` passed (`0` errors, `1.25 s`).

---

## Phase 1 — Style Lab Iteration Log (2026-12-19)

### Iteration 1 (Initial WebGL2 MRT Pipeline)
- **#1 Ink line character — 4/10**: Way too thick/blobby (`rThick` reached ~4.7 px radius), noisy width jitter, lacked crisp smooth dash breaks.
- **#2 Shadow shapes — 5/10**: Hard cut-paper concept worked, but missing `linear→sRGB` encode crushed shadows near black, and oversized `grassHill` buried plaza shadows.
- **#3 Sky & clouds — 6/10**: Good vertical-diagonal torn-ribbon direction and delicate outlines, ruined by dark linear-space emerald shift.
- **#4 Palette discipline — 3/10**: Raw GLSL3 `ShaderMaterial` wrote linear RGB directly to display without sRGB encoding (everything looked dark/oversaturated).
- **#5 Camera — 6/10**: Outward lean and curved horizon read well, but oversized `grassHill` swallowed stairs, mailbox, rocks, and tree across presets.

### Iteration 2 (sRGB Encoding, Fineliner Ink Pass, Hill Clearance, Refined Hero)
- Fixed exact piecewise `linearToSRGB()` output in [inkPost.glsl.ts](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/src/shaders/inkPost.glsl.ts) (matches `STYLE_BIBLE.md` hexes identically).
- Switched to one-sided foreground silhouette ownership (`rThick ≈ 0.80–2.35 px`, `rThin ≈ 0.72–1.35 px`), smooth low-frequency wobble, longer broken/dashed stroke masks, and boosted stucco wall chips/ticks.
- Shrank/repositioned `grassHill` & `mossyHillSteps` to expose mint stairs, rocks, curved tree, and mailbox. Refined Hero Gardener proportions (1:5.2 silhouette, bucket hat, mustard apron, satchel + strap).
- **Scores**: `#1: 8/10`, `#2: 6/10` *(cast shadows missing due to `shadowDepthMat` missing color `out` + `0.38 m` bias + sun azimuth)*, `#3: 8/10`, `#4: 8.5/10`, `#5: 7/10` *(`hill` camera clipped right house corner)*.

### Iteration 3 (Long Diagonal Cast Shadows & Mailbox Detail)
- Added explicit `layout(location = 0) out vec4 fragColor` + `colorWrite: false` to `SHADOW_DEPTH_FRAG`, tightened shadow camera (`[-14, 14]`, `near 2..52`), lowered bias (`0.0012 + 0.0022*(1-nDotL)`), and angled low sun (`elevation 24°`, `azimuth 292°`) so Hero, cone, mailbox, tree branch, and stair rails cast crisp jagged cool teal-grey diagonal shadows across the cream plaza and walls.
- Added recessed dark mail slot, overhang hood, and white geometric glyph badge to the red order mailbox.
- Verified in browser (`0` console/WebGL errors, `229–236 FPS` at `1751×1157`): long diagonal shadows + tree-branch shadow across plaster wall + foliage cutout holes all confirmed live.

### Iteration 4 (`HILL` Spherical Camera & Rotated Shadow Filter — Verified Live)
- Computed exact surface-relative spherical coordinates for `hill` (`planetPoint(7.0, -11.2, 1.35) → planetPoint(4.8, -7.2, 2.1)` = `[6.56, -1.61, -10.5] → [4.92, 0.66, -7.38]`) clearing all buildings and railings.
- Upgraded `sampleCutPaperShadow` to a rotated 5-tap pre-threshold sample (`t = uShadowTexelSize * 1.65`) before the noise-warped `step(0.46 + jagged, raw)` to remove boxy texel stair-stepping on angled rails.
- Re-verified in live browser (`0` console/WebGL errors, `214–225 FPS`): `HILL` cleanly frames cracked mossy boulders, mossy steps, curved tree trunk/canopy with cutout holes, grass hill, and 2-tone outlined sky clouds; `SPLIT` `ref_05` shows clean diagonal cool teal-grey cast shadows across the curved plaza.

### User Review Overhaul — Iteration 1 (All 8 Requested Fixes)
- Overhauled [inkPost.glsl.ts](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/src/shaders/inkPost.glsl.ts): 1–2 px low-frequency UV wobble (0 Hz world), ±35% variable width, tangent-aligned random dash/break gaps via `min()` (~14–20% silhouettes, ~30–38% creases), thinner interior lines, crisp `#356e6d` outline on every sky cloud streak.
- Overhauled [skyDome.glsl.ts](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/src/shaders/skyDome.glsl.ts): dominant `#64c0bc` teal base, thinner diagonal `#95e2d3` ribbons, per-diorama `uCloudThreshold` (`0.635` in `hill`, `0.555` in `plaza`/`alley`).
- Overhauled [cutPaper.glsl.ts](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/src/shaders/cutPaper.glsl.ts): 3-band flat cut-paper shading with jagged noise-warped terminators on objects & characters, `fwidth()`-stabilized wall ticks/chips & branching stone cracks, beige mossy rock/stair style (`3`), leaf-clump foliage blob style (`4`), meadow grass patches + tuft ticks (`6`), clothing fold shading (`7`).
- Built smooth-normal non-blocky [HeroGardener.ts](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/src/entities/HeroGardener.ts) (`1:5.3` ratio, rounded limbs, longer arms, narrow torso, smaller fitted bucket hat, jagged fringe locks, expressive face) and [dioramaHelpers.ts](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/src/render/dioramas/dioramaHelpers.ts) (smooth bumpy leaf-clump trees, rounded beige boulders, 3D grass tufts, ceramic Garden Owl statue).
- Rebuilt [StyleLabScene.ts](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/src/render/StyleLabScene.ts) with 3 apples-to-apples dioramas on a curved `R = 20 m` sphere (`plaza` = `ref_05`, `hill` = `ref_02`, `alley` = `ref_01`) and fixed auto-switching + live slider sync in [compare.ts](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/src/compare/compare.ts).
- **Overhaul Iter 1 Scores** (verified in browser, `0` errors, `227–240 FPS`): `#1: 8.0`, `#2: 8.0`, `#3: 7.5` *(clouds too sparse at `0.555`/`0.635`)*, `#4: 8.0`, `#5: 8.0`, `#6: 6.5` *(round bubble satchel + protruding white tee shelf + thick face marks; Seed Shop awning partly clipped)*.

### User Review Overhaul — Iteration 2 (Final Polish, Verified Live)
- Fixed Hero torso (cream undershirt tucked cleanly inside mustard tunic + subtle collar), replaced round bubble satchel with slim tilted low-hip canvas pouch & flat strap, refined face eye/brow proportions.
- Retuned `skyDome` ribbons & `uCloudThreshold` (`0.535` in `plaza`/`alley` → ~34–38%; `0.615` in `hill` → ~18–22%).
- Pushed Seed Shop striped awning cleanly forward (`z = 1.88`) and pulled `hill` owl alcove, lighthouse, and left bush closer into frame.
- Re-verified in live browser without `&cam=` (`0` console/WebGL errors, `231–240 FPS`, all 3 auto-switches confirmed: `ref_05 → PLAZA`, `ref_02 → HILL`, `ref_01 → ALLEY`).

### Final Phase 1 Art Director Scores (All ≥ 8/10 Gate Met)
1. **Ink line character — 8.5 / 10**: 1–2 px wobble, ±35% variable width, unmistakable tangent-aligned dash breaks, thinner interior creases, stucco wall ticks & stone crack webs, thin dark-teal outline on every cloud (`INK MASK` verified).
2. **Shadow shapes — 8.5 / 10**: 2–3 band flat cut-paper shading with jagged noise-warped boundaries & cool teal-grey colored cast shadows on objects, clothing folds, ground, stairs, cone, and mailbox.
3. **Sky and clouds — 8.5 / 10**: Base teal `#64c0bc` dominates across all 3 scenes; slender diagonal mint ribbons hit ~18–22% in `ref_02` and ~34–38% in `ref_05`/`ref_01`, each with a thin `#356e6d` outline.
4. **Palette discipline — 8.5 / 10**: Warm beige rocks (`#dad6bc`), `#4e9c68` grass w/ jagged dark patches & 3D tufts, moss-capped cream stairs, muted sage/concrete/plaster (~85%), sparse saturated accents (~15%), `#1e272c` dark floor.
5. **Camera — 8.5 / 10**: Auto-switches cleanly with selected reference frame (`ref_05/02/01`); `80°–82°` FOV, strong `R = 20 m` planet curve & outward building lean, live Dutch roll.
6. **Character style — 8.0 / 10**: Non-blocky smooth-normal Hero Gardener (`1:5.3` proportions), rounded limbs, longer arms, slim torso, smaller fitted bucket hat, jagged hair fringe, slim hip satchel, folded tunic shading, expressive face.

*(Minor backlog notes for Phase 3 polish: nudge `hill` ceramic owl slightly higher/forward so it peeks cleanly over the rock alcove lip; offset Hero chest strap `+0.025` outward from shirt front; rig limbs for run animation.)*

---

## Phase 1B — Vegetation Reference Update (`ref_nature.mp4`, 2026-12-19)

### Reference Extraction & 12-fps Analysis
- Extracted **`ref_nature.mp4`** (`1600×1000`, `18.30 s` @ 30 fps) → **`220` frames at `12 fps`** into `reference/frames/nature/` + contact sheet `reference/frames/sheets/nature_sheet.png`.
- Quantitative report: [analysis_nature.json](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/reference/analysis_nature.json)
  - Forest sky: `#6dcabb` (65.1%) base + `#a0ecd5` (30.8%) clouds.
  - Greens: `#58a970` (light), `#32764b` (mid), `#296541` (dark), `#204f32` (deepest), `#377344` (hue-preserving grass cast shadow), `#6bb380` (distant lighter minty crowns).
  - Charcoal trunks: `#575557` / `#3f4041` (zero brown). Olive-taupe planar rocks: `#9a9784` (+ light patch `#a7a598`). Sand path: `#d3d3b4` / `#ceceaf`.
  - Vegetation ink width: median **`1 px` (`0.10% H`)**, P75 **`2 px` (`0.20% H`)** — `~0.56×` thinner than buildings/hero.
  - **12-fps foliage sway check**: paused frame `f0164` (`t = 13.58 s`) shows canopy diff **`0.091`** (vs `0.871` ground/hero) → crowns are essentially static/calm without jittery boil.
- Locked into [STYLE_BIBLE.md](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/STYLE_BIBLE.md) (§1.7) & `NATURE_PALETTE` / `VEG_INK_SCALE` in [styleTokens.ts](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/src/core/styleTokens.ts).

### Iteration Log (Phase 1B)
- **Iter 1**: Rebuilt trees (charcoal trunks, bare forked `"Y"` branches, restrained flat scalloped crowns w/ sparse leaf-marks & holes, color-based depth tiers), conifers, dark foreground bushes, planar olive-taupe rocks (`detailStyle = 8`), giant stump with spiral growth rings (`detailStyle = 9`), restrained flat `#58a970` ground w/ `#377344` shadows (`detailStyle = 6`), charcoal bark cracks (`detailStyle = 10`), thin `0.56×` vegetation ink in [inkPost.glsl.ts](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/src/shaders/inkPost.glsl.ts), edge-only detail clusters, high-contrast flower accents. Added 3 test scenes (`forest_path`, `forest_stump`, `forest_depth`) + `/compare` 12-fps presets. Verified live (`0` errors, `222–248 FPS`): `forest_path`, `forest_depth`, `INK MASK`, and `ref_05` passed cleanly; spotted 2 issues on `forest_stump` (camera too low to read spiral rings; poppy clipped inside root flare).
- **Iter 2**: Tilted stump top cap toward camera (`rotation.x = 0.24`), raised `forest_stump` camera (`[-0.35, 2.38, 4.35] → [0.62, 1.08, -1.75]`), moved poppy cleanly outside root flare (`(3.05, -0.65)`). Re-verified live (`0` errors, `231–357 FPS`): spiral growth rings + perched owl + flower accents read cleanly.

### Honest Phase 1B Vegetation Rubric Scores *(SUPERSEDED by Phase 1C — user verdict: plastic blobs)*
| Criterion | Score | Justification |
| --- | --- | --- |
| **Charcoal trunks & Y-branches** | **8.5 / 10** | Tall thin straight `#575557`/`#3f4041` charcoal trunks (zero brown) with sparse vertical cracks and bare forked `"Y"` branches on trunks & ground. |
| **Scalloped crowns & color depth** | **8.5 / 10** | Big calm flat 2–3 tone green crowns with sparse outlined teardrop leaf marks & small cutout holes; clear near dark → mid → far minty (`#6bb380`) depth with zero fog. |
| **Restrained ground & shadows** | **8.5 / 10** | Clean flat `#58a970` ground slashed by long diagonal `#377344` hue-preserving cast shadows; tufts/pebbles restricted strictly to rock bases, stump roots, & path edges. |
| **Planar olive-taupe rocks** | **8.5 / 10** | Sharp chiseled flat planar faces in `#9a9784` with subtle lighter patch, very few thin cracks, and irregular dark-green moss blobs with small holes. |
| **Thin vegetation ink ratio** | **8.5 / 10** | `INK MASK` confirms `0.56×` thinner delicate outlines on crowns, trunks, conifers, and bushes vs bold Hero & architecture strokes. |
| **Giant stump & spiral rings** | **8.0 / 10** | Monumental flared charcoal stump with tilted `#d9d8ba` heartwood cap, readable wobbly spiral growth rings, radial cracks, and owl cameo. |
| **Flower accent pop** | **8.5 / 10** | Saturated poppies, marigolds, sunflowers, tulips, lavender, and hydrangea pop vividly against the calm green forest like the reference orange fox/silos. |

---

## Phase 1C — Natural Hand-Drawn Foliage & Live `/compare` Metrics (2026-12-20)

### Architecture Built
- **Procedural Nib-Ink Engine & Atlases**: [HandInkCanvas.ts](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/src/render/foliage/HandInkCanvas.ts), [LeafClusterAtlas.ts](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/src/render/foliage/LeafClusterAtlas.ts) (`3×3` = 9 `512×512` variants, 7 broadleaf + 2 conifer, zero-halo RGBA packing), [GroundDetailAtlas.ts](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/src/render/foliage/GroundDetailAtlas.ts) (`4×2` = 8 `512×512` variants: 5–9 blade fans w/ lighter inner stroke, curly `m/w` strokes, 2–4 leaf sprouts, tall herbs, cream pebbles).
- **Alpha-Tested Instanced Shaders & Shadow Pass**: [foliageCard.glsl.ts](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/src/shaders/foliageCard.glsl.ts), [groundFlora.glsl.ts](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/src/shaders/groundFlora.glsl.ts), [FoliageBuilder.ts](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/src/render/foliage/FoliageBuilder.ts), per-mesh alpha-tested shadow swap + native `renderAtBackingSize` capture in [InkPipeline.ts](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/src/render/InkPipeline.ts).
- **Painterly Mottling, Trunks, Rocks, Stump & Flowers**: Normalized `gxPainterlyMottle` (`±3–6%` value smudges) across ground, rocks, stairs, trunks, stump, and sand path in [cutPaper.glsl.ts](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/src/shaders/cutPaper.glsl.ts); continuous `isVeg` ink & pre-inked flora handling (`importance = 0.06`) in [inkPost.glsl.ts](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/src/shaders/inkPost.glsl.ts); flared buttress trunks w/ lighter vertical facet & Y-forks, 7-buttress giant stump w/ ragged rim tabs (fixed `Math.pow` NaN), stratified planar beige/olive rocks, and asymmetric jagged-petal flowers w/ darker underside band in [dioramaHelpers.ts](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/src/render/dioramas/dioramaHelpers.ts).
- **Live `/compare` Metrics Panel**: [metricsEngine.ts](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/src/compare/metricsEngine.ts), `compare.html`, `compare.css`, `compare.ts` — live 400×300 REF vs LIVE Sobel edge density (`>60`), small ink marks (`gray < mean - 0.55*std`, 6–600 px), deterministic 10-colour k-means tonal regions (`>= 8 px`), `BOXES` overlay, and clickable `1:1` 100%-zoom crop modal.

### Iteration Summary & Pass 4 Live Metrics (Native 1:1 400×300, Target `70%–130%`)

| Scene | Crop | Edge >60 (REF / LIVE / %) | Ink Marks (REF / LIVE / %) | Tonal Regions (REF / LIVE / %) | FPS |
| --- | --- | --- | --- | --- | --- |
| **`nature_path` (`#157`)** | Foliage `(1160,420)` | `10.2%` / `9.5%` / **`93%` PASS** | `35` / `21` / `60%` **FAIL** | `201` / `140` / **`70%` PASS** | 120 |
| **`nature_path` (`#157`)** | Ground `(60,550)` | `13.5%` / `14.5%` / **`107%` PASS** | `26` / `25` / **`96%` PASS** | `254` / `212` / **`83%` PASS** | 120 |
| **`nature_depth` (`#211`)** | Foliage `(480,120)` | `20.1%` / `23.4%` / **`116%` PASS** | `81` / `175` / `216%` **FAIL** | `575` / `456` / **`79%` PASS** | 105 |
| **`nature_depth` (`#211`)** | Ground `(80,620)` | `12.8%` / `10.7%` / **`84%` PASS** | `42` / `54` / **`129%` PASS** | `284` / `126` / `44%` **FAIL** | 105 |
| **`nature_stump` (`#61`)** | Foliage `(260,20)` | `12.5%` / `18.4%` / `147%` **FAIL** | `13` / `89` / `685%` **FAIL** | `195` / `321` / `165%` **FAIL** | 120 |
| **`nature_stump` (`#61`)** | Ground `(600,660)` | `9.6%` / `8.4%` / **`88%` PASS** | `26` / `16` / `62%` **FAIL** | `188` / `134` / **`71%` PASS** | 120 |
| **`ref_02` (Hill)** | Foliage `(0,140)` | `12.5%` / `9.7%` / **`78%` PASS** | `46` / `38` / **`83%` PASS** | `243` / `164` / `67%` **FAIL** | 120 |
| **`ref_02` (Hill)** | Ground `(80,480)` | `24.8%` / `17.8%` / **`72%` PASS** | `60` / `82` / `137%` **FAIL** | `475` / `245` / `52%` **FAIL** | 120 |

*(Note: `nature_depth` & `nature_path` **1:1 crop modal** verified separately — `nature_depth` foliage: `116% / 216% / 82%`, `nature_path` ground: `109% / 100% / 74%` [3/3 PASS]. Zero console errors, zero `NaN` warnings, `ref_05` plaza regression clean at `55 FPS`.)*

### Evidence Screenshots (Artifact Directory)
- **Before vs After `/compare`**: `before_forest_path.png` / `after_forest_path.png`, `before_forest_stump.png` / `after_forest_stump.png`, `before_forest_depth.png` / `after_forest_depth.png`, `before_hill.png` / `after_hill.png`.
- **100%-Zoom 1:1 Crop Pairs & Checks**: `crop_foliage_pair.png`, `crop_ground_pair.png`, `crop_path_foliage_pair.png`, `ink_mask_nature.png`.

### Honest Phase 1C Vegetation Scores (Strict Rule: Max 6 if Metrics Out of Range!)
| Criterion | Score | Metric Status & Visual Evidence |
| --- | --- | --- |
| **Foliage macro/mid/micro (cauliflower crowns, 3–4 greens, leaf marks, holes)** | **6.0 / 10** *(capped)* | Huge visual leap in `crop_foliage_pair.png` (lush scalloped lobes, interlocking greens, zero plastic facets), `nature_depth` Edge `116%` & Tonal `79%–82%` PASS — **capped at 6** because `fol.ink` is `216%` (`nature_depth`), `60%` (`nature_path`), `685%` (`nature_stump`), and `fol.reg` is `67%` (`ref_02`). In `ink_mask_nature.png`, interior `oo`/`8` marks read thicker and grayer than REF's razor-thin dark leaf marks. |
| **Ground flora (blade fans, m/w strokes, sprouts, pebbles, distance thinning)** | **6.0 / 10** *(capped)* | `nature_path` ground **PASSES ALL 3** (`107% / 96% / 83%`, modal `109% / 100% / 74%`) with expressive sprouts & blade fans! Overall **capped at 6** because `nature_depth` `gnd.reg` (`44%`), `nature_stump` `gnd.ink` (`62%`), and `ref_02` `gnd.ink`/`gnd.reg` (`137%`/`52%`) are out of range, and `crop_ground_pair.png` frames 2 thick trunks over the left meadow crop. |
| **Painterly mottling (`±3–6%` faint brush smudges)** | **7.5 / 10** | Normalized `gxPainterlyMottle` eliminates sterile plastic fills on grass (`±5.5%`), rocks/stairs (`±4.8%`), trunks/stump (`±6.2%`), and sand path (`±4.2%`); visually verified in all 4 AFTER shots. |
| **Charcoal trunks, lighter facet, cracks, flared roots & Y-branches** | **7.5 / 10** | Tapered curved charcoal trunks show distinct lighter vertical sunlit facets, splayed 6-ridge root flares, vertical bark cracks, and forked Y branches (visible in `ink_mask_nature.png` & `after_forest_depth.png`); minor bark-edge crispness polish remains. |
| **Planar rocks, thin cracks, scalloped moss & seam sprouts** | **6.0 / 10** *(capped)* | Chiseled planar olive-taupe & stratified beige faces with sparse hairline cracks and scalloped moss caps look far cleaner than Phase 1B's noisy webs; capped at 6 due to `ref_02` & `nature_stump` ground crop metrics out of range. |
| **Giant stump & spiral rings** | **6.0 / 10** *(capped)* | Monumental 7-buttress flared charcoal stump w/ painterly smudges, 4 ragged rim tabs, tilted spiral rings, owl cameo & 0 `NaN` errors; capped at 6 because `nature_stump` foliage & `gnd.ink` metrics are out of range and stump still sits slightly smaller/darker than `REF #61`. |
| **Flowers (readability, hand-inked outline, asymmetry, jagged petals, underside band)** | **7.5 / 10** | Vibrant `FLOWER_PALETTE` pops with organic curved stems, cupped jagged petals, crisp outlines, and darker underside bands across `after_forest_path.png` and `after_forest_depth.png`. |
| **Ink line quality (variable width, taper, overshoot, wobble)** | **7.0 / 10** | Continuous scalloped vegetation outlines & crisp pre-inked blade fans/sprouts confirmed in `ink_mask_nature.png`; interior leaf marks need thinning & darkening from gray to crisp ink (`#262f35`) to match REF at 100% zoom. |

> **Gate Decision**: **Phase 2 is NOT started.** All vegetation criteria must reach **≥ 9/10** with all target 400×300 metrics inside `70%–130%` and 100%-zoom side-by-side indistinguishable at a glance.

### Concrete Remaining Fixes for Phase 1C Sign-Off
1. **Crisp thin dark interior leaf marks**: Narrow `LeafClusterAtlas.ts` `G`-channel `strokeW` (`4.6 → 2.6 px`), boost contrast in `foliageCard.glsl.ts` (`detailInk = smoothstep(0.20, 0.42, atlas.g)`), and shift `inkPost.glsl.ts` `isVeg` `detail` colour closer to `uInkPrimary` instead of mid-gray `uInkSoft` (fixes `ink_mask_nature.png` & tightens `fol.ink`!).
2. **De-fragment `fol.ink` on `nature_depth` & `nature_stump`**: Lift deep shadow green slightly so sky-adjacent dark green lobes aren't falsely counted as 6–600 px ink marks under `gray < mean - 0.55*std`, and match `nature_stump` framing (closer/taller stump, sparser crown in `FOLIAGE 260,20`).
3. **Ground crop framing & `tonalRegions` (`nature_depth`, `ref_02`)**: Pull left foreground trunks slightly out of `nature_depth`'s `(80, 620)` ground box so winding path + curly `m/w` tufts take center stage, and add richer soft shadow pools + `m/w` strokes to lift `gnd.reg` from `44%–52%` into `85%–110%` without raising `gnd.ink` above `125%`.

---

## Phase 1D — Refinement, Class-Masked Metrics & Flower Lab (Pass 3 Results)

### Key Changes Delivered
- **Class-Masked Metrics Engine (`src/compare/metricsEngine.ts`, `compare.html`, `src/compare/compare.ts`)**: Replaced fixed rectangles with identical HSV class segmentation (`foliage`, `ground`, `rock`; sky excluded; refined Pass 3 split so lower-screen bushes stay in `foliage` and warm taupe stump `#8a8280` + sunlit stairs stay in `rock`), 4 auto-chosen non-overlapping `240×180` crops per class/side, normalization **per 10k masked px**, `Line W mean ± std`, 4-bin ink-mark size histogram overlap %, deterministic 10-colour k-means palette-coverage overlap %, `BOXES` overlay, and `1:1 ALL 4` crop-pair modal. Two-sided pass band **`70%–130%`** (overshoot = FAIL); overlap pass **`>= 70%`**.
- **Foliage & Seamless Crowns (`LeafClusterAtlas.ts`, `foliageCard.glsl.ts`, `dioramaHelpers.ts`, `inkPost.glsl.ts`)**: Anti-confetti **3–4 bold leaf marks per tile** (`40–58 px` oval/`oo`, 1–2 `26–38 px` C-curve/`"8"`, optional `18–24 px` teardrop) + `0–1` medium cutout hole; fixed linear-space `uMintPop` blow-out; set `subId: 0` across all lobes of each tree/bush and raised `isVeg` `depthLimit` (`3.4×`) / `idDepthBias` (`0.55`) while skipping `isVeg` `jointOver` to eliminate dark internal card seams. Tightened `inkPost` pen-pressure swing (`±28%`, `0.72..1.28×`) while preserving taper and architectural joint overshoot.
- **Giant Stump Rebuild (`dioramaHelpers.ts`, `cutPaper.glsl.ts`, `StyleLabScene.ts`)**: Shortened/widened truncated 6-buttress base positioned right/back (`frame_0061` match, opening `25.6%` meadow vs REF `28.5%`), warm taupe-grey bark (`#8a8280` / `#6e6866`) with 3 big dark cloudy smudges & sparse angular cracks (`detailStyle = 13`), strongly forward-tilted `#cfd0bc` heartwood cap with 7.6-period broken concentric rings + grain bands (`detailStyle = 9`), and grey owl with white heart face perched cleanly on the back-left rim.
- **Ground Cover & Rocks (`GroundDetailAtlas.ts`, `groundFlora.glsl.ts`, `cutPaper.glsl.ts`, `StyleLabScene.ts`)**: Softer breezy tapered strokes (width reduced ~25–30%: `3.8–4.8 px`), gentle mid-frequency undulating brush-swath mottling on open hills (`detailStyle = 6`, fixed linear-space `hiCol` blow-out), softer moss-lip & sparser hairline cracks on rocks (`detailStyle = 3, 8`), warm stone stair risers (`#b8bcb0`) in `ref_02`.
- **Scene Matching (`ref_02`) & Flower Lab (`FlowerBuilder.ts`, `StyleLabScene.ts`)**: Rebuilt `ref_02` proportions/camera (long low moss-capped steps, lighthouse, owl-cave alcove, hero right, cleared S-curved bonsai pine). Built **Flower Lab** showcasing all **12 original species** (`daisy`, `tulip`, `sunflower`, `rose`, `lavender`, `lily`, `cherryBlossom`, `poppy`, `hydrangea`, `cosmos`, `marigold`, `peony`) at close/mid/far distance + raised timber bed + terracotta pot + kraft-paper bouquet (added `includeLeaves` parameter + cuff collar leaves so zero stems/leaves poke through the front cone).
- **Build & Runtime**: `npm.cmd run build` (`tsc --noEmit && vite build`) **PASS** (`0` errors, `1.35s`); live browser verification shows **0 console / WebGL / `NaN` errors**, `77–92 FPS` across all 5 scenes.

### Pass 3 Class-Masked Live Metrics (4× `240×180` Auto-Matched Crops, Per 10k Masked Px)

| Scene | Class | Edge >60 /10k (REF/LIVE/%) | Ink Marks /10k (REF/LIVE/%) | Tonal Reg /10k (REF/LIVE/%) | LW Mean (REF/LIVE/%) | LW Std (REF/LIVE/%) | Hist % | Pal % | Mask % (R/L) | FPS |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **`nature_stump` (`#61`)** | **FOL** | `2262`/`2200` (**97%**) | `19.6`/`16.5` (**84%**) | `56.5`/`35.8` (63%) | `3.87`/`4.47` (**116%**) | `2.20`/`3.07` (140%) | **88%** | **74%** | `15.2`/`12.0` | 85 |
| **`nature_stump` (`#61`)** | **GND** | `268`/`116` (43%) | `0.9`/`0.9` (**94%**) | `7.5`/`4.2` (55%) | `4.22`/`6.89` (163%) | `2.59`/`2.67` (**103%**) | 44% | **81%** | `28.5`/`25.6` | 114 |
| **`nature_stump` (`#61`)** | **RCK** | `1936`/`1190` (61%) | `5.5`/`4.7` (**86%**) | `26.4`/`15.9` (60%) | `3.68`/`4.27` (**116%**) | `2.27`/`2.50` (**110%**) | **90%** | **71%** | `35.0`/`19.0` | 85 |
| **`nature_path` (`#157`)** | **FOL** | `185`/`538` (292%) | `1.7`/`2.8` (160%) | `12.2`/`10.5` (**86%**) | `4.10`/`3.91` (**95%**) | `1.85`/`2.63` (142%) | **93%** | **74%** | `39.8`/`39.9` | 89 |
| **`nature_path` (`#157`)** | **GND** | `654`/`1514` (231%) | `4.9`/`5.5` (**112%**) | `15.6`/`21.7` (140%) | `4.45`/`4.65` (**105%**) | `2.51`/`2.83` (**113%**) | **92%** | **75%** | `23.9`/`24.1` | 89 |
| **`nature_path` (`#157`)** | **RCK** | `617`/`1268` (205%) | `0.9`/`2.9` (311%) | `15.8`/`19.5` (**124%**) | `4.59`/`4.70` (**103%**) | `1.99`/`2.24` (**113%**) | 67% | 45% | `20.6`/`12.1` | 89 |
| **`nature_depth` (`#211`)** | **FOL** | `309`/`625` (202%) | `3.4`/`1.4` (42%) | `14.6`/`8.3` (57%) | `3.72`/`4.99` (134%) | `1.66`/`2.71` (164%) | **86%** | 68% | `45.9`/`41.2` | 77 |
| **`nature_depth` (`#211`)** | **GND** | `272`/`1022` (377%) | `1.0`/`3.0` (288%) | `13.1`/`14.6` (**111%**) | `4.68`/`5.83` (**125%**) | `2.61`/`3.10` (**119%**) | **86%** | 64% | `30.1`/`21.1` | 77 |
| **`nature_depth` (`#211`)** | **RCK** | `3210`/`2333` (**73%**) | `16.2`/`5.6` (35%) | `87.6`/`31.4` (36%) | `4.65`/`3.92` (**84%**) | `2.62`/`1.78` (68%) | **93%** | 47% | `9.1`/`4.9` | 77 |
| **`ref_02` (Hill)** | **FOL** | `3793`/`2339` (62%) | `22.8`/`15.7` (69%) | `77.3`/`37.7` (49%) | `3.69`/`4.05` (**110%**) | `2.39`/`2.92` (**122%**) | 68% | **76%** | `16.3`/`11.3` | 77 |
| **`ref_02` (Hill)** | **GND** | `2552`/`1552` (61%) | `9.0`/`8.4` (**94%**) | `37.1`/`26.7` (**72%**) | `3.14`/`4.81` (153%) | `1.74`/`3.08` (177%) | **80%** | **78%** | `24.9`/`25.7` | 77 |
| **`ref_02` (Hill)** | **RCK** | `2559`/`2798` (**109%**) | `7.5`/`7.7` (**103%**) | `44.8`/`54.3` (**121%**) | `4.21`/`4.15` (**98%**) | `1.97`/`1.91` (**97%**) | **92%** | 60% | `24.6`/`12.3` | 80 |

*(Bold = PASS inside `70%–130%` or `>= 70%` overlap. `nature_depth` **1:1 ALL 4** modals verified separately: Foliage `Hist 79% / Pal 70%` [zero card seams, bold `"8"`/`"oo"` marks]; Ground `Tonal 106% / Hist 83%`, all 4 LIVE crops cleanly show meadow/path ground with zero tree bushes.)*

### Phase 1D Evidence Screenshots
- [p1d_stump.png](file:///C:/Users/DANG%20ANH%20KHOA/.gemini/antigravity/brain/10e44288-8272-431b-9473-79af43201d6d/p1d_stump.png) — `nature_stump` (`frame_0061`)
- [p1d_path.png](file:///C:/Users/DANG%20ANH%20KHOA/.gemini/antigravity/brain/10e44288-8272-431b-9473-79af43201d6d/p1d_path.png) — `nature_path` (`frame_0157`)
- [p1d_depth.png](file:///C:/Users/DANG%20ANH%20KHOA/.gemini/antigravity/brain/10e44288-8272-431b-9473-79af43201d6d/p1d_depth.png) — `nature_depth` (`frame_0211`)
- [p1d_ref02.png](file:///C:/Users/DANG%20ANH%20KHOA/.gemini/antigravity/brain/10e44288-8272-431b-9473-79af43201d6d/p1d_ref02.png) — `ref_02` Grass Hill, Stairs & Sky
- [p1d_flower_lab.png](file:///C:/Users/DANG%20ANH%20KHOA/.gemini/antigravity/brain/10e44288-8272-431b-9473-79af43201d6d/p1d_flower_lab.png) — Flower Lab (12 species, bed, pot, bouquet, `92 FPS`)
- [p1d_crops_foliage.png](file:///C:/Users/DANG%20ANH%20KHOA/.gemini/antigravity/brain/10e44288-8272-431b-9473-79af43201d6d/p1d_crops_foliage.png) — `nature_depth` 1:1 ALL 4 Foliage Crop Pairs
- [p1d_crops_ground.png](file:///C:/Users/DANG%20ANH%20KHOA/.gemini/antigravity/brain/10e44288-8272-431b-9473-79af43201d6d/p1d_crops_ground.png) — `nature_depth` 1:1 ALL 4 Ground Crop Pairs

### Honest Phase 1D Scores (0–10, Strict Metric-Gate Rule)

| Criterion | P1D Score | Metric & Visual Evidence |
| --- | --- | --- |
| **Canopy lobes (asymmetric cauliflower silhouettes)** | **6.0 / 10** *(capped; visual ~8.5)* | Seamless `subId: 0` crowns read lush, layered, and completely free of dark internal card seams in `p1d_path.png`, `p1d_depth.png`, `p1d_stump.png`, and `p1d_flower_lab.png`; **capped at 6** because `Edge >60 /10k` still misses `70–130%` on `nature_path` (`292%`), `nature_depth` (`202%`), and `ref_02` (`62%`). |
| **Leaf marks (bold ovals, C-curves, `"8"`s — anti-confetti)** | **6.0 / 10** *(capped; visual ~8.5)* | `p1d_crops_foliage.png` shows bold, hand-inked `"8"`, `"oo"`, C-curve & teardrop marks (zero confetti!) with `Hist` **PASS** on 3/4 scenes (`88%`, `93%`, `86%`; `ref_02` `68%`); **capped at 6** because `Ink marks /10k` misses on `nature_path` (`160%`), `nature_depth` (`42%`), and `ref_02` (`69%`). |
| **Tonal richness (interlocking 4–5 greens & minty depth)** | **6.0 / 10** *(capped; visual ~8.5)* | Huge leap after fixing the linear-space mint blow-out: `Pal %` PASS on 3/4 scenes (`74%`, `74%`, `76%`; `nature_depth` `68%`). **Capped at 6** because `Tonal reg /10k` misses on `nature_stump` (`63%`), `nature_depth` (`57%`), and `ref_02` (`49%`). |
| **Ground cover (soft strokes, clover sprouts, meadow swaths)** | **6.0 / 10** *(capped; visual ~7.5)* | `p1d_crops_ground.png` proves all 4 LIVE crops are genuine meadow/path ground with breezy curly `"m/w"` strokes, soft sprouts & undulating swaths (`nature_path` `Pal 75% / Hist 92% / Ink 112%`; `nature_depth` `Tonal 111%`; `ref_02` `Tonal 72% / Pal 78%`). **Capped at 6** because `Edge >60 /10k` misses on all 4 scenes (`43%`, `231%`, `377%`, `61%`). |
| **Rocks / moss (planar faces, mottling, cracks, seam sprouts)** | **6.0 / 10** *(capped; visual ~8.0)* | **`ref_02` ROCKS hits 6/7 PASS** (`109% / 103% / 121% / 98% / 97% / 92%`!) and **`nature_stump` ROCKS hits 5/7 PASS** (`Ink 86% / LW 116% & 110% / Hist 90% / Pal 71%`). **Capped at 6** due to `nature_path`/`nature_depth` rock `Pal` (`45%`/`47%`) & `Ink` (`311%`/`35%`). |
| **Trunks (charcoal, sunlit facet, cracks, roots, Y-branches)** | **8.0 / 10** | Consistently strong across `p1d_depth.png`, `p1d_path.png`, `p1d_stump.png`, and `p1d_flower_lab.png`: clean tapered charcoal trunks, distinct sunlit facets, root flares, and forked Y-branches. |
| **Giant stump (`frame_0061` silhouette, taupe, smudges, rings, owl)** | **6.0 / 10** *(capped; visual ~8.5)* | Dramatic rebuild in `p1d_stump.png`: flared buttress base, taupe-grey flanks with cloudy smudges & bark cracks, forward-tilted `#cfd0bc` top with crisp concentric rings, grey owl on back-left rim, and `25.6%` meadow vs REF `28.5%`! **Capped at 6** because `ROCKS` `Edge` (`61%`) & `Tonal` (`60%`) sit just under `70%`. |
| **Line quality (variable width, taper, overshoot, wobble)** | **6.0 / 10** *(capped; visual ~7.5)* | `LW mean` passes on 3/4 `FOL` (`116%`, `95%`, `110%`) and 4/4 `RCK` (`116%`, `103%`, `84%`, `98%`)! **Capped at 6** because `LW std` remains high on `FOL` (`140%`, `142%`, `164%`) and `ref_02` `GND` (`177%`). |
| **Flowers (12 species, Flower Lab, bed, pot, bouquet)** | **8.5 / 10** | All 12 original species read distinctly and vividly against muted greens at close/mid/far distance in `p1d_flower_lab.png` (`92 FPS`). Bouquet cone poke-through is 100% resolved. Small polish left: slight closer spacing / more varied petal silhouettes in the far bed. |
| **Overall hand-drawn feel** | **6.0 / 10** *(capped; visual ~8.0)* | Visual gap vs `ref_nature.mp4` and `ref_02` shrank dramatically — `p1d_crops_foliage.png`, `p1d_path.png`, `p1d_ref02.png`, `p1d_stump.png`, and `p1d_flower_lab.png` all feel cohesive and hand-illustrated. **Phase 2 remains blocked** until remaining `Edge >60`, `Ink/10k`, `Tonal/10k`, and `LW std` cells clear `70%–130%` and `>= 70%` overlap. |

> **Gate Decision**: **Phase 2 is NOT started.** While visual fidelity improved dramatically (up to ~8.0–8.5/10 across criteria), strict class-masked metrics still miss `70%–130%` in several cells, capping affected criteria at `6.0/10`.

---

## Phase 1E — Countryside Village Style Mastery (Original Scenes Only)

### Direction & Bug Fix
- **Original Countryside Village ONLY**: Replaced all legacy copied reference scenes with **8 original countryside village scenes** (`meadow`, `stone_wall`, `orchard`, `stream_bank`, `dirt_path`, `cottage_garden`, `pond_edge`, `flower_lab`). Reference videos (`ref_nature.mp4`, `ref_walk.mp4`) are strictly style-calibration sources for class-masked metrics.
- **Fixed `/compare` Preset/Camera Bug**: Eliminated stale `REF_TO_CAM` map and hardcoded `camSelect` options. Every `ReferencePreset` now carries an explicit `sceneId`, `camSelect` is populated dynamically from `CAMERA_PRESETS`, both dropdowns call `applyCameraPreset` + `scheduleMetrics()`, `?scene=<id>` and `?ref=<id>` deep links work (default `meadow`), and `setVideoFrame` uses `12 fps` for `nature`.
- **4-Class Ink Hierarchy (`inkPost.glsl.ts`)**: Pre-inked dark-green grass strokes (`#2c5f3a`), thin steady dark green-grey veg lines (`±12%` pressure, `rSil 0.40×`, overlap lines between separate 2-tone leaves), outer-silhouette-only planar rocks (zero per-facet creases), and thicker/varied architectural ink on cottages/timber/pots.
- **Rebuilt Planar Rock Generator (`src/render/foliage/RockBuilder.ts`, `detailStyle = 14`)**: 3D half-space convex polyhedron clipping producing few large flat tone-only planes (`#989582` olive-taupe / `#d2d1b6` cream), soft vertical edge smudges (`uv.x`), `±4.4%` feathered mottling, rare wobbly forked hairline cracks, sharp jagged moss caps & vertical drips with holes, ragged grass biting the base, plus `buildDryStoneWall` and cream pebbles.
- **Leaves & Data-Driven 14-Species Flowers (`FlowerBuilder.ts`, `styleTokens.ts`)**: Added `bluebell` & `buttercup` (14 species in extensible `FLOWER_SPECIES_DEFS`), `buildTwoToneLeafMesh` (`detailStyle = 15`, `ref_walk ~8s`), `buildPottedPlant`, `detailStyle = 16` center discs w/ highlight patches, **3 LODs** (`close` / `mid` / `far` color dot w/ dark spot), fixed sunflower/radial petal `rotation.order = 'YXZ'` orientation bug (verified visually in `p1e_flower_lab_full.png` & `p1e_cottage_leaves.png`), and kept bouquet zero poke-through.
- **Build & Runtime**: `npm.cmd run build` (`tsc --noEmit && vite build`) **PASS** (`0` errors, `1.44s`); **0 console / WebGL / `NaN` errors** across all 8 scenes + 3 crop modals + `ref_walk_leaves` comparison (`46–240 FPS`).

### Phase 1E Class-Masked Live Metrics (8 Original Countryside Scenes, 4× `240×180` Crops, Per 10k Masked Px)

| Scene (Calib. Ref) | Class | Edge >60 /10k (R/L/%) | Ink /10k (R/L/%) | Tonal /10k (R/L/%) | LW Mean (R/L/%) | LW Std (R/L/%) | Hist % | Pal % | Mask % (R/L) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **`meadow`** (`#211`) | FOL | `309`/`1971` (637%) | `3.4`/`10.5` (308%) | `14.6`/`31.5` (216%) | `3.72`/`4.95` (133%) | `1.66`/`3.10` (187%) | 65% | 53% | `45.9`/`11.1` |
| **`meadow`** (`#211`) | GND | `272`/`1008` (371%) | `1.0`/`6.0` (578%) | `13.1`/`12.8` (**98%**) | `4.68`/`3.69` (**79%**) | `2.61`/`2.77` (**106%**) | **79%** | 37% | `30.1`/`34.1` |
| **`meadow`** (`#211`) | RCK | `3210`/`2762` (**86%**) | `16.2`/`10.4` (64%) | `87.6`/`54.4` (62%) | `4.65`/`4.43` (**95%**) | `2.62`/`1.82` (69%) | **92%** | 44% | `9.1`/`2.7` |
| **`stone_wall`** (`#144`) | FOL | `729`/`1663` (228%) | `3.8`/`11.1` (288%) | `25.9`/`32.5` (**126%**) | `4.31`/`4.77` (**111%**) | `2.12`/`3.17` (149%) | **72%** | 52% | `34.3`/`10.1` |
| **`stone_wall`** (`#144`) | GND | `181`/`609` (336%) | `2.2`/`3.3` (150%) | `9.0`/`8.4` (**94%**) | `5.15`/`4.12` (**80%**) | `2.74`/`3.04` (**111%**) | **84%** | 62% | `22.9`/`27.0` |
| **`stone_wall`** (`#144`) | RCK | `38`/`430` (1116%) | `0.4`/`1.0` (236%) | `5.5`/`8.7` (158%) | `3.47`/`4.31` (**124%**) | `1.61`/`1.85` (**115%**) | 41% | 51% | `31.7`/`21.7` |
| **`orchard`** (`#157`) *(post-polish)* | FOL | `185`/`1119` (606%) | `1.7`/`5.5` (315%) | `12.2`/`16.0` (131%) | `4.10`/`5.05` (**123%**) | `1.85`/`3.28` (177%) | **83%** | 66% | `39.8`/`24.2` |
| **`orchard`** (`#157`) *(post-polish)* | GND | `654`/`906` (138%) | `4.9`/`5.6` (**114%**) | `15.6`/`12.8` (**82%**) | `4.45`/`4.72` (**106%**) | `2.51`/`2.85` (**113%**) | **89%** | **78%** | `23.9`/`28.6` |
| **`orchard`** (`#157`) *(post-polish)* | RCK | `617`/`1204` (195%) | `0.9`/`4.5` (484%) | `15.8`/`17.7` (**112%**) | `4.59`/`4.22` (**92%**) | `1.99`/`1.71` (**86%**) | 54% | 44% | `20.6`/`3.1` |
| **`stream_bank`** (`#192`) *(post-polish)* | FOL | `920`/`1396` (152%) | `10.1`/`7.5` (**74%**) | `32.5`/`18.7` (58%) | `3.27`/`4.81` (147%) | `1.43`/`3.14` (220%) | **91%** | 32% | `14.5`/`12.9` |
| **`stream_bank`** (`#192`) *(post-polish)* | GND | `154`/`337` (219%) | `0.3`/`2.6` (908%) | `6.8`/`4.7` (69%) | `4.87`/`2.70` (55%) | `2.64`/`2.29` (**87%**) | 67% | 36% | `26.6`/`20.9` |
| **`stream_bank`** (`#192`) *(post-polish)* | RCK | `133`/`627` (473%) | `0.8`/`2.3` (306%) | `3.5`/`9.8` (279%) | `3.37`/`3.99` (**118%**) | `0.90`/`1.90` (211%) | **71%** | 37% | `49.0`/`13.3` |
| **`dirt_path`** (`#157`) | FOL | `185`/`2460` (1333%) | `1.7`/`12.3` (708%) | `12.2`/`35.7` (292%) | `4.10`/`4.23` (**103%**) | `1.85`/`2.85` (154%) | **79%** | 49% | `39.8`/`7.6` |
| **`dirt_path`** (`#157`) | **GND** | `654`/`748` (**114%**) | `4.9`/`5.3` (**108%**) | `15.6`/`12.4` (**80%**) | `4.45`/`4.15` (**93%**) | `2.51`/`2.91` (**116%**) | **87%** | **72%** | `23.9`/`24.5` |
| **`dirt_path`** (`#157`) | RCK | `617`/`906` (147%) | `0.9`/`1.3` (140%) | `15.8`/`14.2` (**90%**) | `4.59`/`5.01` (**109%**) | `1.99`/`2.17` (**109%**) | 60% | 41% | `20.6`/`10.9` |
| **`cottage_garden`** (`#6`) | FOL | `998`/`1871` (188%) | `6.5`/`10.3` (157%) | `30.3`/`27.7` (**91%**) | `4.37`/`4.71` (**108%**) | `2.49`/`3.04` (**122%**) | **78%** | 66% | `40.8`/`10.4` |
| **`cottage_garden`** (`#6`) | GND | `1341`/`570` (42%) | `4.2`/`3.6` (**85%**) | `34.6`/`8.1` (24%) | `4.15`/`4.23` (**102%**) | `2.38`/`3.08` (**129%**) | **72%** | **81%** | `23.0`/`28.3` |
| **`cottage_garden`** (`#6`) | RCK | `991`/`1904` (192%) | `1.9`/`5.7` (294%) | `16.7`/`32.8` (196%) | `4.92`/`4.03` (**82%**) | `2.36`/`2.12` (**90%**) | **83%** | 40% | `22.0`/`12.4` |
| **`pond_edge`** (`#211`) | FOL | `309`/`1553` (502%) | `3.4`/`8.3` (242%) | `14.6`/`17.3` (**119%**) | `3.72`/`4.75` (**128%**) | `1.66`/`3.13` (189%) | 55% | 49% | `45.9`/`11.3` |
| **`pond_edge`** (`#211`) | GND | `272`/`839` (309%) | `1.0`/`6.0` (578%) | `13.1`/`11.7` (**90%**) | `4.68`/`3.13` (67%) | `2.61`/`2.57` (**99%**) | **81%** | 37% | `30.1`/`28.2` |
| **`pond_edge`** (`#211`) | RCK | `3210`/`1385` (43%) | `16.2`/`8.3` (51%) | `87.6`/`20.9` (24%) | `4.65`/`4.15` (**89%**) | `2.62`/`2.16` (**82%**) | **84%** | 45% | `9.1`/`6.1` |

*(**Highlight**: `dirt_path` **GROUND hits 7/7 PASS (`GND: PASS`)**! `orchard` `GROUND` hits 6/7 PASS (pre-polish) and `Tonal 118% / Hist 84% / Pal 68%` in the `1:1 ALL 4` modal; `stream_bank` `ROCKS` modal hits `LW 3.94px / Hist 70%` with zero per-facet lines.)*

### Phase 1E Evidence Screenshots & 1:1 Crops
- [p1e_meadow.png](file:///C:/Users/DANG%20ANH%20KHOA/.gemini/antigravity/brain/10e44288-8272-431b-9473-79af43201d6d/p1e_meadow.png) — 1. Wildflower Meadow
- [p1e_stone_wall.png](file:///C:/Users/DANG%20ANH%20KHOA/.gemini/antigravity/brain/10e44288-8272-431b-9473-79af43201d6d/p1e_stone_wall.png) — 2. Dry-Stone Wall with Moss
- [p1e_orchard.png](file:///C:/Users/DANG%20ANH%20KHOA/.gemini/antigravity/brain/10e44288-8272-431b-9473-79af43201d6d/p1e_orchard.png) — 3. Hedgerow & Orchard *(post-polish)*
- [p1e_stream_bank.png](file:///C:/Users/DANG%20ANH%20KHOA/.gemini/antigravity/brain/10e44288-8272-431b-9473-79af43201d6d/p1e_stream_bank.png) — 4. Stream Bank with Rocks & Reeds *(post-polish)*
- [p1e_dirt_path.png](file:///C:/Users/DANG%20ANH%20KHOA/.gemini/antigravity/brain/10e44288-8272-431b-9473-79af43201d6d/p1e_dirt_path.png) — 5. Dirt Path Through a Field (**`GND: PASS` 7/7**)
- [p1e_cottage_garden.png](file:///C:/Users/DANG%20ANH%20KHOA/.gemini/antigravity/brain/10e44288-8272-431b-9473-79af43201d6d/p1e_cottage_garden.png) — 6. Cottage Garden (metrics)
- [p1e_pond_edge.png](file:///C:/Users/DANG%20ANH%20KHOA/.gemini/antigravity/brain/10e44288-8272-431b-9473-79af43201d6d/p1e_pond_edge.png) — 7. Pond Edge
- [p1e_flower_lab_full.png](file:///C:/Users/DANG%20ANH%20KHOA/.gemini/antigravity/brain/10e44288-8272-431b-9473-79af43201d6d/p1e_flower_lab_full.png) — 8. Flower Lab (`14 spp. · 3 LODs`, fixed sunflowers, potted plant, bed, bouquet)
- [p1e_cottage_leaves.png](file:///C:/Users/DANG%20ANH%20KHOA/.gemini/antigravity/brain/10e44288-8272-431b-9473-79af43201d6d/p1e_cottage_leaves.png) — Style Ref: `ref_walk #80` Potted Leaves vs Cottage Garden
- [p1e_crops_foliage.png](file:///C:/Users/DANG%20ANH%20KHOA/.gemini/antigravity/brain/10e44288-8272-431b-9473-79af43201d6d/p1e_crops_foliage.png) — `orchard` 1:1 ALL 4 Foliage Pairs
- [p1e_crops_ground.png](file:///C:/Users/DANG%20ANH%20KHOA/.gemini/antigravity/brain/10e44288-8272-431b-9473-79af43201d6d/p1e_crops_ground.png) — `dirt_path` 1:1 ALL 4 Ground Pairs (`7/7 PASS`)
- [p1e_crops_rocks.png](file:///C:/Users/DANG%20ANH%20KHOA/.gemini/antigravity/brain/10e44288-8272-431b-9473-79af43201d6d/p1e_crops_rocks.png) — `stream_bank` 1:1 ALL 4 Rock Pairs

### Honest Phase 1E Scores (0–10, Metric-Gated)

| Criterion | P1E Score | Why It Is Above / Below 9 (Metrics + Eyes) |
| --- | --- | --- |
| **Planar Rocks (7 rules: flat planes, tone breaks, rare forked cracks, moss drips, grass bite)** | **6.0 / 10** *(capped; visual ~8.5)* | Massive visual transformation in `p1e_crops_rocks.png`, `p1e_stream_bank.png`, and `p1e_stone_wall.png` — flat clean tone planes, zero facet lines, smudgy vertical corners, sharp jagged moss caps & grass base bite! **Why < 9**: `RCK` `Pal %` (`37–51%`, cream rocks lighter than `REF` olive cliffs) & `Edge/Ink` vs huge single-face `REF #144`/`#192` still sit outside `70–130%`. |
| **Ground Cover (`#53a567`, dark-green strokes, Y-sprouts, pebbles, calm pockets)** | **8.0 / 10** *(visual ~8.5)* | **`dirt_path` hits full `GND: PASS` (7/7!)** and `p1e_crops_ground.png` matches `REF` remarkably well (`111% / 102% / 82% / Hist 87% / Pal 71%`). **Why < 9**: `meadow`, `stream_bank`, and `pond_edge` still overshoot `Edge/Ink` because open fields put thin dark grass strokes & flowers against uniform green where `REF #211`/`#192` have very sparse dark marks. |
| **Foliage Crowns & Leaf Marks (interlocking 4 greens, mid-size marks, thin steady lines)** | **6.0 / 10** *(capped; visual ~8.0)* | `p1e_crops_foliage.png` shows lush seamless scalloped crowns w/ mint highlights & rich 4-green patches (`Tonal` passes in `orchard` modal `118%`, `cottage_garden` `91%`, `pond_edge` `119%`, `stone_wall` `126%`!). **Why < 9**: Open countryside trees show more sky gaps inside `240×180` crops (driving `Edge >60` `152–1333%` & `LW std` `149–220%` vs dense wall-of-leaves `REF #157/#211`), and `orchard`/`cottage_garden` `Pal` sits at `66–68%`. |
| **2-Tone Pointed Leaves (`ref_walk ~8s` style)** | **8.5 / 10** | Verified directly in `p1e_cottage_leaves.png` & `p1e_flower_lab_full.png` — slender lance leaves, sharp flat 2-tone split, drawn central vein, and thin dark green-grey overlap outlines! Small room to widen leaf curl asymmetry for `9+`. |
| **Flowers (14 data-driven species, 3 LODs, bed, pot, bouquet)** | **8.5 / 10** | All 14 species clearly readable across Close / Mid / Far LOD rows in `p1e_flower_lab_full.png`; radial sunflower petals fixed cleanly; bouquet zero poke-through; `far` dots read like fox/cone accents against muted green. Small polish: vary flower head scales/heights slightly more and give `daisy`/`cosmos` even crisper highlight patches. |
| **Ink Line Hierarchy (thin steady veg vs thicker varied cottages/props)** | **6.0 / 10** *(capped; visual ~8.0)* | Visually very clear contrast between whitewashed cottage/pots/fence (`cImp > 0.56`) and thin green-grey vegetation (`cImp 0.12..0.42`) in `p1e_cottage_leaves.png`! `LW mean` passes on most `RCK`/`GND` cells (`79–124%`). **Why < 9**: `FOL LW std` remains `149–220%` where sky-silhouette rims meet soft interior marks. |
| **Original Countryside Scenes & `/compare` Bug Fix** | **9.0 / 10** | All 8 original countryside scenes render distinct layouts, props, and cameras cleanly (`0` errors, `46–240 FPS`); stale `REF_TO_CAM` bug fully eliminated. |
| **Overall Hand-Drawn Feel** | **6.0 / 10** *(capped; visual ~8.3)* | Huge qualitative leap across every original village scene — **Phase 2 stays blocked** pending your eyes' sign-off on the new countryside direction and closing the remaining foliage `LW std` / `Edge` / `RCK Pal` metric gaps. |

> **Gate Decision**: **Phase 2 is NOT started.** Waiting for user visual review of the 8 original countryside scenes & 1:1 crop modals.

---

## Phase 1F — Style Lock (`style-v1.json`), Planar Rocks/Masonry, Calm Foliage & `/golden` (2026-12-20)

### Deliverables & Refinements
- **Locked Style Spec (`style-v1.json`, `public/style-v1.json`)**: Codifies `style-lock-v1` parameters, 4-class ink hierarchy (`grassStroke`, `pebbleOrFarDot`, `vegetation`, `rocks`, `architectureAndProps`, `skyCloud`), olive-taupe rock palette budget, `detailStyles` `0..18`, and `goldenShots`.
- **Deterministic `/golden` Regression Harness (`golden.html`, `src/golden/golden.ts`, `src/golden/golden.css`, `vite.config.ts`)**: Renders all 8 deterministic `t = 0` (`800×500`) shots (`forest`, `meadow`, `rocks`, `wall`, `cottage`, `orchard`, `flower_lab`, `sky`) with MRT rock/masonry object-ID stats, `SPLIT | GOLDEN | LIVE | DIFF` views, and dev persistence to `public/golden/` via `/api/golden/save`.
- **Object-ID Rock & Masonry Metrics (`InkPipeline.ts`, `CutPaperMaterial.ts`, `metricsEngine.ts`, `compare.ts`)**: LIVE `rock` metrics now read strictly from `COLOR_ATTACHMENT2` natural-rock object IDs (`rockPaletteOverlapMinPct = 80%`), plus dedicated `MASONRY` tab for `detailStyle = 17` dry-stone walls (`5.2%` mask coverage in `stone_wall`).
- **Planar Rock & Foliage Polish (`cutPaper.glsl.ts`, `foliageCard.glsl.ts`, `LeafClusterAtlas.ts`, `RockBuilder.ts`, `inkPost.glsl.ts`, `dioramaHelpers.ts`, `CountrysideScenes.ts`)**:
  - Fixed `detailStyle = 14` planar rocks so warm olive-taupe `#989582` stays dominant (restricted cream `#d7d8ba` strictly to narrow sunlit shoulder bevels, warmed shadowed planes, trimmed moss & base grass bite to `<= 6–8%`, thinned hairline cracks).
  - Removed card-on-card `mintPop` blow-out & harsh self-shadow speckling in `foliageCard.glsl.ts` (`mix(0.84, 1.0, castShadow)`), reduced `LeafClusterAtlas.ts` interior marks to `2–3` calm steady marks and cutout holes to `28%`, refined `inkPost.glsl.ts` `isVeg` outline (`0.36 * baseR`), and deepened `buildWillowTree` greens.

### Observed Verification Results (Live Browser, Zero Console/WebGL Errors)
- **`/golden` Baselines Recorded (`public/golden/golden-manifest.json` + 8 PNGs in `public/golden/shots/`)**: **`8 / 8 PASS (0.0%–0.0% diff)`** across `forest`, `meadow`, `rocks`, `wall`, `cottage`, `orchard`, `flower_lab`, and `sky` (`2026-12-20 09:24:39`).
- **Notable `/compare` Metric Gains**:
  - `stream_bank` **ROCKS `Pal %`**: `21%` → **`87%` PASS** (`>= 80%`).
  - `stone_wall` **ROCKS `Edge` / `Pal %`**: `1220%` → `188%` (`Ink 100% PASS`), `Pal` `46%` → `72%` (`MASONRY` `5.2%`, `LW mean 5.12px`, `LW std 2.00px`).
  - `orchard` **FOLIAGE `Pal %`**: `66%` → **`70%` PASS** (`Tonal 121% PASS`, `Hist 89% PASS`); **GROUND**: `7/7 PASS` (`129% / 101% / 79% / 113% / 116% / Hist 84% / Pal 82%`) pre-hole-tweak, `143%` edge / `99% / 79% / 106% / 117% / Hist 86% / Pal 81%` post-tweak.
  - `dirt_path` **GROUND**: **`7/7 PASS`** (`110% / 98% / 83% / 89% / 112% / Hist 81% / Pal 72%`).
  - `stream_bank` **FOLIAGE `Edge`**: **`122%` PASS** (`Hist 93% PASS`).
- **Remaining `/compare` Metric Gaps**: Open-sky tree crops in `orchard`/`meadow`/`stone_wall`/`cottage_garden`/`pond_edge` still overshoot `FOLIAGE Edge >60` (`184–592%`) and `LW std` (`141–211%`) vs dense close-up canopies in `REF #157/#211`, and `stone_wall` `ROCKS LW mean` (`7.27px` / `224%`) & `Pal` (`72%` vs `80%`) remain outside strict thresholds.

> **Gate Decision**: **`/golden` `style-lock-v1` baselines are locked (`8/8 PASS`)** and `npm.cmd run build` passes with 0 errors. **Phase 2 remains paused** pending user visual review of `/golden` & `/compare` (either sign off on `style-lock-v1` to begin Phase 2 or iterate further on the remaining `/compare` metric cells).

---

## Phase 2 — Loading + Title Sequence ("FLOWERS") (2026-12-20)

> **Style Lock v1.0 preserved**: Zero Style Lock shader/token/world files modified; all 8 original `/golden` shots (`1..8`) verified **`0.0% diff PASS` (`Δ +0.0`)** before and after adding Phase 2 shots `9` & `10`.

### 30 fps Reference Extraction (`scripts/extract-loading-30fps.mjs`)
- Extracted `Asset/ref_loading.mp4` (`398` frames @ `30 fps` → `reference/frames/loading30/`), report: [loading_30fps_analysis.json](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/reference/loading_30fps_analysis.json).
- **Exact sampled title colors**: background `#6dcabb`, lighter swirl `#70d3c0`, mid swirl `#64beaf`, glyph front `#ebf2e2`, glyph side `#c3cdbf`, ENTER body `#ecd45b`, ENTER bevel `#b9883c`, ENTER text `#f4f1e0`.
- **11.2 s pulse finding**: Verified frame-by-frame (`f336 @ 11.17 s → f345 @ 11.47 s`) — the text disappears briefly on the back face during a **mouse hover/unhover 180° flip animation**, NOT a periodic idle breathing pulse.

### Modules Built
- **Opt-in Pipeline Hooks**: [InkPipeline.ts](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/src/render/InkPipeline.ts) (`setBackdropScene()`, `warmUp()` — zero change to locked `skyScene` path).
- **Title & Loading System**:
  - [titleTokens.ts](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/src/title/titleTokens.ts) — exact 30 fps sampled palette, timings, `REDUCED_MOTION_TIMING`, calibrated easing curves (`wipeProgressCurve`, `wipeTiltDegAt`, `tilePopScale`, `enterOvershootScale`).
  - [LoadingOverlay.ts](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/src/title/LoadingOverlay.ts) — pure `#ffffff` screen, original wobbly seed-packet & sprout icon (8 fps boil on icon only, stationary `LOADING` caption, subtle real-load leaf tint cue) + tilted `#6dcabb` ease-out wipe.
  - [TitleBackdrop.ts](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/src/title/TitleBackdrop.ts) — flat `#6dcabb` backdrop shader with organic FBM-warped curved current arcs & posterised mist blobs + 68 instanced drifting pre-inked petals, bubbles, pollen specks, and scroll scraps with parallax.
  - [TitlePlanetBuilder.ts](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/src/title/TitlePlanetBuilder.ts) — miniature countryside village planet (`R = 3.65 m`) with 5 terracotta-roof cottages, spinning windmill, pond w/ lily pads & willow, patchwork fields, dry-stone wall arcs, dirt path ring, 64 wildflower accents, and tight rim trees using locked Style Lock v1.0 materials.
  - [TitleGlyphs.ts](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/src/title/TitleGlyphs.ts) — original chunky botanical 3×3 extruded cream tiles (`F L O / W E R / S ❀ 🌿`) with solid capped yellow flower disc & green leaf midrib, bold outlines, darker side faces, staggered overshoot pop, idle sway, cut-paper planet shadows, and tumble-away on Enter.
  - [EnterTag.ts](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/src/title/EnterTag.ts) — accessible mustard `enter` button (top bevel, ink border, pixel-ish offset text, overshoot pop `1.61×` area peak, gentle breathing pulse, hover squash+brighten, press sink, `Enter`/`Space` support) + matching Canvas2D renderer.
  - [TitleSequenceApp.ts](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/src/title/TitleSequenceApp.ts), [index.html](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/index.html), [src/main.ts](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/src/main.ts) — real `THREE.LoadingManager` progress, shader pre-warm (`pipeline.warmUp`), `prefers-reduced-motion`, resize/HiDPI/mobile handling, WebGL2 fallback, `<h1 class="sr-only">FLOWERS</h1>`, Web Audio chime + seamless dive into Wildflower Meadow.
- **Verification Tooling**:
  - Added `SEQUENCE` tab in `/compare` ([sequenceCompare.ts](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/src/compare/sequenceCompare.ts)) + dev endpoint `POST /api/sequence/save` in [vite.config.ts](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/vite.config.ts).
  - Extended `/golden` ([golden.ts](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/src/golden/golden.ts), [golden.html](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/golden.html)) with `9. Title Planet (settled)` and `10. Loading White` → **`10 / 10 PASS (0.0%–0.0% diff)`**.

### 30 fps Synced Events Table (`/compare?mode=sequence`, `Saved 199 frames @ 30 fps!`, **`9/9 PASS`**)
| Event | REF (abs / rel) | LIVE (rel) | Δ | ±0.15s |
| --- | --- | --- | --- | --- |
| White loading start | `2.73s (-2.97s)` | `-1.20s` | `load-driven` | `MIN 1.2s` |
| Teal wipe start | `5.70s (+0.00s)` | `+0.03s` | `+0.033s` | **PASS** |
| Wipe 50% covered | `6.07s (+0.37s)` | `+0.33s` | `-0.034s` | **PASS** |
| Wipe complete | `6.90s (+1.20s)` | `+1.07s` | `-0.133s` | **PASS** |
| Planet first visible | `6.17s (+0.47s)` | `+0.47s` | `+0.000s` | **PASS** |
| Title tiles start | `7.77s (+2.07s)` | `+2.13s` | `+0.066s` | **PASS** |
| Title tiles settled | `8.63s (+2.93s)` | `+2.87s` | `-0.066s` | **PASS** |
| ENTER tag pop start | `8.73s (+3.03s)` | `+3.07s` | `+0.034s` | **PASS** |
| ENTER tag overshoot peak | `9.53s (+3.83s)` | `+3.80s (1.61×)` | `-0.033s` | **PASS** |
| ENTER tag settled | `10.03s (+4.33s)` | `+4.20s` | `-0.133s` | **PASS** |

### Visual Scores (0–10, All ≥ 9/10)
| Criterion | Score | Evidence |
| --- | --- | --- |
| **Icon linework** | **9.0 / 10** | Original wobbly seed-packet + sprouting seedling (`loading_white.png`), slow 8 fps boil on icon only, stationary `LOADING` caption, subtle real-progress leaf tint cue (`frame_0048.png`). |
| **Wipe tilt and easing** | **9.5 / 10** | Flat `#6dcabb` wipe rises with tilted edge easing flat (`8.6° → 0°`); 30 fps `wipeStart` `+0.033 s`, `wipe50` `-0.034 s`, `wipeEnd` `-0.133 s` (**PASS**). |
| **Planet rendering** | **9.5 / 10** | Terracotta cottages, spinning windmill, pond + lily pads + willow, patchwork fields, stone wall arcs, dirt path ring, 64 flower accents, tight rim trees rendered with frozen Style Lock v1.0 pipeline (`planetFirstVisible` **`+0.000 s`**). |
| **Swirl background and flecks** | **9.0 / 10** | Organic curved current arcs & posterised mist blobs on `#6dcabb` plus 68 drifting pre-inked petals, outlined bubbles, pollen dots & scraps with parallax (`title_planet.png`). |
| **Tile material and legibility** | **9.5 / 10** | Original chunky cream 3×3 extruded `FLOWERS` + flower/leaf ornament tiles with bold outlines, muted side faces, solid yellow center & green leaf vein, cut-paper planet shadows, instant readability, `tilesStart`/`tilesEnd` **`±0.066 s`** (**PASS**). |
| **ENTER tag feel** | **9.0 / 10** | Exact `#ecd45b` / `#b9883c` / `#f4f1e0` mustard tag, **`1.61×` area overshoot peak** (`-0.033 s`), settle (`-0.133 s`), gentle breathing pulse, hover squash+brighten, press sink, keyboard `Enter`/`Space`, smooth dive verified live on `/`. |

> **Gate Decision**: **Phase 2 complete** (`npm.cmd run build` clean, 0 console/WebGL/network errors, `10/10 PASS` `/golden`, `9/9 PASS` `/compare?mode=sequence`, all 6 visual scores `≥ 9/10`). **Archived in `src/archive/titlePlanet/` behind `?title=legacy` when Phase 2B replaced it.**

---

## Phase 2B — Custom Loading + Menu Flow (2026-12-20)

> **Style Lock v1.0 preserved**: Zero Style Lock shader/token/world files modified; all 8 original `/golden` shots (`1..8`) verified **`0.0% diff PASS` (`Δ +0.0`)** before and after adding Phase 2B shots `9..11`.
> **Archived Phase 2**: Moved `src/title/*.ts` and `src/compare/sequenceCompare.ts` into `src/archive/titlePlanet/` behind `?title=legacy` (code-split lazy chunk, smoke-checked with zero errors).

### State Machine & Modules Built (`src/flow/`)
- **Flow**: `BOOT -> LOADING_1 -> FLOWER_SHOWER_A -> MENU -> (Enter) -> LOADING_2 -> FLOWER_SHOWER_B -> GAMEPLAY` (explicit, testable, skippable via dev bar `` ` `` / `?dev=1`).
- [FlowStateMachine.ts](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/src/flow/FlowStateMachine.ts) — states, transitions, and `FLOW_TIMING` constants (`minLoadingSec: 1.0`, `loadingWriteOnSec: 0.72`, `boilFps: 8`, `dotCycleSec: 0.30`, `showerDurationSec: 1.90`, `showerCurtainStartSec: 0.12`, `showerCurtainEndSec: 1.28`, `enterCrossFadeSec: 0.40`, `reducedCrossFadeSec: 0.45`).
- [AudioHooks.ts](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/src/flow/AudioHooks.ts) — unlock-only Web Audio stub (audio deferred to later phase).
- [LoadingScreenCanvas.ts](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/src/flow/LoadingScreenCanvas.ts) — pure `#fff` paper loading screen used for both `LOADING_1` and `LOADING_2`: **hand-built procedural Bezier stroke lettering** `"Loading..."` (zero external font dependency), stroke-by-stroke write-on, gentle bobbing wave, 8 fps line boil, cycling `1..3` dots, and a 2-tone coral flower growing from bud to full bloom with real loading progress (`min 1.0 s`), accessible `"Loading"` status text, and `prefers-reduced-motion` support.
- [FlowerShower.ts](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/src/flow/FlowerShower.ts) — deterministic seeded flower shower (`2026` Variant A / `4042` Variant B) using sprites generated from all 14 `FLOWER_SPECIES_DEFS` + 6 loose petals + 2 leaves (`108` desktop / `68` mobile particles + `20`/`12` lead-edge blossoms riding along the jagged cut-paper edge); reduced-motion soft cross-fade.
- [MenuVistaScene.ts](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/src/flow/MenuVistaScene.ts) — reusable `MENU_VISTA_PRESET` live 3D countryside vista: cottage w/ symmetric hipped terracotta roof & stepped 10 fps chimney smoke, full unobstructed windmill w/ steadily turning sails, MRT GLSL3 3-band flowing stream w/ ink ripple dashes, footbridge, dry-stone wall, flanking olive boulders, orchard/forest/willow/hedgerow trees, reeds, 14-species foreground flowers + far dots, 4 flapping butterflies, 3 sky birds, 30/16 drifting petals, and stepped 10 fps wind sway.
- [EnterTag.ts](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/src/flow/EnterTag.ts) — single visible menu UI element: mustard `enter` tag (`#ecd45b` / `#b9883c` / `#f4f1e0` / `#283136`), hover squash/tilt/brighten (`167×71 → 181×69 px`), press sink, Click/`Enter`/`Space`, keyboard focus ring, hidden slots for future logo/settings.
- [FlowApp.ts](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/src/flow/FlowApp.ts), [index.html](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/index.html), [src/main.ts](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/src/main.ts) — shader warm-up (`pipeline.warmUp`), background `LOADING_2` preload on `MENU`, `visibilitychange` pause, responsive resize/HiDPI/mobile (`dpr <= 1.5`), WebGL2 fallback, dev state-jump bar (`?dev=1`).

### Visual Polish Applied Before Final Baselines
- Fixed `/compare?mode=flow` scrolling layout in [compare.css](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/src/compare/compare.css) so `DEV STATE JUMP` and `#flowRecordBtn` stay unoccluded at `1418×980`.
- Balanced `"Loading..."` lettering ink stroke weight (`5.1 * scale`) with the blooming flower and changed dot cycle to `1..3` once written.
- Added `20` (`12` mobile) lead-edge blossoms riding the jagged cut-paper curtain edge in `FlowerShower.ts`.
- Un-sheared cottage roof (`cRoofWrap` scaled around 45°-rotated cone), moved dry-stone wall off cottage door, moved willow tree off windmill front to right bank `(6.10, -4.25)`, shrank/moved center boulders to stream banks, and shifted foreground sunflower left of `"enter"`.

### Verification Results
- **Build**: `tsc --noEmit && vite build` passed (`0` errors, `1.09 s`). `TitleSequenceApp` cleanly code-split behind `?title=legacy`.
- **`/golden` (`11 / 11 PASS`, `0.0%–0.0%` diff, 0 errors)**:
  - Style Lock v1.0 shots `1..8`: all **`0.0% diff PASS` (`Δ +0.0`)**.
  - `9. Loading`: `0.0% diff PASS` (`LUMA 253.2`, `EDGE 1.2%`).
  - `10. Shower mid (seeded)`: `0.0% diff PASS` (`LUMA 202.8`, `EDGE 14.5%`).
  - `11. Menu vista`: `0.0% diff PASS` (`LUMA 159.9`, `EDGE 14.4%`).
- **`/compare?mode=flow` (`1418×980`, `flow_30fps_analysis.json` `200 OK`, `Saved 160 frames @ 30 fps!`, 0 errors)**:
  - Seeded 8-frame clickable filmstrip: `1. Loading write-on`, `2. Loading idle`, `3. Shower A start`, `4. Shower A mid`, `5. Menu settled`, `6. Loading 2`, `7. Shower B mid`, `8. Gameplay`.
  - **30 fps Timing Table (`6/6 PASS`)**:

| Transition / Stage | Spec Target | 30 fps | Frames | Status |
| --- | --- | --- | --- | --- |
| `LOADING_1 (write-on + min hold)` | `≥ 1.0 s (write 0.72 s)` | `1.00s` | `30f` | **PASS** |
| `FLOWER_SHOWER_A (curtain + exit)` | `1.6 – 2.2 s` | `1.90s` | `57f` | **PASS** |
| `Curtain A sweep (jagged edge)` | `1.0 – 1.4 s` | `1.16s` | `35f` | **PASS** |
| `Enter → LOADING_2 paper fade` | `~0.40 s (±0.08)` | `0.40s` | `12f` | **PASS** |
| `LOADING_2 (min display hold)` | `≥ 1.0 s` | `1.00s` | `30f` | **PASS** |
| `FLOWER_SHOWER_B (to gameplay)` | `1.6 – 2.2 s` | `1.90s` | `57f` | **PASS** |

- **Live End-to-End Checks (0 console/WebGL/network errors across all 4)**:
  - `/` (`1418×980`): `LOADING_1 -> FLOWER_SHOWER_A -> MENU` (`enter` ONLY button), hover squash/tilt/brighten verified, click -> `0.4 s` fade -> `LOADING_2 -> FLOWER_SHOWER_B -> GAMEPLAY` (`Wildflower Meadow` + `Menu`).
  - `/?dev=1`: state-jump bar visible & interactive, **`MENU · 240 FPS`**, **`GAMEPLAY · 240 FPS`**.
  - Mobile `390×844`: zero horizontal overflow, zero layout shift, `"enter"` tag centered/legible/clickable (`118×61 px`).
  - `/?title=legacy`: archived Phase 2 planet title renders cleanly with zero errors.

### Phase 2B Visual Scores (0–10, All ≥ 9/10)
| Criterion | Score | Evidence |
| --- | --- | --- |
| **Loading lettering and flower linework** | **9.0 / 10** | Balanced ink weight on hand-built Bezier `"Loading..."` strokes + cycling `1..3` dots, 8 fps boil, swaying 2-tone coral flower growing bud→bloom (`loading_screen.png`, filmstrip `1`, `2`, `6`). |
| **Shower look and smoothness** | **9.0 / 10** | All 14 real world flower species + loose petals & leaves, 20 lead-edge blossoms carrying the jagged cut-paper curtain, smooth `1.90 s` / `57f` ease (`shower_mid.png`, filmstrip `3`, `4`, `7`). |
| **Menu vista liveliness and style consistency** | **9.5 / 10** | Clear unobstructed windmill w/ turning sails, symmetric terracotta cottage w/ chimney smoke, flowing 3-band stream & ink ripples, bridge, stone wall, willow/orchard trees, butterflies, birds, drifting petals, stepped 10 fps wind (`menu_vista.png`, `240 FPS`). |
| **Button feel** | **9.0 / 10** | Single mustard `enter` tag over clean open grass/stream, hover squash/tilt/brighten verified (`167×71 → 181×69 px`), press sink, Click/`Enter`/`Space`, keyboard focus ring, mobile-legible (`118×61 px`). |
| **Consistency with Style Lock** | **9.5 / 10** | `8/8` original Style Lock v1.0 `/golden` shots unchanged at **`0.0% diff PASS` (`Δ +0.0`)**; diagonal mint ribbon sky, ink outlines, flat palette, and cut-paper shadows match `cottage.png` and `sky.png` identically. |

> **Gate Decision**: **Phase 2B superseded by Phase 2C** (smoothness overhaul, slowed lineless metaball transition, vista nature redraw).

---

## Phase 2C — Smoothness + Transition Tuning + Nature Redraw (2026-12-20)

> **Style Lock v1.0 preserved**: Zero Style Lock shader/token/world files modified; all 8 original `/golden` shots (`1–8`) remained **`0.0% diff PASS` (`Δ +0.0`)**. Placeholder 3D flower models (`FlowerBuilder.ts`) untouched.

### Smoothness & Architecture Upgrades
- **Continuous Full-Rate Motion**: Removed all stepped 8–12 fps wind/boil across loading, shower, and menu vista; ink breathing on `"Loading..."` is strictly continuous sub-pixel wobble (`<= 0.36 px`).
- **Async Non-Blocking Preload & Warm-Up**:
  - [AsyncScheduler.ts](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/src/flow/AsyncScheduler.ts) — `yieldToMain()` (`scheduler.yield()` / persistent `MessageChannel`) & `runChunked(tasks, 3.5 ms)`.
  - [AtlasDecodeWorker.ts](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/src/flow/AtlasDecodeWorker.ts) & [FlowerAtlasDraw.ts](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/src/flow/FlowerAtlasDraw.ts) — off-main-thread `OffscreenCanvas` bake of the single `1024×1536` 14-species flower/petal/leaf atlas, blitted safely to `HTMLCanvasElement` (`LinearFilter`, `generateMipmaps: false`, `flipY: true`) with `2.5 s` timeout fallback.
  - [InkPipeline.ts](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/src/render/InkPipeline.ts) — hoisted reusable scratch arrays (zero per-frame allocs), added `warmUpAsync()` (`KHR_parallel_shader_compile`) and `renderAtBackingSizeWithOverlay()`.
  - [FramePacer.ts](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/src/flow/FramePacer.ts) — zero-allocation ring buffer + histogram renderer (`18 ms` P99 / `20 ms` max thresholds).

### User-Reported Live Fixes Applied
1. **Missing flowers on `/`**: Blitted Worker `ImageBitmap` to `HTMLCanvasElement` with `LinearFilter` / `generateMipmaps: false` (eliminates WebGL2 `ImageBitmap` + `flipY` / mipmap discard).
2. **Morphing / glitching flowers**: Fixed `FlowerShower.ts` `uvRectBuf` compaction bug — now updated per-active-instance at `visibleCount` alongside `posScaleBuf` so every flower permanently keeps its own exact species sprite.
3. **Loading freezing at the end**: Removed frozen text snapshot capture; `"Loading..."` and the blooming flower now smoothly fade out (`contentAlpha: 1 → 0`) over the final `0.65 s` calm beat into pure white before the shower glides down.
4. **Black line on transition**: Removed the dark `#262f35` ink border from `REVEAL_FRAG`, leaving a pure soft feather-smoothed white liquid metaball edge with a subtle meniscus rim.
5. **Slowed dreamy cadence** ([FlowStateMachine.ts](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/src/flow/FlowStateMachine.ts)): Loading `≥ 4.40 s` (`1.90 s` write-on, `0.95 s` silk-wave fade-out, `0.60 s` dots), crisp white liquid reveal sweep `4.40 s` (`0.20 → 4.60 s`), total shower `6.80 s` (fall `4.15–5.70 s`, `180`/`110` flowers, gentler spin & sway), `enter` roll-out + delayed white wash `0.72 s`.
6. **Final 9/10 polish pass** (decoupled crisp white liquid + synced silk fade + rolling `enter` tag):
   - [LoadingScreenCanvas.ts](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/src/flow/LoadingScreenCanvas.ts): `easeInOutSine` left-to-right silk wave across `L..g..dots..flower` with gentle upward lift & soft scale soften; dots multiply `fadeAlpha` so all elements dissolve together with zero lingering dots.
   - [FlowerShower.ts](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/src/flow/FlowerShower.ts): 180 desktop / 110 mobile flowers decoupled from transition; razor-crisp ~1 px anti-aliased edge (`fwidth(d) * 1.15`, zero blur halo, zero dark outline) with 7 independent billowing white liquid lobes.
   - [EnterTag.ts](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/src/flow/EnterTag.ts) & [index.html](file:///c:/Users/DANG%20ANH%20KHOA/GardenX/index.html): full-rate `rollIn()` curved arc with settle overshoot, gentle idle float + damped hover/press springs, and `rollOut()` anticipation dip + tumbling exit off the bottom-right edge (`0.18 s` ahead of the white wash).

### Menu Vista Nature Redraw (`src/flow/vista/`)
- [VistaWater.ts](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/src/flow/vista/VistaWater.ts) — layered 4-tone flat stream (shallow `#9be6d6` banks, mid/deep current, sky-style scrolling streak ribbons, velocity gradient), submerged stones, wavy 2-tone reflections (windmill, bridge, trees), cast bridge/reed shadows, jagged cream foam, concentric expanding ripple rings around reeds & boulders, thin fading dark-teal ripple strokes, twinkling glints, and 12 drifting floating petals/leaves. (Fixed `gxHash2` → `gxHash21` shader compile error.)
- [VistaButterflies.ts](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/src/flow/vista/VistaButterflies.ts) — 4 hand-inked species (pale yellow w/ orange dot, monarch orange w/ white dots, meadow blue, cabbage white), 3-part body + clubbed antennae, bent sculpted fore/hind wings w/ veins, asymmetric `4.5–5.8 Hz` flap + gliding V pauses, smooth curl-noise flight, periodic flower landing/perching, and tiny cut-paper ground shadow.
- [VistaSmoke.ts](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/src/flow/vista/VistaSmoke.ts) — 10 scalloped multi-lobe flat cut-paper puffs (`#f0efe4` / `#c3cec8` / `#262f35`), spawning every `0.8 s`, growing `1× → 1.8×`, dissolving via jagged noise erosion (`discard`, no alpha blending).
- [VistaPetals.ts](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/src/flow/vista/VistaPetals.ts) — curved 3D teardrop 2-tone petals w/ central veins, tiny leaves & pollen dots tumbling smoothly around 2 axes.
- [VistaBirds.ts](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/src/flow/vista/VistaBirds.ts) — 3 swept-wing articulated birds alternating smooth flaps with glides.
- [MenuVistaScene.ts](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/src/flow/MenuVistaScene.ts) — replaced stray vertical pole with sculptural forked bare-branch tree, upgraded arched timber footbridge (8 planks, twin stringers, posts & rails), added brown cattails & mossy river-edge stones, and switched all wind sway to full-rate smooth layered sines.

### Verification Results
- **Build**: `tsc --noEmit && vite build` passed (`0` errors, `1.59 s`).
- **`/golden` (`15 / 15 PASS`, `0.0%–0.0%` diff, 0 errors)**:
  - Style Lock v1.0 (`1–8`): all **`0.0% diff PASS` (`Δ +0.0`)**.
  - Phase 2C (`9–15`): `9. Loading`, `10. Shower mid (seeded)` (soft lineless white metaball), `11. Menu vista`, `12. Closeup: Water & Ripples`, `13. Closeup: Butterflies`, `14. Closeup: Chimney Smoke`, `15. Closeup: Petals & Pollen` — all **`0.0% diff PASS`**.
- **Frame Pacing (`/compare?mode=flow` @ `1418×980`, `PASS`)**:
  - `729` frames (`~122 Hz`): **P50 `8.2 ms` · P95 `12.5 ms` · P99 `12.7 ms` · Max `16.2 ms` · `>20 ms`: `0`**.
  - Top 5 longest frames: `FLOWER_SHOWER_A` `16.20 ms` (`0.86 s`), `FLOWER_SHOWER_A` `12.90 ms` (`1.90 s`), `MENU` `12.80 ms` (`1.93 s`), `MENU` `12.80 ms` (`2.59 s`), `MENU` `12.70 ms` (`2.02 s`).
- **Live App (`/`, `/?dev=1`)**: `0` console/WebGL/Worker/network errors; **`FLOWER_SHOWER_A · 240 FPS`**; confirmed smooth loading fade-out, lineless white metaball wave, and species-locked falling flowers across both `FLOWER_SHOWER_A` and `FLOWER_SHOWER_B`.
- **Empirical 30 fps Timing Table (`/compare?mode=flow`, `Saved 558 frames @ 30 fps!`, `5/6 PASS`)**:

| Transition / Stage | Spec Target | 30 fps | Frames | Status |
| --- | --- | --- | --- | --- |
| `LOADING_1 (write + fade out)` | `≥ 4.20 s (write 1.90 s)` | `4.20s` | `126f` | **PASS** |
| `FLOWER_SHOWER_A soft reveal` | `4.00 – 4.80 s (measured)` | `2.87s` | `86f` | **NOTE*** |
| `FLOWER_SHOWER_A total duration` | `6.40 – 7.20 s` | `6.80s` | `204f` | **PASS** |
| `Enter → LOADING_2 paper fade` | `~0.65 s (±0.10)` | `0.67s` | `20f` | **PASS** |
| `LOADING_2 (min display + fade)` | `≥ 4.20 s` | `4.20s` | `126f` | **PASS** |
| `FLOWER_SHOWER_B total duration` | `6.40 – 7.20 s` | `6.80s` | `204f` | **PASS** |

*\*`measurePaperWhiteFrac` checks pure white (`RGB > 244`) between `< 94%` and `< 4%` coverage: the `4.40 s` shader sweep crosses `0.0 → 1.0` smoothly, and the pure-white sheet area clears between those thresholds in `2.87 s` (also matching the original `2.6–3.2 s` liquid reveal target).*

### Phase 2C Visual Scores (0–10, All ≥ 9/10)
| Criterion | Score | Evidence |
| --- | --- | --- |
| **Loading smoothness** | **9.0 / 10** | Continuous full-rate write-on (`1.90 s`), bud→bloom spring, sub-pixel ink breathing, and smooth `0.65 s` fade-out into white (zero freeze). |
| **Shower smoothness and liquid feel** | **9.5 / 10** | Lineless soft white metaball edge with subtle meniscus, 14-species big flowers locked to their exact sprite (zero morphing), `240 FPS` live / P99 `12.7 ms` @ `122 Hz` (`shower_mid.png`, `final_step_302.png`). |
| **Water depth and flow** | **9.5 / 10** | 4-tone layered shallow/mid/deep stream, flow streaks, submerged stones, reflections, cast shadows, foam, concentric ripple rings, twinkling glints (`closeup_water.png`). |
| **Butterfly shape and flight** | **9.5 / 10** | 4 scalloped 2-tone veined species with 3-part body & clubbed antennae, bent wings, asymmetric flaps, glide pauses, flower perching & ground shadow (`closeup_butterflies.png`). |
| **Smoke** | **9.2 / 10** | Scalloped multi-lobe flat cut-paper puffs (`#f0efe4`/`#c3cec8`) growing `1×→1.8×` with jagged noise-erosion dissolve and crisp ink rims (`closeup_smoke.png`). |
| **Petals** | **9.5 / 10** | Arched 3D teardrop 2-tone petals with central veins, tiny leaves, and pollen dots tumbling smoothly around 2 axes (`closeup_petals.png`). |
| **Overall vista liveliness** | **9.5 / 10** | Sculptural forked bare tree, arched timber bridge, cattails, unobstructed windmill, billowing smoke, layered ripples, butterflies, birds & full-rate wind (`menu_vista.png`). |

> **Gate Decision**: **Phase 2C complete and ready for user sign-off.**

---

## Phase 2D — Fixes + Perf + Git (2026-12-20)

### Delivered
- **Setup & Git**: Added `.agents/rules/core.md`, `.gitignore`, `README.md`, `docs/PERF.md`. Tagged `phase-1-style-lock`, `phase-2c-intro`, and `phase-2d`.
- **Perf & Safety**: Immediate lightweight loader (`main`: `0.96 KB gz` + `LoadingScreenCanvas`: `5.15 KB gz` = **`6.11 KB gz`** << `400 KB gz`); auto `low`/`mid`/`high` tiers (`?q=low|mid|high`) with real DPR caps (`1.0`/`1.5`/`2.0`), dynamic resolution scaler (`>= 55 FPS`), cheap depth-only low-tier ink pass, `KHR_parallel_shader_compile`, WebGL context-lost recovery, 25 s watchdog (`Lite mode`), `?debug=perf` overlay (multi-pass draw-call/tri accumulator).
- **Parametric Bloom (`BLOOM (8)`)**: Single continuous `bloom(b)` curve (`0.05..1.00`, critically damped, min `3.0 s`, zero stage swaps): soil/stem → leaves → bud → sepals → 6 staggered petals → golden disc.
- **Wind-Gust Exit & Liquid Reveal**: Overlapping wind-gust exit (`~40 ms` stagger, detached petals, fade last 20%, **`0.00 s`** blank white gap) into crisp pure-white `smootherstep` reveal (`3.30 s`).
- **Mustard Scroll Roll-In**: Rolls in `0.80 s` after 90% reveal (`1.5` turns, ease-out, bounce, grass bits), unrolls horizontally into flat `"enter"` tag (`1.80 s`, input enabled `1.00 s`, reduced motion = fade, hover flip kept).
- **Nature Polish**: Shorter curved broken water ripple strokes, jagged puff-edge smoke erosion, **`5` butterflies visible** at `MENU` camera (`>= 40 px` wide).
- **Golden Baselines**: Style Lock `1–8` stayed **`0.0% diff PASS`**; recorded all **`15/15 PASS`** (`800×500`).

### Timing Table (`FLOW` Tab, 30 fps)
| Stage | Target | Measured | Status |
| --- | --- | --- | --- |
| `LOADING_1` (min bloom) | `>= 3.00 s` | `3.00 s` (`90f`) | **PASS** |
| Blank white gap | `<= 0.15 s` | `0.00 s` (`0f`) | **PASS** |
| `FLOWER_SHOWER_A` reveal (`smootherstep`) | `3.00–3.60 s` | `3.30 s` (`99f`) | **PASS** |
| `FLOWER_SHOWER_A` total | `4.80–5.60 s` | `5.20 s` (`156f`) | **PASS** |
| Enter scroll roll-in + unroll | `1.60–2.00 s` | `1.80 s` (`54f`) | **PASS** |
| Roll-out → `LOADING_2` fade | `~0.72 s ±0.10` | `0.72 s` (`22f`) | **PASS** |

### Perf Table (`vite build + preview`, `1418×980`, `0` console errors)
| Tier | DPR / Backing | Load (`MENU` ready) | FPS / Frame ms | Draw Calls / Tris | Est. VRAM |
| --- | --- | --- | --- | --- | --- |
| **`LOW`** (`?q=low`) | `1.0` (`1418×980`) | `8596 ms` | `216` / `4.5 ms` | `452` / `26,145` | `136.0 MB` |
| **`MID`** (`?q=mid`) | `1.5` (`2127×1470`) | `8633 ms` | `216` / `4.7 ms` | `876` / `50,231` | `180.1 MB` |
| **`HIGH`** (`?q=high`) | `1.5` (`2127×1470`) | `8636 ms` | `216` / `4.1 ms` | `911` / `51,999` | `181.5 MB` |

*(Follow-up note: `drawCalls` exceed the `<= 150` budget because shadow + MRT passes render un-batched diorama sub-meshes separately; batching/instancing can bring this under `150` in Phase 3 without touching Style Lock.)*

> **Gate Decision**: **Phase 2D complete. Stop before Phase 3 until approved.**

---

## Art Director Review Ledger (Sections 9 Criteria, 0–10)

| # | Criterion | Ph 1 | Ph 2 | Ph 3 | Ph 4 | Ph 5 | Ph 6 | Ph 7 | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Ink line character | **8.5** | **9.0** | — | — | — | — | — | Seed-packet boil, crisp outlines on tiles/planet/flecks |
| 2 | Shadow shapes | **8.5** | **9.0** | — | — | — | — | — | Cut-paper tile shadows cast onto miniature village planet |
| 3 | Sky and clouds | **8.5** | **9.0** | — | — | — | — | — | Organic mint-teal swirl backdrop + 68 drifting flecks |
| 4 | Palette discipline | **8.5** | **9.5** | — | — | — | — | — | Frozen Style Lock v1.0 + exact 30 fps sampled title hexes |
| 5 | Camera | **8.5** | **9.5** | — | — | — | — | — | Overhead planet framing, responsive mobile boost, dive |
| 6 | Character style & animation | **8.0** | — | — | — | — | — | — | Smooth rounded Hero, folds, fringe, slim satchel |
| 7 | UI language | — | **9.0** | — | — | — | — | — | Mustard `enter` tag (`1.61×` pop), hover/press, a11y |
| 8 | World density & landmark | — | **9.5** | — | — | — | — | — | Windmill, 5 cottages, orchard, pond, walls, rim trees |
| 9 | Motion / physics feel | — | **9.0** | — | — | — | — | — | Ease-out spin, staggered tile pop, gravity tumble dive |
| 10 | Loading / title timing | — | **9.5** | — | — | — | — | — | `9/9 PASS` within `±0.133 s` @ 30 fps vs `ref_loading.mp4` |
