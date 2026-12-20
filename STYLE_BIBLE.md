# FLOWERS — STYLE BIBLE (LOCKED GROUND TRUTH)

> **Status**: Phase 0 **LOCKED** (2026-12-19). Every hex value, line width, angle, saturation ratio, and timing below was measured directly from the 6 native-resolution gameplay stills (`ref_01`–`ref_06`) and 845 extracted 10 fps frames (`ref_loading.mp4`, `ref_walk.mp4`, `ref_play.mp4`).
> Raw machine-readable report: [analysis.json](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/reference/analysis.json) · Frame metadata: [meta.json](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/reference/frames/meta.json).

---

## 0. Ground-Truth Inventory & Originality Contract

### 0.1 Extracted Reference Set
| Source | Native Size | Duration | Source FPS | Extracted | Frame Folder |
| --- | --- | --- | --- | --- | --- |
| `ref_01.jpg` | `1651×1068` | still | — | 1 PNG + JPG | `reference/frames/stills/` |
| `ref_02.jpg` | `2000×1000` | still | — | 1 PNG + JPG | `reference/frames/stills/` |
| `ref_03.jpg` | `1770×1060` | still | — | 1 PNG + JPG | `reference/frames/stills/` |
| `ref_04.jpg` | `1779×750` | still | — | 1 PNG + JPG | `reference/frames/stills/` |
| `ref_05.jpg` | `2000×1321` | still | — | 1 PNG + JPG | `reference/frames/stills/` |
| `ref_06.jpg` | `1638×1063` | still | — | 1 PNG + JPG | `reference/frames/stills/` |
| `ref_loading.mp4` | `1600×1000` | `13.27 s` | `30 fps` | `133` frames (`10 fps`) | `reference/frames/loading/` |
| `ref_walk.mp4` | `1600×1000` | `35.10 s` | `30 fps` | `351` frames (`10 fps`) | `reference/frames/walk/` |
| `ref_play.mp4` | `1600×1000` | `36.13 s` | `30 fps` | `361` frames (`10 fps`) | `reference/frames/play/` |

Contact sheets generated in `reference/frames/sheets/`:
- `loading_sheet.png` (36 tiles across `ref_loading.mp4`)
- `walk_sheet.png` (24 tiles across `ref_walk.mp4`)
- `play_ui_sheet.png` (24 tiles across `ref_play.mp4`)

### 0.2 Originality Boundary (Non-Negotiable)
- **Recreate**: visual family, ink line grammar, cut-paper shadow treatment, palette discipline, planet curvature, camera feel, UI layout grammar, loading choreography.
- **100% Original**: every 3D mesh, texture, glyph alphabet (`F L O W E R S` + garden signage glyphs), hero gardener, NPC cast, dialogue, sound effect, music bed, shader, and line of TypeScript. **Zero** assets, glyphs, or code are downloaded, extracted, or copied from `messenger.abeto.co`.
- **World Identity**: **FLOWERS** — a small spherical **Flower Garden Town** planet (greenhouses, flower markets, terraced beds, mossy stairs, pond bridge, bouquet lane, hilltop meadow).

---

## 1. The Look — Exact Rendering Recipe (FINAL Numbers)

### 1.1 Ink Lines (Signature Feature — Highest Priority)

**Measured Ground Truth (`ref_01`–`ref_06`, `play/frame_0075`):**
- Pure black (`#000000`, `max(R,G,B) < 15`) is **absent** across the reference:
  - `ref_05`: **0.000%**, `ref_06`: **0.000%**, `ref_02`: **0.0002%**, `ref_04`: **0.0024%**, `ref_01`: **0.0109%**, `ref_03`: **0.0616%**.
- Measured ink stroke widths (scanline dark-pixel runs, `1–10 px` band):
  - **Interior details / cracks / creases (P25–P50)**: `0.094% – 0.151%` of screen height (`1.0 – 1.6 px` @ 1080p).
  - **World silhouettes / primary edges (P75)**: `0.187% – 0.303%` of screen height (`2.0 – 3.3 px` @ 1080p).
  - **Bold foreground / hero / UI box borders (P90)**: `0.30% – 0.40%` of screen height (`3.2 – 4.3 px` @ 1080p; dialogue frame median = `0.20%`, P75 = `0.40%`).

**Locked Ink Specification:**
| Token | Hex | RGB | Role |
| --- | --- | --- | --- |
| `inkPrimary` | `#262f35` | `38, 47, 53` | Primary world silhouette & hero/NPC outline (median of `#232b2f`, `#262f35`, `#1e272c`, `#2b393e`) |
| `inkDeep` | `#1e272c` | `30, 39, 44` | Deepest accents (shoes, window voids, UI shadow tint) |
| `inkSoft` | `#3c4442` | `60, 68, 66` | Distant edges, faint cracks, stucco wall tick marks |
| `inkCloud` | `#4f7f7e` | `79, 127, 126` | Broken delicate ink outlines around sky cloud ribbons (blended 35–45% toward `inkPrimary` over sky) |
| `inkUi` | `#283136` | `40, 49, 54` | All UI borders, icons, loading bud icon, flat offset shadows |

**MRT G-Buffer & Screen-Space Ink Pass Recipe:**
- **Render Targets (WebGL2 `MultipleRenderTargets`, 3 color attachments + depth):**
  - `RT0` (`RGBA8`): flat lit/shaded color (`rgb`), shadow-band mask (`a`)
  - `RT1` (`RGBA16F` or `RGBA8` packed): view-space normal (`xyz`), normalized object ID hash (`a`)
  - `RT2` (`RGBA16F`): linear view depth (`r`), line-importance weight (`g`: `1.0` hero/NPC/UI-focus, `0.8` buildings/props, `0.55` terrain/stairs, `0.35` background/sky), surface material tag (`b`: `0` world, `0.5` foliage, `1.0` sky/cloud), distance fade (`a`)
- **Edge Detection** (screen-pixel constant width, independent of 3D distance):
  - Combine 4-tap Roberts + 8-tap Sobel on:
    - Linear depth discontinuity: `threshold = 0.018` (scaled by `1 + 0.03 * depth`)
    - Normal angle discontinuity: `dot(n0, n1) < 0.72` (hard creases ≈ `44°+`)
    - Object ID discontinuity: `abs(id0 - id1) > 0.002` (always catches overlapping silhouettes)
    - Sky cloud band transition: `abs(skyBand0 - skyBand1) > 0.5` (thin delicate cloud outlines)
- **Hand-Drawn Distortion & Breakup** (NEVER clean vector lines):
  - **Low-frequency UV wobble**: `±1.35 px` amplitude (`1.0–2.0 px` range), spatial frequency `0.035 cycles/px` (2D value noise).
  - **Dash / break mask**: modulate edge opacity with anisotropic fBM along the tangent direction: `smoothstep(0.22, 0.42, dashNoise)` so **~12–18%** of long interior/wall edges lightly break into hand-drawn dashes while hero silhouettes stay **~92–96%** continuous.
  - **Variable line width**: base silhouette `0.21% H` (`2.25 px` @ 1080p); interior creases `0.11% H` (`1.2 px` @ 1080p); foreground hero/important props `0.26% H` (`2.8 px` @ 1080p); wall tick marks/cracks `0.10% H` (`1.1 px` @ 1080p); distant haze attenuation shrinks opacity to `0.60` beyond `55 m`.
  - **Boil rate**:
    - **World ink pass**: **`0 Hz`** (locked — zero distracting shimmer on static world geometry).
    - **Loading icon & handwritten UI accents**: **`6–8 Hz`** discrete frame step (confirmed in `ref_loading.mp4` frames 46–58 where center envelope jitter steps cleanly every ~1–2 tenths of a second, `≈ 7 fps`).

---

### 1.2 Shading — Cut-Paper Shadow Shapes

- **Lighting Model**: Strictly **flat 2–3 tonal bands** (zero smooth Phong/Lambert ramps, zero specular, zero PBR roughness/metalness, zero bloom, zero HDR glow).
  - Band 0 (Shadow): `N·L < threshold_low` (warped by noise)
  - Band 1 (Mid / Base): `threshold_low <= N·L < threshold_high` (used on hero clothes, foliage, structures)
  - Band 2 (Lit Highlight): `N·L >= threshold_high` (warm-shifted neutral lift, `~+8%` value)
- **Noise-Warped Terminator**:
  - Warp `N·L` before `step()` using world-space 3D simplex/value noise: `nDotL_warped = N·L + (fbm(worldPos * 2.4) - 0.5) * 0.22`.
  - Gives every curved rock, tree canopy, cheek, and cylinder a **jagged, torn-paper shadow edge** matching `ref_02`.
- **Low-Sun Direction**:
  - Elevation: **`28°`** above local hero horizon (casts **long, dramatic diagonal shadows** across streets and plazas as seen in `ref_01`, `ref_05`, `walk/frame_0085`).
  - Azimuth: **`~38°`** off-axis front-right so front/side walls cleanly split into 1 bright face + 1 cool shaded face.
- **Ground Cast Shadows (Colored, Never Black)**:
  - Hard-edged flat shadow map (nearest/tight PCF `1 px` edge warped by faint screen/world noise `±0.08 m` so edges feel hand-cut).
  - **Shadow Tint (Cool Desaturated Teal-Grey)**:
    - On sunlit cream concrete (`#dbe4d3`): shifts to **`#8fa19c` / `#b3c2b4`** (luma drop `~28–34%`, hue pulled toward `160°–180°`).
    - On asphalt/road (`#6c7e7c`): shifts to **`#40534d` / `#4b5a55`**.
    - On grass (`#519f6d`): shifts to **`#396a46` / `#2f6a48`**.
    - On mustard/yellow (`#f5cd5d`): shifts to **`#c08c3b`**.
    - On coral/red (`#b35c5b`): shifts to **`#733f4b`**.
- **Paper Grain / Surface Texture**:
  - Verified from stills (`ref_01`, `ref_03`, `ref_06`): **NO heavy paper grain** overlay. Keep an optional ultra-subtle grain disabled or ≤ `0.015` opacity so flat fills stay razor clean and poster-like.
- **Sparse Surface Marks** (baked into flat textures / decals):
  - Small outlined rectangular stucco/brick chips (`3–6` per large blank wall, as in `ref_06` and `play/frame_0165`)
  - Fine hairline cracks & water-stain drip bands under ledges/rooftops
  - Green moss caps along stair risers, rock tops, and curb edges (`ref_02`)
  - Scattered rectangular paper slips / fallen petals on ground

---

### 1.3 Master Palette & 85/15 Saturation Discipline

**Measured Saturation Budget (non-sky pixels, `analysis.json`):**
| Frame | Muted (`S < 0.35`) | Mid (`0.35 ≤ S < 0.50`) | Accent (`S ≥ 0.50`) |
| --- | --- | --- | --- |
| `ref_01` (alley + cone) | **`96.14%`** | `0.66%` | **`3.20%`** |
| `ref_03` (dialogue) | **`89.74%`** | `1.34%` | **`8.92%`** |
| `ref_04` (mint bridge) | **`90.02%`** | `4.32%` | **`5.66%`** |
| `ref_05` (plaza + mailbox) | **`93.27%`** | `2.09%` | **`4.64%`** |
| `ref_06` (street run) | **`93.26%`** | `1.84%` | **`4.90%`** |
| `ref_02` (grass hill) | `48.20%` | `20.28%` | `31.52%` *(grass sits near `S=0.48–0.50`)* |

> **Target Rule for FLOWERS**: **`85%` muted world / `≤ 15%` punchy accents** (our flowers act as the cones, mailboxes, vending machines, and buoys!).

#### A. Loading & Title Screen Palette (Sampled from `ref_loading.mp4`)
| Role | Hex | Notes |
| --- | --- | --- |
| Loading pure white background | `#ffffff` | Frame `0045` — exact pure white |
| Loading boiling icon stroke | `#283136` | Hand-drawn seed packet / flower bud outline |
| Title teal background base | `#6dcabb` | Frame `0128` — lighter/brighter than gameplay sky! (`99.4%` background cluster) |
| Title swirl lighter accent | `#90ebdb` | Subtle flat swirl currents drifting behind planet |
| Title swirl darker accent | `#54ad9f` | Subtle flat spiral shadows in title backdrop |
| 3D glyph front cream | `#ebf2e3` | Frame `0128` — chunky cream-white title block face |
| 3D glyph highlight edge | `#eef5e9` | Slight upward-facing bevel |
| 3D glyph shaded extrusion | `#dae2d3` | Right/bottom flat extruded block sides (cool shadow `#a0ab9e`) |
| `ENTER` tag body | `#ead45f` | Frame `0128` — flat mustard yellow |
| `ENTER` tag top bevel | `#c59d44` | Darker ochre top band (confirmed `#bb873e`–`#c59d44`) |
| `ENTER` text fill | `#f0ebd3` | Cream-white blocky caps with `#283136` ink border |

#### B. Gameplay Sky & Clouds (Exactly 2 Flat Tones + Delicate Ink Outline)
| Role | Hex | Share (sampled upper sky) |
| --- | --- | --- |
| Sky base teal | `#64c0bc` | `71.8%` (cluster `#64c0bc`, `H=177° S=0.48 V=0.75`) |
| Cloud ribbon flat mint | `#95e2d3` | `25.7%` (cluster `#95e2d3`, `H=168° S=0.34 V=0.89`) |
| Cloud subtle edge ink | `#4b8786` | Thin broken outline along stretched cloud contours |
- **Shape**: Tall, streaky, **near-vertical/diagonal torn ribbons** (skewed ~`12°–24°`, stretched `3.5:1` vertically via domain-warped fBM thresholded sharply at `0.56`). **No gradient, no sun disc, no soft alpha puffs.**

#### C. World Neutrals, Structures, Greens & Shadows (Sampled `ref_01`–`ref_06`)
| Category | Hex | Role |
| --- | --- | --- |
| Sunlit ground / concrete | `#dbe4d3` | Plaza/street sunlit flat base (`#e0e8d8` brightest) |
| Cool concrete mid | `#b5bfb3` | Alternate paving tiles, shaded plaza patches |
| Neutral stucco wall | `#a0a59b` | Main town/garden shed walls (`18.8%` of world pixels!) |
| Warm plaster / stone | `#d1cfb6` | Rocks, sunlit plaster (`#d1e0cd` cool variant) |
| Warm timber / soil | `#8e9183` / `#767468` | Weathered wood, stone joints, alley concrete |
| Deep shadow slate | `#535c58` / `#40534d` | Cast shadows, overhangs, underside of eaves |
| Road / cool asphalt shadow | `#4b5a55` | Street shade bands (`#323b3c` deep curb crevices) |
| Mint structure lit | `#6bb79e` | Garden bridges, railings, greenhouse trim, stairs (cf. `ref_04`) |
| Mint structure shade | `#506b62` | Underside of mint stairs & bridges |
| Grass lit | `#519f6d` | Lawn, meadow, moss caps (`#4f996b` cluster) |
| Grass shade | `#396a46` | Ground shadow over grass |
| Foliage lit | `#569c6f` | Cut-paper leaf clumps |
| Foliage dark patch | `#2f6a48` | Interior shadow patches & small outlined holes inside leaf clumps |
| Dusty pink stucco | `#c9a59e` | Occasional secondary shop/conservatory wall (muted, `S < 0.25`) |

#### D. UI Palette (Sampled `ref_03`, `play/frame_0165`, `play/frame_0210`)
| Role | Hex | Notes |
| --- | --- | --- |
| Box fill white | `#f8f8f8` | Dialogue, toast, emote tray, icon tiles, bubbles |
| Coral-red tag fill | `#d47052` | Speaker tag, `PACKAGE RECEIVED` / quest toast tag, play triangle (`95.7%` cluster!) |
| Coral-red shade | `#b66954` | Bottom edge/bevel of red tag & notification dot |
| Ink border & shadow | `#283136` | Uniform thick border + crisp flat offset shadow |
| Tile icon muted slate | `#4b5a55` | Glyphs inside top-right & right-edge white tiles |

#### E. FLOWERS Original Accent Palette (12 Species — The 15% Pop!)
Tuned to match the exact HSV saturation (`0.55–0.72`) and brightness (`0.65–0.96`) family of the reference's yellow shirt (`#f5cd5d`), cone orange (`#d89250`), mailbox red (`#b35c5b`), coral tag (`#d47052`), and blue vending machine (`#2b8899`) — **never neon**:
| # | Species | Primary Accent | Shade Band | Center / Stem | Rarity |
| --- | --- | --- | --- | --- | --- |
| 1 | **Daisy** | `#f4f3e6` | `#c7cfc0` | `#f0c44d` | Common |
| 2 | **Tulip** | `#d96b52` | `#9e4438` | `#4f996b` | Common |
| 3 | **Sunflower** | `#f2c94c` | `#bf8d33` | `#694a31` | Common |
| 4 | **Rose** | `#b84d52` | `#7e323c` | `#3d7552` | Uncommon |
| 5 | **Lavender** | `#8f7db8` | `#5d4d82` | `#568061` | Common |
| 6 | **Lily** | `#efeae0` | `#b8c4bc` | `#e09b4a` | Uncommon |
| 7 | **Cherry Blossom** | `#e8a8b4` | `#b87686` | `#d46b75` | Rare |
| 8 | **Poppy** | `#db5d42` | `#9c3b30` | `#2b3336` | Uncommon |
| 9 | **Hydrangea** | `#5a9eb8` | `#3b7087` | `#48825a` | Rare |
| 10 | **Cosmos** | `#d97ba0` | `#9e4e70` | `#f0c954` | Uncommon |
| 11 | **Marigold** | `#de8a3e` | `#a65e26` | `#6e4422` | Common |
| 12 | **Peony** | `#d46e88` | `#96445b` | `#f2d672` | Rare |

---

### 1.4 Materials & Geometry Language
- Low-poly, **chunky, slightly lopsided/imperfect** proportions (jitter vertex positions subtly by `±0.02–0.05 m` on stone edges, boxes, roofs, pots).
- Foliage = clusters of rounded **posterized leaf-blob cards/icosahedra** with flat darker patch shapes and occasional small outlined negative-space holes (see `ref_02`, `ref_05`).
- Rocks = warm cream-beige (`#d1cfb6`), hand-drawn hairline crack texture, green moss caps (`#519f6d`) draped across upward faces.
- Stairs = crisp alternating tread/riser faces, mint railing posts (`#6bb79e`), moss patches encroaching along tread edges (`ref_02`, `ref_04`).

### 1.5 Characters (Original Garden Cast)
- **Measured Proportions (`ref_01`, `ref_03`, `ref_05`, `ref_06`):**
  - Stylized semi-realistic: **head-to-body ratio `≈ 1 : 5.2`**, narrow shoulders, long slender arms, slightly oversized expressive hands & chunky rounded shoes.
  - Standing hero fills **`~35% – 44%`** of screen height during open running (`ref_05` ≈ `37%`, `ref_06` ≈ `36%`) and **`~58%`** when framed close in alleys (`ref_01`).
  - Hair: **jagged flat-shaded polygon mass** (`#4f4b57` muted plum-slate, never pure black).
  - Face: half-lidded expressive dark eyes (`#1e272c`), clean thick brows, crisp mouth line.
  - Clothing: 2-band flat fold-shaded blocks with thin internal fold creases.
- **Hero Gardener (100% Original Design)**:
  - Rounded canvas **bucket hat** (sage-cream `#e0e4d2` with thin mint band `#6bb79e`)
  - **Mustard-ochre gardener apron** (`#eab949` / shade `#b88432`) over cream short-sleeve tee (`#f0eee0`)
  - Cross-body canvas **seed/tool satchel** (`#7a7368`) with tiny protruding trowel handle
  - Cuffed dark slate-teal **work trousers** (`#262f35`) + chunky laced garden boots (`#1e272c` with cream socks)
- **Original NPCs**: strong silhouettes caught in expressive poses — crouching to repot seedlings, leaning over a bouquet workbench, holding a watering can, carrying bulb crates, tending bee boxes.

### 1.6 World Density, Landmark & Original Glyph Alphabet
- **Target Clutter Density** (mirroring `ref_01`, `ref_04`, `ref_05`, `ref_06`):
  - **Corner rule**: never leave a building corner empty — place potted plants, bulb crates, watering cans, stacked soil bags, or rain barrels.
  - **Ground rhythm**: painted garden lane lines, stepping stones, iron drainage grates, scattered paper seed-packets/petals, orange garden cones (`#d89250`), hose coils.
  - **Overhead**: bunting strings, sagging utility/fairy cables connecting timber poles, ivy-covered trellises.
  - **Hero Delivery Vehicle**: compact rounded-headlight garden flatbed van parked near Seed Market (garden equivalent of the ref van in `play/frame_0210`).
- **One Giant Landmark**: **The Tilted Glass Conservatory & Copper Watering-Can Water Tower on Timber Stilts** (visible across the curved horizon from every zone, echoing the visual anchor role of the reference's elevated boat).
- **Original Invented Alphabet**:
  - **Title 3×3 Grid (`FLOWERS`)**: Original blocky geometric maze-slab glyphs crafted for **F · L · O / W · E · R / S · ❀ · ✿** (thick cream extruded blocks with dark ink outlines, recessed negative-space channels — zero visual reuse of reference glyphs!).
  - **World Signage Glyph Set**: 16 original botanical-geometric glyphs used on shop awnings, greenhouse placards, direction posts, seed vending machines, and warning triangles. **Zero real-world text on 3D signs.**

---

### 1.7 Vegetation, Forest & Natural Ground Language (CORRECTED — Phase 1C Locked Spec)

> **CORRECTION (Phase 1C)**: Supersedes the outdated Phase 1B *"restrained / never draw individual leaves"* rule. While colours remain **flat stepped bands** (no smooth Phong/Lambert gradients), `ref_nature.mp4` (`#157`, `#211`, `#61`) and `ref_02.png` have **rich hand-drawn detail at 3 scales**:
> 1. **MACRO**: Asymmetric cauliflower-lobed crowns built from **40–150 overlapping alpha-tested leaf-cluster cards** inside irregular branch-lobe volumes (no two trees of the same species identical).
> 2. **MID**: **3–4 flat greens** in jagged interlocking patches (mint highlight on lit upper side, mid forest green, deep shadow green pockets), using smooth crown-spherical normals and noise-warped band thresholds.
> 3. **MICRO**: Hand-drawn variable-width nib-ink leaf marks (`oo` pairs, 3-leaf clusters, loose `"8"` scribbles, pointed teardrops, `"C"` curves), notched edges, and small see-through cutout holes generated procedurally in offscreen 2D canvases (`LeafClusterAtlas.ts`: 3×3 = 9 `512×512` variants, zero-halo RGBA packing).

- **Ground Flora (`GroundDetailAtlas.ts`, 4×2 = 8 `512×512` variants)**: Alpha-tested upright Y-billboarded & flat decal instanced cards (`importance = 0.06` so `inkPost` preserves crisp pre-inked tapered strokes without double-thickening):
  - 5–9 blade grass fans (variable-width outline + lighter minty inner stroke)
  - Curly `"m/w"` grass stroke chains
  - Small sprouts with 2–4 real pointed leaves + tall alternating-leaf ridge herb stems
  - Flat cream pebbles & fallen leaf scraps
  - Denser near camera, thinning with distance, tucked around rock seams, path borders, stair edges & stump roots, while preserving calm mottled flat breathing pockets.
- **Painterly Mottling**: Soft low-contrast brush smudges (`±3–6%` value via normalized `gxPainterlyMottle`) on ground meadows (`±5.5%`), rocks/stairs (`±4.8%`), charcoal trunks/stump sides (`±6.2%`), stump heartwood top (`±4.2%`), sand path (`±4.2%`), and leaf clusters (`±4%`).
- **Trunks & Branches**: Tapered charcoal-grey trunks (`#575557` / `#3f4041`) with a **distinct lighter sunlit vertical facet (`#736f72`)**, cloudy painterly smudges, broken vertical bark cracks, flared 6-ridge buttress root bases with root creases, and forked `"Y"` structural + bare dead branches.
- **Rocks & Giant Stump**: Chiseled flat planar faces (`#9a9784` olive-taupe forest rocks; stratified `#dad6bc` hill cliffs/boulders), sparse thin hairline cracks, **scalloped-edge moss** with broken ink outline & holes, and tiny seam sprouts. Giant stump has 7 flared buttresses, 4 ragged raised bark rim tabs, tilted `#d9d8ba` heartwood cap with broken wobbly concentric rings & radial cracks.
- **Flowers**: Keep vivid `FLOWER_PALETTE` readability, add per-instance asymmetry (curved stem, tilted head, jittered petals), cupped jagged/notched petal edges, crisp hand-inked outlines, and a darker petal underside band (`detailStyle = 11`).
- **Ink Line Quality**: Variable pen-pressure width, tapered ends, slight hand wobble, slight overshoot at open joints; **never uniform**. Vegetation outer silhouettes stay ~94% continuous so crowns and `oo`/`8` marks never shatter into dots.
- **Objective `/compare` Class-Masked Live Metrics (Phase 1D — 4× `240×180` auto-matched crops per class/side, normalized per 10k masked pixels)**:
  - **HSV class masks** (computed identically on REF & LIVE, sky excluded): `foliage` (green hue upper/mid), `ground` (bright-green lower), `rock` (low-sat taupe).
  - **Per-10k normalized metrics** (two-sided pass band **`70%–130%`** — overshoot is also FAIL):
    - `Edge >60 /10k`: Sobel magnitude `> 60` pixels per 10k masked px.
    - `Ink marks /10k`: 4-connected dark components (`6–600 px`) per 10k masked px.
    - `Tonal reg. /10k`: deterministic 10-colour k-means connected components (`>= 8 px`) per 10k masked px.
    - `Line W mean` & `Line W std`: distance-transform estimate of hand-inked stroke width & variation.
  - **Distribution overlap gates** (target **`>= 70%`**): 4-bin ink-mark size histogram (`6–25`, `26–80`, `81–220`, `221–600`) intersection % and 10-colour palette-coverage overlap %.
  - **Anti-confetti leaf marks**: `LeafClusterAtlas.ts` draws **2–3 bold leaf-shaped marks per tile** (`42–62 px` large oval/`oo`, `26–38 px` medium C-curve/`"8"`, optional `18–24 px` small teardrop on 35% of tiles) + `0–1` clean medium cutout hole.
  - **Giant Stump (`frame_0061`)**: Wide flared truncated 6-buttress base, warm taupe-grey bark (`#8a8280` / `#6e6866`) with big soft dark cloudy smudges (`detailStyle = 13`) and sparse angular bark cracks, forward-tilted `#cfd0bc` heartwood cap with 5–6 loose slightly polygonal concentric rings (`detailStyle = 9`), and grey owl with white heart face perched on the back-left rim.
  - **Flower Lab (12-Species Spec, `FlowerBuilder.ts`)**: All 12 original species (`daisy`, `tulip`, `sunflower`, `rose`, `lavender`, `lily`, `cherryBlossom`, `poppy`, `hydrangea`, `cosmos`, `marigold`, `peony`) showcased at close/mid/far distance alongside a raised timber garden bed, terracotta pot, and wrapped kraft-paper bouquet (ribbon-tied cone, collar leaves tucked cleanly at the cuff rim, zero cone poke-through). Flat saturated accent colour, darker petal underside band (`detailStyle = 11`), thin hand-inked outline, jagged petals, per-instance asymmetry.
  - **Scoring gate**: Max score `6/10` if a criterion's class-masked metrics miss range. Score `≥ 9/10` requires metrics in range AND 100%-zoom side-by-side indistinguishable at a glance. Do NOT start Phase 2 until all criteria are `≥ 9/10`.

---

### 1.8 Countryside Village Direction & Phase 1E Locked Rules (Original Scenes Only)

> **DIRECTION CHANGE (Phase 1E)**: The project builds an **original Countryside Village** (cottages, dry-stone walls, hedgerows, fields, orchards, streams, pond, dirt paths, wildflower meadows). Zero structures, layouts, props, or landmarks are copied from the reference — `ref_nature.mp4` and `ref_walk.mp4` are **style calibration sources only**.

- **4-Class Ink Hierarchy (`inkPost.glsl.ts`)**:
  1. **Grass strokes / Y-sprouts (`cImp < 0.08`)**: Pre-inked dark grass green (`#2c5f3a` family, NOT black); zero screen-space silhouettes/creases.
  2. **Cream pebbles & far flower LOD dots (`0.08 ≤ cImp < 0.12`)**: Pre-inked thin dark green-grey (`#2e3e37`).
  3. **Vegetation (`0.12 ≤ cImp ≤ 0.42`)**: **Thinner, steadier** dark green-grey line (`±12%` smooth pressure, `rSil = 0.40×`). Seamless crowns (`cImp < 0.34`, `depthMult = 3.4`, `idDepthBias = 0.55`); overlapping leaves/flowers (`cImp ≥ 0.34`, `depthMult = 1.0`, `idDepthBias = 0.04`) get crisp thin outlines between overlaps.
  4. **Planar rocks (`0.42 < cImp ≤ 0.56`)**: Outer silhouette **only** (`creaseEdge = 0.0`, zero per-facet lines!), thin steady line.
  5. **Architecture / cottages / timber / hero / pots (`cImp > 0.56`)**: Thicker, more varied expressive ink line (`±33%` pressure, full creases, dashes & joint overshoot).
- **7 Planar Rock Rules (`RockBuilder.ts`, `detailStyle = 14`)**:
  1. Few **LARGE** clean convex flat planes via 3D half-space clipping (`#989582` olive-taupe or `#d2d1b6` cream); zero per-facet outlines.
  2. Plane boundaries are **tone changes only**.
  3. Very few, hairline-thin, wobbly cracks with tiny forks.
  4. Soft feathered low-contrast smudge patches (`±4.4%` value) — the **only** soft variation.
  5. Flat light-green **moss** blobs with **sharp jagged edges**, dripping vertical streaks & small cutout holes.
  6. Ragged **grass biting into the rock base** + scattered small cream pebbles (`#e5e4ce`) with thin outline.
  7. Soft **smudgy shading at vertical plane edges** (`uv.x = edgeProx`).
- **Grass & Ground (`GroundDetailAtlas.ts`, `detailStyle = 6`)**: Calm flat `#53a567` meadow + large crisp `#377544` cast shadows + faint painterly mottling (`±3.8%` / `±3.0%` drift). Clusters of 3–7 short curved dark-green strokes, thin blade tufts, Y-sprouts w/ 3–4 2-tone veined leaves, tall reeds/sedge, scattered cream pebbles.
- **2-Tone Pointed Leaves (`ref_walk ~8s`, `detailStyle = 15`)**: Slender lance silhouette, sharp flat 2-tone split (lighter top / darker lower half), drawn central vein, distinct `objectId` per leaf so overlaps get thin dark green-grey lines.
- **Extensible 14-Species Flower System (`FLOWER_SPECIES_DEFS` in `FlowerBuilder.ts`)**: Data-driven registry (`daisy`, `tulip`, `sunflower`, `rose`, `lavender`, `lily`, `cherryBlossom`, `poppy`, `hydrangea`, `cosmos`, `marigold`, `peony`, `bluebell`, `buttercup`). 2-tone lobed slightly jagged petals (`detailStyle = 11`, radial `YXZ` rotation), flat center disc w/ 1–2 highlight patches (`detailStyle = 16`), thin outlined stems & paired 2-tone veined leaves, and **3 distance LODs** (`close`, `mid`, `far` color dot w/ `#263831` spot).

Measured from **`ref_nature.mp4`** (`1600×1000`, `18.30 s`, **`220` frames extracted at `12 fps`**; [analysis_nature.json](file:///C:/Users/DANG%20ANH%20KHOA/GardenX/reference/analysis_nature.json), contact sheet `reference/frames/sheets/nature_sheet.png`).

| Role | Verified Hex | Share / Notes |
| --- | --- | --- |
| Forest sky base | `#6dcabb` | `65.1%` upper sky |
| Forest cloud ribbons | `#a0ecd5` | `30.8%` (soft mint-cyan `#9cddca–#a5ecd4`) |
| Light grass / lit crowns | `#58a970` | `26.0%` (`#53a567–#58a970`) |
| Distant / sunlit minty crowns | `#6bb380` | Far background depth tier (color-based depth, NO fog!) |
| Mid forest crowns | `#32764b` | `21.0%` (`#33774a–#387747`) |
| Dark near crowns / conifers / bushes | `#296541` | `24.8%` (`#28643e–#296541`) |
| Deepest shadow / bush interior | `#204f32` | `2.9%` (`#204f32–#2f5e3b`) |
| Grass ground cast shadow | `#377344` | **Hue-preserving darker green** (NOT teal-grey — teal-grey shadows are pavement only!) |
| Charcoal trunk lit | `#575557` | `30.8%` (**charcoal grey**, NEVER brown!) |
| Charcoal trunk shadow | `#3f4041` | `10.4%` + thin vertical crack lines |
| Planar rock base (olive-taupe) | `#9a9784` | `43.0%` (`#989582–#9a9784`, light patch `#a7a598`) |
| Sand path lit / mid | `#d3d3b4` / `#ceceaf` | `53.4%` / `26.2%` warm cream-sand trail (`#d9d8ba` highlight) |
| Stump heartwood top | `#d9d8ba` | Hand-drawn wobbly spiral growth rings + radial cracks |
| Forest accent benchmark | `#e86a3a` | Orange fox / silos — **our flowers play this exact vivid accent role** |

- **Ink Weight on Vegetation**: Measured median **`1.0 px` (`0.10% H`)**, P75 **`2.0 px` (`0.20% H`)** — **`~0.50–0.62×` thinner** than building/hero silhouettes. Crowns remain calm flat masses where **3–6 tiny outlined leaf-pair marks and small cutout holes** act as the main interior ink detail.
- **12-fps Foliage Sway Check**: On the stillest paused camera frame (`f0164`, `t = 13.58 s`), canopy pixel diff is **`0.091`** (vs `0.871` ground/hero). Tree crowns are **virtually static / ultra-subtle calm** — **zero boiling jitter** and no frantic wind wobble.
- **Key Verified Reference Frames**:
  - `nature_path`: `reference/frames/nature/frame_0157.png` (~`13.0 s` — overhanging scalloped canopy + winding sand path)
  - `nature_stump`: `reference/frames/nature/frame_0061.png` (~`5.0 s` — giant cut stump with spiral growth rings + owl)
  - `nature_depth`: `reference/frames/nature/frame_0211.png` (~`17.5 s` — overlapping charcoal trunks, forked Y-branches, conifers, distant lighter minty crowns)
  - `nature_fox`: `reference/frames/nature/frame_0013.png` (~`1.0 s` — planar olive-taupe rock + moss blobs + orange accent pop)

---

## 2. Small Planet, Camera & Movement Physics (FINAL Numbers)

### 2.1 Spherical Planet
- **Verified from `ref_05`, `ref_06`, `walk_sheet.png`, `loading/frame_0128.png`**:
  - Pronounced horizon drop visible immediately behind the player (`ref_05`, `ref_06`)!
  - Buildings on left/right lean dramatically outward.
- **Locked Planet Parameters**:
  - Radius: **`R = 52.0 m`** (circumference `≈ 326.7 m`; full lap at `5.0 m/s` = **`~65 s`**, right in the `60–90 s` sweet spot).
  - Gravity: radial toward `(0, 0, 0)`, `g = 24.0 m/s²`.
  - Local up vector at position `p`: `up = normalize(p)`.
  - Terrain relief (hills, stairs, pond basin, terraces): **`-1.8 m` to `+4.5 m`** relative to base radius `R`.

### 2.2 Camera (Verified from `ref_01`–`ref_06` & `walk_sheet.png`)
- **Measured Vertical Perspective Lean (`analysis.json`):**
| Still | Left Third Peak Lean | Center Third Peak Lean | Right Third Peak Lean |
| --- | --- | --- | --- |
| `ref_01` | `+9°` | `+1°` | `-5°` |
| `ref_03` | `+4°` | `-1°` | `-8°` |
| `ref_04` | `+10°` | `-1°` | `-12°` |
| `ref_05` | `+7°` | `+1°` | `-11°` |
| `ref_06` | `+15°` | `0°` | `-14°` |
- Notice the remarkably symmetric outward fan (`±7°` to `±15°`), produced by combining **very wide FOV + low camera pitch + tight planet radius**.

**Locked Camera Parameters:**
| Parameter | Value | Notes |
| --- | --- | --- |
| Idle FOV (vertical) | **`78°`** | Strong wide-lens exaggeration |
| Running FOV (vertical) | **`84°`** | Smooth widen (`lerp` `4.0/s`) while sprinting |
| Follow distance | **`4.4 m`** | Close & intimate third-person |
| Follow height (above feet) | **`1.85 m`** | Low, hero fills `36–42%` height |
| Look-at height (above feet) | **`1.45 m`** | Slight upward tilt (~`40–48%` sky in open plazas) |
| Look-ahead offset | **`1.1 m`** | Eased along movement direction |
| `up`-vector slerp lag | **`5.2 / s`** | Naturally generates **`±3°–7°` Dutch-angle roll** when turning on the sphere! |
| Follow position spring | **`10.0 / s`** | Snappy yet softly damped |
| Dialogue OTS offset | **`1.65 m` behind, `0.62 m` side, `1.52 m` height** | Player back fills `~1/3` lower-left frame; NPC centered upper-middle (`ref_03`) |
| Dialogue ease duration | **`0.55 s`** (`cubic-bezier(0.22, 1, 0.36, 1)`) | Smooth pull-in & release |
| Wall collision | Sphere-cast radius **`0.35 m`** | Soft push-forward, never clips walls |

### 2.3 Movement Physics (Tuned in Phase 3 Debug Panel `~`)
| Parameter | Value |
| --- | --- |
| Run speed | **`5.2 m/s`** (walk/jog blend at `< 2.8 m/s`) |
| Ground acceleration | **`26.0 m/s²`** (weighted, snappy start) |
| Ground deceleration | **`22.0 m/s²`** (crisp stop with slight settle) |
| Turn rate | **`11.5 rad/s`** (smooth spherical yaw) |
| Torso lean into turn | **`±11°`** max bank angle |
| Stride cycle cadence | **`2.7 Hz`** at full run (arm swing `±42°`, leg swing `±48°`, hip bob `0.07 m`) |
| Auto step-up height | **`0.42 m`** (glides cleanly up stairs) |
| Dust puff interval | Every **`0.22 s`** while running (flat cream puffs with ink rim) |

---

## 3. Loading + Title Sequence Exact Timeline (FINAL Numbers)

Measured directly at **`10 fps`** from `ref_loading.mp4` (`frame_0028`–`frame_0133`, with `t = 0.0 s` normalized to the moment the pure white screen begins at `frame_0028`):

| Phase | Norm. Time | Ref Frame | Duration | Exact Measured Behavior & Easing |
| --- | --- | --- | --- | --- |
| **A. White Loading** | `0.0 – 2.9 s` *(real-load driven)* | `f028–f057` | variable | Pure **`#ffffff`** screen. Centered hand-drawn wobbly outlined **seed-packet / flower-bud icon** (`~3.5%` viewport width) drawn stroke-by-stroke with boiling jitter at **`~7 Hz`**, handwritten caps **`LOADING`** beneath. |
| **B. Tilted Teal Wipe** | `0.0 – 1.5 s` (after 100% load) | `f058–f073` | **`1.5 s`** | Flat **`#6dcabb`** mass sweeps UP from bottom (`y = 1.0 → 0.0`) with **ease-out-cubic** deceleration (`y(0.2s)=0.72`, `y(0.4s)=0.346`, `y(0.6s)=0.180`, `y(0.8s)=0.094`, `y(1.0s)=0.049`, `y(1.2s)=0.022`, `y(1.5s)=0.000`). **Top edge tilt eases flat as it rises**: starts **`+8.8°`** → mid **`+3.9°`** → top **`+1.1°` → `0°`**. |
| **C. Planet Rise & Spin** | `0.6 – 3.5 s` (overlaps B!) | `f064–f093` | **`2.9 s`** | Miniature garden planet rises from bottom center, scales from tiny speck (`~8% H`) up to **`~79%` viewport height** (core sphere `~60% H`, center `Y = 50.9%`), spinning briskly (`~220°/s`) and decelerating smoothly (`easeOutCubic`) to a slow idle drift (`~4°/s`). Seen from above with outer ring of trees, greenhouses, beds, and poles. |
| **D. 3×3 Glyph Title** | `2.1 – 3.6 s` | `f079–f094` | **`1.5 s`** | 9 chunky cream-white (`#ebf2e3`) 3D extruded glyph blocks with ink outlines pop/settle in a **3×3 grid** spanning **`~27%` wide × `~55%` tall** across the planet face (`F L O / W E R / S ❀ ✿`), staggered by **`~0.08 s`** per tile with slight overshoot bounce. |
| **E. Swirling Backdrop** | continuous from `0.8 s` | `f066–f133` | loop | Flat **`#6dcabb`** backdrop with subtle drifting flat swirl currents (`#54ad9f` / `#90ebdb`) and tiny outlined floating flecks/bubbles/petals drifting slowly in parallax. |
| **F. `ENTER` Tag** | `3.1 – 3.6 s` (stays until click) | `f089–f094` | **`0.5 s`** | Mustard-yellow tag (**`#ead45f`** body, **`#c59d44`** top bevel, `#283136` ink border, `#f0ebd3` text). Measured box: **`10.9% W × 7.0% H`**, centered at **`X = 50.0%, Y = 85.7%`** (`14.3%` from bottom). Slides up with slight pop; squashes `scale(1.06, 0.90)` on hover/press. |
| **G. Dive to Surface** | on `ENTER` click (`0.0 – 1.4 s`) | — | **`1.4 s`** | Unlocks Web Audio. Glyph blocks tumble/drop away with gravity & staggered spin (`0.45 s`), `ENTER` tag snaps down, camera smoothly dives from overhead orbit into the low behind-the-hero gameplay rig (**no hard cut**), HUD tiles pop in during final `0.35 s`. |

---

## 4. UI Language & Exact Measurements (FINAL Numbers)

- **Shared Ink Grammar**:
  - Border thickness: **`0.25% – 0.35%` of screen height** (`3 px` @ 1000–1080p) in **`#283136`**.
  - Offset flat shadow: **`(+4 px, +4 px)`** (no blur!) in `#283136` or desaturated slate `#40534d` (`ref_03`, `play/frame_0165`).
  - Subtle hand-drawn skew/tilt: `rotate(-0.8° to +1.2°)` or slight trapezoidal CSS `clip-path` so UI feels cut from paper, **never sterile flat rectangles**.
  - Typography: hand-drawn blocky pixel-ish uppercase caps, rough edges, slight irregular baseline jitter (`±1 px`).

- **Dialogue Box (`ref_03`, `play` frames `f058–f125`):**
  - Centered near bottom (`width ≈ 42%`, `bottom ≈ 7%`), white `#f8f8f8` fill.
  - Overlapping **coral-red speaker tag** (`#d47052`) top-left corner (`-18 px` overlap), white blocky uppercase.
  - Overlapping tilted square **play-triangle button** bottom-right corner (`#f8f8f8` fill, `#d47052` triangle).
  - Typewriter pop-in: **~`36–42 chars/sec`**, animated `"…"` dot bounce while waiting.
  - **Box squash animation**: pops open in **`0.30 s`** (`scaleY` overshoot) and squashes closed in **`0.25 s`**.

- **Quest / Item Toast (`play/frame_0165`, frames `f133–f191`):**
  - Anchored bottom-left (or centered-bottom when newly earned, settling to bottom-left).
  - Coral-red top tag (`#d47052`): e.g. **`ORDER RECEIVED`** / **`SEEDS COLLECTED`**.
  - Round outlined item/portrait icon left, 1–2 lines of objective caps text right; persists as active goal.

- **Emote Panel (`play/frame_0210`, frames `f196–f232`):**
  - **2×5 grid** inside a white outlined panel with flat offset shadow, anchored bottom-right beside the vertical icon stack (`~23% W × 14% H`).
  - Pops open in **`0.25 s`**; mine uses 10 original flower/garden emotes (watering drop, sparkle bloom, heart petal, bee, magnifying glass, seed packet, happy sprout, wilting leaf, bouquet, wave hand).

- **HUD Edge Tiles (`walk/frame_0085`, `play/frame_0165`):**
  - **Top-right**: single square white **Menu** tile (`~4.2% W`) with 3 horizontal bars + optional coral-red notification dot (`#d47052`) on top-right corner.
  - **Bottom-right vertical stack**: 3 square white tiles (`Music`, `Outfit`, `Seed Bag / Emotes`) separated by `~6–8 px` gaps.

- **World Markers & Area Title Card:**
  - **NPC wants to talk**: small white outlined speech bubble with animated `"…"` floating above head.
  - **Ambient one-liner**: compact white outlined speech box with tail pointer above NPC while walking past (`play_ui_sheet.png`).
  - **Interact prompt**: small white downward-pointing outlined triangle hovering above interactables (`ref_05`, `ref_06`).
  - **Area Title Card (`walk/frame_0085`)**: huge chunky white outlined blocky caps (`MAIN SQUARE`-style, bottom-left safe zone) with subtle ink shadow — slams in (`0.22 s`), holds (`2.4 s`), fades/slips out (`0.35 s`) on zone entry.

---

## 5. Forbidden List (Instant Art Director Fail)
1. Smooth gradients / Phong / PBR lighting on 3D surfaces
2. Bloom, glow, or HDR post-processing
3. Clean, uniform, unbroken vector outlines
4. Pure black (`#000000`) fills or outlines
5. Sterile anti-aliased flat rectangles or modern sans-serif UI
6. Real-world text on 3D signs
7. Copied glyphs, models, textures, or code from the reference
8. Perfectly level zero-roll camera or flat horizon
9. Empty sterile corners or barren terrain stretches
10. Heavy paper-grain noise washing out the flat cut-paper palette
