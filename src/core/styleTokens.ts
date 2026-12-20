/**
 * Locked numeric style tokens mirrored from STYLE_BIBLE.md (Phase 0).
 * Single source of truth for Phase 1+ shaders, UI, camera, and loading timeline.
 */

export const PALETTE = {
  // Ink (never pure black)
  inkPrimary: '#262f35',
  inkDeep: '#1e272c',
  inkSoft: '#3c4442',
  inkCloud: '#4b8786',
  inkUi: '#283136',

  // Loading & Title Screen
  loadingBg: '#ffffff',
  titleTealBase: '#6dcabb',
  titleSwirlLight: '#90ebdb',
  titleSwirlDark: '#54ad9f',
  glyphCream: '#ebf2e3',
  glyphHighlight: '#eef5e9',
  glyphShade: '#dae2d3',
  enterBody: '#ead45f',
  enterTopBevel: '#c59d44',
  enterText: '#f0ebd3',

  // Gameplay Sky (2 flat tones + thin outline)
  skyBase: '#64c0bc',
  skyCloud: '#95e2d3',

  // World Muted Neutrals (~85% budget)
  groundLit: '#dbe4d3',
  groundTile: '#b5bfb3',
  wallNeutral: '#a0a59b',
  plasterWarm: '#d1cfb6',
  plasterCool: '#d1e0cd',
  woodWeathered: '#8e9183',
  stoneJoint: '#767468',
  shadowSlate: '#535c58',
  shadowDeep: '#40534d',
  roadShadow: '#4b5a55',
  curbCrevice: '#323b3c',
  mintLit: '#6bb79e',
  mintShade: '#506b62',
  pinkStuccoMuted: '#c9a59e',

  // Greens
  grassLit: '#519f6d',
  grassShade: '#396a46',
  foliageLit: '#569c6f',
  foliageDark: '#2f6a48',

  // UI
  uiWhite: '#f8f8f8',
  uiCoralTag: '#d47052',
  uiCoralShade: '#b66954',
  uiIconSlate: '#4b5a55',

  // Garden Prop Accents (echoing cone, mailbox, shirt, vending machine)
  accentMustard: '#f5cd5d',
  accentMustardShade: '#c08c3b',
  accentOrange: '#d89250',
  accentRed: '#b35c5b',
  accentRedShade: '#733f4b',
  accentBlue: '#2b8899',
} as const;

export const FLOWER_PALETTE = {
  daisy: { primary: '#f4f3e6', shade: '#c7cfc0', center: '#f0c44d', rarity: 'common' },
  tulip: { primary: '#d96b52', shade: '#9e4438', center: '#4f996b', rarity: 'common' },
  sunflower: { primary: '#f2c94c', shade: '#bf8d33', center: '#694a31', rarity: 'common' },
  rose: { primary: '#b84d52', shade: '#7e323c', center: '#3d7552', rarity: 'uncommon' },
  lavender: { primary: '#8f7db8', shade: '#5d4d82', center: '#568061', rarity: 'common' },
  lily: { primary: '#efeae0', shade: '#b8c4bc', center: '#e09b4a', rarity: 'uncommon' },
  cherryBlossom: { primary: '#e8a8b4', shade: '#b87686', center: '#d46b75', rarity: 'rare' },
  poppy: { primary: '#db5d42', shade: '#9c3b30', center: '#2b3336', rarity: 'uncommon' },
  hydrangea: { primary: '#5a9eb8', shade: '#3b7087', center: '#48825a', rarity: 'rare' },
  cosmos: { primary: '#d97ba0', shade: '#9e4e70', center: '#f0c954', rarity: 'uncommon' },
  marigold: { primary: '#de8a3e', shade: '#a65e26', center: '#6e4422', rarity: 'common' },
  peony: { primary: '#d46e88', shade: '#96445b', center: '#f2d672', rarity: 'rare' },
  bluebell: { primary: '#5c84c7', shade: '#3c5b91', center: '#e8e6d5', rarity: 'uncommon' },
  buttercup: { primary: '#f4d14a', shade: '#c4972c', center: '#69853b', rarity: 'common' },
} as const;

export const NATURE_PALETTE = {
  skyBase: '#6dcabb',
  skyCloud: '#a0ecd5',
  inkCloud: '#3d7d74',
  grassLight: '#53a567',
  grassShadow: '#377544', // Hue-preserving darker green (NOT teal-grey!)
  crownFarLit: '#6bb380',
  crownFarShadow: '#4f9968',
  crownMidLit: '#53a567',
  crownMidShadow: '#32764b',
  crownNearLit: '#387747',
  crownNearShadow: '#296541',
  crownDeepest: '#204f32',
  trunkLit: '#575557',
  trunkShadow: '#3f4041',
  rockLit: '#989582',
  rockLightPatch: '#aca997',
  rockShadow: '#777566',
  rockCream: '#d2d1b6',
  rockCreamShade: '#adac94',
  rockCreamLit: '#e0dfca',
  mossLit: '#53a567',
  mossDark: '#377544',
  sandPathLit: '#d7d3b4',
  sandPathMid: '#ceceaf',
  sandPathShadow: '#9ea68e',
  stumpTopLit: '#d9d8ba',
  stumpTopShadow: '#b4b296',
  pebbleCream: '#e5e4ce',
} as const;

export const VEG_INK_SCALE = 0.56; // Vegetation outlines are ~56% thinner than architecture

export const INK_METRICS = {
  silhouettePctHeight: 0.21, // ~2.25 px @ 1080p
  interiorPctHeight: 0.11, // ~1.2 px @ 1080p
  heroPctHeight: 0.26, // ~2.8 px @ 1080p
  uiBorderPctHeight: 0.28, // ~3.0 px @ 1080p
  wobblePx: 1.35,
  wobbleFreq: 0.035,
  dashGapRatio: 0.15,
  boilWorldHz: 0,
  boilUiHz: 7,
  depthEdgeThreshold: 0.018,
  normalDotThreshold: 0.72,
  objectIdThreshold: 0.002,
} as const;

export const SHADING = {
  sunElevationDeg: 28,
  sunAzimuthDeg: 38,
  terminatorWarpFreq: 2.4,
  terminatorWarpAmp: 0.22,
  grainMaxOpacity: 0.012,
} as const;

export const PLANET = {
  radius: 52.0,
  gravity: 24.0,
  minElevation: -1.8,
  maxElevation: 4.5,
} as const;

export const CAMERA = {
  fovIdle: 78,
  fovRun: 84,
  followDistance: 4.4,
  followHeight: 1.85,
  lookAtHeight: 1.45,
  lookAhead: 1.1,
  upSlerpRate: 5.2,
  positionSpringRate: 10.0,
  collisionRadius: 0.35,
  dialogueEaseSec: 0.55,
} as const;

export const MOVEMENT = {
  runSpeed: 5.2,
  accel: 26.0,
  decel: 22.0,
  turnRate: 11.5,
  maxTorsoLeanDeg: 11,
  strideHz: 2.7,
  stepUpHeight: 0.42,
  dustIntervalSec: 0.22,
} as const;

export const LOADING_TIMELINE = {
  wipeDurationSec: 1.5,
  wipeStartTiltDeg: 8.8,
  wipeEndTiltDeg: 0.0,
  planetRiseStartSec: 0.6,
  planetRiseDurationSec: 2.9,
  planetSettledHeightPct: 79,
  glyphPopStartSec: 2.1,
  glyphPopDurationSec: 1.5,
  glyphStaggerSec: 0.08,
  enterPopStartSec: 3.1,
  enterPopDurationSec: 0.5,
  enterWidthPct: 10.9,
  enterHeightPct: 7.0,
  enterCenterYPct: 85.7,
  diveDurationSec: 1.4,
} as const;

export const UI_METRICS = {
  shadowOffsetPx: 4,
  dialogueTypewriterCps: 38,
  dialogueOpenSec: 0.3,
  dialogueCloseSec: 0.25,
  emoteOpenSec: 0.25,
  areaCardSlamSec: 0.22,
  areaCardHoldSec: 2.4,
  areaCardExitSec: 0.35,
} as const;

export const ART_DIRECTOR_RUBRIC = [
  { id: 1, name: 'Ink line character', detail: 'Dashed, wobbly, variable width, not clean' },
  { id: 2, name: 'Shadow shapes', detail: 'Flat bands, jagged cut-paper edges, cool colored shadows' },
  { id: 3, name: 'Sky and clouds', detail: '2 flat tones, streaky shapes, outlines' },
  { id: 4, name: 'Palette discipline', detail: '85% muted / 15% accents, no pure black' },
  { id: 5, name: 'Camera', detail: 'Low, wide, tilted, planet curvature, lean of verticals' },
  { id: 6, name: 'Character style & animation', detail: 'Proportions, hair mass, fold blocks, run feel' },
  { id: 7, name: 'UI language', detail: 'Outlines, flat offset shadows, blocky typography' },
  { id: 8, name: 'World density & landmark', detail: 'Clutter corners, signage, giant landmark' },
  { id: 9, name: 'Motion / physics feel', detail: 'Weighted start/stop, turn lean, step-up, dust' },
  { id: 10, name: 'Loading / title timing', detail: 'White icon -> tilted teal wipe -> planet -> FLOWERS -> dive' },
] as const;
