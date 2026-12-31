import type { GiftData } from './gift';
import { sanitizeGift } from './gift';
import { createDedication } from './gift-video-layout';
import { Renderer } from '../engine/renderer';
import { Director } from '../show/director';
import { AudioEngine } from '../audio/engine';
import { legacyToGlobal, T } from '../show/timeline';
import finale from '../assets/gift/finale.m4a?url';

export interface GiftVideoOptions {
  signal: AbortSignal;
  onProgress: (fraction: number) => void;
}

export const GIFT_FPS = 30;
export const GIFT_FRAMES = 384;
const START = 137;
// The instrumental edit includes the live show's launch, shell and crackle
// cues at 60 Hz. The first 4.2 seconds warm up the simulation and the mix.
const WARMUP_TICKS = 252;

export function canRenderGiftVideo(): boolean {
  return typeof document !== 'undefined' && typeof File !== 'undefined' &&
    typeof WebGL2RenderingContext !== 'undefined' && typeof VideoEncoder !== 'undefined' &&
    typeof VideoFrame !== 'undefined';
}

export function checkExport(signal: AbortSignal) {
  if (signal.aborted) throw new DOMException('Export canceled', 'AbortError');
}

async function loadPhoto(url: string) {
  // Only the embedded data URLs accepted by sanitizeGift reach this point.
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

/** Build a private 9:16 dedication without touching the live show, activating
 * the speakers, joining a room or sending personal data to a server. */
export async function renderGiftVideo(gift: GiftData, options: GiftVideoOptions): Promise<File> {
  const { signal, onProgress } = options;
  checkExport(signal);
  if (!canRenderGiftVideo()) throw new Error('gift-video-unsupported');
  const content = sanitizeGift(gift);
  if (!content || (content.photos?.length ?? 0) !== (gift.photos?.length ?? 0))
    throw new Error('invalid-gift');
  onProgress(0);
  const [encoder, music, photos] = await Promise.all([
    import('./gift-video-encode'),
    fetch(finale, { signal }).then(r => {
      if (!r.ok) throw new Error('gift-audio-unavailable');
      return r.arrayBuffer();
    }),
    Promise.all((content.photos ?? []).map(loadPhoto)),
    Promise.allSettled(['Bodoni Moda', 'Cormorant Garamond'].map(f => document.fonts.load('500 64px "' + f + '"'))),
  ]);
  checkExport(signal);
  const width = navigator.maxTouchPoints || (navigator.hardwareConcurrency || 4) < 6 ? 720 : 1080;
  const profile = await encoder.selectProfile(width);
  checkExport(signal);
  const stage = document.createElement('canvas');
  const canvas = document.createElement('canvas');
  canvas.width = profile.width;
  canvas.height = profile.height;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('gift-canvas-unavailable');
  ctx.scale(canvas.width / 720, canvas.height / 1280);
  const dedication = createDedication(ctx, content, photos);
  let renderer: Renderer | undefined;
  try {
    const scene = renderer = new Renderer(stage, profile.width > 720 ? 'high' : 'medium');
    scene.resize(360, 640, profile.width / 360);
    const director = new Director(scene, new AudioEngine());
    director.setViewport(360, 640);
    await director.startShow(legacyToGlobal(START), true);

    // Advance once, not once per seek. A separate clock at the end of the
    // film selects the unadorned procedural skyline throughout this edit.
    function tick(trailsOnly: boolean) {
      director.step(1 / 60);
      const frame = director.buildFrame();
      frame.filmTime = legacyToGlobal(T.free);
      frame.formations = [];
      frame.photo = null;
      scene.render(frame, trailsOnly);
      if (scene.gl.isContextLost()) throw new Error('gift-renderer-lost');
    }
    for (let i = 1; i < WARMUP_TICKS; i++) {
      checkExport(signal);
      if (i <= WARMUP_TICKS - 54) director.step(1 / 60);
      else tick(true);
      if (i % 24 === 0) {
        onProgress(.08 * i / WARMUP_TICKS);
        await new Promise(resolve => setTimeout(resolve, 0));
      }
    }
    const file = await encoder.encode(canvas, profile, music, options, frame => {
      // Finish warm-up on the first frame, then take two steps per frame.
      // Read WebGL's transient drawing buffer in the same turn as render().
      if (frame > 0) tick(true);
      tick(false);
      if (frame === 0 && scene.gl.getError() !== scene.gl.NO_ERROR) throw new Error('gift-render-failed');
      ctx.drawImage(stage, 0, 0, 720, 1280);
      dedication(frame / GIFT_FPS);
    });
    checkExport(signal);
    onProgress(1);
    return file;
  } finally {
    const gl = renderer?.gl ?? stage.getContext('webgl2');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    canvas.width = stage.width = 0;
  }
}
