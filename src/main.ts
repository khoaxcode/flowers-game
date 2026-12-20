import { mountFlowApp } from './flow/FlowApp';

const qs = new URLSearchParams(window.location.search);

if (qs.get('title') === 'legacy') {
  // Archived Phase 2 planet/title-tiles sequence kept behind ?title=legacy flag
  void import('./archive/titlePlanet/TitleSequenceApp').then(({ mountTitleSequenceApp }) => {
    const app = mountTitleSequenceApp({
      webglCanvas: document.getElementById('webglCanvas') as HTMLCanvasElement,
      overlayCanvas: document.getElementById('flowOverlayCanvas') as HTMLCanvasElement,
      enterButton: document.getElementById('enterTag') as HTMLButtonElement,
      fallbackEl: document.getElementById('webglFallback') as HTMLElement,
      worldHudEl: document.getElementById('gameplayHud') as HTMLElement,
      replayBtn: document.getElementById('backToMenuBtn') as HTMLButtonElement,
      breezeVeilEl: document.getElementById('menuUi') as HTMLElement,
    });
    window.addEventListener('beforeunload', () => app.dispose());
  });
} else {
  const app = mountFlowApp({
    webglCanvas: document.getElementById('webglCanvas') as HTMLCanvasElement,
    overlayCanvas: document.getElementById('flowOverlayCanvas') as HTMLCanvasElement,
    enterButton: document.getElementById('enterTag') as HTMLButtonElement,
    menuUiEl: document.getElementById('menuUi') as HTMLElement,
    gameplayHudEl: document.getElementById('gameplayHud') as HTMLElement,
    backToMenuBtn: document.getElementById('backToMenuBtn') as HTMLButtonElement,
    devMenuEl: document.getElementById('devFlowMenu') as HTMLElement,
    srStatusEl: document.getElementById('loadingSrStatus') as HTMLElement,
    fallbackEl: document.getElementById('webglFallback') as HTMLElement,
  });
  window.addEventListener('beforeunload', () => app.dispose());
}
