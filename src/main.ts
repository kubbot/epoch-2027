import './styles.css';
import './ui/gift.css';
import { locale, langTag } from './i18n/locale';
import { tr } from './i18n/ui';
import { Renderer, type Quality } from './engine/renderer';
import { Director } from './show/director';
import { AudioEngine, preloadOverture } from './audio/engine';
import { preloadLetter } from './audio/letter';
import { buildShapeLayers } from './show/shapes';
import { UI } from './ui/app';
import { GiftStage } from './ui/gift-stage';
import { readGiftFromLocation, type GiftData } from './social/gift';
import { DuoSession } from './social/duo';
import { directSmart } from './ai/director';
import { T, YEAR_DUR, legacyToGlobal } from './show/timeline';

// Register the offline shell as early as possible (top-level, before any await).
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => undefined);
}

function showFatal(msg: string) {
  const el = document.getElementById('fatal');
  if (!el) return;
  el.textContent = msg;
  const watch = document.createElement('a');
  watch.href = './first-light.mp4';
  watch.textContent = locale === 'zh' ? '看 30 秒预告' : locale === 'ja' ? '30秒の予告編を観る' : 'Watch the 30-second trailer';
  el.append(watch);
}

async function boot() {
  document.documentElement.lang = langTag;
  document.title = 'EPOCH 2027 · ' + (locale === 'zh' ? 'JARVIS 给人类的回信' : locale === 'ja' ? 'JARVIS から人類への手紙' : 'A letter to humanity from JARVIS');
  const params = new URLSearchParams(location.search);
  const qParam = params.get('q') as Quality | null;
  const lowMem = typeof (navigator as unknown as { deviceMemory?: number }).deviceMemory === 'number' && (navigator as unknown as { deviceMemory?: number }).deviceMemory! <= 3;
  const quality: Quality = qParam && ['high', 'medium', 'low'].includes(qParam) ? qParam : (lowMem ? 'medium' : 'high');

  const canvas = document.getElementById('stage') as HTMLCanvasElement;
  canvas.setAttribute('aria-label', 'EPOCH 2027 ' + tr('跨年烟花'));
  let renderer: Renderer;
  try {
    renderer = new Renderer(canvas, quality);
  } catch (e) {
    console.error(e);
    const err = (e as Error).message || '';
    showFatal(locale === 'en' ? 'This film needs WebGL 2 and HDR textures. Try a current version of Safari or Chrome.'
      : locale === 'ja' ? 'WebGL 2とHDRテクスチャが必要です。最新版のSafariまたはChromeでお試しください。'
      : err === 'webgl2-unavailable'
      ? '这台设备当前的浏览器没有开启 WebGL2。\n请换用 Safari / Chrome 最新版，或在微信中右上角选择「在浏览器中打开」。'
      : '当前环境不支持 HDR 渲染所需的浮点纹理。\n请更新系统或改用最新版 Safari / Chrome 打开。');
    (window as unknown as { __emberError: string }).__emberError = err || 'renderer-init-failed';
    return;
  }
  const audio = new AudioEngine();
  void preloadOverture().catch(() => undefined);
  void preloadLetter().catch(() => undefined);
  const countScale = quality === 'high' ? 1 : quality === 'medium' ? 0.84 : 0.64;
  const director = new Director(renderer, audio, countScale);

  // fonts must be ready before sampling particles from canvas text
  try { await document.fonts.ready; } catch { /* ignore */ }
  try {
    await Promise.all([
      document.fonts.load('500 200px "Bodoni Moda"'),
      document.fonts.load('400 200px "Bodoni Moda"'),
      document.fonts.load('300 24px "Cormorant Garamond"'),
    ]);
  } catch { /* ignore */ }

  const layers = buildShapeLayers();
  director.initShapes(layers);

  const session: {
    gift: GiftData; isGiftLink: boolean; roomId: string; muted: boolean; duoBothFull: boolean;
  } = { gift: {}, isGiftLink: false, roomId: '', muted: false, duoBothFull: false };

  const linkGift = readGiftFromLocation(location.href);
  if (linkGift) {
    session.gift = linkGift;
    session.isGiftLink = !!(linkGift.name || linkGift.blessing || (linkGift.photos && linkGift.photos.length));
    try { await director.setGift(linkGift); } catch (e) { console.warn('gift apply failed', e); }
  }

  const ui = new UI(document.getElementById('ui')!, {
    onStart: (startAt) => { void startShow(startAt); },
    onMuteToggle: () => {
      const waitingForGesture = director.playing && audio.ctx?.state === 'suspended';
      session.muted = waitingForGesture ? false : !session.muted;
      void audio.unlock();
      audio.setMuted(session.muted);
      return session.muted;
    },
    onAIFire: async (prompt) => {
      const t0 = performance.now();
      let res = await directSmart(prompt);
      const wait = Math.max(0, 520 - (performance.now() - t0));
      if (wait > 0) await new Promise((r) => window.setTimeout(r, wait));
      if (!director.freeActive()) { ui.toast(tr('烟花自由模式开启后，才能编排专属烟花')); return; }
      director.aiFire(res.def, 0, 6.15);
      ui.showAICard(res);
    },
    onGiftPreview: async (gift) => { await previewGift(gift); },
    onGiftSave: async (gift) => {
      session.gift = gift; session.isGiftLink = true;
      ensureRoom(gift.room);
      await director.setGift(gift);
      ui.renderEntry(gift, true);
    },
    getCurrentGift: () => session.gift,
  });

  const KIND_CN: Record<string, string> = { peony: '牡丹', chrysanthemum: '金菊', willow: '柳雨', ring: '光环', palm: '棕榈', crossette: '裂星', heart: '心焰', star: '星芒', spiral: '星旋', saturn: '行星环', doubleHelix: '双螺旋', butterfly: '蝶影' };
  let roomConnected = '';
  let peerNoticeAt = 0;
  const duo = new DuoSession({
    onFirework: (def, x, y, delay) => {
      if (director.freeActive()) director.receiveFirework(def, x, y, delay);
    },
    onPeerFire: (def) => {
      const now = performance.now();
      if (now - peerNoticeAt > 2800) {
        peerNoticeAt = now;
        ui.showDuoNotice(locale !== 'zh' ? tr('对方放了一枚烟花') : 'TA 也放了一枚「' + (KIND_CN[def.kind] || '烟花') + '」');
      }
    },
    onFusion: () => {
      director.triggerFusion();
      ui.showDuoNotice(tr('双人共振 · 合体烟花'));
    },
    onCharge: (_local, _peer, both) => { session.duoBothFull = both; },
    onStatus: (online) => {
      if (!online) { session.duoBothFull = false; ui.setDuo(false, ''); }
    },
    onReplay: () => { void startShow(legacyToGlobal(T.detonate - .15)); },
    onNotice: (text) => ui.showDuoNotice(text),
  });

  function ensureRoom(roomId = '') {
    session.roomId = roomId;
    if (roomConnected === roomId) return;
    roomConnected = roomId;
    session.duoBothFull = false;
    // The broker is public. Never forward the sender or recipient's name.
    if (roomId) duo.connect(roomId);
    else duo.disconnect();
  }

  const giftStage = new GiftStage(duo, ensureRoom, () => ui.shareCurrent(),
    () => { void startShow(legacyToGlobal(T.detonate - .15)); });

  director.setHooks({
    onLocalFire: (def, x, y, delay) => { duo.sendFire(def, x, y, delay); },
    onCharge: (charge, holding) => { duo.localChargeUpdate(charge, holding); },
  });

  async function startShow(startAt: number) {
    duo.cancelReplay();
    audio.stopAll();
    await director.startShow(startAt);
    audio.setMuted(session.muted);
    ui.update(director);
  }

  async function previewGift(gift: GiftData) {
    session.gift = gift; session.isGiftLink = true;
    await director.setGift(gift);
    ui.hideEntryImmediate();
    await startShow(legacyToGlobal(T.detonate - .15));
  }

  ui.renderEntry(linkGift, session.isGiftLink);

  // ---------- resize + adaptive resolution ----------
  let resScale = 1;
  function applyResize() {
    const w = Math.max(240, window.innerWidth);
    const h = Math.max(320, window.innerHeight);
    const dpr = Math.max(0.5, Math.min(window.devicePixelRatio || 1, renderer.dprCap) * resScale);
    renderer.resize(w, h, dpr);
    director.setViewport(w, h);
  }
  applyResize();
  let resizeRaf = 0;
  const onResize = () => {
    cancelAnimationFrame(resizeRaf);
    resizeRaf = requestAnimationFrame(applyResize);
  };
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', () => window.setTimeout(onResize, 120));

  // ---------- pointer input (stage only) ----------
  const pointer = { x: 0, y: 0, down: false, id: -1 };
  window.addEventListener('pointerdown', (e) => {
    if (e.target !== canvas) return;
    if (pointer.down) return;
    pointer.down = true; pointer.id = e.pointerId; pointer.x = e.clientX; pointer.y = e.clientY;
    try { canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    director.onPointerDown(e.clientX, e.clientY);
  }, { passive: true });
  window.addEventListener('pointermove', (e) => {
    if (e.target !== canvas && !pointer.down) return;
    if (pointer.down && e.pointerId !== pointer.id) return;
    pointer.x = e.clientX; pointer.y = e.clientY;
    if (pointer.down) director.onPointerMove(e.clientX, e.clientY);
    else director.onPointerMove(e.clientX, e.clientY);
  }, { passive: true });
  const endPointer = (e: PointerEvent) => {
    if (!pointer.down || e.pointerId !== pointer.id) return;
    pointer.down = false; pointer.x = e.clientX; pointer.y = e.clientY;
    director.onPointerUp(e.clientX, e.clientY);
  };
  window.addEventListener('pointerup', endPointer, { passive: true });
  window.addEventListener('pointercancel', (e) => {
    if (!pointer.down || e.pointerId !== pointer.id) return;
    pointer.down = false;
    director.onPointerCancel();
  }, { passive: true });

  // ---------- main loop ----------
  let last = performance.now();
  let fpsAcc = 0, fpsFrames = 0, fps = 60;
  let lowStreak = 0, highStreak = 0, lastAdapt = 0;
  let lastDuoKey = '';
  const loop = (now: number) => {
    const rawDt = Math.max(0, (now - last) / 1000);
    last = now;
    director.step(rawDt);
    const frame = director.buildFrame();
    renderer.render(frame);
    ui.update(director);
    if (duo.connected) {
      duo.setPhase(document.hidden || !director.started || director.isPaused || ui.sharing ? 'idle'
        : director.freeActive() ? 'free'
        : director.phase === 'main' && director.time >= T.finale ? 'finale' : 'watching');
    }
    giftStage.update(director, session.gift, session.muted);
    ui.setCharge(pointer.x, pointer.y, director.charge, director.chargeHolding, session.duoBothFull);
    const duoKey = (duo.peerOnline ? '1' : '0') + '|' + duo.peerName + '|' + (session.duoBothFull ? '1' : '0');
    if (duoKey !== lastDuoKey) {
      lastDuoKey = duoKey;
      ui.setDuo(duo.peerOnline, duo.peerName, session.duoBothFull);
    }
    // fps sampling + adaptive resolution
    fpsAcc += rawDt; fpsFrames++;
    if (fpsAcc >= 0.75) {
      fps = fpsFrames / fpsAcc; fpsAcc = 0; fpsFrames = 0;
      if (director.started && director.playing && !document.hidden && now - lastAdapt > 3200) {
        if (fps < 47) { lowStreak++; highStreak = 0; } else if (fps > 56.5) { highStreak++; lowStreak = 0; } else { lowStreak = 0; highStreak = 0; }
        if (lowStreak >= 2 && resScale > 0.6) {
          resScale = Math.max(0.6, resScale * 0.86);
          lowStreak = 0; lastAdapt = now; applyResize();
        } else if (highStreak >= 5 && resScale < 0.995) {
          resScale = Math.min(1, resScale * 1.07);
          highStreak = 0; lastAdapt = now; applyResize();
        }
      }
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { duo.setPhase('idle'); director.pause(); }
    else if (!ui.choosingChapter) director.resume();
  });

  // ---------- debug / QA api ----------
  const debug = {
    director, renderer, audio, ui, duo,
    seek(t: number) {
      ui.hideEntryImmediate();
      director.debugSeek(t);
      renderer.render(director.buildFrame());
      ui.update(director);
    },
    async start(t = 0) {
      ui.hideEntryImmediate();
      await startShow(t);
    },
    async ai(prompt: string) {
      const r = await directSmart(prompt);
      return { title: r.title, kind: r.def.kind, colors: r.def.colors, tags: r.tags, source: r.source, note: r.note };
    },
    async aiFire(prompt: string) {
      const r = await directSmart(prompt);
      director.aiFire(r.def, 0, 6.15);
      ui.showAICard(r);
      return r.title;
    },
    fireAt(x: number, y: number) { director.onPointerDown(x, y); },
    state() {
      return {
        time: director.time, globalTime: director.globalTime(), phase: director.phase, totalDuration: director.totalDuration,
        started: director.started, playing: director.playing, free: director.freeActive(),
        fps: Math.round(fps * 10) / 10, resScale, W: renderer.W, H: renderer.H, quality,
        room: session.roomId, peerOnline: duo.peerOnline, giftName: session.gift.name || '', giftBlessing: session.gift.blessing || '',
        giftPhotos: session.gift.photos?.length || 0, hashLen: location.hash.length, photoCount: renderer.photoRing.count,
        muted: session.muted,
      };
    },
    pointer: (x: number, y: number) => { pointer.x = x; pointer.y = y; },
    press(x: number, y: number) { director.onPointerDown(x, y); },
    move(x: number, y: number) { pointer.x = x; pointer.y = y; director.onPointerMove(x, y); },
    release(x: number, y: number) { pointer.x = x; pointer.y = y; director.onPointerUp(x, y); },
  };
  (window as unknown as { __ember: typeof debug }).__ember = debug;

  if (params.get('auto')) {
    ui.dismissEntry();
    await startShow(Number(params.get('t') || 0));
  } else if (session.isGiftLink) {
    // Opening a gift never opens a public relay or an OS share sheet.
    session.muted = true;
    ui.setSound(true);
    audio.setMuted(true);
    ui.hideEntryImmediate();
    await startShow(legacyToGlobal(T.detonate - .15));
  } else if (params.get('gift') === '1') {
    ui.openGiftSheet({});
  }

}

boot().catch((e) => {
  console.error(e);
  showFatal(tr('启动失败：') + String((e && (e as Error).message) || e));
  (window as unknown as { __emberError: string }).__emberError = String(e);
});
