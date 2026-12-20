import { type CameraPresetId } from '../render/StyleLabScene';

export type RefCategory = 'village' | 'calibration';

export interface ReferencePreset {
  id: string;
  label: string;
  category: RefCategory;
  sceneId: CameraPresetId;
  src: string;
  note: string;
  videoSeq?: 'loading' | 'walk' | 'play' | 'nature';
  frameIndex?: number; // 1-based
}

/**
 * Phase 1E Original Countryside Village scenes FIRST, each paired with a ref_nature
 * style-calibration frame for class-masked metrics (foliage/ground/rocks).
 * ZERO copied reference layouts, props, or landmarks!
 */
export const REFERENCE_PRESETS: ReferencePreset[] = [
  {
    id: 'meadow',
    label: '1. Wildflower Meadow',
    category: 'village',
    sceneId: 'meadow',
    src: '/reference/frames/nature/frame_0211.png',
    videoSeq: 'nature',
    frameIndex: 211,
    note: 'Sunlit #53a567 pasture, close/mid/far LOD wildflowers, cream & olive planar boulders, curved dark-green grass strokes.',
  },
  {
    id: 'stone_wall',
    label: '2. Dry-Stone Wall with Moss',
    category: 'village',
    sceneId: 'stone_wall',
    src: '/reference/frames/nature/frame_0144.png',
    videoSeq: 'nature',
    frameIndex: 144,
    note: 'Interlocking planar stone wall, flanking boulders (tone-only planes, rare forked cracks, dripping jagged moss), farm gate.',
  },
  {
    id: 'orchard',
    label: '3. Hedgerow & Orchard',
    category: 'village',
    sceneId: 'orchard',
    src: '/reference/frames/nature/frame_0157.png',
    videoSeq: 'nature',
    frameIndex: 157,
    note: 'Dense scalloped hedgerows framing 5 apple & pear orchard trees w/ 4-green interlocking patches & mint highlights.',
  },
  {
    id: 'stream_bank',
    label: '4. Stream Bank with Rocks & Reeds',
    category: 'village',
    sceneId: 'stream_bank',
    src: '/reference/frames/nature/frame_0192.png',
    videoSeq: 'nature',
    frameIndex: 192,
    note: 'Flat 2-tone brook, sculpted planar olive & cream boulders, 2-tone veined reeds/cattails, plank bridge, leaning willow.',
  },
  {
    id: 'dirt_path',
    label: '5. Dirt Path Through a Field',
    category: 'village',
    sceneId: 'dirt_path',
    src: '/reference/frames/nature/frame_0157.png',
    videoSeq: 'nature',
    frameIndex: 157,
    note: 'Winding warm dirt track across calm flat #53a567 fields, crisp #377544 cast shadows, grass stroke clusters & Y-sprouts.',
  },
  {
    id: 'cottage_garden',
    label: '6. Cottage Garden (2-Tone Leaves)',
    category: 'village',
    sceneId: 'cottage_garden',
    src: '/reference/frames/nature/frame_0006.png',
    videoSeq: 'nature',
    frameIndex: 6,
    note: 'Whitewashed cottage (thicker varied ink), shuttered window, garden bed & 3 potted plants w/ overlapping 2-tone veined leaves.',
  },
  {
    id: 'pond_edge',
    label: '7. Pond Edge',
    category: 'village',
    sceneId: 'pond_edge',
    src: '/reference/frames/nature/frame_0211.png',
    videoSeq: 'nature',
    frameIndex: 211,
    note: 'Calm flat 2-tone village pond, outlined lily pads & blooms, cattail reeds, mossy boulders, timber jetty & willow.',
  },
  {
    id: 'flower_lab',
    label: '8. FLOWER LAB (14 Species · 3 LODs)',
    category: 'village',
    sceneId: 'flower_lab',
    src: '/reference/frames/nature/frame_0006.png',
    videoSeq: 'nature',
    frameIndex: 6,
    note: 'Data-driven 14-species registry at close/mid/far LOD + cottage garden bed + potted 2-tone plant + wrapped bouquet.',
  },
  {
    id: 'forest',
    label: '9. Woodland Lane (Golden Shot)',
    category: 'village',
    sceneId: 'forest',
    src: '/reference/frames/nature/frame_0211.png',
    videoSeq: 'nature',
    frameIndex: 211,
    note: 'Original layered countryside woodland path w/ near/mid/far asymmetric trees, forked Y-branches & mossy boulder.',
  },
  {
    id: 'sky',
    label: '10. Sky & Horizon (Golden Shot)',
    category: 'village',
    sceneId: 'sky',
    src: '/reference/frames/nature/frame_0006.png',
    videoSeq: 'nature',
    frameIndex: 6,
    note: 'Low wide-angle hilltop ridge showcasing 2-tone #6dcabb/#a0ecd5 sky, outlined clouds & curved planet horizon.',
  },

  // Style calibration reference comparisons (same original village scenes on LIVE side!)
  {
    id: 'ref_walk_leaves',
    label: 'Style Ref — Walk ~8s Potted Leaves vs Cottage',
    category: 'calibration',
    sceneId: 'cottage_garden',
    src: '/reference/frames/walk/frame_0080.png',
    videoSeq: 'walk',
    frameIndex: 80,
    note: 'Direct style comparison: slender 2-tone veined leaves & thicker architectural ink line vs Cottage Garden.',
  },
  {
    id: 'nature_rock_12s',
    label: 'Style Ref — Nature ~12s Rock Face vs Stream',
    category: 'calibration',
    sceneId: 'stream_bank',
    src: '/reference/frames/nature/frame_0144.png',
    videoSeq: 'nature',
    frameIndex: 144,
    note: 'Direct style comparison: large flat rock plane, hairline cracks, jagged moss drips & grass biting rock base.',
  },
  {
    id: 'nature_rock_16s',
    label: 'Style Ref — Nature ~16s Cliff vs Stone Wall',
    category: 'calibration',
    sceneId: 'stone_wall',
    src: '/reference/frames/nature/frame_0192.png',
    videoSeq: 'nature',
    frameIndex: 192,
    note: 'Direct style comparison: clean tone-only rock planes, soft ±4% painterly smudges & sparse forked cracks.',
  },
];

export function videoFrameSrc(seq: 'loading' | 'walk' | 'play' | 'nature', index: number): string {
  const padded = String(Math.max(1, Math.round(index))).padStart(4, '0');
  return `/reference/frames/${seq}/frame_${padded}.png`;
}
