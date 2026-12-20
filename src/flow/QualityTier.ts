export type QualityTier = 'low' | 'mid' | 'high';

export interface QualityConfig {
  tier: QualityTier;
  dprCap: number;
  minResScale: number;
  grassMul: number;
  lowPassInk: boolean;
  showerCount: number;
  butterflyCount: number;
  petalCount: number;
  farFlowerCount: number;
  source: 'override' | 'auto';
}

export const QUALITY_CONFIGS: Record<QualityTier, Omit<QualityConfig, 'source'>> = {
  low: {
    tier: 'low',
    dprCap: 1.0,
    minResScale: 0.65,
    grassMul: 0.3,
    lowPassInk: true,
    showerCount: 72,
    butterflyCount: 3,
    petalCount: 16,
    farFlowerCount: 8,
  },
  mid: {
    tier: 'mid',
    dprCap: 1.5,
    minResScale: 0.75,
    grassMul: 0.75,
    lowPassInk: false,
    showerCount: 120,
    butterflyCount: 4,
    petalCount: 24,
    farFlowerCount: 14,
  },
  high: {
    tier: 'high',
    dprCap: 2.0,
    minResScale: 0.85,
    grassMul: 1.0,
    lowPassInk: false,
    showerCount: 180,
    butterflyCount: 5,
    petalCount: 36,
    farFlowerCount: 20,
  },
};

function getGpuString(): string {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return '';
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (!ext) return String(gl.getParameter(gl.RENDERER) ?? '');
    return String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) ?? '');
  } catch {
    return '';
  }
}

/** Tiny ~2–3 ms CPU micro-benchmark to differentiate slow/throttled CPUs without stalling boot. */
function bootMicroBenchMs(): number {
  const t0 = performance.now();
  let acc = 0;
  for (let i = 0; i < 65000; i++) {
    acc += Math.sin(i * 0.017) * 0.5;
  }
  void acc;
  return performance.now() - t0;
}

export function detectQualityConfig(): QualityConfig {
  const q = new URLSearchParams(window.location.search).get('q');
  if (q === 'low' || q === 'mid' || q === 'high') {
    return { ...QUALITY_CONFIGS[q], source: 'override' };
  }

  const cores = navigator.hardwareConcurrency || 4;
  const mem = (navigator as { deviceMemory?: number }).deviceMemory ?? 4;
  const gpu = getGpuString().toLowerCase();
  const isMobile = window.innerWidth < 768;
  const benchMs = bootMicroBenchMs();

  const isSoftwareGpu =
    gpu.includes('swiftshader') ||
    gpu.includes('llvmpipe') ||
    gpu.includes('software') ||
    gpu.includes('microsoft basic');

  let tier: QualityTier = 'mid';
  if (isSoftwareGpu || cores <= 2 || mem <= 2 || benchMs > 18) {
    tier = 'low';
  } else if (!isMobile && cores >= 6 && mem >= 6 && benchMs < 7 && !gpu.includes('intel hd')) {
    tier = 'high';
  }

  return { ...QUALITY_CONFIGS[tier], source: 'auto' };
}
