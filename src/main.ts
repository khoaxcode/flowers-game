import { drawLoadingScreenFrame } from './flow/LoadingScreenCanvas';

const qs = new URLSearchParams(window.location.search);
const overlayCanvas = document.getElementById('flowOverlayCanvas') as HTMLCanvasElement;

if (qs.get('title') === 'legacy') {
  void import('./archive/titlePlanet/TitleSequenceApp').then(({ mountTitleSequenceApp }) => {
    const app = mountTitleSequenceApp({
      webglCanvas: document.getElementById('webglCanvas') as HTMLCanvasElement,
      overlayCanvas,
      enterButton: document.getElementById('enterTag') as HTMLButtonElement,
      fallbackEl: document.getElementById('webglFallback') as HTMLElement,
      worldHudEl: document.getElementById('gameplayHud') as HTMLElement,
      replayBtn: document.getElementById('backToMenuBtn') as HTMLButtonElement,
      breezeVeilEl: document.getElementById('menuUi') as HTMLElement,
    });
    window.addEventListener('beforeunload', () => app.dispose());
  });
} else {
  // Paint the lightweight loader UI IMMEDIATELY (< 0.2 s, first JS chunk << 400 KB gz!)
  const bootStart = performance.now();
  const ctx = overlayCanvas.getContext('2d');
  let handedOff = false;
  let shellRaf = 0;

  const paintShell = (now: number) => {
    if (handedOff) return;
    const dpr = Math.min(window.devicePixelRatio || 1, window.innerWidth < 768 ? 1 : 1.5);
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    const bw = Math.round(w * dpr);
    const bh = Math.round(h * dpr);
    if (overlayCanvas.width !== bw || overlayCanvas.height !== bh) {
      overlayCanvas.width = bw;
      overlayCanvas.height = bh;
      overlayCanvas.style.width = `${w}px`;
      overlayCanvas.style.height = `${h}px`;
    }
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const tSec = Math.max(0, (now - bootStart) * 0.001);
      drawLoadingScreenFrame(ctx, w, h, {
        localTimeSec: tSec,
        progress: Math.min(0.18, tSec * 0.22),
      });
    }
    shellRaf = requestAnimationFrame(paintShell);
  };
  shellRaf = requestAnimationFrame(paintShell);

  // Code-split FlowApp (Three.js, MenuVistaScene, GameplayScene load lazily!)
  void import('./flow/FlowApp').then(({ mountFlowApp }) => {
    handedOff = true;
    cancelAnimationFrame(shellRaf);
    const app = mountFlowApp({
      webglCanvas: document.getElementById('webglCanvas') as HTMLCanvasElement,
      overlayCanvas,
      enterButton: document.getElementById('enterTag') as HTMLButtonElement,
      enterScrollCanvas: document.getElementById('enterScrollCanvas') as HTMLCanvasElement | null,
      menuUiEl: document.getElementById('menuUi') as HTMLElement,
      gameplayHudEl: document.getElementById('gameplayHud') as HTMLElement,
      backToMenuBtn: document.getElementById('backToMenuBtn') as HTMLButtonElement,
      devMenuEl: document.getElementById('devFlowMenu') as HTMLElement,
      srStatusEl: document.getElementById('loadingSrStatus') as HTMLElement,
      fallbackEl: document.getElementById('webglFallback') as HTMLElement,
      perfOverlayEl: document.getElementById('perfOverlay') as HTMLElement | null,
      watchdogModalEl: document.getElementById('watchdogModal') as HTMLElement | null,
      watchdogLogEl: document.getElementById('watchdogLog') as HTMLElement | null,
      liteModeBtn: document.getElementById('liteModeBtn') as HTMLButtonElement | null,
      initialElapsedSec: Math.max(0, (performance.now() - bootStart) * 0.001),
    });
    window.addEventListener('beforeunload', () => app.dispose());
  });
}
