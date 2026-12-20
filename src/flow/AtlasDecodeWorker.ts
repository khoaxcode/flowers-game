/// <reference lib="webworker" />
import { ATLAS_H, ATLAS_W, drawFullFlowerAtlas } from './FlowerAtlasDraw';

self.onmessage = () => {
  try {
    if (typeof OffscreenCanvas === 'undefined') {
      self.postMessage({ ok: false, error: 'OffscreenCanvas unsupported' });
      return;
    }
    const off = new OffscreenCanvas(ATLAS_W, ATLAS_H);
    const ctx = off.getContext('2d');
    if (!ctx) {
      self.postMessage({ ok: false, error: '2D context unavailable' });
      return;
    }
    drawFullFlowerAtlas(ctx);
    const bitmap = off.transferToImageBitmap();
    (self as unknown as DedicatedWorkerGlobalScope).postMessage(
      { ok: true, bitmap },
      [bitmap],
    );
  } catch (err) {
    self.postMessage({ ok: false, error: String(err) });
  }
};
